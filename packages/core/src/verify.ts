import { decodeSdJwt, getClaims } from "@sd-jwt/core";
import type { Hex } from "viem";
import type { ChainReader, IssuerStatus } from "./chain";
import { hasher, issuerJwtOf, parseKid, type CredentialPayload, type Envelope } from "./credential";
import { leafOf, rootFrom } from "./merkle";
import { listIdOf, readStatusBit, slotOf, type Purpose } from "./status";
import { schemaIdOf } from "./types";
import { b64u, decodeJwt, nowSec, rawToJwk, sha256, sha256Hex, verifyEs256 } from "./util";

export const CHECK_IDS = [
  "structure", "issuer_signature", "holder_binding", "anchor", "issuer_standing", "scope", "key_window", "status", "validity_and_request",
] as const;
export type CheckId = (typeof CHECK_IDS)[number];
export type Outcome = "pass" | "warn" | "fail" | "unable" | "skipped";
export type Check = { id: CheckId; outcome: Outcome; detail: string };
export type ResultName = "VALID" | "VALID_WITH_WARNINGS" | "INVALID" | "UNABLE_TO_VERIFY";
export type VerificationResult = {
  result: ResultName;
  headline: string;
  checks: Check[];
  verifiedAt: number;
  issuerId?: Hex;
  issuerStatus?: IssuerStatus;
  vct?: string;
  achievement?: CredentialPayload["achievement"];
  anchoredAt?: number;
  batchId?: number;
  disclosed: Record<string, string | number>;
};
export type VerifyInput = {
  envelope: Envelope;
  chain: ChainReader;
  chainId: number;
  anchorRegistry: Hex;
  /** Returns the status-list JWT published at `uri`. Throw when it can't be reached. */
  fetchStatusList: (uri: string) => Promise<string>;
  /** Leave out for a one-off check that isn't tied to a request; holder binding then warns. */
  expected?: { nonce: string; aud: string };
  vct?: string;
  requiredClaims?: string[];
  now?: number;
  /** When the presentation was received, if that isn't now (share links are opened later). */
  presentedAt?: number;
};

export const KB_MAX_SKEW = 300;
const fmt = (t: number) => new Date(t * 1000).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "medium", timeZone: "Asia/Kolkata" });

function collectDigests(node: unknown, out: string[]) {
  if (Array.isArray(node)) node.forEach((n) => collectDigests(n, out));
  else if (node && typeof node === "object")
    for (const [k, v] of Object.entries(node)) {
      if (k === "_sd" && Array.isArray(v)) out.push(...v.map(String));
      else if (k === "..." && typeof v === "string") out.push(v);
      else collectDigests(v, out);
    }
}

/** Decode a credential, refusing anything the issuer didn't sign: every disclosure must match exactly one digest. */
export async function openCredential(sdJwt: string) {
  if (typeof sdJwt !== "string" || sdJwt.length > 50_000) throw new Error("Malformed credential");
  const jwt = issuerJwtOf(sdJwt);
  const { header, payload: raw } = decodeJwt(jwt);
  if (header.alg !== "ES256" || header.typ !== "dc+sd-jwt" || (raw._sd_alg ?? "sha-256") !== "sha-256") throw new Error("Unsupported credential");
  const { disclosures } = await decodeSdJwt(sdJwt, hasher as any);
  const parts = sdJwt.split("~").slice(1, -1);
  const digests: string[] = [];
  collectDigests(raw, digests);
  for (const d of parts) collectDigests(JSON.parse(new TextDecoder().decode(b64u.decode(d))), digests);
  if (new Set(digests).size !== digests.length || new Set(parts).size !== parts.length) throw new Error("Repeated detail");
  for (const d of parts) if (!digests.includes(b64u.encode(await sha256(d)))) throw new Error("Unsigned detail");
  const payload = await getClaims<CredentialPayload>(raw, disclosures, hasher as any);
  if (!payload.cnf?.jwk || !payload.vct || !payload.credentialSubject || !payload.achievement) throw new Error("Incomplete credential");
  return { jwt, header, payload };
}

/**
 * The nine-check pipeline. Time decisions use the batch anchor time (T_a) from the chain, never the
 * issuer-asserted `iat`. Any failure is INVALID; an unreachable chain or list is UNABLE_TO_VERIFY, never VALID.
 */
export async function verifyPresentation(input: VerifyInput): Promise<VerificationResult> {
  const now = input.now ?? nowSec();
  const checks = new Map<CheckId, Check>();
  const set = (id: CheckId, outcome: Outcome, detail: string) => void checks.set(id, { id, outcome, detail });
  const res: Omit<VerificationResult, "result" | "headline" | "checks"> = { verifiedAt: now, disclosed: {} };

  const finish = (): VerificationResult => {
    const list = CHECK_IDS.map((id) => checks.get(id) ?? { id, outcome: "skipped" as const, detail: "Not run because an earlier check did not pass." });
    const first = (o: Outcome) => list.find((c) => c.outcome === o);
    const fail = first("fail"), unable = first("unable"), warn = first("warn");
    if (fail) return { ...res, result: "INVALID", headline: fail.detail, checks: list };
    if (unable || list.some((c) => c.outcome === "skipped"))
      return { ...res, result: "UNABLE_TO_VERIFY", headline: "We couldn't reach the network or status list. This is not a pass. Try again.", checks: list };
    if (warn) return { ...res, result: "VALID_WITH_WARNINGS", headline: warn.detail, checks: list };
    return { ...res, result: "VALID", headline: "Authentic, issued by an authorized issuer, and currently valid.", checks: list };
  };
  /** Runs one check. A thrown error means the data source was unreachable, so the answer is "unable". */
  const attempt = async (id: CheckId, fn: () => Promise<void>) => {
    try { await fn(); } catch { set(id, "unable", "Couldn't reach the network to run this check."); }
  };

  // 1 · Structure: every disclosure must match exactly one digest that the issuer signed.
  let payload: CredentialPayload, jwt: string, header: Record<string, any>;
  try {
    if (input.envelope.format !== "trustseal-presentation/v1") throw 0;
    ({ jwt, header, payload } = await openCredential(input.envelope.sd_jwt));
    set("structure", "pass", "The credential is well formed and every shared detail matches what the issuer signed.");
  } catch {
    set("structure", "fail", "The credential data is malformed or was altered.");
    return finish();
  }
  const kid = parseKid(header.kid);
  Object.assign(res, { vct: payload.vct, achievement: payload.achievement, issuerId: kid?.issuerId });

  // 2 · Issuer signature, with the key taken from the registry and never from the credential.
  let key: Awaited<ReturnType<ChainReader["getKey"]>> | undefined;
  let issuer: Awaited<ReturnType<ChainReader["getIssuer"]>> | undefined;
  await attempt("issuer_signature", async () => {
    if (!kid || payload.ts_issuer_id?.toLowerCase() !== kid.issuerId.toLowerCase())
      return set("issuer_signature", "fail", "The credential doesn't name a TrustSeal issuer key.");
    issuer = await input.chain.getIssuer(kid.issuerId);
    res.issuerStatus = issuer.status;
    if (issuer.status === "NONE") return set("issuer_signature", "fail", "Unknown issuer. This organization was never authorized in the registry.");
    key = await input.chain.getKey(kid.issuerId, kid.keyId);
    if (!key.validFrom) return set("issuer_signature", "fail", "The signing key isn't registered to this issuer.");
    const { input: signed, signature } = decodeJwt(jwt);
    if (await verifyEs256(rawToJwk(key.publicKey), signed, signature)) set("issuer_signature", "pass", "Signed with a key registered to this issuer.");
    else { key = undefined; set("issuer_signature", "fail", "The signature doesn't match the issuer's registered key."); }
  });
  if (checks.get("issuer_signature")!.outcome !== "pass") return finish();
  res.disclosed = Object.fromEntries(Object.entries(payload.credentialSubject).filter(([k]) => k !== "_sd"));

  // 3 · Holder binding: the presenter holds the key and made this presentation for this request.
  await (async () => {
    const fail = (d: string) => set("holder_binding", "fail", d);
    const sdJwt = input.envelope.sd_jwt;
    const cut = sdJwt.lastIndexOf("~") + 1;
    const kbJwt = sdJwt.slice(cut);
    try {
      const kb = decodeJwt(kbJwt);
      if (kb.header.typ !== "kb+jwt" || kb.header.alg !== "ES256" || !(await verifyEs256(payload.cnf.jwk, kb.input, kb.signature)))
        return fail("The presenter couldn't prove they hold this credential.");
      if (kb.payload.sd_hash !== b64u.encode(await sha256(sdJwt.slice(0, cut)))) return fail("The shared details were changed after the holder approved them.");
      if (!input.expected) return set("holder_binding", "warn", "One-off check: this can't confirm the presenter is the holder.");
      if (kb.payload.nonce !== input.expected.nonce || kb.payload.aud !== input.expected.aud)
        return fail("This presentation wasn't made for this request (possible replay).");
      if (typeof kb.payload.iat !== "number" || Math.abs((input.presentedAt ?? now) - kb.payload.iat) > KB_MAX_SKEW) return fail("This presentation is too old. Ask the holder to share again.");
      set("holder_binding", "pass", "The holder approved this exact request with their own key.");
    } catch { fail("The presenter couldn't prove they hold this credential."); }
  })();

  // 4 · Anchor: gives T_a, the latest time at which the credential can have been issued.
  let ta: number | undefined;
  await attempt("anchor", async () => {
    const a = input.envelope.anchor;
    const missing = () => set("anchor", "fail", "This credential was never recorded as issued.");
    if (!a || a.chainId !== input.chainId || String(a.anchorRegistry).toLowerCase() !== input.anchorRegistry.toLowerCase()) return missing();
    if (!Number.isSafeInteger(a.batchId) || a.batchId < 1 || !Array.isArray(a.proof) || a.proof.length > 32 || !a.proof.every((p) => /^0x[0-9a-f]{64}$/i.test(p))) return missing();
    let leaf: Hex;
    try { leaf = await leafOf(jwt, a.leafSalt); } catch { return missing(); }
    const batch = await input.chain.getBatch(a.batchId);
    if (!batch.timestamp || batch.issuerId.toLowerCase() !== kid!.issuerId.toLowerCase() || rootFrom(leaf, a.proof).toLowerCase() !== batch.root.toLowerCase()) return missing();
    ta = batch.timestamp;
    res.anchoredAt = ta;
    res.batchId = a.batchId;
    set("anchor", "pass", `Recorded on-chain in batch #${a.batchId} on ${fmt(ta)}.`);
  });

  if (ta !== undefined) {
    const t = ta, iss = issuer!, k = key!;
    // 5 · Issuer standing at T_a and now.
    if (iss.status === "REVOKED" && t >= iss.revokedEffectiveFrom) set("issuer_standing", "fail", "The issuer was de-authorized before this credential was issued.");
    else if (iss.status === "REVOKED") set("issuer_standing", "warn", `The issuer was later de-authorized (from ${fmt(iss.revokedEffectiveFrom)}). This credential was issued before that.`);
    else if (iss.status === "SUSPENDED" && t >= iss.suspendedAt) set("issuer_standing", "fail", "The issuer was suspended when this credential was issued.");
    else if (iss.status === "SUSPENDED") set("issuer_standing", "warn", `The issuer is currently suspended (since ${fmt(iss.suspendedAt)}). This credential was issued before that.`);
    else set("issuer_standing", "pass", "The issuer is authorized and in good standing.");

    // 6 · Scope at T_a.
    await attempt("scope", async () => {
      const schemaId = schemaIdOf(payload.vct);
      const ok = payload.ts_schema_id?.toLowerCase() === schemaId && (await input.chain.isInScopeAt(kid!.issuerId, schemaId, t));
      set("scope", ok ? "pass" : "fail", ok ? "The issuer was authorized for this type of credential." : "This issuer isn't authorized to issue this type of credential.");
    });

    // 7 · Key window at T_a.
    if (t < k.validFrom || (k.validUntil && t > k.validUntil)) set("key_window", "fail", "The signing key wasn't valid when this was issued.");
    else if (k.compromisedAt && t >= k.compromisedAt) set("key_window", "fail", `The signing key was compromised from ${fmt(k.compromisedAt)}, before this credential was issued.`);
    else if (k.compromisedAt) set("key_window", "warn", `The signing key was later reported compromised (from ${fmt(k.compromisedAt)}). This credential predates the incident.`);
    else set("key_window", "pass", "The signing key was valid when this was issued.");
  }

  // 8 · Status. The on-chain hash is written by the issuer's admin account, which is separate from the signing
  //     key, so a list stays trustworthy even if the key that signed it is later reported compromised.
  await attempt("status", async () => {
    const versions: string[] = [];
    for (const [purpose, ref] of [["revocation", payload.status?.status_list], ["suspension", payload.ts_suspension]] as [Purpose, { idx: number; uri: string }][]) {
      const seq = Number(new RegExp(`/${purpose}/(\\d+)$`).exec(ref?.uri ?? "")?.[1] ?? 0);
      if (!seq) return set("status", "fail", "The credential has no usable status reference.");
      const onChain = await input.chain.latestList(listIdOf(kid!.issuerId, slotOf(purpose, seq)));
      if (!onChain.version || onChain.uri !== ref.uri) return set("status", "fail", "Status list integrity check failed.");
      const list = await input.fetchStatusList(onChain.uri);
      if ((await sha256Hex(list)) !== onChain.hash.toLowerCase()) return set("status", "fail", "Status list integrity check failed.");
      const bad = () => set("status", "fail", "Status list integrity check failed.");
      let bit: boolean, l: ReturnType<typeof decodeJwt>;
      try { l = decodeJwt(list); bit = readStatusBit(list, ref.idx); } catch { return bad(); }
      const lk = parseKid(l.header.kid);
      if (!lk || lk.issuerId.toLowerCase() !== kid!.issuerId.toLowerCase() || l.payload.sub !== ref.uri) return bad();
      const pub = await input.chain.getKey(lk.issuerId, lk.keyId);
      if (!pub.validFrom || !(await verifyEs256(rawToJwk(pub.publicKey), l.input, l.signature))) return bad();
      if (bit) return set("status", "fail", purpose === "revocation" ? "Revoked by issuer." : "Temporarily suspended by issuer.");
      versions.push(`${purpose} list v${onChain.version}`);
    }
    set("status", "pass", `Not revoked or suspended (${versions.join(", ")}).`);
  });

  // 9 · Validity period, and whether it answers what was asked.
  const missing = (input.requiredClaims ?? []).find((c) => !(c in res.disclosed));
  if (payload.nbf > now + KB_MAX_SKEW) set("validity_and_request", "fail", "This credential isn't valid yet.");
  else if (payload.exp && now >= payload.exp) set("validity_and_request", "fail", `Expired on ${fmt(payload.exp)}.`);
  else if (input.vct && payload.vct !== input.vct) set("validity_and_request", "fail", "This isn't the type of credential that was requested.");
  else if (missing) set("validity_and_request", "fail", `Required detail '${missing}' wasn't shared.`);
  else set("validity_and_request", "pass", "In date, and everything required was shared.");

  return finish();
}

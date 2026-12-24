import { generateP256, importPrivate, decodeJwt, nowSec, publicJwk, signJwt, verifyEs256, type Jwk } from "@trustseal/verify";
import { config } from "./config";
import { decrypt, encrypt, hashHex } from "./crypto";
import { getMeta, one, q } from "./db";
import { deployment } from "./registry";

/** This server's own key for receipts. It proves what this server reported, and has no role in verifying credentials. */
async function key(): Promise<{ pub: Jwk; priv: Jwk }> {
  const have = await getMeta("receipt_key");
  if (have) return decrypt(have);
  const pair = await generateP256(true);
  const made = { pub: await publicJwk(pair.publicKey), priv: (await crypto.subtle.exportKey("jwk", pair.privateKey)) as Jwk };
  await q("insert into meta values ('receipt_key',$1) on conflict do nothing", [encrypt(made)]);
  return decrypt((await getMeta("receipt_key"))!);
}
const kidOf = (j: Jwk) => hashHex(`${j.x}.${j.y}`).slice(0, 16);
export const receiptJwk = async () => { const { pub } = await key(); return { ...pub, kid: kidOf(pub), alg: "ES256", use: "sig" }; };

/** Says what was checked and concluded. It lists the names of shared details, never their values. */
export async function makeReceipt(requestId: string) {
  const r = (await one("select r.*, x.outcome, x.disclosed_names, x.created_at as checked_at, o.legal_name from requests r join results x on x.request_id=r.id join orgs o on o.id=r.org_id where r.id=$1", [requestId]))!;
  const { outcome } = r, issuer = outcome.issuerId ? await one("select legal_name, domain from orgs where issuer_id=$1", [outcome.issuerId]) : null;
  const claims = {
    iss: config.publicUrl, iat: nowSec(), jti: r.id, verifier: r.legal_name, purpose: r.purpose, vct: r.vct, achievement: outcome.achievement, result: outcome.result, headline: outcome.headline, verifiedAt: outcome.verifiedAt,
    issuer: { id: outcome.issuerId ?? null, name: issuer?.legal_name ?? null, domain: issuer?.domain ?? null, status: outcome.issuerStatus ?? null }, sharedDetails: r.disclosed_names,
    checks: outcome.checks, chain: { chainId: config.chainId, ...deployment.addresses, batchId: outcome.batchId ?? null, recordedAt: outcome.anchoredAt ?? null },
  };
  const { pub, priv } = await key();
  return { ...claims, receipt: await signJwt({ alg: "ES256", typ: "trustseal-receipt+jwt", kid: kidOf(pub) }, claims, await importPrivate(priv)) };
}
export async function readReceipt(jwt: string) {
  try {
    const { pub } = await key(), j = decodeJwt(jwt.trim());
    if (j.header.typ !== "trustseal-receipt+jwt" || j.header.alg !== "ES256" || !(await verifyEs256(pub, j.input, j.signature))) return null;
    return j.payload;
  } catch { return null; }
}

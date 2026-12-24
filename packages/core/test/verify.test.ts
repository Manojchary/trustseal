import { beforeAll, describe, expect, it } from "vitest";
import { keccak256, stringToBytes, type Hex } from "viem";
import {
  buildTree, generateP256, issueCredential, issuerJwtOf, jwkToRaw, leafOf, listIdOf, makeBits, makeKid, present, publicJwk, randomToken, sha256Hex, signStatusList, slotOf, typeByName, verifyPresentation,
  type ChainReader, type Envelope, type Purpose, type VerifyInput,
} from "../src";

const NOW = Math.floor(Date.now() / 1000), T_A = NOW - 86_400;
const id = (s: string): Hex => keccak256(stringToBytes(s));
const ISSUER = id("college.example"), REGISTRY = "0x00000000000000000000000000000000000000aa" as Hex;
const DEGREE = typeByName("DegreeCredential")!, INTERN = typeByName("InternshipCredential")!;
const uri = (p: Purpose) => `https://ts.example/v1/status/${ISSUER}/${p}/1`;
const expected = { nonce: "n-1", aud: "https://ts.example/v1/presentation-requests/1" };
let issuerKey: CryptoKeyPair, otherKey: CryptoKeyPair, holder: CryptoKeyPair, thief: CryptoKeyPair, pub: Hex, KEY: Hex;

beforeAll(async () => {
  [issuerKey, otherKey, holder, thief] = await Promise.all([1, 2, 3, 4].map(() => generateP256(true)));
  pub = jwkToRaw(await publicJwk(issuerKey.publicKey));
  KEY = keccak256(pub);
});

type World = {
  signWith?: CryptoKeyPair; kid?: string; vct?: string; exp?: number; nbf?: number; idx?: number; issuerId?: Hex; schemaId?: Hex;
  reveal?: string[]; presentWith?: CryptoKeyPair; nonce?: string; aud?: string;
  issuer?: Partial<Awaited<ReturnType<ChainReader["getIssuer"]>>>; key?: Partial<Awaited<ReturnType<ChainReader["getKey"]>>>;
  scope?: boolean | ((t: number) => boolean); batch?: Partial<Awaited<ReturnType<ChainReader["getBatch"]>>>;
  revoked?: number[]; suspended?: number[]; listKey?: CryptoKeyPair; down?: keyof ChainReader; listDown?: boolean; served?: (jwt: string) => string | Promise<string>;
  envelope?: (e: Envelope) => Envelope; input?: Partial<VerifyInput>;
};
/** Builds a real credential and a fake chain around it, then verifies. Each test bends one thing. */
async function run(w: World = {}) {
  const issuerId = w.issuerId ?? ISSUER, vct = w.vct ?? DEGREE.vct;
  const jwt = await issueCredential({
    iss: "https://ts.example", ts_issuer_id: ISSUER, ts_schema_id: w.schemaId ?? id(vct), vct, iat: T_A - 60, nbf: w.nbf ?? T_A - 60, ...(w.exp && { exp: w.exp }), cnf: { jwk: await publicJwk(holder.publicKey) },
    status: { status_list: { idx: w.idx ?? 5, uri: uri("revocation") } }, ts_suspension: { idx: w.idx ?? 5, uri: uri("suspension") },
    achievement: { type: "Degree", name: "B.Tech", field: "CSE" }, credentialSubject: { name: "Sneha Reddy", cgpa: 8.7, graduationYear: 2026 },
  }, ["name", "cgpa", "graduationYear"], w.kid ?? makeKid(issuerId, KEY), (w.signWith ?? issuerKey).privateKey);
  const leafSalt = randomToken(16);
  const { root, proofs } = buildTree([id("neighbour"), await leafOf(issuerJwtOf(jwt), leafSalt), id("another")]);
  const lists = Object.fromEntries(await Promise.all((["revocation", "suspension"] as Purpose[]).map(async (p) =>
    [p, await signStatusList(uri(p), 1, makeBits((p === "revocation" ? w.revoked : w.suspended) ?? []), makeKid(ISSUER, KEY), (w.listKey ?? issuerKey).privateKey)]))) as Record<Purpose, string>;
  const real: ChainReader = {
    getIssuer: async (i) => ({ admin: REGISTRY, status: i === ISSUER ? "ACTIVE" : "NONE", activatedAt: T_A - 1000, suspendedAt: 0, revokedEffectiveFrom: 0, metadataURI: "", ...w.issuer }),
    getKey: async (_, k) => ({ keyId: k, publicKey: pub, validFrom: k === KEY ? T_A - 1000 : 0, validUntil: 0, compromisedAt: 0, ...w.key }),
    isInScopeAt: async (_, s, t) => s === DEGREE.schemaId && (typeof w.scope === "function" ? w.scope(t) : (w.scope ?? true)),
    getBatch: async (b) => ({ issuerId: ISSUER, root, keyId: KEY, timestamp: b === 1 ? T_A : 0, ...w.batch }),
    latestList: async (l) => { const p = l === listIdOf(ISSUER, slotOf("revocation")) ? "revocation" : "suspension"; return { version: 1, hash: (await sha256Hex(lists[p])) as Hex, updatedAt: T_A, uri: uri(p) }; },
  };
  const chain = w.down ? { ...real, [w.down]: async () => { throw new Error("RPC unreachable"); } } : real;
  let envelope: Envelope = {
    format: "trustseal-presentation/v1", anchor: { chainId: 31337, anchorRegistry: REGISTRY, batchId: 1, leafSalt, proof: proofs[1] },
    sd_jwt: await present(jwt, w.reveal ?? ["name", "graduationYear"], (w.presentWith ?? holder).privateKey, w.aud ?? expected.aud, w.nonce ?? expected.nonce),
  };
  if (w.envelope) envelope = w.envelope(envelope);
  const r = await verifyPresentation({
    envelope, chain, chainId: 31337, anchorRegistry: REGISTRY, expected, vct: DEGREE.vct, requiredClaims: ["name"],
    fetchStatusList: async (u) => { if (w.listDown) throw new Error("offline"); const l = u.includes("/revocation/") ? lists.revocation : lists.suspension; return w.served ? w.served(l) : l; }, ...w.input,
  });
  return { ...r, by: Object.fromEntries(r.checks.map((c) => [c.id, c.outcome])) };
}
const edit = (f: (p: string[]) => void) => (e: Envelope) => { const p = e.sd_jwt.split("~"); f(p); return { ...e, sd_jwt: p.join("~") }; };
const enc = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");

describe("genuine credentials", () => {
  it("passes all nine checks and reveals only what was shared", async () => {
    const r = await run();
    expect(r.result).toBe("VALID");
    expect(r.checks).toHaveLength(9);
    expect(r.checks.every((c) => c.outcome === "pass")).toBe(true);
    expect(r.disclosed).toEqual({ name: "Sneha Reddy", graduationYear: 2026 });
    expect(r.anchoredAt).toBe(T_A);
  });
  it("warns instead of confirming the holder on a one-off check", async () => {
    const r = await run({ input: { expected: undefined } });
    expect(r.result).toBe("VALID_WITH_WARNINGS");
    expect(r.by.holder_binding).toBe("warn");
  });
  it("survives a suspension, revocation, retirement or key leak that came later", async () => {
    for (const [w, check] of [
      [{ issuer: { status: "SUSPENDED", suspendedAt: T_A + 1 } }, "issuer_standing"], [{ issuer: { status: "REVOKED", revokedEffectiveFrom: T_A + 1 } }, "issuer_standing"], [{ key: { compromisedAt: T_A + 1 } }, "key_window"],
    ] as [World, string][]) { const r = await run(w); expect(r.result).toBe("VALID_WITH_WARNINGS"); expect(r.by[check]).toBe("warn"); }
    expect((await run({ key: { validUntil: T_A + 1 } })).result).toBe("VALID");
  });
});

const invalid: [string, World, string][] = [
  ["a garbage credential", { envelope: (e) => ({ ...e, sd_jwt: "not~a~credential" }) }, "structure"],
  ["an unknown envelope format", { envelope: (e) => ({ ...e, format: "v2" as any }) }, "structure"],
  ["an edited detail", { envelope: edit((p) => { const d = JSON.parse(Buffer.from(p[1], "base64url").toString()); d[2] = "Someone Else"; p[1] = enc(d); }) }, "structure"],
  ["an added detail", { envelope: edit((p) => p.splice(1, 0, enc(["salt", "cgpa", 10]))) }, "structure"],
  ["a repeated detail", { envelope: edit((p) => p.splice(1, 0, p[1])) }, "structure"],
  ["alg none", { envelope: edit((p) => { const j = p[0].split("."); j[0] = enc({ alg: "none", typ: "dc+sd-jwt", kid: makeKid(ISSUER, KEY) }); p[0] = j.join("."); }) }, "structure"],
  ["an issuer that was never authorized", { kid: makeKid(id("fake.example"), id("k")), }, "issuer_signature"],
  ["a key that isn't registered", { kid: makeKid(ISSUER, id("other")) }, "issuer_signature"],
  ["a signature by someone else's key", { key: { publicKey: `0x04${"11".repeat(64)}` as Hex } }, "issuer_signature"],
  ["a stolen copy presented by someone else", {}, "holder_binding"],
  ["a replay to another request", { nonce: "n-0" }, "holder_binding"],
  ["a presentation made for another verifier", { aud: "https://evil.example" }, "holder_binding"],
  ["a detail dropped after the holder approved", { envelope: edit((p) => p.splice(1, 1)) }, "holder_binding"],
  ["a stale presentation", { input: { now: NOW + 3600 } }, "holder_binding"],
  ["no anchor", { envelope: (e) => ({ ...e, anchor: null }) }, "anchor"],
  ["a batch that doesn't exist", { envelope: (e) => ({ ...e, anchor: { ...e.anchor!, batchId: 2 } }) }, "anchor"],
  ["another issuer's batch", { batch: { issuerId: id("x") } }, "anchor"],
  ["a wrong Merkle proof", { envelope: (e) => ({ ...e, anchor: { ...e.anchor!, proof: [id("wrong")] } }) }, "anchor"],
  ["an anchor on another chain", { envelope: (e) => ({ ...e, anchor: { ...e.anchor!, chainId: 1 } }) }, "anchor"],
  ["issue during a suspension", { issuer: { status: "SUSPENDED", suspendedAt: T_A } }, "issuer_standing"],
  ["issue after the issuer was revoked", { issuer: { status: "REVOKED", revokedEffectiveFrom: T_A } }, "issuer_standing"],
  ["a type outside the issuer's scope", { vct: INTERN.vct, input: { vct: INTERN.vct } }, "scope"],
  ["a scope granted only after issue", { scope: (t) => t > T_A }, "scope"],
  ["a schema id that doesn't match the type", { schemaId: INTERN.schemaId }, "scope"],
  ["a key leaked before issue", { key: { compromisedAt: T_A } }, "key_window"],
  ["a key retired before issue", { key: { validUntil: T_A - 1 } }, "key_window"],
  ["a key registered after issue", { key: { validFrom: T_A + 1 } }, "key_window"],
  ["a revoked credential", { revoked: [5] }, "status"],
  ["a suspended credential", { suspended: [5] }, "status"],
  ["a swapped status list", { served: (j) => j.slice(0, -4) + "AAAA" }, "status"],
  ["a status index outside the list", { idx: 131_072 }, "status"],
  ["an expired credential", { exp: NOW - 1 }, "validity_and_request"],
  ["a credential that isn't valid yet", { nbf: NOW + 3600 }, "validity_and_request"],
  ["a missing required detail", { input: { requiredClaims: ["cgpa"] } }, "validity_and_request"],
  ["the wrong type for the request", { input: { vct: INTERN.vct } }, "validity_and_request"],
];
describe("INVALID, for the right reason", () => {
  it.each(invalid)("%s", async (name, w, check) => {
    if (name.startsWith("a stolen copy")) w.presentWith = thief;
    const r = await run(w);
    expect(r.result).toBe("INVALID");
    expect(r.checks.filter((c) => c.outcome === "fail").map((c) => c.id)).toContain(check);
  });
  it("a forged credential that names a real issuer and key", async () => { const r = await run({ signWith: otherKey }); expect(r.result).toBe("INVALID"); expect(r.by.issuer_signature).toBe("fail"); expect(r.disclosed).toEqual({}); });
  it("a status list signed by another key", async () => { const r = await run({ listKey: otherKey }); expect(r.by.status).toBe("fail"); });
  it("a neighbour's revocation doesn't affect this one", async () => expect((await run({ revoked: [4, 6], suspended: [4, 6] })).result).toBe("VALID"));
});
describe("an outage is never a pass", () => {
  it.each(["getIssuer", "getKey", "getBatch", "isInScopeAt", "latestList"] as const)("%s unreachable", async (down) => expect((await run({ down })).result).toBe("UNABLE_TO_VERIFY"));
  it("status list host unreachable", async () => expect((await run({ listDown: true })).result).toBe("UNABLE_TO_VERIFY"));
  it("a definite failure still wins over an outage", async () => expect((await run({ listDown: true, key: { compromisedAt: T_A } })).result).toBe("INVALID"));
});

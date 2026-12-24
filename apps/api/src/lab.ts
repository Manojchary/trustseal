import {
  AnchorRegistry, buildTree, generateP256, importPrivate, issueCredential, issuerJwtOf, leafOf, makeKid, nowSec, present, publicJwk, randomToken, signStatusList, makeBits,
  typeByName, type Envelope, type Jwk,
} from "@trustseal/verify";
import type { FastifyInstance } from "fastify";
import { encodeFunctionData, keccak256, stringToBytes, type Hex } from "viem";
import { config, DEMO_KEYS } from "./config";
import { decrypt, token } from "./crypto";
import { needDemo, notFound, Problem } from "./http";
import { issuerIdOf, listUri } from "./issuing";
import { activeKeys, deployment, send } from "./registry";
import { fetchOwnList, runVerify } from "./routes";

const EIT = issuerIdOf("eit.example"), SKILL = issuerIdOf("skillforge.example"), FAKE = issuerIdOf("globalopen.example");
const HIGH_INDEX = 131_071; // never allocated to a real credential in the demo

/** Forge or issue a throwaway credential, then run it through the same verification code the product uses. */
async function make(issuerId: Hex, o: { key?: { id: Hex; key: CryptoKey }; anchorWith?: Hex }) {
  let k = o.key;
  if (!k) {
    const row = (await activeKeys(issuerId))[0];
    if (!row) throw new Problem(409, "no-active-key", "The demo issuer has no active key. Add one in the issuer console first.");
    k = { id: row.key_id, key: await importPrivate(decrypt<Jwk>(row.private_ct)) };
  }
  const holder = await generateP256(false);
  const type = typeByName("DegreeCredential")!;
  const jwt = await issueCredential({
    iss: `${config.publicUrl}/issuers/${issuerId}`, ts_issuer_id: issuerId, ts_schema_id: type.schemaId, vct: type.vct, iat: nowSec(), nbf: nowSec(), cnf: { jwk: await publicJwk(holder.publicKey) },
    status: { status_list: { idx: HIGH_INDEX, uri: listUri(issuerId, "revocation") } }, ts_suspension: { idx: HIGH_INDEX, uri: listUri(issuerId, "suspension") },
    achievement: { type: "Degree", name: "Bachelor of Technology", field: "Computer Science" }, credentialSubject: { name: "Lab Student", graduationYear: 2026, cgpa: 6.1 },
  }, ["name", "graduationYear", "cgpa"], makeKid(issuerId, k.id), k.key);
  let anchor: Envelope["anchor"] = null;
  if (o.anchorWith) {
    const leafSalt = randomToken(16);
    const { root, proofs } = buildTree([await leafOf(issuerJwtOf(jwt), leafSalt)]);
    const r = await send(o.anchorWith, { to: deployment.addresses.anchorRegistry, data: encodeFunctionData({ abi: AnchorRegistry.abi, functionName: "anchorBatch", args: [issuerId, root, k.id] }) })
      .catch(() => { throw new Problem(409, "issuer-not-active", "The demo issuer can't publish right now, probably because it is suspended. Reinstate it first."); });
    anchor = { chainId: config.chainId, anchorRegistry: deployment.addresses.anchorRegistry, batchId: Number(BigInt(r.logs[0].topics[1]!)), leafSalt, proof: proofs[0] };
  }
  const show = async (claims: string[], nonce: string, aud: string): Promise<Envelope> => ({ format: "trustseal-presentation/v1", sd_jwt: await present(jwt, claims, holder.privateKey, aud, nonce), anchor });
  return { show, key: k };
}
const selfMade = async () => { const p = await generateP256(true); return { id: keccak256(stringToBytes(token())), key: p.privateKey }; };

const attacks: Record<string, () => Promise<any>> = {
  "fake-issuer": async () => { const n = token(); return runVerify(await (await make(FAKE, { key: await selfMade() })).show(["name"], n, "lab"), { expected: { nonce: n, aud: "lab" } }); },
  "stolen-identity": async () => { const n = token(); const real = (await activeKeys(EIT))[0]; return runVerify(await (await make(EIT, { key: { id: real?.key_id ?? (`0x${"1".repeat(64)}` as Hex), key: (await selfMade()).key } })).show(["name"], n, "lab"), { expected: { nonce: n, aud: "lab" } }); },
  "out-of-scope": async () => { const n = token(); return runVerify(await (await make(SKILL, { anchorWith: DEMO_KEYS[5] })).show(["name"], n, "lab"), { expected: { nonce: n, aud: "lab" } }); },
  tampered: async () => {
    const n = token();
    const env = await (await make(EIT, { anchorWith: DEMO_KEYS[4] })).show(["cgpa"], n, "lab");
    const parts = env.sd_jwt.split("~");
    const [salt, key] = JSON.parse(Buffer.from(parts[1], "base64url").toString());
    parts[1] = Buffer.from(JSON.stringify([salt, key, 9.8])).toString("base64url");
    return runVerify({ ...env, sd_jwt: parts.join("~") }, { expected: { nonce: n, aud: "lab" } });
  },
  replay: async () => { const env = await (await make(EIT, { anchorWith: DEMO_KEYS[4] })).show(["name"], token(), "lab-first-request"); return runVerify(env, { expected: { nonce: token(), aud: "lab-second-request" } }); },
  unanchored: async () => { const n = token(); return runVerify(await (await make(EIT, {})).show(["name"], n, "lab"), { expected: { nonce: n, aud: "lab" } }); },
  "stale-status-list": async () => {
    const n = token();
    const m = await make(EIT, { anchorWith: DEMO_KEYS[4] });
    const old = await signStatusList(listUri(EIT, "revocation"), 0, makeBits([]), makeKid(EIT, m.key.id), m.key.key);
    return runVerify(await m.show(["name"], n, "lab"), { expected: { nonce: n, aud: "lab" }, fetchStatusList: async (u) => (u.includes("/revocation/") ? old : fetchOwnList(u)) });
  },
  genuine: async () => { const n = token(); return runVerify(await (await make(EIT, { anchorWith: DEMO_KEYS[4] })).show(["name", "graduationYear"], n, "lab"), { expected: { nonce: n, aud: "lab" }, requiredClaims: ["graduationYear"] }); },
};
let queue: Promise<unknown> = Promise.resolve();
// Browsers reach the demo chain through here, so the chain itself (and its admin commands) stays private.
const RPC = new Set(["eth_blockNumber", "eth_call", "eth_chainId", "eth_estimateGas", "eth_feeHistory", "eth_gasPrice", "eth_getBalance", "eth_getBlockByHash", "eth_getBlockByNumber", "eth_getCode", "eth_getLogs", "eth_getTransactionByHash", "eth_getTransactionCount", "eth_getTransactionReceipt", "eth_maxPriorityFeePerGas", "eth_sendRawTransaction", "net_version", "web3_clientVersion"]);
export function labRoutes(app: FastifyInstance) {
  app.post("/rpc", async (req) => {
    needDemo();
    const calls = (Array.isArray(req.body) ? req.body : [req.body]) as { id?: unknown; method?: string }[];
    if (calls.length > 50) throw new Problem(400, "invalid-request", "Too many calls at once");
    const refused = calls.find((c) => !RPC.has(String(c?.method)));
    if (refused) return { jsonrpc: "2.0", id: refused.id ?? null, error: { code: -32601, message: "Method not available" } };
    return (await fetch(config.rpcUrl, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(req.body) })).json();
  });
  app.post("/demo/attacks/:name", async (req) => {
    needDemo();
    const { name } = req.params as { name: string };
    if (!Object.hasOwn(attacks, name)) throw notFound("That scenario");
    const run = queue.then(attacks[name]); // one at a time, so demo accounts never reuse a transaction number
    queue = run.catch(() => {});
    return run;
  });
}

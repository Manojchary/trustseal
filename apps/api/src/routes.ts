import { createHash } from "node:crypto";
import { resolveTxt } from "node:dns/promises";
import {
  AnchorRegistry, CREDENTIAL_TYPES, StatusRegistry, TrustRegistry, typeByName, typeByVct, verifyEs256, verifyPresentation, decodeJwt, sha256Hex, nowSec, ACTIONS,
  type Action, type Envelope, type Jwk, type Purpose,
} from "@trustseal/verify";
import type { FastifyInstance } from "fastify";
import { encodeAbiParameters, encodeFunctionData, getAddress, type Hex } from "viem";
import { z } from "zod";
import { config, DEMO, DEMO_KEYS } from "./config";
import { decrypt, encrypt, hashHex, lookup, token } from "./crypto";
import { parseCsv } from "./csv";
import { audit, one, q, tx, verifyAudit } from "./db";
import { bad, body, need, needCouncil, needIssuer, needVerifier, notFound, Problem, session, uuidParam } from "./http";
import { createRecord, draftErrors, issuable, issuerIdOf, listState, newKey, prepareBatch, prepareList, publishedList, signRecord, typeNames, type Draft } from "./issuing";
import { mailEnabled } from "./mail";
import { sendInvite } from "./invites";
import { makeReceipt, readReceipt, receiptJwk } from "./receipts";
import { PERSONAS } from "./personas";
import { allEvents, chain, deployment, scopesOf, sync } from "./registry";

export const REASONS = ["ACCREDITATION_VERIFIED", "ACCREDITATION_LAPSED", "FRAUD_INVESTIGATION", "FRAUD_CONFIRMED", "KEY_INCIDENT", "REGULATOR_ORDER", "ISSUER_REQUEST", "ADMINISTRATIVE"] as const;
export const STATUS_REASONS = ["ISSUED_IN_ERROR", "AWARD_WITHDRAWN", "FRAUD", "UNDER_INQUIRY", "HOLDER_REQUEST", "KEY_INCIDENT", "REPLACED", "OTHER"] as const;
const hex32 = z.string().regex(/^0x[0-9a-fA-F]{64}$/).transform((s) => s.toLowerCase() as Hex);
const b32 = { type: "bytes32" } as const, u64 = { type: "uint64" } as const, addr = { type: "address" } as const;
const isoDay = (v: any) => (v ? new Date(v).toISOString() : null);

async function storeReason(r: { category: string; narrative: string; sensitive?: boolean; evidence?: string[] }) {
  const text = JSON.stringify({ category: r.category, narrative: r.narrative, evidence: r.evidence ?? [], sensitive: !!r.sensitive });
  const hash = (await sha256Hex(text)) as Hex;
  await q("insert into reasons values ($1,$2) on conflict do nothing", [hash, JSON.stringify({ category: r.category, narrative: r.narrative, evidence: r.evidence ?? [], sensitive: !!r.sensitive })]);
  return hash;
}
const Domain = z.string().trim().toLowerCase().max(253).regex(/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/, "Enter a domain such as college.ac.in");
const Reason = z.object({ category: z.enum(REASONS), narrative: z.string().trim().min(20, "Explain the reason in at least 20 characters").max(2000), sensitive: z.boolean().optional() });
const trTx = (functionName: any, args: any) => ({ to: deployment.addresses.trustRegistry, data: encodeFunctionData({ abi: TrustRegistry.abi, functionName, args } as any) });

/** Used by the API and the demo lab: reads only our own published lists, so a credential can't point the server at other hosts. */
export async function fetchOwnList(uri: string) {
  const m = new RegExp(`^${config.publicUrl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/v1/status/(0x[0-9a-f]{64})/(revocation|suspension)/1$`).exec(uri);
  const row = m && (await publishedList(m[1] as Hex, m[2] as Purpose));
  if (!row) throw new Error("Status list unavailable");
  return row.jwt;
}
export const runVerify = (envelope: Envelope, opts: Partial<Parameters<typeof verifyPresentation>[0]> = {}) =>
  verifyPresentation({ envelope, chain, chainId: config.chainId, anchorRegistry: deployment.addresses.anchorRegistry, fetchStatusList: fetchOwnList, ...opts });

/** The same person always gets the same token for a domain, so a DNS record they added keeps working. */
const dnsToken = (userId: string, domain: string) => lookup(`dns:${userId}:${domain}`).slice(0, 40);
/** True once the domain's TXT record shows our token. */
async function ownsDomain(domain: string, token: string) {
  // Names under .example can never be registered, so only the local demo accepts them without a lookup.
  if (DEMO && domain.endsWith(".example")) return true;
  const find = (host: string) => resolveTxt(host).then((r) => r.some((p) => p.join("").trim() === `trustseal-verify=${token}`), () => false);
  if (!(await find(domain))) throw new Problem(422, "txt-not-found", "We couldn't find the TXT record yet. DNS changes can take a while; try again in a few minutes.");
  return true;
}
export const EnvelopeSchema = z.object({ format: z.literal("trustseal-presentation/v1"), sd_jwt: z.string().max(50_000), anchor: z.any() });
export const issuerInfo = async (id?: string) => (id ? ((await one("select legal_name as name, domain from orgs where issuer_id=$1", [id])) ?? null) : null);

export function routes(app: FastifyInstance) {
  app.get("/config", async () => ({
    chainId: config.chainId, addresses: deployment.addresses, deploymentId: deployment.deploymentId, publicUrl: config.publicUrl, explorerTx: config.explorerTx, demo: DEMO, mail: mailEnabled,
    rpcUrl: config.publicRpcUrl, types: CREDENTIAL_TYPES, reasons: REASONS, statusReasons: STATUS_REASONS,
    personas: DEMO ? PERSONAS.map(({ email, key, ...p }) => ({ ...p, walletKey: key === undefined ? null : DEMO_KEYS[key] })) : [],
  }));

  // ───────── Organizations and applications ─────────
  app.post("/orgs", async (req) => {
    const s = await need(req);
    const o = body(req, z.object({ kind: z.enum(["issuer", "verifier"]), legalName: z.string().trim().min(3).max(200), domain: Domain.optional() }));
    if (o.kind === "issuer" && !o.domain) throw bad("A domain is required");
    if (await one("select 1 from orgs o join memberships m on m.org_id=o.id where m.user_id=$1 and o.kind=$2", [s.userId, o.kind])) throw new Problem(409, "already-registered", "You already belong to an organization of this kind.");
    if (o.kind === "issuer") {
      if (await one("select 1 from orgs where domain=$1 and kind='issuer' and domain_verified_at is not null", [o.domain])) throw new Problem(409, "domain-taken", "That domain is already registered.");
      // Someone who never proved they own the domain can't keep the real owner out.
      await q("delete from orgs where domain=$1 and kind='issuer' and domain_verified_at is null", [o.domain]);
    }
    const org = (await one("insert into orgs (kind,legal_name,domain,domain_token,issuer_id) values ($1,$2,$3,$4,$5) returning *", [o.kind, o.legalName, o.domain ?? null, o.domain ? dnsToken(s.userId, o.domain) : null, o.kind === "issuer" ? issuerIdOf(o.domain!) : null]))!;
    await q("insert into memberships values ($1,$2,$3)", [s.userId, org.id, o.kind === "issuer" ? "issuer_admin" : "verifier"]);
    await audit(s.userId, "org.created", org.id, { kind: o.kind });
    return { id: org.id, issuerId: org.issuer_id };
  });
  app.get("/issuers/:issuerId/setup", async (req) => {
    const { org } = await needIssuer(req);
    const a = await one("select id,status,decision_note,evidence,evidence_hash,schema_ids,admin_address,created_at from applications where org_id=$1 order by created_at desc limit 1", [org.id]);
    return { legalName: org.legal_name, domain: org.domain, domainVerified: !!org.domain_verified_at, txtRecord: `trustseal-verify=${org.domain_token}`, application: a ?? null };
  });
  app.post("/issuers/:issuerId/domain/verify", async (req) => {
    const { org, s } = await needIssuer(req, true);
    if (org.domain_verified_at) return { ok: true };
    await ownsDomain(org.domain, org.domain_token);
    await q("update orgs set domain_verified_at=now() where id=$1", [org.id]);
    await audit(s.userId, "org.domain_verified", org.id);
    return { ok: true };
  });
  app.get("/verifier/org", async (req) => { const { org } = await needVerifier(req); return { name: org.legal_name, verified: org.verified, domain: org.domain, txtRecord: org.domain_token ? `trustseal-verify=${org.domain_token}` : null }; });
  app.post("/verifier/domain", async (req) => {
    const { s, org } = await needVerifier(req);
    const { domain } = body(req, z.object({ domain: Domain }));
    if (org.verified) throw bad("Your organization is already confirmed.");
    await q("update orgs set domain=$2, domain_token=$3, domain_verified_at=null where id=$1", [org.id, domain, dnsToken(s.userId, domain)]);
    return { ok: true };
  });
  app.post("/verifier/domain/check", async (req) => {
    const { s, org } = await needVerifier(req);
    if (!org.domain) throw bad("Enter your domain first");
    await ownsDomain(org.domain, org.domain_token);
    if (!(await one("update orgs set domain_verified_at=now(), verified=true where id=$1 and not exists (select 1 from orgs o where o.domain=$2 and o.kind='verifier' and o.domain_verified_at is not null and o.id<>$1) returning id", [org.id, org.domain]))) throw new Problem(409, "domain-taken", "Another verifier has already confirmed that domain.");
    await audit(s.userId, "org.domain_verified", org.id);
    return { ok: true };
  });
  app.get("/issuers/:issuerId/members", async (req) => {
    const { org, s } = await needIssuer(req, true);
    return (await q("select u.id, u.email_ct, u.display_name, m.role from memberships m join users u on u.id=m.user_id where m.org_id=$1 order by m.role, u.created_at", [org.id])).map((u) => ({ id: u.id, email: decrypt<string>(u.email_ct), name: u.display_name, role: u.role, you: u.id === s.userId }));
  });
  app.post("/issuers/:issuerId/members/:id/remove", async (req) => {
    const { org, s } = await needIssuer(req, true);
    const id = uuidParam(req);
    if (id === s.userId) throw bad("You can't remove yourself. Ask another admin to do it.");
    if (!(await one("delete from memberships where user_id=$1 and org_id=$2 returning user_id", [id, org.id]))) throw notFound("That person");
    await audit(s.userId, "org.member_removed", id);
    return { ok: true };
  });
  app.post("/issuers/:issuerId/members", async (req) => {
    const { org, s } = await needIssuer(req, true);
    const { email, role } = body(req, z.object({ email: z.email(), role: z.enum(["issuer_staff", "issuer_admin"]) }));
    const { userFor } = await import("./auth");
    const u = await userFor(email);
    await tx(async (t) => { await t("delete from memberships where user_id=$1 and org_id=$2 and $1<>$3", [u.id, org.id, s.userId]); await t("insert into memberships values ($1,$2,$3) on conflict do nothing", [u.id, org.id, role]); });
    await audit(s.userId, "org.member_added", u.id, { role });
    return { ok: true };
  });
  app.post("/issuers/:issuerId/application", { bodyLimit: 45 * 1024 * 1024 }, async (req) => {
    const { org, s, issuerId } = await needIssuer(req, true);
    if (!org.domain_verified_at) throw bad("Verify your domain first");
    if (!s.wallet) throw bad("Connect the wallet that will act for this issuer first");
    if (await one("select 1 from applications where org_id=$1 and status in ('submitted','approved')", [org.id])) throw new Problem(409, "already-applied", "An application is already open or approved.");
    const a = body(req, z.object({
      types: z.array(z.string().refine((t) => typeNames.includes(t))).min(1, "Choose at least one credential type"),
      evidence: z.array(z.object({ name: z.string().min(1).max(200), mime: z.enum(["application/pdf", "image/png"]), base64: z.string() })).min(1, "Attach at least one evidence file").max(3),
    }));
    const files = a.evidence.map((f) => {
      const buf = Buffer.from(f.base64, "base64");
      const magic = f.mime === "application/pdf" ? buf.subarray(0, 4).toString() === "%PDF" : buf.subarray(0, 8).toString("hex") === "89504e470d0a1a0a";
      if (!magic) throw bad(`${f.name} isn't a valid PDF or PNG`);
      if (buf.length > 10 * 1024 * 1024) throw bad(`${f.name} is larger than 10 MB`);
      return { ...f, sha256: createHash("sha256").update(buf).digest("hex"), size: buf.length };
    });
    const { keyId } = await newKey(issuerId);
    const evidence = files.map(({ name, sha256, size }) => ({ name, sha256, size }));
    const row = (await one("insert into applications (org_id,admin_address,key_id,schema_ids,evidence,evidence_hash) values ($1,$2,$3,$4,$5,$6) returning id",
      [org.id, s.wallet, keyId, JSON.stringify([...new Set(a.types)]), JSON.stringify(evidence), hashHex(JSON.stringify(evidence.map((e) => e.sha256)))]))!;
    for (const f of files) await q("insert into evidence_files (application_id,name,mime,content_ct) values ($1,$2,$3,$4)", [row.id, f.name, f.mime, encrypt(f.base64)]);
    await audit(s.userId, "application.submitted", row.id, { types: a.types });
    return { id: row.id };
  });

  // ───────── Council ─────────
  const describe = async (p: Awaited<ReturnType<typeof chain.getProposals>>[number]) => {
    const { decodeAbiParameters } = await import("viem");
    const name = async (id: string) => { const o = await one("select legal_name, domain from orgs where issuer_id=$1", [id.toLowerCase()]); return o ? `${o.legal_name} (${o.domain})` : id; };
    try {
      if (p.action === "APPROVE_ISSUER") return `Authorize ${await name(`0x${p.data.slice(66, 130)}`)}`;
      if (p.action === "ADD_COUNCIL_MEMBER" || p.action === "REMOVE_COUNCIL_MEMBER") return `${p.action === "ADD_COUNCIL_MEMBER" ? "Add" : "Remove"} Council member ${decodeAbiParameters([addr], p.data)[0]}`;
      if (p.action === "SET_THRESHOLD") return `Require ${Number(BigInt(p.data))} approvals`;
      const who = await name(p.data.slice(0, 66));
      if (p.action === "ADD_SCOPE" || p.action === "REMOVE_SCOPE") {
        const t = CREDENTIAL_TYPES.find((c) => c.schemaId === `0x${p.data.slice(66)}`)?.title ?? "type";
        return p.action === "ADD_SCOPE" ? `Let ${who} issue: ${t}` : `Stop ${who} issuing: ${t}`;
      }
      const at = (n: string) => new Date(Number(BigInt(`0x${n}`)) * 1000).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "medium", timeZone: "Asia/Kolkata" });
      if (p.action === "REVOKE_ISSUER") return `Revoke ${who}, effective from ${at(p.data.slice(66))} IST`;
      if (p.action === "COMPROMISE_KEY") return `Record a key compromise for ${who}: key ${`0x${p.data.slice(66, 130)}`.slice(0, 12)}…, compromised since ${at(p.data.slice(130))} IST`;
      if (p.action === "ROTATE_ADMIN") return `Change the admin wallet of ${who} to ${getAddress(`0x${p.data.slice(-40)}`)}`;
      return `${{ SUSPEND_ISSUER: "Suspend", REINSTATE_ISSUER: "Reinstate" }[p.action as string]} ${who}`;
    } catch { return p.action.replaceAll("_", " ").toLowerCase(); }
  };
  app.get("/council/queue", async (req) => {
    await needCouncil(req);
    await sync();
    const [council, proposals, applications] = await Promise.all([
      chain.getCouncil(), chain.getProposals(),
      q("select a.id,a.status,a.schema_ids,a.evidence,a.evidence_hash,a.admin_address,a.created_at,a.decision_note,o.legal_name,o.domain,o.issuer_id from applications a join orgs o on o.id=a.org_id order by a.created_at desc limit 50"),
    ]);
    const files = await q("select id,application_id,name from evidence_files");
    return {
      council, now: nowSec(),
      proposals: await Promise.all(proposals.map(async ({ data, ...p }) => ({ ...p, summary: await describe({ data, ...p }), reason: (await one("select doc from reasons where hash=$1", [p.reasonHash]))?.doc ?? null, issuerId: p.action === "APPROVE_ISSUER" ? `0x${data.slice(66, 130)}` : null }))),
      applications: applications.map((a) => ({ ...a, files: files.filter((f) => f.application_id === a.id) })),
    };
  });
  app.get("/council/evidence/:id", async (req, reply) => {
    await needCouncil(req);
    const f = await one("select * from evidence_files where id=$1", [uuidParam(req)]);
    if (!f) throw notFound("That file");
    return reply.header("content-disposition", `attachment; filename*=UTF-8''${encodeURIComponent(f.name)}`).header("x-content-type-options", "nosniff").type(f.mime).send(Buffer.from(decrypt<string>(f.content_ct), "base64"));
  });
  app.post("/council/applications/:id/propose", async (req) => {
    const s = await needCouncil(req);
    const { reason, types } = body(req, z.object({ reason: Reason, types: z.array(z.string()).min(1).optional() }));
    const a = await one("select a.*, o.issuer_id, o.legal_name, o.domain from applications a join orgs o on o.id=a.org_id where a.id=$1 and a.status='submitted'", [uuidParam(req)]);
    if (!a) throw notFound("That application");
    const chosen = (types ?? a.schema_ids).filter((t: string) => a.schema_ids.includes(t));
    if (!chosen.length) throw bad("Choose at least one requested type");
    const key = (await one("select public_key from issuer_keys where key_id=$1", [a.key_id]))!;
    const metadata = JSON.stringify({ name: a.legal_name, domain: a.domain });
    const data = encodeAbiParameters([{ type: "tuple", components: [
      { name: "issuerId", ...b32 }, { name: "admin", ...addr }, { name: "schemaIds", type: "bytes32[]" }, { name: "keyId", ...b32 }, { name: "alg", type: "uint8" },
      { name: "publicKey", type: "bytes" }, { name: "metadataHash", ...b32 }, { name: "metadataURI", type: "string" }] }],
      [{ issuerId: a.issuer_id, admin: a.admin_address, schemaIds: chosen.map((t: string) => typeByName(t)!.schemaId), keyId: a.key_id, alg: 1, publicKey: key.public_key, metadataHash: (await sha256Hex(metadata)) as Hex, metadataURI: `${config.publicUrl}/v1/issuers/${a.issuer_id}/metadata` }]);
    const reasonHash = await storeReason({ ...reason, evidence: a.evidence.map((e: any) => e.sha256) });
    await audit(s.userId, "council.proposed", a.id, { action: "APPROVE_ISSUER", reasonHash });
    return { tx: trTx("propose", [0, data, reasonHash]) };
  });
  app.post("/council/applications/:id/reject", async (req) => {
    const s = await needCouncil(req);
    const { reason } = body(req, z.object({ reason: Reason }));
    const a = await one("update applications set status='rejected', decision_note=$2 where id=$1 and status='submitted' returning id", [uuidParam(req), reason.narrative]);
    if (!a) throw notFound("That application");
    await audit(s.userId, "application.rejected", a.id, { category: reason.category });
    return { ok: true };
  });
  app.post("/council/proposals", async (req) => {
    const s = await needCouncil(req);
    const p = body(req, z.object({
      action: z.enum(ACTIONS), reason: Reason, issuerId: hex32.optional(), type: z.string().optional(), keyId: hex32.optional(),
      at: z.number().int().positive().optional(), address: z.string().regex(/^0x[0-9a-fA-F]{40}$/).optional(), threshold: z.number().int().min(1).max(15).optional(),
    }));
    const req1 = <T>(v: T | undefined, label: string): T => { if (v === undefined) throw bad(`${label} is required`); return v; };
    const issuer = () => req1(p.issuerId, "Issuer");
    const encode: Record<Exclude<Action, "APPROVE_ISSUER">, () => Hex> = {
      ADD_SCOPE: () => encodeAbiParameters([b32, b32], [issuer(), req1(typeByName(p.type ?? "")?.schemaId, "Credential type")]),
      REMOVE_SCOPE: () => encodeAbiParameters([b32, b32], [issuer(), req1(typeByName(p.type ?? "")?.schemaId, "Credential type")]),
      SUSPEND_ISSUER: () => encodeAbiParameters([b32], [issuer()]),
      REINSTATE_ISSUER: () => encodeAbiParameters([b32], [issuer()]),
      REVOKE_ISSUER: () => encodeAbiParameters([b32, u64], [issuer(), BigInt(req1(p.at, "Effective time"))]),
      COMPROMISE_KEY: () => encodeAbiParameters([b32, b32, u64], [issuer(), req1(p.keyId, "Key"), BigInt(req1(p.at, "Compromise time"))]),
      ROTATE_ADMIN: () => encodeAbiParameters([b32, addr], [issuer(), getAddress(req1(p.address, "New admin address"))]),
      ADD_COUNCIL_MEMBER: () => encodeAbiParameters([addr], [getAddress(req1(p.address, "Member address"))]),
      REMOVE_COUNCIL_MEMBER: () => encodeAbiParameters([addr], [getAddress(req1(p.address, "Member address"))]),
      SET_THRESHOLD: () => encodeAbiParameters([{ type: "uint8" }], [req1(p.threshold, "Threshold")]),
    };
    if (p.action === "APPROVE_ISSUER") throw bad("Approve issuers from their application");
    if (p.at && p.at > nowSec()) throw bad("The time can't be in the future");
    const data = encode[p.action]();
    const reasonHash = await storeReason(p.reason);
    await audit(s.userId, "council.proposed", p.issuerId ?? null, { action: p.action, reasonHash });
    return { tx: trTx("propose", [ACTIONS.indexOf(p.action), data, reasonHash]) };
  });
  for (const step of ["approve", "execute"] as const)
    app.post(`/council/proposals/:id/${step}`, async (req) => {
      const s = await needCouncil(req);
      const id = z.coerce.number().int().positive().parse((req.params as any).id);
      await audit(s.userId, `council.${step}`, String(id));
      return { tx: trTx(step, [BigInt(id)]) };
    });

  // ───────── Issuer console ─────────
  app.get("/issuers/:issuerId/dashboard", async (req) => {
    const { issuerId, org } = await needIssuer(req);
    await sync();
    const iss = await chain.getIssuer(issuerId);
    if (iss.status === "NONE") return { status: "NONE", name: org.legal_name };
    const [scopes, keys, held, lists, counts, templates, records, batches] = await Promise.all([
      scopesOf(issuerId), chain.getKeys(issuerId), q("select key_id, frozen from issuer_keys where issuer_id=$1", [issuerId]),
      Promise.all([listState(issuerId, "revocation"), listState(issuerId, "suspension")]),
      one("select count(*) filter (where state='invited')::int as invited, count(*) filter (where state='signed')::int as signed, count(*) filter (where state='anchored')::int as anchored, count(*) filter (where revoked)::int as revoked from credentials where issuer_id=$1", [issuerId]),
      q("select * from templates where issuer_id=$1 and not archived order by created_at", [issuerId]),
      q("select c.id,c.reference,c.holder_hint,c.state,c.revoked,c.suspended,c.status_reason,c.key_id,c.signed_at,c.created_at,c.claim_expires,c.mail_state,t.name as template,b.chain_batch_id,b.anchored_at from credentials c join templates t on t.id=c.template_id left join batches b on b.id=c.batch_id where c.issuer_id=$1 and ($2='' or c.reference ilike '%'||$2||'%') order by c.created_at desc limit 200", [issuerId, String((req.query as any).q ?? "").replace(/[%_\\]/g, "\\$&")]),
      q("select chain_batch_id,root,key_id,tx_hash,anchored_at,jsonb_array_length(records) as count from batches where issuer_id=$1 and chain_batch_id is not null order by chain_batch_id desc", [issuerId]),
    ]);
    return { ...iss, name: org.legal_name, domain: org.domain, role: org.role, scopes, keys: keys.map((k) => ({ ...k, held: held.some((h) => h.key_id === k.keyId), frozen: held.some((h) => h.key_id === k.keyId && h.frozen) })), lists, counts, templates, records, batches };
  });
  app.post("/issuers/:issuerId/templates", async (req) => {
    const { issuerId, s } = await needIssuer(req);
    const t = body(req, z.object({ type: z.string(), name: z.string().trim().min(3).max(80), achievement: z.string().trim().min(2).max(120), field: z.string().trim().min(2).max(120), disclosable: z.array(z.string()), validityDays: z.number().int().min(1).max(36500).nullable() }));
    const type = typeByName(t.type);
    if (!type) throw bad("Unknown credential type");
    if (!(await scopesOf(issuerId)).includes(type.name)) throw new Problem(403, "schema-out-of-scope", "Not authorized for this type.");
    if (await one("select 1 from templates where issuer_id=$1 and name=$2", [issuerId, t.name])) throw new Problem(409, "name-taken", "You already have a template with that name.");
    const row = await one("insert into templates (issuer_id,vct,name,achievement,field,disclosable,validity_days) values ($1,$2,$3,$4,$5,$6,$7) returning id",
      [issuerId, type.vct, t.name, t.achievement, t.field, JSON.stringify(type.claims.map((c) => c.key).filter((k) => t.disclosable.includes(k))), t.validityDays]);
    await audit(s.userId, "template.created", row!.id, { type: type.name });
    return row;
  });
  app.post("/issuers/:issuerId/templates/:id/archive", async (req) => {
    const { issuerId, s } = await needIssuer(req);
    const id = uuidParam(req);
    await q("update templates set archived=true where id=$1 and issuer_id=$2", [id, issuerId]);
    await audit(s.userId, "template.archived", id);
    return { ok: true };
  });
  async function issue(ctx: Awaited<ReturnType<typeof issuable>>, d: Draft) {
    const r = await createRecord(ctx.issuerId, ctx.t, d);
    const mail = await sendInvite(r, d.email, ctx.name);
    await audit(ctx.s.userId, "credential.invited", r.id, { template: ctx.t.id, emailed: !mail.claimUrl });
    return { id: r.id, reference: d.reference, ...mail };
  }
  app.post("/issuers/:issuerId/templates/:id/credentials", async (req) => {
    const ctx = await issuable(req, uuidParam(req));
    const d = body(req, z.object({ email: z.string(), reference: z.string(), claims: z.record(z.string(), z.string()) }));
    const errors = draftErrors(ctx.t.vct, d);
    if (errors.length) throw bad(errors.join(". "));
    return issue(ctx, d);
  });
  app.post("/issuers/:issuerId/templates/:id/csv", { bodyLimit: 3 * 1024 * 1024 }, async (req) => {
    const ctx = await issuable(req, uuidParam(req));
    const { csv } = body(req, z.object({ csv: z.string().min(1) }));
    const [head, ...rows] = parseCsv(csv);
    const claims = typeByVct(ctx.t.vct)!.claims, keys = claims.map((c) => c.key);
    const header = (head ?? []).map((h) => h.trim());
    const missing = ["email", "reference", ...claims.filter((c) => c.required).map((c) => c.key)].filter((k) => !header.includes(k));
    if (missing.length) throw bad(`The header row is missing: ${missing.join(", ")}`);
    if (rows.length > 500) throw bad("A file can have up to 500 rows");
    if (!rows.length) throw bad("The file has no rows");
    const issued = [], errors: { line: number; reasons: string[] }[] = [];
    for (const [i, r] of rows.entries()) {
      const cell = (k: string) => (r[header.indexOf(k)] ?? "").trim();
      const d = { email: cell("email"), reference: cell("reference"), claims: Object.fromEntries(keys.map((k) => [k, cell(k)])) };
      const reasons = r.length === header.length ? draftErrors(ctx.t.vct, d) : ["This row has the wrong number of columns"];
      if (reasons.length) errors.push({ line: i + 2, reasons });
      else issued.push(await issue(ctx, d));
    }
    return { issued, errors };
  });
  app.post("/issuers/:issuerId/credentials/:id/resend", async (req) => {
    const { issuerId, s, name } = await needIssuer(req);
    const t = token();
    const r = await one("update credentials set claim_hash=$3, claim_expires=now()+interval '7 days' where id=$1 and issuer_id=$2 and state='invited' and claims_ct is not null returning id, email_ct", [uuidParam(req), issuerId, hashHex(t)]);
    if (!r) throw bad("This invite can't be renewed. It was claimed, or its details have been erased. Issue the credential again.");
    await audit(s.userId, "credential.reinvited", r.id);
    const claimUrl = `${config.publicUrl}/claim/${t}`;
    return r.email_ct ? sendInvite({ id: r.id, claimUrl }, decrypt<string>(r.email_ct), name) : { claimUrl };
  });
  app.post("/issuers/:issuerId/batches/prepare", async (req) => {
    const { issuerId, s } = await needIssuer(req, true);
    if ((await chain.getIssuer(issuerId)).status !== "ACTIVE") throw new Problem(409, "issuer-not-active", "Publishing is paused because this issuer isn't active.");
    const b = await prepareBatch(issuerId);
    await audit(s.userId, "batch.prepared", issuerId, { root: b.root, count: b.count });
    return { ...b, tx: { to: deployment.addresses.anchorRegistry, data: encodeFunctionData({ abi: AnchorRegistry.abi, functionName: "anchorBatch", args: [issuerId, b.root, b.keyId] }) } };
  });
  app.post("/issuers/:issuerId/credentials/:id/status", async (req) => {
    const { issuerId, s } = await needIssuer(req);
    const { action, reason } = body(req, z.object({ action: z.enum(["revoke", "suspend", "unsuspend"]), reason: z.enum(STATUS_REASONS) }));
    const set = { revoke: "revoked=true", suspend: "suspended=true", unsuspend: "suspended=false" }[action];
    const r = await one(`update credentials set ${set}, status_reason=$3, status_changed_at=now() where id=$1 and issuer_id=$2 and state<>'invited' and not revoked returning id`, [uuidParam(req), issuerId, reason]);
    if (!r) throw bad("Only a claimed credential that isn't already revoked can be changed.");
    await audit(s.userId, `credential.${action}`, r.id, { reason });
    return { ok: true, purpose: action === "revoke" ? "revocation" : "suspension" };
  });
  app.post("/issuers/:issuerId/status-lists/:purpose/prepare", async (req) => {
    const { issuerId, s } = await needIssuer(req, true);
    const purpose = z.enum(["revocation", "suspension"]).parse((req.params as any).purpose);
    const l = await prepareList(issuerId, purpose);
    await audit(s.userId, "status_list.prepared", issuerId, { purpose, version: l.version, hash: l.hash });
    return { ...l, tx: { to: deployment.addresses.statusRegistry, data: encodeFunctionData({ abi: StatusRegistry.abi, functionName: "publish", args: [issuerId, l.slot, BigInt(l.version), l.hash, l.uri] }) } };
  });
  app.post("/issuers/:issuerId/keys", async (req) => {
    const { issuerId, s } = await needIssuer(req, true);
    if ((await chain.getIssuer(issuerId)).status !== "ACTIVE") throw new Problem(409, "issuer-not-active", "Only an active issuer can add keys.");
    const k = await newKey(issuerId);
    await audit(s.userId, "key.generated", k.keyId);
    return { keyId: k.keyId, tx: trTx("addKey", [issuerId, k.keyId, 1, k.publicKey]) };
  });
  app.post("/issuers/:issuerId/keys/:keyId/:step", async (req) => {
    const { issuerId, s } = await needIssuer(req, true);
    const { keyId, step } = z.object({ keyId: hex32, step: z.enum(["retire", "compromise"]) }).parse(req.params);
    if (!(await one("select 1 from issuer_keys where key_id=$1 and issuer_id=$2", [keyId, issuerId]))) throw notFound("That key");
    await audit(s.userId, `key.${step}`, keyId);
    if (step === "retire") return { tx: trTx("retireKey", [issuerId, keyId]) };
    await q("update issuer_keys set frozen=true where key_id=$1", [keyId]); // stop signing at once, before the chain confirms
    const reasonHash = await storeReason({ category: "KEY_INCIDENT", narrative: "The issuer reported this signing key as compromised.", evidence: [] });
    return { tx: trTx("markKeyCompromisedNow", [issuerId, keyId, reasonHash]) };
  });
  app.get("/issuers/:issuerId/audit", async (req) => {
    const { org, issuerId } = await needIssuer(req, true);
    const [entries, chainState] = await Promise.all([
      q("select id, at, action, target, row_hash, request_id from audit_log where target=$2 or actor in (select user_id::text from memberships where org_id=$1) order by id desc limit 100", [org.id, issuerId]), verifyAudit()]);
    return { entries, intact: chainState.ok };
  });

  // ───────── Holder ─────────
  const claimRow = async (t: string) => {
    const c = await one("select c.*, t.name as template, t.vct, t.achievement, t.field, t.disclosable, t.validity_days, o.legal_name, o.domain from credentials c join templates t on t.id=c.template_id join orgs o on o.issuer_id=c.issuer_id where c.claim_hash=$1", [hashHex(t)]);
    if (!c) throw notFound("That invite");
    if (c.state !== "invited" && !c.delivery_ct) throw new Problem(409, "already-claimed", "This credential has already been claimed.");
    if (c.state === "invited" && !c.claims_ct) throw new Problem(410, "invite-expired", `This invite expired. Ask ${c.legal_name} to issue it again.`);
    if (c.state === "invited" && new Date(c.claim_expires) < new Date()) throw new Problem(410, "invite-expired", `This invite expired. Ask ${c.legal_name} to resend.`);
    return c;
  };
  app.get("/claims/:token", async (req) => {
    const c = await claimRow((req.params as any).token);
    const s = await session(req);
    return { issuer: { name: c.legal_name, domain: c.domain, status: (await chain.getIssuer(c.issuer_id)).status }, type: typeByVct(c.vct)!.title, achievement: c.achievement, hint: c.holder_hint, signedIn: !!s, emailMatches: s?.emailHmac === c.holder_hmac };
  });
  const ownClaim = async (req: any) => {
    const s = await need(req), c = await claimRow(req.params.token);
    if (s.emailHmac !== c.holder_hmac || (c.holder_user && c.holder_user !== s.userId)) throw new Problem(403, "email-mismatch", "Sign in with the email this was sent to.");
    return { s, c };
  };
  app.post("/claims/:token/accept", async (req) => {
    const { c } = await ownClaim(req);
    const nonce = token();
    await q("update credentials set binding_nonce=$2 where id=$1", [c.id, nonce]);
    return { bindingNonce: nonce };
  });
  app.post("/claims/:token/bind", async (req) => {
    const { s, c } = await ownClaim(req);
    const { proof } = body(req, z.object({ proof: z.string().max(4000) }));
    let jwk: Jwk;
    try {
      const j = decodeJwt(proof);
      jwk = j.header.jwk;
      if (j.header.alg !== "ES256" || j.header.typ !== "trustseal-pop+jwt" || !c.binding_nonce || j.payload.nonce !== c.binding_nonce || j.payload.aud !== config.publicUrl || jwk.d || !(await verifyEs256(jwk, j.input, j.signature))) throw 0;
    } catch { throw bad("We couldn't confirm your wallet's key. Try again."); }
    let sdJwt: string;
    if (c.state === "invited") {
      sdJwt = await signRecord(c, c, jwk, s.userId);
      await audit(s.userId, "credential.claimed", c.id);
    } else {
      // Already signed, but the browser never confirmed it arrived. Only the key it was signed for can fetch it again.
      if (c.holder_key !== `${jwk.x}.${jwk.y}`) throw new Problem(409, "already-claimed", "This credential has already been claimed on another device.");
      sdJwt = decrypt<string>(c.delivery_ct);
    }
    return { recordId: c.id, sdJwt, issuer: { name: c.legal_name, domain: c.domain }, template: c.template };
  });
  app.post("/claims/:token/received", async (req) => {
    const s = await need(req);
    await q("update credentials set delivery_ct=null, binding_nonce=null where claim_hash=$1 and holder_user=$2", [hashHex((req.params as any).token), s.userId]);
    return { ok: true };
  });
  app.get("/wallet/credentials", async (req) => {
    const s = await need(req);
    await sync();
    const rows = await q("select c.*, b.chain_batch_id, b.anchored_at, x.state as reissue from credentials c left join batches b on b.id=c.batch_id left join reissues x on x.credential_id=c.id where c.holder_user=$1", [s.userId]);
    const lists = new Map<string, Promise<Set<number>>>();
    const live = (issuerId: Hex, p: Purpose) => {
      const k = issuerId + p;
      if (!lists.has(k)) lists.set(k, publishedList(issuerId, p).then((l) => new Set(l?.members ?? [])));
      return lists.get(k)!;
    };
    /** Why a credential no longer verifies even though it was never revoked itself. */
    const ended = async (r: any) => {
      if (r.state !== "anchored") return null;
      const at = Math.floor(+new Date(r.anchored_at) / 1000);
      const [iss, key] = await Promise.all([chain.getIssuer(r.issuer_id), chain.getKey(r.issuer_id, r.key_id)]);
      return key.compromisedAt && at >= key.compromisedAt ? "key" : iss.status === "REVOKED" && at >= iss.revokedEffectiveFrom ? "issuer" : null;
    };
    return Promise.all(rows.map(async (r) => ({
      reissue: r.reissue, ended: await ended(r), recordId: r.id, state: r.state, anchoredAt: isoDay(r.anchored_at), reason: r.status_reason, changedAt: isoDay(r.status_changed_at),
      revoked: (await live(r.issuer_id, "revocation")).has(r.status_index), suspended: (await live(r.issuer_id, "suspension")).has(r.status_index),
      issuerStatus: (await chain.getIssuer(r.issuer_id)).status,
      anchor: r.state === "anchored" ? { chainId: config.chainId, anchorRegistry: deployment.addresses.anchorRegistry, batchId: Number(r.chain_batch_id), leafSalt: r.leaf_salt, proof: r.proof } : null,
    })));
  });

  // ───────── Verifier ─────────
  app.post("/presentation-requests", async (req) => {
    const { s, org } = await needVerifier(req);
    const r = body(req, z.object({ type: z.string(), claims: z.array(z.object({ name: z.string(), required: z.boolean() })).min(1, "Ask for at least one detail"), purpose: z.string().trim().min(10, "Describe the purpose in at least 10 characters").max(200), expiresInSec: z.number().int().min(60).max(86400).default(600) }));
    const type = typeByName(r.type);
    if (!type || r.claims.some((c) => !type.claims.some((x) => x.key === c.name)) || new Set(r.claims.map((c) => c.name)).size !== r.claims.length) throw bad("That credential type doesn't have those details.");
    const row = (await one("insert into requests (org_id,created_by,vct,claims,purpose,nonce,expires_at) values ($1,$2,$3,$4,$5,$6,now()+make_interval(secs=>$7)) returning id,expires_at", [org.id, s.userId, type.vct, JSON.stringify(r.claims), r.purpose, token(), r.expiresInSec]))!;
    await audit(s.userId, "request.created", row.id, { type: type.name, claims: r.claims.map((c) => c.name) });
    return { id: row.id, url: `${config.publicUrl}/r/${row.id}`, expiresAt: row.expires_at };
  });
  const audOf = (id: string) => `${config.publicUrl}/v1/presentation-requests/${id}`;
  app.get("/presentation-requests/:id", async (req) => {
    const r = await one("select r.*, o.legal_name, o.verified from requests r join orgs o on o.id=r.org_id where r.id=$1", [uuidParam(req)]);
    if (!r) throw notFound("That request");
    // The employer who opens their own link is sent to its result, so tell the page who they are.
    const s = await session(req), open = r.state === "open" && new Date(r.expires_at) > new Date();
    const mine = !!s && !!(await one("select 1 from memberships where org_id=$1 and user_id=$2", [r.org_id, s.userId]));
    if (mine && !open) return { id: r.id, mine, open };
    if (r.state !== "open") throw new Problem(409, "request-already-used", "This request has already been answered.");
    if (new Date(r.expires_at) < new Date()) throw new Problem(410, "request-expired", "This request expired. Ask the verifier for a new QR.");
    return { id: r.id, mine, open, verifier: { name: r.legal_name, verified: r.verified }, vct: r.vct, claims: r.claims, purpose: r.purpose, nonce: r.nonce, aud: audOf(r.id), expiresAt: r.expires_at };
  });
  app.post("/presentation-requests/:id/response", { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } }, async (req) => {
    const envelope = body(req, EnvelopeSchema) as Envelope;
    const r = await one("update requests set state='responded' where id=$1 and state='open' and expires_at>now() returning *", [uuidParam(req)]);
    if (!r) throw new Problem(409, "request-already-used", "This request has expired or was already answered.");
    const outcome = await runVerify(envelope, { expected: { nonce: r.nonce, aud: audOf(r.id) }, vct: r.vct, requiredClaims: r.claims.filter((c: any) => c.required).map((c: any) => c.name) })
      .catch(async (e) => { await q("update requests set state='open' where id=$1", [r.id]); throw e; });
    // An outage isn't an answer: reopen the request so the holder can try again.
    if (outcome.result === "UNABLE_TO_VERIFY") await q("update requests set state='open' where id=$1", [r.id]);
    else {
      const { disclosed, ...rest } = outcome;
      await q("insert into results (request_id,outcome,disclosed_names,private_ct,delete_after) values ($1,$2,$3,$4,now()+interval '24 hours')", [r.id, JSON.stringify(rest), JSON.stringify(Object.keys(disclosed)), encrypt({ disclosed, envelope })]);
      await audit("holder", "request.answered", r.id, { result: outcome.result, claims: Object.keys(disclosed) });
    }
    return { result: outcome.result, headline: outcome.headline };
  });
  app.get("/presentation-requests/:id/result", async (req) => {
    const { org } = await needVerifier(req);
    const r = await one("select r.*, x.outcome, x.private_ct, x.delete_after, x.disclosed_names from requests r left join results x on x.request_id=r.id where r.id=$1 and r.org_id=$2", [uuidParam(req), org.id]);
    if (!r) throw notFound("That request");
    const base = { id: r.id, type: typeByVct(r.vct)!.title, vct: r.vct, purpose: r.purpose, claims: r.claims, url: `${config.publicUrl}/r/${r.id}`, expiresAt: r.expires_at, expired: new Date(r.expires_at) < new Date() };
    if (!r.outcome) return { ...base, state: "waiting" };
    const priv = r.private_ct ? decrypt<{ disclosed: object; envelope: Envelope }>(r.private_ct) : null;
    return { ...base, state: "done", outcome: { ...r.outcome, disclosed: priv?.disclosed ?? {} }, envelope: priv?.envelope ?? null, expected: { nonce: r.nonce, aud: audOf(r.id) }, purged: !priv, deleteAfter: r.delete_after, issuer: await issuerInfo(r.outcome.issuerId) };
  });
  app.get("/presentation-requests/:id/receipt", async (req) => {
    const { org } = await needVerifier(req);
    if (!(await one("select 1 from requests r join results x on x.request_id=r.id where r.id=$1 and r.org_id=$2", [uuidParam(req), org.id]))) throw notFound("That receipt");
    return makeReceipt(uuidParam(req));
  });
  app.get("/receipt-key", receiptJwk);
  app.post("/receipts/verify", async (req) => {
    const r = await readReceipt(body(req, z.object({ receipt: z.string().max(20_000) })).receipt);
    if (!r) throw bad("This receipt wasn't issued by this TrustSeal server, or it was changed.");
    return r;
  });
  app.get("/verifier/history", async (req) => {
    const { org } = await needVerifier(req);
    return (await q("select r.id,r.vct,r.created_at,r.state,r.expires_at,x.outcome->>'result' as result,x.outcome->>'issuerId' as issuer_id,o.legal_name as issuer from requests r left join results x on x.request_id=r.id left join orgs o on o.issuer_id=x.outcome->>'issuerId' where r.org_id=$1 order by r.created_at desc limit 100", [org.id])).map((r) => ({ ...r, type: typeByVct(r.vct)!.title }));
  });
  app.post("/verify", { config: { rateLimit: { max: 60, timeWindow: "1 minute" } } }, async (req) => {
    const out = await runVerify(body(req, EnvelopeSchema) as Envelope);
    return { ...out, issuer: await issuerInfo(out.issuerId) };
  });

  // ───────── Public registry ─────────
  app.get("/status/:issuerId/:purpose/:seq", async (req, reply) => {
    const { issuerId, purpose, seq } = req.params as any;
    const l = /^0x[0-9a-f]{64}$/.test(issuerId) && (purpose === "revocation" || purpose === "suspension") && seq === "1" ? await publishedList(issuerId, purpose) : null;
    if (!l) throw notFound("That status list");
    return reply.header("cache-control", "no-cache").header("access-control-allow-origin", "*").type("application/statuslist+jwt").send(l.jwt);
  });
  app.get("/issuers/:issuerId/metadata", async (req, reply) => {
    const o = await one("select legal_name, domain from orgs where issuer_id=$1", [(req.params as any).issuerId]);
    if (!o) throw notFound("That issuer");
    return reply.type("application/json").send(JSON.stringify({ name: o.legal_name, domain: o.domain }));
  });
  app.get("/explorer/issuers", async (req) => {
    await sync();
    const ids = [...new Set(allEvents().filter((e) => e.name === "IssuerAuthorized").map((e) => e.args.issuerId as Hex))];
    const term = String((req.query as any).query ?? "").toLowerCase();
    const list = await Promise.all(ids.map(async (id) => {
      const o = await issuerInfo(id);
      const ev = allEvents().filter((e) => e.args.issuerId === id && e.name !== "BatchAnchored" && e.name !== "StatusListPublished");
      return { issuerId: id, name: o?.name ?? id, domain: o?.domain ?? "", status: (await chain.getIssuer(id)).status, scopes: await scopesOf(id), lastEvent: ev.at(-1)?.time ?? 0 };
    }));
    return { issuers: list.filter((i) => !term || i.name.toLowerCase().includes(term) || i.domain.includes(term)), council: await chain.getCouncil(), syncedAt: nowSec() };
  });
  app.get("/explorer/issuers/:ref", async (req) => {
    await sync();
    const ref = String((req.params as any).ref).toLowerCase();
    const id = (ref.startsWith("0x") ? ref : issuerIdOf(ref)) as Hex;
    if (!/^0x[0-9a-f]{64}$/.test(id)) throw notFound("That issuer");
    const [iss, keys, scopes, info] = await Promise.all([chain.getIssuer(id), chain.getKeys(id), scopesOf(id), issuerInfo(id)]);
    if (iss.status === "NONE") throw notFound("That issuer");
    const mine = allEvents().filter((e) => e.args.issuerId === id);
    const byTx = (tx: string) => allEvents().find((e) => e.name === "ProposalExecuted" && e.tx === tx)?.args.id;
    const timeline = await Promise.all(mine.map(async (e) => {
      const doc = e.args.reasonHash ? (await one("select doc from reasons where hash=$1", [e.args.reasonHash]))?.doc : null;
      const pid = byTx(e.tx);
      return {
        name: e.name, time: e.time, block: e.block, tx: e.tx, reasonHash: e.args.reasonHash ?? null, reason: doc ? { category: doc.category, narrative: doc.sensitive ? null : doc.narrative } : null,
        approvers: pid ? allEvents().filter((x) => x.name === "ProposalApproved" && x.args.id === pid).map((x) => x.args.approver) : [],
        detail: e.args.schemaId ? CREDENTIAL_TYPES.find((t) => t.schemaId === e.args.schemaId)?.title : e.args.batchId ? `Batch #${e.args.batchId}` : e.args.version ? `Version ${e.args.version}` : e.args.keyId ?? null,
        effective: e.args.compromisedAt ?? e.args.effectiveFrom ?? null,
      };
    }));
    const months = new Map<string, number>();
    for (const e of mine) if (e.name === "BatchAnchored") { const m = new Date(e.time * 1000).toISOString().slice(0, 7); months.set(m, (months.get(m) ?? 0) + 1); }
    return { issuerId: id, name: info?.name ?? id, domain: info?.domain ?? "", ...iss, keys, scopes, timeline: timeline.reverse(), batches: [...months].map(([month, count]) => ({ month, count })), seats: DEMO ? Object.fromEntries([1, 2, 3].map((i) => [councilAddr(i), PERSONAS[i - 1].name])) : {} };
  });
}
import { privateKeyToAccount } from "viem/accounts";
export const councilAddr = (i: number) => privateKeyToAccount(DEMO_KEYS[i]).address;

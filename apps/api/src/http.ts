import type { FastifyReply, FastifyRequest } from "fastify";
import type { Hex } from "viem";
import type { ZodType } from "zod";
import { DEMO, config } from "./config";
import { hashHex, token } from "./crypto";
import { one, q } from "./db";
import { chain } from "./registry";

/** RFC 9457 problem details. */
export class Problem extends Error {
  constructor(public status: number, public type: string, message: string, public extra?: object) { super(message); }
}
export const bad = (m: string, extra?: object) => new Problem(400, "invalid-request", m, extra);
export const notFound = (what = "That item") => new Problem(404, "not-found", `${what} wasn't found.`);

export function body<T>(req: FastifyRequest, schema: ZodType<T>): T {
  const r = schema.safeParse(req.body ?? {});
  if (!r.success) throw bad(r.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; "));
  return r.data;
}
export type Session = { tokenHash: string; userId: string; email_ct: string; emailHmac: string; displayName: string | null; wallet: Hex | null; walletNonce: string | null; challenge: string | null };
const COOKIE = "ts_session";
export async function startSession(reply: FastifyReply, userId: string) {
  const t = token();
  await q("insert into sessions (token_hash, user_id) values ($1,$2)", [hashHex(t), userId]);
  reply.setCookie(COOKIE, t, { httpOnly: true, sameSite: "strict", path: "/", secure: config.publicUrl.startsWith("https:") });
}
export async function endSession(req: FastifyRequest, reply: FastifyReply) {
  const t = req.cookies[COOKIE];
  if (t) await q("delete from sessions where token_hash=$1", [hashHex(t)]);
  reply.clearCookie(COOKIE, { path: "/" });
}
/** Staff and Council sessions end after 2 idle hours, holder sessions after 12. */
export async function session(req: FastifyRequest): Promise<Session | null> {
  const t = req.cookies[COOKIE];
  if (!t) return null;
  const s = await one(
    `update sessions s set last_seen=now() from users u where s.token_hash=$1 and u.id=s.user_id
       and s.last_seen > now() - case when s.wallet is not null or exists (select 1 from memberships m where m.user_id=u.id) then interval '2 hours' else interval '12 hours' end
     returning s.*, u.email_ct, u.email_hmac, u.display_name`, [hashHex(t)]);
  return s ? { tokenHash: s.token_hash, userId: s.user_id, email_ct: s.email_ct, emailHmac: s.email_hmac, displayName: s.display_name, wallet: s.wallet, walletNonce: s.wallet_nonce, challenge: s.webauthn_challenge } : null;
}
export async function need(req: FastifyRequest): Promise<Session> {
  const s = await session(req);
  if (!s) throw new Problem(401, "signed-out", "Please sign in.");
  return s;
}
export async function needCouncil(req: FastifyRequest) {
  const s = await need(req);
  if (!s.wallet || !(await chain.isCouncil(s.wallet))) throw new Problem(403, "forbidden", "Connect a Council member's wallet to do this.");
  return { ...s, wallet: s.wallet };
}
/** The caller's issuer organization. Looked up from their membership, so another issuer's ID can't be used. */
export async function needIssuer(req: FastifyRequest, adminOnly = false) {
  const s = await need(req);
  const { issuerId } = req.params as { issuerId?: string };
  const org = await one(
    "select o.*, m.role from orgs o join memberships m on m.org_id=o.id where m.user_id=$1 and o.kind='issuer' and o.issuer_id=$2 and m.role = any($3) order by m.role limit 1",
    [s.userId, issuerId ?? "", adminOnly ? ["issuer_admin"] : ["issuer_admin", "issuer_staff"]]);
  if (!org) throw new Problem(403, "forbidden", adminOnly ? "Only an issuer admin can do this." : "You don't have access to this issuer.");
  return { s, org, issuerId: org.issuer_id as Hex, name: org.legal_name as string };
}
export async function needVerifier(req: FastifyRequest) {
  const s = await need(req);
  const org = await one("select o.* from orgs o join memberships m on m.org_id=o.id where m.user_id=$1 and m.role='verifier' limit 1", [s.userId]);
  if (!org) throw new Problem(403, "forbidden", "Create a verifier organization first.");
  return { s, org };
}
export function needDemo() { if (!DEMO) throw notFound("This page"); }
export const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
export function uuidParam(req: FastifyRequest, key = "id") {
  const v = (req.params as Record<string, string>)[key];
  if (!isUuid(v)) throw notFound();
  return v;
}

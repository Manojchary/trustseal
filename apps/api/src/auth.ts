import { randomInt } from "node:crypto";
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse } from "@simplewebauthn/server";
import type { FastifyInstance } from "fastify";
import { getAddress, verifyMessage, type Hex } from "viem";
import { createSiweMessage } from "viem/siwe";
import { z } from "zod";
import { config, DEMO } from "./config";
import { decrypt, encrypt, hashHex, lookup, safeEqual, token } from "./crypto";
import { audit, one, q } from "./db";
import { bad, body, endSession, need, needDemo, Problem, session, startSession } from "./http";
import { canMail, sendNow } from "./mail";
import { chain } from "./registry";
import { PERSONAS } from "./personas";

const Email = z.object({ email: z.email().max(254) });
const rpID = new URL(config.publicUrl).hostname;

export async function userFor(email: string, displayName?: string) {
  return (await one("insert into users (email_ct,email_hmac,display_name) values ($1,$2,$3) on conflict (email_hmac) do update set display_name=coalesce(users.display_name, excluded.display_name) returning *",
    [encrypt(email.trim().toLowerCase()), lookup(email), displayName ?? null]))!;
}

export function authRoutes(app: FastifyInstance) {
  // Generous per address, because a whole campus can share one. The per-mailbox limit below is the strict one.
  const slow = { config: { rateLimit: { max: DEMO ? 200 : 40, timeWindow: "15 minutes" } } };

  app.post("/auth/otp/request", slow, async (req) => {
    const { email } = body(req, Email);
    const onScreen = DEMO && !canMail(email);
    if (!DEMO && !canMail(email)) throw bad("That address can't receive email.");
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    // At most one code every 30 seconds and six an hour for each mailbox.
    const ok = await one(
      `insert into otps (email_hmac,code_hash,expires_at,attempts,sent_at,window_start,sends) values ($1,$2,now()+interval '10 minutes',0,now(),now(),1)
       on conflict (email_hmac) do update set code_hash=excluded.code_hash, expires_at=excluded.expires_at, attempts=0, sent_at=now(),
         sends=case when otps.window_start<now()-interval '1 hour' then 1 else otps.sends+1 end, window_start=case when otps.window_start<now()-interval '1 hour' then now() else otps.window_start end
       where $3 or (otps.sent_at<now()-interval '30 seconds' and (otps.sends<6 or otps.window_start<now()-interval '1 hour')) returning sends`,
      [lookup(email), hashHex(lookup(email) + code), onScreen]);
    if (!ok) throw new Problem(429, "too-many-codes", "We've just sent a code to that address. Check your inbox and spam folder, or wait a little before asking again.");
    if (onScreen) return { sent: false, demoCode: code };
    try { await sendNow({ to: email, subject: `${code} is your TrustSeal code`, text: `Your sign-in code is ${code}. It works for 10 minutes.\n\nIf you didn't ask for it, you can ignore this email.` }); }
    catch (e: any) {
      req.log.error({ mail: "sign-in code failed", code: e?.code, response: e?.responseCode });
      await q("update otps set expires_at=now(), sent_at=now()-interval '1 minute' where email_hmac=$1", [lookup(email)]);
      throw new Problem(503, "mail-failed", "We couldn't send the email. Check the address, or try again in a few minutes.");
    }
    return { sent: true };
  });
  app.post("/auth/otp/verify", async (req, reply) => {
    const { email, code } = body(req, Email.extend({ code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code") }));
    const row = await one("update otps set attempts=attempts+1 where email_hmac=$1 and expires_at>now() and attempts<5 returning *", [lookup(email)]);
    if (!row || !safeEqual(row.code_hash, hashHex(lookup(email) + code))) throw new Problem(401, "code-invalid", "That code is wrong or has expired.");
    await q("update otps set expires_at=now(), code_hash='' where email_hmac=$1", [lookup(email)]); // the row stays, so the hourly limit does too
    const user = await userFor(email);
    await startSession(reply, user.id);
    await audit(user.id, "auth.signed_in", null, { method: "email-code" });
    return { ok: true };
  });
  app.post("/auth/demo", async (req, reply) => {
    needDemo();
    const { persona } = body(req, z.object({ persona: z.string() }));
    const p = PERSONAS.find((x) => x.id === persona);
    if (!p) throw bad("Unknown demo person");
    await endSession(req, reply);
    await startSession(reply, (await userFor(p.email, p.name)).id);
    return { ok: true };
  });
  app.post("/auth/logout", async (req, reply) => { await endSession(req, reply); return { ok: true }; });

  app.get("/me", async (req) => {
    const s = await session(req);
    if (!s) return { user: null };
    const orgs = await q("select o.id, o.kind, o.legal_name, o.domain, o.issuer_id, o.verified, array_agg(m.role) as roles from orgs o join memberships m on m.org_id=o.id where m.user_id=$1 group by o.id order by o.created_at", [s.userId]);
    const council = s.wallet ? await chain.isCouncil(s.wallet).catch(() => false) : false;
    const keys = await one("select count(*)::int as n from passkeys where user_id=$1", [s.userId]);
    return { user: { id: s.userId, email: decrypt<string>(s.email_ct), name: s.displayName }, wallet: s.wallet, council, orgs, passkeys: keys!.n };
  });

  // Sign-In with Ethereum (EIP-4361): proves control of the wallet that acts for a Council seat or issuer.
  app.post("/me/wallet/challenge", async (req) => {
    const s = await need(req);
    const { address } = body(req, z.object({ address: z.string().regex(/^0x[0-9a-fA-F]{40}$/) }));
    const url = new URL(config.publicUrl);
    const message = createSiweMessage({ address: getAddress(address), chainId: config.chainId, domain: url.host, uri: config.publicUrl, version: "1", nonce: hashHex(token()).slice(0, 24), statement: "Link this wallet to your TrustSeal session. This costs nothing." });
    await q("update sessions set wallet_nonce=$2 where token_hash=$1", [s.tokenHash, message]);
    return { message };
  });
  app.post("/me/wallet/link", async (req) => {
    const s = await need(req);
    const { address, signature } = body(req, z.object({ address: z.string().regex(/^0x[0-9a-fA-F]{40}$/), signature: z.string().regex(/^0x[0-9a-fA-F]+$/) }));
    const used = await one("update sessions x set wallet_nonce=null from (select wallet_nonce from sessions where token_hash=$1) old where x.token_hash=$1 and x.wallet_nonce is not null returning old.wallet_nonce as message", [s.tokenHash]);
    if (!used || !used.message.includes(getAddress(address)) || !(await verifyMessage({ address: address as Hex, message: used.message, signature: signature as Hex }).catch(() => false)))
      throw new Problem(401, "wallet-invalid", "The wallet signature didn't match.");
    await q("update sessions set wallet=$2 where token_hash=$1", [s.tokenHash, getAddress(address)]);
    await audit(s.userId, "auth.wallet_linked", getAddress(address));
    return { ok: true };
  });

  // Passkeys
  app.post("/auth/passkey/register/options", async (req) => {
    const s = await need(req);
    const have = await q("select id from passkeys where user_id=$1", [s.userId]);
    const o = await generateRegistrationOptions({ rpName: "TrustSeal", rpID, userName: decrypt<string>(s.email_ct), attestationType: "none", excludeCredentials: have.map((k) => ({ id: k.id })), authenticatorSelection: { residentKey: "required", userVerification: "required" } });
    await q("update sessions set webauthn_challenge=$2 where token_hash=$1", [s.tokenHash, o.challenge]);
    return o;
  });
  app.post("/auth/passkey/register/verify", async (req) => {
    const s = await need(req);
    if (!s.challenge) throw bad("Start again");
    await q("update sessions set webauthn_challenge=null where token_hash=$1", [s.tokenHash]);
    const v = await verifyRegistrationResponse({ response: req.body as any, expectedChallenge: s.challenge, expectedOrigin: config.publicUrl, expectedRPID: rpID }).catch(() => null);
    if (!v?.verified) throw bad("The passkey couldn't be added.");
    const c = v.registrationInfo.credential;
    await q("insert into passkeys (id,user_id,public_key,counter,transports) values ($1,$2,$3,$4,$5)", [c.id, s.userId, Buffer.from(c.publicKey).toString("base64"), c.counter, JSON.stringify(c.transports ?? [])]);
    await audit(s.userId, "auth.passkey_added", null);
    return { ok: true };
  });
  app.post("/auth/passkey/login/options", async () => {
    const o = await generateAuthenticationOptions({ rpID, userVerification: "required" });
    await q("delete from webauthn_challenges where expires_at<now()");
    await q("insert into webauthn_challenges values ($1, now()+interval '5 minutes')", [o.challenge]);
    return o;
  });
  app.post("/auth/passkey/login/verify", async (req, reply) => {
    const r = body(req, z.looseObject({ id: z.string(), response: z.looseObject({ clientDataJSON: z.string() }) }));
    const fail = new Problem(401, "passkey-invalid", "That passkey didn't work.");
    const pk = await one("select * from passkeys where id=$1", [r.id]);
    let challenge: string;
    try { challenge = JSON.parse(Buffer.from(r.response.clientDataJSON, "base64url").toString()).challenge; } catch { throw fail; }
    const known = await one("delete from webauthn_challenges where challenge=$1 and expires_at>now() returning challenge", [challenge]);
    if (!pk || !known) throw fail;
    const v = await verifyAuthenticationResponse({ response: r as any, expectedChallenge: known.challenge, expectedOrigin: config.publicUrl, expectedRPID: rpID, credential: { id: pk.id, publicKey: new Uint8Array(Buffer.from(pk.public_key, "base64")), counter: Number(pk.counter) } }).catch(() => null);
    if (!v?.verified) throw fail;
    await q("update passkeys set counter=$2 where id=$1", [pk.id, v.authenticationInfo.newCounter]);
    await startSession(reply, pk.user_id);
    await audit(pk.user_id, "auth.signed_in", null, { method: "passkey" });
    return { ok: true };
  });
}

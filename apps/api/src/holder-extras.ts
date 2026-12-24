import { issuerJwtOf, labelOf, leafOf, openCredential, type Envelope } from "@trustseal/verify";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { config } from "./config";
import { decrypt, encrypt, hashHex, token } from "./crypto";
import { audit, one, q } from "./db";
import { bad, body, need, needIssuer, notFound, Problem, uuidParam } from "./http";
import { createRecord, draftErrors, issuable } from "./issuing";
import { sendInvite } from "./invites";
import { EnvelopeSchema, issuerInfo, runVerify } from "./routes";

export function holderExtras(app: FastifyInstance) {
  // ───────── Backup: we only ever hold ciphertext; the passphrase never leaves the browser ─────────
  app.get("/wallet/backup", async (req) => {
    const s = await need(req);
    const b = await one("select blob, updated_at from wallet_backups where user_id=$1", [s.userId]);
    return b ? { blob: b.blob, updatedAt: b.updated_at } : { blob: null };
  });
  app.post("/wallet/backup", { bodyLimit: 6 * 1024 * 1024 }, async (req) => {
    const s = await need(req);
    const { blob } = body(req, z.object({ blob: z.string().min(1).max(5_000_000) }));
    await q("insert into wallet_backups (user_id,blob) values ($1,$2) on conflict (user_id) do update set blob=$2, updated_at=now()", [s.userId, blob]);
    return { ok: true };
  });
  app.post("/wallet/backup/delete", async (req) => {
    const s = await need(req);
    await q("delete from wallet_backups where user_id=$1", [s.userId]);
    return { ok: true };
  });

  // ───────── Reissue: a restored credential has no key here, so the issuer signs a new one ─────────
  app.post("/wallet/credentials/:id/reissue", async (req) => {
    const s = await need(req);
    const { sdJwt } = body(req, z.object({ sdJwt: z.string().max(50_000) }));
    const c = await one("select c.*, t.vct from credentials c join templates t on t.id=c.template_id where c.id=$1 and c.holder_user=$2", [uuidParam(req), s.userId]);
    if (!c) throw notFound("That credential");
    if (c.revoked) throw new Problem(409, "revoked", "This credential was revoked, so it can't be reissued from here. Contact the issuer.");
    // Our own record of the leaf proves this is the exact credential the issuer signed, details included.
    const opened = await openCredential(sdJwt).catch(() => null);
    if (!opened || (await leafOf(issuerJwtOf(sdJwt), c.leaf_salt)) !== c.leaf) throw bad("That isn't the credential we have on record.");
    const claims = Object.fromEntries(Object.entries(opened.payload.credentialSubject).filter(([k]) => k !== "_sd").map(([k, v]) => [k, String(v)]));
    if (draftErrors(c.vct, { email: "a@b.co", reference: c.reference, claims }).length) throw bad("Some details are missing from this copy.");
    const row = await one("insert into reissues (credential_id,user_id,content_ct) values ($1,$2,$3) on conflict (credential_id) do update set state='open', content_ct=excluded.content_ct, created_at=now() where reissues.state='declined' returning id", [c.id, s.userId, encrypt(claims)]);
    if (!row) throw new Problem(409, "already-asked", "You've already asked for this one.");
    await audit(s.userId, "reissue.requested", c.id);
    return { ok: true };
  });
  app.get("/issuers/:issuerId/reissues", async (req) => {
    const { issuerId } = await needIssuer(req);
    return q("select r.id, r.created_at, c.reference, c.holder_hint, t.name as template from reissues r join credentials c on c.id=r.credential_id join templates t on t.id=c.template_id where c.issuer_id=$1 and r.state='open' order by r.created_at", [issuerId]);
  });
  app.post("/issuers/:issuerId/reissues/:id/:decision", async (req) => {
    const { issuerId, s } = await needIssuer(req);
    const { decision } = z.object({ decision: z.enum(["approve", "decline"]) }).parse(req.params);
    const r = await one("select r.*, c.reference, c.template_id, c.revoked, u.email_ct from reissues r join credentials c on c.id=r.credential_id join users u on u.id=r.user_id where r.id=$1 and c.issuer_id=$2 and r.state='open'", [uuidParam(req), issuerId]);
    if (!r) throw notFound("That request");
    if (decision === "decline") {
      await q("update reissues set state='declined', content_ct=null where id=$1", [r.id]);
      await audit(s.userId, "reissue.declined", r.credential_id);
      return { ok: true };
    }
    const ctx = await issuable(req, r.template_id, true);
    if (!(await one("update reissues set state='approved', content_ct=null where id=$1 and state='open' returning id", [r.id]))) throw notFound("That request");
    const made = await createRecord(issuerId, ctx.t, { email: decrypt<string>(r.email_ct), reference: r.reference, claims: decrypt(r.content_ct) });
    // The old copy is tied to a key nobody can reach any more, so it is withdrawn.
    await q("update credentials set revoked=true, status_reason='REPLACED', status_changed_at=now() where id=$1", [r.credential_id]);
    await audit(s.userId, "reissue.approved", made.id, { replaces: r.credential_id });
    return { id: made.id, reference: r.reference, ...(await sendInvite(made, decrypt<string>(r.email_ct), ctx.name)) };
  });

  // ───────── Share links: chosen by the holder, not tied to one verifier ─────────
  const audOf = (id: string) => `${config.publicUrl}/v1/shares/${id}`;
  app.post("/shares", async (req) => {
    const s = await need(req);
    const o = body(req, z.object({ hours: z.number().int().min(1).max(168), views: z.number().int().min(1).max(50) }));
    const nonce = token();
    const r = (await one("insert into shares (user_id,nonce,max_views,expires_at) values ($1,$2,$3,now()+make_interval(hours=>$4)) returning id, expires_at", [s.userId, nonce, o.views, o.hours]))!;
    return { id: r.id, nonce, aud: audOf(r.id), expiresAt: r.expires_at };
  });
  app.post("/shares/:id/complete", async (req) => {
    const s = await need(req);
    const { envelope } = body(req, z.object({ envelope: EnvelopeSchema }));
    const r = await one("select * from shares where id=$1 and user_id=$2 and envelope_ct is null and created_at>now()-interval '5 minutes'", [uuidParam(req), s.userId]);
    if (!r) throw notFound("That share");
    const out = await runVerify(envelope as Envelope, { expected: { nonce: r.nonce, aud: audOf(r.id) } });
    if (!out.result.startsWith("VALID")) throw bad(`This can't be shared: ${out.headline}`);
    const t = token();
    await q("update shares set token_hash=$2, envelope_ct=$3, label=$4, claims=$5, signed_at=now() where id=$1", [r.id, hashHex(t), encrypt(envelope), out.achievement!.name, JSON.stringify(Object.keys(out.disclosed).map((k) => labelOf(out.vct!, k)))]);
    await audit(s.userId, "share.created", r.id, { claims: Object.keys(out.disclosed) });
    return { url: `${config.publicUrl}/s/${t}` };
  });
  app.get("/shares", async (req) => {
    const s = await need(req);
    return q("select id, label, claims, max_views, views, expires_at from shares where user_id=$1 and envelope_ct is not null and expires_at>now() order by created_at desc", [s.userId]);
  });
  app.post("/shares/:id/stop", async (req) => {
    const s = await need(req);
    if (!(await one("delete from shares where id=$1 and user_id=$2 returning id", [uuidParam(req), s.userId]))) throw notFound("That link");
    return { ok: true };
  });
  const gone = () => new Problem(410, "share-ended", "This link has expired, reached its limit or was stopped by its owner.");
  // Looking at the page doesn't use up a view; opening it does. Link previews in chat apps would otherwise burn them.
  app.get("/shared/:token", async (req) => {
    const r = await one("select expires_at, max_views-views as left from shares where token_hash=$1 and expires_at>now() and views<max_views", [hashHex((req.params as any).token)]);
    if (!r) throw gone();
    return { expiresAt: r.expires_at, viewsLeft: r.left };
  });
  app.post("/shared/:token/open", async (req) => {
    const r = await one("update shares set views=views+1 where token_hash=$1 and expires_at>now() and views<max_views returning *", [hashHex((req.params as any).token)]);
    if (!r) throw gone();
    const out = await runVerify(decrypt<Envelope>(r.envelope_ct), { expected: { nonce: r.nonce, aud: audOf(r.id) }, presentedAt: Math.floor(+new Date(r.signed_at) / 1000) });
    return { ...out, issuer: await issuerInfo(out.issuerId) };
  });
}

import nodemailer from "nodemailer";
import { config } from "./config";
import { decrypt, encrypt } from "./crypto";
import { one, q } from "./db";

type Message = { to: string; subject: string; text: string; link?: { label: string; url: string } };

function connect(url: string) {
  const u = new URL(url);
  // Short timeouts: nodemailer waits two minutes by default, longer than a browser or proxy will.
  for (const [k, v] of Object.entries({ pool: "true", maxConnections: "3", connectionTimeout: "10000", greetingTimeout: "10000", socketTimeout: "20000" })) if (!u.searchParams.has(k)) u.searchParams.set(k, v);
  return nodemailer.createTransport(u.toString());
}
const mailer = config.smtpUrl ? connect(config.smtpUrl) : null;
export const mailEnabled = !!mailer;
export const checkMail = () => mailer!.verify();
export const closeMail = () => mailer?.close();

/** Names reserved for documentation can never receive mail, so the demo people always see their codes on screen. */
export const canMail = (to: string) => mailEnabled && !/(\.|@)(example|test|invalid|localhost)$|@example\.(com|net|org)$/i.test(to.trim());

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export async function sendNow(m: Message) {
  const body = m.text.split("\n\n").map((p) => `<p style="margin:0 0 16px">${esc(p).replaceAll("\n", "<br>")}</p>`).join("");
  const button = m.link ? `<p style="margin:0 0 16px"><a href="${esc(m.link.url)}" style="display:inline-block;background:#1e3a8a;color:#ffffff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">${esc(m.link.label)}</a></p><p style="margin:0 0 16px;color:#475569;font-size:13px">If the button doesn't work, open this address:<br>${esc(m.link.url)}</p>` : "";
  await mailer!.sendMail({
    from: config.mailFrom, to: m.to, subject: m.subject, text: m.link ? `${m.text}\n\n${m.link.label}:\n${m.link.url}` : m.text,
    html: `<!doctype html><html lang="en"><body style="margin:0;padding:24px;background:#f8faf7;font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#0f172a"><div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:24px"><p style="margin:0 0 16px;font-weight:700;color:#1e3a8a">TrustSeal</p>${body}${button}</div></body></html>`,
  });
}
/** Queue mail that nobody is waiting for on screen, so a 500-row upload doesn't wait for 500 deliveries. */
export async function queueMail(m: Message, credentialId: string | null = null) {
  if (credentialId) await q("delete from outbox where credential_id=$1", [credentialId]); // a new link replaces an unsent old one
  await q("insert into outbox (credential_id,message_ct) values ($1,$2)", [credentialId, encrypt(m)]);
  if (credentialId) await q("update credentials set mail_state='queued' where id=$1", [credentialId]);
}
const MAX_ATTEMPTS = 6;
/** Sends what is due. Failures wait 1, 2, 4, 8 and 16 minutes, then show as failed in the issuer console. */
export async function drainOutbox(log: (e: unknown) => void) {
  if (!mailer) return;
  for (;;) {
    // Claiming moves next_at, so a second copy of the server won't send the same message.
    const jobs = await q("update outbox set attempts=attempts+1, next_at=now()+make_interval(mins => (2 ^ attempts)::int) where id in (select id from outbox where next_at<=now() order by next_at limit 10 for update skip locked) returning *");
    if (!jobs.length) return;
    await Promise.all(jobs.map(async (j) => {
      const mark = (s: string) => (j.credential_id ? q("update credentials set mail_state=$2 where id=$1", [j.credential_id, s]) : null);
      try {
        await sendNow(decrypt<Message>(j.message_ct));
        await q("delete from outbox where id=$1", [j.id]);
        await mark("sent");
      } catch (e: any) {
        log({ mail: "delivery failed", attempt: j.attempts, code: e?.code, response: e?.responseCode });
        if (j.attempts >= MAX_ATTEMPTS || (e?.responseCode >= 500 && e?.responseCode < 600)) { await q("delete from outbox where id=$1", [j.id]); await mark("failed"); }
        else await mark("retrying");
      }
    }));
  }
}
export const mailState = async () => ({ enabled: mailEnabled, waiting: (await one("select count(*)::int as n from outbox"))!.n as number });

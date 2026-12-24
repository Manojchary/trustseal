import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:net";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/** A mail server that keeps what it gets, or refuses the way real ones do. */
const inbox: string[] = [];
let answer = "250 ok", smtp: Server;
const dir = mkdtempSync(path.join(os.tmpdir(), "trustseal-test-"));
let db: typeof import("../src/db"), mail: typeof import("../src/mail");

beforeAll(async () => {
  smtp = createServer((c) => {
    let data = false, text = "";
    c.write("220 test\r\n");
    c.on("error", () => {});
    c.on("data", (b) => {
      if (data) { text += b; if (text.endsWith("\r\n.\r\n")) { inbox.push(text); text = ""; data = false; c.write("250 queued\r\n"); } return; }
      for (const line of String(b).split("\r\n").filter(Boolean)) {
        if (/^(EHLO|HELO)/i.test(line)) c.write("250 test\r\n");
        else if (/^RCPT/i.test(line)) c.write(answer + "\r\n");
        else if (/^DATA/i.test(line)) { data = true; c.write("354 go\r\n"); }
        else if (/^QUIT/i.test(line)) c.end("221 bye\r\n");
        else c.write("250 ok\r\n");
      }
    });
  });
  await new Promise<void>((r) => smtp.listen(0, "127.0.0.1", r));
  Object.assign(process.env, { DATA_DIR: dir, DATABASE_URL: process.env.TEST_DATABASE_URL ?? "", SMTP_URL: `smtp://127.0.0.1:${(smtp.address() as any).port}`, MAIL_FROM: "TrustSeal <no-reply@trustseal.test>" });
  db = await import("../src/db"); mail = await import("../src/mail");
  await db.openDb();
}, 60_000);
afterAll(async () => { mail.closeMail(); await db.closeDb(); smtp.close(); rmSync(dir, { recursive: true, force: true }); });

describe("audit log", () => {
  it("notices a changed or removed entry", async () => {
    for (const n of [1, 2, 3]) await db.audit("tester", "test.step", `item ${n}`, { z: n, a: { y: 1, b: [2, "é"] } });
    expect(await db.verifyAudit()).toMatchObject({ ok: true });
    await expect(db.q("delete from audit_log")).rejects.toThrow("append-only");
    await db.q("alter table audit_log disable trigger user"); // as someone with full access to the database could
    await db.q("update audit_log set target='item 9' where target='item 2'");
    expect(await db.verifyAudit()).toMatchObject({ ok: false });
    await db.q("update audit_log set target='item 2' where target='item 9'");
    expect(await db.verifyAudit()).toMatchObject({ ok: true });
    await db.q("delete from audit_log where target='item 2'");
    expect(await db.verifyAudit()).toMatchObject({ ok: false });
  });
});

describe("email", () => {
  const message = { to: "sneha@college.org", subject: "Your code", text: "The code is 123456." };
  const waiting = async () => (await mail.mailState()).waiting;
  const due = () => db.q("update outbox set next_at=now()");
  it("never mails the reserved demo addresses", () => {
    for (const a of ["sneha@student.example", "a@example.com", "x@mail.test", "me@localhost"]) expect(mail.canMail(a)).toBe(false);
    expect(mail.canMail("sneha@college.org")).toBe(true);
  });
  it("sends straight away", async () => { await mail.sendNow(message); expect(inbox.pop()).toContain("The code is 123456."); });
  it("keeps a queued message through a temporary failure, then delivers it", async () => {
    answer = "451 try later";
    await mail.queueMail(message); await mail.drainOutbox(() => {});
    expect(await waiting()).toBe(1);
    answer = "250 ok"; await due(); await mail.drainOutbox(() => {});
    expect(await waiting()).toBe(0);
    expect(inbox.length).toBe(1);
  });
  it("gives up at once when the address is refused for good", async () => {
    answer = "550 no such mailbox";
    await mail.queueMail(message); await mail.drainOutbox(() => {});
    expect(await waiting()).toBe(0);
  });
});

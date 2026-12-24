// Small checks to run by hand: `npm run mail:test -- you@example.com` and `npm run audit:verify`.
import { config } from "./config";
import { closeDb, openDb, verifyAudit } from "./db";
import { canMail, checkMail, closeMail, sendNow } from "./mail";

const [what, arg] = process.argv.slice(2);
try {
  if (what === "mail") {
    if (!config.smtpUrl) throw new Error("SMTP_URL isn't set in .env.");
    if (!arg || !canMail(arg)) throw new Error("Give a real address: npm run mail:test -- you@yourdomain.com");
    await checkMail();
    await sendNow({ to: arg, subject: "TrustSeal test email", text: "If you can read this, TrustSeal can send email.", link: { label: "Open TrustSeal", url: config.publicUrl } });
    console.log(`The mail server accepted a message to ${arg}. Check that it arrived, including the spam folder.`);
    closeMail();
  } else if (what === "audit") {
    await openDb();
    const r = await verifyAudit();
    console.log(r.ok ? `The activity log is intact: ${r.rows} entries checked.` : `The activity log was changed at entry ${r.brokenAt}.`);
    await closeDb();
    if (!r.ok) process.exitCode = 1;
  } else throw new Error("Use: mail <address> | audit");
} catch (e: any) { console.error(`\n${e?.message}\n`); process.exit(1); }

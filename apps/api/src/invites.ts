import { canMail, queueMail } from "./mail";

/** Email the claim link, or hand it back when it can't be emailed so staff can pass it on themselves. */
export async function sendInvite(r: { id: string; claimUrl: string }, email: string, issuer: string): Promise<{ claimUrl?: string }> {
  if (!canMail(email)) return { claimUrl: r.claimUrl };
  await queueMail({ to: email, subject: `${issuer} has issued you a credential`, text: `${issuer} has issued you a credential.\n\nAdd it to your TrustSeal wallet within 7 days. Open the link on the phone or computer you'll use, because the credential is tied to that device. Sign in with this email address.`, link: { label: "Add it to my wallet", url: r.claimUrl } }, r.id);
  return {};
}

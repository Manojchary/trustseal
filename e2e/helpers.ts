import { expect, type Browser, type Page } from "@playwright/test";

/** Each person gets their own browser profile, as they would in real life. */
export async function person(browser: Browser, id: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(String(e)));
  page.on("console", (m) => { if (/content security policy/i.test(m.text())) problems.push(m.text()); });
  (page as any).problems = problems;
  await page.goto("/");
  await page.getByLabel("Demo: act as").selectOption(id);
  await expect(page).not.toHaveURL(/:\d+\/$/);
  return page;
}
export const tab = (p: Page, name: RegExp | string) => p.getByRole("tab", { name }).click();
export const button = (p: Page, name: string | RegExp) => p.getByRole("button", { name, exact: typeof name === "string" }).click();

export async function issue(p: Page, reference: string, email = "sneha@student.example") {
  await p.goto("/issuer");
  await p.getByLabel("Holder's email").fill(email);
  await p.getByLabel("Your reference").fill(reference);
  await p.getByLabel("Full name").fill("Sneha Reddy");
  await p.getByLabel("Date of birth (optional)").fill("2005-03-14");
  await p.getByLabel("Enrolment number").fill("EIT22CS041");
  await p.getByLabel("CGPA (optional)").fill("8.7");
  await p.getByLabel("Graduation year").fill("2026");
  await button(p, "Create invite");
  await expect(p.getByText("1 invite created")).toBeVisible();
  return (await p.getByTestId("claim-url").getAttribute("data-url"))!;
}
export async function claimIt(p: Page, url: string) {
  await p.goto(url);
  await button(p, "Add to my wallet");
  await expect(p).toHaveURL(/\/wallet\/.+/);
  await expect(p.getByText("Pending confirmation")).toBeVisible();
  return p.url();
}
export async function publish(p: Page) {
  await p.goto("/issuer");
  await tab(p, /^Credentials/);
  await button(p, "Publish batch");
  await expect(p.getByText(/^Published 1 credential/)).toBeVisible();
}
export async function request(p: Page) {
  await p.goto("/verifier");
  await p.getByLabel("CGPA", { exact: true }).check();
  await p.getByLabel("CGPA: required or optional").selectOption("optional");
  await p.getByLabel("Purpose").fill("Background check for a developer role");
  await button(p, "Create request");
  return (await p.getByTestId("request-url").getAttribute("href"))!;
}
/** Ask, share and return the verdict the employer sees. */
export async function check(acme: Page, sneha: Page, pick?: string) {
  const url = await request(acme);
  await sneha.goto(url);
  if (pick) await sneha.getByLabel("Which one?").selectOption(pick);
  await button(sneha, /^Share \d/);
  await expect(sneha.getByRole("heading", { name: /^Shared with/ })).toBeVisible();
  const banner = acme.locator("[data-result]").first();
  await expect(banner).toBeVisible();
  return banner.getAttribute("data-result");
}
export const outcomeOf = (p: Page, id: string) => p.locator(`[data-check="${id}"]`).getAttribute("data-outcome");
export async function propose(p: Page, action: string, narrative: string, issuer?: string) {
  await p.goto("/council");
  await tab(p, "Act on an issuer");
  await p.getByLabel("Action").selectOption({ label: action });
  if (issuer) await p.getByLabel("Issuer", { exact: true }).selectOption({ label: issuer });
  await p.getByLabel("Explanation").fill(narrative);
}
export async function secondApproval(p: Page, summary: RegExp) {
  await p.goto("/council");
  const row = p.getByTestId("proposal").filter({ hasText: summary });
  await row.getByRole("button", { name: "Approve" }).click();
  await row.getByRole("button", { name: "Put into effect" }).click();
  await expect(p.getByText("Done. The change is live on-chain.")).toBeVisible();
}

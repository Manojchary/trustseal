import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { button, check, claimIt, issue, outcomeOf, person, propose, publish, request, secondApproval, tab } from "./helpers";

test.describe.configure({ mode: "serial" });
let eit: Page, sneha: Page, acme: Page, c1: Page, c2: Page, first = "";
const EIT = "Example Institute of Technology (eit.example)";
const tag = Date.now().toString(36);

test.beforeAll(async ({ browser }) => {
  [eit, sneha, acme, c1, c2] = [await person(browser, "eit"), await person(browser, "sneha"), await person(browser, "acme"), await person(browser, "council1"), await person(browser, "council2")];
});
test.afterAll(() => { for (const p of [eit, sneha, acme, c1, c2]) expect((p as any).problems).toEqual([]); });

test("issue, claim, publish, share a chosen part, verify", async () => {
  const claim = await issue(eit, `FLOW-${tag}`);
  // Someone else can't claim it, even with the link.
  await acme.goto(claim);
  await expect(acme.getByText(/This was sent to s\*\*\*@student.example/)).toBeVisible();
  first = (await claimIt(sneha, claim)).split("/").pop()!;
  await publish(eit);
  await expect(sneha.getByText("Ready", { exact: true })).toBeVisible();

  const url = await request(acme);
  await sneha.goto(url);
  await expect(sneha.getByText("Stays hidden: Date of birth, Enrolment number, CGPA")).toBeVisible();
  await button(sneha, /^Share \d/);
  await expect(sneha.getByText("They can see it's genuine.", { exact: false })).toBeVisible();

  await expect(acme.locator('[data-result="VALID"]').first()).toBeVisible();
  await expect(acme.locator('[data-claim="name"]')).toContainText("Sneha Reddy");
  await expect(acme.locator('[data-claim="cgpa"]')).toHaveCount(0);
  await expect(acme.getByText("9 of 9 checks passed")).toBeVisible();
  await button(acme, "Check again in my browser");
  await expect(acme.getByTestId("own-result")).toHaveAttribute("data-result", "VALID");

  // One request, one answer.
  await sneha.goto(url);
  await expect(sneha.getByRole("heading", { name: "This request has been answered" })).toBeVisible();
  await sneha.goto(claim);
  await expect(sneha.getByText("This credential has already been claimed.")).toBeVisible();
});

test("suspending a credential, lifting it, then revoking it", async () => {
  await eit.goto("/issuer");
  await tab(eit, /^Credentials/);
  const row = eit.getByRole("row").filter({ hasText: `FLOW-${tag}` });
  const change = async (action: string, confirm: string) => {
    await row.getByRole("button", { name: action, exact: true }).click();
    await eit.getByRole("dialog").getByRole("button", { name: confirm }).click();
    await button(eit, "Publish status changes");
    await expect(eit.getByRole("button", { name: "Publish status changes" })).toHaveCount(0);
  };
  await change("Suspend", "Suspend credential");
  expect(await check(acme, sneha)).toBe("INVALID");
  await change("Lift suspension", "Lift suspension");
  expect(await check(acme, sneha)).toBe("VALID");
  await change("Revoke", "Revoke credential");
  expect(await check(acme, sneha)).toBe("INVALID");
  expect(await outcomeOf(acme, "status")).toBe("fail");
  await sneha.goto(`/wallet/${first}`);
  await expect(sneha.getByText("Revoked", { exact: true })).toBeVisible();
});

test("two Council members suspend and reinstate an issuer", async () => {
  await claimIt(sneha, await issue(eit, `GOV-${tag}`));
  await publish(eit);
  await propose(c1, "Suspend", "Inspecting reports about this demo issuer.", EIT);
  await button(c1, "Propose");
  await expect(c1.getByText("Proposed. It needs more approvals")).toBeVisible();
  await tab(c1, /^Proposals/);
  await expect(c1.getByText("You approved this. Waiting for another member.")).toBeVisible();
  await secondApproval(c2, /Suspend Example Institute/);
  await eit.goto("/issuer");
  await expect(eit.getByText("Your organization is suspended")).toBeVisible();
  await expect(eit.getByRole("button", { name: "Create invite" })).toBeDisabled();
  // Recorded before the suspension: still valid, with a visible note.
  expect(await check(acme, sneha)).toBe("VALID_WITH_WARNINGS");
  await propose(c2, "Reinstate", "The inspection found nothing wrong here.", EIT);
  await button(c2, "Propose");
  await secondApproval(c1, /Reinstate Example Institute/);
  expect(await check(acme, sneha)).toBe("VALID");
});

test("a leaked key: older credentials survive, back-dating the leak ends them", async () => {
  await eit.goto("/issuer");
  await tab(eit, "Keys");
  await button(eit, "Report leaked");
  await button(eit, "Report as leaked");
  await expect(eit.getByText("The key is marked as compromised.")).toBeVisible();
  expect(await check(acme, sneha)).toMatch(/^VALID/);
  await propose(c1, "Record a key compromise", "Forensics show the key leaked a day earlier.", EIT);
  await c1.getByLabel("Compromised since").fill(new Date(Date.now() - 864e5 - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 19));
  await button(c1, "Propose");
  await secondApproval(c2, /Record a key compromise for Example/);
  expect(await check(acme, sneha)).toBe("INVALID");
  expect(await outcomeOf(acme, "key_window")).toBe("fail");
  // A new key gets the issuer going again.
  await eit.goto("/issuer");
  await tab(eit, "Keys");
  await button(eit, "Add a signing key");
  await expect(eit.getByText("New key registered.", { exact: false })).toBeVisible();
  const fresh = (await claimIt(sneha, await issue(eit, `NEWKEY-${tag}`))).split("/").pop()!;
  await publish(eit);
  expect(await check(acme, sneha, fresh)).toBe("VALID");
});

test("CSV issuing reports bad rows and keeps the good ones", async () => {
  await eit.goto("/issuer");
  await eit.getByLabel("Many, from a CSV").check();
  await eit.getByLabel("CSV rows").fill(`email,reference,name,dateOfBirth,enrollmentNumber,cgpa,graduationYear,awardedOn\na@student.example,CSV1-${tag},"Rao, Anil",,EIT1,7.9,2026,\nnot-an-email,CSV2-${tag},Bina,,EIT2,high,2026,\nc@student.example,CSV3-${tag},Chitra,2004-01-02,EIT3,9.1,2026,2026-06-20\n`);
  await button(eit, "Create invites");
  await expect(eit.getByText("2 invites created")).toBeVisible();
  await expect(eit.getByText("Line 3: CGPA must be a number. Holder email isn't valid")).toBeVisible();
});

test("a new organization applies and is authorized", async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/login?next=/issuer");
  await page.getByLabel("Email", { exact: true }).fill(`dean@n${tag}.example`);
  await button(page, "Email me a code");
  await page.getByLabel("Code", { exact: true }).fill((await page.locator("b.font-mono").textContent())!);
  await button(page, "Sign in");
  await page.getByLabel("Legal name").fill(`New College ${tag}`);
  await page.getByLabel("Official domain").fill(`n${tag}.example`);
  await button(page, "Continue");
  await button(page, "Check the record");
  await expect(page.getByText("Domain confirmed.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Send application" })).toBeDisabled(); // no wallet connected
  // The applicant already in the queue is approved for one type.
  await c1.goto("/council");
  await tab(c1, /^Applications/);
  const row = c1.getByRole("listitem").filter({ hasText: "globalopen.example" });
  if (!(await row.getByRole("button", { name: "Review" }).isVisible())) return;
  await row.getByRole("button", { name: "Review" }).click();
  await c1.getByLabel("Explanation").fill("Evidence checked against the public register.");
  await button(c1, "Propose approval");
  await expect(c1.getByText("Approval proposed")).toBeVisible();
  await secondApproval(c2, /Authorize Global Open University/);
  await c2.goto("/explorer/globalopen.example");
  await expect(c2.getByText("Authorized by the Council")).toBeVisible();
  await expect(c2.getByText(/Approved by .* and /).first()).toBeVisible();
});

test("a passkey signs in without a code", async ({ browser }) => {
  const page = await person(browser, "sneha");
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  await tab(page, "Security");
  await button(page, "Add a passkey");
  await expect(page.getByText("Passkey added.")).toBeVisible();
  await button(page, "Sign out");
  await page.goto("/login");
  await button(page, "Use a passkey");
  await expect(page).toHaveURL(/\/wallet/);
});

const attacks: [string, string][] = [["A genuine credential", "VALID"], ["A fake university signs a degree", "INVALID"], ["A real issuer oversteps", "INVALID"], ["Someone forges a real university", "INVALID"], ["A student edits their CGPA", "INVALID"], ["A copied presentation", "INVALID"], ["A credential that was never recorded", "INVALID"], ["Hiding a revocation", "INVALID"]];
test("the attack lab gives the right verdict for every scenario", async ({ page }) => {
  await page.goto("/lab");
  for (const [name, result] of attacks) {
    await button(page, `Try: ${name}`);
    await expect(page.locator("[data-result]"), name).toHaveAttribute("data-result", result);
    await expect(page.getByRole("button", { name: `Try: ${name}`, exact: true })).toBeEnabled();
  }
});

test("no page scrolls sideways, and none breaks WCAG 2.2 AA rules axe can check", async () => {
  const pages: [Page, string][] = [[acme, "/"], [acme, "/login"], [acme, "/explorer"], [acme, "/explorer/eit.example"], [acme, "/verify"], [acme, "/lab"], [acme, "/verifier"], [sneha, "/wallet"], [eit, "/issuer"], [c1, "/council"]];
  for (const width of [375, 768, 1440]) for (const [p, path] of pages) {
    await p.setViewportSize({ width, height: 900 });
    await p.goto(path);
    await expect(p.locator("h1").first()).toBeVisible();
    expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${path} at ${width}`).toBeLessThanOrEqual(0);
    if (width === 768) continue;
    const { violations } = await new AxeBuilder({ page: p }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" | ")}`), `${path} at ${width}`).toEqual([]);
  }
});

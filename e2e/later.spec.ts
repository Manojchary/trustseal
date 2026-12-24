import { expect, test, type Page } from "@playwright/test";
import { button, check, claimIt, issue, person, propose, publish, secondApproval, tab } from "./helpers";

test.describe.configure({ mode: "serial" });
let eit: Page, sneha: Page, acme: Page, c1: Page, c2: Page;
const tag = Date.now().toString(36), PASS = "maple river quartz lantern";
test.beforeAll(async ({ browser }) => { [eit, sneha, acme, c1, c2] = await Promise.all(["eit", "sneha", "acme", "council1", "council2"].map((p) => person(browser, p))); });
test.afterAll(() => { for (const p of [eit, sneha, acme, c1, c2]) expect((p as any).problems).toEqual([]); });

test("backup, a new device, reissue, and the old copy is withdrawn", async ({ browser }) => {
  const id = (await claimIt(sneha, await issue(eit, `BACK-${tag}`))).split("/").pop()!;
  await publish(eit);
  await expect(sneha.getByText("Ready", { exact: true })).toBeVisible();
  await sneha.goto("/wallet");
  await tab(sneha, "Security");
  const old = sneha.getByRole("button", { name: "Delete backup" });
  if (await old.isVisible()) await old.click();
  await sneha.getByLabel("Choose a passphrase").fill(PASS);
  await sneha.getByLabel("Type it again").fill(PASS);
  await sneha.getByLabel("Type it again").press("Enter");
  await expect(sneha.getByText("On, and updated by itself.", { exact: false })).toBeVisible();
  const stored = await (await sneha.request.get("/v1/wallet/backup")).text();
  for (const secret of ["EIT22CS041", "sd_jwt", "Example Institute"]) expect(stored).not.toContain(secret);

  const phone = await person(browser, "sneha");
  await phone.goto("/wallet");
  await phone.getByRole("button", { name: "restore it" }).click();
  await phone.getByLabel("Backup passphrase").fill("not the passphrase");
  await button(phone, "Restore");
  await expect(phone.getByText("That passphrase doesn't open this backup.")).toBeVisible();
  await phone.getByLabel("Backup passphrase").fill(PASS);
  await button(phone, "Restore");
  await expect(phone.getByText(/credentials? restored/)).toBeVisible();
  await phone.goto(`/wallet/${id}`);
  await expect(phone.getByText("Its key stayed on the old device", { exact: false })).toBeVisible();
  await expect(phone.getByText("EIT22CS041")).toBeVisible();
  await button(phone, "Ask for a new one");
  await expect(phone.getByText(/You asked Example Institute/)).toBeVisible();

  await eit.goto("/issuer");
  await tab(eit, /^Credentials/);
  await eit.getByTestId("reissue").filter({ hasText: `BACK-${tag}` }).getByRole("button", { name: "Approve" }).click();
  const link = (await eit.getByRole("dialog").locator("p.font-mono").textContent())!;
  await eit.getByRole("button", { name: "Close" }).click();
  const fresh = (await claimIt(phone, link)).split("/").pop()!;
  await button(eit, "Publish batch");
  await expect(eit.getByRole("button", { name: "Publish batch" })).toHaveCount(0);
  await button(eit, "Publish status changes");
  await expect(eit.getByRole("button", { name: "Publish status changes" })).toHaveCount(0);
  await expect(phone.getByText("Ready", { exact: true })).toBeVisible();
  expect(await check(acme, phone, fresh).catch(() => check(acme, phone))).toBe("VALID");
  await sneha.goto(`/wallet/${id}`);
  await expect(sneha.getByText("Revoked", { exact: true })).toBeVisible();
});

test("a share link shows only what was chosen, and stops when told to", async ({ browser }) => {
  const id = (await claimIt(sneha, await issue(eit, `LINK-${tag}`))).split("/").pop()!;
  await publish(eit);
  await sneha.goto(`/wallet/${id}`);
  await button(sneha, "Share by link");
  await sneha.getByLabel("Full name: Sneha Reddy").check();
  await button(sneha, "Create link");
  const url = (await sneha.getByTestId("share-url").textContent())!;
  const stranger = await (await browser.newContext()).newPage();
  await stranger.goto(url);
  await expect(stranger.getByText("It can be opened 5 more times", { exact: false })).toBeVisible();
  await button(stranger, "Open and check");
  await expect(stranger.locator('[data-result="VALID"]')).toBeVisible();
  await expect(stranger.locator("[data-claim]")).toHaveCount(1);
  await sneha.goto("/wallet");
  await tab(sneha, "Shared");
  await sneha.getByRole("button", { name: "Stop" }).first().click();
  await expect(sneha.getByText("Stopped. The link no longer works.")).toBeVisible();
  await stranger.goto(url);
  await expect(stranger.getByText("This link has expired, reached its limit or was stopped by its owner.")).toBeVisible();
});

test("a receipt can be downloaded and checked, and a changed one is refused", async ({ browser }) => {
  expect(await check(acme, sneha)).toBe("VALID");
  await acme.getByRole("link", { name: "Get a receipt" }).click();
  await expect(acme.getByTestId("receipt")).toContainText("Example Institute of Technology (eit.example)");
  await expect(acme.getByTestId("receipt")).not.toContainText("Sneha");
  const [file] = await Promise.all([acme.waitForEvent("download"), button(acme, "Download signed file")]);
  const chunks: Buffer[] = [];
  for await (const c of await file.createReadStream()) chunks.push(c as Buffer);
  const jwt = Buffer.concat(chunks).toString();
  const anyone = await (await browser.newContext()).newPage();
  await anyone.goto("/verify");
  await anyone.getByRole("textbox").fill(jwt);
  await button(anyone, "Check it");
  await expect(anyone.getByText("This receipt is genuine", { exact: false })).toBeVisible();
  const [h, p, s] = jwt.split(".");
  const forged = Buffer.from(Buffer.from(p, "base64url").toString().replace("Acme Technologies HR", "Someone Else")).toString("base64url");
  await anyone.getByRole("textbox").fill([h, forged, s].join("."));
  await button(anyone, "Check it");
  await expect(anyone.getByText("This receipt wasn't issued by this TrustSeal server", { exact: false })).toBeVisible();
});

test("a verifier confirms its domain and the warning goes away", async ({ browser }) => {
  const hr = await (await browser.newContext()).newPage();
  await hr.goto("/login?next=/verifier");
  await hr.getByLabel("Email", { exact: true }).fill(`hr@v${tag}.example`);
  await hr.keyboard.press("Enter");
  await hr.getByLabel("Code", { exact: true }).fill((await hr.locator("b.font-mono").textContent())!);
  await hr.keyboard.press("Enter");
  await hr.getByLabel("Legal name").fill(`Startup ${tag}`);
  await button(hr, "Continue");
  await hr.getByLabel("Purpose").fill("Checking a new hire's degree");
  await button(hr, "Create request");
  await sneha.goto((await hr.getByTestId("request-url").getAttribute("href"))!);
  await expect(sneha.getByText("This verifier's identity isn't confirmed.", { exact: false })).toBeVisible();
  await hr.goto("/verifier");
  await hr.getByText("Confirm who you are").click();
  await hr.getByLabel("Official domain").fill(`v${tag}.example`);
  await button(hr, "Continue");
  await button(hr, "Check the record");
  await expect(hr.getByText("Confirm who you are")).toHaveCount(0);
  await sneha.reload();
  await expect(sneha.getByText("They will see")).toBeVisible();
  await expect(sneha.getByText("identity isn't confirmed", { exact: false })).toHaveCount(0);
});

test("rotating a key keeps old credentials valid, and the team list and log work", async () => {
  await eit.goto("/issuer");
  await tab(eit, "Keys");
  const active = await eit.getByText("Active", { exact: true }).count();
  await button(eit, "Add a signing key");
  await expect(eit.getByRole("button", { name: "Retire" })).toHaveCount(active);
  await eit.getByRole("button", { name: "Retire" }).first().click();
  await expect(eit.getByText("Retired", { exact: true }).first()).toBeVisible();
  expect(await check(acme, sneha)).toMatch(/^VALID/);
  await tab(eit, "Team and log");
  await eit.getByLabel("Email", { exact: true }).fill(`staff${tag}@eit.example`);
  await button(eit, "Add teammate");
  await expect(eit.getByText(`staff${tag}@eit.example`)).toBeVisible();
  await button(eit, `Remove staff${tag}@eit.example`);
  await expect(eit.getByText(`staff${tag}@eit.example`)).toHaveCount(0);
  await expect(eit.getByText("Checked just now: intact.", { exact: false })).toBeVisible();
});

test("a type outside the issuer's scope is shown but can't be chosen", async ({ browser }) => {
  const skill = await person(browser, "skillforge");
  await tab(skill, "Templates");
  await expect(skill.getByRole("option", { name: "Degree (Not authorized for this type)" })).toBeDisabled();
});

// Last, because it ends the institute's authorization for good.
test("revoking an issuer from a past moment splits its credentials in two", async () => {
  const before = (await claimIt(sneha, await issue(eit, `OLD-${tag}`))).split("/").pop()!;
  await publish(eit);
  await sneha.waitForTimeout(3000);
  const cut = new Date();
  await sneha.waitForTimeout(3000);
  const after = (await claimIt(sneha, await issue(eit, `NEW-${tag}`))).split("/").pop()!;
  await publish(eit);
  await propose(c1, "Revoke authorization", "Fraud confirmed from the chosen moment on.", "Example Institute of Technology (eit.example)");
  await c1.getByLabel("Effective from").fill(new Date(+cut - cut.getTimezoneOffset() * 6e4).toISOString().slice(0, 19));
  await button(c1, "Propose");
  await secondApproval(c2, /Revoke Example Institute.*effective from/);
  expect(await check(acme, sneha, before)).toBe("VALID_WITH_WARNINGS");
  await sneha.goto(`/wallet/${after}`);
  await expect(sneha.getByText("had lost its authorization before this was issued", { exact: false })).toBeVisible();
  expect(await check(acme, sneha, after)).toBe("INVALID");
});

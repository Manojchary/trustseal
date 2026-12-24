import { expect, test } from "@playwright/test";
import { person } from "./helpers";
// Follows "Test it yourself" in README.md word for word, in one tab. If this fails, the README needs changing too.
test("the README's tests work as written", async ({ browser, baseURL }) => {
  const p = await person(browser, "eit"), choose = (name: string) => p.getByLabel("Demo: act as").selectOption({ label: name });
  const click = (name: string) => p.getByRole("button", { name, exact: true }).click(), open = (name: string) => p.getByRole("link", { name, exact: true }).click(), tab = (name: RegExp) => p.getByRole("tab", { name }).click();
  const kavitha = "Dr. Kavitha Rao · Example Institute of Technology", sneha = "Sneha Reddy · Student", priya = "Priya, Acme HR · Employer";
  // Test 1
  for (const [label, value] of [["Holder's email", "sneha@student.example"], ["Your reference", "EIT-2026-001"], ["Full name", "Sneha Reddy"], ["Enrolment number", "EIT22CS041"], ["CGPA (optional)", "8.7"], ["Graduation year", "2026"]]) await p.getByLabel(label).fill(value);
  await click("Create invite");
  await expect(p.getByText("1 invite created")).toBeVisible();
  await open("Claim link");
  await expect(p.getByText("You've been issued a credential")).toBeVisible();
  await choose(sneha);
  await click("Add to my wallet");
  await expect(p.getByText("Pending confirmation")).toBeVisible();
  await choose(kavitha);
  await tab(/^Credentials/);
  await click("Publish batch");
  await expect(p.getByText("Published 1 credential.")).toBeVisible();
  const verify = async () => {
    await choose(priya);
    await p.getByLabel("Purpose").fill("Background check for Software Engineer role");
    await click("Create request");
    await expect(p.getByText("Waiting for the candidate…")).toBeVisible();
    await open("Request link");
    await expect(p.getByText("This is your own request")).toBeVisible();
    await choose(sneha);
    await expect(p.getByText("Stays hidden: Enrolment number, CGPA")).toBeVisible();
    await click("Share 2 details");
    await expect(p.getByText("Shared with Acme Technologies HR")).toBeVisible();
    await choose(priya);
  };
  await verify();
  await expect(p.getByText("Verified", { exact: true })).toBeVisible();
  await expect(p.getByText("9 of 9 checks passed")).toBeVisible();
  // Test 2
  await choose(kavitha);
  await tab(/^Credentials/);
  await p.getByRole("row", { name: /EIT-2026-001/ }).getByRole("button", { name: "Revoke" }).click();
  await click("Revoke credential");
  await click("Publish status changes");
  await expect(p.getByText("Status changes are live.")).toBeVisible();
  await verify();
  await expect(p.getByText("Not valid", { exact: true })).toBeVisible();
  await expect(p.locator('[data-check="status"]')).toHaveAttribute("data-outcome", "fail");
  // Test 3
  await open("Attack lab");
  await expect(p.getByRole("button", { name: /^Try: / })).toHaveCount(8);
  const titles = await p.locator("main li h3").allTextContents();
  for (const t of titles) {
    await p.getByRole("button", { name: `Try: ${t}` }).click();
    const b = p.locator("[data-result]").first();
    await expect(b).toBeVisible();
    expect(await b.getAttribute("data-result")).toBe(t === "A genuine credential" ? "VALID" : "INVALID");
  }
});

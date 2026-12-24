import { expect, test } from "@playwright/test";
import { person } from "./helpers";

// A link kept from an earlier copy, or from before a reset, points at a request this copy has never had.
const old = "3f0c1a52-7d1e-4b8e-9a53-0d6f5f1c2b7a";

test("a link from an earlier copy explains itself and never traps anyone", async ({ browser }) => {
  const p = await person(browser, "eit"), choose = (id: string) => p.getByLabel("Demo: act as").selectOption(id);
  await p.goto(`/r/${old}`);
  await expect(p.getByRole("heading", { name: "This link doesn't work here" })).toBeVisible();
  await p.getByRole("link", { name: "Go to my home page" }).click();
  await expect(p.getByRole("heading", { name: "Example Institute of Technology" })).toBeVisible();

  // Choosing the institute in the menu takes it to its own page instead of leaving it on a dead link.
  await p.goto(`/r/${old}`);
  await choose("acme");
  await expect(p.getByRole("heading", { name: "This link doesn't work here" })).toBeVisible();
  await choose("eit");
  await expect(p).toHaveURL(/\/issuer$/);

  await choose("acme");
  await expect(p).toHaveURL(/\/verifier$/);
  await p.goto(`/verifier/${old}`);
  await expect(p.getByText("That request wasn't found.")).toBeVisible();
  await p.getByRole("link", { name: "Go to my home page" }).click();
  await expect(p.getByRole("heading", { name: "Ask for a credential" })).toBeVisible();
});

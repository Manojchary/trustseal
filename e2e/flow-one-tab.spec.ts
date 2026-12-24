import { expect, test } from "@playwright/test";
import { button, issue, person, publish, request } from "./helpers";

// How most people try the demo: one tab, switching the person at the top.
test("the whole demo works in one tab by switching people", async ({ browser }) => {
  const p = await person(browser, "eit"), be = (id: string) => p.getByLabel("Demo: act as").selectOption(id);
  const claim = await issue(p, `TAB-${Date.now().toString(36)}`);
  await p.goto(claim);
  await expect(p.getByText("choose that person in the menu", { exact: false })).toBeVisible();
  await be("sneha");
  await button(p, "Add to my wallet");
  await expect(p).toHaveURL(/\/wallet\/.+/);
  await p.goto(claim);
  await expect(p.getByText("already been claimed", { exact: false })).toBeVisible();
  await expect(p.getByRole("link", { name: "Go to my wallet" })).toBeVisible();
  await be("eit");
  await expect(p.getByRole("link", { name: "Go to my home page" })).toHaveAttribute("href", "/issuer");
  await publish(p);
  await be("acme");
  await expect(p).toHaveURL(/\/verifier$/);
  const url = await request(p), id = url.split("/").pop()!;
  await p.goto(url);
  await expect(p.getByRole("heading", { name: "This is your own request" })).toBeVisible();
  await be("sneha");
  await button(p, /^Share \d/);
  await expect(p.getByRole("heading", { name: /^Shared with/ })).toBeVisible();
  await expect(p).toHaveURL(url);
  await be("acme"); // the step that used to say "already answered"
  await expect(p).toHaveURL(new RegExp(`/verifier/${id}$`));
  await expect(p.locator('[data-result="VALID"]').first()).toBeVisible();
  await p.goto(url);
  await expect(p).toHaveURL(new RegExp(`/verifier/${id}$`)); // the employer reopening the link
  await be("sneha");
  await expect(p).toHaveURL(/\/wallet$/);
  await p.goto(url);
  await expect(p.getByRole("heading", { name: "This request has been answered" })).toBeVisible();
  await expect(p.getByRole("link", { name: "Go to my wallet" })).toBeVisible();
  await be("council1");
  await expect(p.getByRole("link", { name: "Go to my home page" })).toHaveAttribute("href", "/council");
  expect((p as any).problems).toEqual([]);
});

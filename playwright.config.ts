import { defineConfig } from "@playwright/test";

// Runs against its own throwaway chain and database, so your demo data is left alone.
// Set E2E_URL to test a copy that is already running.
export default defineConfig({
  testDir: "e2e", workers: 1, fullyParallel: false, timeout: 90_000, reporter: "list",
  expect: { timeout: 15_000 },
  use: { baseURL: process.env.E2E_URL ?? "http://localhost:3000", trace: "retain-on-failure", screenshot: "only-on-failure", permissions: ["clipboard-read", "clipboard-write"], ...(process.platform === "win32" && !process.env.CHROME_PATH && { channel: "msedge" }), ...(process.env.CHROME_PATH && { launchOptions: { executablePath: process.env.CHROME_PATH } }) },
  webServer: process.env.E2E_URL ? undefined : { command: "node scripts/e2e-server.mjs", url: "http://localhost:3000/v1/health", timeout: 180_000, stdout: "pipe" },
});

// Starts the local chain, the API and the web app together. Ctrl+C stops all three.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { bin } from "./foundry.mjs";

if (existsSync(".env")) process.loadEnvFile(".env");
const production = process.argv.includes("--production");
const localChain = !process.env.RPC_URL;
const webUrl = process.env.PUBLIC_URL || "http://localhost:3000";
const apiPort = Number(process.env.API_PORT || 4000);
const webPort = Number(process.env.WEB_PORT || 3000);
const data = path.resolve(process.env.DATA_DIR || ".data");
process.env.DATA_DIR = data; // absolute, because the API runs from its own folder
mkdirSync(data, { recursive: true });

const busy = (port) => new Promise((done) => {
  const s = net.connect({ port, host: "127.0.0.1" });
  s.once("connect", () => { s.destroy(); done(true); });
  s.once("error", () => done(false));
});
const waitFor = async (port, name) => {
  for (let i = 0; i < 600; i++) { if (await busy(port)) return; await new Promise((r) => setTimeout(r, 200)); }
  throw new Error(`${name} didn't start on port ${port}`);
};
for (const [port, name] of [...(localChain ? [[8545, "the local chain"]] : []), [apiPort, "the API"], [webPort, "the web app"]])
  if (await busy(port)) { console.error(`Port ${port} is already in use, but ${name} needs it. Close the other program (or an earlier TrustSeal window) and try again.`); process.exit(1); }

const children = [];
let stopping = false;
const stop = (code = 0) => {
  if (stopping) return;
  stopping = true;
  for (const c of children) c.kill("SIGINT");
  setTimeout(() => process.exit(code), 1500);
};
const run = (name, cmd, args, opts = {}) => {
  const c = spawn(cmd, args, { stdio: ["ignore", "inherit", "inherit"], ...opts });
  children.push(c);
  c.on("exit", (code) => { if (!stopping) { console.error(`${name} stopped (code ${code}).`); stop(1); } });
  return c;
};
process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());

const node = process.execPath;
if (localChain) {
  run("Local chain", bin("anvil"), ["--silent", "--state", path.join(data, "chain.json"), "--state-interval", "3"]);
  await waitFor(8545, "The local chain");
}
run("API", node, ["--import", "tsx", "src/main.ts"], { cwd: "apps/api" });
await waitFor(apiPort, "The API");
const next = path.resolve("node_modules/next/dist/bin/next");
const web = { cwd: "apps/web", env: { ...process.env, API_URL: `http://127.0.0.1:${apiPort}`, NEXT_TELEMETRY_DISABLED: "1" } };
// The API address is fixed at build time, so build with the same settings the server will use.
if (production && spawnSync(node, [next, "build"], { ...web, stdio: "inherit" }).status !== 0) { console.error("The web build failed."); stop(1); await new Promise(() => {}); }
run("Web app", node, [next, production ? "start" : "dev", "-p", String(webPort), "-H", "127.0.0.1"], web);
await waitFor(webPort, "The web app");
console.log(`\n  TrustSeal is running: ${webUrl}\n  Press Ctrl+C to stop.\n`);

// Starts the local chain (unless RPC_URL is set), the API and the web app together. Ctrl+C stops everything.
// --production uses the optimized web build; --built skips making that build (the container image already has it).
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { keepGoodCopy, repairChain } from "./chain-state.mjs";
import { bin } from "./foundry.mjs";

const giveUp = (text) => { console.error(`\n${text}\n`); process.exit(1); };
if (Number(process.versions.node.split(".")[0]) < 22) giveUp(`TrustSeal needs Node.js 22 or newer, and this is ${process.version}. Install the LTS version from https://nodejs.org, open a new terminal and try again.`);
if (!existsSync("node_modules/next")) giveUp("The packages aren't installed yet. Run this first, in this folder: npm ci");
if (existsSync(".env")) process.loadEnvFile(".env");
const production = process.argv.includes("--production");
const localChain = !process.env.RPC_URL;
process.env.PUBLIC_URL ||= process.env.RENDER_EXTERNAL_URL || ""; // Render tells the app its own address
if (!process.env.PUBLIC_URL) delete process.env.PUBLIC_URL;
const webUrl = process.env.PUBLIC_URL || "http://localhost:3000";
const built = process.argv.includes("--built");
const apiPort = built ? 4000 : Number(process.env.API_PORT || 4000); // the web build has this address fixed inside it
if (built) process.env.API_PORT = "4000";
const webPort = Number(process.env.PORT || 3000);
const webHost = process.env.WEB_HOST || "127.0.0.1"; // this computer only, unless a container or server asks for more
const data = path.resolve(process.env.DATA_DIR || ".data");
process.env.DATA_DIR = data; // absolute, because the API runs from its own folder
mkdirSync(data, { recursive: true });
if (webPort === apiPort) { console.error(`PORT can't be ${apiPort}: TrustSeal uses that port internally.`); process.exit(1); }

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
const windows = process.platform === "win32";
/** `told`: the terminal already passed Ctrl+C to every child, as Windows does. */
const stop = (code = 0, told = false) => {
  if (stopping) return;
  stopping = true;
  if (localChain) keepGoodCopy(data);
  const left = () => children.filter((c) => c.exitCode === null && c.signalCode === null);
  // On Windows kill() ends a program at once, even while it is saving, so there we let Ctrl+C do its work.
  if (!(windows && told)) for (const c of left()) c.kill("SIGINT");
  // The chain and the database save before they exit; give them time, then stop whatever is left.
  const started = Date.now();
  const end = () => { if (localChain) keepGoodCopy(data); process.exit(code); };
  setInterval(() => { if (!left().length) end(); if (Date.now() - started > (windows ? 20_000 : 9000)) { left().forEach((c) => c.kill("SIGKILL")); end(); } }, 100);
};
const run = (name, cmd, args, opts = {}) => {
  const c = spawn(cmd, args, { stdio: ["ignore", "inherit", "inherit"], ...opts });
  children.push(c);
  c.on("error", (e) => { console.error(`${name} couldn't start: ${e.message}`); stop(1); });
  c.on("exit", (code) => {
    if (stopping) return;
    console.error(`${name} stopped (code ${code}).`);
    if (code === 3221225781) console.error("Windows is missing the Microsoft Visual C++ runtime. Install it from https://aka.ms/vs/17/release/vc_redist.x64.exe and try again.");
    stop(1);
  });
  return c;
};
process.on("SIGINT", () => stop(0, true));
process.on("SIGTERM", () => stop());
process.on("SIGHUP", () => stop(0, true)); // on Windows, closing the window; every child hears it too
process.on("SIGBREAK", () => stop(0, true));

const node = process.execPath;
if (localChain) {
  const state = repairChain(data);
  if (state === "restored") console.log("The saved chain was incomplete, so TrustSeal went back to the last complete copy (a few seconds older).");
  if (state === "fresh") console.log("The saved chain was damaged and can't be used. Starting a fresh demo.");
  run("Local chain", bin("anvil"), ["--silent", "--state", path.join(data, "chain.json"), "--state-interval", "3"]);
  await waitFor(8545, "The local chain");
  setInterval(() => keepGoodCopy(data), 2000);
}
run("API", node, ["--import", "tsx", "src/main.ts"], { cwd: "apps/api" });
await waitFor(apiPort, "The API");
const next = path.resolve("node_modules/next/dist/bin/next");
// The web server faces the internet and needs no secrets, so it doesn't get them.
const { MASTER_KEY, DATABASE_URL, SMTP_URL, RPC_URL, DEPLOYER_PRIVATE_KEY, POSTGRES_PASSWORD, ...open } = process.env;
const web = { cwd: "apps/web", env: { ...open, NODE_ENV: production ? "production" : "development", API_URL: `http://127.0.0.1:${apiPort}`, NEXT_TELEMETRY_DISABLED: "1" } };
// The API address is fixed at build time, so build with the same settings the server will use.
if (production && !built && spawnSync(node, [next, "build"], { ...web, stdio: "inherit" }).status !== 0) { console.error("The web build failed."); stop(1); await new Promise(() => {}); }
run("Web app", node, [next, production ? "start" : "dev", "-p", String(webPort), "-H", webHost], web);
await waitFor(webPort, "The web app");
console.log(`\n  TrustSeal is running: ${webUrl}\n  ${localChain ? "Demo mode, on a local test chain." : `Live mode, on chain ${process.env.CHAIN_ID}.`} Press Ctrl+C to stop.\n`);

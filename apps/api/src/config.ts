import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Addresses } from "@trustseal/verify";
import type { Hex } from "viem";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
if (existsSync(path.join(ROOT, ".env"))) process.loadEnvFile(path.join(ROOT, ".env"));
export const DATA = process.env.DATA_DIR || path.join(ROOT, ".data");
mkdirSync(DATA, { recursive: true });

const env = (k: string, d = "") => process.env[k]?.trim() || d;
export const LOCAL_CHAIN = 31337;
export const chainId = Number(env("CHAIN_ID", String(LOCAL_CHAIN)));
/** Demo mode exists only on the throwaway local chain, whose keys are public test keys. */
export const DEMO = chainId === LOCAL_CHAIN;

let keyProblem = "";
function masterKey(): Buffer {
  const given = env("MASTER_KEY"), file = path.join(DATA, "master.key");
  // Adding a .env later must not lock an existing local demo out of its own data.
  if (given && !(DEMO && existsSync(file))) {
    const k = Buffer.from(given, "base64");
    if (k.length !== 32) keyProblem = "MASTER_KEY must be 32 random bytes in base64. `npm run setup` makes one";
    return k;
  }
  // An empty key can't encrypt anything, and the server won't start with one.
  if (!DEMO) { keyProblem = "MASTER_KEY is required. `npm run setup` makes one"; return Buffer.alloc(0); }
  if (!existsSync(file)) writeFileSync(file, randomBytes(32), { mode: 0o600 });
  return readFileSync(file);
}
const local = (u: string) => /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(u);
const publicUrl = env("PUBLIC_URL", "http://localhost:3000").replace(/\/$/, "");
const rpcUrl = env("RPC_URL", "http://127.0.0.1:8545");
export const config = {
  chainId,
  rpcUrl,
  /** What browsers use. RPC_URL often contains a private API key, so it is never handed out. */
  publicRpcUrl: DEMO ? `${publicUrl}/v1/rpc` : env("PUBLIC_RPC_URL", chainId === 80002 ? "https://rpc-amoy.polygon.technology" : ""),
  publicUrl,
  /** Proxies between the visitor and this app (hosting platforms usually have 1). Used to find the visitor's address for rate limits. */
  proxyHops: Number(env("PROXY_HOPS", local(publicUrl) ? "0" : "1")),
  port: Number(env("API_PORT", "4000")),
  databaseUrl: env("DATABASE_URL"),
  smtpUrl: env("SMTP_URL"),
  mailFrom: env("MAIL_FROM", "TrustSeal <no-reply@example.com>"),
  confirmations: DEMO ? 0 : 2,
  syncEveryMs: DEMO ? 0 : 3000,
  masterKey: masterKey(),
  explorerTx: chainId === 80002 ? "https://amoy.polygonscan.com/tx/" : null,
};

/** Stop at startup with a clear list instead of failing later in front of a user. */
export function checkConfig() {
  const problems: string[] = keyProblem ? [keyProblem] : [];
  try { if (new URL(publicUrl).origin !== publicUrl) throw 0; } catch { problems.push("PUBLIC_URL must be an address with no path, such as https://trustseal.example.com"); }
  if (!publicUrl.startsWith("https://") && !local(publicUrl)) problems.push("PUBLIC_URL must start with https://. Passkeys and the wallet don't work without it");
  if (!Number.isInteger(chainId) || chainId < 1) problems.push("CHAIN_ID must be a number");
  if (!Number.isInteger(config.proxyHops) || config.proxyHops < 0) problems.push("PROXY_HOPS must be 0 or more");
  if (DEMO && env("RPC_URL") && !local(env("RPC_URL"))) problems.push("RPC_URL is set, so set CHAIN_ID too (80002 for Polygon Amoy)");
  if (!DEMO) {
    if (!env("RPC_URL")) problems.push("RPC_URL is required when CHAIN_ID is set");
    if (!config.publicRpcUrl) problems.push("PUBLIC_RPC_URL is required for this chain: a public address browsers may use");
    if (!config.smtpUrl) problems.push("SMTP_URL is required: people sign in with a code sent by email");
    if (/example\.com/.test(config.mailFrom)) problems.push("MAIL_FROM must be an address your mail provider lets you send from");
  }
  if (config.smtpUrl && !/^smtps?:\/\//.test(config.smtpUrl)) problems.push("SMTP_URL must start with smtp:// or smtps://");
  if (problems.length) throw new Error(`Please fix the settings:\n- ${problems.join("\n- ")}`);
}
export type Deployment = { deploymentId: string; chainId: number; block: number; addresses: Addresses };
const deploymentFile = path.join(DEMO ? DATA : path.join(ROOT, "deployments"), `${chainId}.json`);
export const loadDeployment = (): Deployment | null => (env("DEPLOYMENT") ? JSON.parse(env("DEPLOYMENT")) : existsSync(deploymentFile) ? JSON.parse(readFileSync(deploymentFile, "utf8")) : null);
export function saveDeployment(d: Deployment) {
  mkdirSync(path.dirname(deploymentFile), { recursive: true });
  writeFileSync(deploymentFile, JSON.stringify(d, null, 2));
}

/** Anvil's published test accounts. Worthless everywhere except the local chain. */
export const DEMO_KEYS: Hex[] = [
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
  "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
  "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a",
  "0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6",
  "0x47e179ec197488593b187f80a00eb0da91f1b9d0b13f8733639f19c30a34926a",
  "0x8b3a350cf5c34c9194ca85829a2df0ec3153be0318b5e2d3348e872092edffba",
  "0x92db14e403b83dfe3df233f83dfa3a0d7096f21ca9b0d6d6b8d88b2b4ec1564e",
];

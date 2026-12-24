import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import Fastify from "fastify";
import { ZodError } from "zod";
import { authRoutes } from "./auth";
import { config, DEMO, loadDeployment, type Deployment } from "./config";
import { closeDb, getMeta, openDb, q, setMeta, TABLES } from "./db";
import { deployDemo } from "./deploy";
import { Problem } from "./http";
import { labRoutes } from "./lab";
import { chain, connect, sync } from "./registry";
import { routes } from "./routes";
import { seed } from "./seed";

const alive = async (d: Deployment | null) => {
  if (!d) return false;
  connect(d);
  const code = await chain.client.getCode({ address: d.addresses.trustRegistry });
  return !!code && code !== "0x";
};
async function prepare() {
  let d = loadDeployment();
  const known = await getMeta("deployment");
  if (DEMO) {
    if (!(await alive(d)) || known !== d!.deploymentId) {
      // The local chain is new, so start the demo database afresh to match it.
      console.log("Setting up a fresh demo: deploying contracts and approving two issuers…");
      await q(`truncate ${TABLES.join(",")} restart identity cascade`);
      d = await deployDemo();
      connect(d);
      await seed();
      await setMeta("deployment", d.deploymentId);
    }
  } else {
    if (!(await alive(d))) throw new Error(`No contracts found for chain ${config.chainId}. Run "npm run deploy" first.`);
    if (known && known !== d!.deploymentId) throw new Error("This database belongs to a different deployment.");
    await setMeta("deployment", d!.deploymentId);
  }
  await sync();
}

await openDb();
await prepare();

const app = Fastify({ logger: { level: process.env.LOG_LEVEL ?? "warn", redact: ["req.headers.cookie"] }, bodyLimit: 1024 * 1024, trustProxy: "loopback" });
await app.register(cookie);
await app.register(rateLimit, { max: DEMO ? 3000 : 300, timeWindow: "1 minute" });
app.setErrorHandler((e: any, req, reply) => {
  const isChain = /HTTP request failed|fetch failed|ECONNREFUSED|timed out/i.test(String(e?.message));
  const p = e instanceof Problem ? e
    : e instanceof ZodError ? new Problem(400, "invalid-request", e.issues.map((i) => i.message).join("; "))
    : isChain ? new Problem(503, "chain-unavailable", "We couldn't reach the blockchain network. Your data is safe. Try again.")
    : e.statusCode && e.statusCode < 500 ? new Problem(e.statusCode, "invalid-request", e.message)
    : new Problem(500, "server-error", `Something went wrong (ref ${req.id}).`);
  if (p.status >= 500) req.log.error(e);
  return reply.status(p.status).type("application/problem+json").send({ type: `https://trustseal.app/problems/${p.type}`, title: p.type, status: p.status, detail: p.message, ...p.extra });
});
// Session cookies are SameSite=Strict; checking the page's origin as well stops other sites from posting on someone's behalf.
app.addHook("onRequest", async (req) => {
  const from = req.headers.origin;
  if (req.method !== "GET" && from && from !== new URL(config.publicUrl).origin) throw new Problem(403, "wrong-origin", `Open TrustSeal at ${config.publicUrl} and try again.`);
});
app.addHook("onSend", async (_req, reply) => { reply.header("x-content-type-options", "nosniff"); if (!reply.hasHeader("cache-control")) reply.header("cache-control", "no-store"); });
await app.register(async (v1) => {
  v1.get("/health", async () => ({ ok: true, chain: Number(await chain.client.getBlockNumber()) }));
  authRoutes(v1);
  routes(v1);
  labRoutes(v1);
}, { prefix: "/v1" });

const jobs = setInterval(async () => {
  try {
    await sync();
    await q("update results set private_ct=null where delete_after<now() and private_ct is not null");
    await q("delete from sessions where last_seen<now()-interval '12 hours'");
  } catch (e) { app.log.warn(e); }
}, 3000);
await app.listen({ port: config.port, host: process.env.API_HOST ?? "127.0.0.1" });
console.log(`TrustSeal API ready on port ${config.port} (${DEMO ? "local demo chain" : `chain ${config.chainId}`})`);

for (const sig of ["SIGINT", "SIGTERM"] as const) process.on(sig, async () => { clearInterval(jobs); await app.close(); await closeDb(); process.exit(0); });

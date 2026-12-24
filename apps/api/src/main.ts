import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import { randomUUID } from "node:crypto";
import Fastify, { LogController } from "fastify";
import { ZodError } from "zod";
import { authRoutes } from "./auth";
import { checkConfig, config, DEMO, loadDeployment, type Deployment } from "./config";
import { closeDb, getMeta, openDb, q, requestId, setMeta, TABLES } from "./db";
import { deployDemo } from "./deploy";
import { Problem } from "./http";
import { holderExtras } from "./holder-extras";
import { labRoutes } from "./lab";
import { checkMail, closeMail, drainOutbox, mailEnabled, mailState } from "./mail";
import { lookup } from "./crypto";
import { chain, connect, lastSync, loadEvents, sync } from "./registry";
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
  const known = await getMeta("deployment"), dbChain = await getMeta("chain_id");
  if (dbChain && dbChain !== String(config.chainId)) throw new Error(`This database holds data for chain ${dbChain}, but CHAIN_ID is ${config.chainId}. Use a separate database.`);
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
    const onChain = await chain.client.getChainId();
    if (onChain !== config.chainId) throw new Error(`RPC_URL is for chain ${onChain}, but CHAIN_ID is ${config.chainId}.`);
    if (known && known !== d!.deploymentId) throw new Error("This database belongs to a different deployment.");
    await setMeta("deployment", d!.deploymentId);
  }
  // A different key would start fine and then fail to read anything already stored.
  const mark = lookup("master-key-check"), before = await getMeta("key_check");
  if (before && before !== mark) throw new Error(DEMO ? "The demo's encryption key has changed, so its data can't be read. Run `npm run reset` for a fresh demo." : "MASTER_KEY isn't the one this database was created with. Put the original key back.");
  await setMeta("key_check", mark);
  await setMeta("chain_id", String(config.chainId));
  await loadEvents();
  await sync();
}
/** Hosted databases and blockchain services can take a moment to answer after a restart. */
async function patiently(name: string, fn: () => Promise<void>) {
  for (let i = 1; ; i++) {
    try { return await fn(); } catch (e: any) {
      if (i >= 10 || !/ECONN|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|timeout|terminated|starting up|HTTP request failed|fetch failed/i.test(`${e?.code} ${e?.message} ${e?.errors?.[0]?.code}`)) throw e;
      console.log(`${name} isn't answering yet; trying again (${i} of 10)…`);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

try {
  checkConfig();
  await patiently("The database", () => openDb());
  await patiently("The blockchain", prepare);
} catch (e: any) { console.error(`\nTrustSeal can't start. ${e?.message || e?.errors?.[0]?.message || e}\n`); process.exit(1); }
if (mailEnabled) checkMail().then(() => console.log("Mail server connected."), (e) => console.error(`WARNING: the mail server didn't accept the connection (${e?.code ?? "error"}: ${e?.message}). Sign-in codes and invites won't arrive until this is fixed.`));

// Requests arrive through our web server, which passes on the address list the hosting platform wrote.
const app = Fastify({ logger: { level: process.env.LOG_LEVEL ?? (DEMO ? "warn" : "info") }, logController: new LogController({ disableRequestLogging: true }), bodyLimit: 1024 * 1024, trustProxy: (_address, hop) => hop < config.proxyHops, genReqId: () => randomUUID() });
// Repeated after the body is read, because reading it can lose the context.
for (const step of ["onRequest", "preValidation"] as const) app.addHook(step as "onRequest", (req, _reply, done) => requestId.run(req.id, done));
// Log the route, never the address itself: claim and share links contain secrets.
app.addHook("onResponse", async (req, reply) => { if (req.routeOptions.url !== "/v1/health") req.log.info({ route: `${req.method} ${req.routeOptions.url ?? "unknown"}`, status: reply.statusCode, ms: Math.round(reply.elapsedTime) }); });
await app.register(cookie);
await app.register(rateLimit, { max: DEMO ? 3000 : 300, timeWindow: "1 minute" });
app.setErrorHandler((e: any, req, reply) => {
  const isChain = /HTTP request failed|fetch failed|took too long|Request exceeds/i.test(String(e?.message)); // viem's errors
  const isDatabase = /^(ECONN|ETIMEDOUT|EPIPE|ENOTFOUND|EAI_AGAIN|08|57P)/.test(String(e?.code ?? e?.errors?.[0]?.code)) || /Connection terminated|timeout exceeded when trying to connect/i.test(String(e?.message));
  const p = e instanceof Problem ? e
    : e instanceof ZodError ? new Problem(400, "invalid-request", e.issues.map((i) => i.message).join("; "))
    : isChain ? new Problem(503, "chain-unavailable", "We couldn't reach the blockchain network. Your data is safe. Try again.")
    : isDatabase ? new Problem(503, "unavailable", "TrustSeal can't reach its database right now. Try again in a minute.")
    : e.statusCode && e.statusCode < 500 ? new Problem(e.statusCode, "invalid-request", e.message)
    : new Problem(500, "server-error", `Something went wrong (ref ${req.id}).`);
  if (p.status >= 500 && !(e instanceof Problem)) req.log.error(e);
  return reply.status(p.status).type("application/problem+json").send({ type: `https://trustseal.app/problems/${p.type}`, title: p.type, status: p.status, detail: p.message, ...p.extra });
});
// Session cookies are SameSite=Strict; checking the page's origin as well stops other sites from posting on someone's behalf.
app.addHook("onRequest", async (req) => {
  const from = req.headers.origin;
  if (req.method !== "GET" && from && from !== new URL(config.publicUrl).origin) throw new Problem(403, "wrong-origin", `Open TrustSeal at ${config.publicUrl} and try again.`);
});
app.addHook("onSend", async (_req, reply) => { reply.header("x-content-type-options", "nosniff"); if (!reply.hasHeader("cache-control")) reply.header("cache-control", "no-store"); });
await app.register(async (v1) => {
  // Alive means the server and database work. A blockchain outage is reported, but restarting us wouldn't fix it.
  v1.get("/health", async () => {
    await q("select 1");
    const block = await chain.client.getBlockNumber().then(Number, () => null);
    return { ok: true, chain: block, chainReachable: block !== null, lastSync: lastSync() ? new Date(lastSync()).toISOString() : null, mail: await mailState() };
  });
  authRoutes(v1);
  routes(v1);
  holderExtras(v1);
  labRoutes(v1);
}, { prefix: "/v1" });

let busy = false;
const every = (ms: number, name: string, fn: () => Promise<unknown>) => { let on = false; return setInterval(async () => { if (on || busy) return; on = true; try { await fn(); } catch (e: any) { app.log.warn({ job: name, error: e?.shortMessage ?? e?.message }); } finally { on = false; } }, ms); };
const jobs = [
  every(DEMO ? 3000 : 6000, "sync", sync),
  every(2000, "mail", () => drainOutbox((e) => app.log.error(e))),
  // Keep promises about how long personal data stays.
  every(60_000, "cleanup", async () => {
    await q("update results set private_ct=null where delete_after<now() and private_ct is not null");
    await q("delete from sessions where last_seen<now()-interval '12 hours'");
    await q("delete from otps where window_start<now()-interval '2 hours'");
    await q("update credentials set delivery_ct=null where delivery_ct is not null and signed_at<now()-interval '24 hours'");
    await q("update credentials set claims_ct=null, email_ct=null where state='invited' and claims_ct is not null and claim_expires<now()-interval '30 days'");
    await q("delete from shares where expires_at<now() or (envelope_ct is null and created_at<now()-interval '1 hour')");
  }),
];
await app.listen({ port: config.port, host: process.env.API_HOST ?? "127.0.0.1" });
console.log(`TrustSeal API ready on port ${config.port} (${DEMO ? "local demo chain" : `chain ${config.chainId}`})`);

const stop = async () => {
  if (busy) return;
  busy = true;
  jobs.forEach(clearInterval);
  setTimeout(() => process.exit(1), 8000).unref();
  await app.close();
  closeMail();
  await closeDb();
  process.exit(0);
};
for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.on(sig, stop);

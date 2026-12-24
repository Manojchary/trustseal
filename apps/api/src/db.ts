import { AsyncLocalStorage } from "node:async_hooks";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import { config, DATA, ROOT } from "./config";
import { hashHex } from "./crypto";

export type Row = Record<string, any>;
export type Q = <T = Row>(sql: string, params?: unknown[]) => Promise<T[]>;

const DIR = path.join(ROOT, "apps/api/migrations");
const MIGRATIONS = readdirSync(DIR).filter((f) => /^\d+_.+\.sql$/.test(f)).sort().map((name) => ({ name, sql: readFileSync(path.join(DIR, name), "utf8") }));
/** Our own tables only, so a demo reset never touches anything else in a shared database. */
export const TABLES = MIGRATIONS.flatMap((m) => [...m.sql.matchAll(/create table if not exists (\w+)/g)].map((x) => x[1]));

export let q: Q;
export let tx: <T>(fn: (q: Q) => Promise<T>) => Promise<T>;
export let closeDb: () => Promise<void>;

export async function openDb(dir = path.join(DATA, "db")) {
  let run: (sql: string) => Promise<unknown>, unlock = async () => {};
  if (config.databaseUrl) {
    const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 10, connectionTimeoutMillis: 10_000, idleTimeoutMillis: 30_000 });
    pool.on("error", (e) => console.error("Database connection lost; a new one opens on the next query.", e.message)); // without this, one dropped connection stops the server
    q = async (sql, params) => (await pool.query(sql, params as any[])).rows as any;
    tx = async (fn) => {
      const client = await pool.connect();
      try {
        await client.query("begin");
        const out = await fn(async (sql, params) => (await client.query(sql, params as any[])).rows as any);
        await client.query("commit");
        return out;
      } catch (e) { await client.query("rollback").catch(() => {}); throw e; } finally { client.release(); }
    };
    closeDb = () => pool.end();
    // Two copies starting together must not migrate at the same time.
    const client = await pool.connect();
    await client.query("select pg_advisory_lock(4243)");
    run = (sql) => client.query(sql);
    unlock = async () => { await client.query("select pg_advisory_unlock(4243)"); client.release(); };
  } else {
    const db = new PGlite(dir);
    q = async (sql, params) => (await db.query(sql, params as any[])).rows as any;
    tx = (fn) => db.transaction((t) => fn(async (sql, params) => (await t.query(sql, params as any[])).rows as any)) as any;
    closeDb = () => db.close();
    run = (sql) => db.exec(sql);
  }
  try {
    await run("create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())");
    const done = new Set((await q("select name from schema_migrations")).map((r) => r.name));
    for (const m of MIGRATIONS) if (!done.has(m.name)) {
      try { await run(`begin;\n${m.sql}\ninsert into schema_migrations (name) values ('${m.name}');\ncommit;`); }
      catch (e) { await run("rollback").catch(() => {}); throw new Error(`Migration ${m.name} failed: ${(e as Error).message}`); }
    }
  } finally { await unlock(); }
}
export const one = async <T = Row>(sql: string, params?: unknown[]): Promise<T | undefined> => (await q<T>(sql, params))[0];
export const getMeta = async (k: string) => (await one("select v from meta where k=$1", [k]))?.v as string | undefined;
export const setMeta = (k: string, v: string) => q("insert into meta values ($1,$2) on conflict (k) do update set v=$2", [k, v]);

/** The request being served, so audit rows can name it. */
export const requestId = new AsyncLocalStorage<string>();
/** jsonb doesn't keep key order, so hash a sorted form that can be rebuilt from the stored row. */
const canonical = (v: any): any => (Array.isArray(v) ? v.map(canonical) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => [k, canonical(v[k])])) : v);
const auditHash = (r: Row) => hashHex(JSON.stringify([r.prev_hash, new Date(r.at).toISOString(), r.actor, r.action, r.target, canonical(r.meta), r.request_id]));

/** Append-only and hash-chained: each row commits to the one before it. Never pass personal data in `meta`. */
export async function audit(actor: string, action: string, target: string | null, meta: Row = {}) {
  await tx(async (t) => {
    await t("select pg_advisory_xact_lock(4242)");
    const prev_hash = (await t("select row_hash from audit_log order by id desc limit 1"))[0]?.row_hash ?? "0".repeat(64);
    const r = { at: new Date().toISOString(), actor, action, target, meta, prev_hash, request_id: requestId.getStore() ?? null };
    await t("insert into audit_log (at,actor,action,target,meta,prev_hash,row_hash,request_id,v) values ($1,$2,$3,$4,$5,$6,$7,$8,2)", [r.at, actor, action, target, JSON.stringify(meta), prev_hash, auditHash(r), r.request_id]);
  });
}
/** Recomputes the whole chain. Rows written before version 2 can only be checked for their links. */
export async function verifyAudit() {
  let prev = "0".repeat(64), last = 0, rows = 0;
  for (;;) {
    const page = await q("select * from audit_log where id>$1 order by id limit 1000", [last]);
    if (!page.length) return { ok: true, rows, brokenAt: null as number | null };
    for (const r of page) {
      if (r.prev_hash !== prev || (r.v >= 2 && auditHash(r) !== r.row_hash)) return { ok: false, rows, brokenAt: Number(r.id) as number | null };
      prev = r.row_hash; last = Number(r.id); rows++;
    }
  }
}

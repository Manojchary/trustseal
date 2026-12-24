import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import { config, DATA } from "./config";
import { hashHex } from "./crypto";

export type Row = Record<string, any>;
export type Q = <T = Row>(sql: string, params?: unknown[]) => Promise<T[]>;

const SCHEMA = `
create table if not exists meta (k text primary key, v text not null);
create table if not exists users (id uuid primary key default gen_random_uuid(), email_ct text not null, email_hmac text not null unique, display_name text, created_at timestamptz not null default now());
create table if not exists otps (email_hmac text primary key, code_hash text not null, expires_at timestamptz not null, attempts int not null default 0);
create table if not exists sessions (token_hash text primary key, user_id uuid not null references users(id) on delete cascade, wallet text, wallet_nonce text, webauthn_challenge text, last_seen timestamptz not null default now());
create table if not exists passkeys (id text primary key, user_id uuid not null references users(id) on delete cascade, public_key text not null, counter bigint not null default 0, transports jsonb, created_at timestamptz not null default now());
create table if not exists webauthn_challenges (challenge text primary key, expires_at timestamptz not null);
create table if not exists orgs (id uuid primary key default gen_random_uuid(), kind text not null check (kind in ('issuer','verifier')), legal_name text not null, domain text unique, domain_token text, domain_verified_at timestamptz, issuer_id text unique, verified boolean not null default false, created_at timestamptz not null default now());
create table if not exists memberships (user_id uuid not null references users(id) on delete cascade, org_id uuid not null references orgs(id) on delete cascade, role text not null check (role in ('issuer_admin','issuer_staff','verifier')), primary key (user_id, org_id, role));
create table if not exists applications (id uuid primary key default gen_random_uuid(), org_id uuid not null references orgs(id), admin_address text not null, key_id text not null, schema_ids jsonb not null, evidence jsonb not null, evidence_hash text not null, status text not null default 'submitted' check (status in ('submitted','approved','rejected')), decision_note text, created_at timestamptz not null default now());
create table if not exists evidence_files (id uuid primary key default gen_random_uuid(), application_id uuid not null references applications(id) on delete cascade, name text not null, mime text not null, content_ct text not null);
create table if not exists issuer_keys (key_id text primary key, issuer_id text not null, public_key text not null, private_ct text not null, frozen boolean not null default false, created_at timestamptz not null default now());
create table if not exists reasons (hash text primary key, doc jsonb not null);
create table if not exists templates (id uuid primary key default gen_random_uuid(), issuer_id text not null, vct text not null, name text not null, achievement text not null, field text not null, disclosable jsonb not null, validity_days int, archived boolean not null default false, created_at timestamptz not null default now(), unique (issuer_id, name));
create table if not exists batches (id uuid primary key default gen_random_uuid(), issuer_id text not null, root text not null, key_id text not null, records jsonb not null, chain_batch_id bigint, tx_hash text, anchored_at timestamptz, created_at timestamptz not null default now());
create table if not exists credentials (id uuid primary key default gen_random_uuid(), issuer_id text not null, template_id uuid not null references templates(id), reference text not null, holder_hmac text not null, holder_hint text not null, claims_ct text, state text not null default 'invited' check (state in ('invited','signed','anchored')), revoked boolean not null default false, suspended boolean not null default false, status_reason text, status_changed_at timestamptz, status_index int not null, key_id text, claim_hash text not null unique, claim_expires timestamptz not null, binding_nonce text, holder_user uuid references users(id), leaf text, leaf_salt text, proof jsonb, batch_id uuid references batches(id), signed_at timestamptz, created_at timestamptz not null default now(), unique (issuer_id, status_index));
create index if not exists credentials_reference on credentials (issuer_id, reference);
create table if not exists status_lists (issuer_id text not null, purpose text not null, version int not null, hash text not null, uri text not null, jwt text not null, members jsonb not null, created_at timestamptz not null default now(), primary key (issuer_id, purpose, hash));
create table if not exists requests (id uuid primary key default gen_random_uuid(), org_id uuid not null references orgs(id), created_by uuid not null references users(id), vct text not null, claims jsonb not null, purpose text not null, nonce text not null unique, expires_at timestamptz not null, state text not null default 'open' check (state in ('open','responded')), created_at timestamptz not null default now());
create table if not exists results (id uuid primary key default gen_random_uuid(), request_id uuid not null unique references requests(id), outcome jsonb not null, disclosed_names jsonb not null, private_ct text, delete_after timestamptz not null, created_at timestamptz not null default now());
create table if not exists audit_log (id bigserial primary key, at timestamptz not null default now(), actor text not null, action text not null, target text, meta jsonb not null, prev_hash text not null, row_hash text not null);
create or replace function audit_is_append_only() returns trigger as $$ begin raise exception 'audit_log is append-only'; end $$ language plpgsql;
create or replace trigger audit_guard before update or delete on audit_log for each row execute function audit_is_append_only();
`;

/** Our own tables only, so a reset never touches anything else in a shared database. */
export const TABLES = [...SCHEMA.matchAll(/create table if not exists (\w+)/g)].map((m) => m[1]);

export let q: Q;
export let tx: <T>(fn: (q: Q) => Promise<T>) => Promise<T>;
export let closeDb: () => Promise<void>;

export async function openDb(dir = path.join(DATA, "db")) {
  if (config.databaseUrl) {
    const pool = new pg.Pool({ connectionString: config.databaseUrl });
    q = async (sql, params) => (await pool.query(sql, params as any[])).rows as any;
    tx = async (fn) => {
      const client = await pool.connect();
      try {
        await client.query("begin");
        const out = await fn(async (sql, params) => (await client.query(sql, params as any[])).rows as any);
        await client.query("commit");
        return out;
      } catch (e) { await client.query("rollback"); throw e; } finally { client.release(); }
    };
    closeDb = () => pool.end();
    await pool.query(SCHEMA);
  } else {
    const db = new PGlite(dir);
    q = async (sql, params) => (await db.query(sql, params as any[])).rows as any;
    tx = (fn) => db.transaction((t) => fn(async (sql, params) => (await t.query(sql, params as any[])).rows as any)) as any;
    closeDb = () => db.close();
    await db.exec(SCHEMA);
  }
}
export const one = async <T = Row>(sql: string, params?: unknown[]): Promise<T | undefined> => (await q<T>(sql, params))[0];
export const getMeta = async (k: string) => (await one("select v from meta where k=$1", [k]))?.v as string | undefined;
export const setMeta = (k: string, v: string) => q("insert into meta values ($1,$2) on conflict (k) do update set v=$2", [k, v]);

/** Append-only and hash-chained: each row commits to the one before it. Never pass personal data in `meta`. */
export async function audit(actor: string, action: string, target: string | null, meta: Row = {}) {
  await tx(async (t) => {
    await t("select pg_advisory_xact_lock(4242)");
    const prev = (await t("select row_hash from audit_log order by id desc limit 1"))[0]?.row_hash ?? "0".repeat(64);
    const at = new Date().toISOString();
    const hash = hashHex(JSON.stringify([prev, at, actor, action, target, meta]));
    await t("insert into audit_log (at,actor,action,target,meta,prev_hash,row_hash) values ($1,$2,$3,$4,$5,$6,$7)", [at, actor, action, target, JSON.stringify(meta), prev, hash]);
  });
}

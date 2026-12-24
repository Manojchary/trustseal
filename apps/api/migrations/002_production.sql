-- Audit rows name the request, and hash a form that can be recomputed from the row.
alter table audit_log add column if not exists request_id text;
alter table audit_log add column if not exists v int not null default 1;
create index if not exists audit_target on audit_log (target);

-- Chain events survive a restart, so starting up doesn't re-read the whole chain history.
create table if not exists chain_events (block bigint not null, idx int not null, data jsonb not null, primary key (block, idx));

-- Mail is queued and retried. Messages are encrypted and erased once sent.
create table if not exists outbox (id uuid primary key default gen_random_uuid(), credential_id uuid references credentials(id) on delete cascade, message_ct text not null, attempts int not null default 0, next_at timestamptz not null default now(), created_at timestamptz not null default now());
create index if not exists outbox_next on outbox (next_at);
alter table credentials add column if not exists email_ct text;
alter table credentials add column if not exists mail_state text;
alter table otps add column if not exists sent_at timestamptz not null default now();
alter table otps add column if not exists window_start timestamptz not null default now();
alter table otps add column if not exists sends int not null default 0;

-- If the connection drops while a credential is delivered, the same holder key can fetch it again for a day.
alter table credentials add column if not exists delivery_ct text;
alter table credentials add column if not exists holder_key text;

create table if not exists wallet_backups (user_id uuid primary key references users(id) on delete cascade, blob text not null, updated_at timestamptz not null default now());
create table if not exists reissues (id uuid primary key default gen_random_uuid(), credential_id uuid not null unique references credentials(id), user_id uuid not null references users(id), content_ct text, state text not null default 'open' check (state in ('open','approved','declined')), created_at timestamptz not null default now());
create table if not exists shares (id uuid primary key default gen_random_uuid(), user_id uuid not null references users(id) on delete cascade, token_hash text unique, nonce text not null, label text, claims jsonb, envelope_ct text, signed_at timestamptz, max_views int not null, views int not null default 0, expires_at timestamptz not null, created_at timestamptz not null default now());

create index if not exists credentials_holder on credentials (holder_user);
create index if not exists requests_org on requests (org_id, created_at desc);
create index if not exists results_purge on results (delete_after) where private_ct is not null;

-- A domain is only taken once someone has proved they own it. An issuer and a verifier may share one.
alter table orgs drop constraint if exists orgs_domain_key;
create unique index if not exists orgs_verified_domain on orgs (kind, domain) where domain_verified_at is not null;

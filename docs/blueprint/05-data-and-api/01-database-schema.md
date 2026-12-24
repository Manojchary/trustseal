# 05.1 · Database Schema (PostgreSQL)

Conventions: `id uuid pk default gen_random_uuid()`, `created_at timestamptz default now()`, `updated_at`. `*_ct` = ciphertext (bytea), `*_hmac` = keyed hash for lookup. Chain-mirrored tables are **caches**; the chain wins on conflict.

## 1. Entity-relationship diagram

```mermaid
erDiagram
    USERS ||--o{ MEMBERSHIPS : has
    ORGANIZATIONS ||--o{ MEMBERSHIPS : has
    ORGANIZATIONS ||--o| ISSUERS : "may be"
    ORGANIZATIONS ||--o| VERIFIER_PROFILES : "may be"
    ORGANIZATIONS ||--o{ ISSUER_APPLICATIONS : submits
    ISSUERS ||--o{ ISSUER_KEYS : has
    ISSUERS ||--o{ ISSUER_SCOPES : has
    CREDENTIAL_TYPES ||--o{ ISSUER_SCOPES : "scoped by"
    CREDENTIAL_TYPES ||--o{ TEMPLATES : "based on"
    ISSUERS ||--o{ TEMPLATES : owns
    TEMPLATES ||--o{ CREDENTIAL_RECORDS : produces
    ISSUERS ||--o{ STATUS_LISTS : owns
    STATUS_LISTS ||--o{ CREDENTIAL_RECORDS : indexes
    ISSUERS ||--o{ BATCHES : anchors
    BATCHES ||--o{ CREDENTIAL_RECORDS : contains
    CREDENTIAL_RECORDS ||--o| CLAIM_INVITES : "invited by"
    USERS ||--o{ HOLDER_BACKUPS : stores
    VERIFIER_PROFILES ||--o{ PRESENTATION_REQUESTS : creates
    PRESENTATION_REQUESTS ||--o| VERIFICATION_RESULTS : yields
    COUNCIL_PROPOSALS ||--o{ COUNCIL_APPROVALS : collects
    CHAIN_EVENTS }o--|| ISSUERS : about
    AUDIT_LOG }o--|| USERS : "actor"
```

## 2. Tables

### Identity & orgs

**users**: `id`, `email_ct`, `email_hmac` (unique), `display_name`, `passkey_credentials jsonb`, `last_login_at`, `status` (`active|disabled`).

**organizations**: `id`, `legal_name`, `display_name`, `domain` (unique, lowercase), `domain_verified_at`, `domain_txt_token_hash`, `type` (`issuer|verifier|council`), `country` default `IN`.

**memberships**: `user_id`, `org_id`, `role` (`issuer_staff|issuer_admin|verifier|council_member|platform_operator`), pk(`user_id`,`org_id`,`role`), `wallet_address` (nullable, checksummed; for admin/council).

### Registry (off-chain workflow + chain cache)

**issuer_applications**: `id`, `org_id`, `requested_schema_ids text[]`, `evidence jsonb` (array of {file_key, sha256, label}), `evidence_bundle_hash`, `status` (`submitted|under_review|approved|rejected|withdrawn`), `reviewer_notes_ct`, `proposal_id` (chain proposal, nullable).

**issuers** (cache of `TrustRegistry`): `issuer_id bytea(32) pk`, `org_id` unique, `admin_address`, `status` (`NONE|ACTIVE|SUSPENDED|REVOKED`), `activated_at`, `suspended_at`, `revoked_effective_from`, `metadata_hash`, `metadata_uri`, `last_synced_block`.

**issuer_keys**: `issuer_id`, `key_id bytea(32)`, `alg`, `public_jwk jsonb`, `signing_ref` (pointer into signing service; never the key), `valid_from`, `valid_until`, `compromised_at`, pk(`issuer_id`,`key_id`).

**credential_types**: `schema_id bytea(32) pk` (= keccak256(vct)), `vct` unique, `name`, `json_schema jsonb`, `default_disclosable text[]`, `version`.

**issuer_scopes** (cache): `issuer_id`, `schema_id`, `added_at`, `removed_at`.

**council_proposals** (cache + UI drafts): `proposal_id bigint pk`, `action`, `payload jsonb`, `reason_hash`, `reason_doc jsonb` (public part), `status` (`open|executed|expired`), `created_by`, `expires_at`.

**council_approvals**: `proposal_id`, `approver_address`, `tx_hash`, pk(`proposal_id`,`approver_address`).

### Issuance

**templates**: `id`, `issuer_id`, `schema_id`, `name`, `disclosable_claims text[]`, `always_disclosed_claims text[]`, `validity_days` (nullable → no exp), `retention_days` default 30, `status` (`draft|active|archived`).

**credential_records**: `id`, `issuer_id`, `template_id`, `issuer_reference` (issuer's own ID, e.g. roll no. hashed or not, issuer's choice), `holder_email_hmac`, `claims_ct`, `data_key_ct`, `state` (`drafted|invited|signed|anchored|revoked`), `suspended bool`, `rev_list_id`, `sus_list_id`, `status_index int`, `key_id`, `batch_id` (nullable), `leaf_hash`, `leaf_salt_ct`, `issued_jwt_sha256`, `signed_at`, `purged_at`.
- Unique (`rev_list_id`, `status_index`).
- Note: the full SD-JWT is **not** stored server-side after delivery (holder keeps it); only its hash.

**claim_invites**: `id`, `credential_record_id`, `token_hash`, `expires_at`, `used_at`, `binding_nonce`, `holder_user_id`.

**batches**: `id`, `issuer_id`, `chain_batch_id` (nullable until anchored), `merkle_root`, `leaf_count`, `state` (`open|submitting|anchored|failed`), `tx_hash`, `anchored_at` (block time), `confirmations`.

**anchor_proofs**: `credential_record_id pk`, `batch_id`, `proof bytea[]`; deleted after holder download + 30 days.

### Status

**status_lists**: `list_id bytea(32) pk` (= keccak256(issuerId ‖ purpose ‖ seq)), `issuer_id`, `purpose` (`revocation|suspension`), `size` default 131072, `next_index`, `bitstring bytea`, `version`, `published_hash`, `published_uri`, `published_at`, `chain_version`.

**status_changes**: `id`, `list_id`, `index`, `from`, `to`, `reason_category`, `actor_user_id`, `published_version`.

### Holder

**holder_backups**: `user_id pk`, `ciphertext bytea`, `kdf_params jsonb`, `version`, `updated_at`. Server can't decrypt.

### Verification

**verifier_profiles**: `org_id pk`, `display_name`, `verified bool`, `logo_url`, `default_retention_hours` default 24.

**presentation_requests**: `id`, `verifier_org_id`, `created_by`, `vct`, `requested_claims jsonb` ({claim, required}), `purpose`, `nonce` (unique), `aud`, `expires_at`, `state` (`open|responded|expired|cancelled`).

**verification_results**: `id`, `request_id` (nullable for public verify), `result` (`VALID|VALID_WITH_WARNINGS|INVALID|UNABLE_TO_VERIFY`), `checks jsonb` (per-check pass/fail/warn + messages, no claim values), `issuer_id`, `schema_id`, `disclosed_claim_names text[]`, `disclosed_ct` (encrypted values), `delete_values_after`, `verified_at`.

### Platform

**chain_events**: `chain_id`, `block_number`, `log_index`, `tx_hash`, `contract`, `event_name`, `args jsonb`, `block_time`, pk(`chain_id`,`tx_hash`,`log_index`).

**jobs**: managed by pg-boss.

**audit_log**: `id bigserial`, `at`, `actor_user_id`, `actor_wallet`, `org_id`, `action`, `target_type`, `target_id`, `request_id`, `metadata jsonb` (no PII), `prev_hash`, `row_hash`. Insert-only (DB role has no UPDATE/DELETE).

**idempotency_keys**: `key`, `user_id`, `response jsonb`, `expires_at`.

## 3. Indexes (non-obvious)

- `credential_records (issuer_id, issuer_reference)`: issuer search.
- `presentation_requests (nonce)` unique: replay defence.
- `chain_events (contract, event_name, block_number)`.
- Partial index `verification_results (delete_values_after) where disclosed_ct is not null`: TTL purge job.

## 4. Data relationships to chain

| DB table | Chain source | Sync |
|---|---|---|
| issuers, issuer_keys, issuer_scopes | `TrustRegistry` events | Indexer, confirmations ≥ 2 |
| council_proposals/approvals | `ProposalCreated/Approved/Executed` | Indexer |
| batches.chain_batch_id, anchored_at | `BatchAnchored` | Indexer |
| status_lists.chain_version | `StatusListPublished` | Indexer |

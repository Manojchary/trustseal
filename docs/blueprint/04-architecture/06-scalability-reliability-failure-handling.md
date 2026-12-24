# 04.6 · Scalability, Reliability & Failure Handling

## 1. Scaling characteristics

| Dimension | Design | Scales because |
|---|---|---|
| Issuance volume | Batch anchoring | 1 tx per batch regardless of size; Merkle proof size = O(log n) (≈ 17 hashes for 131k credentials) |
| Revocation volume | Bitstring lists | One list = 131,072 credentials in ~16 KB uncompressed, a few hundred bytes when sparse [S2]; 1 tx per list publish |
| Verification volume | Client-side library + cached RPC reads | Verifiers can run verification in their own browser/server; registry reads are `eth_call` (free) |
| Registry size | Per-issuer state | Thousands of issuers × few keys: trivial on-chain storage |
| API | Stateless Fastify instances behind a load balancer | Horizontal scaling; Postgres is the bottleneck → read replicas later |

**Gas estimate (Assumption, to measure in Foundry):** `anchorBatch` ≈ 60–80k gas; `publishStatus` ≈ 50–70k gas; governance actions ≈ 80–150k gas. Measure with `forge snapshot` on Day 3 and record in [08](../08-decisions/01-technology-evaluation-and-adrs.md).

## 2. Reliability targets (prod, Rec)

| Service | Target | Approach |
|---|---|---|
| Verification (library + public status lists) | 99.9% | Status lists on CDN + IPFS mirror; multiple RPC providers |
| Issuance API | 99.5% | Queue-based anchoring; idempotent jobs |
| Explorer | 99.5% | Static generation + revalidation from indexer |

## 3. Failure modes & handling

| # | Failure | Impact | Detection | Handling |
|---|---|---|---|---|
| FM1 | RPC provider down / rate-limited | Can't verify / anchor | Health check, error rate | Fallback RPC list; verification returns `UNABLE_TO_VERIFY`, never VALID |
| FM2 | Anchor tx stuck/underpriced | Credentials stay pending | Job timeout 5 min | Re-submit with bumped fee (same nonce); idempotency key = batch ID |
| FM3 | Chain reorg after anchor | Proof references a dropped block | Indexer confirmation depth | Deliver proofs after N confirmations (testnet: 2; prod: chain-specific finality) |
| FM4 | Indexer lag | Stale UI status | Lag metric > 30 s | UI shows "syncing"; verification reads chain directly so unaffected |
| FM5 | Status-list host down | Can't check status | Fetch error | Retry; mirror URL (IPFS, roadmap); `UNABLE_TO_VERIFY` |
| FM6 | Status list hash mismatch | Possible tampering or race (publish pending) | Hash ≠ on-chain | Retry once after 10 s (publish race); then INVALID with "status list integrity failure", alert issuer |
| FM7 | Signing service error | Issuance halts | Error rate | Queue retries; no partial credentials delivered |
| FM8 | Postgres outage | Platform down | Health check | Managed DB with PITR backups; verification still works client-side with presentation in hand |
| FM9 | Holder loses device | Holder can't present | Support request | Restore from encrypted backup (S); holder key re-binding requires re-issuance |
| FM10 | Email delivery failure | Holder can't claim | Bounce webhooks | Re-send; issuer can show claim QR in person |
| FM11 | Contract bug discovered | Registry integrity | Audit/monitoring | Contracts non-upgradeable → deploy v2, Council publishes `Migrated(newAddress)`; verifier config pins addresses per chain |
| FM12 | Council member key lost | Governance slowed | — | 2-of-3 continues; remove/replace member |

## 4. Idempotency & consistency

- Every mutating API call accepts `Idempotency-Key`; stored 24 h.
- Outbox pattern: DB transaction writes the job row; worker submits the tx; indexer confirms → state transition. Chain is the source of truth for registry/anchors/status hashes; DB is a cache.
- Reconciliation job every 10 min compares DB cache vs chain for the issuer set; mismatch → alert + auto-correct from chain.

## 5. Observability

- Structured JSON logs (pino) with `requestId`, `orgId`, no PII.
- Metrics: verification latency, result distribution, indexer lag, anchor confirmation time, job failures.
- Alerts: anchor job failures > 3, indexer lag > 120 s, status hash mismatch, spike in INVALID results for one issuer (possible forgery campaign).

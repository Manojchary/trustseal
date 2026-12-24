# 09.2 · Build Plan (10 build days + buffer)

Assumes approval by **Sun 20 Dec 2026**, build **Mon 21 Dec → Wed 30 Dec**, buffer/video **31 Dec → 2 Jan**, submit by **2 Jan night** (deadline 3 Jan ~11:59 AM IST).

## 1. Team roles (for 4 people; merge for 2–3)

| Role | Owns | If team of 3 | If team of 2 |
|---|---|---|---|
| **R1 Contracts & chain** | Solidity, Foundry tests, deploy scripts, indexer | R1 | R1 + verifier library |
| **R2 Crypto & backend** | Verifier library, signing, issuance, status lists, API | R2 | R2 + backend |
| **R3 Frontend (wallet + verifier)** | Wallet PWA, consent, verifier portal | R3 + issuer/council UI | Frontend all |
| **R4 Frontend (issuer + council + explorer) & PM** | Issuer console, council console, explorer, README, video | merged into R3 | merged |

## 2. Day-by-day

| Day | Date | R1 Contracts/chain | R2 Crypto/backend | R3 Wallet/verifier UI | R4 Issuer/council/explorer + PM |
|---|---|---|---|---|---|
| 0 | Sun 20 Dec | Confirm chain with organisers (email/Discord); repo + CI skeleton | Monorepo (pnpm workspaces): `apps/web`, `apps/api`, `packages/verify`, `packages/types`, `contracts/` | Design tokens, layout shells | Freeze demo script; seed data spec |
| 1 | 21 Dec | TrustRegistry storage + governance proposals | SD-JWT issue/present/verify spike with `@sd-jwt` [S22] (**go/no-go checkpoint**) | Wallet shell, auth (OTP) | Issuer onboarding stepper UI |
| 2 | 22 Dec | Issuer lifecycle + keys + scope windows; unit tests | Prisma schema, auth, orgs, applications, DNS check | Holder key gen (WebCrypto) + claim flow UI | Council queue + proposal UI (wagmi) |
| 3 | 23 Dec | AnchorRegistry, StatusRegistry; invariants; `forge snapshot` | Signing service, templates, single issuance | Credential list/detail | Templates + issue (single) UI |
| 4 | 24 Dec | Deploy to Amoy + verify; indexer → `chain_events` | Batches + Merkle + publish txRequest; anchor proofs | Consent screen (S-W4) | Batches UI + TxButton |
| 5 | 25 Dec | Indexer → cache tables; reconciliation | Verifier library checks 1–7 with registry reads | Verifier: new request + QR waiting | Explorer list/detail |
| 6 | 26 Dec | Integration tests (Anvil) for all outcomes | Status lists (rev/sus) + publish + check 8–9 | Verifier result screen + CheckList | Credentials table: revoke/suspend + publish |
| 7 | 27 Dec | Key compromise + back-date paths E2E | CSV bulk issuance; presentation request lifecycle | Share history; error/empty states | Keys screen; Council issuer actions |
| 8 | 28 Dec | Seed script (Council, issuers A/B/C, types) | Retention TTL jobs; audit log; rate limits | Accessibility pass; mobile polish | Explorer timeline polish |
| 9 | 29 Dec | **Feature freeze.** Full demo dry run on Amoy | Bug fixes; verifier test vectors ≥ 25 | Bug fixes | README draft; architecture diagram export |
| 10 | 30 Dec | Slither clean; gitleaks; docker-compose offline mode | ZAP baseline scan; fixes | Usability test with 3 students | Record rough video |
| B1 | 31 Dec | Buffer | Buffer | Buffer | Video edit v1 |
| B2 | 1 Jan | Re-deploy fresh demo state | — | — | Final README, video v2 |
| B3 | 2 Jan | **Submit** (repo public, video uploaded) | | | |

## 3. Critical path & checkpoints

```mermaid
flowchart LR
    A[Day 0 chain confirmed] --> B[Day 1 SD-JWT spike go/no-go]
    B --> C[Day 3 contracts tested]
    C --> D[Day 4 Amoy deploy and indexer]
    D --> E[Day 5 verifier checks 1-7]
    E --> F[Day 6 status lists, end-to-end happy path]
    F --> G[Day 7 lifecycle scenarios]
    G --> H[Day 9 feature freeze]
    H --> I[Day 10 video draft]
```

| Checkpoint | If it fails |
|---|---|
| Day 0: chain mandated non-EVM | Re-plan: port contracts; drop F-17..F-23 and CSV bulk |
| Day 1: SD-JWT spike fails | Fall back to plain JWT VC with **per-claim separate credentials** (coarse selective disclosure); keep everything else |
| Day 4: Amoy faucet/RPC issues | Switch to Base Sepolia or Sepolia (config only) |
| Day 6: happy path not E2E | Cut CSV bulk, share history, explorer batches tab |
| Day 9: lifecycle flaky | Demo lifecycle via pre-recorded segment + live happy path |

## 4. Working agreements

- Trunk-based; PRs reviewed by one teammate; CI must be green (lint, typecheck, Foundry tests).
- Shared `packages/types` owns credential + API schemas (Zod). No duplicate type definitions.
- Daily 15-min standup + demo of what merged.
- Every scope cut is logged in `11-review-log.md`.

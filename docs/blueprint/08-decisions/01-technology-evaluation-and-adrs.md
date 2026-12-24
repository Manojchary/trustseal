# 08 · Technology Evaluation & Architecture Decision Records

Each ADR: context → options → decision → consequences. Status: **Proposed** (pending your approval).

## ADR-001 · Blockchain platform

**Context.** Need a public, ordered, timestamped log with cheap writes and free reads; organisers' protocol list is unknown; team has 10 build days.

| Criterion (weight) | Ethereum L1 | Polygon PoS (Amoy) | OP Stack L2 (Base/OP Sepolia) | Arbitrum Sepolia | Hyperledger Besu/Fabric (permissioned) | Algorand | Solana |
|---|---|---|---|---|---|---|---|
| Public auditability (25) | 5 | 4 | 4 | 4 | 2 | 4 | 4 |
| Write cost (15) | 1 | 5 | 5 | 5 | 5 | 5 | 5 |
| Tooling maturity for team (20) | 5 | 5 | 5 | 5 | 3 | 3 | 2 |
| Testnet reliability & faucets (10) | 3 | 4 | 4 | 4 | 5 (self-run) | 4 | 4 |
| Portability of design (10) | 5 | 5 | 5 | 5 | 4 | 2 | 2 |
| India/govt narrative (10) | 2 | 4 (Assumption: strong Indian dev community) | 3 | 3 | 5 (NBF Vishvasya is permissioned [S16]) | 2 | 2 |
| Identity ecosystem (10) | 4 | 4 (Privado ID heritage [S15]) | 4 (EAS predeploy [S29]) | 3 | 3 | 2 | 2 |
| **Weighted (out of 5)** | 3.80 | **4.45** | 4.35 | 4.25 | 3.55 | 3.35 | 3.15 |

Scores are our judgments (Rec); Polygon Amoy and OP Stack are close, so organiser preference should break the tie.

**Decision.** EVM; default **Polygon Amoy** (chain ID 80002 [S28]); contracts chain-agnostic with config-driven addresses. **Fallbacks:** Base Sepolia → Sepolia → local Anvil for offline demo.
**If organisers mandate a non-EVM chain:** keep the registry semantics (events, state machine, anchors) and port contracts. Estimated +2–3 days → cut F-17..F-23 first.
**Consequences.** Public testnet = no real money; judges can inspect txs on PolygonScan. Polygon PoS finality is probabilistic-then-checkpointed: wait ≥ 2 confirmations in demo.

## ADR-002 · Credential format → SD-JWT VC (see [04.2](../04-architecture/02-credential-format-and-cryptography.md))

**Decision.** SD-JWT VC, ES256, VC 2.0 / OB 3.0 vocabulary. **Consequences:** fast to build and explain; linkable; no JSON-LD interop in MVP (export later).

## ADR-003 · Revocation mechanism

| Option | Privacy | Cost | Complexity | Verdict |
|---|---|---|---|---|
| Per-credential on-chain flag | Poor (public signal) | Gas per revocation | Low | Rejected |
| On-chain accumulator / sparse Merkle tree | Good | Medium | High | Roadmap with ZK |
| **Off-chain bitstring list + on-chain hash** | Good (herd privacy) | 1 tx per publish | Low-medium | **Chosen** |
| CRL-style signed list without chain | Good | Free | Low | Rejected: rollback attack (T9) |

Format: IETF Token Status List (SD-JWT VC ecosystem; Assumption: still a draft, check status) with bitstring semantics as W3C Bitstring Status List [S2]. Two lists (revocation, suspension) per issuer per 131,072 entries.

## ADR-004 · Issuance-time anchoring via batch Merkle roots

**Decision.** Yes, MVP. **Why:** the only mechanism that makes key-compromise handling time-aware without per-credential on-chain data. **Consequence:** issuance has a "pending anchor" phase; holders need anchor proofs.

## ADR-005 · Governance implementation

Options: (a) single owner key: rejected (centralized). (b) Safe multisig as governor: good if deployed on chain (Assumption). (c) **In-contract M-of-N proposals**: self-contained, events are explicit.
**Decision.** (c) in MVP; (b) as an alternative if Safe is live on the chosen chain and saves ≥ 1 day.

## ADR-006 · Application stack

| Layer | Options considered | Decision | Why |
|---|---|---|---|
| Language | TypeScript, Python (FastAPI), Go | **TypeScript** | Same crypto code in browser wallet, API and verifier library; maintained SD-JWT lib [S22]; viem/wagmi |
| Frontend | Next.js, Vite+React, SvelteKit | **Next.js (App Router)** | Route groups for 5 surfaces; SSR for Explorer; team familiarity (Assumption) |
| UI kit | shadcn/ui + Tailwind, MUI, Chakra | **shadcn/ui + Tailwind** | Accessible primitives (Radix), fast theming |
| Backend | Next.js API routes, Fastify, NestJS | **Fastify** | Separate process for worker/indexer; schema-first; lighter than Nest for 10 days |
| ORM | Prisma, Drizzle, Kysely | **Prisma** | Speed of development, migrations |
| DB | PostgreSQL, MongoDB | **PostgreSQL** | Relational integrity, row locks for status indexes, pg-boss |
| Queue | pg-boss, BullMQ+Redis | **pg-boss** | One fewer service |
| Chain lib | viem, ethers v6 | **viem** | Type-safe ABIs; pairs with wagmi |
| Contracts | Foundry, Hardhat | **Foundry** | Fast tests, fuzz + invariants built in |
| Auth | Passkeys + OTP, OAuth (Google) | **Passkeys + email OTP** | No password storage; Google OAuth roadmap |
| Hosting | Vercel + Render/Railway + Neon | As listed | Free tiers; docker-compose fallback |

**Note on team skills (Assumption):** if the team is stronger in Python, the API could be FastAPI with `sd-jwt` Python libs, but the wallet and verifier library must still be TypeScript. Two crypto codebases doubles test effort, so TypeScript-only is recommended.

## ADR-007 · Holder wallet form factor

Web PWA (MVP) vs native app vs third-party wallet. **Decision:** PWA. Fastest, no app-store review, WebCrypto non-extractable keys. **Consequence:** weaker key protection than secure enclave; roadmap native app.

## ADR-008 · No per-credential tokens (SBT/NFT)

**Decision.** Rejected. Soulbound tokens bind credentials to public addresses and put metadata on-chain: privacy violation and DPDP risk.

## ADR-009 · Non-upgradeable contracts

**Decision.** Non-upgradeable + migration event. Removes proxy-admin risk; matches the "rules can't silently change" trust story.

## Trade-off summary

| We gain | We give up |
|---|---|
| Honest, demonstrable privacy (no PII on-chain, selective disclosure) | Unlinkability (until BBS/ZK) |
| Time-aware trust decisions | Extra "pending anchor" step in issuance |
| Simple, portable EVM contracts | Native identity features of specialised chains (cheqd, Privado) |
| TypeScript monoculture | Python ML-style tooling (irrelevant here) |

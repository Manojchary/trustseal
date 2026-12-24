# 04.1 · System Architecture

## 1. Principles

1. **Chain for trust facts, not data.** Registry state, anchors, status-list hashes only.
2. **Verifiable without TrustSeal.** A verifier with the presentation, an RPC endpoint and the status list can verify independently. TrustSeal's servers are a convenience, not a trust root.
3. **Modular monolith first.** One API service with clear modules; split only when load demands it.
4. **One language.** TypeScript across wallet, API, verifier library and scripts, so crypto code is shared and tested once.
5. **Least privilege everywhere.** Separate keys for: credential signing, issuer admin (EVM), Council (EVM), relayer (EVM, optional).

## 2. Context diagram

```mermaid
flowchart LR
    subgraph Users
        IS[Issuer staff and admin]
        H[Holder]
        V[Verifier]
        C[Council members]
        P[Public]
    end
    subgraph TrustSeal
        WEB[Next.js web app: Issuer console, Wallet PWA, Verifier portal, Explorer, Council console]
        API[API service: Fastify, modular monolith]
        SIGN[Signing service: isolated module, KMS-backed]
        IDX[Chain indexer and job worker]
        DB[(PostgreSQL)]
        OBJ[(Object storage: encrypted evidence, status lists)]
        VLIB[[Verifier library: shared TS package]]
    end
    subgraph Chain[EVM chain e.g. Polygon Amoy]
        TR[TrustRegistry]
        AR[AnchorRegistry]
        SR[StatusRegistry]
    end
    IS --> WEB
    H --> WEB
    V --> WEB
    C --> WEB
    P --> WEB
    WEB --> API
    API --> SIGN
    API --> DB
    API --> OBJ
    IDX --> Chain
    IDX --> DB
    WEB -- wallet txs --> Chain
    VLIB -- read-only RPC --> Chain
    VLIB -- fetch --> OBJ
    WEB --> VLIB
    API --> VLIB
```

## 3. Components

| Component | Responsibility | Tech (Rec) |
|---|---|---|
| **Web app** | Five surfaces under one Next.js app with route groups: `/issuer`, `/wallet`, `/verify`, `/council`, `/explorer`. Wallet is a PWA. | Next.js (App Router), React, TypeScript, Tailwind CSS, shadcn/ui, wagmi + viem (issuer/council only) |
| **API service** | REST API, auth, RBAC, issuance orchestration, status lists, presentation requests, audit | Node.js 22 LTS, Fastify, Zod validation, Prisma ORM |
| **Signing service** | Holds/uses issuer signing keys; signs SD-JWT VCs and status lists. Module with its own interface so it can move to a separate process or KMS | MVP: in-process module using envelope-encrypted keys (AES-256-GCM, master key from env/secret manager). Prod: AWS KMS `ECC_NIST_P256` sign (Rec) |
| **Indexer + worker** | Polls contract events → `chain_events` table; runs jobs (anchor submission via relayer, status publish, retention TTL, email) | Same codebase, separate process; `pg-boss` (Postgres-backed queue) to avoid Redis |
| **Verifier library** (`@trustseal/verify`) | Pure TS: parse presentation, verify SD-JWT + KB-JWT, Merkle proof, status list, registry reads | `@sd-jwt/core`, `@sd-jwt/sd-jwt-vc` [S22], `jose`, `viem` |
| **PostgreSQL** | App state, caches of chain state, encrypted PII for issuers | PostgreSQL 16 |
| **Object storage** | Encrypted evidence files, published status lists (public), JSON schemas (public) | MVP: local disk / S3-compatible bucket; status lists served via CDN-cacheable URL |
| **Smart contracts** | `TrustRegistry`, `AnchorRegistry`, `StatusRegistry` | Solidity ^0.8.24, Foundry, OpenZeppelin |

## 4. Deployment view (hackathon)

```mermaid
flowchart TB
    subgraph Vercel_or_Render[Web hosting]
        NEXT[Next.js app]
    end
    subgraph Render_or_Railway[API hosting]
        APIS[API container]
        WORK[Worker container]
    end
    PG[(Managed Postgres e.g. Neon or Supabase)]
    S3[(S3-compatible bucket)]
    RPC[RPC provider: Alchemy or public Amoy RPC]
    AMOY[(Polygon Amoy, chain 80002)]
    NEXT --> APIS
    APIS --> PG
    WORK --> PG
    APIS --> S3
    WORK --> RPC
    NEXT --> RPC
    RPC --> AMOY
```

(Rec) Free tiers are enough. Keep a **local docker-compose** (Postgres + API + worker + Anvil local chain) so the demo can run offline if venue Wi-Fi fails.

## 5. Module map (API)

```mermaid
flowchart LR
    auth[auth] --> orgs[orgs and roles]
    orgs --> registry[registry: applications, council proposals, indexer cache]
    orgs --> templates[templates and schemas]
    templates --> issuance[issuance: invites, binding, signing, batches]
    issuance --> anchoring[anchoring: merkle, tx submit, proofs]
    issuance --> status[status lists]
    orgs --> presentations[presentation requests and results]
    presentations --> verifylib[verifier library]
    status --> anchoring
    all[all modules] --> audit[audit log]
```

## 6. Key data flows and where trust comes from

| Question a verifier asks | Answered by | Trust root |
|---|---|---|
| Was this signed by key K and unaltered? | SD-JWT signature check | Cryptography |
| Is K a key of issuer I, valid at issuance? | `TrustRegistry.getKey(I, K)` + anchor time | Chain + Council governance |
| Is I authorized for this credential type? | `TrustRegistry.isInScope(I, schemaId)` | Chain + Council |
| Is I in good standing now? | `TrustRegistry.getIssuer(I).status` | Chain |
| When was it issued (upper bound)? | `AnchorRegistry.batch(batchId).timestamp` + Merkle proof | Chain |
| Revoked/suspended? | Status list bit + `StatusRegistry.latestHash(listId)` | Chain (hash) + issuer signature (list) |
| Is the presenter the holder? | KB-JWT signed by `cnf` key, nonce + aud match | Cryptography + verifier nonce |
| Did the holder consent to this verifier? | KB-JWT `aud` = verifier request URI | Cryptography |

## 7. Integrations

| Integration | MVP | Notes |
|---|---|---|
| EVM RPC (Alchemy/public) | Yes | Fallback list of 2 RPCs |
| Email (Resend/SES/SMTP) | Yes | Claim invites, OTP |
| WebAuthn (passkeys) | Yes | `@simplewebauthn/server` (Rec) |
| Wallet connect (MetaMask) | Yes | Issuer admin, Council |
| DNS TXT lookup | Yes | Node `dns.promises.resolveTxt` |
| IPFS pinning for status lists | Roadmap | Availability if TrustSeal is down |
| DigiLocker / NAD | Roadmap | Requires partner onboarding (Assumption) |
| AWS KMS | Roadmap/prod | Signing keys |

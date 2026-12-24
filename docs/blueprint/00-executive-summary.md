# 00 · Executive Summary

## The one-line pitch

**TrustSeal tells a verifier not just *who signed* a credential, but *whether that signer was allowed to issue it at the moment it did*, with a public, tamper-evident history to prove it.**

## Why this matters

1. **Credential fraud in India is industrial-scale.** (Fact) In Dec 2025 Kerala police dismantled a pan-India racket and recovered nearly 100,000 fake degree certificates tied to about 22 universities [S17]. More rackets were busted in Delhi (Apr 2026) and Kanpur (May 2026) [S18][S19].
2. **Education discrepancies keep appearing in hiring.** (Fact) AuthBridge's H1 FY26 data shows education checks with a 4.49% discrepancy rate for white-collar hires [S20].
3. **Signatures alone don't solve the hardest case.** A *fake university* can sign a cryptographically perfect credential. (Fact) UGC currently lists 32 fake universities across 12 states/UTs [S21]. Cryptography proves *who* signed; it can't prove the signer was *legitimate*. That needs a governed registry of issuers.
4. **India's official rails are strong but have gaps.** (Fact) NAD/DigiLocker lets verifying partners see records only with the student's consent [S7]. (Assumption) Verification there depends on the DigiLocker platform being reachable, it covers academic awards from onboarded institutions, and adoption is uneven: one report found only ~30% of onboarded institutions able to upload data [S26]. Skill certifications, bootcamps, hackathons and private training providers mostly sit outside it.

## What TrustSeal is

| Layer | What it does | Where it lives |
|---|---|---|
| **Trust Registry** (key differentiator) | Who is an authorized issuer, for which credential types, with which keys, and every change: authorization, key rotation, key compromise, suspension, reinstatement, revocation | Public smart contract, governed by a multi-party **Council** |
| **Credentials** | Standards-based, issuer-signed, holder-bound credentials with selective disclosure | Off-chain, in the holder's wallet |
| **Issuance anchors** | Merkle roots of each issuance batch, giving a provable "issued no later than" time | On-chain (hash only, no personal data) |
| **Status lists** | Privacy-preserving revocation/suspension bitstrings; hash of each version anchored on-chain | Off-chain list, on-chain hash |
| **Apps** | Issuer console, holder web wallet, verifier portal, public registry explorer | Web (Next.js) |

**Never on-chain:** names, roll numbers, grades, dates of birth, credential contents, or per-credential hashes.

## What makes it different

1. **Time-aware key compromise handling.** (Rec) If a university's signing key leaks, the Council records a `compromisedAt` time. Credentials anchored before it stay valid; anything after fails. Most VC platforms can only say "key revoked" and invalidate everything, or nothing.
2. **Scoped authorization.** An issuer is authorized *per credential type* (e.g., a skills academy can't issue a "B.Tech Degree" credential).
3. **Public, auditable governance.** Every registry change is an on-chain event with a hashed evidence reference, viewable on a public timeline.
4. **No crypto wallet for students or employers.** Only issuer admins and Council members sign blockchain transactions.

## Recommended stack (details in [08-decisions](08-decisions/01-technology-evaluation-and-adrs.md))

- **Credential format:** SD-JWT VC (RFC 9901 core [S4]), claims modelled on W3C VC 2.0 / Open Badges 3.0 vocabulary [S1][S6]. ES256 (P-256) keys.
- **Chain:** EVM, deployed to **Polygon Amoy testnet** by default, portable to any EVM chain if the organisers specify one.
- **Contracts:** Solidity + Foundry + OpenZeppelin, non-upgradeable.
- **App:** TypeScript end-to-end: Next.js frontend, Fastify API, PostgreSQL, viem.

## MVP (≈10 build days, fits the 3 Jan deadline)

Issuer onboarding with Council approval → template-based issuance → holder web wallet → selective-disclosure presentation via QR/link → verifier result with a full check breakdown → revocation → suspension/reinstatement → key rotation and compromise → public registry timeline. See [09-delivery/01-mvp-scope.md](09-delivery/01-mvp-scope.md).

## Explicitly **not** in the MVP

BBS+ unlinkable proofs, zero-knowledge predicates ("CGPA > 8" without revealing CGPA), DigiLocker/NAD integration, mobile native app, mainnet deployment, full OID4VCI/OID4VP conformance.

## Biggest risks (see [10](10-risks-and-open-questions.md))

1. Organisers mandate a non-EVM chain (mitigation: portable registry design, decision checkpoint on Day 1).
2. Scope creep into ZK. (Mitigation: hard scope line.)
3. "Decentralized" claims that a judge can puncture. (Mitigation: honest governance story, see [01-product/03](01-product/03-positioning-and-challenged-assumptions.md).)

## Decision needed from you

Approve or amend: (1) EVM + Polygon Amoy default, (2) SD-JWT VC as the MVP credential format, (3) MVP scope list, (4) team role split in [09-delivery/02](09-delivery/02-build-plan.md).

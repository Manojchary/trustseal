# 02.3 · Feature Specification

MoSCoW for the hackathon. **Must** = MVP (Round 1, 3 Jan). **Should** = if time allows before the finale (9 Jan). **Could/Future** = roadmap.

## Core features (Must)

| ID | Feature | Role | Summary |
|---|---|---|---|
| F-01 | Org sign-up & domain verification | Issuer | Email + DNS TXT record proving domain control |
| F-02 | Issuer application | Issuer | Legal details, requested scopes, evidence upload (hash recorded) |
| F-03 | Council review & M-of-N approval | Council | Propose/approve/reject; reason + evidence hash on-chain |
| F-04 | Issuer status, scopes & keys in Trust Registry | System | On-chain state machine (Active/Suspended/Revoked), per-type scopes, key history |
| F-05 | Credential templates | Issuer | Pick a Credential Type; set which fields are selectively disclosable |
| F-06 | Single & CSV issuance | Issuer | Validate rows; invite holders by email |
| F-07 | Batch anchoring | Issuer | Merkle root on-chain; anchor proof to holders |
| F-08 | Holder web wallet (PWA) | Holder | Login, holder key generation, credential list/detail, backup |
| F-09 | Selective-disclosure presentation | Holder | Consent screen, choose claims, KB-JWT, QR/link response |
| F-10 | Verifier request builder | Verifier | Choose credential type, claims, purpose; QR/link; 10-min expiry |
| F-11 | Verification engine & result screen | Verifier | 9-check pipeline; tri-state result; receipt |
| F-12 | Credential revocation & suspension | Issuer | Status-list update + on-chain hash |
| F-13 | Issuer suspension / reinstatement / revocation | Council | Council actions with reasons and effective times |
| F-14 | Key rotation & compromise | Issuer, Council | Add/retire/compromise with time semantics |
| F-15 | Public registry explorer | Public | Issuer list, detail, timeline, tx links |
| F-16 | Audit log | System | Append-only app-level log of privileged actions |

## Optional features (Should)

| ID | Feature |
|---|---|
| F-17 | Holder-initiated share link (J3b) with expiry and use limits |
| F-18 | Verification receipt export (signed JSON + PDF) |
| F-19 | Credential expiry handling & "expiring soon" in wallet |
| F-20 | Encrypted wallet backup/restore (passphrase-derived key) |
| F-21 | Relayer for issuer anchoring (issuer staff don't need gas) |
| F-22 | Verifier org registration (verified verifier names shown to holders) |
| F-23 | Hindi + Telugu UI strings for the holder wallet |

## Future enhancements (Could / roadmap)

| ID | Feature | Notes |
|---|---|---|
| F-30 | BBS (`bbs-2023`) unlinkable selective disclosure | Await W3C Rec + audited library [S3][S23] |
| F-31 | ZK predicates (e.g., CGPA ≥ 8.0) | Evaluate Privado ID circuits [S15] |
| F-32 | Full OID4VCI / OID4VP 1.0 conformance | [S5] |
| F-33 | W3C VCDM 2.0 + Data Integrity (`ecdsa-sd-2023`) export | Interop with OB 3.0 wallets [S6][S23] |
| F-34 | DigiLocker/NAD cross-reference ("also present on NAD") | Requires partner access (Assumption) |
| F-35 | Hierarchical accreditation (Council → Accreditation Bodies → Issuers), EBSI-style | [S10] |
| F-36 | Verifier API + bulk verification for BGV agencies | |
| F-37 | Mobile native wallet with secure-enclave keys | |
| F-38 | Batch issuance of multiple SD-JWT copies to reduce linkability | RFC 9901 privacy guidance [S4] |
| F-39 | Deployment option on a permissioned network (e.g., NBF/Vishvasya-style) | [S16] |

## Out of scope (won't)

- Payments, token incentives, NFTs of credentials (soulbound tokens put personal data on-chain; rejected).
- Storing documents (PDF scans) in TrustSeal.
- Identity proofing of holders beyond email/passkey (issuer is responsible for knowing its students).

# 07.2 · Privacy Model & DPDP Alignment

> Not legal advice. (Assumption) Interpretations below need review by someone qualified in Indian data protection law before any production launch.

## 1. Regulatory context

(Fact) The Digital Personal Data Protection Rules, 2025 were notified on 14 Nov 2025, operationalising the DPDP Act, 2023 [S9]. (Fact) Implementation is phased; commentators place full applicability around May 2027 [S9]. (Fact) A Consent Manager framework phase begins 14 Nov 2026 per a Delhi government annexure summarising the phases [S30] (secondary source; verify against the Gazette).

## 2. Roles (Assumption, to validate)

| Party | Likely DPDP role | Notes |
|---|---|---|
| Issuer | Data Fiduciary for credential data | Decides purpose (certifying achievement) |
| TrustSeal | Data Processor for issuers; Data Fiduciary for its own account data | Processes on issuers' instructions |
| Verifier | Data Fiduciary for data it receives | Purpose stated in request |
| Holder | Data Principal | Consents per presentation |

## 3. Principles → design

| Principle | Design response |
|---|---|
| Consent, specific and informed | Per-presentation consent screen with verifier identity, purpose, exact claims |
| Purpose limitation | Verifier `purpose` mandatory and stored; shown to holder; included in receipt |
| Data minimisation | Selective disclosure; optional claims off by default; verifier TTL 24 h; issuer-side purge after delivery |
| Storage limitation | Retention table in [04.5 §3](../04-architecture/05-key-management-and-storage.md#3-data-classification--storage) enforced by jobs |
| Security safeguards | Encryption at rest, RBAC, audit log, key separation |
| Right to erasure | All personal data off-chain → deletable. On-chain data contains no personal data (salted Merkle roots, organisational registry data). (Assumption) Salted roots aren't personal data. Get legal confirmation |
| Breach notification | Incident runbook (roadmap) with Data Protection Board notification step |
| Transparency | Holder share history; public registry |

## 4. The blockchain-and-erasure question (be ready for this in Q&A)

"How do you delete data from a blockchain?" → **We never put personal data there.** The chain holds (a) public organisational facts about issuers, (b) Merkle roots over salted hashes, which reveal nothing without the leaf, the salt and the credential, all held by the holder, and (c) hashes of status lists that contain only bits. Deleting the off-chain data makes on-chain values meaningless.

## 5. Privacy notices (MVP copy)

- **Holder at claim:** "Your institution issues this credential to you. TrustSeal stores a protected copy only until you've received it (up to 30 days), then deletes the details. Nothing personal is written to the blockchain."
- **Holder at share:** "<Verifier> will see only the details you switch on. TrustSeal deletes them from its servers after 24 hours."
- **Verifier at request:** "Ask only for what you need. You must state a purpose, and the candidate will see it."

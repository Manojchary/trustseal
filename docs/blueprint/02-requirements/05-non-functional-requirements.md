# 02.5 · Non-Functional Requirements

Targets are for the hackathon demo environment unless marked "Prod". (Rec) Numbers are design targets, not measured.

| ID | Category | Requirement | Target |
|---|---|---|---|
| NFR-1 | Performance | Verification end-to-end (presentation received → result) | p95 ≤ 3 s on testnet RPC with warm cache |
| NFR-2 | Performance | Wallet consent screen load after QR scan | p95 ≤ 2 s on 4G |
| NFR-3 | Performance | CSV issuance of 500 rows (sign + batch) | ≤ 60 s excluding chain confirmation |
| NFR-4 | Scalability (Prod) | Status list capacity per list | 131,072 entries (Bitstring minimum [S2]); new list when full |
| NFR-5 | Scalability (Prod) | Anchoring cost independent of batch size | O(1) tx per batch |
| NFR-6 | Availability | Verification works if TrustSeal API is down, given the presentation + RPC + status list host | Verifier library runs client-side; status list mirrored (roadmap: IPFS) |
| NFR-7 | Security | OWASP ASVS 5.0 Level 2 controls for web app (Rec) | Checklist in [07-security-privacy/01](../07-security-privacy/01-threat-model.md) |
| NFR-8 | Security | Smart contracts: 100% function coverage in Foundry tests; fuzz tests on state machine; Slither with zero high findings | CI gate |
| NFR-9 | Privacy | No personal data on-chain; no per-credential identifiers on-chain | Contract review checklist |
| NFR-10 | Privacy | Verifier-side retention of claim values ≤ 24 h by default | DB TTL job |
| NFR-11 | Privacy | Holder sees and approves every disclosure | UX acceptance test |
| NFR-12 | Accessibility | WCAG 2.2 AA; result states never colour-only | Axe checks, manual keyboard pass |
| NFR-13 | Usability | Holder can accept a credential and share it in ≤ 5 taps after login | Usability test with 3 students |
| NFR-14 | Localization | English MVP; string externalization from day 1 | i18n keys |
| NFR-15 | Interoperability | SD-JWT per RFC 9901; claims named after VC 2.0 / OB 3.0 terms | Conformance tests against sd-jwt-js |
| NFR-16 | Portability | Contracts deployable to any EVM chain; chain ID & addresses in config | One-command deploy script |
| NFR-17 | Observability | Structured logs with request ID; chain indexer lag metric | Lag < 30 s |
| NFR-18 | Maintainability | TypeScript strict mode; shared types package for credential & API schemas | Lint gate |
| NFR-19 | Compliance | DPDP-aligned consent notices and purpose capture | See [07.2](../07-security-privacy/02-privacy-and-compliance.md) |
| NFR-20 | Cost | Testnet only for hackathon; mainnet gas estimate documented | ≤ 2 tx per batch |

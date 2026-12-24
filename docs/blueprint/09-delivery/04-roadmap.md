# 09.4 · Roadmap

All items below are **not implemented** in the MVP.

```mermaid
timeline
    title TrustSeal roadmap
    Round 1 (3 Jan 2027) : MVP on Polygon Amoy : SD-JWT selective disclosure : Time-aware trust registry
    Finale (9 Jan 2027) : Share links and receipts : Wallet backup : Relayer (gasless issuers) : Hindi and Telugu UI
    Phase 2 (Q1-Q2 2027) : W3C VCDM 2.0 export with ecdsa-sd-2023 : OID4VCI and OID4VP conformance : Self-hosted verifier SDK : IPFS-mirrored status lists : KMS-backed signing
    Phase 3 (H2 2027) : Hierarchical accreditation bodies : Multi-copy issuance for lower linkability : Pilot with 2 to 3 institutions : DPDP legal review
    Research : BBS unlinkable proofs once W3C Rec : ZK predicates via Privado ID style circuits : Permissioned deployment option : NAD cross-reference
```

| Phase | Item | Dependency / trigger |
|---|---|---|
| Finale | F-17 share links, F-18 receipts, F-20 backup, F-21 relayer, F-23 i18n | Round 1 shortlist |
| 2 | VCDM 2.0 + `ecdsa-sd-2023` export | Library spike [S23]; confirm suite status |
| 2 | OID4VCI 1.0 / OID4VP 1.0 conformance | Final specs exist [S5]; conformance test suite |
| 2 | Verifier SDK (npm) self-hosted | Removes T10 residual risk |
| 3 | Accreditation-body tier (EBSI-style TAO) | Governance partners [S10] |
| 3 | Multi-copy SD-JWT issuance | RFC 9901 privacy guidance [S4] |
| Research | `bbs-2023` | W3C Rec + audited implementation [S3] |
| Research | ZK predicates (CGPA ≥ X) | Circuit audit, wallet support [S15] |
| Research | Permissioned/national deployment | Policy engagement; NBF stack [S16] |
| Research | DigiLocker/NAD cross-reference | Partner API access (Assumption) |

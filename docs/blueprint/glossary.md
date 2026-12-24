# Glossary

One term, one meaning. If a doc uses a term differently, that is a bug. Log it in [11-review-log.md](11-review-log.md).

| Term | Definition |
|---|---|
| **Issuer** | An organization (university, certification body, training provider) that signs credentials. Must be **Active** in the Trust Registry to issue. |
| **Holder** | The person a credential is about and who controls it (student, professional). Usually also the *subject*. |
| **Verifier** | An organization that checks a presentation (employer, admissions office, BGV agency). |
| **Council** | The multi-party governance body that approves, suspends, reinstates and revokes issuers. Implemented as an M-of-N on-chain approval set. In the hackathon, simulated by three team-controlled addresses representing e.g. a regulator, an industry body and an academic consortium. |
| **Trust Registry** | The `TrustRegistry` smart contract plus its public explorer. Source of truth for issuer status, scopes and keys. |
| **Issuer Admin account** | The issuer's EVM account (e.g., MetaMask) used to sign on-chain actions (anchor, key rotation). **Not** the credential-signing key. |
| **Signing key** | The issuer's P-256 key used to sign credentials (ES256). Registered in the Trust Registry by `keyId`. |
| **Holder key** | P-256 key generated in the holder's browser, bound into the credential (`cnf`), used to sign Key Binding JWTs. |
| **Credential** | An SD-JWT VC issued to a holder. Contains always-disclosed claims plus selectively disclosable claims. |
| **Credential Type / Schema** | A named template (e.g., `DegreeCredential`, `CertificationCredential`) with a JSON Schema and a `schemaId` (bytes32). |
| **Scope** | The set of Credential Types an issuer is authorized for. |
| **Presentation** | What a holder sends a verifier: the issuer-signed JWT, chosen disclosures, a Key Binding JWT, and the anchor proof. |
| **Presentation Request** | A verifier-created request with a `nonce`, `aud`, requested claims and expiry, delivered by QR or link. |
| **Key Binding JWT (KB-JWT)** | Holder-signed JWT over the presentation, nonce and audience, which defeats replay (RFC 9901). |
| **Anchor / Issuance Batch** | A Merkle root over the hashes of credentials issued together, committed on-chain by the issuer. Proves "issued no later than block time". |
| **Anchor Proof** | Merkle inclusion proof plus batch ID, stored by the holder next to the credential. |
| **Status List** | A compressed bitstring held off-chain; bit `i` = 1 means credential at index `i` is revoked (or suspended, in the suspension list). Its hash is anchored on-chain per version. |
| **Credential revocation** | Permanent invalidation of one credential by its issuer. |
| **Credential suspension** | Temporary invalidation of one credential (e.g., under inquiry). Reversible. |
| **Issuer suspension** | Council action: issuer may not anchor new batches; existing credentials verify with a warning. Reversible via **reinstatement**. |
| **Issuer revocation (de-authorization)** | Council action: issuer permanently loses authorization from `effectiveFrom`. Credentials anchored at or after that time fail. |
| **Key compromise** | Council or issuer marks a signing key compromised at `compromisedAt`. Credentials anchored strictly before it remain valid. |
| **Verification Result** | One of `VALID`, `VALID_WITH_WARNINGS`, `INVALID`, plus a per-check breakdown. |
| **Explorer** | Public, no-login web page showing registry state and timeline per issuer. |
| **Selective disclosure** | Holder reveals a subset of claims. In the MVP via SD-JWT salted hashes. **Linkable** across presentations. |
| **Unlinkable disclosure** | Two presentations can't be correlated by verifiers. Requires BBS or ZK. **Roadmap only.** |

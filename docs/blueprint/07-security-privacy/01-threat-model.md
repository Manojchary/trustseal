# 07.1 · Threat Model

Method: assets → actors → STRIDE-tagged threats → mitigations → residual risk. Likelihood/impact are qualitative (Rec).

## 1. Assets

| ID | Asset | Why it matters |
|---|---|---|
| A1 | Issuer signing keys | Forge credentials |
| A2 | Issuer Admin accounts | Anchor forged batches, add keys |
| A3 | Council accounts | Authorize fake issuers, suspend real ones |
| A4 | Holder keys & wallet data | Impersonate holder; personal data |
| A5 | Claim values (issuer DB, verifier results) | Personal data (DPDP) |
| A6 | Registry integrity | The trust root |
| A7 | Status lists | Hide revocations / fake revocations |
| A8 | Platform master key & DB | Bulk data exposure |

## 2. Threat actors

Forger (external), malicious/fake issuer, insider at an issuer, compromised TrustSeal operator/insider, curious or malicious verifier, colluding verifiers, network attacker, smart-contract attacker, phisher targeting holders/admins.

## 3. Trust boundaries

```mermaid
flowchart LR
    subgraph HolderDevice[Holder device]
        WAL[Wallet PWA and holder key]
    end
    subgraph Platform[TrustSeal platform]
        API[API]
        SIG[Signing service]
        DB[(DB)]
    end
    subgraph Chain[Public chain]
        REG[Registries]
    end
    subgraph Verifier[Verifier side]
        VLIB[Verifier library]
    end
    subgraph IssuerOrg[Issuer org]
        ADM[Admin wallet]
    end
    WAL -- TB1 --> API
    API -- TB2 --> SIG
    ADM -- TB3 --> REG
    VLIB -- TB4 read-only --> REG
    WAL -- TB5 presentation --> VLIB
```

## 4. Threats and mitigations (required categories first)

### T1 · Forged credentials (Spoofing/Tampering)
- **Attack:** fabricate a credential, or alter claims of a real one.
- **Mitigations:** ES256 issuer signature; disclosure digests (any altered claim breaks `_sd` match); key fetched from chain not from the credential; Merkle anchor required, so an unanchored forgery fails check 4.
- **Residual:** low.

### T2 · Compromised issuer signing key (Spoofing)
- **Attack:** steal K, sign arbitrary credentials (including back-dated `iat`).
- **Mitigations:** time from anchors, not `iat`; forged credentials must also be anchored, which requires A2 (separate custody); `markKeyCompromised` with Council back-dating; signing-service rate limits + anomaly alerts (volume spikes); KMS non-exportable keys in prod.
- **Residual:** medium if A1 **and** A2 are both compromised before detection. The window between the attacker's first anchor and the report is the exposure. Council back-dating closes it retroactively once forensics establish the time.

### T3 · Malicious or fake issuer (Spoofing/Elevation)
- **Attack:** a diploma mill (cf. UGC fake-universities list [S21]) applies to become an issuer, or a legit training provider issues degree-type credentials.
- **Mitigations:** Council review with evidence + DNS-verified domain; per-type **scopes** enforced at verification; public timeline invites scrutiny; suspension/revocation with effective-from back-dating; Explorer shows name + domain to resist look-alikes.
- **Residual:** depends on Council diligence (governance risk, not crypto risk).

### T4 · Compromised/colluding Council (Elevation)
- **Attack:** 2 of 3 members collude or are phished; approve a fake issuer or suspend a rival.
- **Mitigations:** threshold; timelock on membership changes; every action public with reason hash; prod: hardware wallets and seats held by independent bodies; monitoring alerts on any governance event.
- **Residual:** medium (inherent to any governance). Transparency makes abuse detectable and attributable.

### T5 · Replay attacks (Spoofing)
- **Attack:** a verifier (or eavesdropper) reuses a received presentation to impersonate the holder elsewhere.
- **Mitigations:** KB-JWT bound to `nonce` (single-use, 128-bit) and `aud` (request URI) with `iat` ±5 min; request state machine (single response); `sd_hash` binds the exact disclosures.
- **Residual:** low for J3. Higher for holder share links (J3b) and public verify (no nonce), which are labelled in UI.

### T6 · Unauthorized access (Elevation/Info disclosure)
- **Attack:** IDOR on credentials/results, session theft, privilege escalation to issuer_admin.
- **Mitigations:** server-side RBAC on every route with org scoping; UUIDs not sequential; passkeys/OTP (no passwords); HttpOnly SameSite=Strict cookies; CSRF tokens; on-chain actions additionally require the registered wallet; audit log; OWASP ASVS L2 checklist.
- **Residual:** low-medium (implementation quality).

### T7 · Privacy leakage (Info disclosure)
| Vector | Mitigation | Residual |
|---|---|---|
| On-chain data | No PII; no per-credential IDs; salted leaves | Batch count/timing per issuer visible (organisational, acceptable) |
| Verifier over-collection | Minimum-by-default consent; required purpose; claim TTL 24 h | Verifier can screenshot (unavoidable) |
| Colluding verifiers linking presentations | Disclosed in UI | **Medium**: SD-JWT is linkable [S4]. Roadmap: multi-copy issuance, BBS |
| Issuer tracking where holder presents | No phone-home; herd-privacy lists [S2] | Low |
| Status-list URL per small list | Minimum 131,072 entries | Low |
| TrustSeal as verifier intermediary sees disclosed values | Encrypted, TTL purge; roadmap: verifier-side-only verification (library in verifier's browser, response sent directly) | Medium in MVP (platform sees values transiently) |
| Explorer reason documents naming people | Category-only public view for sensitive cases | Low |

### T8 · Smart-contract vulnerabilities (Tampering/Elevation/DoS)
- Access-control errors, signature replay on relayed calls, unbounded loops, governance-logic bugs, wrong time arithmetic.
- **Mitigations:** see [06 §7](../06-smart-contracts/01-contract-design.md#7-security-considerations): invariants, fuzzing, Slither, EIP-712 with nonce/deadline, bounded arrays, non-upgradeable.
- **Residual:** medium (no professional audit in a hackathon). Stated in README.

### T9 · Status-list tampering / rollback (Tampering)
- **Attack:** serve an old list version to hide a revocation.
- **Mitigation:** verifier compares SHA-256(list) to `StatusRegistry.latest(listId).hash`; signature by issuer key; version monotonic on-chain.
- **Residual:** low (requires lying RPC; mitigate with multiple RPCs).

### T10 · Malicious TrustSeal operator / server compromise
- **Attack:** API returns fake registry data or fake verification results.
- **Mitigations:** verifier library reads the chain directly (FR-VER-4); library is open source and runnable by the verifier; Explorer links every claim to on-chain tx; signing keys in KMS limit bulk theft.
- **Residual:** medium in MVP because the verifier portal is TrustSeal-hosted. Roadmap: self-hosted verifier SDK.

### T11 · Phishing & look-alikes
- Fake QR pointing to a look-alike verifier; fake "TrustSeal" claim emails.
- **Mitigations:** wallet always shows the request's origin domain and verifier verification status; claim invites only from a fixed sender domain with SPF/DKIM/DMARC; issuer identity shown as name + DNS-verified domain.

### T12 · Denial of service
- RPC exhaustion, presentation-request spam, OTP flooding.
- **Mitigations:** rate limits, request expiry, RPC fallback, caching registry reads (30 s TTL in API; verifier library always reads fresh for final decision).

### T13 · Holder device loss / theft
- Non-extractable keys can't be copied but can be *used* on an unlocked device.
- **Mitigations:** app-level re-auth (passkey) before sharing; holder can request revocation + re-issuance; roadmap: device binding list with remote revoke.

## 5. Abuse cases (non-technical)

| Case | Response |
|---|---|
| Issuer uses suspension to pressure students (e.g., fee disputes) | Reason categories visible to holder; policy discourages; Council can review complaints (roadmap) |
| Verifier demands all optional claims | Wallet shows "optional" clearly; holder can decline optional claims; purpose text logged |
| Coercion to reveal full credential | Out of scope technically; UX doesn't make full disclosure the default |

## 6. Security testing plan (MVP)

- Foundry tests + invariants + Slither (CI).
- Verifier library test vectors for every check outcome (≥ 25 vectors, including tampered disclosures, wrong nonce, wrong aud, stale list, compromised key timings).
- OWASP ZAP baseline scan against staging.
- Manual IDOR test matrix per role.
- Secrets scan (gitleaks) in CI.

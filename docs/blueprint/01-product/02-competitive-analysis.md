# 01.2 · Competitive Analysis

## 1. Landscape

| Solution | What it is (Fact unless marked) | Issuer trust model | Selective disclosure | Revocation | Strength | Gap TrustSeal targets |
|---|---|---|---|---|---|---|
| **DigiLocker / NAD** | Government repository; institutions lodge awards; verifying partners access with holder consent [S7][S8] | Implicit: onboarded institutions trusted by the platform operator | Document-level consent (Assumption: not field-level) | Platform-controlled | Legal recognition, scale, government backing | Online-platform dependency (Assumption); limited coverage of non-academic issuers; no public audit trail of issuer authorization changes |
| **W3C Verifiable Credentials 2.0** | Data model + Data Integrity + cryptosuites; Recommendation May 2025 [S1] | Out of scope of the standard; left to ecosystems | Via cryptosuites (`ecdsa-sd-2023`; `bbs-2023` still CR [S3]) | Bitstring Status List Rec [S2] | Interoperability foundation | A standard, not a product; no issuer governance |
| **Open Badges 3.0** | 1EdTech spec aligned to VCDM 2.0 for achievements/skills [S6] | Not defined | Inherits VC options | Inherits | Education vocabulary, LMS ecosystem | Same: no issuer authorization registry |
| **Blockcerts** | MIT Media Lab open standard (2016); anchors certificate hashes on blockchain; documents off-chain; multi-chain [S14] | Issuer identified by profile/keys; no governed accreditation | No | Revocation list URL | Simple, proven | Per-certificate tamper evidence only; issuer legitimacy and key-compromise timing not addressed |
| **Dock Labs (Truvera)** | Commercial VC platform: issuance/verification APIs, wallets, DIDs, reusable identity focus [S12] | Ecosystem governance features (Assumption: platform-managed) | Supports privacy-preserving techniques (per marketing) | Yes | Enterprise-grade, standards-based | Global identity/KYC focus; not India academic-specific; proprietary SaaS |
| **Affinidi (Elements)** | VC issuance via OID4VCI, storage, verification; "zero PII stored" positioning; registries and governance frameworks [S13] | Governance frameworks & registries offered (per site) | OID4VP-based minimal sharing | Yes | Developer tooling, open standards | Platform-centric; no public on-chain issuer audit trail |
| **EBSI (EU)** | Trusted Issuers Registry on a permissioned ledger; Trusted Accreditation Organisations accredit issuers [S10] | **Explicit, hierarchical, on-ledger** | Via VC formats | Credential Status Framework | The closest prior art to TrustSeal's registry | EU-only; heavy onboarding; permissioned network |
| **Privado ID (ex-Polygon ID)** | Self-sovereign identity with ZK proofs; issuer node, wallet SDK, on-chain verification [S15] | Any issuer can run a node; trust is verifier's choice | **ZK proofs** (real) | On-chain state/ revocation trees | Strongest privacy tech in EVM land | Complex stack for a 10-day build; issuer legitimacy still verifier's problem |
| **Ethereum Attestation Service** | Open protocol for on/off-chain attestations on EVM chains; schema registry [S11] | Any attester; trust by reputation | No (attestations are public if on-chain) | Attestation revocation | Simple, widely deployed on L2s | Generic; public on-chain attestations are a privacy hazard for personal data |
| **TruScholar and similar Indian vendors** | Blockchain-backed certificate issuance/verification for institutions [S27] | Vendor-managed | (Assumption) Document-level | Vendor-managed | Local sales presence | (Assumption) Trust anchored in the vendor; limited public auditability |

## 2. Gaps and opportunities

1. **Issuer legitimacy is the unsolved, unglamorous problem.** Everyone signs; few govern *who may sign*. EBSI is the exception and proves the model works at national scale [S10].
2. **Time.** Few systems model "authorized *when*?". Key compromise and issuer de-authorization need time-aware verification. Blockchain's ordered, timestamped log gives this cheaply.
3. **Non-NAD credentials in India.** Certifications, skill programmes, internships and hackathon awards lack a common verifiable format and a common trust list.
4. **Privacy by default.** Many "blockchain certificate" products put per-certificate hashes or IDs on-chain, creating correlation risk. A design with **no per-credential on-chain footprint** is a meaningful differentiator.
5. **No-wallet UX.** Students and HR teams shouldn't need crypto wallets. Many web3 credential demos require MetaMask from everyone.

## 3. Positioning map

```mermaid
quadrantChart
    title Issuer governance vs. holder privacy
    x-axis Low issuer governance --> High issuer governance
    y-axis Low holder privacy --> High holder privacy
    quadrant-1 Target zone
    quadrant-2 Privacy tech, weak governance
    quadrant-3 Basic anchoring
    quadrant-4 Governed but centralized
    Blockcerts: [0.25, 0.35]
    EAS public attestations: [0.2, 0.15]
    Privado ID: [0.3, 0.85]
    DigiLocker NAD: [0.66, 0.42]
    EBSI: [0.85, 0.6]
    Dock Truvera: [0.55, 0.7]
    TrustSeal MVP: [0.8, 0.65]
    TrustSeal roadmap: [0.85, 0.85]
```

*Placements are qualitative judgments (Rec), not measurements.*

## 4. Why TrustSeal should exist

TrustSeal is **not** a better DigiLocker. It is a **public, governed trust layer** that any credential issuer in India can plug into and any verifier can query without an account, with time-aware answers to "should I trust this signer for this credential?" plus a privacy-first, standards-based credential format. In the long run its registry could sit *alongside* NAD (NAD-onboarded institutions automatically listed) rather than replace it.

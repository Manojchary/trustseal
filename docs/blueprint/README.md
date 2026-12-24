# TrustSeal: Product & System Blueprint

> Decentralized credential trust and privacy-preserving verification for India-first academic and professional credentials.
> **Status:** Draft v1.0 for review (19 Dec 2026). **No application code has been written.** Implementation starts only after explicit approval.

## Context

| Item | Value |
|---|---|
| Event | Blockchain Hackathon, Elan & nVision 2027 (IIT Hyderabad) |
| Round 1 deadline | 3 Jan 2027, ~11:59 AM IST (GitHub repo + README + 3–5 min video) |
| Grand Finale | 9 Jan 2027, ~9:30 AM–5:30 PM IST |
| Team | 2–4 students |
| Chain | Not yet named by organisers ("specified blockchain protocols"); design is EVM-first and portable. See [risks](10-risks-and-open-questions.md#q1). |

## How to read this repository

Start with the [Executive Summary](00-executive-summary.md). Then read in order, or jump by role:

| If you are… | Read first |
|---|---|
| Judge / reviewer | 00, 01-product/03, 09-delivery/05 (demo script) |
| Frontend dev | 03-ux/*, 05-data-and-api/02 |
| Backend dev | 04-architecture/*, 05-data-and-api/* |
| Contract dev | 06-smart-contracts/01, 04-architecture/03, 07-security-privacy/01 |
| Everyone | 09-delivery/01 (MVP scope) and 10 (risks) |

## Repository map

```
trustseal-docs/
├── README.md                         ← you are here
├── 00-executive-summary.md
├── 01-product/
│   ├── 01-problem-and-market-research.md
│   ├── 02-competitive-analysis.md
│   └── 03-positioning-and-challenged-assumptions.md
├── 02-requirements/
│   ├── 01-personas.md
│   ├── 02-user-journeys.md
│   ├── 03-feature-specification.md
│   ├── 04-functional-requirements.md
│   └── 05-non-functional-requirements.md
├── 03-ux/
│   ├── 01-information-architecture.md
│   ├── 02-design-system.md
│   ├── 03-screen-specifications.md
│   └── 04-states-and-microcopy.md
├── 04-architecture/
│   ├── 01-system-architecture.md
│   ├── 02-credential-format-and-cryptography.md
│   ├── 03-trust-registry-and-governance.md
│   ├── 04-credential-lifecycle.md
│   ├── 05-key-management-and-storage.md
│   └── 06-scalability-reliability-failure-handling.md
├── 05-data-and-api/
│   ├── 01-database-schema.md
│   └── 02-api-specification.md
├── 06-smart-contracts/
│   └── 01-contract-design.md
├── 07-security-privacy/
│   ├── 01-threat-model.md
│   └── 02-privacy-and-compliance.md
├── 08-decisions/
│   └── 01-technology-evaluation-and-adrs.md
├── 09-delivery/
│   ├── 01-mvp-scope.md
│   ├── 02-build-plan.md
│   ├── 03-acceptance-criteria.md
│   ├── 04-roadmap.md
│   └── 05-demo-script.md
├── 10-risks-and-open-questions.md
├── 11-review-log.md
├── glossary.md
└── references.md
```

## Conventions

**Evidence labels.** Every non-trivial claim carries one of these:

| Label | Meaning |
|---|---|
| **(Fact)** | Verified against a source in [references.md](references.md), cited as `[S#]` |
| **(Assumption)** | Believed true but not verified; must be checked before relying on it |
| **(Rec)** | Our recommendation or design decision; can be overruled |

**Terminology.** Terms like *Issuer*, *Holder*, *Verifier*, *Trust Registry*, *Council*, *Anchor*, *Status List* have one meaning each. See [glossary.md](glossary.md). Code identifiers use `monospace`.

**Diagrams.** Mermaid, renders natively on GitHub.

**Honesty rule for cryptography.** The MVP implements **selective disclosure via SD-JWT (salted hashes)**. It does **not** implement zero-knowledge proofs or BBS signatures. Those appear only in the roadmap, marked as not implemented.

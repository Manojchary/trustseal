# 11 · Review Log

Self-review of the blueprint for missing details, contradictions and unsupported claims (19 Dec 2026). Add interview findings, scope cuts and later decisions here.

## 1. Automated checks

| Check | Result |
|---|---|
| Every `[S#]` citation resolves to references.md | Pass (31 sources, none unused) |
| Internal Markdown links resolve | Pass after adding this file |
| All 17 Mermaid diagrams render (mermaid-cli) | Pass after fix #4 below |

## 2. Contradictions and gaps found and fixed

| # | File | Issue | Fix |
|---|---|---|---|
| 1 | 02.2 J5 | Wording implied the issuer could back-date key compromise | Issuer may only set `compromisedAt` = current block time; back-dating is Council-only (matches 06 §5, FR-KEY-3) |
| 2 | 04.4 §7 | Example suggested the contract check on `anchorBatch(keyId)` stops a key thief; an attacker holding the admin wallet could declare another key | Clarified: the real control is the verifier evaluating the credential's own `kid` against anchor time |
| 3 | 08 ADR-001 | Weighted chain scores were miscalculated | Recomputed (Polygon 4.45, OP Stack 4.35, …) and noted the top two are close |
| 4 | 06 §3 | Semicolon in a sequence-diagram message broke Mermaid parsing | Replaced with a comma |
| 5 | 04.2 §2.2 | `"exp": null` isn't valid JWT practice | `exp` omitted when no validity period |
| 6 | 04.3 §6, 07.2, 04.2 | Claims cited to sources not in the reference list | Added S29–S31 |
| 7 | 01.2 chart | Label overlap in quadrant chart | Moved point |

## 3. Known gaps intentionally left open

- No real-user validation yet (01.1 §6). Plan exists, results pending.
- Gas numbers are estimates until `forge snapshot` (04.6).
- Token Status List draft status unverified (Q6).
- Verifier portal is TrustSeal-hosted in MVP, so the platform sees disclosed values transiently (07.1 T7/T10). Self-hosted SDK on roadmap.
- No professional contract audit (stated in README).

## 4. Consistency rules to re-check before submission

1. The word "zero-knowledge" appears only in roadmap/out-of-scope contexts.
2. "Decentralized" is always paired with the Council explanation.
3. Result names are exactly `VALID`, `VALID_WITH_WARNINGS`, `INVALID`, `UNABLE_TO_VERIFY`.
4. Issuer states are exactly `NONE`, `ACTIVE`, `SUSPENDED`, `REVOKED` (Pending/Rejected are off-chain application states).

# 01.1 · Problem Validation & Market Research

## 1. Problem statement

Verifiers in India can't cheaply, instantly and privately confirm that (a) a credential is authentic and unaltered, (b) it was issued by an organization **legitimately authorized** to issue that kind of credential **at that time**, and (c) it is still in good standing, without contacting the issuer or over-collecting personal data.

## 2. Evidence the problem is real

| # | Evidence | Label |
|---|---|---|
| E1 | Kerala police (Dec 2025) dismantled a pan-India racket; ~100,000 fake degree certificates linked to ~22 universities, with realistic logos, holograms and signatures [S17] | Fact |
| E2 | Delhi Police (Apr 2026) busted a racket offering back-dated degrees, migration certificates and mark sheets [S18] | Fact |
| E3 | Kanpur police (May 2026) uncovered a multi-state racket supplying forged marksheets and professional degrees; an earlier bust that year seized ~900 forged documents linked to 14 universities [S19] | Fact |
| E4 | AuthBridge H1 FY26: education checks showed a 4.49% discrepancy rate for white-collar roles [S20] | Fact |
| E5 | EY (May 2025) reports a significant surge in employment fraud and calls background checks non-negotiable [S24] | Fact |
| E6 | UGC lists 32 fake universities across 12 states/UTs [S21] | Fact |
| E7 | Government itself states that paper records are vulnerable to forgery and manual verification causes delays [S8] | Fact |

**What the evidence shows.** Two distinct fraud patterns exist:

1. **Forgery of real issuers' documents** (E1–E3). Solved by digital signatures. Existing systems (NAD, DigiLocker, Blockcerts, any VC platform) already address this in principle.
2. **Illegitimate issuers** (E6), plus **back-dated issuance** (E2) and **insider/compromised issuance**. Signatures don't solve these. You need to know whether the signer was authorized, for what, and when. **This is TrustSeal's wedge.**

## 3. User pain points

### Verifiers (employers, admissions, BGV agencies)
- P-V1. Manual checks (email/phone the registrar) are slow and inconsistent. (Assumption: turnaround measured in days to weeks; validate in interviews.)
- P-V2. A PDF "with a QR code" proves little: QR codes can point to look-alike domains.
- P-V3. No easy way to know if an unfamiliar institution is recognized, or was recognized when it issued.
- P-V4. Over-collection risk under DPDP: verifiers receive full marksheets when they need one fact. (Fact) DPDP Rules notified 14 Nov 2025 with phased rollout to May 2027 [S9].

### Holders (students, professionals)
- P-H1. Re-submitting the same documents to every employer/BGV agency.
- P-H2. No control over what is shared: full marksheet vs "graduated, yes".
- P-H3. Credentials from non-NAD issuers (bootcamps, certifications, hackathons, internships) have no common, verifiable format.
- P-H4. Legitimate holders suffer when fraud makes employers distrust whole institutions.

### Issuers (universities, certification bodies)
- P-I1. Verification request handling is a cost centre (registrar staff time). (Assumption)
- P-I2. Brand damage from forged documents using their name.
- P-I3. If a signing key or admin account is compromised, there is no clean way to say "everything before date X is fine".
- P-I4. Small issuers (training providers) have no route to being trusted by employers at all.

## 4. Market context (India)

| Element | What it is | Relevance |
|---|---|---|
| **NAD on DigiLocker** | 24×7 online repository of academic awards, issued by institutions; verifying partners access records with the holder's consent [S7]. Awards are treated as at par with originals under the IT Act, 2000 (per NAD FAQ as reported) | Strong incumbent for degrees/marksheets. TrustSeal should **complement**, not compete |
| **ABC / APAAR ID** | 12-digit "One Nation, One Student ID", pushed into the student's DigiLocker [S25] | Future identifier linkage (roadmap, privacy-sensitive) |
| **National Blockchain Framework** | MeitY's Vishvasya permissioned blockchain stack, launched Sep 2024, with certificate/document use cases [S16] | Signals government appetite; a potential future deployment target (permissioned) |
| **DPDP Act + Rules** | Consent, purpose limitation, data minimisation; phased implementation [S9] | Selective disclosure and off-chain PII are compliance features, not just tech features |
| **BGV industry** | AuthBridge, First Advantage, KPMG, EY etc. run large verification operations [S20][S24] | Potential channel partner or verifier persona |

## 5. Market sizing (directional, for pitch only)

(Assumption) Rather than a TAM number we can't defend, the pitch uses **observable volume signals**: millions of background checks per year (AuthBridge reports analysing "millions of candidate cases" [S20]), 1,300+ UGC-listed universities [S21], and a large unregulated layer of training/certification providers. **Do not put a rupee TAM in the deck without a sourced number.**

## 6. Validation plan (do in parallel with building, 2–3 days)

| Who | How many | Key question | Pass signal |
|---|---|---|---|
| HR / talent acquisition at 2–3 companies (small startups, campus recruiters) | 3–5 calls | "How do you verify certifications that aren't on DigiLocker?" | ≥3 say it's manual or skipped |
| College T&P / exam cell staff | 2 | "How many verification requests per month? How handled?" | Recurring manual load confirmed |
| Students (own campus) | 15-response form | "Would you share 'graduated: yes' instead of a full marksheet?" | >60% prefer minimal sharing |

Record findings in `11-review-log.md`. Judges value even small real validation.

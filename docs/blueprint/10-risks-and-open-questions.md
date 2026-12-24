# 10 · Risks & Open Questions

## 1. Open questions (need an answer from you or the organisers)

| ID | Question | Why it matters | Default if unanswered | Owner / by |
|---|---|---|---|---|
| <a id="q1"></a>Q1 | Which "specified blockchain protocols" does the hackathon allow? | Could force a non-EVM port (+2–3 days) | Polygon Amoy | Team lead, Day 0 (20 Dec) |
| Q2 | What are the judging criteria and weights? | Shapes demo emphasis (innovation vs completeness vs UX) | Balance: working demo > breadth | Team lead, Day 0 |
| Q3 | Team size and each member's strongest stack? | Role split; TypeScript-only assumption | 4 people, TS | You, before approval |
| Q4 | Who would sit on a real Council? | Credibility of governance story | Present as "regulator + industry + academia", explicitly hypothetical | Pitch narrative |
| Q5 | Do we have a domain for DNS-TXT demo verification? | Onboarding demo realism | Buy a cheap domain or use a team member's | R4, Day 1 |
| Q6 | Is the IETF Token Status List still a draft or now an RFC? | Citation accuracy | Describe as "IETF Token Status List (draft at time of writing)" | R2, Day 1 |
| Q7 | Is Safe{Wallet} deployed on the chosen testnet? | ADR-005 option (b) | Use in-contract proposals | R1, Day 0 |
| Q8 | Is a real institution (e.g., our own college's T&P cell) willing to be named as a pilot interest? | Strong judge signal | Don't claim one | You |
| Q9 | Will we interview 3–5 HR people before 30 Dec? | Problem validation evidence | Use secondary research only, say so | R4 |
| Q10 | Should the repo/video mention employers or other affiliations? | Conflict/IP hygiene | No | You |

## 2. Risk register

| ID | Risk | L | I | Mitigation | Trigger / contingency |
|---|---|---|---|---|---|
| R1 | Non-EVM chain mandated | M | H | Portable registry semantics; Day-0 confirmation | Port contracts; cut Should features |
| R2 | SD-JWT library friction (versions, `typ`, browser crypto) | M | H | Day-1 spike with go/no-go | Plain JWT per-claim credentials fallback |
| R3 | Scope creep (ZK, BBS, mobile app) | H | H | Hard MVP list; all cuts logged | PM veto |
| R4 | Testnet instability / faucet limits | M | M | Pre-fund wallets early; Anvil offline mode | Switch chain via config |
| R5 | Contract bug in demo | M | H | Invariants, fuzzing, Slither, E2E vectors | Redeploy fresh; pre-recorded segments |
| R6 | Judges see "decentralized" as overclaim | M | M | Honest governance slide (01.3 C4) | — |
| R7 | Privacy overclaim (calling SD-JWT "ZK") | L | H | Wording rules in README | Review all copy on Day 9 |
| R8 | Team member unavailable over holidays (24–25 Dec, 31 Dec–1 Jan) | M | H | Overlap pairs; Day 9 freeze | Cut R4 features first |
| R9 | Email deliverability for invites | M | L | Use sandbox + show claim link/QR directly | — |
| R10 | Secrets leaked in public repo | L | H | gitleaks pre-commit + CI; testnet-only keys | Rotate, re-deploy |
| R11 | Video exceeds 5 min / misses required content | M | M | Script timed at 4:30 | Cut replay scene |
| R12 | Legal: mentioning real universities or UGC as Council | L | M | Use "(demo)" labels and fictional institutions | — |
| R13 | Holder key loss in demo (cleared browser storage) | M | L | Use dedicated browser profiles | Re-issue flow |

## 3. Assumptions to verify (consolidated)

1. NAD verification depends on platform availability and covers mainly onboarded academic institutions (01.1, 01.2).
2. Verifier pain = days-to-weeks manual turnaround (01.1 P-V1). Validate via interviews.
3. `typ: dc+sd-jwt` header per current SD-JWT VC draft (04.2).
4. `ecdsa-sd-2023` is part of the W3C ECDSA Cryptosuites Recommendation (04.2, 08).
5. EAS not pre-deployed on Polygon Amoy (04.3 §6).
6. Gas estimates for anchor/status/governance calls (04.6).
7. DPDP role mapping and "salted Merkle roots are not personal data" (07.2).
8. Team familiarity with Next.js/TypeScript (08 ADR-006).

# 09.5 · Demo Script (video: 4 min 30 s target; finale live demo: 6 min)

Rule: every claim in the video is visible on screen (tx link, check breakdown). No slides claiming features that aren't shown.

| Time | Scene | On screen | Voice-over (draft) |
|---|---|---|---|
| 0:00–0:25 | Problem | Headlines: Kerala racket ~100,000 fakes [S17]; UGC 32 fake universities [S21] | "A signature tells you who signed. It doesn't tell you whether they were allowed to." |
| 0:25–0:50 | Governance | Council console: approve Example Institute (2 of 3 sign) → Explorer shows ACTIVE + tx | "Issuers are approved by a multi-party Council, in public." |
| 0:50–1:30 | Issue | Template with disclosable fields → issue to Sneha → Publish batch tx → wallet card becomes Ready | "One transaction anchors the whole batch. No personal data goes on-chain." |
| 1:30–2:15 | Share & verify | Acme HR creates request (purpose shown) → QR → wallet consent shares 2 of 6 fields → VALID 9/9 | "Sneha shares only what's needed. The employer sees nine checks pass." |
| 2:15–2:40 | Replay | Re-submit same presentation to a new request → INVALID: holder binding | "Copying a presentation doesn't work." |
| 2:40–3:05 | Fake issuer & scope | "Global Open University" credential → unknown issuer; Skillforge-signed "degree" → out of scope | "A fake university can sign. It still fails." |
| 3:05–3:40 | Suspension | Council suspends Example Institute → Sneha's credential: VALID with warning; issuer can't anchor → reinstate | "Every decision has a reason and a timestamp." |
| 3:40–4:15 | Key compromise | Council back-dates compromise → batch after leak INVALID, before leak VALID with warning | "A leaked key doesn't erase legitimate history." |
| 4:15–4:30 | Close | Architecture slide + honest limits ("SD-JWT is linkable; BBS/ZK on the roadmap") | "TrustSeal: trust, with receipts." |

## Live finale contingencies
- Pre-funded wallets; fresh deploy the night before; seeded state snapshot.
- If Amoy is congested: switch config to local Anvil with identical seed (show it's the same contracts).
- Keep pre-recorded clips of each scene ready.

## Likely judge questions (prepare answers)

| Question | Answer pointer |
|---|---|
| Why blockchain at all? | [01.3 C1](../01-product/03-positioning-and-challenged-assumptions.md) |
| Who are the Council in reality? | [04.3 §3.4](../04-architecture/03-trust-registry-and-governance.md) |
| GDPR/DPDP and immutability? | [07.2 §4](../07-security-privacy/02-privacy-and-compliance.md) |
| Is this zero-knowledge? | No. Selective disclosure; ZK on roadmap ([04.2 §1](../04-architecture/02-credential-format-and-cryptography.md)) |
| What if TrustSeal's server lies? | Verifier reads chain directly; T10 in [07.1](../07-security-privacy/01-threat-model.md) |
| How is this different from DigiLocker? | [01.2 §4](../01-product/02-competitive-analysis.md) |
| What does it cost at scale? | 1 tx per batch / per list publish ([04.6](../04-architecture/06-scalability-reliability-failure-handling.md)) |

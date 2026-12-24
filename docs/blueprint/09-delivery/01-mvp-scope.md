# 09.1 · MVP Scope

## 1. MVP goal

Demonstrate, end to end on a public testnet, that TrustSeal can **issue → share selectively → verify with a time-aware trust registry**, and survive the three scenarios judges will probe: **revocation, issuer suspension/reinstatement, key compromise.**

## 2. In scope (Must)

| Area | Included | Simplifications (honest) |
|---|---|---|
| Contracts | TrustRegistry (2-of-3 Council), AnchorRegistry, StatusRegistry on Polygon Amoy | No relayer (issuer admin pays test gas); no professional audit |
| Issuer onboarding | Org, DNS TXT verification, application with evidence, Council approval | For demo domains, a "demo mode" accepts a pre-seeded TXT on a team-owned domain |
| Templates | 4 seeded credential types; disclosable toggles | No custom JSON Schema editor |
| Issuance | Single + CSV (≤ 500), email invites, holder binding, batch publish | Email via a test SMTP/Resend sandbox |
| Wallet | PWA, passkey/OTP login, WebCrypto holder key, list/detail, consent, share history | No backup/restore (S), no offline mode |
| Presentation | Verifier QR request → holder response with KB-JWT | "OID4VP-inspired", not conformant |
| Verification | All 9 checks, tri-state + UNABLE, result screen | Runs server-side using the shared library; library also usable in browser (demo with CLI) |
| Status | Revoke, suspend/unsuspend, publish list + hash | Lists served from API (no IPFS) |
| Registry lifecycle | Suspend, reinstate, revoke (with effective date), scope add/remove, key add/retire/compromise (incl. Council back-date) | — |
| Explorer | Issuer list/detail/timeline with tx links | Reason documents stored in DB, shown in Explorer |
| Audit | App audit log | No hash chaining (S) |

## 3. Out of scope (with reason)

| Item | Reason |
|---|---|
| BBS+ / unlinkable proofs | W3C CR not Rec [S3]; library maturity; can't explain/test in 10 days |
| ZK predicates | Circuit + wallet complexity; would be untested theatre |
| DigiLocker/NAD integration | Requires partner access (Assumption) |
| Native mobile app | PWA sufficient for demo |
| Mainnet / real institutions | Hackathon; no legal agreements |
| Hierarchical accreditation bodies | Flat Council demonstrates the concept |
| Full OID4VCI/OID4VP conformance | Time; label as "inspired by" |
| Verifier org verification workflow | Seed one verified verifier |

## 4. Demo data (seeded)

| Entity | Purpose |
|---|---|
| Council seats: "Regulator (demo)", "Industry Body (demo)", "Academic Consortium (demo)" | 2-of-3 governance |
| Issuer A: "Example Institute of Technology", scope `DegreeCredential` | Happy path + key compromise |
| Issuer B: "Skillforge Academy", scope `CertificationCredential` only | Scope violation demo (tries to issue a degree → template disabled; crafted degree credential → verifier INVALID: scope) |
| Issuer C: "Global Open University" (fake), application rejected | Malicious issuer demo; credential signed with its self-made key → INVALID: unknown issuer |
| Verifier: "Acme Technologies HR" (verified) | Verification flows |
| Holders: 3 test students | Wallet flows |

## 5. Definition of Done (MVP)

- All Must FRs pass their acceptance criteria ([09.3](03-acceptance-criteria.md)).
- Contracts deployed + verified on Amoy; addresses in README.
- `docker compose up` runs everything locally against Anvil with seed script.
- README: setup, env vars, architecture diagram, honest limitations section.
- 3–5 min video following the [demo script](05-demo-script.md).
- No secrets in repo (gitleaks clean).

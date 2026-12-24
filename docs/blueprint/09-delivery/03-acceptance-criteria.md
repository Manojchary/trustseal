# 09.3 · Acceptance Criteria (Must features)

Format: Given / When / Then. `AC-<feature>-<n>`. Each must be demonstrable on Amoy or local Anvil.

## F-01/F-02 Onboarding & application
- **AC-01-1** Given an org with domain `demo-eit.example`, when the admin adds the TXT token and clicks *Check now*, then the org shows "Domain verified" within 10 s (or an actionable error if not found).
- **AC-02-1** Given a verified org, when the admin submits an application with 1 PDF and requested type `DegreeCredential`, then status = `submitted` and the evidence SHA-256 matches `sha256sum` of the file.

## F-03/F-04 Council & registry
- **AC-03-1** Given 3 Council members and threshold 2, when member 1 proposes approval and member 2 approves and executes, then `IssuerAuthorized` is emitted and the Explorer shows the issuer ACTIVE within 30 s.
- **AC-03-2** Given one approval only, when anyone calls `execute`, then the tx reverts with `ThresholdNotMet`.
- **AC-04-1** Given issuer A is SUSPENDED, when A's admin calls `anchorBatch`, then it reverts with `IssuerNotActive`.

## F-05/F-06 Templates & issuance
- **AC-05-1** Given issuer B scoped only for `CertificationCredential`, when B opens the template editor, then `DegreeCredential` is disabled with "Not authorized for this type".
- **AC-06-1** Given a CSV with 10 rows where row 4 has an invalid email, when uploaded, then 9 rows are accepted and the error report lists row 4 with the reason.
- **AC-06-2** Given an invite, when a holder logged in with a different email opens it, then they see "Sign in with the email this was sent to" and no credential is signed.

## F-07 Anchoring
- **AC-07-1** Given 3 signed credentials in an open batch, when the admin publishes, then one tx is sent, `BatchAnchored` is emitted, and each holder's wallet shows **Ready** with a Merkle proof that verifies against the on-chain root.

## F-08/F-09 Wallet & presentation
- **AC-08-1** Given a new device, when the holder claims a credential, then a P-256 key is created with `extractable: false` (checked via `crypto.subtle.exportKey` throwing).
- **AC-09-1** Given a request for `graduationYear` (required) and `cgpa` (optional), when the consent screen opens, then `graduationYear` is on/locked, `cgpa` is off, and the button reads "Share 1 detail".
- **AC-09-2** Given the holder shares, then the verifier receives only disclosures for the selected claims (inspect payload: no `cgpa` disclosure present).

## F-10/F-11 Verification
- **AC-11-1** Happy path → `VALID`, 9/9 checks pass, p95 ≤ 3 s over 10 runs.
- **AC-11-2** Same presentation POSTed to a second request → `INVALID` at `holder_binding` (nonce/aud mismatch).
- **AC-11-3** One disclosure byte altered → `INVALID` at `structure`.
- **AC-11-4** Credential signed with issuer C's self-made key (C not in registry) → `INVALID: unknown issuer`.
- **AC-11-5** Credential of type Degree signed by issuer B (out of scope) and anchored → `INVALID` at `scope`.
- **AC-11-6** Credential signed but never anchored → `INVALID` at `anchor` (or `VALID_WITH_WARNINGS` only if policy "allow pending" is enabled; default off).
- **AC-11-7** RPC unreachable → `UNABLE_TO_VERIFY` (never VALID).

## F-12 Credential status
- **AC-12-1** Revoke + publish → next verification `INVALID: Revoked by issuer`; on-chain list hash == SHA-256 of served list.
- **AC-12-2** Serving an older list version (tamper simulation) → `INVALID: Status list integrity check failed`.
- **AC-12-3** Suspend → `INVALID (temporarily suspended)`; unsuspend + publish → `VALID`.

## F-13 Issuer lifecycle
- **AC-13-1** Suspend issuer A (2-of-3) → existing credential verifies `VALID_WITH_WARNINGS: issuer currently suspended`; issuance UI disabled.
- **AC-13-2** Reinstate A → `VALID`, new anchoring works; Explorer timeline shows both events with reasons.
- **AC-13-3** Revoke A with `effectiveFrom` = before batch 2's anchor time → batch 1 credentials `VALID_WITH_WARNINGS (issuer later de-authorized)`, batch 2 credentials `INVALID`.

## F-14 Keys
- **AC-14-1** Rotate K1→K2: credentials from K1 batches stay `VALID`; new issuance uses K2.
- **AC-14-2** Issuer marks K2 compromised now → earlier K2 credentials `VALID_WITH_WARNINGS`; signing with K2 refused by signing service.
- **AC-14-3** Council back-dates K2 compromise before batch N → batch N credentials `INVALID`, earlier `VALID_WITH_WARNINGS`.

## F-15 Explorer
- **AC-15-1** Without login, `/explorer/issuers/demo-eit.example` shows status, scopes, keys and ≥ 5 timeline events each linking to a PolygonScan tx.

## F-16 Audit
- **AC-16-1** Every action in AC-03…AC-14 creates an `audit_log` row with actor, action, target, request ID; DB role can't UPDATE/DELETE rows.

## Non-functional spot checks
- **AC-NFR-1** Lighthouse accessibility ≥ 90 on S-W4 and S-V3; keyboard-only completion of verifier flow.
- **AC-NFR-2** `grep`-style review + test: no contract function accepts a `string` other than URIs; deployed contract storage contains no personal data for seeded demo.

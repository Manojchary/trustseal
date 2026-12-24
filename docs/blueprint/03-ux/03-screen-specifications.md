# 03.3 · Screen Specifications

Each screen: **purpose · key elements · primary action · states** (loading / empty / error / success). Shared state patterns are in [04-states-and-microcopy.md](04-states-and-microcopy.md). IDs (`S-W1`…) are referenced by acceptance criteria.

## A. Public

### S-P1 Landing
- Purpose: route visitors. Elements: headline ("Check any credential. See who's allowed to issue it."), **Verify a credential**, **Explore issuers**, **Sign in**.
- States: static.

### S-P2 Explorer: issuer list
- Search by name/domain; filter by status and credential type; table: name + domain, status pill, scopes, last event date.
- Empty: "No issuers match '…'". Error: "Couldn't load registry. Data shown may be cached (synced at 14:02)."

### S-P3 Explorer: issuer detail
- Header: IssuerIdentity + StatusPill. Tabs: **Overview** (scopes, keys with validity windows), **Timeline** (all events), **Batches** (count per month only, no contents).
- Each event: date, action, reason category, Council approvers (addresses + seat labels), tx link, reason hash with "view public reason".
- Suspended banner (amber): "Suspended since 26 Dec 2026 · Reason: Fraud investigation. Credentials issued before this date still verify with a warning."

### S-P4 Public verify
- Paste/upload presentation or scan QR. Result as S-V3 with a persistent note: "One-off check: this can't confirm the presenter is the holder."

## B. Wallet (mobile-first)

### S-W1 Claim invite
- Shows IssuerIdentity, credential type, "Issued to: s***@gmail.com".
- Primary: **Add to my wallet** → login if needed → key generation (spinner "Creating your secure key on this device…").
- States: expired invite (410) → "This invite expired. Ask <issuer> to resend." Email mismatch → "Sign in with the email this was sent to."
- Success: card appears with **Pending confirmation** badge until anchored, then **Ready**.

### S-W2 Credentials home
- CredentialCards grouped by issuer. Top: "Scan to share" button.
- Empty: "No credentials yet. When an institution issues you one, you'll get an email link."
- Status refresh: pull-to-refresh; badge states Ready / Pending / Suspended / Revoked / Expired.

### S-W3 Credential detail
- All claims (holder sees everything), issuer info + registry status, anchored date, key used, "Check status now".
- Actions: Share (holder-initiated link, S), Export backup.
- Revoked state: red banner with reason category and date; Share disabled with explanation.

### S-W4 Consent & disclosure (most important holder screen)
- Top: verifier name + "Verified organization" tick (if verified) + purpose text in quotes.
- "They're asking for:" list of DisclosureToggles. Required claims on and locked; optional claims **off by default**.
- Always-shared footnote: "Also shared: issuer, credential type, status check info. No other details."
- Linkability note (collapsible): "If verifiers compare records, they could tell this is the same credential."
- Primary: **Share 3 details** (count updates live). Secondary: **Decline**.
- States: request expired → "This request expired. Ask the verifier for a new QR." No matching credential → "You don't have a <Degree> credential yet."
- Success: full-screen check "Shared with Acme HR" + what was shared.

### S-W5 Share history
- List: verifier, time, claims shared, result (if returned). Empty: "You haven't shared anything yet."

### S-W6 Settings
- Backup (S): set passphrase, last backup time. Devices. Language. Delete account (explains credentials on device are deleted; issuer records unaffected).

## C. Issuer console

### S-I1 Dashboard
- StatusPill (ACTIVE/SUSPENDED/REVOKED) + scopes. Cards: credentials issued (30 d), pending in open batch, revocations, active key ID + age.
- Suspended: global amber banner; issuance UI disabled with explanation and link to timeline.

### S-I2 Onboarding stepper
1. Organization details → 2. Domain verification (TXT record copy box + **Check now**) → 3. Connect admin wallet → 4. Generate signing key → 5. Evidence upload + requested credential types → 6. Submit → Pending review screen with application status and evidence hash.

### S-I3 Templates
- List + editor: choose credential type (only in-scope ones enabled; out-of-scope greyed with "Not authorized for this type"), claim table with "Holder can choose to share" toggles, validity period, retention.

### S-I4 Issue
- Tabs: **Single** (form generated from JSON Schema) | **Bulk CSV** (download sample CSV, upload, validation table with per-row errors, "Issue 487 valid rows").
- After issuing: "Invites sent. These credentials join your open batch. Publish the batch to make them verifiable."

### S-I5 Batches
- Open batch card: count, oldest pending age, **Publish batch** (TxButton). Past batches: batch #, root (HashChip), tx, confirmed time.

### S-I6 Credentials
- Search by issuer reference; table: reference, template, state, anchored date, status. Row actions: Revoke / Suspend / Unsuspend (confirm dialog requiring reason category; revoke dialog requires typing REVOKE).
- After status change: "Status list v15 ready. **Publish** to make it effective." (TxButton). Pending-publish warning persists until confirmed.

### S-I7 Keys
- Table: keyId, algorithm, valid from/until, state (Active / Retired / Compromised). Actions: Add key, Retire, **Report compromise** (danger dialog explaining consequences; offers "Contact Council to back-date").

## D. Verifier portal

### S-V1 New request
- Choose credential type → claim checklist (required/optional) → purpose (required, 10–200 chars, examples) → expiry (default 10 min). Primary: **Create QR**.

### S-V2 Waiting
- QRPanel with countdown, short link, "Waiting for the candidate to share…" Live update on response.
- Expired: "Request expired. Create a new one." (one click to clone).

### S-V3 Result
- ResultBanner (VALID / VALID_WITH_WARNINGS / INVALID / UNABLE_TO_VERIFY).
- Below: disclosed claims table; IssuerIdentity with registry status; anchored date; CheckList (collapsed if VALID, expanded if warning/invalid).
- Warnings in plain language, e.g., "The issuer is currently suspended (since 26 Dec). This credential was issued before that."
- Actions: Download receipt (S), Start another, Report suspected fraud (sends to issuer + Council queue, roadmap).
- Data notice: "Shared details will be deleted from TrustSeal on 29 Dec, 14:02."

### S-V4 History
- Results list (no claim values after purge): time, type, issuer, result.

## E. Council console

### S-C1 Queue
- Tabs: Applications · Open proposals · Recent actions. Badge counts.

### S-C2 Application review
- Org details, domain verification proof, evidence files (download), requested scopes with checkboxes, notes. Actions: **Propose approval** (opens reason form → TxButton) or **Reject** (off-chain with reason).

### S-C3 Proposal detail
- Action summary in plain language ("Suspend Example Institute (eit.ac.in)"), reason, approvals k/M with member seats, expiry countdown. Buttons: **Approve** / **Execute** (TxButton) depending on state.

### S-C4 Issuer actions
- From an issuer page: Suspend, Reinstate, Revoke (with effective-from date picker and a back-dating warning), Add/Remove scope, Back-date key compromise, Rotate admin.

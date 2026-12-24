# 03.4 · States, Interactions & Microcopy

## 1. Universal state patterns

| State | Pattern | Example copy |
|---|---|---|
| **Loading** (< 300 ms) | Nothing (avoid flicker) | — |
| **Loading** (300 ms–3 s) | Skeletons matching final layout | — |
| **Loading** (> 3 s, chain ops) | Step indicator with named steps | "Checking registry… Checking status list… Verifying signature…" |
| **Empty** | Icon + one sentence + one CTA | "No templates yet. Create one from an authorized credential type." |
| **Error (recoverable)** | Inline, says what happened + what to do, retry button | "We couldn't reach the blockchain network. Your data is safe. Try again." |
| **Error (blocking)** | Full panel with support reference ID | "Something went wrong (ref 7F3K-2Q). Nothing was issued." |
| **Success** | Toast for minor; full confirmation for irreversible | "Batch #42 is on-chain. 120 credentials are now verifiable." |
| **Pending chain tx** | TxButton lifecycle + persistent banner until confirmed | "Waiting for confirmation (usually under 30 s)…" with explorer link |
| **Stale data** | Subtle "Synced 2 min ago · Refresh" | — |
| **Offline** (wallet) | Banner; credentials viewable; sharing disabled | "You're offline. You can view credentials but not share them." |

## 2. Verification result copy (verifier)

| Result | Headline | Sub-line |
|---|---|---|
| VALID | "Verified" | "Authentic, issued by an authorized issuer, and currently valid." |
| VALID_WITH_WARNINGS | "Verified, with notes" | First warning in plain words, e.g., "Issuer is currently suspended. This credential was issued before the suspension." |
| INVALID | "Not valid" | Primary failure, e.g., "This credential was revoked by the issuer on 12 Dec 2026." |
| UNABLE_TO_VERIFY | "Couldn't complete the check" | "We couldn't reach the network or status list. This is not a pass. Try again." |

**Failure messages per check** (shown in CheckList):

| Check | Fail copy |
|---|---|
| structure | "The credential data is malformed or was altered." |
| issuer_signature | "The signature doesn't match the issuer's registered key." |
| holder_binding | "This presentation wasn't made for this request (possible replay)." |
| anchor | "This credential was never recorded as issued." |
| issuer_standing | "The issuer was de-authorized before this credential was issued." |
| scope | "This issuer isn't authorized to issue this type of credential." |
| key_window | "The signing key wasn't valid when this was issued." |
| status | "Revoked by issuer" / "Temporarily suspended by issuer" / "Status list integrity check failed" |
| validity_and_request | "Expired on <date>" / "Required detail '<claim>' wasn't shared" |

## 3. Interaction details

- **Irreversible actions** (revoke credential, revoke issuer, report key compromise): confirmation dialog stating consequence + typed confirmation word; button in danger colour; default focus on Cancel.
- **Wallet signature prompts**: before opening MetaMask, show a pre-prompt explaining in plain words what will be signed ("You're adding a new signing key for Example Institute. This is recorded publicly.").
- **QR request**: auto-refresh result via SSE; fallback polling every 2 s; stop at expiry.
- **Consent toggles**: changing optional toggles updates the primary button label count; required ones show a lock icon with tooltip.
- **Copyable data**: hashes and addresses copy on click with "Copied" feedback; long-press on mobile.

## 4. Forms

| Form | Validation | Notes |
|---|---|---|
| Org application | Domain format; legal name 3–200 chars; ≥ 1 evidence file (PDF/PNG ≤ 10 MB); ≥ 1 requested type | Shows evidence SHA-256 after upload |
| Template | Name unique per issuer; ≥ 1 claim | Out-of-scope types disabled |
| Single issuance | JSON-Schema-driven; email RFC 5322 | Preview of what the holder will see |
| CSV | Header must match template; per-row errors with line numbers; max 500 rows | Download error report CSV |
| Verifier request | Purpose 10–200 chars; ≥ 1 claim | Suggestions: "Pre-employment verification" |
| Council reason | Category required; narrative 20–2000 chars; optional evidence | Shows resulting reasonHash before signing |

## 5. Localization
All strings in `messages/<locale>.json`. Dates in `en-IN` format (`28 Dec 2026, 2:02 pm`); 24-h toggle. Numbers with Indian grouping where large (`1,31,072`).

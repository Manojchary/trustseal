# 05.2 · API Specification (REST, v1)

Base URL `/v1`. JSON. Auth via HttpOnly session cookie (web) or bearer token (roadmap API clients). Errors follow RFC 9457 Problem Details: `{ type, title, status, detail, instance, errors[] }`. All mutating endpoints accept `Idempotency-Key`. Pagination: `?cursor=&limit=` (max 100).

Legend: 🔓 public · 👤 any authenticated · 🏛 issuer_staff · 🔑 issuer_admin · 🧾 verifier · ⚖️ council_member

## 1. Auth

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/auth/otp/request` | 🔓 | Send email OTP (rate-limited) |
| POST | `/auth/otp/verify` | 🔓 | Exchange OTP for session |
| POST | `/auth/passkey/register/options` · `/verify` | 👤 | Add passkey |
| POST | `/auth/passkey/login/options` · `/verify` | 🔓 | Passkey login |
| POST | `/auth/logout` | 👤 | End session |
| GET | `/me` | 👤 | User, memberships, roles |
| POST | `/me/wallet/link` | 👤 | Link EVM address via SIWE-style signed message (EIP-4361) |

## 2. Organizations & issuer onboarding

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/orgs` | 👤 | Create org (`type`, `legalName`, `domain`) |
| POST | `/orgs/{orgId}/domain/challenge` | 🔑 | Get TXT token |
| POST | `/orgs/{orgId}/domain/verify` | 🔑 | Check DNS TXT |
| POST | `/orgs/{orgId}/members` | 🔑 | Invite staff with role |
| POST | `/issuer-applications` | 🔑 | Submit application (multipart evidence) → returns `evidenceBundleHash` |
| GET | `/issuer-applications/{id}` | 🔑 ⚖️ | View application |
| POST | `/issuers/{issuerId}/keys` | 🔑 | Generate managed signing key → `{keyId, publicJwk, txRequest}` (client signs `addKey` tx) |
| POST | `/issuers/{issuerId}/keys/{keyId}/retire` | 🔑 | Returns `txRequest` for `retireKey` |
| POST | `/issuers/{issuerId}/keys/{keyId}/compromise` | 🔑 | Returns `txRequest`; also freezes signing with that key immediately (off-chain) |

`txRequest` = `{ chainId, to, data, value: "0" }` for the browser wallet to sign. The API never holds admin keys.

## 3. Council

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/council/queue` | ⚖️ | Applications + open proposals |
| POST | `/council/reasons` | ⚖️ | Store reason document → `{reasonHash, publicView}` |
| POST | `/council/proposals/draft` | ⚖️ | Build `txRequest` for `propose(action, payload, reasonHash)` |
| POST | `/council/proposals/{id}/approve/draft` | ⚖️ | `txRequest` for `approve` |
| POST | `/council/proposals/{id}/execute/draft` | ⚖️ | `txRequest` for `execute` |

## 4. Credential types & templates

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/credential-types` | 🔓 | List types with JSON Schemas and `schemaId` |
| GET | `/types/{name}/v{n}` | 🔓 | Type metadata document (the `vct` URL resolves here) |
| POST | `/issuers/{issuerId}/templates` | 🏛 | Create template (must be in scope) |
| PATCH | `/templates/{id}` | 🏛 | Edit draft / archive |

## 5. Issuance

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/templates/{id}/credentials` | 🏛 | Single issuance `{holderEmail, claims, issuerReference}` → record + invite |
| POST | `/templates/{id}/credentials/bulk` | 🏛 | CSV upload → job id |
| GET | `/jobs/{jobId}` | 🏛 | Progress + row errors |
| GET | `/issuers/{issuerId}/credentials?query=` | 🏛 | Search by issuer reference / state |
| GET | `/issuers/{issuerId}/batches?state=open` | 🏛 | Open batch summary |
| POST | `/issuers/{issuerId}/batches/{batchId}/publish` | 🔑 | Freeze batch → `{merkleRoot, txRequest}` or relayer submission (`?relay=true`, needs EIP-712 sig body) |

### Holder claim flow

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/claims/{token}` | 🔓 (token) | Invite preview: issuer name, verified domain, credential type |
| POST | `/claims/{token}/accept` | 👤 (email must match) | Returns `bindingNonce` |
| POST | `/claims/{token}/bind` | 👤 | `{holderJwk, popSignature}` → signs credential |
| GET | `/wallet/credentials/{recordId}/download` | 👤 (holder) | SD-JWT + anchor proof (once anchored) |

## 6. Status

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/credentials/{recordId}/revoke` | 🏛 | `{reasonCategory}` |
| POST | `/credentials/{recordId}/suspend` · `/unsuspend` | 🏛 | |
| POST | `/issuers/{issuerId}/status-lists/{listId}/publish` | 🔑 | Sign + upload list, return `txRequest` (or relay) |
| GET | `/status/{issuerId}/{purpose}/{seq}` | 🔓 | Current signed status-list JWT (`Cache-Control: max-age=300`) |
| GET | `/wallet/credentials/{recordId}/status` | 👤 | Convenience status for holder UI |

## 7. Wallet

| Method | Path | Auth | Purpose |
|---|---|---|---|
| PUT | `/wallet/backup` | 👤 | Upload encrypted backup blob |
| GET | `/wallet/backup` | 👤 | Download blob |
| POST | `/wallet/share-links` | 👤 | (S) Create holder-initiated share link `{presentation, expiresAt, maxUses}` |

## 8. Presentation & verification

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/presentation-requests` | 🧾 | `{vct, claims:[{name, required}], purpose, expiresInSec}` → `{id, uri, nonce, qrPayload}` |
| GET | `/presentation-requests/{id}` | 🔓 | Holder fetches request details (no nonce reuse after response) |
| POST | `/presentation-requests/{id}/response` | 🔓 (KB-JWT is the auth) | Holder submits envelope → runs verification → `{resultId}` |
| GET | `/presentation-requests/{id}/result` | 🧾 | Poll result (SSE optional) |
| GET | `/verification-results/{id}` | 🧾 | Full result + disclosed values (until purge) |
| GET | `/verification-results/{id}/receipt` | 🧾 | (S) Signed JSON receipt / PDF |
| POST | `/verify` | 🔓 | (S) Public one-off verification of a pasted envelope (no nonce binding) |

### Example: verification result

```json
{
  "id": "vr_01J…",
  "result": "VALID_WITH_WARNINGS",
  "verifiedAt": "2026-12-28T08:32:10Z",
  "issuer": { "issuerId": "0x9f3c…", "name": "Example Institute of Technology", "domain": "eit.ac.in", "status": "ACTIVE" },
  "credentialType": "DegreeCredential v1",
  "anchoredAt": "2026-12-20T10:01:44Z",
  "checks": [
    { "id": "structure", "outcome": "pass" },
    { "id": "issuer_signature", "outcome": "pass" },
    { "id": "holder_binding", "outcome": "pass" },
    { "id": "anchor", "outcome": "pass", "detail": "Batch #1287, block 18,442,019" },
    { "id": "issuer_standing", "outcome": "pass" },
    { "id": "scope", "outcome": "pass" },
    { "id": "key_window", "outcome": "warn", "detail": "Key 2 was reported compromised on 2026-12-26; this credential was anchored before that." },
    { "id": "status", "outcome": "pass", "detail": "Revocation list v14, suspension list v3" },
    { "id": "validity_and_request", "outcome": "pass" }
  ],
  "disclosed": { "name": "S. Rao", "graduationYear": 2026, "degree": "B.Tech" }
}
```

## 9. Explorer (public)

| Method | Path | Purpose |
|---|---|---|
| GET | `/explorer/issuers?query=&status=` | Search issuers |
| GET | `/explorer/issuers/{issuerId}` | Detail: status, scopes, keys, metadata |
| GET | `/explorer/issuers/{issuerId}/timeline` | Events with tx hashes + public reason views |
| GET | `/explorer/stats` | Counts (issuers by status, batches anchored, lists published). No per-person data |

## 10. Error codes (selection)

| `type` suffix | HTTP | When |
|---|---|---|
| `issuer-not-active` | 409 | Issue/anchor while not ACTIVE |
| `schema-out-of-scope` | 403 | Template for a type not in scope |
| `invite-expired` | 410 | Claim token expired |
| `email-mismatch` | 403 | Logged-in email ≠ invite email |
| `request-expired` / `request-already-used` | 410 / 409 | Presentation request |
| `kb-invalid` | 400 | KB-JWT nonce/aud mismatch (also reflected in result) |
| `chain-unavailable` | 503 | RPC failures after retries |

## 11. Versioning & compatibility

- URI-versioned (`/v1`). Additive changes only within v1.
- Presentation envelope versioned by `format`.
- OpenAPI 3.1 spec generated from Zod schemas (`zod-to-openapi`) and committed as `openapi.yaml` (Rec).

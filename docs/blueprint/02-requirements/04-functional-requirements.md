# 02.4 · Functional Requirements

Format: `FR-<area>-<n>`. Priority M (Must), S (Should). Each Must FR maps to acceptance criteria in [09-delivery/03](../09-delivery/03-acceptance-criteria.md).

## Accounts & access (AUTH)

| ID | Requirement | P |
|---|---|---|
| FR-AUTH-1 | Users authenticate with passkeys (WebAuthn) or email OTP. No passwords stored. | M |
| FR-AUTH-2 | Roles: `holder`, `issuer_staff`, `issuer_admin`, `verifier`, `council_member`, `platform_operator`. A user may hold roles in multiple orgs. | M |
| FR-AUTH-3 | Role-based access control enforced server-side on every endpoint. | M |
| FR-AUTH-4 | Issuer admin and Council actions that change on-chain state require a wallet signature from the registered address. | M |
| FR-AUTH-5 | Sessions expire after 12 h idle (holder) / 2 h idle (issuer, council). | M |

## Issuer onboarding & registry (REG)

| ID | Requirement | P |
|---|---|---|
| FR-REG-1 | An org can submit an application with legal name, website domain, requested Credential Types and evidence files. | M |
| FR-REG-2 | System verifies domain control via a DNS TXT record `trustseal-verify=<token>`. | M |
| FR-REG-3 | Evidence files are stored off-chain (encrypted); their SHA-256 hash is the `evidenceHash` recorded on-chain. | M |
| FR-REG-4 | Council members can propose and approve Approve/Suspend/Reinstate/Revoke/ScopeChange actions. Execution requires threshold M of N (default 2 of 3). | M |
| FR-REG-5 | Every registry change emits an on-chain event with `reasonHash` and the effective time. | M |
| FR-REG-6 | A suspended or revoked issuer cannot anchor batches or add keys (enforced in contract). | M |
| FR-REG-7 | Issuer scopes are a set of `schemaId`s; anchoring doesn't check scope (it's blind to contents), so **verifiers** enforce scope. | M |
| FR-REG-8 | Public explorer lists issuers with status, scopes, keys and event timeline; no login. | M |

## Keys (KEY)

| ID | Requirement | P |
|---|---|---|
| FR-KEY-1 | Issuer admin can add a signing key (`keyId`, public key) while Active. | M |
| FR-KEY-2 | Issuer admin can retire a key (`validUntil` = now). | M |
| FR-KEY-3 | Issuer admin can mark a key compromised at current block time; Council can set an earlier `compromisedAt`. | M |
| FR-KEY-4 | At most 3 active signing keys per issuer. | S |
| FR-KEY-5 | Private signing keys never leave the signing service in plaintext; never returned by any API. | M |

## Templates & issuance (ISS)

| ID | Requirement | P |
|---|---|---|
| FR-ISS-1 | Issuer creates templates from Credential Types it is scoped for; marks each claim as always-disclosed or selectively disclosable. | M |
| FR-ISS-2 | Single issuance via form; bulk via CSV (≤ 500 rows in MVP) with row-level validation errors. | M |
| FR-ISS-3 | Holder claim invites are one-time, expire in 7 days, and bind to the holder's email. | M |
| FR-ISS-4 | Credential is signed only after holder proof-of-possession of the holder key. | M |
| FR-ISS-5 | Each credential gets a unique status-list index in the issuer's revocation list and suspension list. | M |
| FR-ISS-6 | Credentials are added to a pending batch; issuer publishes the batch → Merkle root anchored on-chain. | M |
| FR-ISS-7 | Holders receive an anchor proof once the batch is confirmed (≥ 1 confirmation testnet; configurable). | M |
| FR-ISS-8 | Optional `exp` (expiry) per template. | S |

## Wallet (WAL)

| ID | Requirement | P |
|---|---|---|
| FR-WAL-1 | Wallet generates a non-extractable P-256 holder key with WebCrypto, stored in IndexedDB. | M |
| FR-WAL-2 | Wallet lists credentials with issuer name, type, status badge (refreshable). | M |
| FR-WAL-3 | Wallet shows exactly which claims will be disclosed before sharing; defaults to the minimum the request needs. | M |
| FR-WAL-4 | Wallet keeps a local share history (verifier, time, claims). | M |
| FR-WAL-5 | Encrypted backup to server (ciphertext only) with a passphrase-derived key. | S |
| FR-WAL-6 | On a new device, the holder can restore credentials from backup; holder key is re-bound by re-issuance request (keys are non-exportable). | S |

## Verification (VER)

| ID | Requirement | P |
|---|---|---|
| FR-VER-1 | Verifier creates a request: credential type, requested claims, purpose (required free text), expiry (default 10 min). | M |
| FR-VER-2 | Request has a 128-bit random nonce, single use. | M |
| FR-VER-3 | Verification runs the 9-check pipeline in [04.4 §4](../04-architecture/04-credential-lifecycle.md) and returns a tri-state result with per-check detail. | M |
| FR-VER-4 | Registry reads use the chain directly (RPC), not TrustSeal's database. | M |
| FR-VER-5 | Verifier sees only disclosed claims; the platform stores only the result, claim *names*, and timestamps (no claim values) beyond 24 h. | M |
| FR-VER-6 | Anyone can verify a pasted presentation in the public "Verify" page (no account), without nonce binding, with a warning that replay can't be ruled out. | S |

## Status (STA)

| ID | Requirement | P |
|---|---|---|
| FR-STA-1 | Issuer can revoke (permanent) or suspend/unsuspend (reversible) a credential with a reason category. | M |
| FR-STA-2 | Each status-list update increments a version, is signed by the issuer key, and its SHA-256 hash is anchored on-chain. | M |
| FR-STA-3 | Verifiers reject a status list whose hash doesn't match the latest on-chain hash for that list. | M |

## Audit (AUD)

| ID | Requirement | P |
|---|---|---|
| FR-AUD-1 | All privileged actions (issuance, revocation, key ops, council actions, role changes) are written to an append-only audit table with actor, action, target, time, request ID. | M |
| FR-AUD-2 | Audit log rows are hash-chained (each row stores hash of previous). | S |

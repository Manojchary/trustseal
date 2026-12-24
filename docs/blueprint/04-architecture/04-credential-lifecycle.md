# 04.4 · Credential Lifecycle: Issuance, Verification, Expiry, Revocation

## 1. States

```mermaid
stateDiagram-v2
    [*] --> Drafted: issuer creates record
    Drafted --> Invited: claim invite emailed
    Invited --> Expired_Invite: 7 days unclaimed
    Invited --> Signed: holder binds key and issuer signs
    Signed --> Anchored: batch root confirmed on-chain
    Anchored --> Suspended: issuer sets suspension bit
    Suspended --> Anchored: issuer clears suspension bit
    Anchored --> Revoked: issuer sets revocation bit
    Suspended --> Revoked: issuer sets revocation bit
    Anchored --> Expired: verification time > exp
    Revoked --> [*]
    Expired --> [*]
    Expired_Invite --> Invited: issuer re-sends
```

`Signed` without `Anchored` = `ISSUED_PENDING_ANCHOR`. Verifies with a warning.

## 2. Issuance (detailed)

1. **Template check.** API confirms the issuer is ACTIVE **and** the template's `schemaId` is in scope (reads the indexer cache, then re-checks chain before signing a batch).
2. **Record creation.** Claim values encrypted (AES-256-GCM, per-row data key) in `credential_records`. Status indexes allocated atomically (`SELECT … FOR UPDATE` on `status_lists.next_index`).
3. **Invite.** One-time token (256-bit, stored hashed), expires in 7 days, bound to the holder email.
4. **Holder binding.** Wallet fetches a `binding_nonce`, signs it with the new holder key (proof of possession), sends JWK + signature.
5. **Signing.** Signing service builds the SD-JWT: random 128-bit salts per disclosure, `cnf.jwk` = holder key, `kid` = active key. Signs ES256.
6. **Batching.** Leaf = `keccak256(0x00 ‖ leafSalt ‖ sha256(issuerSignedJwt))` added to the issuer's open batch.
7. **Anchoring.** Issuer clicks *Publish batch* → Merkle root computed → Issuer Admin wallet (or relayer with EIP-712 issuer signature) calls `anchorBatch(issuerId, root, keyId)`. Contract checks: caller is the issuer admin (or a valid relayed signature), issuer ACTIVE, key valid and not compromised.
8. **Proof delivery.** Indexer sees `BatchAnchored(batchId, issuerId, root, timestamp)` → API stores proofs → wallet pulls credential + anchor proof.
9. **Data minimisation.** After delivery, the issuer may choose (template setting) to **purge plaintext claim values** from TrustSeal and keep only the issuer's own reference ID. Default: retain encrypted for 30 days for support, then purge (Rec).

## 3. Presentation

1. Wallet fetches the request (`GET /v1/presentation-requests/{id}`): verifier display name, verified flag, purpose, requested claims, `nonce`, `aud`, expiry.
2. Wallet filters credentials by `vct` and shows the consent screen with requested claims pre-selected and optional ones unselected.
3. Wallet builds the SD-JWT with only the chosen disclosures, computes `sd_hash`, signs the KB-JWT (`aud`, `nonce`, `iat`) with the holder key.
4. Wallet POSTs the envelope (+ anchor proof). The request becomes `RESPONDED` (single use).

## 4. Verification algorithm (verifier library)

Inputs: presentation envelope, expected `nonce`, expected `aud`, requested claims, `T_v`, chain config.

| # | Check | Detail | Failure → |
|---|---|---|---|
| 1 | **Structure** | Parse SD-JWT; disclosures hash to `_sd` digests; no duplicate/unreferenced disclosures (RFC 9901 rules) | INVALID |
| 2 | **Issuer signature** | Resolve `kid` → `(issuerId, keyId)`; fetch public key from `TrustRegistry`; verify ES256 | INVALID |
| 3 | **Holder binding** | Verify KB-JWT signature with `cnf.jwk`; `nonce` = expected, `aud` = expected, `iat` within ±5 min of `T_v`, `sd_hash` matches | INVALID |
| 4 | **Anchor** | Recompute leaf; verify Merkle proof against `AnchorRegistry.batches(batchId).root`; batch issuer = `issuerId`; get `T_a` | INVALID (or WARNING if batch pending and policy allows) |
| 5 | **Issuer standing** | Rules in [04.3 §4](03-trust-registry-and-governance.md#4-verifier-interpretation-rules) using `T_a` | INVALID / WARNING |
| 6 | **Scope** | `keccak256(vct)` == `ts_schema_id` and in scope at `T_a` | INVALID |
| 7 | **Key window & compromise** | Rules in 04.3 §4 using `T_a` | INVALID / WARNING |
| 8 | **Status** | Fetch revocation and suspension lists; verify list JWT signature (issuer key from registry); SHA-256(list bytes) == `StatusRegistry.latestHash(listId)`; read bit at `idx` | INVALID if revoked; INVALID if suspended (message: "temporarily suspended by issuer") |
| 9 | **Validity period & request fit** | `nbf ≤ T_v`; `exp` null or `T_v < exp`; all *required* requested claims disclosed | INVALID (expired / missing claims) |

**Result aggregation:** any INVALID → `INVALID`. Else any WARNING → `VALID_WITH_WARNINGS`. Else `VALID`.

**Fail-closed:** if RPC or status-list fetch fails after retries → `UNABLE_TO_VERIFY` (shown as a distinct grey state with "Try again"), **never** `VALID`.

```mermaid
flowchart TD
    A[Presentation received] --> B{Structure and disclosures OK?}
    B -- no --> X[INVALID]
    B -- yes --> C{Issuer signature valid with registry key?}
    C -- no --> X
    C -- yes --> D{KB-JWT nonce, aud, iat, sd_hash OK?}
    D -- no --> X
    D -- yes --> E{Merkle proof matches anchored root?}
    E -- no --> X
    E -- yes --> F[Get anchor time T_a]
    F --> G{Issuer, scope, key rules at T_a}
    G -- fail --> X
    G -- warn --> W[collect warning]
    G -- pass --> H
    W --> H{Status lists: hash matches chain and bit = 0?}
    H -- unreachable --> U[UNABLE_TO_VERIFY]
    H -- revoked or suspended --> X
    H -- ok --> I{nbf, exp, required claims OK?}
    I -- no --> X
    I -- yes --> J{Any warnings?}
    J -- yes --> VW[VALID_WITH_WARNINGS]
    J -- no --> V[VALID]
```

## 5. Expiry

- Optional `exp` per template (e.g., certifications valid 3 years).
- Wallet shows "Expires in N days" from 60 days before.
- Expired credentials are not deleted. They can still be presented, and the verifier sees `INVALID: expired on <date>` unless the request explicitly allows expired credentials (roadmap: "was valid on date X" checks).

## 6. Revocation & suspension

| | Revocation | Suspension |
|---|---|---|
| Reversible | No | Yes |
| List | `rev` list | `sus` list |
| Typical reasons | Issued in error, degree withdrawn, fraud | Under inquiry, fee dispute (Rec: discourage), disciplinary process |
| Holder notice | In-wallet status "Revoked by issuer on <date> (reason category)" | "Temporarily suspended by issuer" |

**Publishing:** status list = bitstring (≥ 131,072 entries [S2]), GZIP-compressed, base64url, wrapped in an issuer-signed JWT with `version` and `ttl`. Each publish → `StatusRegistry.publish(listId, version, sha256)`. Verifiers cache by `ttl` (default 5 min) but always compare the hash to chain.

**Herd privacy:** fetching a whole list reveals nothing about which index the verifier cares about [S2].

## 7. Key compromise scenarios (worked examples)

Timeline: key K1 valid from Jan 1. Batch B1 anchored Mar 1, B2 anchored Jun 1. Leak discovered Jul 1; forensics show the leak happened May 15.

| Action | B1 (Mar 1) | B2 (Jun 1) | Forged credential anchored Jul 2 with stolen K1 |
|---|---|---|---|
| Issuer marks K1 compromised on Jul 1 (no back-dating) | VALID_WITH_WARNINGS | VALID_WITH_WARNINGS | INVALID: `T_a` (Jul 2) ≥ `compromisedAt` (Jul 1) for the credential's own `kid` |
| Council back-dates `compromisedAt` to May 15 | VALID_WITH_WARNINGS | **INVALID** (anchored after compromise). Issuer re-issues B2 with K2 | INVALID |

Notes:
- The contract also refuses `anchorBatch` calls that declare a compromised `keyId`, but that is only a speed bump: an attacker controlling the admin wallet could declare a different key. **The real control is the verifier rule**, which always evaluates the `kid` inside the credential against `T_a`.
- Forged credentials **without any anchor** fail check 4 regardless.

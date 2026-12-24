# 02.2 · User Journeys

Journeys reference functional requirements (`FR-*`) in [04-functional-requirements.md](04-functional-requirements.md).

## J1 · Issuer onboarding (Issuer → Council)

```mermaid
sequenceDiagram
    autonumber
    actor IA as Issuer Admin
    participant W as TrustSeal Web
    participant API as TrustSeal API
    participant C as Council members (2-of-3)
    participant TR as TrustRegistry (chain)
    IA->>W: Sign up org, verify email domain
    W->>API: POST /issuer-applications (legal name, domain, accreditation docs, requested scopes)
    API->>API: DNS TXT check for domain ownership
    API-->>IA: Application PENDING, evidence hash shown
    IA->>W: Connect admin wallet and generate signing key (managed)
    W->>API: Register admin address and signing public key
    C->>W: Review application and evidence
    C->>TR: proposeApprove(issuerId, scopes, adminAddr, keyId, pubKey, evidenceHash)
    C->>TR: approve(proposalId) (second member)
    TR-->>TR: Threshold reached, IssuerAuthorized and KeyAdded events
    API->>TR: Indexer reads events
    API-->>IA: Status ACTIVE, can issue
```

**Success criteria:** issuer goes from sign-up to ACTIVE in < 15 min in the demo; every decision has an evidence hash on-chain.

## J2 · Credential issuance (Issuer → Holder)

```mermaid
sequenceDiagram
    autonumber
    actor IS as Issuer staff
    participant API as TrustSeal API
    participant KMS as Signing service
    participant AR as AnchorRegistry (chain)
    actor H as Holder
    IS->>API: Upload CSV for template "B.Tech Degree 2026" (or a single form)
    API->>API: Validate rows against JSON Schema, assign status-list indexes
    API->>H: Email claim invite (one-time link)
    H->>API: Open link, log in (passkey or email OTP), wallet creates holder key
    H->>API: Send holder public key and proof of possession (nonce-signed)
    API->>KMS: Sign SD-JWT VC (cnf = holder key)
    API->>API: Add credential digest to pending batch
    API->>AR: anchorBatch(issuerId, merkleRoot) via Issuer Admin wallet or relayer
    AR-->>API: BatchAnchored(batchId, root, timestamp)
    API-->>H: Credential and anchor proof delivered to wallet
```

**Design notes**
- (Rec) The credential is signed **after** the holder key is bound, so every credential is holder-bound (`cnf`), which enables replay protection.
- (Rec) Batching: the issuer clicks "Publish batch" (MVP) or a scheduler anchors every N minutes (roadmap). Credentials are delivered with state `ISSUED_PENDING_ANCHOR` until the anchor confirms. A verifier shown a pending credential gets `VALID_WITH_WARNINGS: not yet anchored`.

## J3 · Presentation & verification (Holder → Verifier)

```mermaid
sequenceDiagram
    autonumber
    actor V as Verifier (HR)
    participant VP as Verifier Portal
    actor H as Holder wallet
    participant RPC as Chain RPC (read-only)
    participant SL as Status list host
    V->>VP: Create request "Degree: degreeName, graduationYear, institution" (purpose required)
    VP-->>V: QR code / link (requestId, nonce, aud, expiry 10 min)
    H->>VP: Scan, fetch request (verifier name and purpose shown)
    H->>H: Consent screen, pick disclosures (minimum pre-selected)
    H->>VP: POST presentation (SD-JWT + disclosures + KB-JWT + anchor proof)
    VP->>RPC: Read issuer status, scope, key validity, batch anchor
    VP->>SL: Fetch status list and compare hash with on-chain hash
    VP->>VP: Verify signatures, KB-JWT nonce/aud/iat, expiry, schema
    VP-->>V: VALID / VALID_WITH_WARNINGS / INVALID with check breakdown
    VP-->>H: Receipt "Shared 3 fields with Acme HR at 14:02"
```

**Alternative path J3b: holder-initiated share link.** The holder creates a link with chosen disclosures, a 24h expiry and a max-use count. The KB-JWT `aud` = TrustSeal share endpoint, with a server-issued nonce. (Rec) It's weaker than J3 because the verifier identity isn't bound, so the UI labels it "Share link (less private)".

## J4 · Credential revocation / suspension (Issuer)

1. Issuer staff search the credential (by internal reference, not by public ID) → "Revoke" or "Suspend" with a reason category.
2. API flips the bit in the status list, re-signs and publishes the list, and anchors the new list hash on-chain (`StatusListUpdated`).
3. The holder's wallet shows "Revoked by issuer on <date>" (pull on refresh; push notification in roadmap).
4. Any later verification fails the `status` check.

## J5 · Key rotation and key compromise (Issuer IT Admin, Council)

- **Planned rotation:** Admin generates a new key → `addKey(newKeyId)` from the admin wallet → new issuance uses the new key → `retireKey(oldKeyId, validUntil=now)`. Old credentials remain valid because they were anchored while the key was active.
- **Compromise:** Admin or Council calls `markKeyCompromised(keyId, compromisedAt)`.
  - The issuer alone can only set `compromisedAt` = current block time (no back-dating).
  - Back-dating requires the Council (2-of-3), because back-dating invalidates already-issued credentials.
  - Verification rule: credential valid only if its batch was anchored at block time **< compromisedAt** (see [04.4](../04-architecture/04-credential-lifecycle.md)).
- Affected holders (batches after `compromisedAt`) get a "re-issue" notice; the issuer re-issues with the new key.

## J6 · Issuer suspension and reinstatement (Council)

```mermaid
stateDiagram-v2
    [*] --> Pending: application submitted (off-chain)
    Pending --> Active: Council approves (M-of-N)
    Pending --> Rejected: Council rejects (off-chain record)
    Active --> Suspended: Council suspends (reasonHash)
    Suspended --> Active: Council reinstates (reasonHash)
    Active --> Revoked: Council revokes (effectiveFrom)
    Suspended --> Revoked: Council revokes (effectiveFrom)
    Revoked --> [*]
    Rejected --> [*]
```

- **Suspended:** cannot anchor new batches or add keys. Credentials anchored before suspension verify as `VALID_WITH_WARNINGS ("issuer currently suspended")`.
- **Revoked:** credentials anchored at/after `effectiveFrom` are `INVALID`. Earlier ones are `VALID_WITH_WARNINGS ("issuer later de-authorized")`. The Council may set `effectiveFrom` in the past for proven fraud.

## J7 · Public audit (anyone)

Explorer → search "Sunrise Institute" → status badge, scopes, keys (with validity windows), full event timeline with tx links and evidence hashes. No login.

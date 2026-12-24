# 04.3 · Trust Registry & Governance

The registry is TrustSeal's key differentiator. This doc defines **what it records, who can change it, and how verifiers interpret it.**

## 1. Prior art and how we differ

(Fact) EBSI's Trusted Issuers Registry stores issuer information and accreditations in a smart contract; Trusted Accreditation Organisations accredit issuers; accreditation rules are domain-specific and outside EBSI's scope [S10].

| Aspect | EBSI TIR | TrustSeal (Rec) |
|---|---|---|
| Network | Permissioned EU ledger | Public EVM chain (portable to permissioned) |
| Hierarchy | Root TAO → TAO → TI | MVP: flat Council → Issuer. Roadmap: Council → Accreditation Bodies → Issuers |
| Lifecycle | Accreditations issued/revoked | Explicit state machine with **suspension, reinstatement, effective-dated revocation** |
| Keys | DID documents | Key history with `validFrom`, `validUntil`, `compromisedAt` |
| Time-aware verification | Not a headline feature (Assumption) | Core: anchor time vs registry events |

## 2. Registry data model (on-chain)

```text
Issuer {
  bytes32 issuerId          // keccak256(verified domain), e.g. keccak256("college.example")
  address admin             // Issuer Admin account
  Status  status            // NONE, ACTIVE, SUSPENDED, REVOKED
  uint64  activatedAt
  uint64  suspendedAt       // 0 if not suspended
  uint64  revokedEffectiveFrom // 0 if not revoked
  bytes32 metadataHash      // hash of public metadata JSON (name, domain, logo URL)
  string  metadataURI       // where that JSON lives
}
Scope:   mapping(issuerId => mapping(schemaId => bool))
Key {
  bytes32 keyId
  uint8   alg               // 1 = ES256 (P-256)
  bytes   publicKey         // uncompressed P-256 point (65 bytes)
  uint64  validFrom
  uint64  validUntil        // 0 = open
  uint64  compromisedAt     // 0 = not compromised
}
```

No personal data. Issuer metadata is public organizational data.

## 3. Governance model

### 3.1 Roles

| Role | Holder (demo) | Powers |
|---|---|---|
| Council member | 3 addresses (team-controlled, labelled "Regulator", "Industry Body", "Academic Consortium") | Propose / approve governance actions |
| Council threshold | 2 of 3 | Execution of any governance action |
| Issuer Admin | Issuer's wallet | Add/retire keys, mark own key compromised (now), anchor batches, publish status-list hashes |
| Relayer (optional) | Platform wallet | Submits issuer-signed (EIP-712) anchor requests so staff don't need gas |

(Rec) Council membership changes themselves need threshold approval, and adding a member is time-locked for 48 h (prod) / 2 min (demo) so a captured pair can't instantly pack the Council unnoticed.

### 3.2 Governance actions

| Action | Who | Effect | Time semantics |
|---|---|---|---|
| `APPROVE_ISSUER` | Council (M-of-N) | NONE → ACTIVE, set admin, scopes, first key | `activatedAt` = execution time |
| `ADD_SCOPE` / `REMOVE_SCOPE` | Council | Change authorized types | Effective at execution; credentials anchored before removal still pass scope (scope history kept) |
| `SUSPEND_ISSUER` | Council | ACTIVE → SUSPENDED | `suspendedAt` = execution time |
| `REINSTATE_ISSUER` | Council | SUSPENDED → ACTIVE | Clears `suspendedAt`; history preserved in events |
| `REVOKE_ISSUER` | Council | → REVOKED (terminal) | `revokedEffectiveFrom` ≤ execution time (may be back-dated for fraud) |
| `COMPROMISE_KEY` (back-dated) | Council | Set `compromisedAt` in the past | Requires reason hash |
| `ROTATE_ADMIN` | Council | Replace issuer admin address | For lost/compromised admin wallets |
| `ADD/REMOVE_COUNCIL_MEMBER`, `SET_THRESHOLD` | Council | Membership | Time-locked |

### 3.3 Evidence and reasons

Every action carries `reasonHash = sha256(reason document)`. The reason document (JSON: category, narrative, evidence file hashes, decision references) is published on the Explorer. For privacy-sensitive cases (e.g., an inquiry naming individuals) the Explorer shows the category only, while the hash still commits to the full record.

**Reason categories:** `ACCREDITATION_VERIFIED`, `ACCREDITATION_LAPSED`, `FRAUD_INVESTIGATION`, `FRAUD_CONFIRMED`, `KEY_INCIDENT`, `REGULATOR_ORDER`, `ISSUER_REQUEST`, `ADMINISTRATIVE`.

### 3.4 Real-world governance (open question Q4)

(Assumption) In production, Council seats should map to bodies with real authority (e.g., a statutory regulator or its nominee, an industry association, a university consortium). TrustSeal must not hold a majority of seats. This is a **policy dependency**, not a technical one. The hackathon demo makes it visible rather than pretending it's solved.

## 4. Verifier interpretation rules

Given credential `c` from issuer `I`, key `K`, schema `S`, anchored at `T_a`, verified at `T_v`:

| Check | Pass condition | Fail result | Warning result |
|---|---|---|---|
| Issuer known | `I.status ≠ NONE` | INVALID: unknown issuer | — |
| Issuer revoked | `I.revokedEffectiveFrom == 0` **or** `T_a < I.revokedEffectiveFrom` | INVALID if `T_a ≥ revokedEffectiveFrom` | WARNING "issuer later de-authorized" otherwise |
| Issuer suspended | `I.status ≠ SUSPENDED` | — | WARNING "issuer currently suspended" if `T_a < suspendedAt`. If `T_a ≥ suspendedAt` → INVALID (shouldn't happen: contract blocks anchoring) |
| Scope | `S` was in scope at `T_a` | INVALID: out of scope | — |
| Key belongs to I | key exists for I | INVALID | — |
| Key window | `K.validFrom ≤ T_a` and (`K.validUntil == 0` or `T_a ≤ K.validUntil`) | INVALID | — |
| Key compromise | `K.compromisedAt == 0` or `T_a < K.compromisedAt` | INVALID | WARNING "key later reported compromised; this credential predates the incident" |

(Rec) Scope history: the contract stores `scopeAddedAt` and `scopeRemovedAt` per (issuer, schema), so "in scope at `T_a`" is computable.

## 5. Issuer identity and naming

- `issuerId = keccak256(lowercase(domain))` after DNS TXT verification, which ties identity to a domain the public can recognise.
- (Rec) Explorer and wallet always show **name + verified domain** together, to resist look-alike names ("JNTU Hyderabad" vs "JNTU-Hyderabad Institute").
- Roadmap: link to official registries (UGC/AICTE lists) as evidence references.

## 6. Why not EAS for the registry?

(Fact) EAS lets anyone register schemas and make attestations on EVM chains [S11]. We could model "Council attests issuer is authorized" as EAS attestations. (Rec) We don't for the MVP because:
1. We need **state-machine rules enforced on-chain** (suspended issuers can't anchor). EAS resolvers can do this, but that adds a contract anyway.
2. Key-window and scope-history queries are awkward over attestations.
3. EAS is deployed as a predeploy on OP Stack chains [S29]. On Polygon Amoy we'd have to deploy it ourselves (Assumption), with no saving.

Roadmap: mirror registry events as EAS attestations for ecosystem visibility.

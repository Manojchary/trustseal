# 06 · Smart-Contract Design

> Design only. No contracts are written or deployed until approval.

## 1. Contract set

| Contract | Purpose | Mutable by |
|---|---|---|
| `TrustRegistry` | Council, issuers, scopes (with history), keys, governance proposals | Council (threshold), Issuer Admin (own keys) |
| `AnchorRegistry` | Batch Merkle roots with block timestamps | Issuer Admin (or relayer with issuer EIP-712 signature) |
| `StatusRegistry` | Latest hash + version per status list | Issuer Admin (or relayer) |

(Rec) Three contracts, not one: smaller attack surface per contract, clearer tests, and `AnchorRegistry`/`StatusRegistry` read issuer state from `TrustRegistry` via an interface. All are **non-upgradeable**.

```mermaid
classDiagram
    class TrustRegistry {
        +mapping councilMember
        +uint8 threshold
        +mapping issuers
        +mapping scopes
        +mapping keys
        +propose(action, data, reasonHash) proposalId
        +approve(proposalId)
        +execute(proposalId)
        +addKey(issuerId, keyId, alg, pubKey)
        +retireKey(issuerId, keyId)
        +markKeyCompromisedNow(issuerId, keyId, reasonHash)
        +getIssuer(issuerId) Issuer
        +getKey(issuerId, keyId) Key
        +isInScopeAt(issuerId, schemaId, t) bool
        +canAnchor(issuerId, keyId, caller) bool
    }
    class AnchorRegistry {
        +mapping batches
        +uint256 nextBatchId
        +anchorBatch(issuerId, root, keyId) batchId
        +anchorBatchBySig(issuerId, root, keyId, deadline, sig) batchId
        +getBatch(batchId) Batch
    }
    class StatusRegistry {
        +mapping lists
        +publish(issuerId, listId, version, hash, uri)
        +latest(listId) ListState
    }
    AnchorRegistry --> TrustRegistry : canAnchor()
    StatusRegistry --> TrustRegistry : isActiveAdmin()
```

## 2. Storage layouts

```solidity
// TrustRegistry
enum IssuerStatus { NONE, ACTIVE, SUSPENDED, REVOKED }
struct Issuer {
    address admin;
    IssuerStatus status;
    uint64 activatedAt;
    uint64 suspendedAt;
    uint64 revokedEffectiveFrom;
    bytes32 metadataHash;
    string metadataURI;
}
struct ScopeWindow { uint64 addedAt; uint64 removedAt; } // removedAt 0 = open
struct Key { uint8 alg; uint64 validFrom; uint64 validUntil; uint64 compromisedAt; bytes publicKey; }

// AnchorRegistry
struct Batch { bytes32 issuerId; bytes32 root; bytes32 keyId; uint64 timestamp; }

// StatusRegistry
struct ListState { bytes32 issuerId; uint64 version; bytes32 hash; uint64 updatedAt; string uri; }
```

(Rec) Scope history: store an array of `ScopeWindow` per (issuer, schema) so re-adding after removal is representable. Keep the array bounded (≤ 8 windows) to avoid unbounded loops.

## 3. Governance proposal flow

```mermaid
sequenceDiagram
    participant M1 as Council member 1
    participant M2 as Council member 2
    participant TR as TrustRegistry
    M1->>TR: propose(SUSPEND_ISSUER, abi.encode(issuerId), reasonHash)
    TR-->>TR: ProposalCreated(id, action, proposer), proposer auto-approves
    M2->>TR: approve(id)
    TR-->>TR: approvals = 2 reaches threshold
    M2->>TR: execute(id)
    TR-->>TR: IssuerSuspended(issuerId, suspendedAt, reasonHash)
```

- Proposals expire after 7 days (prod) / 1 h (demo).
- `execute` checks: threshold met, not expired, not executed, action-specific preconditions (e.g., SUSPEND requires ACTIVE).
- Council-membership actions add a timelock between threshold and executability.
- (Alternative, Rec if available on the chosen chain) use a Safe{Wallet} multisig as the single `GOVERNOR` address instead of in-contract proposals. Cuts our code but depends on Safe deployment (Assumption, verify on Day 1). Either way, the **events** are the same.

## 4. Events (the public audit trail)

```solidity
event CouncilMemberAdded(address member, bytes32 reasonHash);
event CouncilMemberRemoved(address member, bytes32 reasonHash);
event ThresholdChanged(uint8 threshold);
event ProposalCreated(uint256 indexed id, uint8 action, address indexed proposer, bytes32 reasonHash);
event ProposalApproved(uint256 indexed id, address indexed approver);
event ProposalExecuted(uint256 indexed id);
event IssuerAuthorized(bytes32 indexed issuerId, address admin, bytes32 metadataHash, bytes32 reasonHash);
event IssuerSuspended(bytes32 indexed issuerId, uint64 at, bytes32 reasonHash);
event IssuerReinstated(bytes32 indexed issuerId, uint64 at, bytes32 reasonHash);
event IssuerRevoked(bytes32 indexed issuerId, uint64 effectiveFrom, bytes32 reasonHash);
event IssuerAdminRotated(bytes32 indexed issuerId, address oldAdmin, address newAdmin, bytes32 reasonHash);
event ScopeAdded(bytes32 indexed issuerId, bytes32 indexed schemaId, uint64 at);
event ScopeRemoved(bytes32 indexed issuerId, bytes32 indexed schemaId, uint64 at);
event KeyAdded(bytes32 indexed issuerId, bytes32 indexed keyId, uint8 alg, uint64 validFrom);
event KeyRetired(bytes32 indexed issuerId, bytes32 indexed keyId, uint64 validUntil);
event KeyCompromised(bytes32 indexed issuerId, bytes32 indexed keyId, uint64 compromisedAt, bytes32 reasonHash);
event BatchAnchored(uint256 indexed batchId, bytes32 indexed issuerId, bytes32 root, bytes32 keyId, uint64 timestamp);
event StatusListPublished(bytes32 indexed listId, bytes32 indexed issuerId, uint64 version, bytes32 hash, string uri);
```

## 5. Access-control matrix

| Function | Council (threshold) | Issuer Admin | Relayer | Anyone |
|---|---|---|---|---|
| Approve/suspend/reinstate/revoke issuer | ✔ | | | |
| Add/remove scope | ✔ | | | |
| Rotate issuer admin | ✔ | | | |
| Back-dated key compromise | ✔ | | | |
| Add/retire key | | ✔ (ACTIVE only) | | |
| Mark own key compromised (now) | | ✔ (any status except NONE) | | |
| Anchor batch | | ✔ (ACTIVE, key valid) | ✔ with issuer EIP-712 sig | |
| Publish status list | | ✔ (ACTIVE or SUSPENDED) | ✔ with issuer sig | |
| Read anything | | | | ✔ |

(Rec) A **suspended** issuer may still publish status updates, because revoking bad credentials during an inquiry must stay possible. A **revoked** issuer may also publish status (to revoke more) but not anchor.

## 6. Invariants (to encode as Foundry invariant tests)

1. `issuer.status == NONE` ⇒ no keys, no scopes, no batches.
2. `anchorBatch` succeeds ⇒ issuer ACTIVE at block time and declared key valid, not compromised.
3. `compromisedAt`, once non-zero, can only decrease (back-dating), never be cleared or increased.
4. `revokedEffectiveFrom`, once non-zero, never cleared; status stays REVOKED.
5. Batch IDs strictly increase; a batch is never modified.
6. Status list `version` strictly increases per list.
7. No proposal executes twice; no proposal executes without ≥ threshold distinct approvals.
8. `threshold ≥ 1` and `threshold ≤ councilSize`; `councilSize ≥ threshold` after removals (removal blocked otherwise).

## 7. Security considerations

| Risk | Mitigation |
|---|---|
| Access-control bugs | Custom modifiers + OpenZeppelin `EIP712`, `ECDSA`, `ReentrancyGuard` (defensive; no external calls with value) |
| Signature replay (relayed anchors) | EIP-712 domain with chainId + contract address; per-issuer nonce; `deadline` |
| Front-running | No economic value; registry ops idempotent by IDs. A front-run can't change outcomes |
| Timestamp manipulation | Block timestamp skew is seconds; compromise windows are hours/days. Documented as acceptable |
| Denial of service via unbounded loops | Bounded arrays (scope windows ≤ 8, keys ≤ 16 per issuer historical, council ≤ 15) |
| Governance capture | Threshold + timelock on membership + public events; never TrustSeal majority (policy) |
| Upgrade risk | None: non-upgradeable; migration event pattern |
| Storing personal data by mistake | Code review checklist item; no `string` fields except `metadataURI`/`uri` |
| Compiler/library bugs | Pin `solc` version; pin OpenZeppelin release; Slither + Aderyn static analysis |

## 8. Testing plan

- **Unit** (Foundry): every function, every revert path.
- **Fuzz**: random sequences of governance actions; key-window arithmetic.
- **Invariant**: §6 list.
- **Gas snapshot**: `forge snapshot` committed.
- **Static analysis**: Slither in CI, zero High/Medium unresolved.
- **Integration**: TS verifier library tests against Anvil-deployed contracts, covering every verification outcome in [04.4](../04-architecture/04-credential-lifecycle.md).

## 9. Deployment

- Foundry script deploys `TrustRegistry(council[], threshold)`, then `AnchorRegistry(trustRegistry)`, then `StatusRegistry(trustRegistry)`; writes addresses to `deployments/<chainId>.json`.
- Verify source on the block explorer (Amoy PolygonScan).
- Seed script: 3 Council addresses, schema IDs for `DegreeCredential`, `CertificationCredential`, `InternshipCredential`, `HackathonAwardCredential`.

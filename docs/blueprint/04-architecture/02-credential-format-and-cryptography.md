# 04.2 · Credential Format & Cryptography

## 1. Options evaluated

| Option | Standard status | Selective disclosure | Unlinkable | Implementation risk (TS, 10 days) | Interop | Verdict |
|---|---|---|---|---|---|---|
| **A. SD-JWT VC** (RFC 9901 core + IETF SD-JWT VC draft) | Core: RFC (Fact) [S4]. VC profile: draft (Fact, draft-15 per [S22]) | Yes (salted hashes) | **No** | Low: maintained OWF library [S22], plain JSON, no JSON-LD | OID4VCI/OID4VP, EU wallet ecosystem [S5] | **Chosen for MVP** |
| B. VCDM 2.0 + Data Integrity `eddsa-rdfc-2022` | Rec (Fact) [S1] | No | No | Medium: JSON-LD contexts, document loaders, RDF canonicalization | W3C/OB3 ecosystem | Roadmap export |
| C. VCDM 2.0 + `ecdsa-sd-2023` | Rec family (Assumption on exact inclusion) | Yes | No | Medium-high: JSON-LD + SD derivation | W3C/OB3 | Roadmap |
| D. VCDM 2.0 + `bbs-2023` | CR Draft, not Rec (Fact) [S3] | Yes | **Yes** | High: pairing crypto, low adoption (Fact: Snyk reported ~260 weekly npm downloads for `@digitalbazaar/bbs-2023-cryptosuite`, a low-adoption signal [S31]) | Emerging | Future |
| E. ZK credentials (Privado ID / Iden3) | Project-specific | Predicates | Yes | Very high: circuits, issuer node, wallet SDK [S15] | Privado ecosystem | Future research |
| F. Plain JWT VC / signed PDF | Mature | No | No | Very low | Low | Rejected: no minimisation |

**Decision (Rec):** Option A for the MVP; claim names and the `vct` type URIs map 1:1 to VC 2.0 / Open Badges 3.0 terms so an Option B/C exporter can be added without remodelling data.

**What we will *not* claim:** zero-knowledge, unlinkability, or OID4VP *conformance* (we are "OID4VP-inspired" until tested against conformance suites).

## 2. Credential structure (SD-JWT VC)

### 2.1 Issuer-signed JWT header

```json
{ "alg": "ES256", "typ": "dc+sd-jwt", "kid": "ts:issuer:0x9f3c...:key:2" }
```
(Assumption) The `typ` value follows the current SD-JWT VC draft. Pin the exact value to the library version at build time.

### 2.2 Payload (before hashing disclosable claims)

```json
{
  "iss": "https://trustseal.app/issuers/0x9f3c…",
  "ts_issuer_id": "0x9f3c…",
  "vct": "https://trustseal.app/types/DegreeCredential/v1",
  "ts_schema_id": "0x5a1e…",
  "iat": 1767225600,
  "nbf": 1767225600,
  "cnf": { "jwk": { "kty": "EC", "crv": "P-256", "x": "…", "y": "…" } },
  "status": { "status_list": { "idx": 4821, "uri": "https://trustseal.app/status/0x9f3c…/rev/1" } },
  "ts_suspension": { "idx": 4821, "uri": "https://trustseal.app/status/0x9f3c…/sus/1" },
  "achievement": {
    "type": "Degree",
    "name": "Bachelor of Technology",
    "field": "Computer Science and Engineering (AI & ML)"
  },
  "credentialSubject": {
    "name": "<SD>",
    "dateOfBirth": "<SD>",
    "enrollmentNumber": "<SD>",
    "cgpa": "<SD>",
    "graduationYear": "<SD>",
    "awardedOn": "<SD>"
  }
}
```

- `<SD>` marks selectively disclosable claims (encoded per RFC 9901 as `_sd` digests with per-claim salts).
- **Always disclosed:** issuer, type, achievement description, status pointers, holder binding. These are needed for the verifier to run checks and reveal nothing personal.
- `exp` is omitted when the template has no validity period (JWT claims shouldn't be `null`).
- `ts_schema_id` = `keccak256(vct)`, used for on-chain scope checks.
- (Rec) `iat` is **issuer-asserted** and is *not* trusted for time decisions. Anchor time is used instead (see §4).

### 2.3 Presentation envelope

TrustSeal transports a JSON envelope (Rec):

```json
{
  "format": "trustseal-presentation/v1",
  "sd_jwt": "<issuer-jwt>~<disclosure1>~<disclosure2>~<kb-jwt>",
  "anchor": {
    "chainId": 80002,
    "anchorRegistry": "0x…",
    "batchId": 1287,
    "leafSalt": "base64url(16 bytes)",
    "proof": ["0x…", "0x…"]
  }
}
```

KB-JWT payload (RFC 9901 key binding): `{ "iat", "aud": "<verifier request URI>", "nonce": "<request nonce>", "sd_hash": "<hash of SD-JWT + disclosures>" }`.

## 3. Cryptographic primitives

| Purpose | Primitive | Why |
|---|---|---|
| Credential & status-list signatures | ECDSA P-256 / SHA-256 (ES256) | WebCrypto-native for holder keys; AWS KMS-supported; widely interoperable |
| Holder binding | ECDSA P-256 key in WebCrypto, `extractable: false` | Browser can sign without exposing the key |
| Disclosure digests | SHA-256 with 128-bit random salts | RFC 9901 default |
| Merkle tree (anchors) | keccak256, sorted-pair hashing (OpenZeppelin `MerkleProof` compatible) | Cheap on-chain verification if ever needed |
| Merkle leaf | `keccak256(0x00 ‖ leafSalt ‖ sha256(issuerSignedJwt))` | Salt prevents confirmation attacks; 0x00 domain-separates leaves from nodes |
| Status-list hash | SHA-256 of the signed status-list JWT bytes | Binds exact published bytes |
| Evidence hash | SHA-256 of evidence file | Off-chain evidence integrity |
| EVM signatures | secp256k1 (wallet) | Chain native, separate from credential keys |
| Backup encryption | AES-256-GCM, key from PBKDF2-SHA-256 (≥ 600k iterations) | WebCrypto-native (Rec). Argon2 via WASM later |
| Server-side PII encryption | AES-256-GCM envelope encryption | Per-row data keys, master key in secret manager |

**Algorithm agility.** `alg` and the `kid` → registry lookup allow adding EdDSA or post-quantum keys later without changing the registry ABI (public key stored as bytes with an `alg` enum).

## 4. Time model (important)

| Time | Source | Trusted for |
|---|---|---|
| `iat` in credential | Issuer | Display only |
| **Anchor time** `T_a` | Block timestamp of the `BatchAnchored` event | "Issued no later than T_a" |
| Key `validFrom` / `validUntil` / `compromisedAt` | Registry events | Key validity window |
| Issuer `suspendedAt` / `revokedEffectiveFrom` | Registry events | Issuer standing |
| Verification time `T_v` | Verifier clock | Expiry, request expiry |

**Rule:** a credential's validity decisions compare **`T_a`**, not `iat`, against registry times. A thief with a stolen key can sign any `iat`, but cannot anchor into the past.

**Residual gap (stated honestly):** a thief who also controls the Issuer Admin wallet can anchor *new* batches before the compromise is reported. Mitigation: separate key custody, anchor rate monitoring, Council back-dated `compromisedAt` (see [07.1](../07-security-privacy/01-threat-model.md)).

## 5. Linkability (honest disclosure)

SD-JWT presentations reuse the same issuer signature and `cnf` key, so **two verifiers who compare notes can link presentations of the same credential**. Mitigations:
- MVP: none beyond minimisation; disclosed in the holder UI ("Verifiers who compare records could tell it's the same credential").
- Roadmap: issue N copies with different salts/holder keys and use each once (RFC 9901 guidance) [S4]; later BBS [S3].

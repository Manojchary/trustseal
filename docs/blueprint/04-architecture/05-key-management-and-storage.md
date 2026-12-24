# 04.5 · Key Management, Privacy & Secure Storage

## 1. Key inventory

| Key | Type | Owner | Where it lives (MVP) | Where it lives (Prod, Rec) | Rotation | If compromised |
|---|---|---|---|---|---|---|
| Issuer signing key | P-256 | Issuer (operated by TrustSeal signing service) | Encrypted at rest (AES-256-GCM), data key wrapped by master key from secret manager / env | AWS KMS asymmetric key per issuer (non-exportable) or issuer HSM (BYOK) | Yearly or on incident | `markKeyCompromised`; re-issue affected batches |
| Issuer Admin account | secp256k1 | Issuer IT admin | MetaMask (demo) | Hardware wallet or Safe multisig | On staff change | Council `ROTATE_ADMIN`; Council back-dates key compromise if needed |
| Council member accounts | secp256k1 | Council orgs | MetaMask ×3 (demo) | Hardware wallets | On membership change | Threshold protects against 1 compromise; remove via 2 remaining |
| Relayer account | secp256k1 | TrustSeal | Env secret, low balance | KMS-backed signer, rate-limited | Monthly | Can only submit issuer-signed payloads; rotate; no authority |
| Holder key | P-256 | Holder | WebCrypto non-extractable, IndexedDB | Secure Enclave / StrongBox (native app) | Per credential (roadmap) | Holder requests re-issuance; issuer revokes old credential |
| Platform master key | AES-256 | TrustSeal | Env/secret manager | KMS symmetric key | Yearly with re-wrap | Rotate, re-wrap data keys, incident disclosure |
| Session/JWT signing key | Ed25519 or HS256 | TrustSeal API | Env | KMS | 90 days | Invalidate sessions |

**Separation principle (Rec):** the credential signing key and the Issuer Admin account are different keys in different custody. An attacker needs both to produce a forged, anchored credential.

## 2. Signing service interface

```text
sign(issuerId, keyId, payloadBytes) -> signature      // only for SD-JWT and status lists
getPublicKey(issuerId, keyId) -> jwk
generateKey(issuerId) -> { keyId, publicJwk }          // private never returned
```

- Callable only from the issuance and status modules (in-process boundary in MVP; mTLS service in prod).
- Every call audited with payload hash.
- Rate limits per issuer (e.g., 1,000 signatures/min) to bound damage from API compromise.

## 3. Data classification & storage

| Data | Class | Store | Protection | Retention (Rec) |
|---|---|---|---|---|
| Credential claim values (issuer side) | Personal | Postgres `credential_records.claims_ciphertext` | Envelope-encrypted, per-row data key | 30 days after delivery, then purge (configurable) |
| Holder email | Personal | Postgres | Encrypted + HMAC index for lookup | Account lifetime |
| Holder credentials (wallet) | Personal | Browser IndexedDB; optional server backup | Backup = client-side encrypted ciphertext only | Holder-controlled |
| Presentation (disclosed claims) at verifier | Personal | Postgres `verification_results.disclosed_ciphertext` | Encrypted; deleted by TTL job | 24 h default; verifier can export before then |
| Verification result metadata | Low | Postgres | — | 1 year |
| Evidence files (issuer applications) | Organizational, may contain personal data of officials | Object storage, encrypted | Access: Council + issuer only | 5 years (policy) |
| Status lists | Public (no personal data; herd privacy) | Object storage, public URL | Signed by issuer | Indefinite |
| Registry data | Public | Chain + cache | — | Permanent |
| Audit log | Internal | Postgres append-only | Hash-chained (S) | 3 years |

## 4. Privacy mechanisms summary

1. **No PII on-chain**, no per-credential on-chain identifiers.
2. **Salted Merkle leaves**: anchor roots can't be used to confirm guesses.
3. **Selective disclosure** (SD-JWT) with minimum-by-default consent UI.
4. **Herd-privacy status lists**: issuers can't see which credential a verifier checks [S2].
5. **No issuer phone-home**: verification never contacts the issuer per credential.
6. **Verifier minimisation**: purpose required; claim values auto-deleted.
7. **Holder share history** gives the holder visibility.

## 5. Secure coding baseline (MVP)

- Zod validation on every request body; reject unknown fields.
- Parameterised queries via Prisma; no raw SQL with interpolation.
- CSRF: SameSite=Strict cookies + double-submit token for state-changing requests.
- CSP: `default-src 'self'`; no inline scripts except Next.js nonce'd.
- Rate limiting: OTP (5/15 min/email), presentation POST (10/min/request), verification (60/min/IP).
- Secrets only via environment/secret manager; `.env` git-ignored; gitleaks in CI.
- Dependencies: `npm audit` + Dependabot; lockfile committed.

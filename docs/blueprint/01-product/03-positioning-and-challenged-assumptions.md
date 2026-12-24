# 01.3 · Positioning & Challenged Assumptions

## 1. Value propositions

| Persona | Value proposition |
|---|---|
| Verifier | "Scan, and in under 3 seconds know: authentic, authorized issuer for this credential type at issuance time, not revoked, and only the facts you asked for." |
| Holder | "One wallet for all your credentials; share 'graduated: yes' without your marks; no crypto wallet needed." |
| Issuer | "Fewer verification calls; public proof you're legitimate; recover cleanly from key compromise." |
| Regulator / Council | "A public, tamper-evident log of every authorization decision." |

## 2. Differentiators (ranked by defensibility)

1. **Time-aware trust registry**: authorization, scopes, keys, compromise, suspension, reinstatement, all with effective times on a public ledger.
2. **Anchored issuance time**: batch Merkle anchors bound issuance time from above, which defeats back-dating with a stolen key.
3. **Zero per-credential on-chain footprint**: only batch roots and status-list hashes.
4. **Standards-aligned**: SD-JWT (RFC 9901), VC 2.0/OB 3.0 vocabulary, OID4VP-inspired flows.
5. **No-wallet UX** for holders and verifiers.

## 3. Weak ideas we challenged (and what we changed)

The brief asked us to push back where needed. Here is where we did.

### C1. "Blockchain verifies credentials."
**Challenge.** Signature verification doesn't need a blockchain. Blockcerts has anchored certificate hashes since 2016 [S14]. If the demo is "hash on chain → green tick", judges will call it a solved problem.
**Change.** (Rec) The chain carries what it's uniquely good at: a **public, ordered, multi-party-governed log** (registry events) and **trusted timestamps** (anchors). Signatures do the authenticity work.

### C2. "Store each credential's hash on-chain."
**Challenge.** Per-credential hashes leak issuance volume and timing per person, enable correlation when the same hash is checked repeatedly, and cost gas per credential. A low-entropy hash (e.g., of a roll number) could be brute-forced.
**Change.** (Rec) Only **batch Merkle roots** (with salted leaves) and **status-list hashes** go on-chain.

### C3. "Revocation on-chain per credential."
**Challenge.** Same privacy leak plus a public "this person's credential was revoked" signal.
**Change.** (Rec) Off-chain **status-list bitstrings** with herd privacy (Bitstring Status List design [S2]), with their **hash** anchored per version so the server can't serve a stale or forged list.

### C4. "Decentralized trust."
**Challenge.** If TrustSeal's team holds the only admin key, the registry is centralized with extra steps. A judge will ask "who decides who's a university?"
**Change.** (Rec) Be explicit: governance is by an **M-of-N Council** (2-of-3 in the demo, representing e.g. a regulator, an industry body and an academic consortium). Every action is public. TrustSeal operates software, not authority. Real-world Council membership is an open question (Q4) that we name rather than hide.

### C5. "Zero-knowledge proofs and BBS+ for privacy."
**Challenge.** (Fact) BBS cryptosuites are still a W3C Candidate Recommendation draft as of Sep 2026 [S3]. A 10-day team can't safely integrate pairing-based crypto, circuits or trusted setups and explain them under questioning.
**Change.** (Rec) MVP = SD-JWT selective disclosure (RFC 9901 [S4]), which is **honestly described as linkable**. BBS/ZK are in the roadmap with named candidate libraries [S23][S15], clearly marked "not implemented".

### C6. "Compete with DigiLocker for degrees."
**Challenge.** NAD has legal standing and government distribution [S7]. Competing head-on is unwinnable and unnecessary.
**Change.** (Rec) Primary wedge = **non-NAD credentials** (certifications, skill programmes, internships, hackathon awards) plus **issuer-legitimacy checks for any credential**. Degrees appear in the demo as an illustrative type.

### C7. "Every user connects MetaMask."
**Challenge.** Kills adoption with HR teams and students; adds phishing surface.
**Change.** (Rec) Only Issuer Admins and Council members sign transactions. Holders use passkey/email-OTP login and a browser-held key. Verifiers verify with read-only RPC.

### C8. "Universities will run their own nodes / hold their own keys perfectly."
**Challenge.** Unrealistic for most Indian institutions.
**Change.** (Rec) Managed signing (KMS-style) as the default, bring-your-own-key as advanced. Key compromise is a designed-for scenario, not an edge case.

### C9. "Upgradeable smart contracts for flexibility."
**Challenge.** Proxies add admin-key risk and audit complexity; a registry whose rules can silently change undermines the trust story.
**Change.** (Rec) Non-upgradeable contracts; versioned redeploy with a public migration event if needed.

## 4. Elevator pitch (30 seconds)

> "India busts fake-degree rackets with a hundred thousand forged certificates, and the UGC lists dozens of fake universities. A digital signature only tells you *who* signed, and a fake university can sign too. TrustSeal adds a public, council-governed registry that answers: was this issuer authorized for this credential type, at the moment it issued, with this key? Students share only what's needed; nothing personal touches the blockchain; and if a university's key leaks, everything issued before the leak stays valid."

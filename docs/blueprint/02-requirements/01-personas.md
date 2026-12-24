# 02.1 · Personas

Personas are composites (Assumption), built from the research in 01-product. Validate with the interviews in [01.1 §6](../01-product/01-problem-and-market-research.md#6-validation-plan-do-in-parallel-with-building-23-days).

## Issuer side

### P1 · Dr. Kavitha Rao, Controller of Examinations (autonomous engineering college, Telangana)
- **Goals:** issue tamper-proof certificates; cut verification calls; protect the college's name.
- **Frustrations:** registrar staff answer verification emails by hand; forged certificates with the college's seal surface during placement drives.
- **Tech comfort:** medium. Uses ERP and DigiLocker upload portals; has never used a crypto wallet.
- **Needs from TrustSeal:** CSV/ template issuance, a clear "your status: Active" badge, an IT person to handle keys.

### P2 · Arjun Mehta, Programme Manager (skills certification provider)
- **Goals:** make the certificates employers trust; differentiate from fly-by-night providers.
- **Frustrations:** not on NAD; employers ignore PDF certificates.
- **Needs:** fast onboarding, scoped authorization ("CertificationCredential" only), public listing.

### P3 · Issuer IT Admin (shared role)
- **Goals:** key rotation without downtime; know what to do if a key leaks.
- **Needs:** a key-management screen, an incident runbook, wallet-based admin actions.

## Holder side

### P4 · Sneha, final-year B.Tech student
- **Goals:** apply to 30 companies without re-uploading marksheets; share "graduated + CGPA" for one, only "graduated" for another.
- **Frustrations:** BGV forms asking for everything; fear of data misuse.
- **Tech comfort:** high on mobile, zero crypto. Won't install MetaMask.
- **Needs:** mobile-friendly web wallet, one-tap consent screen showing exactly what's shared.

### P5 · Rahul, mid-career professional (5 years' experience)
- **Goals:** keep certifications from 4 providers in one place; prove a certification is current.
- **Needs:** expiry awareness, renewal prompts, export/backup.

## Verifier side

### P6 · Priya, Talent Acquisition lead (startup, 200 staff)
- **Goals:** verify a candidate in minutes during the offer stage.
- **Frustrations:** BGV agency turnaround; can't judge unfamiliar institutions.
- **Needs:** one result screen in plain language (Valid / Valid with warnings / Invalid), with "why" expandable; no wallet; minimal data retention.

### P7 · BGV analyst (agency)
- **Goals:** high-volume checks with audit evidence.
- **Needs:** verification receipts (PDF/JSON), API access (roadmap), bulk verification (roadmap).

## Governance side

### P8 · Council member (represents a regulator / industry body / academic consortium)
- **Goals:** approve legitimate issuers; act fast on fraud; leave a defensible public record.
- **Needs:** application review queue with evidence, M-of-N approval, reason capture, public timeline.

### P9 · Public auditor / journalist / curious citizen
- **Goals:** check whether an institution is authorized and what changed when.
- **Needs:** public explorer, no login, links to on-chain transactions.

## Anti-personas (not designed for in MVP)
- Anonymous self-issuers wanting "verified" badges with no review.
- Users seeking to hide that a credential was revoked from a verifier who asked for status.

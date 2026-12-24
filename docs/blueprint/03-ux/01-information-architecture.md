# 03.1 · Information Architecture & Navigation

One Next.js app, five surfaces. A user with several roles gets a role switcher in the top bar.

## 1. Sitemap

```mermaid
flowchart TD
    ROOT[trustseal.app] --> LAND[Landing: Verify, Explore, Sign in]
    ROOT --> EXP[Explorer /explorer]
    ROOT --> VPUB[Public verify /verify]
    ROOT --> AUTH[Sign in /login]

    EXP --> EXL[Issuer list]
    EXL --> EXD[Issuer detail: status, scopes, keys, timeline]

    AUTH --> W[Wallet /wallet]
    W --> WH[Home: credential cards]
    WH --> WD[Credential detail]
    W --> WS[Scan or open request]
    WS --> WC[Consent and disclosure]
    W --> WHIST[Share history]
    W --> WSET[Settings: backup, devices, language]
    W --> WCLAIM[Claim invite /claim/token]

    AUTH --> I[Issuer console /issuer]
    I --> ID[Dashboard]
    I --> IT[Templates]
    I --> IISS[Issue: single or CSV]
    I --> IB[Batches and anchoring]
    I --> IC[Credentials: search, revoke, suspend]
    I --> IK[Keys]
    I --> IO[Organization: domain, members, application]

    AUTH --> V[Verifier portal /verifier]
    V --> VN[New request]
    VN --> VQ[Live QR waiting]
    VQ --> VR[Result]
    V --> VH[History]

    AUTH --> C[Council console /council]
    C --> CQ[Queue: applications, open proposals]
    CQ --> CA[Application review]
    C --> CI[Issuer actions: suspend, reinstate, revoke, scope, key]
    C --> CM[Council membership]
```

## 2. Navigation patterns

| Surface | Primary device | Nav pattern |
|---|---|---|
| Wallet | Mobile | Bottom tab bar: **Credentials · Scan · History · Settings** |
| Issuer console | Desktop | Left sidebar; status pill (ACTIVE/SUSPENDED) pinned at top |
| Verifier portal | Desktop + tablet | Top bar with big **New verification** CTA |
| Council console | Desktop | Left sidebar; queue count badge |
| Explorer | Any | Search-first page; breadcrumb on detail |

## 3. Role-aware home

After login, route to the most-used surface for the user's roles: holder-only → `/wallet`; issuer staff → `/issuer`; verifier → `/verifier`; council → `/council`. The role switcher is in the avatar menu.

## 4. URL design (shareable, meaningful)

- `/explorer/issuers/eit.ac.in` (domain slug, resolves to issuerId).
- `/r/{requestId}` short link for presentation requests (QR target).
- `/claim/{token}` for invites.
- Never put personal data or claim values in URLs.

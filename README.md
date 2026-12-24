# TrustSeal

**A signature tells you who signed a credential. TrustSeal also tells you whether they were allowed to issue it.**

Fake universities can produce perfectly signed degrees. TrustSeal keeps a public, on-chain registry of which organizations may issue which kinds of credential, and when. A multi-party Council governs it. Students hold credentials in their own browser wallet and share only the details they choose. Employers get a result backed by nine separate checks.

Built for the Elan & nVision 2027 Blockchain Hackathon, IIT Hyderabad.

## Run it

You need [Node.js](https://nodejs.org) 22 or newer. Nothing else: no Docker, PostgreSQL or MetaMask.

```bash
npm ci
npm run dev
```

Open **http://localhost:3000**. The first start takes a few seconds longer because it launches a local blockchain, deploys the contracts and sets up demo organizations. Use the **"Demo: act as"** menu at the top to switch between people.

| Command | What it does |
|---|---|
| `npm run dev` | Local chain, API and web app together. Data is kept between runs. |
| `npm run reset` | Clears the local demo data (stop the app first). |
| `npm start` | The same, with an optimized web build. |
| `npm test` | Verification, Merkle, CSV, mail and activity-log tests. |
| `npm run contracts:test` | Solidity unit, fuzz and invariant tests. Downloads the Solidity compiler the first time. |
| `npm run e2e` | Full flows in a real browser, on separate throwaway data. Stop `npm run dev` first, and run `npx playwright install chromium` once (Windows uses its own Edge). |
| `npm run audit:verify` | Recomputes the activity log and reports any change. In demo mode, stop the app first. |

If port 3000, 4000 or 8545 is busy, the start command says which one.

If an install is interrupted or fails, delete `node_modules` before trying again. Avoid cloud-synced folders such as OneDrive if you can: syncing can lock files during the install.

## Try the demo

1. **Dr. Kavitha Rao** (issuer): fill in the form with `sneha@student.example` and create an invite. Copy the claim link.
2. **Sneha Reddy** (student): open the link and add it to the wallet.
3. **Kavitha**: Credentials tab, then *Publish batch*. Sneha's card changes to *Ready*.
4. **Priya, Acme HR** (employer): create a request and copy its link.
5. **Sneha**: open the link, see exactly what's asked, and share. Priya's screen updates with the result. In a single tab, switch back to Priya and the result opens.
6. **Two Council members**: suspend the institute, or record a key compromise. Check again and compare.
7. **Sneha**: turn on Backup in the wallet's Security tab, share by link, or stop a link. **Priya**: *Get a receipt* from a result.
8. **Attack lab**: a fake university, a forged signature, an out-of-scope issuer, an edited CGPA, a replay, an unrecorded credential and a hidden revocation. All fail, each for its own reason.

Switching people in one browser is fine. For a side-by-side demo, use a second browser profile.

## How it works

```
 Council (2 of 3) ──▶ TrustRegistry ◀── who may issue what, and when; signing keys
 Issuer admin ──────▶ AnchorRegistry ◀── one Merkle root per batch of credentials
                └───▶ StatusRegistry ◀── fingerprint of each revocation/suspension list
                              ▲
 Student wallet ──▶ Verifier ─┘  nine checks, in the API and again in the employer's browser
```

| Part | Where | Built with |
|---|---|---|
| Contracts | `contracts/` | Solidity 0.8.30, Foundry |
| Verification library | `packages/core/` | SD-JWT VC, ES256, viem. Runs in Node and in the browser. |
| API | `apps/api/` | Fastify, PostgreSQL (built-in PGlite by default) |
| Web app | `apps/web/` | Next.js, Tailwind |

**The nine checks:** data intact, issuer signature, holder binding, on-chain anchor, issuer standing, scope, signing-key window, revocation/suspension status, and validity/request match. Issuer standing, scope and key checks use the time the batch was recorded on-chain, not the date the issuer wrote. If the network can't be reached, the result is "Couldn't complete the check", never a pass.

**On-chain:** issuer identities, scopes, public keys, Merkle roots and list fingerprints. **Never on-chain:** names, marks, emails or per-person identifiers. The API erases credential values when the holder claims them, and deletes what an employer received after 24 hours.

Design documents are in [`docs/blueprint`](docs/blueprint/README.md). Where the build differs, see [`docs/build-notes.md`](docs/build-notes.md).

## Send real emails

Out of the box, sign-in codes and claim links appear on screen. To send them by email, on your own computer or online:

1. Run `npm run setup`. It creates a private `.env` file.
2. In `.env`, fill in `SMTP_URL` and `MAIL_FROM`. The file shows the format for Gmail and other providers.
3. Run `npm run mail:test -- you@your-address` and check that the message arrives.
4. Restart the app.

Invites are queued and tried again if the mail server is busy. The issuer sees "Email failed" when an address is refused. The demo people's `.example` addresses can't receive mail, so theirs always stay on screen.

## Put it online

There are two ways: the demo, which needs no blockchain funds, and live mode on a public testnet. Both are in **[docs/deploy.md](docs/deploy.md)**.

## Honest limits

- The contracts haven't been professionally audited. Use testnets only.
- Live mode was tested with PostgreSQL 16, a test mail server, HTTPS and a separate test chain, but not yet on Polygon Amoy or with a real mail provider.
- Selective disclosure isn't zero-knowledge. Two employers who compare notes can tell they saw the same credential.
- Issuer signing keys are encrypted on the server. A production service should use an HSM.
- A credential is locked to one browser. An encrypted backup shows it on a new device, but the issuer has to approve a new one before it can be shared from there.
- The Council proves that several parties agreed, not that they were right.
- The demo organizations are fictional, and the demo wallets use publicly known test keys that work only on the local chain.

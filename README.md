# TrustSeal

**A signature tells you who signed a credential. TrustSeal also tells you whether they were allowed to issue it.**

Fake universities can produce perfectly signed degrees. TrustSeal keeps a public, on-chain registry of which organizations may issue which kinds of credential, and when. A multi-party Council governs it. Students hold credentials in their own browser wallet and share only the details they choose. Employers get a result backed by nine separate checks.

Built for the Elan & nVision 2027 Blockchain Hackathon, IIT Hyderabad.

## Run it

You need [Node.js](https://nodejs.org) 22 or newer. Nothing else: no Docker, PostgreSQL or MetaMask.

```bash
npm install
npm run dev
```

Open **http://localhost:3000**. The first start takes a few seconds longer because it launches a local blockchain, deploys the contracts and sets up demo organizations. Use the **"Demo: act as"** menu at the top to switch between people.

| Command | What it does |
|---|---|
| `npm run dev` | Local chain, API and web app together. Data is kept between runs. |
| `npm run reset` | Clears the local demo data (stop the app first). |
| `npm start` | The same, with an optimized web build. |
| `npm test` | Verification, Merkle, CSV and validation tests. |
| `npm run contracts:test` | Solidity unit, fuzz and invariant tests. Downloads the Solidity compiler the first time. |
| `npm run e2e` | Full flows in a real browser, on separate throwaway data. Stop `npm run dev` first, and run `npx playwright install chromium` once. |

If port 3000, 4000 or 8545 is busy, the start command says which one.

If an install is interrupted or fails, delete `node_modules` before trying again. Avoid cloud-synced folders such as OneDrive if you can: syncing can lock files during the install.

## Try the demo

1. **Dr. Kavitha Rao** (issuer): fill in the form with `sneha@student.example` and create an invite. Copy the claim link.
2. **Sneha Reddy** (student): open the link and add it to the wallet.
3. **Kavitha**: Credentials tab, then *Publish batch*. Sneha's card changes to *Ready*.
4. **Priya, Acme HR** (employer): create a request and copy its link.
5. **Sneha**: open the link, see exactly what's asked, and share. Priya's screen updates with the result.
6. **Two Council members**: suspend the institute, or record a key compromise. Check again and compare.
7. **Attack lab**: a fake university, a forged signature, an out-of-scope issuer, an edited CGPA, a replay, an unrecorded credential and a hidden revocation. All fail, each for its own reason.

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

## Use a public testnet (optional)

The contracts work on any EVM chain. For Polygon Amoy:

1. Copy `.env.example` to `.env`. Set `RPC_URL`, `CHAIN_ID=80002`, `MASTER_KEY`, `DEPLOYER_PRIVATE_KEY` (a funded **testnet-only** key), `COUNCIL_ADDRESSES` (three wallets) and `SMTP_URL`.
2. Run `npm run deploy`, then `npm start`.

Outside the local chain, demo people and the attack lab are switched off, and Council members and issuers sign with a browser wallet such as MetaMask. Set `PUBLIC_URL` to an HTTPS address before issuing. Phones also need HTTPS to use the wallet.

This mode has not been run against Amoy yet.

## Honest limits

- The contracts haven't been professionally audited. Use testnets only.
- Selective disclosure isn't zero-knowledge. Two employers who compare notes can tell they saw the same credential.
- Issuer signing keys are encrypted on the server. A production service should use an HSM.
- A credential is locked to one browser. If the device is lost, the issuer has to issue it again.
- The Council proves that several parties agreed, not that they were right.
- The demo organizations are fictional, and the demo wallets use publicly known test keys that work only on the local chain.

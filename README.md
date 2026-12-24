# TrustSeal

**A signature tells you who signed a certificate. TrustSeal also tells you whether they were allowed to issue it.**

TrustSeal helps employers check degrees, internship letters and other certificates in seconds. It catches forged and edited certificates, and also the harder case: a fake university that signs its own certificates perfectly.

Built for the Elan & nVision 2027 Blockchain Hackathon, IIT Hyderabad.

> **Status:** a working prototype. The demo runs on your computer with its own private test blockchain. All organizations and people in it are fictional.

**Contents:** [The problem](#the-problem) · [Use cases](#real-world-use-cases) · [How it works](#how-it-works) · [Run it](#run-it) · [Test it yourself](#test-it-yourself) · [Architecture](#architecture) · [Limits](#honest-limits)

## The problem

Certificates are easy to fake and slow to check. Digital signatures help, but they answer only one question: *who signed this?* A fake university can create a key and sign a flawless degree.

This is a real problem in India. In December 2025, police in Kerala broke up a racket and seized about [100,000 fake certificates](https://www.arabtimesonline.com/news/massive-india-wide-fake-degree-scam-cracked-over-100000-certificates-seized). The UGC, which regulates universities, [listed 32 fake universities](https://news.careers360.com/ugc-lists-32-fake-universities-operation-in-india-asks-students-parents-check-before-admission-delhi-up-andhra-karnataka-kerala-sc) in 2026.

TrustSeal adds the missing question: ***was that signer authorized to issue this kind of certificate, at the time they issued it?***

## Real-world use cases

These are situations TrustSeal is designed for. It has no customers or live deployments yet.

| Situation | Today | With TrustSeal |
|---|---|---|
| **An employer checks a new hire's degree** | HR emails the college and waits, or trusts a PDF. | HR sends a link or shows a QR code. The candidate shares it, and nine checks run in seconds. |
| **A fake university issues degrees** | Its certificates and signatures look perfect. | The check fails, because the Council never authorized that organization. |
| **A training academy hands out "degrees"** | A real company name makes it look genuine. | Each issuer is approved for specific types. An academy approved for certifications can't issue a degree. |
| **A student proves an internship** | A letter on company letterhead, which anyone can edit. | The company issues an internship certificate. Changing one character makes it invalid. |
| **A hackathon winner applies for a job** | A photo of a certificate. | The organizer issues an award with the team, position and date, which a recruiter can check. |
| **A student wants to share less** | The full marksheet, with date of birth and roll number. | The student shares only what is asked, such as name and graduation year. The rest stays hidden. |
| **A college withdraws a certificate** | Old copies keep circulating. | The college revokes it, and every later check says it isn't valid. |
| **A college's signing key is stolen** | Every certificate it ever signed is in doubt. | Certificates recorded before the theft stay valid. Later ones fail. |

The demo has four certificate types: degree, certification, internship and hackathon award.

## How it works

### The people

| Person | What they do | Crypto wallet needed? |
|---|---|---|
| **Council** (for example a regulator, an industry body and universities) | Decides who may issue what. Two of its three members must agree. | Yes |
| **Issuer** (a college, company or event organizer) | Issues and revokes certificates | Yes, one admin |
| **Holder** (a student) | Keeps certificates in a wallet in their browser and chooses what to share | No |
| **Verifier** (an employer) | Asks for a certificate and gets the result | No |

### The journey of a certificate

```mermaid
flowchart LR
  A["Council<br/>approves the college"] --> B["College<br/>issues a certificate"]
  B --> C["Student<br/>claims it in a wallet"]
  C --> D["College<br/>publishes its fingerprint"]
  D --> E["Employer<br/>asks for proof"]
  E --> F["Student<br/>chooses what to share"]
  F --> G["Employer<br/>sees the result"]
```

### The nine checks

Every request runs all nine. The employer can also repeat them in their own browser, without trusting our server.

| # | Check | What it catches |
|---|---|---|
| 1 | Data is intact | An edited mark or name |
| 2 | Signed by a registered issuer | A fake university, or a forged signature |
| 3 | Shared by its owner | Someone else's certificate, or a copied one |
| 4 | Recorded when issued | A certificate the college never published |
| 5 | Issuer in good standing | A suspended or removed issuer |
| 6 | Issuer allowed to issue this type | An academy issuing degrees |
| 7 | Signing key was valid | A stolen or retired key |
| 8 | Not revoked or suspended | A withdrawn certificate, or an outdated status list |
| 9 | In date and complete | An expired certificate, or missing details |

If the blockchain can't be reached, the result is "Couldn't complete the check". It never passes by default.

### Why a blockchain?

The list of authorized issuers must not belong to one company or sit in a database someone can quietly edit. On the blockchain, every approval, suspension and key change is public, dated and permanent, and no single Council member can make one alone.

**Stored on the blockchain:** issuer identities, what each may issue, public keys, and fingerprints of certificate batches and status lists.
**Never stored there:** names, marks, emails or anything about a person.

## Run it

Choose **one** way. Both open the same demo at **http://localhost:3000**. You don't need MetaMask or any crypto funds.

First, download this repository (**Code > Download ZIP**, then extract it) or clone it. Open a terminal in the folder that contains `package.json`.

### Option A: Docker

You need [Docker Desktop](https://www.docker.com/products/docker-desktop/), running, with about 1 GB of free memory.

| To | Do this |
|---|---|
| **Start** | `docker compose up --build` |
| **Stop** | Press **Ctrl+C** in that terminal |
| **Start again** | `docker compose up` (your demo data is kept) |
| **Start over** | `docker compose down -v` deletes the demo data. Then start again. |

The first start downloads and builds everything, so it can take several minutes.

### Option B: Node.js

You need [Node.js](https://nodejs.org) 22 or newer.

| To | Do this |
|---|---|
| **Install** (once) | `npm ci` |
| **Start** | `npm run dev` |
| **Stop** | Press **Ctrl+C** in that terminal |
| **Start again** | `npm run dev` (your demo data is kept) |
| **Start over** | Stop it, then `npm run reset` deletes the demo data. Then start again. |

**You're ready when** the terminal says `TrustSeal is running: http://localhost:3000`.

<details>
<summary><b>If something goes wrong</b></summary>

- **"Port ... is already in use":** another copy of TrustSeal, or another program, is running. Close it and try again. Option A uses port 3000. Option B uses 3000, 4000 and 8545.
- **"Cannot connect to the Docker daemon":** open Docker Desktop and wait until it says the engine is running.
- **`npm ci` stopped halfway:** delete the `node_modules` folder and run it again. Cloud-synced folders such as OneDrive can cause this by locking files.

</details>

## Test it yourself

Everything works in one browser tab. Use the **Demo: act as** menu at the top of the page to become a different person.

### Test 1: a genuine certificate

1. Choose **Dr. Kavitha Rao · Example Institute of Technology**. You're now the college.
2. Fill in the form:

   | Field | Value |
   |---|---|
   | Holder's email | `sneha@student.example` |
   | Your reference | `EIT-2026-001` |
   | Full name | `Sneha Reddy` |
   | Enrolment number | `EIT22CS041` |
   | CGPA (optional) | `8.7` |
   | Graduation year | `2026` |

3. Click **Create invite**, then click **Claim link** on the right.
4. Choose **Sneha Reddy · Student** in the menu, then click **Add to my wallet**.

   **Expected:** the certificate appears as *Pending confirmation*.
5. Choose **Dr. Kavitha Rao** again. Open the **Credentials** tab and click **Publish batch**.

   **Expected:** "Published 1 credential."
6. Choose **Priya, Acme HR · Employer**. In **Purpose**, type `Background check for Software Engineer role` and click **Create request**.
7. Click **Request link**, then choose **Sneha Reddy** in the menu.

   **Expected:** Sneha sees what Priya asked for, and that her enrolment number and CGPA stay hidden.
8. Click **Share 2 details**, then choose **Priya, Acme HR** again.

   **Expected:** ✅ **Verified**, with **9 of 9 checks passed**.

### Test 2: a revoked certificate

Do this after Test 1.

1. Choose **Dr. Kavitha Rao** and open the **Credentials** tab.
2. In the row for `EIT-2026-001`, click **Revoke**, then **Revoke credential**.
3. Click **Publish status changes**.

   **Expected:** "Status changes are live."
4. Repeat steps 6 to 8 of Test 1.

   If Sneha has several certificates, first pick the one marked *(Revoked)* under **Which one?**

   **Expected:** ❌ **Not valid**. The check *Not revoked or suspended* fails.

### Test 3: the attack lab

Click **Attack lab** at the top, then click **Try it** beside each scenario.

| Scenario | Expected | The check that catches it |
|---|---|---|
| A genuine credential | ✅ Verified | None, all nine pass |
| A fake university signs a degree | ❌ Not valid | Signed by a registered issuer |
| A real issuer oversteps | ❌ Not valid | Issuer allowed to issue this type |
| Someone forges a real university | ❌ Not valid | Signed by a registered issuer |
| A student edits their CGPA | ❌ Not valid | Data is intact |
| A copied presentation | ❌ Not valid | Shared by its owner |
| A credential that was never recorded | ❌ Not valid | Recorded when issued |
| Hiding a revocation | ❌ Not valid | Not revoked or suspended |

### More to explore

- **Council:** as **Regulator (demo)**, open **Act on an issuer** and propose suspending the institute. Then approve it as **Industry Body (demo)**. One member can't do it alone.
- **Many at once:** as Kavitha, choose **Many, from a CSV** to issue up to 500 certificates.
- **Wallet:** as Sneha, open a certificate to share it by link, or open **Security** to turn on an encrypted backup.
- **Receipt:** as Priya, open a result and click **Get a receipt** to print or download it.
- **Public registry:** click **Issuers** to see who is authorized, for what, and every change so far.

## Architecture

```mermaid
flowchart TB
  subgraph Chain["Blockchain (Solidity)"]
    TR["TrustRegistry<br/>who may issue what, and when"]
    AR["AnchorRegistry<br/>one fingerprint per batch"]
    SR["StatusRegistry<br/>fingerprints of revocation lists"]
  end
  Web["Web app and student wallet<br/>(Next.js)"] --> API["API (Fastify)"]
  API --> DB[("PostgreSQL")]
  API --> Chain
  Web -- "repeats the checks itself" --> Chain
```

| Part | Folder | Built with |
|---|---|---|
| Smart contracts | `contracts/` | Solidity 0.8.30, Foundry |
| Verification library | `packages/core/` | TypeScript, SD-JWT VC, ES256, viem. Runs on the server and in the browser. |
| API | `apps/api/` | Fastify, PostgreSQL (or the built-in PGlite, so the demo needs no database) |
| Web app | `apps/web/` | Next.js, Tailwind CSS |

**Security and privacy**

- A student's private key is created in their browser and can't be copied out of it.
- Certificate details are encrypted on the server and erased once the student claims them.
- What an employer receives is deleted after 24 hours.
- An answer to an employer's request works for that request only, so nobody can reuse it.

The full design is in [`docs/blueprint`](docs/blueprint/README.md). [`docs/build-notes.md`](docs/build-notes.md) lists where the build differs from it.

## Automated tests

These need Node.js. Stop the app before running the browser tests.

| Command | What it checks |
|---|---|
| `npm test` | 63 tests of verification, mail and data handling |
| `npm run contracts:test` | 23 smart contract tests, including random inputs |
| `npm run e2e` | 21 tests in a real browser, including the three tests above, accessibility and phone sizes. Run `npx playwright install chromium` once first. On Windows it uses Edge instead. |

## Send real emails

Out of the box, sign-in codes and claim links appear on screen. To send them by email:

1. Copy `.env.example` to a new file named `.env`.
2. In `.env`, fill in `SMTP_URL` and `MAIL_FROM`. The file shows the format for Gmail and other providers.
3. Restart the app.
4. In a second terminal in the same folder, send yourself a test message:
   - **Docker:** `docker compose exec trustseal npm run mail:test -- you@your-address`
   - **Node.js:** `npm run mail:test -- you@your-address`

The demo people's `.example` addresses can't receive mail, so theirs always stay on screen. Never upload `.env` to GitHub. Git already ignores it.

## Put it online

[`docs/deploy.md`](docs/deploy.md) has the steps for two ways: the demo, which needs no blockchain funds, and live mode on the Polygon Amoy testnet.

## Honest limits

**What has been tested**

- All automated tests pass on Linux. An earlier build also passed them on Windows.
- Live mode, without the demo people, worked with PostgreSQL 16, a test mail server, HTTPS and a separate test blockchain.

**What hasn't**

- TrustSeal hasn't run on Polygon Amoy or on a public hosting site, or sent mail through a real provider.
- The contracts haven't been professionally audited, so use test networks only.

**By design**

- The Council proves that several parties agreed, not that they were right.
- Two employers who compare notes can tell they saw the same certificate. Hiding that needs zero-knowledge proofs, which aren't built.
- Issuers' signing keys are encrypted on the server. A production service should keep them in dedicated hardware (an HSM).
- A certificate is locked to one browser. A backup shows it on a new device, but the college must approve a new copy before it can be shared from there.
- Issuers must join. TrustSeal can't check a paper certificate from a college that isn't in the registry.
- The interface is in English only.

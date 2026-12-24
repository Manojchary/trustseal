# TrustSeal

**A signature tells you who signed a certificate. TrustSeal also tells you whether they were allowed to issue it.**

TrustSeal helps employers check degrees, internship letters and other certificates in seconds. It catches forged and edited certificates, and also the harder case: a fake university that signs its own certificates perfectly.

Built for the Elan & nVision 2027 Blockchain Hackathon, IIT Hyderabad.

> **Status:** a working prototype. The demo runs on your computer with its own private test blockchain. All organizations and people in it are fictional.

## Watch the demo

[![Play the TrustSeal demo video](docs/demo-video.png)](https://drive.google.com/file/d/1vg0n3j_VhbpPAifQtWd0D4EZWs-7F7Uk/view?usp=sharing)

**[Watch the video](https://drive.google.com/file/d/1vg0n3j_VhbpPAifQtWd0D4EZWs-7F7Uk/view?usp=sharing)** (3 min 20 s, with captions). It shows a certificate being issued, shared, checked and revoked, and what happens to forged ones.

**Contents:** [Demo video](#watch-the-demo) · [The problem](#the-problem) · [Use cases](#real-world-use-cases) · [How it works](#how-it-works) · [Run it](#run-it) · [Test it yourself](#test-it-yourself) · [Architecture](#architecture) · [Limits](#honest-limits)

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

This takes you from nothing to a running demo. It works on Windows, macOS and Linux. You **don't** need MetaMask, crypto funds, a database, an account or any settings.

### Step 1: install one tool

Choose **one**. Both run the same demo.

| | Choose it if | Install | Check it in a new terminal |
|---|---|---|---|
| **A. Node.js** | You want the quicker setup | The **LTS** version from [nodejs.org](https://nodejs.org) (22 or newer) | `node --version` shows `v22` or higher |
| **B. Docker** | You already use Docker | [Docker Desktop](https://www.docker.com/products/docker-desktop/). Open it and wait until it says **Engine running**. No Docker account is needed: skip the sign-in. | `docker ps` shows a line starting with `CONTAINER ID`, not an error |

You also need an internet connection for the first start, and about 1 GB of free memory. Allow 2 GB of free disk space for Node.js, or 5 GB for Docker.

### Step 2: get the code

[**Download the ZIP**](https://github.com/Manojchary/trustseal/archive/refs/heads/main.zip) and extract it. On Windows, right-click the file and choose **Extract All**. A short folder outside OneDrive works best, such as `C:\trustseal`.

If you use Git, you can run this instead: `git clone https://github.com/Manojchary/trustseal.git`

### Step 3: open a terminal in the project folder

Open the extracted folder until you see `package.json` and `README.md`. Windows often puts one `trustseal-main` folder inside another.

- **Windows:** click the address bar at the top of that File Explorer window, type `cmd` and press **Enter**.
- **macOS and Linux:** open Terminal, type `cd ` with a space, drag the folder into the window and press **Enter**.

### Step 4: start it

**A. Node.js:** run these two commands, one after the other. The first is needed only once.

```
npm ci
npm run dev
```

**B. Docker:** Docker Desktop must be open and say **Engine running**, every time you start TrustSeal. Then run this. The first time, it downloads and builds everything, which can take 5 to 10 minutes.

```
docker compose up --build
```

### Step 5: check that it worked

1. Wait until the terminal shows this, and keep that window open:

   ```
   TrustSeal is running: http://localhost:3000
   Demo mode, on a local test chain. Press Ctrl+C to stop.
   ```

2. Open **http://localhost:3000** in Chrome, Edge or Firefox. Type `localhost`, not `127.0.0.1`. With Node.js, each page takes a few seconds the first time.
3. Click **Attack lab** at the top, then **Try it** beside **A genuine credential**.

   **Expected:** ✅ **Verified**, with **9 of 9 checks passed**.

The contracts, API, database and web app are now all working together. Go on to [Test it yourself](#test-it-yourself).

### Stop, restart and reset

| To | A. Node.js | B. Docker |
|---|---|---|
| **Stop** | Press **Ctrl+C** in the terminal. If Windows asks "Terminate batch job (Y/N)?", type `Y` and press **Enter**. | Press **Ctrl+C** in the terminal |
| **Start again** (your demo data is kept) | `npm run dev` | `docker compose up` |
| **Start over** (this deletes the demo data) | Stop it, run `npm run reset`, then start again | Stop it, run `docker compose down -v`, then start again |

### If something goes wrong

| What you see | What to do |
|---|---|
| `'npm' is not recognized` or `command not found` | Install Node.js, then open a **new** terminal. |
| `npm.ps1 cannot be loaded because running scripts is disabled` | You're in PowerShell. Use Command Prompt, as in Step 3. |
| `can only install with an existing package-lock.json`, `Could not read package.json` or `no configuration file provided` | The terminal is in the wrong folder. Repeat Step 3. |
| `The packages aren't installed yet` | Run `npm ci` first. |
| `Port ... is already in use` or `port is already allocated` | Another copy of TrustSeal, or another program, is using it. Close it and try again. Node.js uses ports 3000, 4000 and 8545. Docker uses 3000. |
| `failed to connect to the docker API`, `dockerDesktopLinuxEngine`, or `Cannot connect to the Docker daemon` | Docker is installed but not running. Open **Docker Desktop**, skip the sign-in, and wait until it says **Engine running**. When `docker ps` shows no error, run `docker compose up --build` again. |
| Docker Desktop never says **Engine running** | On Windows, run `wsl --update`, restart the computer and open Docker Desktop again. If it still doesn't start, use Node.js instead (option A). It doesn't need Docker. |
| `Local chain stopped (code 3221225781)` | Windows is missing a Microsoft component. Install the [Visual C++ runtime](https://aka.ms/vs/17/release/vc_redist.x64.exe), then try again. |
| `npm ci` fails or stops halfway | Delete the `node_modules` folder and run it again. If the project is in OneDrive, move it out first. |
| "Open TrustSeal at http://localhost:3000 and try again" | The address bar shows `127.0.0.1`. Use `localhost`. |
| "This link doesn't work here" | The browser tab is on a link from an earlier copy, or from before a reset. Click the **TrustSeal** logo and start from Test 1. |
| "This request has expired" | Requests last 10 minutes. Create a new one as Priya. |

## Test it yourself

These tests take about five minutes. Everything works in one browser tab. Use the **Demo: act as** menu at the top of the page to become a different person.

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
| `npm run e2e` | 22 tests in a real browser, including the three tests above, accessibility and phone sizes. Run `npx playwright install chromium` once first. On Windows it uses Edge instead. |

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

- All automated tests pass on Linux. An earlier build also passed them on Windows, and ran there with Docker. It has not been tried on a Mac.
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

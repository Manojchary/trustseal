# Put TrustSeal online

## A. The demo (no blockchain funds needed)

The whole demo runs in one container with its own private chain. Anyone with the link can act as any demo person, so use it only for showing the product.

**On Render's free plan**

1. Push this project to a GitHub repository.
2. In the Render dashboard choose **New > Blueprint** and pick the repository. `render.yaml` sets up the app and a free PostgreSQL database, and creates the encryption key.
3. Open the address Render gives you.

The free plan goes to sleep when nobody visits. The next visit takes a minute, and the demo starts afresh. The free database is deleted after 30 days. Open the link shortly before a presentation.

**On any server with Docker:** `docker compose up --build` serves it at http://localhost:3000. Put HTTPS in front and set `PUBLIC_URL` to share it. Without `DATABASE_URL` it needs about 1 GB of memory; with PostgreSQL, 512 MB is enough.

## B. Live mode on Polygon Amoy

Real sign-in by email, real wallets, and no demo people or attack lab.

**What you need first**

| Item | Setting |
|---|---|
| An Amoy RPC address, for example from Alchemy | `RPC_URL`, with `CHAIN_ID=80002` |
| A new testnet-only wallet with some test POL from a faucet | `DEPLOYER_PRIVATE_KEY` (used once) |
| Three wallets held by three different people | `COUNCIL_ADDRESSES` |
| A mail account that allows SMTP | `SMTP_URL`, `MAIL_FROM` |
| PostgreSQL 14 or newer | `DATABASE_URL` |
| An HTTPS address for the app | `PUBLIC_URL` |

Council members and issuer admins also need a little test POL, because they send their own transactions.

**Steps**

1. `npm ci`, then `npm run setup`, and fill in `.env`. Keep a safe copy of `MASTER_KEY`.
2. `npm run mail:test -- you@your-address`
3. `npm run deploy`. It checks the settings and balance first, then writes `deployments/80002.json`. That file holds only public addresses. Commit it, or put its contents in the `DEPLOYMENT` setting.
4. Delete `DEPLOYER_PRIVATE_KEY` from `.env`.
5. Start it in one of these ways:
   - Your own server: `docker compose -f compose.production.yaml up --build -d`. Add `POSTGRES_PASSWORD` to `.env` first (letters and digits), and put a web server with HTTPS in front of port 3000.
   - A hosting platform: build the `Dockerfile` and copy the settings from `.env` into the platform's own settings page.
   - Without Docker: `npm start`.
6. Open `/v1/health`. `chainReachable` and `mail.enabled` should both be `true`.

If a setting is missing or wrong, the app stops at startup and lists what to fix.

## Running it

- **Database changes** are applied automatically at startup, each once and in a transaction. The files are in `apps/api/migrations/`.
- **Back up** the PostgreSQL database and `MASTER_KEY` separately. One is no use without the other.
- **`PUBLIC_URL` must not change** once credentials exist, because each credential points to it for its status.
- **`PROXY_HOPS`** is the number of proxies in front of the app: 1 on most platforms, 2 with a CDN such as Cloudflare. If it's wrong, rate limits count the wrong address.
- **One copy at a time.** Rate limits are kept in memory, so run a single instance.
- **Health check:** `/v1/health`. It stays healthy during a blockchain outage, because a restart wouldn't help.

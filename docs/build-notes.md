# Build notes: where the code differs from the blueprint

| Blueprint | Built | Why |
|---|---|---|
| pnpm, Docker Compose | npm workspaces, one start command | Runs with only Node.js installed |
| Prisma on PostgreSQL | Plain SQL on PGlite, or PostgreSQL through `DATABASE_URL` | No database install |
| Separate indexer service | The API reads contract events and stores them in the database | One process less to run or fall behind |
| Relayer, EIP-712, OpenZeppelin | Council members and issuers send their own transactions; small hand-written contracts | Less trusted code |
| wagmi | viem | One wallet library instead of two |
| A compromised key invalidates status lists it signed | Lists stay trusted | Their fingerprint is written by the issuer's separate admin account. Otherwise reporting a leak would break every older credential. |
| Unanchored credentials get a warning | They are invalid | Without an on-chain time there is nothing to compare a suspension or key leak with |

## Left out

- Moving a credential's key between devices. A backup restores the view, and the issuer approves a new copy with one click, which revokes the old one
- Translations (the interface is English only; Hindi and Telugu need a native reviewer)
- A deployment on Polygon Amoy, and block-explorer links until then
- Appeals, issuer webhooks, a public API with keys, and native apps

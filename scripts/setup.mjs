// Creates .env with a fresh encryption key. It never overwrites a file you already have.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
if (existsSync(".env")) { console.log(".env already exists, so nothing was changed."); process.exit(0); }
writeFileSync(".env", readFileSync(".env.example", "utf8").replace(/^MASTER_KEY=$/m, `MASTER_KEY=${randomBytes(32).toString("base64")}`), { mode: 0o600 });
console.log("Created .env with a new MASTER_KEY. Fill in the other settings there.\nKeep a copy of MASTER_KEY somewhere safe: without it, stored keys and personal data can't be read.\nNever commit this file or paste it into a chat.");

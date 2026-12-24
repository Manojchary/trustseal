// Clears the local demo (chain, database, demo encryption key). Never touches a remote chain or DATABASE_URL.
import { rmSync } from "node:fs";
rmSync(".data", { recursive: true, force: true });
console.log("Local demo data cleared. Run `npm run dev` for a fresh start.");

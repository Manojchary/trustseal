// A clean copy of the app for the browser tests.
import { rmSync } from "node:fs";
import path from "node:path";
process.env.DATA_DIR = path.resolve(".data-e2e");
rmSync(process.env.DATA_DIR, { recursive: true, force: true });
await import("./dev.mjs");

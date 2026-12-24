// The local chain rewrites chain.json in place, so being stopped at the wrong moment can cut the file short.
// We keep a second copy that is known to be complete, and go back to it when needed.
import { copyFileSync, existsSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const read = (file) => { try { const text = readFileSync(file, "utf8"); return JSON.parse(text)?.block ? text : null; } catch { return null; } };
let seen = "";
/** Copy the chain's file if it is complete and has changed. A failure only means trying again next time. */
export function keepGoodCopy(dir) {
  try {
    const file = path.join(dir, "chain.json"), good = path.join(dir, "chain.good.json"), { mtimeMs, size } = statSync(file);
    if (seen === `${mtimeMs}:${size}`) return;
    const text = read(file);
    if (!text) return;
    writeFileSync(`${good}.tmp`, text);
    renameSync(`${good}.tmp`, good);
    seen = `${mtimeMs}:${size}`;
  } catch { /* being written, or briefly locked by a sync program */ }
}
/** Before starting: returns "ok", "restored" or, when no complete copy exists, "fresh". */
export function repairChain(dir) {
  const file = path.join(dir, "chain.json"), good = path.join(dir, "chain.good.json");
  if (!existsSync(file) || read(file)) return "ok";
  if (read(good)) { copyFileSync(good, file); return "restored"; }
  renameSync(file, path.join(dir, "chain.damaged.json"));
  return "fresh";
}

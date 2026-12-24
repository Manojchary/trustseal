import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, it } from "vitest";
import { keepGoodCopy, repairChain } from "../chain-state.mjs";

it("goes back to the last complete copy of the chain", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "trustseal-chain-")), file = path.join(dir, "chain.json"), full = JSON.stringify({ block: { number: "0x29" }, accounts: {} });
  try {
    expect(repairChain(dir)).toBe("ok"); // first start: nothing saved yet
    for (const broken of ["", full.slice(0, 20)]) {
      writeFileSync(file, full); keepGoodCopy(dir);
      writeFileSync(file, broken); keepGoodCopy(dir); // must not replace the good copy
      expect(repairChain(dir)).toBe("restored");
      expect(readFileSync(file, "utf8")).toBe(full);
    }
    rmSync(path.join(dir, "chain.good.json"));
    writeFileSync(file, "");
    expect(repairChain(dir)).toBe("fresh");
    expect(repairChain(dir)).toBe("ok");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

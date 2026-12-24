import { describe, expect, it } from "vitest";
import { keccak256, stringToBytes } from "viem";
import { parseCsv } from "../../../apps/api/src/csv";
import { buildTree, claimError, CREDENTIAL_TYPES, rootFrom } from "../src";

describe("Merkle batches", () => {
  it("proves every leaf for sizes 1 to 40, and nothing else", () => {
    for (let n = 1; n <= 40; n++) {
      const leaves = Array.from({ length: n }, (_, i) => keccak256(stringToBytes(`${n}-${i}`)));
      const { root, proofs } = buildTree(leaves);
      leaves.forEach((l, i) => expect(rootFrom(l, proofs[i])).toBe(root));
      expect(rootFrom(keccak256(stringToBytes("outsider")), proofs[0])).not.toBe(root);
    }
  });
});
describe("CSV", () => {
  it("handles quotes, commas, CRLF, blank lines and a BOM", () =>
    expect(parseCsv('\uFEFFa,b\r\n"x, y","say ""hi"""\r\n\r\n1,\n')).toEqual([["a", "b"], ["x, y", 'say "hi"'], ["1", ""]]));
});
describe("claim values", () => {
  const def = (k: string) => CREDENTIAL_TYPES[0].claims.find((c) => c.key === k)!;
  it.each([["cgpa", "8.7", true], ["cgpa", "high", false], ["cgpa", "", true], ["name", " ", false], ["dateOfBirth", "2005-03-14", true], ["dateOfBirth", "14/03/2005", false], ["dateOfBirth", "2005-13-40", false]])("%s = %j", (k, v, ok) => expect(claimError(def(k), v) === null).toBe(ok));
});

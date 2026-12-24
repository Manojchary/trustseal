import { concat, keccak256, type Hex } from "viem";
import { b64u, sha256, toHex } from "./util";

const pair = (a: Hex, b: Hex): Hex => keccak256(a.toLowerCase() < b.toLowerCase() ? concat([a, b]) : concat([b, a]));

/** keccak256(0x00 || salt || sha256(issuer-signed JWT)). The salt stops anyone confirming a guessed credential. */
export async function leafOf(issuerJwt: string, saltB64u: string): Promise<Hex> {
  return keccak256(concat(["0x00", toHex(b64u.decode(saltB64u)), toHex(await sha256(issuerJwt))]));
}
export function buildTree(leaves: Hex[]): { root: Hex; proofs: Hex[][] } {
  if (!leaves.length) throw new Error("No leaves");
  const proofs: Hex[][] = leaves.map(() => []);
  let level = leaves.map((hash, i) => ({ hash, members: [i] }));
  while (level.length > 1) {
    const next: typeof level = [];
    for (let i = 0; i < level.length; i += 2) {
      const [l, r] = [level[i], level[i + 1]];
      if (!r) { next.push(l); continue; }
      l.members.forEach((m) => proofs[m].push(r.hash));
      r.members.forEach((m) => proofs[m].push(l.hash));
      next.push({ hash: pair(l.hash, r.hash), members: [...l.members, ...r.members] });
    }
    level = next;
  }
  return { root: level[0].hash, proofs };
}
export const rootFrom = (leaf: Hex, proof: Hex[]): Hex => proof.reduce(pair, leaf);

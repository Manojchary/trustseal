import { unzlibSync, zlibSync } from "fflate";
import { encodeAbiParameters, keccak256, stringToBytes, type Hex } from "viem";
import { b64u, decodeJwt, nowSec, signJwt } from "./util";

/** W3C herd-privacy minimum: fetching a list never reveals which credential is being checked. */
export const LIST_SIZE = 131_072;
export type Purpose = "revocation" | "suspension";

export const slotOf = (purpose: Purpose, seq = 1): Hex => keccak256(stringToBytes(`${purpose}/${seq}`));
/** Same derivation as StatusRegistry.listIdOf. */
export const listIdOf = (issuerId: Hex, slot: Hex): Hex =>
  keccak256(encodeAbiParameters([{ type: "bytes32" }, { type: "bytes32" }], [issuerId, slot]));

export function makeBits(indexes: Iterable<number>): Uint8Array {
  const bits = new Uint8Array(LIST_SIZE / 8);
  for (const i of indexes) {
    if (i < 0 || i >= LIST_SIZE) throw new Error("Status index out of range");
    bits[i >> 3] |= 1 << (i & 7);
  }
  return bits;
}
/** IETF Token Status List form: 1 bit per entry, zlib-compressed, least significant bit first. */
export const signStatusList = (uri: string, version: number, bits: Uint8Array, kid: string, key: CryptoKey) =>
  signJwt(
    { alg: "ES256", typ: "statuslist+jwt", kid },
    { sub: uri, iat: nowSec(), ttl: 300, version, status_list: { bits: 1, lst: b64u.encode(zlibSync(bits, { level: 9 })) } },
    key,
  );
export function readStatusBit(jwt: string, idx: number): boolean {
  const { payload } = decodeJwt(jwt);
  if (payload.status_list?.bits !== 1) throw new Error("Unsupported status list");
  const bits = unzlibSync(b64u.decode(payload.status_list.lst), { out: new Uint8Array(LIST_SIZE / 8) });
  if (!Number.isInteger(idx) || idx < 0 || idx >= LIST_SIZE) throw new Error("Status index out of range");
  return ((bits[idx >> 3] >> (idx & 7)) & 1) === 1;
}

import { SdJwtInstance } from "@sd-jwt/core";
import type { Hex } from "viem";
import type { Jwk } from "./util";
import { b64u, nowSec, randomBytes, sha256, signer } from "./util";
import { typeByVct } from "./types";

export type StatusRef = { status_list: { idx: number; uri: string } };
export type CredentialPayload = {
  iss: string;
  ts_issuer_id: Hex;
  ts_schema_id: Hex;
  vct: string;
  iat: number;
  nbf: number;
  exp?: number;
  cnf: { jwk: Jwk };
  status: StatusRef;
  ts_suspension: { idx: number; uri: string };
  achievement: { type: string; name: string; field: string };
  credentialSubject: Record<string, string | number>;
  [k: string]: unknown;
};
export type AnchorProof = { chainId: number; anchorRegistry: Hex; batchId: number; leafSalt: string; proof: Hex[] };
export type Envelope = { format: "trustseal-presentation/v1"; sd_jwt: string; anchor: AnchorProof | null };

export const hasher = (data: string | ArrayBuffer) => sha256(typeof data === "string" ? data : new Uint8Array(data));
const saltGenerator = (n: number) => b64u.encode(randomBytes(Math.max(n, 16)));

export const makeKid = (issuerId: Hex, keyId: Hex) => `ts:issuer:${issuerId}:key:${keyId}`;
export function parseKid(kid: unknown): { issuerId: Hex; keyId: Hex } | null {
  const m = /^ts:issuer:(0x[0-9a-f]{64}):key:(0x[0-9a-f]{64})$/i.exec(String(kid));
  return m ? { issuerId: m[1] as Hex, keyId: m[2] as Hex } : null;
}

/** Issue an SD-JWT VC. `disclosable` claims are hidden behind salted hashes until the holder reveals them. */
export async function issueCredential(payload: CredentialPayload, disclosable: string[], kid: string, key: CryptoKey) {
  const sd = new SdJwtInstance({ signer: signer(key), signAlg: "ES256", hasher, hashAlg: "sha-256", saltGenerator });
  const hidden = disclosable.filter((k) => k in payload.credentialSubject);
  return sd.issue(payload as any, { credentialSubject: { _sd: hidden } } as any, { header: { typ: "dc+sd-jwt", kid } });
}

/** Everything the holder can see in their own credential. */
export async function readCredential(sdJwt: string): Promise<CredentialPayload> {
  return (await new SdJwtInstance({ hasher }).getClaims(sdJwt)) as unknown as CredentialPayload;
}
export async function hiddenClaims(sdJwt: string): Promise<string[]> {
  const keys = await new SdJwtInstance({ hasher }).presentableKeys(sdJwt);
  return keys.map((k) => k.replace(/^credentialSubject\./, ""));
}

/** Build a presentation that reveals only `claims`, bound to one verifier request by the holder's key. */
export async function present(sdJwt: string, claims: string[], holderKey: CryptoKey, aud: string, nonce: string) {
  const sd = new SdJwtInstance({ hasher, kbSigner: signer(holderKey), kbSignAlg: "ES256" });
  const frame = { credentialSubject: Object.fromEntries(claims.map((k) => [k, true])) };
  return sd.present(sdJwt, frame as any, { kb: { payload: { iat: nowSec(), aud, nonce } } });
}
export const labelOf = (vct: string, key: string) => typeByVct(vct)?.claims.find((c) => c.key === key)?.label ?? key;
export const issuerJwtOf = (sdJwt: string) => sdJwt.split("~")[0];

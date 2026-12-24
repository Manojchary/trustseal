import { base64url } from "jose";
import type { Hex } from "viem";

export type Jwk = { kty?: string; crv?: string; x?: string; y?: string; d?: string; [k: string]: unknown };

export const b64u = { encode: (b: Uint8Array | string) => base64url.encode(b), decode: (s: string) => base64url.decode(s) };
export const utf8 = (s: string) => new TextEncoder().encode(s);
export const nowSec = () => Math.floor(Date.now() / 1000);

export async function sha256(data: Uint8Array | string): Promise<Uint8Array> {
  const bytes = typeof data === "string" ? utf8(data) : data;
  return new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as BufferSource));
}
export const toHex = (b: Uint8Array): Hex => `0x${Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("")}`;
export const sha256Hex = async (d: Uint8Array | string) => toHex(await sha256(d));
export const randomBytes = (n: number) => crypto.getRandomValues(new Uint8Array(n));
export const randomToken = (n = 32) => b64u.encode(randomBytes(n));

const P256 = { name: "ECDSA", namedCurve: "P-256" } as const;
const ES256 = { name: "ECDSA", hash: "SHA-256" } as const;

export async function generateP256(extractable: boolean) {
  return (await crypto.subtle.generateKey(P256, extractable, ["sign", "verify"])) as CryptoKeyPair;
}
export async function publicJwk(key: CryptoKey): Promise<Jwk> {
  const { kty, crv, x, y } = await crypto.subtle.exportKey("jwk", key);
  return { kty, crv, x, y };
}
export const importPrivate = (jwk: Jwk) =>
  crypto.subtle.importKey("jwk", { ...jwk, key_ops: ["sign"] } as JsonWebKey, P256, false, ["sign"]);

/** ES256 signature as base64url(r || s), the JOSE form that WebCrypto also produces. */
export const signer = (key: CryptoKey) => async (data: string) =>
  b64u.encode(new Uint8Array(await crypto.subtle.sign(ES256, key, utf8(data) as BufferSource)));

export async function verifyEs256(jwk: Jwk, data: string, sig: string): Promise<boolean> {
  try {
    if (jwk.kty !== "EC" || jwk.crv !== "P-256") return false;
    const key = await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: jwk.x, y: jwk.y }, P256, false, ["verify"]);
    return await crypto.subtle.verify(ES256, key, b64u.decode(sig) as BufferSource, utf8(data) as BufferSource);
  } catch {
    return false;
  }
}
export function jwkToRaw(jwk: Jwk): Hex {
  const out = new Uint8Array(65);
  out[0] = 4;
  out.set(b64u.decode(jwk.x!), 1);
  out.set(b64u.decode(jwk.y!), 33);
  return toHex(out);
}
export function rawToJwk(raw: Hex): Jwk {
  const bytes = Uint8Array.from(raw.slice(2).match(/../g) ?? [], (h) => parseInt(h, 16));
  return { kty: "EC", crv: "P-256", x: b64u.encode(bytes.slice(1, 33)), y: b64u.encode(bytes.slice(33, 65)) };
}

export async function signJwt(header: object, payload: object, key: CryptoKey): Promise<string> {
  const input = `${b64u.encode(JSON.stringify(header))}.${b64u.encode(JSON.stringify(payload))}`;
  return `${input}.${await signer(key)(input)}`;
}
export function decodeJwt(jwt: string) {
  const [h, p, s, ...rest] = jwt.split(".");
  if (!h || !p || !s || rest.length) throw new Error("Not a JWT");
  const parse = (x: string) => JSON.parse(new TextDecoder().decode(b64u.decode(x)));
  return { header: parse(h) as Record<string, any>, payload: parse(p) as Record<string, any>, input: `${h}.${p}`, signature: s };
}

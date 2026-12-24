"use client";
import { generateP256, nowSec, publicJwk, signJwt, type AnchorProof } from "@trustseal/verify";
import { get, set, update } from "idb-keyval";
import { api } from "./api";

/** Credentials and their private keys live only in this browser. Keys are non-extractable: code can use them, never read them. */
export type Stored = { recordId: string; sdJwt: string; issuer: { name: string; domain: string }; template: string; key: CryptoKey; anchor: AnchorProof | null; addedAt: number };
export type Shared = { at: number; verifier: string; purpose: string; credential: string; claims: string[]; result: string };
const k = (deployment: string, user: string, what: string) => `trustseal:${deployment}:${user}:${what}`;

export const credentials = async (d: string, u: string) => (await get<Stored[]>(k(d, u, "credentials"))) ?? [];
export const history = async (d: string, u: string) => (await get<Shared[]>(k(d, u, "history"))) ?? [];
export const remember = (d: string, u: string, s: Shared) => update<Shared[]>(k(d, u, "history"), (h) => [s, ...(h ?? [])]);
export const wipe = async (d: string, u: string) => { await set(k(d, u, "credentials"), []); await set(k(d, u, "history"), []); };

export async function claim(token: string, d: string, u: string, publicUrl: string) {
  const { bindingNonce } = await api(`/claims/${token}/accept`, {});
  const pair = await generateP256(false);
  const proof = await signJwt({ alg: "ES256", typ: "trustseal-pop+jwt", jwk: await publicJwk(pair.publicKey) }, { nonce: bindingNonce, aud: publicUrl, iat: nowSec() }, pair.privateKey);
  const r = await api(`/claims/${token}/bind`, { proof });
  const item: Stored = { recordId: r.recordId, sdJwt: r.sdJwt, issuer: r.issuer, template: r.template, key: pair.privateKey, anchor: null, addedAt: nowSec() };
  await update<Stored[]>(k(d, u, "credentials"), (c) => [item, ...(c ?? [])]);
  return item;
}
export type Live = { recordId: string; state: string; revoked: boolean; suspended: boolean; reason: string | null; changedAt: string | null; anchoredAt: string | null; issuerStatus: string; anchor: AnchorProof | null };
/** Fetch live status and keep any new anchor proofs with the credential. */
export async function refresh(d: string, u: string) {
  const live = await api<Live[]>("/wallet/credentials");
  const by = new Map(live.map((l) => [l.recordId, l]));
  await update<Stored[]>(k(d, u, "credentials"), (c) => (c ?? []).map((x) => ({ ...x, anchor: by.get(x.recordId)?.anchor ?? x.anchor })));
  return by;
}
export type CardState = "Ready" | "Pending confirmation" | "Revoked" | "Suspended" | "Expired";
export function stateOf(live: Live | undefined, exp?: number, anchor?: AnchorProof | null): CardState {
  if (live?.revoked) return "Revoked";
  if (live?.suspended) return "Suspended";
  if (exp && exp <= nowSec()) return "Expired";
  return anchor ? "Ready" : "Pending confirmation";
}

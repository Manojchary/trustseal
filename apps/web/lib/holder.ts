"use client";
import { b64u, generateP256, hiddenClaims, nowSec, present, publicJwk, signJwt, type AnchorProof } from "@trustseal/verify";
import { del, get, set, update } from "idb-keyval";
import { api, ApiError } from "./api";

/** Credentials and their private keys live only in this browser. Keys are non-extractable: code can use them, never read them.
 *  A credential restored from a backup has no key here, so it can be seen but not shared until the issuer reissues it. */
export type Stored = { recordId: string; sdJwt: string; issuer: { name: string; domain: string }; template: string; key: CryptoKey | null; anchor: AnchorProof | null; addedAt: number };
export type Shared = { at: number; verifier: string; purpose: string; credential: string; claims: string[]; result: string };
const k = (deployment: string, user: string, what: string) => `trustseal:${deployment}:${user}:${what}`;

export const credentials = async (d: string, u: string) => (await get<Stored[]>(k(d, u, "credentials"))) ?? [];
export const history = async (d: string, u: string) => (await get<Shared[]>(k(d, u, "history"))) ?? [];
export const remember = (d: string, u: string, s: Shared) => update<Shared[]>(k(d, u, "history"), (h) => [s, ...(h ?? [])]);
export const forget = (d: string, u: string, id: string) => update<Stored[]>(k(d, u, "credentials"), (c) => (c ?? []).filter((x) => x.recordId !== id));

export async function claim(token: string, d: string, u: string, publicUrl: string) {
  // Save the key before the server signs to it. If the connection drops, trying again uses the same key and gets the same credential.
  const slot = k(d, u, `claim:${token}`);
  let pair = await get<CryptoKeyPair>(slot);
  if (!pair) { pair = await generateP256(false); await set(slot, pair); }
  const { bindingNonce } = await api(`/claims/${token}/accept`, {});
  const proof = await signJwt({ alg: "ES256", typ: "trustseal-pop+jwt", jwk: await publicJwk(pair.publicKey) }, { nonce: bindingNonce, aud: publicUrl, iat: nowSec() }, pair.privateKey);
  const r = await api(`/claims/${token}/bind`, { proof });
  const item: Stored = { recordId: r.recordId, sdJwt: r.sdJwt, issuer: r.issuer, template: r.template, key: pair.privateKey, anchor: null, addedAt: nowSec() };
  await update<Stored[]>(k(d, u, "credentials"), (c) => [item, ...(c ?? []).filter((x) => x.recordId !== item.recordId)]);
  await api(`/claims/${token}/received`, {}).catch(() => {}); // only lets the server erase its copy sooner
  await del(slot);
  navigator.storage?.persist?.().catch(() => {}); // ask the browser not to clear the wallet when space runs low
  return item;
}
export type Live = { recordId: string; state: string; revoked: boolean; suspended: boolean; reason: string | null; changedAt: string | null; anchoredAt: string | null; issuerStatus: string; anchor: AnchorProof | null; ended: "key" | "issuer" | null; reissue: "open" | "approved" | "declined" | null };
/** Fetch live status and keep any new anchor proofs with the credential. */
export async function refresh(d: string, u: string) {
  const live = await api<Live[]>("/wallet/credentials");
  const by = new Map(live.map((l) => [l.recordId, l]));
  await update<Stored[]>(k(d, u, "credentials"), (c) => (c ?? []).map((x) => ({ ...x, anchor: by.get(x.recordId)?.anchor ?? x.anchor })));
  return by;
}
export type CardState = "Ready" | "Expiring soon" | "Pending confirmation" | "View only here" | "No longer valid" | "Revoked" | "Suspended" | "Expired";
export function stateOf(live: Live | undefined, exp: number | undefined, s: Stored): CardState {
  if (live?.revoked) return "Revoked";
  if (live?.ended) return "No longer valid";
  if (live?.suspended) return "Suspended";
  if (exp && exp <= nowSec()) return "Expired";
  if (!s.key) return "View only here";
  if (!s.anchor) return "Pending confirmation";
  return exp && exp <= nowSec() + 30 * 86_400 ? "Expiring soon" : "Ready";
}
export const usable = (s: CardState) => s === "Ready" || s === "Expiring soon";

/** A link anyone can open until it runs out. The holder's key signs for this one link. */
export async function makeShareLink(x: Stored, claims: string[], hours: number, views: number) {
  const s = await api("/shares", { hours, views });
  const hidden = await hiddenClaims(x.sdJwt);
  const sd_jwt = await present(x.sdJwt, claims.filter((c) => hidden.includes(c)), x.key!, s.aud, s.nonce);
  return (await api(`/shares/${s.id}/complete`, { envelope: { format: "trustseal-presentation/v1", sd_jwt, anchor: x.anchor } })).url as string;
}

// ───────── Backup: encrypted here with a key made from the passphrase; the server stores what it can't read ─────────
type BackupKey = { key: CryptoKey; salt: string; saved: string };
type Contents = { credentials: Omit<Stored, "key">[]; history: Shared[] };
const ROUNDS = 600_000;
async function derive(pass: string, salt: string) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass.normalize("NFKC")), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: b64u.decode(salt) as BufferSource, iterations: ROUNDS }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
const aad = (d: string, u: string) => new TextEncoder().encode(k(d, u, "backup"));
async function open(blob: string, key: CryptoKey, d: string, u: string): Promise<Contents> {
  const b = JSON.parse(blob);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64u.decode(b.iv) as BufferSource, additionalData: aad(d, u) }, key, b64u.decode(b.data) as BufferSource);
  return JSON.parse(new TextDecoder().decode(plain));
}
const bare = ({ key: _, ...x }: Stored) => x;
export const backupOn = async (d: string, u: string) => !!(await get<BackupKey>(k(d, u, "backup")));
async function save(d: string, u: string, b: BackupKey, existing: Contents) {
  const mine = await credentials(d, u), old = await history(d, u);
  // Another device may have added credentials of its own; keep those.
  const all: Contents = { credentials: [...mine.map(bare), ...existing.credentials.filter((x) => !mine.some((m) => m.recordId === x.recordId))], history: [...old, ...existing.history.filter((h) => !old.some((o) => o.at === h.at && o.verifier === h.verifier))] };
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: aad(d, u) }, b.key, new TextEncoder().encode(JSON.stringify(all)));
  await api("/wallet/backup", { blob: JSON.stringify({ v: 1, salt: b.salt, iv: b64u.encode(iv), data: b64u.encode(new Uint8Array(data)) }) });
  await set(k(d, u, "backup"), { ...b, saved: await mark(d, u) });
}
const mark = async (d: string, u: string) => JSON.stringify([(await credentials(d, u)).map((c) => [c.recordId, !!c.anchor]), (await history(d, u)).length]);
export async function startBackup(pass: string, d: string, u: string) {
  const salt = b64u.encode(crypto.getRandomValues(new Uint8Array(16)));
  await save(d, u, { key: await derive(pass, salt), salt, saved: "" }, { credentials: [], history: [] });
}
/** Keeps an existing backup current. Runs quietly after anything changes. */
export async function updateBackup(d: string, u: string) {
  const b = await get<BackupKey>(k(d, u, "backup"));
  if (!b || b.saved === (await mark(d, u))) return;
  const { blob } = await api("/wallet/backup");
  if (!blob || JSON.parse(blob).salt !== b.salt) { await del(k(d, u, "backup")); return; } // deleted or replaced on another device
  await save(d, u, b, await open(blob, b.key, d, u));
}
export async function restoreBackup(pass: string, d: string, u: string) {
  const { blob } = await api("/wallet/backup");
  if (!blob) throw new ApiError(404, "no-backup", "There's no backup for this account.");
  const { salt } = JSON.parse(blob), key = await derive(pass, salt);
  let c: Contents;
  try { c = await open(blob, key, d, u); } catch { throw new ApiError(400, "wrong-passphrase", "That passphrase doesn't open this backup."); }
  const have = await credentials(d, u), fresh = c.credentials.filter((x) => !have.some((h) => h.recordId === x.recordId));
  await set(k(d, u, "credentials"), [...have, ...fresh.map((x) => ({ ...x, key: null }))]);
  const old = await history(d, u);
  await set(k(d, u, "history"), [...old, ...c.history.filter((h) => !old.some((o) => o.at === h.at && o.verifier === h.verifier))].sort((a, b) => b.at - a.at));
  await set(k(d, u, "backup"), { key, salt, saved: "" });
  return fresh.length;
}
export async function stopBackup(d: string, u: string) { await api("/wallet/backup/delete", {}); await del(k(d, u, "backup")); }

import {
  buildTree, CREDENTIAL_TYPES, generateP256, importPrivate, issueCredential, issuerJwtOf, jwkToRaw, leafOf, listIdOf, LIST_SIZE, makeBits, makeKid,
  nowSec, publicJwk, randomToken, schemaIdOf, sha256Hex, signStatusList, slotOf, typeByVct, claimError, type Jwk, type Purpose,
} from "@trustseal/verify";
import { keccak256, stringToBytes, type Hex } from "viem";
import { config } from "./config";
import { decrypt, encrypt, hashHex, lookup, token } from "./crypto";
import { one, q, tx, type Row } from "./db";
import { bad, needIssuer, notFound, Problem } from "./http";
import { activeKeys, chain, scopesOf } from "./registry";

export const issuerIdOf = (domain: string): Hex => keccak256(stringToBytes(domain.toLowerCase()));
export const listUri = (issuerId: string, p: Purpose) => `${config.publicUrl}/v1/status/${issuerId}/${p}/1`;

/** Create a signing key. The private half is encrypted straight away and never returned by any API. */
export async function newKey(issuerId: Hex) {
  const pair = await generateP256(true);
  const publicKey = jwkToRaw(await publicJwk(pair.publicKey));
  const keyId = keccak256(publicKey);
  await q("insert into issuer_keys (key_id,issuer_id,public_key,private_ct) values ($1,$2,$3,$4)", [keyId, issuerId, publicKey, encrypt(await crypto.subtle.exportKey("jwk", pair.privateKey))]);
  return { keyId, publicKey };
}
const privateKey = (row: Row) => importPrivate(decrypt<Jwk>(row.private_ct));

/** Everything that must hold before an issuer may issue from a template. */
export async function issuable(req: any, templateId: string, archivedToo = false) {
  const ctx = await needIssuer(req);
  const t = await one("select * from templates where id=$1 and issuer_id=$2 and (not archived or $3)", [templateId, ctx.issuerId, archivedToo]);
  if (!t) throw notFound("That template");
  if ((await chain.getIssuer(ctx.issuerId)).status !== "ACTIVE") throw new Problem(409, "issuer-not-active", "Issuing is paused because this issuer isn't active.");
  if (!(await scopesOf(ctx.issuerId)).includes(typeByVct(t.vct)!.name)) throw new Problem(403, "schema-out-of-scope", "Not authorized for this type.");
  return { ...ctx, t };
}
export type Draft = { email: string; reference: string; claims: Record<string, string> };
export function draftErrors(vct: string, d: Draft): string[] {
  const errors = typeByVct(vct)!.claims.map((c) => claimError(c, d.claims[c.key])).filter((e): e is string => !!e);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email) || d.email.length > 254) errors.push("Holder email isn't valid");
  if (!d.reference.trim() || d.reference.length > 100) errors.push("Reference is required (up to 100 characters)");
  return errors;
}
export async function createRecord(issuerId: Hex, template: Row, d: Draft) {
  const claimToken = token();
  const type = typeByVct(template.vct)!;
  const claims = Object.fromEntries(type.claims.flatMap((c) => {
    const v = d.claims[c.key]?.trim();
    return v ? [[c.key, c.kind === "number" ? Number(v) : v]] : [];
  }));
  const [user, host] = d.email.trim().split("@");
  const row = await tx(async (t) => {
    // One allocator per issuer: the lock makes status indexes unique even when two staff issue at once.
    await t("select pg_advisory_xact_lock(hashtext($1))", [issuerId]);
    const next = (await t("select coalesce(max(status_index),-1)+1 as i from credentials where issuer_id=$1", [issuerId]))[0].i;
    if (next >= LIST_SIZE) throw new Problem(409, "list-full", "This issuer's status list is full.");
    return (await t(
      "insert into credentials (issuer_id,template_id,reference,holder_hmac,holder_hint,claims_ct,email_ct,status_index,claim_hash,claim_expires) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,now()+interval '7 days') returning id",
      [issuerId, template.id, d.reference.trim(), lookup(d.email), `${user[0]}***@${host}`, encrypt(claims), encrypt(d.email.trim()), next, hashHex(claimToken)]))[0];
  });
  return { id: row.id as string, claimUrl: `${config.publicUrl}/claim/${claimToken}` };
}

/** Sign a claimed credential, bound to the holder's key. The claim values are erased from the server afterwards. */
export async function signRecord(rec: Row, template: Row, holderJwk: Jwk, holderUser: string) {
  const issuerId = rec.issuer_id as Hex;
  const [issuer, keys] = await Promise.all([chain.getIssuer(issuerId), activeKeys(issuerId)]);
  if (issuer.status !== "ACTIVE") throw new Problem(409, "issuer-not-active", "This issuer can't issue credentials right now.");
  if (!keys[0]) throw new Problem(409, "no-active-key", "This issuer has no active signing key.");
  const type = typeByVct(template.vct)!;
  if (!(await chain.isInScopeAt(issuerId, type.schemaId, nowSec() + 5))) throw new Problem(403, "schema-out-of-scope", "This issuer isn't authorized for this type.");
  const iat = nowSec();
  const jwt = await issueCredential({
    iss: `${config.publicUrl}/issuers/${issuerId}`, ts_issuer_id: issuerId, ts_schema_id: schemaIdOf(template.vct), vct: template.vct, iat, nbf: iat,
    ...(template.validity_days ? { exp: iat + template.validity_days * 86_400 } : {}),
    cnf: { jwk: { kty: "EC", crv: "P-256", x: holderJwk.x, y: holderJwk.y } },
    status: { status_list: { idx: rec.status_index, uri: listUri(issuerId, "revocation") } },
    ts_suspension: { idx: rec.status_index, uri: listUri(issuerId, "suspension") },
    achievement: { type: type.title, name: template.achievement, field: template.field },
    credentialSubject: decrypt(rec.claims_ct),
  }, template.disclosable, makeKid(issuerId, keys[0].key_id), await privateKey(keys[0]));
  const salt = randomToken(16);
  const done = await one(
    "update credentials set state='signed', claims_ct=null, email_ct=null, delivery_ct=$6, holder_key=$7, key_id=$2, holder_user=$3, leaf=$4, leaf_salt=$5, signed_at=now(), binding_nonce=null where id=$1 and state='invited' returning id",
    [rec.id, keys[0].key_id, holderUser, await leafOf(issuerJwtOf(jwt), salt), salt, encrypt(jwt), `${holderJwk.x}.${holderJwk.y}`]);
  if (!done) throw new Problem(409, "already-claimed", "This credential has already been claimed.");
  return jwt;
}

/** Collect every claimed credential into one Merkle root. Nothing changes until the anchor is seen on-chain. */
export async function prepareBatch(issuerId: Hex) {
  const usable = new Set((await activeKeys(issuerId)).map((k) => k.key_id));
  const all = await q("select id, leaf, key_id from credentials where issuer_id=$1 and state='signed' order by signed_at, id", [issuerId]);
  const rows = all.filter((r) => usable.has(r.key_id));
  if (!rows.length) throw bad(all.length ? "These credentials were signed with a key that is no longer active. Issue them again." : "No claimed credentials are waiting to be published.");
  const keyId = rows[rows.length - 1].key_id as Hex;
  const { root, proofs } = buildTree(rows.map((r) => r.leaf));
  const known = await one("select id from batches where issuer_id=$1 and root=$2 and chain_batch_id is null", [issuerId, root]);
  if (!known) await q("insert into batches (issuer_id,root,key_id,records) values ($1,$2,$3,$4)", [issuerId, root, keyId, JSON.stringify(rows.map((r, i) => ({ id: r.id, proof: proofs[i] })))]);
  return { root, keyId, count: rows.length, skipped: all.length - rows.length };
}

const flagged = async (issuerId: string, p: Purpose) =>
  (await q(`select status_index from credentials where issuer_id=$1 and ${p === "revocation" ? "revoked" : "suspended"} order by 1`, [issuerId])).map((r) => r.status_index as number);

/** The list whose hash is on-chain. Falls back to nothing, never to an unpublished version. */
export async function publishedList(issuerId: Hex, p: Purpose) {
  const on = await chain.latestList(listIdOf(issuerId, slotOf(p)));
  if (!on.version) return null;
  const row = await one("select * from status_lists where issuer_id=$1 and purpose=$2 and hash=$3", [issuerId, p, on.hash]);
  return row ? { ...row, version: on.version, publishedAt: on.updatedAt, jwt: row.jwt as string, members: row.members as number[] } : null;
}
export async function listState(issuerId: Hex, p: Purpose) {
  const [live, want] = await Promise.all([publishedList(issuerId, p), flagged(issuerId, p)]);
  const has = new Set(live?.members ?? []);
  const changes = want.filter((i) => !has.has(i)).length + [...has].filter((i) => !want.includes(i)).length;
  return { purpose: p, version: live?.version ?? 0, publishedAt: live?.publishedAt ?? null, pending: changes, needsPublish: !live || changes > 0 };
}
export async function prepareList(issuerId: Hex, p: Purpose) {
  const on = await chain.latestList(listIdOf(issuerId, slotOf(p)));
  const members = await flagged(issuerId, p);
  const version = on.version + 1;
  // Revoked issuers and issuers with a compromised key must still be able to revoke credentials, so any registered key may sign.
  const registered = new Set((await chain.getKeys(issuerId)).map((k) => k.keyId));
  const key = (await activeKeys(issuerId))[0] ?? (await q("select * from issuer_keys where issuer_id=$1 order by created_at desc", [issuerId])).find((k) => registered.has(k.key_id));
  if (!key) throw new Problem(409, "no-active-key", "This issuer has no signing key.");
  const uri = listUri(issuerId, p);
  const jwt = await signStatusList(uri, version, makeBits(members), makeKid(issuerId, key.key_id), await privateKey(key));
  const hash = await sha256Hex(jwt);
  await q("insert into status_lists (issuer_id,purpose,version,hash,uri,jwt,members) values ($1,$2,$3,$4,$5,$6,$7)", [issuerId, p, version, hash, uri, jwt, JSON.stringify(members)]);
  return { slot: slotOf(p), version, hash, uri };
}

export const typeNames = CREDENTIAL_TYPES.map((t) => t.name);

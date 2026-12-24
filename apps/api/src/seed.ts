import { CREDENTIAL_TYPES, sha256Hex, StatusRegistry, TrustRegistry, typeByName, type Purpose } from "@trustseal/verify";
import { encodeAbiParameters, encodeFunctionData, type Hex } from "viem";
import { DEMO_KEYS } from "./config";
import { userFor } from "./auth";
import { encrypt, hashHex, token } from "./crypto";
import { audit, one, q } from "./db";
import { issuerIdOf, newKey, prepareList } from "./issuing";
import { PERSONAS } from "./personas";
import { deployment, send, sync } from "./registry";
import { privateKeyToAccount } from "viem/accounts";

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 420 200]/Resources<</Font<</F1 4 0 R>>>>/Contents 5 0 R>>endobj\n4 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\n5 0 obj<</Length 73>>stream\nBT /F1 14 Tf 30 110 Td (Demo evidence. Not a real accreditation letter.) Tj ET\nendstream endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n");

async function org(kind: "issuer" | "verifier", name: string, persona: string, domain?: string) {
  const p = PERSONAS.find((x) => x.id === persona)!;
  const u = await userFor(p.email, p.name);
  const o = (await one("insert into orgs (kind,legal_name,domain,domain_token,domain_verified_at,issuer_id,verified) values ($1,$2,$3,$4,now(),$5,$6) returning *", [kind, name, domain ?? null, token(), domain ? issuerIdOf(domain) : null, kind === "verifier"]))!;
  await q("insert into memberships values ($1,$2,$3)", [u.id, o.id, kind === "issuer" ? "issuer_admin" : "verifier"]);
  return { ...o, admin: p.key === undefined ? null : privateKeyToAccount(DEMO_KEYS[p.key]).address, key: p.key } as Record<string, any>;
}
async function apply(o: Record<string, any>, types: string[]) {
  const { keyId, publicKey } = await newKey(o.issuer_id);
  const evidence = [{ name: "accreditation-demo.pdf", sha256: hashHex(PDF), size: PDF.length }];
  const a = (await one("insert into applications (org_id,admin_address,key_id,schema_ids,evidence,evidence_hash) values ($1,$2,$3,$4,$5,$6) returning id", [o.id, o.admin, keyId, JSON.stringify(types), JSON.stringify(evidence), hashHex(JSON.stringify([evidence[0].sha256]))]))!;
  await q("insert into evidence_files (application_id,name,mime,content_ct) values ($1,$2,'application/pdf',$3)", [a.id, evidence[0].name, encrypt(PDF.toString("base64"))]);
  return { keyId, publicKey, evidence };
}
const tr = (functionName: any, args: any) => ({ to: deployment.addresses.trustRegistry, data: encodeFunctionData({ abi: TrustRegistry.abi, functionName, args } as any) });

/** Two authorized issuers, one pending fake university, one employer, one student. */
export async function seed() {
  let proposal = 0;
  const approved: [string, string, string, string[]][] = [
    ["Example Institute of Technology", "eit", "eit.example", ["DegreeCredential", "InternshipCredential", "HackathonAwardCredential"]],
    ["Skillforge Academy", "skillforge", "skillforge.example", ["CertificationCredential"]],
  ];
  for (const [name, persona, domain, types] of approved) {
    const o = await org("issuer", name, persona, domain);
    const a = await apply(o, types);
    const doc = { category: "ACCREDITATION_VERIFIED", narrative: `Demo record: the Council reviewed the evidence supplied by ${name}.`, evidence: a.evidence.map((e) => e.sha256), sensitive: false };
    const reason = (await sha256Hex(JSON.stringify(doc))) as Hex;
    await q("insert into reasons values ($1,$2) on conflict do nothing", [reason, JSON.stringify(doc)]);
    const data = encodeAbiParameters(
      [{ type: "tuple", components: [{ name: "issuerId", type: "bytes32" }, { name: "admin", type: "address" }, { name: "schemaIds", type: "bytes32[]" }, { name: "keyId", type: "bytes32" }, { name: "alg", type: "uint8" }, { name: "publicKey", type: "bytes" }, { name: "metadataHash", type: "bytes32" }, { name: "metadataURI", type: "string" }] }],
      [{ issuerId: o.issuer_id, admin: o.admin, schemaIds: types.map((t) => typeByName(t)!.schemaId), keyId: a.keyId, alg: 1, publicKey: a.publicKey, metadataHash: (await sha256Hex(JSON.stringify({ name, domain }))) as Hex, metadataURI: `/v1/issuers/${o.issuer_id}/metadata` }]);
    proposal++;
    await send(DEMO_KEYS[1], tr("propose", [0, data, reason]));
    await send(DEMO_KEYS[2], tr("approve", [BigInt(proposal)]));
    await send(DEMO_KEYS[2], tr("execute", [BigInt(proposal)]));
    for (const purpose of ["revocation", "suspension"] as Purpose[]) {
      const l = await prepareList(o.issuer_id, purpose);
      await send(DEMO_KEYS[o.key], { to: deployment.addresses.statusRegistry, data: encodeFunctionData({ abi: StatusRegistry.abi, functionName: "publish", args: [o.issuer_id, l.slot, BigInt(l.version), l.hash, l.uri] }) });
    }
    const type = CREDENTIAL_TYPES.find((t) => t.name === types[0])!;
    const [tname, ach, field] = persona === "eit" ? ["B.Tech Degree 2026", "Bachelor of Technology", "Computer Science and Engineering"] : ["Cloud Engineer Certificate", "Certified Cloud Engineer", "Cloud computing"];
    await q("insert into templates (issuer_id,vct,name,achievement,field,disclosable,validity_days) values ($1,$2,$3,$4,$5,$6,$7)", [o.issuer_id, type.vct, tname, ach, field, JSON.stringify(type.claims.map((c) => c.key)), persona === "eit" ? null : 1095]);
  }
  await apply(await org("issuer", "Global Open University", "gou", "globalopen.example"), ["DegreeCredential"]);
  await org("verifier", "Acme Technologies HR", "acme");
  for (const p of PERSONAS) await userFor(p.email, p.name);
  await sync();
  await audit("system", "demo.seeded", null, { deployment: deployment.deploymentId });
}

"use client";
import { useState } from "react";
import { api, when } from "@/lib/api";
import { useApp, useLoad } from "@/lib/app";
import { Button, Field, Hash, Loading, Notice, Pill } from "./ui";
import { WalletConnect } from "./wallet-connect";

export function CreateOrg({ kind }: { kind: "issuer" | "verifier" }) {
  const { reload } = useApp();
  const [legalName, setName] = useState(""), [domain, setDomain] = useState("");
  return (
    <div className="mx-auto max-w-lg">
      <h1 className="mb-1">{kind === "issuer" ? "Register your organization" : "Set up verification"}</h1>
      <p className="mb-6 text-muted">{kind === "issuer" ? "Next you'll prove you own the domain, then apply to the Council. You can't issue anything until the Council authorizes you." : "Holders see this name when you ask them for a credential. It's marked as unconfirmed until it has been checked."}</p>
      <div className="card space-y-4">
        <Field label="Legal name">{(id) => <input id={id} className="field" value={legalName} onChange={(e) => setName(e.target.value)} />}</Field>
        {kind === "issuer" && <Field label="Official domain" hint="For example college.ac.in">{(id) => <input id={id} className="field" value={domain} onChange={(e) => setDomain(e.target.value)} autoCapitalize="none" />}</Field>}
        <Button disabled={legalName.trim().length < 3 || (kind === "issuer" && !domain.includes("."))} onClick={async () => { await api("/orgs", { kind, legalName, ...(kind === "issuer" && { domain }) }); await reload(); }}>Continue</Button>
      </div>
    </div>
  );
}
const b64 = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = no; r.readAsDataURL(f); });
export function Onboarding({ issuerId }: { issuerId: string }) {
  const { config, me } = useApp();
  const { data, error, reload } = useLoad<any>(`/issuers/${issuerId}/setup`, 5000);
  const [types, setTypes] = useState<string[]>([]), [files, setFiles] = useState<File[]>([]);
  if (!data) return <Loading error={error} retry={reload} />;
  const a = data.application, open = a && a.status !== "rejected";
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-1">{data.legalName}</h1><p className="mb-6 text-muted">{data.domain}</p>
      {open ? (
        <div className="card space-y-3"><div className="flex items-center gap-3"><h2>Application</h2><Pill value={a.status} /></div>
          <p>The Council is reviewing your evidence. At least two members must approve it on-chain. You can&apos;t issue credentials until then.</p>
          <p className="text-sm text-muted">Submitted {when(a.created_at)} with {a.evidence.length} file(s). Admin wallet <Hash value={a.admin_address} /></p></div>
      ) : (
        <ol className="space-y-4">
          {a?.status === "rejected" && <Notice tone="danger">Your last application was rejected: {a.decision_note} You can apply again below.</Notice>}
          <li className="card"><h2 className="mb-2">1. Prove you own {data.domain}</h2>
            {data.domainVerified ? <p className="text-seal">Domain confirmed.</p> : <><p className="mb-2 text-sm">Add this TXT record to your domain&apos;s DNS, then check it.</p><p className="mb-3 break-all rounded-lg bg-slate-100 p-3 font-mono text-sm">{data.txtRecord}</p>{config.demo && data.domain.endsWith(".example") && <p className="mb-3 text-sm text-muted">Demo note: .example names can&apos;t exist in real DNS, so this check is accepted automatically here.</p>}<Button onClick={async () => { await api(`/issuers/${issuerId}/domain/verify`, {}); await reload(); }}>Check the record</Button></>}</li>
          <li className="card"><h2 className="mb-2">2. Connect the admin wallet</h2><p className="mb-3 text-sm">This wallet will publish batches and manage keys for your organization.</p><WalletConnect /></li>
          <li className="card space-y-4"><h2>3. Apply to the Council</h2>
            <fieldset><legend className="mb-1 text-sm font-medium">What you want to issue</legend>{config.types.map((t) => <label key={t.name} className="flex items-center gap-2 py-1"><input type="checkbox" checked={types.includes(t.name)} onChange={(e) => setTypes(e.target.checked ? [...types, t.name] : types.filter((x) => x !== t.name))} />{t.title}</label>)}</fieldset>
            <Field label="Evidence (PDF or PNG, up to 3 files)" hint="For example an accreditation letter. It's encrypted, and only Council members can open it.">{(id) => <input id={id} type="file" multiple accept="application/pdf,image/png" className="field" onChange={(e) => setFiles([...(e.target.files ?? [])].slice(0, 3))} />}</Field>
            <Button disabled={!data.domainVerified || !me.wallet || !types.length || !files.length} onClick={async () => { await api(`/issuers/${issuerId}/application`, { types, evidence: await Promise.all(files.map(async (f) => ({ name: f.name, mime: f.type, base64: await b64(f) }))) }); await reload(); }}>Send application</Button></li>
        </ol>
      )}
    </div>
  );
}

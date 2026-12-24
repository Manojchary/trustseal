"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CreateOrg } from "@/components/onboarding";
import { Gate } from "@/components/shell";
import { Button, Empty, Field, Form, Loading, Notice, Pill } from "@/components/ui";
import { api, when } from "@/lib/api";
import { useApp, useLoad } from "@/lib/app";

const SENSITIVE = ["dateOfBirth"];
export default function VerifierPage() {
  const { me } = useApp();
  return <Gate ok={!!me.user} title="For employers and verifiers" text="Sign in to ask a candidate for a credential and get a checked result.">{me.orgs?.some((o) => o.kind === "verifier") ? <Home /> : <CreateOrg kind="verifier" />}</Gate>;
}
function Home() {
  const { config } = useApp();
  const router = useRouter();
  const [typeName, setType] = useState(config.types[0].name), [purpose, setPurpose] = useState(""), [mins, setMins] = useState("10");
  const type = config.types.find((t) => t.name === typeName)!;
  const [ask, setAsk] = useState<Record<string, "required" | "optional">>({ name: "required", graduationYear: "required" });
  const history = useLoad<any[]>("/verifier/history", 5000);
  const claims = type.claims.filter((c) => ask[c.key]).map((c) => ({ name: c.key, required: ask[c.key] === "required" }));
  return (
    <><Confirm />
    <div className="grid items-start gap-10 lg:grid-cols-[3fr_2fr]">
      <section>
        <h1 className="mb-1">Ask for a credential</h1><p className="mb-6 text-muted">Ask only for what you need. The candidate sees every detail before sharing.</p>
        <div className="space-y-5">
          <Field label="Credential">{(id) => <select id={id} className="field" value={typeName} onChange={(e) => { setType(e.target.value); setAsk({ name: "required" }); }}>{config.types.map((t) => <option key={t.name} value={t.name}>{t.title}</option>)}</select>}</Field>
          <fieldset><legend className="mb-1 text-sm font-medium">Details you need</legend>
            <ul className="divide-y divide-line rounded-xl border border-line bg-white">{type.claims.map((c) => <li key={c.key} className="flex min-h-12 items-center gap-3 px-4 py-2"><label className="flex flex-1 items-center gap-3"><input type="checkbox" checked={!!ask[c.key]} onChange={(e) => { const n = { ...ask }; if (e.target.checked) n[c.key] = "required"; else delete n[c.key]; setAsk(n); }} />{c.label}</label>{ask[c.key] && <select aria-label={`${c.label}: required or optional`} className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm" value={ask[c.key]} onChange={(e) => setAsk({ ...ask, [c.key]: e.target.value as any })}><option value="required">Required</option><option value="optional">Optional</option></select>}</li>)}</ul></fieldset>
          {claims.some((c) => SENSITIVE.includes(c.name)) && <Notice>Date of birth is sensitive. Ask only if the role legally needs it.</Notice>}
          <Field label="Purpose" hint="The candidate sees this. At least 10 characters.">{(id) => <input id={id} className="field" placeholder="Background check for Software Engineer role" maxLength={200} value={purpose} onChange={(e) => setPurpose(e.target.value)} />}</Field>
          <Field label="Request expires after">{(id) => <select id={id} className="field" value={mins} onChange={(e) => setMins(e.target.value)}><option value="10">10 minutes</option><option value="60">1 hour</option><option value="1440">24 hours</option></select>}</Field>
          <Button disabled={!claims.length || purpose.trim().length < 10} onClick={async () => { const r = await api("/presentation-requests", { type: typeName, claims, purpose, expiresInSec: Number(mins) * 60 }); router.push(`/verifier/${r.id}`); }}>Create request</Button>
        </div>
      </section>
      <section><h2 className="mb-1">Recent checks</h2><p className="mb-3 text-sm text-muted">Results stay here. The candidate&apos;s details are deleted after 24 hours.</p>
        {!history.data ? <Loading error={history.error} retry={history.reload} /> : !history.data.length ? <Empty>No checks yet.</Empty> : <ul className="divide-y divide-line rounded-xl border border-line bg-white">{history.data.map((r) => <li key={r.id}><Link href={`/verifier/${r.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50"><div className="min-w-0 flex-1"><p className="truncate font-medium">{r.issuer ?? r.type}</p><p className="text-sm text-muted">{r.type}, {when(r.created_at)}</p></div><Pill value={r.result ?? (new Date(r.expires_at) < new Date() ? "Request expired" : "Waiting")} /></Link></li>)}</ul>}
      </section>
    </div></>
  );
}
/** Until the domain is confirmed, holders see a warning next to this verifier's name. */
function Confirm() {
  const { toast } = useApp();
  const org = useLoad<any>("/verifier/org");
  const [domain, setDomain] = useState("");
  if (!org.data || org.data.verified) return null;
  return (
    <details className="card mb-8"><summary className="font-semibold">Confirm who you are</summary>
      <Form className="mt-3 max-w-xl space-y-3"><p className="text-sm">Candidates see &ldquo;identity isn&apos;t confirmed&rdquo; next to {org.data.name}. Prove you own your domain to remove it.</p>
        {org.data.txtRecord ? <><p className="text-sm">Add this TXT record to {org.data.domain}, then check it.</p><p className="break-all rounded-lg bg-slate-100 p-3 font-mono text-sm">{org.data.txtRecord}</p><Button onClick={async () => { await api("/verifier/domain/check", {}); toast("Confirmed. Candidates no longer see the warning."); await org.reload(); }}>Check the record</Button></>
          : <><Field label="Official domain" hint="For example company.com">{(id) => <input id={id} className="field" value={domain} autoCapitalize="none" onChange={(e) => setDomain(e.target.value)} />}</Field><Button disabled={!domain.includes(".")} onClick={async () => { await api("/verifier/domain", { domain }); await org.reload(); }}>Continue</Button></>}
      </Form></details>
  );
}

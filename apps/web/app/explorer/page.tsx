"use client";
import Link from "next/link";
import { useState } from "react";
import { Empty, Loading, Pill } from "@/components/ui";
import { day, when } from "@/lib/api";
import { useApp, useLoad } from "@/lib/app";

export default function Explorer() {
  const { config } = useApp();
  const [term, setTerm] = useState(""), [status, setStatus] = useState(""), [type, setType] = useState("");
  const { data, error, reload } = useLoad<any>("/explorer/issuers", 8000);
  const list = data?.issuers.filter((i: any) => (!term || `${i.name} ${i.domain}`.toLowerCase().includes(term.toLowerCase())) && (!status || i.status === status) && (!type || i.scopes.includes(type)));
  return (
    <>
      <h1 className="mb-1">Authorized issuers</h1>
      <p className="mb-6 text-muted">Every issuer the Council has authorized, and what happened since. No sign-in needed.</p>
      <div className="mb-5 grid gap-3 sm:grid-cols-[1fr_auto_auto]">
        <input className="field" type="search" aria-label="Search by name or domain" placeholder="Search by name or domain" value={term} onChange={(e) => setTerm(e.target.value)} />
        <select className="field" aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Any status</option><option value="ACTIVE">Active</option><option value="SUSPENDED">Suspended</option><option value="REVOKED">Revoked</option></select>
        <select className="field" aria-label="Credential type" value={type} onChange={(e) => setType(e.target.value)}><option value="">Any credential</option>{config.types.map((t) => <option key={t.name} value={t.name}>{t.title}</option>)}</select>
      </div>
      {!data ? <Loading error={error} retry={reload} /> : !list.length ? <Empty>No issuers match{term && ` “${term}”`}. An organization that isn&apos;t listed here was never authorized.</Empty> : (
        <ul className="space-y-3">
          {list.map((i: any) => (
            <li key={i.issuerId} className="card flex flex-wrap items-center gap-x-6 gap-y-2">
              <div className="min-w-0 flex-1 basis-64"><Link href={`/explorer/${i.domain || i.issuerId}`} className="link font-semibold">{i.name}</Link><p className="text-sm text-muted">{i.domain}</p></div>
              <p className="flex-1 basis-48 text-sm">{i.scopes.map((s: string) => config.types.find((t) => t.name === s)?.title).join(", ") || "No current scopes"}</p>
              <p className="text-sm text-muted">Last change {day(i.lastEvent)}</p><Pill value={i.status} />
            </li>
          ))}
        </ul>
      )}
      {data && <p className="mt-6 text-sm text-muted">Governed by {data.council.members.length} Council members; any {data.council.threshold} must agree. Synced {when(data.syncedAt)}.</p>}
    </>
  );
}

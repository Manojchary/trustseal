"use client";
import { Anchor, KeyRound, Landmark, ListChecks } from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Empty, Hash, Loading, Notice, Pill, Tabs } from "@/components/ui";
import { sentence, when } from "@/lib/api";
import { useApp, useLoad } from "@/lib/app";

const EVENTS: Record<string, string> = { IssuerAuthorized: "Authorized by the Council", IssuerSuspended: "Suspended", IssuerReinstated: "Reinstated", IssuerRevoked: "Authorization revoked", IssuerAdminRotated: "Admin wallet changed", ScopeAdded: "Allowed to issue", ScopeRemoved: "No longer allowed to issue", KeyAdded: "Signing key added", KeyRetired: "Signing key retired", KeyCompromised: "Signing key reported compromised", BatchAnchored: "Batch of credentials recorded", StatusListPublished: "Status list updated" };
const iconFor = (n: string) => (n.startsWith("Key") ? KeyRound : n === "BatchAnchored" ? Anchor : n === "StatusListPublished" ? ListChecks : Landmark);
export default function IssuerPage() {
  const { ref } = useParams<{ ref: string }>();
  const { config } = useApp();
  const [tab, setTab] = useState("timeline");
  const { data: i, error, reload } = useLoad<any>(`/explorer/issuers/${ref}`, 5000);
  if (!i) return <Loading error={error} retry={reload} />;
  const txLink = (h: string) => (config.explorerTx ? config.explorerTx + h : null);
  const last = i.timeline.find((e: any) => e.name === "IssuerSuspended" || e.name === "IssuerRevoked");
  return (
    <>
      <div className="mb-2 flex flex-wrap items-center gap-3"><h1>{i.name}</h1><Pill value={i.status} /></div>
      <p className="mb-5 text-muted">{i.domain}</p>
      {i.status === "SUSPENDED" && <div className="mb-6"><Notice>Suspended since {when(i.suspendedAt)}{last?.reason && ` · Reason: ${sentence(last.reason.category)}`}. Credentials issued before this still verify, with a note.</Notice></div>}
      {i.status === "REVOKED" && <div className="mb-6"><Notice tone="danger">Authorization ended {when(i.revokedEffectiveFrom)}. Credentials issued from then on are not valid.</Notice></div>}
      <Tabs value={tab} onChange={setTab} tabs={[{ id: "timeline", label: "Timeline" }, { id: "overview", label: "Scopes and keys" }, { id: "batches", label: "Batches" }]} />
      {tab === "timeline" && (
        <ol className="space-y-0" data-testid="timeline">
          {i.timeline.map((e: any, n: number) => { const I = iconFor(e.name); return (
            <li key={`${e.tx}${n}`} className="flex gap-4">
              <div className="flex flex-col items-center"><span className="grid size-9 shrink-0 place-items-center rounded-full border border-line bg-white text-brand"><I className="size-4" aria-hidden /></span>{n < i.timeline.length - 1 && <span className="w-px flex-1 bg-line" />}</div>
              <div className="min-w-0 pb-6">
                <p className="font-medium">{EVENTS[e.name] ?? e.name}{e.detail && !e.detail.startsWith("0x") && `: ${e.detail}`}</p>
                <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted"><span>{when(e.time)}</span><span className="inline-flex items-center gap-1">Transaction <Hash value={e.tx} link={txLink(e.tx)} /></span></p>
                {e.effective && <p className="text-sm">Effective from {when(e.effective)}</p>}
                {e.reason && <p className="mt-1 max-w-2xl text-sm"><b>{sentence(e.reason.category)}.</b> {e.reason.narrative ?? "Details are withheld to protect individuals."}</p>}
                {!!e.approvers.length && <p className="mt-1 text-sm text-muted">Approved by {e.approvers.map((a: string) => i.seats[a] ?? `${a.slice(0, 8)}…`).join(" and ")}</p>}
              </div>
            </li>); })}
        </ol>
      )}
      {tab === "overview" && (
        <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
          <section className="card"><h2 className="mb-3">May issue</h2>{i.scopes.length ? <ul className="list-disc pl-5">{i.scopes.map((s: string) => <li key={s}>{config.types.find((t) => t.name === s)?.title}</li>)}</ul> : <p className="text-muted">Nothing at the moment.</p>}</section>
          <section className="card overflow-x-auto"><h2 className="mb-3">Signing keys</h2>
            <table className="table"><thead><tr><th>Key</th><th>Valid from</th><th>Until</th><th>State</th></tr></thead><tbody>
              {i.keys.map((k: any) => <tr key={k.keyId}><td><Hash value={k.keyId} /></td><td>{when(k.validFrom)}</td><td>{k.compromisedAt ? when(k.compromisedAt) : k.validUntil ? when(k.validUntil) : "Open"}</td><td><Pill value={k.compromisedAt ? "Compromised" : k.validUntil ? "Retired" : "Active"} /></td></tr>)}
            </tbody></table></section>
        </div>
      )}
      {tab === "batches" && (i.batches.length ? <table className="table card"><thead><tr><th>Month</th><th>Batches recorded</th></tr></thead><tbody>{i.batches.map((b: any) => <tr key={b.month}><td>{b.month}</td><td>{b.count}</td></tr>)}</tbody></table> : <Empty>No batches yet. Only counts are ever shown here, never what a batch contains.</Empty>)}
    </>
  );
}

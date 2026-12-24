"use client";
import { Check } from "lucide-react";
import { useState } from "react";
import { Gate } from "@/components/shell";
import { Button, Empty, Field, Hash, Issuer, Loading, Modal, Notice, Pill, Tabs, TxButton } from "@/components/ui";
import { api, sentence, when } from "@/lib/api";
import { WalletConnect } from "@/components/wallet-connect";
import { useApp, useLoad, type Tx } from "@/lib/app";

type Reason = { category: string; narrative: string; sensitive: boolean };
function ReasonFields({ value, onChange }: { value: Reason; onChange: (r: Reason) => void }) {
  const { config } = useApp();
  return (
    <>
      <Field label="Reason">{(id) => <select id={id} className="field" value={value.category} onChange={(e) => onChange({ ...value, category: e.target.value })}>{config.reasons.map((r) => <option key={r} value={r}>{sentence(r)}</option>)}</select>}</Field>
      <Field label="Explanation" hint="At least 20 characters. This is public, and its fingerprint goes on-chain. Don't name individuals.">{(id) => <textarea id={id} className="field h-24" value={value.narrative} onChange={(e) => onChange({ ...value, narrative: e.target.value })} />}</Field>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={value.sensitive} onChange={(e) => onChange({ ...value, sensitive: e.target.checked })} />Show only the category publicly, because the details could identify someone</label>
    </>
  );
}
const localNow = (ms = Date.now()) => new Date(ms - new Date(ms).getTimezoneOffset() * 60_000).toISOString().slice(0, 19);

function Review({ app, onClose, reload }: { app: any; onClose: () => void; reload: () => unknown }) {
  const { config } = useApp();
  const [types, setTypes] = useState<string[]>(app.schema_ids);
  const [reason, setReason] = useState<Reason>({ category: "ACCREDITATION_VERIFIED", narrative: "", sensitive: false });
  const ready = reason.narrative.trim().length >= 20;
  return (
    <Modal title={`Review ${app.legal_name}`} onClose={onClose}>
      <div className="space-y-4">
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          <div><dt className="text-muted">Domain (ownership confirmed)</dt><dd>{app.domain}</dd></div>
          <div><dt className="text-muted">Admin wallet</dt><dd><Hash value={app.admin_address} /></dd></div>
        </dl>
        <div><p className="mb-1 text-sm font-medium">Evidence</p><ul className="space-y-1 text-sm">{app.evidence.map((e: any, i: number) => <li key={e.sha256} className="flex flex-wrap items-center gap-2"><a className="link" href={`/v1/council/evidence/${app.files[i]?.id}`}>{e.name}</a><span className="text-muted">fingerprint <Hash value={e.sha256} /></span></li>)}</ul></div>
        <fieldset><legend className="mb-1 text-sm font-medium">Allow them to issue</legend>{app.schema_ids.map((t: string) => <label key={t} className="flex items-center gap-2 py-1"><input type="checkbox" checked={types.includes(t)} onChange={(e) => setTypes(e.target.checked ? [...types, t] : types.filter((x) => x !== t))} />{config.types.find((x) => x.name === t)?.title}</label>)}</fieldset>
        <ReasonFields value={reason} onChange={setReason} />
        <div className="flex flex-wrap gap-2">
          <TxButton disabled={!ready || !types.length} success="Proposed. Another Council member must approve it." prepare={() => api(`/council/applications/${app.id}/propose`, { reason, types })} done={() => { reload(); onClose(); }}>Propose approval</TxButton>
          <Button kind="danger" disabled={!ready} onClick={async () => { await api(`/council/applications/${app.id}/reject`, { reason }); await reload(); onClose(); }}>Reject</Button>
        </div>
      </div>
    </Modal>
  );
}
const ISSUER_ACTIONS = [["SUSPEND_ISSUER", "Suspend"], ["REINSTATE_ISSUER", "Reinstate"], ["REVOKE_ISSUER", "Revoke authorization"], ["ADD_SCOPE", "Allow a credential type"], ["REMOVE_SCOPE", "Remove a credential type"], ["COMPROMISE_KEY", "Record a key compromise"], ["ROTATE_ADMIN", "Change admin wallet"]] as const;
const MEMBER_ACTIONS = [["ADD_COUNCIL_MEMBER", "Add a member"], ["REMOVE_COUNCIL_MEMBER", "Remove a member"], ["SET_THRESHOLD", "Change how many must approve"]] as const;

function ProposeForm({ kind, reload, council }: { kind: "issuer" | "member"; reload: () => unknown; council: any }) {
  const { config } = useApp();
  const list = useLoad<any>(kind === "issuer" ? "/explorer/issuers" : null);
  const actions = kind === "issuer" ? ISSUER_ACTIONS : MEMBER_ACTIONS;
  const [action, setAction] = useState<string>(actions[0][0]);
  const [issuer, setIssuer] = useState(""), [type, setType] = useState(config.types[0].name), [key, setKey] = useState(""), [at, setAt] = useState(localNow()), [address, setAddress] = useState(""), [threshold, setThreshold] = useState(council.threshold);
  const [reason, setReason] = useState<Reason>({ category: kind === "issuer" ? "FRAUD_INVESTIGATION" : "ADMINISTRATIVE", narrative: "", sensitive: false });
  const issuerId = issuer || list.data?.issuers[0]?.issuerId;
  const detail = useLoad<any>(action === "COMPROMISE_KEY" && issuerId ? `/explorer/issuers/${issuerId}` : null);
  const needsTime = action === "REVOKE_ISSUER" || action === "COMPROMISE_KEY", needsType = action.endsWith("_SCOPE");
  const needsAddress = action === "ROTATE_ADMIN" || action.endsWith("_MEMBER");
  const prepare = (): Promise<{ tx: Tx }> => api("/council/proposals", {
    action, reason, ...(kind === "issuer" && { issuerId }), ...(needsType && { type }), ...(action === "COMPROMISE_KEY" && { keyId: key || detail.data?.keys[0]?.keyId }),
    ...(needsTime && { at: Math.min(Math.floor(new Date(at).getTime() / 1000), Math.floor(Date.now() / 1000)) }), ...(needsAddress && { address: address.trim() }), ...(action === "SET_THRESHOLD" && { threshold: Number(threshold) }),
  });
  if (kind === "issuer" && !list.data) return <Loading error={list.error} retry={list.reload} />;
  return (
    <div className="max-w-xl space-y-4">
      <Field label="Action">{(id) => <select id={id} className="field" value={action} onChange={(e) => setAction(e.target.value)}>{actions.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}</Field>
      {kind === "issuer" && <Field label="Issuer">{(id) => <select id={id} className="field" value={issuerId} onChange={(e) => { setIssuer(e.target.value); setKey(""); }}>{list.data.issuers.map((i: any) => <option key={i.issuerId} value={i.issuerId}>{i.name} ({i.domain})</option>)}</select>}</Field>}
      {needsType && <Field label="Credential type">{(id) => <select id={id} className="field" value={type} onChange={(e) => setType(e.target.value)}>{config.types.map((t) => <option key={t.name} value={t.name}>{t.title}</option>)}</select>}</Field>}
      {action === "COMPROMISE_KEY" && <Field label="Signing key">{(id) => <select id={id} className="field font-mono text-sm" value={key || detail.data?.keys[0]?.keyId || ""} onChange={(e) => setKey(e.target.value)}>{detail.data?.keys.map((k: any) => <option key={k.keyId} value={k.keyId}>{k.keyId.slice(0, 18)}… since {when(k.validFrom)}</option>)}</select>}</Field>}
      {needsTime && <Field label={action === "COMPROMISE_KEY" ? "Compromised since" : "Effective from"} hint={action === "COMPROMISE_KEY" ? "Credentials recorded before this moment stay valid. Later ones fail." : "Credentials recorded before this moment keep verifying, with a note."}>{(id) => <input id={id} type="datetime-local" step="1" className="field" value={at} max={localNow()} onChange={(e) => setAt(e.target.value)} />}</Field>}
      {needsAddress && <Field label="Wallet address">{(id) => <input id={id} className="field font-mono text-sm" placeholder="0x…" value={address} onChange={(e) => setAddress(e.target.value)} />}</Field>}
      {action === "SET_THRESHOLD" && <Field label="Approvals required">{(id) => <input id={id} type="number" min={1} max={council.members.length} className="field" value={threshold} onChange={(e) => setThreshold(e.target.value)} />}</Field>}
      <ReasonFields value={reason} onChange={setReason} />
      <TxButton disabled={reason.narrative.trim().length < 20 || (needsAddress && !/^0x[0-9a-fA-F]{40}$/.test(address.trim()))} success="Proposed. It needs more approvals before it takes effect." prepare={prepare} done={() => { setReason({ ...reason, narrative: "" }); return reload(); }}>Propose</TxButton>
    </div>
  );
}
export default function Council() {
  const { me, config } = useApp();
  const { data, error, reload } = useLoad<any>(me.council ? "/council/queue" : null, 5000);
  const [tab, setTab] = useState("proposals"), [open, setOpen] = useState<any>(null);
  if (me.user && !me.council) return (
    <div className="mx-auto max-w-md"><h1 className="mb-1">For Council members</h1>
      <div className="card mt-4 space-y-4"><p>{me.wallet ? "This wallet doesn't hold a Council seat. Switch to the right account in your wallet, then change it here." : "Connect the wallet that holds your Council seat. You'll sign a message, which costs nothing."}</p><WalletConnect /></div></div>
  );
  if (!me.council) return <Gate ok={false} title="For Council members" text="Sign in and connect a wallet that holds a Council seat.">{null}</Gate>;
  if (!data) return <Loading error={error} retry={reload} />;
  const { council, proposals, applications } = data;
  const pending = proposals.filter((p: any) => !p.executed && p.expiresAt > data.now), past = proposals.filter((p: any) => p.executed || p.expiresAt <= data.now);
  const waiting = applications.filter((a: any) => a.status === "submitted");
  const seat = (a: string) => (a === me.wallet ? "you" : `${a.slice(0, 8)}…${a.slice(-4)}`);
  return (
    <>
      <h1 className="mb-1">Governance Council</h1>
      <p className="mb-6 text-muted">{council.members.length} members. Any {council.threshold} must approve before anything changes, and the contract enforces it.</p>
      <Tabs value={tab} onChange={setTab} tabs={[{ id: "proposals", label: "Proposals", count: pending.filter((p: any) => !p.approvedBy.includes(me.wallet)).length }, { id: "applications", label: "Applications", count: waiting.length }, { id: "issuer", label: "Act on an issuer" }, { id: "members", label: "Membership" }]} />
      {tab === "proposals" && (
        <>
          {!pending.length ? <Empty>Nothing is waiting for a decision.</Empty> : <ul className="space-y-3">{pending.map((p: any) => {
            const mine = p.approvedBy.includes(me.wallet), full = p.approvals >= council.threshold;
            return (
              <li key={p.id} className="card" data-testid="proposal">
                <div className="flex flex-wrap items-start justify-between gap-3"><div><h2>{p.summary}</h2><p className="text-sm text-muted">Proposal #{p.id} by {seat(p.proposer)}, {when(p.createdAt)}. Expires {when(p.expiresAt)}.</p></div>
                  <span className="text-sm font-semibold" aria-label={`${p.approvals} of ${council.threshold} approvals`}>{p.approvals} of {council.threshold} approvals</span></div>
                {p.reason ? <p className="my-3 max-w-2xl text-sm"><b>{sentence(p.reason.category)}.</b> {p.reason.narrative}</p> : <div className="my-3"><Notice>The reason behind this proposal isn&apos;t on this server. Only its fingerprint is known: <Hash value={p.reasonHash} /></Notice></div>}
                {full ? <TxButton prepare={() => api(`/council/proposals/${p.id}/execute`, {})} done={reload} success="Done. The change is live on-chain.">Put into effect</TxButton>
                  : mine ? <p className="flex items-center gap-1 text-sm text-seal"><Check className="size-4" />You approved this. Waiting for another member.</p>
                  : <TxButton prepare={() => api(`/council/proposals/${p.id}/approve`, {})} done={reload} success="Your approval is recorded on-chain.">Approve</TxButton>}
              </li>); })}</ul>}
          {!!past.length && <details className="mt-8"><summary className="font-semibold">Earlier proposals ({past.length})</summary><ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-white">{past.map((p: any) => <li key={p.id} className="flex flex-wrap justify-between gap-2 px-4 py-3 text-sm"><span>#{p.id} {p.summary}</span><span className="text-muted">{p.executed ? "In effect" : "Expired"} · {when(p.createdAt)}</span></li>)}</ul></details>}
        </>
      )}
      {tab === "applications" && (!applications.length ? <Empty>No applications yet.</Empty> : <ul className="space-y-3">{applications.map((a: any) => <li key={a.id} className="card flex flex-wrap items-center gap-4"><div className="flex-1 basis-64"><Issuer name={a.legal_name} domain={a.domain} /><p className="text-sm text-muted">Asks to issue: {a.schema_ids.map((t: string) => config.types.find((x) => x.name === t)?.title).join(", ")}</p></div><Pill value={a.status} />{a.status === "submitted" && (pending.some((p: any) => p.issuerId === a.issuer_id) ? <span className="text-sm text-muted">Approval proposed</span> : <Button small onClick={() => setOpen(a)}>Review</Button>)}</li>)}</ul>)}
      {tab === "issuer" && <ProposeForm key="i" kind="issuer" reload={reload} council={council} />}
      {tab === "members" && <div className="grid gap-8 lg:grid-cols-2"><section><h2 className="mb-3">Seats</h2><ul className="space-y-2">{council.members.map((m: string) => <li key={m} className="flex items-center gap-2"><Hash value={m} />{m === me.wallet && <span className="text-sm text-muted">you</span>}</li>)}</ul></section><section><h2 className="mb-1">Propose a change</h2><p className="mb-4 text-sm text-muted">Membership changes also wait for a safety delay after approval.</p><ProposeForm key="m" kind="member" reload={reload} council={council} /></section></div>}
      {open && <Review app={open} onClose={() => setOpen(null)} reload={reload} />}
    </>
  );
}

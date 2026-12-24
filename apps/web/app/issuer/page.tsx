"use client";
import { useState } from "react";
import { CreateOrg, Onboarding } from "@/components/onboarding";
import { Gate } from "@/components/shell";
import { Button, Empty, Field, Hash, Loading, Modal, Notice, Pill, Tabs, TxButton } from "@/components/ui";
import { WalletConnect } from "@/components/wallet-connect";
import { api, sentence, when } from "@/lib/api";
import { useApp, useLoad, type Org } from "@/lib/app";

export default function IssuerPage() {
  const { me } = useApp();
  const org = me.orgs?.find((o) => o.kind === "issuer");
  return <Gate ok={!!me.user} title="For issuers" text="Sign in to register your organization or issue credentials.">{org ? <Console key={org.id} org={org} /> : <CreateOrg kind="issuer" />}</Gate>;
}
type P = { d: any; base: string; reload: () => Promise<void>; admin: boolean };

function Console({ org }: { org: Org }) {
  const { me } = useApp();
  const base = `/issuers/${org.issuer_id}`;
  const [tab, setTab] = useState("issue"), [find, setFind] = useState("");
  const { data: d, error, reload } = useLoad<any>(`${base}/dashboard${find ? `?q=${encodeURIComponent(find)}` : ""}`, 5000);
  const [last, setLast] = useState<any>(null);
  if (d && d !== last) setLast(d);
  const v = d ?? last;
  if (!v) return <Loading error={error} retry={reload} />;
  if (v.status === "NONE") return <Onboarding issuerId={org.issuer_id!} />;
  const admin = org.roles.includes("issuer_admin"), p: P = { d: v, base, reload, admin };
  const pending = v.lists.reduce((n: number, l: any) => n + l.pending, 0);
  return (
    <>
      <div className="mb-1 flex flex-wrap items-center gap-3"><h1>{v.name}</h1><Pill value={v.status} /></div>
      <p className="mb-5 text-muted">{v.domain}</p>
      {v.status !== "ACTIVE" && <div className="mb-5"><Notice tone={v.status === "REVOKED" ? "danger" : "amber"}>{v.status === "REVOKED" ? "Your authorization has ended, so you can't issue or publish." : "Your organization is suspended, so issuing and publishing are paused."} You can still revoke credentials you issued before.</Notice></div>}
      {admin && !me.wallet && <div className="card mb-5"><p className="mb-3">Connect the admin wallet to publish batches and manage keys.</p><WalletConnect /></div>}
      {admin && me.wallet && me.wallet !== v.admin && <div className="mb-5"><Notice>This wallet isn&apos;t the registered admin (<Hash value={v.admin} />), so on-chain actions will be refused.</Notice></div>}
      <dl className="mb-6 flex flex-wrap gap-x-10 gap-y-3">{[["Waiting for the holder", v.counts.invited], ["Ready to publish", v.counts.signed], ["Published", v.counts.anchored], ["Revoked", v.counts.revoked]].map(([l, n]) => <div key={l as string}><dt className="text-sm text-muted">{l}</dt><dd className="text-2xl font-bold tabular-nums">{n}</dd></div>)}</dl>
      <Tabs value={tab} onChange={setTab} tabs={[{ id: "issue", label: "Issue" }, { id: "credentials", label: "Credentials", count: v.counts.signed + pending }, { id: "templates", label: "Templates" }, { id: "batches", label: "Batches" }, { id: "keys", label: "Keys" }, ...(admin ? [{ id: "team", label: "Team and log" }] : [])]} />
      {tab === "issue" && <Issue {...p} />}
      {tab === "credentials" && <Credentials {...p} find={find} setFind={setFind} />}
      {tab === "templates" && <Templates {...p} />}
      {tab === "batches" && <Batches {...p} />}
      {tab === "keys" && <Keys {...p} />}
      {tab === "team" && <Team {...p} />}
    </>
  );
}
function Issue({ d, base, reload }: P) {
  const { config } = useApp();
  const [tid, setTid] = useState(""), [mode, setMode] = useState<"one" | "csv">("one");
  const [email, setEmail] = useState(""), [reference, setRef] = useState(""), [claims, setClaims] = useState<Record<string, string>>({}), [csv, setCsv] = useState(""), [out, setOut] = useState<any>(null);
  const t = d.templates.find((x: any) => x.id === tid) ?? d.templates[0];
  if (!t) return <Empty>Create a template first. It fixes the credential&apos;s name and which details holders can hide.</Empty>;
  const type = config.types.find((x) => x.vct === t.vct)!;
  const header = ["email", "reference", ...type.claims.map((c) => c.key)];
  const example = `${header.join(",")}\nsneha@student.example,REF-001,${type.claims.map((c) => c.example).join(",")}\n`;
  const off = d.status !== "ACTIVE";
  const send = async () => {
    const r = mode === "one" ? { issued: [await api(`${base}/templates/${t.id}/credentials`, { email, reference, claims })], errors: [] } : await api(`${base}/templates/${t.id}/csv`, { csv });
    setOut(r); setEmail(""); setRef(""); setClaims({}); setCsv(""); await reload();
  };
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[3fr_2fr]">
      <div className="space-y-4">
        <Field label="Template">{(id) => <select id={id} className="field" value={t.id} onChange={(e) => { setTid(e.target.value); setClaims({}); }}>{d.templates.map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}</Field>
        <div className="flex gap-4" role="radiogroup" aria-label="How many">{([["one", "One person"], ["csv", "Many, from a CSV"]] as const).map(([v, l]) => <label key={v} className="flex items-center gap-2"><input type="radio" name="mode" checked={mode === v} onChange={() => setMode(v)} />{l}</label>)}</div>
        {mode === "one" ? (
          <div className="grid gap-4 sm:grid-cols-2" onKeyDown={(e) => { if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") document.getElementById("send-invite")?.click(); }}>
            <Field label="Holder's email">{(id) => <input id={id} type="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
            <Field label="Your reference" hint="For your own records, such as a roll number">{(id) => <input id={id} className="field" value={reference} onChange={(e) => setRef(e.target.value)} />}</Field>
            {type.claims.map((c) => <Field key={c.key} label={c.required ? c.label : `${c.label} (optional)`}>{(id) => <input id={id} className="field" type={c.kind === "date" ? "date" : "text"} inputMode={c.kind === "number" ? "decimal" : undefined} placeholder={c.kind === "date" ? undefined : c.example} value={claims[c.key] ?? ""} onChange={(e) => setClaims({ ...claims, [c.key]: e.target.value })} />}</Field>)}
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm">Up to 500 rows. <a className="link" download={`${type.name}.csv`} href={`data:text/csv;charset=utf-8,${encodeURIComponent(example)}`}>Download an example file</a></p>
            <input type="file" accept=".csv,text/csv" aria-label="CSV file" className="field" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setCsv(await f.text()); }} />
            <textarea aria-label="CSV rows" className="field h-40 font-mono text-xs" placeholder={example} value={csv} onChange={(e) => setCsv(e.target.value)} spellCheck={false} />
          </div>
        )}
        <Button id="send-invite" disabled={off || (mode === "one" ? !email || !reference : !csv.trim())} onClick={send}>{mode === "one" ? "Create invite" : "Create invites"}</Button>
      </div>
      <aside className="card space-y-3">
        {!out ? <><h2>What happens next</h2><ol className="list-decimal space-y-1 pl-5 text-sm"><li>The holder gets a private link that works for 7 days.</li><li>They claim it with the same email. Only then is it signed, to a key on their device.</li><li>You publish the batch, which records a fingerprint on-chain.</li></ol><p className="text-sm text-muted">The values you type are encrypted, and erased here once the holder claims them.</p></> : (
          <><h2>{out.issued.length} invite{out.issued.length === 1 ? "" : "s"} created</h2>
            {out.issued.some((i: any) => i.claimUrl) && <p className="text-sm text-muted">These can&apos;t be emailed from here, so send each link yourself.</p>}
            <ul className="max-h-80 space-y-2 overflow-auto">{out.issued.map((i: any) => <li key={i.id} className="text-sm"><b>{i.reference}</b> {i.claimUrl ? <span data-testid="claim-url" data-url={i.claimUrl}><a className="link" href={i.claimUrl}>Claim link</a> <Hash value={i.claimUrl} /></span> : "is on its way by email"}</li>)}</ul>
            {!!out.errors.length && <div role="alert"><p className="font-medium text-danger">{out.errors.length} row{out.errors.length === 1 ? "" : "s"} skipped</p><ul className="list-disc pl-5 text-sm">{out.errors.map((e: any) => <li key={e.line}>Line {e.line}: {e.reasons.join(". ")}</li>)}</ul></div>}</>
        )}
      </aside>
    </div>
  );
}
function PublishPanel({ d, base, reload, admin }: P) {
  const { sendTx, toast } = useApp();
  const waiting = d.lists.filter((l: any) => l.needsPublish), changes = d.lists.reduce((n: number, l: any) => n + l.pending, 0);
  if (!admin) return null;
  // Lists go first: a credential whose status can't be checked wouldn't verify.
  const publishLists = async (lists: any[]) => { for (const l of lists) { const { tx } = await api(`${base}/status-lists/${l.purpose}/prepare`, {}); await sendTx(tx); } };
  return (
    <div className="mb-5 space-y-3">
      {!!d.counts.signed && d.status === "ACTIVE" && <div className="card flex flex-wrap items-center gap-4"><p className="flex-1"><b>{d.counts.signed} claimed credential{d.counts.signed === 1 ? " is" : "s are"} ready.</b> They won&apos;t verify until you publish them.</p><Button onClick={async () => { await publishLists(d.lists.filter((l: any) => !l.version)); const b = await api(`${base}/batches/prepare`, {}); await sendTx(b.tx); await reload(); toast(`Published ${b.count} credential${b.count === 1 ? "" : "s"}.${b.skipped ? ` ${b.skipped} signed with an inactive key must be issued again.` : ""}`); }}>Publish batch</Button></div>}
      {!!waiting.length && <div className="card flex flex-wrap items-center gap-4 border-amber/50"><p className="flex-1">{changes ? <><b>{changes} status change{changes === 1 ? "" : "s"} not live yet.</b> Verifiers see {changes === 1 ? "it" : "them"} once you publish.</> : "Your status lists haven't been published yet."}</p><Button onClick={async () => { await publishLists(waiting); await reload(); toast("Status changes are live."); }}>Publish status changes</Button></div>}
    </div>
  );
}
const recState = (r: any) => (r.revoked ? "Revoked" : r.suspended ? "Suspended" : r.state === "anchored" ? "Published" : r.state === "signed" ? "Ready to publish" : new Date(r.claim_expires) < new Date() ? "Invite expired" : r.mail_state === "failed" ? "Email failed" : r.mail_state === "retrying" ? "Email delayed" : "Waiting for holder");
function Credentials(p: P & { find: string; setFind: (s: string) => void }) {
  const { d, base, reload, find, setFind } = p;
  const { config, toast } = useApp();
  const [act, setAct] = useState<{ r: any; action: "revoke" | "suspend" | "unsuspend" } | null>(null), [reason, setReason] = useState(config.statusReasons[0]), [link, setLink] = useState("");
  return (
    <>
      <PublishPanel {...p} />
      <Reissues base={base} reload={reload} showLink={setLink} />
      <input type="search" className="field mb-4 max-w-sm" placeholder="Find by reference" aria-label="Find by reference" value={find} onChange={(e) => setFind(e.target.value)} />
      {!d.records.length ? <Empty>{find ? "No credentials match." : "Nothing issued yet. Start from the Issue tab."}</Empty> : (
        <div className="card overflow-x-auto p-0"><table className="table"><thead><tr><th>Reference</th><th>Holder</th><th>Template</th><th>Status</th><th>Signed</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
          {d.records.map((r: any) => <tr key={r.id}><td className="font-medium">{r.reference}</td><td>{r.holder_hint}</td><td>{r.template}</td><td><Pill value={recState(r)} />{r.status_reason && (r.revoked || r.suspended) && <span className="ml-2 text-xs text-muted">{sentence(r.status_reason)}</span>}</td><td className="whitespace-nowrap">{when(r.signed_at)}</td>
            <td className="whitespace-nowrap text-right">{r.state === "invited" ? <Button small kind="quiet" onClick={async () => { const x = await api(`${base}/credentials/${r.id}/resend`, {}); if (x.claimUrl) setLink(x.claimUrl); else toast("A new invite is on its way by email."); await reload(); }}>{r.mail_state ? "Send again" : "New link"}</Button> : !r.revoked && <><Button small kind="quiet" onClick={() => setAct({ r, action: r.suspended ? "unsuspend" : "suspend" })}>{r.suspended ? "Lift suspension" : "Suspend"}</Button><Button small kind="quiet" className="text-danger" onClick={() => setAct({ r, action: "revoke" })}>Revoke</Button></>}</td></tr>)}
        </tbody></table></div>
      )}
      {act && <Modal title={{ revoke: "Revoke this credential?", suspend: "Suspend this credential?", unsuspend: "Lift this suspension?" }[act.action]} onClose={() => setAct(null)}>
        <div className="space-y-4"><p>{act.action === "revoke" ? `${act.r.reference} will permanently stop verifying. This can't be undone.` : act.action === "suspend" ? `${act.r.reference} will show as suspended until you lift it.` : `${act.r.reference} will verify normally again.`} It takes effect once you publish the change.</p>
          <Field label="Reason" hint="The holder sees this.">{(id) => <select id={id} className="field" value={reason} onChange={(e) => setReason(e.target.value)}>{config.statusReasons.map((r) => <option key={r} value={r}>{sentence(r)}</option>)}</select>}</Field>
          <Button kind={act.action === "revoke" ? "danger" : "primary"} onClick={async () => { await api(`${base}/credentials/${act.r.id}/status`, { action: act.action, reason }); await reload(); setAct(null); }}>{{ revoke: "Revoke credential", suspend: "Suspend credential", unsuspend: "Lift suspension" }[act.action]}</Button></div></Modal>}
      {link && <Modal title="New claim link" onClose={() => setLink("")}><p className="mb-3 text-sm">Send this to the holder. It replaces any earlier link and lasts 7 days.</p><p className="break-all rounded-lg bg-slate-100 p-3 font-mono text-xs">{link}</p><div className="mt-3"><Hash value={link} /></div></Modal>}
    </>
  );
}
function Templates({ d, base, reload }: P) {
  const { config } = useApp();
  const allowed = config.types.filter((t) => d.scopes.includes(t.name));
  const [typeName, setType] = useState(allowed[0]?.name ?? ""), [name, setName] = useState(""), [achievement, setA] = useState(""), [field, setF] = useState(""), [days, setDays] = useState(""), [fixed, setFixed] = useState<string[]>([]);
  const type = config.types.find((t) => t.name === typeName);
  return (
    <div className="grid items-start gap-8 lg:grid-cols-2">
      <section><h2 className="mb-3">Your templates</h2>{!d.templates.length ? <Empty>No templates yet.</Empty> : <ul className="space-y-3">{d.templates.map((t: any) => <li key={t.id} className="card flex items-start gap-3"><div className="flex-1"><h3>{t.name}</h3><p className="text-sm">{t.achievement}, {t.field}</p><p className="text-sm text-muted">{t.disclosable.length} details the holder can hide. {t.validity_days ? `Expires after ${t.validity_days} days.` : "Doesn't expire."}</p></div><Button small kind="quiet" onClick={async () => { await api(`${base}/templates/${t.id}/archive`, {}); await reload(); }}>Archive</Button></li>)}</ul>}</section>
      <section className="card space-y-4"><h2>New template</h2>
        {!type ? <p className="text-muted">You aren&apos;t currently allowed to issue any type.</p> : <>
          <Field label="Credential type" hint="The Council decides which types you may issue.">{(id) => <select id={id} className="field" value={typeName} onChange={(e) => { setType(e.target.value); setFixed([]); }}>{config.types.map((t) => <option key={t.name} value={t.name} disabled={!allowed.includes(t)}>{t.title}{allowed.includes(t) ? "" : " (Not authorized for this type)"}</option>)}</select>}</Field>
          <Field label="Template name">{(id) => <input id={id} className="field" value={name} onChange={(e) => setName(e.target.value)} />}</Field>
          <Field label={type.achievementLabel}>{(id) => <input id={id} className="field" value={achievement} onChange={(e) => setA(e.target.value)} />}</Field>
          <Field label={type.fieldLabel}>{(id) => <input id={id} className="field" value={field} onChange={(e) => setF(e.target.value)} />}</Field>
          <Field label="Valid for (days)" hint="Leave empty if it never expires.">{(id) => <input id={id} inputMode="numeric" className="field" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, ""))} />}</Field>
          <fieldset><legend className="text-sm font-medium">Holder can hide</legend><p className="mb-1 text-xs text-muted">Anything you untick is always visible to every verifier.</p>{type.claims.map((c) => <label key={c.key} className="flex items-center gap-2 py-0.5 text-sm"><input type="checkbox" checked={!fixed.includes(c.key)} onChange={(e) => setFixed(e.target.checked ? fixed.filter((x) => x !== c.key) : [...fixed, c.key])} />{c.label}</label>)}</fieldset>
          <Button disabled={name.trim().length < 3 || !achievement.trim() || !field.trim()} onClick={async () => { await api(`${base}/templates`, { type: typeName, name, achievement, field, disclosable: type.claims.map((c) => c.key).filter((k) => !fixed.includes(k)), validityDays: days ? Number(days) : null }); setName(""); setA(""); setF(""); setDays(""); await reload(); }}>Create template</Button></>}
      </section>
    </div>
  );
}
function Batches(p: P) {
  const { config } = useApp();
  return <><PublishPanel {...p} />{!p.d.batches.length ? <Empty>No batches published yet.</Empty> : <div className="card overflow-x-auto p-0"><table className="table"><thead><tr><th>Batch</th><th>Credentials</th><th>Root</th><th>Transaction</th><th>Recorded</th></tr></thead><tbody>{p.d.batches.map((b: any) => <tr key={b.chain_batch_id}><td>#{b.chain_batch_id}</td><td>{b.count}</td><td><Hash value={b.root} /></td><td><Hash value={b.tx_hash} link={config.explorerTx ? config.explorerTx + b.tx_hash : null} /></td><td className="whitespace-nowrap">{when(b.anchored_at)}</td></tr>)}</tbody></table></div>}</>;
}
function Keys({ d, base, reload, admin }: P) {
  const [bad, setBad] = useState<any>(null);
  return (
    <>
      <p className="mb-4 max-w-2xl text-sm text-muted">Signing keys are generated and encrypted on the server. To rotate, add a new key first, then retire the old one. Credentials signed with a retired key stay valid.</p>
      {admin && d.status === "ACTIVE" && <div className="mb-4"><TxButton kind="secondary" prepare={() => api(`${base}/keys`, {})} done={reload} success="New key registered. It's used from now on.">Add a signing key</TxButton></div>}
      <div className="card overflow-x-auto p-0"><table className="table"><thead><tr><th>Key</th><th>Valid from</th><th>Until</th><th>State</th><th /></tr></thead><tbody>{d.keys.map((k: any) => { const live = !k.compromisedAt && !k.validUntil; return (
        <tr key={k.keyId}><td><Hash value={k.keyId} /></td><td className="whitespace-nowrap">{when(k.validFrom)}</td><td className="whitespace-nowrap">{when(k.compromisedAt || k.validUntil)}</td><td><Pill value={k.compromisedAt ? "Compromised" : live ? (k.frozen ? "Frozen" : "Active") : "Retired"} /></td><td className="whitespace-nowrap text-right">{admin && live && <TxButton small kind="quiet" prepare={() => api(`${base}/keys/${k.keyId}/retire`, {})} done={reload}>Retire</TxButton>}{admin && !k.compromisedAt && <Button small kind="quiet" className="text-danger" onClick={() => setBad(k)}>Report leaked</Button>}</td></tr>); })}</tbody></table></div>
      {bad && <Modal title="Report this key as leaked?" onClose={() => setBad(null)}><div className="space-y-4"><p>From now on, nothing signed and recorded with this key will verify. Credentials recorded before now stay valid. This can&apos;t be undone.</p><p className="text-sm text-muted">If the leak happened earlier, ask the Council to record an earlier time.</p><TxButton kind="danger" prepare={() => api(`${base}/keys/${bad.keyId}/compromise`, {})} done={() => { reload(); setBad(null); }} success="The key is marked as compromised.">Report as leaked</TxButton></div></Modal>}
    </>
  );
}
function Reissues({ base, reload, showLink }: { base: string; reload: () => Promise<void>; showLink: (u: string) => void }) {
  const { toast } = useApp();
  const r = useLoad<any[]>(`${base}/reissues`, 8000);
  if (!r.data?.length) return null;
  const decide = async (id: string, what: "approve" | "decline") => { const x = await api(`${base}/reissues/${id}/${what}`, {}); await Promise.all([r.reload(), reload()]); if (x.claimUrl) showLink(x.claimUrl); else toast(what === "approve" ? "Approved. The invite is on its way by email." : "Declined."); };
  return (
    <section className="card mb-5"><h2>Requests to reissue</h2><p className="mb-3 text-sm text-muted">These holders lost the device that held the key. Approving sends them the same details again and withdraws the old copy.</p>
      <ul className="divide-y divide-line">{r.data.map((x) => <li key={x.id} className="flex flex-wrap items-center gap-3 py-2" data-testid="reissue"><span className="flex-1"><b>{x.reference}</b> {x.template}, {x.holder_hint}</span><Button small onClick={() => decide(x.id, "approve")}>Approve</Button><Button small kind="quiet" onClick={() => decide(x.id, "decline")}>Decline</Button></li>)}</ul></section>
  );
}
function Team({ base }: P) {
  const { toast } = useApp();
  const [email, setEmail] = useState(""), [role, setRole] = useState("issuer_staff");
  const { data, error, reload } = useLoad<any>(`${base}/audit`), members = useLoad<any[]>(`${base}/members`);
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[1fr_2fr]">
      <section className="card space-y-4"><h2>Add a teammate</h2><Field label="Email">{(id) => <input id={id} type="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
        <Field label="Role">{(id) => <select id={id} className="field" value={role} onChange={(e) => setRole(e.target.value)}><option value="issuer_staff">Staff: issue and revoke</option><option value="issuer_admin">Admin: also publish and manage keys</option></select>}</Field>
        <Button disabled={!email.includes("@")} onClick={async () => { await api(`${base}/members`, { email, role }); setEmail(""); toast("Added. They can sign in with that email."); await Promise.all([reload(), members.reload()]); }}>Add teammate</Button>
        <h2 className="border-t border-line pt-4">People with access</h2><ul className="space-y-2 text-sm">{members.data?.map((m) => <li key={m.id} className="flex items-center gap-2"><span className="min-w-0 flex-1 break-words">{m.email} <span className="text-muted">{m.role === "issuer_admin" ? "Admin" : "Staff"}{m.you && ", you"}</span></span>{!m.you && <Button small kind="quiet" className="text-danger" aria-label={`Remove ${m.email}`} onClick={async () => { await api(`${base}/members/${m.id}/remove`, {}); await Promise.all([reload(), members.reload()]); }}>Remove</Button>}</li>)}</ul></section>
      <section><h2 className="mb-1">Activity log</h2><p className="mb-3 text-sm text-muted">Each entry is chained to the one before it, so edits to past entries can be detected.{data && (data.intact ? " Checked just now: intact." : "")}</p>{data && !data.intact && <div className="mb-3"><Notice tone="danger">This log has been changed outside TrustSeal. Tell whoever runs this server.</Notice></div>}
        {!data ? <Loading error={error} /> : !data.entries.length ? <Empty>No activity yet.</Empty> : <div className="card overflow-x-auto p-0"><table className="table"><thead><tr><th>When</th><th>Action</th><th>Entry fingerprint</th></tr></thead><tbody>{data.entries.map((a: any) => <tr key={a.id}><td className="whitespace-nowrap">{when(a.at)}</td><td>{sentence(a.action.replace(".", " "))}</td><td><Hash value={a.row_hash} /></td></tr>)}</tbody></table></div>}</section>
    </div>
  );
}

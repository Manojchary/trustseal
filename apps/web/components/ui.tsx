"use client";
import { AlertTriangle, Check, CircleHelp, Copy, Loader2, ShieldAlert, ShieldCheck, ShieldQuestion, ShieldX, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { message } from "@/lib/api";
import { homeFor, useApp, type Tx } from "@/lib/app";

const styles = {
  primary: "bg-brand text-white hover:bg-[#172e6e]", secondary: "border border-slate-400 bg-white text-ink hover:bg-slate-50",
  danger: "bg-danger text-white hover:bg-[#991616]", quiet: "text-brand hover:bg-brand-soft",
};
type BtnProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> & { kind?: keyof typeof styles; onClick?: () => unknown; small?: boolean };
/** A button that shows progress while its action runs and reports any failure in plain words. */
export function Button({ kind = "primary", small, onClick, children, disabled, className = "", ...p }: BtnProps) {
  const { toast } = useApp();
  const [busy, setBusy] = useState(false);
  const click = async () => {
    if (!onClick || busy) return;
    setBusy(true);
    try { await onClick(); } catch (e) { toast(message(e), true); } finally { setBusy(false); }
  };
  return (
    <button type={onClick ? "button" : "submit"} data-main={kind === "primary" ? "" : undefined} {...p} disabled={disabled || busy} aria-busy={busy} onClick={onClick ? click : undefined}
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:opacity-55 ${small ? "min-h-9 px-3 text-sm" : "min-h-11 px-4"} ${styles[kind]} ${className}`}>
      {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}{children}
    </button>
  );
}
/** Prepares a transaction, asks the wallet to sign it, waits for confirmation, then refreshes. */
export function TxButton({ prepare, done, children, success, ...p }: { prepare: () => Promise<{ tx: Tx }>; done?: () => unknown; success?: string } & Omit<BtnProps, "onClick">) {
  const { sendTx, toast } = useApp();
  return <Button {...p} onClick={async () => { const { tx } = await prepare(); await sendTx(tx); await done?.(); toast(success ?? "Confirmed on-chain."); }}>{children}</Button>;
}
const tones: Record<string, string> = {
  ACTIVE: "bg-seal-soft text-seal", VALID: "bg-seal-soft text-seal", Ready: "bg-seal-soft text-seal", Active: "bg-seal-soft text-seal", approved: "bg-seal-soft text-seal", "Expiring soon": "bg-amber-soft text-amber", "View only here": "bg-amber-soft text-amber", "No longer valid": "bg-danger-soft text-danger", Published: "bg-seal-soft text-seal",
  SUSPENDED: "bg-amber-soft text-amber", VALID_WITH_WARNINGS: "bg-amber-soft text-amber", Suspended: "bg-amber-soft text-amber",
  REVOKED: "bg-danger-soft text-danger", INVALID: "bg-danger-soft text-danger", Revoked: "bg-danger-soft text-danger", Expired: "bg-danger-soft text-danger", Compromised: "bg-danger-soft text-danger", rejected: "bg-danger-soft text-danger",
};
const names: Record<string, string> = { ACTIVE: "Active", SUSPENDED: "Suspended", REVOKED: "Revoked", NONE: "Not authorized", VALID: "Verified", VALID_WITH_WARNINGS: "Verified, with notes", INVALID: "Not valid", UNABLE_TO_VERIFY: "Couldn't check", submitted: "Under review", approved: "Approved", rejected: "Rejected" };
export function Pill({ value }: { value: string }) {
  const tone = tones[value] ?? "bg-slate-100 text-slate-600";
  const Icon = tone.includes("seal") ? Check : tone.includes("amber") ? AlertTriangle : tone.includes("danger") ? X : CircleHelp;
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${tone}`}><Icon className="size-3" aria-hidden />{names[value] ?? value}</span>;
}
export function Hash({ value, link }: { value: string; link?: string | null }) {
  const [ok, setOk] = useState(false);
  const short = value.length > 16 ? `${value.slice(0, 8)}…${value.slice(-4)}` : value;
  return (
    <span className="inline-flex items-center gap-1 font-mono text-[13px]">
      {link ? <a className="link" href={link} target="_blank" rel="noreferrer" title={value}>{short}</a> : <span title={value}>{short}</span>}
      <button type="button" aria-label={ok ? "Copied" : "Copy"} className="rounded p-1 text-quiet hover:bg-slate-100" onClick={() => navigator.clipboard.writeText(value).then(() => { setOk(true); setTimeout(() => setOk(false), 1500); })}>
        {ok ? <Check className="size-3.5 text-seal" /> : <Copy className="size-3.5" />}
      </button>
    </span>
  );
}
export function Issuer({ name, domain, status }: { name: string; domain: string; status?: string }) {
  return <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1"><span className="font-semibold">{name}</span><span className="text-sm text-muted">{domain}</span>{status && <Pill value={status} />}</span>;
}
export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return <div className="rounded-xl border border-dashed border-slate-300 px-6 py-10 text-center text-muted"><p className="mx-auto max-w-md">{children}</p>{action && <div className="mt-4">{action}</div>}</div>;
}
/** The way out of a page that can't be shown. */
export function HomeLink() {
  const { me } = useApp(), href = me.user ? homeFor(me) : "/";
  return <Link className="link" href={href}>{href === "/wallet" ? "Go to my wallet" : "Go to my home page"}</Link>;
}
export function Loading({ error, retry }: { error?: any; retry?: () => unknown }) {
  // Trying again can't find something that isn't there, so offer a way out instead.
  if (error?.status === 404) return <div className="card border-danger/40" role="alert"><p className="mb-3">{message(error)}</p><HomeLink /></div>;
  if (error) return <div className="card border-danger/40" role="alert"><p className="mb-3">{message(error)}</p>{retry && <Button kind="secondary" small onClick={retry}>Try again</Button>}</div>;
  return <div role="status" aria-label="Loading" className="space-y-3">{[1, 2, 3].map((i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-200/60" />)}</div>;
}
export function Notice({ tone = "amber", children }: { tone?: "amber" | "danger" | "brand" | "seal"; children: ReactNode }) {
  const c = { amber: "bg-amber-soft text-amber border-amber/30", danger: "bg-danger-soft text-danger border-danger/30", brand: "bg-brand-soft text-brand border-brand/20", seal: "bg-seal-soft text-seal border-seal/30" }[tone];
  return <div className={`rounded-lg border px-4 py-3 text-sm ${c}`}>{children}</div>;
}
export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return <div><label htmlFor={id} className="mb-1 block text-sm font-medium">{label}</label>{children(id)}{hint && !error && <p className="mt-1 text-xs text-muted">{hint}</p>}{error && <p className="mt-1 text-xs text-danger" role="alert">{error}</p>}</div>;
}
/** Pressing Enter in a field does what the form's main button does. */
export function Form({ children, className }: { children: ReactNode; className?: string }) {
  return <form noValidate className={className} onSubmit={(e) => { e.preventDefault(); e.currentTarget.querySelector<HTMLButtonElement>("[data-main]")?.click(); }}>{children}<button type="submit" hidden aria-hidden="true" tabIndex={-1} /></form>; // browsers ignore Enter in a form with several fields unless it has a submit button
}
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); }, []);
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }} aria-label={title} className="m-auto w-[min(34rem,calc(100vw-2rem))] rounded-xl p-0 backdrop:bg-ink/40">
      <div className="p-6"><div className="mb-4 flex items-start justify-between gap-4"><h2>{title}</h2><button type="button" aria-label="Close" className="rounded p-1 hover:bg-slate-100" onClick={onClose}><X className="size-5" /></button></div>{children}</div>
    </dialog>
  );
}
export function Tabs({ tabs, value, onChange }: { tabs: { id: string; label: string; count?: number }[]; value: string; onChange: (id: string) => void }) {
  return (
    <div role="tablist" className="mb-6 flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map((t) => (
        <button key={t.id} role="tab" type="button" aria-selected={value === t.id} onClick={() => onChange(t.id)}
          className={`min-h-11 whitespace-nowrap border-b-2 px-3 text-sm font-medium ${value === t.id ? "border-brand text-brand" : "border-transparent text-muted hover:text-ink"}`}>
          {t.label}{!!t.count && <span className="ml-1.5 rounded-full bg-brand px-1.5 py-0.5 text-[11px] text-white">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}
const banner = {
  VALID: { c: "border-seal/40 bg-seal-soft text-seal", I: ShieldCheck, t: "Verified" },
  VALID_WITH_WARNINGS: { c: "border-amber/40 bg-amber-soft text-amber", I: ShieldAlert, t: "Verified, with notes" },
  INVALID: { c: "border-danger/40 bg-danger-soft text-danger", I: ShieldX, t: "Not valid" },
  UNABLE_TO_VERIFY: { c: "border-slate-300 bg-slate-100 text-slate-600", I: ShieldQuestion, t: "Couldn't complete the check" },
};
export function ResultBanner({ result, headline, at }: { result: string; headline: string; at?: string }) {
  const b = banner[result as keyof typeof banner] ?? banner.UNABLE_TO_VERIFY;
  return (
    <div className={`flex items-center gap-4 rounded-xl border p-5 ${b.c}`} role="status" aria-live="polite" data-result={result}>
      <b.I className="stamp size-12 shrink-0" strokeWidth={1.75} aria-hidden />
      <div><p className="text-2xl font-bold tracking-tight">{b.t}</p><p className="text-ink">{headline}</p>{at && <p className="mt-1 text-xs text-muted">Checked {at}</p>}</div>
    </div>
  );
}
export const CHECK_LABELS: Record<string, string> = {
  structure: "Data is intact", issuer_signature: "Signed by a registered issuer", holder_binding: "Shared by its owner", anchor: "Recorded when issued", issuer_standing: "Issuer in good standing",
  scope: "Issuer allowed to issue this type", key_window: "Signing key was valid", status: "Not revoked or suspended", validity_and_request: "In date and complete",
};
export function CheckList({ checks, open }: { checks: { id: string; outcome: string; detail: string }[]; open?: boolean }) {
  const passed = checks.filter((c) => c.outcome === "pass").length;
  const look: Record<string, [any, string, string]> = { pass: [Check, "text-seal", "Passed"], warn: [AlertTriangle, "text-amber", "Note"], fail: [X, "text-danger", "Failed"], unable: [CircleHelp, "text-quiet", "Couldn't check"], skipped: [CircleHelp, "text-slate-400", "Not run"] };
  return (
    <details className="card" open={open}>
      <summary className="font-semibold">{passed} of {checks.length} checks passed</summary>
      <ul className="mt-4 space-y-3">
        {checks.map((c) => { const [I, color, label] = look[c.outcome]; return (
          <li key={c.id} className="flex gap-3" data-check={c.id} data-outcome={c.outcome}><I className={`mt-0.5 size-5 shrink-0 ${color}`} aria-label={label} /><div><p className="font-medium">{CHECK_LABELS[c.id]}</p><p className="text-sm text-muted">{c.detail}</p></div></li>); })}
      </ul>
    </details>
  );
}
export function Seal({ className = "size-7" }: { className?: string }) {
  return <svg viewBox="0 0 32 32" className={className} aria-hidden><circle cx="16" cy="16" r="14.5" fill="#1e3a8a" /><circle cx="16" cy="16" r="11" fill="none" stroke="white" strokeWidth="1.25" strokeDasharray="1.6 1.5" /><path d="m11 16.4 3.4 3.4 6.8-7.4" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

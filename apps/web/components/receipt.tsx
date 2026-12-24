"use client";
import { labelOf } from "@trustseal/verify";
import { when } from "@/lib/api";
import { CHECK_LABELS, Pill, Seal } from "./ui";

const word: Record<string, string> = { pass: "Passed", warn: "Passed, with a note", fail: "Failed", unable: "Couldn't check", skipped: "Not run" };
export function Receipt({ r }: { r: any }) {
  const rows: [string, React.ReactNode][] = [["Checked by", r.verifier], ["Purpose", r.purpose], ["Checked on", when(r.verifiedAt)], ["Credential", r.achievement ? `${r.achievement.name}, ${r.achievement.field}` : "Unreadable"],
    ["Issuer", r.issuer.name ? `${r.issuer.name} (${r.issuer.domain})` : "Not in the registry"], ["Details shared", r.sharedDetails.map((k: string) => labelOf(r.vct, k)).join(", ") || "None"], ["Recorded on-chain", r.chain.recordedAt ? `${when(r.chain.recordedAt)}, batch #${r.chain.batchId}, chain ${r.chain.chainId}` : "No"], ["Receipt number", <span key="n" className="font-mono text-[13px]">{r.jti}</span>]];
  return (
    <article className="card print:border-0 print:p-0" data-testid="receipt">
      <header className="mb-5 flex items-center gap-3 border-b border-line pb-4"><Seal className="size-10" /><div className="flex-1"><h1 className="text-xl">Verification receipt</h1><p className="text-sm text-muted">{r.iss}</p></div><Pill value={r.result} /></header>
      <p className="mb-4 font-medium">{r.headline}</p>
      <dl className="mb-6 grid gap-x-6 gap-y-2 sm:grid-cols-[10rem_1fr]">{rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-sm text-muted">{k}</dt><dd>{v}</dd></div>)}</dl>
      <table className="table"><thead><tr><th>Check</th><th>Result</th><th>Detail</th></tr></thead><tbody>{r.checks.map((c: any) => <tr key={c.id}><td>{CHECK_LABELS[c.id]}</td><td className="whitespace-nowrap">{word[c.outcome]}</td><td className="text-muted">{c.detail}</td></tr>)}</tbody></table>
      <p className="mt-5 text-xs text-muted">This records what TrustSeal found at that time. It lists which details were shared, not their values, and a credential can be revoked later. The signed file that comes with it can be checked at {r.iss}/verify.</p>
    </article>
  );
}

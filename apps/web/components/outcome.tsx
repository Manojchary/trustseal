"use client";
import { labelOf } from "@trustseal/verify";
import { when } from "@/lib/api";
import { CheckList, Issuer, ResultBanner } from "./ui";

export function Outcome({ outcome: o, issuer, purged }: { outcome: any; issuer?: { name: string; domain: string } | null; purged?: boolean }) {
  const entries = Object.entries(o.disclosed ?? {});
  return (
    <div className="space-y-4">
      <ResultBanner result={o.result} headline={o.headline} at={when(o.verifiedAt)} />
      {o.issuerId && (
        <section className="card space-y-4">
          <div><p className="text-sm text-muted">Issued by</p>{issuer ? <Issuer {...issuer} status={o.issuerStatus} /> : <p className="font-semibold">An organization that isn&apos;t in the registry</p>}</div>
          {o.achievement && <div><p className="text-sm text-muted">{o.result === "INVALID" ? "What it claims to be" : o.achievement.type}</p><p className="font-semibold">{o.achievement.name}, {o.achievement.field}</p></div>}
          {o.anchoredAt && <div><p className="text-sm text-muted">Recorded on-chain</p><p>{when(o.anchoredAt)} · Batch #{o.batchId}</p></div>}
          {!!entries.length && (
            <div className="border-t border-line pt-4"><p className="mb-2 text-sm text-muted">Details shared{o.result === "INVALID" && " (don't rely on these)"}</p>
              <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">{entries.map(([k, v]) => <div key={k} data-claim={k}><dt className="text-sm text-muted">{labelOf(o.vct, k)}</dt><dd className="font-medium">{String(v)}</dd></div>)}</dl></div>
          )}
          {purged && <p className="text-sm text-muted">The shared details have been deleted, as promised to the holder.</p>}
        </section>
      )}
      <CheckList checks={o.checks} open={o.result !== "VALID"} />
    </div>
  );
}

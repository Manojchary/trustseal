"use client";
import { labelOf } from "@trustseal/verify";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Gate } from "@/components/shell";
import { Empty, Issuer, Loading, Notice, Pill } from "@/components/ui";
import { day, sentence, when } from "@/lib/api";
import { useApp } from "@/lib/app";
import { useWallet } from "@/lib/use-wallet";

export default function Page() { const { me } = useApp(); return <Gate ok={!!me.user} title="Your wallet" text="Sign in to see this credential."><Detail key={me.user?.id} /></Gate>; }
function Detail() {
  const { id } = useParams<{ id: string }>();
  const { cards } = useWallet();
  if (!cards) return <Loading />;
  const x = cards.find((c) => c.recordId === id);
  if (!x) return <Empty action={<Link className="link" href="/wallet">Back to my wallet</Link>}>This credential isn&apos;t on this device.</Empty>;
  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/wallet" className="link text-sm">My wallet</Link>
      <article className="card mt-3 border-t-4 border-t-brand">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3"><div><p className="text-sm text-muted">{x.c.achievement.type}</p><h1>{x.c.achievement.name}</h1><p className="text-lg">{x.c.achievement.field}</p></div><Pill value={x.state} /></div>
        {x.state === "Pending confirmation" && <div className="mb-5"><Notice tone="brand">Waiting for {x.issuer.name} to publish it. You can share it once that&apos;s done; this page updates by itself.</Notice></div>}
        {(x.state === "Revoked" || x.state === "Suspended") && <div className="mb-5"><Notice tone={x.state === "Revoked" ? "danger" : "amber"}>{x.issuer.name} {x.state === "Revoked" ? "revoked" : "suspended"} this{x.live?.changedAt && ` on ${day(x.live.changedAt)}`}{x.live?.reason && `. Reason: ${sentence(x.live.reason)}`}. Contact them if you think it&apos;s a mistake.</Notice></div>}
        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">{Object.entries(x.c.credentialSubject).filter(([k]) => k !== "_sd").map(([k, v]) => <div key={k}><dt className="text-sm text-muted">{labelOf(x.c.vct, k)}</dt><dd className="font-medium">{String(v)}</dd>{!x.hidden.includes(k) && <p className="text-xs text-amber">Always visible when shared</p>}</div>)}</dl>
        <div className="mt-6 border-t border-line pt-4 text-sm"><Issuer {...x.issuer} status={x.live?.issuerStatus} /><p className="mt-1 text-muted">Signed {when(x.c.iat)}. {x.c.exp ? `Expires ${day(x.c.exp)}.` : "Doesn't expire."}{x.anchor && ` Recorded in batch #${x.anchor.batchId}.`}</p></div>
      </article>
      <p className="mt-5 text-sm text-muted">To share it, scan the verifier&apos;s QR with your camera or open the link they send. You choose which details go.</p>
    </div>
  );
}

"use client";
import { labelOf } from "@trustseal/verify";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { ShareLink } from "@/components/share-link";
import { Gate } from "@/components/shell";
import { Button, Empty, Issuer, Loading, Notice, Pill } from "@/components/ui";
import { api, day, sentence, when } from "@/lib/api";
import { useApp } from "@/lib/app";
import { forget, usable } from "@/lib/holder";
import { useWallet } from "@/lib/use-wallet";

export default function Page() { const { me } = useApp(); return <Gate ok={!!me.user} title="Your wallet" text="Sign in to see this credential."><Detail key={me.user?.id} /></Gate>; }
function Detail() {
  const { id } = useParams<{ id: string }>();
  const { cards, reload } = useWallet();
  const { me, config, toast } = useApp();
  const router = useRouter();
  const [sharing, setSharing] = useState(false);
  if (!cards) return <Loading />;
  const x = cards.find((c) => c.recordId === id);
  if (!x) return <Empty action={<Link className="link" href="/wallet">Back to my wallet</Link>}>This credential isn&apos;t on this device.</Empty>;
  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/wallet" className="link text-sm">My wallet</Link>
      <article className="card mt-3 border-t-4 border-t-brand">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3"><div><p className="text-sm text-muted">{x.c.achievement.type}</p><h1>{x.c.achievement.name}</h1><p className="text-lg">{x.c.achievement.field}</p></div><Pill value={x.state} /></div>
        {x.state === "Pending confirmation" && <div className="mb-5"><Notice tone="brand">Waiting for {x.issuer.name} to publish it. You can share it once that&apos;s done; this page updates by itself.</Notice></div>}
        {x.state === "Expiring soon" && <div className="mb-5"><Notice>This expires on {day(x.c.exp)}. Ask {x.issuer.name} about renewing it.</Notice></div>}
        {(x.state === "View only here" || x.state === "No longer valid") && <div className="mb-5"><Notice tone={x.state === "No longer valid" ? "danger" : "amber"}>
          <p className="mb-2">{x.state === "View only here" ? "This copy came from your backup. Its key stayed on the old device, so you can see it here but not share it." : x.live?.ended === "key" ? `${x.issuer.name}'s signing key was compromised before this was issued, so verifiers will reject it. That isn't your fault.` : `${x.issuer.name} had lost its authorization before this was issued, so verifiers will reject it.`}</p>
          {x.live?.ended === "issuer" ? null : x.live?.reissue === "open" ? <p className="font-medium">You asked {x.issuer.name} for a new one. You&apos;ll get a new invite once they approve.</p> : x.live?.reissue === "approved" ? <p className="font-medium">{x.issuer.name} approved a new one. Look for the new invite.</p>
            : <><Button small onClick={async () => { await api(`/wallet/credentials/${x.recordId}/reissue`, { sdJwt: x.sdJwt }); await reload(); toast("Sent. You'll get a new invite once they approve."); }}>Ask for a new one</Button>{x.live?.reissue === "declined" && <p className="mt-2">Your last request was declined. Contact them before asking again.</p>}<p className="mt-2 text-xs">This sends {x.issuer.name} the details in this credential again.</p></>}
        </Notice></div>}
        {(x.state === "Revoked" || x.state === "Suspended") && <div className="mb-5"><Notice tone={x.state === "Revoked" ? "danger" : "amber"}>{x.issuer.name} {x.state === "Revoked" ? "revoked" : "suspended"} this{x.live?.changedAt && ` on ${day(x.live.changedAt)}`}{x.live?.reason && `. Reason: ${sentence(x.live.reason)}`}. Contact them if you think it&apos;s a mistake.</Notice></div>}
        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">{Object.entries(x.c.credentialSubject).filter(([k]) => k !== "_sd").map(([k, v]) => <div key={k}><dt className="text-sm text-muted">{labelOf(x.c.vct, k)}</dt><dd className="font-medium">{String(v)}</dd>{!x.hidden.includes(k) && <p className="text-xs text-amber">Always visible when shared</p>}</div>)}</dl>
        <div className="mt-6 border-t border-line pt-4 text-sm"><Issuer {...x.issuer} status={x.live?.issuerStatus} /><p className="mt-1 text-muted">Signed {when(x.c.iat)}. {x.c.exp ? `Expires ${day(x.c.exp)}.` : "Doesn't expire."}{x.anchor && ` Recorded in batch #${x.anchor.batchId}.`}</p></div>
      </article>
      <p className="mt-5 text-sm text-muted">To share it, scan the verifier&apos;s QR with your camera or open the link they send. You choose which details go.</p>
      <div className="mt-3 flex flex-wrap gap-2">{usable(x.state) && <Button kind="secondary" small onClick={() => setSharing(true)}>Share by link</Button>}
        {["Revoked", "Expired", "No longer valid"].includes(x.state) && <Button kind="quiet" small onClick={async () => { await forget(config.deploymentId, me.user!.id, x.recordId); toast("Removed from this device."); router.push("/wallet"); }}>Remove from this device</Button>}</div>
      {sharing && <ShareLink x={x} onClose={() => setSharing(false)} />}
    </div>
  );
}

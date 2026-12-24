"use client";
import { labelOf, nowSec, present } from "@trustseal/verify";
import { ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Gate } from "@/components/shell";
import { Button, Empty, HomeLink, Loading, Notice, Pill } from "@/components/ui";
import { api, when } from "@/lib/api";
import { useApp, useLoad } from "@/lib/app";
import { remember, usable } from "@/lib/holder";
import { useWallet } from "@/lib/use-wallet";

export default function Page() { const { me } = useApp(); return <Gate ok={!!me.user} title="Someone asked to check a credential" text="Sign in to your wallet to see what they want and choose what to share."><Consent key={me.user?.id} /></Gate>; }
function Consent() {
  const { id } = useParams<{ id: string }>();
  const { me, config } = useApp();
  const { data: r, error, reload } = useLoad<any>(`/presentation-requests/${id}`);
  const { cards } = useWallet();
  const [pick, setPick] = useState(""), [extra, setExtra] = useState<string[]>([]), [sent, setSent] = useState<any>(null);
  const router = useRouter();
  const finished = !!r?.mine && !r.open;
  useEffect(() => { if (finished) router.replace(`/verifier/${id}`); }, [finished, id, router]);
  if (sent) return <div className="mx-auto max-w-md py-8 text-center" role="status"><ShieldCheck className="mx-auto mb-3 size-12 text-seal" aria-hidden /><h1 className="mb-2">Shared with {r?.verifier.name ?? "the verifier"}</h1><p className="mb-6 text-muted">{sent.result.startsWith("VALID") ? "They can see it's genuine." : `They were told: ${sent.headline}`} Their copy of your details is deleted after 24 hours.</p><Link className="link" href="/wallet">Back to my wallet</Link></div>;
  if (!r && (error?.type === "request-already-used" || error?.type === "request-expired")) return (
    <div className="mx-auto max-w-md py-8 text-center"><h1 className="mb-2">{error.type === "request-expired" ? "This request has expired" : "This request has been answered"}</h1>
      <p className="mb-6 text-muted">{error.type === "request-expired" ? "Ask the verifier for a new link or QR code." : "Each request can be answered only once. If you shared a credential here, it's listed under Shared in your wallet. The verifier can see the result in their own account."}</p>
      <HomeLink /></div>
  );
  if (!r && error?.status === 404) return (
    <div className="mx-auto max-w-md py-8 text-center"><h1 className="mb-2">This link doesn&apos;t work here</h1>
      <p className="mb-6 text-muted">{config.demo ? "It may come from an earlier copy of this demo, or from before a reset. Start again from your home page." : "Check that you opened the whole link, or ask the verifier for a new one."}</p>
      <HomeLink /></div>
  );
  if (r?.mine) return (
    <div className="mx-auto max-w-md py-8 text-center">{finished ? <p role="status">Opening the result…</p> : <><h1 className="mb-2">This is your own request</h1><p className="mb-6 text-muted">The candidate answers it here, signed in to their own wallet.{config.demo && " In this demo, choose Sneha Reddy in the menu at the top."}</p><Link className="link" href={`/verifier/${id}`}>See its status</Link></>}</div>
  );
  if (!r || !cards) return <div className="mx-auto max-w-lg"><Loading error={error} retry={reload} /></div>;
  const match = cards.filter((c) => c.c.vct === r.vct), x = match.find((c) => c.recordId === pick) ?? match.find((c) => usable(c.state)) ?? match[0];
  const type = config.types.find((t) => t.vct === r.vct)!;
  const has = (k: string) => !!x && k in x.c.credentialSubject;
  const need = r.claims.filter((c: any) => c.required).map((c: any) => c.name), missing = need.filter((k: string) => !has(k));
  const share = [...need, ...extra.filter(has)], always = x ? Object.keys(x.c.credentialSubject).filter((k) => k !== "_sd" && !x.hidden.includes(k) && !share.includes(k)) : [];
  const label = (k: string) => labelOf(r.vct, k);
  return (
    <div className="mx-auto max-w-lg">
      <h1 className="mb-2">{r.verifier.name} wants to check your {type.title.toLowerCase()}</h1>
      <p className="mb-4">&ldquo;{r.purpose}&rdquo;</p>
      {!r.verifier.verified && <div className="mb-4"><Notice>This verifier&apos;s identity isn&apos;t confirmed. Make sure you know who asked.</Notice></div>}
      {!x ? <Empty action={<Link className="link" href="/wallet">See my wallet</Link>}>You don&apos;t have a {type.title.toLowerCase()} credential on this device.</Empty> : (
        <div className="card space-y-5">
          {match.length > 1 ? <div><label className="mb-1 block text-sm font-medium" htmlFor="pick">Which one?</label><select id="pick" className="field" value={x.recordId} onChange={(e) => setPick(e.target.value)}>{match.map((c) => <option key={c.recordId} value={c.recordId}>{c.c.achievement.name}, {c.issuer.name} ({c.state})</option>)}</select></div>
            : <div className="flex items-start justify-between gap-3"><div><p className="font-semibold">{x.c.achievement.name}</p><p className="text-sm text-muted">{x.issuer.name}</p></div><Pill value={x.state} /></div>}
          <div><h2 className="mb-2 text-base">They will see</h2><ul className="space-y-2">
            {r.claims.map((c: any) => <li key={c.name}><label className="flex items-start gap-3"><input type="checkbox" className="mt-1" checked={c.required ? true : extra.includes(c.name)} disabled={c.required || !has(c.name)} onChange={(e) => setExtra(e.target.checked ? [...extra, c.name] : extra.filter((k) => k !== c.name))} /><span className="flex-1"><b className="font-medium">{label(c.name)}</b> <span className="text-sm text-muted">{c.required ? "required" : "optional"}</span><br /><span>{has(c.name) ? String(x.c.credentialSubject[c.name]) : "Not in this credential"}</span></span></label></li>)}
            {always.map((k) => <li key={k} className="pl-7 text-sm"><b className="font-medium">{label(k)}</b>: always visible on this credential</li>)}
          </ul><p className="mt-3 text-sm text-muted">Along with the credential&apos;s name, issuer and issue date.</p></div>
          {!!x.hidden.filter((k) => !share.includes(k)).length && <p className="rounded-lg bg-seal-soft px-3 py-2 text-sm text-seal">Stays hidden: {x.hidden.filter((k) => !share.includes(k)).map(label).join(", ")}</p>}
          {!!missing.length && <Notice tone="danger">This credential has no {missing.map(label).join(" or ")}, so it can&apos;t answer this request.</Notice>}
          {x.state === "Pending confirmation" ? <Notice tone="brand">{x.issuer.name} hasn&apos;t published this yet. You can share it as soon as they do; this page updates by itself.</Notice> : !usable(x.state) && (x.key ? <Notice>This credential is {x.state.toLowerCase()}, and the verifier will be told so.</Notice> : <Notice>This copy came from a backup, so it can&apos;t be shared. <Link className="link" href={`/wallet/${x.recordId}`}>Ask for a new one</Link>.</Notice>)}
          <Button className="w-full" disabled={!!missing.length || !x.key || x.state === "Pending confirmation"} onClick={async () => {
            const sd_jwt = await present(x.sdJwt, share.filter((k) => x.hidden.includes(k)), x.key!, r.aud, r.nonce);
            const out = await api(`/presentation-requests/${id}/response`, { format: "trustseal-presentation/v1", sd_jwt, anchor: x.anchor });
            if (out.result === "UNABLE_TO_VERIFY") throw new Error("The check couldn't be completed just now. Nothing was recorded; try again in a moment.");
            await remember(config.deploymentId, me.user!.id, { at: nowSec(), verifier: r.verifier.name, purpose: r.purpose, credential: x.c.achievement.name, claims: [...share, ...always].map(label), result: out.result });
            setSent(out);
          }}>Share {share.length + always.length} detail{share.length + always.length === 1 ? "" : "s"}</Button>
          <p className="text-center text-sm"><Link className="link" href="/wallet">Don&apos;t share</Link></p>
        </div>
      )}
      <p className="mt-4 text-sm text-muted">This request expires {when(r.expiresAt)}.</p>
    </div>
  );
}

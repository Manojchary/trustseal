"use client";
import { RegistryReader, verifyPresentation } from "@trustseal/verify";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Outcome } from "@/components/outcome";
import { Qr } from "@/components/qr";
import { Button, Hash, Loading, Notice, Pill } from "@/components/ui";
import { api, when } from "@/lib/api";
import { useApp, useLoad } from "@/lib/app";

export default function RequestPage() {
  const { id } = useParams<{ id: string }>();
  const { config } = useApp();
  const [done, setDone] = useState(false), [own, setOwn] = useState<any>(null), [left, setLeft] = useState("");
  const { data: r, error, reload } = useLoad<any>(`/presentation-requests/${id}/result`, done ? 0 : 1500);
  useEffect(() => { if (r?.state === "done" || r?.expired) setDone(true); }, [r]);
  useEffect(() => { if (!r) return; const f = () => { const s = Math.max(0, Math.floor((+new Date(r.expiresAt) - Date.now()) / 1000)); setLeft(s > 3600 ? `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`); }; f(); const t = setInterval(f, 1000); return () => clearInterval(t); }, [r]);
  if (!r) return <Loading error={error} retry={reload} />;
  // Runs the same library here in the browser, reading the contracts directly, so the result doesn't rest on our API.
  const recheck = async () => setOwn(await verifyPresentation({
    envelope: r.envelope, chain: RegistryReader.connect({ rpcUrl: config.rpcUrl, chainId: config.chainId, addresses: config.addresses }), chainId: config.chainId, anchorRegistry: config.addresses.anchorRegistry,
    fetchStatusList: async (uri) => { const x = await fetch(uri, { cache: "no-store" }); if (!x.ok) throw new Error("Status list unavailable"); return x.text(); },
    expected: r.expected, vct: r.vct, requiredClaims: r.claims.filter((c: any) => c.required).map((c: any) => c.name),
  }));
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/verifier" className="link text-sm">All checks</Link>
      <h1 className="mb-1 mt-2">{r.type} check</h1><p className="mb-6 text-muted">{r.purpose}</p>
      {r.state === "waiting" ? (r.expired ? <Notice>This request expired before anyone answered. <Link className="link" href="/verifier">Create a new one</Link>.</Notice> : (
        <div className="card flex flex-col items-center gap-6 sm:flex-row sm:items-start"><Qr value={r.url} /><div className="space-y-3"><p className="font-semibold" role="status">Waiting for the candidate…</p><p className="text-sm">They scan this code, or open the link you send them.</p><p className="flex flex-wrap items-center gap-2 text-sm"><a className="link" href={r.url} data-testid="request-url">Request link</a><Hash value={r.url} /></p><p className="text-sm text-muted">Expires in <span className="tabular-nums">{left}</span></p></div></div>
      )) : (
        <>
          <p className="mb-4"><Link className="link" href={`/verifier/${id}/receipt`}>Get a receipt</Link></p>
          <Outcome outcome={r.outcome} issuer={r.issuer} purged={r.purged} />
          <section className="card mt-4">
            <h2>Don&apos;t want to trust our server?</h2><p className="mb-3 mt-1 text-sm text-muted">Repeat all nine checks in this browser, reading the blockchain directly.</p>
            {r.purged ? <p className="text-sm">The shared details have been deleted, so this can&apos;t be repeated.</p> : <Button kind="secondary" small onClick={recheck}>Check again in my browser</Button>}
            {own && <p className="mt-3 flex flex-wrap items-center gap-2 text-sm" role="status" data-testid="own-result" data-result={own.result}>Your browser&apos;s result: <Pill value={own.result} />{own.result === r.outcome.result ? "It matches." : `It differs: ${own.headline}. Something may have changed since the first check.`}</p>}
          </section>
          <p className="mt-4 text-sm text-muted">{!r.purged && `The candidate's details are deleted ${when(r.deleteAfter)}. `}{r.envelope && <button className="link" onClick={() => navigator.clipboard.writeText(JSON.stringify(r.envelope))}>Copy the raw presentation</button>}</p>
        </>
      )}
    </div>
  );
}

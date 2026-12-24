"use client";
import { startRegistration } from "@simplewebauthn/browser";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Gate } from "@/components/shell";
import { Button, Empty, Loading, Notice, Pill, Tabs } from "@/components/ui";
import { api, when } from "@/lib/api";
import { useApp } from "@/lib/app";
import { history, type Shared } from "@/lib/holder";
import { useWallet } from "@/lib/use-wallet";

export default function WalletPage() {
  const { me } = useApp();
  return <Gate ok={!!me.user} title="Your wallet" text="Sign in with the email your college or employer uses for you."><Wallet key={me.user?.id} /></Gate>;
}
function Wallet() {
  const { me, config, reload, toast } = useApp();
  const [tab, setTab] = useState("cards"), [shared, setShared] = useState<Shared[]>([]);
  const { cards, offline, elsewhere } = useWallet();
  useEffect(() => { history(config.deploymentId, me.user!.id).then(setShared); }, [tab, config.deploymentId, me.user]);
  return (
    <>
      <h1 className="mb-6">Your wallet</h1>
      <Tabs value={tab} onChange={setTab} tabs={[{ id: "cards", label: "Credentials" }, { id: "history", label: "Shared" }, { id: "security", label: "Security" }]} />
      {offline && tab === "cards" && <div className="mb-4"><Notice>Showing what&apos;s saved on this device. Status may be out of date. {offline}</Notice></div>}
      {!!elsewhere && tab === "cards" && <div className="mb-4"><Notice>{elsewhere} credential{elsewhere === 1 ? " is" : "s are"} on another device or browser. Its key can&apos;t be moved here, so ask the issuer for a new one if you&apos;ve lost that device.</Notice></div>}
      {tab === "cards" && (!cards ? <Loading /> : !cards.length ? <Empty>No credentials yet. When an institution issues you one, open the link they send and it&apos;ll appear here.</Empty> : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{cards.map((c) => <li key={c.recordId}><Link href={`/wallet/${c.recordId}`} className="card flex h-full flex-col gap-4 border-t-4 border-t-brand transition-shadow hover:shadow-md" data-testid="credential"><div className="flex-1"><p className="text-sm text-muted">{c.c.achievement.type}</p><h2>{c.c.achievement.name}</h2><p>{c.c.achievement.field}</p></div><div className="flex items-end justify-between gap-2"><span className="text-sm">{c.issuer.name}</span><Pill value={c.state} /></div></Link></li>)}</ul>
      ))}
      {tab === "history" && (!shared.length ? <Empty>You haven&apos;t shared anything from this device yet.</Empty> : <ul className="divide-y divide-line rounded-xl border border-line bg-white">{shared.map((s) => <li key={s.at} className="px-4 py-3"><p className="font-medium">{s.verifier} <span className="font-normal text-muted">saw your {s.credential}</span></p><p className="text-sm">Shared: {s.claims.join(", ") || "no optional details"}</p><p className="text-sm text-muted">{s.purpose}. {when(s.at)}</p></li>)}</ul>)}
      {tab === "security" && <div className="max-w-xl space-y-4"><section className="card"><h2>Passkey</h2><p className="mb-3 text-sm text-muted">{me.passkeys ? `${me.passkeys} passkey${me.passkeys === 1 ? "" : "s"} set up.` : "Sign in next time with your fingerprint, face or device PIN."}</p><Button kind="secondary" onClick={async () => { const r = await startRegistration({ optionsJSON: await api("/auth/passkey/register/options", {}) }); await api("/auth/passkey/register/verify", r); await reload(); toast("Passkey added."); }}>Add a passkey</Button></section>
        <section className="card"><h2>Your keys</h2><p className="text-sm">Each credential is locked to a key made in this browser. The key can&apos;t be exported, even by TrustSeal. Clearing this site&apos;s data, or losing this device, means asking the issuer to issue again.</p></section></div>}
    </>
  );
}

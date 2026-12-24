"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Button, Issuer, Loading, Notice } from "@/components/ui";
import { homeFor, useApp, useLoad } from "@/lib/app";
import { claim } from "@/lib/holder";

export default function Claim() {
  const { token } = useParams<{ token: string }>();
  const { me, config, toast } = useApp();
  const router = useRouter();
  const { data: c, error, reload } = useLoad<any>(`/claims/${token}?as=${me.user?.id ?? ""}`);
  if (!c) return <div className="mx-auto max-w-md"><Loading error={error} retry={reload} />{error && me.user && <Link className="link mt-4 inline-block" href={homeFor(me)}>{homeFor(me) === "/wallet" ? "Go to my wallet" : "Go to my home page"}</Link>}</div>;
  return (
    <div className="mx-auto max-w-md">
      <h1 className="mb-6">You&apos;ve been issued a credential</h1>
      <div className="card space-y-4">
        <div><p className="text-sm text-muted">{c.type}</p><p className="text-xl font-semibold">{c.achievement}</p></div>
        <div><p className="text-sm text-muted">From</p><Issuer {...c.issuer} /></div>
        {!c.signedIn ? <><p>Sign in with {c.hint} to add it to your wallet.</p><Link href={`/login?next=${encodeURIComponent(`/claim/${token}`)}`} className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-brand px-4 font-medium text-white">Sign in to claim</Link></>
          : !c.emailMatches ? <Notice>This was sent to {c.hint}. Sign in with that email to claim it.{config.demo && " In this demo, choose that person in the menu at the top."}</Notice>
          : <><Button className="w-full" onClick={async () => { const s = await claim(token, config.deploymentId, me.user!.id, config.publicUrl); toast("Added to your wallet."); router.push(`/wallet/${s.recordId}`); }}>Add to my wallet</Button><p className="text-sm text-muted">It&apos;s locked to a key made on this device. The key can&apos;t be copied off it, so claim on the device you&apos;ll use.</p></>}
      </div>
    </div>
  );
}

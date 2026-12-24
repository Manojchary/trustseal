"use client";
import { Eye, Landmark, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useApp } from "@/lib/app";

export default function Home() {
  const { config } = useApp();
  const points = [
    { I: Landmark, t: "Was the issuer allowed to?", d: "A signature shows who signed. A public registry, run by a multi-party Council, shows whether they were authorized for that credential, at that time." },
    { I: Eye, t: "Share only what's needed", d: "Students choose each detail an employer sees. Nothing personal is ever written to the blockchain." },
    { I: ShieldCheck, t: "Survives a leaked key", d: "If an issuer's key is stolen, credentials issued before the leak stay valid and forgeries fail." },
  ];
  return (
    <>
      <section className="max-w-2xl py-8 sm:py-14">
        <h1 className="text-4xl sm:text-5xl">Check any credential. See who&apos;s allowed to issue it.</h1>
        <p className="mt-5 text-lg text-muted">TrustSeal tells you not just who signed a credential, but whether they were authorized to issue it when they did.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/verifier" className="inline-flex min-h-11 items-center rounded-lg bg-brand px-5 font-medium text-white">Verify a credential</Link>
          <Link href="/explorer" className="inline-flex min-h-11 items-center rounded-lg border border-slate-400 bg-white px-5 font-medium">Explore issuers</Link>
        </div>
      </section>
      <section className="grid gap-8 border-t border-line pt-10 md:grid-cols-3">
        {points.map(({ I, t, d }) => <div key={t}><I className="mb-3 size-6 text-brand" aria-hidden /><h2>{t}</h2><p className="mt-1 text-muted">{d}</p></div>)}
      </section>
      {config.demo && (
        <section className="card mt-12">
          <h2>Walk through the demo</h2>
          <p className="mb-4 text-sm text-muted">Use the “act as” menu at the top to switch people.</p>
          <ol className="list-decimal space-y-2 pl-5">
            <li><b>Dr. Kavitha Rao</b> issues a degree to <span className="font-mono text-sm">sneha@student.example</span> and copies the claim link.</li>
            <li><b>Sneha</b> opens the link and adds it to her wallet. Kavitha then publishes the batch.</li>
            <li><b>Priya, Acme HR</b> creates a request. Sneha opens its link and shares only what she chooses.</li>
            <li><b>Two Council members</b> suspend the institute or record a key compromise. Verify again and see the difference.</li>
            <li>Open the <Link className="link" href="/lab">attack lab</Link> to try forgeries, replays and a fake university.</li>
          </ol>
        </section>
      )}
    </>
  );
}

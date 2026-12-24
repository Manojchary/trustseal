"use client";
import Link from "next/link";
import { useState } from "react";
import { Outcome } from "@/components/outcome";
import { Button, Notice } from "@/components/ui";
import { api } from "@/lib/api";

export default function Verify() {
  const [text, setText] = useState(""), [out, setOut] = useState<any>(null);
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-1">Check a presentation</h1>
      <p className="mb-5 text-muted">Paste a presentation someone sent you, or open its file. No account needed. Employers should <Link className="link" href="/verifier">create a request</Link> instead, which also proves who is sharing.</p>
      <Notice>One-off check: this can&apos;t confirm the presenter is the holder.</Notice>
      <label htmlFor="env" className="mb-1 mt-5 block text-sm font-medium">Presentation (JSON)</label>
      <textarea id="env" className="field h-40 font-mono text-xs" value={text} onChange={(e) => { setText(e.target.value); setOut(null); }} spellCheck={false} />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button disabled={!text.trim()} onClick={async () => { let j; try { j = JSON.parse(text); } catch { throw new Error("That isn't a complete presentation. Copy all of it and try again."); } setOut(await api("/verify", j)); }}>Check it</Button>
        <label className="link text-sm">Open a file<input type="file" accept="application/json,.json" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { setText(await f.text()); setOut(null); } }} /></label>
      </div>
      {out && <div className="mt-8"><Outcome outcome={out} issuer={out.issuer} /></div>}
    </div>
  );
}

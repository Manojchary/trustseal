"use client";
import Link from "next/link";
import { useState } from "react";
import { Outcome } from "@/components/outcome";
import { Receipt } from "@/components/receipt";
import { Button, Notice } from "@/components/ui";
import { api } from "@/lib/api";

export default function Verify() {
  const [text, setText] = useState(""), [out, setOut] = useState<any>(null), [receipt, setReceipt] = useState<any>(null);
  const change = (t: string) => { setText(t); setOut(null); setReceipt(null); };
  const check = async () => {
    if (/^\s*ey[\w-]+\.[\w-]+\.[\w-]+\s*$/.test(text)) return setReceipt(await api("/receipts/verify", { receipt: text }));
    let j; try { j = JSON.parse(text); } catch { throw new Error("That isn't a complete presentation or receipt. Copy all of it and try again."); }
    setOut(await api("/verify", j));
  };
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-1">Check a presentation or receipt</h1>
      <p className="mb-5 text-muted">Paste what someone sent you, or open its file. No account needed. Employers should <Link className="link" href="/verifier">create a request</Link> instead, which also proves who is sharing.</p>
      <Notice>One-off check: this can&apos;t confirm the presenter is the holder.</Notice>
      <label htmlFor="env" className="mb-1 mt-5 block text-sm font-medium">Presentation (JSON) or signed receipt</label>
      <textarea id="env" className="field h-40 font-mono text-xs" value={text} onChange={(e) => change(e.target.value)} spellCheck={false} />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button disabled={!text.trim()} onClick={check}>Check it</Button>
        <label className="link text-sm">Open a file<input type="file" accept="application/json,.json,.jwt" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (f) change(await f.text()); }} /></label>
      </div>
      {receipt && <div className="mt-8 space-y-3"><Notice tone="seal">This receipt is genuine: this TrustSeal server issued it, and it hasn&apos;t been changed.</Notice><Receipt r={receipt} /></div>}
      {out && <div className="mt-8"><Outcome outcome={out} issuer={out.issuer} /></div>}
    </div>
  );
}

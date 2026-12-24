"use client";
import { useState } from "react";
import { Outcome } from "@/components/outcome";
import { Button, Empty } from "@/components/ui";
import { api } from "@/lib/api";

const CASES = [
  ["genuine", "A genuine credential", "The control: properly issued, recorded and shared."],
  ["fake-issuer", "A fake university signs a degree", "The signature is mathematically perfect. The issuer was never authorized."],
  ["out-of-scope", "A real issuer oversteps", "Skillforge may issue certifications. Here it signs and records a degree."],
  ["stolen-identity", "Someone forges a real university", "Names the real institute, but signs with a different key."],
  ["tampered", "A student edits their CGPA", "Changes 6.1 to 9.8 after the issuer signed it."],
  ["replay", "A copied presentation", "Takes what was shared with one employer and sends it to another."],
  ["unanchored", "A credential that was never recorded", "Signed with the real key, but the issuer never published it."],
  ["stale-status-list", "Hiding a revocation", "The server hands out an old status list."],
] as const;
export default function Lab() {
  const [out, setOut] = useState<any>(null), [run, setRun] = useState("");
  return (
    <>
      <h1 className="mb-1">Attack lab</h1>
      <p className="mb-6 max-w-2xl text-muted">Each button builds a real credential or forgery on the local chain and runs it through the same nine checks an employer uses.</p>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <ul className="divide-y divide-line rounded-xl border border-line bg-white">
          {CASES.map(([id, t, d]) => <li key={id} className={`flex items-center gap-4 p-4 ${run === id ? "bg-brand-soft" : ""}`}><div className="flex-1"><h3>{t}</h3><p className="text-sm text-muted">{d}</p></div><Button small kind="secondary" aria-label={`Try: ${t}`} onClick={async () => { setRun(id); setOut(null); setOut(await api(`/demo/attacks/${id}`, {})); }}>Try it</Button></li>)}
        </ul>
        <div className="lg:sticky lg:top-4">{out ? <Outcome outcome={out} issuer={out.issuerStatus && out.issuerStatus !== "NONE" ? { name: run === "out-of-scope" ? "Skillforge Academy" : "Example Institute of Technology", domain: run === "out-of-scope" ? "skillforge.example" : "eit.example" } : null} /> : <Empty>Choose a scenario to see the result.</Empty>}</div>
      </div>
    </>
  );
}

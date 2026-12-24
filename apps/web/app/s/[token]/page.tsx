"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Outcome } from "@/components/outcome";
import { Button, Loading, Notice } from "@/components/ui";
import { api, when } from "@/lib/api";
import { useLoad } from "@/lib/app";

export default function SharedPage() {
  const { token } = useParams<{ token: string }>();
  const { data, error } = useLoad<any>(`/shared/${token}`);
  const [out, setOut] = useState<any>(null);
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-4">Someone shared a credential with you</h1>
      {out ? <><Outcome outcome={out} issuer={out.issuer} /><p className="mt-4 text-sm text-muted">The owner made this link for anyone to open, so it doesn&apos;t prove that the person who sent it is the owner. To check that, <Link className="link" href="/verifier">send them a request</Link>.</p></>
        : !data ? <Loading error={error} /> : <div className="card space-y-4"><p>Opening it checks the credential now, against the public registry.</p><Notice tone="brand">It can be opened {data.viewsLeft} more time{data.viewsLeft === 1 ? "" : "s"}, until {when(data.expiresAt)}.</Notice><Button onClick={async () => setOut(await api(`/shared/${token}/open`, {}))}>Open and check</Button></div>}
    </div>
  );
}

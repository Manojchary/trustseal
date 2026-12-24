"use client";
import { startAuthentication } from "@simplewebauthn/browser";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Button, Field, Form, Notice } from "@/components/ui";
import { api } from "@/lib/api";
import { useApp, type Me } from "@/lib/app";

const homeFor = (m: Me) => (m.council ? "/council" : m.orgs?.some((o) => o.kind === "issuer") ? "/issuer" : m.orgs?.some((o) => o.kind === "verifier") ? "/verifier" : "/wallet");
function Login() {
  const { reload, toast } = useApp();
  const router = useRouter();
  const next = useSearchParams().get("next");
  const [email, setEmail] = useState(""), [code, setCode] = useState(""), [sent, setSent] = useState<{ demoCode?: string } | null>(null);
  const finish = async () => { const m = await reload(); router.push(next?.startsWith("/") && !next.startsWith("//") ? next : homeFor(m)); };
  return (
    <div className="mx-auto max-w-sm py-8">
      <h1 className="mb-1">Sign in</h1>
      <p className="mb-6 text-muted">No password, and no crypto wallet for students or employers.</p>
      <Form className="card space-y-4">
        {!sent ? (
          <>
            <Field label="Email">{(id) => <input id={id} className="field" type="email" autoComplete="email webauthn" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
            <Button className="w-full" disabled={!email.includes("@")} onClick={async () => setSent(await api("/auth/otp/request", { email }))}>Email me a code</Button>
            <div className="border-t border-line pt-4"><Button kind="secondary" className="w-full" onClick={async () => { const r = await startAuthentication({ optionsJSON: await api("/auth/passkey/login/options", {}) }); await api("/auth/passkey/login/verify", r); await finish(); }}>Use a passkey</Button></div>
          </>
        ) : (
          <>
            {sent.demoCode ? <Notice tone="brand">This demo has no mail server. Your code is <b className="font-mono">{sent.demoCode}</b></Notice> : <p>We sent a 6-digit code to {email}. If it isn&apos;t there in a minute, check your spam folder.</p>}
            <Field label="Code">{(id) => <input id={id} className="field font-mono tracking-widest" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} autoFocus onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />}</Field>
            <Button className="w-full" disabled={code.length !== 6} onClick={async () => { await api("/auth/otp/verify", { email, code }); await finish(); }}>Sign in</Button>
            {!sent.demoCode && <Button kind="quiet" small onClick={async () => { setSent(await api("/auth/otp/request", { email })); toast("We sent a new code."); }}>Send a new code</Button>}
            <Button kind="quiet" small onClick={() => { setSent(null); setCode(""); }}>Use a different email</Button>
          </>
        )}
      </Form>
    </div>
  );
}
export default function Page() { return <Suspense><Login /></Suspense>; }

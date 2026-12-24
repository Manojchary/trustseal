"use client";
import { useCallback, useEffect, useState } from "react";
import { api, when } from "@/lib/api";
import { useApp } from "@/lib/app";
import { backupOn, restoreBackup, startBackup, stopBackup } from "@/lib/holder";
import { Button, Field, Form, Loading, Notice } from "./ui";

export function Backup({ changed }: { changed: () => unknown }) {
  const { me, config, toast } = useApp();
  const d = config.deploymentId, u = me.user!.id;
  const [state, setState] = useState<{ exists: boolean; at?: string; here: boolean } | null>(null), [error, setError] = useState<unknown>(null);
  const [pass, setPass] = useState(""), [again, setAgain] = useState("");
  const load = useCallback(async () => { try { const b = await api("/wallet/backup"); setState({ exists: !!b.blob, at: b.updatedAt, here: await backupOn(d, u) }); setError(null); } catch (e) { setError(e); } }, [d, u]);
  useEffect(() => { load(); }, [load]);
  const done = async (m: string) => { setPass(""); setAgain(""); toast(m); await load(); await changed(); };
  return (
    <section className="card"><h2>Backup</h2>
      {!state ? <Loading error={error} retry={load} /> : state.exists && state.here ? (
        <><p className="mb-3 mt-1 text-sm">On, and updated by itself. Last saved {when(state.at)}.</p><Button kind="secondary" small onClick={async () => { await stopBackup(d, u); await done("Backup deleted."); }}>Delete backup</Button></>
      ) : state.exists ? (
        <Form className="mt-1 space-y-3"><p className="text-sm">You have a backup from {when(state.at)}. Enter its passphrase to see those credentials here.</p>
          <Field label="Backup passphrase">{(id) => <input id={id} type="password" className="field" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} />}</Field>
          <Button disabled={!pass} onClick={async () => { const n = await restoreBackup(pass, d, u); await done(n ? `${n} credential${n === 1 ? "" : "s"} restored.` : "Everything in the backup is already here."); }}>Restore</Button>
          <p className="text-xs text-muted">Forgotten it? Nobody can recover it. You can <button type="button" className="link" onClick={async () => { await stopBackup(d, u); await done("Backup deleted. You can make a new one."); }}>delete this backup</button> and start again.</p></Form>
      ) : (
        <Form className="mt-1 space-y-3"><p className="text-sm">Keep an encrypted copy, so you can see your credentials again if you lose this device. We can&apos;t read it.</p>
          <Notice>The keys themselves never leave this device. On a new one, you ask the issuer to reissue with one tap.</Notice>
          <Field label="Choose a passphrase" hint="At least 12 characters. Several unrelated words work well.">{(id) => <input id={id} type="password" className="field" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} />}</Field>
          <Field label="Type it again" error={again && again !== pass ? "The two don't match." : undefined}>{(id) => <input id={id} type="password" className="field" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />}</Field>
          <Button disabled={pass.length < 12 || pass !== again} onClick={async () => { await startBackup(pass, d, u); await done("Backup is on."); }}>Turn on backup</Button></Form>
      )}
    </section>
  );
}

"use client";
import { labelOf } from "@trustseal/verify";
import { useState } from "react";
import { makeShareLink } from "@/lib/holder";
import type { Card } from "@/lib/use-wallet";
import { Button, Field, Hash, Modal, Notice } from "./ui";

export function ShareLink({ x, onClose }: { x: Card; onClose: () => void }) {
  const [pick, setPick] = useState<string[]>([]), [hours, setHours] = useState("24"), [views, setViews] = useState("5"), [url, setUrl] = useState("");
  const always = Object.keys(x.c.credentialSubject).filter((k) => k !== "_sd" && !x.hidden.includes(k));
  return (
    <Modal title="Share by link" onClose={onClose}>
      {url ? <div className="space-y-3"><p>Anyone with this link can see what you chose, until it runs out. You can stop it from the Shared tab.</p><p className="break-all rounded-lg bg-slate-100 p-3 font-mono text-xs" data-testid="share-url">{url}</p><Hash value={url} /></div> : (
        <div className="space-y-4">
          <Notice>Less private than answering a request: whoever gets the link can open it or pass it on. If someone can send you a request, use that.</Notice>
          <fieldset><legend className="mb-1 text-sm font-medium">What the link shows</legend>
            {x.hidden.map((k) => <label key={k} className="flex items-center gap-2 py-1"><input type="checkbox" checked={pick.includes(k)} onChange={(e) => setPick(e.target.checked ? [...pick, k] : pick.filter((p) => p !== k))} />{labelOf(x.c.vct, k)}: {String(x.c.credentialSubject[k])}</label>)}
            {always.map((k) => <p key={k} className="text-sm text-muted">{labelOf(x.c.vct, k)} is always visible</p>)}</fieldset>
          <div className="grid grid-cols-2 gap-3"><Field label="Works for">{(id) => <select id={id} className="field" value={hours} onChange={(e) => setHours(e.target.value)}><option value="1">1 hour</option><option value="24">24 hours</option><option value="168">7 days</option></select>}</Field>
            <Field label="Can be opened">{(id) => <select id={id} className="field" value={views} onChange={(e) => setViews(e.target.value)}><option value="1">Once</option><option value="5">5 times</option><option value="25">25 times</option></select>}</Field></div>
          <Button onClick={async () => setUrl(await makeShareLink(x, pick, Number(hours), Number(views)))}>Create link</Button>
        </div>)}
    </Modal>
  );
}

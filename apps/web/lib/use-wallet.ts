"use client";
import { hiddenClaims, readCredential, typeByVct, type CredentialPayload } from "@trustseal/verify";
import { useCallback, useEffect, useState } from "react";
import { message } from "./api";
import { useApp } from "./app";
import { credentials, refresh, stateOf, updateBackup, type CardState, type Live, type Stored } from "./holder";

export type Card = Stored & { c: CredentialPayload; hidden: string[]; live?: Live; state: CardState };
const inOrder = (vct: string, keys: string[]) => (typeByVct(vct)?.claims ?? []).map((d) => d.key).filter((k) => keys.includes(k));
/** Cards come from this browser; status comes from the server and may be missing when offline. */
export function useWallet(every = 6000) {
  const { me, config } = useApp();
  const user = me.user?.id, d = config.deploymentId;
  const [cards, setCards] = useState<Card[] | null>(null), [offline, setOffline] = useState(""), [elsewhere, setElsewhere] = useState(0);
  const load = useCallback(async () => {
    if (!user) return;
    let live = new Map<string, Live>();
    try { live = await refresh(d, user); setOffline(""); } catch (e) { setOffline(message(e)); }
    const mine = await credentials(d, user);
    if (live.size) updateBackup(d, user).catch(() => {}); // tried again on the next refresh
    setElsewhere([...live.keys()].filter((id) => !mine.some((m) => m.recordId === id)).length);
    setCards(await Promise.all(mine.map(async (s) => { const c = await readCredential(s.sdJwt); return { ...s, c, hidden: inOrder(c.vct, await hiddenClaims(s.sdJwt)), live: live.get(s.recordId), state: stateOf(live.get(s.recordId), c.exp, s) }; })));
  }, [user, d]);
  useEffect(() => { setCards(null); load(); const t = setInterval(() => { if (!document.hidden) load(); }, every); return () => clearInterval(t); }, [load, every]);
  return { cards, offline, elsewhere, reload: load };
}

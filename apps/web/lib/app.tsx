"use client";
import type { Addresses, CredentialType } from "@trustseal/verify";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPublicClient, createWalletClient, http, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { api, message } from "./api";

export type Persona = { id: string; name: string; role: string; home: string; walletKey: Hex | null };
export type Config = { chainId: number; rpcUrl: string; addresses: Addresses; deploymentId: string; publicUrl: string; explorerTx: string | null; demo: boolean; mail: boolean; types: CredentialType[]; reasons: string[]; statusReasons: string[]; personas: Persona[] };
export type Org = { id: string; kind: "issuer" | "verifier"; legal_name: string; domain: string | null; issuer_id: Hex | null; roles: string[]; verified: boolean };
export type Me = { user: { id: string; email: string; name: string | null } | null; wallet?: Hex | null; council?: boolean; orgs?: Org[]; passkeys?: number };
export const homeFor = (m: Me) => (m.council ? "/council" : m.orgs?.some((o) => o.kind === "issuer") ? "/issuer" : m.orgs?.some((o) => o.kind === "verifier") ? "/verifier" : "/wallet");
export type Tx = { to: Hex; data: Hex };
type Ctx = { config: Config; me: Me; reload: () => Promise<Me>; actAs: (p: Persona) => Promise<void>; connectWallet: () => Promise<void>; sendTx: (tx: Tx) => Promise<Hex>; signOut: () => Promise<void>; toast: (m: string, bad?: boolean) => void };

const AppContext = createContext<Ctx | null>(null);
export const useApp = () => useContext(AppContext)!;
const DEMO_WALLET = "ts-demo-wallet";
const eth = () => (window as any).ethereum as { request: (a: { method: string; params?: unknown[] }) => Promise<any> } | undefined;

export function AppProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<Config | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState<{ m: string; bad?: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const toast = useCallback((m: string, bad?: boolean) => { clearTimeout(timer.current); setNote({ m, bad }); timer.current = setTimeout(() => setNote(null), bad ? 9000 : 5000); }, []);
  const reload = useCallback(async () => { const m = await api<Me>("/me"); setMe(m); return m; }, []);
  const load = useCallback(() => { setError(""); Promise.all([api<Config>("/config").then(setConfig), reload()]).catch((e) => setError(message(e))); }, [reload]);
  useEffect(load, [load]);

  if (error) return <main className="mx-auto max-w-md p-8 text-center"><h1 className="mb-2">TrustSeal isn&apos;t responding</h1><p className="mb-4 text-muted">{error}</p><button className="link" onClick={load}>Try again</button></main>;
  if (!config || !me) return <main className="p-10 text-center text-muted" role="status">Loading TrustSeal…</main>;

  const demoKey = () => (config.demo ? (localStorage.getItem(DEMO_WALLET) as Hex | null) : null);
  /** Prove control of an address to the server (EIP-4361). It never sends a transaction. */
  const link = async (address: Hex, sign: (m: string) => Promise<Hex>) => {
    const { message: m } = await api("/me/wallet/challenge", { address });
    await api("/me/wallet/link", { address, signature: await sign(m) });
  };
  const actAs = async (p: Persona) => {
    await api("/auth/demo", { persona: p.id });
    localStorage.removeItem(DEMO_WALLET);
    if (p.walletKey) {
      const a = privateKeyToAccount(p.walletKey);
      await link(a.address, (m) => a.signMessage({ message: m }));
      localStorage.setItem(DEMO_WALLET, p.walletKey);
    }
    await reload();
  };
  const connectWallet = async () => {
    const e = eth();
    if (!e) throw new Error("No browser wallet found. Install MetaMask, or use a demo person.");
    const [address] = await e.request({ method: "eth_requestAccounts" });
    localStorage.removeItem(DEMO_WALLET);
    await link(address, (m) => e.request({ method: "personal_sign", params: [m, address] }));
    await reload();
  };
  const sendTx = async (tx: Tx) => {
    const reader = createPublicClient({ transport: http(config.rpcUrl) });
    const key = demoKey();
    let hash: Hex;
    if (key && me.wallet && privateKeyToAccount(key).address === me.wallet) {
      const account = privateKeyToAccount(key);
      hash = await createWalletClient({ account, transport: http(config.rpcUrl) }).sendTransaction({ ...tx, chain: null });
    } else {
      const e = eth();
      if (!e || !me.wallet) throw new Error("Connect your wallet first.");
      const chainId = `0x${config.chainId.toString(16)}`;
      if ((await e.request({ method: "eth_chainId" })) !== chainId) {
        try { await e.request({ method: "wallet_switchEthereumChain", params: [{ chainId }] }); }
        catch (x: any) {
          if (x?.code !== 4902) throw x;
          await e.request({ method: "wallet_addEthereumChain", params: [{ chainId, chainName: config.chainId === 80002 ? "Polygon Amoy" : "TrustSeal local", rpcUrls: [config.rpcUrl], nativeCurrency: { name: "POL", symbol: "POL", decimals: 18 } }] });
        }
      }
      hash = await e.request({ method: "eth_sendTransaction", params: [{ from: me.wallet, ...tx }] });
    }
    const r = await reader.waitForTransactionReceipt({ hash, pollingInterval: config.demo ? 150 : 2000 });
    if (r.status !== "success") throw new Error("The transaction was rejected by the contract. Nothing was changed.");
    return hash;
  };
  const signOut = async () => { await api("/auth/logout", {}); localStorage.removeItem(DEMO_WALLET); await reload(); };

  return (
    <AppContext.Provider value={{ config, me, reload, actAs, connectWallet, sendTx, signOut, toast }}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-20 z-50 flex justify-center sm:bottom-6">
        {note && <p className={`max-w-lg rounded-lg px-4 py-3 text-sm text-white shadow-lg ${note.bad ? "bg-danger" : "bg-ink"}`}>{note.m}</p>}
      </div>
    </AppContext.Provider>
  );
}
/** Load data, keep it fresh, and expose loading and error states. */
export function useLoad<T>(path: string | null, every = 0) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<any>(null);
  const reload = useCallback(async () => {
    if (!path) return;
    try { setData(await api<T>(path)); setError(null); } catch (e) { setError(e); }
  }, [path]);
  useEffect(() => { setData(null); setError(null); reload(); }, [reload]);
  useEffect(() => { if (!every) return; const t = setInterval(() => { if (!document.hidden) reload(); }, every); return () => clearInterval(t); }, [every, reload]);
  return { data, error, reload };
}

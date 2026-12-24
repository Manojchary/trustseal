"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { message } from "@/lib/api";
import { useApp } from "@/lib/app";
import { Button, Seal } from "./ui";

/** Switching person keeps an open claim or request for the holder, and an open request for the employer. Anyone else goes to their own page. */
const staysOn = (home: string, path: string) => (home === "/wallet" && /^\/(claim|r)\//.test(path)) || (home === "/verifier" && path.startsWith("/r/"));

export function Shell({ children }: { children: ReactNode }) {
  const { config, me, actAs, signOut, toast } = useApp();
  const path = usePathname(), router = useRouter();
  const links = [
    { href: "/explorer", label: "Issuers" }, { href: "/verify", label: "Verify" },
    ...(me.council ? [{ href: "/council", label: "Council" }] : []),
    ...(me.orgs?.some((o) => o.kind === "issuer") ? [{ href: "/issuer", label: "Issuer" }] : []),
    ...(me.orgs?.some((o) => o.kind === "verifier") ? [{ href: "/verifier", label: "Verifier" }] : []),
    ...(me.user ? [{ href: "/wallet", label: "Wallet" }] : []), ...(config.demo ? [{ href: "/lab", label: "Attack lab" }] : []),
  ];
  const current = config.personas.find((p) => p.name === me.user?.name);
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3">Skip to content</a>
      {config.demo && (
        <div className="bg-ink text-sm text-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2">
            <label htmlFor="persona">Demo: act as</label>
            <select id="persona" value={current?.id ?? ""} className="min-h-9 max-w-full rounded-md border border-white/30 bg-ink px-2 text-white"
              onChange={async (e) => { const p = config.personas.find((x) => x.id === e.target.value); if (!p) return; try { await actAs(p); if (!staysOn(p.home, path)) router.push(p.home); } catch (x) { toast(message(x), true); } }}>
              <option value="" disabled>Choose a person…</option>
              {config.personas.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.role}</option>)}
            </select>
            <span className="text-white/70">Local test chain. Nothing here is a real credential.</span>
          </div>
        </div>
      )}
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link href="/" className="flex items-center gap-2 text-lg font-bold tracking-tight"><Seal />TrustSeal</Link>
          <nav aria-label="Main" className="order-3 -mx-1 flex w-full gap-1 overflow-x-auto sm:order-none sm:w-auto sm:flex-1">
            {links.map((l) => <Link key={l.href} href={l.href} aria-current={path.startsWith(l.href) ? "page" : undefined} className={`whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium ${path.startsWith(l.href) && !(l.href === "/verify" && path.startsWith("/verifier")) ? "bg-brand-soft text-brand" : "text-muted hover:text-ink"}`}>{l.label}</Link>)}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            {me.user ? <><span className="hidden max-w-48 truncate text-muted md:inline" title={me.user.email}>{me.user.name ?? me.user.email}</span><Button kind="secondary" small onClick={async () => { await signOut(); router.push("/"); }}>Sign out</Button></>
              : <Link href="/login" className="inline-flex min-h-9 items-center rounded-lg bg-brand px-3 font-medium text-white">Sign in</Link>}
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-6xl px-4 py-8">{children}</main>
    </>
  );
}
/** Page gate: explains who a page is for instead of showing an empty one. */
export function Gate({ ok, title, children, text }: { ok: boolean; title: string; text: string; children: ReactNode }) {
  const path = usePathname();
  if (ok) return children;
  return <div className="mx-auto max-w-md py-10 text-center"><h1 className="mb-2">{title}</h1><p className="mb-6 text-muted">{text}</p><Link className="link" href={`/login?next=${encodeURIComponent(path)}`}>Sign in</Link></div>;
}

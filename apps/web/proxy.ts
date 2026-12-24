import { NextResponse, type NextRequest } from "next/server";

/** The wallet's keys live in this origin, so only our own scripts may run here. Each response gets a fresh nonce. */
export function proxy(req: NextRequest) {
  const dev = process.env.NODE_ENV !== "production", nonce = btoa(crypto.randomUUID());
  const https = process.env.PUBLIC_URL?.startsWith("https://");
  const rpc = process.env.PUBLIC_RPC_URL || (process.env.CHAIN_ID === "80002" ? "https://rpc-amoy.polygon.technology" : "");
  const csp = [
    "default-src 'self'", `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data:", "font-src 'self'",
    `connect-src 'self'${rpc ? ` ${new URL(rpc).origin}` : ""}`, "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
  ].join("; ");
  const headers = new Headers(req.headers);
  headers.set("x-nonce", nonce);
  headers.set("content-security-policy", csp);
  const res = NextResponse.next({ request: { headers } });
  res.headers.set("content-security-policy", csp);
  if (https) res.headers.set("strict-transport-security", "max-age=31536000");
  return res;
}
export const config = { matcher: ["/((?!v1/|_next/static|_next/image|icon.svg|manifest.webmanifest).*)"] };

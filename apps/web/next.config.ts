import type { NextConfig } from "next";
import path from "node:path";

const config: NextConfig = {
  transpilePackages: ["@trustseal/verify"],
  outputFileTracingRoot: path.join(import.meta.dirname, "../.."),
  turbopack: { root: path.join(import.meta.dirname, "../..") },
  poweredByHeader: false,
  devIndicators: false,
  experimental: { proxyClientMaxBodySize: "45mb" },
  // One origin for the browser: session cookies stay first-party and strict.
  rewrites: async () => [{ source: "/v1/:path*", destination: `${process.env.API_URL ?? "http://127.0.0.1:4000"}/v1/:path*` }],
  headers: async () => [{ source: "/:path*", headers: [
    { key: "X-Frame-Options", value: "DENY" }, { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "no-referrer" }, { key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'" },
  ] }],
};
export default config;

import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { Shell } from "@/components/shell";
import { AppProvider } from "@/lib/app";
import "./globals.css";

export const metadata: Metadata = { title: "TrustSeal", description: "Check any credential. See who's allowed to issue it." };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#1e3a8a" };
export default async function Layout({ children }: { children: ReactNode }) {
  await headers(); // render per request, so every script carries that request's CSP nonce
  return <html lang="en"><body><AppProvider><Shell>{children}</Shell></AppProvider></body></html>;
}

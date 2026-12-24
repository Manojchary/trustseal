import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Shell } from "@/components/shell";
import { AppProvider } from "@/lib/app";
import "./globals.css";

export const metadata: Metadata = { title: "TrustSeal", description: "Check any credential. See who's allowed to issue it." };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#1e3a8a" };
export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body><AppProvider><Shell>{children}</Shell></AppProvider></body></html>;
}

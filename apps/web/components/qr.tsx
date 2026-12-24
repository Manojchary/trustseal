"use client";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
export function Qr({ value }: { value: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => { QRCode.toDataURL(value, { width: 480, margin: 2, color: { dark: "#0f172a", light: "#ffffff" } }).then(setSrc); }, [value]);
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt="QR code for this request" className="aspect-square w-64 rounded-xl border border-line" /> : <div className="aspect-square w-64 rounded-xl bg-slate-100" />;
}

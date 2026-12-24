"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Receipt } from "@/components/receipt";
import { Button, Loading } from "@/components/ui";
import { useLoad } from "@/lib/app";

export default function ReceiptPage() {
  const { id } = useParams<{ id: string }>();
  const { data: r, error, reload } = useLoad<any>(`/presentation-requests/${id}/receipt`);
  if (!r) return <Loading error={error} retry={reload} />;
  const save = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([r.receipt], { type: "application/jwt" })); a.download = `trustseal-receipt-${id.slice(0, 8)}.jwt`; a.click(); URL.revokeObjectURL(a.href); };
  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex flex-wrap items-center gap-3 print:hidden"><Link href={`/verifier/${id}`} className="link flex-1 text-sm">Back to the result</Link><Button kind="secondary" onClick={save}>Download signed file</Button><Button onClick={() => window.print()}>Print or save as PDF</Button></div>
      <Receipt r={r} />
    </div>
  );
}

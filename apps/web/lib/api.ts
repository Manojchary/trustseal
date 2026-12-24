export class ApiError extends Error {
  constructor(public status: number, public type: string, message: string) { super(message); }
}
export async function api<T = any>(path: string, body?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/v1${path}`, body === undefined ? { cache: "no-store" } : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  } catch { throw new ApiError(0, "offline", "We couldn't reach TrustSeal. Check your connection and try again."); }
  const text = await r.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  if (!r.ok) throw new ApiError(r.status, data?.title ?? "error", data?.detail ?? "TrustSeal isn't responding. Try again in a moment.");
  return data;
}
export const message = (e: unknown) => {
  const x = e as any;
  if (x?.code === 4001 || /user rejected|denied/i.test(x?.message ?? "")) return "You declined in your wallet. Nothing was changed.";
  return x?.shortMessage ?? x?.message ?? "Something went wrong.";
};
const IN = { timeZone: "Asia/Kolkata" } as const;
export const when = (t?: number | string | null) => (t ? new Date(typeof t === "number" ? t * 1000 : t).toLocaleString("en-IN", { ...IN, day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "—");
export const day = (t?: number | string | null) => (t ? new Date(typeof t === "number" ? t * 1000 : t).toLocaleDateString("en-IN", { ...IN, day: "numeric", month: "short", year: "numeric" }) : "—");
export const sentence = (s: string) => { const t = s.replaceAll("_", " ").toLowerCase(); return t[0].toUpperCase() + t.slice(1); };

import { invitation } from "@/data/invitation";

export type Wish = { id: string; name: string; message: string; ts: number };
export type Mode = "postgres" | "blob" | "memory";
const COOLDOWN_KEY = "ghg-last-wish";

export class ApiError extends Error { constructor(public status: number) { super(`api_${status}`); } }

export async function fetchWishes(): Promise<{ wishes: Wish[]; mode: Mode }> {
  const r = await fetch("/api/wishes", { cache: "no-store" });
  if (!r.ok) throw new ApiError(r.status);
  return (await r.json()) as { wishes: Wish[]; mode: Mode };
}
export async function addWish(name: string, message: string): Promise<{ wish: Wish; mode: Mode }> {
  const r = await fetch("/api/wishes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, message, website: "" }) });
  if (!r.ok) throw new ApiError(r.status);
  try { localStorage.setItem(COOLDOWN_KEY, String(Date.now())); } catch { /* ignore */ }
  return (await r.json()) as { wish: Wish; mode: Mode };
}
export function cooldownRemaining(): number {
  try {
    const last = Number(localStorage.getItem(COOLDOWN_KEY) || 0);
    return Math.max(0, Math.ceil((last + invitation.wishes.cooldownSeconds * 1000 - Date.now()) / 1000));
  } catch { return 0; }
}

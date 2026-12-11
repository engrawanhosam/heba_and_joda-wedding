import { NextResponse } from "next/server";
import { getStore, hashIp } from "@/lib/wishes-store";
import { sanitize, LIMITS } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const NO_CACHE = { "Cache-Control": "no-store" };
/** لا ننتظر التخزين أكثر من 8 ثوانٍ (يمنع تعليق الطلب إن كان الاتصال معطلاً) */
const guard = <T,>(p: Promise<T>) => Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), 8000))]);

export async function GET() {
  const store = getStore();
  if (!store) return NextResponse.json({ error: "not_configured" }, { status: 503, headers: NO_CACHE });
  try { return NextResponse.json({ wishes: await guard(store.list(100)), mode: store.mode }, { headers: NO_CACHE }); }
  catch { return NextResponse.json({ error: "failed" }, { status: 500, headers: NO_CACHE }); }
}

export async function POST(req: Request) {
  const store = getStore();
  if (!store) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "bad_request" }, { status: 400 }); }
  if (body.website) return NextResponse.json({ ok: true }); // فخ الروبوتات
  const name = sanitize(String(body.name ?? ""), LIMITS.name);
  const message = sanitize(String(body.message ?? ""), LIMITS.message);
  if (!name || !message) return NextResponse.json({ error: "empty" }, { status: 400 });
  const ip = hashIp((req.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim());
  const now = Date.now();
  try {
    if ((await guard(store.countSince(now - 3600_000, ip))) >= 5 || (await guard(store.countSince(now - 60_000))) >= 20) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
    const wish = { id: crypto.randomUUID(), name, message, ts: now, ip };
    await guard(store.add(wish));
    return NextResponse.json({ wish: { id: wish.id, name, message, ts: now }, mode: store.mode }, { status: 201 });
  } catch { return NextResponse.json({ error: "failed" }, { status: 500 }); }
}

/** حذف تهنئة (اختياري): يتطلب متغير ADMIN_KEY في Vercel ورأس x-admin-key. */
export async function DELETE(req: Request) {
  const store = getStore();
  const key = process.env.ADMIN_KEY;
  if (!store || !key || req.headers.get("x-admin-key") !== key) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  try { return NextResponse.json({ removed: await store.remove(id) }); } catch { return NextResponse.json({ error: "failed" }, { status: 500 }); }
}

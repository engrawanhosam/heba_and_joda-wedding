import "server-only";
import { createHash } from "node:crypto";
import type { Pool } from "pg";

export type Wish = { id: string; name: string; message: string; ts: number };
type Stored = Wish & { ip: string };
export type Mode = "postgres" | "blob" | "memory" | "none";

export interface Store {
  mode: Mode;
  list(limit: number): Promise<Wish[]>;
  add(w: Stored): Promise<void>;
  countSince(sinceTs: number, ip?: string): Promise<number>;
  remove(id: string): Promise<boolean>;
}
const pub = ({ id, name, message, ts }: Stored): Wish => ({ id, name, message, ts });
export const hashIp = (ip: string) => createHash("sha256").update(`ghg:${ip}`).digest("hex").slice(0, 24);

/* ---------- Postgres (Neon / Vercel Postgres / أي PostgreSQL): الجدول يُنشأ تلقائياً ---------- */
export function createPostgresStore(pool: Pick<Pool, "query">): Store {
  let ready: Promise<unknown> | null = null;
  const init = () => (ready ??= (async () => {
    await pool.query(`create table if not exists wishes (id text primary key, name text not null, message text not null, ts bigint not null, ip text not null)`);
    await pool.query(`create index if not exists wishes_ts_idx on wishes (ts)`);
  })().catch((e) => { ready = null; throw e; }));
  return {
    mode: "postgres",
    async list(limit) { await init(); const r = await pool.query(`select id, name, message, ts from wishes order by ts desc limit $1`, [limit]); return r.rows.map((x: { id: string; name: string; message: string; ts: string }) => ({ id: x.id, name: x.name, message: x.message, ts: Number(x.ts) })); },
    async add(w) { await init(); await pool.query(`insert into wishes (id, name, message, ts, ip) values ($1,$2,$3,$4,$5)`, [w.id, w.name, w.message, w.ts, w.ip]); },
    async countSince(since, ip) { await init(); const r = ip ? await pool.query(`select count(*)::int as n from wishes where ts > $1 and ip = $2`, [since, ip]) : await pool.query(`select count(*)::int as n from wishes where ts > $1`, [since]); return Number(r.rows[0].n); },
    async remove(id) { await init(); const r = await pool.query(`delete from wishes where id = $1`, [id]); return (r.rowCount ?? 0) > 0; },
  };
}

/* ---------- Vercel Blob: ملف JSON واحد ---------- */
function createBlobStore(): Store {
  const PATH = "guestbook/wishes.json";
  async function read(): Promise<Stored[]> {
    const { list } = await import("@vercel/blob");
    const { blobs } = await list({ prefix: PATH, limit: 1 });
    if (!blobs[0]) return [];
    const r = await fetch(`${blobs[0].url}?t=${Date.now()}`, { cache: "no-store" });
    if (!r.ok) return [];
    try { return (await r.json()) as Stored[]; } catch { return []; }
  }
  async function write(all: Stored[]) {
    const { put } = await import("@vercel/blob");
    await put(PATH, JSON.stringify(all.slice(0, 500)), { access: "public", addRandomSuffix: false, allowOverwrite: true, contentType: "application/json", cacheControlMaxAge: 0 });
  }
  return {
    mode: "blob",
    async list(limit) { return (await read()).sort((a, b) => b.ts - a.ts).slice(0, limit).map(pub); },
    async add(w) { const all = await read(); all.unshift(w); await write(all); },
    async countSince(since, ip) { return (await read()).filter((x) => x.ts > since && (!ip || x.ip === ip)).length; },
    async remove(id) { const all = await read(); const next = all.filter((x) => x.id !== id); if (next.length === all.length) return false; await write(next); return true; },
  };
}

/* ---------- ذاكرة (للتجربة المحلية فقط، تُفقد عند إعادة التشغيل) ---------- */
export function createMemoryStore(): Store {
  const g = globalThis as unknown as { __ghgWishes?: Stored[] };
  const all = (g.__ghgWishes ??= []);
  return {
    mode: "memory",
    async list(limit) { return [...all].sort((a, b) => b.ts - a.ts).slice(0, limit).map(pub); },
    async add(w) { all.unshift(w); },
    async countSince(since, ip) { return all.filter((x) => x.ts > since && (!ip || x.ip === ip)).length; },
    async remove(id) { const i = all.findIndex((x) => x.id === id); if (i < 0) return false; all.splice(i, 1); return true; },
  };
}

/** يكتشف تلقائياً أي تخزين متصل بمشروع Vercel: PostgreSQL أولاً، ثم Blob، ثم الذاكرة محلياً فقط. */
let cached: Store | null = null;
export function getStore(): Store | null {
  if (cached) return cached;
  const url = process.env.POSTGRES_URL || process.env.DATABASE_URL || process.env.POSTGRES_PRISMA_URL || process.env.POSTGRES_URL_NON_POOLING;
  if (url) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Pool } = require("pg") as typeof import("pg");
    const local = /localhost|127\.0\.0\.1/.test(url);
    const clean = url.replace(/[?&]sslmode=[^&]*/g, "").replace(/[?&]supa=[^&]*/g, "");
    cached = createPostgresStore(new Pool({ connectionString: clean, ssl: local ? undefined : { rejectUnauthorized: false }, max: 1, idleTimeoutMillis: 10000 }));
  } else if (process.env.BLOB_READ_WRITE_TOKEN) cached = createBlobStore();
  else if (process.env.NODE_ENV !== "production") cached = createMemoryStore();
  return cached;
}

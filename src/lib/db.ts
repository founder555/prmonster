import type { Env } from "../env";

export class DbError extends Error {
  constructor(public status: number, public code: string | undefined, message: string) { super(message); }
}

/** Minimal PostgREST client using the service role. Server-side only; RLS still protects anon/authenticated. */
export class Db {
  private base: string; private headers: Record<string, string>;
  constructor(env: Pick<Env, "SUPABASE_URL" | "SUPABASE_SERVICE_ROLE_KEY">) {
    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) throw new Error("Supabase not configured");
    this.base = env.SUPABASE_URL.replace(/\/$/, "") + "/rest/v1";
    const k = env.SUPABASE_SERVICE_ROLE_KEY;
    this.headers = { apikey: k, "content-type": "application/json", ...(k.startsWith("eyJ") ? { authorization: `Bearer ${k}` } : {}) };
  }
  private async req<T>(method: string, path: string, body?: unknown, extra: Record<string, string> = {}): Promise<T> {
    const r = await fetch(this.base + path, { method, headers: { ...this.headers, ...extra }, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await r.text();
    const data = text ? JSON.parse(text) : null;
    if (!r.ok) throw new DbError(r.status, data?.code, data?.message ?? `db ${method} ${path} ${r.status}`);
    return data as T;
  }
  rpc<T = unknown>(fn: string, args: Record<string, unknown>) { return this.req<T>("POST", `/rpc/${fn}`, args); }
  select<T = unknown>(table: string, query: string) { return this.req<T[]>("GET", `/${table}?${query}`); }
  insert<T = unknown>(table: string, rows: unknown, opts: { upsertOn?: string; ignoreDuplicates?: boolean } = {}) {
    const prefer = ["return=representation"];
    if (opts.upsertOn) prefer.push(opts.ignoreDuplicates ? "resolution=ignore-duplicates" : "resolution=merge-duplicates");
    return this.req<T[]>("POST", `/${table}${opts.upsertOn ? `?on_conflict=${opts.upsertOn}` : ""}`, rows, { prefer: prefer.join(",") });
  }
  update<T = unknown>(table: string, query: string, patch: unknown) {
    return this.req<T[]>("PATCH", `/${table}?${query}`, patch, { prefer: "return=representation" });
  }
  delete(table: string, query: string) { return this.req<null>("DELETE", `/${table}?${query}`); }
  /** One page of a select by Range header; with count, also the exact total from Content-Range ("0-999/9247"). */
  private async page<T>(path: string, from: number, to: number, count: boolean): Promise<{ rows: T[]; total: number | null }> {
    const r = await fetch(this.base + path, { method: "GET", headers: { ...this.headers, "range-unit": "items", range: `${from}-${to}`, ...(count ? { prefer: "count=exact" } : {}) } });
    const text = await r.text(); const data = text ? JSON.parse(text) : null;
    const m = /\/(\d+)\s*$/.exec(r.headers.get("content-range") ?? "");
    if (r.status === 416) return { rows: [], total: m ? Number(m[1]) : null }; // range past the end
    if (!r.ok) throw new DbError(r.status, data?.code, data?.message ?? `db GET ${path} ${r.status}`);
    return { rows: (data ?? []) as T[], total: m ? Number(m[1]) : null };
  }
  /**
   * Every row of a select, past PostgREST's 1,000-row cap (max-rows): pages by Range header, the first with count=exact,
   * the rest in parallel. The query must not carry limit/offset; without an order it is ordered by id so pages are stable.
   */
  async selectAll<T = unknown>(table: string, query: string, opts: { max?: number; parallel?: number } = {}): Promise<T[]> {
    const max = opts.max ?? 50_000; const par = Math.max(1, opts.parallel ?? 4);
    const q = /(^|&)order=/.test(query) ? query : `${query}${query ? "&" : ""}order=id.asc`;
    const path = `/${table}?${q}`;
    const first = await this.page<T>(path, 0, Math.min(1000, max) - 1, true);
    const out: T[] = [...first.rows]; const step = first.rows.length;
    if (!step || out.length >= max) return out.slice(0, max);
    if (first.total == null) { // no count returned: walk pages until a short one
      while (out.length < max) { const p = await this.page<T>(path, out.length, out.length + step - 1, false); out.push(...p.rows); if (p.rows.length < step) break; }
      return out.slice(0, max);
    }
    const total = Math.min(max, first.total); const starts: number[] = []; for (let s = step; s < total; s += step) starts.push(s);
    for (let i = 0; i < starts.length; i += par) {
      const pages = await Promise.all(starts.slice(i, i + par).map((s) => this.page<T>(path, s, Math.min(s + step, total) - 1, false)));
      for (const p of pages) out.push(...p.rows);
    }
    return out.slice(0, max);
  }
  /** Exact row count of a filter (no select= in it; PostgREST count=exact, reads one row). */
  async count(table: string, filter = ""): Promise<number> {
    const r = await this.page<unknown>(`/${table}?${filter}${filter ? "&" : ""}select=id`, 0, 0, true);
    return r.total ?? r.rows.length;
  }
  async health(): Promise<boolean> {
    const r = await this.select("desks", "select=id&limit=1"); return Array.isArray(r);
  }
}

export async function audit(db: Db, row: { actor: string; action: string; entity: string; entity_id?: string; scan_id?: string; trace_id?: string; detail?: unknown }) {
  await db.insert("audit_log", { detail: {}, ...row });
}
export async function scanEvent(db: Db, scanId: string, kind: string, stage: string, message: string, data: unknown = {}) {
  return db.rpc<number>("append_scan_event", { p_scan: scanId, p_kind: kind, p_stage: stage, p_message: message, p_data: data });
}

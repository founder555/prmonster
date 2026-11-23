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

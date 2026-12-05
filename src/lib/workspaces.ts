/**
 * Workspaces (Sam, 2026-12-04): every brand, identity, company or person a user runs a scan on is its own workspace.
 * Limits: Free 1, Starter 1, Pro 5 (WORKSPACE_LIMITS). No new table: a workspace is computed from what exists.
 *   - A scan makes a new `subjects` row every time (firm.ts / scan.ts intake), so one brand scanned three times is three
 *     subject rows. A workspace groups the user's subjects by a key: the site's host when the subject has a site
 *     ("site:aloya.cy"), else the name with case, spaces, hyphens and accents ignored ("name:samueladuberekorang").
 *   - The user's subjects: those of scans they own (scans.owner_user_id, set by claim), plus subjects they own outright
 *     (subjects.owner_user_id, a verified claim). Failed and cancelled scans do not count.
 *   - The plan: the user's subscriptions row while live (active, trialing, past_due), else Free.
 * Over the limit (existing users, e.g. a Starter account with many test scans, or a Pro plan that ended): nothing is
 * taken away. The first `limit` workspaces stay active and the rest are View only: their briefs and drafts stay
 * readable, approvals are refused (WorkspaceError read_only) and the desks draft nothing new for them. Which ones stay
 * active, in order: the workspace the user paid from (audit subject.anchored by the user, newest first), then one they
 * own by a verified claim, then the one they have had longest. Paying from a View only workspace's brief makes it the
 * active one.
 * New workspaces beyond the limit are refused where a scan is claimed (POST /api/scans/:id/claim and the ready-email
 * claim): 402 { error: "workspace_limit" } with the upgrade line. A rescan of a workspace they already have is always fine.
 */
import { nameKey, personName } from "./names";
import { LIVE } from "./billing";
import { PLAN_CAPS } from "./plan-caps";

type Any = Record<string, any>;
export interface WsDb { select<T = Any>(table: string, query: string): Promise<T[]> }
export type Tier = "free" | "starter" | "pro";
export const WORKSPACE_LIMITS: Record<Tier, number> = { free: 1, starter: PLAN_CAPS.starter.workspaces, pro: PLAN_CAPS.pro.workspaces };
export const TIER_NAME: Record<Tier, string> = { free: "Free", starter: "Starter", pro: "Pro" };
export const COOKIE = "pm_ws";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NOT_COUNTED = new Set(["failed", "cancelled"]);

export interface Workspace {
  key: string; name: string; site: string | null; kind: string | null;
  subjectIds: string[]; scanIds: string[];          // scans newest first
  briefScanId: string | null;                        // newest scan of this workspace with a brief
  todaySubjectId: string | null;                     // a subject the app can act on (anchored on the user's scan, or owned)
  readOnly: boolean;
}
export interface Workspaces { tier: Tier; limit: number; used: number; items: Workspace[]; cancels: string | null; renews: string | null }

export const hostOf = (u: unknown) => { try { return new URL(String(u)).hostname.replace(/^www\./, "").toLowerCase(); } catch { return null; } };
/** The workspace key of one subject (and the scan that made it, for subjects not filled in yet). */
export function workspaceKey(subject: { primary_url?: string | null; display_name?: string | null } | null | undefined,
  scan?: { id?: string; input_kind?: string | null; input_raw?: string | null; input_normalized?: string | null } | null): string {
  const site = hostOf(subject?.primary_url) ?? (scan?.input_kind === "url" ? hostOf(scan.input_normalized ?? scan.input_raw) : null);
  if (site) return `site:${site}`;
  const k = nameKey(subject?.display_name ?? scan?.input_raw ?? "");
  return k ? `name:${k}` : `scan:${scan?.id ?? "unknown"}`;
}
const inList = (ids: string[]) => `in.(${ids.join(",")})`;

/** Every workspace of the user with its plan, limit and which are View only. Read only. */
export async function listWorkspaces(db: WsDb, userId: string): Promise<Workspaces> {
  if (!UUID.test(userId)) throw new Error("bad user id");
  const [scans, owned, subs, paid] = await Promise.all([
    db.select<Any>("scans", `owner_user_id=eq.${userId}&select=id,subject_id,input_kind,input_raw,input_normalized,state,created_at,claimed_at&order=created_at.desc&limit=300`),
    db.select<Any>("subjects", `owner_user_id=eq.${userId}&select=id,display_name,primary_url,owner_user_id,active_scan_id,kind&limit=100`),
    db.select<Any>("subscriptions", `user_id=eq.${userId}&select=plan,status,stripe_subscription_id,cancel_at_period_end,current_period_end`),
    db.select<Any>("audit_log", `action=eq.subject.anchored&actor=eq.user:${userId}&select=entity_id,at&order=at.desc&limit=50`).catch(() => [] as Any[]),
  ]);
  const counted = scans.filter((s) => !NOT_COUNTED.has(s.state));
  const sids = [...new Set(counted.map((s) => s.subject_id).filter((x): x is string => !!x && UUID.test(x)))].filter((id) => !owned.some((o) => o.id === id));
  const subjects = new Map<string, Any>(owned.map((o) => [o.id, o]));
  for (let i = 0; i < sids.length; i += 100) for (const r of await db.select<Any>("subjects", `id=${inList(sids.slice(i, i + 100))}&select=id,display_name,primary_url,owner_user_id,active_scan_id,kind`)) subjects.set(r.id, r);
  const scanIds = counted.map((s) => s.id);
  const withBrief = new Set<string>();
  for (let i = 0; i < scanIds.length; i += 100) for (const r of await db.select<Any>("briefs", `scan_id=${inList(scanIds.slice(i, i + 100))}&select=scan_id&limit=1000`)) withBrief.add(r.scan_id);
  const mine = new Set(scans.map((s) => s.id));

  const by = new Map<string, Workspace & { first: number; paidAt: number; verified: boolean; newest: number }>();
  const add = (key: string, subj: Any | null, scan: Any | null) => {
    let w = by.get(key);
    if (!w) { w = { key, name: "", site: key.startsWith("site:") ? key.slice(5) : null, kind: null, subjectIds: [], scanIds: [], briefScanId: null, todaySubjectId: null, readOnly: false, first: Infinity, paidAt: -1, verified: false, newest: 0 }; by.set(key, w); }
    if (subj && !w.subjectIds.includes(subj.id)) {
      w.subjectIds.push(subj.id);
      if (subj.owner_user_id === userId) w.verified = true;
      const acts = subj.owner_user_id === userId || (subj.active_scan_id && mine.has(subj.active_scan_id));
      if (acts && !w.todaySubjectId) w.todaySubjectId = subj.id;
      if (!w.kind && subj.kind) w.kind = subj.kind;
      if (!w.name && subj.display_name) w.name = String(subj.display_name);
    }
    if (scan) {
      w.scanIds.push(scan.id);
      const t = Date.parse(scan.claimed_at ?? scan.created_at) || 0; if (t < w.first) w.first = t;
      const c = Date.parse(scan.created_at) || 0; if (c > w.newest) w.newest = c;
      if (!w.briefScanId && withBrief.has(scan.id)) w.briefScanId = scan.id;
      if (!w.name && scan.input_raw) w.name = String(scan.input_raw);
    }
  };
  for (const s of counted) { const subj = s.subject_id ? subjects.get(s.subject_id) ?? null : null; add(workspaceKey(subj, s), subj, s); }
  for (const o of owned) if (![...by.values()].some((w) => w.subjectIds.includes(o.id))) add(workspaceKey(o, null), o, null);
  paid.forEach((p, i) => { for (const w of by.values()) if (w.subjectIds.includes(p.entity_id) && w.paidAt < 0) w.paidAt = paid.length - i; });

  const sub = subs[0];
  const live = !!sub?.stripe_subscription_id && LIVE.has(sub.status) && (sub.plan === "starter" || sub.plan === "pro");
  const tier: Tier = live ? sub.plan : "free";
  const limit = WORKSPACE_LIMITS[tier];
  const all = [...by.values()].sort((a, b) => (b.paidAt - a.paidAt) || (Number(b.verified) - Number(a.verified)) || (a.first - b.first));
  all.forEach((w, i) => { w.readOnly = i >= limit;
    if (!w.name) w.name = w.site ?? "Your brief";
    else if (!w.site && (w.kind === "person" || w.key.startsWith("name:"))) w.name = personName(w.name); });
  const items: Workspace[] = all.map(({ first: _f, paidAt: _p, verified: _v, newest: _n, ...w }) => w);
  return { tier, limit, used: items.length, items,
    cancels: live && sub.cancel_at_period_end ? sub.current_period_end ?? null : null,
    renews: live && !sub.cancel_at_period_end ? sub.current_period_end ?? null : null };
}

export class WorkspaceError extends Error {
  constructor(public code: "workspace_limit" | "read_only", public tier: Tier, public limit: number) { super(code); }
}
/** The upgrade line for a refused new workspace or a View only one (customer copy: no dashes). */
export function limitMessage(tier: Tier, limit: number): { title: string; body: string; cta: string | null; href: string | null } {
  if (tier === "pro") return { title: `You are running ${limit} workspaces.`, body: `Pro runs up to ${limit}. Each brand, company or person you scan is its own workspace. Write to us if you need more.`, cta: null, href: null };
  const plan = tier === "free" ? "The free plan" : "Starter";
  return { title: "This would be a new workspace.", body: `${plan} runs one workspace. Pro lets you run up to ${WORKSPACE_LIMITS.pro}, each with its own brief, drafts and team.`, cta: "See Pro", href: "/account" };
}
export function limitBody(tier: Tier, limit: number) { const m = limitMessage(tier, limit); return { error: "workspace_limit", tier, limit, ...m }; }

/** 402 body for an action on a View only workspace. */
export async function readOnlyBody(db: WsDb, userId: string) {
  const ws = await listWorkspaces(db, userId); const m = limitMessage(ws.tier, ws.limit);
  const plan = ws.tier === "free" ? "The free plan" : TIER_NAME[ws.tier];
  return { error: "workspace_read_only", tier: ws.tier, limit: ws.limit, title: "This workspace is view only.",
    body: ws.tier === "pro" ? m.body : `${plan} runs ${ws.limit === 1 ? "one workspace" : `${ws.limit} workspaces`}. Pro lets you run up to ${WORKSPACE_LIMITS.pro}.`, cta: m.cta, href: m.href };
}

/** Before a claim: may this user add the scan's workspace? Same workspace as one they have: yes. New and at the limit: no. */
export async function checkClaim(db: WsDb, userId: string, scanId: string): Promise<{ ok: true; key: string } | { ok: false; key: string; tier: Tier; limit: number }> {
  const [s] = await db.select<Any>("scans", `id=eq.${scanId}&select=id,subject_id,input_kind,input_raw,input_normalized,state,owner_user_id`);
  if (!s) return { ok: true, key: "" };
  const [subj] = s.subject_id ? await db.select<Any>("subjects", `id=eq.${s.subject_id}&select=id,display_name,primary_url`) : [];
  const key = workspaceKey(subj ?? null, s);
  if (s.owner_user_id === userId || NOT_COUNTED.has(s.state)) return { ok: true, key };
  const ws = await listWorkspaces(db, userId);
  if (ws.items.some((w) => w.key === key)) return { ok: true, key };
  if (ws.used >= ws.limit) return { ok: false, key, tier: ws.tier, limit: ws.limit };
  return { ok: true, key };
}

/** The owner of a subject (verified owner, else the owner of its active scan). */
export async function subjectOwner(db: WsDb, subjectId: string): Promise<string | null> {
  const [s] = await db.select<Any>("subjects", `id=eq.${subjectId}&select=owner_user_id,active_scan_id`);
  if (!s) return null; if (s.owner_user_id) return s.owner_user_id;
  if (!s.active_scan_id) return null;
  const [a] = await db.select<Any>("scans", `id=eq.${s.active_scan_id}&select=owner_user_id`);
  return a?.owner_user_id ?? null;
}
/** Is the subject in one of its owner's active (not View only) workspaces? No owner found: true (the plan gate decides). */
export async function subjectActive(db: WsDb, subjectId: string, userId?: string | null): Promise<boolean> {
  const uid = userId ?? (await subjectOwner(db, subjectId)); if (!uid || !UUID.test(uid)) return true;
  const ws = await listWorkspaces(db, uid);
  const w = ws.items.find((x) => x.subjectIds.includes(subjectId));
  return !w || !w.readOnly;
}

/** The workspace a request is about: ?w= when it is theirs, else the cookie, else the first active one. */
export function pickWorkspace(ws: Workspaces, wanted?: string | null, cookie?: string | null): Workspace | null {
  const f = (k?: string | null) => (k ? ws.items.find((w) => w.key === k) ?? null : null);
  return f(wanted) ?? f(cookie) ?? ws.items.find((w) => !w.readOnly) ?? ws.items[0] ?? null;
}
export const workspaceOfScan = (ws: Workspaces, scanId: string) => ws.items.find((w) => w.scanIds.includes(scanId)) ?? null;
export const workspaceOfSubject = (ws: Workspaces, subjectId: string) => ws.items.find((w) => w.subjectIds.includes(subjectId)) ?? null;
/** Cookie value: the key, URL-encoded (keys are "site:host" or "name:letters"). */
export const cookieValue = (key: string) => encodeURIComponent(key);
export const readCookie = (header: string | null | undefined): string | null => {
  const m = String(header ?? "").match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`)); if (!m) return null;
  try { return decodeURIComponent(m[1]); } catch { return null; }
};
export const setCookie = (key: string) => `${COOKIE}=${cookieValue(key)}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax`;

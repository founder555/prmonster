/**
 * App Review view model (lab /review, approved 2026-11-28): Pitch Desk outreach rows -> the item shape the Review screen
 * renders (port of lab/concepts/app1/data.py item()). Pure; no I/O. Nothing here sends.
 */
import { ITEM, itemLabel, itemOfRow, type ItemType } from "./item-types";
import { routeKindOf } from "./routes";
type Any = Record<string, any>;

export function nodash(t: unknown): string {
  if (typeof t !== "string") return t == null ? "" : String(t);
  return t.replace(/(\d)\s*[\u2013\u2014]\s*(\d)/g, "$1 to $2").replace(/\s+[\u2013\u2014-]\s+/g, ", ").replace(/\u2014/g, ", ").replace(/\u2013/g, "-")
    .replace(/(\w)'(\w)/g, "$1\u2019$2");
}
/** Quotes come from pages read as markdown; show them as plain text (port of mdclean.plain, simplified). */
export function plain(q: unknown): string {
  if (typeof q !== "string") return "";
  let t = q.replace(/\s+/g, " ").trim().replace(/\*\*|__|`/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
  t = t.replace(/\s*\|\s*/g, ", ").replace(/ \u2022 /g, ", ").replace(/\u2022/g, ",");
  t = t.replace(/(?:^|\s)#{1,6}\s+/g, " ").trim();
  t = t.replace(/(?<=[.!?])\s+[a-z0-9-]+\.[a-z]{2,}(\/\S*)?$/, "");
  return t.trim();
}
export const host = (u: unknown) => { try { return new URL(String(u)).hostname.replace(/^www\./, ""); } catch { return ""; } };
const shortUrl = (u: unknown) => String(u ?? "").replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
/**
 * Route order (HANDOFF rule 29, VISION §3): listings first, then the other routes (showcases, applications, awards,
 * podcasts, talks, articles...), journalist emails last. Inside a route, item types keep the ITEM order.
 */
const ITEM_ORDER = Object.keys(ITEM) as ItemType[];
export function reviewRank(o: Any): number {
  const it = itemOfRow(o);
  const route = it === "journalist_email" ? 3 : it === "listing" || it === "profile_fix" || routeKindOf(o.place?.channel_type) === "listing" ? 1 : 2;
  return route * 100 + ITEM_ORDER.indexOf(it);
}
const shortPlace = (n: string) => n.replace(/\s*\([^)]*\)\s*$/, "").replace(/\s+-\s+.*$/, "").trim() || n;

export function reviewItem(o: Any, tz?: string | null) {
  const pl = o.place ?? {}; const claims: Any[] = Array.isArray(o.claims) ? o.claims : []; const g = o.guard ?? {};
  const refs: Record<string, Any> = {};
  for (const c of claims) for (const s of c?.sources ?? []) if (s?.ref) refs[s.ref] = s;
  const order: string[] = [];
  const num = (ref: string) => { if (!(ref in refs)) return null; if (!order.includes(ref)) order.push(ref); return order.indexOf(ref) + 1; };
  const qs: Record<string, string> = {}; for (const q of g.questions ?? []) if (q?.need) qs[q.need] = q.question;
  const parts: Any[] = []; let subject: Any | null = null;
  for (const p of o.draft?.parts ?? []) {
    const paras: Any[][] = [[]];
    for (const s of p.segments ?? []) {
      const raw = String(s?.text ?? "");
      if (raw === "\n\n" || !raw.trim()) { if (raw === "\n\n" && paras[paras.length - 1].length) paras.push([]); continue; }
      const t = raw.trim();
      if (s.kind === "placeholder") { const need = t.replace(/^\[|\]$/g, ""); paras[paras.length - 1].push({ t: need, k: "gap", q: nodash(qs[need] ?? "Tell us in your words."), refs: [] }); continue; }
      const rs = (s.sources ?? []).map((x: string) => num(x)).filter((n: number | null) => n) as number[];
      paras[paras.length - 1].push({ t: nodash(t), k: s.kind === "claim" && rs.length ? "c" : "n", refs: rs });
    }
    const part = { key: p.key, label: nodash(p.label), text: String(p.text ?? ""), paras: paras.filter((x) => x.length) };
    if (p.key === "subject_line") subject = part; else parts.push(part);
  }
  const sources = order.map((ref, k) => ({ n: k + 1, own: ref.startsWith("V"), label: ref.startsWith("V") ? "Your words" : nodash(refs[ref].label).replace(/\.$/, ""),
    url: refs[ref].url, dom: shortUrl(refs[ref].url), quote: nodash(plain(refs[ref].quote)) }));
  const checks = (g.claim_check?.flagged ?? []).filter((f: Any) => f?.action === "rewritten")
    .map((f: Any) => ({ part: f.part, was: nodash(f.text), why: nodash(f.problem).replace('"', "\u201c").replace('"', "\u201d"), now: nodash(f.fix ?? "") }));
  const item = itemOfRow(o);
  const [kind, type, cta] = ITEM[item].review;
  const approvedAt = o.approved_at ? new Date(o.approved_at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: tz || "UTC" }) : null;
  return {
    id: o.id, kind, type, cta, item, label: nodash(itemLabel(item, String(pl.name ?? ""))), place: nodash(shortPlace(String(pl.name ?? ""))), place_full: nodash(pl.name), url: pl.url ?? null, dom: host(pl.url),
    why: pl.fit_reason ? nodash(pl.fit_reason) : null, subject, parts, sources, checks,
    gaps: parts.reduce((n, p) => n + p.paras.flat().filter((l: Any) => l.k === "gap").length, 0),
    checked: g.claim_check?.checked ?? null, st: o.state, hash: o.state === "approved" ? o.approved_hash : o.body_hash, approved_at: approvedAt,
    // Its pending card in the approvals queue (approve goes through it); null for older drafts without one.
    card: o.card?.id ? { id: o.card.id } : null, subject_id: o.card?.subject_id ?? o.subject_id ?? null,
  };
}

/** D for the Review page: the owner's subject and the drafts waiting for them (approved ones fill the Approved folder). */
export function reviewData(rows: Any[], subject: { name: string; site: string }, tz?: string | null) {
  const items = rows.filter((o) => o.state === "awaiting_approval" || o.state === "approved")
    .sort((a, b) => (reviewRank(a) - reviewRank(b)) || String(a.created_at).localeCompare(String(b.created_at)))
    .map((o) => reviewItem(o, tz));
  return { subject, items };
}

/** Safe inline JSON for a <script> block. */
export const inlineJson = (o: unknown) => JSON.stringify(o).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

/**
 * Brief v10 view model (Sam approved 2026-11-25 16:52). Server port of work/ui/brief10/data.py: everything the
 * /brief/:id screen shows, derived from the latest firm brief (content.schema_version 3, content.firm) plus the
 * live agent tables, the open customer questions and the Place Bank match. Nothing is invented; display text is
 * cleaned of em/en dashes. The tier is decided here: anon gets nothing, locked items are not sent in the clear.
 */
import { questionView } from "../agents/firm/questions";
import { personName } from "../lib/names";
import type { Db } from "../lib/db";
import { matchBank, type Profile } from "../agents/firm/brief";
import { judgeHero, probeImage } from "../lib/heroimg";

type Any = Record<string, any>;
export const host = (u?: string | null) => { try { return u ? new URL(u.startsWith("http") ? u : `https://${u}`).hostname.replace(/^www\./, "") : ""; } catch { return ""; } };

/** No em or en dashes in anything a reader sees (Sam 16:04). Same rules as data.py nodash. */
export function nodash(t: unknown): unknown {
  if (typeof t !== "string" || /^(https?:|data:)/.test(t)) return t;
  let s = t.replace(/(\d)\s*[\u2013\u2014]\s*(\d)/g, "$1 to $2").replace(/\s+[\u2013\u2014-]\s+/g, ", ").replace(/\u2014/g, ", ")
    .replace(/[\u2013\u2012]/g, "-").replace(/\u2015/g, ", ");
  return s.replace(/,\s*,/g, ",");
}
const SKIP = new Set(["url", "fav", "src", "id", "evidence_ids", "affects", "source_url", "dom", "domain", "check", "dimension", "category", "kind", "found_by", "hero"]);
function clean(o: unknown, k?: string): any {
  if (Array.isArray(o)) return o.map((v) => clean(v, k));
  if (o && typeof o === "object") return Object.fromEntries(Object.entries(o as Any).map(([kk, v]) => [kk, SKIP.has(kk) ? v : clean(v, kk)]));
  return nodash(o);
}
/** Drops sentences an agent wrote in the first person (agent notes, not customer copy). */
function noFirstPerson(t?: string | null) {
  if (!t) return t ?? null;
  return t.trim().split(/(?<=[.!?])\s+/).filter((s) => !/(^|\s)(I|I'm|I've|I\u2019ve|my|me)(\s|[,.])/.test(s)).join(" ");
}

const KIND: Record<string, string> = { listing_directory: "Directories", review_platform: "Review sites", launch_showcase: "Launch sites", award: "Awards", press_outlet: "Publications",
  journalist: "Journalists", podcast: "Podcasts", speaking_event: "Events", contributed_article: "Guest articles", community: "Communities", newsletter: "Newsletters",
  marketplace: "Marketplaces", gallery_exhibition: "Galleries", grant_program: "Grants", research_deposit: "Research archives", backlink_resource: "Resource pages" };
const LEGACY: Record<string, string | null> = { contribution_publishing: "contributed_article", creator_review_call: "review_platform", expert_request: "journalist", podcast_editorial: "podcast",
  showcase_speaking_award: "speaking_event", local_directory: "listing_directory", research_deposit: "research_deposit", paid_release: null };
const kindOf = (cat?: string | null) => { if (!cat) return null; const c = cat in KIND ? cat : (LEGACY[cat] ?? cat); return c && c in KIND ? c : null; };

const NAMES: Record<string, [string, string]> = { chief_of_staff: ["Chief of staff", "Plans the work and runs the board"], presence_scout: ["Presence scout", "Where you are listed"],
  press_scout: ["Press scout", "Coverage and reporters"], showcase_scout: ["Showcase scout", "Awards, grants, accelerators"], voice_scout: ["Voice scout", "Podcasts and stages"],
  profiles_desk: ["Profiles desk", "Finds you on public platforms"], archivist: ["Archivist", "Files the proof"], fact_checker: ["Fact-checker", "Re-reads every claim"],
  outlet_fit_critic: ["Fit critic", "Rates every place"], interviewer: ["Interviewer", "Writes your questions"], copy_desk: ["Copy chief", "Puts every line in plain words"],
  place_harvester: ["Place harvester", "Grows the Place Bank"] };
function did(c: Record<string, number>) {
  const n = (t: string) => c[t] ?? 0; const parts: string[] = [];
  for (const [tools, one, many] of [[["web_search"], "search", "searches"], [["read_pages", "browse"], "page read", "page reads"], [["propose_place"], "place proposed", "places proposed"],
    [["record_finding"], "finding filed", "findings filed"], [["record_profile"], "profile checked", "profiles checked"], [["delegate"], "task delegated", "tasks delegated"], [["verdict"], "ruling", "rulings"],
    [["rate_place"], "place rated", "places rated"], [["ask_customer"], "question written", "questions written"], [["rewrite"], "line rewritten", "lines rewritten"]] as [string[], string, string][]) {
    const k = tools.reduce((s, t) => s + n(t), 0); if (k) parts.push(`${k} ${k === 1 ? one : many}`);
  }
  return parts.slice(0, 3).join(", ");
}
const fmtDay = (d: Date) => `${d.getUTCDate()} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()]} ${d.getUTCFullYear()}`;
/** Locked text is sent only as a same-shape scramble, so the blur looks right and the words never leave the server. */
const scramble = (t: string) => { let h = 7; return t.replace(/[A-Za-z]/g, (ch) => { h = (h * 31 + 7) % 9973; const a = "etaoinshrdlucmfwyp"; const c = a[h % a.length]; return ch === ch.toUpperCase() ? c.toUpperCase() : c; }); };

const SRC_NAME: Record<string, string> = { wikidata_commons: "Wikimedia Commons", musicbrainz_caa: "Cover Art Archive", deezer: "Deezer", discogs: "Discogs", spotify: "Spotify", thesportsdb: "TheSportsDB", openlibrary: "Open Library" };
function creditLine(h: Any) {
  const who = String(h.credit ?? "").replace(/\s+/g, " ").trim().slice(0, 70); const where = SRC_NAME[h.source_api] ?? (String(h.source_api ?? "").startsWith("exa_") ? String(h.source_api).slice(4).replace(/^x$/, "X").replace(/^./, (c: string) => c.toUpperCase()) : "");
  const lic = /^(cc|public domain|pd)/i.test(String(h.licence ?? "")) ? String(h.licence) : "";
  const by = who.replace(new RegExp(`\\s+on\\s+${where.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"), "");
  return [h.kind === "portrait" || h.kind === "profile_image" ? `Photo: ${by}` : by, lic, where].filter(Boolean).join(", ");
}
/** The site's share image (only if it passes the hero checks) and whether its favicon is a site-builder default. */
async function siteMeta(site: string): Promise<{ og: { url: string; alt: string | null } | null; iconDefault: boolean }> {
  try {
    const r = await fetch(site, { headers: { "user-agent": "Mozilla/5.0 (compatible; PRmonsterBot/1.0)" }, signal: AbortSignal.timeout(4000), cf: { cacheTtl: 3600 } } as RequestInit);
    if (!r.ok) return { og: null, iconDefault: false }; const h = (await r.text()).slice(0, 200_000);
    const m = (p: string) => { for (const re of [new RegExp(`<meta[^>]+(?:property|name)=["']${p}["'][^>]+content=["']([^"']+)`, "i"), new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${p}["']`, "i")]) { const x = h.match(re); if (x) return x[1].replace(/&amp;/g, "&"); } return null; };
    const icons = [...h.matchAll(/<link[^>]+rel=["'][^"']*icon[^"']*["'][^>]*>/gi)].map((x) => (x[0].match(/href=["']([^"']+)/i) ?? [])[1] ?? "");
    const iconDefault = icons.length > 0 && icons.every((u) => judgeHero({ url: u.startsWith("//") ? "https:" + u : u, width: 1200, height: 800 }).reason === "builder_default");
    let u = m("og:image") ?? m("og:image:url") ?? m("twitter:image") ?? m("twitter:image:src"); if (!u) return { og: null, iconDefault };
    if (u.startsWith("//")) u = "https:" + u; else if (u.startsWith("/")) u = new URL(site).origin + u;
    if (!/^https:\/\//.test(u)) return { og: null, iconDefault };
    const w = Number(m("og:image:width")) || null, ht = Number(m("og:image:height")) || null;
    const facts = w && ht ? { url: u, width: w, height: ht } : (await probeImage(u, 3000)) ?? { url: u };
    return { og: judgeHero(facts).ok ? { url: u, alt: m("og:image:alt") } : null, iconDefault };
  } catch { return { og: null, iconDefault: false }; }
}

/**
 * The Place Bank match only feeds the pool count, and the bank changes slowly (verifier runs a few times a day), so one
 * match per profile is kept for 10 minutes in this isolate. A different profile, or after 10 minutes, matches again.
 */
const BANK_TTL = 10 * 60_000; const bankMemo = new Map<string, { at: number; p: Promise<{ places: Any[]; locked: Any[] }> }>();
function bankFor(db: Db, profile: Profile): Promise<{ places: Any[]; locked: Any[] }> {
  const k = JSON.stringify(profile); const hit = bankMemo.get(k);
  if (hit && Date.now() - hit.at < BANK_TTL) return hit.p;
  const p = matchBank(db, profile).then((x) => x as { places: Any[]; locked: Any[] }).catch(() => { bankMemo.delete(k); return { places: [] as Any[], locked: [] as Any[] }; });
  if (bankMemo.size > 200) bankMemo.clear(); bankMemo.set(k, { at: Date.now(), p }); return p;
}

export async function briefView(db: Db, scan: { id: string; state: string; input_raw: string }, access: "anon" | "free" | "paid") {
  const id = scan.id;
  // Speed (2026-12-04, "Opening your brief." took 3 to 5 s): the brief and the scan are read together, and the Place Bank
  // match and the site read start at once, alongside the agent tables, instead of one after another.
  const [[b], [sc]] = await Promise.all([
    db.select<Any>("briefs", `scan_id=eq.${id}&select=id,version,content,created_at&order=version.desc,created_at.desc&limit=1`),
    db.select<Any>("scans", `id=eq.${id}&select=input_kind,input_normalized,subjects!scans_subject_id_fkey(display_name,primary_url,kind)`),
  ]);
  const C: Any = b?.content ?? null;
  if (!C || C.schema_version !== 3 || !C.firm) return { firm: false as const };
  const F: Any = C.firm;
  const rawSubject: string = C.subject ?? sc?.subjects?.display_name ?? scan.input_raw;
  // A person's name typed in lowercase is shown with capitals (src/lib/names.ts); sites and brands keep their own casing.
  const subject: string = sc?.input_kind !== "url" && (sc?.subjects?.kind === "person" || sc?.input_kind === "name") ? personName(rawSubject) : rawSubject;
  const site: string | null = sc?.subjects?.primary_url ?? (String(sc?.input_normalized ?? "").startsWith("http") ? sc.input_normalized : null);
  const siteHost = host(site);
  const profile: Profile = F.profile ?? { entity_kind: "unknown", segments: ["startup_founder"], topics: [], regions: ["global"], one_line: "" };

  const bankP = bankFor(db, profile); const metaP = site ? siteMeta(site) : Promise.resolve({ og: null, iconDefault: false });
  const [steps, reads, msgs, evRows, qs, answered] = await Promise.all([
    db.select<{ agent: string; tool: string }>("agent_steps", `scan_id=eq.${id}&select=agent,tool&limit=10000`),
    db.select<{ tool_input: Any }>("agent_steps", `scan_id=eq.${id}&tool=in.(read_pages,browse)&select=tool_input&limit=2000`),
    db.select<Any>("agent_messages", `scan_id=eq.${id}&kind=eq.objection&select=body&order=created_at.asc&limit=100`),
    db.select<Any>("evidence_items", `scan_id=eq.${id}&select=id,claim,supporting_passage,section,sources(url,domain,title,origin_class)&order=created_at.asc&limit=600`),
    db.select<Any>("customer_questions", `scan_id=eq.${id}&state=eq.open&select=id,question,why,kind,options,affects,example,answer_type,unit,check_id&order=created_at.asc&limit=10`),
    db.select<{ id: string; answered_at: string | null }>("customer_questions", `scan_id=eq.${id}&state=eq.answered&select=id,answered_at&limit=20`),
  ]);
  // ---- team
  const byAgent: Record<string, Record<string, number>> = {};
  for (const s of steps) { const a = (byAgent[s.agent] ??= {}); a[s.tool] = (a[s.tool] ?? 0) + 1; }
  const order = Object.keys(NAMES);
  const team = Object.entries(byAgent).map(([a, c]) => ({ id: a, name: NAMES[a]?.[0] ?? a.replace(/_/g, " ").replace(/^./, (x) => x.toUpperCase()), did: did(c) }))
    .sort((x, y) => (order.indexOf(x.id) + 1 || 99) - (order.indexOf(y.id) + 1 || 99));
  const pages = new Set<string>();
  for (const r of reads) { const ti = r.tool_input ?? {}; for (const u of [...(ti.urls ?? []), ...(ti.url ? [ti.url] : [])]) pages.add(String(u).replace(/\/$/, "")); }
  const searches = steps.filter((s) => s.tool === "web_search").length;
  const board: string[] = []; for (const m of msgs) { let t = String(m.body ?? ""); if (t.startsWith("affiliated:")) t = t.replace(/^\w+:\s/, ""); t = noFirstPerson(t.replace(/earned_reported/g, "earned coverage")) ?? ""; if (t && !board.includes(t)) board.push(t); }

  // ---- places the team found (named), cleaned as data.py does
  const now = Date.now(); const year = new Date().getUTCFullYear(); const keys = new Set<string>();
  const places: Any[] = [];
  for (const p of (F.places?.team ?? []) as Any[]) {
    const k = `${host(p.url)}|${p.category}`; if (keys.has(k)) continue;
    const dm = String(p.deadline ?? "").match(/(\d{4}-\d{2}-\d{2})/); const d = dm ? new Date(dm[1] + "T00:00:00Z") : null;
    if (d && d.getTime() < now) continue;
    const y = String(p.url ?? "").match(/\/(20\d\d)[/.-]/); if (y && Number(y[1]) < year) continue;
    keys.add(k);
    places.push({ name: String(nodash(String(p.name ?? ""))).replace(/\.$/, ""), url: p.url, domain: host(p.url), category: p.category, fit: p.fit_score ?? null, why: noFirstPerson(p.why), how: noFirstPerson(p.how_to),
      critic: noFirstPerson(p.critic), deadline: d ? fmtDay(d) : null });
  }
  places.sort((a, b) => (a.fit == null ? 1 : 0) - (b.fit == null ? 1 : 0) || (b.fit ?? 0) - (a.fit ?? 0));
  const fma = String(F.first_move?.action ?? "").toLowerCase();
  const fm = places.find((p) => fma.includes(p.name.split(" (")[0].toLowerCase())) ?? null;
  const open: Any[] = []; const cats = new Set<string>();
  for (const p of places) { if (p === fm || cats.has(p.category)) continue; open.push(p); cats.add(p.category); if (open.length === 3) break; }
  const named = [...open, ...(fm ? [fm] : [])];
  const short = (n: string) => n.split(/ powered by| \(|, \d/)[0];
  // Order as the lab: places in the team's ranked order, open ones only.
  const namedOut = places.filter((p) => named.includes(p)).map((p, i) => ({ id: `p${i}`, kind: p.category, name: p.name, short: short(p.name), why: p.why, how: p.how, deadline: p.deadline,
    url: p.url, dom: p.domain, critic: p.critic, fm: p === fm }));

  // ---- pool: the Place Bank match (matchBank, the composer's own rule) plus the team's places, deduped by site and category
  const bank = await bankP;
  const poolKeys = new Set<string>(); const byKind: Record<string, number> = {};
  const add = (dom: string, cat?: string | null) => { const k = kindOf(cat); const key = `${dom}|${cat}`; if (!k || poolKeys.has(key)) return; poolKeys.add(key); byKind[k] = (byKind[k] ?? 0) + 1; };
  // Shown places and the locked ones (seeded/mission places that fit but are not verified yet; never a gated status) both count here.
  for (const r of [...(bank.places as Any[]), ...((bank as Any).locked ?? [])]) add(r.domain || r.official_url || host(r.official_url), r.category ?? r.channel_type); // domain null = a shared platform (reddit.com/r/x): one place per URL, as matchBank keys it
  const bankN = poolKeys.size;
  for (const p of places) add(p.domain, p.category);

  // ---- evidence with a real passage (no table rows, no "no coverage" placeholders)
  const evid: Any[] = []; const seenP: string[] = []; const evAll: Record<string, Any> = {};
  for (const e of evRows) {
    const ps = String(e.supporting_passage ?? "").trim().replace(/\s*\n\s*/g, " ");
    if (e.section !== "coverage" && e.sources?.url) evAll[e.id] = { url: e.sources.url, domain: e.sources.domain ?? host(e.sources.url), title: e.sources.title, passage: ps.startsWith("|") ? "" : ps };
    if (!ps || ps.startsWith("|") || ps.startsWith("- [") || seenP.some((x) => ps.includes(x) || x.includes(ps)) || !e.sources?.url) continue;
    if (e.section === "coverage") continue;
    seenP.push(ps); evid.push({ id: e.id, claim: e.claim, passage: ps, url: e.sources.url, domain: e.sources.domain ?? host(e.sources.url), title: e.sources.title });
  }
  // ---- stories: the first opens; the rest are sent as a scramble with their fits only (unless paid)
  const stories = ((F.stories ?? []) as Any[]).map((s, i) => i === 0 || access === "paid"
    ? { title: s.title, angle: s.angle, why_now: s.why_now, fits: s.fits ?? [], sources: (s.evidence_ids ?? []).map((x: string) => evAll[x]).filter((x: Any) => x && x.passage).slice(0, 4) }
    : { locked: true, title: scramble(String(s.title ?? "")), fits: s.fits ?? [] });
  // The whole question is shown (2026-11-27): cutting it to its last sentence dropped the context that said what was asked.
  const questions = qs.map((q) => questionView(q as any));

  // ---- hero: content.firm.hero, else the site's og image, else the typographic card
  // A person never gets an unchecked image: firm.hero already follows the identity rule; the og fallback must pass judgeHero.
  let hero: Any = { kind: "type" };
  const meta = await metaP;
  if (F.hero?.url && judgeHero({ url: F.hero.url, width: 1200, height: 800 }).ok) hero = { kind: F.hero.kind ?? "backend", src: F.hero.url, source_url: F.hero.source ?? null,
    alt: F.hero.kind === "site_screenshot" ? `The top of the ${host(F.hero.source) || siteHost} home page` : F.hero.kind === "site_image" ? `An image from ${host(F.hero.source) || siteHost}` : F.hero.kind === "cover_art" ? `Cover art by ${subject}` : subject,
    // Credit line for images from licensed or catalogue sources (never for the subject's own site or upload).
    credit: F.hero.credit && !["own_site", "microlink_screenshot"].includes(F.hero.source_api ?? "") && F.hero.confirmed_by !== "user" ? creditLine(F.hero) : null,
    licence: F.hero.licence ?? null, confidence: F.hero.confidence ?? null,
    // A small portrait (a 200-480 px profile photo) is shown at its own size on the card, never blown up to fill the frame.
    small: !!(F.hero.width && F.hero.height && Math.min(F.hero.width, F.hero.height) < 480) };
  else if (meta.og) hero = { kind: "og", src: meta.og.url, source_url: site, alt: meta.og.alt ?? `The image ${siteHost} shows when it is shared` };

  const out = {
    firm: true as const, brief_id: b.id, version: b.version, scan_state: scan.state, // Answers newer than this brief mean a rescore is under way (the scan itself stays terminal).
    rescoring: answered.some((q) => q.answered_at && Date.parse(q.answered_at) > Date.parse(b.created_at)),
    subject, site, site_host: siteHost, site_icon: !meta.iconDefault, headline: F.headline ?? subject, summary: F.summary ?? "",
    score: { total: F.score?.total ?? 0, checks_run: F.score?.checks_run ?? 16, dimensions: F.score?.dimensions ?? {} },
    team: { agents: F.team?.agents ?? team.length, steps: steps.length, pages_read: pages.size, searches, members: team },
    board, fixes: F.holding_back ?? [], first_move: F.first_move ?? null, first_move_place: fm ? namedOut.find((n) => n.fm) ?? null : null,
    stories, evidence: evid, questions, named: namedOut, pool: { total: poolKeys.size, bank: bankN, team: places.length, by_kind: byKind }, kinds: KIND, hero,
    plans: F.continuation?.plans ?? [{ name: "Starter", price_usd_month: 25 }, { name: "Pro", price_usd_month: 100 }], terms: F.continuation?.terms ?? "", unlocks: F.continuation?.unlocks ?? [],
  };
  return clean(out);
}

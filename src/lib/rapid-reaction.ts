/**
 * Rapid Reaction desk (Pro; docs/VISION.md §2 #12, docs/plans/37-ladder-features.md §2). Several times a day the desk reads
 * fresh news in the customer's topics (Exa Search, category news, published in the last 36 hours), picks the stories where
 * the customer can add a timely, sourced comment (one StaRouter call; the customer's own facts and words decide, never a
 * guess), and starts one reaction draft per pick. The draft is written by the existing Writer (Pitch Desk pipeline, item
 * type rapid_reaction: the story is a cited source, the reaction is in the customer's voice from the brief's evidence and
 * voice lines), checked by the Copy Desk and the claim check, and queued for approval with the story's deadline as the
 * card's expiry. Nothing is sent: approval only marks it approved (SUBMISSIONS_LIVE and the outreach guard are unchanged).
 *
 * Social signals (2026-12-07, SOCIAL_MENTIONS_ENABLED, lib/monid.ts): each run also reads what people discuss on Reddit, YouTube
 * and TikTok for one of the customer's topics (one free Monid search per platform, the topic rotating by run, inside the daily
 * budget), keeps fresh, popular posts that are not the customer's own, and hands them to the same editor as signals beside the
 * news. Picks become the same drafts for approval; nothing is posted or sent.
 *
 * Caps (lib/plan-caps.ts): Pro only; rapid_reactions_per_week (counted under RAPID_REACTION_KEY by usage_consume),
 * rapid_reaction_topics topics a run, at most PER_RUN new drafts a run. Flag RAPID_REACTION_ENABLED (default off).
 */
import { RAPID_REACTION_KEY, capsOf, weekStartUtc } from "./plan-caps";
import { sha256Hex } from "./crypto";
import { withMission } from "./mission";
import type { Llm } from "./llm";
import type { ExaResult, ExaSearch } from "./exa";
import { hostOf } from "./proof";
import { PLATFORMS, type Platform, type SocialItem, type SocialSearch } from "./monid";
import { isOwn, isOwnHandle, loadOwnMarks, type OwnMarks } from "./own-marks";

type Any = Record<string, any>;
export interface ReactDb {
  select<T = any>(table: string, query: string): Promise<T[]>;
  insert<T = any>(table: string, rows: unknown): Promise<T[]>;
  rpc<T = any>(fn: string, args: Record<string, unknown>): Promise<T>;
}
export type Send = (e: { name: string; data: Record<string, unknown>; id?: string }) => Promise<unknown>;
export const PITCH_EVENT = "prmonster/pitch.requested";
export interface Story { url: string; title: string; outlet: string; host: string; published: string | null; author: string | null; highlight: string; platform?: Platform }
export interface Pick { story: Story; why: string; angle: string; deadline: string }
export interface ReactDeps { search: ((opKey: string, s: ExaSearch) => Promise<ExaResult[]>) | null; llm: Llm | null; send: Send; social?: SocialSearch | null }
export const PER_RUN = 2;
const H = 3_600_000;
const undash = (t: string) => String(t ?? "").replace(/(\d)\s*[\u2013\u2014]\s*(\d)/g, "$1 to $2").replace(/\s*[\u2013\u2014]\s*/g, ", ");

/** The customer's topics from the brief's profile (topics first, then segments), deduped, at most max. */
export function topicsFor(content: Any, max: number): string[] {
  const p = content?.firm?.profile ?? {};
  const raw = [...(p.topics ?? []), ...(p.segments ?? []).map((s: string) => String(s).replace(/_/g, " "))].map((t) => String(t).trim()).filter((t) => t.length >= 3);
  const seen = new Set<string>(); const out: string[] = [];
  for (const t of raw) { const k = t.toLowerCase(); if (!seen.has(k)) { seen.add(k); out.push(t); } }
  return out.slice(0, Math.max(0, max));
}
/** "cyprus-mail.com" -> "Cyprus Mail" (a readable outlet name when the story gives none). */
export const outletOf = (url: string) => { const h = hostOf(url); return h.replace(/(\.(com|co|org|net|news|io|info|gov|ac))?(\.[a-z]{2})?$/, "").split(/[.-]/).filter(Boolean).map((w) => (w.length <= 3 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1))).join(" ") || h; };
/** Fresh news per topic (Exa, category news, last 36 hours), deduped, minus the customer's own site and stories already used. */
/** region: the customer's own market from their brief (profile.regions[0]), so the news is news their readers see. */
export async function findStories(search: NonNullable<ReactDeps["search"]>, topics: string[], now: Date, opKey: string, skip: { hosts: string[]; urls: Set<string> }, perTopic = 5, region?: string | null): Promise<Story[]> {
  const since = new Date(now.getTime() - 36 * H).toISOString();
  const seen = new Set<string>(); const out: Story[] = [];
  for (const [i, t] of topics.entries()) {
    const rs = await search(`${opKey}:t${i}`, { query: `${t}${region ? ` ${region}` : ""} news`, category: "news", type: "auto", startPublishedDate: since, numResults: perTopic, cap: perTopic, highlights: true, highlightsPerUrl: 2 }).catch(() => [] as ExaResult[]);
    for (const r of rs) {
      const u = String(r.url ?? ""); const h = hostOf(u);
      if (!/^https?:\/\//.test(u) || !h || seen.has(u) || skip.urls.has(u) || skip.hosts.some((x) => h === x || h.endsWith(`.${x}`))) continue;
      if (r.publishedDate && Date.parse(r.publishedDate) < Date.parse(since)) continue;
      seen.add(u);
      out.push({ url: u, title: undash(String(r.title ?? "").trim()).slice(0, 200), outlet: outletOf(u), host: h, published: r.publishedDate ?? null, author: r.author ?? null,
        highlight: undash((r.highlights ?? []).join(" ").replace(/\s+/g, " ").trim()).slice(0, 700) });
    }
  }
  return out;
}

const PLATFORM_NAME: Record<Platform, string> = { reddit: "Reddit", youtube: "YouTube", tiktok: "TikTok" };
export const SIGNAL_DAYS = 7;   // a post older than this is not a signal of what people discuss now
export const SIGNALS_PER_PLATFORM = 3;
const fmt = (n: number | null) => (n == null ? null : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : String(n));
/** How much attention a post has: views first, then likes, then comments (pure). */
export const engagement = (it: SocialItem) => it.views ?? (it.likes != null ? it.likes * 20 : it.comments != null ? it.comments * 50 : 0);
/** Trending posts as editor signals: fresh (known date within SIGNAL_DAYS, or no date on Reddit), not the customer's own, top by engagement (pure). */
export function signalStories(items: SocialItem[], now: Date, own: OwnMarks | null, skip: Set<string>, per = SIGNALS_PER_PLATFORM): Story[] {
  const out: Story[] = [];
  for (const p of PLATFORMS) {
    const fresh = items.filter((it) => it.platform === p && !skip.has(it.url) && !isOwn(it.url, own) && !isOwnHandle(it.author, own))
      .filter((it) => { const t = it.posted_at ? Date.parse(it.posted_at) : NaN; return Number.isFinite(t) ? now.getTime() - t <= SIGNAL_DAYS * 86_400_000 && t <= now.getTime() + H : p === "reddit"; })
      .sort((a, b) => engagement(b) - engagement(a)).slice(0, per);
    for (const it of fresh) {
      const stats = [fmt(it.views) && `${fmt(it.views)} views`, fmt(it.likes) && `${fmt(it.likes)} likes`, fmt(it.comments) && `${fmt(it.comments)} comments`].filter(Boolean).join(", ");
      const title = undash(String(it.title ?? it.text ?? "").replace(/\s+/g, " ").trim()).slice(0, 200);
      if (!title) continue;
      out.push({ url: it.url, title, outlet: `${PLATFORM_NAME[p]}${it.where ? ` ${it.where}` : ""}`, host: hostOf(it.url), published: it.posted_at && Number.isFinite(Date.parse(it.posted_at)) ? new Date(Date.parse(it.posted_at)).toISOString() : null,
        author: it.author_name ?? it.author, platform: p,
        highlight: undash(`Trending on ${PLATFORM_NAME[p]}${stats ? ` (${stats})` : ""}. ${String(it.text ?? "").replace(/\s+/g, " ").trim()}`).slice(0, 700) });
    }
  }
  return out;
}
/** One free search per platform for one topic (rotating by run), as signals. Calls stop cleanly at the budget guard. */
export async function socialSignals(search: SocialSearch, topic: string, now: Date, own: OwnMarks | null, skip: Set<string>): Promise<{ stories: Story[]; calls: number; stopped: string | null }> {
  const before = search.calls(); const items: SocialItem[] = [];
  for (const p of PLATFORMS) {
    const r = await search(p, topic); items.push(...r.items);
    if (r.status === "off" || r.status === "cap" || r.status === "limited" || r.status === "blocked") break;
  }
  return { stories: signalStories(items, now, own, skip), calls: search.calls() - before, stopped: search.stopped() };
}

/** When the reaction stops being useful: hours after the story (6 to 48, default 24), never earlier than 6 hours from now. */
export function deadlineOf(published: string | null, now: Date, hours: number): string {
  const h = Math.min(48, Math.max(6, Number.isFinite(hours) ? hours : 24));
  const base = published && Number.isFinite(Date.parse(published)) ? Math.min(Date.parse(published), now.getTime()) : now.getTime();
  return new Date(Math.max(base + h * H, now.getTime() + 6 * H)).toISOString();
}

const PICK_SCHEMA = { type: "object", additionalProperties: false, required: ["picks"], properties: { picks: { type: "array", maxItems: 4, items: {
  type: "object", additionalProperties: false, required: ["index", "why", "angle", "hours"],
  properties: { index: { type: "integer" }, why: { type: "string", maxLength: 300 }, angle: { type: "string", maxLength: 300 }, hours: { type: "integer" } } } } } };
/**
 * The desk editor: which of these stories can the customer comment on with real, sourced expertise? Only stories their own
 * facts support; none is a fine answer. Returns at most max picks, each with a deadline.
 */
export async function pickStories(llm: Llm, subject: { name: string; one_line: string; facts: string[] }, stories: Story[], max: number, now: Date): Promise<Pick[]> {
  if (!stories.length || max <= 0) return [];
  const list = stories.slice(0, 29).map((s, i) => `[${i}] ${s.title} (${s.outlet}, ${s.published ? s.published.slice(0, 16).replace("T", " ") + " UTC" : "date unknown"})\n${s.highlight}`).join("\n\n");
  const r = await llm.json<{ picks: { index: number; why: string; angle: string; hours: number }[] }>({ alias: "balanced", schemaName: "rapid_reaction_picks", schema: PICK_SCHEMA, maxTokens: 1800, messages: [
    { role: "system", content: withMission(`You are the Rapid Reaction editor on the customer's PR team. From today's news, choose the stories where ${subject.name} can add a timely expert comment that a reporter or editor would want: their work or facts below must give them something real to say about it. Official releases (new data, reports, rulings, policy) and breaking stories are good picks. Items marked as trending on Reddit, YouTube or TikTok are signals of what people discuss right now: pick one only when a short expert comment on that conversation would help readers, and say whose audience it reaches. Skip anything they have no sourced standing on, anything tragic or political where a brand comment would be in poor taste, and promotional company announcements or listicles. Choosing none is a good answer. For each pick give the one-line reason, the angle of the comment (from their facts only) and how many hours the story stays fresh for a reaction (6 to 48). No dashes.`) },
    { role: "user", content: `Customer: ${subject.name}. ${subject.one_line}\nTheir sourced facts and words:\n${subject.facts.slice(0, 14).map((f) => `- ${f}`).join("\n") || "- (none)"}\n\nToday is ${now.toISOString().slice(0, 10)}. Stories:\n\n${list}\n\nChoose at most ${max}.` }] });
  const seen = new Set<number>(); const out: Pick[] = [];
  for (const p of r.data?.picks ?? []) {
    // A pick without a real reason and angle (a cut-off answer) is dropped: the Writer needs both.
    const st = stories[p.index]; if (!st || seen.has(p.index) || out.length >= max || String(p.why ?? "").trim().length < 10 || String(p.angle ?? "").trim().length < 10) continue; seen.add(p.index);
    out.push({ story: st, why: undash(p.why).slice(0, 300), angle: undash(p.angle).slice(0, 300), deadline: deadlineOf(st.published, now, p.hours) });
  }
  return out;
}

/** The outreach place for a reaction (jsonb on the row; the Writer, Review, Today and the digest read it). */
export function reactionPlace(p: Pick) {
  const when = p.story.published ? ` (${p.story.published.slice(0, 10)})` : "";
  const social = p.story.platform ? `A comment on this trending ${p.story.platform === "reddit" ? "Reddit thread" : `${p.story.platform === "youtube" ? "YouTube" : "TikTok"} video`}, for its creator or for a reporter covering the conversation.` : null;
  return { name: p.story.outlet, url: p.story.url, channel_type: "rapid_reaction", type: "podcast_guest" as const, item_type: "rapid_reaction" as const, desk: "rapid_reaction",
    fit_reason: undash(`News: ${p.story.title}${when}. ${p.why} Angle: ${p.angle}`).slice(0, 600),
    access: `${social ?? "A comment for the reporter or editor of this story."} It is useful until ${p.deadline.slice(0, 16).replace("T", " ")} UTC.`,
    story: { url: p.story.url, title: p.story.title, outlet: p.story.outlet, published: p.story.published, author: p.story.author, highlight: p.story.highlight, ...(p.story.platform ? { platform: p.story.platform } : {}) }, deadline: p.deadline };
}

/** Short sourced facts from the brief for the editor (matched, uncontradicted evidence passages; never our summaries alone). */
export function factsOf(content: Any): string[] {
  const s = content?.sections ?? {}; const out: string[] = [];
  for (const k of ["work", "identity", "coverage", "presence"]) for (const it of s[k] ?? []) {
    if (!it?.passage || it.verification === "contradicted" || it.entity_match === "namesake" || it.entity_match === "ambiguous") continue;
    out.push(String(it.passage).replace(/\s+/g, " ").trim().slice(0, 240));
  }
  return [...new Set(out)].slice(0, 12);
}

export interface ReactRunOpts { now?: Date; dryRun?: boolean; plans?: Map<string, string | null>; maxTopics?: number }
/** One desk pass over these subjects. A dry run searches and picks, and writes and sends nothing. */
export async function runRapidReaction(db: ReactDb, deps: ReactDeps, subjectIds: string[], o: ReactRunOpts = {}) {
  const now = o.now ?? new Date(); const week = weekStartUtc(now); const out: Any[] = [];
  for (const sid of subjectIds) {
    const plan = o.plans?.has(sid) ? o.plans.get(sid) : await db.rpc<string | null>("subject_plan", { p_subject: sid }).catch(() => null);
    const caps = capsOf(plan);
    if (!caps || caps.rapid_reactions_per_week <= 0) { out.push({ subject_id: sid, skipped: "not_on_plan" }); continue; }
    if (!deps.search || !deps.llm?.configured) { out.push({ subject_id: sid, skipped: "no_provider" }); continue; }
    const stopped = await db.select<Any>("kill_switches", `active=is.true&or=(scope.eq.global,and(scope.eq.tenant,key.eq.${sid}))&select=key`);
    if (stopped.length) { out.push({ subject_id: sid, skipped: "stopped" }); continue; }
    const [used] = await db.select<Any>("usage_counters", `subject_id=eq.${sid}&key=eq.${RAPID_REACTION_KEY}&period_start=eq.${week}&select=used`);
    const left = Math.min(PER_RUN, caps.rapid_reactions_per_week - Number(used?.used ?? 0));
    if (left <= 0) { out.push({ subject_id: sid, skipped: "week_cap" }); continue; }
    const [subj] = await db.select<Any>("subjects", `id=eq.${sid}&select=id,display_name,primary_url,active_scan_id`);
    if (!subj?.active_scan_id) { out.push({ subject_id: sid, skipped: "no_live_brief" }); continue; }
    const [brief] = await db.select<Any>("briefs", `scan_id=eq.${subj.active_scan_id}&select=id,scan_id,content&order=version.desc&limit=1`);
    if (!brief) { out.push({ subject_id: sid, skipped: "no_live_brief" }); continue; }
    const topics = topicsFor(brief.content, Math.min(caps.rapid_reaction_topics, o.maxTopics ?? 99));
    if (!topics.length) { out.push({ subject_id: sid, skipped: "no_topics" }); continue; }
    const done = await db.select<Any>("outreach", `subject_id=eq.${sid}&origin=eq.pitch_desk&place->>item_type=eq.rapid_reaction&select=destination&limit=500`);
    const stories = await findStories(deps.search, topics, now, `react:${sid}:${now.toISOString().slice(0, 13)}`, { hosts: [hostOf(subj.primary_url)].filter(Boolean), urls: new Set(done.map((d) => d.destination)) }, 5, brief.content?.firm?.profile?.regions?.[0] ?? null);
    let signals: { stories: Story[]; calls: number; stopped: string | null } | null = null;
    if (deps.social) { // one topic a run, rotating through the day (08:00, 13:00, 18:00 Nicosia), three free searches at most
      const own = await loadOwnMarks(db, sid, subj.primary_url ?? null, subj.display_name ?? null).catch(() => null);
      signals = await socialSignals(deps.social, topics[Math.floor(now.getTime() / (5 * H)) % topics.length], now, own, new Set(done.map((d) => d.destination)));
      stories.push(...signals.stories);
    }
    const voice = await db.select<Any>("voice_lines", `subject_id=eq.${sid}&approved_at=not.is.null&retired_at=is.null&select=text&limit=8`);
    const facts = [...voice.map((v) => `In their words: ${v.text}`), ...factsOf(brief.content)];
    const picks = stories.length ? await pickStories(deps.llm, { name: String(subj.display_name ?? ""), one_line: String(brief.content?.firm?.profile?.one_line ?? ""), facts }, stories, left, now) : [];
    const started: Any[] = [];
    for (const p of picks) {
      if (o.dryRun) { started.push({ dry_run: true, story: p.story.url, title: p.story.title, outlet: p.story.outlet, published: p.story.published, deadline: p.deadline, why: p.why, angle: p.angle }); continue; }
      const c = (await db.rpc<Any[]>("usage_consume", { p_subject: sid, p_key: RAPID_REACTION_KEY, p_n: 1, p_period_start: week }).catch(() => null))?.[0];
      if (c && (!c.ok || Number(c.used ?? 0) > caps.rapid_reactions_per_week)) break;
      const key = await sha256Hex(`story:${p.story.url.toLowerCase()}`);
      try {
        const [row] = await db.insert<Any>("outreach", { subject_id: sid, scan_id: brief.scan_id, brief_id: brief.id, origin: "pitch_desk", channel: "email", destination: p.story.url,
          recipient_hash: key, body: "", state: "draft", place: reactionPlace(p), place_type: "podcast_guest", operation_key: `reaction:${sid}:${key.slice(0, 32)}` });
        await deps.send({ name: PITCH_EVENT, data: { outreach_id: row.id, cause: "rapid_reaction" }, id: `reaction:${row.id}` });
        started.push({ outreach_id: row.id, story: p.story.url, deadline: p.deadline });
      } catch (e: any) { if (e?.code !== "23505") throw e; }
    }
    out.push({ subject_id: sid, topics, stories: stories.length, read: stories.slice(0, 12).map((x) => ({ title: x.title, outlet: x.outlet, published: x.published, url: x.url })), picks: picks.length, started,
      ...(signals ? { social: { signals: signals.stories.length, calls: signals.calls, ...(signals.stopped ? { stopped: signals.stopped } : {}) } } : {}) });
  }
  return out;
}

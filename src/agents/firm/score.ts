import type { Db } from "../../lib/db";
import { isSocialUrl } from "./profiles";
import { canonicalize } from "../sources";

/**
 * Public-profile score (method "checks-2026-11-25"). Four dimensions of 25 points. Every point comes from a
 * named check over sourced findings (or the customer's own answers, labelled as such). It describes what is
 * publicly verifiable today; it is not a prediction of coverage, rank or acceptance.
 */
export const SCORE_METHOD = "checks-2026-11-25";
export type Dim = "findability" | "proof" | "story" | "authority";
export interface Check { id: string; label: string; points: number; max: number; passed: boolean; detail: string; evidence_ids: string[]; fix: string }
export interface Score { total: number; dimensions: Record<Dim, { score: number; max: 25; checks: Check[] }>; checks_run: number; method: string }

interface Ev { identity_basis?: string | null; id: string; section: string | null; claim: string; supporting_passage: string | null; published_at: string | null; origin: string; verification: string; entity_match: string;
  sources: { url: string; domain: string; origin_class: string } | null }

const DAY = 864e5;
export async function computeScore(db: Db, scanId: string): Promise<Score> {
  const rows = await db.select<Ev>("evidence_items", `scan_id=eq.${scanId}&select=id,section,claim,supporting_passage,published_at,origin,verification,entity_match,identity_basis,sources(url,domain,origin_class)&limit=1000`);
  // Platform profiles count only when identity-matched (same-site link, name plus location, or customer-confirmed).
  const ok = dedupeEvidence(rows.filter((r) => r.verification !== "contradicted" && r.entity_match !== "namesake" && !(r.sources?.url && isSocialUrl(r.sources.url) && !r.identity_basis)));
  // Anything read from the customer's file is self-supplied whatever its source row says (a verdict once relabelled one 'partner').
  const oc = (r: Ev) => (r.identity_basis === "self_supplied" || String(r.sources?.url ?? "").startsWith("file:") ? "self_supplied" : r.sources?.origin_class ?? "unknown");
  // A file the customer gave us (CV, deck, press kit) is their own claim (origin self_supplied, 2026-11-26): it can give their
  // story a one-line description and a person behind it, but never counts as findability, proof or authority.
  const own = ok.filter((r) => oc(r) === "self_supplied");
  const pub = ok.filter((r) => oc(r) !== "self_supplied");
  const by = (...secs: string[]) => pub.filter((r) => r.section && secs.includes(r.section));
  const selfBy = (...secs: string[]) => own.filter((r) => r.section && secs.includes(r.section));
  const customer = pub.filter((r) => r.origin === "customer_verbatim");
  const domains = (xs: Ev[]) => [...new Set(xs.map((r) => (r.sources?.url ? canonicalize(r.sources.url).domain : r.sources?.domain)).filter(Boolean))] as string[];
  const recent = (xs: Ev[], days: number) => xs.filter((r) => r.published_at && Date.now() - Date.parse(r.published_at) < days * DAY);
  const ids = (xs: Ev[]) => xs.slice(0, 6).map((r) => r.id);
  const places = await db.select<{ category: string; readiness: string }>("opportunities", `scan_id=eq.${scanId}&select=category,readiness&limit=2000`);

  const owned = ok.filter((r) => oc(r) === "owned");
  const profiles = by("presence", "identity").filter((r) => oc(r) === "profile");
  const listings = by("listing", "presence").filter((r) => oc(r) === "directory" || r.section === "listing");
  const earned = by("coverage", "quote").filter((r) => ["earned_reported", "earned_contributed", "syndicated"].includes(oc(r)));
  const earnedDomains = domains(earned);
  const quoted = by("quote");
  const metrics = [...by("metric"), ...customer.filter((r) => /\d/.test(r.supporting_passage ?? r.claim))];
  const validation = by("validation").filter((r) => oc(r) !== "owned");
  const people = [...by("person"), ...selfBy("person", "identity")];
  // Audience figures read off platform profiles prove reach (numbers, profiles) but are not work, a story source or news.
  const profileFigure = (r: Ev) => !!r.identity_basis && r.section === "metric" && oc(r) === "profile";
  const work = by("work", "metric", "validation", "timely").filter((r) => !profileFigure(r));
  const identityLine = by("identity").find((r) => oc(r) === "owned") ?? selfBy("identity", "person", "work")[0];
  const timely = [...recent(by("timely", "work", "coverage", "presence").filter((r) => !(r.identity_basis && oc(r) === "profile")), 120)];
  const journalists = by("journalist", "comparable");

  const c = (id: string, label: string, max: number, passed: boolean, points: number, detail: string, ev: Ev[], fix: string): Check =>
    ({ id, label, max, points: passed ? points : Math.min(points, 0), passed, detail, evidence_ids: ids(ev), fix });
  const scale = (n: number, steps: [number, number][]) => steps.reduce((p, [k, v]) => (n >= k ? v : p), 0);

  const F: Check[] = [
    c("own_site", "Your own site is readable", 6, owned.length > 0, 6, `${domains(owned).join(", ") || "none"}`, owned, "Publish one simple page that says what you do, for whom, and how to reach you."),
    c("profiles", "Public profiles that link to you", 6, profiles.length > 0, scale(domains(profiles).length, [[1, 3], [2, 6]]), `${domains(profiles).length} profile sites`, profiles, "Add a LinkedIn or industry profile that links to your site."),
    c("listings", "Listed in directories", 7, listings.length > 0, scale(domains(listings).length, [[1, 3], [2, 5], [4, 7]]), `${domains(listings).length} directories`, listings, "Get listed in the free directories your customers search."),
    c("third_party", "Others mention you by name", 6, earned.length > 0, scale(earnedDomains.length, [[1, 3], [2, 6]]), `${earnedDomains.length} independent sites`, earned, "One mention on a site you do not own makes you findable beyond your own pages."),
  ];
  const P: Check[] = [
    c("work_pages", "Concrete proof of your work", 6, work.length >= 2, scale(work.length, [[2, 3], [4, 6]]), `${work.length} sourced facts`, work, "Write up one project or case with what you did and what changed."),
    c("numbers", "Numbers anyone can check", 7, metrics.length > 0, scale(metrics.length, [[1, 4], [2, 7]]), `${metrics.length} figures${customer.length ? " (including your answers)" : ""}`, metrics, "Publish one real number: users, customers, results, or time saved."),
    c("validation", "Someone independent vouches for you", 7, validation.length > 0, scale(domains(validation).length, [[1, 4], [2, 7]]), `${domains(validation).length} independent sources`, validation, "A review, award, partner page or customer quote on another site."),
    c("recent", "Something dated in the last 120 days", 5, timely.length > 0, 5, `${timely.length} recent items`, timely, "Post one dated update: a launch, a result, a hire, a release."),
  ];
  const S: Check[] = [
    c("one_line", "A clear one-line description in your words", 6, !!identityLine, 6, identityLine ? `${(identityLine.supporting_passage ?? "").slice(0, 120)}${oc(identityLine) === "self_supplied" ? " (from your file)" : ""}` : "not found", identityLine ? [identityLine] : [], "Put one sentence on your homepage that says what you do and for whom."),
    c("person", "A person behind it", 6, people.length > 0, 6, `${people.length} sourced facts about the people${people.some((r) => oc(r) === "self_supplied") ? " (some from your file)" : ""}`, people, "Name the founder or author and say why they started."),
    c("angles", "Angles backed by more than one source", 7, domains(work).length >= 2, scale(domains([...work, ...earned]).length, [[2, 4], [3, 7]]), `${domains([...work, ...earned]).length} distinct sources behind your story`, [...work, ...earned], "Back your main claim with a second source: a customer, a partner, a dataset."),
    c("timing", "A reason to write about you now", 6, recent([...earned, ...journalists, ...work], 90).length > 0, 6, `${recent([...earned, ...journalists, ...work], 90).length} items from the last 90 days`, recent([...earned, ...journalists, ...work], 90), "Tie your news to something happening in your field this month."),
  ];
  const A: Check[] = [
    c("earned", "Earned coverage", 10, earnedDomains.length > 0, scale(earnedDomains.length, [[1, 4], [2, 7], [3, 10]]), `${earnedDomains.length} outlets or sites`, earned, "Your first earned mention is what the first pitch is for."),
    c("quoted", "Quoted, bylined or on stage", 7, quoted.length > 0, 7, `${quoted.length} quotes or bylines`, quoted, "Answer one journalist request or speak at one meetup."),
    c("beat_fit", "Reporters already cover your space", 4, journalists.length > 0, scale(journalists.length, [[1, 2], [3, 4]]), `${journalists.length} recent articles on your beat`, journalists, "We map who covers your space and why they would care."),
    c("places", "Places that take submissions like yours", 4, places.filter((p) => p.readiness !== "ineligible").length > 0, scale(places.filter((p) => p.readiness !== "ineligible").length, [[1, 1], [5, 2], [20, 4]]), `${places.filter((p) => p.readiness !== "ineligible").length} matched places`, [], "We match the places that fit you and prepare each submission."),
  ];
  const dim = (checks: Check[]) => ({ score: Math.min(25, checks.reduce((s, x) => s + Math.max(0, x.points), 0)), max: 25 as const, checks });
  const dimensions = { findability: dim(F), proof: dim(P), story: dim(S), authority: dim(A) };
  const total = dimensions.findability.score + dimensions.proof.score + dimensions.story.score + dimensions.authority.score;
  return { total, dimensions, checks_run: F.length + P.length + S.length + A.length, method: SCORE_METHOD };
}

/**
 * One piece of evidence counts once (2026-11-26). Merged identities mean the same page can arrive under several URLs
 * (en.m.wikipedia / en.wikipedia, cy.linkedin / linkedin) or the same passage under two profiles: the same canonical page in
 * the same section, or the same passage in the same section, is kept once.
 */
export function dedupeEvidence<T extends { section: string | null; claim: string; supporting_passage: string | null; sources: { url: string } | null }>(rows: T[]): T[] {
  const seen = new Set<string>(); const out: T[] = [];
  const n = (x: string | null) => String(x ?? "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim();
  for (const r of rows) {
    const p = n(r.supporting_passage ?? r.claim).slice(0, 200);
    const keys = [...(r.sources?.url ? [`u|${canonicalize(r.sources.url).canonical}|${r.section}|${p.slice(0, 120)}`] : []), ...(p.length >= 40 ? [`p|${r.section}|${p}`] : [])];
    if (keys.some((k) => seen.has(k))) continue; keys.forEach((k) => seen.add(k)); out.push(r);
  }
  return out;
}

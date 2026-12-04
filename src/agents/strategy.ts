import type { Db } from "../lib/db";
import type { Llm } from "../lib/llm";
import { ROLES, assertOwns } from "./roles";
import { withMission } from "../lib/mission";

/**
 * Brief v2 (plan 24 §1): direction, destination fit, one free next move, PR route, continuation.
 * Matcher proposes from the verified brief + destination registry; Fact-checker validates every reference
 * (evidence ids must exist in this brief, destinations must exist and not be do-not-misroute) before it is saved.
 * Nothing here invents facts, counts, probabilities or acceptance odds.
 */
interface Dest { seed_no: number; name: string; official_url: string | null; channel_type: string; output_class: string; fit_notes: string | null; access_notes: string | null; automation: string; do_not_misroute: boolean }
interface Ev { evidence_id: string; claim: string; url: string | null; label?: string }

export const PLANS = {
  starter: { name: "Starter", price_usd_month: 25 },
  pro: { name: "Pro", price_usd_month: 100 },
} as const;

const CONTINUATION = {
  unlocks: [
    "We pursue the route: recheck each destination's current rules, fees and deadlines.",
    "We prepare the material in your own words and ask you one precise question when something is missing.",
    "Nothing is sent or published without your exact approval.",
    "We monitor new opportunities in your niche and verify what actually gets published.",
  ],
  plans: [PLANS.starter, PLANS.pro],
  terms: "Buying does not guarantee coverage. Human-only platforms stay human-only. Cancel anytime.",
};

export const SCHEMA = {
  type: "object", additionalProperties: false, required: ["customer_type", "directions", "destinations", "next_move", "route"],
  properties: {
    customer_type: { type: "string", enum: ["company_founder", "executive_professional", "creator_author", "local_professional", "other"] },
    directions: { type: "array", items: { type: "object", additionalProperties: false, required: ["headline", "why", "evidence_ids", "question"],
      properties: { headline: { type: "string" }, why: { type: "string" }, evidence_ids: { type: "array", items: { type: "string" } }, question: { type: "string" } } } },
    destinations: { type: "array", items: { type: "object", additionalProperties: false, required: ["seed_no", "fit_reason", "evidence_ids", "missing_proof"],
      properties: { seed_no: { type: "integer" }, fit_reason: { type: "string" }, evidence_ids: { type: "array", items: { type: "string" } }, missing_proof: { type: "string" } } } },
    next_move: { type: "object", additionalProperties: false, required: ["action", "why"], properties: { action: { type: "string" }, why: { type: "string" } } },
    route: { type: "object", additionalProperties: false, required: ["now", "prepare_next", "after_approval", "monitor_later"],
      properties: { now: { type: "array", items: { type: "string" } }, prepare_next: { type: "array", items: { type: "string" } }, after_approval: { type: "array", items: { type: "string" } }, monitor_later: { type: "array", items: { type: "string" } } } },
  },
} as const;

type Plan = { customer_type: string; directions: { headline: string; why: string; evidence_ids: string[]; question: string }[];
  destinations: { seed_no: number; fit_reason: string; evidence_ids: string[]; missing_proof: string }[];
  next_move: { action: string; why: string }; route: Record<"now" | "prepare_next" | "after_approval" | "monitor_later", string[]> };

const trim = (s: string | null | undefined, n: number) => (s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

export async function buildStrategy(db: Db, llm: Llm, briefId: string) {
  assertOwns(ROLES.fact_checker, "briefs");
  const [b] = await db.select<{ id: string; state: string; content: any }>("briefs", `id=eq.${briefId}&select=id,state,content`);
  if (!b) return { ok: false, reason: "brief_missing" };
  const s = b.content.sections ?? {};
  const base = { continuation: CONTINUATION };
  // Ambiguous or empty briefs get no direction: ask "is this you?" first (contract §1).
  if (b.state === "ambiguous" || b.state === "failed" || !llm.configured) {
    const strategy = { ...base, state: b.state === "ambiguous" ? "needs_identity" : "not_enough_evidence", directions: [], destinations: [], next_move: null, route: null };
    await db.update("briefs", `id=eq.${briefId}`, { content: { ...b.content, schema_version: 2, strategy } });
    return { ok: true, state: strategy.state };
  }
  const evidence: Ev[] = [...(s.identity ?? []), ...(s.coverage ?? []), ...(s.presence ?? []), ...(s.work ?? []), ...(s.route_evidence ?? []), ...(s.comparables ?? [])];
  const evIds = new Set(evidence.map((e) => e.evidence_id));
  const dests = await db.select<Dest>("destinations", "select=seed_no,name,official_url,channel_type,output_class,fit_notes,access_notes,automation,do_not_misroute&do_not_misroute=eq.false&order=seed_no.asc&limit=500");
  const byNo = new Map(dests.map((d) => [d.seed_no, d]));

  const ev = evidence.slice(0, 40).map((e) => `${e.evidence_id} | ${trim(e.claim, 200)} | ${e.label ?? ""}`).join("\n");
  const reg = dests.map((d) => `${d.seed_no} | ${d.name} | ${d.channel_type} | ${d.output_class} | ${trim(d.fit_notes, 140)}`).join("\n");
  let plan: Plan;
  try {
    const ask = (alias: "balanced" | "fast") => llm.json<Plan>({ alias, schemaName: "brief_strategy", schema: SCHEMA as unknown as Record<string, unknown>, maxTokens: 2500, messages: [
      { role: "system", content: withMission("You are a careful PR strategist. Use ONLY the evidence lines given; cite their ids exactly. Never invent achievements, quotes, outlets, numbers, odds or guarantees. Directions are hypotheses grounded in evidence. Pick destinations only from the registry by seed_no, only where the evidence shows real topic fit; fewer good matches beat many. 'question' asks the person for their own words or a missing fact in one sentence. next_move is one concrete free action they can do themselves today. Route items are short imperative phrases. Plain English, no hype.") },
      { role: "user", content: `Subject: ${b.content.subject ?? "unknown"}\n\nEVIDENCE (id | claim | label):\n${ev}\n\nREGISTRY (seed_no | name | type | class | notes):\n${reg}` },
    ] });
    let r; try { r = await ask("balanced"); } catch { r = await ask("fast"); }
    plan = { ...r.data, directions: r.data.directions.slice(0, 3), destinations: r.data.destinations.slice(0, 5) };
  } catch (e) {
    console.error("strategy_llm_failed", String(e).slice(0, 500));
    const strategy = { ...base, state: "strategy_unavailable", directions: [], destinations: [], next_move: null, route: null };
    await db.update("briefs", `id=eq.${briefId}`, { content: { ...b.content, schema_version: 2, strategy } });
    return { ok: false, reason: "llm_failed", detail: String(e).slice(0, 200) };
  }
  // Fact-checker validation: drop anything not grounded in this brief or the registry.
  const okIds = (ids: string[]) => ids.filter((i) => evIds.has(i));
  const directions = plan.directions.map((d) => ({ ...d, evidence_ids: okIds(d.evidence_ids) })).filter((d) => d.evidence_ids.length > 0);
  const destinations = plan.destinations.filter((d) => byNo.has(d.seed_no)).map((d) => ({ ...d, evidence_ids: okIds(d.evidence_ids) })).filter((d) => d.evidence_ids.length > 0)
    .map((d) => { const x = byNo.get(d.seed_no)!; return { seed_no: d.seed_no, name: x.name, url: x.official_url, channel_type: x.channel_type, output_class: x.output_class,
      fit_reason: d.fit_reason, evidence_ids: d.evidence_ids, missing_proof: d.missing_proof, access: trim(x.access_notes, 300),
      automation: x.automation, state: "candidate", note: "Rules, fees and deadline to be rechecked before any action." }; });
  const strategy = { ...base, state: directions.length ? "ready" : "not_enough_evidence", customer_type: plan.customer_type, directions, destinations,
    next_move: directions.length ? plan.next_move : null, route: directions.length ? plan.route : null };
  await db.update("briefs", `id=eq.${briefId}`, { content: { ...b.content, schema_version: 2, strategy } });
  return { ok: true, state: strategy.state, directions: directions.length, destinations: destinations.length };
}

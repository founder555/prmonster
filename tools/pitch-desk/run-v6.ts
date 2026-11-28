/**
 * Lab (2026-11-28 v6): Pitch Desk with the angle plan and the v6 sense rules. Same as run-v5.ts, plus: a draft written in
 * the outlet's language (result.language) gets one lab-only translation call (alias fast) into English, saved as
 * `translation` for the review page. Production never translates.
 * Lab (2026-11-28): Pitch Desk with the angle plan. Saved brief snapshots (read only), real StaRouter, no database writes.
 *   plan:  tsx tools/pitch-desk/run-v5.ts plan <plan.json> <outDir> <subject> [maxCalls]
 *          one planner call for every place of that subject in plan.json -> <outDir>/plan-<subject>.json
 *   draft: tsx tools/pitch-desk/run-v5.ts draft <plan.json> <outDir> <itemId> [maxCalls] [writerAlias] [suffix]
 *          one draft with its saved plan; earlier drafts of the subject in outDir are `others` (subject line, opening,
 *          angle, lead). writerAlias "smart" + suffix ".smart" writes <itemId>.smart.json for the model comparison;
 *          a last arg "writer-only" stops after the writer (no Copy Desk, no claim check).
 * One shared call counter (<outDir>/calls.json) caps the whole run; StaRouter /usage is read before and after each step
 * (a GET, not an inference) for the credit cost.
 */
import fs from "node:fs";
import path from "node:path";
import { EnvHttpProxyAgent, setGlobalDispatcher } from "undici";
if (process.env.HTTPS_PROXY) setGlobalDispatcher(new EnvHttpProxyAgent());
import { planPitches, runPitchWriter } from "../../src/agents/firm/pitch-writer.ts";
import { checkPlan } from "../../src/agents/firm/pitch-plan.ts";
import { writerInputFrom } from "../../src/agents/firm/pitch-service.ts";
import { openingOf, partsFor, placeFromBrief, type OtherDraft } from "../../src/agents/firm/pitch-desk.ts";
import { StaRouter } from "../../src/lib/llm.ts";
import { LlmMeter } from "../../src/lib/meter.ts";

const [mode, planPath, outDir, key, maxArg, aliasArg, suffixArg, onlyArg] = process.argv.slice(2);
const plan = JSON.parse(fs.readFileSync(planPath, "utf8"));
fs.mkdirSync(outDir, { recursive: true });
const counterPath = path.join(outDir, "calls.json");
const counter = fs.existsSync(counterPath) ? JSON.parse(fs.readFileSync(counterPath, "utf8")) : { total: 0, log: [] as any[] };
const max = Number(maxArg ?? 45);
const save = () => fs.writeFileSync(counterPath, JSON.stringify(counter, null, 1));
const db: any = { rpc: async (fn: string) => fn === "llm_gate" ? [counter.total < max ? (counter.total++, save(), { ok: true, wind_down: false, scan_calls: counter.total, scan_cap: max }) : { ok: false, reason: "run_cap" }] : [] };
const env: any = { STAROUTER_API_KEY: process.env.STAROUTER_API_KEY || "via-gateway", STAROUTER_BASE_URL: "https://starouter.lovable.app/api/public/v1" };
const step = { run: async (_id: string, fn: () => any) => fn() };
const usageNow = async () => { try { const r = await fetch(`${env.STAROUTER_BASE_URL}/usage`, { headers: { authorization: `Bearer ${env.STAROUTER_API_KEY}` } }); return await r.json(); } catch { return null; } };
const credits = (u: any) => Number(u?.estimated_credits ?? 0);
const byModel = (a: any, b: any) => (b?.by_model ?? []).map((m: any) => { const o = (a?.by_model ?? []).find((x: any) => x.model === m.model) ?? {};
  return { model: m.model, requests: m.requests - (o.requests ?? 0), input: m.input_tokens - (o.input_tokens ?? 0), output: m.output_tokens - (o.output_tokens ?? 0), credits: +(m.estimated_credits - (o.estimated_credits ?? 0)).toFixed(5) }; })
  .filter((x: any) => x.requests > 0);
const subjOf = (s: string) => { const subj = plan.subjects[s]; return { subj, content: JSON.parse(fs.readFileSync(subj.brief, "utf8"))[0].content, voice: JSON.parse(fs.readFileSync(subj.voice, "utf8")) }; };

if (mode === "plan") {
  const { subj, content, voice } = subjOf(key);
  const items = plan.items.filter((x: any) => x.subject === key);
  const targets = items.map((x: any) => { const place = placeFromBrief(content, x.pick); if (!place) throw new Error(`place not in brief: ${x.id}`); return { place, specs: partsFor(place.type, place.questions) }; });
  const base = writerInputFrom(content, voice, targets[0].place, null, subj.today);
  const meter = new LlmMeter(db, null, "compose");
  const usage: any[] = []; const u0 = await usageNow(); const before = counter.total;
  const r = await planPitches(targets, base.pack, base.subject, [], new StaRouter(env.STAROUTER_API_KEY, env.STAROUTER_BASE_URL, 120_000, meter), step, usage);
  const u1 = await usageNow();
  counter.log.push({ item: `plan-${key}`, calls: counter.total - before, at: new Date().toISOString(), error: r.error ?? null, credits: +(credits(u1) - credits(u0)).toFixed(5) }); save();
  fs.writeFileSync(path.join(outDir, `plan-${key}.json`), JSON.stringify({ subject: key, items: items.map((x: any) => x.id), facts: r.facts, plans: r.plans, warnings: r.warnings, error: r.error ?? null, usage, cost: byModel(u0, u1) }, null, 1));
  console.log("plan", key, "facts", r.facts.length, "error", r.error ?? "", "warnings", JSON.stringify(r.warnings));
  for (const p of r.plans) console.log(" -", p?.place, "|", p?.angle, "| lead", p?.lead_fact, "| gaps", p?.gaps.length);
} else if (mode === "draft") {
  const item = plan.items.find((x: any) => x.id === key); if (!item) throw new Error(`no item ${key}`);
  const { subj, content, voice } = subjOf(item.subject);
  const place = placeFromBrief(content, item.pick); if (!place) throw new Error("place not in brief");
  const saved = JSON.parse(fs.readFileSync(path.join(outDir, `plan-${item.subject}.json`), "utf8"));
  // The saved plan re-checked with the current checkPlan (deterministic, no call): e.g. a lead fact only the subject line had goes into the body.
  const savedPlan = saved.plans[saved.items.indexOf(key)] ?? null;
  const myPlan = savedPlan ? checkPlan({ places: [savedPlan] }, [{ place, specs: partsFor(place.type, place.questions) }], saved.facts).plans[0] : null;
  const factText = (id: string | null) => (id ? saved.facts.find((f: any) => f.id === id)?.text ?? null : null);
  const others: OtherDraft[] = plan.items.filter((x: any) => x.subject === item.subject && x.id !== key && fs.existsSync(path.join(outDir, `${x.id}.json`)))
    .map((x: any) => JSON.parse(fs.readFileSync(path.join(outDir, `${x.id}.json`), "utf8"))).filter((r: any) => r.result?.rendered)
    .map((r: any) => ({ place: r.place.name, type: r.place.type, subject_line: r.result.rendered.subject_line, opening: openingOf(r.result.rendered), angle: r.result.plan?.angle ?? null, lead: factText(r.result.plan?.lead_fact ?? null) }));
  const input = { ...writerInputFrom(content, voice, place, null, subj.today), others, plan: { plan: myPlan, facts: saved.facts }, writerAlias: (aliasArg || "balanced") as any, writerOnly: onlyArg === "writer-only" };
  const before = counter.total; const t0 = Date.now(); const u0 = await usageNow();
  const r = await runPitchWriter(input, db, env, step);
  // Lab only: an English translation of a draft written in another language, for the reviewer.
  let translation: any = null;
  if (r.ok && r.language && r.language.code !== "eng" && counter.total < max) {
    const llm = new StaRouter(env.STAROUTER_API_KEY, env.STAROUTER_BASE_URL, 120_000, new LlmMeter(db, null, "compose"));
    try {
      const parts = r.rendered!.parts.map((p) => ({ key: p.key, text: p.text }));
      const t: any = await llm.json<any>({ alias: "fast", schemaName: "lab_translation", maxTokens: 2000, timeoutMs: 120_000,
        schema: { type: "object", additionalProperties: false, required: ["parts"], properties: { parts: { type: "array", items: { type: "object", additionalProperties: false, required: ["key", "text"], properties: { key: { type: "string" }, text: { type: "string" } } } } } } as any,
        messages: [{ role: "system", content: `Translate each part from ${r.language.name} into plain English for a reviewer. Faithful, no additions, keep names, numbers, links and [brackets] as they are. No dashes.` }, { role: "user", content: JSON.stringify(parts) }] });
      translation = t?.data?.parts ?? null;
    } catch (e) { translation = { error: String((e as Error)?.message ?? e).slice(0, 160) }; }
  }
  const u1 = await usageNow();
  const id = `${key}${suffixArg ?? ""}`;
  counter.log.push({ item: id, calls: counter.total - before, at: new Date().toISOString(), ok: r.ok, reason: r.reason ?? null, writer: input.writerAlias, credits: +(credits(u1) - credits(u0)).toFixed(5) }); save();
  fs.writeFileSync(path.join(outDir, `${id}.json`), JSON.stringify({ id, subject: item.subject, place, writer_alias: input.writerAlias, result: r, translation, others, cost: byModel(u0, u1),
    pack: input.pack.map((s) => ({ ref: s.ref, label: s.label, url: s.url, text: s.text })) }, null, 1));
  console.log(id, place.type, place.name, "ok", r.ok, r.reason ?? "", "turns", r.turns, "calls", counter.total - before, `${Math.round((Date.now() - t0) / 1000)}s`, "total", counter.total,
    "repeats", JSON.stringify({ retry: r.guard.repeats?.writer_retry, at_writer: r.guard.repeats?.at_writer, dropped: r.guard.repeats?.dropped.length, left: r.guard.repeats?.left.length, cd: r.guard.repeats?.copy_desk_reverted }),
    "flagged", r.guard.claim_check?.flagged.length ?? 0, "kept_writer", JSON.stringify(r.guard.copy_desk?.kept_writer ?? []), "credits", (credits(u1) - credits(u0)).toFixed(4));
} else throw new Error("mode: plan | draft");

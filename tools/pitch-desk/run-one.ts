/**
 * Lab: one real Pitch Desk draft per call from a plan (saved brief snapshots, read only), real StaRouter, no database writes.
 * Drafts already written for the same subject in the output dir are passed as `others` (as pitch-service.otherDrafts does
 * from outreach rows), so each new draft opens differently. One shared call counter (calls.json) caps the whole run.
 * usage: tsx tools/pitch-desk/run-one.ts <plan.json> <outDir> <itemId> [maxCalls=40]
 */
import fs from "node:fs";
import path from "node:path";
import { EnvHttpProxyAgent, setGlobalDispatcher } from "undici";
if (process.env.HTTPS_PROXY) setGlobalDispatcher(new EnvHttpProxyAgent());
import { runPitchWriter } from "../../src/agents/firm/pitch-writer.ts";
import { writerInputFrom } from "../../src/agents/firm/pitch-service.ts";
import { openingOf, placeFromBrief, type OtherDraft } from "../../src/agents/firm/pitch-desk.ts";

const [planPath, outDir, itemId, maxArg] = process.argv.slice(2);
const plan = JSON.parse(fs.readFileSync(planPath, "utf8"));
const item = plan.items.find((x: any) => x.id === itemId); if (!item) throw new Error(`no item ${itemId}`);
const subj = plan.subjects[item.subject];
const content = JSON.parse(fs.readFileSync(subj.brief, "utf8"))[0].content;
const voice = JSON.parse(fs.readFileSync(subj.voice, "utf8"));
const counterPath = path.join(outDir, "calls.json");
const counter = fs.existsSync(counterPath) ? JSON.parse(fs.readFileSync(counterPath, "utf8")) : { total: 0, log: [] as any[] };
const max = Number(maxArg ?? 40);
const save = () => fs.writeFileSync(counterPath, JSON.stringify(counter, null, 1));
const db: any = { rpc: async (fn: string) => fn === "llm_gate" ? [counter.total < max ? (counter.total++, save(), { ok: true, wind_down: false, scan_calls: counter.total, scan_cap: max }) : { ok: false, reason: "run_cap" }] : [] };
const env: any = { STAROUTER_API_KEY: process.env.STAROUTER_API_KEY || "via-gateway", STAROUTER_BASE_URL: "https://starouter.lovable.app/api/public/v1" };
const step = { run: async (_id: string, fn: () => any) => fn(), ai: undefined };
const place = placeFromBrief(content, item.pick); if (!place) throw new Error(`place not in brief: ${JSON.stringify(item.pick)}`);
// Others: drafts already in outDir for this subject (excluding this item), oldest first.
const others: OtherDraft[] = plan.items.filter((x: any) => x.subject === item.subject && x.id !== item.id && fs.existsSync(path.join(outDir, `${x.id}.json`)))
  .map((x: any) => JSON.parse(fs.readFileSync(path.join(outDir, `${x.id}.json`), "utf8"))).filter((r: any) => r.result?.rendered)
  .map((r: any) => ({ place: r.place.name, type: r.place.type, subject_line: r.result.rendered.subject_line, opening: openingOf(r.result.rendered) }));
const input = { ...writerInputFrom(content, voice, place, null, subj.today), others };
const before = counter.total; const t0 = Date.now();
const r = await runPitchWriter(input, db, env, step);
counter.log.push({ item: itemId, calls: counter.total - before, at: new Date().toISOString(), ok: r.ok, reason: r.reason ?? null }); save();
fs.writeFileSync(path.join(outDir, `${itemId}.json`), JSON.stringify({ id: itemId, subject: item.subject, place, result: r, others, pack: input.pack.map((s) => ({ ref: s.ref, label: s.label, url: s.url, text: s.text })) }, null, 1));
console.log(itemId, place.type, place.name, "ok", r.ok, r.reason ?? "", "turns", r.turns, "calls", counter.total - before, `${Math.round((Date.now() - t0) / 1000)}s`, "total", counter.total,
  "dropped", r.guard.dropped.length, "flagged", r.guard.claim_check?.flagged.length ?? 0, "kept_writer", JSON.stringify(r.guard.copy_desk?.kept_writer ?? []), "editor", JSON.stringify(r.guard.editor ?? {}));

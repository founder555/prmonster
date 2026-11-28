/**
 * Lab: re-run the Copy Desk and the claim check (polish) on a saved run-one draft's WRITER draft, with the current prompts and
 * the same `others`, sharing run-one's call counter. No writer call, no database writes.
 * usage: tsx tools/pitch-desk/repolish-one.ts <plan.json> <outDir> <itemId> [maxCalls=40]
 */
import fs from "node:fs";
import path from "node:path";
import { EnvHttpProxyAgent, setGlobalDispatcher } from "undici";
if (process.env.HTTPS_PROXY) setGlobalDispatcher(new EnvHttpProxyAgent());
import { polish } from "../../src/agents/firm/pitch-writer.ts";
import { writerInputFrom } from "../../src/agents/firm/pitch-service.ts";
import { editorRead, guardDraft, openingOf, partsFor, render, type DraftIn, type OtherDraft } from "../../src/agents/firm/pitch-desk.ts";
import { LlmMeter } from "../../src/lib/meter.ts";

const [planPath, outDir, itemId, maxArg] = process.argv.slice(2);
const plan = JSON.parse(fs.readFileSync(planPath, "utf8"));
const file = path.join(outDir, `${itemId}.json`); const rec = JSON.parse(fs.readFileSync(file, "utf8"));
const subj = plan.subjects[rec.subject];
const content = JSON.parse(fs.readFileSync(subj.brief, "utf8"))[0].content;
const voice = JSON.parse(fs.readFileSync(subj.voice, "utf8"));
const counterPath = path.join(outDir, "calls.json"); const counter = JSON.parse(fs.readFileSync(counterPath, "utf8"));
const max = Number(maxArg ?? 40); const save = () => fs.writeFileSync(counterPath, JSON.stringify(counter, null, 1));
const db: any = { rpc: async (fn: string) => fn === "llm_gate" ? [counter.total < max ? (counter.total++, save(), { ok: true }) : { ok: false, reason: "run_cap" }] : [] };
const env: any = { STAROUTER_API_KEY: process.env.STAROUTER_API_KEY || "via-gateway", STAROUTER_BASE_URL: "https://starouter.lovable.app/api/public/v1" };
const step = { run: async (_id: string, fn: () => any) => fn() };
// Others: every other draft for this subject now in outDir (a fresh draft in production sees all live ones).
const others: OtherDraft[] = plan.items.filter((x: any) => x.subject === rec.subject && x.id !== itemId && fs.existsSync(path.join(outDir, `${x.id}.json`)))
  .map((x: any) => JSON.parse(fs.readFileSync(path.join(outDir, `${x.id}.json`), "utf8"))).filter((r: any) => r.result?.rendered)
  .map((r: any) => ({ place: r.place.name, type: r.place.type, subject_line: r.result.rendered.subject_line, opening: openingOf(r.result.rendered) }));
rec.others = others;
const input = { ...writerInputFrom(content, voice, rec.place, null, subj.today), others };
const specs = partsFor(input.place.type, input.place.questions);
const names = [input.subject.name, input.subject.lead ?? ""].filter(Boolean);
const g = { pack: input.pack, place: input.place, subjectNames: names, specs };
const toDraft = (r: any): DraftIn => ({ parts: r.parts.map((p: any) => ({ key: p.key, segments: p.segments })) });
const before = counter.total;
const out = await polish(toDraft(rec.result.writer), input, g, specs, new LlmMeter(db, null, "compose"), env, step, { llm_calls: 0, tokens: { p: 0, c: 0 } });
rec.previous = { rendered: rec.result.rendered, guard: rec.result.guard };
rec.result.rendered = render(out.draft, specs, input.pack);
rec.result.guard = { ...rec.result.guard, copy_desk: out.copy, claim_check: out.claim, editor: editorRead(rec.result.rendered, input.others, names, input.place.type),
  warnings: guardDraft(out.draft, g).filter((p) => !p.hard).map((p) => `${p.part}: ${p.reason}`) };
rec.result.repolished = "copy_desk+claim_check";
counter.log.push({ item: itemId, repolish: true, calls: counter.total - before, at: new Date().toISOString() }); save();
fs.writeFileSync(file, JSON.stringify(rec, null, 1));
console.log(itemId, "repolish calls", counter.total - before, "total", counter.total, JSON.stringify(out.copy), JSON.stringify(out.claim.flagged));

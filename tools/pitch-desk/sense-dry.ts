/**
 * Lab (2026-11-28 v6): the v6 deterministic sense rules (pitch-sense.ts: exact name, first person, trivia opener,
 * product named, opener length, placeholder questions, outlet language) run over saved drafts. No StaRouter call.
 *   tsx tools/pitch-desk/sense-dry.ts <plan.json> <draftDir> <out.json>
 */
import fs from "node:fs";
import path from "node:path";
import { writerInputFrom } from "../../src/agents/firm/pitch-service.ts";
import { placeFromBrief } from "../../src/agents/firm/pitch-desk.ts";
import { normalizeDraft, outletLanguage, senseProblems } from "../../src/agents/firm/pitch-sense.ts";
const [planPath, dir, outPath] = process.argv.slice(2);
const plan = JSON.parse(fs.readFileSync(planPath, "utf8"));
const out: any[] = [];
for (const it of plan.items) {
  const subj = plan.subjects[it.subject];
  const content = JSON.parse(fs.readFileSync(subj.brief, "utf8"))[0].content; const voice = JSON.parse(fs.readFileSync(subj.voice, "utf8"));
  const place = placeFromBrief(content, it.pick)!; const inp = writerInputFrom(content, voice, place, null, "");
  const r = JSON.parse(fs.readFileSync(path.join(dir, `${it.id}.json`), "utf8")).result;
  const d = { parts: r.rendered.parts.map((p: any) => ({ key: p.key, segments: p.segments.filter((s: any) => s.text !== "\n\n") })) };
  const language = outletLanguage(place, inp.pack);
  const sense = { type: place.type, name: inp.subject.name, lead: inp.subject.lead, angle: r.plan?.angle ?? null, language };
  const n = normalizeDraft(d, { name: inp.subject.name, lead: inp.subject.lead, type: place.type });
  const fixed = n.parts.flatMap((p: any, i: number) => p.segments.map((s: any, j: number) => (s.text !== d.parts[i].segments[j]?.text ? `${p.key}: "${d.parts[i].segments[j]?.text}" -> "${s.text}"` : null)).filter(Boolean));
  out.push({ id: it.id, language, normalized: fixed, problems: senseProblems(n, sense) });
}
fs.writeFileSync(outPath, JSON.stringify(out, null, 1));
for (const o of out) console.log(o.id, o.language?.name ?? "English(default)", "|", o.normalized.join("; "), "|", o.problems.map((p: any) => `${p.part}${p.seg >= 0 ? `#${p.seg}` : ""} ${p.hard ? "HARD" : "soft"} ${p.reason}`).join(" || "));

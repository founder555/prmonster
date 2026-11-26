/**
 * Backfill audience tags on Place Bank rows that have none (seeded / mission places), with the same audience.ts the seed
 * and missions now use. Offline and reviewable: reads rows exported as JSON (id, name, category, place_type, source_lists,
 * fit_notes, place_key, discovered_by), optionally the seed candidates file for each place's list section, and writes
 * SQL files that only touch rows whose segments are still empty (additive; nothing else changes, nothing is deleted).
 *   tsx tools/place-segments/backfill.ts rows.json out_dir [seed-candidates.json]
 */
import fs from "node:fs";
import { AUDIENCE_VERSION, audienceFor } from "../../src/agents/firm/audience.ts";

const [rowsPath, outDir, candPath] = process.argv.slice(2);
const rows: any[] = JSON.parse(fs.readFileSync(rowsPath, "utf8"));
const section = new Map<string, string | null>();
if (candPath) for (const c of JSON.parse(fs.readFileSync(candPath, "utf8"))) if (c.place_key && !section.has(c.place_key)) section.set(c.place_key, c.section ?? null);
const mission = (d: string | null) => (d ?? "").startsWith("mission:") ? d!.slice(8) : null;
const { MISSIONS } = await import("../../src/agents/firm/missions.ts");
const out = rows.map((r) => {
  const m = mission(r.discovered_by); const mm = m ? MISSIONS.find((x) => x.id === m) : null;
  const a = audienceFor({ category: r.category, place_type: r.place_type, source_lists: r.source_lists ?? [], section: section.get(r.place_key) ?? null, name: r.name, description: r.fit_notes, for_entities: mm?.for_entities ?? null });
  return { id: r.id, segments: a.segments, topics: a.topics };
});
fs.mkdirSync(outDir, { recursive: true });
const bySeg: Record<string, number> = {}; let none = 0;
for (const o of out) { if (!o.segments.length) none++; for (const s of o.segments) bySeg[s] = (bySeg[s] ?? 0) + 1; }
const CHUNK = 1000; let files = 0;
for (let i = 0; i < out.length; i += CHUNK) {
  const j = JSON.stringify(out.slice(i, i + CHUNK)).replace(/\$j\$/g, "");
  fs.writeFileSync(`${outDir}/chunk-${String(files).padStart(2, "0")}.sql`,
    `update public.destinations d set segments = v.segments, audience_topics = case when coalesce(cardinality(d.audience_topics),0) = 0 then v.topics else d.audience_topics end, audience_source = '${AUDIENCE_VERSION}'\n` +
    `from jsonb_to_recordset($j$${j}$j$::jsonb) as v(id uuid, segments text[], topics text[])\nwhere d.id = v.id and coalesce(cardinality(d.segments),0) = 0;\n`);
  files++;
}
fs.writeFileSync(`${outDir}/summary.json`, JSON.stringify({ rows: out.length, no_segments: none, by_segment: Object.fromEntries(Object.entries(bySeg).sort((a, b) => b[1] - a[1])), files }, null, 2));
console.log(JSON.stringify({ rows: out.length, no_segments: none, files }));

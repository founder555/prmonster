/**
 * PostgREST embed guard (2026-11-28): since foundation migration 26, scans and subjects are linked twice
 * (scans.subject_id -> subjects, subjects.active_scan_id -> scans), so a bare `subjects(...)` or `scans(...)` embed
 * fails with PGRST201. Every embed of either table in src/ must name its FK (e.g. subjects!scans_subject_id_fkey(...)).
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const files: string[] = [];
const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (p.endsWith(".ts")) files.push(p); } };
walk("src");
const bad: string[] = [];
for (const f of files) readFileSync(f, "utf8").split("\n").forEach((l, i) => {
  if (/[,=]\s*(?:[a-z_]+:)?(subjects|scans)\(/.test(l) && /select=/.test(l)) bad.push(`${f}:${i + 1}`);
});
assert.deepEqual(bad, [], `ambiguous scans/subjects embeds: ${bad.join(", ")}`);
assert.ok(readFileSync("src/routes/brief10.ts", "utf8").includes("subjects!scans_subject_id_fkey("));
console.log("embeds ok");

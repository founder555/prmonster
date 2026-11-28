/**
 * Lab: the deterministic repeat check (pitch-plan.repeats) over saved drafts, with each subject's facts from its pack.
 * usage: tsx tools/pitch-desk/repeat-check.ts <dir> [<dir>...]  -> prints per draft, writes <dir>/repeat-check.json
 */
import fs from "node:fs";
import path from "node:path";
import { factsFrom, repeats } from "../../src/agents/firm/pitch-plan.ts";

for (const dir of process.argv.slice(2)) {
  const out: any[] = [];
  for (const f of fs.readdirSync(dir).filter((x) => /^(aloya|tally)-[a-z]+(\.smart)?\.json$/.test(x)).sort()) {
    const r = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")); if (!r.result?.rendered) continue;
    const names = [r.place && r.subject === "tally" ? "Tally" : "Aloya CY", r.subject === "tally" ? "Marie Martens" : "Samuel Adu-Berekorang"];
    const facts = factsFrom((r.pack ?? []).map((s: any) => ({ ...s, id: s.ref, kind: "evidence", quote: s.text })), names);
    const rs = repeats({ parts: r.result.rendered.parts.map((p: any) => ({ key: p.key, segments: p.segments })) }, facts, names);
    out.push({ id: r.id, repeats: rs.map((x) => ({ part: x.part, text: x.text, earlier: x.earlier, why: x.why })) });
    console.log(path.basename(dir), r.id, "repeats", rs.length, rs.map((x) => `${x.part}<${x.earlier.part} (${x.why})`).join("; "));
  }
  fs.writeFileSync(path.join(dir, "repeat-check.json"), JSON.stringify(out, null, 1));
}

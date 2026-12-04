// Renders lab/email/novu-approval-needed.html with liquidjs (the template engine Novu uses) and sample payloads, and writes
// the 3-item preview to lab/email/preview/approval-needed-novu.html. Catches Liquid syntax errors before Novu ever sees them.
// Needs liquidjs (not a project dependency): NODE_PATH=<dir with liquidjs> node tools/novu-liquid-check.mjs [--cid]
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const { Liquid } = createRequire(import.meta.url)("liquidjs");
const cid = process.argv.includes("--cid");
const body = readFileSync("lab/email/novu-approval-needed.html", "utf8");
const engine = new Liquid({ strictFilters: true });
const items = JSON.parse(readFileSync("lab/email/preview/sample-items.json", "utf8"));
const base = { subjectName: "Aloya CY", link: "https://prmonster.stauniverse.tech/app/review", dateline: "4 December 2026" };
const cases = { three: items, one: items.slice(0, 1), seven: [...items, ...items, { title: null, kind: "outreach" }], untitled: [{ title: null, kind: "submission" }] };
let out3 = "";
for (const [k, its] of Object.entries(cases)) {
  const html = await engine.parseAndRender(body, { payload: { ...base, items: its } });
  if (/\{\{|\{%/.test(html)) throw new Error(`${k}: unrendered Liquid`);
  if (!html.includes(">4 December 2026</td>")) throw new Error(`${k}: dateline`);
  const head = html.match(/<h1[^>]*>([\s\S]*?)<span/)[1].replace(/\s+/g, " ").trim();
  console.log(k, "|", head, "| stories:", (html.match(/border-top:1px solid #D9D5CE"><p/g) || []).length, "| more:", (html.match(/And \d+ more[^<]*/) || ["-"])[0]);
  if (k === "three") out3 = html;
}
const fix = (h) => cid ? h.replaceAll("https://prmonster.stauniverse.tech/a/email-masthead-v2.png", "cid:email-masthead-v2.png").replaceAll("https://prmonster.stauniverse.tech/a/email-monster-editor-v2.png", "cid:email-monster-editor-v2.png") : h;
writeFileSync("lab/email/preview/approval-needed-novu.html", fix(out3));

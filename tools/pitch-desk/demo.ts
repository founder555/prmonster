/**
 * Lab demo: real Pitch Desk drafts from a saved brief (read-only snapshot) with real StaRouter, no database writes.
 * usage: tsx tools/pitch-desk/demo.ts <brief.json> <voice.json> <out.json> <index,index,...> [maxCalls]
 * The meter's llm_gate is replaced by a local counter that refuses past maxCalls (default 20).
 */
import fs from "node:fs";
import { EnvHttpProxyAgent, setGlobalDispatcher } from "undici";
if (process.env.HTTPS_PROXY) setGlobalDispatcher(new EnvHttpProxyAgent());
import { runPitchWriter } from "../../src/agents/firm/pitch-writer.ts";
import { writerInputFrom } from "../../src/agents/firm/pitch-service.ts";
import { placeFromBrief } from "../../src/agents/firm/pitch-desk.ts";

const [briefPath, voicePath, outPath, idx, maxArg] = process.argv.slice(2);
const content = JSON.parse(fs.readFileSync(briefPath, "utf8"))[0].content;
const voice = JSON.parse(fs.readFileSync(voicePath, "utf8"));
const max = Number(maxArg ?? 20); let calls = 0;
const db: any = { rpc: async (fn: string) => fn === "llm_gate" ? [calls < max ? (calls++, { ok: true, wind_down: false, scan_calls: calls, scan_cap: max }) : { ok: false, reason: "demo_cap" }] : [] };
const env: any = { STAROUTER_API_KEY: process.env.STAROUTER_API_KEY || "via-gateway", STAROUTER_BASE_URL: "https://starouter.lovable.app/api/public/v1" };
const step = { run: async (_id: string, fn: () => any) => fn(), ai: undefined };
const out: any[] = fs.existsSync(outPath) ? JSON.parse(fs.readFileSync(outPath, "utf8")) : [];
for (const i of idx.split(",").map(Number)) {
  const place = placeFromBrief(content, { index: i })!;
  const input = writerInputFrom(content, voice, place, null, "Today is Friday, 27 November 2026 (Asia/Nicosia).");
  const t0 = Date.now();
  const r = await runPitchWriter(input, db, env, step);
  console.log(i, place.type, place.name, "ok", r.ok, r.reason ?? "", "turns", r.turns, "calls", r.llm_calls, `${Math.round((Date.now() - t0) / 1000)}s`, "dropped", r.guard.dropped.length, "warn", r.guard.warnings.length);
  out.push({ index: i, place, result: r, pack: input.pack });
  fs.writeFileSync(outPath, JSON.stringify(out, null, 1));
}
console.log("total StaRouter calls", calls);

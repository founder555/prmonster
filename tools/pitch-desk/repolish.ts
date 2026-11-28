/**
 * Lab: re-run the post-writer stages on a saved demo draft (no writer call). mode "polish" = Copy Desk + claim check on the
 * writer draft; mode "claim" = claim check only on the final draft. usage: tsx tools/pitch-desk/repolish.ts <draft.json> <polish|claim> <brief.json> <voice.json> [maxCalls]
 */
import fs from "node:fs";
import { EnvHttpProxyAgent, setGlobalDispatcher } from "undici";
if (process.env.HTTPS_PROXY) setGlobalDispatcher(new EnvHttpProxyAgent());
import { polish } from "../../src/agents/firm/pitch-writer.ts";
import { writerInputFrom } from "../../src/agents/firm/pitch-service.ts";
import { applyClaimCheck, CLAIM_SCHEMA, claimCheckPrompt, partsFor, render, type DraftIn } from "../../src/agents/firm/pitch-desk.ts";
import { StaRouter } from "../../src/lib/llm.ts";
import { LlmMeter } from "../../src/lib/meter.ts";

const [file, mode, briefPath, voicePath, maxArg] = process.argv.slice(2);
const rec = JSON.parse(fs.readFileSync(file, "utf8"))[0];
const content = JSON.parse(fs.readFileSync(briefPath, "utf8"))[0].content;
const voice = JSON.parse(fs.readFileSync(voicePath, "utf8"));
const max = Number(maxArg ?? 2); let calls = 0;
const db: any = { rpc: async (fn: string) => fn === "llm_gate" ? [calls < max ? (calls++, { ok: true }) : { ok: false, reason: "demo_cap" }] : [] };
const env: any = { STAROUTER_API_KEY: process.env.STAROUTER_API_KEY || "via-gateway", STAROUTER_BASE_URL: "https://starouter.lovable.app/api/public/v1" };
const step = { run: async (_id: string, fn: () => any) => fn() };
const input = writerInputFrom(content, voice, rec.place, null, "Today is Friday, 27 November 2026 (Asia/Nicosia).");
const specs = partsFor(input.place.type, input.place.questions);
const g = { pack: input.pack, place: input.place, subjectNames: [input.subject.name, input.subject.lead ?? ""].filter(Boolean), specs };
const toDraft = (r: any): DraftIn => ({ parts: r.parts.map((p: any) => ({ key: p.key, segments: p.segments })) });
const meter = new LlmMeter(db, null, "compose");
if (mode === "polish") {
  const out = await polish(toDraft(rec.result.writer), input, g, specs, meter, env, step, { llm_calls: 0, tokens: { p: 0, c: 0 } });
  rec.result.rendered = render(out.draft, specs, input.pack); rec.result.guard.copy_desk = out.copy; rec.result.guard.claim_check = out.claim; rec.result.repolished = "copy_desk+claim_check";
} else {
  const d = toDraft(rec.result.rendered); const pr = claimCheckPrompt(d, input.pack, input.place);
  const llm = new StaRouter(env.STAROUTER_API_KEY, env.STAROUTER_BASE_URL, 120_000, meter);
  const r = await llm.json<any>({ alias: "smart", schemaName: "pitch_claim_check", schema: CLAIM_SCHEMA as any, maxTokens: 3000, timeoutMs: 120_000, messages: [{ role: "system", content: pr.system }, { role: "user", content: pr.user }] });
  const a = applyClaimCheck(d, r.data.items ?? [], g);
  const prev = rec.result.guard.claim_check?.flagged ?? [];
  rec.result.rendered = render(a.draft, specs, input.pack); rec.result.guard.claim_check = { ran: true, checked: pr.count, flagged: [...prev, ...a.flagged], rechecked: true };
}
fs.writeFileSync(file, JSON.stringify([rec], null, 1));
console.log(mode, "calls", calls, JSON.stringify(rec.result.guard.claim_check.flagged));

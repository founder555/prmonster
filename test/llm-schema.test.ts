// StaRouter "smart" routes to Anthropic, which 400s on some JSON-schema keywords (probed 2026-12-04). Every schema the
// Worker sends must reach the wire without them, and every parsed result must still honour the limits.
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { enforceSchema, providerSchema, rejectedKeywords } from "../src/lib/llm-schema.ts";
import { StaRouter } from "../src/lib/llm.ts";
import { IDENTITY_SCHEMA } from "../src/agents/desks/identity.ts";
import { PROFILE_SCHEMA, EDITOR_SCHEMA } from "../src/agents/firm/brief.ts";
import { PROPOSAL_SCHEMA, ANSWER_FACTS_SCHEMA } from "../src/agents/firm/document.ts";
import { JUDGE_SCHEMA } from "../src/agents/firm/evidence.ts";
import { FIT_SCHEMA } from "../src/agents/firm/fit.ts";
import { VISION_SCHEMA as PICTURE_SCHEMA } from "../src/agents/firm/picture.ts";
import { DRAFT_SCHEMA, CLAIM_SCHEMA } from "../src/agents/firm/pitch-desk.ts";
import { PLAN_SCHEMA } from "../src/agents/firm/pitch-plan.ts";
import { JUDGE_SCHEMA as VERDICT_SCHEMA } from "../src/agents/firm/verify.ts";
import { VISION_SCHEMA as FILE_SCHEMA } from "../src/lib/files.ts";
import { SCHEMA as ARTIFACT_SCHEMA } from "../src/agents/artifact.ts";
import { SCHEMA as COPY_SCHEMA } from "../src/agents/firm/copy.ts";
import { SCHEMA as PITCH_SCHEMA } from "../src/agents/pitch.ts";
import { SCHEMA as STRATEGY_SCHEMA } from "../src/agents/strategy.ts";

// 1. Sanitizer: rejected keywords go (into the description), accepted ones stay, property NAMES are never touched.
const sample = { type: "object", additionalProperties: false, required: ["n", "xs", "maximum"], properties: {
  n: { type: "integer", minimum: 1, maximum: 5, description: "score" }, x: { type: "number", exclusiveMinimum: 0, multipleOf: 0.5 },
  xs: { type: ["array", "null"], maxItems: 2, minItems: 1, uniqueItems: true, items: { type: "string", maxLength: 9, pattern: "^a" } },
  ys: { type: "array", minItems: 3, items: { type: "object", minProperties: 1, additionalProperties: false, properties: { a: { type: "string" } } } },
  maximum: { type: "string", format: "uri" } } };
const clean = providerSchema(sample) as any;
assert.deepEqual(rejectedKeywords(clean), []);
assert.deepEqual(rejectedKeywords(sample).sort(), ["exclusiveMinimum", "maxItems", "maximum", "minItems", "minProperties", "minimum", "multipleOf", "uniqueItems"].sort());
assert.equal(clean.properties.n.description, "score\n\n{minimum: 1, maximum: 5}");
assert.equal(clean.properties.xs.minItems, 1, "minItems 0/1 is accepted and kept");
assert.equal(clean.properties.xs.items.maxLength, 9); assert.equal(clean.properties.xs.items.pattern, "^a");
assert.ok(clean.properties.maximum, "a property called maximum is a name, not a keyword");
assert.equal(clean.properties.maximum.format, "uri");
assert.equal(sample.properties.n.maximum, 5, "the caller's schema is not mutated");

// 2. Enforcement: the same limits applied after parsing.
const out = enforceSchema({ n: 9, xs: ["a1", "a1", "a2", "a3"], ys: [{ a: "z" }], maximum: "u" }, sample) as any;
assert.equal(out.n, 5); assert.deepEqual(out.xs, ["a1", "a2"]); assert.deepEqual(out.ys, [{ a: "z" }]);
assert.equal((enforceSchema({ n: 0 }, sample) as any).n, 1);
assert.deepEqual(enforceSchema({ xs: null }, sample), { xs: null });
assert.equal(enforceSchema("garbage" as any, sample), "garbage", "shape mismatch is left to the caller's checks");

// 3. Every schema in src: clean after providerSchema; the ones that carried limits still enforce them.
const all: Record<string, Record<string, unknown>> = { IDENTITY_SCHEMA, PROFILE_SCHEMA, EDITOR_SCHEMA, PROPOSAL_SCHEMA, ANSWER_FACTS_SCHEMA, JUDGE_SCHEMA, FIT_SCHEMA,
  PICTURE_SCHEMA, DRAFT_SCHEMA, CLAIM_SCHEMA, PLAN_SCHEMA, VERDICT_SCHEMA, FILE_SCHEMA, ARTIFACT_SCHEMA, COPY_SCHEMA, PITCH_SCHEMA, STRATEGY_SCHEMA } as any;
for (const [name, s] of Object.entries(all)) assert.deepEqual(rejectedKeywords(providerSchema(s)), [], name);
const p = enforceSchema({ entity_kind: "company", segments: ["a", "b", "c", "d"], topics: Array(9).fill("t"), regions: Array(5).fill("r"), one_line: "x" }, PROFILE_SCHEMA) as any;
assert.equal(p.segments.length, 3); assert.equal(p.topics.length, 6); assert.equal(p.regions.length, 4);
const ed = enforceSchema({ stories: Array(6).fill({ title: "t" }), holding_back: Array(8).fill({ issue: "i" }) }, EDITOR_SCHEMA) as any;
assert.equal(ed.stories.length, 4); assert.equal(ed.holding_back.length, 6);

// 4. The wire: StaRouter.json is the only place a response_format leaves the Worker, and it sends the clean schema.
const files = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : p.endsWith(".ts") && !p.endsWith(".gen.ts") ? [p] : []; });
const senders = files("src").filter((f) => /response_format|json_schema/.test(readFileSync(f, "utf8")));
assert.deepEqual(senders.map((f) => f.replace(/\\/g, "/")), ["src/lib/llm.ts"]);
let sent: any = null;
globalThis.fetch = (async (_u: any, init: any) => { sent = JSON.parse(init.body); return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ entity_kind: "company", segments: ["a", "b", "c", "d"], topics: [], regions: [], one_line: "x" }) } }] }), { headers: { "x-starouter-model": "anthropic/claude-opus-5-5" } }); }) as any;
const r = await new StaRouter("k").json<any>({ alias: "smart", schemaName: "subject_profile", schema: PROFILE_SCHEMA, messages: [{ role: "user", content: "x" }] });
assert.deepEqual(rejectedKeywords(sent.response_format.json_schema.schema), []);
assert.equal(r.data.segments.length, 3, "maxItems enforced on the parsed result"); assert.equal(r.model, "anthropic/claude-opus-5-5");
console.log("llm-schema ok");

/**
 * Agent tasks end cleanly: drives runAgentTask through real AgentKit (no Inngest context, so inference is a plain fetch)
 * against a local OpenAI-compatible mock. Checks: parallel_tool_calls true reaches the model; an agent that never calls
 * finish gets one closing step restricted to finish (tool_choice finish) and ends with a structured partial result; a
 * text-only reply goes to the closing step; turns are counted; a model that refuses even the closing step still ends
 * with a structured partial result.
 */
import assert from "node:assert/strict";
import http from "node:http";
import { runAgentTask, routeNext, finishResult, partialResult } from "../src/agents/firm/kit.ts";

assert.equal(routeNext({ done: false, closing: null }, 0, 3, undefined), "work");
assert.equal(routeNext({ done: false, closing: null }, 3, 3, { toolCalls: [1] }), "close");
assert.equal(routeNext({ done: false, closing: null }, 1, 3, { toolCalls: [] }), "close");
assert.equal(routeNext({ done: true, closing: null }, 1, 3, { toolCalls: [1] }), "stop");
assert.equal(routeNext({ done: false, closing: "step_limit" }, 4, 3, { toolCalls: [] }), "stop");
assert.equal(finishResult({ summary: "x", found: ["a", 2] }, "finish").status, "complete");
assert.equal(finishResult({ summary: "x" }, "closing_step").status, "partial");
assert.match(partialResult({ web_search: 3, rate_place: 2 }, "hi", "step_limit", 8).summary, /step limit \(8 steps\).*3 web_search, 2 rate_place.*hi/);

type Script = (body: any, n: number) => any;
const bodies: any[] = [];
let script: Script = () => ({});
const server = http.createServer((req, res) => { let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => { const body = JSON.parse(b); bodies.push(body);
  const msg = script(body, bodies.length);
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify({ id: "x", object: "chat.completion", choices: [{ index: 0, message: { role: "assistant", ...msg }, finish_reason: msg.tool_calls ? "tool_calls" : "stop" }], usage: { prompt_tokens: 10, completion_tokens: 5 } })); }); });
await new Promise<void>((r) => server.listen(0, r));
const port = (server.address() as any).port;
const call = (name: string, args: any, i = 0) => ({ id: `c${Date.now()}${i}${Math.random()}`, type: "function", function: { name, arguments: JSON.stringify(args) } });

const steps: string[] = []; const updates: any[] = [];
const db: any = {
  select: async () => [], insert: async (_t: string, row: any) => { if (_t === "agent_steps") steps.push(row.tool); return [{ id: "00000000-0000-0000-0000-000000000001" }]; },
  update: async (t: string, _q: string, row: any) => { updates.push({ t, row }); return []; }, delete: async () => [],
  rpc: async (fn: string) => fn === "llm_gate" ? [{ ok: true, wind_down: false, scan_calls: 1, scan_cap: 300 }] : [],
};
const env: any = { STAROUTER_API_KEY: "k", STAROUTER_BASE_URL: `http://127.0.0.1:${port}/v1` };
const stepTools = { run: async (_id: string, fn: () => any) => fn() };
const task = (agent: string, max: number): any => ({ id: "11111111-2222-3333-4444-555555555555", scan_id: "99999999-2222-3333-4444-555555555555", agent, role: "interviewer", goal: "g", context: { subject: { name: "X" } }, round: 9, max_turns: max, created_by: "system" });
const done = () => updates.filter((u) => u.t === "agent_tasks" && u.row.state === "done").pop()?.row;

// 1. Never calls finish on its own: 3 working steps, then the closing step (finish forced) -> structured partial.
script = (body) => body.tool_choice?.function?.name === "finish"
  ? { content: null, tool_calls: [call("finish", { summary: "Asked two questions.", status: "partial", found: ["q1", "q2"], open: ["revenue"] })] }
  : { content: null, tool_calls: [call("read_board", {})] };
let r: any = await runAgentTask(task("interviewer", 3), { db } as any, env, stepTools);
assert.equal(bodies.length, 4, "3 working steps + 1 closing step");
assert.ok(bodies.slice(0, 3).every((b) => b.parallel_tool_calls === true && b.tool_choice === "auto"), "parallel tool calls on, auto choice while working");
assert.deepEqual(bodies[3].tool_choice, { type: "function", function: { name: "finish" } });
assert.deepEqual(bodies[3].tools.map((t: any) => t.function.name), ["finish"]);
assert.match(bodies[3].messages[0].content, /CLOSING STEP: your step budget is used up/);
assert.equal(r.ended_by, "closing_step"); assert.equal(r.turns, 4); assert.equal(r.status, "partial");
assert.deepEqual(done().result.found, ["q1", "q2"]); assert.equal(done().turns, 4);

// 2. Finishes by itself in the same step as other tools: no closing step, complete.
bodies.length = 0; updates.length = 0;
script = (_b, n) => n === 1 ? { content: null, tool_calls: [call("read_board", {}, 1)] } : { content: null, tool_calls: [call("read_board", {}, 2), call("finish", { summary: "All done.", found: ["a"] }, 3)] };
r = await runAgentTask(task("interviewer", 3), { db } as any, env, stepTools);
assert.equal(bodies.length, 2); assert.equal(r.ended_by, "finish"); assert.equal(r.status, "complete"); assert.equal(done().turns, 2);

// 2b. Bare finish with an empty summary: the summary says what was done.
bodies.length = 0; updates.length = 0;
script = () => ({ content: null, tool_calls: [call("read_board", {}, 4), call("finish", { summary: "" }, 5)] });
r = await runAgentTask(task("interviewer", 3), { db } as any, env, stepTools);
assert.match(r.summary, /Did: 1 read_board/);

// 3. Answers in plain text (no tool): routed to the closing step, which finishes.
bodies.length = 0; updates.length = 0;
script = (body) => body.tool_choice?.function?.name === "finish" ? { content: null, tool_calls: [call("finish", { summary: "Wrapped up." })] } : { content: "I think I am done here." };
r = await runAgentTask(task("interviewer", 3), { db } as any, env, stepTools);
assert.equal(bodies.length, 2); assert.match(bodies[1].messages[0].content, /answered without calling a tool/); assert.equal(r.ended_by, "closing_step");

// 4. Refuses even the closing step: structured partial from the step tally, turns still counted.
bodies.length = 0; updates.length = 0;
script = () => ({ content: "no." });
r = await runAgentTask(task("interviewer", 2), { db } as any, env, stepTools);
assert.equal(r.ended_by, "step_limit"); assert.equal(r.status, "partial"); assert.equal(done().turns, 2); assert.match(done().result.summary, /Stopped at the step limit/);
// 5. A call whose arguments are cut off does not fail the task: the tool answers with an error and the agent goes on.
bodies.length = 0; updates.length = 0; steps.length = 0;
script = (_b, n) => n === 1 ? { content: null, tool_calls: [call("read_board", {}, 6), { id: "bad1", type: "function", function: { name: "ask_customer", arguments: '{"question":"Did you launch in' } }] }
  : { content: null, tool_calls: [call("finish", { summary: "Recovered." }, 7)] };
r = await runAgentTask(task("interviewer", 3), { db } as any, env, stepTools);
assert.equal(r.ended_by, "finish"); assert.ok(!steps.includes("ask_customer"), "cut-off call never executed");
assert.ok(JSON.stringify(bodies[1].messages).includes("cut off or malformed"));
server.close();
console.log("kit ok");

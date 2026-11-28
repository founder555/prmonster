import assert from "node:assert/strict";
import { FORM_SCAN_JS, approvalPayload, detectStops, guessKey, planFields, type FormControl, type FormScan, type SubjectData } from "../src/agents/firm/submit-form.ts";
import { liveGate, runExecute, typedValue, runPlan, subjectDataFromBrief, type DeskDeps, type PageLike } from "../src/agents/firm/submission-desk.ts";
import { sha256Hex } from "../src/lib/crypto.ts";

// ---- the in-page reader is valid JavaScript (it runs through page.evaluate as a string)
assert.doesNotThrow(() => new Function(`return ${FORM_SCAN_JS}`), "FORM_SCAN_JS parses");

const ctl = (o: Partial<FormControl>): FormControl => ({ sel: `#${o.name ?? "x"}`, tag: "input", type: "text", name: "", id: "", autocomplete: "", placeholder: "", label: "", required: false, maxlength: null,
  accept: null, multiple: false, options: [], group: null, value: "", visible: true, form: 0, ...o });
const sig = (o: Partial<FormScan["signals"]> = {}): FormScan["signals"] => ({ captcha: [], password_fields: 0, password_confirm: false, payment: [], oauth_buttons: [], login_words: false, price_snippets: [], terms_checks: [], conditions: [], multi_step: false, submit_buttons: ["Submit"], ...o });
const scanOf = (controls: FormControl[], s: Partial<FormScan["signals"]> = {}, url = "https://dir.example/submit"): FormScan => ({ url, title: "Submit", forms: [{ index: 0, action: "", method: "post", submitText: ["Submit"], fields: controls.length }], controls, signals: sig(s), text: "Submit your tool" });

// ---- field keys from the browser's own semantics
assert.equal(guessKey(ctl({ type: "email", label: "Where do we reach you" })), "contact_email");
assert.equal(guessKey(ctl({ autocomplete: "organization", label: "x" })), "company_name");
assert.equal(guessKey(ctl({ label: "Tool name" })), "product_name");
assert.equal(guessKey(ctl({ type: "url", label: "Website" })), "website_url");
assert.equal(guessKey(ctl({ type: "url", label: "LinkedIn profile" })), "linkedin_url");
assert.equal(guessKey(ctl({ type: "file", label: "Logo" })), "logo");
assert.equal(guessKey(ctl({ type: "password", label: "Password" })), null);
assert.equal(guessKey(ctl({ label: "Short description" })), "short_description");

// ---- planning: approved data fills, brief data is a proposal, long text waits for the pitch desk, missing required -> question
const data: SubjectData = { product_name: { value: "Aloya CY", source: "brief", approved: false }, website_url: { value: "https://aloya.cy", source: "scan", approved: false },
  contact_email: { value: "samuel@aloya.cy", source: "approved draft", approved: true }, category: { value: "Travel", source: "brief", approved: false } };
const fields = planFields(scanOf([
  ctl({ name: "name", label: "App name", required: true }),
  ctl({ name: "url", type: "url", label: "Website", required: true }),
  ctl({ name: "email", type: "email", label: "Email", required: true }),
  ctl({ name: "desc", tag: "textarea", type: "textarea", label: "Description", required: true, maxlength: 300 }),
  ctl({ name: "cat", tag: "select", type: "select-one", label: "Category", required: true, options: [{ value: "", text: "Pick" }, { value: "t", text: "Travel" }, { value: "f", text: "Finance" }] }),
  ctl({ name: "founded", label: "Year founded", required: true }),
  ctl({ name: "plan", type: "radio_group", label: "Listing", required: true, options: [{ value: "free", text: "Free listing" }, { value: "feat", text: "Featured $49" }] }),
  ctl({ name: "logo", type: "file", label: "Logo", required: true, accept: "image/*" }),
  ctl({ name: "nl", type: "checkbox", label: "Send me the newsletter" }),
  ctl({ name: "tos", type: "checkbox", label: "I agree to the Terms of Service", required: true }),
  ctl({ name: "news", type: "email", label: "Your email", form: 1 }), // footer newsletter: another form
]), data);
const by = (n: string) => fields.find((f) => f.sel === `#${n}`)!;
assert.equal(by("name").state, "fill"); assert.match(by("name").note ?? "", /proposed/);
assert.equal(by("email").state, "fill"); assert.equal(by("email").note, null, "approved values carry no proposal note");
assert.equal(by("desc").state, "needs_draft"); assert.match(by("desc").note ?? "", /max 300/);
assert.equal(by("cat").value, "t");
assert.equal(by("founded").state, "ask"); assert.match(by("founded").question ?? "", /Year founded/);
assert.equal(by("plan").state, "fill"); assert.equal(by("plan").value, "free", "the free tier, never a paid one");
assert.equal(by("logo").state, "ask"); assert.equal(by("nl").state, "skip"); assert.equal(by("tos").state, "blocked");
assert.equal(fields.find((f) => f.sel === "#news"), undefined, "controls of another form are not the submission form");
const onlyPaid = planFields(scanOf([ctl({ name: "plan", type: "radio_group", label: "Plan", required: true, options: [{ value: "a", text: "Basic $9" }, { value: "b", text: "Pro $29" }] })]), data);
assert.equal(onlyPaid[0].state, "blocked");
const tooLong = planFields(scanOf([ctl({ name: "tl", label: "Tagline", required: true, maxlength: 10 })]), { tagline: { value: "AI multimodal mobility app", source: "brief", approved: false } });
assert.equal(tooLong[0].state, "needs_draft");

// ---- stops
const codes = (s: ReturnType<typeof detectStops>) => s.map((x) => x.code).sort();
assert.deepEqual(codes(detectStops(scanOf([], { captcha: ["recaptcha"] }), {}, 3)), ["captcha"]);
assert.deepEqual(codes(detectStops(scanOf([], { payment: ["stripe"] }), {}, 3)), ["payment"]);
assert.deepEqual(codes(detectStops(scanOf([], { password_fields: 1, login_words: true }, "https://x.example/login?next=/submit"), {}, 2)), ["login"]);
assert.deepEqual(codes(detectStops(scanOf([], { password_fields: 2, password_confirm: true }), {}, 3)), ["account_creation"]);
assert.deepEqual(codes(detectStops(scanOf([], { oauth_buttons: ["Sign in to submit"] }), {}, 0)), ["login"]);
assert.deepEqual(codes(detectStops(scanOf([]), {}, 0)), ["no_form"]);
assert.deepEqual(codes(detectStops(scanOf([], { price_snippets: ["Pay $19.99 · fast-track"] }), { cost_kind: "freemium" }, 3)), ["fee"]);
assert.deepEqual(codes(detectStops(scanOf([]), { cost_kind: "paid", fee_text: "$49" }, 3)), ["fee"]);
assert.deepEqual(codes(detectStops(scanOf([], { terms_checks: ["I own this product and it follows the submission guidelines"] }), {}, 3)), [], "plain listing terms are not a stop");
assert.deepEqual(codes(detectStops(scanOf([], { terms_checks: ["I agree to receive marketing emails from partners"] }), {}, 3)), ["terms"]);
assert.deepEqual(codes(detectStops(scanOf([], { conditions: ["Add our badge and upvote 3 other products."] }), {}, 3)), ["conditions"]);
for (const s of detectStops(scanOf([], { captcha: ["hcaptcha"], payment: ["paypal"] }), {}, 3)) assert.equal(s.approvable, false, "CAPTCHA and payment are the customer's hands");

// ---- subject data from a brief
const brief = { subject: "Aloya CY", firm: { profile: { one_line: "AI transit app for Cyprus.", segments: ["mobile_app"], topics: ["transit", "ai"], regions: ["Cyprus"] } },
  sections: { identity: [{ origin: "owned", url: "https://aloya.cy/about", claim: "Aloya CY is led by Samuel Adu-Berekorang in Nicosia, contact samuel@aloya.cy." }] } };
const sd = subjectDataFromBrief(brief, "https://aloya.cy", { long_description: "Approved text." });
assert.equal(sd.product_name?.value, "Aloya CY"); assert.equal(sd.contact_email?.value, "samuel@aloya.cy"); assert.equal(sd.contact_name?.value, "Samuel Adu-Berekorang");
assert.equal(sd.tagline?.value, "AI transit app for Cyprus."); assert.equal(sd.long_description?.approved, true); assert.equal(sd.country?.value, "Cyprus"); assert.equal(sd.city?.value, "Nicosia");

// ---- mocked browser + db: dry run fills and never presses submit; live only through the gate
type Log = string[];
function mockPage(log: Log, scan: FormScan): PageLike {
  return {
    goto: async (u) => { log.push(`goto ${u}`); return { status: () => 200 }; },
    evaluate: async (js: any) => { const s = String(js); if (s === FORM_SCAN_JS) return scan; if (/\.click\(\)/.test(s)) { log.push("SUBMIT"); return true; } if (/innerText/.test(s)) return "Thanks! Your tool was submitted and is under review."; return null; },
    url: () => scan.url, type: async (sel, t) => { log.push(`type ${sel}=${t}`); }, select: async (sel, v) => { log.push(`select ${sel}=${v}`); return [v]; },
    click: async (sel) => { log.push(`click ${sel}`); }, $: async () => null, screenshot: async () => new Uint8Array([1, 2, 3]), close: async () => {}, waitForNavigation: async () => null,
  };
}
function mockDeps(log: Log, scan: FormScan, sub: any, extra: Record<string, any[]> = {}, env: any = {}): DeskDeps & { tables: Record<string, any[]> } {
  const tables: Record<string, any[]> = { submissions: [sub], submission_proofs: [], destinations: [{ id: "d1", name: "Dir", category: "listing_directory", submit_url: scan.url, official_url: scan.url, verify_status: "verified", cost_kind: "free", fee_text: null, pay_to_play: false }],
    scans: [{ id: "s1", input_normalized: "https://aloya.cy", subject_id: "subj1", owner_user_id: "u1" }], briefs: [{ scan_id: "s1", version: 6, content: brief }], mandates: [], ...extra };
  const pick = (t: string, q: string) => { const m = /(?:^|&)(id|scan_id|subject_id)=eq\.([^&]+)/.exec(q); return (tables[t] ?? []).filter((r) => !m || String(r[m[1]]) === m[2]); };
  return { tables, env, llm: null, meter: async () => {},
    db: { select: async (t, q) => pick(t, q) as any, update: async (t, q, p) => { const r = pick(t, q); r.forEach((x) => Object.assign(x, p)); return r as any; }, insert: async (t, r) => { (tables[t] ??= []).push(r); return [r] as any; } },
    browser: async () => ({ newPage: async () => mockPage(log, scan), close: async () => { log.push("browser closed"); } }),
    store: async (p) => { log.push(`store ${p.split("/").pop()?.split("-")[0]}`); return p; } };
}
const formScan = scanOf([ctl({ name: "name", label: "App name", required: true }), ctl({ name: "url", type: "url", label: "Website", required: true }), ctl({ name: "email", type: "email", label: "Email", required: true })]);
{
  const log: Log = []; const d = mockDeps(log, formScan, { id: "x1", scan_id: "s1", subject_id: "subj1", destination_id: "d1", mode: "dry_run", state: "planning", approved_fields: {} });
  const plan = await runPlan(d, "x1");
  assert.equal(plan.verdict, "ready_for_approval"); assert.equal(plan.can_fill, 3);
  assert.ok(!log.includes("SUBMIT"), "a plan never presses submit"); assert.ok(log.includes("browser closed"));
  assert.equal(d.tables.submissions[0].state, "awaiting_approval");
  assert.deepEqual(d.tables.submission_proofs.map((p) => p.kind), ["plan_screenshot", "dry_run_filled"]);
}
{
  // approved + mandate + live flag + live mode -> submit pressed, proof recorded; without any one of them -> dry run
  const base = { id: "x2", scan_id: "s1", subject_id: "subj1", destination_id: "d1", state: "approved", approved_fields: {}, stops_approved: [] };
  const mandate = { id: "m1", subject_id: "subj1", scopes: ["list_submit"], revoked_at: null, granted_at: "2026-11-27" };
  const planLog: Log = []; const pd = mockDeps(planLog, formScan, { ...base, mode: "live", state: "planning" }); const plan = await runPlan(pd, "x2");
  const hash = await sha256Hex(approvalPayload(plan));
  const ok = { ...base, mode: "live", plan, approved_at: "2026-11-27T01:00:00Z", approved_payload_hash: hash };
  const log1: Log = []; const d1 = mockDeps(log1, formScan, { ...ok }, { mandates: [mandate] }, { SUBMISSIONS_LIVE: "true" });
  const r1 = await runExecute(d1, "x2"); assert.equal(r1.state, "submitted"); assert.ok(log1.includes("SUBMIT"));
  assert.equal(d1.tables.submission_proofs.at(-1).kind, "confirmation"); assert.match(d1.tables.submission_proofs.at(-1).confirmation_text, /under review/);
  for (const [name, sub, extra, env] of [
    ["flag off", { ...ok }, { mandates: [mandate] }, {}],
    ["no mandate", { ...ok }, {}, { SUBMISSIONS_LIVE: "true" }],
    ["revoked mandate", { ...ok }, { mandates: [{ ...mandate, revoked_at: "2026-11-27" }] }, { SUBMISSIONS_LIVE: "true" }],
    ["wrong scope", { ...ok }, { mandates: [{ ...mandate, scopes: ["draft_pitches"] }] }, { SUBMISSIONS_LIVE: "true" }],
    ["not approved", { ...ok, approved_at: null }, { mandates: [mandate] }, { SUBMISSIONS_LIVE: "true" }],
    ["dry-run mode", { ...ok, mode: "dry_run" }, { mandates: [mandate] }, { SUBMISSIONS_LIVE: "true" }],
  ] as const) {
    const log: Log = []; const d = mockDeps(log, formScan, { ...sub }, extra as any, env);
    const r = await runExecute(d, "x2"); assert.equal(r.state, "dry_run_done", name); assert.ok(!log.includes("SUBMIT"), `${name}: submit not pressed`); assert.ok(r.reasons.length > 0);
  }
  // the form changed after approval -> back to the customer
  const changed = scanOf([...formScan.controls, ctl({ name: "tagline", label: "Tagline", required: false })]);
  const ds = mockDeps([], changed, { ...ok, approved_payload_hash: "0".repeat(64) }, { mandates: [mandate] }, { SUBMISSIONS_LIVE: "true" });
  assert.equal((await runExecute(ds, "x2")).state, "needs_input");
}
{
  // gate reasons: hand-off stops can never be approved away; approvable stops need the customer's yes
  const plan: any = { fields: [], stops: [{ code: "captcha", detail: "", approvable: false }, { code: "fee", detail: "", approvable: true }] };
  const sub: any = { id: "g", subject_id: "s", destination_id: "d", mode: "live", state: "approved", plan, approved_at: "x", approved_payload_hash: await sha256Hex(approvalPayload(plan)), stops_approved: ["fee", "captcha"] };
  const why = await liveGate(sub, { id: "m", subject_id: "s", scopes: ["list_submit"], revoked_at: null }, { SUBMISSIONS_LIVE: "true" });
  assert.equal(why.length, 1); assert.match(why[0], /hand-off stop: captcha/);
  const why2 = await liveGate({ ...sub, plan: { ...plan, stops: [plan.stops[1]] }, approved_payload_hash: await sha256Hex(approvalPayload({ ...plan, stops: [plan.stops[1]] })), stops_approved: [] }, { id: "m", subject_id: "s", scopes: ["list_submit"], revoked_at: null }, { SUBMISSIONS_LIVE: "true" });
  assert.deepEqual(why2, ["stop not approved: fee"]);
}
// a newline typed into a one-line input is an Enter press (implicit submit): flattened; textareas keep it
assert.equal(typedValue("text", "line one\nline two\r\n"), "line one line two ");
assert.equal(typedValue("email", "a@b.co\n"), "a@b.co ");
assert.equal(typedValue("textarea", "a\nb"), "a\nb");
console.log("submissions.test: ok");

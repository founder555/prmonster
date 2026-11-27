/**
 * Submission Desk, part 1: read a submission form and decide what we may do with it. Pure code, no I/O.
 *
 * Reading the form uses the browser's own form semantics (HTMLInputElement.labels, the WHATWG autocomplete tokens,
 * aria-label / aria-labelledby, required / aria-required, <select> options, radio groups) inside the page, run by
 * page.evaluate() from @cloudflare/puppeteer in the Worker or puppeteer-core in local tools. Nothing here is a scraper
 * of one site: every rule is about HTML forms in general.
 *
 * Policy (ours, not a library's): a field gets a value only from approved subject data or an approved draft; a
 * required field we lack becomes a question for the customer; fees, payment, account creation, CAPTCHA, terms beyond a
 * plain listing, reciprocal conditions (badges, upvotes, backlinks) and logins are stops that need the customer's yes,
 * and some of them (payment, CAPTCHA, login, account creation) are always handed to the customer: we never do them.
 */

/** One control as the page reports it. */
export interface FormControl {
  sel: string;                  // CSS selector that finds this control again
  tag: string; type: string; name: string; id: string; autocomplete: string; placeholder: string;
  label: string;                // best human label (labels, aria, placeholder, nearby text)
  required: boolean; maxlength: number | null; accept: string | null; multiple: boolean;
  options: { value: string; text: string }[];   // select options or radio/checkbox group choices
  group: string | null;         // radio/checkbox group name
  value: string;                // current value (prefill)
  visible: boolean;
  form: number;                 // index of the form it belongs to (-1 when outside any <form>)
}
export interface FormScan {
  url: string; title: string;
  forms: { index: number; action: string; method: string; submitText: string[]; fields: number }[];
  controls: FormControl[];
  signals: {
    captcha: string[];          // recaptcha | hcaptcha | turnstile | cf_challenge | friendly_captcha | generic
    password_fields: number; password_confirm: boolean;
    payment: string[];          // stripe | paypal | lemonsqueezy | paddle | gumroad | card_fields
    oauth_buttons: string[];    // "Sign in with Google" etc.
    login_words: boolean;       // the page is a sign-in / sign-up wall
    price_snippets: string[];   // text with a currency amount
    terms_checks: string[];     // labels of checkboxes that accept terms/policies
    conditions: string[];       // reciprocal asks: badge, backlink, upvote, share
    multi_step: boolean;        // "step 1 of 3", next buttons without a submit
    submit_buttons: string[];
  };
  text: string;                 // visible text, trimmed, for the fee/terms readers
}

/**
 * Runs inside the page. A plain string so the same code goes to any driver (puppeteer, playwright) without a
 * bundler rewriting it. Returns FormScan.
 */
export const FORM_SCAN_JS = String.raw`(() => {
  const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
  const clean = (t) => String(t || "").replace(/\s+/g, " ").trim();
  const cssEsc = (s) => (window.CSS && CSS.escape) ? CSS.escape(s) : s.replace(/[^a-zA-Z0-9_-]/g, "\\$&");
  const selOf = (el) => {
    if (el.id && document.querySelectorAll("#" + cssEsc(el.id)).length === 1) return "#" + cssEsc(el.id);
    if (el.name) { const q = el.tagName.toLowerCase() + "[name=\"" + el.name.replace(/"/g, "\\\"") + "\"]"; const all = document.querySelectorAll(q);
      if (all.length === 1) return q; if (el.type === "radio" || el.type === "checkbox") return q + "[value=\"" + String(el.value).replace(/"/g, "\\\"") + "\"]"; }
    const parts = []; let n = el;
    while (n && n.nodeType === 1 && n !== document.body) { const p = n.parentElement; if (!p) break;
      const same = Array.from(p.children).filter((c) => c.tagName === n.tagName); parts.unshift(n.tagName.toLowerCase() + (same.length > 1 ? ":nth-of-type(" + (same.indexOf(n) + 1) + ")" : "")); n = p; }
    return "body > " + parts.join(" > ");
  };
  const labelOf = (el) => {
    const bits = [];
    if (el.labels) for (const l of el.labels) bits.push(l.innerText);
    if (el.getAttribute("aria-label")) bits.push(el.getAttribute("aria-label"));
    const lb = el.getAttribute("aria-labelledby"); if (lb) for (const id of lb.split(/\s+/)) { const x = document.getElementById(id); if (x) bits.push(x.innerText); }
    if (!bits.join("").trim()) { // nearby text: previous sibling or the wrapper's first text
      let p = el.parentElement; for (let i = 0; i < 3 && p && !bits.join("").trim(); i++, p = p.parentElement) {
        const t = clean(Array.from(p.childNodes).filter((c) => c !== el && !(c.contains && c.contains(el))).map((c) => c.textContent || "").join(" ")); if (t && t.length < 160) bits.push(t); } }
    return clean(bits.join(" ")).slice(0, 200);
  };
  const forms = Array.from(document.forms);
  const ctrls = Array.from(document.querySelectorAll("input, textarea, select, [contenteditable=true][role=textbox]"))
    .filter((el) => !["hidden", "submit", "button", "reset", "image"].includes((el.type || "").toLowerCase()));
  const seenGroups = new Set(); const controls = [];
  for (const el of ctrls) {
    const type = (el.type || (el.isContentEditable ? "richtext" : el.tagName)).toLowerCase(); const name = el.name || "";
    if ((type === "radio" || type === "checkbox") && name && document.querySelectorAll("input[name=\"" + name.replace(/"/g, "\\\"") + "\"]").length > 1) {
      if (seenGroups.has(name)) continue; seenGroups.add(name);
      const members = Array.from(document.querySelectorAll("input[name=\"" + name.replace(/"/g, "\\\"") + "\"]"));
      const fs = el.closest("fieldset"); const legend = fs && fs.querySelector("legend") ? clean(fs.querySelector("legend").innerText) : "";
      controls.push({ sel: selOf(el).replace(/\[value=.*\]$/, ""), tag: "input", type: type + "_group", name, id: el.id || "", autocomplete: "", placeholder: "",
        label: (legend || labelOf(el.parentElement && el.parentElement.parentElement ? el.parentElement.parentElement : el)).slice(0, 200), required: members.some((m) => m.required || m.getAttribute("aria-required") === "true"),
        maxlength: null, accept: null, multiple: type === "checkbox", options: members.map((m) => ({ value: m.value, text: labelOf(m) })), group: name,
        value: members.filter((m) => m.checked).map((m) => m.value).join(","), visible: members.some(vis), form: forms.indexOf(el.form) });
      continue;
    }
    const label = labelOf(el);
    controls.push({ sel: selOf(el), tag: el.tagName.toLowerCase(), type, name, id: el.id || "", autocomplete: (el.getAttribute("autocomplete") || "").toLowerCase(),
      placeholder: el.getAttribute("placeholder") || "", label, required: !!el.required || el.getAttribute("aria-required") === "true" || /\*\s*$/.test(label),
      maxlength: el.maxLength > 0 ? el.maxLength : null, accept: el.getAttribute("accept"), multiple: !!el.multiple,
      options: el.tagName === "SELECT" ? Array.from(el.options).map((o) => ({ value: o.value, text: clean(o.text) })) : [], group: null,
      value: type === "checkbox" ? (el.checked ? "on" : "") : (el.value || ""), visible: vis(el) || type === "file", form: forms.indexOf(el.form) });
  }
  const html = document.documentElement.outerHTML.slice(0, 600000).toLowerCase();
  const frames = Array.from(document.querySelectorAll("iframe")).map((f) => (f.src || "").toLowerCase());
  const scripts = Array.from(document.querySelectorAll("script[src]")).map((s) => s.src.toLowerCase());
  const any = (re) => frames.some((s) => re.test(s)) || scripts.some((s) => re.test(s));
  const captcha = [];
  if (any(/recaptcha|google\.com\/recaptcha/) || document.querySelector(".g-recaptcha")) captcha.push("recaptcha");
  if (any(/hcaptcha/) || document.querySelector(".h-captcha")) captcha.push("hcaptcha");
  if (any(/challenges\.cloudflare\.com|turnstile/) || document.querySelector(".cf-turnstile")) captcha.push("turnstile");
  if (/cf-chl|just a moment\.\.\.|checking your browser/.test(html.slice(0, 20000))) captcha.push("cf_challenge");
  if (any(/friendlycaptcha/) || document.querySelector(".frc-captcha")) captcha.push("friendly_captcha");
  if (!captcha.length && controls.some((c) => /captcha/i.test(c.name + " " + c.label))) captcha.push("generic");
  const payment = [];
  if (any(/js\.stripe\.com|checkout\.stripe\.com/)) payment.push("stripe");
  if (any(/paypal/)) payment.push("paypal");
  if (any(/lemonsqueezy/)) payment.push("lemonsqueezy");
  if (any(/paddle/)) payment.push("paddle");
  if (any(/gumroad/)) payment.push("gumroad");
  if (controls.some((c) => /^cc-/.test(c.autocomplete) || /card.?number|cvc|cvv/i.test(c.name + " " + c.label))) payment.push("card_fields");
  const body = document.body ? document.body.innerText || "" : "";
  const text = clean(body).slice(0, 12000);
  const lines = body.split(/\n+/).map(clean).filter(Boolean);
  const price = lines.filter((l) => /(?:[$€£¥]\s?\d|\d+(?:[.,]\d{2})?\s?(?:usd|eur|gbp|€|\$)\b|\bper (?:month|year)\b|\/\s?(?:mo|month|yr|year)\b)/i.test(l)).slice(0, 12).map((l) => l.slice(0, 160));
  const btnText = Array.from(document.querySelectorAll("button, input[type=submit], a[role=button], [role=button]")).filter(vis).map((b) => clean(b.innerText || b.value || b.getAttribute("aria-label") || "")).filter(Boolean);
  const oauth = btnText.concat(Array.from(document.querySelectorAll("a")).filter(vis).map((a) => clean(a.innerText))).filter((t) => /(sign|log) ?(in|up)|continue with (google|github|apple|x|twitter|microsoft|email)/i.test(t)).slice(0, 8);
  const pw = controls.filter((c) => c.type === "password");
  const terms = controls.filter((c) => (c.type === "checkbox" || c.type === "checkbox_group") && /terms|policy|privacy|agree|accept|conditions|consent|guidelines|rules/i.test(c.label + " " + c.name)).map((c) => c.label.slice(0, 160));
  const conditions = lines.filter((l) => /(add|place|embed|display) (our|the|a) (badge|banner|backlink|link)|(backlink|link back) (to us|required)|upvote \d+|upvote (other|three|five)|share (on|to) (x|twitter|linkedin)|follow us on|refer \d+ /i.test(l)).slice(0, 6).map((l) => l.slice(0, 160));
  const loginWords = /\/(login|signin|sign-in|signup|sign-up|register|auth)\b/i.test(location.pathname) || (pw.length > 0 && controls.filter((c) => c.visible).length <= 4);
  const multi = /step\s+\d+\s+(of|\/)\s+\d+/i.test(text) || (btnText.some((t) => /^(next|continue)\b/i.test(t)) && !btnText.some((t) => /submit|send|publish|launch|list|add/i.test(t)));
  return { url: location.href, title: document.title,
    forms: forms.map((f, i) => ({ index: i, action: f.action || "", method: (f.method || "get").toLowerCase(),
      submitText: Array.from(f.querySelectorAll("button, input[type=submit]")).map((b) => clean(b.innerText || b.value)).filter(Boolean).slice(0, 4), fields: f.elements.length })),
    controls,
    signals: { captcha, password_fields: pw.length, password_confirm: pw.length > 1, payment, oauth_buttons: oauth, login_words: loginWords,
      price_snippets: price, terms_checks: terms, conditions, multi_step: multi, submit_buttons: btnText.filter((t) => /submit|send|publish|launch|list|add|post|save|apply|continue|next|request/i.test(t)).slice(0, 8) },
    text };
})()`;

/** What we may put in a form. Every value carries where it came from; only approved sources fill, the rest are proposals. */
export type SubjectKey =
  | "product_name" | "website_url" | "contact_email" | "contact_name" | "tagline" | "short_description" | "long_description"
  | "category" | "tags" | "pricing_model" | "country" | "city" | "logo" | "screenshot" | "twitter_url" | "linkedin_url"
  | "github_url" | "app_store_url" | "play_store_url" | "launch_date" | "company_name" | "maker_role" | "video_url";
export interface SubjectValue { value: string; source: string; approved: boolean; file_path?: string }
export type SubjectData = Partial<Record<SubjectKey, SubjectValue>>;

/** Long texts are the pitch desk's job: without an approved draft they wait for it instead of being written here. */
export const DRAFT_KEYS: SubjectKey[] = ["long_description", "short_description", "tagline"];

/** Deterministic field -> key rules. Autocomplete tokens first (WHATWG), then name/label words. Order matters. */
const AUTOCOMPLETE: Record<string, SubjectKey> = { email: "contact_email", name: "contact_name", "given-name": "contact_name", "family-name": "contact_name",
  organization: "company_name", url: "website_url", "country-name": "country", country: "country", "address-level2": "city", "organization-title": "maker_role" };
const RULES: [RegExp, SubjectKey][] = [
  [/\b(e-?mail)\b/i, "contact_email"],
  [/logo|icon|avatar|thumbnail/i, "logo"],
  [/screenshot|image|cover|banner|gallery|photo/i, "screenshot"],
  [/youtube|video|demo ?url|loom/i, "video_url"],
  [/twitter|\bx\.com|\bx handle|\bx \(/i, "twitter_url"],
  [/linkedin/i, "linkedin_url"],
  [/github|repo(sitory)?/i, "github_url"],
  [/app ?store|ios|apple/i, "app_store_url"],
  [/play ?store|android|google play/i, "play_store_url"],
  [/tag ?line|slogan|one[- ]liner|headline|catch ?phrase|subtitle|short pitch/i, "tagline"],
  [/short (desc|description|summary)|summary|excerpt|meta description|in one sentence/i, "short_description"],
  [/description|about|details|what does|tell us|describe|overview|pitch|why should/i, "long_description"],
  [/categor|industry|niche|vertical|type of (tool|app|product)/i, "category"],
  [/\btags?\b|keywords|topics/i, "tags"],
  [/pric(e|ing)|plan|free or paid|cost model|business model/i, "pricing_model"],
  [/launch date|release date|launched/i, "launch_date"],
  [/your role|position|job title/i, "maker_role"],
  [/company|organi[sz]ation|startup name|business name/i, "company_name"],
  [/country/i, "country"], [/\bcity\b|location|based in/i, "city"],
  [/your name|full name|first name|last name|maker name|founder name|contact name|submitter|^name$/i, "contact_name"],
  [/(tool|app|product|project|site|website|startup|agent|listing) ?name|^title$|^name of/i, "product_name"],
  [/url|website|link|domain|homepage|site/i, "website_url"],
];

export function guessKey(c: FormControl): SubjectKey | null {
  const ac = c.autocomplete.split(/\s+/).pop() ?? ""; if (AUTOCOMPLETE[ac]) return AUTOCOMPLETE[ac];
  if (c.type === "email") return "contact_email";
  if (c.type === "url") { const k = ruleKey(c); return k && /_url$/.test(k) ? k : "website_url"; }
  if (c.type === "file") { const k = ruleKey(c); return k === "logo" ? "logo" : "screenshot"; }
  if (/^(cc-|new-password|current-password|one-time-code)/.test(ac) || c.type === "password") return null;
  return ruleKey(c);
}
function ruleKey(c: FormControl): SubjectKey | null {
  const hay = `${c.label} ${c.name.replace(/[_\-[\]]/g, " ")} ${c.id.replace(/[_-]/g, " ")} ${c.placeholder}`.trim();
  for (const [re, k] of RULES) if (re.test(hay)) return k;
  return null;
}

export type StopCode = "fee" | "payment" | "account_creation" | "login" | "captcha" | "terms" | "conditions" | "multi_step" | "no_form";
export interface Stop { code: StopCode; detail: string; approvable: boolean }
/** Stops the customer can approve (we then act); the rest are always the customer's own hands. */
export const HANDOFF_ONLY: StopCode[] = ["payment", "account_creation", "login", "captcha", "no_form"];

/** Plain-listing terms (submission guidelines, "I own this product") are part of a listing; anything else is a stop. */
const PLAIN_TERMS = /(i (own|built|made|am the (owner|maker|founder))|submission guidelines|listing guidelines|accurate|is (mine|ours)|i have the right)/i;
const HARD_TERMS = /(paid|payment|fee|subscription|auto-?renew|license|licen[cs]e|exclusive|indemn|arbitration|marketing (emails|communications)|newsletter|partners|third part|sell|transfer|assign|copyright|royalt)/i;

export function detectStops(scan: FormScan, place: { cost_kind?: string | null; fee_text?: string | null; pay_to_play?: boolean | null }, fieldsRelevant: number): Stop[] {
  const s = scan.signals; const out: Stop[] = [];
  const walled = s.password_fields > 0 || s.login_words || (!fieldsRelevant && s.oauth_buttons.length > 0);
  if (!fieldsRelevant && !walled) out.push({ code: "no_form", detail: "no fillable submission form on this page", approvable: false });
  if (s.captcha.length) out.push({ code: "captcha", detail: `CAPTCHA on the form (${s.captcha.join(", ")}): the customer completes it`, approvable: false });
  if (s.payment.length) out.push({ code: "payment", detail: `payment on the page (${s.payment.join(", ")})`, approvable: false });
  const signup = s.password_confirm || /\/(signup|sign-up|register|join)\b/i.test(scan.url) || s.submit_buttons.some((t) => /sign ?up|register|create (an |your )?account/i.test(t));
  if (s.password_fields && signup) out.push({ code: "account_creation", detail: "the form creates an account (password field)", approvable: false });
  else if (s.password_fields || s.login_words) out.push({ code: "login", detail: s.oauth_buttons.length ? `sign-in first (${s.oauth_buttons.slice(0, 3).join(" / ")})` : "sign-in first", approvable: false });
  else if (s.oauth_buttons.length && !fieldsRelevant) out.push({ code: "login", detail: `sign-in first (${s.oauth_buttons.slice(0, 3).join(" / ")})`, approvable: false });
  const feeText = [...s.price_snippets, place.fee_text ?? ""].filter((t) => /[$€£]\s?\d|\d\s?(usd|eur|gbp)|\/\s?mo|per month|one-?time/i.test(t));
  if (place.pay_to_play || place.cost_kind === "paid") out.push({ code: "fee", detail: `paid place${place.fee_text ? `: ${place.fee_text}` : ""}`, approvable: true });
  else if (feeText.length) out.push({ code: "fee", detail: `prices on the page: ${feeText.slice(0, 3).join(" | ")}. We pick the free option only; any paid tier needs your yes`, approvable: true });
  for (const t of s.terms_checks) if (!PLAIN_TERMS.test(t) || HARD_TERMS.test(t)) { out.push({ code: "terms", detail: `accept: "${t.slice(0, 140)}"`, approvable: true }); break; }
  if (s.conditions.length) out.push({ code: "conditions", detail: `the place asks for something back: ${s.conditions.slice(0, 2).join(" | ")}`, approvable: true });
  if (s.multi_step) out.push({ code: "multi_step", detail: "multi-step form: later steps are read when we reach them", approvable: true });
  return out;
}

export type FieldState = "fill" | "needs_draft" | "ask" | "skip" | "blocked";
export interface PlannedField {
  sel: string; label: string; type: string; required: boolean; key: SubjectKey | null; how: "rule" | "llm" | "none";
  state: FieldState; value: string | null; source: string | null; question: string | null; note: string | null; options?: { value: string; text: string }[];
}

const isFree = (o: { value: string; text: string }) => /\bfree\b|\$0\b|basic|standard/i.test(o.text) && !/[$€£]\s?[1-9]/.test(o.text);

/** Turns a scan + subject data into per-field decisions. `llmKeys` are the LLM's guesses for fields the rules left open. */
export function planFields(scan: FormScan, data: SubjectData, llmKeys: Record<string, { key: SubjectKey | null; question?: string | null }> = {}): PlannedField[] {
  const out: PlannedField[] = [];
  // The submission form is the <form> with the most visible controls; other forms on the page (newsletter, search) are not it.
  const counts = new Map<number, number>(); for (const c of scan.controls) if (c.visible && c.form >= 0) counts.set(c.form, (counts.get(c.form) ?? 0) + 1);
  const main = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? -1;
  for (const c of scan.controls) {
    if (!c.visible && c.type !== "file") continue;
    if (main >= 0 && c.form >= 0 && c.form !== main) continue;
    if (/search/i.test(c.type) || /^(q|s|search)$/i.test(c.name) || /search/i.test(c.label) && !c.required) continue; // site search, newsletter boxes are not the form
    if (/newsletter|subscribe/i.test(c.label) && c.type !== "checkbox") continue;
    const base = { sel: c.sel, label: c.label || c.placeholder || c.name || c.type, type: c.type, required: c.required };
    if (c.type === "password" || /^cc-/.test(c.autocomplete)) { out.push({ ...base, key: null, how: "none", state: "blocked", value: null, source: null, question: null, note: c.type === "password" ? "password: account or sign-in, customer only" : "card field: never filled by us" }); continue; }
    if (/captcha/i.test(c.name + c.label)) { out.push({ ...base, key: null, how: "none", state: "blocked", value: null, source: null, question: null, note: "CAPTCHA: customer only" }); continue; }
    if ((c.type === "checkbox" || c.type === "checkbox_group") && /terms|policy|privacy|agree|accept|consent|guidelines|rules/i.test(c.label + c.name)) {
      out.push({ ...base, key: null, how: "none", state: c.required ? "blocked" : "skip", value: null, source: null, question: null, note: "acceptance: checked only after the customer approves these terms" }); continue; }
    if ((c.type === "checkbox" || c.type === "checkbox_group") && /newsletter|marketing|updates|subscribe/i.test(c.label + c.name)) {
      out.push({ ...base, key: null, how: "none", state: "skip", value: null, source: null, question: null, note: "opt-in left unchecked" }); continue; }
    let key = guessKey(c); let how: PlannedField["how"] = key ? "rule" : "none"; let q: string | null = null;
    const l = llmKeys[c.sel]; if (!key && l) { key = l.key; how = l.key ? "llm" : "none"; q = l.question ?? null; }
    const opts = c.options.length ? c.options : undefined;
    // Choice fields: plan/tier choices always take the free option; never a paid tier.
    if (opts && (key === "pricing_model" || opts.some((o) => /[$€£]\s?\d/.test(o.text)))) {
      const free = opts.find(isFree); const paidish = opts.some((o) => /[$€£]\s?[1-9]/.test(o.text));
      if (paidish) { out.push({ ...base, key, how, state: free ? "fill" : "blocked", value: free?.value ?? null, source: free ? "policy: free tier only" : null, question: null, note: free ? "free tier picked; paid tiers need the customer's yes" : "no free option: fee stop", options: opts }); continue; }
    }
    const v = key ? data[key] : undefined;
    if (key && v && v.value) {
      let value = v.value; let note: string | null = v.approved ? null : "proposed from the brief; the customer approves it with the submission";
      if (opts) { const pick = matchOption(opts, value); if (!pick) { out.push({ ...base, key, how, state: c.required ? "ask" : "skip", value: null, source: null, question: c.required ? `Which "${base.label}" fits ${data.product_name?.value ?? "you"}? Options: ${opts.filter((o) => o.value).slice(0, 8).map((o) => o.text).join(", ")}` : null, note: null, options: opts }); continue; } value = pick.value; }
      if (c.maxlength && value.length > c.maxlength) { out.push({ ...base, key, how, state: DRAFT_KEYS.includes(key) ? "needs_draft" : "ask", value: null, source: v.source, question: `"${base.label}" takes at most ${c.maxlength} characters; ours is ${value.length}.`, note: "too long for this field" }); continue; }
      if (c.type === "file" && !v.file_path) { out.push({ ...base, key, how, state: c.required ? "ask" : "skip", value: null, source: null, question: c.required ? `Upload ${key === "logo" ? "your logo" : "a screenshot"} (${c.accept ?? "image"}) for ${data.product_name?.value ?? "the listing"}.` : null, note: null }); continue; }
      out.push({ ...base, key, how, state: "fill", value, source: v.source, question: null, note, options: opts });
      continue;
    }
    if (key && DRAFT_KEYS.includes(key)) { out.push({ ...base, key, how, state: "needs_draft", value: null, source: "pitch desk", question: null, note: `waits for the approved ${key.replace(/_/g, " ")} from the pitch desk${c.maxlength ? ` (max ${c.maxlength} chars)` : ""}` }); continue; }
    if (c.required) out.push({ ...base, key, how, state: "ask", value: null, source: null, question: q ?? questionFor(base.label, key, c, data), note: null, options: opts });
    else out.push({ ...base, key, how, state: "skip", value: null, source: null, question: null, note: "optional, no approved data" });
  }
  return out;
}

function matchOption(opts: { value: string; text: string }[], want: string) {
  const w = want.toLowerCase().split(/[,;|]/).map((x) => x.trim()).filter(Boolean);
  for (const x of w) { const hit = opts.find((o) => o.value && (o.text.toLowerCase() === x || o.value.toLowerCase() === x)); if (hit) return hit; }
  for (const x of w) { const hit = opts.find((o) => o.value && (o.text.toLowerCase().includes(x) || x.includes(o.text.toLowerCase()) && o.text.length > 2)); if (hit) return hit; }
  return null;
}

function questionFor(label: string, key: SubjectKey | null, c: FormControl, data: SubjectData): string {
  const who = data.product_name?.value ?? "your product";
  if (key === "logo" || key === "screenshot") return `Upload ${key === "logo" ? "your logo" : "a screenshot"} for ${who}.`;
  if (c.options.length) return `Which "${label}" fits ${who}? Options: ${c.options.filter((o) => o.value).slice(0, 8).map((o) => o.text).join(", ")}`;
  return `This place asks for "${label}". What should we enter for ${who}?`;
}

/** Stable hash input of what the customer approves: the place, the URL and every value we would type. */
export function approvalPayload(p: { destination_id: string; form_url: string; fields: PlannedField[] }): string {
  return JSON.stringify({ d: p.destination_id, u: p.form_url, f: p.fields.filter((f) => f.state === "fill").map((f) => [f.sel, f.value]) });
}

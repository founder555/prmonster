// Front Page email layout (2026-12-04): every email uses the v2 images served at /a/, has its own edition and headline,
// one button with an Outlook version, a preheader, alt text on the masthead, and no em or en dashes.
import assert from "node:assert/strict";
import { signInEmail, PAID_LINE } from "../src/lib/mail";
import { readyEmail } from "../src/lib/notify";
import { digestEmail } from "../src/lib/approval-notify";
import { emailAssets } from "../src/pages/email-assets.gen";
import { EMAIL_MASTHEAD, EMAIL_EDITOR, assetUrl } from "../src/lib/email-layout";

const L = "https://x.supabase.co/auth/v1/verify?token=a&redirect_to=https://prmonster.stauniverse.tech/auth/callback";
const items = [{ title: "Pitch to Cyprus Mail: Aloya maps bus stops", kind: "outreach", route_kind: "email", expires_at: null },
  { title: "BetaList <b>", kind: "submission", route_kind: "form", expires_at: null }];
const cases: [string, { subject: string; html: string; text: string }, string, string][] = [
  ["sign-in", signInEmail(L), "Stop press", "Your sign-in link is here"],
  ["paid", signInEmail(L, PAID_LINE), "Extra", "Your payment went through"],
  ["ready", readyEmail(L, "Tally"), "First edition", "Your press brief is ready"],
  ["fresh", readyEmail(L, "Tally", true), "Reprint", "A fresh link to your brief"],
  ["digest", digestEmail({ subjectName: "Aloya CY", items, link: "https://prmonster.stauniverse.tech/app/review" }), "Aloya CY edition", "Two drafts wait for your yes"],
];
for (const n of [EMAIL_MASTHEAD, EMAIL_EDITOR]) assert.ok(emailAssets[n]?.[0] === "image/png", `${n} served at /a/`);
for (const [k, m, edition, head] of cases) {
  assert.ok(m.html.includes(assetUrl(EMAIL_MASTHEAD)) && m.html.includes(assetUrl(EMAIL_EDITOR)), `${k}: v2 images`);
  assert.ok(m.html.includes(`>${edition}</p>`), `${k}: edition`); assert.ok(m.html.includes(`${head}<span style="color:#E8201B">.</span></h1>`), `${k}: headline`);
  assert.ok(m.html.includes('alt="PRmonster."'), `${k}: masthead alt`); assert.ok(m.html.includes("<v:rect"), `${k}: Outlook button`);
  assert.equal((m.html.match(/<a href="[^"]*" target="_blank" class="fa" style="display:inline-block;background:#E8201B/g) ?? []).length, 1, `${k}: one button`);
  assert.ok(m.html.includes("display:none;max-height:0"), `${k}: preheader`); assert.ok(m.html.includes("max-width:600px"), `${k}: 600px`);
  assert.ok(!/[\u2013\u2014]/.test(m.subject + m.html + m.text), `${k}: no em or en dashes`);
}
assert.ok(!cases[4][1].html.includes("<b>") && cases[4][1].html.includes("BetaList &lt;b&gt;"), "digest titles escaped");
assert.ok(cases[4][1].html.includes(">Pitch to Cyprus Mail</p>") && cases[4][1].html.includes(">Submission</p>"), "digest kickers");
assert.ok(cases[1][1].html.includes(PAID_LINE));
console.log("email-layout.test: ok");

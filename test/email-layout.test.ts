// Front Page email layout (2026-12-04): every email uses the v2 images served at /a/, has its own edition and headline,
// one button with an Outlook version, a preheader, alt text on the masthead, and no em or en dashes.
import assert from "node:assert/strict";
import { signInEmail, PAID_LINE } from "../src/lib/mail";
import { readyEmail } from "../src/lib/notify";
import { digestEmail, labelItems, rawStory } from "../src/lib/approval-notify";
import { emailAssets } from "../src/pages/email-assets.gen";
import { EMAIL_MASTHEAD, EMAIL_EDITOR, assetUrl } from "../src/lib/email-layout";

const L = "https://x.supabase.co/auth/v1/verify?token=a&redirect_to=https://prmonster.stauniverse.tech/auth/callback";
// 2026-12-05 (vision fix 1): cards carry their label in summary; an old card without one is named by its kind, never "Pitch".
const items = [{ title: "Crunchbase", summary: "Listing \u00b7 Crunchbase", kind: "outreach", route_kind: "listing", expires_at: null },
  { title: "BetaList <b>", kind: "submission", route_kind: "form", expires_at: null }];
const cases: [string, { subject: string; html: string; text: string }, string, string][] = [
  ["sign-in", signInEmail(L), "Stop press", "Your sign-in link is here"],
  ["paid", signInEmail(L, PAID_LINE), "Extra", "Your payment went through"],
  ["ready", readyEmail(L, "Tally"), "First edition", "Your press brief is ready"],
  ["fresh", readyEmail(L, "Tally", true), "Reprint", "A fresh link to your brief"],
  ["digest", digestEmail({ subjectName: "Aloya CY", items, link: "https://prmonster.stauniverse.tech/app/review" }), "Aloya CY edition", "Two items are ready for your approval"],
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
assert.ok(cases[4][1].html.includes(">Listing</p>") && cases[4][1].html.includes(">Crunchbase</p>"), "digest kicker from the card label");
assert.ok(!/>(Pitch|Submission)<\/p>/.test(cases[4][1].html), "no Pitch or Submission kicker");
assert.equal(cases[4][1].subject, "Two items are ready for your approval"); assert.ok(cases[4][1].html.includes(">Open Review</a>"), "button Open Review");
assert.ok(cases[4][1].html.includes("while something waits for you"), "footer"); assert.ok(cases[4][1].text.includes("Listing \u00b7 Crunchbase\nListing \u00b7 BetaList <b>"), "text rows are labels");
// labels for each type, and old cards labelled from their outreach rows
assert.deepEqual(rawStory({ title: "EIT", summary: "Application \u00b7 EIT", kind: "outreach", route_kind: "other", expires_at: null }), { kicker: "Application", head: "EIT", label: "Application \u00b7 EIT" });
{ const db = { select: async () => [{ id: "o1", place: { channel_type: "podcast" }, place_type: "podcast_guest" }, { id: "o2", place: {}, place_type: "journalist_email" }] };
  const l = await labelItems(db, [{ title: "Show X", kind: "outreach", ref_id: "o1", route_kind: "other", expires_at: null }, { title: "Daily Y", kind: "outreach", ref_id: "o2", route_kind: "journalist", expires_at: null },
    { title: "Dir Z", kind: "submission", ref_id: "s1", route_kind: "listing", expires_at: null }]);
  assert.deepEqual(l.map((i) => i.label), ["Podcast \u00b7 Show X", "Journalist email \u00b7 Daily Y", "Listing \u00b7 Dir Z"]); }
assert.ok(cases[1][1].html.includes(PAID_LINE));
// Digest counts (ship check 2026-12-04): 1 is singular with no "And N more", 3 lists all three, 7 shows 5 then "And 2 more".
const mk = (n: number) => Array.from({ length: n }, (_, i) => ({ title: `Place ${i + 1}`, summary: `Listing \u00b7 Place ${i + 1}`, kind: "outreach", route_kind: "listing", expires_at: null }));
const dg = (n: number) => digestEmail({ subjectName: "Aloya CY", items: mk(n), link: "https://prmonster.stauniverse.tech/app/review" });
const storyCount = (h: string) => (h.match(/border-top:1px solid #D9D5CE"><p/g) ?? []).length;
{ const m = dg(1); assert.ok(m.html.includes("One item is ready for your approval<span"), "1: singular headline"); assert.ok(m.html.includes("prepared it for"), "1: lede it");
  assert.equal(storyCount(m.html), 1, "1: one story"); assert.ok(!/And \d+ more/.test(m.html), "1: no more line"); assert.equal(m.subject, "One item is ready for your approval"); }
{ const m = dg(3); assert.ok(m.html.includes("Three items are ready for your approval<span"), "3: headline"); assert.ok(m.html.includes("prepared them for"), "3: lede them");
  assert.equal(m.subject, "Three items are ready for your approval");
  assert.equal(storyCount(m.html), 3, "3: three stories"); assert.ok(!/And \d+ more/.test(m.html), "3: no more line"); }
{ const m = dg(7); assert.ok(m.html.includes("Seven items are ready for your approval<span"), "7: headline"); assert.equal(storyCount(m.html), 5, "7: five stories");
  assert.ok(m.html.includes("And 2 more on your Review page."), "7: and 2 more"); assert.ok(!m.html.includes("Place 6"), "7: sixth not listed"); }
console.log("email-layout.test: ok");

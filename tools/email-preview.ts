/**
 * Renders every PRmonster email (Front Page layout) with sample data into lab/email/preview/<id>.html, plus the Novu
 * `approval-needed` body (Liquid) into lab/email/novu-approval-needed.html (the input for tools/novu-update-approval-body.sh).
 * Run: npx tsx tools/email-preview.ts [--cid]
 * --cid writes the images as cid:<file> (for test sends before the PNGs are deployed at /a/).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { signInEmail, PAID_LINE } from "../src/lib/mail";
import { readyEmail } from "../src/lib/notify";
import { digestEmail, DIGEST_SHOWN } from "../src/lib/approval-notify";
import { renderEmail, storyRow, assetUrl, EMAIL_MASTHEAD, EMAIL_EDITOR } from "../src/lib/email-layout";

const cid = process.argv.includes("--cid");
const fix = (h: string) => cid ? h.replaceAll(assetUrl(EMAIL_MASTHEAD), `cid:${EMAIL_MASTHEAD}`).replaceAll(assetUrl(EMAIL_EDITOR), `cid:${EMAIL_EDITOR}`) : h;
const NOW = new Date("2026-12-04T09:00:00+02:00"); // previews are dated like the round 2 concepts
const LINK = "https://prmonster.stauniverse.tech/auth/callback?preview=1";
export const SAMPLE_ITEMS = [
  { title: "Pitch to Cyprus Mail: Aloya maps Nicosia bus stops", kind: "outreach", route_kind: "email", expires_at: null },
  { title: "Pitch to In-Cyprus: A rider app built in Nicosia", kind: "outreach", route_kind: "email", expires_at: null },
  { title: "Listing on BetaList: Aloya CY rider app", kind: "submission", route_kind: "form", expires_at: null },
];

/** Novu body: same layout, Liquid placeholders. Subject stays as it is in Novu. Dateline is payload.dateline (the app sends the
 * day in the owner's zone; Novu's preview blanks {{ 'now' | date }}). Liquid string literals use single quotes: Novu's
 * renderer blanked the whole body on double-quoted literals (ship check 2026-12-04). */
export function novuApprovalBody() {
  const N = "payload.items.size";
  const word = `{% case ${N} %}{% when 1 %}One{% when 2 %}Two{% when 3 %}Three{% when 4 %}Four{% when 5 %}Five{% when 6 %}Six{% when 7 %}Seven{% when 8 %}Eight{% when 9 %}Nine{% when 10 %}Ten{% else %}{{ ${N} }}{% endcase %}`;
  const K = `{% if parts.size > 1 %}{{ parts.first | escape }}{% elsif item.kind == 'submission' %}Submission{% else %}Pitch{% endif %}`;
  const H = `{% if parts.size > 1 %}{{ t | remove_first: parts.first | remove_first: ': ' | escape }}{% else %}{{ t | escape }}{% endif %}`;
  const rowT = storyRow({ kicker: "@@K@@", head: "@@H@@" }).replace("@@K@@", K).replace("@@H@@", H);
  const stories = `{% for item in payload.items limit:${DIGEST_SHOWN} %}{% assign t = item.title | default: '' | strip %}{% if t != '' %}{% assign parts = t | split: ': ' %}${rowT}{% endif %}{% endfor %}`;
  return renderEmail({
    title: "Drafts wait for your approval",
    preheader: `{% assign f = payload.items.first.title | default: '' | strip %}{% if f != '' %}{{ f | escape }}{% if ${N} > 1 %} and {{ ${N} | minus: 1 }} more{% endif %}. {% endif %}Nothing goes out without your approval.`,
    date: `{{ payload.dateline | escape }}`, edition: "{{ payload.subjectName | escape }} edition",
    headline: `${word} {% if ${N} == 1 %}draft waits{% else %}drafts wait{% endif %} for your yes`,
    lede: `Your PR team drafted {% if ${N} == 1 %}it{% else %}them{% endif %} for {{ payload.subjectName | escape }}. Nothing goes out without your approval.`,
    cta: { label: "Review drafts", href: "{{ payload.link }}", width: 168 },
    storiesHtml: stories,
    more: `{% if ${N} > ${DIGEST_SHOWN} %}And {{ ${N} | minus: ${DIGEST_SHOWN} }} more on your Review page.{% endif %}`,
    footer: "You get this once a day while drafts wait for you.",
  });
}

const digest = { subjectName: "Aloya CY", items: SAMPLE_ITEMS, link: "https://prmonster.stauniverse.tech/app/review" };
const all: Record<string, { subject: string; html: string; text: string; source: string }> = {
  "sign-in": { ...signInEmail(LINK, undefined, NOW), source: "src/lib/mail.ts signInEmail (src/lib/auth.ts magic link)" },
  "sign-in-paid": { ...signInEmail(LINK, PAID_LINE, NOW), source: "src/lib/mail.ts signInEmail + PAID_LINE (src/routes/paid.ts)" },
  "brief-ready": { ...readyEmail(LINK, "Aloya CY", false, NOW), source: "src/lib/notify.ts readyEmail" },
  "brief-fresh-link": { ...readyEmail(LINK, "Aloya CY", true, NOW), source: "src/lib/notify.ts readyEmail(fresh)" },
  "approval-digest-resend": { ...digestEmail(digest, NOW), source: "src/lib/approval-notify.ts digestEmail (Resend fallback)" },
};

const nv = novuApprovalBody();
writeFileSync("lab/email/preview/sample-items.json", JSON.stringify(SAMPLE_ITEMS, null, 1));
mkdirSync("lab/email/preview", { recursive: true });
writeFileSync("lab/email/novu-approval-needed.html", nv);
// Novu preview: the Liquid filled by liquidjs (the engine Novu uses) when it is installed, see tools/novu-liquid-check.mjs.
for (const [k, v] of Object.entries(all)) {
  if (/[\u2013\u2014]/.test(v.subject + v.html + v.text)) throw new Error(`${k}: em or en dash`);
  writeFileSync(`lab/email/preview/${k}.html`, fix(v.html));
}
if (/[\u2013\u2014]/.test(nv)) throw new Error("novu: em or en dash");
writeFileSync("lab/email/preview/index.json", JSON.stringify(Object.fromEntries(Object.entries(all).map(([k, v]) => [k, { subject: v.subject, source: v.source, text: v.text }])), null, 1));
console.log(Object.keys(all).join(", "), "+ novu-approval-needed.html");

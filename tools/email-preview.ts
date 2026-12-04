/**
 * Renders every PRmonster email with sample data into lab/email/preview/<id>.html, plus the Novu `approval-needed` body
 * (Liquid) into lab/email/novu-approval-needed.html. Run: npx tsx tools/email-preview.ts [--cid]
 * --cid writes the images as cid:logo / cid:monster (for test sends before the PNGs are deployed at /a/).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { signInEmail, PAID_LINE } from "../src/lib/mail";
import { readyEmail } from "../src/lib/notify";
import { digestEmail } from "../src/lib/approval-notify";
import { renderEmail } from "../src/lib/email-layout";

const cid = process.argv.includes("--cid");
const fix = (h: string) => cid ? h.replaceAll("https://prmonster.stauniverse.tech/a/email-logo-v1.png", "cid:logo").replaceAll("https://prmonster.stauniverse.tech/a/email-monster-v1.png", "cid:monster") : h;
const LINK = "https://prmonster.stauniverse.tech/auth/callback?preview=1";
const items = [
  { title: "Sample draft: pitch to a local news desk", kind: "pitch", route_kind: "email", expires_at: null },
  { title: "Sample draft: startup directory listing", kind: "submission", route_kind: "form", expires_at: null },
];

/** Novu body: same layout, Liquid placeholders, the item row repeated by a for loop. Subject stays as it is in Novu. */
export function novuApprovalBody() {
  const ITEM = "{{ item.title | escape }}";
  let h = renderEmail({
    title: "{{ payload.items | size }} {% if payload.items.size == 1 %}item is{% else %}items are{% endif %} waiting for your approval.",
    preheader: "Nothing goes out without your approval.",
    paragraphs: ["Your PR team prepared these for you to check."],
    list: [ITEM],
    cta: { label: "Review drafts", href: "{{ payload.link }}" },
    note: "{{ payload.subjectName | escape }}. Nothing goes out without your approval.",
    footer: "You get this once a day while drafts wait for you.",
  });
  const i = h.indexOf(ITEM); const a = h.lastIndexOf("<tr>", i); const b = h.indexOf("</tr>", i) + 5;
  const row = h.slice(a, b);
  const more = row.replace(ITEM, "+{{ payload.items.size | minus: 8 }} more");
  h = h.slice(0, a) + `{% for item in payload.items limit:8 %}${row}{% endfor %}{% if payload.items.size > 8 %}${more}{% endif %}` + h.slice(b);
  return h;
}

const all: Record<string, { subject: string; html: string; text: string; source: string }> = {
  "sign-in": { ...signInEmail(LINK), source: "src/lib/mail.ts signInEmail (src/lib/auth.ts magic link)" },
  "sign-in-paid": { ...signInEmail(LINK, PAID_LINE), source: "src/lib/mail.ts signInEmail + PAID_LINE (src/routes/paid.ts)" },
  "brief-ready": { ...readyEmail(LINK, "Aloya CY"), source: "src/lib/notify.ts readyEmail" },
  "brief-fresh-link": { ...readyEmail(LINK, "Aloya CY", true), source: "src/lib/notify.ts readyEmail(fresh)" },
  "approval-digest-resend": { ...digestEmail({ subjectName: "Aloya CY", items, link: "https://prmonster.stauniverse.tech/app/review" }), source: "src/lib/approval-notify.ts digestEmail (Resend fallback)" },
};
// Novu preview: Liquid filled with the same sample data.
const nv = novuApprovalBody();
const filled = nv.replace(/\{% for item in payload.items limit:8 %\}([\s\S]*?)\{% endfor %\}\{% if payload.items.size > 8 %\}[\s\S]*?\{% endif %\}/, (_m, row) => items.map((x) => row.replace("{{ item.title | escape }}", x.title)).join(""))
  .replaceAll("{{ payload.items | size }} {% if payload.items.size == 1 %}item is{% else %}items are{% endif %}", "2 items are")
  .replaceAll("{{ payload.link }}", "https://prmonster.stauniverse.tech/app/review").replace("{{ payload.subjectName | escape }}", "Aloya CY");
all["approval-needed-novu"] = { subject: "2 items waiting for your approval", html: filled, text: "", source: "Novu workflow approval-needed, step approval-email (lab/email/novu-approval-needed.html)" };

mkdirSync("lab/email/preview", { recursive: true });
writeFileSync("lab/email/novu-approval-needed.html", nv);
for (const [k, v] of Object.entries(all)) {
  if (/[\u2013\u2014]/.test(v.subject + v.html + v.text)) throw new Error(`${k}: em or en dash`);
  writeFileSync(`lab/email/preview/${k}.html`, fix(v.html));
}
writeFileSync("lab/email/preview/index.json", JSON.stringify(Object.fromEntries(Object.entries(all).map(([k, v]) => [k, { subject: v.subject, source: v.source, text: v.text }])), null, 1));
console.log(Object.keys(all).join(", "));

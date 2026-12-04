/**
 * PRmonster email concepts, round 2 (lab only, nothing here is wired into src/). Sam 2026-12-04 on round 1: "Looks too basic.
 * Please redesign better concept." Three concepts, each built on one idea that only a PR product could own:
 *   A  The Front Page   every email is the day's edition of a paper about the customer; each draft is a story.
 *   B  The Release      every email is a press release from your PR team; the embargo line is the approval rule.
 *   C  The Desk Note    every email is a memo on agency letterhead, with the team's photo clipped to it.
 * Real email: tables, inline CSS, 600px, light only, VML button for Outlook, every image has alt text and is flattened on the
 * colour it sits on. Images are written as cid:<name>; previews swap them for data URIs, sends attach them inline.
 * Run: node --experimental-strip-types lab/email/concepts/concepts.ts   (writes lab/email/concepts/out/*.html)
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const esc = (s: string) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" } as Record<string, string>)[c]);

const RED = "#E8201B", INK = "#111111", GREY = "#5C5B58", CREAM = "#F5F3EF", WHITE = "#FFFFFF", LINE = "#E5E2DC";
const SERIF = "Newsreader,Georgia,'Times New Roman',serif";
const SANS = "'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
const MONO = "'IBM Plex Mono',Menlo,Consolas,'Courier New',monospace";
const FONTS = "https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@500;600&amp;family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,600;1,6..72,400&amp;family=Plus+Jakarta+Sans:wght@400;600&amp;display=swap";
const STOP = `<span style="color:${RED}">.</span>`; // the brand's red full stop

export interface Item { title: string; kind: string }
export interface Digest { subjectName: string; date: string; items: Item[]; link: string }
export interface SignIn { date: string; link: string; line: string; expiry: string }

const NUM = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
const word = (n: number) => NUM[n] ?? String(n);
/** "Pitch to Cyprus Mail: Aloya maps Nicosia bus stops" -> kicker + headline. No colon: the kind is the kicker. */
export function split(i: Item) {
  const k = i.title.indexOf(": ");
  return k > 0 ? { kicker: i.title.slice(0, k), head: i.title.slice(k + 2) } : { kicker: i.kind === "submission" ? "Listing" : "Pitch", head: i.title };
}

/** Shared shell: head, light-only, fonts with safe fallbacks, Outlook font override, preheader, full-bleed background. */
function shell(o: { title: string; pre: string; bg: string; css: string; body: string }) {
  return `<!doctype html>
<html lang="en" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><meta name="x-apple-disable-message-reformatting"><meta name="format-detection" content="telephone=no,address=no,email=no,date=no">
<title>${o.title}</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><style>.fs{font-family:Georgia,serif !important}.fa{font-family:Arial,sans-serif !important}.fm{font-family:'Courier New',monospace !important}</style><![endif]-->
<!--[if !mso]><!--><link href="${FONTS}" rel="stylesheet"><!--<![endif]-->
<style>:root{color-scheme:light only;supported-color-schemes:light only}body{margin:0;padding:0;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}table{border-collapse:collapse;mso-table-lspace:0;mso-table-rspace:0}img{-ms-interpolation-mode:bicubic;border:0;outline:none;text-decoration:none}a{text-decoration:none}
u+.body a,#MessageViewBody a{color:inherit;text-decoration:none;font-size:inherit;font-family:inherit;font-weight:inherit;line-height:inherit}
@media only screen and (max-width:620px){.px{padding-left:24px !important;padding-right:24px !important}.full{width:100% !important;max-width:100% !important;height:auto !important}.stack{display:block !important;width:100% !important;max-width:100% !important}.mhide{display:none !important}${o.css}}</style>
</head>
<body class="body" style="margin:0;padding:0;background:${o.bg}" bgcolor="${o.bg}">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:${o.bg}">${o.pre}${"&#8199;&#65279;&#847; ".repeat(40)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${o.bg}" style="background:${o.bg}"><tr><td align="center" style="padding:0">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">
${o.body}
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body></html>`;
}

/** Bulletproof button: VML in Outlook, a padded link everywhere else. Width is the Outlook width only. */
function button(o: { label: string; href: string; w: number; radius: number; font: string; cls: string; size?: number; track?: string; upper?: boolean }) {
  const size = o.size ?? 16, h = 52;
  const arc = Math.round((o.radius / (h / 2)) * 50);
  const lbl = o.upper ? o.label.toUpperCase() : o.label;
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td>
<!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${o.href}" style="height:${h}px;v-text-anchor:middle;width:${o.w}px" arcsize="${arc}%" stroke="f" fillcolor="${RED}"><w:anchorlock/><center style="color:#FFFFFF;font-family:Arial,sans-serif;font-size:${size}px;font-weight:bold">${lbl}</center></v:roundrect><![endif]-->
<!--[if !mso]><!--><a href="${o.href}" target="_blank" class="${o.cls}" style="display:inline-block;background:${RED};color:#FFFFFF;font-family:${o.font};font-size:${size}px;line-height:20px;font-weight:600;letter-spacing:${o.track ?? "0"};text-decoration:none;padding:16px 32px;border-radius:${o.radius}px;mso-hide:all">${lbl}</a><!--<![endif]-->
</td></tr></table>`;
}
const rule = (h: number, c = INK) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td height="${h}" style="height:${h}px;line-height:${h}px;font-size:0;background:${c}" bgcolor="${c}">&nbsp;</td></tr></table>`;
const gap = (h: number) => `<tr><td height="${h}" style="height:${h}px;line-height:${h}px;font-size:0">&nbsp;</td></tr>`;
const row = (inner: string, pad = "0 40px", extra = "") => `<tr><td class="px" style="padding:${pad};${extra}">${inner}</td></tr>`;
const p = (html: string, s: string, cls = "fa") => `<p class="${cls}" style="margin:0;${s}">${html}</p>`;

/* ------------------------------------------------------------------ A. The Front Page */
const A_CSS = ".a-h1{font-size:34px !important;line-height:38px !important}.a-lead{font-size:26px !important;line-height:30px !important}.a-col{display:block !important;width:100% !important;max-width:100% !important}.a-c2{border-left:0 !important;padding-left:0 !important;border-top:1px solid #111111 !important;padding-top:24px !important;margin-top:24px !important}.a-c1{padding-right:0 !important}";
const aMeta = `font-family:${SANS};font-size:13px;line-height:16px;font-weight:600;letter-spacing:1px;text-transform:uppercase;color:${INK}`;
function aHead(date: string, ear: string) {
  return `${gap(32)}${row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td class="fa" align="left" style="${aMeta}">${date}</td><td class="fa" align="right" style="${aMeta};color:${RED}">${ear}</td></tr></table>`)}
${gap(16)}${row(rule(3))}${gap(24)}
${row(`<a href="https://prmonster.stauniverse.tech" target="_blank"><img class="full" src="cid:a-logo.png" width="440" height="73" alt="PRmonster." style="display:block;margin:0 auto;width:440px;max-width:100%;height:auto;font-family:Georgia,serif;font-size:40px;line-height:48px;font-weight:700;color:${INK};text-align:center"></a>`, "0 40px", "text-align:center")}
${gap(24)}${row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td height="1" style="height:1px;line-height:1px;font-size:0;background:${INK}" bgcolor="${INK}">&nbsp;</td></tr><tr><td height="3" style="height:3px;line-height:3px;font-size:0">&nbsp;</td></tr><tr><td height="3" style="height:3px;line-height:3px;font-size:0;background:${INK}" bgcolor="${INK}">&nbsp;</td></tr></table>`)}`;
}
const dateA = (d: string) => { const i = d.indexOf(" "); return `<span class="mhide">${esc(d.slice(0, i))} </span>${esc(d.slice(i + 1))}`; };
const aKicker = (t: string) => p(esc(t), `${aMeta};color:${RED}`);
function aEditor(foot: string) {
  return `${gap(48)}${row(rule(3))}${gap(24)}
${row(`<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td width="56" valign="middle"><img src="cid:a-monster.png" width="56" height="56" alt="The PRmonster monster" style="display:block;width:56px;height:56px;color:${INK};font-family:Georgia,serif;font-size:13px"></td>
<td valign="middle" style="padding-left:16px">${p("From the editor&#8217;s desk", `font-family:${SERIF};font-size:20px;line-height:24px;font-weight:600;color:${INK}`, "fs")}${p("Your PR team at PRmonster", `font-family:${SANS};font-size:13px;line-height:20px;color:${GREY};padding-top:4px`)}</td>
</tr></table>`)}
${gap(24)}${row(rule(1))}${gap(16)}
${row(p(foot, `font-family:${SANS};font-size:13px;line-height:20px;color:${GREY}`))}${gap(48)}`;
}
export function aDigest(d: Digest) {
  const n = d.items.length, shown = d.items.slice(0, 7).map(split), more = n - shown.length;
  const lead = shown[0], rest = shown.slice(1);
  const story = (s: { kicker: string; head: string }) => `${aKicker(s.kicker)}${p(esc(s.head), `font-family:${SERIF};font-size:20px;line-height:26px;font-weight:600;color:${INK};padding-top:8px`, "fs")}`;
  let pairs = "";
  for (let i = 0; i < rest.length; i += 2) {
    const L = rest[i], R = rest[i + 1];
    pairs += `${gap(i ? 24 : 0)}${row(R ? `<!--[if mso]><table role="presentation" width="520" cellpadding="0" cellspacing="0" border="0"><tr><td width="260" valign="top"><![endif]--><div class="a-col" style="display:inline-block;width:100%;max-width:260px;vertical-align:top"><div class="a-c1" style="padding-right:16px">${story(L)}</div></div><!--[if mso]></td><td width="260" valign="top"><![endif]--><div class="a-col" style="display:inline-block;width:100%;max-width:260px;vertical-align:top"><div class="a-c2" style="border-left:1px solid ${INK};padding-left:16px">${story(R)}</div></div><!--[if mso]></td></tr></table><![endif]-->` : story(L), "0 40px", "font-size:0")}`;
  }
  const body = `${aHead(dateA(d.date), `${esc(d.subjectName)} edition`)}
${gap(32)}${row(p(`${word(n)} ${n === 1 ? "story waits" : "stories wait"}<br>for your yes${STOP}`, `font-family:${SERIF};font-size:44px;line-height:48px;font-weight:600;letter-spacing:-0.5px;color:${INK}`, "fs a-h1"))}
${gap(16)}${row(p(`Your PR team drafted ${n === 1 ? "it" : "them"} for ${esc(d.subjectName)}. Nothing goes out without your approval.`, `font-family:${SERIF};font-size:20px;line-height:28px;font-style:italic;color:${INK}`, "fs"))}
${gap(32)}${row(rule(1))}${gap(24)}
${row(`${aKicker(lead.kicker)}${p(esc(lead.head), `font-family:${SERIF};font-size:32px;line-height:36px;font-weight:600;letter-spacing:-0.3px;color:${INK};padding-top:8px`, "fs a-lead")}`)}
${rest.length ? `${gap(24)}${row(rule(1))}${gap(24)}${pairs}` : ""}
${more > 0 ? `${gap(24)}${row(p(`And ${word(more).toLowerCase()} more on your Review page.`, `font-family:${SANS};font-size:13px;line-height:20px;color:${GREY}`))}` : ""}
${gap(32)}${row(rule(1))}${gap(32)}
${row(button({ label: "Review the drafts", href: esc(d.link), w: 220, radius: 0, font: SANS, cls: "fa" }))}
${aEditor(`Made for ${esc(d.subjectName)} by PRmonster, a StaUniverse product. Sent once a day while drafts wait.`)}`;
  return { subject: `${n} ${n === 1 ? "item" : "items"} waiting for your approval`, html: shell({ title: "Drafts wait for your approval", pre: "Nothing goes out without your approval.", bg: CREAM, css: A_CSS, body }) };
}
export function aSignIn(s: SignIn) {
  const body = `${aHead(dateA(s.date), "Stop press")}
${gap(32)}${row(p(`Your sign-in link<br>is ready${STOP}`, `font-family:${SERIF};font-size:44px;line-height:48px;font-weight:600;letter-spacing:-0.5px;color:${INK}`, "fs a-h1"))}
${gap(16)}${row(p(esc(s.line), `font-family:${SERIF};font-size:20px;line-height:28px;font-style:italic;color:${INK}`, "fs"))}
${gap(32)}${row(button({ label: "Sign in", href: esc(s.link), w: 160, radius: 0, font: SANS, cls: "fa" }))}
${gap(16)}${row(p(esc(s.expiry), `font-family:${SANS};font-size:13px;line-height:20px;color:${GREY}`))}
${gap(32)}${row(rule(1))}${gap(16)}
${row(`${p("Or paste this link", `${aMeta}`)}${p(`<a href="${esc(s.link)}" target="_blank" style="color:${INK};text-decoration:underline;word-break:break-all">${esc(s.link)}</a>`, `font-family:${SANS};font-size:13px;line-height:20px;color:${INK};padding-top:8px;word-break:break-all`)}`)}
${gap(16)}${row(rule(1))}${gap(16)}
${row(p("If you didn&#8217;t ask for this, ignore it. Nobody can sign in without this link.", `font-family:${SANS};font-size:13px;line-height:20px;color:${GREY}`))}
${aEditor("PRmonster, a StaUniverse product. You got this because a sign-in to PRmonster was requested with this address.")}`;
  return { subject: "Your PRmonster sign-in link", html: shell({ title: "Your sign-in link", pre: "It works once and expires in 15 minutes.", bg: CREAM, css: A_CSS, body }) };
}

/* ------------------------------------------------------------------ B. The Release */
const B_CSS = ".b-h1{font-size:32px !important;line-height:38px !important}.b-r{display:block !important;width:100% !important;text-align:left !important;padding-top:8px !important;padding-left:0 !important}.b-rh{padding-top:16px !important}.b-sealimg{width:104px !important;height:104px !important}.b-sealtd{width:104px !important}";
const bMono = (c = INK) => `font-family:${MONO};font-size:13px;line-height:20px;font-weight:600;letter-spacing:1px;text-transform:uppercase;color:${c}`;
function bHead(line: string, date: string) {
  return `${gap(40)}${row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td class="stack" valign="bottom" align="left"><a href="https://prmonster.stauniverse.tech" target="_blank"><img src="cid:b-logo.png" width="200" height="33" alt="PRmonster." style="display:block;width:200px;height:33px;font-family:Georgia,serif;font-size:24px;line-height:33px;font-weight:700;color:${INK}"></a></td>
<td class="stack b-r b-rh fm" valign="bottom" align="right" style="${bMono()};font-weight:500">Your PR team<br><span style="color:${GREY}">prmonster.stauniverse.tech</span></td></tr></table>`)}
${gap(24)}${row(rule(1))}${gap(16)}
${row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="fm stack" align="left" valign="top" style="${bMono(RED)}">${line}</td><td class="fm stack b-r" align="right" valign="top" style="${bMono()};font-weight:500;white-space:nowrap;padding-left:16px">${date}</td></tr></table>`)}
${gap(16)}${row(rule(1))}`;
}
function bEnd(foot: string) {
  return `${gap(48)}${row(p("###", `${bMono()};text-align:center;letter-spacing:4px`, "fm"))}${gap(48)}
${row(rule(1))}${gap(16)}
${row(`${p("About PRmonster", bMono(), "fm")}${p("We take your work, your ideas and your projects into the press, onto the web and into the places that build real credibility. You approve every word.", `font-family:${SANS};font-size:13px;line-height:20px;color:${GREY};padding-top:8px`)}`)}
${gap(16)}${row(p(foot, `font-family:${SANS};font-size:13px;line-height:20px;color:${GREY}`))}${gap(48)}`;
}
function bAction(btn: string, seal: string, alt: string) {
  return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td valign="middle" align="left">${btn}</td>
<td class="b-sealtd" width="144" valign="middle" align="right" style="padding-left:16px"><img class="b-sealimg" src="cid:${seal}" width="144" height="144" alt="${alt}" style="display:block;width:144px;height:144px;font-family:${MONO};font-size:13px;color:${RED}"></td></tr></table>`);
}
export function bDigest(d: Digest) {
  const n = d.items.length, shown = d.items.slice(0, 8).map(split), more = n - shown.length;
  const items = shown.map((s, i) => `<tr><td width="48" valign="top" class="fm" style="${bMono(RED)};padding:16px 0;border-top:1px solid ${LINE}">${String(i + 1).padStart(2, "0")}</td><td valign="top" style="padding:16px 0;border-top:1px solid ${LINE}">${p(esc(s.kicker), `${bMono(GREY)};font-weight:500`, "fm")}${p(esc(s.head), `font-family:${SERIF};font-size:20px;line-height:26px;font-weight:600;color:${INK};padding-top:4px`, "fs")}</td></tr>`).join("");
  const body = `${bHead("Embargoed until you approve", esc(d.date).replace(/^\w+ /, ""))}
${gap(40)}${row(p(`${word(n)} ${n === 1 ? "draft is" : "drafts are"} ready for ${esc(d.subjectName)}${STOP}`, `font-family:${SERIF};font-size:40px;line-height:46px;font-weight:600;letter-spacing:-0.5px;color:${INK}`, "fs b-h1"))}
${gap(16)}${row(p(`${n === 1 ? "It stays" : "They stay"} under embargo until you approve. Nothing goes out without your yes.`, `font-family:${SERIF};font-size:20px;line-height:28px;font-style:italic;color:${INK}`, "fs"))}
${gap(32)}${row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${items}<tr><td colspan="2" style="border-top:1px solid ${LINE};font-size:0;line-height:0">&nbsp;</td></tr></table>`)}
${more > 0 ? row(p(`+${more} more on your Review page`, `${bMono(GREY)};font-weight:500`, "fm")) : ""}
${gap(24)}${bAction(button({ label: "Review drafts", href: esc(d.link), w: 220, radius: 0, font: MONO, cls: "fm", size: 15, track: "1px", upper: true }), "b-seal-digest.png", "Seal: embargoed until you approve")}
${bEnd("A StaUniverse product. You get this once a day while drafts wait for you.")}`;
  return { subject: `${n} ${n === 1 ? "item" : "items"} waiting for your approval`, html: shell({ title: "Drafts wait for your approval", pre: "Embargoed until you approve. Nothing goes out without your yes.", bg: WHITE, css: B_CSS, body }) };
}
export function bSignIn(s: SignIn) {
  const body = `${bHead("For the addressee only", esc(s.date).replace(/^\w+ /, ""))}
${gap(40)}${row(p(`Your sign-in link${STOP}`, `font-family:${SERIF};font-size:40px;line-height:46px;font-weight:600;letter-spacing:-0.5px;color:${INK}`, "fs b-h1"))}
${gap(16)}${row(p(esc(s.line), `font-family:${SERIF};font-size:20px;line-height:28px;font-style:italic;color:${INK}`, "fs"))}
${gap(32)}${bAction(button({ label: "Sign in", href: esc(s.link), w: 160, radius: 0, font: MONO, cls: "fm", size: 15, track: "1px", upper: true }), "b-seal-signin.png", "Seal: for the addressee only")}
${gap(8)}${row(p(esc(s.expiry), `${bMono(GREY)};font-weight:500`, "fm"))}
${gap(32)}${row(rule(1, LINE))}${gap(16)}
${row(`${p("Or paste this link", `${bMono(GREY)};font-weight:500`, "fm")}${p(`<a href="${esc(s.link)}" target="_blank" style="color:${INK};text-decoration:underline;word-break:break-all">${esc(s.link)}</a>`, `font-family:${MONO};font-size:13px;line-height:20px;font-weight:500;color:${INK};padding-top:8px;word-break:break-all`, "fm")}`)}
${gap(16)}${row(rule(1, LINE))}${gap(16)}
${row(p("If you didn&#8217;t ask for this, ignore it. Nobody can sign in without this link.", `font-family:${SANS};font-size:13px;line-height:20px;color:${GREY}`))}
${bEnd("A StaUniverse product. You got this because a sign-in to PRmonster was requested with this address.")}`;
  return { subject: "Your PRmonster sign-in link", html: shell({ title: "Your sign-in link", pre: "For the addressee only. It works once and expires in 15 minutes.", bg: WHITE, css: B_CSS, body }) };
}

/* ------------------------------------------------------------------ C. The Desk Note */
const C_CSS = ".c-out{padding:16px 8px 0 !important}.c-h1{font-size:26px !important;line-height:32px !important}.c-team{width:88px !important;height:123px !important}.c-lh{height:123px !important}.c-memo{font-size:44px !important;line-height:34px !important}.c-lab{width:64px !important}";
const cLab = `font-family:${MONO};font-size:13px;line-height:20px;font-weight:500;letter-spacing:1px;text-transform:uppercase;color:${GREY}`;
function cSheet(o: { to: string; re: string; date: string; inner: string; foot: string }) {
  const f = (l: string, v: string) => `<tr><td class="fm c-lab" width="80" valign="top" style="${cLab};padding:12px 0;border-top:1px solid ${LINE}">${l}</td><td class="fa" valign="top" style="font-family:${SANS};font-size:17px;line-height:20px;color:${INK};padding:12px 0;border-top:1px solid ${LINE}">${v}</td></tr>`;
  const sheet = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${WHITE}" style="background:${WHITE};border:1px solid ${LINE}">
${gap(32)}
${row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td valign="top" align="left" height="156" class="c-lh"><table role="presentation" width="100%" height="156" cellpadding="0" cellspacing="0" border="0" class="c-lh" style="height:156px"><tr><td valign="top" align="left"><a href="https://prmonster.stauniverse.tech" target="_blank"><img src="cid:c-logo.png" width="176" height="29" alt="PRmonster." style="display:block;width:176px;height:29px;font-family:Georgia,serif;font-size:22px;line-height:29px;font-weight:700;color:${INK}"></a></td></tr><tr>
<td valign="bottom" align="left" style="padding-top:16px">${p(`Memo${STOP}`, `font-family:${SERIF};font-size:56px;line-height:44px;font-weight:600;letter-spacing:-1px;color:${INK}`, "fs c-memo")}</td></tr></table></td>
<td valign="top" align="right" width="112" style="padding-left:16px"><img class="c-team" src="cid:c-team.png" width="112" height="156" alt="Photo of your PR team: the PRmonster monster, clipped to the memo" style="display:block;width:112px;height:156px;font-family:${MONO};font-size:13px;color:${INK}"></td></tr></table>`)}
${gap(24)}
${row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${f("To", o.to)}${f("From", "Your PR team")}${f("Date", o.date)}${f("Re", o.re)}</table>${rule(2)}`)}
${o.inner}
${gap(40)}
${row(`${p("Your PR team", `font-family:${SERIF};font-size:24px;line-height:28px;font-style:italic;color:${INK}`, "fs")}${p("PRmonster", `${cLab};padding-top:4px`, "fm")}`)}
${gap(40)}
</table>`;
  return `<tr><td class="c-out" style="padding:32px 0 0">${sheet}</td></tr>
${row(p(o.foot, `font-family:${SANS};font-size:13px;line-height:20px;color:${GREY};text-align:center`), "24px 40px 48px")}`;
}
export function cDigest(d: Digest) {
  const n = d.items.length, shown = d.items.slice(0, 8).map(split), more = n - shown.length;
  const box = `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="16" height="16" style="width:16px;height:16px;border:2px solid ${INK};font-size:0;line-height:0">&nbsp;</td></tr></table>`;
  const items = shown.map((s) => `<tr><td width="40" valign="top" style="padding:18px 0 16px;border-bottom:1px solid ${LINE}">${box}</td><td valign="top" style="padding:16px 0;border-bottom:1px solid ${LINE}">${p(esc(s.head), `font-family:${SANS};font-size:17px;line-height:24px;font-weight:600;color:${INK}`)}${p(esc(s.kicker), `${cLab};padding-top:4px`, "fm")}</td></tr>`).join("");
  const inner = `${gap(32)}
${row(p(`${word(n)} ${n === 1 ? "draft is" : "drafts are"} ready for your sign-off${STOP}`, `font-family:${SANS};font-size:28px;line-height:36px;font-weight:600;letter-spacing:-0.3px;color:${INK}`, "fa c-h1"))}
${gap(16)}${row(p(`We prepared ${n === 1 ? "it" : "them"} for ${esc(d.subjectName)}. Each one waits on your Review page, and nothing goes out without your approval.`, `font-family:${SANS};font-size:17px;line-height:26px;color:${INK}`))}
${gap(24)}${row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${items}</table>`)}
${more > 0 ? `${gap(16)}${row(p(`+${more} more on your Review page`, cLab, "fm"))}` : ""}
${gap(32)}${row(button({ label: "Review and sign off", href: esc(d.link), w: 240, radius: 26, font: SANS, cls: "fa" }))}`;
  const body = cSheet({ to: esc(d.subjectName), re: `${n === 1 ? "A draft" : "Drafts"} to approve`, date: esc(d.date), inner, foot: "PRmonster, a StaUniverse product.<br>You get this once a day while drafts wait for you." });
  return { subject: `${n} ${n === 1 ? "item" : "items"} waiting for your approval`, html: shell({ title: "Drafts wait for your approval", pre: "Nothing goes out without your approval.", bg: CREAM, css: C_CSS, body }) };
}
export function cSignIn(s: SignIn) {
  const inner = `${gap(32)}
${row(p(`Here is your sign-in link${STOP}`, `font-family:${SANS};font-size:28px;line-height:36px;font-weight:600;letter-spacing:-0.3px;color:${INK}`, "fa c-h1"))}
${gap(16)}${row(p(esc(s.line), `font-family:${SANS};font-size:17px;line-height:26px;color:${INK}`))}
${gap(32)}${row(button({ label: "Sign in", href: esc(s.link), w: 160, radius: 26, font: SANS, cls: "fa" }))}
${gap(16)}${row(p(esc(s.expiry), `${cLab}`, "fm"))}
${gap(32)}${row(`${rule(1, LINE)}${p("Or paste this link", `${cLab};padding-top:16px`, "fm")}${p(`<a href="${esc(s.link)}" target="_blank" style="color:${INK};text-decoration:underline;word-break:break-all">${esc(s.link)}</a>`, `font-family:${SANS};font-size:13px;line-height:20px;color:${INK};padding-top:8px;word-break:break-all`)}${p("If you didn&#8217;t ask for this, ignore it. Nobody can sign in without this link.", `font-family:${SANS};font-size:13px;line-height:20px;color:${GREY};padding-top:16px`)}`)}`;
  const body = cSheet({ to: "You", re: "Your sign-in link", date: esc(s.date), inner, foot: "PRmonster, a StaUniverse product.<br>You got this because a sign-in to PRmonster was requested with this address." });
  return { subject: "Your PRmonster sign-in link", html: shell({ title: "Your sign-in link", pre: "It works once and expires in 15 minutes.", bg: CREAM, css: C_CSS, body }) };
}

/* ------------------------------------------------------------------ sample data + write */
export const SAMPLE_DIGEST: Digest = {
  subjectName: "Aloya CY", date: "Friday 4 December 2026", link: "https://prmonster.stauniverse.tech/app/review",
  items: [
    { title: "Pitch to Cyprus Mail: Aloya maps Nicosia bus stops", kind: "pitch" },
    { title: "Pitch to In-Cyprus: A rider app built in Nicosia", kind: "pitch" },
    { title: "Listing on BetaList: Aloya CY rider app", kind: "submission" },
  ],
};
export const SAMPLE_SIGNIN: SignIn = { date: "Friday 4 December 2026", link: "https://prmonster.stauniverse.tech/auth/callback?preview=1", line: "Open it to save your scan and pick up where you left off.", expiry: "Works once. Expires in 15 minutes." };

const here = dirname(fileURLToPath(import.meta.url)); const out = join(here, "out"); mkdirSync(out, { recursive: true });
const all: Record<string, { subject: string; html: string }> = {
  "A-digest": aDigest(SAMPLE_DIGEST), "A-signin": aSignIn(SAMPLE_SIGNIN),
  "B-digest": bDigest(SAMPLE_DIGEST), "B-signin": bSignIn(SAMPLE_SIGNIN),
  "C-digest": cDigest(SAMPLE_DIGEST), "C-signin": cSignIn(SAMPLE_SIGNIN),
};
for (const [k, v] of Object.entries(all)) {
  if (/[\u2013\u2014]/.test(v.subject + v.html)) throw new Error(`${k}: em or en dash`);
  writeFileSync(join(out, `${k}.html`), v.html);
}
writeFileSync(join(out, "index.json"), JSON.stringify(Object.fromEntries(Object.entries(all).map(([k, v]) => [k, { subject: v.subject, images: [...new Set(v.html.match(/cid:[\w.-]+/g) ?? [])].map((c) => c.slice(4)) }])), null, 1));
console.log(Object.keys(all).join(", "));

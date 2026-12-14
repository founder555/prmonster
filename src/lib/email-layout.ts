/**
 * Shared PRmonster email layout: Concept A "The Front Page", tuned for the inbox (Sam 2026-12-04: leaned toward Concept A,
 * then "optimize it for email. At the moment you make them like web pages."). Research notes: lab/email/RESEARCH-front-page.md.
 *
 * Every email is a short dispatch from the customer's own paper: a compact masthead (small wordmark, dateline, the
 * thin-thick newspaper rule), a red kicker (the edition: Stop press, Extra, ...), one serif headline with the brand's red
 * full stop, one or two sentences, ONE button near the top, an optional stacked list of stories (digest), small print, and a
 * plain footer with the furry monster as a small sign-off mark. Text first: with images off every word is still there.
 *
 * Email rules: table based, inline CSS, 560px content inside a 600px max, light only, flat, 8px spacing, live-text
 * bulletproof button with a VML version for Outlook, web fonts with Georgia / Arial fallbacks (Outlook forced to them).
 * The two images are flattened onto the newsprint colour and served by the Worker at /a/<name>
 * (src/pages/email-assets.gen.ts, built by tools/build-email-assets.py).
 *
 * Every string passed in is HTML that is already escaped (use esc()). That lets the same layout render the Novu Liquid body.
 */
import { PUBLIC_ORIGIN } from "./site";
export const EMAIL_ORIGIN = PUBLIC_ORIGIN;
export const EMAIL_MASTHEAD = "email-masthead-v2.png"; // 280x46 on newsprint, shown 140x23
export const EMAIL_EDITOR = "email-monster-editor-v2.png"; // 48x48 on newsprint, shown 24x24
export const assetUrl = (name: string, origin = EMAIL_ORIGIN) => `${origin}/a/${name}`;

export const esc = (s: string) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

export const C = { red: "#E8201B", ink: "#111111", body: "#2B2B2B", grey: "#5C5B58", paper: "#F5F3EF", line: "#D9D5CE" };
export const SERIF = "Newsreader,Georgia,'Times New Roman',serif";
export const SANS = "'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
const FONTS = "https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,600&amp;family=Plus+Jakarta+Sans:wght@400;600&amp;display=swap";
export const STOP = `<span style="color:${C.red}">.</span>`;

/** Dateline in the paper's style, "4 December 2026", in the given zone (bad zone falls back to Nicosia). */
export function dateline(now = new Date(), tz = "Europe/Nicosia") {
  const f = (z: string) => new Intl.DateTimeFormat("en-GB", { timeZone: z, day: "numeric", month: "long", year: "numeric" }).format(now);
  try { return f(tz); } catch { return f("Europe/Nicosia"); }
}

/** A story in the digest: red kicker (where it goes) over a serif title. Both escaped HTML. */
export interface Story { kicker: string; head: string }
export const kickerCss = `font-family:${SANS};font-size:12px;line-height:16px;font-weight:600;letter-spacing:1px;text-transform:uppercase;color:${C.red}`;
export function storyRow(s: Story) {
  return `<tr><td style="padding:16px 0;border-top:1px solid ${C.line}"><p class="fa" style="margin:0;${kickerCss}">${s.kicker}</p><p class="fs" style="margin:0;padding-top:4px;font-family:${SERIF};font-size:19px;line-height:24px;font-weight:600;color:${C.ink}">${s.head}</p></td></tr>`;
}

export interface EmailParts {
  /** <title>. Escaped HTML. */
  title: string;
  /** Hidden inbox preview line, under 90 characters. Escaped HTML. */
  preheader: string;
  /** Dateline, top right. Escaped HTML (Liquid allowed). */
  date: string;
  /** The edition, the red kicker above the headline: "Stop press", "Aloya CY edition". Escaped HTML. */
  edition: string;
  /** One headline; the layout adds the red full stop. Escaped HTML. */
  headline: string;
  /** One or two short sentences before the button. Escaped HTML. */
  lede: string;
  /** The one button. href is escaped HTML; width is the Outlook (VML) width. */
  cta: { label: string; href: string; width: number };
  /** One small line right under the button (expiry, how it works). Escaped HTML. */
  under?: string;
  /** Stories after the button (digest). Escaped HTML. */
  stories?: Story[];
  /** Raw rows for the stories table, instead of `stories` (the Novu body passes a Liquid loop). */
  storiesHtml?: string;
  /** Line after the stories: "And 2 more on your Review page." Escaped HTML. */
  more?: string;
  /** Show the raw link as a copy-paste fallback. */
  showLink?: boolean;
  /** Small grey line: "If you didn't ask for this, ignore it." Escaped HTML. */
  notice?: string;
  /** Footer: why they got it, how often. Escaped HTML. */
  footer: string;
  /** Image locations. Defaults to the public Worker URLs; previews and test sends pass cid: URLs. */
  images?: { masthead: string; editor: string };
}

/** Bulletproof button: VML roundrect for Outlook, a padded live-text link everywhere else. Square corners (the paper's). */
function button(label: string, href: string, w: number) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td>
<!--[if mso]><v:rect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${href}" style="height:48px;v-text-anchor:middle;width:${w}px" stroke="f" fillcolor="${C.red}"><w:anchorlock/><center style="color:#FFFFFF;font-family:Arial,sans-serif;font-size:16px;font-weight:bold">${label}</center></v:rect><![endif]-->
<!--[if !mso]><!--><a href="${href}" target="_blank" class="fa" style="display:inline-block;background:${C.red};color:#FFFFFF;font-family:${SANS};font-size:16px;line-height:24px;font-weight:600;text-decoration:none;padding:12px 24px;mso-hide:all">${label}</a><!--<![endif]-->
</td></tr></table>`;
}

const row = (inner: string, pad: string) => `<tr><td class="px" style="padding:${pad}">${inner}</td></tr>`;
const small = (h: string, extra = "") => `<p class="fa" style="margin:0;font-family:${SANS};font-size:14px;line-height:22px;color:${C.grey};${extra}">${h}</p>`;

export function renderEmail(p: EmailParts): string {
  const img = p.images ?? { masthead: assetUrl(EMAIL_MASTHEAD), editor: assetUrl(EMAIL_EDITOR) };
  const stories = p.storiesHtml ?? (p.stories?.length ? p.stories.map(storyRow).join("") : "");
  const masthead = row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td valign="bottom" align="left"><a href="${EMAIL_ORIGIN}" target="_blank" style="text-decoration:none"><img src="${img.masthead}" width="140" height="23" alt="PRmonster." style="display:block;border:0;outline:none;width:140px;height:23px;font-family:Georgia,serif;font-size:20px;line-height:23px;font-weight:700;color:${C.ink}"></a></td>
<td class="fa" valign="bottom" align="right" style="font-family:${SANS};font-size:12px;line-height:16px;font-weight:600;letter-spacing:1px;text-transform:uppercase;color:${C.ink};white-space:nowrap;padding-left:16px">${p.date}</td>
</tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:12px"><tr><td height="1" style="height:1px;line-height:1px;font-size:0;background:${C.ink}" bgcolor="${C.ink}">&nbsp;</td></tr><tr><td height="2" style="height:2px;line-height:2px;font-size:0">&nbsp;</td></tr><tr><td height="3" style="height:3px;line-height:3px;font-size:0;background:${C.ink}" bgcolor="${C.ink}">&nbsp;</td></tr></table>`, "32px 20px 0");
  const lead = row(`<p class="fa" style="margin:0;${kickerCss}">${p.edition}</p>
<h1 class="fs h1" style="margin:0;padding-top:8px;font-family:${SERIF};font-size:28px;line-height:34px;font-weight:600;letter-spacing:-0.3px;color:${C.ink}">${p.headline}${STOP}</h1>
<p class="fa" style="margin:0;padding-top:12px;font-family:${SANS};font-size:16px;line-height:26px;color:${C.body}">${p.lede}</p>`, "24px 20px 0");
  const cta = row(button(p.cta.label, p.cta.href, p.cta.width) + (p.under ? small(p.under, "padding-top:12px") : ""), "24px 20px 0");
  const list = stories ? row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${stories}</table>${p.more ? small(p.more, "padding-top:4px") : ""}`, "32px 20px 0") : "";
  const link = p.showLink ? row(small(`Button not working? Paste this link into your browser:<br><a href="${p.cta.href}" target="_blank" style="color:${C.ink};text-decoration:underline;word-break:break-all">${p.cta.href}</a>`, "word-break:break-all"), "24px 20px 0") : "";
  const notice = p.notice ? row(small(p.notice), "16px 20px 0") : "";
  const foot = row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid ${C.line}"><tr><td style="padding-top:16px">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td width="24" valign="middle"><img src="${img.editor}" width="24" height="24" alt="" style="display:block;border:0;outline:none;width:24px;height:24px"></td>
<td class="fa" valign="middle" style="padding-left:8px;font-family:${SANS};font-size:14px;line-height:20px;font-weight:600;color:${C.ink}">Your PR team at PRmonster</td>
</tr></table>
<p class="fa" style="margin:0;padding-top:12px;font-family:${SANS};font-size:12px;line-height:18px;color:${C.grey}">${p.footer}<br>PRmonster is a StaUniverse product.</p>
</td></tr></table>`, "32px 20px 40px");
  return `<!doctype html>
<html lang="en" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><meta name="x-apple-disable-message-reformatting"><meta name="format-detection" content="telephone=no,address=no,email=no,date=no">
<title>${p.title}</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><style>.fs{font-family:Georgia,serif !important}.fa{font-family:Arial,sans-serif !important}</style><![endif]-->
<!--[if !mso]><!--><link href="${FONTS}" rel="stylesheet"><!--<![endif]-->
<style>:root{color-scheme:light only;supported-color-schemes:light only}body{margin:0;padding:0;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}table{border-collapse:collapse;mso-table-lspace:0;mso-table-rspace:0}img{-ms-interpolation-mode:bicubic;border:0;outline:none;text-decoration:none}
u+.body a,#MessageViewBody a{color:inherit;text-decoration:none;font-size:inherit;font-family:inherit;font-weight:inherit;line-height:inherit}
@media only screen and (max-width:620px){.px{padding-left:24px !important;padding-right:24px !important}.h1{font-size:24px !important;line-height:30px !important}}</style>
</head>
<body class="body" style="margin:0;padding:0;background:${C.paper}" bgcolor="${C.paper}">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:${C.paper}">${p.preheader}${"&#8199;&#65279;&#847; ".repeat(40)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.paper}" style="background:${C.paper}"><tr><td align="center" style="padding:0">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">
${masthead}
${lead}
${cta}
${list}
${link}
${notice}
${foot}
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body></html>`;
}

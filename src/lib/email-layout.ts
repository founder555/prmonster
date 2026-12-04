/**
 * Shared PRmonster email layout (Sam 2026-12-04 20:30 EET: "redesign our email templates with our correct brand logo and
 * monster mascot"). Emails are the one place the furry monster appears outside the favicon/app icon (Sam's call overrides
 * HANDOFF rule 15 for email only).
 *
 * Table based, inline CSS, 600px, light only. The logo and the monster are PNGs flattened onto white (no transparency), so a
 * client that forces dark mode still shows them legibly; nothing is inverted (HANDOFF rule 9). Images are served by the Worker
 * at /a/<name> (src/pages/email-assets.gen.ts, built by tools/build-email-assets.py).
 *
 * Every string passed in is HTML that is already escaped (use esc()). That lets the same layout render the Novu Liquid body.
 */
export const EMAIL_ORIGIN = "https://prmonster.stauniverse.tech";
export const EMAIL_LOGO = "email-logo-v1.png"; // 340x56, shown at 170x28
export const EMAIL_MONSTER = "email-monster-v1.png"; // 88x88, shown at 44x44
export const assetUrl = (name: string, origin = EMAIL_ORIGIN) => `${origin}/a/${name}`;

export const esc = (s: string) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

const C = { red: "#E8201B", ink: "#111111", body: "#3A3A3A", muted: "#6B6B6B", paper: "#FFFFFF", cream: "#F5F3EF", line: "#E7E2DA" };
const FONT = "'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";

export interface EmailParts {
  /** <title> and the heading. Escaped HTML. */
  title: string;
  /** Hidden inbox preview line. Escaped HTML. */
  preheader: string;
  /** Paragraphs, each escaped HTML. */
  paragraphs: string[];
  /** Optional list (digest items), each escaped HTML. */
  list?: string[];
  /** The one button. href is escaped HTML. */
  cta?: { label: string; href: string };
  /** Show "Button not working?" with the raw link under the button. */
  showLink?: boolean;
  /** Small grey line under the button. Escaped HTML. */
  note?: string;
  /** Footer line under "A StaUniverse product": why they got it, how often. Escaped HTML. */
  footer?: string;
  /** Image locations. Defaults to the public Worker URLs; previews may pass cid: URLs. */
  images?: { logo: string; monster: string };
}

export function renderEmail(p: EmailParts): string {
  const img = p.images ?? { logo: assetUrl(EMAIL_LOGO), monster: assetUrl(EMAIL_MONSTER) };
  const td = (pad: string, inner: string, extra = "") => `<tr><td class="px" style="padding:${pad};${extra}">${inner}</td></tr>`;
  const para = (h: string) => td("12px 40px 0", `<p style="margin:0;font-family:${FONT};font-size:16px;line-height:26px;color:${C.body}">${h}</p>`);
  const list = p.list?.length ? td("16px 40px 0", `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid ${C.line}">${p.list.map((li) =>
    `<tr><td width="18" valign="top" style="padding:13px 0;border-bottom:1px solid ${C.line};font-family:${FONT};font-size:15px;line-height:22px;color:${C.red};font-weight:700">&#8226;</td><td style="padding:13px 0;border-bottom:1px solid ${C.line};font-family:${FONT};font-size:15px;line-height:22px;color:${C.ink}">${li}</td></tr>`).join("")}</table>`) : "";
  const cta = p.cta ? td("28px 40px 0", `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="${C.red}" style="background:${C.red};border-radius:999px;mso-padding-alt:14px 28px"><a href="${p.cta.href}" target="_blank" style="display:inline-block;padding:14px 28px;font-family:${FONT};font-size:16px;line-height:20px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:999px">${p.cta.label}</a></td></tr></table>`) : "";
  const link = p.cta && p.showLink ? td("16px 40px 0", `<p style="margin:0;font-family:${FONT};font-size:13px;line-height:20px;color:${C.muted}">Button not working? Paste this link into your browser:<br><a href="${p.cta.href}" target="_blank" style="color:${C.ink};text-decoration:underline;word-break:break-all">${p.cta.href}</a></p>`) : "";
  const note = p.note ? td("20px 40px 0", `<p style="margin:0;font-family:${FONT};font-size:13px;line-height:20px;color:${C.muted}">${p.note}</p>`) : "";
  const signoff = td("28px 40px 32px", `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid ${C.line}"><tr>
<td width="44" valign="middle" style="padding-top:20px"><img src="${img.monster}" width="44" height="44" alt="" style="display:block;border:0;outline:none;width:44px;height:44px"></td>
<td valign="middle" style="padding:20px 0 0 14px;font-family:${FONT};font-size:14px;line-height:20px;color:${C.ink}"><strong style="font-weight:700">From your PR team</strong><br><span style="color:${C.muted}">at PRmonster</span></td>
</tr></table>`);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><meta name="x-apple-disable-message-reformatting">
<title>${p.title}</title>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;700&amp;display=swap" rel="stylesheet">
<style>:root{color-scheme:light only;supported-color-schemes:light only}body{margin:0;padding:0;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}img{-ms-interpolation-mode:bicubic}
@media only screen and (max-width:620px){.outer{padding:16px 8px !important}.px{padding-left:24px !important;padding-right:24px !important}.h1{font-size:22px !important;line-height:30px !important}}</style>
</head>
<body style="margin:0;padding:0;background:${C.cream}" bgcolor="${C.cream}">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:${C.cream}">${p.preheader}${"&#8199;&#65279;&#847; ".repeat(40)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.cream}" style="background:${C.cream}"><tr><td class="outer" align="center" style="padding:32px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">
<tr><td bgcolor="${C.paper}" style="background:${C.paper};border:1px solid ${C.line};border-radius:16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
${td("32px 40px 0", `<a href="${EMAIL_ORIGIN}" target="_blank" style="text-decoration:none"><img src="${img.logo}" width="170" height="28" alt="PRmonster." style="display:block;border:0;outline:none;width:170px;height:28px;font-family:Georgia,serif;font-size:22px;font-weight:700;color:${C.ink}"></a>`)}
${td("28px 40px 0", `<h1 class="h1" style="margin:0;font-family:${FONT};font-size:24px;line-height:32px;font-weight:700;color:${C.ink}">${p.title}</h1>`)}
${p.paragraphs.map(para).join("\n")}
${list}
${cta}
${link}
${note}
${signoff}
</table>
</td></tr>
<tr><td class="px" align="center" style="padding:24px 40px 8px;font-family:${FONT};font-size:12px;line-height:18px;color:${C.muted}">A StaUniverse product${p.footer ? `<br>${p.footer}` : ""}</td></tr>
</table>
</td></tr></table>
</body></html>`;
}

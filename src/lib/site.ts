/**
 * Public site settings (2026-12-14, Google for Startups screening). PRmonster is its own product on its own domain.
 *
 * PUBLIC_ORIGIN is the one place the public base URL lives: emails, links, canonical tags, robots.txt and sitemap.xml read
 * it. Since 2026-12-15 https://prmonster.app serves this Worker through a pass-through edge Worker (it forwards to
 * prmonster.stauniverse.tech with X-Forwarded-Host: prmonster.app), so the public base URL is prmonster.app. Since
 * 2026-12-15 the old host answers the public marketing pages (PUBLIC_PAGES) with a 301 to the same path on prmonster.app,
 * but only when the request did not come through the edge (no public X-Forwarded-Host), so the edge never loops. /api,
 * /auth, /app, /account, /scan, /brief and Inngest stay on the old host untouched (src/index.ts).
 */
export const PUBLIC_ORIGIN = "https://prmonster.app";
/** Brand named in the footer copyright line (Samuel confirmed "PRmonster", 2026-12-14). */
export const OPERATOR_NAME = "PRmonster";
/**
 * The legal person behind PRmonster (Samuel, 2026-12-15 14:23 EET, exact wording): data controller on Privacy, contracting
 * party on Terms, and named on Contact, Refunds and in the footer. No phone, company or VAT number.
 */
export const OPERATOR_PERSON = "Samuel Adu-Berekorang";
export const OPERATOR_ADDRESS = "Michael Krasia 16, Kokkinotrimithia 2660, Nicosia, Cyprus";
export const OPERATOR_LINE = `PRmonster is operated by ${OPERATOR_PERSON} (sole trader), ${OPERATOR_ADDRESS}. Email: hello@prmonster.app.`;
export const FOOTER_LINE = `© 2026 ${OPERATOR_NAME} · ${OPERATOR_PERSON} · Kokkinotrimithia, Nicosia, Cyprus`;
/** Public contact address (mailbox on prmonster.app is being set up; see docs/HANDOFF.md). */
export const CONTACT_EMAIL = "hello@prmonster.app";
/** Hosts this Worker serves as the public site. prmonster.app and www.prmonster.app arrive once DNS points here. */
export const PUBLIC_HOSTS = ["prmonster.stauniverse.tech", "prmonster.app", "www.prmonster.app"] as const;
export const isPublicHost = (host: string | null | undefined) =>
  (PUBLIC_HOSTS as readonly string[]).includes(String(host ?? "").toLowerCase().replace(/:\d+$/, ""));
/** Public marketing pages: indexable, listed in sitemap.xml. Everything else (scan, brief, app, account) stays noindex. */
export const PUBLIC_PAGES = ["/", "/about", "/pricing", "/faq", "/contact", "/privacy", "/terms", "/refunds", "/security"] as const;
/** The old host. Its public pages 301 to PUBLIC_ORIGIN unless the request came through the prmonster.app edge. */
export const OLD_HOST = "prmonster.stauniverse.tech";
/**
 * The origin the visitor is actually on, for links that bring them back (sign-in callback, Stripe return URLs, brief
 * links in mail). Behind the prmonster.app edge the request URL says prmonster.stauniverse.tech, so a public host named
 * in X-Forwarded-Host wins; anything not in PUBLIC_HOSTS is ignored (no open redirect), and other hosts keep their own.
 */
export function requestOrigin(c: { req: { url: string; header: (n: string) => string | undefined } }): string {
  const fwd = String(c.req.header("x-forwarded-host") ?? "").split(",")[0].trim().toLowerCase().replace(/:\d+$/, "");
  if (fwd && isPublicHost(fwd)) return `https://${fwd}`;
  return new URL(c.req.url).origin;
}
// Security headers for the public pages (2026-12-15 audit S4). Everything they load is same-origin (scripts and styles are
// inline or under /a/, the hero CSS uses data: images, the scan form posts to /api/scans), so the policy is tight.
export const PUBLIC_SECURITY_HEADERS: Record<string, string> = {
  "content-security-policy": "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; manifest-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'self'; object-src 'none'; upgrade-insecure-requests",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-frame-options": "DENY",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "cross-origin-opener-policy": "same-origin",
};

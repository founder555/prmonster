/**
 * Public site settings (2026-12-14, Google for Startups screening). PRmonster is its own product on its own domain.
 *
 * PUBLIC_ORIGIN is the one place the public base URL lives: emails, links, canonical tags, robots.txt and sitemap.xml read
 * it. Since 2026-12-15 https://prmonster.app serves this Worker through a pass-through edge Worker (it forwards to
 * prmonster.stauniverse.tech with X-Forwarded-Host: prmonster.app), so the public base URL is prmonster.app. The old host
 * still serves everything as itself (no redirect).
 */
export const PUBLIC_ORIGIN = "https://prmonster.app";
/** Legal operator named in the footer, Privacy and Terms (Samuel confirmed "PRmonster", 2026-12-14). */
export const OPERATOR_NAME = "PRmonster";
/** Public contact address (mailbox on prmonster.app is being set up; see docs/HANDOFF.md). */
export const CONTACT_EMAIL = "hello@prmonster.app";
/** Hosts this Worker serves as the public site. prmonster.app and www.prmonster.app arrive once DNS points here. */
export const PUBLIC_HOSTS = ["prmonster.stauniverse.tech", "prmonster.app", "www.prmonster.app"] as const;
export const isPublicHost = (host: string | null | undefined) =>
  (PUBLIC_HOSTS as readonly string[]).includes(String(host ?? "").toLowerCase().replace(/:\d+$/, ""));
/** Public marketing pages: indexable, listed in sitemap.xml. Everything else (scan, brief, app, account) stays noindex. */
export const PUBLIC_PAGES = ["/", "/about", "/privacy", "/terms", "/contact"] as const;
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

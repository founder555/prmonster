/**
 * Public site settings (2026-12-14, Google for Startups screening). PRmonster is its own product on its own domain.
 *
 * PUBLIC_ORIGIN is the one place the public base URL lives: emails, links, canonical tags, robots.txt and sitemap.xml read
 * it. It stays on the current address until https://prmonster.app actually serves this Worker; then change this one line
 * and deploy.
 */
export const PUBLIC_ORIGIN = "https://prmonster.stauniverse.tech";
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

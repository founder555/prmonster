import normalizeUrl from "normalize-url";
import { getHostname } from "tldts";

/**
 * One key per place in the Place Bank: normalized host (no www) + path (no trailing slash, query or fragment).
 * normalize-url (proven) does the URL hygiene; this file only decides which part identifies a place.
 * Shared platforms host many places under one domain (reddit.com/r/x, github.com/owner/list): there the path is the
 * place, so their rows carry domain null (the bank's old (domain, category) key would merge them) and dedupe on place_key.
 */
const SHARED_HOSTS: Record<string, number> = {
  "reddit.com": 2, "github.com": 2, "medium.com": 1, "dev.to": 1, "facebook.com": 2, "linkedin.com": 2, "discord.com": 2, "discord.gg": 1,
  "t.me": 1, "youtube.com": 1, "substack.com": 0, "sessionize.com": 1, "papercall.io": 2, "pretalx.com": 1, "devpost.com": 0, "lu.ma": 1,
  "eventbrite.com": 2, "meetup.com": 1, "chromewebstore.google.com": 3, "apps.apple.com": 3, "play.google.com": 3, "itch.io": 0, "slack.com": 0,
  "x.com": 1, "twitter.com": 1, "instagram.com": 1, "tiktok.com": 1, "groups.google.com": 2, "notion.site": 1, "airtable.com": 2, "forms.gle": 1,
  "docs.google.com": 3, "typeform.com": 2, "tally.so": 2,
};
/** Path segments that never identify a place (landing-page noise). */
const NOISE = /^(index\.(html?|php)|home|en|en-us|default\.aspx)$/i;

export function normUrl(u: string): string | null {
  try {
    const n = normalizeUrl(u.trim(), { stripWWW: true, removeQueryParameters: true, stripHash: true, removeTrailingSlash: true, forceHttps: false, stripTextFragment: true, removeSingleSlash: true });
    return /^https?:\/\//.test(n) ? n : null;
  } catch { return null; }
}

export function hostOf(u: string): string { return (getHostname(u) ?? "").replace(/^www\./, "").toLowerCase(); }
export function sharedHost(u: string): boolean { const h = hostOf(u); return h in SHARED_HOSTS && SHARED_HOSTS[h] > 0; }

/** The place key: host + identifying path. For a shared platform, the first N path segments (r/<sub>, owner/repo). */
export function placeKey(u: string): string | null {
  const n = normUrl(u); if (!n) return null;
  let url: URL; try { url = new URL(n); } catch { return null; }
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  const segs = url.pathname.split("/").filter(Boolean).map((s) => decodeURIComponentSafe(s).toLowerCase()).filter((s) => !NOISE.test(s));
  const keep = SHARED_HOSTS[host];
  const path = keep === undefined ? segs : segs.slice(0, keep);
  return `${host}${path.length ? `/${path.join("/")}` : ""}`.slice(0, 300);
}
/** Site-level key: a site counts once per category however many of its pages a list names (its host; a path only on shared platforms). */
export function siteKey(u: string): string | null {
  const k = placeKey(u); if (!k) return null;
  const host = k.split("/")[0];
  if (host in SHARED_HOSTS && SHARED_HOSTS[host] > 0) return k;
  return host;
}
/** The domain column: null on shared platforms (see above), else the host without www. */
export function domainColumn(u: string): string | null { const h = hostOf(u); return h && !(h in SHARED_HOSTS && SHARED_HOSTS[h] > 0) ? h : null; }

function decodeURIComponentSafe(s: string) { try { return decodeURIComponent(s); } catch { return s; } }

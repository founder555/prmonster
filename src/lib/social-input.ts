/**
 * Social profile inputs (2026-12-09, Sam's yes). A scan of https://www.instagram.com/sandrraaaae?hvrq=... used to profile
 * Instagram the platform: the URL's host became the subject's name ("instagram.com"), the identity search looked up
 * "instagram.com" and offered Meta and Instagram itself at "Which one is you?". Here a social profile link (Instagram, TikTok,
 * X/Twitter, LinkedIn /in and /company, YouTube @handle and channel, Facebook, Threads) or a bare @handle becomes the PERSON
 * or account behind it: the handle is the subject, the canonical profile URL (no tracking query) is the customer's own page,
 * and the platform's own brand is never the subject.
 *
 * platformNoise() is the guard for evidence and image candidates: a line that describes the platform itself (its corporate or
 * help pages, its own account, how-to steps such as "Instagram allows users to add up to 5 links") rather than the subject is
 * dropped unless it names the subject. Pure functions, no network.
 */
export type SocialNet = "instagram" | "tiktok" | "x" | "linkedin" | "youtube" | "facebook" | "threads";
export interface SocialInput { platform: SocialNet | null; handle: string; canonical: string | null; kind: "person" | "org" | "unknown"; label: string }

export const NET_NAME: Record<SocialNet, string> = { instagram: "Instagram", tiktok: "TikTok", x: "X", linkedin: "LinkedIn", youtube: "YouTube", facebook: "Facebook", threads: "Threads" };

const hostOf = (u: string) => { try { const h = new URL(u).hostname.toLowerCase().replace(/^(www|m|mobile|web|touch)\./, "");
  const lang = h.match(/^[a-z]{2}\.(.+\..+)$/); return lang && PLATFORM_HOSTS.includes(lang[1]) ? lang[1] : h; } catch { return ""; } };
const isHost = (h: string, d: string) => h === d || h.endsWith(`.${d}`);

/** Paths on each platform that are the platform's own pages, never an account. */
const RESERVED: Record<SocialNet, RegExp> = {
  instagram: /^(p|reel|reels|explore|stories|accounts|direct|tv|about|legal|developer|web|popular|topics|emails|challenge|privacy|terms|help|press|api|blog|session|graphql|ar|lite|download|instagram|meta)$/i,
  tiktok: /^(discover|explore|tag|music|foryou|following|live|login|signup|legal|about|business|creators|forgood|safety|help|tiktok)$/i,
  x: /^(i|home|search|intent|share|hashtag|explore|settings|login|signup|tos|privacy|messages|notifications|compose|about|help|x|twitter|jobs|download)$/i,
  linkedin: /^(feed|jobs|login|signup|help|legal|learning|pulse|posts|search|mynetwork|messaging|notifications|linkedin)$/i,
  youtube: /^(watch|results|feed|shorts|playlist|embed|about|t|howyoutubeworks|creators|ads|premium|kids|music|youtube)$/i,
  facebook: /^(2008|share|sharer|sharer\.php|groups|events|watch|photo\.php|photo|story\.php|permalink\.php|login|login\.php|help|policies|privacy|hashtag|marketplace|gaming|dialog|plugins|tr|business|ads|pages|reel|reels|videos|stories|facebook|meta|home\.php|settings|notifications|messages|friends|search|l\.php)$/i,
  threads: /^(search|login|activity|legal|about|threads|meta)$/i,
};
const HANDLE: Record<SocialNet, RegExp> = {
  instagram: /^[a-z0-9._]{1,30}$/i, tiktok: /^[a-z0-9._]{2,24}$/i, x: /^[a-z0-9_]{1,15}$/i, linkedin: /^[\p{L}\p{N}%._-]{2,100}$/u,
  youtube: /^[\w.-]{2,100}$/, facebook: /^[a-z0-9.\-]{2,80}$/i, threads: /^[a-z0-9._]{1,30}$/i,
};

/** The account a social profile URL points to, with tracking parameters stripped; null for anything that is not a profile. */
export function socialProfileInput(url: string): SocialInput | null {
  let u: URL; try { u = new URL(/^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`); } catch { return null; }
  const h = hostOf(u.toString()); const parts = u.pathname.split("/").filter(Boolean).map((p) => { try { return decodeURIComponent(p); } catch { return p; } });
  const mk = (platform: SocialNet, handle: string, canonical: string, kind: SocialInput["kind"] = "unknown"): SocialInput | null =>
    HANDLE[platform].test(handle) && !RESERVED[platform].test(handle) ? { platform, handle, canonical, kind, label: `${platform === "linkedin" || platform === "facebook" || platform === "youtube" ? "" : "@"}${handle} on ${NET_NAME[platform]}` } : null;
  if (isHost(h, "instagram.com") || h === "instagr.am") { const p = parts[0]; return p ? mk("instagram", p.toLowerCase(), `https://www.instagram.com/${p.toLowerCase()}/`) : null; }
  if (isHost(h, "threads.net") || isHost(h, "threads.com")) { const p = parts[0]; return p?.startsWith("@") ? mk("threads", p.slice(1).toLowerCase(), `https://www.threads.net/@${p.slice(1).toLowerCase()}`) : null; }
  if (isHost(h, "tiktok.com")) { const p = parts[0]; return p?.startsWith("@") ? mk("tiktok", p.slice(1).toLowerCase(), `https://www.tiktok.com/@${p.slice(1).toLowerCase()}`) : null; }
  if (isHost(h, "x.com") || isHost(h, "twitter.com")) { const p = parts[0]; return p && parts.length <= 2 && (!parts[1] || /^(with_replies|media|likes|highlights)$/.test(parts[1])) ? mk("x", p.toLowerCase(), `https://x.com/${p.toLowerCase()}`) : null; }
  if (isHost(h, "linkedin.com")) {
    const [kind, slug] = parts; if (!slug) return null;
    if (kind === "in" || kind === "pub") return mk("linkedin", slug.toLowerCase(), `https://www.linkedin.com/in/${encodeURIComponent(slug.toLowerCase())}/`, "person");
    if (kind === "company" || kind === "school" || kind === "showcase") return mk("linkedin", slug.toLowerCase(), `https://www.linkedin.com/${kind}/${encodeURIComponent(slug.toLowerCase())}/`, "org");
    return null;
  }
  if (isHost(h, "youtube.com")) {
    const p = parts[0] ?? "";
    if (p.startsWith("@")) return mk("youtube", p.slice(1), `https://www.youtube.com/${p}`);
    if ((p === "channel" || p === "c" || p === "user") && parts[1]) return mk("youtube", parts[1], `https://www.youtube.com/${p}/${parts[1]}`);
    return null;
  }
  if (isHost(h, "facebook.com") || isHost(h, "fb.com")) {
    if (parts[0] === "profile.php" && /^\d{5,20}$/.test(u.searchParams.get("id") ?? "")) { const id = u.searchParams.get("id")!; return { platform: "facebook", handle: id, canonical: `https://www.facebook.com/profile.php?id=${id}`, kind: "unknown", label: `Facebook profile ${id}` }; }
    if (parts[0] === "people" && parts[1] && /^\d{5,20}$/.test(parts[2] ?? "")) return mk("facebook", parts[2], `https://www.facebook.com/people/${encodeURIComponent(parts[1])}/${parts[2]}/`);
    const p = parts[0]; return p && parts.length <= 2 ? mk("facebook", p, `https://www.facebook.com/${p}`) : null;
  }
  return null;
}

/** A bare handle typed as the scan input ("@sandrraaaae"): the account behind it on an unknown platform. */
export function socialHandleInput(raw: string): SocialInput | null {
  const m = String(raw ?? "").trim().match(/^@([a-z0-9._]{2,30})$/i);
  if (!m || /^[._]|[._]$/.test(m[1])) return null;
  return { platform: null, handle: m[1].toLowerCase(), canonical: null, kind: "unknown", label: `@${m[1].toLowerCase()}` };
}

/** Social platforms and their parent companies: never the subject of someone's scan unless the scan is about them by name. */
export const PLATFORM_BRANDS = /\b(instagram|facebook|meta( platforms)?|tiktok|bytedance|youtube|google|twitter|x corp|linkedin|microsoft|threads|snapchat|pinterest|whatsapp|reddit)\b/i;
const PLATFORM_HOSTS = ["instagram.com", "facebook.com", "fb.com", "meta.com", "tiktok.com", "youtube.com", "x.com", "twitter.com", "linkedin.com", "threads.net", "threads.com", "snapchat.com", "pinterest.com", "whatsapp.com"];
/** The platform's corporate, newsroom, help and developer sites (not any user's page). */
const CORPORATE = /(^|\.)(about\.(instagram|fb|meta|linkedin|twitter|x)\.com|about\.meta\.com|meta\.com|about\.fb\.com|newsroom\.tiktok\.com|tiktok\.com\/(about|safety|legal|creators|business)|blog\.youtube|youtube\.com\/(about|howyoutubeworks|creators)|blog\.x\.com|business\.(instagram|facebook|linkedin|x)\.com|developers?\.(facebook|instagram|tiktok|linkedin|x|twitter)\.com|creators\.instagram\.com|transparency\.(meta|fb)\.com|my\.workplace\.com|workplace\.com\/help|wiza\.co\/d\/|img\.logo\.dev|logo\.clearbit\.com|brandfetch\.com|wikipedia\.org\/wiki\/(instagram|facebook|tiktok|youtube|twitter|x_\(social_network\)|linkedin|threads_\(social_network\)|meta_platforms)$)/i;
/** Help centres, FAQs and how-to articles, wherever they live. */
const HELP_PATH = /(^https?:\/\/(help|support|faq|helpcenter|helpdesk|docs)\.)|\/(help|helpcenter|help-center|hc|support|faq|faqs|knowledge-?base|kb|guides?|tutorials?|how-?to)(\/|$)|\/blog\/[^?#]*(how-?to|guide|tips|alt-text|bio-links?|switch-to)/i;
const HOW_TO = /\b(allows?|lets|enables) (users|creators|you|people|businesses|accounts|anyone)\b|\b(users|creators|you|people|businesses) can\b|\bhow to\b|\b(go|navigate|head) to (settings|your profile|edit profile)|\btap(ping)? (on )?(edit|the|settings|more|links?|\+)|\bsettings( and activity)?\s*>|\bedit profile\b|\bswitch to (a )?(creator|professional|business) (account|profile)\b|\bstep[- ]by[- ]step\b/i;

/** True when the URL is the platform's own corporate, help or brand page (not a user's profile or post). */
export function isPlatformPage(url: string): boolean {
  const u = String(url ?? ""); const h = hostOf(u); let path = ""; try { path = new URL(u).pathname; } catch { return false; }
  if (CORPORATE.test(`${h}${path}`) || CORPORATE.test(h)) return true;
  if (PLATFORM_HOSTS.some((d) => isHost(h, d))) {
    if (/^(help|support|about|business|developers?|creators|transparency|privacy|legal|newsroom|safety|blog|engineering)\./.test(new URL(u).hostname.replace(/^www\./, ""))) return true;
    const first = path.split("/").filter(Boolean)[0] ?? "";
    const net = (Object.keys(RESERVED) as SocialNet[]).find((n) => d2n(h) === n);
    if (!first) return true; // the platform's home page
    if (net && RESERVED[net].test(first) && !/^(p|reel|reels|watch|shorts|posts|pulse)$/i.test(first)) return true; // instagram.com/popular, /explore, x.com/x
  }
  return HELP_PATH.test(u) && PLATFORM_BRANDS.test(u);
}
const d2n = (h: string): SocialNet | null => isHost(h, "instagram.com") ? "instagram" : isHost(h, "tiktok.com") ? "tiktok" : isHost(h, "x.com") || isHost(h, "twitter.com") ? "x" : isHost(h, "linkedin.com") ? "linkedin"
  : isHost(h, "youtube.com") ? "youtube" : isHost(h, "facebook.com") || isHost(h, "fb.com") ? "facebook" : isHost(h, "threads.net") || isHost(h, "threads.com") ? "threads" : null;

/** True when this host is a social platform (its pages are not anyone's own site). */
export const isPlatformHost = (hostOrUrl: string) => { const h = /^https?:/i.test(hostOrUrl) ? hostOf(hostOrUrl) : hostOrUrl.toLowerCase().replace(/^www\./, ""); return PLATFORM_HOSTS.some((d) => isHost(h, d)); };
/** A name that is just a platform or its domain ("Instagram", "instagram.com", "Meta"). */
export const isPlatformName = (name: string | null | undefined) => { const n = String(name ?? "").trim().toLowerCase().replace(/^www\./, "").replace(/\.(com|net)$/, ""); return !!n && /^(instagram|facebook|fb|meta|meta platforms|tiktok|youtube|twitter|x|linkedin|threads|snapchat|pinterest|whatsapp|reddit|google)$/.test(n); };

const norm = (s: string) => String(s ?? "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
export interface NoiseSubject { name?: string | null; aliases?: string[]; handle?: string | null; host?: string | null }
/** Whether a text names the subject: its name, an alias, its @handle or its own site. */
export function namesSubject(text: string, s: NoiseSubject): boolean {
  const t = norm(text);
  const keys = [s.name, ...(s.aliases ?? [])].map((k) => norm(String(k ?? "")).trim()).filter((k) => k.length >= 3 && !isPlatformName(k));
  if (keys.some((k) => new RegExp(`(^|[^\\p{L}\\p{N}])${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}\\p{N}])`, "u").test(t))) return true;
  if (s.handle && s.handle.length >= 3 && (t.includes(`@${norm(s.handle)}`) || t.includes(`/${norm(s.handle)}`))) return true;
  if (s.host && !isPlatformHost(s.host) && t.includes(norm(s.host))) return true;
  return false;
}
/**
 * Why a finding (or an image candidate) is about the platform rather than the subject, or null to keep it.
 * Dropped: the platform's own corporate, help or brand pages; how-to steps; the platform's own account
 * (instagram.com/popular, x.com/x) - unless the line names the subject. The platform's own account is dropped even then.
 */
export function platformNoise(x: { claim?: string | null; passage?: string | null; url?: string | null; name?: string | null }, s: NoiseSubject): string | null {
  const url = String(x.url ?? ""); const text = `${x.name ?? ""}\n${x.claim ?? ""}\n${x.passage ?? ""}`;
  if (isPlatformName(s.name) && !s.handle) return null; // a scan genuinely about the platform (typed "Instagram"): keep
  const prof = url ? socialProfileInput(url) : null;
  const platformAccount = !!url && !prof && isPlatformPage(url) && PLATFORM_HOSTS.some((d) => isHost(hostOf(url), d));
  if (platformAccount) return "platform_account";
  if (x.name && isPlatformName(x.name)) return "platform_brand";
  if (url && s.host && !isPlatformHost(s.host)) { const h = hostOf(url), own = s.host.toLowerCase().replace(/^www\./, ""); if (h === own || h.endsWith(`.${own}`)) return null; } // their own site
  if (namesSubject(text, s)) return null;
  // A user's own profile or post on a platform ("instagram profile aloyacy", "1,200 followers on instagram"): whether it is the
  // subject is the identity rule's call (identityMatch), not this guard's.
  if (prof || (url && isPlatformHost(url) && !isPlatformPage(url))) return null;
  if (url && isPlatformPage(url)) return "platform_page";
  if (url && HELP_PATH.test(url) && PLATFORM_BRANDS.test(`${url}\n${text}`)) return "help_page";
  if (HOW_TO.test(text) && PLATFORM_BRANDS.test(text)) return "how_to";
  if (PLATFORM_BRANDS.test(String(x.claim ?? "")) && /^\s*(on )?(instagram|facebook|meta|tiktok|youtube|twitter|x|linkedin|threads)\b/i.test(String(x.claim ?? ""))) return "about_platform";
  return null;
}

/**
 * Reverse image search (2026-11-26): a customer can upload only a photo of themselves to find their pages online.
 * Visual and exact-match search only: it finds pages where the SAME or a near-identical image appears. Never facial
 * recognition (no PimEyes, FaceCheck.id or similar): those match a face across different photos, which creates biometric
 * and stalking risk. Results are only seeds: every page goes to the "Which one is you?" stop and nothing about a person is
 * used or shown until the customer confirms it.
 *
 * Providers (each off until its key AND REVERSE_IMAGE_ENABLED=true are set; Sam approves spend first):
 *  - google_vision: Google Cloud Vision WEB_DETECTION (pagesWithMatchingImages, fullMatchingImages, partialMatchingImages;
 *    visuallySimilarImages are ignored). Key GOOGLE_VISION_API_KEY. 1,000 units a month free, then $3.50 per 1,000.
 *  - serpapi_lens: SerpApi Google Lens with type=exact_matches (exact copies only, never "visual matches" of lookalikes).
 *    Key SERPAPI_API_KEY. Free 250 searches a month; $25 a month for 1,000. Needs a public image URL (a 10-minute signed URL).
 *  - tineye: TinEye API (exact and edited copies). Keys TINEYE_API_KEY. Prepaid, from $200 for 5,000 searches.
 */
export type ReverseProvider = "google_vision" | "serpapi_lens" | "tineye";
export interface ReverseMatch { page_url: string; page_title: string | null; image_url: string | null; match: "full" | "partial" | "exact"; provider: ReverseProvider }
export interface ReverseResult { status: "ok" | "not_configured" | "error"; provider: ReverseProvider | null; matches: ReverseMatch[]; detail?: string; key_needed?: string[] }

type Env = { REVERSE_IMAGE_ENABLED?: string; REVERSE_IMAGE_PROVIDER?: string; GOOGLE_VISION_API_KEY?: string; SERPAPI_API_KEY?: string; TINEYE_API_KEY?: string };

export function reverseProvider(env: Env): ReverseProvider | null {
  if (env.REVERSE_IMAGE_ENABLED !== "true") return null;
  const want = (env.REVERSE_IMAGE_PROVIDER ?? "") as ReverseProvider;
  const ok: Record<ReverseProvider, boolean> = { google_vision: !!env.GOOGLE_VISION_API_KEY, serpapi_lens: !!env.SERPAPI_API_KEY, tineye: !!env.TINEYE_API_KEY };
  if (want && ok[want]) return want;
  return (Object.keys(ok) as ReverseProvider[]).find((k) => ok[k]) ?? null;
}

const SKIP = /(^|\.)(google\.[a-z.]+|gstatic\.com|googleusercontent\.com|bing\.com|pinterest\.[a-z.]+|pinimg\.com|facebook\.com\/photo|instagram\.com\/p\/|shutterstock\.com|alamy\.com|gettyimages\.[a-z.]+|istockphoto\.com|dreamstime\.com|123rf\.com)$/i;
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
/** One page per site, stock and image-host pages out. */
export function tidyMatches(ms: ReverseMatch[], max = 8): ReverseMatch[] {
  const seen = new Set<string>(); const out: ReverseMatch[] = [];
  for (const m of ms) { const h = host(m.page_url); if (!h || SKIP.test(h) || seen.has(h) || !/^https:\/\//.test(m.page_url)) continue; seen.add(h); out.push(m); if (out.length >= max) break; }
  return out;
}

/** Google Cloud Vision WEB_DETECTION response -> matches (visually similar images are never used). */
export function parseVision(j: any): ReverseMatch[] {
  const wd = j?.responses?.[0]?.webDetection ?? {};
  return (wd.pagesWithMatchingImages ?? []).map((p: any) => ({ page_url: String(p.url ?? ""), page_title: p.pageTitle ? String(p.pageTitle).replace(/<[^>]+>/g, "") : null,
    image_url: p.fullMatchingImages?.[0]?.url ?? p.partialMatchingImages?.[0]?.url ?? null, match: p.fullMatchingImages?.length ? "full" : "partial", provider: "google_vision" as const }));
}
/** SerpApi Google Lens (type=exact_matches) response -> matches. */
export function parseLens(j: any): ReverseMatch[] {
  return (j?.exact_matches ?? []).map((m: any) => ({ page_url: String(m.link ?? ""), page_title: m.title ?? null, image_url: m.image ?? m.thumbnail ?? null, match: "exact", provider: "serpapi_lens" as const }));
}
/** TinEye API response -> matches (each match lists the pages that show it). */
export function parseTinEye(j: any): ReverseMatch[] {
  return (j?.results?.matches ?? []).flatMap((m: any) => (m.backlinks ?? []).map((b: any) => ({ page_url: String(b.backlink ?? ""), page_title: null, image_url: b.url ?? m.image_url ?? null, match: "exact", provider: "tineye" as const })));
}

/**
 * Runs the configured provider. image: the photo bytes (Vision and TinEye take them directly); signedUrl: a short-lived URL
 * to the private copy (SerpApi needs a URL). Without a key it says what is needed and does nothing.
 */
export async function reverseImageSearch(env: Env, image: Uint8Array, signedUrl: string | null): Promise<ReverseResult> {
  const p = reverseProvider(env);
  if (!p) return { status: "not_configured", provider: null, matches: [], key_needed: ["GOOGLE_VISION_API_KEY (Google Cloud Vision, Web Detection) or SERPAPI_API_KEY (SerpApi Google Lens, exact matches)", "REVERSE_IMAGE_ENABLED=true"],
    detail: "Reverse image search is built but off: no provider key is set." };
  try {
    if (p === "google_vision") {
      let bin = ""; for (let i = 0; i < image.length; i += 0x8000) bin += String.fromCharCode(...image.subarray(i, i + 0x8000));
      const r = await fetch(`https://vision.googleapis.com/v1/images:annotate?key=${encodeURIComponent(env.GOOGLE_VISION_API_KEY!)}`, { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ requests: [{ image: { content: btoa(bin) }, features: [{ type: "WEB_DETECTION", maxResults: 20 }], imageContext: { webDetectionParams: { includeGeoResults: false } } }] }) });
      if (!r.ok) return { status: "error", provider: p, matches: [], detail: `vision_${r.status}` };
      return { status: "ok", provider: p, matches: tidyMatches(parseVision(await r.json())) };
    }
    if (p === "serpapi_lens") {
      if (!signedUrl) return { status: "error", provider: p, matches: [], detail: "no_image_url" };
      const r = await fetch(`https://serpapi.com/search.json?engine=google_lens&type=exact_matches&url=${encodeURIComponent(signedUrl)}&api_key=${encodeURIComponent(env.SERPAPI_API_KEY!)}`);
      if (!r.ok) return { status: "error", provider: p, matches: [], detail: `serpapi_${r.status}` };
      return { status: "ok", provider: p, matches: tidyMatches(parseLens(await r.json())) };
    }
    const fd = new FormData(); fd.append("image_upload", new Blob([image]), "photo.jpg");
    const r = await fetch("https://api.tineye.com/rest/search/", { method: "POST", headers: { "x-api-key": env.TINEYE_API_KEY! }, body: fd });
    if (!r.ok) return { status: "error", provider: p, matches: [], detail: `tineye_${r.status}` };
    return { status: "ok", provider: p, matches: tidyMatches(parseTinEye(await r.json())) };
  } catch (e) { return { status: "error", provider: p, matches: [], detail: String(e).slice(0, 160) }; }
}

/** A 10-minute signed URL to a private upload (for providers that fetch the image themselves). */
export async function signedUploadUrl(env: { SUPABASE_URL: string; SUPABASE_SERVICE_ROLE_KEY: string }, path: string, seconds = 600): Promise<string | null> {
  const base = env.SUPABASE_URL.replace(/\/$/, ""); const k = env.SUPABASE_SERVICE_ROLE_KEY;
  const r = await fetch(`${base}/storage/v1/object/sign/uploads/${path}`, { method: "POST", headers: { apikey: k, authorization: `Bearer ${k}`, "content-type": "application/json" }, body: JSON.stringify({ expiresIn: seconds }) });
  if (!r.ok) return null; const j: any = await r.json(); return j?.signedURL ? `${base}/storage/v1${j.signedURL}` : null;
}

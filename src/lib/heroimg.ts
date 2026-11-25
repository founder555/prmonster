/**
 * Hero image checks. Real dimensions come from Microlink metadata when it has them, otherwise from the image header
 * read with image-size (first 64 KB, Range request). No pixel analysis: a hero is refused when it is tiny, a small
 * square (an icon), named like a favicon or logo, or a known site-builder default.
 */
import { imageSize } from "image-size";

export const HERO_MIN_SHORT = 400;
/** Site-builder defaults and placeholders (favicons, stock "logo" squares, theme demo images). */
const BUILDER_DEFAULT = [
  /assets\.squarespace\.com\/universal\//i, /default-favicon/i, /static\.wixstatic\.com\/media\/(?:[0-9a-f]{6}_)?(?:default|placeholder)/i,
  /static\.parastorage\.com/i, /\/wp-includes\/images\//i, /s\.w\.org\//i, /img1\.wsimg\.com\/isteam\/(?:stock|ip\/static)/i,
  /webflow\.com\/img\/(?:favicon|webclip)/i, /cdn\.shopify\.com\/shopifycloud\/(?:storefront|shopify)\/assets\/no-image/i,
  /gstatic\.com\/faviconV2/i, /google\.com\/s2\/favicons/i, /icons\.duckduckgo\.com/i, /placeholder|placehold\.co|via\.placeholder/i,
];
const ICONISH = /(?:^|[\/_.-])(?:favicon|apple-touch-icon|touch-icon|site-?icon|logo|logotype|icon|sprite|badge|avatar-default)(?:[\/_.@-]|\d|$)/i;

export type ImageFacts = { url: string; width?: number | null; height?: number | null; type?: string | null };
export type Verdict = { ok: boolean; reason: string; width: number | null; height: number | null };

export function judgeHero(img: ImageFacts): Verdict {
  const w = img.width ?? null, h = img.height ?? null; const u = String(img.url ?? "");
  const out = (ok: boolean, reason: string): Verdict => ({ ok, reason, width: w, height: h });
  if (!/^https:\/\//.test(u)) return out(false, "not_https");
  if (BUILDER_DEFAULT.some((re) => re.test(u))) return out(false, "builder_default");
  let path = u; try { path = new URL(u).pathname; } catch { /* keep */ }
  if (ICONISH.test(path)) return out(false, "icon_or_logo_name");
  if (/\.(?:ico|svg)(?:$|\?)/i.test(path) || /^(?:ico|svg|x-icon|vnd\.microsoft\.icon)$/i.test(String(img.type ?? ""))) return out(false, "icon_format");
  if (!w || !h) return out(false, "unknown_size");
  const short = Math.min(w, h), long = Math.max(w, h);
  if (short < HERO_MIN_SHORT) return out(false, "too_small");
  if (long / short < 1.15 && short < 600) return out(false, "square_icon");
  if (long / short > 4) return out(false, "strip");
  return out(true, "ok");
}

/** Reads width, height and format from the image header (image-size). */
export async function probeImage(url: string, timeoutMs = 6000): Promise<ImageFacts | null> {
  try {
    const r = await fetch(url, { headers: { range: "bytes=0-65535", "user-agent": "Mozilla/5.0 (compatible; PRmonsterBot/1.0)", accept: "image/avif,image/webp,image/*" }, signal: AbortSignal.timeout(timeoutMs) });
    if (!r.ok && r.status !== 206) return null;
    const ct = r.headers.get("content-type") ?? ""; if (ct && !/^image\//i.test(ct)) return null;
    // Read at most 512 KB whether or not the server honoured the range.
    const reader = r.body?.getReader(); if (!reader) return null; const parts: Uint8Array[] = []; let n = 0;
    while (n < 524_288) { const { value, done } = await reader.read(); if (done || !value) break; parts.push(value); n += value.byteLength; try { const buf = cat(parts, n); const d = imageSize(buf); if (d.width && d.height) { reader.cancel().catch(() => {}); return { url, width: d.width, height: d.height, type: d.type ?? null }; } } catch { /* need more bytes */ } }
    reader.cancel().catch(() => {});
    const d = imageSize(cat(parts, n)); return d.width && d.height ? { url, width: d.width, height: d.height, type: d.type ?? null } : null;
  } catch { return null; }
}
function cat(parts: Uint8Array[], n: number) { const b = new Uint8Array(n); let o = 0; for (const p of parts) { b.set(p, o); o += p.byteLength; } return b; }

/** Pixels an image keeps inside the hero frame (40:21, object-fit cover), so a wide image beats a tall one of the same size. */
export const frameArea = (w: number, h: number, ratio = 40 / 21) => Math.min(w, h * ratio) * Math.min(h, w / ratio);
/** The image that passes judgeHero and fills the hero frame best; a preferred url (the page's lead image) wins when it passes. */
export async function bestHero(cands: ImageFacts[], max = 10, prefer?: string | null): Promise<(ImageFacts & { verdict: Verdict }) | null> {
  return (await rankHeroes(cands, max, prefer))[0] ?? null;
}
/** Every image that passes judgeHero, best frame fill first (a preferred url first when it passes). */
export async function rankHeroes(cands: ImageFacts[], max = 10, prefer?: string | null): Promise<(ImageFacts & { verdict: Verdict })[]> {
  const seen = new Set<string>(); const list = cands.filter((c) => c?.url && !seen.has(c.url) && (seen.add(c.url), true)).slice(0, max);
  const facts = await Promise.all(list.map(async (c) => (c.width && c.height ? c : { ...c, ...((await probeImage(c.url)) ?? {}) })));
  const ok = facts.map((f) => ({ ...f, verdict: judgeHero(f) })).filter((f) => f.verdict.ok);
  ok.sort((a, b) => (a.url === prefer ? -1 : b.url === prefer ? 1 : 0) || frameArea(b.width!, b.height!) - frameArea(a.width!, a.height!));
  return ok;
}

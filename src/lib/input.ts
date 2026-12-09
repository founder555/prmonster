import { socialProfileInput } from "./social-input";

/** Intake validation (blueprint §4 A.2): normalize, reject private targets/unsupported schemes/oversized input. */
export type ScanInput = { kind: "url" | "name" | "work"; raw: string; normalized: string; host?: string };

const PRIVATE_HOST = /^(localhost|.*\.local|.*\.internal|.*\.localhost|metadata\.google\.internal)$/i;
function isPrivateIp(h: string): boolean {
  const v4 = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  if (h.includes(":")) return true; // reject raw IPv6 literals outright
  return false;
}

export function parseScanInput(rawIn: unknown): ScanInput | { error: string } {
  if (typeof rawIn !== "string") return { error: "input_required" };
  const raw = rawIn.trim().replace(/\s+/g, " ");
  if (raw.length < 2) return { error: "input_too_short" };
  if (raw.length > 300) return { error: "input_too_long" };
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f<>]/.test(raw)) return { error: "input_invalid_characters" };
  const looksUrl = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) || /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(raw);
  if (looksUrl) {
    let u: URL;
    try { u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`); } catch { return { error: "url_invalid" }; }
    if (u.protocol !== "https:" && u.protocol !== "http:") return { error: "url_scheme_unsupported" };
    if (u.username || u.password) return { error: "url_credentials_not_allowed" };
    if (u.port && !["80", "443"].includes(u.port)) return { error: "url_port_not_allowed" };
    const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (PRIVATE_HOST.test(host) || isPrivateIp(host) || !host.includes(".")) return { error: "url_private_target" };
    u.hash = ""; u.protocol = "https:";
    for (const k of [...u.searchParams.keys()]) if (/^utm_|^fbclid$|^gclid$/i.test(k)) u.searchParams.delete(k);
    // A social profile link becomes its canonical profile URL: tracking parameters (Instagram's ?hvrq=, ?igsh=, TikTok's
    // ?_t=, ?is_from_webapp=) and post paths after the handle are dropped, so the account is the subject (social-input.ts).
    const social = socialProfileInput(u.toString());
    if (social?.canonical) return { kind: "url", raw, normalized: social.canonical.replace(/\/$/, ""), host: host.replace(/^www\./, "") };
    return { kind: "url", raw, normalized: u.toString().replace(/\/$/, ""), host: host.replace(/^www\./, "") };
  }
  const words = raw.split(" ");
  return { kind: words.length <= 5 ? "name" : "work", raw, normalized: raw.toLowerCase() };
}

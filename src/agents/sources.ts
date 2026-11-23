/** URL canonicalization and story-family keys: syndicated copies are not separate wins (blueprint §4 C.5). */
export function canonicalize(url: string): { canonical: string; family: string; domain: string } {
  let u: URL; try { u = new URL(url); } catch { return { canonical: url, family: url, domain: "" }; }
  u.hash = ""; u.protocol = "https:"; u.hostname = u.hostname.toLowerCase().replace(/^(www|m|amp)\./, "");
  for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid|ref|cmp|mc_)/i.test(k)) u.searchParams.delete(k);
  let path = u.pathname.replace(/\/amp\/?$/, "/").replace(/\/+$/, "") || "/";
  u.pathname = path;
  const slug = path.split("/").filter(Boolean).pop() ?? "";
  const family = slug.length > 12 ? slug.replace(/[-_]\d{3,}$/, "").replace(/\.\w+$/, "").toLowerCase() : `${u.hostname}${path}`;
  return { canonical: u.toString(), family, domain: u.hostname };
}

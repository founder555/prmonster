/**
 * Dry run of the "Linked from your site" rule (exists.ts) without the Worker and without writing anything.
 * Input: the live ops dry run (POST /api/ops/profiles/:id?social=1&dry=1, current code) for each subject, plus
 * /api/ops/browse-test cf_browser renders. Keyless signals (oEmbed, plain fetch, YouTube page/RSS) run from here.
 * usage: npx tsx tools/own-site/dryrun.ts <dir with <name>.live.json and browse_*.json>
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { checkExists, ownSiteEligible, siteLinkProfile } from "../../src/agents/firm/exists.ts";
import { nameLike, type Read, type Platform } from "../../src/agents/firm/social.ts";

const dir = process.argv[2];
const browse = readdirSync(dir).filter((f) => f.startsWith("browse_")).map((f) => JSON.parse(readFileSync(`${dir}/${f}`, "utf8")));
const rows: any[] = [];
for (const [name, id] of [["tinyruins", "2d1d3786"], ["sam", "4e0b2636"], ["aloya", "b3e674b2"]]) {
  const d = JSON.parse(readFileSync(`${dir}/${name}.live.json`, "utf8"));
  const subj = { name: d.subject.name, aliases: d.subject.aliases ?? [] };
  const own = d.hits.filter((h: any) => h.found_via.includes("own_site_link"));
  const byPlat = new Map<Platform, Set<string>>();
  for (const h of own) { const s = siteLinkProfile(h.url); if (!("reject" in s)) byPlat.set(s.platform, new Set([...(byPlat.get(s.platform) ?? []), s.root])); }
  if (!own.length) rows.push({ subject: name, scan: id, site: d.subject.host, profile: "(no Facebook/Instagram/TikTok/YouTube/X link on the site)", existed: "-", signal: "-", accepted: "no", why: d.notes.join("; ") });
  for (const h of own) {
    const s = siteLinkProfile(h.url); if ("reject" in s) { rows.push({ subject: name, scan: id, profile: h.url, existed: "-", signal: "-", accepted: "no", why: s.reject }); continue; }
    const el = ownSiteEligible(s.platform, s.root, byPlat, nameLike(subj, s.handle, h.title));
    const prior: Read[] = [];
    if (h.read_via === "cf_browser" || h.read_via === "exa") prior.push({ url: s.root, title: h.title, text: h.sample ?? "", via: h.read_via, date: null, finalUrl: h.read_via === "exa" ? s.root : null });
    for (const b of browse.filter((b) => siteLinkProfile(b.url) && (siteLinkProfile(b.url) as any).root === s.root))
      prior.push({ url: b.url, title: b.title, text: b.sample ?? "", via: "cf_browser", date: null, status: b.blocked?.startsWith("http_") ? Number(b.blocked.slice(5)) : 200 });
    const e = el.ok ? await checkExists(s.platform, s.handle, s.root, { prior }) : null;
    rows.push({ subject: name, scan: id, site: d.subject.host, profile: s.root, eligible: el.why, existed: e ? (e.exists ? "yes" : "not proven") : "-", signal: e?.signal ?? "-",
      evidence: e?.evidence ?? null, accepted: e?.exists && el.ok ? "yes (own_site_link, Linked from your site)" : "no", why: e?.reason ?? el.why, checks: e?.checks ?? [] });
  }
}
writeFileSync(`${dir}/dryrun-result.json`, JSON.stringify(rows, null, 2));
for (const r of rows) console.log(`${r.subject} | ${r.profile} | existed: ${r.existed} | signal: ${r.signal} | accepted: ${r.accepted} | ${r.why}${r.checks?.length ? `\n    checks: ${r.checks.map((c: any) => `${c.via}: ${c.result}`).join(" || ")}` : ""}`);

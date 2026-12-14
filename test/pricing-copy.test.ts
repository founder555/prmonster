/**
 * Pricing copy (vision fix 5, Sam approved 2026-12-05; fix 6, Sam 2026-12-05 "Pro is more of everything. And faster."):
 * plans sell the whole ladder, never "pitches", "autonomous outreach" or "backlink campaigns"; Starter keeps every item type
 * but real journalist emails; Pro is "Everything in Starter, more of it, and faster". Every number in the plan copy comes
 * from src/lib/plan-caps.ts, and the caps there match the plan_limits seed. Prices stay Free / $25 / $100.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { homepage } from "../src/pages/home.gen.ts";
import { scanJs, scanPage, accountPage, paidPage, callbackPage, uiJs } from "../src/pages/ui.gen.ts";
import { v3Page } from "../src/pages/v3.gen.ts";
import { PLAN_CAPS } from "../src/lib/plan-caps.ts";
import { WORKSPACE_LIMITS } from "../src/lib/workspaces.ts";

const S = PLAN_CAPS.starter, P = PLAN_CAPS.pro;
const ST = `Listings, applications, articles, podcasts and stories drafted in your words, up to ${S.drafts_per_day} a day, ready to approve, plus profile upgrades and Placement Proof.`;
const PR = `Everything in Starter, more of it, and faster: up to ${P.drafts_per_day} a day and ${P.drafts_per_month} a month, worked twice a day and first in line, rapid reaction, AI-citation tracking, journalist emails drafted for you, and up to ${P.workspaces} workspaces.`;
assert.ok(homepage.includes(ST) && homepage.includes(PR), "homepage plan copy");
assert.ok(scanJs.includes(ST) && scanJs.includes(PR), "old scan flow tiers");
assert.ok(v3Page.includes(PR) && v3Page.includes(`up to ${S.drafts_per_day} a day`), "v3 plan copy");
assert.ok(homepage.includes("$25 <small>/ month</small>") && homepage.includes("$100 <small>/ month</small>"), "homepage prices");
assert.ok(homepage.includes("PRmonster turns your work into listings, applications, articles and stories, in your words."), "Shape step");

// Pro is more of everything, and faster: every cap higher, twice the runs, ahead in the queue.
assert.ok(P.drafts_per_day > S.drafts_per_day && P.drafts_per_month > S.drafts_per_month && P.brief_rewrites_per_day > S.brief_rewrites_per_day, "Pro caps higher");
assert.ok(P.workspaces > S.workspaces && P.desk_runs_per_day > S.desk_runs_per_day && P.queue_priority_s > S.queue_priority_s, "Pro more and faster");
assert.equal(P.desk_runs_per_day, 2, "copy says twice a day");
assert.deepEqual([WORKSPACE_LIMITS.starter, WORKSPACE_LIMITS.pro], [S.workspaces, P.workspaces], "workspaces from PLAN_CAPS");
// The plan_limits seed (Sam S1, S7) matches the constants the copy quotes.
const seed = readFileSync(new URL("../supabase/migrations/20261201000032_autodrafts.sql", import.meta.url), "utf8");
const row = (plan: string, key: string) => Number(new RegExp(`\\('${plan}','${key}','(\\d+)'`).exec(seed)?.[1]);
assert.equal(row("starter", "drafts_per_day"), S.drafts_per_day); assert.equal(row("pro", "drafts_per_day"), P.drafts_per_day);
assert.equal(row("starter", "drafts_per_month"), S.drafts_per_month); assert.equal(row("pro", "drafts_per_month"), P.drafts_per_month);
assert.equal(row("starter", "brief_rewrites_per_day"), S.brief_rewrites_per_day, "Starter rewrites from the seed");
const desks = readFileSync(new URL("../src/inngest/desks.ts", import.meta.url), "utf8");
assert.ok(/desk-pro-afternoon/.test(desks) && /priority: \{ run: PRO_PRIORITY_RUN \}/.test(desks), "Pro second run and queue priority wired");

// No pitch-narrowing copy anywhere customers see it.
const OLD = /backlink|autonomous outreach|pitches drafted|12 pitches|30 new places|weekly press pushes|ready to be pitched|drafted pitch|first pitch|every pitch|Pitcher|pitches it|pitch to |Before you pitch|journalists look for|Radar, pitches/i;
for (const [k, s] of Object.entries({ homepage, scanJs, scanPage, accountPage, paidPage, callbackPage, uiJs, v3Page }))
  assert.ok(!OLD.test(s.replace(/sifted\.eu\/pitch-your-story/g, "")), `${k}: old pitch or plan copy: ${(OLD.exec(s) ?? [])[0]}`);
for (const s of [scanPage, accountPage, paidPage]) if (s.includes('id="pay-lede"')) {
  assert.ok(s.includes("Listings, applications, articles, podcasts and stories drafted in your words, ready to approve") && s.includes("Everything in Starter, more of it, and faster"), "paywall plans");
  assert.ok(s.includes(`Up to ${S.drafts_per_day} a day, ${S.drafts_per_month} a month`) && s.includes(`Up to ${P.drafts_per_day} a day, ${P.drafts_per_month} a month`) && s.includes(`Up to ${P.workspaces} workspaces`) && s.includes("Worked twice a day, first in line"), "paywall numbers from PLAN_CAPS");
  assert.ok(s.includes("<span>Rapid reaction</span>") && s.includes("<span>AI-citation tracking</span>") && !s.includes("<li><li>"), "paywall Pro names rapid reaction and AI-citation tracking");
  assert.ok(s.includes("$25<small>/ month</small>") && s.includes("$100<small>/ month</small>"), "paywall prices"); }
assert.ok(v3Page.includes("Places checked for you, new ones as they open"), "upgrade sheet without counts");
assert.ok(v3Page.includes("Ready to be featured?"), "scan brief readiness row");
assert.ok(v3Page.includes(`Up to ${P.drafts_per_day} a day, worked twice a day, rapid reaction, AI-citation tracking, journalist drafts too.`), "upgrade sheet Pro line from PLAN_CAPS");
assert.ok(!/[\u2014\u2013]/.test(v3Page.replace(/<style[\s\S]*?<\/style>/g, "")), "no em or en dash in the scan flow copy");
// Sam, 2026-12-05: rapid reaction and AI-citation tracking are part of the product being built, so Pro names them. Every
// feature named in plan copy that does not run yet must sit in the HANDOFF launch gate, which blocks public launch.
assert.ok(accountPage.includes("with rapid reaction and AI-citation tracking"), "account Pro line");
const handoff = readFileSync(new URL("../docs/HANDOFF.md", import.meta.url), "utf8");
const g0 = handoff.indexOf("## Launch gate"), gate = handoff.slice(g0, handoff.indexOf("\n## ", g0 + 5));
assert.ok(g0 > 0 && gate.length > 20, "HANDOFF has a Launch gate section");
for (const f of ["Rapid reaction", "AI-citation tracking", "Placement Proof"]) assert.ok(gate.includes(f), `launch gate lists ${f}`);
for (const [k, s] of Object.entries({ homepage, v3Page, scanJs })) for (const f of ["rapid reaction", "AI-citation tracking"])
  assert.ok(new RegExp(f, "i").test(s), `${k} names ${f}`);
console.log("pricing-copy.test: ok");

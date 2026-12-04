/**
 * Pricing copy (vision fix 5, Sam approved 2026-12-05): plans sell the whole ladder, never "pitches", "autonomous outreach"
 * or "backlink campaigns"; no unsourced counts in the scan upgrade sheet; prices stay Free / $25 / $100.
 */
import assert from "node:assert/strict";
import { homepage } from "../src/pages/home.gen.ts";
import { scanJs, scanPage, accountPage, paidPage } from "../src/pages/ui.gen.ts";
import { v3Page } from "../src/pages/v3.gen.ts";

const ST = "Listings, applications and stories drafted in your words, ready to approve, plus profile upgrades and Placement Proof.";
const PR = "Everything in Starter, plus articles, rapid reaction, podcasts, journalists and AI-citation tracking.";
assert.ok(homepage.includes(ST) && homepage.includes(PR), "homepage plan copy");
assert.ok(homepage.includes("$25 <small>/ month</small>") && homepage.includes("$100 <small>/ month</small>"), "homepage prices");
for (const [k, s] of Object.entries({ homepage, scanJs, scanPage, accountPage, paidPage, v3Page }))
  assert.ok(!/backlink campaign|autonomous outreach|pitches drafted|12 pitches|30 new places|weekly press pushes/i.test(s), `${k}: old plan copy`);
for (const s of [scanPage, accountPage, paidPage]) if (s.includes('id="pay-lede"')) {
  assert.ok(s.includes("Listings, applications and stories drafted in your words, ready to approve") && s.includes("Articles and rapid reaction") && s.includes("Podcasts and journalists"), "paywall plans");
  assert.ok(s.includes("$25<small>/ month</small>") && s.includes("$100<small>/ month</small>"), "paywall prices"); }
assert.ok(v3Page.includes("Places checked for you, new ones as they open"), "upgrade sheet without counts");
assert.ok(!/\u2014/.test(v3Page.replace(/<style[\s\S]*?<\/style>/g, "")), "no em dash in the scan flow copy");
console.log("pricing-copy.test: ok");

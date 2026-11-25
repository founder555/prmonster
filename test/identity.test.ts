import assert from "node:assert/strict";
import { clusterIdentities, nameRelation } from "../src/agents/firm/identity-cluster";
import { canonicalize } from "../src/agents/sources";

// Name variants
assert.equal(nameRelation("Samuel Adu-Berekorang", "Samuel Adu Berekorang"), "same");
assert.equal(nameRelation("Samuel Adu", "Samuel Adu Berekorang"), "variant");
assert.equal(nameRelation("Samuel Aduberekorang", "Samuel Adu Berekorang"), "same");
assert.equal(nameRelation("Sámuel Adu-Berekorang", "samuel adu berekorang"), "same");
assert.equal(nameRelation("Samuel Adu", "Samuel Boateng"), "none");
assert.equal(nameRelation("Samuel", "Samuel Adu"), "none");
assert.equal(canonicalize("https://en.m.wikipedia.org/wiki/Rubin_Colwill").canonical, canonicalize("https://en.wikipedia.org/wiki/Rubin_Colwill/").canonical);

// a0ce5ff3: five pages about the one footballer become one option.
const foot = clusterIdentities([
  { url: "https://en.m.wikipedia.org/wiki/Rubin_Colwill", name: "Rubin Colwill", what: "Welsh professional footballer, attacking midfielder for Cardiff City", role: "footballer", org: "Cardiff City", place: "Wales", born: "27 April 2002", qid: "Q105480896" },
  { url: "https://the72.co.uk/2026/11/24/cardiff-city-opinion-rubin-colwill-thriving-once-again/", name: "Rubin Colwill", what: "Cardiff City midfielder", role: "midfielder", org: "Cardiff City", place: "Cardiff" },
  { url: "https://www.fotmob.com/players/1227324/rubin-colwill", name: "Rubin Colwill", what: "Cardiff City, Wales", role: "footballer", org: "Cardiff City", place: "Wales", born: "Apr 27, 2002", image: "https://images.fotmob.com/image_resources/playerimages/1227324.png" },
  { url: "https://www.transfermarkt.co.uk/rubin-colwill/profil/spieler/626474", name: "Rubin Colwill", what: "#10 Cardiff", role: "attacking midfield", org: "Cardiff City", born: "27/04/2002" },
  { url: "https://www.goal.com/en-gh/player/r-colwill/15xnepk8x55h1a46mq7t14tbe", name: "R. Colwill", what: "Midfielder, Wales", role: "midfielder", org: "", place: "Wales", born: "27/04/2002" },
]);
assert.equal(foot.length, 1, JSON.stringify(foot.map((o) => [o.name, o.urls.length, o.why])));
assert.equal(foot[0].members, 5); assert.equal(foot[0].name, "Rubin Colwill");

// Sam: variants at the same company merge; a namesake elsewhere stays apart.
const sam = clusterIdentities([
  { url: "https://aloya.cy/about", name: "Samuel Adu-Berekorang", what: "Founder of Aloya", role: "founder", org: "Aloya", place: "Nicosia, Cyprus" },
  { url: "https://cy.linkedin.com/in/samuel-adu", name: "Samuel Adu", what: "Founder at Aloya CY", role: "Founder", org: "Aloya CY", place: "Nicosia", text: "Founder at Aloya. aloya.cy" },
  { url: "https://stauniverse.tech/", name: "Samuel Adu Berekorang", what: "Founder, STA Universe", role: "founder", org: "STA Universe", place: "Cyprus" },
  { url: "https://www.example-ghana.com/samuel-adu", name: "Samuel Adu", what: "Accountant in Kumasi", role: "accountant", org: "Kumasi Metro", place: "Kumasi, Ghana", born: "1980" },
]);
const aloya = sam.find((o) => o.urls.includes("https://aloya.cy/about"))!;
assert.ok(aloya.urls.includes("https://cy.linkedin.com/in/samuel-adu"), JSON.stringify(sam));
assert.ok(!aloya.urls.includes("https://www.example-ghana.com/samuel-adu"));
assert.ok(aloya.aliases.includes("Samuel Adu"));
// Same name, nothing shared: never merged on the name alone.
assert.equal(clusterIdentities([{ url: "https://a.com/x", name: "Jane Doe", what: "" }, { url: "https://b.com/y", name: "Jane Doe", what: "" }]).length, 2);
// Conflicting birth years never merge.
assert.equal(clusterIdentities([{ url: "https://a.com/x", name: "Jane Doe", what: "", org: "Acme", born: "1970" }, { url: "https://b.com/y", name: "Jane Doe", what: "", org: "Acme", born: "1999" }]).length, 2);
console.log("identity ok", sam.map((o) => `${o.name} [${o.members}] ${o.why.join("; ")}`));
import { asksIdentity } from "../src/agents/firm/runtime";
assert.ok(asksIdentity("Are you Rubin Colwill, the Welsh footballer born 27 April 2002? Or are you a different Rubin Colwill?", ["Rubin Colwill"]));
assert.ok(!asksIdentity("Are you open to speaking with journalists about your recovery?", ["Rubin Colwill"]));
assert.ok(!asksIdentity("Which Instagram, X or TikTok accounts are officially yours?", ["Rubin Colwill"]));
console.log("asksIdentity ok");
import { dedupeEvidence } from "../src/agents/firm/score";
const ev = (url: string, section: string, passage: string) => ({ section, claim: "c", supporting_passage: passage, sources: { url } });
const dd = dedupeEvidence([ev("https://en.m.wikipedia.org/wiki/X", "presence", "X is a Welsh footballer who plays for Cardiff City"), ev("https://en.wikipedia.org/wiki/X", "presence", "X is a Welsh footballer who plays for Cardiff City"),
  ev("https://cy.linkedin.com/in/samuel-adu", "presence", "Founder at Aloya, building travel software in Nicosia"), ev("https://www.linkedin.com/in/samuel-adu/", "presence", "Founder at Aloya, building travel software in Nicosia"),
  ev("https://a.com/1", "work", "Built the first booking engine for Cyprus agencies in 2025"), ev("https://a.com/1", "metric", "Built the first booking engine for Cyprus agencies in 2025")]);
assert.equal(dd.length, 4); console.log("dedupe ok");
// 95b86f87 (Sam's live scan): the product on two sites is one option; his GitHub joins him through the organisation it names.
const live = clusterIdentities([
  { url: "https://samueladuberekorang.link/", name: "Samuel Adu-Berekorang", what: "Self-taught developer working in AI and Web3.", role: "developer, founder", org: "StaUniverse; StaNetwork; StaGreen", place: "" },
  { url: "https://dreyv.com/about", name: "dreyv", what: "Non-custodial treasury workspace for teams on Solana.", role: "", org: "", place: "" },
  { url: "https://github.com/programmeradu", name: "Samuel Adu-Berekorang", what: "GitHub user with repositories including StaGreen.", role: "developer", org: "", place: "" },
  { url: "https://app.foundance.org/projects/12619", name: "dreyv", what: "Non-custodial treasury workspace for teams on Solana.", role: "", org: "", place: "" },
], 5, "Samuel Adu-Berekorang");
assert.equal(live.length, 2, JSON.stringify(live.map((o) => [o.name, o.urls, o.why])));
console.log("live cluster ok", live.map((o) => `${o.name} [${o.members}] ${o.why.join("; ")}`));

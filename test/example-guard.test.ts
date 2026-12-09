import assert from "node:assert/strict";
import { groundExample, scanSupport, supportText, backed } from "../src/agents/firm/example-guard";
import { oneLineProblem, settleOneLine } from "../src/agents/firm/one-line";

// ---- Scan 22615bce (@domacjon, 2026-12-09): the real findings. None states a city; one post is in Greek.
const EV = [
  { claim: 'The X account @domacjon uses the display name "brey", joined in March 2022, and actively posts about AI agents, crypto/Solana, tech, and startups.', supporting_passage: "brey\n@domacjon\n Joined March 2022\nTweets\n2.3K", entity_match: "matched", verification: "supported" },
  { claim: "The X profile for @domacjon displays the name brey, joined in March 2022, and has 38 followers and 2.3K tweets with no bio, location, or website link.", supporting_passage: "# brey\n\n@domacjon", entity_match: "matched", verification: "supported" },
  { claim: "brey expressed annoyance regarding users placing links in their bio.", supporting_passage: "Είναι τόσο εκνευριστικό που έχετε όλοι links στο bio σας. Είχα αρχίσει να το απολαμβάνω το ελληνικό Twitter.", entity_match: "matched", verification: "supported" },
  { claim: "brey actively posts about Solana and stablecoin settlements compared to traditional card payment networks.", supporting_passage: "Solana clears in few ms for a fraction of a cent. Card networks clear in two days for 30x the fee.", entity_match: "matched", verification: "supported" },
  { claim: "Someone else lives in Athens.", supporting_passage: "Athens", entity_match: "namesake", verification: "contradicted" },
];
const sup = scanSupport(EV, ["domacjon"]);
const g = groundExample("I'm Brey, a developer in Athens building a Solana stablecoin checkout that lets small online shops skip 2.9% card fees.", sup, "text");
assert.equal(g.text, "I'm Brey, a developer in [your city] building a Solana stablecoin checkout that lets small online shops skip [your figure]% card fees.");
assert.deepEqual(g.removed.map((r) => r.kind).sort(), ["figure", "location"]);
assert.ok(!/Athens/.test(g.text), "a namesake or contradicted row never backs a specific");
// Backed specifics stay: the name and Solana are in matched findings.
assert.ok(/I'm Brey/.test(g.text) && /Solana/.test(g.text));

// ---- Unsupported name, employer, nationality, age become blanks; backed ones stay.
const s2 = supportText(["Ana Ruiz is a designer at Figma based in Lagos, Nigeria."]);
assert.equal(groundExample("I'm Ana Ruiz, a designer at Figma based in Lagos, Nigeria.", s2).text, "I'm Ana Ruiz, a designer at Figma based in Lagos, Nigeria.");
assert.equal(groundExample("I'm Maria, a developer at Google in Berlin.", s2).text, "I'm [your name], a developer at [your company] in [your city].");
assert.equal(groundExample("I'm a Greek developer from Thessaloniki.", s2).text, "I'm a [your nationality] developer from [your city].");
assert.equal(groundExample("I'm an Italian founder.", s2).text, "I'm an [your nationality] founder.");
assert.equal(groundExample("I'm a 24-year-old founder.", s2).text, "I'm a [your age] founder.");
assert.equal(groundExample("I'm 31 and run a bakery.", s2).text, "I'm [your age] and run a bakery.");
// Months, quarters and common words after "in" are not places; lowercase phrases are never touched.
assert.equal(groundExample("We launched in March 2026 and grew in Q3.", s2).text, "We launched in March 2026 and grew in Q3.");
assert.equal(groundExample("A developer at small shops in the city.", s2).text, "A developer at small shops in the city.");
assert.equal(groundExample("A Fintech founder.", s2).text, "A Fintech founder.");
// A number question keeps its illustrative count; a text example's unsupported money becomes a blank.
assert.equal(groundExample("About 120 paying teams", s2, "number").text, "About 120 paying teams");
assert.equal(groundExample("We raised $2M last year.", s2, "text").text, "We raised [your amount] last year.");
assert.equal(groundExample("https://github.com/you/project", s2, "url").text, "https://github.com/you/project");
assert.ok(backed("Lagos, Nigeria", s2) && !backed("Athens", sup));
// Accents and case do not matter for support.
assert.ok(backed("Zürich", supportText(["based in zurich"])));

// ---- one_line must agree with the evidence (Fix 2).
assert.ok(oneLineProblem("An X account with no publicly available profile details.", 3));
assert.ok(oneLineProblem("A person with no public information available", 2));
assert.ok(oneLineProblem("Unknown subject", 1));
assert.equal(oneLineProblem("An X account with no publicly available profile details.", 0), null, "no findings: the line may say so");
assert.equal(oneLineProblem("A Cyprus ride-hailing app for tourists and locals", 5), null);
const summary = '@domacjon ("brey") has posted about 2.3K times since March 2022 on AI agents, Solana payments and startups. The profile lacks a bio, location and link, and nothing outside X mentions it.';
const fixed = settleOneLine("An X account with no publicly available profile details.", { summary, findings: 9, identityClaims: [] });
assert.equal(fixed, '@domacjon ("brey") has posted about 2.3K times since March 2022 on AI agents, Solana payments and startups.');
assert.equal(settleOneLine("A Cyprus ride-hailing app", { summary, findings: 9, identityClaims: [] }), "A Cyprus ride-hailing app", "a good line is kept");
// No summary (editor failed): the first identity claim stands in, trimmed; dashes never reach customer copy.
assert.equal(settleOneLine("No details available", { summary: null, findings: 2, identityClaims: ["The X account @domacjon uses the display name \u201cbrey\u201d \u2014 and posts about AI agents."] }),
  "The X account @domacjon uses the display name \u201cbrey\u201d, and posts about AI agents.");
// A long summary sentence is cut at a clause boundary, never mid-word.
const long = settleOneLine("no information", { summary: "Brey builds a Solana checkout for small online shops in many markets and also writes weekly threads on agents, stablecoins, payments, growth and fundraising for builders. Second.", findings: 2, identityClaims: [] });
assert.ok(long.split(" ").length <= 25 && !/[,\s]$/.test(long), long);
console.log("example-guard tests passed");

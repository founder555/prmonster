import assert from "node:assert/strict";
import { identityOptions, subjectIsPerson, type RawIdentity } from "../src/agents/firm/identity-cluster";

// Scan 4e0b2636 ("Samuel Adu-Berekorang", 2026-11-26): the eight results the identity desk described. Six pages are Sam;
// dreyv (his product) appeared as a second "Which one is you?" option. Texts are short extracts of the live pages.
const DREYV_ABOUT = "dreyv (pronounced drave) is a non-custodial treasury workspace for Solana DAOs. Samuel Adu-Berekorang builds dreyv from Nicosia. He works on developer tools for AI agents and onchain finance. Samuel on LinkedIn https://www.linkedin.com/in/samueladuberekorangx";
const SAM_SITE = "Samuel Adu-Berekorang AI & Web 3.0 Dev | Self-Taught | Innovator, StaUniverse | StaNetwork | StaGreen https://github.com/programmeradu https://www.linkedin.com/in/samueladuberekorangx";
const raw = (types: boolean): RawIdentity[] => [
  { url: "https://samueladuberekorang.link/", name: "Samuel Adu-Berekorang", what: "Self-taught developer working in AI and Web3.", role: "developer, founder", org: "StaUniverse; StaNetwork; StaGreen", place: "Remote", text: SAM_SITE, ...(types ? { type: "person" as const } : {}) },
  { url: "https://dreyv.com/about", name: "dreyv", what: "Non-custodial treasury workspace for teams on Solana.", role: "", org: "", place: "Nicosia, Cyprus", text: DREYV_ABOUT, ...(types ? { type: "product" as const } : {}) },
  { url: "https://cy.linkedin.com/in/samueladuberekorangx", name: "Samuel Adu-Berekorang", what: "Founder building AI and Web3 products in Cyprus.", role: "founder", org: "StaUniverse", place: "Cyprus", text: "Samuel Adu-Berekorang. StaUniverse. Nicosia", ...(types ? { type: "person" as const } : {}) },
  { url: "https://github.com/programmeradu", name: "Samuel Adu-Berekorang", what: "GitHub user with repositories including StaGreen.", role: "developer", org: "", place: "", text: "programmeradu Samuel Adu-Berekorang StaGreen samueladuberekorang.link", ...(types ? { type: "person" as const } : {}) },
  { url: "https://app.foundance.org/projects/12619", name: "dreyv", what: "Non-custodial treasury workspace for teams on Solana.", role: "", org: "", place: "", text: "dreyv. Non-custodial treasury workspace for teams on Solana. dreyv.com", ...(types ? { type: "organisation" as const } : {}) },
  { url: "https://foundersbase.com/me/Algorithmx", name: "Samuel Adu", what: "Founder profile, StaUniverse.", role: "founder", org: "StaUniverse", place: "", text: "Samuel Adu founder StaUniverse", ...(types ? { type: "person" as const } : {}) },
  { url: "https://himalayas.app/@samueladu-berekorang", name: "Samuel Adu-Berekorang", what: "Developer profile.", role: "developer", org: "StaUniverse", place: "", text: "Samuel Adu-Berekorang developer StaUniverse", ...(types ? { type: "person" as const } : {}) },
  { url: "https://www.linkedin.com/posts/samueladuberekorangx_web3-blockchain-cofounder-activity-7414128494487531520-nvkC", name: "Samuel Adu-Berekorang", what: "LinkedIn post on Web3 and a cofounder search.", role: "founder", org: "StaUniverse", place: "", text: "Samuel Adu-Berekorang StaUniverse web3 cofounder", ...(types ? { type: "person" as const } : {}) },
];

// Person subject (identity classifier kind=person): dreyv is never a "you" option; it rides on Sam's option as related evidence.
const p = identityOptions(raw(true), { kind: "person", input: "Samuel Adu-Berekorang" });
assert.equal(p.person, true);
assert.ok(!p.options.some((o) => /dreyv/i.test(o.name) || o.urls.some((u) => u.includes("dreyv") || u.includes("foundance"))), JSON.stringify(p.options.map((o) => [o.name, o.urls])));
assert.equal(p.options.length, 1, JSON.stringify(p.options.map((o) => [o.name, o.urls])));
assert.equal(p.options[0].members, 6);
assert.equal(p.options[0].related?.length, 1);
assert.equal(p.options[0].related?.[0].name, "dreyv");
assert.deepEqual(p.options[0].related?.[0].urls.sort(), ["https://app.foundance.org/projects/12619", "https://dreyv.com/about"]);
assert.match(p.options[0].related![0].why, /names Samuel Adu-Berekorang/);
console.log("4e0b2636 person stop ok:", p.options.map((o) => `${o.name} [${o.members}]`), "related:", p.options[0].related!.map((r) => `${r.name} (${r.type}; ${r.why})`));

// Classifier unsure (kind unknown): the typed results decide (6 people vs 2 things) -> person; same result.
assert.equal(subjectIsPerson("unknown", raw(true), "Samuel Adu-Berekorang"), true);
assert.equal(identityOptions(raw(true), { kind: "unknown", input: "Samuel Adu-Berekorang" }).options.length, 1);
// Results without a type (older stored data): a candidate carrying none of the typed name is not a person option.
const u = identityOptions(raw(false), { kind: "person", input: "Samuel Adu-Berekorang" });
assert.ok(!u.options.some((o) => /dreyv/i.test(o.name))); assert.equal(u.options[0].related?.[0]?.name, "dreyv");
// A product nobody links to is set aside, not shown.
const lone = identityOptions([...raw(true), { url: "https://other.app/", name: "Orbitly", what: "A note app.", type: "product", text: "Orbitly notes" }], { kind: "person", input: "Samuel Adu-Berekorang" });
assert.equal(lone.options.length, 1); assert.equal(lone.set_aside.map((x) => x.name).join(), "Orbitly");
// Business subject: behaviour unchanged (the product is an option of its own).
const biz = identityOptions(raw(true), { kind: "company", input: "dreyv" });
assert.equal(biz.person, false); assert.ok(biz.options.some((o) => o.name === "dreyv"));
// Two real namesakes (both people) stay two options for a person subject.
const two = identityOptions([raw(true)[0], { url: "https://www.example-ghana.com/samuel-adu", name: "Samuel Adu-Berekorang", what: "Accountant in Kumasi", role: "accountant", org: "Kumasi Metro", place: "Kumasi, Ghana", born: "1980", type: "person" }], { kind: "person", input: "Samuel Adu-Berekorang" });
assert.equal(two.options.length, 2);
console.log("identity person/business ok");

import assert from "node:assert/strict";
import { parseLens, parseTinEye, parseVision, reverseImageSearch, reverseProvider, tidyMatches } from "../src/lib/reverse";
// Off by default: no key, no flag, no call.
assert.equal(reverseProvider({}), null); assert.equal(reverseProvider({ GOOGLE_VISION_API_KEY: "k" }), null);
assert.equal(reverseProvider({ REVERSE_IMAGE_ENABLED: "true", SERPAPI_API_KEY: "k" }), "serpapi_lens");
const r = await reverseImageSearch({}, new Uint8Array(4), null); assert.equal(r.status, "not_configured"); assert.ok(r.key_needed?.length);
// Vision: pages with matching images only (visually similar images ignored); one page per site, stock sites out.
const v = parseVision({ responses: [{ webDetection: { pagesWithMatchingImages: [{ url: "https://cy.linkedin.com/in/x", pageTitle: "<b>Samuel</b> Adu", fullMatchingImages: [{ url: "https://media.licdn.com/a.jpg" }] },
  { url: "https://www.shutterstock.com/image/1" }, { url: "https://cy.linkedin.com/in/x/details" }, { url: "https://foundersbase.com/me/Algorithmx", partialMatchingImages: [{ url: "https://f.com/p.jpg" }] }],
  visuallySimilarImages: [{ url: "https://someone-else.com/lookalike.jpg" }] } }] });
const t = tidyMatches(v); assert.deepEqual(t.map((m) => m.page_url), ["https://cy.linkedin.com/in/x", "https://foundersbase.com/me/Algorithmx"]); assert.equal(t[0].page_title, "Samuel Adu"); assert.equal(t[1].match, "partial");
assert.equal(parseLens({ exact_matches: [{ link: "https://a.com/p", title: "A", image: "https://a.com/i.jpg" }], visual_matches: [{ link: "https://b.com" }] }).length, 1);
assert.equal(parseTinEye({ results: { matches: [{ backlinks: [{ backlink: "https://c.com/x", url: "https://c.com/i.jpg" }] }] } })[0].page_url, "https://c.com/x");
console.log("reverse tests passed");

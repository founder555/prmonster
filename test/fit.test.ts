import assert from "node:assert/strict";
import { validRatings, type FitPlace } from "../src/agents/firm/fit.ts";
const P = (id: string, url: string): FitPlace => ({ id, name: id, url, category: "podcast", fit_reason: "x", how_to: null, fees: null, deadline_at: null, found_by: "press_scout" });
const batch = [P("a", "https://a.com"), P("b", "https://b.com"), P("c", "https://c.com")];
const pages = { "https://a.com": "page a", "https://b.com": "page b" };
const r = validRatings(batch, pages, { ratings: [
  { id: "a", keep: true, fit_score: 5, reason: "Takes Cyprus startups, free form." },
  { id: "a", keep: true, fit_score: 1, reason: "duplicate rating ignored" },
  { id: "b", keep: true, fit_score: 7, reason: "out of range" },
  { id: "c", keep: true, fit_score: 5, reason: "Strong fit per the note." },
  { id: "zzz", keep: true, fit_score: 3, reason: "not in this batch" },
  { id: "b", keep: "yes", fit_score: 3, reason: "keep must be boolean" } ] });
assert.deepEqual(r.map((x) => x.id), ["a", "c"]);
assert.equal(r[0].fit_score, 5); assert.equal(r[0].basis, "page");
assert.equal(r[1].fit_score, 3, "no page read: capped at 3"); assert.equal(r[1].basis, "team_notes"); assert.match(r[1].reason, /could not be read/);
assert.deepEqual(validRatings(batch, pages, "garbage"), []);
console.log("fit ok");

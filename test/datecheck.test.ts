import assert from "node:assert/strict";
import { clock, dateBlock, dateProblems } from "../src/lib/datecheck";

const c = clock(new Date("2026-11-26T10:00:00Z"), "IE");
assert.equal(c.tz, "Europe/Dublin"); assert.equal(c.today, "2026-11-26"); assert.equal(c.weekday, "Thursday");
assert.equal(clock(new Date("2026-11-26T10:00:00Z"), null).tz, "UTC");
assert.match(dateBlock(c), /Thursday 26 November 2026/); assert.match(dateBlock(c), /28 August 2026/);
// Scan 4e0b2636, interviewer question (2026-11-26): "before March 2026 ends" is in the past.
const bad = "Has anything happened with Keystone OS since late August 2026, or is something coming before March 2026 ends? Examples include a launch, pilot, user count, grant, funding or co-founder hire.";
assert.equal(dateProblems(bad, c).length, 1); assert.match(dateProblems(bad, c)[0], /March 2026.*already past/);
const flagged: [string, RegExp][] = [
  ["Did you launch between June 2027 and March 2026?", /ends before it starts/],
  ["Since 2027, how many users have you had?", /in the future/],
  ["Is anything planned for 2025?", /already past/],
  ["What launches by the end of January 2026?", /already past/],
];
for (const [t, re] of flagged) assert.ok(dateProblems(t, c).some((x) => re.test(x)), `${t} -> ${JSON.stringify(dateProblems(t, c))}`);
const fine = [
  "Has anything happened since late August 2026, or is something planned before 31 March 2027?",
  "Has anything happened in the last 90 days, or is anything coming in the next three months?",
  "Did you raise money before March 2026?", "Will you speak at an event in June 2027?",
  "Are you the footballer born 27 April 2002?", "Which Instagram, X, or TikTok accounts are officially yours?",
];
for (const t of fine) assert.deepEqual(dateProblems(t, c), [], t);
console.log("datecheck ok");

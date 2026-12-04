/**
 * Name casing (src/lib/names.ts) and its browser copy in web/v3/index.html (PM_NAMES block): the same answers.
 * The bug: "samuel Adu-Berekorang" on the scan screen (a sentence that began with the name had its first letter lowercased).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { displayInput, joinLead, nameKey, personName } from "../src/lib/names.ts";

const cases: [string, string][] = [
  ["samuel Adu-Berekorang", "Samuel Adu-Berekorang"],
  ["samuel adu-berekorang", "Samuel Adu-Berekorang"],
  ["sandra anabelle sukovska", "Sandra Anabelle Sukovska"],
  ["ludwig van beethoven", "Ludwig van Beethoven"],
  ["Ursula von der Leyen", "Ursula von der Leyen"],
  ["ursula von der leyen", "Ursula von der Leyen"],
  ["maria de la cruz", "Maria de la Cruz"],
  ["o'neill", "O'Neill"],
  ["leonardo da vinci", "Leonardo da Vinci"],
  ["Rubin Colwill", "Rubin Colwill"],
  ["McKenna", "McKenna"],
  ["DeShawn jones", "DeShawn Jones"],
  ["giovanni d'angelo", "Giovanni d'angelo"],
  ["  ", "  "],
];
for (const [i, o] of cases) assert.equal(personName(i), o, i);
assert.equal(nameKey("Samuel Adu-Berekorang"), nameKey("samuel adu berekorang"));
assert.equal(nameKey("Zoë"), "zoe");

// displayInput: links and domains untouched, names capitalized
assert.equal(displayInput("aloya.cy"), "aloya.cy");
assert.equal(displayInput("https://www.tinyruins.com/"), "https://www.tinyruins.com/");
assert.equal(displayInput("samuel Adu-Berekorang"), "Samuel Adu-Berekorang");

// joinLead: never lowercases a name at the start of the sentence
assert.equal(joinLead("Samuel Adu Berekorang", "Samuel Adu-Berekorang builds tools for founders."), "Samuel Adu-Berekorang builds tools for founders.");
assert.equal(joinLead("Aloya CY", "Aloya CY is known only through its own pages."), "Aloya CY is known only through its own pages.");
assert.equal(joinLead("Aloya CY", "Known only through its own pages."), "Aloya CY, known only through its own pages.");
assert.equal(joinLead("Samuel Adu-Berekorang", "Samuel builds in public."), "Samuel Adu-Berekorang, Samuel builds in public.");
assert.equal(joinLead("Aloya CY", ""), "Aloya CY");

// the browser copy agrees
const html = fs.readFileSync(new URL("../web/v3/index.html", import.meta.url), "utf8");
const m = html.match(/var PM_NAMES = (\(function \(\) \{[\s\S]*?\}\)\(\));/);
assert.ok(m, "PM_NAMES block in web/v3/index.html");
const B = new Function(`return ${m![1]}`)() as { personName: (s: string) => string; joinLead: (a: string, b: string) => string; nameKey: (s: string) => string };
for (const [i, o] of cases) assert.equal(B.personName(i), o, "browser " + i);
for (const [a, b] of [["Samuel Adu Berekorang", "Samuel Adu-Berekorang builds tools."], ["Aloya CY", "Known only through its own pages."], ["Samuel Adu-Berekorang", "Samuel builds in public."], ["X", ""]])
  assert.equal(B.joinLead(a, b), joinLead(a, b), "browser joinLead " + b);
assert.ok(!/samuel Adu/.test(B.joinLead("Samuel Adu Berekorang", "Samuel Adu-Berekorang builds tools.")));
console.log("names.test: ok");

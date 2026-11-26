import assert from "node:assert/strict";
import { detectCountry, countryZone, resolvePlace } from "../src/lib/locate";
import { clock, tzFor } from "../src/lib/datecheck";

// 4e0b2636: GitHub "Location: nicosia, cyprus", LinkedIn "Nicosia, Cyprus (CY)", Himalayas "Cyprus", Foundersbase "Larnaca, Cyprus".
const sam = detectCountry([
  { url: "https://github.com/programmeradu", text: "- Login: programmeradu\n- Company: @stapolar \n- Location: nicosia, cyprus\n- Blog: https://samueladuberekorang.com" },
  { url: "https://cy.linkedin.com/in/samueladuberekorangx", text: "# Samuel Adu\n\nFounder at StaUniverse | Building Foundational Platforms\n\nNicosia, Cyprus (CY)\n\n500 connections" },
  { url: "https://himalayas.app/@samueladu-berekorang", text: "# Samuel Adu-Berekorang\n\nSeasoned software engineer.\n\nCyprus" },
  { url: "https://foundersbase.com/startup/1293", text: "# Keystone OS\n\nLarnaca, Cyprus\n\n## Overview" },
]);
assert.equal(sam.country, "CY"); assert.equal(sam.tz, "Asia/Nicosia"); assert.equal(sam.city, "Nicosia");
// No explicit statement (a footballer's club pages): unknown, never guessed.
assert.equal(detectCountry([{ url: "https://www.cardiffcityfc.co.uk/player/226", text: "Rubin has been at the Club since the age of eight, and made his First Team debut for the Bluebirds." }]).country, null);
// One weak line on one site is not enough; two countries in a tie stay unknown.
assert.equal(detectCountry([{ url: "https://a.com", text: "Intro\nIreland\nMore" }]).country, null);
assert.equal(detectCountry([{ url: "https://a.com", text: "Based in Dublin, Ireland" }, { url: "https://b.com", text: "Location: Berlin, Germany" }]).country, null);
// A multi-zone country without a city has no zone: UTC.
assert.equal(countryZone("US"), null); assert.equal(tzFor("US"), "UTC"); assert.equal(tzFor("CY"), "Asia/Nicosia"); assert.equal(tzFor(null), "UTC");
assert.equal(tzFor("US", "America/Chicago"), "America/Chicago");
assert.equal(resolvePlace("Austin, Texas")?.tz, "America/Chicago");
assert.equal(clock(new Date("2026-11-25T23:30:00Z"), "CY", "Asia/Nicosia").today, "2026-11-26");
console.log("locate tests passed");

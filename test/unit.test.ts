import assert from "node:assert/strict";
import { parseScanInput } from "../src/lib/input.ts";
import { canonicalize } from "../src/agents/sources.ts";
const bad = ["http://localhost", "http://10.0.0.1", "http://192.168.1.1/x", "ftp://a.com", "https://user:pw@a.com", "http://[::1]", "http://169.254.169.254", "https://a.com:8080", "x"];
for (const b of bad) assert.ok("error" in parseScanInput(b), `should reject ${b}`);
const u = parseScanInput("www.Example.com/about?utm_source=x#h"); assert.ok(!("error" in u) && u.kind === "url" && u.normalized === "https://www.example.com/about" && u.host === "example.com");
const n = parseScanInput("Ada Lovelace"); assert.ok(!("error" in n) && n.kind === "name");
assert.equal(canonicalize("https://www.x.com/news/big-story-about-ada-12345?utm_source=a").family, canonicalize("https://m.y.org/syndicated/big-story-about-ada").family);
console.log("unit ok");

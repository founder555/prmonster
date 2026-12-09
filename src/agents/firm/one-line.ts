/**
 * The profile's one_line must agree with the evidence (Sam, 2026-12-09, scan 22615bce): the classifier ran before research
 * and wrote "An X account with no publicly available profile details." while the brief's summary listed the display name,
 * post count and topics from matched findings. A line that says nothing is known, when findings exist, is replaced from
 * the Brief Editor's summary (its first sentence) or, without one, from the first identity finding. Pure (test/example-guard.test.ts).
 */
const EMPTY = /\b(no|without|lacks?|lacking)\s+(?:any\s+)?(?:publicly\s+|public(?:ly)?\s+)?(?:available\s+)?(?:public\s+)?(?:profile\s+|background\s+|identifying\s+)?(details?|information|info|data)\b|\b(?:no|little|nothing)\s+(?:is\s+)?(?:publicly\s+)?known\b|\bnot\s+enough\s+(?:public\s+)?(?:information|details|evidence)\b|^\s*(?:an?\s+)?unknown\b|\b(?:could|can)\s*not\s+be\s+(?:identified|determined|verified|confirmed)\b|\bunidentified\b/i;
const DASH = /\s*[\u2012\u2013\u2014\u2015]\s*/g;

/** Why the line cannot stand, or null. A line about absence is fine only when there really are no findings. */
export function oneLineProblem(line: string | null | undefined, findings: number): string | null {
  const t = String(line ?? "").trim();
  if (!t) return findings > 0 ? "empty one_line while findings exist" : null;
  if (findings > 0 && EMPTY.test(t)) return "one_line says nothing is known while findings exist";
  return null;
}

/** First sentence, cut at a clause boundary to at most `max` words; dashes become commas. */
function firstSentence(text: string, max = 25): string {
  const s = String(text ?? "").replace(DASH, ", ").replace(/\s+/g, " ").trim();
  const m = /^(.+?[.!?])(?:\s|$)/.exec(s); let out = (m ? m[1] : s).trim();
  const words = out.split(" ");
  if (words.length > max) {
    let cut = words.slice(0, max).join(" ");
    const lastComma = cut.lastIndexOf(",");
    if (lastComma > cut.length * 0.5) cut = cut.slice(0, lastComma);
    out = cut.replace(/[,;:\s]+$/, "").replace(/\b(and|or|with|for|of|on|in|to|the|a|an)$/i, "").trim();
  }
  return out;
}

/** The line to show: the given one when it agrees with the evidence, else one built from the summary or an identity finding. */
export function settleOneLine(line: string | null | undefined, o: { summary?: string | null; findings: number; identityClaims: (string | null | undefined)[] }): string {
  const t = String(line ?? "").trim();
  if (!oneLineProblem(t, o.findings)) return t.replace(DASH, ", ");
  if (o.summary && o.summary.trim()) { const s = firstSentence(o.summary); if (s && !oneLineProblem(s, o.findings)) return s; }
  for (const c of o.identityClaims) { const s = firstSentence(String(c ?? "")); if (s && !oneLineProblem(s, o.findings)) return s; }
  return t;
}

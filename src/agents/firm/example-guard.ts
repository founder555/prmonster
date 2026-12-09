/**
 * Example answers never put words in the customer's mouth (Sam, 2026-12-09, scan 22615bce): the Interviewer wrote
 * "I'm Brey, a developer in Athens building a Solana stablecoin checkout that lets small online shops skip 2.9% card fees."
 * for an X account whose only Greek trace was one Greek-language post; no finding stated a city, and none said 2.9%.
 * An example is shown as what the customer might say, so any specific it states about them (name, city, country, employer,
 * nationality, age, a figure) must be backed by a matched finding, their own answer, or the subject's own name. Anything
 * else becomes a fill-in blank ("[your city]"). Pure, so the rules are unit-tested (test/example-guard.test.ts).
 */

/** Lowercase, accents off, punctuation to spaces: the text a specific is looked up in. */
export function supportText(parts: (string | null | undefined)[]): string {
  return ` ${parts.filter(Boolean).join(" \n ").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\.(?!\d)|(?<!\d)\./g, " ").replace(/[^\p{L}\p{N}%.$€£]+/gu, " ")} `;
}
const norm = (x: string) => x.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\.(?!\d)|(?<!\d)\./g, " ").replace(/[^\p{L}\p{N}%.$€£]+/gu, " ").trim();
/** Every word of the specific appears as a whole word in the support text. */
export function backed(specific: string, support: string): boolean {
  const words = norm(specific).split(" ").filter((w) => w && !/^(the|of|and|de|la|le|el)$/.test(w));
  return words.length > 0 && words.every((w) => support.includes(` ${w} `));
}

const CAP = String.raw`[\p{Lu}][\p{L}'’&-]+`;
const PROPER = String.raw`(?:the\s+)?${CAP}(?:(?:\s+|,\s*)${CAP}){0,3}`;
/** Capitalised words that are not places or employers even after "in" / "at". */
const NOT_PROPER = /^(january|february|march|april|may|june|july|august|september|october|november|december|monday|tuesday|wednesday|thursday|friday|saturday|sunday|q[1-4]|i|we|my|our)$/i;
// Case-sensitive on purpose: with the i flag, \p{Lu} also matches lowercase words ("developer at small shops").
const ROLE = String.raw`(?:[Ww]ork(?:s|ing|ed)?|employed|engineer|[Dd]eveloper|dev|designer|manager|lead|[Ff]ounder|[Cc]o-?founder|CEO|CTO|COO|[Dd]irector|intern|student|researcher|analyst|consultant|writer|editor|marketer|teacher|professor|lecturer|owner|partner|head\s+of\s+\w+)`;
const DEMONYM_ROLE = String.raw`(?:developer|dev|engineer|designer|founder|co-?founder|student|writer|artist|musician|maker|builder|startup|company|team|entrepreneur|creator)`;

export interface Grounded { text: string; removed: { kind: string; value: string }[] }

/**
 * Replaces every unsupported specific in an example answer with a blank. `support` comes from supportText() over the scan's
 * matched findings (claims and passages), the customer's own answers, and the subject's names and aliases.
 * `answerType` number keeps its figure: a number question's example only shows the shape of a count.
 */
export function groundExample(example: string, support: string, answerType?: string | null): Grounded {
  let t = String(example ?? ""); const removed: Grounded["removed"] = [];
  const drop = (kind: string, value: string) => { removed.push({ kind, value }); };
  const proper = (v: string) => { const first = v.replace(/^the\s+/i, "").split(/[\s,]+/)[0]; return !NOT_PROPER.test(first); };
  // A name they introduce themselves with: "I'm Brey", "My name is Ana Ruiz", "We are Acme Labs".
  t = t.replace(new RegExp(String.raw`(^|[.!]\s+)(I'm|I am|I’m|My name is|We're|We are|We’re|This is|Our (?:company|project|startup|app|studio|team) is(?: called)?)\s+(${CAP}(?:\s+${CAP}){0,2})`, "gu"),
    (m, pre, lead, name) => { if (!proper(name) || backed(name, support)) return m; drop("name", name); return `${pre}${lead} [your name]`; });
  // Employer or organisation after a role: "developer at Google", "working for Stripe", "founder of Acme".
  t = t.replace(new RegExp(String.raw`\b(${ROLE}\s+(?:at|for|with|of))\s+(${PROPER})`, "gu"),
    (m, lead, org) => { if (!proper(org) || backed(org, support)) return m; drop("employer", org); return `${lead} [your company]`; });
  // Place: "in Athens", "based in Lagos, Nigeria", "from Ghana", "near Berlin".
  t = t.replace(new RegExp(String.raw`\b(based in|based out of|living in|located in|moved to|in|from|near|out of)\s+(${PROPER})`, "gu"),
    (m, lead, place) => { if (!proper(place) || backed(place, support)) return m; drop("location", place); return `${lead} [your city]`; });
  // Nationality before a role: "a Greek developer", "an Italian founder".
  t = t.replace(new RegExp(String.raw`\b(an?)\s+([\p{Lu}][\p{L}]+(?:an|ian|ean|ese|ish|ch|i|ic)|Greek|Thai|Swiss|Cypriot|Slovak|Kazakh|Uzbek|Turk)\s+(${DEMONYM_ROLE})\b`, "gu"),
    (m, art, dem, role) => { if (/tech$/i.test(dem) || backed(dem, support)) return m; drop("nationality", dem); return `${art} [your nationality] ${role}`; });
  // Age: "24-year-old", "aged 31", "I'm 24".
  t = t.replace(/\b(\d{1,2})[- ]years?[- ]old\b/gi, (m, n) => { if (backed(`${n}`, support) && /\byears? old\b|\baged?\b/.test(support)) return m; drop("age", m); return "[your age]"; });
  t = t.replace(/\b(aged?)\s+(\d{1,2})\b/gi, (m, lead) => { drop("age", m); return `${lead} [your age]`; });
  t = t.replace(/\b(I'm|I am|I’m)\s+(\d{1,2})\b(?!\s*(?:%|users|customers|people|years? (?:of|in)))/g, (m, lead) => { drop("age", m); return `${lead} [your age]`; });
  // Figures stated as fact in a text example (a number question's example is only the shape of the count).
  if (answerType !== "number") {
    t = t.replace(/(?:[$€£]\s?\d[\d,.]*\s?(?:[kmb]n?|million|billion)?|\b\d[\d,.]*\s?%)/gi, (m) => {
      const bare = m.replace(/\s+/g, ""); if (support.includes(` ${norm(bare)} `) || support.includes(norm(bare))) return m;
      drop("figure", m); return /%/.test(m) ? "[your figure]%" : "[your amount]"; });
  }
  t = t.replace(/\s{2,}/g, " ").trim();
  return { text: t, removed };
}

/** The support text for one scan from its evidence rows (matched or the customer's own), subject names and answers. */
export function scanSupport(evidence: { claim?: string | null; supporting_passage?: string | null; entity_match?: string | null; verification?: string | null; origin?: string | null }[], names: (string | null | undefined)[] = [], answers: (string | null | undefined)[] = []): string {
  const ok = evidence.filter((e) => e.verification !== "contradicted" && (e.entity_match === "matched" || e.origin === "customer_verbatim"));
  return supportText([...names, ...answers, ...ok.flatMap((e) => [e.claim, e.supporting_passage])]);
}

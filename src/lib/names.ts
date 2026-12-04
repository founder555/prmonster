/**
 * Name casing where names are composed or shown (2026-12-04). A scan line once read "samuel Adu-Berekorang": the page
 * lowercased the first letter of a sentence that began with the person's name. Two rules:
 *   personName: a part typed all in lowercase gets a capital first letter ("samuel" -> "Samuel", "adu-berekorang" ->
 *     "Adu-Berekorang", "o'neill" -> "O'Neill"). Parts that already carry a capital stay exactly as written ("McKenna",
 *     "DeShawn", "bell HOOKS"), and lowercase particles after the first part stay lowercase ("von", "van der", "de la",
 *     "bin", "al"). The given name (first part) is always capitalized when it was lowercase.
 *   joinLead: "Subject, sentence" only lowercases the sentence's first letter when it starts with a plain word ("Builds",
 *     "A", "The"), never when it starts with the subject's own name or another capitalized name.
 * The same two functions run in the browser (web/v3/index.html, PM_NAMES block); test/names.test.ts checks they agree.
 */
export const PARTICLES = new Set(["von", "van", "der", "den", "de", "del", "della", "degli", "di", "da", "das", "dos", "du", "la", "le", "les", "lo",
  "ter", "ten", "te", "zu", "zum", "zur", "bin", "binti", "bint", "ibn", "al", "el", "y", "e", "af", "av", "op", "het", "do", "d'", "l'"]);

const lowerOnly = (w: string) => w === w.toLowerCase() && w !== w.toUpperCase();
const cap1 = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);
/** One word, all lowercase: capital first letter, and after a hyphen; "o'" / "mc" keep their usual shape only for o'. */
function capWord(w: string): string {
  return w.split("-").map((p) => (p.length ? (/^o'[a-z]/.test(p) ? "O'" + cap1(p.slice(2)) : cap1(p)) : p)).join("-");
}

/** A person's name with lowercase-typed parts capitalized (see the header). Anything with a capital already is kept. */
export function personName(name: string | null | undefined): string {
  const s = String(name ?? "");
  if (!s.trim()) return s;
  let first = true;
  return s.replace(/[^\s]+/g, (w) => {
    const isFirst = first; first = false;
    if (!lowerOnly(w)) return w;
    if (!isFirst && PARTICLES.has(w)) return w;
    if (!isFirst && /^(d'|l')/.test(w)) return w; // d'Angelo, l'Ouverture: the particle stays as typed
    return capWord(w);
  });
}

/** What the scan screen calls the subject: a typed name gets personName; a link or domain is left exactly as typed. */
export function displayInput(raw: string | null | undefined): string {
  const s = String(raw ?? "");
  if (/^https?:\/\//i.test(s.trim()) || /^[^\s]+\.[a-z]{2,}(\/|$)/i.test(s.trim())) return s;
  return personName(s);
}

/** Letters and digits only, lowercased, accents dropped: "Samuel Adu-Berekorang" and "samuel adu berekorang" are one key. */
export const nameKey = (s: string | null | undefined) => String(s ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "");

const PLAIN_START = new Set(["a", "an", "the", "this", "that", "these", "their", "its", "his", "her", "our", "your", "has", "have", "is", "was", "are",
  "builds", "makes", "runs", "writes", "known", "found", "seen", "listed", "named", "featured", "mentioned", "no", "not", "only", "one", "two", "few", "most", "some", "every", "each", "already", "still"]);

/**
 * The brief title: the verdict sentence when it already starts with the subject (letters compared, so hyphens and
 * case do not matter), else "Subject, sentence" with the first letter lowercased only for a plain opening word.
 */
export function joinLead(subject: string, sentence: string): string {
  const subj = String(subject ?? ""); const sent = String(sentence ?? "");
  if (!sent) return subj;
  const k = nameKey(subj);
  if (k && nameKey(sent).startsWith(k)) return sent;
  if (!subj) return sent;
  const w = (sent.match(/^[A-Za-z']+/)?.[0] ?? "").toLowerCase();
  const rest = PLAIN_START.has(w) ? sent.charAt(0).toLowerCase() + sent.slice(1) : sent;
  return subj + ", " + rest;
}

/**
 * Copy Desk style guide. Distilled from proven newsroom and plain-language guidance, not invented:
 * - Plain language (US federal guidelines, now on digital.gov): active voice, present tense, no hidden verbs
 *   (nominalisations), short sentences with one idea each, short paragraphs, common words.
 *   https://digital.gov/guides/plain-language/writing  https://digital.gov/guides/plain-language/writing/clear-short
 * - Inverted pyramid and leads (Purdue OWL; Cal Poly news writing guide; BU COM quick guides): most important
 *   fact first, five Ws, subject-verb-object, specific over broad, explain jargon or drop it.
 *   https://owl.purdue.edu/owl/subject_specific_writing/journalism_and_journalistic_writing/the_inverted_pyramid.html
 *   https://owl.purdue.edu/owl/subject_specific_writing/journalism_and_journalistic_writing/writing_leads.html
 *   https://ucm.calpoly.edu/guidelines-newswriting
 * - Headlines (Poynter "9 tips"; Columbia journalism headline notes; KU headline handout): specific not vague,
 *   subject plus verb, value the verb, never mislead or overpromise, correct in fact and implication, no colon
 *   or dash gimmicks. https://www.poynter.org/educators-students/2017/9-tips-for-writing-stronger-headlines
 *   https://columbia.edu/itc/journalism/isaacs/client_edit/Headlines.html
 * - AP style basics: numerals for 10 and above, spell out one to nine; % with numerals; dates as "Feb. 12, 2027"
 *   style is optional here, but be consistent and never change a number's value.
 * The automated checks that enforce it use existing libraries: retext-simplify (plain-language word list),
 * text-readability (Flesch-Kincaid grade) and write-good (wordy phrases, weasel words, cliches).
 */
export const COPY_STYLE = `NEWSROOM COPY STYLE (Copy Desk)

WHO READS THIS: a busy founder, maker or professional reading about their own public profile. They read the first line and decide whether to read on. Write for them, in second person ("you", "your") where the copy talks to them.

STRUCTURE (inverted pyramid)
- Lead with the single most important fact. The reader should get the point from the first sentence alone.
- One idea per sentence. Most sentences under 20 words; none over 25.
- Who did what, and why it matters, before any detail or background.
- Subject, then verb, then object. Put the actor first.

WORDS
- Short, common words. Say "use" not "utilize", "help" not "facilitate", "show" not "demonstrate", "start" not "commence", "now" not "currently", "first" not "initial", "has" not "possesses", "is" not "represents", "set up" not "establish", "about" not "regarding", "to" not "in order to".
- Strong, concrete verbs. Find the hidden verb: "We analyse" not "We conduct an analysis of". Avoid "-tion", "-ment" nouns where a verb works.
- Active voice and present tense. "Reporters can't find you" not "You are not able to be found by reporters".
- Specifics over adjectives. Name the thing, the place, the number already in the facts. Cut "premier", "leading", "ambitious", "innovative", "robust", "seamless", "cutting-edge", "world-class".
- No jargon. If a term is needed (backlink, directory, pitch), keep it plain. Drop words like "multimodal", "ecosystem", "leverage", "synergy", "holistic", "landscape", "paradigm", "stakeholders".
- No filler: "very", "really", "just", "actually", "basically", "in order to", "it is important to note", "in today's world", "at the end of the day", "a wide range of".
- No robotic phrasing or AI tells: "delve", "unlock", "elevate", "empower", "harness", "navigate the", "in the realm of", "it's worth noting", "not only... but also", "serves as", "boasts", "a testament to", "game-changer".

PUNCTUATION
- NEVER use an em dash or an en dash, and never a spaced hyphen as a dash. Use a full stop, a comma or a colon instead, or split the sentence. Hyphens inside compound words (third-party, ride-hailing) are fine.
- No exclamation marks. No ALL CAPS for emphasis. No semicolons in headlines.

HEADLINES (verdict headline, story titles)
- 6 to 12 words. Subject plus a strong verb. Specific, not vague. Tell the story; don't tease it.
- Correct in fact and in implication. Never promise coverage, rankings or results. No puns that hide the point. No colon or dash gimmicks.
- Sentence case. No full stop at the end of a headline.

TONE
- Plain, warm, direct, like a good editor talking to a smart friend. Honest about gaps without drama ("No outlet has written about you yet", not "Zero validation leaves you invisible").
- Customer answers are the customer's own claims; keep "you said" or "your answer" framing where the original has it.

FACTS (non-negotiable)
- Rewrite the words, never the facts. Do not add any claim, number, date, name, outlet, price, deadline, coverage, result or outcome that is not in the original piece.
- Keep every number, date, price, name, URL and email exactly as given. Keep [bracketed placeholders] exactly.
- Do not drop a fact that carries meaning (a deadline, a price, an eligibility rule, a named outlet). Cut words, not facts.
- If the original hedges ("confirm the rules first"), keep the hedge.
`;

/** Phrases the checker rejects outright (AI tells, hype and filler the guide bans). Lowercase, matched on word boundaries. */
export const BANNED_PHRASES = [
  "delve", "unlock", "elevate", "empower", "harness", "leverage", "synergy", "holistic", "paradigm", "robust", "seamless", "seamlessly", "cutting-edge", "world-class",
  "game-changer", "game changer", "in today's", "it is important to note", "it's worth noting", "at the end of the day", "a testament to", "in the realm of", "boasts",
  "navigate the", "serves as", "premier", "state-of-the-art", "best-in-class", "revolutionize", "revolutionise", "supercharge", "utilize", "utilise", "facilitate", "in order to",
];

/**
 * Pitch craft (2026-11-27): how the person on the other side writes for their own audience, so a draft reads like their
 * copy and not like a form. Built on the same proven references as COPY_STYLE above: the lead and inverted pyramid
 * (Purdue OWL "Writing leads", Cal Poly news writing guide: the news first, the five Ws, why the reader cares),
 * headline craft (Poynter "9 tips": specific, subject plus verb, never overpromise) and plain language (digital.gov:
 * benefit to the reader, active voice, common words). The examples are short pairs: the robotic line we used to write
 * and the line an editor, a directory browser or a selection panel actually wants. They use a made-up bakery so the
 * writer copies the craft, never the facts.
 */
export const PITCH_CRAFT: Record<"journalist_email" | "directory_listing" | "saas_showcase" | "podcast_guest" | "program_application", string> = {
  journalist_email: `Write the way the reporter writes for their readers. The subject line is a headline for this outlet: the news, specific, subject plus verb, under 10 words, no hype, led by what changed for this outlet's readers rather than the company name, and never a "X: the Y" or "Introducing X" label. The greeting is "Hi" plus the reporter's first name when the place is a named person, otherwise just "Hi,"; never "Hello [outlet] team" or "Dear editor". The first line after the greeting is the news peg in one sentence (what is new or what a reader can do now, where). The next line ties it to this outlet's beat and readers (the WHY IT FITS note says what they cover): why their readers would care. Then one or two facts that prove it. Then one clear, small ask that is easy to say yes to and gives the reporter something to see (a two-minute demo, a walk through one real use, screenshots the sources show exist), not "a call to discuss". Fit the ask to the desk: a business desk wants the founder on the record and the numbers behind the news; a local or consumer desk wants to see it in use. Under 150 words. Warm, human, first person, no flattery of the outlet, no "I hope this finds you well", no "I'm reaching out", no "we are pleased to announce".`,
  directory_listing: `Write the way the best listings on that directory read to someone browsing it: benefit first, concrete, in plain words a user or investor of that directory would use. The tagline says what you get, in under 10 words, and does not repeat the name; it carries the one thing a browser comparing five similar listings would remember (what makes this one different in the sources), not a generic category line. Cut filler lines that say nothing a reader can check ("cares about the long term", "helps people do things"). The short description answers "why would I click this?" in its first sentence (what the user can do with it), then says what is live now. Never open with "X builds...", "X is a company that..." or "X starts with...". The long description opens with what the product does for its users, then who builds it and where, then what is next, in short sentences. Each part adds something: the long description never reopens with the short description's sentence or the tagline's words. The category uses the directory's own category name when our notes give it. Third person. No buzzwords, no superlatives, no "innovative platform".`,
  saas_showcase: `Write the way makers on the showcase write. The tagline is what it does for whom, concrete, and never the name again. The description shows the product in use: what someone does with it in the first minute. The maker's comment is personal, first person, like a note to fellow makers: open with why you built it (the frustration or the moment), then what is live now, then the one piece of feedback you want. Never open the comment with "Hi everyone, I'm excited to..." or "We are proud to".`,
  podcast_guest: `Write the way the host frames an episode. The subject line pitches the episode, not the guest: the story or the tension in under 10 words (no "Guest pitch:" or "Podcast opportunity" labels). The body opens with the story angle (the problem, the turning point, the unusual choice), then two or three things listeners will take away, framed for this show's audience (the WHY IT FITS note says who listens), then why the founder can speak to it, then one clear ask. If the founder has been on other shows, say what is new this time instead of repeating that story. Human and specific, under 170 words.`,
  program_application: `Write the way a strong applicant answers a selection panel: the first sentence answers the exact question asked, plainly and confidently. Then the specific evidence. No preamble, no restating the question, no "we believe" or "we are passionate". Short sentences. Where the facts run out, mark the gap instead of padding: an answer that does not answer the question (a tagline under "What problem do you solve?", a company fact under "Why this program?") is worse than one clear [placeholder] saying what the customer must add. Never repeat the same fact in two answers.`,
};

/** One language per draft (2026-11-27): an editor notices a pitch that switches language mid-sentence. */
export const LANGUAGE_RULE = `LANGUAGE: write the whole draft in one language, greeting and sign-off included. Use English unless our notes on the place (WHY IT FITS, HOW TO GET IN) say it publishes in another language and the sources include text in that language; then write all of it in that language, translating common terms too ("fair use rules", not the English phrase). Never mix two languages in one draft. Names of people, products, places and outlets keep the exact form a source uses.`;

/**
 * Template phrases (2026-11-27): the openers, pleasantries and hype words that make a pitch read like a mail merge. An editor
 * stops reading at these. The writer and the Copy Desk are told to avoid them; the Copy Desk's rewrite of a part is refused
 * when it adds one (the part keeps the cleaner version), and any left in a final draft is reported on review.
 * Lowercase, matched on word boundaries, apostrophes normalised. Drawn from the robotic side of PITCH_EXAMPLES and the
 * pitch-writing advice already cited above (Poynter: no hype; digital.gov: plain words).
 */
export const TEMPLATE_PHRASES = [
  "i'm reaching out", "i am reaching out", "reaching out to you", "i'm writing to", "i am writing to", "i wanted to reach out", "i wanted to share", "i hope this finds you", "i hope this email finds you",
  "hope you're well", "hope you are well", "to whom it may concern", "dear sir or madam", "dear editor", "excited to", "thrilled to", "delighted to", "pleased to announce", "proud to announce", "we are proud to",
  "innovative", "revolutionize", "revolutionise", "revolutionary", "revolutionizing", "game-changing", "groundbreaking", "disruptive", "next-generation", "one-stop shop", "look no further",
  "transform the way", "changing the way", "our platform", "a platform that", "is a company that", "allow me to introduce", "introducing", "i would love the opportunity", "i'd love the opportunity",
  "feel free to", "don't hesitate to", "do not hesitate to", "at your earliest convenience", "thank you for your time and consideration", "looking forward to hearing from you",
];
const norm = (t: string) => t.toLowerCase().replace(/[\u2018\u2019]/g, "'");
/** Template phrases found in a text (lowercase, in list order). */
export function templatePhrases(text: string): string[] {
  const t = norm(String(text ?? ""));
  return TEMPLATE_PHRASES.filter((w) => new RegExp(`(^|[^a-z])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z]|$)`, "i").test(t));
}

/**
 * Opening shape of a part (2026-11-27): the first three content words of its first sentence after any greeting, with the
 * subject's names replaced by "X". Two drafts for the same customer that open the same way ("X is live at", "X builds AI")
 * read like a template when an editor or a directory moderator sees both. Used to brief the writer and the Copy Desk and to
 * warn on review; never a hard fact check.
 */
export function openingShape(text: string, names: string[] = []): string {
  const words = (norm(firstSentence(text, names)).match(/[a-z0-9'][a-z0-9'.-]*/g) ?? []).filter((w) => !["the", "a", "an"].includes(w));
  return words.slice(0, 3).join(" ");
}
/** The first sentence after any greeting line, with the subject's names replaced by "X". */
export function firstSentence(text: string, names: string[] = []): string {
  let t = String(text ?? "").trim();
  t = t.replace(/^(hi|hello|hey|dear|good (?:morning|afternoon))\b[^\n.,!?]{0,40}[,.!]?\s*/i, "").trim();
  for (const n of [...names].filter(Boolean).sort((x, y) => y.length - x.length)) t = t.split(n).join("X");
  return (t.split(/(?<=[.!?])\s+|\n+/)[0] ?? "").trim();
}
/** Whether two openings or two subject lines read as the same template: same opening shape, or 60%+ shared words. */
export function sameShape(a: string, b: string, names: string[] = []): boolean {
  const sa = openingShape(a, names); const sb = openingShape(b, names);
  if (sa && sa === sb && sa.split(" ").length >= 2) return true;
  const w = (s: string) => new Set((norm(firstSentence(s, names)).match(/[a-z0-9']+/g) ?? []).filter((x) => x.length > 3));
  const A = w(a); const B = w(b);
  if (A.size < 3 || B.size < 3) return false;
  let both = 0; A.forEach((x) => { if (B.has(x)) both++; });
  return both / Math.min(A.size, B.size) >= 0.6;
}

/** Good vs robotic lines (made-up bakery, so only the craft transfers). */
export const PITCH_EXAMPLES = `EXAMPLES (a made-up bakery; copy the craft, never the facts or the sentence shapes)
Email subject. Robotic: "Introducing Crumb, an innovative bakery platform". Good: "Nicosia bakery now delivers before 7am".
Email greeting and first line. Robotic: "Hello Daily News team, I am reaching out to introduce Crumb, which is a bakery that offers bread." Good: "Hi Eleni, Crumb now delivers fresh bread across Nicosia before 7am."
Why readers care. Robotic: "This represents a significant development for the community." Good: "For shift workers, it means bread at the door before they leave."
Ask. Robotic: "Please let me know if you would be interested in potentially discussing further." Good: "Could I send you photos from this morning's run?"
A plan stays a plan, in plain words. Robotic: "Crumb starts with one oven for every street, bakery and cafe." Good: "Crumb wants an oven on every street. The first one is in Nicosia."
Directory tagline. Robotic: "A seamless solution for all your bakery needs". Good: "Fresh bread at your door before 7am".
Directory description. Robotic: "Crumb is a company that provides bakery services to customers." Good: "Order tonight, wake up to warm bread. Crumb bakes in Nicosia and delivers before 7am."
Maker comment. Robotic: "Hi everyone, we are excited to launch Crumb, our innovative platform." Good: "I kept missing fresh bread because I start work at six. So we started baking at night."
Application answer (What do you do?). Robotic: "Our company is focused on the provision of baked goods." Good: "We bake bread overnight and deliver it before 7am across Nicosia."
Podcast subject and angle. Robotic: "Guest pitch: Crumb founder" / "I would like to be a guest on your podcast to talk about my company." Good: "Why our bakery works the night shift" / "Why a bakery runs on a night shift, and what it taught us about delivery."
Sign-off. Robotic: "Thank you for your time and consideration. Looking forward to hearing from you." Good: "Thanks, Maria".`;

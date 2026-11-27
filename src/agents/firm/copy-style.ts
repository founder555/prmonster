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
  journalist_email: `Write the way the reporter writes for their readers. The subject line is a headline for this outlet: the news, specific, subject plus verb, under 10 words, no hype, led by what changed for readers rather than the company name. The first line of the body is the news peg (what is new, where), the second says why now and why this outlet's readers care (local riders, commuters, the island's tech scene). Then one or two facts that prove it. Then one clear ask (a short call, a demo, screenshots). Under 150 words. Warm, human, first person, no flattery, no "I hope this finds you well", no corporate "we are pleased to announce".`,
  directory_listing: `Write the way the best listings on that directory read to someone browsing it: benefit first, concrete, in plain words a rider or investor would use. The tagline says what you get, in under 10 words. The short description answers "why would I click this?" in its first sentence (what the user can do with it), then says what is live now. Never open with "X builds..." or "X is a company that...". The long description adds who builds it and where, and what is next, in short sentences. Third person. No buzzwords, no superlatives, no "innovative platform".`,
  saas_showcase: `Write the way makers on the showcase write: the tagline is what it does for whom, concrete. The description shows the product in use. The maker's comment is personal and specific: why you built it, what is live now, the one piece of feedback you want.`,
  podcast_guest: `Write the way the host frames an episode: the story angle first (the problem, the turning point), then two or three things listeners will take away, then why you can speak to it, then one clear ask. Human and specific, under 170 words.`,
  program_application: `Write the way a strong applicant answers a selection panel: the first sentence answers the exact question asked, plainly and confidently. Then the specific evidence. No preamble, no restating the question, no "we believe" or "we are passionate". Short sentences. Where the facts run out, mark the gap instead of padding.`,
};

/** Good vs robotic lines (made-up bakery, so only the craft transfers). */
export const PITCH_EXAMPLES = `EXAMPLES (a made-up bakery; copy the craft, never the facts)
Email subject. Robotic: "Introducing Crumb, an innovative bakery platform". Good: "Nicosia bakery now delivers before 7am".
Email first line. Robotic: "I am writing to introduce Crumb, which is a bakery that offers bread." Good: "Crumb started delivering fresh bread across Nicosia before 7am this week."
Why readers care. Robotic: "This represents a significant development for the community." Good: "For shift workers, it means bread at the door before they leave."
Ask. Robotic: "Please let me know if you would be interested in potentially discussing further." Good: "Could I send you photos from this morning's run?"
Directory tagline. Robotic: "A seamless solution for all your bakery needs". Good: "Fresh bread at your door before 7am".
Directory description. Robotic: "Crumb is a company that provides bakery services to customers." Good: "Order tonight, wake up to warm bread. Crumb bakes in Nicosia and delivers before 7am."
Application answer (What do you do?). Robotic: "Our company is focused on the provision of baked goods." Good: "We bake bread overnight and deliver it before 7am across Nicosia."
Podcast angle. Robotic: "I would like to be a guest on your podcast to talk about my company." Good: "Why a bakery runs on a night shift, and what it taught us about delivery."`;

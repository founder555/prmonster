# 08 · New earned-media surfaces: podcasts & speaking, newsjacking signals, entity & AI-answer correction

Compiled 2026-11-19 from round-2 research notes (`round2-findings-raw.md`, section L4–6). Most items come from search excerpts and subagent reads made the same day and are **unverified** unless a test is noted ("tested"). URLs are given where the notes had them. Where the notes named a source without a URL, it is marked "(URL not captured)".

**Main takeaway:** PRBot only answers journalist requests. Three other surfaces bring the same "third-party proof" and are almost free to automate: (1) **podcast guest spots and conference talks** (structured, machine-readable feeds now exist for both); (2) **newsjacking off public attention signals** (Wikipedia pageviews and GDELT are free and early); and (3) **entity hygiene**: making sure Google's Knowledge Graph, Wikidata and AI answer engines describe the client correctly, and correcting them when they don't. No PR-automation tool covers (3) end to end, and the EU's GDPR gives us a legal lever (Art 16 rectification) that US-first tools ignore.

---

## L4 · Podcasts & speaking

Podcast guesting is the "HARO of audio". Hosts need guests every week, and the 2025–26 Podcasting 2.0 namespace gives us a standard machine-readable way to credit a guest (`<podcast:person role="guest">`). Speaking CFPs (calls for papers) are the other half: the biggest aggregator (PaperCall) shut down in 2026, so the field is fragmented across free JSON feeds.

| Tool / fact | Price | Free tier | Licence / status | Date | Source |
|---|---|---|---|---|---|
| **Listen Notes API** (podcast search, episode metadata) | Pro $200/mo base, 5K req | 150 req/mo | Proprietary. No caching allowed except on Enterprise; "Powered by Listen Notes" logo required; MCP included | 2026 | https://www.listennotes.com/api/pricing/ (unverified) |
| **Podchaser API** (credits, guest graph, reach) | Starter $25/mo (1K req); Professional $240/mo (10K req) | none noted | Proprietary GraphQL; read-only MCP | 2026 | https://api.podchaser.com/ (unverified) |
| **Podcast namespace `<podcast:person role="guest">`** | Free | Free | Open standard (Podcasting 2.0, Podcast Index) | live | https://podcastindex.org/namespace/1.0#person (unverified) |
| **Podcast Index API** | Free | Free with key | Open; docs page not readable by our fetcher | — | https://podcastindex-org.github.io/docs-api/ (not read) |
| **PaperCall.io** | — | — | **Shut down 31 Aug 2026** | 2026-08-31 | (URL not captured; unverified) |
| **developers.events `all-cfps.json`** | Free | Free | Public JSON; 4,107 entries, 204 open CFPs at read time | 2026-11 | https://developers.events/all-cfps.json (unverified) |
| **confs.tech** conference data | Free | Free | MIT JSON on GitHub | live | https://github.com/tech-conferences/conference-data (unverified) |
| **cfp.fru.dev `/api/cfps`** | Free | Free | Public API; 43 open CFPs (**tested**) | 2026-11 | https://cfp.fru.dev/api/cfps |
| **Sessionize API** | Free | Free | Per-event API only (no global CFP search) | live | https://sessionize.com/ (unverified) |

### What it means for us
- Podcast discovery can start for **$0** (Podcast Index + RSS parsing of `podcast:person`) and move to Podchaser Starter ($25/mo) when we need reach data. Listen Notes' no-caching rule makes it a bad base for a product that stores and matches. Use it only for live lookups, with the logo.
- With PaperCall gone, **nobody runs a good cross-industry CFP feed**. Merging developers.events + confs.tech + cfp.fru.dev covers tech; non-tech (finance, health, marketing) CFPs need scraping of event sites. That gap is a product.
- `podcast:person` tags turn a guest spot into a **structured, crawlable entity link**. That is also an AI-visibility asset (see L6), not just a backlink.

### Novel features
1. **"Guest-ready" podcast matcher with tag request.** *What:* every week, index new episodes via Podcast Index + RSS, find shows whose recent guests look like the client (same beat, same `podcast:person` roles), score the fit, and draft a short host pitch. The pitch includes a ready-made `<podcast:person role="guest" href="client-site">` snippet the host can paste into their feed. *Why nobody does it:* podcast-booking agencies (e.g. manual matchmakers) don't think in feed markup, and SEO tools don't touch audio. *Free build:* Podcast Index API, `feedparser` (BSD), sentence-transformers for show-similarity, our own pitch drafter.
2. **Unified CFP radar (the PaperCall replacement).** *What:* merge developers.events, confs.tech and cfp.fru.dev, add scraped non-tech CFPs, dedupe by event URL + date, tag by topic/region, and alert clients 30/14/3 days before each deadline with a talk abstract drafted from their profile. Public free version as an SEO/lead magnet ("open CFPs this week"). *Why nobody does it:* PaperCall shut down 31 Aug 2026 and the remaining feeds are dev-only. *Free build:* the three JSON feeds, a nightly GitHub Action, SQLite/Postgres, an LLM for abstracts.
3. **Guest-appearance tracker → entity graph.** *What:* after a spot airs, check the episode feed for the client's `podcast:person` tag and transcript mentions, then add the appearance to the client's Proof Card (see 09) and as a `sameAs`/`subjectOf` reference in their Organization/Person schema. *Why nobody does it:* PR tools count backlinks only; audio mentions are invisible to them. *Free build:* RSS polling, Whisper (MIT) or the host's transcript, schema.org JSON-LD generator.

---

## L5 · Newsjacking signals

Newsjacking means pitching an expert comment while a story is rising, before journalists file. The trick is getting the signal earlier than Google News does. Free public attention data is good enough for that.

| Tool / fact | Price | Free tier | Licence / status | Date | Source |
|---|---|---|---|---|---|
| **GDELT DOC 2.0 API** (global news search) | Free | Free | Open; rolling 3-month window, 65 languages, max 250 results/call | live | https://blog.gdeltproject.org/gdelt-doc-2-0-api-debuts/ (unverified) |
| **Wikimedia Pageviews API** | Free | Free | Open (REST); daily per-article views; a spike = early attention signal (**tested**) | live | https://wikimedia.org/api/rest_v1/ |
| **Google Trends API** | — | — | **Alpha only**, restricted access | 2025–26 | https://developers.google.com/search/apis/trends (unverified) |
| **pytrends** | Free | — | **Archived April 2025** (unofficial scraper, dead) | 2025-04 | https://github.com/GeneralMills/pytrends (unverified) |
| **YouTube Data API v3** | Free | 10,000 units/day | Google ToS | live | https://developers.google.com/youtube/v3/getting-started (unverified) |

### What it means for us
- Google Trends is effectively closed to us (alpha API, pytrends archived). **Wikipedia pageviews + GDELT are the free replacement** and are arguably earlier: people look up a person or company on Wikipedia the moment they hear of it.
- GDELT's 65 languages matter for the EU/UK-first wedge (Greek, German, French news before the English press picks it up).
- These signals feed the same pipeline as journalist requests: "story rising in your beat → draft comment → send to the 3 reporters who covered it last".

### Novel features
1. **Wikipedia-spike newsjacking alerts.** *What:* for each client, keep a watchlist of 50–300 Wikipedia articles tied to their beat (competitors, regulators, laws, technologies; seeded from Wikidata links). Pull daily pageviews; flag any article above ~3× its 28-day median. Then pull GDELT stories for that entity in the last 24h, name the journalists on the byline, and draft a 150-word expert comment. *Why nobody does it:* newsjacking tools (and newsjack.sh) read news feeds, which lag attention; nobody uses Wikipedia as the leading indicator. *Free build:* Wikimedia Pageviews REST, Wikidata SPARQL for the watchlist, GDELT DOC 2.0, a z-score in Python.
2. **Local-language early warning (EU first).** *What:* run the same GDELT queries in the client's market languages (e.g. Greek for Cyprus, German for DACH) and alert when a story appears locally before the English-language press has it, so the client can pitch UK/US reporters as the first explainer. *Why nobody does it:* US-first tools only watch English sources. *Free build:* GDELT `sourcelang` filter, a free translation model (e.g. NLLB, CC BY-NC: check licence before commercial use; otherwise the LLM we already pay for).
3. **"Explainer video" angle from YouTube velocity.** *What:* track view velocity on new videos for the client's keywords via YouTube Data API (10K units/day covers ~100 searches); when a topic jumps, suggest a quick explainer clip or LinkedIn post plus a pitch to the podcasts that cover it (L4). *Why nobody does it:* PR tools ignore video as a demand signal. *Free build:* YouTube Data API free quota, the same anomaly detector.

---

## L6 · Entity, Knowledge Panel, Wikidata & AI-answer correction

AI answer engines (ChatGPT, Gemini, Perplexity, Claude) and Google's Knowledge Panel describe a company from a few entity sources: Wikidata, Wikipedia, schema.org markup on the company's own site, and big profiles (LinkedIn, Crunchbase). Earned media only helps AI visibility if those entity sources are right. When an AI answer is wrong about a person, EU law gives that person a right to have it corrected.

| Tool / fact | Price | Free tier | Licence / status | Date | Source |
|---|---|---|---|---|---|
| **Wikidata notability** | Free | — | An item must be notable (sourced, or structurally needed); self-promotion without sources is deleted | live | https://www.wikidata.org/wiki/Wikidata:Notability (unverified) |
| **Wikidata autobiographical editing** | Free | — | Allowed when claims are sourced; **paid-editing disclosure required** (Wikimedia Terms of Use) | live | https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use (unverified) |
| **Wikipedia: don't create your own article** | — | — | Conflict-of-interest guideline; use Talk pages / Articles for Creation instead | live | https://en.wikipedia.org/wiki/Wikipedia:Conflict_of_interest (unverified) |
| **Google Knowledge Panel claim** | Free | Free | Verify via a linked YouTube channel, Search Console property, X or Facebook account | live | https://support.google.com/knowledgepanel/answer/7534842 (unverified) |
| **Knowledge Graph Search API** | Free | Free quota | **Read-only, "not for production" / mission-critical use** | live | https://developers.google.com/knowledge-graph (unverified) |
| **Organization structured data** | Free | — | Recommended: `sameAs`, `logo` (≥112×112 px), `legalName`, identifiers such as LEI/VAT; spammy or misleading markup risks a manual action | live | https://developers.google.com/search/docs/appearance/structured-data/organization (unverified) |
| **OpenAI Privacy Portal** | Free | — | Lets a person request removal/correction of personal data in ChatGPT outputs; ID verification needed | live | https://privacy.openai.com/ (unverified) |
| **noyb complaints under GDPR Art 5(1)(d)** (accuracy) | — | — | Against OpenAI for hallucinated personal data: Austria (2024), Norway (2025) | 2024, 2025 | https://noyb.eu/en/chatgpt-provides-false-information-about-people-and-openai-cant-correct-it (unverified) |
| **GDPR Art 16** right to rectification | Free | — | Data subject can demand correction of inaccurate personal data "without undue delay" | in force | https://gdpr-info.eu/art-16-gdpr/ |

### What it means for us
- **Entity hygiene is cheap and nobody sells it bundled with PR.** Schema markup, a Wikidata item (when notable), a claimed Knowledge Panel and consistent `sameAs` links multiply the AI-visibility value of each placement we win.
- **Stay inside the rules.** Paid Wikidata edits must be disclosed; never create a Wikipedia article for a client (that's the fastest way to get banned and to generate bad press). Our tool should *prepare* sourced edits and Talk-page requests, with disclosure built in.
- The **Knowledge Graph Search API can't be the core of a production feature** (Google says so). Use it for occasional checks; base the product on Wikidata SPARQL + our own crawl.
- **AI-answer correction is a real EU wedge.** GDPR Art 16 + noyb's precedents give EU/UK individuals a lever US tools never mention. It applies to *personal* data (founders, experts), not to companies as such.

### Novel features
1. **Wikidata readiness checker.** *What:* score whether a client (person or company) meets Wikidata notability today: count independent sources from their earned-media placements, check for existing items/duplicates, list which statements could be sourced (founded, HQ, founder, industry, official website, LEI). Output either "not yet: get 2 more independent articles" or a pre-filled, disclosed edit pack the client (or a disclosed paid editor) submits. *Why nobody does it:* PR tools stop at the backlink; Wikipedia consultants are manual and often break COI rules. *Free build:* Wikidata SPARQL + `wbsearchentities`, our placement database, Pywikibot (MIT) for draft output only (no auto-edits).
2. **Entity consistency audit + schema generator.** *What:* crawl the client's site, LinkedIn, Crunchbase, Wikidata, Google KG; flag mismatches (name, founding year, HQ, logo, founder); generate valid Organization/Person JSON-LD with `sameAs` to every verified profile and podcast/press appearance; guide the Knowledge Panel claim (via Search Console/YouTube). *Why nobody does it:* SEO tools check markup syntax, not cross-source entity truth. *Free build:* `extruct` (BSD) for markup, Wikidata API, schema.org validator, Playwright.
3. **Cross-engine AI-answer error log → auto-built correction requests.** *What:* each week ask ChatGPT, Gemini, Perplexity, Claude and Google AI Overviews a fixed set of questions about the client ("Who founded X?", "Is X regulated?"); diff answers against the client's verified fact sheet; log every error with date, engine, prompt and screenshot. For errors about a person, generate a ready-to-file **GDPR Art 16 rectification request** and an **OpenAI Privacy Portal** request; for company errors, point to which entity source (Wikidata, site schema, a wrong article) feeds the mistake and draft the fix or a correction pitch to the outlet. *Why nobody does it:* AI-visibility trackers (elmo, limelit etc., see 06) measure *mentions*, not *errors*, and none produce legal correction paperwork. *Free build:* the OSS trackers in 06, the vendors' APIs or browser automation, a diff step, document templates. **Legal note:** we draft; the data subject files. Have an EU privacy lawyer review the templates.
4. **Placement → entity loop.** *What:* every new placement (article, podcast, talk) is automatically proposed as a source for a Wikidata statement or a `subjectOf` entry in schema, so earned media compounds into entity strength. *Why nobody does it:* nobody connects the PR pipeline to the knowledge graph. *Free build:* same stack as 1 and 2.

---

## Verification notes (2026-11-19)
The 2026-11-19 verification pass did not cover this file. Only the cfp.fru.dev API and the Wikimedia Pageviews API were tested by the research subagent. Every other row is from notes or excerpts. Several URLs in the tables are the official pages we would expect rather than pages that were opened, and each is marked (unverified). The ones to check first before relying on them: the PaperCall shutdown date, Listen Notes' no-caching and logo rules, Podchaser prices, GDELT limits, the Knowledge Graph API "not for production" wording, and the noyb Norway 2025 complaint.

# Today with impact (lab concept, 2026-12-06)

Sam, 6 Dec, on the native Today (plan 39 A3, live): it "looks and sounds 1 directional". It only shows what is asked of him; "nothing shows the impact of the work being done, backlinks achieved, AI citations, domain ratings, mentions". He is right. The live Today answers "what do you need from me?" and almost never "what did my team get me?". A PR firm that only ever sends you homework feels like a to-do app, not a firm.

This folder is a hi-fi lab concept, not deployed. Nothing here touches production, no migration is applied, no flag is turned on.

| File | What |
|---|---|
| `build.py` | Writes the six HTML files and `data/*.json`. Every number on screen is computed from rows shaped like the real tables (and the three proposed ones), not typed in |
| `premium.css`, `premium.js` | The premium pass (6 Dec): hand-written CSS and vanilla JS, no UI kit and no framework. Replaces `impact.css` |
| `today-month2.html`, `today-month2-desktop.html`, `today-month2-desktop-1440.html` | State a: month 2 with results. **Sample data** (invented customer Kestrel Books, Pro), labelled on screen |
| `today-day3.html`, `today-day3-desktop.html`, `today-day3-desktop-1440.html` | State b: day 3, nothing live yet. **Aloya CY's real records**, dates shifted so the plan "started" Fri 4 Dec |
| `data/month2-sample.json`, `data/day3-aloya.json` | The rows each state is built from |
| `migrations/20261206000037_impact.sql` | Proposed migration 37 (web_mentions, domain_authority, impact_snapshots). **Prepared, not applied.** Lives here, not in `supabase/migrations`, so nothing can push it by accident |
| `shot.py`, `shots/` | Playwright screenshots at real size: phone 390x844 @3x (`*-phone.png` first screen after the motion settles, `*-phone-full.png` whole scroll), desktop 1280x800 and 1440x900 @2x (`*-1280.png`, `*-1440.png`, plus `-full`). Full-page shots open with `#still` (final state). `shots/m2-phone-motion.mp4`: 12 s of the phone month-2 view (count-ups, chart draw, scrub, rings, pass swipe) |

```
python3 build.py && python3 shot.py && python3 shot.py video   # needs: pip install playwright && python3 -m playwright install chromium; ffmpeg
```
Rendered with the system font stack (Linux falls back to its system sans). Checked by shot.py at 390, 1280 and 1440: no horizontal overflow, no clipped single-line value, nothing spilling out of its card.

## 0a. Flat pass (6 Dec, evening): Sam's look rules

Sam: "I hate when you raise cards up or add shadows under them. Keep everything flat. I also hate pulse dots. Adding a different colour at the top edges of cards screams vibe coded. Never use letter avatars as placeholders for any user or company. I hate gradients too. Don't mix colours." Same content, layout, components, copy and motion (count-ups, chart draw-in, ring and gauge fill, scrub, pass swipe); only the look changed:

- Flat: no box-shadow, drop-shadow, glow, blur, frosted bar or paper grain anywhere. Cards are flat white on the canvas; the pass and its strips use a hairline. Press feedback is an opacity change, nothing scales or lifts; cards fade in on scroll, they do not rise.
- No pulses: the chart end point, Live and plan chips, the Next up rung, the caret, the swipe hint and the loading shimmer are all static; the spark burst is gone. The bounce loop's baked contact shadow is cut in this lab's copy (alpha cleared on its pure black shadow pixels, video and poster).
- No coloured top-edge strips or single-edge accent borders (the red rule on Top story, the tinted tops of tiles, the left rule on earned cards, the red band on calendar tiles).
- No letter avatars: real favicons from `img/fav/` and `img/`; anything without one (the invented Kestrel Books, invented places) gets one neutral single-colour glyph (shop for the customer, building for a place).
- No gradients: one flat red hero, a flat light tint under the chart line, flat buttons, rings, gauge and rail. Palette: red for actions and earned results, ink, greys, white, and green only on up pills. Tiles share one icon chip treatment; sparklines are all red; the AI ring is red (cites), ink (names), grey (misread), light grey (not yet).
- build.py now asserts no gradient, shadow, monogram, halo, burst or grain class in the output, next to the dash and "Founder" asserts.

The tables below describe the premium pass; where they mention gradients, grain, shadows, glow, pulses, monograms or frosted bars, 0a wins.

## 0. Premium pass (6 Dec): same screen, real craft

Sam on the first draft: structure approved, look "too basic and generic"; he asked for premium elements, cards and components, with no generic vibe-coding kit. Same content, same rows, same honesty rules; every component is hand-built in `build.py` (SVG computed from the rows), `premium.css` and `premium.js`. No shadcn, no Tailwind, no chart library.

| Component | What it is | Why |
|---|---|---|
| Impact hero card | Red mesh gradient (four radial layers on Monster Red), soft-light grain, layered warm shadows; a count-up to "16 places feature you now" and a "+14 since your first scan" glass pill | One focal number, the way Fitness and Stocks lead with one figure; the brand red is earned here because this is the result |
| Climb chart | Hand-built SVG: monotone cubic curve (never overshoots a real value), gradient area, blurred glow under the line, dashed first-scan baseline, two milestone pins (First listing, First article), pulsing end point; drag to scrub any week ("Week of 2 Nov, 9 places") | Robinhood-style chart that tells the compounding story in one look; the scrub makes every week readable without a table |
| Bento metric tiles | 2x2 plus one wide tile: icon chip in its own colour (links blue, mentions teal, AI violet, authority amber), big tabular number with "from N", green delta pill, coloured sparkline with gradient fill, favicon stack of real places (+N), arrow affordance that opens the proof | Stripe and Linear density: number, change and trend at a glance, detail one tap away |
| AI answers ring | Segmented ring, one arc per answer of the newest run: cited, named, misread (red), not yet | Fitness-ring geometry for a share of answers; a misread shows as the one red arc to fix |
| Authority gauge | 270 degree gauge 0 to 10, amber gradient, a tick where it stood at the first scan | Shows a slow-moving score against its own starting point, not against a made-up target |
| Where you were featured | A beeswarm: each place that featured you placed by its Open PageRank on a 0 to 10 line, median marked, the highest ringed in red | Shows the spread of quality, not only the median |
| Top story clipping | Warm paper card with grain, red top rule, outlet masthead, a custom SVG quote mark, Live chip, "Open the live page" and "Checked on the page"; day 3: a three-step track (Approved, Goes out next run, Checked on the page) | Reads like a press clipping, because that is what it is |
| Approval pass | Wallet-style pass: header with kicker, perforation with punched notches, field rows, the red "Only you can write this" block with a live caret, the next two items as stacked strips behind it, drag left to skip, right approves only when nothing is missing | Makes the one thing to do feel like a ticket in your hand |
| Since yesterday | Timeline rail; earned lines get a green node with a small spark burst and an "Earned" card, team work stays a quiet ring; the mascot (look-up pose) heads the summary "2 wins since yesterday" | Work turning into results, readable down the rail |
| The ladder | Vertical progress track with a custom icon per rung (one 24 px, 1.75 stroke set drawn for this screen), filled red nodes for live, red rings for on its way, a glowing "Next up" rung, track segments filled where the rung is climbed | Shows PRmonster is the whole ladder, easy wins first |
| Coming up | Calendar tiles (weekday strip and day number) | Dates scan faster as a tile than as text |
| Day 3 | The approved bounce loop (`lab/brand/3d/bounce.webm`, alpha) cheers in the hero; "Day 3" count-up; baseline chips; the 12 proof check days as a drawn track; rows with no reading yet sit in a "Waiting for a first reading" card with the date first, never a zero | Honest and still alive |
| Chrome | Frosted nav that collapses the large title, frosted tab bar, desktop rail with the active item as a raised white pill and red count badges | Native iOS feel, light only |
| Motion | Count-ups (ease out expo), chart draw-in, ring and gauge fill, cards rising in on scroll, press scale on every card, pulsing live dots; `#still` and `prefers-reduced-motion` show the final state | Motion explains change; it never blocks reading |

Favicons are sandbox copies in `img/fav/` (fetched once from Google's favicon service, never hotlinked); anything without a real favicon gets one neutral glyph, never a letter (flat pass). The plan 39 section 3a kit (no shadows, no tiles, no score rings) is deliberately departed from here at Sam's request; the rest of 3a holds (system font, 44 px targets, translucent bars, one red for what you can act on and for results, light only).

## 1. What changed on the screen, and why

The order of attention is now two-directional: **what the team did, what it earned, what is next, what only you can do.**

1. **Top story** stays the one focal point, but it is now a result whenever one exists: "You are quoted in The Fintech Times", with the passage that names you and "Open the live page". The passage is the `snippet` Placement Proof already saves on the result event. Before anything is live, it is the most important true thing (day 3: "Your first listing is approved").
2. **Your impact** (new, second on phone, right column on desktop). One climb chart, then one row per outcome:
   - The climb: places that feature you, week by week, against a dashed line at your first scan. Two milestones at most ("First listing", "First article"). It tells the compounding story VISION section 1 promises in one glance.
   - Links to your site: a count, "from N" at the first scan, the change, a sparkline, and the split the brief asked for: links that pass authority vs nofollow, ugc or sponsored, counted apart. Customer words, never "backlinks" (VISION section 4).
   - Sites that mention you: your name read on each page, links or not, with "N new this week".
   - AI answers that name you: "5 of 16", how many cite your site, which engines, and on day 3 a misread to fix ("One model took you for Alloya, a US credit union", Aloya's real dry run).
   - Your site authority: Open PageRank 0 to 10, monthly, with the value at the first scan.
   - Where you were featured: the median authority of the places that show you, the highest one, and how many are among the 100,000 most visited sites in Chrome.
   - Footnote: "Tap any number for its proof." Each row opens the list behind it (the page, the day it was found, the source). That is the edge over every tool below: they show estimates, we show counted, live-checked pages.
3. **Ready for your approval**, **Only you can do this**, **Since yesterday**, **Coming up** are kept from the approved native Today (same kit, same inline first item with its one line to write).
4. **Since yesterday** now has two kinds of line: a green tick for what you **earned** (a result event, a link added) and a ring for what the team **did** (drafted, checked, asked). Reading down the list shows work turning into results.
5. **The ladder** (new): one row per rung in route order, easy wins first and journalists last: listings, showcases, awards and programs, podcasts and talks, articles and posts, data stories, Expert Wire, profile and Wikidata fixes, journalists. Filled dot live, ring on its way. It shows that PRmonster is the whole ladder, not pitching (HANDOFF rule 0).
6. **Early state (day 3)** is honest and still alive: "Your starting line is saved. Day 3. Nothing is live yet, and that is normal." The real values that exist go in as the baseline (score 35, AI answers 3 of 6, 0 live with 1 approved and 4 ready). Rows with no reading yet say when the first one comes ("First count Mon 7 Dec"), never a zero that looks like a result. The timeline shows the 12 days your team checks each place after an item goes out (`lib/proof.ts` PROOF_OFFSETS, Starter watch 60 days), so the wait has a shape.

Rules kept: light only, system font stack, no em or en dashes (build.py asserts it), no "Founder" headline (asserted), mascot in the status row as on the live Today, plan numbers only from `plan-caps.ts` (Pro: 8 AI questions a week, runs 06:00 and 14:00; Starter: one run at 06:00, no AI checks, no journalist emails, 60 day proof watch, so Aloya's ladder says "Journalists: on Pro"). The no tiles, pills, rings or gradients rule of the first draft is lifted on purpose by the premium pass (section 0).

What we borrowed, and what we left (from product knowledge of these tools, not re-checked today):
- Ahrefs and Semrush: authority and referring domains as a line over time, with "since" comparisons. Taken: every number has its first-scan value and a trend. Left: their own proprietary scores and "backlink" language.
- Muck Rack and Prowly: coverage reports led by the articles themselves. Taken: the article and its passage lead the screen. Left: modelled "potential reach" and ad value equivalency; we have no honest source for them.
- Brand24: mention counts with a modelled reach. Taken: the mention count. Left: estimated reach. We show only Chrome's own popularity bucket (CrUX).
- Profound and other AI visibility tools: share of answers per engine for a fixed question set. Taken: the same question set every week so weeks compare, named vs cited. Left: scraping consumer chat apps (their terms do not allow it; `lib/ai-citations.ts` keeps to APIs).
- Linear and Stripe: one number, its change and a small trend, then the detail one tap away. Taken as the row pattern.

## 2. Metric source map

| On screen | Where it comes from | Collected today? | What is new | Cost |
|---|---|---|---|---|
| Top story "You are live / quoted on X", the passage, Open the live page | `placements` (verification `supported`) and `subject_events` kind `result` refs (`snippet`, `url`, `found_at`) from `lib/proof.ts` | Code built, `PROOF_ENABLED` off; has work only once items go out (`SUBMISSIONS_LIVE`, `EMAIL_SEND_LIVE` off) | Nothing | Existing: up to 4 page reads and 1 Exa search per item per check |
| Places that feature you, and the climb | Count of supported `placements`, plus the outside pages that featured them at the first scan (`evidence_items` x `sources` with origin earned or directory, as `outsideMentions()` in `today-view.ts`) | Proof built, off; `outsideMentions` live | Weekly series from `impact_snapshots` (migration 37) | 0 |
| Links to your site, follow vs nofollow/ugc/sponsored | `placements.link_rel` (`relOf()` reads the anchor's rel) and `web_mentions.match`/`link_rel` | Placements yes (when on); web_mentions no | Migration 37, mentions sweep | 0 |
| Sites that mention you | Distinct hosts across `placements`, `web_mentions` and first-scan sources; each page read live and matched by `findMention()` | No | Weekly sweep (task 4) | Exa about $0.007 a subject a week from the existing `exa:ladder` pool; GDELT and HN free |
| AI answers that name you, cited, misread | `ai_citation_checks` (migration 35, applied 5 Dec) via `lib/ai-citations.ts` | Built, `AI_CITATIONS_ENABLED` off, Pro only | Proposed: one baseline check at plan start for Starter too (needs Sam's yes, changes plan-caps) | About $0.04 a run (8 Exa answers) plus StaRouter calls |
| Your site authority, 0 to 10, monthly history | `domain_authority` from the Open PageRank API | No | Migration 37, authority job (task 2) | Free: 30,000 domains a month |
| Where you were featured: median authority, most visited | `domain_authority.score` for placement hosts; `crux_bucket` from the CrUX top lists | No | Task 2 and 3 | Free |
| Brief score | `scores.total` (first and newest) | Yes | Nothing | 0 |
| The ladder | Item type per row (`lib/item-types.ts`) from `approvals`, `outreach`, `submissions` states, plus supported `placements` by `refs.item` | Rows yes | Mapping in `impact-view.ts` (task 6) | 0 |
| Since yesterday: earned vs did | `subject_events` customer visible; kind `result` (and link added) is earned | Yes | Icon by kind | 0 |
| Coming up | Desk schedule (`src/inngest/desks.ts`), AI check Monday 05:00 Nicosia (`ai-citations`), `approvals.expires_at`, place deadlines | Yes | "First readings" row until task 6 runs | 0 |
| Reach | Only the CrUX popularity bucket of a place ("among the 100,000 most visited sites in Chrome"). No audience or visitor numbers: no free source is honest enough | No | Task 3 | Free |

Shown in the sample that has no job yet (needs build): the mentions sweep, authority, CrUX, impact snapshots and baseline, the link reclaim line ("Bookkeeping Today added a link", VISION #22), the Expert Wire and data stories desks (VISION #11, #13), profile fix "done" tracking, Proof on journalist emails (needs sending on). The G2 "Only you can do this" row uses the Needs you asks that are built but behind `NEEDS_YOU_ENABLED`.

## 3. Free data sources

Authority (recommended first)
- **Open PageRank API** (openpagerank.keywordseverywhere.com, now run by Keywords Everywhere): a 0 to 10 score per registered domain built from Common Crawl's open link graph, plus global rank, authority-weighted referring domains and a **monthly history back to 2018**, so a new customer starts with a trend instead of a single dot. `POST /v1/domains/bulk`, 100 domains a call, `Authorization: Bearer <key>`. Free plan: 30,000 domains a month, 60 requests a minute. Our need: customer sites plus placement hosts plus the verified Place Bank (about 9,200 domains) once a month fits inside the free plan. The old DomCop endpoint and keys stopped on 30 Sep 2026, so we build on the new one only. Needs a free Keywords Everywhere account (Sam's step) and the key in the vault as a Worker secret `OPENPAGERANK_API_KEY` (rule 35). Sources opened: https://openpagerank.keywordseverywhere.com/v1/openapi.json, https://openpagerank.keywordseverywhere.com/terms (no commercial-use bar in the terms). Plan limits seen in https://keywordseverywhere.com/openpagerank/pricing (search excerpt).
- **Common Crawl web graph ranks** (backup and cross-check): harmonic centrality and PageRank for every host and domain, released about monthly (latest seen: Sep to Nov 2026 graph, published 25 Nov 2026). Free download from data.commoncrawl.org; the host ranks file is about 4.5 GB, so a monthly VPS job streams it once and keeps only our domains. Licence-clean, and it is the raw data Open PageRank is built from. https://commoncrawl.org/web-graphs, https://commoncrawl.github.io/cc-webgraph-statistics.
- **CrUX top lists** for "most visited": Chrome's own popularity buckets (1k, 10k, 100k, 1M), monthly, CC BY 4.0, mirrored as CSV at github.com/zakird/crux-top-lists. Attribution line goes on the detail screen.
- Rejected: Cloudflare Radar ranking (free, but data is CC BY-NC 4.0, no commercial use); Tranco (free API, 1 query a second, but the combined list mixes CC BY-NC sources, so commercial use is unclear); Moz free API (50 rows a month, too small); Ahrefs and Semrush (paid).
- Later, with the customer's own connection: **Bing Webmaster Tools API** `GetLinkCounts` and `GetUrlLinks` list inbound links to a site the customer verified, free. It is the only free source of "who links to you" at page level beyond what we find ourselves. Use the JSON endpoints (the SOAP and POX APIs retired 31 Aug 2026).

Mentions (cheap path, about $2 left in the harvest pool is not touched)
- **GDELT DOC 2.0 API**: free, no key, full-text search of world news in 65 languages over the last 3 months, `mode=artlist`, about one request every 5 seconds. Gives URL, title, domain, seen date (not the publish date). Candidates only: every hit is read live and matched with `findMention()` before it counts.
- **Hacker News Algolia search** (hn.algolia.com/api): free, no key (not re-checked today).
- **Exa search**: already integrated and budget guarded. One search a subject a week from the `exa:ladder` pool ($25, migration 35 applied), never from `exa:harvest`.
- Optional customer step: a Google Alerts RSS feed the customer creates for their name (a Needs you `manual_step`), read by the sweep. Free; it is their account.
- Reads: the VPS browser chain (`liveRead`), no per-call cost.

Not proposed now: checking ChatGPT, Perplexity, Gemini or Copilot consumer apps (terms forbid automated queries). Their official APIs with web search are a paid option for later, with Sam's yes and keys; pricing not checked today. What we can say honestly today: "Exa web answers" and the StaRouter model by name from `ai_citation_checks.model` (for example a Gemini model, no browsing).

## 4. Build plan

| # | Task | Done when | Effort (agent days) | Flag, migration | Needs Sam |
|---|---|---|---|---|---|
| 1 | Migration 37: `web_mentions`, `domain_authority`, `impact_snapshots` with RLS and `grant all to service_role` (the migration 35 lesson) | Dry run BEGIN/ROLLBACK clean, then applied | 0.5 | migration 37 | Yes, to apply |
| 2 | Authority job: Open PageRank client (bulk 100, history), monthly Inngest cron on the 2nd, plus on each new placement host; Common Crawl ranks as fallback on the VPS | Aloya, its placement hosts and the verified Place Bank have a score and history | 1 | `AUTHORITY_ENABLED` | Yes: free Keywords Everywhere account and the key in the vault |
| 3 | CrUX bucket loader: monthly CSV, keep our domains only, attribution on the detail screen | `crux_bucket` set where the domain is in the top million | 0.5 | same flag | No |
| 4 | Mentions sweep: weekly (Monday 05:30 Nicosia), GDELT DOC plus HN plus 1 Exa search per subject, each candidate read live, `findMention()` and `relOf()`, written to `web_mentions`; name-only finds on earned pages become a reclaim suggestion | Aloya's first sweep writes rows with match and rel; nothing counted without a live read | 2 | `MENTIONS_ENABLED` | Yes on the Exa spend (about $0.03 a subject a month) |
| 5 | Baseline at plan start: snapshot every metric the day the plan starts, then weekly (`impact_snapshots`); one AI answer check for every plan at start | Day 3 shows real baselines; later weeks show change | 1 | migration 37 | Yes: Starter gets one AI check at start (plan-caps change, about $0.04 a customer) |
| 6 | `lib/impact-view.ts`, pure, like `results-view.ts`: the climb series, rows, deltas, ladder from item types, earned vs did; every value carries its source | Tests feed rows and get the screen model; no number without a source; zero and pending states | 1.5 | none | No |
| 7 | Today UI: Impact block, climb chart, sparkline rows, ladder, two kinds of feed line, early state, desktop two columns, in `today-native.ts` and the kit | Matches these shots at 320, 390, 1280, 1440; no overflow; reduced motion | 2.5 | shows only rows whose job is on | Yes on the built screen |
| 8 | Proof behind each number: a pushed screen per row (pages, day found, rel, authority, source), reusing Results | Every row opens its list | 1.5 | `PROOF_ENABLED` for placements | No |
| 9 | Tests and QA: pure builders, honest zero and pending states, dash test, pricing-copy test if plan-caps changes, Playwright smoke | Green | 1 | none | No |
| | **Total** | | **11.5** | | |

Later (not in the 11.5): Bing Webmaster connection (1.5 days, customer step), link reclaim desk (VISION #22), official AI APIs as extra engines (paid, Sam's call).

Order: 1, 6 and 7 can start on fixtures at once; 2 to 5 fill real rows; Today shows a row only once its job runs, so nothing half-built reaches a customer. Deploy only on Sam's yes; every flag stays off until then.

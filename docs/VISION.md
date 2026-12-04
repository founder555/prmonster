# PRmonster: the vision, in one place

Written 2026-12-04 from `docs/plans/00` to `34`, `HANDOFF.md`, the autonomous-system blueprint, foundation and build plans, `docs/24` to `29`, the research expansion, the infrastructure plan and the live homepage. Newest wins where they disagree; conflicts are noted. Read this before writing any copy, email, screen or desk.

## 1. What PRmonster is

**The one line.** "Press coverage for everyone." (Sam, 23 Nov, `plans/21` §1; live homepage)

**What that means, in Sam's words.**
- "We give people and businesses PR: what they say, their work, their projects and their art, taken into newspapers, magazines, blogs, podcasts, articles, research and every other place reputation is built. The goal is a strong digital presence and real credibility. Not only expert quotes." (`plans/21` §1)
- "PRmonster is a PR firm that runs on its own and gets people, companies, projects and art featured, quoted, promoted, linked and cited. Not a guide." (`26` narrative)
- Headline: "Be known for what you do." Hook: "Where does your work belong?" Steps: Scan, Shape, Spread. (`plans/21` §1, live homepage)
- "Answering journalist requests and adding voice input are copyable features, not an edge." (Sam's brief, `plans/19`)
- "We can't do the hard part first else we will fail and people will leave." (Sam, 27 Nov, `HANDOFF` §1)
- "We are launching globally not for cyprus so stop tailoring for cyprus." (Sam, 19 Nov, `HANDOFF` §1)

**Who it is for.** Everyone with real work worth knowing: founders and businesses, experts and practitioners, executives and job seekers, creators, authors and artists, local professionals, and people repairing their reputation (`28` §1, blueprint §4 audience routing). Each group gets a different first result and different guardrails (no job-search publicity by default for job seekers; a private, legally reviewed lane for reputation work).

**The plot (the story the product tells).**
1. A visitor gives us one thing: a name, a link, a CV, a portfolio, their art (homepage, `28` scene 1).
2. A team of agents researches who they are and where people like them get featured. The visitor watches real work happen, and should think: "This thing is already working for me. It's a PR firm." (`28` §1)
3. They get a Press Brief: who they are, what already exists, their strongest stories, the places they belong, what is holding them back, a first move. Every fact sourced.
4. They hire the firm ($25 or $100 a month). From then on the firm works every week: it finds places, writes in their own words, prepares listings, applications, articles, stories, guest requests and pitches, and asks only for approvals, facts and files.
5. Wins come first (easy listings), then bigger rooms: showcases, awards, podcasts, programs, articles, data stories, wire pickups, journalists.
6. Every result is proven with the live link. Each placement feeds credibility, search and AI answers, which makes the next placement easier. That compounding is the point (`plans/19` "compounding chain").

**What it is not.** Not a pitch bot, a HARO clone, a backlink seller or a guide: "Supply outlets; don't chase requests. Journalist requests are one input, never the product." (`plans/21` §1)

## 2. Everything PRmonster does (beyond pitching)

Find and understand
1. **Press Scan:** identity, every mention, profile and gap, with sources (`26`; blueprint §4).
2. **Press Brief, live:** score with its formula, stories, evidence, places, holding back, questions; rewritten as things happen, with "what changed" (`HANDOFF` §7; `plans/33` §2.6).
3. **Place Bank:** 3,000+ verified places that can host or feature the customer, free and new ones included (`HANDOFF` §1).
4. **Opportunity Radar:** calls for experts, podcasts, awards, lists, directories, CFPs matched daily (`26`).

Get listed and recognised
5. **Listings and directories:** directories, review platforms, marketplaces, local directories, research deposits (`src/lib/routes.ts`; `HANDOFF` rule 29).
6. **Showcases and launches:** launch platforms, galleries and exhibitions (`routes.ts`).
7. **Awards, grants and programs:** applications drafted in the customer's words (`routes.ts`; `plans/16` L28).
8. **Podcasts and speaking:** guest requests, a CFP radar, `podcast:person` tags that turn an episode into a crawlable credit (`plans/08` L4).

Create stories worth covering
9. **Contributed articles and bylines** for trade and niche outlets (Practitioner Evidence Desk, `plans/21` §3).
10. **Owned newsroom** with NewsArticle schema (`plans/21` §3).
11. **Expert Wire:** human-origin articles under a free republish licence for starved local, trade and newsletter outlets, with pickup tracking. Sam said YES to this desk (`plans/19` #1, `plans/21` §9).
12. **Release-Day / Rapid Reaction:** official releases and breaking news turned into analysis plus the customer's reaction within hours, one roundup to opted-in journalists (`plans/21` §3, `plans/17` #5).
13. **Data stories:** original data, regional data kits with a DOI, press-ready data packs and charts under CC BY, living data pages, honest surveys (never synthetic polls sold as polls) (`plans/10`).
14. **Newsjacking signals:** Wikipedia pageview spikes and GDELT, so a story is caught early (`plans/08` L5).
15. **Free-release record:** distinct, nofollow, labelled versions on PRLog, openPR, EIN for a dated, crawlable record (`plans/19` #6).
16. **Vendor case stories and partner programmes, Useful Resource Clinic** (later desks, `plans/21` §3; blueprint §6).

Build credibility that lasts
17. **Credibility Builder:** profiles, directories and owned pages brought up to standard (`26`).
18. **Entity hygiene:** Wikidata readiness, Organization/Person schema with `sameAs`, Knowledge Panel and Google Search profile claims (`plans/08` L6; `plans/14` L23.5).
19. **AI-citation layer:** versions where AI engines cite (LinkedIn, YouTube, Medium, newsroom, Wikidata); citations measured, never promised (`plans/21` §3.4).
20. **AI-answer correction:** log wrong AI answers about the customer, draft the fix or a GDPR Art 16 request (`plans/08` L6 #3; `plans/17` #9).
21. **"As quoted in" pages and share cards:** indexed only after verification plus one live placement (`plans/14` L22).
22. **Unlinked-citation reclaim:** a polite note offering the source link when coverage cites without linking (`plans/10` L12).
23. **Reputation stewardship and career evidence:** private, identity-checked lanes (blueprint §4).

Prove it and keep improving
24. **Placement Proof / Results:** live link, screenshot, date, label (earned, owned, paid, syndicated), how it happened; zero coverage stays visible (`plans/33` §2.5).
25. **Trust layer:** Quote Receipts, claim checks, Proof Card. Kept as internal controls under v3, shown where they help (`plans/17`, `plans/21` §1).
26. **Weekly report and idle-month alternatives:** when nothing is due, do real useful work or pause; never invent news (blueprint §5).
27. **Learning from outcomes and edits:** "what your agent learned", edit-based style (`plans/15` L26-27; Sam moved this into launch scope, `plans/33` decisions).

Reach the customer
28. **Channels:** email approvals now; Telegram, WhatsApp, Slack approve-only later; an earned-media MCP server and A2A card; Zapier/n8n; a WordPress live trust card (`plans/12`).

And, one route among many:
29. **Journalist pitching:** last in route order, Pro only by default, cold pitching only after the lawyer's read (`HANDOFF` rules 29 to 31).

## 3. Strategy

**Phases.**
- Build (newest, `plans/33` §8 and `HANDOFF` §8): 0 decide and design; 1 foundation (live); 2 approve-only loop (Today, Review, live Brief, Places, digest; nothing leaves the building); 3 submissions live with proofs, placement verifier, Results; 4 pitches sent (contacts with source, Art 14 notice, suppression, dedupe, replies, follow-ups); 5 scale.
- Desks (`plans/21` §3): Practitioner Evidence, then Release-Day / Rapid Reaction, then Expert Wire, then the AI-citation layer; later regional data kits, vendor stories, resource clinic, permissioned requests.
- Dispatch order (Sam, 27 Nov, `HANDOFF` rule 29): easy listings, medium, hard, then other routes (podcasts, programs, showcases, awards), journalists last. Headline metric: time to first live listing, then live listings per month (`HANDOFF` §1).

Route order decides what the firm *sends* first; the desks decide what it *makes*. Only the dispatch side is built (see audit).

**Moat.** Not drafting. The edge is (`plans/19`, `plans/21` §4, `plans/00` §2):
- Supply side: outlets subscribed to the Wire and journalists opted into Rapid Reaction come to us.
- Pickup and outcome data nobody else has, pooled to pick the next story.
- A verified Place Bank with real rules, fees and freshness.
- Honesty and compliance as product: own words, sourced claims, labels, Art 50 marking, no guarantees.
- The compounding chain: data, kits, Wire pickups, release record, owned and social versions, AI citations, higher pickup rates.

**Growth** (`plans/00` §4, `plans/14`, `plans/17` §6): SEO and GEO pages (alternatives, "how to get featured in [outlet]", glossary, consistent entity facts); free tools (Press Scan, "Am I quotable?", "Who does AI quote in my field?", a journalist-side verifier); loops (placement share cards, referral credit paid only on the invitee's first live placement, a public results ledger, building in public, an open-sourced request schema and linter); dogfooding on StaUniverse ventures; directories and MCP registries.

**Business model.**
Free Press Scan, Starter $25/month, Pro $100/month (Sam, 24 Nov); journalist pitching Pro only by default; draft caps 3 a day / 30 a month Starter, 5 / 80 Pro (`plans/34` S1). Superseded: pay-per-placement (`plans/00`, `16`) and $49/$99/$199 (`plans/21`). Agency white-label and a university tier remain ideas.

**Deliberately out of scope.**
- Guaranteed coverage, "featured or refunded" (v3 overrides 07; `HANDOFF` honesty).
- Selling backlinks, PBNs, bought follow links, mass identical copies; say "earned links" (`plans/21` §1, `plans/19` risks).
- A request-answering clone as the product; bots on human-only platforms (Connectively, Qwoted) (`plans/21` §3, `plans/17` §7).
- Voice capture as the edge, cloned voices, synthetic polls sold as surveys (`plans/21`, `11`, `10`).
- Creating Wikipedia articles for clients, auto-signing journalists up, open-tracking pixels (`plans/08`, `09`, `33` D7).
- Fake numbers, invented coverage, "journalists interested" (`28` §4, `HANDOFF` honesty).
- Doing the customer's payment, CAPTCHA, login or account creation (`HANDOFF` rule 32); country tailoring (global launch).

**Conflicts resolved (newest wins).**
- Positioning: "journalists actually pick" (`00`), then "journalists trust" (`17`), then "Press coverage for everyone" (`21`, `HANDOFF`, live). Use the last.
- Headline: `28` fixed "You don't need to be famous to get featured."; the live, approved homepage says "Be known for what you do." The homepage is the baseline (`HANDOFF` rule 7).
- Name: v3 recommended Earnedby; Sam kept PRmonster.
- Cold pitching: v3 said consent-first at launch; Sam (27 Nov) kept cold journalist pitching in scope pending a lawyer.
- Exa cap: blueprint $25 benchmark vs infra plan $250 shared cap; built as $250 with a $25 sub-pool, awaiting Sam.
- Pilot niches: v3 asked for two; never chosen. The audience is everyone.

## 4. Product vocabulary

**Use**
- The firm, your PR team, your team. Press Scan, your brief, Places, Results, Placement Proof. Scan, Shape, Spread.
- Name each item by what it is: listing, showcase listing, application, award entry, guest request, talk proposal, article, story, data story, reaction, release, profile fix, correction, email to an editor. "Pitch" only for an email to a journalist.
- For anything waiting: item (or draft while it is still words), "ready for your approval", "Approve".
- Featured, quoted, listed, cited, published, live. Coverage, mentions, earned links, credibility, digital presence. Wins, results, proof.

**Avoid**
- "Pitch" as the word for everything; "Pitch Desk" in customer copy.
- "Backlinks", "backlink campaigns", "link building"; "outreach" or "autonomous outreach" as the product.
- "Guaranteed", "featured or refunded", "journalists interested", counts we cannot source ("12 pitches this week").
- "Invisible", "no online presence"; unlock, leverage, supercharge, seamless, AI-powered, innovative; em and en dashes.

## 5. Audit: where the product narrowed to pitching

Ranked by how much each one shrinks the vision, with the fix (proposals only; no code was changed).

1. **Approval digest email labels everything "PITCH".**
   - Where: `src/lib/approval-notify.ts` `storyOf()` and the Novu body (`lab/email/novu-approval-needed.html`): when a title has no colon, the kicker is "Submission" for kind submission, else "Pitch".
   - Why it bites: every Pitch Desk item (directory listings, showcases, podcast guest requests, award and grant applications) has `approvals.kind = "outreach"` (`pitch-service.ts` `draftCard`). So a Crunchbase listing arrives as "PITCH". Lab samples and the Novu preview payload use "Pitch to Cyprus Mail: ...".
   - Fix: store the item type on the card (add `item_type`, or pass `o.place_type` into `DigestItem`). Kicker from type plus place: "Listing · Crunchbase", "Application · EIT", "Podcast · X", "Email to an editor · Cyprus Mail". Drop "Pitch to" sample titles.
2. **"Pitch Desk" is the customer-facing author of all work.**
   - Where: `src/lib/approvals.ts` `requestItemApproval` writes "The Pitch Desk drafted a directory listing for X. It waits for you in Review." into Today's feed; `today-view.ts` parses it.
   - Fix: "Your team drafted a listing for X." Rename the desk internally to Writer or keep the internal name, but never show it.
3. **The desk set is only five types, and articles fall into "journalist email".**
   - Where: `pitch-desk.ts` `PLACE_TYPES` is directory_listing, saas_showcase, journalist_email, podcast_guest, program_application. `placeType()` defaults newsletter, contributed_article and community to journalist_email.
   - Effect: a byline or community post shows as "Email to a newsroom" and `autodraft.ts` makes it Pro only, so Starter loses bylines. No type exists for articles, data stories, reactions, Wire pieces, releases, profile, entity or AI fixes.
   - Fix: add item types `contributed_article`, `newsletter_feature`, `community_post`, `talk_proposal`, `award_entry` (split from grants), and gate only true journalist emails behind Pro. Plan the Evidence, Release-Day and Wire desks as their own producers into the same approvals queue (`plans/21` §3).
4. **Digest and Today speak only in "drafts".**
   - Where: digest headline "Three drafts wait for your yes", subject "Three drafts wait for you", CTA "Review drafts", footer "while drafts wait for you" (`approval-notify.ts`, Novu body). Today: "N drafts wait for you", button "Review drafts" (`today-view.ts`, `today-html.ts`).
   - Effect: questions, stops and replies (already in `ApprovalKind`) cannot be named.
   - Fix: "Three items are ready for your approval" (or by type: "A listing and two applications are ready for you"); CTA "Open Review"; footer "while something waits for you".
5. **Paywall and homepage pricing sell pitches, outreach and backlinks.**
   - Where: `web/paywall.html`: "writes it in your words, pitches it and proves what lands", "Pitches drafted in your voice", Pro "Autonomous outreach and follow-ups", "Backlink campaigns". Homepage pricing repeats "pitches drafted", "autonomous outreach", "backlink campaigns".
   - Conflict: v3 says "earned links", never backlinks.
   - Fix: Starter "Listings, applications and stories drafted in your words, ready to approve; profile upgrades; Placement Proof". Pro "Everything in Starter, plus articles, rapid reaction, podcasts and journalists, and AI-citation tracking". Remove "backlink campaigns". Homepage change needs Sam's yes (rule 7).
6. **Scan flow upgrade sheet invents numbers and centres pitching.**
   - Where: `web/v3/index.html`: "12 pitches drafted for your approval this week" and "30 new places checked for you every day" are hard-coded (caps are 3 a day Starter). Also "We: Write every pitch in your words. Pitch, and follow up.", desk name "Pitcher", "Ready to be pitched?" with "five things journalists look for", "your first pitch", and an em dash in "Save it to open it, it's free".
   - Fix: no fixed counts; "Your team keeps going: places checked, items drafted for your approval, every mention tracked". "Write everything in your words. Place it, follow up, prove it." "Ready to be featured?" "your first move". Remove the dash.
7. **Today's purpose line reduces the goal to a link.**
   - Where: `today-view.ts`: "Each one is a chance at your first outside link."; presence block leads with "Earned links".
   - Fix: "Each one is a chance at your first outside feature." Lead presence with "Where you are featured" (coverage, listings, appearances), then earned links.
8. **Review orders journalists second.**
   - Where: `review-view.ts` `ORDER` = directory_listing, journalist_email, podcast_guest, saas_showcase, program_application. This contradicts route priority (journalists last). `KIND` falls back to "Listing" for unknown types.
   - Fix: order by `approvals.route_rank`, the same as Today and the digest.
9. **Internal names** (`/api/pitches/*`, `appui.ts` "Pitch Desk drafts", `tools/build-app1.py`): low priority; new desks should use `/api/items` so they do not inherit the word. The Brief page (`brief10.ts`, `web/v3/brief.html`) has no "pitch" copy and is the broadest surface today; keep it so.

Results, placement verifier, Wire, data, newsroom, entity and AI-citation work are not in code yet. Those are planned phases; copy must promise only what runs.

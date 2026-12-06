# PRmonster launch strategy, December 2026

Written 2026-12-06 (late evening EET) for Sam. Scope: competitive landscape, capability ideas, a near-zero-budget launch plan to mid February 2027, business model, underserved markets, and the top 10 next moves.
Read first: `docs/VISION.md`, `docs/HANDOFF.md`, `docs/plans/38-plan-to-launch.md`, `docs/plans/39-app-complete.md`, `src/lib/plan-caps.ts`, `src/lib/mission.ts` (branch `feat/app-build`, read at 766a169; flags updated to 9753092).

How to read this
- Every price and fact carries the URL it was read from (pages fetched 2026-12-06 unless marked). "(excerpt)" means the figure came from a search result excerpt and the page itself was not opened; verify before quoting it in public.
- **Estimate** marks anything that is my judgement or arithmetic, not a published number.
- Customer-facing copy suggestions are in quote blocks and use no em or en dashes. Nothing here changes code; `plan-caps.ts` is quoted, not edited.

---

## Executive summary (10 lines)

1. The AI PR agent field got crowded in the last eight weeks: Preston (Intelligent Relations, $250), MediaClaw ($1,000), Pytch, InsightFuse ($49/$149), TAIPR ($29 to $299), EarnedDesk ($199), Newsbound ($2,000/$3,000), and a free one for UK SMBs (toro by iwoca). Almost all of them are journalist-pitching tools.
2. PRmonster's open lane is everything they skip: listings, showcases, awards, grants, podcasts, profile and Wikidata fixes, AI-answer fixes and Placement Proof, done for the customer, approval first, for $25. Nobody else sells that whole ladder at that price.
3. AI visibility is now a paid category on its own (Peec from $95, Otterly from EUR 29, Profound enterprise only since Sept 2026) and free graders are everywhere (HubSpot, Semrush, Ahrefs). PRmonster should measure AI answers and then fix them; that second half is the gap.
4. The banger at first drop is not more features. It is a free, shareable public Press Score plus a "What does AI say about you?" check, both of which end in a real first fix the firm can do that week.
5. Ship one visible proof loop before launch: PRmonster lists PRmonster (BetaList has an agent API that drafts a submission and returns a claim link), and every live placement becomes a public Placement Proof page.
6. Launch sequence: private pilot in January, BetaList and directories from late January, Product Hunt on Tue 16 Feb 2027, Show HN on Wed 17 Feb, written channels only (no calls needed).
7. Keep Starter $25 and Pro $100. Add a founding-member annual offer for the first 100 and a one-off Launch Pack; never per-placement pricing or guarantees.
8. Unit economics look healthy on paid plans (my estimate: under $8 a month of variable cost on Starter), but the free Press Scan is the risk: the code allows up to 300 LLM calls per scan, so per-scan cost must be measured and capped before any public spike.
9. Underserved markets with real numbers: African startups (US$4.1B raised in 2025 across 570 deals; Ghana 5th by ventures funded), 33.9 million EU SMEs, about 1.9 million US nonprofits. Multilingual drafts and regional place packs open them.
10. Top next moves: measure scan cost, fix the homepage honesty items (sample quote, journalist line, legal links), build the public Press Score and AI check, dogfood the ladder on PRmonster and the StaUniverse ventures, then launch on 16 Feb.

---

## 1. Competitive landscape

### 1.1 The players (verified on their own pages unless marked)

| # | Player | What it does | Price (as published) | Source |
|---|---|---|---|---|
| 1 | **Featured** (also runs HARO) | AI PR workspace: journalist requests from HARO, LinkedIn and more, podcasts, bylines, awards, speaking, GEO visibility, media monitoring, competitor watch. All features on every plan; only daily AI usage scales | Free; Lite $29/mo annual or $39 monthly; Pro $79/$99; Pro+ $239/$299; Team $159 to $1,499 | https://featured.com/pricing ; HARO "Powered by Featured": https://www.helpareporter.com/ |
| 2 | **Qwoted** | Expert/journalist request marketplace | Basic free (2 pitches/mo, 2 h delay); Pro $149.99/mo or $1,188/yr (35 pitches/mo); Team and Amplify (managed) by quote | https://www.qwoted.com/pricing/ |
| 3 | **Source of Sources (SOS)** | Peter Shankman's free request emails, up to 3 a day; strict off-topic ban | Free | https://www.sourceofsources.com/ |
| 4 | **MentionMatch** (formerly Help a B2B Writer) | Connects B2B writers with expert sources; "8,000+ sources" | Pricing not readable (JS page) | https://helpab2bwriter.com/ (redirects to MentionMatch) |
| 5 | **Intelligent Relations / Preston** | AI PR agent: reads your site, builds a 3-month campaign, finds journalists, drafts outreach; human advisors on higher plans | SaaS $250/mo; + Advisor $999; Managed $4,000 / $7,000 | https://www.intelligentrelations.com/pricing ; agent launch 21 Oct 2026: https://www.globenewswire.com/news-release/2026/10/21/3385555/0/en/intelligent-relations-launches-always-on-ai-pr-agent.html |
| 6 | **InsightFuse** | Autonomous journalist pitching from your own Gmail/Outlook, reads replies, follows up; 799k profiles; no open pixels | Free search; Starter $49/mo; Pro $149/mo; Agency $399 | https://insightfuse.com/ |
| 7 | **TAIPR** | Story angles, journalist matching, pitch drafts for founders, family businesses, nonprofits, local businesses; user sends | Spark $29; Starter $99; Solo $299 /mo | https://taipr.com/ ; nonprofit launch on GivingTuesday (excerpt): https://www.accessnewswire.com/newsroom/en/business-and-professional-services/taipr-launches-on-givingtuesday-to-help-small-nonprofits-get-the-1547867 |
| 8 | **EarnedDesk** | Daily news brief, 5 response ideas a day, journalist behind each story; you send | $199/mo; founding $500 for 12 months; Agency $149 per business | https://theearneddesk.com/ |
| 9 | **Newsbound** | Agentic PR for B2B tech: newsjacking, podcasts, newsletters, awards, bylines; PR veteran on Unlimited; AI visibility dashboard | Pro $2,000/mo; Unlimited $3,000/mo | https://www.newsbound.ai/product |
| 10 | **PRBot** | HARO-style answering with a DR30+ link guarantee | $249.75 / $416.42 / $833.08 per month (annual view) | https://prbot.ai/pricing ; deeper teardown in `docs/plans/02-competitors-risk.md` |
| 11 | **Semrush AI PR Toolkit** (was Prowly) | AI-cited media database, email outreach, monitoring, competitor coverage | Base $149; Pro $279; Business $499 /mo | https://www.semrush.com/kb/1575-ai-pr-toolkit-pricing-and-plans ; https://prowly.com/pricing |
| 12 | **JustReachOut** | Journalist outreach and pitch requests | $98 to $331/mo annual; $147 to $497 monthly; White Glove $1,997 | https://justreachout.io/pricing |
| 13 | **Peec AI** | AI search visibility tracking (ChatGPT, Perplexity, AI Overviews, AI Mode, Gemini and more), gap analysis, recommended earned and owned actions | Starter $95; Pro $245; Advanced $495 /mo | https://peec.ai/pricing |
| 14 | **Otterly.AI** | AI search monitoring and GEO audit | Lite EUR 29 (16 prompts); Standard EUR 189; Premium EUR 489 /mo | https://otterly.ai/pricing |
| 15 | **Profound** | Enterprise AI visibility and "AI Marketer" agents; retired Starter and Growth plans in Sept 2026 | Enterprise, custom only | https://www.tryprofound.com/pricing |
| 16 | **Brand24** | Social and media monitoring; AI Visibility as an add-on | $199 to $599/mo annual; Enterprise from $1,499 | https://brand24.com/prices/ |
| 17 | **ListingBott** | Done-for-you submission to 100 directories by a human team, report after | $299 one-off (rising tiers), $99/mo for 20 a month | https://listingbott.com/ |
| 18 | **BetaList** | Launch listing site, ~20 startups a day, newsletter 70,000+; has an **agent API** that drafts a submission and returns a claim link for the founder to pay | Lite / Standard / Premium (prices shown at checkout) | https://betalist.com/agent |
| 19 | **EIN Presswire** | Release distribution | $149 for 1; $499 for 5 (+2 Dec special); $999 for 15 (+5) | https://www.einpresswire.com/pricing |
| 20 | **toro** (iwoca) | Free AI PR assistant for UK small businesses; drafts releases and pitches, does no sending | Free | Newsprint map (fetched): https://www.newsprint.com/research/pr-software/ai-pr-assistants |

Also seen, not verified on their own pages: MediaClaw ($1,000/mo standard, per its press release, https://www.globenewswire.com/news-release/2026/10/16/3382535/0/en/mediaclaw-debuts-agentic-ai-platform-to-automate-public-relations.html, excerpt), Pytch ($49/$99, https://pytch.cc/alternatives/mediaclaw, excerpt), HubSpot AEO ($50/mo for 25 prompts after the free trial, https://www.hubspot.com/products/AEO, excerpt). Free AI graders: HubSpot AI Search Grader (https://www.hubspot.com/ai-search-grader), Semrush free AI visibility checker, 3 checks a day (https://www.semrush.com/free-tools/ai-search-visibility-checker), Ahrefs free checker (https://ahrefs.com/ai-visibility-checker).

### 1.2 What the map says

- **Three crowded buckets, one empty one.** (a) Journalist pitching agents (Preston, InsightFuse, Pytch, TAIPR, EarnedDesk, Newsbound, MediaClaw, JustReachOut). (b) Request marketplaces (HARO/Featured, Qwoted, SOS, MentionMatch). (c) AI visibility trackers (Peec, Otterly, Profound, Brand24, Semrush, HubSpot). The empty bucket is **done-for-you earned visibility across the whole ladder** at a solo-founder price.
- **Wave timing.** Preston's agent (21 Oct), MediaClaw (16 Oct), Pytch (19 Oct), toro (Oct), Newsbound out of stealth (17 Nov), TAIPR's nonprofit push (1 Dec). By February the "AI PR agent that pitches journalists" message will be noise. PRmonster must not launch on that message.
- **Journalist channels are hostile to bots.** Qwoted bans AI-written pitches and HARO requires human sources (sources in `docs/plans/02`). Featured's own data (same doc) shows AI pitches picked about 1 in 10 vs about 1 in 3 for human ones. This validates "journalists last".
- **AI visibility is sold as a dashboard, rarely as a fix.** Peec lists "recommended actions" and gap analysis but does not do the work; Profound moved upmarket. A $25 to $100 firm that reads AI answers and then gets the customer listed where AI engines look is unclaimed.
- **Price anchors.** Lowest done-for-you pitch tools sit at $29 to $49 (TAIPR Spark, Featured Lite, InsightFuse Starter); agent-plus-human at $250 to $3,000. PRmonster at $25 is the cheapest done-for-you offer on this page.

### 1.3 Gaps PRmonster can own

1. **The ladder, not the pitch.** Listings, showcases, awards, grants, podcasts, profiles, Wikidata, AI answers, citation reclaims, then journalists. Competitors start and end at journalists.
2. **Placement Proof.** Live link, date, passage, screenshot, label (earned, owned, paid, syndicated). Competitors report "pitches sent" and "replies"; almost none prove the result page by page.
3. **Measure then fix AI answers.** Read what ChatGPT, Perplexity, Gemini and Google say, then file the fixes (profiles, Wikidata, listings AI engines cite, corrections). Trackers stop at the chart.
4. **Everyone, not B2B tech.** Artists, academics, creators, local professionals, nonprofits, non-English founders. Newsbound is B2B tech; most tools assume a SaaS with a press kit.
5. **Approval first, honest by design.** No guarantees, no bought links, own words, sourced claims. With the field rushing to autopilot (InsightFuse, Pytch), "nothing leaves without your yes" is a selling point.
6. **Agent-native distribution.** Platforms are starting to publish agent APIs (BetaList). A firm that already runs agents can plug into these first.

---

## 2. Capability ideas, ranked by impact vs effort

Effort is rough agent build days (one focused session), all **estimates**. "Built" means code exists in `feat/app-build`. Flag state as of 23:2x EET 6 Dec (PROGRESS, commit 9753092): MENTIONS, PROOF, AI_CITATIONS, NEEDS_YOU, RAPID_REACTION and AUTHORITY are on; SUBMISSIONS_LIVE and EMAIL_SEND_LIVE stay off, so nothing leaves in a customer's name yet.

| Rank | Capability | Why it wows | Data sources / APIs (free first) | Agent-days |
|---|---|---|---|---|
| 1 | **Public Press Score page** (`/score/<name>`), shareable card and OG image, rescan monthly | People share scores; it is the lead magnet and the before/after proof in one | Existing scan; Open PageRank (free 30,000 domains/mo per HANDOFF); GDELT DOC API; HN Algolia; Wikidata API | 3 |
| 2 | **"What does AI say about you?"** free check across 3 engines, ending in 3 concrete fixes | Every founder asks this now; free graders (HubSpot, Semrush, Ahrefs) stop at a score; ours ends in work the firm can do | Exa Answer ($0.005 a call per plan 37); Gemini grounding (5,000 free search requests/mo, then $14 per 1,000, https://ai.google.dev/gemini-api/docs/pricing); Perplexity Agent API web_search $0.0025 per call (https://docs.perplexity.ai/getting-started/pricing) | 3 to 4 (AI-citation desk is built and on, Pro only) |
| 3 | **Agent-native submissions**, starting with BetaList's agent API (draft, then claim link to the customer to review and pay) | "Your PR team submitted you to BetaList while you slept" with a real claim link; fits the needs-you model exactly | https://betalist.com/agent (POST /agent/submissions, idempotency key, status polling) | 1 to 2 |
| 4 | **Placement Proof public pages and an "As featured in" badge** (only after verification and one live placement) | Visible, linkable proof; every badge is a backlink-free referral loop to PRmonster | Built (`proof.ts`, flag on since 6 Dec; nothing has gone out yet to prove); VPS screenshots | 2 to 3 |
| 5 | **Live journalist request radar**, matched to the customer, drafted in their words, sent by the customer | Same-day requests with an answer ready; complements the ladder without becoming a bot on human-only platforms | Bluesky #journorequest (public feeds exist, e.g. https://bsky.app/profile/did:plc:h5yj2pp7m5yr4i6o4gttybgj/feed/aaaiiwq7sojkg); SOS emails (free); HARO daily (free); #journorequest is 94% of request tags in one July 2026 sample (https://journopig.com/journorequest, excerpt) | 4 |
| 6 | **Monday impact report** (email and in app): what changed, what went live, what AI now says, what is next | The retention hook; turns quiet weeks into visible progress | Existing impact jobs (authority, mentions), Proof, AI checks | 2 |
| 7 | **Firm at work live view** ("what your team is doing now and next", pause/resume) | The "this is a real firm" moment from `plans/28` | Planned as A11 in plan 39 (`agent_tasks`, `subject_events`) | 1 to 2 |
| 8 | **Awards, grants and programs calendar** with deadlines, ICS feed and needs-you reminders | Deadlines are urgent and concrete; regional packs (EU, Africa, Cyprus) make it feel personal | Place Bank (about 9,789 places per PROGRESS 2026-12-05); each place's own page | 3 |
| 9 | **Competitor coverage gap**: where similar people got featured and you did not, each gap a ready item | Peec and Semrush Business ($499) sell this as analysis; we turn it into drafts | Exa, GDELT, HN, Proof data | 3 to 4 |
| 10 | **Wikidata and entity readiness check** (sameAs, Organization/Person schema, consistent facts; never Wikipedia articles) | Directly moves AI answers and knowledge panels; few tools do it | Wikidata API (free), schema validator, own pages | 3 |
| 11 | **Podcast guest matching** with a one-sheet and `podcast:person` credit | Podcasts accept new voices; easy rung for experts and creators | Podcast Index API (free, https://podcastindex.org/); Listen Notes free tier 150 requests/mo (https://www.listennotes.com/api/pricing/) | 4 |
| 12 | **Profile desk producer** (bio, links, sameAs fixes drafted for the customer's own profiles) | Already promised on the homepage ("profile upgrades"); must run before launch (plan 38 Phase 5) | Brief profiles, StaRouter | 2 to 3 |
| 13 | **MCP server: "ask your PR firm" from ChatGPT or Claude** | Featured, Peec, Brand24 and Newsbound all ship MCP; cheap to match, good for directory listings (MCP registries) | Existing APIs | 2 to 3 |
| 14 | **Hosted press room** per customer (NewsArticle schema, press kit, facts page) | An owned page AI engines can cite; Featured sells Press Rooms | Brief data, Cloudflare | 3 |
| 15 | **Data stories from open data** (chart, method note, CC BY pack), never synthetic polls | Original data is what journalists and AI engines quote | Eurostat API, World Bank API, OECD, GDELT | 5 to 6 |
| 16 | **Newsjacking radar** (Wikipedia pageview spikes, GDELT) feeding Rapid Reaction | Timeliness feels like magic | Wikimedia pageviews API, GDELT | 2 (Rapid Reaction built and on, Pro only) |
| 17 | **Unlinked citation reclaims** | Turns existing mentions into links politely | Proof and mentions data | 2 to 3 |
| 18 | **Multilingual drafts and regional place packs** (Greek, French, Portuguese, Spanish, Arabic, Swahili first) | Opens non-English markets most tools ignore; Peec already tracks Naver and ERNIE | StaRouter, Place Bank tags | 4 to 5 |
| 19 | **Approve-only Telegram / WhatsApp / Slack** | Approvals where people already are; written, async | Telegram Bot API (free); Slack apps | 3 |
| 20 | **Async founder Q&A**: three written questions a week to feed stories, no calls | Fits introverted users and Sam himself; better source material | Email in, existing Writer | 2 |
| 21 | **AI citation attribution**: which placements AI engines now cite | Closes the loop from placement to AI answer | AI-citation desk plus Proof | 2 to 3 |
| 22 | **Expert Wire** (republish licence, pickup tracking) | Supply side moat from VISION | Owned newsroom, pickup checks | 6 to 8 |
| 23 | **Agency workspace** (white-label reports, client approval links) | InsightFuse, EarnedDesk, Featured all sell agency tiers | Workspaces exist (Pro 5) | 4 |

What I would build for launch: 1, 2, 3, 4, 6, 7, 12 (about 15 to 18 agent days, **estimate**). Everything else after launch, in plan 38 month order.

---

## 3. Go-to-market for a banger launch on a near-zero budget

### 3.1 The angle

Not "AI PR agent". The story is: **a PR firm for people who never had one, that starts with the easy wins and proves every result.** Underdog, honest, global.

Suggested lines (no dashes, no "Founder" headline, no guarantees):
> Your PR team, for $25 a month.
> We start with the places that say yes, and show you the live link every time.
> Ask what AI says about you. Then let us fix it.
> Press coverage for everyone. Even if nobody has written about you yet.

### 3.2 Free tools and lead magnets

1. **Press Score** (public, shareable, rescan monthly). Ends with "Your first three wins" and a Start button.
2. **What does AI say about you?** Three engines, three fixes. Free once per name; full tracking is Pro.
3. **Where should I launch?** A filtered list from the Place Bank for the visitor's kind of work (artist, SaaS, nonprofit, academic, local business). Publish the method; keep the bank itself as the moat.
4. **Weekly free request digest**: a public, curated list of journalist requests and open calls (awards, CFPs, grants) by field. Builds an email list without any calls. Careful: link to the original request, never resell contacts.
5. **Public results ledger**: every proven placement PRmonster has earned for itself and its pilots, with permission.

### 3.3 Dogfooding as proof (start now)

- PRmonster runs its own ladder on PRmonster: directories and launch sites first. Sam already has accounts on BetaList, SaaSHub, AlternativeTo, Futurepedia, AI Agents Directory, PostYourStartup, StartupBlink and F6S (managed browser logins), so most of the "customer-only steps" are already done.
- The StaUniverse ventures (Aloya, Vuneli, ILM Papers, StaUniverse) are the first four case studies, as plan 38 Phase 8 says.
- Replace the homepage sample quote ("Her ceramics studio went from zero mentions...") with a real, dated PRmonster or pilot result before launch. A labelled sample is allowed by our rules, but a real one is what makes launch day credible.

### 3.4 Channels (written and async only)

| Channel | What the rules say | How we use it |
|---|---|---|
| Product Hunt | Products people can try; plain-language tagline; never ask for upvotes; no paid or fake engagement; build audience weeks ahead (https://help.producthunt.com/en/articles/17734341-2-what-kind-of-products-get-featured ; https://help.producthunt.com/en/articles/17734384-5-how-to-promote-your-launch-and-what-to-avoid) | Launch Tue 16 Feb 2027. Offer: founding-member annual price. Ask people to try the Press Score and comment |
| Hacker News (Show HN) | Must be something people can try, ideally without signup; no landing pages; no vote rings (https://news.ycombinator.com/showhn.html) | Wed 17 Feb: "Show HN: A free scan of where your work belongs, and the agents behind it". The free Press Scan fits; explain the Place Bank and Placement Proof honestly |
| BetaList | ~20 startups a day, 70,000+ newsletter; agent API with claim link (https://betalist.com/agent) | Submit through our own agent in late January (dogfood screenshot for the launch post) |
| Directories (SaaSHub, AlternativeTo, Futurepedia, AI agent directories, MCP registries) | Each has its own rules | The firm submits PRmonster itself; each live listing goes in the results ledger |
| LinkedIn (Sam personal, StaUniverse page) | Sam's approval rules apply (company page batches; personal posts need his yes) | Building in public, 2 to 3 posts a week from now: faceless pen-and-ink style, low-key tone |
| X and Bluesky | Self-serve | Short build notes; share free tool results people post |
| Indie Hackers, relevant subreddits | Each community has self-promotion rules; read them first (not verified here) | Write-ups with numbers we can source, not link drops |
| Newsletters | Most accept tips by email | Pitch the free tools to startup and creator newsletters; this is PRmonster pitching itself, so it waits for the same rules as customers (Sam approves) |

### 3.5 Waitlist and referral mechanics

- Waitlist = free Press Scan saved to an account. No separate waitlist form.
- Referral credit only on the invitee's **first live placement** (VISION growth plan). Honest, hard to game, and it markets the outcome.
- Show "You are early" counts only if real (never invented numbers).

### 3.6 Founding-member offer (suggested, needs Sam's yes)

- First 100 paying accounts: **annual prepaid at a founding rate**, locked while they stay subscribed. Example (**estimate**, to test): Starter $200 a year (vs $300), Pro $800 a year (vs $1,200). Precedent: EarnedDesk sells a $500 founding 12-month rate against $199 a month (https://theearneddesk.com/).
- Works with Stripe `allow_promotion_codes` already in plan 38 Phase 8. No code change to `plan-caps.ts`.

### 3.7 Partnerships (targets, none contacted)

- **Accelerators and incubators** (perk for cohorts: 3 months Starter, or a cohort Press Score report). Targets to verify and approach by email: Cyprus (IDEA Innovation Center, Cyprus Seeds, Research and Innovation Foundation programmes), Ghana and West Africa (MEST Africa, Ghana Tech Lab, Impact Hub Accra), EU (EIT community programmes, Startup Europe). None verified in this run; check each programme's perks page before writing.
- **Startup tool perk marketplaces** (the kind that list "deals for startups"). Verify which accept a $25 tool.
- **Directory owners**: offer them a "verified via PRmonster" badge; they get better submissions, we get distribution.
- **Universities**: a free Press Score for researchers via a department newsletter (academic lane, see section 5).

### 3.8 Dated timeline to launch (all EET; dates fit plan 38)

| When | What | Owner |
|---|---|---|
| Mon 7 to Fri 11 Dec | Decide VPS (by 11 Dec), Supabase token (expires 11 Dec), StaRouter ceiling. Measure real per-scan LLM and Exa cost from meter tables; set a free-scan cap. Start LinkedIn build-in-public posts | Sam decides; agents measure |
| Mon 14 to Thu 17 Dec | Novu decision by 17 Dec (trial ends 18 Dec). Phase A screens continue. Draft Privacy and Terms (footer links today point to `#top`) | Agents draft; Sam approves |
| 18 Dec to 3 Jan | Build Press Score public page and AI check (capabilities 1 and 2). Dogfood: PRmonster submits PRmonster to 10 easy directories (needs SUBMISSIONS_LIVE canary for the PRmonster workspace) | Agents; Sam yes on canary |
| Tue 5 Jan to Fri 15 Jan | Phase 1 and 2 canaries (Aloya first). First Placement Proof pages. Lawyer read (journalist email, Privacy, Terms) requested in writing | Agents; Sam money decision |
| Mon 18 Jan to Fri 29 Jan | Private paid pilot: 5 to 10 outside founders and creators by written invite. BetaList via agent API. Prepare Product Hunt page, gallery, first comment, Show HN text | Agents draft; Sam approves invites |
| Mon 1 Feb to Fri 12 Feb | Stripe live mode, refund test. Launch gate check (HANDOFF). Remove `noindex`, sitemap. Collect pilot results with permission for the ledger. Tell the pilot, LinkedIn and newsletter list the date | Sam (Stripe), agents |
| **Tue 16 Feb 2027** | Product Hunt launch, founding-member offer live | Sam posts; agents watch caps |
| Wed 17 Feb | Show HN | Sam posts |
| Thu 18 Feb to Tue 23 Feb | Indie Hackers write-up, directory wave 2, launch post on LinkedIn with real results. Watch 72 hours on /ops | Agents; Sam approves posts |
| From 2 Mar | Month 1 ladder desks (plan 38 Phase 10) | Agents |

If the canary weeks slip, move both launch days by whole weeks (keep Tuesday for Product Hunt). Do not launch with "emails to journalists" in the Pro copy unless the lawyer has cleared it (plan 38 Phase 5).

---

## 4. Business model

### 4.1 Current plans (from `src/lib/plan-caps.ts`, unchanged)

| | Starter $25/mo | Pro $100/mo |
|---|---|---|
| Drafts | 3 a day, 30 a month | 5 a day, 80 a month |
| Brief rewrites a day | 3 | 6 |
| Workspaces | 1 | 5 |
| Desk runs a day | 1 (06:00 Nicosia) | 2 (06:00 and 14:00), 300 s queue priority |
| Journalists | no | yes (held for the lawyer) |
| Emails a day | 3 | 5 |
| Proof checks | 1 a day for 60 days | 2 a day for 90 days |
| Rapid Reaction | off | 5 a week, 4 topics |
| AI-citation tracking | off | 8 questions, once a week |

### 4.2 Pricing benchmarks (from section 1)

- Done-for-you pitch tools: TAIPR $29 to $299; InsightFuse $49 / $149; Featured $29 to $299; EarnedDesk $199; Preston $250.
- AI visibility alone: Otterly EUR 29 (16 prompts), Peec $95 (50 prompts), HubSpot AEO $50 (excerpt).
- One-off listing services: ListingBott $299 for 100 directories.
- Agent plus human: Newsbound $2,000 to $3,000; Intelligent Relations $999 to $7,000.

Read: $25 is very low for a done-for-you firm, and $100 is less than most AI visibility tools alone. Both prices are defensible; the risk is looking "too cheap to be real", which Placement Proof answers.

### 4.3 Suggested tiers (proposals only; code and copy change need Sam's yes)

| Tier | Price | Content | Why |
|---|---|---|---|
| Free Press Scan | $0 | Scan, brief, Press Score, one AI check | Lead magnet; cap its cost |
| Starter | $25/mo (keep) | As today, plus a monthly AI snapshot (3 questions) | Lets Starter see AI answers move; costs cents (see 4.4) |
| Pro | $100/mo (keep) | As today | Already "more of everything, faster" |
| Founding annual | Starter $200/yr, Pro $800/yr (**estimate**, test) | First 100 only | Cash up front, loyalty |
| Launch Pack (one-off) | $49 to $79 (**estimate**) | A 30-day burst of easy listings and launch sites for a product launch, Placement Proof report | Undercuts ListingBott $299; converts launchers into subscribers |
| Agency (later) | per workspace | White-label reports | After launch |

Never: per-placement pricing, refunds tied to coverage, link guarantees (VISION out of scope).

### 4.4 Unit economics (all **estimates** unless a source is named)

Known inputs:
- Stripe Cyprus: 1.5% + EUR 0.25 for standard EEA cards; 3.15% + EUR 0.25 for international cards, + 2% if currency conversion (https://stripe.com/cy/pricing). Managed Payments (merchant of record) adds 3.5% (same page).
- Exa per plan 37: proof check up to one fast search ($0.004 list, $0.007 billed); Rapid Reaction about $0.014 a run; AI citations 8 Exa Answer calls about $0.04 a run (`docs/plans/37-ladder-features.md`).
- LLM: StaRouter per-call price is not documented in the repo. Proxy: Gemini 3.8 Flash $0.75 / $3.75 per million input/output tokens through 31 Dec 2026, then $1.50 / $7.50 from 1 Jan 2027 (https://ai.google.dev/gemini-api/docs/pricing).

Per paying month (**estimate**, using the 2027 Flash proxy and about 6 LLM calls of 6k in / 1.5k out per draft, about $0.12 a draft):

| Line | Starter | Pro |
|---|---|---|
| Drafts (30 / 80) | about $3.60 | about $9.60 |
| Desk runs, match-plan, brief rewrites | about $1 to $3 | about $3 to $6 |
| Proof (Exa) | under $1 | about $1 to $2 |
| Rapid Reaction (20 runs) | 0 | about $0.30 plus drafts |
| AI citations (4 runs) | 0 (about $0.20 if the snapshot is added) | about $0.20 plus LLM |
| Stripe fee (EEA card / international card) | about $0.65 / $1.10 | about $1.80 / $3.40 |
| **Variable total** | **about $5 to $8** | **about $16 to $23** |
| Gross margin | about 70% to 80% | about 77% to 84% |

Fixed costs to cover first: VPS about $33/mo (or cheaper box), plus Inngest, Supabase and email tiers (plan 38 Phase 0). Break-even on fixed costs is a handful of Starter customers (**estimate**).

**The real risk is the free scan.** `HANDOFF` sets caps of 300 LLM calls per scan and 3,000 a day. At the proxy rate a heavy scan could cost from about $0.25 to several dollars (**estimate**). A Product Hunt day can bring hundreds of scans. Action: measure the actual median and 95th percentile per scan from the meter tables this week, then set a per-scan budget, a daily public-scan cap with a polite queue message, and Turnstile on (plan 38 Phase 6).

### 4.5 What makes people pay at first drop

1. A first live win inside 14 days (plan 38 Phase 8 target) with the link and screenshot.
2. Seeing their own AI answer, wrong or empty, and a fix queued.
3. The approval card: one tap, in their own words, nothing sent without them.
4. Price below one hour of a freelance publicist.

### 4.6 Retention hooks

- Monday impact report (capability 6).
- Deadlines calendar for awards and grants (capability 8).
- Placement Proof watch (60 or 90 days) that keeps finding "you are now live on X".
- Monthly Press Score rescan with a delta.
- Idle months do real useful work or pause, never invent news (VISION).
- 90-day data retention after cancel, so a return is painless (already built).

---

## 5. Underserved markets

| Market | Size (sourced) | Why PRmonster fits | First move |
|---|---|---|---|
| **African founders, Ghana first** | African tech startups raised US$4.1B in 2025 across 570 deals; Senegal, Morocco and Ghana were the only markets outside the big four above US$50M in equity (https://partechpartners.com/news/2025-partech-africa-tech-vc-report-african-tech-funding-rebounds-to-us41b-driven-by-record-debt-activity-and-disciplined-equity-growth). Ghana raised US$56M in 2025 and ranked 5th by number of ventures raising US$100k+ (https://thebigdeal.substack.com/p/2025ir2). Almost 500 African ventures raised US$100k+ in 2025 (https://thebigdeal.substack.com/p/2025ir1, excerpt) | Funded founders far from the big hubs have the least access to PR firms; listings, awards and grants are the easy rungs; Sam's own story fits | Africa place pack (awards, grants, African tech media, directories); invite 10 Ghanaian founders to the pilot by email |
| **Non-English EU SMEs** | 33.9 million SMEs in the EU in 2024, 99.8% of enterprises (https://ec.europa.eu/eurostat/statistics-explained/index.php?title=Structural_business_statistics_overview) | Most tools are English and US-centred; local directories, chambers and trade press are easy wins | Greek, French, Spanish, Portuguese drafts and country place packs (capability 18), still "global, not Cyprus" |
| **Nonprofits** | About 1.9 million registered US nonprofits per the IRS Business Master File (https://learning.candid.org/resources/knowledge-base/number-of-nonprofits-in-the-u-s, excerpt); 1,979,831 in the Nov 2026 file per a secondary source (https://sales.co/how-many-nonprofits-are-in-the-us, excerpt). About 51% normally take in $50,000 or less a year (https://nonprofitmanager.app/small-nonprofit-statistics/, excerpt) | Grants, awards, local media and community listings are the ladder's natural first rungs; small budgets match $25 | Nonprofit Press Score preset; consider a nonprofit discount. Note TAIPR targets this segment since 1 Dec |
| **Creators and artists** | Not established in this run (no primary figure fetched) | Galleries, showcases, podcasts, profiles; VISION names artists explicitly | Artist preset in the scan, gallery and open-call pack |
| **Academics and researchers** | Not established in this run | Research deposits, expert comment requests, podcasts, Wikidata and ORCID consistency; AI engines cite them | University newsletter offer; "research visibility" preset |
| **Local businesses and professionals** | 36.2 million US small businesses (SBA 2026 FAQ via https://magicmis.app/small-business-statistics, excerpt) | Local directories, review platforms, local news; toro (free, UK) shows demand | Local business preset; Google Business Profile steps as customer-only asks |

Guardrails stay: job seekers get no publicity by default, reputation repair is a private reviewed lane (VISION).

---

## 6. Top 10 recommendations, in order

1. **Measure and cap free-scan cost this week.** Pull median and 95th percentile LLM calls and Exa spend per scan from the meter tables; set a per-scan budget and a daily public cap before any promotion. (Needs: agents; Sam's yes on the cap.)
2. **Make the homepage launch-honest.** Replace the sample quote with a real dated result, fix Privacy and Terms links, and either clear "emails to journalists" with the lawyer or take it out of the Pro line (plan 38 Phase 5 and 7). (Sam: copy yes, lawyer money.)
3. **Build the public Press Score page and the AI check** (capabilities 1 and 2, about 6 to 7 agent days, **estimate**). This is the banger.
4. **Dogfood the ladder on PRmonster now**: 10 easy directories plus BetaList through its agent API, each proven with Placement Proof. Use the screenshots in the launch post. (Needs the SUBMISSIONS_LIVE canary for the PRmonster workspace; Sam's yes.)
5. **Ship public Placement Proof pages and the badge** (capability 4; Proof itself is on since 6 Dec) as soon as the first real item is live.
6. **Ship the Monday impact report and Firm at work view** (capabilities 6 and 7): the retention and "real firm" moments.
7. **Run the private pilot from 18 Jan**: StaUniverse ventures plus 5 to 10 outside founders and creators, including Ghanaian founders, by written invite. Target one proven placement each within 14 days.
8. **Adopt the positioning in this report** ("the easy wins first, every result proven") and avoid "AI PR agent" in headlines; it will be noise by February.
9. **Decide the founding-member annual offer and a Launch Pack** (prices to test), then wire them through Stripe promotion codes without touching `plan-caps.ts`.
10. **Lock the launch dates**: Product Hunt Tue 16 Feb 2027, Show HN Wed 17 Feb, with build-in-public posts from this week and the pilot results ready by 12 Feb.

---

## Sources opened for this report

Competitors and pricing: featured.com/pricing; helpareporter.com; qwoted.com/pricing; sourceofsources.com; helpab2bwriter.com; intelligentrelations.com/pricing; insightfuse.com; taipr.com; theearneddesk.com; newsbound.ai/product; prbot.ai/pricing; semrush.com/kb/1575; prowly.com/pricing; justreachout.io/pricing; peec.ai/pricing; otterly.ai/pricing; tryprofound.com/pricing; brand24.com/prices; listingbott.com; betalist.com/agent; einpresswire.com/pricing; newsprint.com/research/pr-software/ai-pr-assistants.
Launch channels: help.producthunt.com articles 2 and 5; news.ycombinator.com/showhn.html.
Costs: ai.google.dev/gemini-api/docs/pricing; docs.perplexity.ai/getting-started/pricing; listennotes.com/api/pricing; stripe.com/cy/pricing; repo `docs/plans/37-ladder-features.md`.
Markets: partechpartners.com 2025 Africa report; thebigdeal.substack.com/p/2025ir2; Eurostat SBS overview.
Repo: VISION.md, HANDOFF.md, plans 02, 37, 38, 39, PROGRESS.md, src/lib/plan-caps.ts, src/lib/mission.ts, live homepage prmonster.stauniverse.tech.

Not established here: PodMatch prices (JS page), MentionMatch prices, creator and academic market sizes, StaRouter per-call price, real per-scan cost, partner programme perk pages, subreddit rules.

# 05 — PRBot.ai SEO & GEO teardown, and a plan to overtake it

Researched 2026-11-19 from public data only (live fetches of prbot.ai + web search). "Us" = the better-PRBot product this project is building. Companion to `../prbot-analysis/REPORT.md` (stack/pipeline teardown).

---

## TL;DR

- **PRBot is an SEO paper tiger.** Its whole indexable footprint is **~33 URLs**: home, pricing, FAQ, 2 blog posts, 6 docs pages, and ~17 legal pages. No comparison pages, no glossary, no programmatic pages, no free tools except one (AI Visibility checker). Its blog has **2 posts, both dated 14 Jul 2026**.
- **Authority is low.** TAAFT shows its **Domain Rating as 6** (https://theresanaiforthat.com/ai/prbot). StartupsIntel says it isn't in any top-million list (Tranco, Cloudflare Radar, CrUX, Umbrella, Majestic), so **under ~76.5K visits/mo** (https://startupsintel.com/site/prbot.ai). Similarweb/Ahrefs have no public figures for a site this small.
- **Its visibility is rented, not earned.** Most of what people (and LLMs) see about PRBot comes from **third-party directory listings** (TAAFT, G2 AI marketplace, Fazier, toollist, gappsy, 345tool, Crunchbase, newsprint.com, powerfulai.tools, saas1to10, dang.ai, HyperStore) and from Will Mitchell's personal brand (willmitchell.com, the StartupBros audience, and the Yale Law Journal/IEEE citations page).
- **Its messaging is contradictory, and LLMs repeat the old version.** Its own FAQ now says pitches are **sent autonomously by default**. llms.txt, Crunchbase, TAAFT, gappsy, toollist and newsprint still say **"every pitch is reviewed by PR experts with 5+ years of experience."** That gap gives us a factual, white-hat angle: we publish the accurate comparison.
- **The battlefield is crowded but beatable.** "HARO alternatives" has 15+ strong pages (Search Engine Land, Medialyst, PodPitch, Ranking Atlas, newsprint, Phillip Stemann…). "AI PR agent" has a dozen new entrants (PressDesk, Mediaberry, Newsbound, PressPulse, Intelligent Relations/Preston, InsightFuse, PressPitch AI). No one owns the **done-for-you AI pitching + guarantee + transparency** niche with real content depth. That is the gap to take.
- **The plan:** (1) ship ~40 high-intent pages in 60 days (vs/alternative pages, HARO-recovery cluster, outlet pages); (2) build 3–4 free tools that earn links (pitch grader, journalist-request feed, AI-visibility checker with *web-search* engines, "is this link dofollow/what's it worth"); (3) **dogfood**: run our own agent on our founder and publish the receipts; (4) GEO: llms.txt, consistent entity facts, answer-first pages, data studies LLMs will cite; (5) affiliates at 30% and directory/launch blitz.

---

## 1. Site inventory (what PRBot actually has)

Sources: https://prbot.ai/sitemap.xml and https://prbot.ai/server-sitemap.xml (identical, 33 URLs), https://prbot.ai/robots.txt

| Bucket | URLs | Notes |
|---|---|---|
| Money pages | `/`, `/pricing`, `/faq`, `/contact` | Home title: "PRBot - Get Featured in Forbes, NYT & Top Media Outlets". Pricing title: "Media Placement Plans from $297/mo" |
| Content | `/blog`, `/blog/best-pr-software`, `/blog/haro-alternatives` | Both posts by Will Mitchell, 14 Jul 2026. No category pages. |
| Docs | `/docs` + 6 `/docs/getting-started/*` | Onboarding, guarantee, review mode. Thin, but indexable. |
| Product/marketing | `/ai-visibility`, `/affiliate`, `/roadmap`, `/changelog` | The AI Visibility checker is the only free tool. |
| Legal | ~17 pages (terms, privacy, DPA, AI transparency, earnings disclaimer, security, accessibility…) | That's half the sitemap. They look like trust/E-E-A-T padding, and they help LLM "trust" signals too. |

**robots.txt** blocks `/analysis/`, `/seo-overview/`, `/pr-backlink-strategy/` and `/ai-visibility/result/`. Their per-user free-analysis outputs are deliberately **not indexed**, so they have chosen not to do programmatic SEO from user results.

**Missing (all 404 on 2026-11-19):** `/vs`, `/alternatives`, `/compare`, `/glossary`, `/tools`, `/haro-alternative`, `/featured-alternative`. `/blog/rss.xml` returns 200, but it's the HTML app shell, not a feed. **There is no working RSS**, so aggregators and LLM crawlers that follow feeds get nothing.

**llms.txt exists** (https://prbot.ai/llms.txt). It's a rich, LLM-targeted summary: guarantee "3-5 DR30+ backlinks in 30 days", "Average DR45, highest DR93", "6+ backlinks/month", "Forbes, NYT, Business Insider, TechCrunch". This is their main GEO lever, and some of it contradicts the FAQ (it says "human-edited"; the FAQ says autonomous send).

## 2. On-page, schema and internal linking

Checked from raw HTML via curl:

- **Schema:** the site-wide `@graph` is `Organization` (sameAs only `twitter.com/PRBotAI`; founder → `willmitchell.com/#will-mitchell`) + `SoftwareApplication` with `AggregateOffer` $297–$997. Blog posts add `BlogPosting` + `Person`. The FAQ has a proper **`FAQPage` with 23 Q&As**. **No** `Review`/`AggregateRating`, `HowTo`, `BreadcrumbList`, `Product`, `ItemList` (on listicles) or `VideoObject`.
- **Entity inconsistency:** schema sameAs = `twitter.com/PRBotAI`, but the footer links `x.com/startupbros`, and LinkedIn lists `twitter.com/prbotai`. The "Discord" and "Newsletter" footer links point to `/`, so they're dead links.
- **Internal linking is minimal.** Home links only to nav/footer pages, and the blog doesn't link to the blog. The two posts link out to almost nothing (willmitchell.com, x.com). There are no contextual links from the posts to docs, pricing or the AI Visibility tool. The single CTA is "Get a free analysis of your backlink potential" → `/`.
- **Home H-structure:** "Use AI to Get Featured In [Forbes…]", "Set And Forget SEO", "Automated AI Pitching", "Guaranteed Backlinks", "PRBot By The Numbers" (66 DR50+ placements / highest DR 73 / 88% placement rate / 42+ backlinks per month, "last 90 days"), and a logo wall (Bloomberg, BI, NYT, WSJ, Reuters, TIME, CNBC, Mashable…). *Note:* the home page says "highest DR 73", llms.txt says "highest DR93", and the example HubSpot placement is labelled DR93. The numbers don't line up.
- **Meta targeting:** they target **"get featured in Forbes/NYT"**, **"DR30+ backlinks"** and **"media placement"**, i.e. backlink buyers more than PR people.

## 3. Content strategy, inferred

1. **Two "money listicles" where they rank themselves #5 / #9** ("8 Best HARO Alternatives", "Best PR Software 2026, 10 tools"). They use the honest-broker format: they put Qwoted #1 and admit "less control". The listicles have no tables, no screenshots, no original data, and run ~1,500 words.
2. **Founder E-E-A-T is the moat.** Every post carries an author box → willmitchell.com/about, which has /citations (Yale Law Journal footnote 353, IEEE, Berkeley, Law Commission of Ontario; https://willmitchell.com/citations), a media kit and a "writing" section. They are clearly optimising Will Mitchell as an entity so LLMs trust him.
3. **Distribution over content:** StartupBros list (9K+ entrepreneurs per willmitchell.com), affiliate network (affiliates.startupbros.com), directory submissions (TAAFT "Top featured" in Public Relations, with discount code TAAFT; G2 AI marketplace; Fazier, 47 upvotes; Crunchbase, etc.).
4. **The free tool as a lead magnet**, not a link magnet: `/ai-visibility` asks "17 AI models from memory only, no web search", 3 checks/day, results noindexed. It competes with free checkers from Ahrefs, Semrush, HubSpot, Mangools, Backlinko and others (https://onego.ai/blog/free-ai-visibility-checkers), so it is unlikely to rank.
5. **No programmatic SEO, no glossary, no data studies, no case studies, no customer pages.**

## 4. What PRBot ranks for / who owns each query

Based on web_search results 2026-11-19. These are SERP *presence* signals, not Ahrefs positions.

| Query | PRBot present? | Who dominates |
|---|---|---|
| best HARO alternatives 2026 | **Yes**, its post was result #1 in our search engine | searchengineland.com/guide/haro-alternatives, medialyst.ai, podpitch.com, newsprint.com, phillipstemann.com, ranking-atlas.com, brightharbourmedia, linkinbound, citeguild, instantpress, mediaprdatabase, reputationresolutions |
| "prbot.ai" / PRBot alternatives | Brand + listings | 345tool, G2 AI, gappsy, toollist, TAAFT, powerfulai.tools, newsprint, martechlist, thedailyworkflow ("Layers vs PRBot.ai"). **No one owns "PRBot alternatives" with a real page.** |
| best AI PR tools 2026 | **No** (only its "best PR software" post surfaced) | everything-pr.com, prezly, contentgrip, youscan, notablypr, presspulse, semrush, toolradar, podpitch, newsbound.ai/best-ai-pr-tools |
| AI PR agent / automated HARO pitching | **No** | pressdesk.ai, mediaberry.com (near-clone positioning: "Your AI-powered PR agent"), presspulse.ai, newsbound.ai, gr0.ai, propel-ai, newshook.io, insightfuse, haropro.com, presspitchai, Featured's own AI co-pilot |
| Featured.com / Qwoted alternatives | **No** | medialyst, mediamorpheuspress, newsprint, essentras, reporters.io, mentionry, mentionagent, gobrandwave |
| how to get backlinks from HARO / HARO link building | **No** | semrush, ahrefs, bluetree.digital, seobacklinks.com, linkguard, hooshmand, foxtalemedia, aiknowsus |
| get featured in Forbes (HARO) | **No** (only in its title tag) | harolinkbuilding.com, mentiohunt.com/backlinks-from/forbes (programmatic "backlinks-from/{outlet}" pages; notes Forbes links are all nofollow) |
| done-for-you HARO link building / guaranteed | **No** | linkbuildingrankings.com, presshero.io, journalistoutreach, linkscope, growthcupid, Julian Goldie network (5+ near-duplicate "Top 10" pages), journoreach |
| free AI visibility checker | **No** | Ahrefs, Semrush, HubSpot, Mangools, measure.co, rank.ai, ranksurf, peekl, airanked |

**So PRBot holds organic ground on one query family (HARO alternatives), and its blog post is all that holds it.** Everything else is listings and brand.

## 5. Third-party footprint (listings, traffic, authority)

- Traffic: "Under 76.5K visits/mo", not in any top-1M list, domain registered 2024-08-23 (https://startupsintel.com/site/prbot.ai).
- DR **6** as displayed on TAAFT (https://theresanaiforthat.com/ai/prbot). It's ironic for a backlink vendor, and it's a narrative weakness we can use carefully.
- Listings: TAAFT (4.8 from 5 ratings, ~2.7K saves, "Most popular" in Public relations, https://theresanaiforthat.com/task/public-relations/), G2 AI marketplace (https://ai.g2.com/marketplace/tools/prbot-ai), Fazier 47 upvotes (https://fazier.com/launches/pr-bot), Crunchbase (https://www.crunchbase.com/organization/pr-bot), newsprint (https://www.newsprint.com/companies/prbot/, on its "PR software" and "AI visibility" maps), toollist (https://toollist.ai/v4/products/prbot), gappsy (https://www.gappsy.com/tools/prbot/), 345tool (http://345tool.com/ai/tool/prbot.ai), powerfulai.tools, saas1to10 (5.0 from 15 reviews), dang.ai, HyperStore, automateed review.
- **No real Product Hunt launch.** The "PRBot" on PH is an unrelated 2021 Slack bot (http://hunted.space/product/prbot/launches/prbot). The PH name space is open to us.
- No Reddit or Trustpilot presence found. The founder says the product has been public since May 2025 (https://linkedin.com/in/willmitchell).
- Affiliate: 20% recurring for life, 60-day cookie, 5% second tier, Stripe Connect payouts, $50 minimum, coupon codes (https://prbot.ai/affiliate; portal https://affiliates.startupbros.com/apply/prbot).

## 6. How AI answers cite PRBot (GEO)

- "Best AI PR tools 2026" listicles (everything-pr, prezly, semrush, toolradar, notablypr, newsbound, youscan): **PRBot is absent from every one we opened in search excerpts.** LLMs answering "best AI PR tools" will draw on these and will not name PRBot.
- Where PRBot *is* cited: HARO-alternatives roundups (its own post plus newsprint) and AI-tool directories. Answers to "AI tool that pitches HARO for me" are likely to name PRBot through TAAFT/G2/newsprint descriptions, often with the stale "human-reviewed" claim.
- gobrandwave measures ChatGPT/AI Overviews mentions for journalist-request services: Qwoted 5/5 answers, Featured 4/5 (https://gobrandwave.com/demand/global-en/compare/featured-com-vs-qwoted). PRBot isn't in that category set.
- **Conclusion:** the LLM-citation slot for "AI agent that pitches journalists for you" is **unclaimed**. Getting into the 10–15 listicles above, plus newsprint's maps, is the fastest GEO win.

## 7. Weaknesses to exploit (white-hat)

1. Tiny content footprint, DR ~6, no comparison or alternative pages, and no one owns "PRBot alternative / PRBot vs / PRBot review".
2. Messaging contradictions (human-reviewed vs autonomous; DR73 vs DR93) leave room for a page that is simply more accurate and more transparent, which journalists and LLMs reward.
3. Price: $297–$997/mo, no free tier or trial (gappsy lists this as a con). Cheaper entrants (Mediaberry with 3 free pitches; InsightFuse from $49) are already undercutting.
4. Qwoted bans AI-written pitches, and the Featured/Pangram data say ~1 in 5 HARO pitches are fully AI-written (https://podpitch.com/haro-alternatives). An "autonomous AI pitches" vendor carries platform risk. We can position on **compliance + quality** (human-in-the-loop, sends from the user's own identity, per-platform rules).
5. The free tool is a "from memory, no web search" checker, which is a me-too in a market led by Ahrefs and Semrush.
6. Forbes links are all nofollow (https://mentiohunt.com/backlinks-from/forbes), so "Get featured in Forbes" as a *backlink* promise is weak. We can educate honestly about outlet link policies and win trust.

---

## 8. The plan to overtake them

### 8.1 Keyword clusters (priority order)

| # | Cluster | Example queries | Page type | Why |
|---|---|---|---|---|
| A | **Competitor-brand** | prbot alternative(s), prbot review, prbot vs featured/qwoted/mediaberry/pressdesk, prbot pricing, is prbot worth it, prbot refund | `/alternatives/prbot`, `/vs/prbot`, `/reviews/prbot` | Highest intent and weakest competition. PRBot has zero pages of its own here. |
| B | **HARO recovery** | HARO alternatives, is HARO still running, HARO vs Connectively, HARO login/sign up as source, HARO email times, HARO query examples, how to answer a HARO query, HARO pitch template | Hub + 10–15 spokes | PRBot's only organic beachhead, so we attack it with depth. |
| C | **Platform alternatives & vs** | Featured.com alternative, Qwoted alternative, Qwoted pricing, Qwoted vs Featured, Source of Sources review, MentionMatch review, SourceBottle, ResponseSource, #JournoRequest | `/alternatives/{x}`, `/vs/{x}-vs-{y}` | Medialyst, newsprint and reporters.io have proven the pattern. |
| D | **AI PR agent category** | AI PR agent, AI publicist, automated PR, AI PR tool for startups, AI HARO responder, autopilot PR | Category landing + "best AI PR agents 2026" | Own the category name before Mediaberry/PressDesk do. |
| E | **Outcome/"get featured in"** | how to get featured in Forbes/Inc/Entrepreneur/BI/TechCrunch/Yahoo Finance, how to get quoted in {outlet}, does {outlet} give dofollow links | Programmatic `/get-featured-in/{outlet}` (~100 outlets) | Mirrors PRBot's own title tag intent. Mentiohunt shows the format works. |
| F | **Link-building intent** | HARO link building, journalist request backlinks, digital PR backlinks, done-for-you HARO service, guaranteed PR backlinks, DR50 backlinks | Service pages + comparison of DFY agencies | Captures SEO-buyer budget (PRBot's real ICP). |
| G | **AI visibility / GEO** | how does ChatGPT see my brand, get mentioned by ChatGPT, AI visibility for founders, PR for AI search | Tool + guides | Ties PR to the hot GEO budget line. |
| H | **Pitch craft** | expert quote examples, how to pitch a journalist, media pitch template, journalist request response examples | Templates + examples library | Link-worthy, and our product can generate them. |

### 8.2 Programmatic & comparison pages (build in this order)

1. **`/alternatives/prbot` + `/vs/prbot`.** Factual tables: price, free tier, platforms covered, send mode (autonomous vs human), guarantee terms (completed profile, first subscription only, refund ≠ performance; cite https://prbot.ai/earnings-disclaimer and /faq), sends from your own identity?, data/AI transparency. Stay strictly factual, cite their pages with a "last checked" date, and invite corrections. That's what keeps it white-hat and makes it LLM-citable.
2. **`/vs/{competitor}`** for ~15 tools: Featured, Qwoted, Mediaberry, PressDesk, PressPulse, Newsbound, Intelligent Relations/Preston, InsightFuse, PressPitch AI, Muck Rack, Cision, Prowly/Semrush AI PR Toolkit, JustReachOut, Propel, OnePitch, and DFY agencies (PressHERO, Linkscope, JournoReach).
3. **`/alternatives/{platform}`** for HARO, Featured, Qwoted, Connectively, SourceBottle, ResponseSource, Muck Rack, Cision.
4. **`/get-featured-in/{outlet}`** (~100 outlets) with real, per-outlet data from our own pipeline: which request platforms that outlet's writers use, typical topics, request volume per month, link policy (dofollow/nofollow/sponsored, from crawling a sample of their articles), average turnaround, example anonymised winning quote. **Unique data per page is non-negotiable.** No spun templates.
5. **`/requests/{beat}`** (e.g. fintech, SaaS, health, real estate, ecommerce). This is a public, indexable, delayed feed of journalist requests by beat, with the query summarised and the deadline passed (no scraping of paywalled content; only sources whose terms allow it, e.g. #JournoRequest, our own partner feeds). It's fresh content daily and naturally long-tail.
6. **Glossary** (~60 terms): HARO, Connectively, source request, embargo, on background, byline, DR, dofollow, nofollow, rel=sponsored, earned media, GEO, AEO… Each entry is short, answer-first, `DefinedTerm` schema, and linked to cluster hubs.

### 8.3 Free tools as link magnets (each one indexable, shareable, embeddable)

| Tool | Hook | Why it earns links |
|---|---|---|
| **Pitch Grader** | Paste a journalist query + your answer → score (answers-in-first-line, specificity, quotability, credentials, length, AI-detectability risk) + rewrite | No good free one exists. Every "how to answer HARO" article could link to it. |
| **Journalist Request Radar** | Free daily digest/RSS/Slack of requests by beat (public sources) | Replaces the noisy HARO inbox. Gets newsletter signups and links from "HARO alternatives" lists. Getting listed among the alternatives is the GEO win. |
| **AI Visibility Check (web-search engines + "fix-it" PR plan)** | Unlike PRBot's memory-only test: live ChatGPT/Perplexity/Gemini with search, shows which *publications* the engines cite for your category, then maps those outlets to open journalist requests | It connects GEO to PR, which is our unique angle, and it can be indexed as `/ai-visibility/{category}` reports. |
| **Outlet Link Policy Checker** | Enter an outlet → do its external links follow, nofollow or sponsored (crawled sample) | Hugely linkable for SEOs and kills "Forbes backlink" myths. Ties into the `/get-featured-in/` pages. |
| **Press Mention Value Calculator** | DR, traffic, link type → estimated $ value vs agency cost | Shareable, and agencies embed it. |
| Bonus: **Expert bio / PR profile generator**, **media kit builder** | Lead magnets that feed onboarding | Low effort, reusing the product's own LLM chains |

Ship each tool with an **embed snippet + "Powered by" link**, a public stats page, and a launch on PH/Fazier/TAAFT.

### 8.4 Dogfooding: use the product to earn our own PR links

- Run our agent for **our founder (Sam) and our company** on HARO, Featured, Qwoted, SoS, MentionMatch, SourceBottle and #JournoRequest from day 1. Target beats: AI agents, startups, SEO/GEO, PR tech, founder life. Every placement is a real editorial link and brand mention. Those mentions are exactly what LLMs learn from.
- **Publish the receipts:** a public `/results` page (or monthly "What our agent earned for us" report) with every pitch sent, accepted and published, plus link type and DR. PRBot shows claims ("66 DR50+ placements") without receipts. **Verifiable results pages are both a conversion asset and a citation magnet.**
- **Data journalism from our pipeline** (2–4 studies a year, each pitched to journalists *by our own agent* plus our founder):
  - "We analysed 50,000 journalist requests: what reporters ask for, by beat, by time of day, by deadline"
  - "Which outlets actually give dofollow links in 2026" (from the Link Policy Checker crawl)
  - "AI-written vs human pitches: acceptance rates" (from our own A/B data, ethically disclosed)
  - "Which publications ChatGPT and Perplexity cite most for B2B topics"
  These win links from SEL, SEJ, Search Engine Roundtable, PRWeek, PR Daily and Muck Rack blog, and LLMs cite studies heavily.
- **Founder entity:** copy what works for Will Mitchell. Give Sam a canonical about page, media kit, /writing, Person schema with sameAs (LinkedIn, X, Crunchbase, Wikidata if eligible), consistent bio everywhere, and podcast guest spots (PodPitch-style outreach, done by our agent too).

### 8.5 Affiliate program (outbid and out-tool them)

PRBot: 20% recurring lifetime, 60-day cookie, 5% second tier. Ours:
- **30% recurring for 12–24 months** (or 25% lifetime) + **90-day cookie** + 5–10% second tier. Use a known network (Rewardful/PartnerStack/FirstPromoter) so we appear in affiliate directories, which earns links.
- Recruit **the people who write the listicles**: SEO/PR bloggers (bluetree, Julian Goldie network, linkbuilding blogs), SEO YouTubers, newsletter operators, agencies (white-label tier).
- Give affiliates assets: comparison tables, our data studies, free-tool embeds, honest pros/cons. Require FTC disclosure, ban brand bidding on "PRBot" (keep it white-hat), and ban fake reviews.
- An **agency partner tier** (rev share + white-label reports) targets PRBot's $997 Agency plan buyers.

### 8.6 GEO tactics (getting cited by ChatGPT, Perplexity and AI Overviews)

1. **llms.txt + llms-full.txt** with *accurate, consistent* facts (pricing, how sending works, guarantee terms, platforms, founder). Match it exactly to the site, schema and directory listings. PRBot's inconsistency is a cautionary tale.
2. **Answer-first page structure:** a one-paragraph direct answer at the top, a comparison table, dated "Last checked", methodology, sources. Every listicle we saw ranking in 2026 (SEL, Ranking Atlas, newsprint, reputationresolutions) uses this, so it's the format engines are rewarding.
3. **Schema:** Organization (full sameAs), Person (founder), SoftwareApplication + Offer per plan, FAQPage, `ItemList` on listicles, `DefinedTerm` on the glossary, `Dataset` on studies, `BreadcrumbList` everywhere, and Review/AggregateRating only from real, verifiable reviews.
4. **Get into the sources LLMs already read:** pitch our inclusion (with facts + demo account) to everything-pr, prezly academy, semrush blog, toolradar, notablypr, contentgrip, youscan, newsbound's list, PodPitch, Medialyst, Ranking Atlas, Search Engine Land guide, newsprint maps (they list vendors on request and update often), gobrandwave category sets, linkbuildingrankings.com (DFY category).
5. **Reddit/Quora/community, as ourselves:** helpful, disclosed answers in r/SEO, r/startups, r/PublicRelations, r/SaaS, r/Entrepreneur on "HARO alternatives / does HARO still work / AI pitches". No sockpuppets. Perplexity and AI Overviews weight Reddit heavily.
6. **Consistent entity data** on Crunchbase, LinkedIn, G2 (full listing, not just the AI marketplace), Capterra, Trustpilot (invite real customers), Wikidata if notable.
7. **Fresh, crawlable content** with working RSS/Atom, IndexNow, and dated updates. PRBot's RSS is broken and its blog hasn't changed since July.
8. **Measure it:** track ~50 prompts weekly ("best AI PR agent", "HARO alternative that pitches for me", "PRBot alternative", "how to get quoted in Forbes") across ChatGPT, Perplexity, Gemini and AI Overviews. Use our own AI-visibility tool, which is dogfooding again.

### 8.7 Directories & launch sites (week 1–4 blitz)

PRBot is on these, so we must be too, with better listings (screenshots, video, discount code, review asks):
TAAFT (paid feature worth testing: it drives their "Most popular in Public relations" slot), G2 (full profile + AI marketplace), Capterra/GetApp/Software Advice, Product Hunt (**the "PRBot" PH name is taken only by an unrelated 2021 Slack bot; launch properly with a hunter, aim for top 5**), Fazier, Crunchbase, newsprint.com, toollist.ai, gappsy, 345tool, powerfulai.tools, saas1to10, dang.ai, HyperStore, Futurepedia, Toolify, There's An AI For That, AlternativeTo (list as an alternative to PRBot, Featured and Qwoted), SaaSHub, BetaList, Indie Hackers, Uneed, Peerlist, Microlaunch, DevHunt-style and AI-agent directories (AI Agents List, agent.ai marketplace), Hacker News "Show HN" for the free Pitch Grader.

### 8.8 60/90-day execution plan

| When | Ship | KPI |
|---|---|---|
| Wk 1–2 | Tech SEO base (sitemap, RSS, schema graph, llms.txt, IndexNow); `/alternatives/prbot`, `/vs/prbot`, `/vs/featured`, `/vs/qwoted`; HARO-alternatives hub; directory blitz (20+) | Indexed; brand-alt queries in top 10 |
| Wk 3–4 | Pitch Grader tool + PH/Show HN launch; dogfooding live for founder; affiliate program live | 30+ referring domains; first 3 editorial placements |
| Wk 5–8 | 15 vs/alt pages; 30 `/get-featured-in/{outlet}` pages with real data; glossary 40 terms; Journalist Request Radar | Top 5 for "PRBot alternative", top 10 "Featured alternative" |
| Wk 9–12 | First data study pitched by our agent; Outlet Link Policy Checker; 70 more outlet pages; listicle inclusion outreach (15 targets) | 100+ RDs, DR > 20 (beats PRBot's ~6); named in ≥3 "best AI PR tools" listicles; cited in ChatGPT/Perplexity answers for "AI PR agent" in ≥30% of tracked prompts |

### 8.9 Guardrails (keep it white-hat)

- No PBNs, no paid dofollow links, no review gating or fake reviews, no brand bidding by affiliates, no scraping of paywalled request platforms or redistributing their content in breach of terms.
- Comparison pages: cite sources, date-stamp them, have a corrections policy, and never claim things about PRBot we can't link to.
- Respect platform rules on AI pitches (Qwoted bans them). Make human review / own-identity sending a real feature, not a claim.
- Don't promise "guaranteed links" in a way that breaches Google's link-scheme guidance. Frame it as a refund-backed service like PRBot does, or (better) guarantee *work + transparency*.

---

## Sources (all accessed 2026-11-19)

PRBot: https://prbot.ai/sitemap.xml · https://prbot.ai/server-sitemap.xml · https://prbot.ai/robots.txt · https://prbot.ai/llms.txt · https://prbot.ai/ · https://prbot.ai/blog · https://prbot.ai/blog/haro-alternatives · https://prbot.ai/blog/best-pr-software · https://prbot.ai/faq · https://prbot.ai/pricing · https://prbot.ai/ai-visibility · https://prbot.ai/affiliate · https://prbot.ai/earnings-disclaimer · https://prbot.ai/affiliate-disclosure · https://prbot.ai/docs/getting-started/understanding-the-guarantee

Founder/entity: https://willmitchell.com/ · https://willmitchell.com/about · https://willmitchell.com/citations · https://linkedin.com/in/willmitchell · https://www.crunchbase.com/organization/pr-bot · https://startupbros.com/affiliate-disclosure/ · https://affiliates.startupbros.com/apply/prbot

Traffic/listings: https://startupsintel.com/site/prbot.ai · https://theresanaiforthat.com/ai/prbot · https://theresanaiforthat.com/task/public-relations/ · https://ai.g2.com/marketplace/tools/prbot-ai · https://fazier.com/launches/pr-bot · https://www.newsprint.com/companies/prbot/ · https://www.newsprint.com/research/pr-software/journalist-requests/ · https://toollist.ai/v4/products/prbot · https://www.gappsy.com/tools/prbot/ · http://345tool.com/ai/tool/prbot.ai · https://www.powerfulai.tools/tool/details/prbot · https://www.saas1to10.com/software/prbot · https://dang.ai/tool/ai-link-building-tool-prbot-ai · http://hunted.space/product/prbot/launches/prbot

SERP competitors: https://searchengineland.com/guide/haro-alternatives · https://medialyst.ai/alternatives/haro-alternatives · https://podpitch.com/haro-alternatives · https://ranking-atlas.com/blog/haro-alternatives · https://phillipstemann.com/haro-alternatives · https://medialyst.ai/alternatives/featured-alternatives · https://gobrandwave.com/demand/global-en/compare/featured-com-vs-qwoted · https://www.newsprint.com/research/pr-software/ai-pr-assistants · https://www.mediaberry.com/ · https://pressdesk.ai/ · https://www.presspulse.ai/ · http://newsbound.ai/ · https://www.newsbound.ai/best-ai-pr-tools · https://everything-pr.com/best-ai-pr-tools · http://www.prezly.com/academy/ai-tools-for-public-relations · https://www.semrush.com/blog/best-ai-tools-for-pr/ · https://toolradar.com/guides/best-ai-pr-tools · https://mentiohunt.com/backlinks-from/forbes · https://www.linkbuildingrankings.com/services/journalist-requests · https://presshero.io/service/haro/ · https://www.journoreach.com/ · https://onego.ai/blog/free-ai-visibility-checkers · https://ahrefs.com/ai-visibility-checker

## Gaps / caveats

- No paid Ahrefs/Semrush/Similarweb access. Keyword positions are inferred from search-engine presence, not rank trackers. DR 6 is TAAFT's displayed figure, not verified in Ahrefs directly. The traffic ceiling comes from StartupsIntel's top-1M-list absence.
- We did not query ChatGPT/Perplexity live. The GEO assessment is inferred from which sources those engines typically cite (the listicles above). Run the 50-prompt tracker in §8.6 to baseline.
- No backlink list for prbot.ai was obtainable for free. Run Ahrefs' free backlink checker before outreach.

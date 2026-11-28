# 14 — Growth & SEO, round 2: AI-crawler SEO (L23), network-effect SEO (L22), viral/community loops (L24)

Date: 2026-11-19. Free/OSS-first. This file **does not repeat** 04-seo-data-tools.md (GEO tracker SaaS, OSS trackers, press-hit→AI-citation attribution §6) or 05-prbot-seo-teardown.md (keyword clusters, vs/alt pages, free-tool list §8.3, affiliate, directory blitz, 60/90-day plan). Where this file corrects them, it says so.

Status labels: **[V]** = verified this round by opening the page. **[S]** = secondary source / excerpt only, not opened.

---

## L23 — Ranking in AI search: crawlers, indexes, first-party reporting (2026 rules)

### L23.1 What changed since round 1 (corrections to 05 §8.6)

| Round-1 advice | 2026 evidence | New rule |
|---|---|---|
| "Ship llms.txt + llms-full.txt" (05 §8.6.1) | Google says llms.txt is **ignored** by Google Search, neither helps nor harms [V] https://developers.google.com/search/docs/fundamentals/ai-optimization-guide . Ahrefs (2026-06-15): 28% of 137K domains publish one, **97% got zero requests** in May 2026; of the reads, 19.5% came from AI bots and only 1.1% from retrieval bots; GPTBot was top, Claude-Code second; no AI bot probes for a missing file; agents fetch it **when it is linked** [V, per notes]. SE Ranking (300K domains, Nov 2025): no citation correlation [S]. CueScout (Oct 2026, 537 SaaS): 24% vs 22% cited in AI Mode, p=0.56 [S]. Zenodo study (doi 10.5281/zenodo.22814843): when **announced** via a robots.txt line and an HTML `<link>`, 9.4 requests/site-day (ClaudeBot 1,131 total); an unannounced root file was requested twice [S]. | Keep llms.txt cheap and *announced* (robots.txt + `<link rel="alternate" type="text/markdown">`), aimed at **agents and coding tools**, not rankings. Treat it as a prompt-injection surface: static, reviewed, no user content. (Chrome Lighthouse added an agentic-browsing llms.txt audit, per the Ahrefs piece [S].) |
| "IndexNow" for freshness (05 §8.6.7) | IndexNow participants: Bing, Yandex, Seznam, Naver, Yep, Internet Archive, Amazon; **not Google** [S, eseospace Oct 2026]. No first-party source says IndexNow affects ChatGPT. Bing URL Submission API: 10,000 URLs/day [S]. | Keep IndexNow for Bing/Copilot. For Google use sitemaps + `lastmod`. For ChatGPT, allow OAI-SearchBot (below). |
| "Answer-first structure, schema" (05 §8.6.2–3) | Google: no special markup, no "AI text files", no chunking, no rewriting for AI; structured data not required; must be indexed and snippet-eligible [V] https://developers.google.com/search/docs/appearance/ai-features (updated 2025-12-10) and the AI optimization guide (updated 2026-07-10). | Keep schema for rich results and entity clarity only. Spend the effort on **non-commodity content** (the guide's phrase: unique POV, first-hand data). |
| Assumed ChatGPT search ≈ Bing | RESONEO (via Search Engine Land 2026-08-17): ChatGPT retrieves mainly from OpenAI's own index ("labrador", built by OAI-SearchBot); only 1.5% of labrador URLs were in Bing's top 20; free "Think" mode 74.7% labrador / 3.1% Google / 22.2% news via a scraping provider; paid "Thinking" 75.3% scraped Google / 24.7% labrador [S] https://searchengineland.com/chatgpt-retrieval-stack-index-cache-pages-485036 · https://think.resoneo.com/chatgpt-retrieval . Peec AI (2026-09-04): vertical indexes, ≥8 providers incl. Yelp, TripAdvisor, Microsoft Web IQ [S]. OpenAI names Bing only for Enterprise/Edu [S]. GreatCompany: 83.6% of cited pages with an H1 had the H1 in the cited fragment [S]. | Ranking in ChatGPT = **be crawled by OAI-SearchBot** + rank in Google. Write a precise H1 and a first paragraph that can stand alone as the cited fragment. |

### L23.2 Policy guardrails that now cover AI answers (Google spam policies, updated 2026-08-28) [V]
Source: https://developers.google.com/search/docs/essentials/spam-policies
- Google's spam definition now includes **"attempting to manipulate generative AI responses in Google Search."** Inauthentic mentions are called "not helpful" in the AI guide.
- **Scaled content abuse**: many pages made mainly to manipulate rankings "**no matter how it's created**". Its examples include scraping feeds or search results to generate pages (including translated or synonymised versions) and stitching content together. The AI guide adds: making separate content for **every query fan-out variation**, mainly to manipulate rankings or AI responses, violates this policy. Remedy: exclusion from Search.
- **Scraping**: "Reproducing content feeds from other sites without unique benefit." This applies directly to a public journalist-request archive (see L22.3).
- **Doorways**: "substantially similar pages closer to search results than a browseable hierarchy". This kills thin `/requests/{beat}/{city}` permutations.
- **Link spam** includes "keyword-rich, hidden, or low-quality links embedded in widgets" and "requiring a link as part of Terms of Service" without letting the owner qualify it. So the "Powered by" embeds in 05 §8.3 must use a **brand-name anchor, be optional, and be nofollow-able**.
- **Site reputation abuse**: EEA change Aug 2026: EEA pages get **categorised separately rather than a manual action** (Google blog /search/blog/2026/08/update-site-reputation-policy). UGC sites are explicitly *outside* this policy ("Sites designed to allow user-generated content"). This matters for expert profiles (L22).

### L23.3 The crawler matrix (allow search bots, decide on training bots) [V unless marked]

| Vendor | Search/index bot (ALLOW) | Training bot (choice) | User-triggered fetch | Notes / IP lists |
|---|---|---|---|---|
| OpenAI https://platform.openai.com/docs/bots | **OAI-SearchBot/1.4**. Blocking it = not shown in ChatGPT search answers (except nav links) | GPTBot/1.4 | ChatGPT-User/1.0 (robots may not apply; not used for search inclusion) | OAI-AdsBot/1.0 checks ads landing pages. ~24h for robots changes. IPs: openai.com/searchbot.json, gptbot.json, chatgpt-user.json. "Agent Access" lets verified ChatGPT browser visits through (/commerce/agent-access) |
| Anthropic https://support.claude.com/en/articles/8896518 (Apr 2026) | **Claude-SearchBot**. Blocking it reduces Claude search visibility | ClaudeBot | Claude-User (respects robots) | Honours Crawl-delay; Claude-Agent token for hosted browsers; IPs claude.com/crawling/bots.json [S] |
| Perplexity https://docs.perplexity.ai/guides/bots | **PerplexityBot** (search, not training) | — | Perplexity-User (generally ignores robots) | IPs perplexity.ai/perplexitybot.json, perplexity-user.json. Cloudflare Bot Fight Mode **can't** whitelist it → don't turn BFM on |
| Google | Googlebot (AIO/AI Mode use the core index) | Google-Extended (Gemini training token) | — | Eligibility: site must be "included in Search generative AI features" in Search Console (support answer 16908024) [V via guide] |
| Microsoft | Bingbot (Copilot grounding) | — | — | Microsoft "Web IQ" grounding index announced Jun 2026 [S] |

Cloudflare's AI Crawl Control bot reference (Apr 23 2026) lists detection IDs per bot. It is useful for the log dashboard below [V via notes] https://developers.cloudflare.com/ai-crawl-control/reference/bots

**Default robots.txt for our site and for client sites we advise:** allow OAI-SearchBot, Claude-SearchBot, PerplexityBot, Googlebot, Bingbot. Leave training bots as the client's choice (they are usually allowed for brand-building clients, since being in training data is itself "PR"). Point to `llms.txt` with a comment line and a `Sitemap:` line (the Zenodo study's "announce" pattern).

### L23.4 Free first-party measurement (beats paid GEO trackers on ground truth)

| Tool | What it gives | Cost | Source |
|---|---|---|---|
| **Bing Webmaster Tools → AI Performance** | Public preview 2026-02-10. Covers Copilot, Bing AI summaries and select partners: citations, cited pages, grounding queries (**no clicks**). Added 2026-06-16: **Intents, Topics, Citation Share** (% of citations for a grounding query), Compare. Added 2026-10-13: Topics Portfolio beta. No API (per 04) | Free | blogs.bing.com/webmaster/2026/2/Introducing-AI-Performance… · https://www.bing.com/webmasters/help/ai-performance-9f8e7d6c [V via notes] |
| **Google Search Console → Generative AI performance report** | AIO / AI Mode performance in Search Console (support answer 16984139). AIO/AI Mode traffic is also inside the "Web" search type | Free | AI optimization guide [V] |
| **Server / CDN logs** filtered by the user agents and IP JSONs above | Which pages each AI search bot fetches, and how often (leading indicator before citations) | Free (Cloudflare logs / Workers) | bot docs above |
| Cloudflare AI Crawl Control | Per-crawler allow/block/charge, dashboards | Free tier | link above |

Context [S, round-2 summary, not re-opened]: AI Overviews take ~38% of citations from the top 10 (Ahrefs Mar 2026), and only ~11% of cited sites are the same day to day. AI Mode overlaps ~35%. Crawl-to-referral ratios: Perplexity ~2,000–4,000:1, OpenAI/Anthropic in the hundreds, Google ~5:1. Perplexity Comet Plus is $5/mo with 80% to publishers ($42.5M pool).

### L23.5 Novel moves (not in PRBot, not in 04/05)

1. **Per-client "AI crawler → citation" dashboard.** The client adds a Cloudflare Worker / log-drain snippet, or connects Cloudflare, Bing WMT and GSC. We show a funnel per page: *fetched by OAI-SearchBot / Claude-SearchBot / PerplexityBot* → *cited in Bing AI Performance / GSC gen-AI report* → *cited in our sampled ChatGPT/Perplexity answers (04 §5)*. Each press placement (04 §6) gets the same funnel on the **outlet URL**. This is free first-party data, and no GEO SaaS joins crawler logs to PR placements.
2. **Bing Citation Share → which journalist requests to answer.** For each client topic, pull grounding queries and Citation Share from Bing AI Performance (manual export or browser automation, since there is no API). Topics where the client's share is low and an open journalist request matches get boosted in the request ranker. This extends 04 §6.4, which uses scraped outlet frequency, with first-party Microsoft data.
3. **Announced, locked-down llms.txt as a product feature.** Generate a static, human-approved `llms.txt` per client (facts, pricing, bio, "as quoted in" links), announced in robots.txt + HTML link. Keep it free of user-submitted text to close the prompt-injection hole Ahrefs flagged. Market it honestly as "for AI agents and coding tools; no ranking effect on Google".
4. **Experts claim Google Search profiles.** Google Search profiles (updated 2026-09-16) let creators/publishers claim `profile.google.com/@handle`, which pulls their web and social content together. Followers make them more likely to show in Discover, and a badge appears [V via notes] https://developers.google.com/search/docs/appearance/search-profiles . Onboarding step: help each expert claim theirs, link it from their expert page (L22) with ProfilePage schema, and ask readers of their quotes to follow. Pair this with the **Preferred Sources** badge for client blogs.
5. **Fan-out-safe content brief.** The AI guide says fan-out-variation pages are abuse. Our content generator therefore refuses to create one page per variant. It writes one deep page and lists the fan-out sub-questions as sections, with first-hand data from the client's own placements. Sell it as "Google-policy-safe GEO".
6. **Watch Google's "UGC Fresh Data" early-adopters program** (listed in Search Central nav under Early Adopters; page not opened). If it accepts UGC platforms, it fits the expert-page/request-archive model in L22.
7. **Agent-ready press room.** OpenAI Agent Access + web.dev agent-friendly UX + Universal Commerce Protocol are named in the guides. A client press room with stable URLs, plain HTML bios, downloadable headshots and a markdown "fact sheet" is what ChatGPT-User / Claude-User fetch when a journalist's agent asks "who is X". [design idea; UCP relevance to PR is our inference]

---

## L22 — Network-effect SEO (each expert/request makes the site rank better)

### L22.1 Policy frame for network-effect pages [V]
- Expert profiles are **UGC-like, first-party pages**. UGC sits outside site-reputation abuse, but profiles are still judged on scaled-content and doorway rules: no auto-created empty profiles that just aim at "{name} expert" queries.
- A public request archive that just reproduces HARO/Qwoted/#JournoRequest feeds is the "reproducing content feeds … without unique benefit" example. It needs **unique benefit** (L22.3).
- Widget badges ("As quoted in X — verified by us") must use optional, brand-name, nofollow-able links.
- Google's **Prevent user-generated spam** page (updated 2026-10-26) gives the exact gating recipe. **Noindex content from new users with no reputation** and index it once they earn reputation. Put `nofollow`/`ugc` on links in untrusted content. Noindex by default anything made for direct sharing rather than search. Watch for "a small number of users generating a large share of indexable URLs" and for spikes in newly published pages. https://developers.google.com/search/docs/monitor-debug/prevent-abuse
- **ProfilePage** structured data (updated 2026-09-08) is valid for "a user profile page on a forum or social media site" and the like. The page must be about one person *affiliated with the site*. Required: `mainEntity` (Person/Organization) with `name`. Recommended: `dateCreated`, `dateModified` (human edits only; "adding extra outlinks to places this profile is referenced wouldn't be a modification"), `sameAs`, `image` (no placeholder), `interactionStatistic`. You can list the creator's recent work through `hasPart` (Article items with `url`/`datePublished`/`author` @id). This is how an "as quoted in" list gets expressed. https://developers.google.com/search/docs/appearance/structured-data/profile-page

### L22.2 What incumbents do (and where they are weak)

| Platform | Network-effect page | What we saw | Weakness to exploit |
|---|---|---|---|
| **Muck Rack** [V] https://help.muckrack.com/en/articles/10228376-introduction-to-journalist-profiles (Apr 2026) | Auto-created journalist profiles from ingested bylines | "Muck Rack automatically creates new journalist profiles every day. These profiles are searchable in Google for the benefit of journalists to find and claim." The editorial team fills only a selection that meets its criteria; a smaller subset is verified. Profiles show an **AI Visibility Badge** ("how frequently the journalist's recent articles appear as cited sources in AI-generated responses") and Topics Most Covered (>20 English articles/yr, topic >5% of articles). Opt-out via privacy settings. Licensed-article count vs total count is shown separately (copyright). | Journalist-side only. **No equivalent for sources/experts**: nobody runs a public, verified "this expert was quoted in" graph with AI-citation data. |
| **Featured.com** [V] https://featured.com/experts/network-optimization | Topic directory `/experts/{topic}` + profile `/p/{slug}` | The page is now **branded Connectively** (title "… – Connectively", Connectively logo/footer) even though it is served on featured.com. The intro is generic boilerplate. "Showing 20 of 593 experts": the network-optimization page mostly lists SEO marketers (weak topical match). "Featured In" chips include the expert's own site and LinkedIn posts. FAQ block. | Thin, templated category pages with low relevance and self-reported "featured in". This is exactly the doorway/scaled-content risk profile. We win with **verified, evidence-linked** placements and strict topical matching. |
| **Qwoted** [S] https://intercom.help/qwoted/en/articles/6229491-using-qwoted-s-expert-database | Expert database inside the logged-in app (Source Directory) | Profiles are mainly for reporters inside the product. FAQ: complete profiles rank higher *inside Qwoted*; headshot gets 65% more responses (Qwoted FAQ 2025) | Little public SEO surface, so the "{expert} quoted" SERP is open. |

### L22.3 Design: "As quoted in" expert pages + a request archive that passes Google's policies

**A. Expert page `/@{handle}` (opt-in, never auto-created for non-users).**
1. **Index gate:** `noindex` until the expert has (a) passed verification (09 Proof Card) **and** (b) at least one **verified live placement** (04 §3 detector). That is Google's "index once reputation is earned" rule applied as product logic. A Muck-Rack-style auto profile for *non-users* is skipped: it is GDPR-heavy for private individuals (16) and is the scaled-content pattern.
2. **Content that only we have:** a placement list with outlet, date, headline, the quote as published (≤1–2 sentences, quotation-style fair use, plus link), link type (follow/nofollow/sponsored from 05 §8.3 crawler), and **"cited by AI" counts** per placement (04 §6). This mirrors Muck Rack's journalist AI badge, done for sources. Add topics they will and won't comment on, three bio lengths (one-liner attribution line, 60–100 words, 200–300 words; HealthSpark 2026-11-06 [S] https://www.healthsparkpr.com/building-your-expert-profile/), credentials/registries, media-ready headshot, and a contact/availability button for journalists.
3. **Markup:** ProfilePage → Person with `sameAs` (LinkedIn, Google Search profile `profile.google.com/@…` from L23.5-4, ORCID, Wikidata if any) + `hasPart` Article items for each placement. `dateModified` changes only on human edits (Google's rule).
4. **Links out:** placements link to the outlet (helps journalists, carries no ranking manipulation). The expert's own site link is `rel="ugc"` until verified, then a normal link.
5. **Loop:** each new placement → the page updates → we send the expert a share card ("Quoted in Forbes — verified") → they share and link to their page → the page ranks for "{name}" + "{name} quoted" → journalists find experts via Google → more requests come to us. Mention-to-page links are earned, not required (no ToS link mandate).

**B. Topic hubs `/experts/{topic}`**: only built when ≥N (e.g. 10) verified experts have ≥1 placement in that topic. Each hub gets unique stats: placements this quarter, top outlets, median turnaround, and which outlets AI engines cite most for the topic. No city × topic permutations (doorway rule). Topic assignment comes from **placements**, not self-tags, which fixes Featured's mismatch problem.

**C. Request archive `/requests/{beat}` (refines 05 §8.2-5).**
- Publish only sources whose terms allow it (#JournoRequest public posts, requests journalists post *to us*, opt-in partner feeds). Never republish HARO/Qwoted/Featured content.
- **Unique benefit per page, or it is noindexed:** our own summary, not the raw text; deadline/outlet/beat metadata; outcome after the deadline ("12 experts answered via us; 2 quoted; article link"); a link to the published article once live; similar past requests; what the winning answers had in common (aggregate, anonymised). Expired requests with no outcome data → `noindex, follow` and roll them into the monthly beat digest.
- Index **beat-level and monthly digest** pages, not one URL per request, unless the request has an outcome story. This avoids "many pages … primarily to manipulate rankings".
- Journalist control: one click for a journalist to delist their request, and a `journalist-approved` flag shown on the page.
- Pre-publish gate: run **pseolint** (below) in CI on every template. Fail the build on near-duplicate/entity-swap/thin findings.

**D. Safety metrics (from Google's abuse page):** alert when a few users produce a large share of indexable URLs, on daily new-indexable-page spikes, and on GSC Page Indexing anomalies. Keep an abuse policy and a report button on every profile.

### L22.4 Open-source pSEO tooling (2026)

| Tool | Licence | What it does | Use for us | Source |
|---|---|---|---|---|
| **pseolint** (ouranos-labs) | MIT packages (web app AGPL-3.0) | Audits by **template cluster**: near-duplicate (SimHash >85%), entity-swap, doorway composite, thin (<300 words), `content/unique-value` (100+ words unique per page), orphan/link checks, AEO rules. CLI, **GitHub Action** CI gate, MCP server. `grow` cmd uses a GSC Pages export to compare shown vs ignored pages per template and writes `links.csv` internal-link plan. Opt-in AI triage incl. Ollama. Small project (8 stars). | CI gate for `/@expert`, `/experts/{topic}`, `/requests/{beat}`, `/get-featured-in/{outlet}` templates | [V] https://github.com/ouranos-labs/pseolint |
| pSEO Engine OSS | Apache-2.0 | YAML niche config, keyword matrix, source collectors (SERP, PAA, Reddit, HN, RSS…), **review-gated** drafting | Research inputs for outlet pages; keep the human review gate | [S] https://github.com/m0ntydad0n/pseo-engine-oss |
| contentbit | (licence not checked) | "Page families" contracts, briefs, link validation for coding agents; Markdown → React/Astro | Enforce required unique-data fields per template | [S] https://github.com/agonist/contentbit |
| Sophon | MIT | Seed keyword → pages, sitemaps, JSON-LD for Next/Astro/Nuxt/SvelteKit/Remix | Scaffolding only; don't use its AI fill for content | [S] https://github.com/Sophiasuu/Sophon |
| pseo-ai-kit | MIT | Next.js 15 + LLM generator + sitemap/JSON-LD/link-graph validator | Validator parts only | [S] https://github.com/swarmclawai/pseo-ai-kit |
| astro-seo-toolkit | MIT | llms.txt, JSON-LD, IndexNow, sitemap, robots for Astro | Implements L23 tech base | [S] https://github.com/RelayStack/astro-seo-toolkit |
| awesome-open-source-seo | list | Curated OSS SEO tools | Discovery | [S] https://github.com/ZensInk/awesome-open-source-seo |

Note: pseolint's README says "Bing's index also feeds ChatGPT search". The RESONEO/SEL evidence in L23.1 contradicts this for 2026. Treat ChatGPT as its own index.

### L22.5 Novel moves (L22)
1. **Source-side Muck Rack:** verified expert pages with an "AI-cited placements" badge. No one offers it for sources; Muck Rack does it only for journalists.
2. **Placement-derived topics:** experts appear in a topic hub only through verified placements in that topic. This is a quality moat over Featured's self-tagged directory.
3. **Outcome-enriched request archive:** each archived request shows what happened (quoted? where? link). This turns a feed copy (spam-policy risk) into unique data that journalists and SEOs cite.
4. **Reputation-gated indexing as a public promise:** "we index an expert only after verification + a live placement". It is a trust signal for journalists and follows Google's own UGC guidance.
5. **pseolint in CI** on every programmatic template, plus a monthly `pseolint grow` run against GSC to prune or merge templates Google ignores.

---

## L24 — Viral / community loops

The free tools, receipts page, directory blitz and affiliate plan are already in 05 §8.3–8.7. This layer adds **2026 evidence on what each channel actually returns**, platform rules that changed, and loop designs specific to a two-sided PR product.

### L24.1 What launches really return (2026 data)

| Channel | Hard numbers | Source |
|---|---|---|
| **Product Hunt, base rates** | Oct 20–Nov 16 2026: only **3.0%** of 30,720 launches reached 10+ votes; the **median launch got 1 vote**; ~1,010 launches/day. **AI Agents** is the best category at 16.1% traction (5.3× average). Best day in-window: Thursday 3.8%. | [V] https://launchindex.ai/answers |
| **Product Hunt, funnel** | 76 founder write-ups (2021–26): median **4.7 visitors/upvote, 8.6% signup → ~35 signups per 100 upvotes** (middle half 12–114). #1 launches ranged 50→2,073 signups; the big ones **emailed their list the minute they went live**. Founders with **no audience: median 2 upvotes** (8 of 9 got ≤25) vs 420 with an audience. PH sent Tally only ~1 in 7 of 9,800 launch-day visitors. Median launch revenue ~$350; 3 of 4 launches that made ≥$2,500 had a **deadline offer**. | [V] https://www.tulvo.io/blog/product-hunt-launch-statistics |
| **Product Hunt, rules** | Points (not raw votes) since Dec 2024; "Coming soon" pages removed 28 Aug 2025. **Featuring guidelines (10 Mar 2026) exclude waitlists without access, directories, templates, courses and *services*.** Hunters bring "no discernible advantage". Ask for visits/comments, never votes. Relaunch only with a major version (within 6 months). | [V via swanbase] https://swanbase.co/en/blog/launch-product-us-hacker-news-product-hunt-reddit (PH help article https://help.producthunt.com/en/articles/9883485-product-hunt-featuring-guidelines not opened) |
| **Show HN, base rates** | 6.8% of 4,077 Show HNs reached 10+ points; **median 2 points**. | [V] https://launchindex.ai/answers |
| **Show HN, rules** | Must be something people can try, "ideally without barriers such as signups or emails". Off topic: blog posts, sign-up pages, newsletters, landing pages. "Don't post quickly-generated one-offs." No asking friends to upvote. | [V] https://news.ycombinator.com/showhn.html |
| **HN, 2026 changes** | Show HN temporarily restricted for new accounts (Mar 2026); guidelines ban AI-generated/AI-edited text (11 Mar 2026); waitlists against rules (dang, 27 Jul 2026). Titles with AI/LLM/GPT/agent pass 30 points 2.9% vs 4.6% otherwise. Agentset: two failed Show HNs (4, 6 pts), then a **technical write-up** got 551 pts → 838 stars, **187 self-serve customers**. DDL to Data: 55 pts, ~1,000 visitors, 3 signups, 0 sales. ~1.4 GitHub stars per point in 48 h for OSS. | [V via swanbase, same URL]. Primary HN guideline/limit pages not opened. |
| **Reddit rules** | Of 109 founder subreddits (rules read 17 Nov 2026): 4 allow posting your own work, 54 only under conditions (usually a named weekly thread), **47 ban it**, but **commenting is open in 90**. Relevant: r/startups (monthly "Share Your Startup" thread), r/Entrepreneur (weekly threads), r/SaaS (conditions), r/SideProject (open), r/AI_Agents (weekly project thread), r/content_marketing (stickied thread); **r/marketing, r/DigitalMarketing, r/bigseo closed** for promo posts. r/PublicRelations and r/SEO were not in the dataset; check them by hand. | [V] https://kasspian.com/rooms/self-promotion-rules (CSV CC BY 4.0) |
| **Reddit, 2026 changes / case** | New accounts filtered (Huffman, Jul 2026); [App] label for automated accounts (31 Mar 2026); r/all removed 2 Apr 2026; API closed to new tools Nov 2025 (**GummySearch shuts 1 Dec 2026**; F5Bot free alerts still work). Gojiberry: 11M impressions, 40K visitors, first 100 customers, **and 40 bans**; it also ran a 15-person upvote group, which Reddit treats as manipulation, so don't copy that part. Small niche subs beat r/SaaS (16 vs 3 paying customers in one founder's count). | [V via swanbase, same URL] |
| **Multi-channel teardown** | One B2B SaaS (Jan 2026): HN 61% of signups but lowest paid conversion; **Reddit 9% of signups, 22% of paid revenue**; PH had the longest tail. | [S] https://www.welaunch.sh/blog/launch-teardown-2026-we-tracked-one-product-across-product-hunt-reddit-and-hacke |
| **Free tools as SEO** | DerivateX's 4 free tools: **41 clicks from ~11,800 impressions** (Feb–Oct 2026). 34 clicks went to the AI Visibility Checker; impressions came from head terms at positions 40–70. Only 2 clicks in Aug–Oct. The email-gated tool did worst. Lesson: tool-intent query + winnable SERP + **ungated first answer**. Ahrefs (big-domain counterpoint): free tool pages >1.2M organic visits/mo. | [V] https://derivatex.agency/blog/free-tools-saas-seo-assets/ |
| **Free tool as lead magnet (small co.)** | Loamly (AI-visibility SaaS): its no-signup `/check` tool was the source of ~40% of early signups after a flat HN/PH launch (2 signups). | [S] https://www.loamly.ai/blog/why-we-only-have-8-users-after-launch |
| **Open source as growth** | Postiz (OSS social scheduler) 32K stars, ~$17K MRR [S] https://agrahri.com/guides/engineering-as-marketing ; AFFiNE: Trending day 5 (+1,100 stars/24h), Show HN day 12, 10K stars day 43 (COO's account) [S] https://gingiris.tools/blog/2026/03/07/i-led-affine-from-0-to-60k-github-stars-here-are-my-open-source-growth-playbooks/ ; stars ≠ usage: about half of downloads never finish installing [S] https://www.infrasity.com/blog/open-source-marketing-strategy | [S] |
| **Supply-side free-forever precedent** | Muck Rack: free for journalists, auto-profiles they claim (L22.2) [V]; started 2009 as a free journalist directory, paid PR tools in 2011 [S, round-2 notes]. | see L22.2 |

**Implication for us:** our launch value is in **owned audience + tryable tools**, not launch-day rank. PH may not feature a "done-for-you PR service". Position the launch on the **self-serve tool/agent** (tryable demo), not on the managed tier.

### L24.2 Newsletter stack (free tiers, Nov 2026)

| Option | Free limit | Growth features | Caveats | Source |
|---|---|---|---|---|
| **beehiiv Free** (was "Launch") | **2,500 subscribers**, unlimited sends, 1 publication, 1 seat; website, podcast, community, MCP, 1 digital product | **Recommendation network free on every plan**. Referral program needs **Lite** (3 milestones; Pro unlimited). Paid recommendations (ex-Boosts) and Ad Network need Lite | Lite from $59/mo ($49 yearly) at 1K subs; plans renamed 1 Oct 2026; existing customers repriced at renewals from 1 Nov 2026; no automations/A-B on Free | [V] https://www.beehiiv.com/blog/beehiiv-pricing-2026 · [S] https://www.beehiiv.com/support/article/13090888705943 |
| **Ghost self-hosted** | Software free (MIT) | Recommendations + Ghost Explore; referral via FirstPromoter integration [S]; posts on **our own domain** (SEO compounding) | Needs a server (~$10–12/mo) + **Mailgun is the only supported bulk sender** (~$15/mo Basic); Ghost(Pro) has no free plan | [S] https://selfhostoffice.com/compare/ghost-vs-beehiiv-vs-listmonk/ · https://www.marketingupgrade.pro/blog/beehiiv-vs-ghost |

**Pick:** start the weekly **Journalist Request Radar** digest (05 §8.3) on **beehiiv Free** for the recommendation network (swap with PR/SEO/founder newsletters). Mirror every issue as an indexable page on our own domain (L22.3 C digest pages). Move to Ghost or Lite at ~2,000 subs. EU/Cyprus: double opt-in and consent records (16-business-legal).

### L24.3 Loop designs for a two-sided PR product

1. **Placement share loop (core viral loop).** Verified live placement → auto-made share card ("Quoted in {outlet} · verified") + link to the expert's `/@handle` page (L22.3) → the expert posts it on LinkedIn (journalists' most trusted platform, 58% per 09) → viewers who are experts click "get quoted like this" → signup. The card must state "drafted with AI, approved by {name}" (honesty + Art 50 posture, 16). Badge links are optional and brand-anchored (L23.2 link-spam rule).
2. **Credit-on-placement referrals.** Expert invites an expert: **both get pitch credits only when the invitee's first placement goes live** (aligns with outcome credits in 16; blocks fake-signup farming). Agencies get a white-label referral tier (05 §8.5 covers the affiliate %; this is the *product* loop).
3. **Journalist-side loop (supply).** Journalists use free tools (09: source verifier, request board) → post requests to us → each request yields outcome data (L22.3 C) → more indexed outcome pages → more journalists find us via Google. Journalists are free forever (Muck Rack precedent). The journalist-invite flow is "send this form to a colleague", never auto-signup (the Qwoted mis-signup backlash noted in 09).
4. **Open-source wedge.** Open-source a **non-core but useful component** under MIT: a `journalist-request` normaliser (parses #JournoRequest/X/LinkedIn/email-digest formats into one JSON schema) + **pitch linter CLI/MCP** (length <200 words, answers-first, credential present, no AI tells, deadline check). The agent, ranking and sending stay closed. It meets Show HN's "something people can try" bar, earns stars and links from devs building PR tools, and seeds our schema as a standard. Publish to the MCP registries (12).
5. **Free tools that spread (new ones; 05 §8.3 has Pitch Grader etc.).**
   - **"Am I quotable?"** — enter a name/LinkedIn → no-signup score: three bio lengths present, headshot quality, verifiable credentials/registries, Google Search profile claimed (L23.5-4), press page, Wikidata, prior quotes found, and *how AI engines currently describe you*. The output is a fix list; the paid upsell is "we fix it and start pitching". Shareable score card.
   - **"Who does AI quote in my field?"** — category → list of experts and outlets ChatGPT/Perplexity cite (from 04 §5 sampling), plus "you're not on it", plus open journalist requests that could change that. It differs from generic AI-visibility checkers (crowded per DerivateX) because it's **people-level**, ties to an action, and has a long-tail query shape ("who are the top quoted fintech experts").
   - Rules from the evidence: ungated first answer, a method section on the page, target tool-intent queries we can win (prompt-shaped long tail), and link each tool from matching guides.
6. **Building in public, with receipts.** Weekly public metrics (requests seen, answered, accepted, placements, AI citations of placements) on X/LinkedIn + the `/results` ledger (05 §8.4). own.page had 8 months of building in public before its 517-vote PH day (17,300 visits/2,021 signups in 22 days) [V via swanbase]. Write post-launch write-ups for Indie Hackers: 42 of Tulvo's 76 studied launch write-ups were on IH, so IH is where founders look for launch evidence [V tulvo].
7. **Community playbook (rules-compliant).**
   - *Reddit:* founder account warmed 1–2 weeks with comments; no links in comments; 90/10 value ratio; post stories with proof ("we answered 500 journalist requests with an AI agent; here's the acceptance data") in the subs that allow it or their named threads. F5Bot alerts on "HARO alternative", "PRBot", "Qwoted", "Featured.com" so we can answer as ourselves with disclosure. No upvote groups.
   - *HN:* aged account; write in our own words (AI-edited text banned); lead with the **OSS normaliser/linter** or a **data write-up** ("what 10,000 journalist requests asked for in 2026"). Agentset's write-up beat its repo posts. Avoid "AI" in the title where honest.
   - *Product Hunt:* category AI Agents; tryable demo with no waitlist; email list + newsletter at go-live; deadline offer (e.g. founding-member price for 72 h); three 1:1 outreach waves the month before (Knowledgehunt-style if the audience is thin).
8. **Free-forever tier design.**
   - **Journalists:** free forever, full use (supply side).
   - **Experts, free:** verified `/@handle` page (indexed after first placement), Am-I-quotable, request digest, **N AI-drafted pitches/month that the user sends themselves** (keeps compute low and avoids platform AI-pitch bans), placement tracking for links they add.
   - **Paid:** autonomous matching + sending from the user's own identity, AI-citation tracking per placement, agency seats.
   - Cost guardrail: free-tier drafting on free/cheap models (13-free-compute; Groq/Gemini caveats for EEA there). Hard monthly caps; the free tier never gets autonomous sending (abuse risk, and journalists' trust is the asset).

### L24.4 Novel moves (L24)
1. **Credits released only on a verified placement** for both referrer and referee. Referral fraud can't pay out, and it markets the outcome guarantee.
2. **Open-sourcing the request schema + pitch linter** as an MCP/CLI. It is a dev-community wedge no PR-tool competitor has, and a legitimate Show HN.
3. **"Am I quotable?"** and **"Who does AI quote in my field?"**: people-level tools in a less crowded query space than generic AI-visibility checkers, each ending in a concrete next action (claim profile, answer request X).
4. **Outcome-data posts as launch vehicles:** use our request/outcome dataset for HN/Reddit/IH write-ups rather than product posts. This fits every platform's rules and doubles as link-earning research (05 §8.4).
5. **Placement share cards with built-in honesty labels**, turning compliance (Art 50, FTC endorsement rules) into a trust signal journalists can see.

---

## Unverified / open items (this file)
- [S] items above were read only as search excerpts or via a secondary article (swanbase), not on the primary page: PH featuring guidelines article, HN AI-text guideline and new-account limit, Reddit platform changes, Gojiberry/Agentset numbers (swanbase cites primary posts), Loamly 40%, Postiz/AFFiNE numbers, Ghost self-host costs, beehiiv referral milestones per plan, the welaunch teardown, pSEO tools other than pseolint.
- From round-2 notes, not re-opened this session: AIO 38% top-10 citations, AI Mode 35% overlap, crawl-to-referral ratios, Comet Plus, IndexNow participant list, Anthropic IP JSON URL, Zenodo llms.txt study, CueScout and SE Ranking llms.txt studies.
- Featured.com pages now carry **Connectively** branding. The ownership/merger relationship was not checked.
- Kasspian's 109-sub dataset excludes r/PublicRelations and r/SEO; check their rules manually before posting.
- pseolint claims Bing feeds ChatGPT search, which conflicts with RESONEO (L23.1). Unresolved; we follow RESONEO's 2026 data.

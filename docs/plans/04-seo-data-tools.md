# 04 — SEO data, link tracking, mention monitoring & AI-visibility (GEO) layer

Research for a better PRBot.ai: the data layer behind backlink, link-tracking, mention, and AI-visibility features.
Compiled 2026-11-19 (Europe/Bucharest). Prices are list prices in USD unless marked, read on vendor pages or recent dated third-party write-ups (the date is noted where it matters). Vendors reprice often, so re-check before you commit.

Context: per `../prbot-analysis/REPORT.md`, PRBot tracks "selection, article live, DR, dofollow" and runs "AI Visibility" checks through OpenRouter. The goal below is to match those features at lower unit cost and add what PRBot lacks: attributing AI citations to the press hits that earned them.

---

## TL;DR — best pick per job

| Job | Best pick | Cheapest viable | Why |
|---|---|---|---|
| DR/authority of outlets (for pitch scoring) | Ahrefs API v3 (DR is the metric clients know) | DataForSEO Backlinks `bulk_ranks` (1,000 domains per call, about $0.06) + Open PageRank (free, 30k domains/mo) | Ahrefs needs a $129+/mo seat and costs ≥50 units per call. DataForSEO is pay as you go with no minimum since 1 Jul 2026 |
| New-backlink detection for client domains | DataForSEO Backlinks API (`first_seen`, new/lost) | Same, plus free GSC/Bing WMT for verified client sites | Per row pricing ($0.036 per 1k rows) suits automated daily diffs |
| "Did the article with the quote go live?" | Own watcher: outlet RSS/news sitemaps + fetch + quote fuzzy-match, backed up by news APIs | GDELT DOC API (free) + Google Alerts RSS (free) + Webz.io ($5 free credit/mo) + NewsCatcher (10k free credits/30 days) | Once a pitch is accepted we know the outlet, so polling that outlet is the highest-precision, lowest-cost method |
| Link verification (dofollow, live, indexable) | Own checker (requests/Playwright + HTML parse) | lychee / LinkChecker for bulk broken-link sweeps | Nothing to buy. Rules: `rel`, meta robots, X-Robots-Tag, canonical, status |
| Brand/mention monitoring (outside our own pitches) | Webz.io or NewsAPI.ai for news; Brand24 if social is needed | GDELT + Google Alerts RSS + DataForSEO Content Analysis ($0.024 per task) | SaaS listening tools gate their API behind $599–$1,499/mo tiers |
| AI-visibility tracking (GEO) | Build in-house. DataForSEO LLM Scraper for ChatGPT/Gemini as users see them; OpenRouter `:online` / Perplexity Agent API for the rest | DataForSEO LLM Scraper Standard ($0.0012 per answer) | About 25–100x cheaper per answer than Peec/Otterly/Scrunch. Their entry plans cost about $1.40–$2.00 per tracked prompt per month |
| Copilot/Bing citations for client sites | Bing Webmaster Tools AI Performance (free) | Same | The only first-party citation data from any AI vendor. No API yet (Oct 2026) |
| Proof that PR moves AI visibility (sales story) | Muck Rack "What Is AI Reading?" (Oct 2026), Univ. of Toronto GEO paper, Ahrefs 75k-brand study | — | See §7. Most of it is correlational or from vendors, so present it as such |

**Cheapest viable stack (≈$150–450/mo at 100 clients; detailed in §8):** DataForSEO (backlinks, bulk ranks, content analysis, LLM scraper) + Open PageRank + GSC/Bing WMT APIs + GDELT + Google Alerts RSS + Webz.io/NewsCatcher free tiers + own outlet-RSS watcher (trafilatura + rapidfuzz) + own link checker + OpenRouter for Claude/Perplexity/other engines + Elmo (MIT) as a reference or fork for GEO dashboards.

---

## 1. Backlink & domain-authority data APIs

| Provider | API access requires | Pricing (2026) | Unit model | Authority metric | Notes for us | Source |
|---|---|---|---|---|---|---|
| **Ahrefs API v3** | Lite $129/mo, Standard $249, Advanced $449, Enterprise (custom; about $1,499/mo annual per one third party). Starter $29 = test queries only | Lite 200k units/mo, Standard 800k, Advanced 2M, Enterprise 4M/custom. Allowances doubled after Aug 2026. Max rows/request 100/250/500/unlimited | Cost = max(50, per-row field cost × rows). **Minimum 50 units per call**; consumed units are non-refundable. Pay-as-you-go overage on eligible plans | Domain Rating (DR), URL Rating | DR is the number PR buyers recognise. At about 50 units per lookup, Lite covers about 4,000 one-domain lookups a month. Units are shared across API, MCP and Ahrefs Connect | https://ahrefs.com/seo-api · https://help.ahrefs.com/en/articles/6559232-about-api-v3 · https://docs.ahrefs.com/en/api · https://dev.to/vladpesnya/the-ahrefs-api-charges-50-units-for-a-one-number-answer-budget-for-that-first-fp9 · https://rankable.ai/blog/ahrefs-api-pricing |
| **Ahrefs MCP** | Lite+ | Same unit pool | Remote MCP at `api.ahrefs.com/mcp/mcp` (streamable HTTP) | — | Handy for agent workflows (e.g. "find outlets similar to X with DR>60"). Same unit burn | https://docs.ahrefs.com/en/mcp · https://help.ahrefs.com/en/articles/13913559-getting-started-with-ahrefs-mcp |
| **Ahrefs Connect** | App approval | Bills the *end user's* Ahrefs units through OAuth | — | DR | Lets customers who already pay for Ahrefs bring their own account, so we carry no data cost | https://docs.ahrefs.com/en/ahrefs-connect/docs/api-guide |
| **Semrush API** | SEO Business (legacy, $499.95/mo) or Semrush One Advanced (moved to custom pricing around Oct 2026; $549 before). Plan includes **0** API units | Unit packs: 1M $100/mo, 5M $450, 10M $750, 20M $1,300 (KB page). Units expire monthly. Starter/Pro+ get 50k units for **MCP only** | Per line (e.g. backlinks about 40–45 units per line) | Authority Score | Most expensive way in (about $600+/mo floor). Skip unless a customer already has it | https://www.semrush.com/kb/1664-seo-api · https://developer.semrush.com/api/v4/get-started/api-access · https://ryandoser.com/semrush-api-pricing/ |
| **Moz API** (separate from Moz Pro) | Standalone | Free 50 rows/mo (1 req/10 s); Starter $20 (3k rows, **no overage**) / $75 (15k, $5/1k); Growth $125 (50k), $250 (120k), $500 (500k); Advanced $2,000 (4M, third-party sources); Enterprise quote. MCP beta on paid plans | Rows | Domain Authority, PA, Spam Score, Brand Authority | Cheapest *branded* authority score (DA). Useful as a second opinion next to DR | https://moz.com/products/api/pricing · https://moz.com/api/docs/guides/getting-started · https://serpstracker.com/blog/moz-api-pricing |
| **Majestic API** | API plan | API $399.99/mo ($333.33/mo annual): 100M analysis units, 5 users. API L $799.99, API XL $1,599.99. Lite/Pro have no API | Analysis/retrieval units | Trust Flow, Citation Flow | Good history index, but expensive. Its rank list also feeds Tranco | https://majestic.com/plans-pricing · https://www.smb-seo.com/tools/majestic/pricing |
| **DataForSEO Backlinks API** | None; pay as you go ($50 min top-up, balance never expires, $1 trial). **$100/mo commitment removed 1 Jul 2026** (prices +20% the same day) | **$0.024 per request + $0.000036 per row** (Live, ~2 s) | Task + rows. Bulk endpoints (`bulk_ranks`, `bulk_backlinks`, `bulk_spam_score`, `bulk_referring_domains`) take up to **1,000 targets per request** | DataForSEO Rank, spam score | **Best value for automation.** Claims 1.9T+ live backlinks and 8.6B crawled per day, history to 2019. 1,000-domain bulk rank costs about $0.06 | https://dataforseo.com/pricing/backlinks/backlinks · https://dataforseo.com/update/pricing-update-in-dataforseo-apis · https://dataforseo.com/backlinks-data-api |
| **DataForSEO SERP API** | Same account | Google Organic per SERP (10 results): Standard $0.0006, Priority $0.0012, Live $0.002. Bing/Yahoo/YouTube from $0.0006 | Per SERP page | — | For "is the article indexed / ranking for the client's name" and AI Overview capture | https://dataforseo.com/pricing/google-serp/google-organic-serp-api · https://dataforseo.com/apis/serp-api |
| **SE Ranking API** | Standalone Data API (no app subscription needed) or included credits on app plans | 14-day trial with 100k credits; Wallet PAYG $50 for 250k credits (never expire); add-on from $540/yr for 3M; Standalone from $2,148/yr for 12M (about $179/mo, annual only). Core $129 includes 25k credits/mo, Growth $279 includes 100k | Credits; failed calls are free | Domain/page authority | Mid-price alternative with backlinks, AI-search and MCP data. Its own pages give conflicting add-on prices | https://seranking.com/api-pricing.html · https://seranking.com/api/how-to-get-api/ · https://help.seranking.com/hc/en-us/articles/21487397355420-API-credit-costs |
| **Seobility** | — | **No usable backlink API.** The legacy Ranking Monitoring API (Agency plan, now €209.90/mo) has no backlink data, and the Dedicated SEO API is deprecated. New MCP (beta) | — | — | **Not viable** for this product. Listed only because it was asked about | https://www.seobility.net/en/seo-api · https://help.seobility.net/en/article/pricing-changes-2026 |
| **Bing Webmaster Tools API** | Verified site | Free | — | — | `GetLinkCounts` / `GetUrlLinks` return inbound links for *verified* client sites. Developers report empty results for some sites | https://gscmagic.com/blog/bing-webmaster-tools-api-data · https://learn.microsoft.com/en-us/answers/questions/5939109/bing-webmaster-tools-api-getlinkcounts-and-geturll |

### Google Search Console API (free; for clients who connect their GSC)
- **Free.** Search Analytics: 1,200 QPM per site and per user; 40k QPM and 30M QPD per project. Up to 25k rows per request; at most **50k rows per day per search type**; 16 months of history; about 2–3 days of lag. URL Inspection: **2,000 QPD and 600 QPM per site**. https://developers.google.com/webmaster-tools/limits · https://developers.google.com/webmaster-tools/pricing · https://developers.google.com/webmaster-tools/v1/how-tos/all-your-data
- **Gap:** the GSC **Links report is not in the API** (export from the UI only). https://www.gscmcpserver.com/blog/google-search-console-api-guide
- Use: prove the PR effect on branded impressions/clicks around each press hit date, and URL-inspect the client pages that coverage links to.

### Free/open authority signals (open-source equivalents)
| Source | What | Cost | URL |
|---|---|---|---|
| Common Crawl host/domain web graph | Harmonic centrality + PageRank for about 240M hosts, released quarterly (e.g. cc-main-2026-aug-sep-oct) | Free (S3 / data.commoncrawl.org) | https://commoncrawl.org/web-graphs · https://commoncrawl.org/blog/host--and-domain-level-web-graphs-august-september-and-october-2026 |
| Open PageRank (now run by Keywords Everywhere) | 0–10 score built from the CC graph, 100 domains per call, monthly history since 2018 | Free 30k domains/mo | https://keywordseverywhere.com/openpagerank |
| Tranco | Top-1M popularity list (CrUX, Cloudflare, Umbrella, Majestic, Farsight), daily, plus API | Free | https://tranco-list.eu/ |

**Recommendation:** show "DR" from Ahrefs only when a customer connects their own Ahrefs (through Connect) or on a premium tier. Default to our own "Outlet Authority" score blended from DataForSEO Rank, Open PageRank, CC harmonic centrality and Tranco. Label it honestly. Don't call it DR.

---

## 2. Mention / brand monitoring

| Tool | Entry price | API access | Coverage / notes | Source |
|---|---|---|---|---|
| **Google Alerts RSS** | Free | No API; set an alert's "Deliver to" to **RSS feed** (Atom at `google.com/alerts/feeds/<id>/<id>`). Alerts must be created by hand in a signed-in UI. Links are `google.com/url?` wrappers | Google's index only, "as-it-happens". Unofficial, so it can break | https://hushread.com/blog/google-alerts-rss-feed · https://cloro.dev/blog/google-alerts-api/ · https://feedmarkdown.com/blog/google-alerts-to-slack |
| **Brand24** | Individual $199/mo annual ($249 monthly); Team $299; Pro $399; Business $599; Enterprise from $1,499 | API is a paid add-on (pricing page tooltip says $149/mo; API page says Business); included on Enterprise. `X-Api-Key`, 31-day ranges, 500 rows/page | Social + web + news; AI-answer tracking as an add-on | https://brand24.com/prices · https://brand24.com/social-listening-api · https://api-data.brand24.com/api-data-docs/documentation |
| **Mention** (Agorapulse) | Company plan, $599/mo shown in 2025; the page now shows no price | API is a paid add-on. **No longer sold standalone since 1 Jul 2026** (folded into Agorapulse Listening) | Avoid for a new build | https://mention.com/pricing · https://updately.ai/blog/mention-pricing-2026 |
| **Talkwalker** (Lumen) | Quote only (Core/Analyze/Business) | Search/Stream/Histogram APIs on credits: 1 credit per result + ≥10 per Search call | Enterprise; includes "LLM Insights". Free **Talkwalker Alerts** product exists | https://www.talkwalker.com/pricing · https://developer.talkwalker.com/docs/getting-started/credits-pricing |
| **Awario** | Starter €29/mo annual (€49 monthly), Pro €89, Enterprise €249 (€399 monthly). Prices are in EUR per eyeout | **API only on Enterprise** | 30k–1M mentions/mo; own crawler; Boolean search | https://awario.com/pricing · https://awario.com/help/your-account/plans-and-quotas/ · https://eyeout.com/blog/awario-pricing |
| **BrandMentions** | Starter $79/mo annual ($99 quarterly); Pro $249/$299; Expert $399/$499; Enterprise from $1,299 | REST API **Enterprise only** | Has an explicit linked/unlinked-mention filter, which is useful for "unlinked mention → ask for a link" | https://brandmentions.com/pricing.php · https://eseospace.com/blog/best-brand-monitoring-tools-digital-pr-2026/ |
| **DataForSEO Content Analysis API** | PAYG | $0.024 per task + $0.000036 per row; up to 1,000 citations per Search call; sentiment in 70+ languages | Pre-built citation corpus (news, blogs, forums, ecommerce). Cheapest programmable brand-mention search | https://dataforseo.com/pricing/content-analysis-api/content-analysis · https://docs.dataforseo.com/v3/content_analysis-overview |

### News APIs (programmatic, for mention + live-article detection)

| API | Free tier | Paid entry | Full text? | Freshness / archive | Source |
|---|---|---|---|---|---|
| **GDELT DOC 2.0** | Free, no key; about 1 request per 5 s; `artlist` returns up to 250 per call | — | No (URL, title, domain, seendate, tone) | Updates every 15 min; rolling **3-month** window; 65 languages | https://dev.to/dedicated_crest/a-free-google-alerts-alternative-monitoring-global-news-with-the-gdelt-doc-api-51fh · https://gdeltcloud.com/gdelt-api · https://blog.gdeltproject.org/gdelt-doc-2-0-api-debuts |
| **Webz.io News API** | $5 free credit every month; separate News API Lite (1,000 calls/mo, non-commercial) | Pay as you go: Search $0.001 per call + $0.0005 per post | **Yes** + entities, sentiment, syndication cluster ID | Real-time; archive from 2008 | https://webz.io/pricing · https://perigon.io/blog/webz-io-alternatives · https://docs.webz.io/docs/webz/news-api |
| **NewsAPI.ai (Event Registry)** | 2,000 tokens one-time | 5K plan $90/mo; extra token $0.015 | Yes, + event clustering, dedup | Real-time; archive since 2014 (5 tokens per searched year). Terms explicitly allow AI processing | https://newsapi.ai/plans · https://newsapi.ai/documentation · https://forage.ai/blog/best-news-api/ |
| **NewsCatcher** | **10,000 free credits every 30 days** | Pay as you go: 1,000 credits = $1; search 1/5/10 credits (low/medium/high effort) | Yes (where public) + NLP | 140k+ sources | https://www.newscatcherapi.com/docs/get-started/credits-and-pricing · https://www.newscatcherapi.com/ |
| **NewsAPI.org** | Dev only: 100 req/day, 24 h delay, **production banned** | Business $449/mo (250k req), Advanced $1,749 | **No** (content cut to 200 chars) | 5 yrs on paid | https://newsapi.org/pricing · https://newsapi.org/terms |
| **Common Crawl CC-NEWS** | Free | — | Full WARC | Daily WARC drops since 2016; no official index (community `ccrawl` builds one) | https://data.commoncrawl.org/crawl-data/CC-NEWS/index.html · https://tamnd.github.io/ccrawl-cli/reference/news-index/ |

Dead ends to note: **Bing News Search API retired 11 Aug 2025**; **Google Custom Search JSON API is closed to new customers and shuts down 1 Jan 2027**. https://marketintelligencetools.com/reports/news-api-pricing · https://developers.google.com/custom-search/v1/overview

**Recommendation:** skip the SaaS listening suites for the core product. Their APIs sit behind $599–$1,499/mo tiers and resale terms are unclear. Use GDELT + Google Alerts RSS (free) + Webz.io or NewsCatcher (PAYG with free monthly allowance) + DataForSEO Content Analysis. Add NewsAPI.ai if we need deduped event clusters and clear AI-use terms.

---

## 3. Detecting when an article with a client quote goes live

Hardest part of PRBot's promise. Layered pipeline, cheapest and most precise first:

| Layer | Method | Latency | Cost | Precision | Tools |
|---|---|---|---|---|---|
| 0. Source platform | Poll the submission status on HARO/Featured/Qwoted (journalist "selected" / published-link field where it exists) | Hours | Free | High when present | Our own platform accounts |
| 1. **Targeted outlet watch** | After a pitch is accepted we know the outlet and topic. Poll that outlet's RSS / Google News sitemap / section pages every 30–60 min for 4–8 weeks; fetch candidates; extract text; **fuzzy-match the submitted quote** (token-set ratio) plus client name | 30–60 min | ≈Free (our crawler) | **Very high** | `trafilatura` (best F-score in its 2026 benchmark), `newspaper4k`, `news-please`; fuzzy match with rapidfuzz/difflib |
| 2. News APIs, full-text query | `"Client Name" AND "distinctive 6–8 word quote fragment"` | 15 min (GDELT) to near real-time (Webz/NewsCatcher) | Free–$0.002 per query | High with the quote phrase | GDELT DOC, Webz.io, NewsCatcher, NewsAPI.ai |
| 3. Google Alerts RSS per client | Alert on `"Client Name"` (+ `"Company"`) | Hours | Free | Medium (noise) | Google Alerts |
| 4. Backlink "new" diffs | Daily DataForSEO `backlinks` / `referring_domains` filtered on `first_seen` for the client domain; plus GSC/Bing WMT where verified | 1–7 days (crawler lag) | ≈$0.03 per client per day | High for linked hits; misses unlinked quotes | DataForSEO, Ahrefs, Bing WMT |
| 5. SERP check | `site:outlet.com "Client Name"` via SERP API to confirm indexing | Days | $0.0006 per SERP | Medium | DataForSEO SERP |
| 6. Backfill / audit | CC-NEWS daily WARCs filtered by outlet host | 1–2 days | Free compute + S3 egress | High | `news-please` commoncrawl extractor, `cdx_toolkit` |

**Live-link verification (once a URL is found)**: fetch (Playwright for JS-heavy sites) and check: HTTP 200; meta robots / `X-Robots-Tag` noindex; canonical; `<a href>` to client domain; `rel` contains `nofollow` / `sponsored` / `ugc`; link inside the main content vs. boilerplate; quote present. Re-check weekly for 90 days (links get stripped or nofollowed later). The Oxylabs `backlink-monitoring` script shows the basic pattern. Lychee / LinkChecker handle bulk broken-link sweeps.
- https://github.com/adbar/trafilatura · https://trafilatura.readthedocs.io/en/stable/evaluation.html · https://github.com/AndyTheFactory/newspaper4k · https://github.com/fhamborg/news-please · https://github.com/lycheeverse/lychee · https://github.com/linkchecker/linkchecker · https://github.com/oxylabs/backlink-monitoring · https://github.com/commoncrawl/cdx_toolkit · https://index.commoncrawl.org/
- Common Crawl's main CDX index is monthly and heavily rate-limited, so it is **not** a live-detection source. https://commoncrawl.org/faq

---

## 4. AI search visibility (GEO) tracking — SaaS

| Tool | Entry price (2026) | Prompts / volume | Engines | API? | Notes | Source |
|---|---|---|---|---|---|---|
| **Profound** | **Enterprise only (custom)**. Starter/Growth ($399/$499) retired Sep 2026 | Custom | Up to 10 (ChatGPT, Perplexity, AI Mode, Gemini, DeepSeek, Claude, AIO, Exa, Muse Spark, Qwen) | Yes (Enterprise) | Premium; Agent Analytics via CDN integrations | https://www.tryprofound.com/pricing |
| **Peec AI** | Starter $95/mo (50 prompts, 3 models, daily = 4,500 answers); Pro $245 (150); Advanced $495 (350); Enterprise custom. −15% annual | $1.41–1.90 per prompt per month | ChatGPT, Perplexity, AIO, AI Mode, Gemini, Naver, ERNIE, Bing AI Mode; up to 26 on Enterprise | **API from Pro**; MCP on all | Extra model $30–140/mo | https://peec.ai/pricing |
| **Otterly.AI** | Lite €29 (16 prompts); Standard €189 (120); Premium €489 (403); Enterprise from 1,000 prompts | Credits = prompt × engine × check; Claude costs 3 credits | 4 of 7 engines on base plans (ChatGPT, AIO, Perplexity, Copilot, AI Mode, Gemini, Claude) | API + MCP from Standard (2k req/mo) | Cheapest entry. Prices now in EUR | https://otterly.ai/pricing |
| **Scrunch** | Core $250/mo (15,000 responses/mo, 1 brand, 5 seats) | — | 8 (ChatGPT, Perplexity, Gemini, AIO, AI Mode, Copilot, Grok, Meta AI); Claude add-on on Enterprise | **API Enterprise only**; MCP on Core | Also "Agent Pages" (AI-optimised page serving) | https://scrunch.com/pricing |
| **AthenaHQ** | Essential free (300 credits); Starter $295/mo (3,600 credits = 3,600 responses, 11 models); Enterprise custom | 1 credit = 1 AI response | 11 incl. Claude, Grok, DeepSeek, Meta AI, Mistral | API = paid add-on on Starter | Unlimited prompts within credits | https://www.athenahq.ai/pricing |
| **Ahrefs Brand Radar** | Custom prompts $50 (2,500 checks), $100 (7,000), $250 (25,000); AI index $199 per platform or $699 for all; Lite+ includes 150–600 checks | 1 check = prompt × LLM × location; Claude = 8 checks | 7 | Via Ahrefs API | 572M+ prompt index for share-of-voice research | https://ahrefs.com/brand-radar · https://help.ahrefs.com/en/articles/13192745-how-to-set-up-custom-prompts-to-track-brand-visibility-in-ai-assistants |
| **Semrush AI Visibility Toolkit** | $99/mo (25 prompts) | — | — | — | Only if already on Semrush | https://eseospace.com/blog/best-ai-visibility-tools-2026/ |
| **SE Visible (SE Ranking)** | From $71/mo annual (75 prompts) | — | 5 (no Perplexity) | SE Ranking API | Budget agency option | https://seranking.com/subscription.html |
| **Bing Webmaster Tools — AI Performance** | Free | Sampled citations | Copilot, Bing AI summaries, select partners | **No API** (as of Oct 2026) | **Only first-party citation data**: total citations, cited pages, grounding queries, citation share (Jun 2026), topics (Oct 2026). Excludes ChatGPT | https://www.bing.com/webmasters/help/ai-performance-9f8e7d6c · https://blogs.bing.com/search/2026/6/New-AI-Visibility-Insights-in-Bing-Webmaster-Tools-Intents-Topics-Citation-Share-Compare/ · https://geosearchconsole.co/bing-ai-performance-report |

## 5. AI visibility — building blocks for our own tracker (what PRBot does through OpenRouter)

| Building block | Price | What you get | Source |
|---|---|---|---|
| **DataForSEO LLM Scraper** (ChatGPT, Gemini *as users see them*) | Standard **$0.0012** per results page (≤45 min), Priority $0.0024, Live $0.004 | Scraped UI answer + cited sources, tables | https://dataforseo.com/chatgpt-scraper-api · https://dataforseo.com/pricing/ai-optimization/llm-scraper |
| DataForSEO LLM Responses (API-model answers: ChatGPT, Claude, Gemini, Perplexity) | Standard $0.0002 + $0.01 advance; Live $0.0006 + the LLM's own charge | Structured API responses | https://dataforseo.com/pricing/ai-optimization/llm-responses |
| DataForSEO LLM Mentions (280M+ prompt database) | $0.1 per request + $0.001 per row (Lite versions from $1.1 per 1k rows) | Third-party mention index, like Ahrefs Brand Radar's index | https://dataforseo.com/apis/ai-optimization-api · https://dataforseo.com/chatgpt-scraper-api |
| **OpenRouter web search** (any model) | Exa: $0.007 per request (instant/fast/auto, ≤10 results), deep $0.012, deep-reasoning $0.015; Parallel $0.001–0.005; Perplexity $0.005; Firecrawl $0.005 + $0.0125 per result; native engines passed through. Plus tokens | `url_citation` annotations | https://openrouter.ai/docs/guides/features/server-tools/web-search · https://openrouter.ai/docs/guides/features/plugins/web-search |
| **Perplexity APIs** | Search API $5 per 1k ($1 Fast); Agent API: tokens + web_search $2.50 per 1k ($1 fast); `perplexity/sonar` $0.25 in / $2.50 out per 1M tokens. **Sonar Chat Completions ended 27 Sep 2026** | `search_results` items with url/title/date | https://docs.perplexity.ai/docs/getting-started/pricing · https://www.ai-visibility-api.com/blog/engines/perplexity-sonar-api-citations-and-the-agent-api |
| OpenAI web_search tool (Responses API) | $10 per 1k calls + search content tokens. One measured answer ≈ $0.058 | Inline citations + sources | https://developers.openai.com/api/docs/pricing · https://querying.ai/en/blog/openai-api-web-search-cost |
| Gemini Grounding with Google Search (Gemini 3+) | 5,000 free/mo, then $14 per 1k search queries (cap 1,500/day per project on the Gemini API) | groundingMetadata | https://ai.google.dev/gemini-api/docs/generate-content/google-search · https://aistudio.google.com/docs/pricing |
| Anthropic web search | $10 per 1k searches + tokens | Citations | https://www.browserfoundry.cloud/blog/llm-web-search-api-pricing |

**Method caveat:** API answers with a search tool are **not** the consumer ChatGPT/Gemini UI answer. For what users see, use UI-scraped data (DataForSEO LLM Scraper, or browser automation as OneGlanse does). Answers are also noisy: the same question asked twice on the same day overlapped on cited domains only **41% (ChatGPT) to 94% (Perplexity)** (Muck Rack, Oct 2026). Otterly's stability study says 50–100 prompts per topic are needed before trends can be read. So sample repeatedly and report ranges. https://www.robphillimore.com/post/what-is-ai-reading-now-analysing-muck-rack-october-2026-findings · https://otterly.ai/pricing

### Open-source GEO trackers (fork or reference)
| Repo | License | Approach | Source |
|---|---|---|---|
| **Elmo** (elmohq/elmo) | MIT | Dashboard + REST + MCP; pluggable scrapers (DataForSEO, Bright Data, Oxylabs…) or model APIs; judge-model mention matching. Most active (≈580 stars) | https://github.com/elmohq/elmo · https://elmohq.com/ |
| Limelit Open | Apache-2.0 | Single Go binary + SQLite, BYO keys, MCP-first (pre-release) | https://github.com/limelit-co/open |
| GEO/AEO Tracker | MIT | Bright Data scraper + OpenRouter/Gemini; 0–100 score; CLI/MCP | https://github.com/danishashko/geo-aeo-tracker |
| OneGlanse | MIT | Drives real product UIs via browser automation | https://github.com/aryamantodkar/oneglanse |
| Gego | GPL-3.0 | Multi-LLM scheduler; citation extraction from web-search results | https://github.com/AI2HU/gego |
| AWS sample (Bedrock) | Apache/MIT-style sample | Serverless citation analysis | https://github.com/aws-samples/sample-llm-search-citation-analysis-with-amazon-bedrock |
| Landscape list | — | Ranked list of open GEO tools | https://github.com/sasateguh/awesome-ai-search-visibility · https://ai-search-tools.com/guides/best-open-source-geo-tools-and-diy-scripts-to-track-ai-mentions-in-2026 |

---

## 6. Feature we should build that PRBot doesn't advertise: **press-hit → AI-citation attribution**
1. When an article goes live (§3), register its URL plus the client's target prompts.
2. Run those prompts weekly across engines (§5) and record whether the **press URL itself**, or the outlet domain, is cited, and whether the client is *named*.
3. Report per placement: "This Forbes piece is cited in 3 of 25 ChatGPT answers for 'best X for Y'." Pull Bing AI Performance and GSC branded impressions for the client's verified sites as first-party corroboration.
4. Combine with outlet citation frequency (which domains each engine actually cites for the client's category) to **rank which journalist queries to answer**. Peec, Otterly and Scrunch already sell "citation gap" lists; we can tie them straight to pitch opportunities.

---

## 7. Measured effect of earned media on LLM citations (evidence base)

| Study | Sample | Finding | Caveat | Source |
|---|---|---|---|---|
| Muck Rack, *What Is AI Reading?* (Oct 2026, 4th ed.) | 40M+ AI responses, 207M citations in 2026 + 1,020-prompt Sept panel (ChatGPT, Claude, Gemini, Perplexity) | **≈84% of citations from earned/third-party sources** (82–89% across all four editions); ≈99% non-paid; **paid/advertorial 0.3%**; journalism fell 27% → **22%** (driven by ChatGPT); owned rose 13.7% → 15.2%. Only 212 domains cited by all four engines. Claude/Gemini/Perplexity cite smaller outlets than ChatGPT | "Earned" is defined broadly (includes gov/NGO, Wikipedia, academic, third-party corporate). Muck Rack sells PR software | https://muckrack.com/blog/what-is-ai-reading-october-2026 · https://media.muckrack.com/documents/What_Is_AI_Reading__Oct_2026.pdf · https://www.globenewswire.com/news-release/2026/10/28/3390134/0/en/generative-pulse-earned-media-still-drives-more-than-84-of-ai-citations.html |
| Muck Rack (May 2026) | 25M+ links, 17 industries | Earned 84%, journalism 27%; ChatGPT cites in 96% of responses (≈5 each); Claude 55% (≈13); Gemini 82% (≈8). Trend questions pull journalism at more than 2× the rate of how-to questions | Same | https://media.muckrack.com/documents/What_Is_AI_Reading__May_2026.pdf |
| Chen, Wang, Chen, Koudas (Univ. of Toronto), arXiv 2509.08919 | Controlled cross-engine vs Google experiments | AI search shows "systematic and overwhelming bias towards **Earned** media" vs brand-owned and social. Google is more balanced (e.g. auto/USA Google 45% earned vs AI much higher). Claude and ChatGPT lean most heavily on earned sources | Observational; preprint; category scheme is subjective | https://arxiv.org/abs/2509.08919 · https://arxiv.org/html/2509.08919v1 |
| arXiv 2601.16858 (counterpoint) | Web vs GenAI comparison | Earned dominates consideration queries (59–86%), **but for transactional intent brand citations rise to 52–68%** | Preprint | https://arxiv.org/html/2601.16858v1 |
| Ahrefs, 75k brands (May & Dec 2025) | DR>40 brands; Spearman | **Branded web mentions 0.664** (AIO) / 0.66–0.71 across ChatGPT, AI Mode, AIO vs **backlinks ≈0.218** and DR 0.266–0.326; YouTube mentions ≈0.737 (highest); top-quartile brands get up to 10× more AIO mentions | Correlation, not causation; Ahrefs' own Brand Radar data; excludes small sites | https://ahrefs.com/blog/ai-overview-brand-correlation · https://ahrefs.com/blog/ai-brand-visibility-correlations |
| Stacker × Scrunch (Dec 2025 pilot; Mar 2026) | 8 stories / 944 prompt-platform combos; then 87 stories, 30 brands, 8 platforms, 2,600+ prompts | Syndication across publisher network: 325% lift (pilot, 7.6% → ~34% of answers cited); **239% median lift** (p<0.006) in the larger study; 64% of citations went to publisher copies, not brand domain | **Vendor sells the distribution it measured**; post-distribution snapshot | https://stacker.com/blog/latest-research-on-expanding-brand-visibility-across-llms · https://www.globenewswire.com/news-release/2026/03/16/3256365/0/en/new-stacker-research-earned-media-distribution-triples-ai-search-visibility-delivers-239-median-lift-in-brand-citations.html · https://stacker.com/blog/how-earned-media-distribution-expands-ai-visibility-first-look-at-citation-lift |
| Otterly, AI news licensing (Aug 2026) | 20M+ URLs, 7 platforms | Publishers with an OpenAI deal get **+48%** citations per page on ChatGPT; no premium on Perplexity/AIO/Gemini | One-month descriptive snapshot | https://otterly.ai/blog/ai-news-licensing-deals |
| Profound (Jul 2026) | Its citation panel | Earned media is ~30% median of ChatGPT citations vs 17% for AI Overviews; Google surfaces cite social ~1.3× ChatGPT | Vendor | https://www.tryprofound.com/blog/where-do-ai-citations-come-from |
| Notified (Q4 2026) | Its press-release cohort | Claims 99%+ of GlobeNewswire releases get cited by AI; +46% citations per release | **Vendor-funded; treat with caution** | https://insight.notified.com/hubfs/NF%20PDFs/eBooks-Reports/Written%20For%20People%20%26%20Read%20By%20Machines%20-%20Notified%20Report%20Q4%202026.pdf |
| Bing AI Performance case (futurecraft) | One site, 90 days | 3,536 Copilot citations vs 25 Bing clicks. Citations ≠ traffic | n=1 | https://futurecraft.pro/blog/geo-copilot-case |

**How to use this in sales copy:** the defensible claim is that AI answers draw most of their citations from third-party and earned sources (≈84%; paid ≈0.3%), and that brand mentions track AI visibility much more closely than raw backlinks. No independent controlled study yet shows that *one* HARO-style quote causes a measurable lift. That gap is why §6 (per-placement attribution) is a differentiator: we would produce the evidence for each customer. The B2B consideration-stage and transactional-intent counterpoints mean we should also track owned-page citations.

---

## 8. Cheapest viable stack — worked estimate (100 active clients)

Assumptions: 100 clients; about 10 placements/client/quarter; 25 tracked prompts/client; 3 engines; weekly checks.

| Component | Choice | Monthly est. |
|---|---|---|
| New-backlink diff per client domain | DataForSEO backlinks, 1 call/day/client, ~100 rows: 100 × 30 × ($0.024 + 100×$0.000036) | ≈ **$83** |
| Outlet authority for every inbound journalist query (say 3,000 unique domains/mo) | DataForSEO `bulk_ranks` (3 calls × ~$0.06) + Open PageRank (free) | ≈ **$1** |
| Mention / live detection | GDELT (free) + Google Alerts RSS (free) + Webz.io ($5 free credit, then ~$0.006 per 10-result search) + NewsCatcher (10k free credits) + own outlet-RSS watcher | ≈ **$0–40** |
| Brand-mention search backfill | DataForSEO Content Analysis, 1/client/week: 430 × ~$0.06 | ≈ **$26** |
| AI visibility (ChatGPT + Gemini, UI-true) | DataForSEO LLM Scraper Standard: 100 × 25 × 2 engines × 4.3 wk × $0.0012 | ≈ **$26** |
| AI visibility (Perplexity/Claude/others via API) | OpenRouter + Exa ($0.007) + cheap model (~$0.003): 100 × 25 × 4.3 × $0.01 | ≈ **$108** per extra engine |
| First-party data | GSC API + Bing WMT (free; requires client verification) | $0 |
| Crawling/link verification | Own workers (Playwright + trafilatura), small VPS/serverless | ≈ **$20–60** |
| **Total** | | **≈ $150–450/mo** (versus Peec Pro at $245/mo for **one** brand with 150 prompts) |

Upgrade path: add an Ahrefs Lite seat ($129/mo, 200k units) to show genuine DR for top outlets (≈4k lookups/mo), or let customers bring their own Ahrefs through Connect. Add NewsAPI.ai ($90/mo) for deduped event clusters.

## Open questions / gaps
- **Unverified on vendor pages:** Moz Advanced $2,000 / 4M rows and Enterprise ≥$10k come from third-party write-ups. Ahrefs Enterprise "$1,499/mo" comes from one third party. Brand24's API add-on price conflicts ($99 vs $149). Semrush unit pack prices come from the KB, not checkout.
- **Bing AI Performance has no API.** Collecting it means a browser session in each client's BWT account (CSV export) until Microsoft ships one.
- Resale/redistribution rights for news-API content (Webz, NewsCatcher, NewsAPI.ai) in a customer-facing product need a check of each vendor's terms before launch. NewsAPI.ai's terms explicitly permit AI processing; the others were not reviewed here.
- HARO/Featured/Qwoted "published" signals were not researched here (covered elsewhere in the project).

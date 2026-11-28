# 06 · Open-source & hidden-gem layer for a better PRBot

Compiled 2026-11-19. GitHub stars / last push / licence pulled live from the GitHub REST API (api.github.com/repos/…) and ungh.cc the same day; raw rows in `meta.tsv` in this folder. "NOASSERTION" = GitHub couldn't classify the licence; I note the real one where known. Non-GitHub items (n8n templates, Apify actors, HF datasets, MCP endpoints) show usage figures where the page gave them.

**Main takeaway:** nobody has open-sourced a full PRBot (ingest → match → draft → grade → submit → track backlinks). The pieces are all out there, though, and 2026 brought three new things: (1) agent **skill packs** for PR (newsjack, Earned-Media-Skills, Bomx Qwoted skill), (2) **hosted MCP endpoints** from the request platforms themselves (Featured MCP, Medialyst `list_journalist_requests`), and (3) a pile of MIT/Apache **AI-visibility trackers** (elmo, limelit, oneglanse, geo-aeo-tracker). If we stitch these together, ~70% of PRBot is off the shelf, and what we'd build on top is the profile-matching + grading + submission orchestration.

---

## A. PR / journalist-query agents (closest to PRBot's core)

| # | Project | URL | Stars · last push (2026) | Licence | What it gives us |
|---|---|---|---|---|---|
| A1 | **newsjack.sh** (elvisun) | https://github.com/elvisun/newsjack | 1,701 · 2026-11-16 | MIT | Most complete OSS "PR team" for Claude Code/Codex: monitor-setup profile (beats, competitors, proof assets, spokespeople), newsjack detector, news-search, story-origin-check, angle-generator, fact-check, fit-scored journalist lists, pitch drafts. Built on Medialyst MCP. Human sends. **Best template for our skill architecture + client profile schema.** |
| A2 | **Bomx/qwoted-seo-backlinks-skill** (Distribb) | https://github.com/Bomx/qwoted-seo-backlinks-skill | 158 · 2026-05-02 | none stated (treat as all-rights-reserved) | Claude Code skill that drives Qwoted end-to-end: sets up expert profile, finds requests, and (the clever bit) **generates a sourced statistics page as a linkable asset** (40–80 stats, Chart.js, schema.org) and then pitches with that link. Steal the "linkable asset + pitch" idea. Licence is unclear, so read it, don't copy it. |
| A3 | **infinite-press-agent** (Infinite Labs) | https://github.com/Infinite-Labs-AI/infinite-press-agent · npm `infinite-press-agent` | 3 · 2026-08-30 | MIT | Local Qwoted scanner + **auto-submitter** using a dedicated Chrome profile + local `codex` CLI. Deterministic exclusions, dry-run mode, `--max-submit 1` credit guard, 2h + jitter loop. **Working reference for browser-driven submission with credit/rate guards.** Hidden gem. |
| A4 | **701am/Earned-Media-Skills** | https://github.com/701am/Earned-Media-Skills | 2 · 2026-05-27 | MIT | 28 markdown Agent Skills: angle library, journalist research, pitch-writer, follow-ups, newsjacking, placement measurement, client reports, agency portfolio manager, plus a **"humanizer" pass on every outreach output**. Lots of prompt IP, free to use. |
| A5 | **moniquemacg123/media-pitch-agent** | https://github.com/moniquemacg123/media-pitch-agent | 1 · 2026-10-02 | none stated | Small, clean Claude engine: parse HARO digest → score 1–10 → draft 150–250-word pitch for ≥7 → daily summary. One `profiles/<client>.md` per client + shared `base.md`. Minimal multi-tenant pattern. |
| A6 | **kdci-journalist-query-responder** | https://github.com/james-kdci/kdci-journalist-query-responder | 0 · 2026-07-30 | MIT | "Brain"-grounded drafting: position bank + SME persona + writing samples; pipeline = relevance gate → decompose → retrieve → **gap-check (refuse to invent)** → draft → human gate → feedback capture. Useful anti-hallucination design for "expert quote" pitches. |
| A7 | mentari92/haro-pitch-generator; AlphaRex-pixel/Autonomous-Outreach-Agent; ferinsh/journalist-outreach-copilot | github.com/mentari92/haro-pitch-generator etc. | 0–1 | none | Toy builds (hackathon / OpenAI Agents SDK). Skip; listed so we know they exist. |

## B. Journalist-request feeds, parsers & templates (ingestion layer)

| # | Item | URL | Activity | Licence / price | What it gives us |
|---|---|---|---|---|---|
| B1 | **Featured MCP server** (owner of HARO + Connectively) | https://featured.com/mcp · endpoint `mcp.featured.com/api/mcp` | GA July 2026 | Proprietary, included in Featured plans, OAuth 2.1 | Official programmatic search of opportunities (HARO editions, Connectively, Substack, X, LinkedIn) + launch workflows. **Legit ingestion that avoids scraping Featured.** Not OSS. |
| B2 | **Medialyst MCP `list_journalist_requests`** | https://medialyst.ai/docs/developers/journalist-requests | 2026 | Proprietary; "zero credits", read-only | Checkpointed feed of creates/updates/withdrawals across "six platforms". Cheap/free second request source; what newsjack runs on. |
| B3 | **Apify "Journalist Request Finder"** (fayoussef) + clones (scrapemint, adhistory, mambo_melon, rowfeed, monriah-studio) | https://apify.com/fayoussef/journalist-request-finder | 362 users / 214 monthly | Pay-per-event from $1.80/1k | SourceBottle (12 sections) + Bluesky/Mastodon `#journorequest/#prrequest/#mediarequest`. Shows the **public non-HARO sources** we can scrape ourselves for free. |
| B4 | **Bluesky Jetstream** | https://github.com/bluesky-social/jetstream | 49 · 2026-10-29 | MIT (atproto) | Free firehose of the whole Bluesky network as JSON → filter `#journorequest` ourselves in real time. Mastodon has an open hashtag-timeline API (journa.host). **Free, real-time, ToS-clean feed: a hidden gem.** |
| B5 | **n8n template 20338** "Score journalist requests and draft press pitches" | https://n8n.io/workflows/20338-score-journalist-requests-and-draft-press-pitches-with-apify-openai-google-sheets-and-telegram | updated Nov 2026 | Free template | Daily cron → Apify feed → dedupe vs. past runs → OpenAI scoring vs. expertise (minScore 55) → Sheets log → Telegram draft. Ready-made blueprint for the match+draft loop. |
| B6 | Majdizamiti/N8N-JournalWriteBot | https://github.com/Majdizamiti/N8N-JournalWriteBot | 1 · 2025-09 | none | n8n bot that writes sourced stats for local data queries. Minor. |
| B7 | **Parsio / Parseur HARO templates** | https://help.parsio.io/predefined-templates/parsing-haro-emails · https://parseur.com/use-case/extract-emails-from-HARO | long-standing | SaaS | Predefined HARO-digest → table parsers (topic, outlet, deadline, email). Copy their field schema for our own LLM/regex parser. |
| B8 | Zapier shared zaps "HARO Email Scan" / "HARO Email Parsing"; Relay.app "HARO Scanner"; Contra Make.com multi-agent router | https://zapier.com/shared/haro-email-parsing/0342c5a7e3d0462f99f9a7936115e6c8d8ab2cbe · https://www.relay.app/templates/haro-scanner · https://contra.com/p/lrlW7L23-haro-multi-agent-response-system | 22 users (Zapier) | SaaS templates | Proof that the common DIY pattern is Gmail label → parse → LLM → draft-to-self. The Make.com one routes by query type to per-category agents, which is a good idea for pitch quality. |
| B9 | Visibility Stack "6-stage journalist query" playbook | https://www.visibilitystack.ai/academy/geo/automate-journalist-queries | 2026-05 | Free article | Concrete 60-point fit rubric, two Claude passes (voice + polish), Slack QA, MentionMatch auto-submit. Good rubric to borrow for our grader. |

## C. Journalist / media datasets & list builders

| # | Item | URL | Activity | Licence | What it gives us |
|---|---|---|---|---|---|
| C1 | **mcp-journalist-media-list-builder** (Mamba Labs) | https://github.com/mambalabsdev/mcp-journalist-media-list-builder | 0 · 2026-11-05 | MIT (client; actor on Apify is paid) | Topic → recent articles → byline extraction → one row per journalist with proof links; drops wire/desk bylines. **This is the right algorithm for building media lists from bylines.** |
| C2 | **Pressmatch** (paper) | https://arxiv.org/abs/2309.00944 | 2023 | arXiv | kNN over article embeddings → recommend journalists for a press release, plus IAB classifier. Method reference for "who covers this". |
| C3 | **press-releases-emnlp** (Spangher et al.) | https://github.com/alex2awesome/press-releases-emnlp | 7 · 2025-05 | see repo | Large dataset of press-release ↔ news-article hyperlinked pairs. Train or eval "will this pitch get picked up / what angle journalists take". |
| C4 | MediumAxis/media-professionals-directory-2019-2022 (HF) | https://huggingface.co/datasets/MediumAxis/media-professionals-directory-2019-2022 | 1–10k rows | Apache-2.0, gated | US/Ontario journalist contacts with beats + outreach permissions. Stale (≤2022) but free seed data. Check consent/GDPR before using. |
| C5 | GDELT / olm/gdelt-news-headlines (HF), dell-research-harvard/newswire | https://huggingface.co/datasets/olm/gdelt-news-headlines | — | open | Outlet/URL/title firehose for byline mining and newsjack detection. |
| C6 | newspaper3k / newspaper4k | https://github.com/codelucas/newspaper | 15,190 · 2026-10-26 | MIT | Article + author + publish-date extraction, the core of byline mining and "article live?" checks. (news-please, Apache-2.0, 2,492★, is now **archived**.) |
| C7 | ripkiiiii/prena (HF) | https://huggingface.co/datasets/ripkiiiii/prena | 748 pairs | see card | Indonesian PR instruction-tuning set. Mostly a pattern for a PR SFT dataset. |
| C8 | PRWire / pressrelease-fyi benchmark sets (HF) | https://huggingface.co/datasets/PRWire-online/prwire-news-pickup-benchmarks | — | see card | Vendor-made press-release pickup "benchmarks". Probably synthetic or marketing, so low trust. |

## D. Backlink monitoring & SEO crawlers

| # | Project | URL | Stars · last push | Licence | What it gives us |
|---|---|---|---|---|---|
| D1 | **SerpBear** | https://github.com/towfiqi/serpbear | 2,189 · 2026-10-30 | MIT | Self-hosted rank tracker (BYO SERP API), Search Console integration, email alerts. Add-on "ranking lift from PR links" reporting. |
| D2 | **LibreCrawl** | https://github.com/PhialsBasement/LibreCrawl | 1,123 · 2026-11-10 | MIT | Open-source Screaming Frog alternative. Crawl client sites + earned-coverage pages. |
| D3 | **SEOnaut** | https://github.com/StJudeWasHere/seonaut | 873 · 2026-10-08 | MIT | Self-hosted Go SEO audit crawler (broken links, rel attrs). |
| D4 | **cybokron-backlink-checker** | https://github.com/ercanatay/cybokron-backlink-checker | 9 · 2026-10-18 | MIT | Checks a known backlink list for presence, anchor, **dofollow/nofollow**, HTTP status. Exactly PRBot's "article live + dofollow" tracker. Tiny, easy to absorb. |
| D5 | backlink-checker-php (rvalitov) | https://github.com/rvalitov/backlink-checker-php | 61 · 2026-02-08 | GPL-3.0 | Same job in PHP. GPL, so use it as a reference only. |
| D6 | **Common Crawl cc-webgraph** | https://github.com/commoncrawl/cc-webgraph | 118 · 2026-10-21 | Apache-2.0 | Free host/domain-level link graph + harmonic centrality: **free "who links to client" discovery + our own DR-like authority score** instead of paying Ahrefs. Hidden gem. |
| D7 | changedetection.io | https://github.com/dgtlmoon/changedetection.io | 35,884 · 2026-11-16 | Apache-2.0 | Watches pages for changes. Use it to notice when a pitched article goes live or a link is removed. |
| D8 | IamRamgarhia/All-In-One-Free-SEO-Tool; searchmirror; OpenGSC | https://github.com/IamRamgarhia/All-In-One-Free-SEO-Tool · https://github.com/databluedev/searchmirror · https://github.com/fenjo26/OpenGSC | 130 / 110 / 61 | MIT / AGPL-3.0 / MIT | Extra self-hosted SEO suites; searchmirror adds AI visibility on its own SERP API. |

## E. AI-visibility (GEO/AEO) trackers & brand-mention monitors (PRBot's "AI Visibility" module)

| # | Project | URL | Stars · last push | Licence | What it gives us |
|---|---|---|---|---|---|
| E1 | **elmo** (elmohq) | https://github.com/elmohq/elmo | 684 · 2026-11-19 | MIT | Most active OSS AEO/GEO platform: prompt sets, tracks ChatGPT/Perplexity/Gemini/Claude mentions + citations. Fork it for our AI-visibility tab. |
| E2 | **limelit-co/open** | https://github.com/limelit-co/open | 450 · 2026-11-14 | Apache-2.0 | Self-hosted AI-visibility tracking. Apache licence makes it the safest one to embed in a commercial SaaS. |
| E3 | GetCito | https://github.com/ai-search-guru/getcito-worlds-first-open-source-aio-aeo-or-geo-tool | 431 · 2026-11-05 | MIT | AIO/AEO/GEO tool. |
| E4 | geo-aeo-tracker | https://github.com/danishashko/geo-aeo-tracker | 333 · 2026-11-11 | MIT | Lightweight tracker incl. Google AI Mode. |
| E5 | oneglanse | https://github.com/oneglanse/oneglanse | 264 · 2026-11-13 | MIT | Visibility + brand mention tracker incl. Google AI Overviews. |
| E6 | ansvisor | https://github.com/ansvisor/ansvisor | 243 · 2026-11-18 | MIT | "Agentic AI search execution": tracks visibility **and** lets agents act on gaps (content/PR). Closest to "visibility → pitch target" loop. |
| E7 | GEOInflow / GEORank (yaojingang) | https://github.com/yaojingang/GEOInflow | 859 / 540 · 2026-11 | MIT / Apache-2.0 | GEOInflow tracks **AI crawler hits on your own site** (GPTBot, ClaudeBot), a nice proof metric for clients. |
| E8 | ai-brand-monitor-mcp; llm-answer-watcher; aws-samples Bedrock citation analysis | https://github.com/khadinakbarlabs/ai-brand-monitor-mcp · https://github.com/nibzard/llm-answer-watcher · https://github.com/aws-samples/sample-llm-search-citation-analysis-with-amazon-bedrock | 24 / 10 / 23 | MIT / MIT / MIT-0 | Minimal reference implementations (MCP, CLI, AWS). |
| E9 | awesome-generative-engine-optimization | https://github.com/amplifying-ai/awesome-generative-engine-optimization | 541 · 2026-04 | none | Curated index of GEO research/tools. |

## F. Email outreach, deliverability & warmup (for direct-to-journalist pitching & #journorequest replies)

| # | Project | URL | Stars · last push | Licence | What it gives us |
|---|---|---|---|---|---|
| F1 | **Sellbird** (ex-Harvey) | https://github.com/ethanplusai/sellbird | 6,511 · 2026-11-18 | AGPL-3.0 | OSS outreach platform that runs on your Claude/ChatGPT plan: find leads → personalise → send → follow up. Good architecture reference. AGPL, so run it as a separate service or treat it as reference only. |
| F2 | **Warmbly** | https://github.com/warmbly/warmbly | 1,068 · 2026-11-18 | Apache-2.0 | OSS cold outreach + **email warmup network**. Apache makes it embeddable. |
| F3 | darkzwarmer | https://github.com/darkzOGx/darkzwarmer | 16 · 2026-06-07 | MIT | Self-hosted cross-domain warmup with 28-day ramp, human-delayed auto-replies. |
| F4 | **Postal** | https://github.com/postalserver/postal | 16,966 · 2026-11-18 | MIT | Self-hosted MTA (in/out), webhooks, bounce + open tracking. Swap out Resend, own the sending IPs. |
| F5 | listmonk | https://github.com/knadh/listmonk | 24,377 · 2026-11-15 | AGPL-3.0 | Newsletters/digests to clients (weekly "your coverage" report). |
| F6 | Mautic | https://github.com/mautic/mautic | 11,012 · 2026-11-18 | GPL-3.0 (API shows NOASSERTION) | Full marketing automation. Heavy, probably overkill. |
| F7 | PaulleDemon/Email-automation; OutreachStud-io/studio | https://github.com/PaulleDemon/Email-automation · https://github.com/OutreachStud-io/studio | 190 / 88 | NOASSERTION | Smaller cold-email tools, references only. |

## G. Browser agents & crawlers (submission + scraping layer)

| # | Project | URL | Stars · last push | Licence | What it gives us |
|---|---|---|---|---|---|
| G1 | **browser-use** | https://github.com/browser-use/browser-use | 121,451 · 2026-11-18 | MIT | Python LLM browser agent. Can fill Featured/Qwoted forms where no API exists. |
| G2 | **Stagehand** (Browserbase) | https://github.com/browserbase/stagehand | 26,094 · 2026-11-19 | MIT | TS SDK mixing deterministic Playwright with `act/extract/observe`. **Best fit for repeatable submit flows** (deterministic + cached actions = cheap and auditable). |
| G3 | Skyvern | https://github.com/Skyvern-AI/skyvern | 23,451 · 2026-11-19 | AGPL-3.0 | Vision-based workflows, 2FA/captcha handling. AGPL. |
| G4 | Playwright MCP | https://github.com/microsoft/playwright-mcp | 39,865 · 2026-11-18 | Apache-2.0 | Drive a browser from any MCP agent. |
| G5 | **Crawl4AI** | https://github.com/unclecode/crawl4ai | 87,538 · 2026-11-18 | Apache-2.0 | LLM-ready crawling/markdown extraction. Use it to ingest client sites into the profile "brain" and mine bylines. |
| G6 | Firecrawl (+ MCP server) | https://github.com/firecrawl/firecrawl · https://github.com/firecrawl/firecrawl-mcp-server | 203,234 / 7,853 · 2026-11-18/19 | AGPL-3.0 (server) / MIT (MCP) | Search/scrape/crawl API. The self-host core is AGPL, so use the hosted API or treat it as reference. |
| G7 | Scrapling | https://github.com/D4Vinci/Scrapling | 104,221 · 2026-11-17 | BSD-3-Clause | Adaptive anti-bot scraping. Permissive licence. |
| G8 | Crawlee | https://github.com/apify/crawlee | 26,499 · 2026-11-18 | Apache-2.0 | Node/Python crawler framework (queues, proxies, sessions). Good fit for SourceBottle/outlet scrapers. |
| G9 | Maxun | https://github.com/getmaxun/maxun | 18,510 · 2026-11-16 | AGPL-3.0 | No-code "site → API" robots + monitoring. |
| G10 | spider (Rust) | https://github.com/spider-rs/spider | 2,854 · 2026-11-17 | MIT | Very fast crawler for large backlink re-checks. |

## H. Agent frameworks, skills & MCP for PR/SEO

| # | Project | URL | Stars · last push | Licence | What it gives us |
|---|---|---|---|---|---|
| H1 | **coreyhaines31/marketingskills** | https://github.com/coreyhaines31/marketingskills | 61,175 · 2026-11-18 | MIT | Huge marketing skill pack (copywriting, SEO, CRO). Shows the skill format the market has adopted. |
| H2 | **open-seo-mcp-skills** (Ryze) | https://github.com/Ryze-AI-Adgent/open-seo-mcp-skills | 10,661 · 2026-10-27 | MIT | Free SEO MCP + GEO skills (keywords, rank, audits, backlinks). |
| H3 | iannuttall/seo; avansaber/seo-monster; search-console-mcp | https://github.com/iannuttall/seo · https://github.com/avansaber/seo-monster · https://github.com/saurabhsharma2u/search-console-mcp | 637 / 497 / 328 | Apache-2.0 / MIT / MIT | MCP access to the client's **own** GSC/GA4/Bing. Proves referral traffic + ranking lift from earned links (PRBot doesn't do this). |
| H4 | onvoyage-ai/gtm-engineer-skills | https://github.com/onvoyage-ai/gtm-engineer-skills | 1,368 · 2026-10-11 | MIT | AEO/GEO website-improvement skill. |
| H5 | dansugc/reverse-engineer-marketing | https://github.com/dansugc/reverse-engineer-marketing | 923 · 2026-10-18 | MIT | "Paste a link → whole marketing machine behind it" (ads, social, SEO). Competitive teardown of PRBot's own SEO/marketing. |
| H6 | LangGraph · CrewAI · n8n | https://github.com/langchain-ai/langgraph · https://github.com/crewAIInc/crewAI · https://github.com/n8n-io/n8n | 45,133 / 61,087 / 211,119 | MIT / MIT / Sustainable Use (fair-code) | Orchestration. LangGraph suits the stateful pipeline with human-interrupt (review queue). n8n's licence restricts reselling it as a hosted service. |
| H7 | modelcontextprotocol/servers | https://github.com/modelcontextprotocol/servers | 92,090 · 2026-11-18 | mixed (MIT/Apache per server) | Reference Gmail/fetch/filesystem MCPs. |
| H8 | Newsprint "Agent skills and MCP servers for PR" directory · PRNEWS.IO "18 PR tools with MCP" | https://www.newsprint.com/skills · https://prnews.io/blog/pr-tools-with-mcp.html | 2026-10 | articles | Graded directory of PR skills/MCPs (Medialyst newsjack skills, Press Ranger, Agility, Onclusive, Octolens). Our discovery index for new entrants. |

## I. Reverse-engineering tools

| # | Project | URL | Stars · last push | Licence | What it gives us |
|---|---|---|---|---|---|
| I1 | **morluto/rea** (`rea-agents`) | https://github.com/morluto/rea | API reports 468,382 · 2026-11-19 (this count looks inflated; check it) | MIT | One MCP for reverse-engineering web bundles/apps/binaries. Already used for `../prbot-analysis/REPORT.md` (Next.js + Supabase + OpenRouter stack). Re-run on Featured/Qwoted front-ends to map submit endpoints and form fields. |
| I2 | dansugc/reverse-engineer-marketing | (see H5) | | MIT | Marketing-side reverse engineering. |
| I3 | Playwright MCP / Stagehand `observe()` + HAR capture | (see G2/G4) | | | Record Qwoted/Featured submit flows as HAR to learn the request schemas. |

## J. Community signals (Reddit / BHW / IH / press) worth knowing

- **BlackHatWorld**: "JournoReach" (Feb–May 2026) sells AI auto-pitching within 30 min of a query for a flat fee, so PRBot-style competitors are being sold cheaply to SEO buyers. A Jul 2026 thread says standard HARO emails are flooded by "low-tier agencies using AI to spam". The edge is **speed + non-HARO sources + quality**. https://www.blackhatworld.com/seo/ai-powered-journalist-link-building-real-authority-sites-one-flat-fee-unlimited-pitches-earned-media-haro.1799442/page-2 · https://www.blackhatworld.com/seo/has-anyone-had-good-results-with-haro-recently.1834409/
- **Reddit r/localseo / r/SEO**: AI HARO automation works only after deep per-client tone/angle profiling. Journalists are tired of GPT-sounding pitches; people ask how to evade AI detectors on Featured. https://www.reddit.com/r/localseo/comments/1lr3nc8/experimented_with_ai_to_automate_haro_link
- **Press Gazette (Jul 2025)**: an agency's "Synapse" bot auto-answering HARO/Qwoted/ResponseSource drew journalist backlash. Platforms flag these bots (Qwoted bans AI-written pitches). This is reputational/ToS risk for autonomous sending. https://pressgazette.co.uk/news/pr-agency-sells-ai-tool-which-sends-out-automated-expert-comment-to-journalists/
- **IndieHackers / Product Hunt**: Journalist Hunt (100k–340k journalists, 40+ fields), JournoPig (£9.99/mo #journorequest feed), The Source Radar, Sourcee, Newshook. Cheap feeds and DBs show the data layer is commoditised. https://www.indiehackers.com/product/journalist-hunt · https://journopig.com/
- **Request sources besides HARO/Featured/Qwoted:** Source of Sources (free, Peter Shankman), Help a B2B Writer (Superpath, free), SourceBottle (free, AU/UK/US), MentionMatch, ResponseSource (UK), #journorequest on X/Bluesky/Mastodon, Substack/reader callouts. https://magentawaterwheel.com/haro-alternative · https://journorobo.com/blog/haro-alternatives

---

## Suggested OSS stack (permissive-first)

Ingest: Featured MCP + Medialyst MCP + Bluesky Jetstream/Mastodon hashtag + SOS/Help-a-B2B-Writer email parser (Parsio-style schema) + SourceBottle via Crawlee →
Profile brain: Crawl4AI over client site/LinkedIn + kdci-style position bank →
Match/grade: Visibility Stack 60-pt rubric + newsjack fit-check + Earned-Media humanizer →
Submit: Stagehand (deterministic, cached) with infinite-press-agent-style credit guards; Postal/Warmbly for direct email →
Track: newspaper4k + cybokron-style dofollow checker + changedetection.io + cc-webgraph authority + GSC MCP for traffic lift →
AI visibility: fork limelit (Apache) or elmo (MIT).
Avoid embedding AGPL (Firecrawl server, Skyvern, Sellbird, listmonk, Maxun) unless it runs as a separate network service with compliance review.

## Gaps / caveats
- Stars are a snapshot from 2026-11-19. Several niche repos have 0–3 stars: they're useful code but unproven.
- Repos with no licence (Bomx skill, media-pitch-agent) are all-rights-reserved by default, so learn from them but don't copy.
- The morluto/rea star count from the API looks anomalous. Check it before quoting it.
- I didn't read every repo's code. The "What it gives us" column comes from READMEs and descriptions.
- I found no open-source dataset of real HARO/Qwoted queries with outcomes (selected / not). We'd have to build that ourselves from our own submissions, and it would be a moat.

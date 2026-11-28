# Beating PRBot: Master Plan
*Research compiled 19 Nov 2026 from six parallel research layers (feeds, competitors and risk, agent stack, SEO data, PRBot SEO teardown, open source). Detailed layer reports follow.*

## 1. The verdict
PRBot is beatable. It is small (DR ~6 per TAAFT, under ~76.5K visits/mo, 33 indexed pages, 2 blog posts, no reviews on Trustpilot or G2), late (Backlinker AI did the same promise in 2023 for $300/mo), and its model runs against the rules of the platforms it depends on (HARO, Featured and Qwoted all require humans or ban AI pitches). On 17 Nov 2026 it switched to autonomous sending by default and deleted its human-review and AI-disclosure claims, while its FAQ and llms.txt still say experts review every pitch.

Monitoring requests is a commodity (JournoPig £9.99/mo, Apify $2 per 1K, Featured from $29/mo). The moat is **outcomes, compliance, real expert words, and proof**.

## 2. The product: positioning
**"The PR agent journalists actually pick."** Compliant by design, in the expert's own words, with live proof of every placement and its effect on Google and AI answers.

### Ten wedges against PRBot
1. **Compliant by design:** client's own accounts and Featured's official OAuth MCP; one-tap human approval; no farmed accounts.
2. **Real expert words:** 30-second voice note or three bullets per pitch; AI organises, never invents. Human pitches get picked ~3x more (Featured data: ~1 in 3 vs ~1 in 10).
3. **Verified-expert trust card:** credential checks journalists can see, answering the fake-expert crackdown (Press Gazette found 24 of 250 sampled articles quoted unverifiable experts).
4. **Zero fabrication:** every claim tied to a verified fact store; unsupported credentials, numbers or outlet names block the pitch.
5. **More channels:** HARO, Featured, Connectively API, SourceBottle, Source of Sources, MentionMatch, ResponseSource, #journorequest on X and Bluesky, LinkedIn source calls, podcasts, awards, bylines, proactive pitching.
6. **Speed loop:** phone alert to approve in under 5 minutes; first-responder advantage.
7. **Better outcome metric:** relevance, referral traffic, and AI-answer citations, not just "DR30+, ~60% dofollow".
8. **Public live yield dashboard:** pitches, picks, placements, link status, cost per placement.
9. **Stronger guarantee:** pay-per-verified-placement or monthly credit-back, below agency $220-$600 per link.
10. **EU/UK first:** GDPR, EU AI Act Art 50 marking, UK/EU/AU sources; no Cyprus/Greece request service exists yet. PRBot traffic is ~100% US.

### Killer feature PRBot lacks
Per-placement AI attribution: for every article, show whether ChatGPT, Gemini, Perplexity and Copilot now cite it for the client's target prompts, then use what AI engines cite to rank which journalist queries to answer. (Muck Rack, Oct 2026: ~84% of AI citations come from earned/third-party sources.)

## 3. The super stack
| Layer | Pick | Why / cost |
|---|---|---|
| App | Next.js on Vercel + Vercel AI SDK 6 | Same as PRBot; streaming, tool approval, MCP |
| Agent workflow | Mastra (TS) as a fixed pipeline; Inngest or Trigger.dev v4 for durable jobs | Pause for client approval, retries, deadlines; Inngest free to 50K runs |
| Models | OpenRouter: Claude Haiku 5.5 / GPT-6 Luna to match, Claude Sonnet 5.5 / GPT-6.2 Sol to draft, Gemini 3.8 Flash to grade | ~$0.03 per pitch (budget ~$0.007); Gemini prices double Dec 2026 / Jan 2027 |
| Matching | Supabase Postgres + pgvector + full-text; Voyage 4 embeddings + rerank-3-lite | Reranker lifted top-1 accuracy 81% to 97-98% in OpenRouter's test |
| Grounding | Per-client verified fact store, claim-by-claim check | Blocks fabricated quotes |
| Voice | Voice profile from client's pre-2023 writing + voice notes; DSPy/GEPA prompt tuning | OpenAI self-serve fine-tuning closed to new users |
| Evals | Langfuse + promptfoo in CI | North-star metric: journalist pick rate |
| Feeds | Featured MCP (OAuth), Connectively API ($99/seat submits), Bluesky Jetstream (free), X API ($0.005/post), Medialyst MCP (free), SourceBottle public pages, email-digest parsers | |
| Submission | Official APIs/MCP first; Stagehand on Browserbase/Steel only where ToS allow | |
| Email | Client's own Gmail / Microsoft 365 via API, 1:1; Resend only for app mail | Resend and Postmark ban cold outreach |
| Journalist data | Featured journalist search; Hunter/Prospeo verify; Muck Rack only for agency tier | |
| Crawling | Crawl4AI (Apache), Jina Reader, Firecrawl | |
| Authority & backlinks | DataForSEO bulk_ranks ($0.06 per 1K domains) + Backlinks diffs; Open PageRank, Common Crawl web graph; Ahrefs API/MCP or Ahrefs Connect for real DR | |
| Live-article detection | Poll outlet RSS / news sitemap after acceptance, trafilatura + fuzzy quote match; GDELT, Google Alerts RSS, NewsCatcher, Webz.io backups | |
| Link checking | Own checker (status, rel, noindex, canonical, 90 days) + changedetection.io | |
| AI visibility | DataForSEO LLM Scraper (~$0.0012/answer) + OpenRouter web search; fork limelit (Apache) or elmo (MIT) | |
| Analytics/errors/billing | PostHog, Sentry, Stripe | |

**Running cost** for 100 clients with weekly AI checks: roughly $150-$450/mo in data plus ~$0.03 per pitch in models, against PRBot's $2,997-$9,997 per client per year.

### Open-source shortcuts
- **elvisun/newsjack** (MIT, ~1.7K stars): best model for the agent's skills (profile, story detector, angles, fact-check, journalist scoring, drafts).
- **kdci-journalist-query-responder** (MIT): refuses to answer beyond the expert's real position bank.
- **infinite-press-agent** (MIT): dry-run, one-credit-per-cycle, random timing submission guard rails.
- **mcp-journalist-media-list-builder** (MIT) + **newspaper4k** for bylines.
- **cybokron-backlink-checker** (MIT), **changedetection.io**, **SerpBear**, **LibreCrawl**, **Search Console MCPs**.
- **Postal** (MIT) for own sending infra if needed.
- Avoid embedding AGPL (Firecrawl server, Skyvern, Sellbird, listmonk) and no-licence repos; n8n can't be resold hosted.
- **Moat to build:** no open dataset exists of journalist queries with outcomes. Ours becomes one from day one.

## 4. Overtaking their SEO (12 weeks)
**Their gaps:** no comparison, alternative, glossary or programmatic pages; broken RSS; no internal links; free tool's results noindexed; absent from every "best AI PR tools 2026" listicle AI answers cite; contradictory facts (DR 73 vs DR 93; auto-send vs expert review). "PRBot" is free on Product Hunt.

**Keyword priority:** (1) "PRBot alternatives / PRBot review / vs PRBot"; (2) HARO recovery ("HARO alternatives", "HARO link building", "is HARO still around"); (3) "Featured.com alternative", "Qwoted alternative"; (4) "AI PR agent", "best AI PR tools"; (5) "how to get featured in [outlet]"; (6) "get quoted as an expert"; (7) glossary; (8) regional ("PR in Cyprus/UK/EU").

**Pages:** dated, sourced comparison pages (PRBot alternatives, vs PRBot, ~15 vs/alternative pages), ~100 "how to get featured in [outlet]" pages each with real link-policy and request data, a glossary.

**Free tools as link magnets:** pitch grader; free daily journalist-request feed; AI visibility checker with live web search mapped to open requests; outlet link-policy checker; press-mention value calculator.

**Dogfooding:** run the agent for ourselves and StaUniverse ventures; public results page with receipts; data studies (pick rates, AI vs human) pitched by our own agent.

**Affiliates:** 30% recurring, 90-day cookie, agency tier, no bidding on PRBot's brand (PRBot pays 20% lifetime, 60-day cookie).

**GEO:** consistent facts across llms.txt, schema and directories; answer-first paragraphs; pitch inclusion into the listicles AI already cites; disclosed helpful Reddit answers; track ~50 prompts weekly.

**Launch:** Product Hunt, TAAFT, Fazier, G2, Capterra, Crunchbase, toollist and the rest. Target: 100+ referring domains and DR above 20 by week 12.

## 5. Risks to design around
- **Platform bans:** HARO bans an account every 23 minutes; Featured requires human review; Qwoted bans AI pitches (Pangram, 3 strikes). Never farm accounts.
- **AI detection:** Pangram 4 catches ~99% of "humanizer" output. Don't loop drafts through detectors; use the client's real words.
- **Google spam policy:** "automated programs or services to create links" is link spam; since May 2026 it covers manipulating AI answers. Sell earned expertise, not links.
- **FTC:** guarantee and substantiation claims (Air AI $18M). Keep claims backed by the public dashboard.
- **EU AI Act Art 50:** applies from 2 Aug 2026; legacy systems need machine-readable marking by 2 Dec 2026. Get a lawyer's read on pitches.
- **Email:** Resend/Postmark ban cold outreach; send 1:1 from the client's mailbox.
- **Supplier = competitor:** Featured owns HARO and Connectively and sells its own co-pilot. Diversify feeds.

## 6. Build order
1. **Weeks 1-2:** client profile + verified fact store, Featured MCP + Bluesky + SourceBottle + email-digest ingest, matching with rerank, draft + grader, phone approval loop.
2. **Weeks 3-4:** submission via official channels, live-article watcher, link checker, results dashboard; dogfood on StaUniverse ventures.
3. **Weeks 5-8:** AI-visibility attribution, more feeds (Connectively API, X, ResponseSource), comparison pages and free tools, Product Hunt launch.
4. **Weeks 9-12:** affiliate program, outlet pages at scale, data study, agency tier, EU/UK push.

## 7. Open questions
- PRBot's real customer count, MRR, refund rate (unpublished).
- Featured MCP's full submission surface (visible only once connected).
- Exact legal treatment of AI-assisted pitches under Art 50, GDPR/PECR and CAN-SPAM.
- Live rankings and backlinks for prbot.ai (needs Ahrefs/Semrush access).

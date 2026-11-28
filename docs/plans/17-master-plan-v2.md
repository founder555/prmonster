# Master Plan v2: the 30-layer edge (19 Nov 2026)

**Scope: global launch.** Country-specific notes in files 07–16 (e.g. Cyprus, Greek) are reference only, not the plan.

Round 1 (files 00–06) mapped the market, PRBot and a buildable stack. Round 2 (files 07–16) went into 30 layers nobody in PR tech has combined. This file is the synthesis: what is genuinely new, what it runs on for close to €0, and what to build first. Research, not legal advice. Items marked unverified in each file are leads, not facts.

## 1. The big idea in one line

**Every other PR bot writes pitches. We prove them.** A fleet of agents captures the expert's real voice, turns it into a signed, fact-checked, journalist-ready answer, and proves every word came from a verified human. Then it learns from what journalists actually pick.

Working positioning: *"The PR agent journalists trust."* For a business it sounds like: "Talk for 60 seconds. Get quoted in the press and cited by ChatGPT. Every word is yours, and journalists can see it."

## 2. Why the timing is right (facts from round 2)

- Journalists are drowning in AI: "No AI pitches" rose from 38% to 56% of HARO queries in 2026; a typical Connectively request draws 42 responses; The Food Section now takes pitches by phone only (09).
- Platforms are fighting back: Qwoted bans 15+ accounts a day with Pangram detection; Connectively's terms ban bots outright; Connectively launched seven basic "Verification Signals" on 9 Sep 2026 (07, 09). Trust is becoming the gate.
- Regulation is arriving: EU AI Act Art 50 marking applies to new products from launch, and C/2026/6005 says human review must include fact-checking (16). Compliance becomes a feature, not a cost.
- AI search changed: ChatGPT mostly uses OpenAI's own index plus scraped Google, not Bing; AI Overview citations churn daily; Bing now reports AI citations for free (14).
- Cheap capture: a 60-second voice note costs $0.0005 to transcribe; a 5-minute AI interview costs under $0.03 self-hosted (11).

## 3. The 12 strongest novel features (ranked)

Ranked by how unique, how hard to copy, and how cheap to build.

| # | Feature | What it does | Why nobody has it | Files |
|---|---|---|---|---|
| 1 | **Voice-note-to-pitch with Quote Receipts** | Expert answers by WhatsApp/Telegram voice note or a 3-minute AI interview. Each sentence of the pitch links to its transcript span and audio timestamp; a "% your words" meter and a gate block any claim not in the transcript. | PRBot and peers generate text; none prove origin | 11, 12 |
| 2 | **Proof Card in every pitch** | One link a journalist opens: verified identity (Didit $0.33/check, Stripe Identity, Verified on LinkedIn Lite free), licence registers, C2PA/CAWG-signed "expert approved this wording at time T", claim-by-claim evidence, Art 50 disclosure. | Connectively's signals are basic and on-platform; nobody signs quotes | 09 |
| 3 | **Journalist-twin critic** | Before sending, an agent modelled on each journalist's past picks predicts "would they quote this?" and is scored against real outcomes. | Needs the outcome graph we build | 07, 15 |
| 4 | **Outcome-learning loop ("pitches get better every week")** | Log every decision with its probability from day one; LightGBM ranking, Vowpal Wabbit bandits, GEPA/DSPy prompt evolution; ground truth is journalists' real selections, never AI-detector scores. | Competitors don't log outcomes this way | 15 |
| 5 | **Release-day data newsjacker** | Watches Eurostat/ECB/ONS/CYSTAT releases and Wikipedia pageview spikes, asks the expert for a voice-note reaction, ships a pitch with a reproducible chart (Datawrapper/Vega-Lite) the same morning. | Data PR is manual and slow today | 08, 10 |
| 6 | **Free journalist tools (the Muck Rack playbook)** | Deeper expert verifier for any name, quote/fact checker, inbox triage add-on, no-spam request board. Builds our own supply of requests. | Muck Rack grew this way in 2009; nobody does it for verification | 09, 14 |
| 7 | **Multilingual request network** | One free, no-spam request board and pitch flow in English, German, French, Spanish, Arabic and more, with per-language transcription vocabularies. Covers markets served today by fragmented local services (Recherchescout, Rajaa, Reportaro, Presscale, Egab). | Non-English request services are fragmented and none is AI-led | 16, 11 |
| 8 | **Global compliance engine + Art 50 kit** | Per-country rules decide reply-only vs proactive pitching (consent-first in much of the EU; opt-out in UK/FR; CAN-SPAM in the US), machine-readable AI marking on every draft, exportable human-review log. | PRBot removed its own compliance claims on 17 Nov 2026 | 16 |
| 9 | **AI-answer visibility and correction** | Per-client dashboard joining AI-crawler log visits to citations (Bing AI Performance, Search Console generative report); error log that drafts GDPR Art 16 and OpenAI correction requests. | GEO tools track; none correct | 08, 14 |
| 10 | **Earned-media MCP server + A2A Agent Card** | Journalists' and assistants' AI tools can find and query our verified experts; listed in Claude Connectors, MCP Registry, Glama; billing stays on our site. Pull, not push. | New channel, nobody in PR there | 07, 12 |
| 11 | **"As quoted in" expert pages** | A page enters Google only after verification plus one live placement; topic hubs built from real placements; share card per placement. SEO compounds with every win and passes Google's scaled-content rules. | Muck Rack does it for journalists, not experts | 14 |
| 12 | **Pay-on-placement credits** | Card saved at signup, charged only after the first verified live placement; Fin-style outcome pricing after that. | Mostly agencies, not software | 16 |

Strong runners-up: podcast guest booking with `podcast:person` tags (08), CFP finder replacing PaperCall (08), AI interviewer rehearsal mode (11), privacy-safe client data index with opendp (10), placement-checking VM with screenshot receipts (07), vertical rule packs for crypto (MiCA), lawyers (SRA/ABA) and doctors (GMC) (16), white-label agency tier (16).

## 4. The agent fleet

Durable workflow on DBOS (MIT, runs on our Postgres) or Cloudflare Workflows; only a few true agents (07).

1. **Scout**: Featured via its official connector, journalist request feeds, GDELT, Wikipedia spikes, data releases. Human-only platforms (Connectively, Qwoted) get alert-only plus copy-and-open handoff, never bots.
2. **Matcher**: journalist graph (Postgres + Splink 5 + Graphiti on Neo4j CE) and the ranker.
3. **Interviewer**: voice-note prompt or 3-minute Pipecat/LiveKit interview with the journalist's actual questions.
4. **Writer**: trims the expert's own sentences, never invents; style model trained only on the expert's edits.
5. **Fact-checker**: claim extraction, MiniCheck (small MIT models; 7B is non-commercial), Google Fact Check API.
6. **Compliance**: country rules, Art 50 marking, Proof Card assembly.
7. **Approver loop**: expert approves on WhatsApp/Telegram/email in one tap.
8. **Tracker**: placement-checking browser, AI citation checks, outcome logging.
9. **Critic**: journalist-twin pre-send score.

## 5. Free-first stack (from 07, 11, 13)

| Part | Pick | Cost |
|---|---|---|
| Compute, queues, DB, storage | Cloudflare Workers Paid (Workers, D1, Queues, Workflows, R2, Vectorize, 10 browser-hours) | $5/mo |
| Postgres | Neon Free (no pause, 100 projects) | €0 |
| Heavy jobs | Oracle Always Free ARM VM (Crawl4AI, Langfuse self-host), Hetzner as backup | €0–6 |
| Transcription | Cloudflare Whisper $0.0005/min; Voxtral (EU-hosted, 50 languages, custom key terms) for non-English | ~€0 |
| LLM layer (all calls) | **StaRouter**, our own OpenAI-compatible router on the Lovable AI gateway, paid from Lovable credits (see 18) | covered by spare credits (inferred) |
| Triage LLM | StaRouter `fast` / `preset:triage-request`; backups: Groq free, Workers AI, OpenRouter free | €0 |
| Drafting LLM | StaRouter `preset:draft-pitch` (never downgrades); backups: DeepSeek V4.1 Flash or GLM-5.3-Flash via OpenRouter, or credit-funded Bedrock/Azure | cents per pitch |
| Embeddings/rerank | Workers AI bge-m3, bge-reranker | ~€0 |
| Voice agents | Pipecat (BSD-2) self-hosted | <$0.03 per 5 min |
| Sandboxes/browsers | Cloudflare Browser Run, Steel self-hosted, E2B $100 credit | ~€0 |
| Charts | Datawrapper free API, Vega-Lite, ECharts | €0 |
| Identity | Verified on LinkedIn Lite, Didit $10 free/mo | ~€0 to start |

**Total: about €0–10/month for the first 50 clients** (paid data feeds excluded, ~$75–225/mo). At 500 clients: infra plus models ~$200–1,280/mo, data feeds ~$750–2,250/mo.

**Corrections to round 1:**
- Vercel Hobby bans commercial use and scrapers are banned on all Vercel plans, so move to Cloudflare Workers (or Vercel Pro $20/mo).
- Gemini free tier cannot serve EEA/UK users; dev use only.
- news-please was archived 15 Oct 2026; use cdx_toolkit + warcio + trafilatura.
- Kuzu and TF-Ranking are archived; AutoGen archived; Daytona OSS archived; Scrapybara pivoted; Smithery hosting shut; PaperCall shut.
- llms.txt and IndexNow do little for ChatGPT; allow OAI-SearchBot instead.

**Credits without VC money:** Cloudflare $10K, Google $2K, AWS $1K–5K, Microsoft up to $5K; Stripe Atlas ($500) unlocks more perks. Anthropic and OpenAI credits need partner VCs. Vercel X accelerator closes 29 Nov 2026.

**LLM decision (19 Nov 2026):** every model call in the PR app goes through StaRouter (built and verified the same day; see layer 18).

## 6. Go-to-market

- **Global launch, focused entry:** product open worldwide from day one, with concierge matching on one or two beats (e.g. health, fintech) to seed outcome data fast. Multilingual request network is the expansion wedge into under-served non-English markets.
- **Supply first:** free journalist tools and the request board, auto-built journalist profiles with opt-out and Art 14 notice.
- **Launch the self-serve tool, not a service** (Product Hunt excludes services; median launch gets 1–2 votes, so audience matters more than the launch).
- **Loops:** share card per placement; referral credit paid when the invited expert's first placement goes live; open-source the request parser and pitch checker; free tools "Am I quotable?" and "Who does AI quote in my field?"; public results ledger.
- **Channels:** WhatsApp approval bot (fine in EEA; narrow use, so fine elsewhere), Telegram free, Chrome extension $5, Zapier trigger, WordPress trust-card plugin, MCP directories.
- **Segments with budgets:** universities (below ExpertFile's $399/mo), crypto (MiCA-constrained, high spend), regulated professions, agencies via white-label.

## 7. Legal guardrails for launch (from 16)

- Mark AI output from day one (Art 50(2)); disclose AI when the agent talks to journalists (Art 50(1)); keep a human-review log with a fact-check step.
- Cold-email rules differ by country: several EU states (e.g. DE, ES, IT, NL, GR) require prior consent even for B2B; UK and FR allow opt-out B2B; the US needs CAN-SPAM basics (ad notice, postal address, opt-out within 10 business days). Answering a journalist's own request is solicited everywhere, so it's the default lane; proactive pitching switches on per country.
- GDPR: legitimate interest for journalist data (EDPB guidelines v2.0, 10 Nov 2026), Art 14 notice at first contact, global opt-out, opted-out journalists excluded from training.
- No bots on human-only platforms (Connectively, Qwoted). Never expose a pass/fail AI detector to senders.
- Licence traps: FalkorDB SSPL, Skyvern AGPL, Restate BSL, sdv BUSL, F5-TTS non-commercial, Bespoke-MiniCheck-7B non-commercial, Eurostat GISCO maps non-commercial, OWID charts no longer MIT.
- Get legal review in the launch markets before turning on proactive pitching.

## 8. Funding and credits (global)

- Startup credits without VC money: Cloudflare $10K, Google $2K, AWS $1K–5K, Microsoft up to $5K; Stripe Atlas ($500, US company) unlocks Cloudflare $100K, AWS $5K and OpenRouter $500 perks.
- Anthropic and OpenAI credits come through partner VCs or accelerators. Vercel X accelerator applications close 29 Nov 2026 (San Francisco, 19 Jan–2 Mar 2027, $9M+ pooled credits).
- EIC Accelerator is a weak fit (deep tech). Revenue-first with pay-on-placement pricing is the realistic path; raise once outcome data proves the loop.

## 9. 90-day build order

1. **Weeks 1–3:** voice-note capture (Telegram + WhatsApp), Writer with Quote Receipts and the claim gate, manual request intake, Cloudflare stack. Log every decision.
2. **Weeks 4–6:** Proof Card (Didit + LinkedIn Lite + C2PA signing), fact-checker, Art 50 kit, reply-only mode.
3. **Weeks 7–9:** free journalist verifier and the no-spam request board (English first, then more languages); "As quoted in" pages.
4. **Weeks 10–12:** placement tracker, AI-citation dashboard, first ranking model, pay-on-placement billing; concierge pilot with 10–20 experts in one beat.

## 10. Open decisions for Sam

- Confirm positioning and the first beats.
- Name and brand.
- Company setup for a global launch (e.g. Stripe Atlas US entity) given credits and payments.
- Whether to start the MVP build.

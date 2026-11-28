# 13 · Free compute, free infrastructure, startup credits (L19–L21)
*Compiled 2026-11-19 for Sam's PRBot competitor (founder in Cyprus = EEA). L19 (Gemini row verified), L20, L21 done; €0 stack + 500-client cost at the end; unverified items listed last.*

## L19 · Free inference

Status: rows researched earlier from secondary sources (unverified) except the Gemini row, which was verified on ai.google.dev / aistudio.google.com on 2026-11-19.

| Provider | Free limit | Paid price ($/1M in/out) | Licence / models | Commercial OK? | URL |
|---|---|---|---|---|---|
| Google Gemini API (free tier) ✅ verified | Free tokens on 4 Hydrogen, 3.8 Flash, 3.6 Flash, 3.5 Flash-Lite, 3.1 Flash-Lite, Transcribe, TTS, Embedding 2, Decision 1, **Gemma 4 (free only, no paid tier)**. Not free: 4 Carbon/Argon/Neon, 3.1 Pro. **Search grounding NOT on free tier** (paid: 5K/mo free then $14/1K, 1,500 RPD cap). Per-model free RPM/RPD only shown in AI Studio; the 200 RPM/50K TPM/10K RPD figure is **Gemini Decision 1's** free limit, not general | 3.8 Flash $0.75/$3.75 → $1.50/$7.50 from 1 Jan 2027; 4 Hydrogen $1.50/$7.50; 3.5 Flash-Lite $0.30/$2.50; Decision 1 $0.10 in / 0 out | Closed (Gemma 4 open weights) | **No for an EEA-facing product** (see below) | aistudio.google.com/docs/pricing · /docs/terms · /docs/rate-limits |
| Groq | gpt-oss-120b, gpt-oss-20b, qwen3.8-27b: 30 RPM, 1K RPD, 8K TPM; whisper-large-v3 2K RPD / 28.8K audio s/day | per model | Open weights (Apache-2.0 for gpt-oss) | Yes, rate limits are the constraint | console.groq.com/docs/rate-limits |
| Cerebras | No permanent free tier; $5 trial / 30 days | per model | Open weights | Trial only | cerebras.ai |
| OpenRouter `:free` | 20 RPM, 50 RPD (1K RPD after one $10 top-up); ~14 free models | pass-through | Mixed | Yes, but free endpoints may log prompts | openrouter.ai |
| Cloudflare Workers AI | 10K Neurons/day free | bge-m3 $0.012/1M; embeddinggemma-2 $0.0017/1M; bge-reranker-base $0.003/1M; Whisper $0.0005/min | Open weights | Yes | developers.cloudflare.com/workers-ai/platform/pricing |
| Cheap paid via OpenRouter | n/a | DeepSeek V4.1 Flash 0.30/1.20 (MIT); GLM-5.3-Flash 0.15/0.50; Qwen3.7-Flash 0.03/0.13; Gemma 4 26B 0.076/0.255; gpt-oss-120b 0.15/0.60; Kimi K3.1 Pro 0.253/8.80 | Mostly open weights | Yes | openrouter.ai/models |
| Retired / weak | GitHub Models retired 30 Jul 2026; SambaNova free needs card; NVIDIA NIM ~40 RPM trial, not for production (unverified); Mistral free tier and HF ~$0.10/mo credit unverified | | | | |

Quality (Artificial Analysis Index v5.0.1, secondary): best closed ~64.6; best open Kimi K3.1 Pro 46.5; DeepSeek V4.1 Flash 32.6 (MIT); Inkling 2 Small 31 (Apache-2.0).

**Draft stack:** Groq free for transcription and triage; Gemini free for dev/evals only; production drafting on DeepSeek V4.1 Flash or GLM-5.3-Flash; Workers AI for embeddings and reranking; hosting on Cloudflare Workers/D1/R2/Queues, or Supabase free plus an Oracle ARM VM.

### Gemini EEA caveat — VERIFIED 2026-11-19
Source: Gemini API Additional Terms of Service, effective 23 Mar 2026 (https://ai.google.dev/gemini-api/terms → aistudio.google.com/docs/terms).
1. **"You may use only Paid Services when making API Clients available to users in the European Economic Area, Switzerland, or the United Kingdom."** So the earlier note is half right: the free tier is not blocked for an EEA *developer*, but any product Sam ships to EEA/UK/CH users (his core EU/UK wedge) must run on paid quota. A Gemini API call counts as Paid only when made through a Cloud project with an active billing account.
2. **Training/data use:** outside the EEA, free-tier ("Unpaid Services") prompts and outputs are used "to provide, improve, and develop Google products… and machine learning technologies", human reviewers may read them, and Google says not to submit personal or confidential information. **But for users in the EEA, Switzerland or the UK, the Paid-Services data terms apply to all Services, unpaid quota included**: no use for product improvement, processing under Google's Data Processing Addendum, with limited logging for abuse detection. So for Sam personally in Cyprus, free-tier dev/eval traffic is *not* used for training.
3. Practical upshot: free tier = **dev, evals and prompt tuning only**. Production for EU/UK clients goes on a billed project (Tier 1 instant on linking billing; $250 billing cap; Tier 2 after $100 spend + 3 days). Gemini Decision 1 at $0.10/M input with zero output tokens remains the cheapest paid judge/classifier option. Grounding output can't be cached, stored as a database, or used for crawling/indexing (2-year display-only storage), which rules it out as a cheap SERP source.
4. Other ToS lines that matter: 18+ only; no use to build competing models. The Contributor tier (invite-only, half price, *data used*) is not an option for client data.

Updated draft stack consequence: drop "Gemini free in production" entirely; keep Gemini 3.8 Flash / Decision 1 as a **paid** cross-family judge (pennies), and use Groq/Workers AI/OpenRouter for the free layers. Watch the 1 Jan 2027 price doubling on 3.8 Flash and 3.6 Flash.

### L19 implications
- No single free LLM tier can legally carry production traffic for EU clients with personal data. Free tiers are for dev, evals and non-personal batch jobs (e.g. classifying public journalist queries). Budget real money for drafting from day one, but it's tiny (~$0.007–0.03 per pitch, see 03-cost-model.py).
- Journalist queries are public data, not personal client data, so triaging them on free tiers (Groq, Workers AI, OpenRouter :free) is low risk. Client profiles, voice notes and drafts should only go through providers with a DPA and no training (paid Gemini, DeepSeek/GLM via OpenRouter with ZDR routing, Workers AI).

### L19 novel moves
1. **Split by data class, not by model quality.** Public-data jobs (query triage, outlet classification, de-duplication) run on free quotas; personal-data jobs (drafting, voice) run on paid DPA endpoints. That keeps compliance and cost separate.
2. **Gemini Decision 1 as the grading backbone.** It bills input only and answers many rubric questions per request, so a whole judge pass (compliance, quotability, red flags) costs about $0.0005 per pitch.
3. **Free-quota laddering for the triage layer:** Groq (1K RPD) → Workers AI (10K Neurons/day) → OpenRouter :free (1K RPD after $10) as fallbacks behind one OpenAI-compatible router (LiteLLM or OpenRouter presets). That covers roughly 2–3K free triage calls a day, enough for well over 100 clients' daily query volume.
4. **Gemma 4 locally or self-hosted as an EU-only safety net:** open weights mean the triage model can run on the Oracle ARM VM or Hetzner (L20) if free API quotas vanish or tighten, which they have before (GitHub Models retired Jul 2026).

---

## L20 · Free infrastructure

Status: verified on official pages 2026-11-19 unless marked (sec) = secondary source or (unv) = not checked this session.

| Service | Free limit | First paid step | Licence | Commercial OK on free? | URL |
|---|---|---|---|---|---|
| **Cloudflare Workers** ✅ | 100K requests/day, **10 ms CPU per invocation** (I/O wait such as LLM calls is not CPU), static assets free and unlimited; Logs 200K events/day, 3-day retention | Workers Paid **$5/mo**: 10M req + 30M CPU-ms incl., up to 5 min CPU/invocation (15 min for hourly crons) | Proprietary (workerd runtime Apache-2.0) | **Yes** | developers.cloudflare.com/workers/platform/pricing |
| Cloudflare D1 ✅ | 5M rows read/day, 100K rows written/day, 5 GB total, 10 DBs | 25B reads + 50M writes/mo + 5 GB incl. in $5 plan | — | Yes | same page |
| Cloudflare R2 ✅ | 10 GB-mo, 1M Class A, 10M Class B ops/mo, **egress free** | $0.015/GB-mo | — | Yes | developers.cloudflare.com/r2/pricing |
| Cloudflare Queues ✅ | 10K ops/day (~3.3K messages/day), 24 h retention | 1M ops/mo incl., then $0.40/M | — | Yes | workers pricing page |
| Cloudflare Workflows ✅ | 100K req/day (shared), 3,000 steps/day, 1 GB-mo | 500K steps/mo incl., then $0.80/100K (step/storage billing start date per Jul 2026 changelog) | — | Yes | workers pricing page |
| Cloudflare Durable Objects (SQLite) ✅ | 100K req/day, 13K GB-s/day, 5M rows read / 100K written per day, 5 GB | 1M req + 400K GB-s/mo incl. | — | Yes | workers pricing page |
| Cloudflare Vectorize ✅ | Table lists 30M queried / 5M stored dims on Free, **but the page also says "currently only available on the Workers paid plan"** (treat as paid) | 50M queried / 10M stored dims incl. in $5 plan, then $0.01/M queried | — | Yes (paid) | workers pricing page |
| Cloudflare Browser Rendering ("Browser Run") ✅ | **10 min/day**, 3 concurrent browsers | 10 h/mo + 10 concurrent incl. in $5 plan, then $0.09/h, $2/extra browser | — | Yes | developers.cloudflare.com/browser-rendering/pricing |
| Cloudflare KV / Hyperdrive ✅ | KV 100K reads, 1K writes/day, 1 GB; Hyperdrive 100K queries/day | KV 10M reads/mo incl. | — | Yes | workers pricing page |
| Cloudflare Email Routing (unv) | Inbound routing to Workers free (long-standing); sending is a separate Email Service product | — | — | Yes | developers.cloudflare.com/email-routing |
| Cloudflare Workers AI (sec, from L19) | 10K Neurons/day | per-model | Open weights | Yes | developers.cloudflare.com/workers-ai/platform/pricing |
| **Supabase Free** ✅ | 500 MB DB, shared CPU/500 MB RAM, 50K MAU, 1 GB files, 5 GB egress, 500K edge-function calls, 2M realtime msgs; **paused after 1 week inactivity; 2 active projects; no backups; 1-day logs** | Pro $25/mo (8 GB disk, 100K MAU, daily backups, $10 compute credit) | Apache-2.0 (self-host free) | Allowed but not production-grade (pausing, no backups) | supabase.com/pricing |
| **Neon Free** ✅ (now part of Databricks, "Lakebase Postgres") | 100 projects, 100 CU-h/project/mo, 1 GB storage/project (20 GB total), up to 2 CU, scale-to-zero after 5 min, **not paused for inactivity**, 5 GB egress/project, pgvector, Managed Better Auth 60K MAU, 5 GB object storage | Launch usage-based ($0.106/CU-h, $0.35/GB-mo; ~$15 typical) | Neon core Apache-2.0 | Yes | neon.com/pricing |
| Turso Free ✅ | 100 DBs, 5 GB, 500M rows read, 10M written/mo, 3 GB syncs | Developer $4.99/mo | libSQL MIT | Yes. **News: Turso is joining Supabase** (banner on pricing page) | turso.tech/pricing |
| **Oracle Cloud Always Free** ✅ | Ampere A1: **1,500 OCPU-h + 9,000 GB-h/mo = 2 OCPU / 12 GB** (Always Free tenancy figure), 2× AMD micro VMs, 200 GB block, 20 GB object, 10 TB egress/mo, 2 Autonomous DBs, 1 LB; **idle VMs reclaimed** (95th-pct CPU, net and mem <20% over 7 days); frequent "out of host capacity"; port 25 blocked | Pay-as-you-go keeps Always Free | — | Yes | docs.oracle.com/…/freetier_topic-Always_Free_Resources.htm |
| Hetzner Cloud (sec) | No free tier. After the 1 Apr + 15 Jun 2026 price rises: **CAX11 (2 ARM vCPU/4 GB) €5.99 + €0.50 IPv4**; CX23 €5.49 + IPv4; cost-optimised lines often **"not available"** (sold out) in Nov 2026; CPX02 €6.49 orderable | — | — | Yes (EU/GDPR, DE/FI DCs) | docs.hetzner.com/general/infrastructure-and-availability/price-adjustment |
| Fly.io (official docs via search) | **No free tier** for new orgs; $1 trial / 7 days; bills under $5/mo waived (personal org) | shared-cpu-1x 256 MB $2.19/30 days | — | Yes | docs.fly.io/about/pricing |
| **Vercel Hobby** ✅ | 1M function invocations, 4 active-CPU-h, 100 GB transfer, 300 s max duration | Pro $20/seat/mo | — | **NO. ToS §4: "only use… for your personal or non-commercial use"**; commercial = any financial gain, incl. a paid dev. Scrapers are "never fair use" on any plan | vercel.com/legal/terms · /docs/plans/hobby |
| Netlify Free (sec) | 300 credits/mo hard limit; a production deploy costs 15 credits; **all projects pause at zero** | Personal $9/mo | — | Yes (Netlify says commercial OK on Free) | netlify.com/pricing |
| Coolify (sec) | Self-host free | Cloud $5/mo (2 servers) | **Apache-2.0** | Yes | coolify.io |
| Dokploy (sec) | Self-host free | — | Apache-2.0 core + **`/proprietary` under source-available licence since 21 Jan 2026** (production use of those features needs a paid deal) | Core yes | dokploy.com |
| Upstash Redis ✅ | 1 DB, 256 MB, 500K commands/mo, 10 GB bandwidth | PAYG $0.20/100K commands | — | Yes | upstash.com/pricing/redis |
| **Inngest** ✅ | 50K executions/mo (run + each step count), 5 concurrent steps, 500K events, 24 h traces; **pauses at quota** | Pro $99/mo (1M executions) | SDKs open source; server self-hostable | Yes | inngest.com/pricing |
| **Trigger.dev** ✅ | $5/mo compute credit, 20 concurrent runs, 10 schedules, 1-day logs | Hobby $10/mo; Pro $50/mo; $0.000025/run + compute per second | **Apache-2.0**, self-hostable | Yes | trigger.dev/pricing |
| Langfuse self-host (official site via search) | Unlimited, all core features (tracing, evals, prompts, datasets, playground, SSO) | Enterprise only for SCIM, audit logs, retention | **MIT** (except `ee/`) | Yes | langfuse.com/pricing-self-host |
| Postgres + pgvector | Free software | — | PostgreSQL licence / pgvector PostgreSQL licence | Yes | github.com/pgvector/pgvector |

### L20 implications
- **Correction to the 00-master-plan stack: don't launch on Vercel Hobby.** It is non-commercial only, and an AI PR service that charges clients is commercial. Either pay Vercel Pro ($20/mo) or host the Next.js app on Cloudflare Workers (OpenNext adapter; Cloudflare publishes a Vercel→Workers migration guide).
- **Cloudflare's $5 Workers Paid plan is the best value in the stack.** For $5 it bundles compute (5 min CPU per call), 10M requests, D1, Queues (1M ops), Workflows (500K steps), Vectorize, Durable Objects, 10 browser-hours and R2. The free plan's 10 ms CPU cap and 10 min/day of browser time are fine for a prototype but too tight for production crawling and parsing.
- **Supabase Free isn't suitable for production:** it pauses after 7 idle days and has no backups. Neon Free doesn't pause and allows 100 projects, so it's the better free Postgres + pgvector option (DB per tenant is possible). Alternatively, Supabase Pro at $25 the day the first client pays.
- **Durable jobs:** Inngest Free (50K executions, where each step counts) runs out quickly for a multi-step pitch pipeline: ~8 steps × 30 queries/client/day × 50 clients ≈ 360K/mo. Use **Cloudflare Workflows** (500K steps in $5) or **Trigger.dev self-hosted (Apache-2.0)** on the Oracle/Hetzner box.
- **Free VMs are unreliable.** Oracle reclaims idle A1 instances and is often out of capacity; Hetzner's cheap lines are frequently sold out after the 2026 price rises. Treat a VM as a secondary worker (Crawl4AI, Playwright, Langfuse, changedetection.io), not the system of record.
- **Data residency:** Hetzner (DE/FI), Neon/Supabase EU regions and Cloudflare (with optional EU jurisdiction on R2/D1, unv) give an EU-hosted story that fits Sam's EU/UK compliance wedge.

### L20 novel moves
1. **"Zero-cost architecture for the first 100 clients":** Next.js on Cloudflare Workers (static assets free) + D1 for app state + Neon Free (pgvector) for matching + R2 for voice notes and evidence files + Queues/Workflows for the pitch pipeline + Workers AI for embeddings + an Oracle A1 VM running Crawl4AI, self-hosted Langfuse and Trigger.dev. Cash cost $0 until about 20 clients, then $5/mo once the Workers CPU and Workflows step limits bite.
2. **One Neon project per client** (100 free) as a tenant-isolation and GDPR-erasure feature: deleting a client = deleting a project. It doubles as a sales line ("your data lives in its own database"). At scale it moves to Launch at ~$0.85/tenant/mo by Neon's own example.
3. **Keep the scraper off Vercel.** "Scrapers" are never fair use on any Vercel plan. Run journalist-query polling and live-article detection on Cloudflare Workers crons + Browser Run, or on the VM. That keeps a hard architectural line between the UI and the crawling, and limits ToS blast radius.
4. **Keep the email inbox in Cloudflare:** Email Routing → Worker parses HARO/Qwoted/SourceBottle digest emails into Queues for free. That gives a whole intake channel with no IMAP polling server (unv: confirm Email Routing limits).
5. **Self-host the observability tier** (Langfuse MIT + promptfoo) on the VM so eval traces, which contain client data, stay on infrastructure Sam controls in the EU. That's a compliance talking point and avoids the Langfuse Cloud bill.

---

## L21 · Startup credits

Status: Google, AWS, Microsoft and Cloudflare verified on official pages 2026-11-19. AI labs, NVIDIA, Vercel, Supabase, Neon and Stripe come from official pages via search excerpts, plus secondary aggregators where marked (sec).

| Program | Amount | Eligibility (key gates) | Fits Sam now? (Cyprus, assumed pre-funding/bootstrapped) | Covers | How to apply | URL |
|---|---|---|---|---|---|---|
| **Cloudflare for Startups** ✅ | **Tier 3: $10K, bootstrapped/self-funded or < $1M raised, no minimum funding**; Tier 2 $100K (< $5M, affiliated partner); Tier 1 $350K ($5M+) | Founded ≤ 10 yrs; for-profit tech product; live website; LinkedIn/X/GitHub presence; business email on domain; first-time only. Excluded: agencies, consultancies, resellers. Credits last **1 year** | **Yes, best first application.** ~48 h review | Workers, DO, Workflows, KV, D1, Queues, Vectorize, R2 (≤ $10K), Pages; 3 Enterprise domains, WAF, bot protection free. **Not covered: Workers AI (from 1 Dec 2026 for new startups), AI Gateway, Registrar** | cloudflare.com/lp/startups | cloudflare.com/forstartups |
| **Google for Startups Cloud** ✅ | **Start tier $2K** (founded ≤ 2 yrs, working MVP, clear business model, plans to raise VC); Scale / **Scale AI $200K–$350K** (AI: yr 1 100% up to $250K, yr 2 20% up to +$100K) needs verifiable Pre-Seed–Series A from a known investor | Domain email = website domain; GCP billing account owned by the domain; real (not AI-generated) website; no agencies/consultancies; > $5K prior GCP credits hurts (sec). 5–7 day decision | **Start $2K yes; AI tier after a priced round** | Google first-party PayG products incl. **Gemini and Gemma**; not Model Garden third-party (e.g. Claude) | cloud.google.com/startup/apply | cloud.google.com/startup |
| **AWS Activate** ✅ | **Founders (self-funded): $1K, up to $5K for select participants**; Portfolio up to $200K with an Activate Provider Org ID (VC/accelerator); AI startups $200K+ invite-only | Pre-Series B, founded ≤ 10 yrs, AWS account on paid tier, new to Activate. 5–10 business days | **Founders $1K yes**; $5K via Stripe Atlas perk (new users) | Most AWS incl. **Amazon Bedrock third-party models (Claude, etc.)**, the only cloud route to credits for Claude (sec) | aws.amazon.com/startups/join | aws.amazon.com/startups/credits |
| **Microsoft for Startups** ✅ (Founders Hub replaced) | **Up to $150K, unlocked progressively with sustained Azure usage**; up to **$5K after business verification**; starts with smaller "Startup credits" | Early-stage software startups; **no VC requirement stated**; can already use another cloud | **Yes** (verification route to $5K) | Azure incl. Foundry / **Azure OpenAI** models; Anthropic models not covered (sec) | go.microsoft.com/fwlink/?linkid=2325925 | microsoft.com/en-us/startups |
| OpenAI for Startups | Not published; credits + rate-limit upgrades | **Only via partner VC referral code** (Thrive, Sequoia, a16z, Kleiner, Conviction…). Grove cohort gives $50K but is in-person SF (sec) | No (until VC) | OpenAI API | via VC | openai.com/business/why-openai/startups |
| Anthropic Claude Startups | Direct: $1K API credit + 1 yr Claude Team (5 seats) + ~$45K partner perks; **up to $100K more via partner VC** | **Cohort full; not accepting applications** (Oct 2026). Earlier rules: founded ≤ 5 yrs or funded ≤ 2 yrs, bootstrapped OK | **Not now**; subscribe to newsletter; use AWS Activate→Bedrock for Claude | First-party Claude API only | claude.com/programs/startups | claude.com/programs/startups |
| Mistral ("Mistralship") (sec) | €30K figure circulates but **unconfirmed; application page 404 since Aug 2026** per fin.ai | — | Unverified, likely dead | La Plateforme | — | mistral.ai |
| NVIDIA Inception (official FAQ via search) | Free membership; "free cloud credits from NVIDIA and partners" (no published figure; DGX Cloud up to $100K for qualified members per secondary); AI Enterprise licences $1,125/GPU/yr vs $4,500; **can issue an AWS Activate Org ID** (sec) | Incorporated, < 10 yrs, ≥ 1 developer, working website; any funding stage; no revenue needed; no equity/fees | **Yes, once incorporated.** Main value is the Activate Org ID route to AWS Portfolio tier (verify) | Partner credits, DLI courses | programs.nvidia.com/phoenix/application | nvidia.com/en-eu/startups |
| Neon Startup Program (official pricing FAQ) | Up to $100K credits; Agent Plan up to $25K paid-tier credits | "Early startups that have **received venture funding**" | Not until funded | Neon | neon.com/startups | neon.com/pricing |
| Supabase (sec) | **No public program**; supabase.com/startups redirects; credits only via partner VCs/accelerators (~$300 via AWS Activate/Mercury offers) | Partner-only | No | Supabase | — | supabase.com/solutions/startups |
| Vercel for Startups (official via search) | Up to $30K Flexible Commitment Amount, Enterprise-tier for 1 yr (since 6 Aug 2026) | ≤ Series A, apply within 12 months of last round, **approved partner affiliation required** | No (unless via partner); **Vercel X** accelerator (SF, 40 teams, apps close **29 Nov 2026**, runs 19 Jan–2 Mar 2027, $9M+ pooled credits incl. Anthropic/OpenAI) | Vercel | vercel.com/startups/credits | vercel.com/startups |
| **Stripe Atlas** (official perks pages via search) | $500 one-off to form a **Delaware C-corp/LLC**; **$2.5K Stripe credits**; perks incl. **Cloudflare $100K**, **AWS Activate $5K** (new users), **OpenRouter $500 (0% fees)**, Microsoft $5K+, PostHog up to $50K (sec), Notion, Intercom etc.; $500 for opening Stripe Treasury in 7 days (US) | Atlas customer; non-US founders allowed; partners may run own checks | **Optional, and a big lever**: unlocks Cloudflare Tier-2-size credits without a VC. Trade-off: US entity, US tax filings (Form 5472 etc.), ~$100/yr agent, and possible clash with a Cyprus company/IP-box plan (see 16-business-legal) | Mixed | stripe.com/atlas | stripe.com/atlas/perks |

### L21 implications
- **No-VC credits available today (~$13K–$18K of usable runway):** Cloudflare $10K + Google $2K + AWS $1K (→$5K) + Microsoft up to $5K. With Atlas the Cloudflare figure becomes ~$100K, plus OpenRouter $500 and AWS $5K. That is more than the whole projected infra + LLM bill for the first 12–18 months.
- **Credits now decide which model runs where:** Claude only via AWS Bedrock credits (Anthropic's own program is closed); GPT via Azure credits; Gemini/Gemma via Google credits. That fits the cross-family judge rule in 03-agent-stack: draft on one family, judge on another, each paid by a different sponsor.
- **Google credits solve the Gemini EEA problem (L19):** a billed GCP project is a "Paid Service", so Google-funded credits give a legal, no-training, DPA-covered Gemini for EU clients at $0 cash. (Unverified whether promotional credits apply to the Gemini Developer API vs Vertex AI. Check the credit's product scope in the billing console.)
- **All Cloudflare credits expire after 1 year and can't be extended.** Apply when real traffic is ~4–6 weeks away, not on day one. Likewise, Google Scale AI's 2-year clock argues for applying right after the first priced round.
- **Every program checks the same things:** domain email, live non-AI-generated website, LinkedIn/X/GitHub presence, and incorporation date. Get the company site and stauniverse domain email in order first. Cyprus is in GA regions for all the clouds; nothing found excludes Cyprus companies.

### L21 novel moves
1. **Credit-routed model mesh:** one OpenAI-compatible router (LiteLLM) with per-provider budgets. Bedrock Claude (AWS credits) drafts, Azure OpenAI (Microsoft credits) does triage/grounding, Gemini 3.8 Flash / Decision 1 (Google credits) judges. Fallback is the free tiers (Groq, Workers AI). When one sponsor's balance hits zero, the router drops that leg automatically.
2. **Sequence the applications to stack tiers:** (a) Cloudflare Tier 3 + Microsoft + AWS Founders + Google Start now; (b) NVIDIA Inception right after incorporation, to get an Activate Org ID and try for AWS Portfolio (up to $200K) without a VC; (c) Google Scale AI ($350K) and Anthropic/OpenAI VC routes after the first priced round. Sequencing avoids the "prior credits" penalties by taking small tiers on providers you'll later scale with.
3. **Atlas as a credits arbitrage:** a US Delaware C-corp sitting under or alongside the Cyprus entity costs $500, then ~$100/yr plus compliance. It unlocks the Cloudflare $100K perk + OpenRouter $500 + AWS $5K + Stripe $2.5K (≈$108K face value). Only worth it if it also helps US sales/fundraising. Decide with the 16-business-legal tax view.
4. **Apply to Vercel X before 29 Nov 2026** (SF, Jan–Mar 2027) only if Sam can relocate for 6 weeks. The $9M+ pooled credits include Anthropic and OpenAI, the two labs otherwise closed to a non-VC founder.

---

## €0/month stack for the first 50 clients

Assumptions: ~40 pitches/client/month (≈2,000/mo), ~300 journalist queries/day ingested, 5 LLM triage calls per query (45K/mo), weekly AI-visibility checks. LLM cost per pitch from 03-cost-model.py: budget ≈ $0.007, balanced ≈ $0.03.

| Layer | Service (tier) | Why it's €0 |
|---|---|---|
| Web app + API | Next.js via OpenNext on **Cloudflare Workers** (Paid $5 plan, covered by Cloudflare Tier 3 credits) | Not Vercel Hobby (non-commercial ban) |
| Pipeline / durable jobs | Cloudflare **Queues + Workflows + Cron Triggers** | 1M queue ops + 500K steps incl. ≈ 2,000 pitches × ~10 steps + ingest |
| App DB | **D1** for app state; **Neon Free** (pgvector, scale-to-zero, no pausing) for matching/evidence vault, optionally one project per client | Free tiers |
| Files (voice notes, evidence, screenshots) | **R2** (10 GB free, zero egress) | Free |
| Inbound digests (HARO/Qwoted/SourceBottle emails) | **Cloudflare Email Routing → Worker** | Free (limits unv) |
| Crawling / live-article detection | Workers cron + **Browser Run** (10 h/mo in Paid plan) + **Oracle A1 VM** (Crawl4AI, trafilatura, changedetection.io) | Always Free (keep CPU >20% to avoid reclaim) |
| Observability / evals | **Langfuse (MIT) self-hosted** on the Oracle VM + promptfoo in CI | Free |
| Triage LLM (public journalist-query data only) | **Groq free** (1K RPD ≈ 30K/mo) → **Workers AI** 10K Neurons/day → OpenRouter `:free` overflow | Free quotas cover ~45K calls/mo |
| Drafting + grounding (client personal data) | **Claude on Bedrock (AWS credits)** or **Azure OpenAI (Microsoft credits)**; budget fallback DeepSeek V4.1 Flash via OpenRouter ($500 Atlas credit if taken) | ~$14–60/mo, paid from credits |
| Judge | **Gemini 3.8 Flash / Decision 1** on a billed GCP project (Google Start credits). EEA-legal, no training | ~$1–5/mo from credits |
| Embeddings / rerank | Workers AI bge-m3 / embeddinggemma-2 + bge-reranker (free Neurons); fallback Gemini Embedding 2 on credits | Free |
| Auth | Neon Managed Better Auth (60K MAU free) or Better Auth on Workers | Free |
| Product analytics / errors | PostHog free tier, Sentry free tier (unv limits this session) | Free |
| Email to clients | Client's own Gmail/M365 via OAuth (1:1); app mail via Cloudflare Email Service or Resend free (unv) | Free |

**Cash cost: €0/month**, as long as the credits last. Credits consumed: ~$5 Workers + ~$15–65 LLM ≈ **$20–70/mo**, so Cloudflare $10K + AWS $1K + Microsoft $5K + Google $2K covers **>12 months**. Without any credits the same stack is **≈ $20–70/mo** (Workers Paid $5 + LLM). **Not covered by €0:** paid data sources (DataForSEO, Connectively $99/seat submits, X API, Ahrefs), which in 00-master-plan run ~$150–450/mo per 100 clients, so ~$75–225/mo at 50 clients unless kept to free sources (Bluesky Jetstream, Featured MCP, RSS, Common Crawl).

## Cost at 500 clients (≈20,000 pitches/mo)

| Item | Low (budget routing) | High (balanced routing) | Notes |
|---|---|---|---|
| LLM drafting + grounding + judge | $140 | $600 | 03-cost-model.py: $0.007 vs $0.03/pitch |
| LLM triage (45K–90K calls) | $3 | $20 | Qwen3.7-Flash vs Haiku 5.5; Groq free absorbs ~30K |
| Cloudflare Workers Paid + overage (requests, CPU, Workflows steps ~200K+ over, Browser Run ~100 h) | $25 | $60 | $5 base + $0.80/100K steps + $0.09/browser-h |
| Postgres + pgvector | $25 | $425 | Supabase Pro (one DB, Micro credit) vs Neon Launch DB-per-tenant (~$0.85/tenant by Neon's example) |
| VM workers (crawl, Langfuse, Trigger.dev self-host) | €6 (Hetzner CAX11, if available) | €21 (CAX31) | Oracle Free not reliable at this scale |
| R2 storage (~100 GB) | $1.5 | $3 | $0.015/GB, zero egress |
| Durable jobs SaaS (optional) | $0 (Workflows/self-host) | $99 (Inngest Pro) | |
| PostHog / Sentry / Langfuse | $0 (self-host/free) | $50 | unv |
| **Infra + models subtotal** | **≈ $200/mo** | **≈ $1,280/mo** | **$0.40–$2.56 per client per month** |
| Data sources (scaled linearly from 00-master-plan, assumption) | $750 | $2,250 | Dominant cost line. Negotiate volume / cache |
| **All-in** | **≈ $950/mo** | **≈ $3,500/mo** | vs PRBot $2,997–$9,997 per client per **year**: at 500 clients revenue ≈ $125K–$415K/mo |

**Takeaway:** compute is a rounding error. At 500 clients, infra + models are ~$0.40–2.60 per client per month. The money goes on third-party data (backlinks, AI-visibility scraping, paid request feeds), so that's where caching, sharing across clients and free substitutes pay off.

---

## Unverified / open items (check before relying)
- Whether Google for Startups promotional credits apply to the **Gemini Developer API (AI Studio key on a billed project)** or only Vertex AI / Gemini Enterprise Agent Platform.
- Per-model **Gemini free-tier RPM/RPD** (only shown in AI Studio console); Groq, Cerebras, OpenRouter and Workers AI figures are from secondary L19 research.
- Cloudflare Email Routing limits and Email Service sending price; Vectorize free-plan availability (the page contradicts itself); Workflows step-billing start date.
- Netlify, Coolify and Dokploy details (secondary); PostHog/Sentry free limits (not checked this session).
- Mistralship status; NVIDIA credit amounts and the Activate Org ID route; Supabase partner credits; Atlas perk values (Cloudflare $100K, PostHog $50K) and their compatibility with a Cyprus parent.
- Anthropic Claude Startups reopening date (cohort full as of Oct 2026).
- Hetzner CAX/CX availability (sold out in Nov 2026 per secondary sources).

# 03 — Agent stack & "super tools" for a better PRBot

*Research date: 2026-11-19. Prices are list prices read from vendor pages on or near this date unless marked otherwise. Third-party comparison sites are marked "(secondary)". Re-check before you budget; this market moves monthly.*

Context: PRBot.ai (see `../prbot-analysis/REPORT.md`) runs its own ghost accounts on HARO/Featured/Qwoted, matches journalist queries to client profiles, drafts with GPT/Claude/Gemini/Grok, grades with an LLM, auto-submits by default, and tracks backlinks. Stack: Next.js/Vercel/Supabase/Resend/Stripe/PostHog/Sentry, OpenRouter for "AI Visibility".

---

## 0. TL;DR: the recommended stack

| Layer | Pick | Why (one line) |
|---|---|---|
| App / UI | **Next.js on Vercel + Vercel AI SDK 6** (keep PRBot's base) | Streaming UI, provider-agnostic, tool approval built in |
| Agent framework | **Mastra** (TypeScript) for agents, memory and evals; **LangGraph** only if you split out a Python service | Mastra = TS-native, typed workflows with suspend/resume, evals; sits on AI SDK |
| Durable orchestration | **Inngest** (event-driven; calls your Vercel endpoints) or **Trigger.dev v4** (long-running tasks on managed compute). Temporal only at serious scale | Journalist deadlines, retries, human approval waits, cron ingestion |
| Model gateway | **OpenRouter** (presets + fallbacks, BYOK) or Vercel AI Gateway | One API, automatic provider failover, pinned to the cache-warm provider |
| Models | Route by stage: **Claude Haiku 5.5 / GPT-6 Luna** for triage, **Claude Sonnet 5.5 / GPT-6.2 Sol** for drafting, **a judge from a different model family** (Gemini 3.8 Flash) | About **$0.03 of LLM per finished pitch** (see §2) |
| DB + vectors | **Supabase Postgres + pgvector (halfvec, HNSW) + Postgres full-text** for hybrid search | Already in the stack; one DB for profiles, evidence, queries and outcomes |
| Embeddings | **Voyage 4 / 4-lite** (or OpenAI text-embedding-3-small as the cheap default) | Strong retrieval quality per dollar; 32K context |
| Reranker | **Voyage rerank-3-lite** (default), Cohere Rerank 5 as the alternative | Biggest precision jump for the money |
| Grounding | **Client "evidence vault"** (RAG over the client's docs, interviews and verified credentials) + **claim-level citation check** + a hard block on unsupported credentials | Stops fabricated credentials, the #1 reputational risk |
| Voice | **Client voice card + few-shot exemplars from the client's real writing + a mandatory client "raw take" (voice note or bullets)**, optimised with DSPy/GEPA | Human-quality because the substance is the client's own |
| Evals | **Langfuse** (self-host or Cloud $29/mo) for traces and online LLM-judge evals; **promptfoo** in CI; Braintrust if you want a managed experiment UI | Regression gates on judge score, grounding and selection rate |
| Platforms | **Featured MCP** (official, OAuth 2.1, on the *client's* own account), plus Connectively/HARO through Featured; Qwoted = human-only lane | Official channel, no ghost accounts |
| Browser automation (fallback only) | **Stagehand** (MIT) on **Browserbase**, or **Steel** (Apache-2.0, has a human handoff tool) | Only where there is no API and the ToS allows it |
| Email (direct pitching) | **Client's own Google Workspace / Microsoft 365 mailbox through Gmail API / Microsoft Graph OAuth**, low-volume 1:1 sends; **Resend only for transactional mail**; SPF + DKIM + DMARC on the client domain | Resend and Postmark both ban cold outreach |
| Journalist data | **Featured "Journalists" search (in plan) → Muck Rack API (Premier add-on) if an agency tier justifies it → Hunter/Prospeo for email verification** | Recency of coverage beats static lists |
| Crawling | **Firecrawl** (articles, recent coverage), **Jina Reader** (single URLs), **Crawl4AI** self-hosted for bulk; Bright Data only for blocked sites | Cheap Markdown for RAG |
| SEO / backlink tracking | **DataForSEO Backlinks API/MCP** (pay per row) for product tracking; **Ahrefs MCP** (Lite $129/mo+) for internal analysis | DataForSEO is about $0.06 per 1,000 rows, with no seats |
| Authenticity QA | **No detector-loop "humanising."** Use Pangram/GPTZero at most as a final *diagnostic* that triggers "get more client input," never as an optimisation target | Platforms treat detector-tuning as bad-actor behaviour |

---

## 1. Agent frameworks

**State of play (Nov 2026).** Every major framework now speaks MCP, so the protocol matters more than the framework ([XYZ Lab, 6 Nov 2026](https://xyzlab.in/recipes/ai-agent-frameworks), secondary). Latest versions checked there: LangGraph 1.2.20, CrewAI 1.15.35, OpenAI Agents SDK 0.24.0, Claude Agent SDK 0.2.178, Pydantic AI 2.66.0, Google ADK 2.13.0, Microsoft Agent Framework 1.24.0.

| Framework | Lang | License | Strength for a PR agent | Weakness | Source |
|---|---|---|---|---|---|
| **LangGraph** | Py/TS | MIT | Strongest durability model: a checkpoint after every step, resume after a crash, waits hours for approval. Postgres checkpointer | You own idempotency: a step paused for approval reruns from the top on resume, so a write made before the pause can happen twice. Ceremony for simple agents | [shurco.ai](https://shurco.ai/guides/best-ai-agent-frameworks), [dev.to](https://dev.to/devtoaaron/openai-agents-sdk-vs-langgraph-vs-strands-compared-4dad) (secondary) |
| **OpenAI Agents SDK** | Py/TS | MIT | Lightweight loop, handoffs, guardrails, tracing | OpenAI-centric; persists sessions, not full step state | [linnify](https://www.linnify.com/ai/insights/agentic-ai-frameworks-platforms-compared) (secondary); [OpenAI docs](https://developers.openai.com/api/docs/guides/agents/sdk) |
| **Claude Agent SDK** | Py/TS | Anthropic Commercial Terms (not OSS) | Claude Code's harness: subagents, caching, compaction, file and bash tools | Claude-only; built for file and command agents more than SaaS pipelines | [builder.io](https://www.builder.io/blog/ai-agent-frameworks), [theaiengineering](https://theaiengineering.com/articles/ai-agent-frameworks) (secondary) |
| **Mastra** | TS | Apache-2.0 core (ee/ dirs separate) | Agents + typed workflows (suspend/resume) + memory + RAG + **built-in evals** + MCP + Studio. Next.js integration; runs on the AI SDK; `@mastra/claude` wraps the Claude Agent SDK | Bigger surface; storage must be configured for memory to persist | [mastra.ai](https://mastra.ai/ai-agent-framework), [vercel.com](https://vercel.com/i/ai-agent-frameworks), [npm @mastra/claude](https://www.npmjs.com/package/@mastra/claude) |
| **Vercel AI SDK 6** | TS | Apache-2.0 | `ToolLoopAgent`, tool-execution approval, full MCP, reranking. Ideal UI layer | Not a workflow, memory or evals platform by itself | [vercel.com/blog/ai-sdk-6](https://vercel.com/blog/ai-sdk-6) |
| **CrewAI** | Py | MIT | Fast role-based multi-agent prototypes | Restrictive defaults at scale | [compile7](https://compile7.org/decompile/top-ai-agent-frameworks) (secondary) |
| **Pydantic AI** | Py | MIT | Type-safe outputs, validation retries; runs durably on Temporal or DBOS | Python only | [dbggr.dev](https://dbggr.dev/articles/agent-frameworks-compared) (secondary) |

**Recommendation.** PRBot is a TypeScript/Next.js shop, so use **Mastra + AI SDK 6**. The PR pipeline is mostly a *deterministic workflow with LLM steps* (ingest → match → draft → ground → judge → approve → submit → track), not an open-ended agent. Model it as a typed workflow and keep the free-roaming agent loop for one bounded job: research the journalist and outlet. "No independent evidence shows one multi-agent design beating another on current models" ([dbggr.dev](https://dbggr.dev/articles/agent-frameworks-compared)), so don't build a crew of 6 personas.

### Durable workflows (the part PRBot most likely under-builds)
Vercel functions time out. Journalist queries have deadlines, and approvals wait on humans. You need retries, idempotency and fan-out.

| Engine | Billing | Free / entry | Fit |
|---|---|---|---|
| **Inngest** | Executions = runs × (steps + 1) | Free 50K executions/mo; Pro $99/mo for 1M; $50 per extra 1M | Calls your existing Vercel endpoints over HTTP. `step.waitForEvent()` for approvals. Best fit for a Vercel app ([aitoolbox.hk](https://aitoolbox.hk/articles/best-background-job-schedulers-2026-inngest-vs-triggerdev-vs-temporal-vs-hatchet), secondary) |
| **Trigger.dev v4** | Machine-seconds + $0.000025/run | $0 plan with $5 credits | TS tasks on managed compute, no timeouts, checkpoint-resume, idempotency keys ([trigger.dev/vs/inngest](https://trigger.dev/vs/inngest); [ondelva](https://ondelva.com/blog/2026/05/trigger-dev-vs-inngest-vs-temporal-2026), secondary) |
| **Temporal** | Actions ($50/M) + storage | Self-host MIT; Cloud greater of $100/mo or 5% | Gold standard for replay and audit; heavier ops ([upstash](https://upstash.com/blog/durable-workflow-engines-compared-every-major-option-in-2026), secondary) |
| Hatchet / DBOS / Upstash Workflow | per run / Postgres lib / per step | 1M runs free (Hatchet) | Postgres-native alternatives ([swytchcode](https://www.swytchcode.com/content/triggerdev-alternatives-for-agent-background-jobs), secondary) |

Pick **Inngest** if you stay serverless on Vercel. Pick **Trigger.dev** if browser-automation tasks run for minutes.

---

## 2. Models and cost per pitch

### Official list prices (per 1M tokens, input / output)
- **Anthropic** ([docs.claude.com pricing](https://docs.claude.com/en/docs/about-claude/pricing)): Claude Fable 5.2 $8/$40 · Opus 5.5 $4/$20 · Sonnet 5.5 $2/$10 · Haiku 5.5 $0.10/$0.50 (prompts ≤100K tokens). Cache hits: Opus 5.5 $0.20, Sonnet 5.5 $0.10, Haiku 5.5 $0.01. Batch is −50%. Claude 4.7+ tokenizer produces about 30% more tokens for the same text.
- **OpenAI** ([developers.openai.com pricing](https://developers.openai.com/api/docs/pricing)): gpt-6.2-astra $8/$40 · gpt-6.2-sol $2/$10 (cached $0.10) · gpt-6.1-terra $0.50/$2.50 (Flex) · gpt-6-luna $0.05/$0.25 (Flex). Batch −50%. Background 2h/8h windows −30%/−40%. **Self-serve fine-tuning is closed to new users** (same page). Don't plan voice cloning on OpenAI fine-tunes.
- **Google** ([Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing)): Gemini 4 Carbon/Argon $2/$10 through 30 Nov 2026, **then $4/$20 from 1 Dec 2026** · Gemini 4 Hydrogen $1.50/$7.50 · **Gemini 3.8 Flash $0.75/$3.75 through 31 Dec 2026, then $1.50/$7.50** · Gemini 3.5 Flash-Lite $0.30/$2.50. Also note **Gemini Decision 1** ($0.10/M input, zero output tokens): a purpose-built rubric and classification API. Worth testing as a cheap judge or match classifier.
- **DeepSeek** ([api-docs.deepseek.com](https://api-docs.deepseek.com/quick_start/pricing/)): deepseek-flash $0.30 in / $1.20 out at peak, half off-peak.
- **xAI Grok 4.7** $2/$6 ([llmapiguide](https://llmapiguide.com/en/posts/llm-api-pricing-comparison-nov-2026), secondary).

### OpenRouter
No token markup. 5.5% fee on purchased credits; BYOK free up to $25K/month of list-price inference, then 5% ([openrouter.ai/pricing](https://openrouter.ai/pricing), [BYOK docs](https://openrouter.ai/docs/guides/overview/auth/byok)). Automatic provider failover; conversations stay pinned to the original provider to keep the prompt cache warm; failed attempts aren't billed ([routing rebuild, 28 Oct 2026](https://openrouter.ai/blog/announcements/how-we-rebuilt-provider-routing/)). **Presets** version your model, fallback, prompt and routing config ([presets](https://openrouter.ai/blog/tutorials/presets/)). Gotcha: set `provider.require_parameters: true` when using `json_schema`, so you never fall back silently to a provider that ignores it ([hivebook](https://www.hivebook.wiki/wiki/openrouter-api-in-2026-unified-llm-gateway-across-300-models-provider-routing-model-fallbacks-byok-web-search-server-tool-response-caching-presets-management-api-keys-stripe-projects-and-audio-apis), secondary).

### Cost per pitch (my model: `03-cost-model.py`)
Assumed pipeline per submitted pitch: triage 5 candidate client matches (1.5K new + 1.5K cached tokens in, 150 out each) → 2 draft variants (2K new + 8K cached in, 700 out each) → claim-extraction and grounding check (6K in, 400 out) → cross-family judge (5K in, 500 out).

| Tier | Models | LLM $/pitch |
|---|---|---|
| Budget | GPT-6 Luna (Flex) + DeepSeek Flash + Gemini 3.5 Flash-Lite judge | **≈ $0.007** |
| **Balanced (recommended)** | Haiku 5.5 triage + **Sonnet 5.5 draft** + Haiku grounding + **Gemini 3.8 Flash judge** | **≈ $0.03** |
| Premium | Opus 5.5 draft + GPT-6.2 Sol judge | ≈ $0.06 |
| Frontier everywhere | Fable 5.2 + GPT-6.2 Astra | ≈ $0.28 |

Cost per pitch reads ≈ $0.03, while PRBot charges $2,997–$9,997/yr. **LLM cost is irrelevant; quality and acceptance rate are everything.** The real unit costs are platform subscriptions (Featured $29–$299/mo per individual seat, Team $159–$1,199/mo; [featured.com/pricing](https://featured.com/pricing)), human review time, and, if you use it, a detector call (Pangram API $0.05 per 100 words ≈ **$0.10 per 200-word pitch**, ~3× the LLM cost; [pangram.com/pricing](https://www.pangram.com/pricing)). Excluded: first-call cache-write premiums and agentic research loops (budget roughly $0.02–$0.10 extra when the agent browses an outlet).

**Model-routing rules.** (1) Never let the drafting model grade itself. Use a different family as judge. (2) Use batch and Flex for nightly re-scoring, eval runs and backlink classification (−50%). (3) Cache the client profile, voice card and evidence vault as a stable prefix. (4) Watch the 1 Dec 2026 and 1 Jan 2027 Gemini price doublings.

---

## 3. Semantic matching (query → client → angle)

**Pipeline:** query ingest → LLM extraction into a structured "need" (beat, required credentials, geography, deadline, exclusions such as "no PR firms" or "US-based only") → **hard filters in SQL** → **hybrid retrieval** (pgvector + full-text) over client *expertise atoms* (one row per credential, story, data point or opinion, not one blob per client) → **rerank** → LLM "fit + angle" classifier with a reason code → threshold.

- **pgvector on Supabase**: HNSW and IVFFlat indexes take `vector` up to **2,000 dims** and `halfvec` up to 4,000 ([pgvector limits via ragstackguide](https://ragstackguide.com/posts/best-embedding-model-for-rag/), secondary). Use 1,024-dim Voyage or Matryoshka-truncated vectors in `halfvec`.
- **Embeddings** (list prices per 1M tokens, 17 Nov 2026; [iotdigitaltwinplm leaderboard](https://iotdigitaltwinplm.com/embedding-model-leaderboard-november-2026-mteb-scores-dimensions-context-length-and-price-for-openai/), secondary; Cohere primary at [cohere.com/blog/embed-5](https://cohere.com/blog/embed-5)): OpenAI text-embedding-3-small $0.02 · **voyage-4-lite $0.02 / voyage-4 $0.06 / voyage-4-large $0.12** (32K context) · Cohere Embed 5 Fast $0.08 / Pro $0.12 (128K, shared Pro/Fast space) · Gemini Embedding 2 $0.20 ($0.10 batch) ([Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing)). Open weights: Qwen3-Embedding (Apache-2.0), BGE-M3 (MIT).
- **Rerankers**: Voyage **rerank-3** $0.05/M and **rerank-3-lite** $0.02/M, released 30 Sep 2026; Voyage reports +2.7% NDCG@10 vs Cohere Rerank v4 Pro (vendor benchmark) ([Voyage blog](https://blog.voyageai.com/2026/09/30/rerank-3/)). **Cohere Rerank 5**, 21 Oct 2026: Pro $0.05/M, Fast $0.02/M ([cohere.com/blog/rerank-5](https://cohere.com/blog/rerank-5)). Jina Reranker v3.5: 131K listwise, but **weights CC-BY-NC**, so commercial use needs the API ([futureagi](https://futureagi.com/blog/best-rerankers-for-rag-2026/), secondary). Independent test by OpenRouter: precision@1 81.0% with embeddings only → **97.8% with voyage rerank-3 / 97.1% with rerank-3-lite**, at $0.26 and $0.10 per 1,000 queries ([OpenRouter reranking post, 13 Nov 2026](https://openrouter.ai/blog/tutorials/reranking-rag/)).
- Cost: query embed ≈ $0.000006; reranking 50 candidates of ~500 tokens ≈ $0.0005. Negligible.

**Edge over PRBot:** match on *evidence atoms with outcomes*. Store every pitch's journalist, outlet, query type, selected or not, and article live. Train a lightweight selection-probability model, or simply weight the reranker output by historical acceptance per beat. That learning loop compounds; PRBot's "semantic match to profile" does not.

---

## 4. Voice and style from the client's own writing

What the research says:
- Few-shot imitation of *everyday* authors is still weak. LLMs approximate style in structured formats (news, email) but struggle with informal writing ([Wang et al., EMNLP Findings 2025](https://aclanthology.org/2025.findings-emnlp.532)). PersonalBench (Aug 2026) finds every personalisation method (few-shot, profile extraction, contrastive) scores below the real-text cross-author floor on authorship similarity (LUAR) ([arXiv 2608.19746](https://arxiv.org/abs/2608.19746)).
- Fine-tuning captures more style but costs fluency. Hypernetwork-predicted LoRA adapters gave the best trade-off ([Popp et al., WNUT 2026](https://aclanthology.org/2026.wnut-1.17.pdf)).
- DSPy **GEPA** optimises prompts against a metric and is competitive with expert prompts ([dspy.ai](http://dspy.ai/learn/optimization/optimizers/); [arXiv 2603.25169](https://arxiv.org/html/2603.25169)).

**Recommended design (substance first, style second):**
1. **Onboarding interview** (voice or text): 20–30 minutes captured once, transcribed (Gemini 3.5 Transcribe ≈ $0.005/min; [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing)), chunked into opinion and story atoms.
2. **Voice card**: extracted from 10–30 of the client's *own pre-2023* writing samples (LinkedIn posts, emails, talk transcripts). Captures sentence length, hedging, jargon, signature phrases and banned phrases. Few-shot 3–5 nearest exemplars by topic.
3. **Per-pitch "raw take" step (the moat):** a 30-second voice note or 3 bullets from the client, requested by push, Slack or SMS when a high-fit query lands. The LLM *edits and structures* the client's words rather than inventing them. A clean, explicit policy ("AI organises, human supplies the expertise") matches what Qwoted says is acceptable: brainstorming and organising thoughts is fine, while pitches must be based on real personal expertise ([Qwoted FAQ](https://www.qwoted.com/qwoted-faqs-how-to-make-the-most-of-your-account/)).
4. **Style metric** for GEPA and evals: an authorship-verification embedding similarity between draft and held-out client text, plus a judge rubric. Optional later: per-client LoRA on an open model (Qwen3-class) only for agency tiers. OpenAI self-serve fine-tuning is closed to new users.

---

## 5. Fact-grounding: no fabricated credentials

PRBot's grader checks quality. The bigger risk is a **fabricated claim**: invented titles, client counts, statistics, "featured in Forbes." Featured's AUP explicitly bans fabricating "quotes, credentials, expertise, affiliations, statistics, or facts" ([featured.com/acceptable-use](https://featured.com/acceptable-use)). Fake AI experts have reached major outlets (e.g. a likely non-existent "Dr Eleni Nicolaou" quoted 30+ times; [Pangram case study](https://www.pangram.com/blog/featured-case-study)).

Design:
1. **Evidence vault** per client in Supabase: verified credentials (LinkedIn or site crawl plus client attestation and a `verified_at` timestamp), documents, prior press, metrics with source and date. Each atom has an ID.
2. **Constrained drafting**: the model must cite `[atom_id]` after every factual sentence. Quoted opinions are tagged `[take_id]` from the client's raw take.
3. **Claim extraction → verification** (cheap model): split the draft into atomic claims and check each against its cited atom (entailment). Credential, number and outlet claims with no atom are a **hard fail**, with no auto-repair by inventing.
4. **Freshness rules**: titles and metrics older than N months require re-confirmation. Outlet name-drops ("as seen in…") must match the backlink and coverage tracker.
5. **Audit log**: store the claim → atom map with each submission (dispute defence, and needed for Featured AUP §3 human review).

Tooling: implement in Mastra workflow steps; score with Langfuse or DeepEval faithfulness and contextual-recall metrics ([dev.to comparison](http://dev.to/devtoaaron/braintrust-vs-langfuse-vs-promptfoo-vs-deepeval-llm-evals-55jc), secondary). Gemini's Decisions API / OpenAI's Decisions API are rubric-classification endpoints worth trialling for the entailment checks ([Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing); [OpenAI docs nav](https://developers.openai.com/api/docs/pricing)).

---

## 6. LLM-as-judge and eval tooling

| Tool | Model | Price | Notes |
|---|---|---|---|
| **Langfuse** | MIT core, self-host free; acquired by **ClickHouse** (16 Jan 2026) | Hobby free 50K units; **Core $29/mo** 100K units, then $8/100K; Pro $199 | Tracing, prompt management, datasets, observation-level LLM judges. Trace-level evaluators deprecated on Cloud after 16 Nov 2026 ([slancha](https://slancha.ai/langsmith-vs-langfuse-vs-braintrust), [atlan](https://atlan.com/know/ai-agent/ai-agent-evals/braintrust-vs-agent-eval-platforms/), [dev.to](https://dev.to/shubhampalriwala/best-llm-observability-tools-in-2026-tracing-evals-cost-and-prompts-compared-38d5), secondary) |
| **Braintrust** | Proprietary | Starter $0 (10K judge results, 14-day retention); **Pro $249/mo** | Best managed experiment and diff UI ([slancha](https://slancha.ai/best-llm-eval-tools), secondary) |
| **promptfoo** | MIT CLI; **joined OpenAI (announced 9 Mar 2026)**, stays open source | Free | YAML eval matrices, `llm-rubric`, GitHub Action PR gates, red-teaming ([evalshift](https://www.evalshift.dev/blog/best-llm-evaluation-tools), secondary) |
| DeepEval / Opik / LangSmith | Apache-2.0 / Apache-2.0 / proprietary | — | Alternatives |

**Eval set to build (the real IP):** 300–1,000 historical query→pitch pairs labelled with outcomes (selected / not / published). Metrics: (a) grounding pass rate (must be 100% on credentials), (b) query-compliance (answers *the* question, respects "no PR firms"), (c) voice similarity, (d) judge "would a journalist quote this?" calibrated against *actual selection*, (e) **online metric: selection rate per pitch sent**. Benchmark from Featured: about **1 in 3 human pitches selected vs 1 in 10 fully-AI pitches** ([Pangram × Featured case study](https://www.pangram.com/blog/featured-case-study)). Your north star is beating the human base rate, not the AI one.

---

## 7. Platforms: official channels first, browser automation last

**Featured MCP** (GA 7 Jul 2026): `mcp.featured.com/api/mcp`, Streamable HTTP, **OAuth 2.1, organisation-scoped, a strict subset of what the user can do in the UI**. It exposes opportunity search (journalist requests from HARO + "nine other request sources", podcasts, journalists, bylines, awards, speaking), workflows (launch requires a paid plan), connected accounts and billing. Included in plans at no separate price ([featured.com/mcp](https://featured.com/mcp), [about](https://featured.com/about), [GlobeNewswire](https://www.globenewswire.com/news-release/2026/07/07/3323391/0/en/featured-launches-an-mcp-server-bringing-ai-agents-to-pr-agencies.html)). The Journalists search returns name, email where known, beat, recent articles and **past requests** ([docs](https://featured.com/docs/search/journalists)).

**Compliance facts that should shape the product:**
- Featured AUP §3: *a qualified person must review Output for accuracy and appropriateness **before** it is published, sent to a journalist, or otherwise disseminated*; impersonation and astroturfing are banned; acting for an authorised client with disclosure is allowed ([featured.com/acceptable-use](https://featured.com/acceptable-use)). PRBot's **autonomous-send-by-default via its own accounts** looks hard to square with this. A better product makes "client one-tap approve" the default and connects the **client's own** Featured account over MCP OAuth.
- Featured scores every pitch across Featured/HARO/Connectively with Pangram. **35% of 2,500+ journalists opt to not receive fully-AI pitches** (opt-in setting); 21% of 1.39M pitches were flagged fully AI; banned accounts are 3.6× likelier to have an AI-flagged pitch ([Pangram case study](https://www.pangram.com/blog/featured-case-study)).
- **Qwoted bans AI-generated pitches** and pitching its requests off-platform; it uses Pangram plus moderators and has banned hundreds of agencies and "experts" ([Code of Conduct, 6 Oct 2026](https://www.qwoted.com/code-of-conduct/), [Community Guidelines](https://www.qwoted.com/qwoted-community-guidelines), [Press Gazette, 27 Jul 2026](https://pressgazette.co.uk/news/journalist-response-platform-plays-whack-a-mole-against-ai-deluge-of-pr-content)). Treat Qwoted as a *human-written lane*: the agent only finds and alerts; the client writes.
- Other MCP feeds: **Medialyst** `list_journalist_requests` (free on every plan) and an Apify Journalist Request Finder ([prnews.io](https://prnews.io/blog/pr-tools-with-mcp.html), secondary).

**Browser automation** (only for sources with no API whose terms allow automation):

| Tool | Type | Price | Notes |
|---|---|---|---|
| **Playwright / Playwright MCP** | Library / MCP, Apache-2.0 | Free | Deterministic scripts ([hotfixdaily](https://hotfixdaily.com/guides/browser-automation-for-ai-agents), secondary) |
| **Stagehand** | SDK, MIT | Free (pay model + host) | `act`/`observe`/`extract` mixed with code; fewer tokens than pure agents ([adscrawl](https://blog.adscrawl.net/top-10-browser-automation-sdk-ai-agents-2026?lang=en), secondary) |
| **Browserbase** | Hosted browsers | Free 1 h; Developer $20/mo (100 h, then $0.12/h); Startup $99/mo | Contexts persist logins; session replay; hosted MCP ([indexagentica](https://indexagentica.com/compare/cloud-browsers-for-agents/), secondary) |
| **Steel** | Apache-2.0 browser API + cloud | Launch PAYG $0.10/browser-h, CAPTCHA $3/1K; Scale $250/mo | `steel_session_handoff` lets a human take over login or payment ([browser-use.com](https://browser-use.com/posts/best-cloud-browser-mcp-servers), secondary) |
| **Browser Use** | MIT agent + cloud | About $0.02–$0.06/browser-h (sources differ) | Goal-driven; less predictable ([aiidelist](https://aiidelist.com/blog/browser-agent-infrastructure-comparison), [browser-use.com](https://browser-use.com/posts/best-browser-infrastructure-for-ai-agents), secondary) |

Rule: script with Playwright and Stagehand, record every session, and never automate a platform whose ToS forbids it (Qwoted's "unlocking requests without pitching = scraping" clause, for example).

---

## 8. Email infrastructure for direct journalist pitching

**Hard constraint:** **Resend prohibits "unsolicited messages of any kind, including cold outreach, purchased lists, or scraped contact data"**, requires complaints below 0.08% and bounces below 4%, and may shut accounts down without warning ([resend.com/legal/acceptable-use](https://resend.com/legal/acceptable-use); [Resend on X, 2 Nov 2026](https://x.com/resend/status/2117261541745873157)). **Postmark** requires permission-based lists and bans purchased or unsolicited mail ([inboxproof](https://inboxproof.email/blog/postmark-for-cold-email), secondary). Keep Resend for transactional mail (sign-ups, approvals, digests to clients). It has an official MCP at `mcp.resend.com/mcp` ([resend.com](https://resend.com/)).

**Mailbox-provider rules** (Gmail/Yahoo enforced since Feb 2024; Microsoft Outlook.com for >5K/day since 2025): SPF + DKIM + DMARC (p=none minimum) with From alignment for bulk senders; one-click unsubscribe (RFC 8058) on marketing mail; spam rate under 0.3% (target <0.1%); valid PTR ([dmarcplus](https://dmarcplus.com/blog/email-sender-requirements-google-yahoo-microsoft/), [reacit](https://reacit.com/guides/gmail-yahoo-outlook-bulk-sender-requirements), secondary; Google's own [sender guidelines](https://support.google.com/a/answer/81126)).

**Recommended for a PR agent:** journalist pitches are **1:1, low-volume and personal**. Send them **from the client's (or agency's) own Workspace/M365 mailbox via Gmail API / Microsoft Graph with OAuth**, at human cadence (≤20–30 a day per mailbox, inferred best practice), with reply tracking through the same API. Authenticate the client domain (SPF/DKIM/DMARC). Skip open-pixel tracking (journalists notice; it also hurts deliverability). Honour opt-outs globally across all clients. Get legal review per region (CAN-SPAM, GDPR/PECR); not researched here.

**Instantly / Smartlead** (both: unlimited mailboxes and warm-up on every plan; Instantly Growth $47/mo, 5K emails; Smartlead Base $39/mo, 6K sends; [growigami](https://growigami.com/compare/instantly-vs-smartlead), secondary) are built for sales sequences across secondary domains and warm-up pools. Warm-up scores don't reliably predict inbox placement ([vantaige](https://vantaige.io/blog/smartlead-vs-instantly-cold-email-2026), secondary). For journalists, sequence-blasting is the fastest way to get a client's domain and name blacklisted by the press. Use them at most for podcast and guest-post outreach with care, not for journalist pitching.

---

## 9. Journalist contact enrichment

| Source | What | Price | Notes |
|---|---|---|---|
| **Featured Journalists search** | Bio, beat, recent articles, **past source requests**, email where known | In Featured plan | Best "what will they ask next" signal ([docs](https://featured.com/docs/search/journalists)) |
| **Muck Rack** | Gold-standard profiles, AI Media List Builder | Licence reported ~$5K–$25K+/yr (median ~$13K); **API is a Premier add-on**, tiered annually | ([muckrack.com/pr-software/api](https://muckrack.com/pr-software/api); [presspilot](https://www.presspilot.io/journalist-database), secondary) |
| **Hunter** | Domain search, email patterns, verifier | Free; Starter ~$34/mo annual; Growth ~$104/mo | Good for outlet domains; verification 0.5 credit ([arrel.ai](https://arrel.ai/compare/prospeo-vs-hunter), secondary) |
| **Prospeo** | Verified emails, 1 credit only when found | Credit plans (live pricing in app) | Weekly refresh (vendor claim) ([arrel.ai](https://arrel.ai/compare/prospeo-vs-hunter), secondary) |
| **Apollo** | 240M contacts, sales workspace | from ~$49/seat/mo | Sales-oriented; API rate limits ([leadocean](https://leadocean.io/blog/apollo-vs-prospeo), secondary) |
| **Clay** | Waterfall over 150+ providers + research agent | from ~$167/mo | Great for building lists, overkill for 1:1 ([leadocean](https://leadocean.io/blog/clay-vs-prospeo); [kustiq](https://kustiq.com/blog/hunter-io-alternatives), secondary) |

**Recommended:** recency-first. Crawl each journalist's last 10–20 bylines (Firecrawl) → summarise beat and angle → verify the email (Hunter) only when you will actually pitch. Freelancers are the gap in every database. Respect Featured's AUP on not harvesting or redistributing journalist data.

---

## 10. Scraping and crawling

| Tool | Price | Use |
|---|---|---|
| **Firecrawl** | Free 1K credits/mo; Hobby $19 (5K); **Standard $99 (100K)**; 1 credit/page, +4 for JSON; AGPL-3.0 core; hosted MCP | Crawl outlet and journalist pages, client sites ([kb-builder](https://kb-builder.com/alternatives/firecrawl), [parallel.ai](https://parallel.ai/articles/best-web-extraction-apis), secondary) |
| **Jina Reader** | `r.jina.ai/` prefix; billed per output token; 10M free tokens are non-commercial; packs $50/1B tokens; no anti-bot | Single URLs into RAG ([crawlfolio](https://crawlfolio.com/best-web-scrapers-for-llms/), [crawlbase](https://crawlbase.com/blog/firecrawl-alternatives/), secondary) |
| **Crawl4AI** | Apache-2.0, self-host free; Cloud from $10/mo | Bulk crawling without per-page fees ([parallel.ai](https://parallel.ai/articles/firecrawl-alternatives), secondary) |
| **Apify** | Free $5/mo usage; Starter $19; 88K+ Actors | Ready-made scrapers (incl. a journalist-request finder) ([spider.cloud](https://spider.cloud/blog/best-firecrawl-alternatives/), secondary) |
| **Bright Data** | Web Unlocker $1.50/1K successful requests; 5K free/mo via MCP | Blocked sites only ([dexto](https://www.dexto.ai/blog/best-web-scraping-apis-for-ai-agents), secondary) |
| Parallel Extract | $1/1K pages | Search + read in one call (vendor-written comparison) |

---

## 11. MCP servers worth wiring in

| MCP | Endpoint / install | Access | Use in product |
|---|---|---|---|
| **Featured** | `mcp.featured.com/api/mcp` | OAuth 2.1, per org, included in plan | Query feed, journalist intel, workflows ([featured.com/mcp](https://featured.com/mcp)) |
| **Ahrefs** | `api.ahrefs.com/mcp/mcp` (`?tools=` to pick groups) | **Lite $129/mo+**; API units 200K/mo (Lite) → 2M (Advanced) | DR, backlinks, referring domains, Brand Radar (AI visibility) ([docs.ahrefs.com/mcp](https://docs.ahrefs.com/en/mcp), [help: API v3](https://help.ahrefs.com/en/articles/6559232-about-api-v3), [pricing](https://ahrefs.com/pricing)) |
| **DataForSEO** | `mcp.dataforseo.com/v3/mcp` or `npx dataforseo-mcp-server@latest` (v3: 4 tools: docs index/search + `api_request`) | PAYG, $50 min top-up; **Backlinks $0.024/task + $0.000036/row** (≈$0.06 per 1K rows); $100/mo minimum removed 1 Jul 2026 | Production backlink, DR and live-link verification at per-row cost ([dataforseo backlinks pricing](https://dataforseo.com/pricing/backlinks/backlinks), [GitHub](https://github.com/dataforseo/mcp-server-typescript/), [pricing update](https://dataforseo.com/update/pricing-update-in-dataforseo-apis)) |
| **Resend** | `mcp.resend.com/mcp` | API key | Transactional mail only ([resend.com](https://resend.com/)) |
| **Gmail / Microsoft Graph** | Build your own tool over the Gmail API / Graph with per-client OAuth | Google/Microsoft OAuth verification required for restricted scopes | Direct 1:1 pitching + reply detection (not verified here whether an official hosted Gmail MCP exists; build the tool yourself) |
| **Browserbase / Steel / Playwright MCP** | see §7 | — | Fallback automation |
| **Firecrawl MCP**, **Bright Data MCP** | hosted | — | Research agent |
| **Pangram MCP / API** | included from $20/mo; API $0.05/100 words | — | Diagnostic only (see §12) ([pangram.com/pricing](https://www.pangram.com/pricing)) |
| Medialyst | `list_journalist_requests` | free on every plan | Extra query feed ([prnews.io](https://prnews.io/blog/pr-tools-with-mcp.html), secondary) |

Use **DataForSEO** for the customer-facing backlink tracker (unit economics), and keep Ahrefs for internal and agency analysis or as a premium "Ahrefs DR" display if customers demand that brand.

---

## 12. AI detection journalists actually use, and the honest way to be "human quality"

- **Pangram**: integrated into **Featured, HARO, Connectively** (journalists see a colour-coded score and can opt to block fully-AI pitches) and **Qwoted** (a "Check for AI" button for journalists and a pre-send check for experts) ([BusinessWire, Sep 2025](https://www.businesswire.com/news/home/20250915315368/en/AI-Transparency-Company-Pangram-Integrated-into-Two-Leading-News-Source-and-Resource-Platforms); [Newsworthy, Aug 2026](https://www.newsworthy.ai/news/202608132765/one-in-three-journalists-now-filter-out-ai-written-pitches-says-featured-ceo-brett-farmiloe); [Qwoted help](https://intercom.help/qwoted/en/articles/10281612-checking-pitches-for-ai)). Pangram 4 (Jul 2026): 0.0041% FPR on 1M human docs; catches 98.83% of output from 13 commercial "humanizer" tools; separates AI-edited text from mixed human/AI text ([Pangram 4 launch](https://www.pangram.com/blog/introducing-pangram-4), [model card](https://www.pangram.com/research/model-card/pangram-4)). Also used by Press Gazette's "Made by Humans" newsroom tool ([Press Gazette, Sep 2026](https://pressgazette.co.uk/news/press-gazette-launches-newsroom-tool-to-stop-ai-fakes-before-publication/)). Caveat: Pangram itself advises caution on very short and template-based text, which describes many pitches ([Media Morpheus analysis](https://mediamorpheuspress.com/blog/how-many-expert-pitches-are-written-by-ai), secondary).
- **GPTZero**: Model 5.0b (4 Nov 2026); integrated in **AP Verify** for newsroom text checks; Chrome extension auto-scans Gmail; acquired by Superhuman (2026) ([release notes](https://gptzero.me/news/ai-detection-model-api-updates), [AP Verify case](https://gptzero.me/news/ap-verify), [PCWorld](https://www.pcworld.com/article/3278225/gptzero-review.html)). Its vendor benchmarks claim it beats Pangram 4 ([gptzero.me vs Pangram](https://gptzero.me/news/gptzero-vs-pangram)). Treat both vendors' head-to-heads as marketing.
- Qwoted warns that "even a quick grammar fix can trigger AI detection" ([Qwoted tips](https://intercom.help/qwoted/en/articles/6729358-tips-for-experts-crafting-a-pitch-in-qwoted)). Its CEO says the people who use the detector on the pitching side are "bad actors who… keep tweaking it until they get a 100% human score" ([Press Gazette](https://pressgazette.co.uk/news/journalist-response-platform-plays-whack-a-mole-against-ai-deluge-of-pr-content)).

**Product stance (not evasion):**
1. **Never** run a generate → detect → paraphrase loop to beat detectors. It is detectable (humanizer recall ~99%), violates platform rules, and gets accounts banned.
2. Make the *substance* human: the client's raw take (voice note or bullets), their real stories and numbers from the evidence vault, and their real voice exemplars. The model's job is **selection, structure, compression and compliance** with the query.
3. **Edit-distance policy**: the final pitch should preserve a high share of the client's own phrasing on opinion sentences. Measure it and show it to the client.
4. Platform-aware lanes: **Qwoted = human-written** (agent alerts plus a briefing pack only); **Featured/HARO = AI-assisted with mandatory human approval** (AUP §3), disclosed where required; **direct email = client-sent from their mailbox**.
5. If you run a detector at all, run it once on the *approved* text as a signal to ask the client for more input. Never use it as an objective.
6. Sell the honest metric: selection rate vs the platform's human base rate (~1 in 3 on Featured).

---

## 13. Reference architecture

```
                        ┌───────────────────────── Next.js on Vercel (AI SDK 6 UI) ─────────────────────────┐
 Client app / Slack ◀──▶│  Onboarding interview · Evidence vault UI · One-tap approve · Raw-take voice notes │
                        └───────────────┬───────────────────────────────────────────────┬────────────────────┘
                                        │ events                                         │ approvals (waitForEvent)
                                        ▼                                                ▼
 ┌──────────── Durable orchestration: Inngest (or Trigger.dev v4) ── idempotency keys per (query, client) ────────────┐
 │                                                                                                                    │
 │ 1 INGEST (cron 5–15 min) ── Featured MCP (client OAuth) · Medialyst MCP · own-inbox HARO digests (Gmail API)       │
 │                      └─▶ normalise → dedupe → extract "need" JSON (Haiku 5.5 / GPT-6 Luna)                         │
 │ 2 MATCH ── SQL hard filters → pgvector halfvec + FTS hybrid over client evidence atoms → Voyage rerank-3-lite      │
 │         └─▶ fit+angle classifier (cheap model or Gemini Decisions) → threshold, deadline-aware priority            │
 │ 3 RESEARCH (bounded agent, Mastra) ── Firecrawl/Jina: journalist's last bylines, outlet style, Featured past reqs  │
 │ 4 RAW TAKE ── push to client: "30-sec voice note?" (fallback: evidence-only draft flagged lower confidence)        │
 │ 5 DRAFT ── Sonnet 5.5 / GPT-6.2 Sol via OpenRouter preset; cached prefix = voice card + exemplars + vault         │
 │         └─▶ every factual sentence cites [atom_id]/[take_id]                                                       │
 │ 6 GROUND ── claim extraction → entailment vs atoms → HARD FAIL on unsupported credential/number/outlet             │
 │ 7 JUDGE ── different family (Gemini 3.8 Flash): query-compliance, quotability, voice-sim, length, red flags        │
 │ 8 APPROVE ── client/agency human review (required by Featured AUP §3) — one tap, edit inline                       │
 │ 9 SUBMIT ── Featured MCP / platform UI on client's own account │ direct email via client mailbox (Gmail/Graph)    │
 │            Browser fallback only where ToS allows: Stagehand on Browserbase/Steel, recorded sessions               │
 │10 TRACK ── selection status · article live (Firecrawl/Featured media mentions) · backlinks + DR (DataForSEO)       │
 │         └─▶ outcome labels feed matcher weights + eval set                                                         │
 └────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┘
        │                         │                               │                                │
        ▼                         ▼                               ▼                                ▼
 Supabase Postgres         OpenRouter (presets,           Langfuse (traces, online       PostHog (product) · Sentry
 (+pgvector, RLS per       fallbacks, BYOK) →             judges, datasets) + promptfoo   (errors) · Stripe (billing)
 client, audit log of      Anthropic / OpenAI /           in CI (PR gates on grounding,   · Resend (transactional
 claim→atom maps)          Google / DeepSeek              judge score, voice-sim)         only)
```

**Key design choices vs PRBot**
1. **Client-owned accounts and mailboxes via OAuth/MCP**, not hidden house accounts. This lowers ban risk and matches Featured's impersonation and disclosure rules.
2. **Human approval as the default**, made nearly frictionless (mobile one-tap, deadline countdown). Autonomous mode only for low-risk, pre-approved answer templates the client wrote.
3. **Evidence-vault grounding with hard fails**, not "bounded repair."
4. **Outcome-learning loop**: selection and publication labels drive matching and evals.
5. **Authenticity by input**, not by evasion.

---

## 14. Open questions / not verified
- Whether HARO/Connectively expose submission APIs beyond Featured's MCP. Featured says Connectively "offers an API for publishers" ([about](https://featured.com/about)); the source-side submission surface through MCP was not enumerated (tool names are discoverable only over the protocol; [mcp.md](https://featured.com/mcp.md)).
- Whether an official hosted Gmail MCP exists; recommendation is to build on the Gmail API.
- Exact per-mailbox safe send volumes for journalist 1:1 email (the ≤20–30/day figure is an inferred best practice, not a sourced rule).
- Legal review of CAN-SPAM, GDPR/PECR and FTC disclosure rules for AI-assisted pitches was not researched.
- Several prices come from secondary comparison sites (marked). Primary-verified: Anthropic, OpenAI, Gemini, DeepSeek, OpenRouter, Featured, Pangram, Resend AUP, Ahrefs, DataForSEO, Cohere, Voyage.

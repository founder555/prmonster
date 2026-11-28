# 18 — StaRouter: our own LLM layer (built 19 Nov 2026)

**Decision (Sam, 19 Nov 2026):** when the PR app build starts, every LLM call goes through StaRouter. Sam built it on the same day in Lovable, and it is already live in Goose.

## What it is
StaRouter is a private, OpenAI-compatible AI router on Lovable Cloud. It sends every model call through Lovable's built-in AI gateway, so usage comes out of Sam's Lovable workspace credits (about 1.8K banked plus the monthly allowance, which mostly goes unused). One API reaches OpenAI, Google and Anthropic models. Claude's `/v1/messages` format is translated to Chat Completions automatically.

- **Base URL:** `https://starouter.lovable.app/api/public/v1` (works once published)
- **Auth:** `sr_live_` / `sr_test_` keys, one project per app. Only a hash of each key is stored.
- **Endpoints:** `/chat/completions` (streaming, tools, JSON schema, vision), `/models`, `/embeddings`, `/images/generations`, `/usage`, `/health`
- **Client:** `starouter-client.ts` with `chat()`, `stream()`, `preset()` and `usage()`. The official OpenAI SDK also works by changing only the base URL and key.

## Routing
- **Aliases:** fast, balanced, smart, vision, long, json, ping, plus `auto`. Auto mode routes by fixed rules, with no extra AI call, so choosing a model costs nothing.
- **Reliability:** an ordered fallback chain per alias, retries with backoff, a timeout, and a circuit breaker that skips a failing model for 5 minutes.
- **Cost guard:** a request over budget is downgraded to a cheaper alias, and the response carries the headers `x-starouter-model` and `x-starouter-downgraded`. A "never downgrade" switch is on for draft-pitch and fact-check, which return 402 instead, so pitch quality never drops silently.
- **Presets** already seeded for the PR app: `triage-request` (beat, urgency and fit as JSON), `draft-pitch` (only the expert's own transcript sentences), `fact-check` (claims labelled supported, unsupported or contradicted), `summarize`, `extract-entities`, `translate`.

## Controls (kept lean for internal use)
- Monthly credit budget per project, a global workspace cap, a requests-per-minute limit per key, one-click revoke, and a "Pause all AI" kill switch.
- A cache for exact repeats at temperature 0, kept 24 hours, at zero credits on a hit. Streaming requests skip the cache.
- Overview page: credits by project and by model, requests per day, error rate, p95 latency, cache savings and downgrades. A banner shows at 80% of a cap.
- Left out on purpose: TPM limits, CORS and IP allowlists, key expiry, rotation grace periods, audit log, semantic cache and email alerts.

## Verified costs (Step 1 self-test; estimates matched the actual charges)
| Model | Tokens in / out | Credits |
|---|---|---|
| gemini-3.1-flash-lite | 9 / 2 | 0.0000105 |
| gpt-6-luna | 19 / 5 | 0.0000088 |
| claude-haiku-4-5 | 17 / 10 | 0.000134 |

Claude Haiku cost about 15x more per call, so `fast` prefers Gemini flash-lite or GPT-6 Luna. GPT-6 Astra can't do tool calls through the Chat Completions endpoint and is kept out of tool-using aliases.

## How it changes the stack
- The triage, drafting, fact-check, translation and embedding rows of the free-first stack now go through StaRouter. Groq free, Workers AI, OpenRouter and credits on Bedrock or Azure stay as backups outside it.
- The Cloudflare Workers backend calls StaRouter with an `sr_live_` key stored as a Worker secret. Never call it from the browser.
- Model spend for the first clients is likely covered by the unused Lovable credits, which brings the €0–10/month target closer. This is inferred and needs checking against real per-pitch usage once the build starts.

## Risks and checks
- **Lovable terms:** they ban offering the Services to third parties on a service-bureau basis. AI features inside our own deployed app are the gateway's intended use. Never resell StaRouter access or expose it as a public API.
- **Lock-in:** if Lovable changes its pricing or gateway, keep a direct-provider fallback ready (OpenRouter or provider keys in a Worker) behind the same OpenAI-compatible interface.
- **Privacy:** prompts pass through Lovable to OpenAI, Google and Anthropic. Before launch, check the data-processing terms (DPA) and regions for client data and voice transcripts. Prompt logging stays off by default.
- **Agent tools burn credits:** Goose sends a large system prompt and tool list on every turn. Give each agent its own project and budget.

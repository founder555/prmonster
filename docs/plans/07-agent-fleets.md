# 07 — Agent fleets, agent computers, browser agents (L1–L3)
*Compiled 19 Nov 2026. Builds on 03-agent-stack.md (not repeated). Free/OSS-first. Facts verified against official pages where marked ✅; ⚠️ = not verified this run.*

## L1 — Agent fleets & orchestration

**Bottom line.** 03 already picked Mastra + AI SDK 6 with Inngest/Trigger.dev. Keep that. What's new here: (a) **AutoGen is archived**, so don't use it; (b) **A2A is now the standard way for agents to talk to each other**, which opens a channel no PR tool uses; (c) the "fleet" should be **one durable workflow with specialist steps**, not a chatty crew. Versions below were read from PyPI/npm on 19 Nov 2026 ✅.

### Frameworks & protocols (status checked 19 Nov 2026)

| Tool | Lang | Licence | Latest release (date) | Status / note | Free? | Source |
|---|---|---|---|---|---|---|
| LangGraph | Py / TS | MIT | 1.2.23 (19 Nov 26); JS 1.7.5 | Production/Stable. Best checkpoint/resume model | OSS free; LangSmith/Platform paid | https://pypi.org/project/langgraph/ |
| CrewAI | Py | MIT | 1.15.43 (19 Nov 26) | Active; role-based crews; AMP cloud is paid | OSS free | https://pypi.org/project/crewai/ , https://github.com/crewAIInc/crewAI |
| **AutoGen (Microsoft)** | Py | MIT | 0.7.5 (30 Sep 25) | ⛔ **ARCHIVED**: README says "no longer maintained, no security fixes", migrate to Microsoft Agent Framework | — | https://github.com/microsoft/autogen |
| Microsoft Agent Framework | Py / .NET | MIT | 1.26.0 (12 Nov 26) | AutoGen + Semantic Kernel successor; graph workflows | OSS free | https://pypi.org/project/agent-framework/ |
| AG2 (community AutoGen fork) | Py | Apache-2.0 | 1.3.2 (15 Nov 26) | Active, Production/Stable. Not the same as the archived Microsoft repo | OSS free | https://pypi.org/project/ag2/ |
| OpenAI Agents SDK | Py / TS | MIT | Py 0.25.0 (18 Nov 26); JS 0.22.0 | Still 0.x (API can still break). Handoffs, guardrails, works with any provider | OSS free | https://pypi.org/project/openai-agents/ |
| Google ADK | Py / TS / Java / Go | Apache-2.0 | Py 2.14.1 (12 Nov 26); JS 2.5.0 | Active; built-in A2A support; Sequential/Parallel/Loop agents | OSS free | https://pypi.org/project/google-adk/ |
| **Mastra** (03's pick) | TS | Apache-2.0 core (`ee/` separate) | 1.85.0 (19 Nov 26) | Very active | OSS free | https://www.npmjs.com/package/@mastra/core |
| VoltAgent | TS | MIT | 2.11.1 (4 Nov 26) | Mastra alternative with an observability console | OSS free | https://www.npmjs.com/package/@voltagent/core |
| Agno | Py | Apache-2.0 | 3.2.1 (17 Nov 26) | Fast agents + AgentOS runtime; Production/Stable | OSS free | https://pypi.org/project/agno/ |
| Letta (ex-MemGPT) | Py | Apache-2.0 | 0.34.12 (12 Oct 26) | Stateful agents with self-editing long-term memory; a server you run | OSS free; Letta Cloud paid | https://pypi.org/project/letta/ |
| smolagents (Hugging Face) | Py | Apache-2.0 | 1.26.0 (29 May 26) | ⚠️ No release in ~6 months, so momentum is slowing. Code-writing agents | OSS free | https://pypi.org/project/smolagents/ |
| Pydantic AI | Py | MIT | 2.71.0 (19 Nov 26) | Typed outputs; runs durably on Temporal/DBOS | OSS free | https://pypi.org/project/pydantic-ai/ |
| CAMEL | Py | Apache-2.0 | 0.2.90 (22 Mar 26) | ⚠️ No release for 8 months; research use | OSS free | https://pypi.org/project/camel-ai/ |
| **A2A protocol** | spec + SDKs | Apache-2.0 | a2a-sdk 1.3.1 (17 Nov 26) | Now under the **Agentic AI Foundation (AAIF)**. JSON-RPC 2.0/HTTPS, Agent Cards for discovery, SSE streaming, async push, long-running tasks; agents stay "opaque" | free | https://github.com/a2aproject/A2A , https://a2a-protocol.org |

**Durable execution (beyond 03's Inngest/Trigger.dev/Temporal):**

| Engine | Licence | Latest | Note | Source |
|---|---|---|---|---|
| DBOS Transact | MIT | 3.6.0 (17 Nov 26) | A durable-workflow *library* on the Postgres you already have (Supabase). No extra server. Strongest free/OSS fit | https://pypi.org/project/dbos/ |
| Hatchet | MIT (SDK) | 1.46.0 (13 Nov 26) | Postgres-backed queue + DAGs; self-host or cloud | https://pypi.org/project/hatchet-sdk/ |
| Temporal | MIT | py 1.36.1 (14 Nov 26) | Gold standard; heavier ops | https://pypi.org/project/temporalio/ |
| Restate | ⚠️ **BSL 1.1** (server) | sdk 1.5.4 (17 Nov 26) | Source-available, *not* OSS. Check the hosting clause before selling it as a service | https://github.com/restatedev/restate |

### What it means for us
- **Do not build on AutoGen.** If a template or tutorial uses `autogen`, swap it for AG2 or Microsoft Agent Framework.
- **Free/OSS stack that is still powerful:** Mastra (TS) for agents → **DBOS or Inngest** for durability on Supabase Postgres → **A2A** at the edges (expert-facing and journalist-facing agents) → MCP for tools (Featured MCP, crawlers, DataForSEO). Cost: $0 in licences.
- **Python sidecar if needed** (research/eval jobs): Pydantic AI or LangGraph + DBOS. Skip CrewAI/AG2 "chat-room" designs for the core loop: they are non-deterministic, hard to audit, and the AUP needs an audit trail.

### Fleet design (specialists as durable steps, plus a few true agents)
```
            ┌────────── Event bus (Inngest/DBOS queues; one run per query×client) ──────────┐
 SCOUT ×N  → DEDUPE/NORMALISE → MATCHER → (gate: fit≥τ & deadline OK & no conflict) → INTERVIEWER
 (per feed;  (embed+cluster      (hybrid    ↓                                              (asks the expert by
  cron/push)  same query on       search+   ARBITER: which client gets which query          WhatsApp/voice for a
              5 boards)           rerank)   (agency mode, no self-competition)              30-s raw take; waitForEvent)
                                                                                                ↓
 TRACKER ← SUBMITTER (official API/MCP; browser only if ToS allows) ← APPROVAL (client one-tap) ← COMPLIANCE ← FACT-CHECKER ← WRITER
 (placement,  (idempotency key per query×client)                        (Art 50 label, AUP,     (claim↔evidence   (voice card +
  link, AI-                                                              platform AI-policy,     vault; blocks     raw take; no new
  citation)                                                              GDPR lawful basis)       unsupported)      facts allowed)
```
- **Deterministic step vs agent:** Scout, Dedupe, Matcher, Compliance and Submitter are *deterministic code with LLM calls*. Only **Researcher** (journalist and outlet background), **Interviewer** (a short back-and-forth with the expert) and **Writer** get an agent loop, each with a step and token budget.
- **Every side effect gets an idempotency key** (`query_id:client_id:action`), because a resumed LangGraph/Mastra step re-runs from the top (see 03 §1).
- **Separate judge family:** the Fact-checker and Compliance checks run on a different model vendor from the Writer.
- **Deadline is a first-class field:** each run has `deadline_at`; the scheduler drops a run, or downgrades it to "alert only", when time to the deadline is shorter than the expert's median reply time.

### Novel features no PR tool ships (L1)
1. **"Expert-as-an-Agent" via A2A Agent Cards.** Publish a signed A2A Agent Card for each verified expert (`/.well-known/agent-card.json` on our domain). Journalist-side AI tools and newsroom research agents can then *query the expert directly*: "what's your view on X?", "send a verified bio and headshot". The answer comes from the expert's approved evidence vault, and anything new triggers expert approval. This turns pitching from push into **pull**. HARO, Qwoted, Featured and PRBot are all push-only.
2. **Journalist "editor twin" red-team.** Before a pitch reaches the client for approval, a critic agent conditioned on that journalist's last ~20 articles and past requests (Featured Journalists search) scores *"would this reporter quote this?"* and returns one specific fix. We log its prediction against the real outcome (picked or not) and calibrate it weekly, so pick-probability becomes a measured number, not a vibe.
3. **Fleet-level arbitration (agency mode).** One Arbiter decides which single client is best for a query, so an agency never pitches 4 of its own clients against each other. It also enforces per-journalist frequency caps across all clients (journalist goodwill is a shared resource). Nobody does cross-client conflict control today.
4. **Provenance manifest per pitch.** The durable run log already records every step, so we emit a compact, hash-chained manifest: each sentence → the voice-note timestamp or evidence doc it came from → approver and time. A journalist or platform can verify "expert-authored, AI-organised" in one click. This is a real answer to Featured's AUP §3 and the Qwoted bans, not just a claim.
5. **Deadline-aware pre-emption.** A single scheduler ranks the whole fleet's queue by `expected value = P(pick) × outlet value / time-to-deadline`. It interrupts lower-value drafting when a hot, high-DR query lands, and holds an expert's attention budget (max N asks a day) so they don't burn out.

## L2 — Agents with their own computers (sandboxes, VMs, cloud browsers)

**Bottom line.** Two jobs need "a computer": (1) **a code sandbox**, so agents can crunch data and build original stats and charts for pitches; (2) **a persistent, logged-in browser per client**, used only where no API exists and the ToS allows it. Free/OSS-first: **self-host Steel Browser (Apache-2.0) on Fly Machines or Hetzner** for browsers and **E2B (Apache-2.0)** for code. Burst to managed tiers only when needed. Prices below were read from official pricing pages on 19 Nov 2026 ✅.

### Code sandboxes / micro-VMs

| Tool | Licence | Free tier | Paid price | Status (19 Nov 26) | Source |
|---|---|---|---|---|---|
| **E2B** | Apache-2.0 (SDK + infra, Firecracker) | Hobby: **$100 one-time credit**, 1-h sessions, 10 concurrent, no card | Pro **$150/mo** + usage; 2 vCPU ≈ $0.000028/s (~$0.10/h) + 4 GiB ≈ $0.065/h; sessions up to 24 h | Active; self-hostable infra repo | https://e2b.dev/pricing , https://github.com/e2b-dev/infra |
| **Daytona** | AGPL-3.0 (last public code) | **$200 free compute**; up to $50K startup credits | vCPU $0.0504/h, RAM $0.0162/GiB-h, 5 GiB disk free; Windows/macOS sandboxes available | ⚠️ **Public repo ARCHIVED 3 Oct 2026**: "As of June 2026, core development has moved to a private codebase… no further updates". Managed service only; self-host = frozen fork | https://www.daytona.io/pricing , https://github.com/daytonaio/daytona |
| **Modal Sandboxes** | Proprietary | Starter **$30/mo free credit** (recurring) | Sandboxes billed at 3× (non-preemptible): $0.00003942/core-s (~$0.14/core-h), $0.00000667/GiB-s; Team $250/mo | Active. Note: since 1 Sep 2026, Model API tokens are not covered by free credit | https://modal.com/pricing |
| **Vercel Sandbox** | Proprietary | Hobby: 5 active-CPU h, 420 GB-h RAM, 5,000 creations/mo | $0.128/active-CPU-h, $0.0212/GB-h; Pro uses the $20/mo credit | Active; regions include **arn1 Stockholm** (EU). Same platform as PRBot's stack | https://vercel.com/docs/vercel-sandbox/pricing |
| **Cloudflare Sandboxes / Containers** | Proprietary (SDK open) | None on Workers Free | Workers Paid **$5/mo** includes 375 vCPU-min, 25 GiB-h RAM; then $0.00002/vCPU-s | Active (docs updated 13 Nov 26); snapshots free in beta | https://developers.cloudflare.com/containers/pricing/ , https://developers.cloudflare.com/sandbox/ |
| **Fly Machines** | Proprietary (platform) | No free tier; no platform fee | shared-1x 256 MB **$2.19/mo**, 2 GB $13.39/mo, per-second billing; stopped = $0.15/GB rootfs; egress $0.02/GB EU | Active; good host for self-hosted Steel/Playwright | https://fly.io/docs/about/pricing/ |
| **Hyperbrowser sandboxes** | Proprietary | 5,000 credits ($5) | $0.045/vCPU-h + $0.015/GiB-h | Active | https://www.hyperbrowser.ai/pricing |
| **Self-host:** Firecracker / microsandbox | Apache-2.0 | $0 | your server | Active | https://github.com/firecracker-microvm/firecracker , https://github.com/microsandbox/microsandbox |

### Cloud browsers for agents

| Tool | Licence | Free tier | Paid price | Status / notable | Source |
|---|---|---|---|---|---|
| **Browserbase** | Proprietary (Stagehand MIT) | 1 browser-h, 3 concurrent, 15-min sessions, 1K Search + 1K Fetch calls, $5 model tokens | Developer **$20/mo** (100 h, then $0.12/h, captcha); Startup **$99/mo** (500 h, then $0.10/h) | Active; **EU Central + UK regions**; Identity product; Fetch/Search APIs; session replay | https://www.browserbase.com/pricing |
| **Steel** | **Apache-2.0** (steel-browser, self-hostable) | Launch: **$30 one-time credit**, 10 concurrent, 15-min sessions | $0.10/browser-h, captcha $3/1K, proxy $10/GB; Scale $250/mo ($0.08/h) | Active; Profiles + Credentials API | https://steel.dev/pricing , https://github.com/steel-dev/steel-browser |
| **Hyperbrowser** | Proprietary | 5,000 credits, 1 concurrent | Startup $30/mo, Scale $100/mo; $0.10/browser-h; $0.02/agent step (HyperAgent/Browser Use) | Active | https://www.hyperbrowser.ai/pricing |
| **Anchor Browser** | Proprietary | 5 credits/mo, 5 concurrent, up to 500 sessions | Starter $50/mo (authenticated browsers, captcha); Team $500/mo (**Cloudflare Verified Browser Agents**) | Active | https://anchorbrowser.io/pricing |
| **Kernel** | Apache-2.0 (kernel-images) | **$5/mo free credit**, 5 concurrent, stealth, managed auth (3 connections), vaults | Hobbyist $30/mo; Start-up $200/mo; usage $0.0000166667/GB-s, no idle charge | Active; managed-auth + vault features suit "client's own login" | https://www.onkernel.com/pricing , https://github.com/kernel/kernel-images |
| **Cloudflare Browser Run** (renamed from *Browser Rendering*) | Proprietary | Workers Free: **10 browser-min/day**, 3 concurrent | Workers Paid: 10 h/mo incl., then **$0.09/h**; $2 per extra concurrent | Active; Playwright MCP (beta), **Human-in-the-Loop (beta)**, Live View, session recording, **WebMCP (beta)**; failed timeouts are not billed | https://developers.cloudflare.com/browser-rendering/pricing/ |
| **Cua** (computer-use desktops) | **MIT** core (some AGPL-3.0 parts, e.g. OmniParser module) | Free: bring your own computers (2 in use) | Paid team tiers ⚠️ (not captured) | Pivoted to "Cua Spaces": shared desktops on *your* Macs, Linux and VMs | https://cua.ai/pricing , https://github.com/trycua/cua |
| **Scrapybara** | — | — | — | ⛔ **Pivoted**: company now builds Capy (agent swarms); "computers for agents" is no longer the product. Don't build on it | https://scrapybara.com |

### What it means for us
- **Cheapest powerful setup:** Cloudflare Workers Paid ($5/mo) gives Browser Run (10 h) plus Containers in one bill. Add **E2B's $100 credit** or **Modal's recurring $30/mo** for data sandboxes. With Browserbase or Steel free credit for testing, the first ~3 months of agent compute cost **~$5/mo**.
- **EU/UK first:** pick providers with EU regions (Browserbase EU Central/UK, Vercel arn1, Fly fra/ams/lhr, Cloudflare global) and put them in the DPA's sub-processor list. A self-hosted Steel on a Hetzner/Fly EU box keeps the client's browser cookies (personal data) inside the EU.
- **Avoid lock-in to dead ends:** Daytona self-host is frozen (Oct 2026) and Scrapybara pivoted. Keep the browser behind a CDP interface so Steel, Browserbase, Kernel and Cloudflare are swappable (they all speak CDP and Playwright).

### Novel features no PR tool ships (L2)
1. **"Fresh-stat in a sandbox" for every pitch.** When a query asks for data or trends, an analyst agent spins up an E2B/Modal sandbox, pulls open EU/UK data (Eurostat, ONS, data.gov.uk, the client's own anonymised exports) and computes 1–2 original numbers plus a chart in under 3 minutes. The pitch then carries the code and source link as proof. Journalists favour original data, and nobody in HARO-response tech produces it on demand.
2. **Per-client "identity browser" with a phone handoff.** A persistent, EU-hosted browser profile per client (Steel Profiles / Kernel managed auth) holds the *client's own* logins for expert portals. When a 2FA prompt or a final "submit" appears, the client gets a Live-View link on their phone (Cloudflare Human-in-the-Loop / Steel handoff) and taps it themselves. The client stays the actor of record, so it is compliant by design, not a farm of ghost accounts.
3. **Video receipts in the yield dashboard.** Every automated submission and placement check stores a session replay. The client (or a sceptical journalist or platform) can *watch* the pitch being submitted from their own account, at the time stamped in the provenance manifest (L1 #4). This builds trust and is an audit artefact for the Featured AUP.
4. **Placement-verification VM.** A scheduled sandbox renders the published article in a real browser from EU/UK/US vantage points, screenshots it, extracts the quote and link (rel, dofollow, canonical), and runs the same prompts on AI-answer surfaces. That gives a timestamped "proof of placement + citation" pack instead of a link in a spreadsheet.

## L3 — Browser / computer-use agents

**Bottom line.** Browser agents are mature and almost all MIT/Apache. The constraint is **platform terms, not tech**. Connectively's terms say *"represent and warrant you are human (accounts accessed by 'bots,' spiders, or other automated methods are not permitted)"* and ban scraping ✅ (https://www.connectively.us/terms). Qwoted bans AI pitches (03 §7), and Featured's AUP needs human review before sending (03 §7). So browser agents are for: **(a) our own and the client's own surfaces, (b) public pages, (c) sites that allow it, and (d) a human-in-the-loop final click.** Never use them for automated submission on Connectively or Qwoted. Versions below were read from PyPI/npm on 19 Nov 2026 ✅.

### Tools

| Tool | Type | Licence | Latest (date) | Free? / price | Status / note | Source |
|---|---|---|---|---|---|---|
| **Playwright** | Library | Apache-2.0 | py 1.65.2 (14 Nov 26) | Free | Deterministic base layer | https://pypi.org/project/playwright/ |
| **Playwright MCP** | MCP server (accessibility-tree, not pixels) | Apache-2.0 | 0.0.86 (18 Nov 26) | Free | Still 0.x. Also hosted on Cloudflare Browser Run (beta) | https://www.npmjs.com/package/@playwright/mcp |
| **Chrome DevTools MCP** (Google) | MCP server | Apache-2.0 | 1.13.0 (11 Nov 26) | Free | Debug, perf, network inspection; good for verifying link attributes | https://www.npmjs.com/package/chrome-devtools-mcp |
| **Stagehand** (Browserbase) | TS SDK: act / extract / observe / agent | MIT | 4.4.0 (4 Nov 26) | Free (BYO model + browser) | Hybrid code + AI; caches actions; best TS fit with Mastra | https://www.npmjs.com/package/@browserbasehq/stagehand |
| **Browser Use** | Py agent | MIT | 1.0.6 (16 Nov 26) | Free; cloud metered ($0.02/step on Hyperbrowser) | Hit 1.0; goal-driven, less predictable | https://pypi.org/project/browser-use/ , https://github.com/browser-use/browser-use |
| **Skyvern** | Agent + workflow builder (vision + DOM) | ⚠️ **AGPL-3.0** | 1.0.58 (15 Nov 26) | Free self-host; cloud paid | Strong at forms. AGPL: running it as part of our SaaS can trigger source-disclosure duties for modifications. Keep it as a separate unmodified service, or use the cloud | https://github.com/Skyvern-AI/skyvern , https://pypi.org/project/skyvern/ |
| **Amazon Nova Act SDK** | Py SDK | Apache-2.0 | 4.0.224.0 (16 Nov 26) | SDK free; model usage paid ⚠️ | Reliability-focused atomic browser steps | https://pypi.org/project/nova-act/ |
| **AgentQL** | Query language for pages | MIT (SDK) | 1.19.0 (13 May 26) | Free tier ⚠️ | ⚠️ No release for 6 months | https://pypi.org/project/agentql/ |
| **Nanobrowser** | Chrome extension, multi-agent, runs in the *user's own* browser | Apache-2.0 | release 15 Oct 26 | Free (BYO key) | Active. Interesting for "client's own browser" mode | https://github.com/nanobrowser/nanobrowser |
| UI-TARS browser MCP (`@agent-infra/mcp-server-browser`) | MCP | MIT | 1.2.29 (15 Dec 25) | Free | ⚠️ No npm release for ~11 months | https://www.npmjs.com/package/@agent-infra/mcp-server-browser |
| **Anthropic computer use** | Model tool | API terms | `computer_toolset_20260801` (SDK toolset class in beta; migrating from `computer_20251124`) | Normal token pricing; ~4,500 input tokens overhead per request for the toolset | Active; ZDR-eligible | https://docs.anthropic.com/en/docs/agents-and-tools/tool-use/computer-use-tool |
| **OpenAI computer use** | Responses API tool | API terms | GA tool; `computer-use-preview` has a **migration guide** (legacy) | Token pricing | Integration recipes for Browserbase, Browser Use Cloud, E2B Desktop, Daytona | https://platform.openai.com/docs/guides/tools-computer-use |
| **Gemini computer use** | Gemini API tool | API terms | Gemini 3.x / 4 support browser, mobile, desktop; actions carry an `intent` field; configurable safety policies | Token pricing | Reference impl: github.com/google/computer-use-preview | https://ai.google.dev/gemini-api/docs/computer-use |

**Rule of thumb:** use Playwright scripts for known flows; Stagehand `act/extract` for flaky DOMs; a pixel computer-use model only for the last 5% (canvas, odd widgets). Pixel agents cost 5–20× more tokens per step ⚠️ (estimate from the ~4.5K-token toolset overhead + screenshots).

### What browser agents unlock for us (and the ToS line on each)

| Use | OK? | How |
|---|---|---|
| Fill and refresh the **expert's own profiles** (Featured, Qwoted, SourceBottle, MuckRack "for sources", podcast-guest sites, LinkedIn "open to press") from one master bio | ✅ on the client's own account, client confirms the final save | Stagehand + per-client identity browser (L2 #2); profile edits are the client's own content |
| **Submit pitches** on Featured/HARO | ✅ via **Featured MCP** (official), not the browser | 03 §7 |
| Submit on **Connectively** | ⛔ no bots (terms quoted above) | Alert the client; they paste or submit themselves (we pre-fill the clipboard) |
| Submit on **Qwoted** | ⛔ AI pitches banned | Human-written lane: alert only + talking-points prep |
| Watch **#journorequest** on X/Bluesky, journalist call-outs on public pages | ✅ public; prefer APIs (Bluesky firehose is open) | Scout agents |
| **Monitor paywalled outlets for placements** | ✅ lawful routes only: the outlet's RSS, Google News / sitemaps, licensed news APIs, the **client's own subscription** used by the client's browser profile for personal verification, the journalist's "it's live" email | Don't circumvent paywalls; respect robots.txt and the EU DSM Art 4 text-and-data-mining opt-out; store a screenshot + hash as proof, never republish the article ⚠️ (legal review needed) |
| Journalist web forms, outlet "contribute" / "tips" pages, award entries | ✅ case by case; one-to-one and human-approved | Pre-fill → client taps submit (handoff) |

### Novel features no PR tool ships (L3)
1. **"One bio, everywhere" profile sync agent.** The expert maintains one verified master profile. A browser agent keeps 10+ source-side profiles (Featured, Qwoted, SourceBottle, Help a B2B Writer, podcast-guest directories, speaker bureaus) in sync, on the client's own accounts, with a diff the client approves. Journalists search these directories, so fresh and consistent profiles = more *inbound* requests. No PR tool maintains expert-side profiles.
2. **Compliance-aware "lane router".** Each source has a machine-readable policy record (automation allowed? AI text allowed? human-only?) taken from its live terms. A weekly agent re-reads the ToS pages, diffs them, and flags changes. The router then picks the lane automatically: *MCP submit*, *pre-fill + human tap*, or *alert only + talking points*. Nobody encodes platform rules as live policy. PRBot ignores them.
3. **Journalist-form autopilot with a "clipboard handoff".** For human-only platforms, the agent opens the right request, pre-fills nothing on the platform, but prepares the expert's *own* voice-note transcript as structured talking points on the client's phone, with a one-tap "copy & open". It stays inside the rules and is still 5× faster than manual.
4. **Placement and link-health sentinel.** A browser agent (with Chrome DevTools MCP for network and attribute checks) re-verifies every placement weekly. It catches edits that removed the quote, a link changed to nofollow or sponsored, a 404, or a newly added paywall, and auto-drafts a polite correction request to the journalist for the client to approve. It also re-checks AI-answer citations. Outcome *maintenance* is a gap in every tool.
5. **WebMCP-ready "press room".** Each client's newsroom/press page on our domain exposes WebMCP / structured tools (Cloudflare Browser Run supports WebMCP in beta): `get_bio`, `get_headshot`, `get_verified_quote(topic)`, `book_interview`. Journalists' own browser agents can then pull assets in one step. This pairs with the A2A Expert Card (L1 #1).

## Unverified items (⚠️)
- Cua paid-tier prices (page loaded only the free tier); Nova Act model pricing; AgentQL free-tier limits.
- Pixel computer-use cost multiple (5–20×) is my estimate, not a published figure.
- Legal points (Skyvern AGPL SaaS obligations, paywall monitoring under the EU DSM Art 4 TDM opt-out, storing screenshots as proof) need a lawyer's review.
- Anthropic/OpenAI/Gemini computer-use: exact model IDs and per-model availability not captured; tool versions only.
- Restate licence read from the repo's LICENSE file (BSL 1.1) for the server; the SDK licence was not checked.
- E2B per-hour figures are converted from the per-second rates on the pricing page.

# PRmonster — Autonomous firm and Free Press Scan blueprint

**23 November 2026 · Decision blueprint, not a shipped system.**

## 1. The decision: infrastructure first, scan immediately inside it

**Build the shared operating foundation, then make the free scan its first real production workflow. Do not build a disposable synchronous scan, and do not wait for every department to exist.**

The scan should employ the same identity resolver, research tools, evidence records, opportunity checks, budgets and durable execution that the paid firm will use. After signup, the customer claims the existing research run; we do not repeat discovery or throw away the evidence. Signup is not permission to start outreach.

This is a complete vertical slice, not a reduced-quality imitation: real research, durable recovery, useful source-linked findings, honest uncertainty, private result access, measured cost and a continuation path. Launching fewer workflows does not mean rebuilding inferior versions of mature tools.

**Not started in this review:** connecting providers, spending Exa credits, enabling scheduled agents, uploading visitor documents or sending outreach. The free scan remains a disclosed demonstration until those steps pass their release gates.

## 2. What our documents actually prescribe

| Source | Planned system | What supersedes older material |
|---|---|---|
| Original 115-page dossier, especially pages 3 and 8–13 | Scout → dedupe → match/arbiter → interview → writer → fact check → compliance → approval → submission → tracker; specialist steps, not a chat-room swarm; Mastra and a durable engine; browser and analysis workers; provenance and learning | Original request-first focus is too narrow. Claims of unique features, universal permissions, tiny fleet costs, exact versions and free capacity are not established facts |
| Round 4, sections 2, 5 and 7 | An autonomous firm with Management, Intelligence, Evidence, Editorial, Distribution, Trust and Finance; machine-readable mandates; customer reply loop; one durable execution owner; independent budget veto | Public, owned and permissioned proactive routes replace dependence on restricted request marketplaces |
| Personal-PR addendum | Same infrastructure for careers/executives, creators/authors, local professionals and reputation stewardship; private mandates and sensitive-case review | B2C is not an afterthought or an excuse to publish private career information |
| Exa addendum | Preflight → benchmark → niche scout → source-linked free scan → controlled firm integration → monitoring and harder research | Exa is discovery/research, not permission to send, proof of authorship, or Google-ranking measurement |
| Current narrative and pricing | “Be known for what you do”; people, companies, ideas, projects, art and genuine work; Starter **$25/month**, Pro **$100/month** | Old $49/$99/$199 scenarios and voice-first homepage offers are historical, not current entitlements or viable budgets at the new prices |

Existing code contains transcription, a transcript-based writer, receipt/claim checks, approval fingerprints and public Proof Card access. It does **not** contain the proposed autonomous fleet: Mastra/Inngest are absent from dependencies and no real Exa scan is wired. Existing approval controls must be extended and tested, not assumed to cover every new destination or document type.

### Three important corrections to the dossier

1. **A provenance receipt does not override an outlet’s AI ban.** Human-only destinations retain a genuinely manual lane.
2. **Durable execution is not exactly-once external delivery.** Replays require idempotency and reconciliation of uncertain sends.
3. **“No one else does this” and calibrated placement probabilities are hypotheses.** We need prospective outcomes before claiming either advantage.

## 3. The operating system — roles versus infrastructure

```mermaid
flowchart TD
  A[One input: website, name or existing work] --> B[Private intake and identity resolution]
  B --> C[Durable job and reserved research budget]
  C --> D[Research desks: discover, retrieve, verify]
  D --> E[Evidence vault and qualified opportunities]
  E --> F[Free findings with sources and uncertainty]
  F --> G[Signup: claim results and set mandate]
  G --> H[Chief of Staff allocates useful work]
  H --> I[Evidence and editorial preparation]
  I --> J{Missing words, rights or approval?}
  J -->|Yes| K[Ask customer; wait durably; authenticate reply]
  K --> I
  J -->|No| L[Fact, policy, conflict and budget gates]
  L --> M[Approved exact version and destination]
  M --> N[Permissioned dispatch or manual handoff]
  N --> O[Verify actual outcomes and duplicates]
  O --> P[Report usefulness, costs and next justified work]
  P --> H
```

“24/7” means durable responsibility: events, provider webhooks, scheduled releases, customer replies and deadlines wake the right worker. Idle agents do not burn tokens debating. One shared public signal can inform many isolated customer jobs; private evidence never enters shared memory.

### Recommended ownership boundaries

| Layer | Recommended starting choice | Why / boundary |
|---|---|---|
| App, accounts, private records and storage | Existing TanStack Start + Lovable Cloud | Preserve the current backbone; no needless migration or duplicate database |
| Durable workflow owner | **Inngest**, subject to connection, deployment/sync and plan verification | Events, persisted steps, waits, delayed work, cancellation and concurrency; do not hand-roll a scheduler |
| Bounded specialist reasoning | **Mastra + existing AI SDK/Lovable AI** | Reuse agent tooling, typed outputs and bounded tool use; Inngest owns cross-job durability and customer waits |
| First discovery/retrieval provider | **Exa Search + Contents** | Use the founder’s resource for public source discovery; independent verification still belongs to PRmonster |
| Harder research/list building | **Exa Agent / Websets** after benchmark | Existing asynchronous research and criteria-based enrichment, rather than building a crawler-plus-list-research engine |
| News changes | **Exa Monitors** or shared Inngest schedules, one owner per feed | Prefer documented provider webhooks when eligible; never run duplicate recurrence |
| Document understanding | **Docling service candidate**, compare managed alternatives | Layout, OCR, tables and multiple formats; isolated worker/service, not a homemade PDF text scraper |
| Difficult permitted websites | **Browserbase + Stagehand candidate**, Playwright for stable checks | Mature remote browser primitives; use only when retrieval/API cannot do the job and the source permits automation |
| Reproducible analysis | **E2B or Modal candidate** with tested Python libraries | Sandboxed calculations and charts; one worker option, not both by default |
| Model quality/evaluation | **Langfuse candidate** plus deterministic tests and audited benchmark data | Trace cost and source decisions; redact private payloads and verify gateway compatibility |
| First customer communication | Signed email request links through a suitable transactional email service | Ledger is authoritative; delivery is not approval; Telegram/WhatsApp follow after binding and consent |
| Authorized owned publishing | Existing customer CMS API, WordPress as researched route | Draft first; API permission, exact approval and first-publication rights required |

**These are recommendations, not connected services or procurement approval.** Mastra’s current documentation lists Cloudflare support, but its newer worker subsystem is beta. Validate the exact package graph and remote storage in the published environment; do not install a parallel Mastra deployment stack into Lovable blindly. If a required capability needs a conventional worker, keep it behind an authenticated service boundary. Do not substitute a weak homegrown agent engine merely to avoid the compatibility check.

DBOS, Trigger.dev, Hatchet, Temporal and Cloudflare Workflows remain alternatives to the durable owner—not additional workflow layers. LangGraph/Pydantic AI remain options for a justified Python worker, not a second fleet coordinating the same jobs. Core framework choice is settled by failure tests and operating cost, not brand count.

## 4. Free scan — complete execution sequence

### A. Intake and identity

1. Accept one website/name/work reference without account creation. No forced voice recording. File support has a separate private intake path; it is not implied by a file icon.
2. Validate input and normalize URL/aliases. Reject internal/private network targets, unsupported schemes, malicious redirects and excessive input. A public scan cannot access the private customer vault.
3. Commit a scan job before provider work: input hash, scope, state, budget reservation, workflow version, source policy and private read-access token. Token-bearing result URLs are not indexable or public Proof Cards.
4. Resolve entity using owned domain, linked identities, location and work evidence. A name match is not enough. Ambiguity produces a short choice or asks for one identifying link; do not merge namesakes.

### B. Parallel research desks

| Desk | Actual work | Required output |
|---|---|---|
| Identity/presence researcher | Find the entity’s own site and genuine linked public profiles | Matched identity evidence, confidence basis and aliases |
| Coverage/citation researcher | Discover relevant reporting, contributions, appearances and links | URLs, actual mention/excerpt, observed dates, origin labels and duplicate family |
| Work/evidence researcher | Understand public projects, art, expertise and achievements | Source-backed facts, unknowns and candidate story themes—not invented customer quotes |
| Opportunity scout | Find relevant press, blogs, podcasts, reviewers, speaking, associations and research/citation routes | Candidate source plus current eligibility, fees, deadline, contact route and automation status |
| Comparable-case researcher | Inspect genuinely comparable people/work receiving relevant visibility | Why comparable, what channel, and limitations; no fabricated competitiveness percentile |

Retrieval prefers primary sources; fetch the relevant original page before asserting a rule or deadline. Query expansion covers aliases, language, geography and medium when evidence warrants it. Domain/topic constraints and exclusions narrow false matches. Reuse fresh public results; do not cache a private CV into a shared public query.

### C. Quality and result

5. Normalize and dedupe URL/story families. Syndicated copies are not separate editorial wins.
6. Extract facts into a structured evidence record: source URL, supporting passage, observed/published date when known, entity match, rights/access basis, verification state and contradictions. Keep facts, inference and missing evidence distinct.
7. Check opportunity activity, fit, eligibility, deadline/timezone, hidden fees and current submission rules. A promising outlet with unknown submission rights is a research candidate, not “ready to pitch.”
8. Apply deterministic evidence checks and a bounded critic. Preserve unsupported/contradicted/unknown states. An AI judge cannot invent missing proof.
9. Save findings before marking the job complete. Return a useful small report before signup: identity, what was actually found, strongest supported themes, actionable or clearly provisional routes, evidence gaps and source links.
10. Offer saving/commissioning the firm. Securely bind the existing scan to the authenticated account; possession of a guessed run ID cannot claim another visitor’s research. Mandate collection follows; payment alone never authorizes publication.

**Do not promise a fixed count of good findings.** If only one useful opportunity exists, show one. Empty/partial research states must say what was checked and what remains unknown—not “you have no online presence.” No invented visibility score, rank, ChatGPT recommendation, contact address or acceptance probability.

### File path — separate privacy boundary

```mermaid
flowchart LR
  A[Private file upload] --> B[Quarantine and malware/type checks]
  B --> C[Docling or approved extraction service]
  C --> D[Private source spans and ownership questions]
  D --> E[Minimized public search terms only if authorized]
  D --> F[Private evidence assessment]
  E --> G[Source-linked scan]
  F --> G
```

Handle scanned PDFs, tables, audio, unsupported formats, corrupt/password-protected files, oversized uploads and extraction failure explicitly. Do not transmit entire CVs, manuscripts, confidential decks or sensitive allegations to public discovery providers. Reputation work is private and proportionately identity-checked; disputed criminal/medical/legal material goes to qualified review.

## 5. The autonomous firm after the scan

| Department / employees | Owns | Tools / work products |
|---|---|---|
| Management: Chief of Staff, Portfolio Allocator, Arbiter | Mandate, priorities, attention budget, cross-client conflicts, useful idle-month alternatives | Durable work orders, deadline queue, channel caps, portfolio ledger |
| Intelligence: Scout, Calendar/Policy Analyst, Beat Researcher, Matcher | Public signals, active channels, genuine timing and relevance | Exa, RSS/GDELT, official releases, permitted bylines, source/policy registry |
| Evidence: Archivist/Rights Clerk, Identity Verifier, Interviewer/Liaison, Data Analyst, Tool Steward | Customer-origin material, rights, credentials, methodology, missing facts | Private vault, Docling/extraction, signed requests, transcription, sandbox analyses and tested resources |
| Editorial: Verbatim Editor, Fact-checker, Outlet-fit Critic, Career/Creator Evidence Editor | Intact customer wording, source fit, contradictions, destination-ready versions | Existing receipt gate, typed outputs, source snapshots, bounded critique; no invented first-person text |
| Distribution: Publisher, Partner/Podcast Booker, Submission Clerk | Authorized owned updates, suitable approaches, scheduling and manual handoffs | CMS APIs, permissioned mail, destination-specific adapters, committed dispatch records |
| Trust: Compliance Officer, Professional Rules Reviewer, Delisting Clerk, Consumer Rights Steward | Privacy, platform policy, permission, regulated cases, consent and cancellation | Versioned policy ledger, qualified escalation, global/tenant/channel switches |
| Outcomes: Placement Verifier, Search Presence Steward | Real mentions, links, appearances, corrections, deletions and discoverability | Exa discovery, permitted browser checks, canonical families, dated observations |
| Finance/Reliability: Budget Controller, Duty Operator | Provider spend, paused jobs, retries, outages, restoration and margin | Cost reservations, usage reconciliation, leases, pause reasons, dead-letter handling and traces |

One opportunity work order moves through **signal → fit/eligibility → conflict decision → evidence gaps → customer answer if needed → preparation → fact/rights/policy check → exact approval → authorized action → verified outcome**. New wording or a changed destination invalidates previous approval. Recheck deadlines, mandate, suppression and spending immediately before dispatch.

### Customer loop

Ask a precise missing question, not “review everything.” Persist request ID, tenant, job, exact asset version, destination scope, expiry and required responder. The durable engine waits; an authenticated reply resumes only the matching task. Handle replies arriving before a wait is registered by storing them in the ledger first. Duplicate and out-of-order replies cannot authorize a different version.

Silence pauses that task, not all useful authorized work. A late reply cannot revive an expired opportunity automatically. Out-of-office replies, forwarded messages and unbound chat senders are not approval. Revocation stops pending actions; cancellation cannot undo a provider action already completed.

### When there is no journalist request

The allocator chooses real alternatives from the research: maintain an accurate evidence asset; analyze a relevant official release; pursue a valid partner case; prepare a legitimate appearance; repair genuine attribution; maintain a useful resource; or improve an authorized owned page. If nothing useful is possible within the mandate, pause/rescope—never invent news or fill a quota.

## 6. Superpowers retained — all 50 research layers

| Layers | Capability group | Concrete leverage and control |
|---|---|---|
| 01–05 | Publishing/distribution | Owned newsroom, eligible launches, niche newsletters, legitimate paid distribution; classify owned/paid/syndicated separately |
| 06–10 | Overlooked editorial access | Local/association/trade media, podcasts/webinars, bylines, alumni/chambers; verify affiliation, authorship and rights |
| 11–15 | Original evidence/news creation | Official data, paid consented panels, customer benchmarks, tested demonstrations/resources, recurring indices; reproducible methods and privacy review |
| 16–20 | Citation/discovery infrastructure | Resource repair, unlinked attribution, legitimate profiles, repositories/datasets, measured AI-search citations; no manufactured notability |
| 21–25 | Partnerships/borrowed audiences | Co-research, vendor case programmes, community collaborations, CFPs/awards, noncompeting expert pools; real eligibility and disclosed fees |
| 26–30 | Timing/opportunity intelligence | News triggers, regulatory/procurement changes, calendars, comparable coverage and licensed request feeds; deadlines and permission first |
| 31–35 | Automation leverage | Open discovery, multilingual extraction/transcription, permissioned delivery, outcome verification and durable execution; reuse mature engines |
| 36–40 | Economics/recurring value | Useful monthly portfolios, scoped budgets, evidence-rich segmentation, honest retention, prepaid extras/partner fulfilment; no activity theatre |
| 41–45 | Geographic/legal/quality leverage | Qualified localization, negotiated supply rights, disclosed native placement, quality classification and jurisdiction rules; no bypass of platform restrictions |
| 46–50 | Compounding defensibility | Evidence graph, research-to-coverage ladder, utility-to-citation loop, rights-cleared appearance reuse and outcome-based allocation; validate learning before deploying it |

### Advanced tools and capabilities: preserved, not silently removed

- **Research waterfall:** Exa Search/Contents → deeper search or Agent → Websets for verified structured lists. Compare alternatives on hard cases; never replay a terminal provider denial through another provider.
- **Freshness:** Exa Monitors/provider webhooks; shared RSS/Miniflux/GDELT and official calendars; changedetection.io for permitted known-page changes. Exactly one recurrence owner per source.
- **Entity resolution:** identity anchors first, hybrid lexical/semantic retrieval and reranking where it improves measured precision; Splink for justified larger-scale linkage. Namesake uncertainty always remains visible.
- **Evidence memory:** relational claims/rights first; Graphiti/Neo4j temporal graph when multi-hop/temporal queries justify it. Embeddings retrieve candidates; they do not establish truth or permission.
- **Research computers:** E2B/Modal, real statistical libraries, OpenDP when appropriate, Vega-Lite/Datawrapper/ECharts for reproducible assets. Survey sampling and anonymity require expertise, not just software.
- **Browsers/archives:** Browserbase/Stagehand, Playwright or Steel; Crawl4AI/Trafilatura; cdx_toolkit/warcio/Browsertrix when archival access and reuse permit it. Browser access never bypasses a no-automation rule.
- **Multilingual interviews:** existing asynchronous transcription first; compare Whisper/Voxtral; Pipecat/LiveKit for a justified later live interview. Customer confirms names/numbers and adopts translations.
- **Fact/provenance:** deterministic receipt rules, bounded independent critic, licensed MiniCheck candidate, Google Fact Check reference search, C2PA/CAWG attestations. Signatures prove recorded provenance—not truth. AI detectors are not authorship evidence.
- **Interoperability:** allowlisted MCP tools with scoped credentials; A2A expert Agent Cards expose only explicitly approved public material. New opinions become authenticated customer requests.
- **Portfolio arbitration:** conflict-aware allocation, deadlines and recipient attention shared across the firm without sharing confidential customer facts. Do not optimize solely for domain authority.
- **Learning:** Langfuse evaluations; prospective outcomes and holdouts; later LightGBM/Vowpal Wabbit, DSPy/GEPA after adequate valid data. Prompt changes are versioned and evaluated, never self-promoted into production.
- **Measurement/growth:** AMEC’s outcome ladder, privacy-safe PostHog/GrowthBook experiments, consented proof/profile sharing, fair niche/comparison pages and genuinely useful free tools. Citation observation is not universal AI visibility.
- **Business/personal routing:** practitioner, release-day, vendor case, resource clinic, local/bilingual, maker, appearance, career evidence, creator launch and identity stewardship desks. Reputation repair has separate private/legal gates.
- **Supply/partnership leverage:** negotiate agency/API/reseller rights and real collaborations; memberships or a public email alone do not grant commercial reuse or submission authority.
- **Credit leverage:** founder-reported Exa resource, other startup programmes and optional worker subsidies are procurement leads. Expiry, region, commercial eligibility and post-credit replacement cost must be verified.

The complete 107-entry retained navigator appears in Appendix A. Additional original-dossier alternatives include Trigger.dev, Hatchet, LangGraph, Pydantic AI, VoltAgent, Agno, Letta, OpenAI Agents SDK, Microsoft Agent Framework/AG2, Restate, Modal, Browserbase/Stagehand, Browser Use, Skyvern, Nova Act, AgentQL, DataForSEO and embedding/reranking options. These are candidates, not newly verified endorsements. Historical archive/shutdown/version claims must be checked before procurement. Docling and current Langfuse/Inngest/Exa capabilities received fresh documentation checks for this review.

## 7. Non-negotiable production controls

1. Persist jobs, progress and audit records before provider work. Use expiring database leases and unique operation keys; browser state cannot own a job.
2. Bound each run’s tools, iterations, source count and compute budget. Account for query expansion, page extraction, model context, verification, retries and human exceptions.
3. Enforce tenant isolation, private file quarantine, purpose-limited retention and deletion/export. Keep private documents and token-bearing scan results out of indexing, shared caches and full-prompt telemetry.
4. Verify webhook signatures, customer replies and sender binding. Allowlist tool scope; resist source prompt injection and SSRF including redirects and resolved private addresses.
5. Use one retry owner with capped delayed retries for transient failures. Pause background chains on credit/policy blocks; terminal access denials/refusals are not retried, rephrased or routed around.
6. Store pause reason, deadline and recovery action. Expose lost replies, stuck jobs, partial retrieval, expired permissions and budget depletion; quiet failure is not autonomy.
7. External action gates are deterministic and independently enforceable: customer words, facts, rights, current policy, mandate, recipient suppression, exact version approval and budget.
8. Use a committed outbox/dispatch record. If a timeout may have delivered a message, reconcile with the provider before retrying. Never claim exactly-once sending without evidence.
9. Global, provider/source, tenant, channel and job switches stop new work; check them again immediately before a side effect. Store approvals separately from delivery notifications.
10. Separate activity, owned distribution, earned-contributed, earned-reported, paid, syndicated, partner/community context, unverified outcomes and business signals. Keep zero coverage visible.

### Technical implementation notes

Future app-internal operations use TanStack server functions; provider callbacks use signed/authenticated `/api/public/` handlers. Public routes do not grant access to private job contents. All secrets stay server-side. The app runtime cannot launch local Chromium or arbitrary Python processes; use the isolated worker/service plane for those tasks. Cap simultaneous outbound calls at six per invocation. Inngest’s advanced tenant key-queue scheduling is documented as Enterprise-on-request; do not assume it is included. Public free-scan abuse protection needs a supported provider/gateway mechanism selected during preflight; a mature challenge/quota product is preferable to homemade IP counters.

## 8. Economics: the prices do not make the firm unlimited

Starter is **$25/month** and Pro **$100/month**, not the old dossier ladder. No campaign/run/review allowance is approved by this blueprint. Recalculate paid scope using real per-task and p95 costs, included tax treatment, messaging, worker usage, general overhead and acquisition. Paid wires, participant panels, specialist legal/clinical review and travel cannot silently fit inside Starter.

Current Exa pricing inspected on 23 November: Lite search **$4/1,000 requests**; Auto **$7/1,000**; deep/deep-lite **$12/1,000**; Contents **$1/1,000 pages per content type**. Extra results and summaries add charges. Agent fixed effort spans **$0.012–$1/run**; metered modes have their own caps. Websets uses **$0.10/ACU + $0.005/search**, not a fixed price per accepted item. These are vendor list prices, not verified account eligibility or measured PRmonster invoices.

Illustration only: five Auto searches plus twenty Contents text units cost **$0.055** before extras, model reasoning, orchestration, storage and review. It is not a quality forecast or recommended hard scan budget. A bounded Exa benchmark must first establish cost per useful scan and accepted opportunity. The founder’s **$2,500** resource is reported, not account-verified. The founder approved a **$25 maximum Exa-credit spend for the first real scan benchmark** on 23 November 2026. Reserve estimated Exa charges before each call, reconcile actual usage, and stop before the cumulative benchmark would exceed $25. This is not $25 per scan and does not authorize overages or other providers’ charges. No spend has occurred; grant eligibility/expiry and connections still require verification.

## 9. Build order and release gates

| Stage | Ship / prove | Gate before proceeding |
|---|---|---|
| 0. Provider/runtime preflight | Connect chosen durable service and Exa; verify credits, terms, retention, current capabilities, package compatibility and production callbacks | Confirm spend ceiling and no unapproved overage; publish/sync durable handler successfully |
| 1. Shared operating foundation | Job/evidence/source/budget ledger, private result access, durable owner, typed tools, cancellation/pause controls, trace IDs | Recovery after restart; duplicate events safe; isolation and denial handling tested |
| 2. Complete free-scan slice | Identity resolution, parallel public research, source verification, qualified opportunities and useful pre-signup report | Suggested benchmark: 30 varied identities; at least 95% precision among asserted identity matches; zero private disclosure; honest empty/ambiguous/partial outcomes |
| 3. Scan-to-firm continuation | Securely claim scan; collect standing mandate, evidence/rights and channel preference; one signed email question/reply loop | Refresh/early/late/duplicate reply handling; changed wording/destination invalidates approval; no outreach on signup alone |
| 4. First real desk and controlled action | Best-fit practitioner/creator desk; exact approval, permissioned owned draft or selective approach; outcome verifier | Human duty review for canary actions; no unauthorized/duplicate dispatch; source-linked outcome reads back |
| 5. Recurring firm and second desk | Shared monitoring, official release/appearance route, arbitration and genuine idle-month alternatives | Source freshness, budget exhaustion, complaint/suppression and provider-timeout reconciliation tested |
| 6. Advanced leverage | Websets/Agent, analysis worker, multilingual desk, A2A and learned ranking where validated | Demonstrated task-quality/cost advantage, valid rights and sufficient outcome data—not added for appearance |

Suggested benchmark numbers above are research acceptance proposals, not user-approved product limits. The original six-week plan remains a learning sequence, not a promised delivery date; engineering, service setup and evidence determine timing. Broad B2B/B2C scan support can coexist with a focused first paid operating desk.

## 10. Evidence and open decisions

**Fresh documentation checks (23 November 2026):**

- Inngest waits: https://www.inngest.com/docs/durable-execution/primitives/step-waitforevent
- Inngest concurrency/flow control and Enterprise boundary: https://www.inngest.com/docs/durable-execution/flow-control
- Inngest cancellation does not undo completed calls: https://www.inngest.com/docs/durable-execution/guides-and-advanced/cancellation
- Mastra deployment/runtime: https://mastra.ai/docs/deployment/overview
- Mastra Cloudflare deployment and external storage: https://mastra.ai/integrations/deploy/cloudflare
- Mastra worker beta: https://mastra.ai/docs/deployment/workers
- Mastra snapshots/resume: https://mastra.ai/docs/workflows/suspend-and-resume
- Exa rates: https://exa.ai/docs/admin/pricing
- Exa Websets and shared usage-based credits: https://exa.ai/docs/websets/quickstart and https://exa.ai/docs/websets/pricing
- Exa recurring monitoring/webhooks: https://exa.ai/docs/monitors/quickstart
- Browserbase/Stagehand: https://docs.browserbase.com/welcome/quickstarts/stagehand
- Docling formats/OCR/layout: https://docling-project.github.io/docling/ and https://docling-project.github.io/docling/usage/supported_formats/
- Langfuse observability/evaluation: https://langfuse.com/docs/observability/overview and https://langfuse.com/docs/evaluation/evaluation-methods/llm-as-a-judge
- DBOS alternative: https://docs.dbos.dev/ai/ai-quickstart

Primary pages establish documented capabilities, not PRmonster compatibility, account access, latency or quality. This review ran no provider benchmark. The saved archive preserves all 107 navigator entries; other detailed dossier tools remain candidates, and the original private-router pages 6–7 are outside this product’s architecture and are not reproduced.

**Still required before wiring:** provider connections and verified Exa grant terms/expiry (the benchmark ceiling is approved at $25 total); durable service deployment/sync; concrete public-scan abuse protection; data-retention choices and paid mandate scope at $25/$100. Before external autonomous work, also confirm the first operating niche, customer authority and destination permissions. No website redesign or homepage change is part of this review.

## Appendix A — All 107 retained tool/service entries
Complete preservation of the saved navigator, not 107 subscriptions or new endorsements. Historical research roles are reproduced; adoption states below are this blueprint’s recommendation. Terms, prices, product availability and runtime fit still require validation. Additional candidates discussed above are not counted in the 107.

### Discovery, retrieval and opportunity intelligence

| Tool/source | Retained research role | Proposed adoption state |
|---|---|---|
| **Exa** | Public discovery, retrieval and candidate opportunity research | Recommended foundation; not newly connected |
| **GDELT** | Public news intelligence and monitoring | Capability-specific candidate; verify eligibility, rights and cost |
| **Miniflux** | Permitted RSS intake | Capability-specific candidate; verify eligibility, rights and cost |
| **FreshRSS** | Alternative RSS intake | Alternative, not an additional default layer |
| **changedetection.io** | Source-change monitoring | Capability-specific candidate; verify eligibility, rights and cost |
| **Bluesky** | Public-source journalist request discovery | Capability-specific candidate; verify eligibility, rights and cost |
| **ResponseSource** | Licensed journalist-request access candidate | Capability-specific candidate; verify eligibility, rights and cost |
| **Featured** | Request marketplace / competitor; commercial rights require review | Restricted/manual or written-rights gate; reverify policy |
| **Qwoted** | Human-only request lane; no AI-written pitches | Restricted/manual or written-rights gate; reverify policy |
| **SourceBottle** | Request discovery subject to source terms | Capability-specific candidate; verify eligibility, rights and cost |
| **MentionMatch** | Specialist expert-request route | Capability-specific candidate; verify eligibility, rights and cost |
| **Recherchescout** | German-language request ecosystem | Capability-specific candidate; verify eligibility, rights and cost |
| **Reportaro** | Spanish-language request ecosystem | Capability-specific candidate; verify eligibility, rights and cost |
| **Rajaa** | French-language request ecosystem | Capability-specific candidate; verify eligibility, rights and cost |
| **Egab** | Regional editorial ecosystem | Capability-specific candidate; verify eligibility, rights and cost |

### Agent orchestration, reliability and interoperability

| Tool/source | Retained research role | Proposed adoption state |
|---|---|---|
| **Mastra** | Bounded specialist-agent reasoning | Recommended foundation; not newly connected |
| **Inngest** | Durable scheduling, events and waits | Recommended foundation; not newly connected |
| **DBOS** | Postgres-backed durable-workflow alternative | Alternative, not an additional default layer |
| **Cloudflare Workflows** | Workflow infrastructure candidate | Alternative, not an additional default layer |
| **Temporal** | Durable orchestration alternative; pilot complexity warning | Alternative, not an additional default layer |
| **Activepieces** | Automation candidate with deployment/licence boundaries | Alternative, not an additional default layer |
| **n8n** | Automation candidate; Sustainable Use License restrictions | Alternative, not an additional default layer |
| **Kestra** | Workflow alternative | Alternative, not an additional default layer |
| **MCP** | Tool interoperability and connector research | Recommended foundation; not newly connected |
| **A2A** | Agent-to-agent interoperability experiment | Advanced candidate after evidence/quality gates |
| **Langfuse** | Model observability and evaluation | Capability-specific candidate; verify eligibility, rights and cost |

### Extraction, archives, transcription and interviews

| Tool/source | Retained research role | Proposed adoption state |
|---|---|---|
| **Trafilatura** | Web-page text extraction | Capability-specific candidate; verify eligibility, rights and cost |
| **Crawl4AI** | Retrieval/extraction candidate | Capability-specific candidate; verify eligibility, rights and cost |
| **cdx_toolkit** | Common Crawl/archive access tooling | Capability-specific candidate; verify eligibility, rights and cost |
| **warcio** | Web archive processing | Capability-specific candidate; verify eligibility, rights and cost |
| **Whisper** | Speech transcription | Capability-specific candidate; verify eligibility, rights and cost |
| **Voxtral** | Multilingual transcription candidate | Capability-specific candidate; verify eligibility, rights and cost |
| **Pipecat** | Optional live interview framework | Advanced candidate after evidence/quality gates |
| **LiveKit** | Optional voice/video interview infrastructure | Advanced candidate after evidence/quality gates |
| **Outlines** | Structured model output | Capability-specific candidate; verify eligibility, rights and cost |
| **Browsertrix** | Archival capture candidate | Capability-specific candidate; verify eligibility, rights and cost |

### Browsers, isolated execution and compute

| Tool/source | Retained research role | Proposed adoption state |
|---|---|---|
| **Cloudflare** | Edge infrastructure, storage, queues and compatible workers | Capability-specific candidate; verify eligibility, rights and cost |
| **Neon** | Postgres hosting candidate | Alternative, not an additional default layer |
| **Oracle** | Free-tier compute candidate; capacity not assured | Alternative, not an additional default layer |
| **Hetzner** | Conventional worker hosting alternative | Alternative, not an additional default layer |
| **Steel** | Browser infrastructure candidate | Alternative, not an additional default layer |
| **E2B** | Sandbox execution candidate | Capability-specific candidate; verify eligibility, rights and cost |
| **Playwright** | Browser verification automation where source access permits | Capability-specific candidate; verify eligibility, rights and cost |

### Original data, analysis, surveys and charts

| Tool/source | Retained research role | Proposed adoption state |
|---|---|---|
| **Eurostat** | Official statistical releases and API data | Capability-specific candidate; verify eligibility, rights and cost |
| **ONS** | Official UK statistical data and release calendar | Capability-specific candidate; verify eligibility, rights and cost |
| **CYSTAT** | Cyprus official statistical data | Capability-specific candidate; verify eligibility, rights and cost |
| **ECB** | Official financial/economic releases | Capability-specific candidate; verify eligibility, rights and cost |
| **TED** | Procurement notices and reuse API | Capability-specific candidate; verify eligibility, rights and cost |
| **Federal Register** | Official regulatory-document API | Capability-specific candidate; verify eligibility, rights and cost |
| **Regulations.gov** | Official regulatory participation data | Capability-specific candidate; verify eligibility, rights and cost |
| **Prolific** | Paid research participants; consent and sampling review | Capability-specific candidate; verify eligibility, rights and cost |
| **OpenDP** | Privacy-preserving analysis candidate | Capability-specific candidate; verify eligibility, rights and cost |
| **Datawrapper** | Charts and data publishing; API/plan distinctions | Capability-specific candidate; verify eligibility, rights and cost |
| **Vega-Lite** | Reproducible declarative charts | Capability-specific candidate; verify eligibility, rights and cost |
| **ECharts** | Charting candidate | Capability-specific candidate; verify eligibility, rights and cost |
| **Zenodo** | Research-data publication and citation infrastructure | Capability-specific candidate; verify eligibility, rights and cost |

### Identity, claims, credentials and provenance

| Tool/source | Retained research role | Proposed adoption state |
|---|---|---|
| **Didit** | Identity verification candidate | Capability-specific candidate; verify eligibility, rights and cost |
| **Stripe Identity** | Identity verification alternative | Capability-specific candidate; verify eligibility, rights and cost |
| **ORCID** | Research identity / attribution | Capability-specific candidate; verify eligibility, rights and cost |
| **C2PA** | Signed provenance standard; does not prove claim truth | Capability-specific candidate; verify eligibility, rights and cost |
| **CAWG** | Identity/provenance assertions | Capability-specific candidate; verify eligibility, rights and cost |
| **MiniCheck** | Claim-checking models; exact model licence matters | Capability-specific candidate; verify eligibility, rights and cost |
| **Google Fact Check** | Claim-review discovery/API research | Capability-specific candidate; verify eligibility, rights and cost |
| **Pangram** | AI-detection research; not proof of expertise or authorship | Capability-specific candidate; verify eligibility, rights and cost |

### Publishing, appearances, partners and distribution

| Tool/source | Retained research role | Proposed adoption state |
|---|---|---|
| **WordPress** | Authorized owned-newsroom publishing | Capability-specific candidate; verify eligibility, rights and cost |
| **openPR** | Press-release publishing; submission software prohibited in research | Restricted/manual or written-rights gate; reverify policy |
| **PRLog** | Promotional publishing, not earned coverage | Capability-specific candidate; verify eligibility, rights and cost |
| **PR.com** | Promotional publishing candidate | Capability-specific candidate; verify eligibility, rights and cost |
| **EIN Presswire** | Paid distribution; automation rights not assumed | Restricted/manual or written-rights gate; reverify policy |
| **Business Wire** | Paid wire distribution | Capability-specific candidate; verify eligibility, rights and cost |
| **PRWeb** | Paid release distribution | Capability-specific candidate; verify eligibility, rights and cost |
| **BetaList** | Maker discovery / agent-drafting candidate | Capability-specific candidate; verify eligibility, rights and cost |
| **Product Hunt** | Maker-led launch / discovery | Capability-specific candidate; verify eligibility, rights and cost |
| **Show HN** | Maker-led community submission | Capability-specific candidate; verify eligibility, rights and cost |
| **HubSpot** | Customer/partner story programmes | Capability-specific candidate; verify eligibility, rights and cost |
| **Zapier** | Partner/integration ecosystem | Capability-specific candidate; verify eligibility, rights and cost |
| **Shopify** | Marketplace / partner eligibility candidate | Capability-specific candidate; verify eligibility, rights and cost |
| **WOCCU** | Educational speaker/appearance route | Capability-specific candidate; verify eligibility, rights and cost |

### Search, citations, monitoring and growth measurement

| Tool/source | Retained research role | Proposed adoption state |
|---|---|---|
| **Screaming Frog** | Site and attribution audits; free URL limit | Capability-specific candidate; verify eligibility, rights and cost |
| **Ahrefs** | Verified-site audits / source discovery | Capability-specific candidate; verify eligibility, rights and cost |
| **Bing Webmaster** | Search / observed AI-citation reporting candidate | Capability-specific candidate; verify eligibility, rights and cost |
| **PostHog** | Product analytics and experiments | Capability-specific candidate; verify eligibility, rights and cost |
| **GrowthBook** | Experimentation and cohort analysis | Capability-specific candidate; verify eligibility, rights and cost |
| **Google Business Profile** | Eligible local-business identity and presence | Capability-specific candidate; verify eligibility, rights and cost |
| **Google Alerts** | Mention monitoring candidate | Capability-specific candidate; verify eligibility, rights and cost |
| **HIBP** | Utility-led expert visibility precedent; data rights are scoped | Capability-specific candidate; verify eligibility, rights and cost |
| **AMEC** | Outcome measurement framework | Capability-specific candidate; verify eligibility, rights and cost |

### Memory, ranking and learning — later-stage candidates

| Tool/source | Retained research role | Proposed adoption state |
|---|---|---|
| **Splink** | Entity resolution / namesake disambiguation | Advanced candidate after evidence/quality gates |
| **Graphiti** | Graph-memory candidate; defer absent demonstrated need | Advanced candidate after evidence/quality gates |
| **Neo4j** | Graph database alternative; not required for pilot | Advanced candidate after evidence/quality gates |
| **LightGBM** | Outcome-based ranking candidate | Advanced candidate after evidence/quality gates |
| **Vowpal Wabbit** | Bandit/learning candidate requiring valid logged outcomes | Advanced candidate after evidence/quality gates |
| **DSPy** | Prompt/program optimization research | Advanced candidate after evidence/quality gates |
| **GEPA** | Prompt-evolution research | Advanced candidate after evidence/quality gates |

### Consented customer communication and mailing

| Tool/source | Retained research role | Proposed adoption state |
|---|---|---|
| **Telegram** | Bound customer request/reply channel | Capability-specific candidate; verify eligibility, rights and cost |
| **WhatsApp** | Business-verified, opted-in messaging candidate | Capability-specific candidate; verify eligibility, rights and cost |
| **Amazon SES** | Opt-in transactional/service email infrastructure | Capability-specific candidate; verify eligibility, rights and cost |
| **listmonk** | Owned opt-in mailing list candidate | Capability-specific candidate; verify eligibility, rights and cost |
| **Mautic** | Marketing automation alternative | Alternative, not an additional default layer |

### Provider and startup-credit research

| Tool/source | Retained research role | Proposed adoption state |
|---|---|---|
| **Groq** | Model/transcription provider candidate; free-tier scope review | Alternative, not an additional default layer |
| **OpenRouter** | Model-routing/provider candidate | Alternative, not an additional default layer |
| **DeepSeek** | Model candidate; old version/rate claims need recheck | Alternative, not an additional default layer |
| **Gemini** | Model candidate; free-tier regional/data-use limits | Alternative, not an additional default layer |
| **AWS** | Cloud credits and infrastructure candidates | Capability-specific candidate; verify eligibility, rights and cost |
| **Microsoft** | Startup-credit programme research | Capability-specific candidate; verify eligibility, rights and cost |
| **Google** | Startup-credit programme research | Capability-specific candidate; verify eligibility, rights and cost |
| **Stripe Atlas** | Company-formation/perks candidate; not a grant guarantee | Capability-specific candidate; verify eligibility, rights and cost |

## Appendix B — Individual 50-layer coverage checklist

All charter investigations remain in scope as capabilities, not promises inside either paid tier.

| Layer | Original investigation | Owning capability |
|---|---|---|
| 01 | Free and low-cost press-release publishing: actual availability, indexing, audience and restrictions. | Publishing and distribution |
| 02 | Paid wire economics: syndication versus real newsroom pickup, small-business packages and rights. | Publishing and distribution |
| 03 | Owned newsroom and canonical publishing: a durable asset versus duplicate-content noise. | Publishing and distribution |
| 04 | Founder launches, product directories and discovery communities: eligibility and repeatability. | Publishing and distribution |
| 05 | Specialist newsletters and independently run trade publications: contribution and sponsorship access. | Publishing and distribution |
| 06 | Local and regional media: authentic local angles, submission routes and geographic expansion. | Editorial access and appearances |
| 07 | Trade journals and professional association publications: expert contributions and member access. | Editorial access and appearances |
| 08 | Podcast, webinar and interview guest acquisition: bookings, preparation and measurable outcomes. | Editorial access and appearances |
| 09 | Bylines, op-eds and contributed articles: editorial criteria, rights and AI rules. | Editorial access and appearances |
| 10 | University, alumni, chambers and ecosystem media: affiliation-based distribution and eligibility. | Editorial access and appearances |
| 11 | Public-data research and reproducible original statistics: credible low-cost news assets. | Original evidence and data research |
| 12 | Micro-surveys and audience panels: sample quality, costs and journalist utility. | Original evidence and data research |
| 13 | Customer-owned anonymized data and benchmarks: consent, privacy and differentiation. | Original evidence and data research |
| 14 | Experiments, demonstrations and open tools as news: real utility and verifiable findings. | Original evidence and data research |
| 15 | Recurring indices, reports and calendars: sustainable production and repeat citations. | Original evidence and data research |
| 16 | Broken-link and resource-page opportunities: legitimate value replacement, not link spam. | Citation and presence stewardship |
| 17 | Unlinked mentions, attribution repair and image credit: recovery workflows and realistic yield. | Citation and presence stewardship |
| 18 | Expert profiles, business listings and structured identity: legitimate eligibility and search benefits. | Citation and presence stewardship |
| 19 | Public repositories, datasets and knowledge resources: citation opportunities and governance. | Citation and presence stewardship |
| 20 | AI search and answer-engine discovery: observable evidence versus speculative optimization claims. | Citation and presence stewardship |
| 21 | Co-authored reports and joint research with noncompeting businesses. | Partners and collaborations |
| 22 | Partner marketplaces, integrations and case-study programs: access and earned distribution. | Partners and collaborations |
| 23 | Creator, newsletter and community collaborations: permissions, pricing and real audience quality. | Partners and collaborations |
| 24 | Events, panels, awards and speaking: legitimate authority versus pay-to-play vanity. | Partners and collaborations |
| 25 | Mutual expert networks and collective newsrooms: incentives without manufactured endorsements. | Partners and collaborations |
| 26 | Newsjacking and expert commentary triggered by news: relevance and contact permission. | Timing and opportunity intelligence |
| 27 | Regulatory, procurement and policy changes as expert opportunities. | Timing and opportunity intelligence |
| 28 | Seasonal, anniversary and editorial calendars: recurring proactive campaigns. | Timing and opportunity intelligence |
| 29 | Competitor coverage reverse engineering: outlet-fit signals, not copying or scraping restricted data. | Timing and opportunity intelligence |
| 30 | Reporter requests and personal feeds: a permission-aware supplementary pipeline. | Timing and opportunity intelligence |
| 31 | Open web discovery, RSS and public news datasets: coverage, licences and operational cost. | Extraction, delivery and durable infrastructure |
| 32 | Extraction, transcription, multilingual processing and evidence-grounded authoring tools. | Extraction, delivery and durable infrastructure |
| 33 | Outreach preparation and human-approved delivery infrastructure: lawful workflows and deliverability. | Extraction, delivery and durable infrastructure |
| 34 | Monitoring, attribution and publication verification: canonical pages, duplicates and deletions. | Extraction, delivery and durable infrastructure |
| 35 | Workflow orchestration, self-hosting and reliability: licence constraints and true cost of operation. | Extraction, delivery and durable infrastructure |
| 36 | Monthly deliverable portfolio and idle-month fallback: valuable outputs under expert control. | Portfolio economics and recurring value |
| 37 | Unit economics and capacity: subscription margin at explicit price hypotheses and labour assumptions. | Portfolio economics and recurring value |
| 38 | Customer segmentation by genuine newsworthiness, budget and access: what not to promise. | Portfolio economics and recurring value |
| 39 | Retention, onboarding and outcome reporting: avoid activity theatre and false attribution. | Portfolio economics and recurring value |
| 40 | Service-plus-software, credits and partner fulfilment: risk allocation and pause/cancel design. | Portfolio economics and recurring value |
| 41 | Geographic and multilingual whitespace: lower competition, local credibility and qualified translation. | Trust, localization and source rights |
| 42 | Supply partnerships, reseller rights and overlooked permitted access: contractual opportunities. | Trust, localization and source rights |
| 43 | Sponsorship and native placement: honest disclosure, economics and customer usefulness. | Trust, localization and source rights |
| 44 | Earned/paid/syndicated/owned quality classification: audience, permanence, relevance and fraud detection. | Trust, localization and source rights |
| 45 | Legal and platform constraints for proactive channels: consent, copyright, AI, privacy and spam. | Trust, localization and source rights |
| 46 | Expert evidence graph and reusable story inventory: customer-specific compounding assets. | Evidence memory, reuse and outcome learning |
| 47 | Owned data/report → specialist coverage → wider coverage: escalation ladder. | Evidence memory, reuse and outcome learning |
| 48 | Useful tool → community adoption → citations → expert inbound: utility-led distribution. | Evidence memory, reuse and outcome learning |
| 49 | Podcast/partner appearances → reusable source material → editorial contributions: rights-aware reuse. | Evidence memory, reuse and outcome learning |
| 50 | Adaptive portfolio allocation and defensibility: learning from verified outcomes without empty guarantees. | Evidence memory, reuse and outcome learning |

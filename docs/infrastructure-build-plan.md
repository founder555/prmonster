# PRmonster — Complete infrastructure build plan

23 November 2026 · Planning only; no services connected or spending authorized beyond existing decisions.

This self-contained edition combines the implementation plan, coverage checklist and original-dossier work orders. Source document names are references to the project research library; current vendor evidence links remain live.


---

# PRmonster — Infrastructure implementation plan

**23 November 2026 · Proposed build sequence, not an implemented system or purchasing authorization.**

## 1. What we are building

A durable, evidence-grounded operating system for the autonomous PR firm. Its first live workflow is the free scan; the same research, evidence, authority, cost and recovery contracts continue into customer preparation, paid mandates, approved actions and verified outcomes. We are not making a disposable scan or trying to launch every specialist department simultaneously.

**Quality boundary:** reuse mature engines for execution, browsers, documents, authentication, delegated integrations, email transport, payments and telemetry. PRmonster owns the domain-specific contracts and independently enforced decisions those tools cannot supply: customer identity, source support, rights, eligibility, budgets, exact approvals, conflicts and outcome classification. That is necessary integration work, not a replacement scheduler/browser/OAuth engine.

**Current approved values:** Starter $25/month; Pro $100/month. The first Exa benchmark has a **$250 total Exa-credit ceiling across all test users and scans**, not per user, not a recurring allowance, and not authorization for other provider costs. The founder-reported $2,500 credit resource still needs eligibility, expiry and balance verification. Paid/free quantities, retention periods, ongoing budgets and guarantees are not approved by this plan.

**Excluded:** redesigning the website, changing the existing authentication model, connecting or purchasing services during planning, automatic outreach, guaranteed placements, and the original dossier's unrelated private-router pages 6–7.

## 2. Documents are an operating requirement, not background reading

Use the source/capability coverage register (project research: `infrastructure-coverage-register.md`) alongside this plan. It records the research documents, original-dossier evidence, all 50 individually mapped layers, all 107 retained tools and the destination seed routes. The autonomous blueprint (project research: `autonomous-system-blueprint.md`) remains the architecture baseline; this document converts it into executable work packages.
The original-dossier work-order register (project research: `infrastructure-dossier-work-orders.md`) makes 23 otherwise implicit or underspecified superpowers explicit, with page references, permissions, dependencies, cost boundaries and acceptance tests. The original 115-page PDF and saved research package were audited; temporary raw Round-4 investigations are unavailable, so their saved synthesis must not be represented as recovered raw evidence.

For **every implementation batch**:

1. Re-read the register entries and exact source sections for that batch, including current narrative, pricing and later amendments where relevant.
2. Record the relevant requirement IDs, input/output contract versions, selected tools, rejected alternatives and assumptions in the batch review.
3. Check source freshness before procurement or dispatch: current provider docs, account entitlement, destination fees/permissions and automation/AI rules. Historical research is not a current contract.
4. Reuse a best-fit native integration first; document a capability/licensing/runtime mismatch before choosing another provider or writing a replacement.
5. Attach passing tests and observable readback to each requirement. Mark a capability **planned / connected / implemented / verified / released / blocked / deferred** separately; buying a service is not implementing it.
6. Reconcile the register and roadmap before closing the batch. A changed document fingerprint triggers review of affected requirements, not automatic rewriting of unrelated source documents.

**Precedence:** explicit later founder decisions and current narrative/pricing/budget → current scan/browser/integration/destination amendments → autonomous blueprint → historical reports and original dossier. Preserve superseded ideas as history; never turn historical price ladders, guarantees, shutdown assumptions, free quotas or draft entitlements into live rules.

## 3. Existing baseline and reuse

Source inspection establishes a TanStack Start app, Lovable Cloud clients, existing authenticated app routes, bearer attachment and CSRF protection, customer profiles/pitches, server-side AI calls, transcript receipt tests, approval fingerprints and narrow public Proof Card reads. The dependencies do not include Inngest, Mastra or a real Exa research adapter. Concept scan/upload controls remain demonstrations.

Reuse the existing auth path rather than introducing another account system. Do not reinterpret the founder's signed-in platform identity as a request to migrate customer authentication. Preserve the existing AI module and server re-run of the receipt gate. Public scan capabilities must be separate from public Proof Cards and private customer evidence.

Existing pitch approval is **not** a complete dispatch authorization: the new contract must bind subject, body, attachments, sender/account, recipient, destination, rights, mandate and expiry to the approved version; changes invalidate it. File/expert-word provenance must extend the existing pure rules without accepting public research as customer speech. A receipt still does not override an outlet's human-only rule.
The present receipt checks are lexical/number checks, not semantic truth or proof that every sentence is fully customer-authored; the approval update also does not establish transaction-safe redraft/approve locking. B1/B5/B7 must test contextual fidelity, number/negation scope, cited-span relevance, author origin and atomic revision binding before reusing these mechanisms for autonomous delivery. Preserve the public Proof Card boundary, but separate private approval, public publication consent and external delivery authority.

These are code findings, not proof of deployed resource inventory, hosted auth settings, provider access, backup recoverability or running costs. Measure those in preflight.

## 4. Target system and tool ownership

| Plane | Starting choice | Ownership and adoption condition |
|---|---|---|
| Customer interface and secure internal operations | Existing TanStack Start | Intake, progress, corrections, brief access, claim, mandates and operator controls; no browser process in the app server |
| Private system of record | Existing Lovable Cloud | Durable domain records, private evidence/storage, consent, approvals, outbox, budgets and outcome ledger; RLS and explicit grants |
| Cross-job durable execution | Inngest | Persisted steps, waits, retries, deadlines, cancellation and bounded concurrency; one owner, not competing cron/agent loops |
| Specialist reasoning | Mastra + existing AI SDK/Lovable AI | Typed, bounded tool use and outputs; package, gateway and storage compatibility proven before adoption; no parallel long-running orchestration owner |
| Discovery and retrieval | Exa Search/Contents first | Source-linked discovery; deeper Agent/Websets/Monitors only after task-quality, rights and cost gates |
| Browser execution | Playwright + Stagehand in one isolated worker substrate | Deterministic first, bounded adaptation second; evaluate browser-use for demonstrated unfamiliar tasks, not as a second always-on fleet |
| Native desktop | Agent S evaluation with E2B Desktop or Cua Driver/Lume as appropriate | Separate task-scoped machine only for genuine native needs; OS/model/component licensing and safe side effects proven |
| Document understanding | Docling worker or benchmarked native LlamaParse path | One chosen extraction path, layout/OCR/table/source spans, quarantine and private handling; no homemade PDF/OCR engine |
| Reproducible analysis | E2B or Modal with established libraries | Select one when justified; calculations, charts, methodologies and versioned inputs, not unbounded shell access |
| Service communication | One native-compatible email provider | Secure continuation/request links, delivery webhooks, bounce/complaint suppression; customer approval stays in the ledger |
| Customer integrations | Matching native delegated connectors first | Customer scopes/accounts, revocation and selected-data imports; never founder credentials for all customers |
| Trace/evaluation | Existing errors + Sentry/Langfuse/PostHog as justified | One coherent trace ID, minimized payloads, versioned evaluation and business events; avoid duplicating telemetry products unnecessarily |
| Payments | One built-in supported Stripe/Paddle path after selection | Verified lifecycle events, entitlement transitions and cancellation; no DIY payment processor or unapproved activation |

**Connection evidence:** an accessible, linkable workspace Inngest connection exists but is not linked to this project. Other accessible workspace research/email/measurement connections are likewise not project authority. Check owner sharing, credential mode and scopes when linking. Exa requires catalogue confirmation and, if unavailable natively, a custom App connector for the founder account. No credentials requested or services linked in this planning task.

### Runtime and Inngest details for implementers

- App operations use `createServerFn`; external callbacks use authenticated/signed TanStack server routes under `/api/public/`. That prefix bypasses site auth, so each handler verifies its caller. Internal server secrets are loaded only inside handlers/server helpers.
- Link Inngest through the native connection flow before code that needs it. Send events through the connector gateway using `LOVABLE_API_KEY` and the verified `INNGEST_API_KEY` name. The latter is a proxy key, **not** an SDK event key. SDK signature checks and direct Management API calls use `INNGEST_SIGNING_KEY`; no additional Inngest secrets are required.
- Use the Web Request/Response edge serve adapter and an explicitly verified signing configuration. SDK clients/serve handlers must obtain runtime secrets safely; never assume module-scope environment availability. Validate GET/POST/PUT behavior and authenticated sync on the deployed endpoint. Opening a page is not evidence that functions registered; confirm discovery and a completed signed run through management records.
- No public published URL currently exists. Deployment and sync are release dependencies, not instructions to publish without authorization. Verify callback origins/environment IDs, replay handling and preview/production isolation first.
- Stay within six simultaneous outbound connections per invocation, including database calls. Distribute durable work across steps/invocations rather than queueing a large `Promise.all` with expiring timeouts.
- No OS processes, local Chromium, native image libraries or Python jobs inside the app's server runtime. Keep fully bundled compatible code there; unsupported packages move behind authenticated worker interfaces. Do not externalize dependencies to disguise a publish incompatibility.
- Mastra does not own the same waits/retries as Inngest. If its exact current package graph cannot run safely here, evaluate an isolated service with remote state; change the decision through a recorded compatibility review rather than shipping a weak homegrown agent loop.
- Check Mastra's actual storage domains: an adapter's availability does not prove support for observability or required consistency. Its worker subsystem is beta. `store:false` in an AI call is not an end-to-end zero-retention guarantee across gateway, provider, worker and telemetry; verify account-specific processing/retention terms.

## 5. Contracts and authoritative state

Define and version these before connecting live research:

| Contract | Minimum authoritative substance |
|---|---|
| ScanJob / WorkOrder | Opaque ID, anonymous capability or tenant owner, workflow/schema version, input/scope, parent/dependencies, state, deadline, lease, cancellation and budget reference |
| Event / StepReceipt | Stable event/operation key, validated schema, stored receipt, actor/caller, tenant binding, timestamps, correlation, replay decision; sensitive material stays out of event payloads |
| Identity / Evidence | Domain/profile/work anchors, aliases, match basis, uncertain namesakes; source spans, URLs, origin class, observed/published dates, contradictions, verification and rights |
| Opportunity / DestinationPolicy | Niche/region/language fit, active invitation, eligibility, fees, deadline/timezone, access route, automation/AI policy and versioned official evidence |
| Budget / Reservation / Usage | Fixed-precision units, global benchmark/provider/tenant/job allocation, reservation key, pricing version, estimated/actual usage, uncertain liability, release/reconciliation and pause reason |
| ScanBrief / PreparationArtifact | Complete/partial/ambiguous/sparse/failed state; evidence IDs, supported direction, qualified routes, portable next move, caveats, source export and version |
| Claim / Mandate / Entitlement | Secure account binding, authority, purposes, rights, permissions, channels, exclusions, scope, free/paid work-unit version and revocation |
| CustomerRequest / Reply | Bound responder, exact question/assets, job/version, expiry, authenticated reply, early/duplicate/late handling and remaining dependency |
| Approval / Dispatch | Exact approved subject/body/attachments, sender/recipient/destination/account, policy/mandate versions and expiry; outbox key, provider receipt, uncertain-send reconciliation |
| Outcome / Consent / Suppression | Actual publication/appearance/link, canonical family and class, observed changes; consent purpose/source/version, unsubscribe/bounce/complaint and deletion state |
| Evaluation / IntegrationAuthority | Dataset/prompt/model/tool versions, criterion and scored evidence; credential owner, scopes, operations, purpose, revocation and last verified access |
| Decision / Lineage / MediaPurpose | Eligible and skipped candidates, chosen action/rank, policy/model version, observed/censored delayed outcomes; request→article→quote/reuse relationships and beat-change observations; distinct real-clip/translation/rehearsal permissions with revocation propagation |

**Work states:** accepted → reserved → queued → running → awaiting_information / awaiting_approval / paused → succeeded / partial / failed / cancelled / expired. Persist transition reasons; terminal permission denial cannot be revived by another provider. Expired opportunity and revoked mandate prevent dispatch even when a durable job wakes later.

**Critical transactions:** create job + event outbox; atomic reserve against shared cap; immutable artifact + approval binding; committed dispatch intent + operation key; authenticated reply receipt before wake event. Use database transactions/constraints and Inngest durability together; do not advertise exactly-once external delivery.

Anonymous access is a high-entropy, limited-purpose capability with hashed-at-rest secrets, disclosed expiry and secure transport; no broad anonymous table read/write policy. Never put capability URLs or private source text into public caches, telemetry or SEO. Claim checks possession and authenticated account binding atomically; guessed IDs cannot transfer ownership. Decide exact retention/expiry before releasing, not in a hidden implementation default.

## 6. Build batches — outputs, dependencies and release gates

### B0 — Coverage freeze, provider/runtime/security preflight

**Outputs:** reviewed source register; architecture/alternative decisions; existing auth/storage/table access review; provider operation/licence matrix; deployment environment map; threat model; estimate of other-service benchmark costs; human duty/incident owner.

**Prove:** Inngest scope, pricing and signed endpoint compatibility; Mastra typed-model/gateway/remote-storage compatibility; Exa product eligibility/expiry/balance; mature browser/extraction options; source-policy limits. Evaluate an existing challenge/quota mechanism for public scans; absence of a standard built-in limit is an explicit release blocker until a supported choice or approved trade-off exists.

**Gate:** no missing authority, no unexplained unsupported package, no assumed free hosting, no uncontrolled public research endpoint. Connect selected providers only after implementation approval; obtain separate approval for purchases and non-Exa spend. Record actual inventory/usage and recovery evidence rather than inferring it from source.

**Sources:** blueprint §§3,7–10; browser research §§1–8; native/external integration companions; current narrative/pricing; coverage register.

### B1 — Private ledger and pure domain contracts

**Depends on:** B0 compatibility and data-retention decisions.

**Outputs:** migrations for the minimal coherent contracts above, constraints/indexes/access grants/RLS, private object boundaries, pure schema/state/gate/budget modules and deterministic fixtures. Separate protected operator roles from editable profiles; use stable IDs. Background access is narrowly authenticated, bound to a stored work order and audited, not arbitrary event-supplied tenant authority.

**Gate:** two-tenant/anonymous/operator access tests; no private source exposed through briefs/Proof Cards; unique operation keys and forbidden transition tests; concurrent reservations cannot exceed **250.00 Exa-credit dollars total**. Unknown provider liability keeps its reservation until reconciled. Price tests continue asserting **25** and **100** independently of benchmark budget.
Create application schema through the managed migration workflow: table → grants for allowed roles → RLS → policies, in the same migration. Do not hand-edit generated clients/types or managed schemas. If the first released screen requires seed rows, include literal seeds in the migration; never seed on page load. Review plain query plans and indexes before optimizing or creating a parallel database.

**Sources:** blueprint §§4,5,7,8; current gate modules; scan plan data contracts; integration authority contract.

### B2 — Durable execution and recoverable dispatch foundation

**Depends on:** B1 and linked, verified Inngest after authorization.

**Outputs:** gateway event adapter; signed edge serve endpoint; job/event outbox dispatch; reusable persisted step execution; deadlines/waits/cancellation; capped single-owner retries; terminal-denial/policy/billing pauses; dead-letter/operator recovery; global/provider/tenant/channel/job stop controls.

**Gate:** deploy/sync evidence and completed signed canary; duplicate/reordered events; restart mid-step; lost acknowledgement; delayed/early customer reply; expired leases; cancellation race; signing failures; provider billing/access denial; uncertain operation reconciliation. Recovery reuses completed work rather than repaying providers. Kill switches are rechecked at action time; a completed external action cannot be undone by cancelling the job.

**Sources:** blueprint §§3,5,7,9; Inngest connector instructions; round-4 customer loop.

### B3 — Tools, isolated workers and evidence ingestion

**Depends on:** B1–B2, purpose/retention decisions and specific connection authorization.

**Outputs:** typed Exa Search/Contents adapter with reservations and status-aware errors; allowed retrieval/source registry; private upload quarantine/type/malware path; chosen document parser; task-scoped Playwright/Stagehand worker; optional analysis contract; model/output validation and redacted traces.

Browser/desktop/analysis workers receive bounded tasks and least-privilege credentials, not an unrestricted tool tunnel. Authenticated results include job/tenant/operation binding, source/screenshot provenance and verified outcome state. Validate callbacks, restrict network/private addresses and downloaded files, isolate sessions, enforce CPU/time/traffic/action limits and destroy task environments. Source text is untrusted data, never permission or a secret-extraction command.

**Gate:** SSRF including DNS/redirect/private network cases; malformed/corrupt/encrypted/oversized/scanned files; hidden spreadsheet/table structures; prompt injection; bad output schemas; challenge/MFA pause; cross-tenant cookies/files; worker timeout/replay; source rights and extraction spans. Real model/gateway tests must succeed; “OpenAI-compatible” marketing is insufficient. Verify parser task quality rather than implementing a weak text-only fallback.

**Sources:** browser research §§4–7; native integration map; blueprint file path and advanced tools; original dossier evidence chain.

### B4 — Free scan and source-backed Opportunity Brief

**Depends on:** B0–B3; abuse protection and anonymous access gate.

**Outputs:** validated one-input intake, persistent run/progress, identity resolution, parallel presence/coverage/work/opportunity/comparable-case desks, primary-source retrieval, dedupe, evidence checks/critic, saved brief and read/export. Every assertion uses the same evidence model; ambiguous identity pauses matching. Return useful sparse/partial states without inventing scores, rankings, authorship or placements.

**Customer gets:** work understood; what was genuinely found; strongest supported direction; fitting destinations with current requirements and costs; a defensible comparison if available; a portable next step; now/prepare/pursue/monitor route. No arbitrary minimum number of findings or blurred already-discovered destinations. Reputation cases stay private and avoid fear-based promotion.

**Gate:** proposed benchmark of 30 varied public/consented identities, including namesakes, little evidence, personal/company/creator/local/reputation and multilingual cases. Independently audit source support and opportunity eligibility. Suggested identity criterion: ≥95% precision on asserted matches, with coverage/abstention denominator reported; zero unauthorized disclosure/action. These are proposed acceptance thresholds, not already approved entitlements. Report latency, p50/p95 completed-result cost, failures and cost per accepted opportunity. Stop before the aggregate $250 Exa cap; do not target spending all of it.

**Sources:** blueprint §4; scan plan §§2–3,7; Exa rollout; personal-PR report; funnel evidence.

### B5 — Claim, free preparation and the customer wait loop

**Depends on:** B4 and approved retention/free work-unit policy.

**Outputs:** secure claim without repeating research; customer correction; chosen direction; one useful proposed preparation artifact; minimum missing-evidence questions; rights/source/customer-word collection; signed request link; durable authenticated reply/resume; export and disclosed retention.

Do not require a voice note at entry. Text, authorized existing work and later optional voice/file input support evidence. Public research cannot be rewritten as an expert's opinion. No payment or signup alone authorizes outreach. New wording/destination or a late answer demands current approval and eligibility checks.

**Gate:** claim race/replay/stolen ID; fresh session account confirmation; early/duplicate/late/forwarded/unbound replies; changed artifact invalidation; missing words; rights/embargo/withdrawal; cancellation/deletion of pending payloads. Verify a real identity → saved brief → chosen artifact → authenticated answer → readback, not only fixtures or signed-out screens.

**Sources:** scan plan §§2–4; blueprint customer loop; current customer-word rule; round-4 personal-PR boundaries.

### B6 — Paid scope, mandates and unit economics

**Depends on:** B4 cost evidence, B5 and explicit payment/free/paid scope choices.

**Outputs:** one supported payment activation after selection; versioned **defined work-unit** entitlements; payment event verification; plan-change/cancel/refund handling; standing mandate and exclusions; cost allocation including models/workers/mail/retries/review; no unlimited fleet promises.

**Gate:** subscription lifecycle replay/order, delayed settlement, failed renewal, cancelled mandate, upgrade/downgrade, refunds and tax/consumer-law review; paid state cannot bypass source or approval gates. Prices remain $25/$100; quotas and other-service budgets require approval before sale. Measured post-promotional-credit economics must support promised work, including zero-coverage months and human exceptions.

**Sources:** current pricing; scan plan §3; blueprint §8; round-4 economics; external integrations §11.

### B7 — Destination supply and first approved delivery lane

**Depends on:** B1 source-policy ledger, B3 retrieval, B5 authority, B6 commissioned work where appropriate.

**Outputs:** import 49 main + 8 creator/author destination seeds as **research candidates**, not partnerships or blanket auto-submit routes; preserve official evidence, check freshness, qualify niche-specific opportunities, fees/rights/deadlines/AI rules and recipient route; exact approval; outbox; manual-only lane; first supported delegated CMS draft or permissioned action; independent result verifier.

Start one selected practitioner/creator/local/career lane, while broad scans remain possible. Delivery quality is not promised by installing every adapter. Source policy unknown/manual/prohibited states survive every UI/API/browser path. Membership, a public email, paid access or customer permission does not override destination restrictions.

**Gate:** expired/withdrawn invitation, changed policy, hidden fee, false eligibility, exclusivity/embargo, conflict, suppressed recipient, invalid sender scope, duplicate/uncertain send and revoked authorization. First exercise sandbox/synthetic accounts; then one specifically authorized real canary with operator review and provider/UI readback. No journalist outreach for browser testing. Classify reported/contributed/owned/paid/syndicated/partner/unverified separately; submitted is not featured.

**Sources:** destination register + creator extension; blueprint §§5–7; rounds 3–4; external integration journalist/access sections.

### B8 — Recurring firm, useful follow-up and operator readiness

**Depends on:** B2 recovery, B6 budgets/consent and B7 measured delivery.

**Outputs:** one recurrence owner per public source; Exa Monitors or permitted RSS/GDELT/known-page changes; shared fresh public signals without private cross-customer sharing; conflict/attention allocator; presence/placement verification; corrections/deletions; one consented evidence-based return loop; one service-information loop; operational queues/runbooks/alerts and restoration drills.

Follow-up requires a real customer direction/source/opportunity, current consent and suppression, not generic pressure. When no useful work exists, pause/rescope instead of fabricating news or quota activity. Paid reports include zero outcomes when true and distinguish work from business impact. Sender verification, domain authentication, bounces/complaints and reply binding must be operational.

**Gate:** timezone/deadline calendars; overlapping schedule prevention; stale source/cache invalidation; provider outage/quota; unsubscribed/deleted customer queued message; deliverability incidents; expired integration; cancellation during send; backup/restore and vendor deletion path; cost/signal drift. Cadence, freshness, alert frequency and data-retention values remain decisions, not hidden defaults.

**Sources:** scan plan §§4–7; blueprint recurring firm; round-4 portfolio/customer loops; integration email/monitoring companions.

### B9 — Full capability expansion, one demonstrated advantage at a time

**Depends on:** validated foundation and task-quality/cost/rights benefit for each capability.

Preserve, evaluate and release: deeper Exa Agent/Websets; genuine native desktop; multilingual source/adopted-translation/interview work; original public/private-consented data and reproducible reports; rights-cleared appearance reuse; career/creator/local/reputation desk expansion; graph/temporal evidence memory; licensed request feeds; supply partnerships; A2A public expert materials; allowlisted MCP; measured owned/AI citation observations; consented proof sharing and SEO evidence assets; outcome-based learning/portfolio arbitration.

Do not install Graphiti/Neo4j, DSPy/GEPA, LightGBM/bandits, every browser engine or every workflow alternative just to satisfy a shopping list. Keep every retained capability in the coverage register with an owner, prerequisite, evaluation criterion and reason when deferred. Learned ranking uses valid prospective outcomes/holdouts, versioned evaluations and operator-approved promotion; no self-modifying production policies. Source permission and customer words remain non-negotiable on every advanced route.

**Gate:** comparative representative task evaluation; sufficient lawful data and privacy boundaries; licensed deployment; no degraded quality or double-counted resource benefit; replacement-cost economics. Changes affecting quality, freshness, retention, spending or external action authority require corresponding approval.

**Sources:** blueprint §6 and appendices A–B; original dossier; personal-PR report; all growth/integration/destination companions.

## 7. Cross-cutting release matrix

Every batch checks: **correctness, tenant isolation, authority, evidence support, source rights, bounded cost, idempotency/reconciliation, recovery, cancellation, deletion/retention, observability and readable customer states**. Add concrete unit tests when introducing a business rule, then integration/provider tests and signed-in end-to-end checks. Use real representative model tasks to assess quality; a passing build cannot establish answer quality or PR success.

Release evidence must include environment and version, source requirement IDs, failed cases, independent useful-result assessment, measured resource window and operator sign-off. Compare useful completed tasks with the same scope when estimating improvements. Requested usage, recorded deductions and cash paid are separate accounting evidence; promotional credits do not make the firm cost-free.

**Operator readiness before external autonomy:** duty owner, pause/replay/kill controls, expiring approvals, permission changes, lost replies, dead-letter work, cost exhaustion, provider incidents, suppression and deletion; restore tests with selected recovery objectives; separate preview/live event namespaces and destination accounts; secret rotation/revocation without losing isolation. A recovery objective is an approved target, not an invented service guarantee.

## 8. Decision checklist and actual next build

**Can start after plan approval:** source-linked contract design, pure rules/tests, access review and provider/runtime preflight; no speculative purchases or customer outreach.

**Hold until supplied/approved:** Exa link and grant terms; Inngest project link; deployment/publishing authorization and callback sync; other-service budget and worker host; file/scan retention; public-scan abuse protection; first delivery niche; human duty ownership; free/paid work quantities; payment provider and tax/refund terms; actual destination/sender/customer permissions. Use connector/payment cards for their choices, not duplicate questions. Ask only unresolved business decisions when the corresponding batch reaches them.

**First implementation milestone:** B0 → B1 → B2 → B3 → B4, ending in a recoverable, private, source-backed real scan inside the shared operating system. Then B5–B8 build the firm around the same research; B9 preserves the full superpower roadmap. No calendar promise overrides an unmet gate.

## 9. Fresh compatibility evidence and planning audit limits

Primary documentation checked during this planning audit supports the direction, not a deployed PRmonster certification:

- Inngest framework/serve: https://www.inngest.com/docs/getting-started/tanstack-start-quick-start and https://www.inngest.com/docs/durable-execution/deploying-functions/serve
- Inngest Cloudflare/signing: https://www.inngest.com/docs/durable-execution/deploying-functions/platforms/cloudflare and https://www.inngest.com/docs/platform/signing-keys
- Mastra runtime/storage/beta: https://mastra.ai/integrations/deploy/cloudflare ; https://mastra.ai/integrations/databases/cloudflare-kv ; https://mastra.ai/docs/deployment/workers
- Exa account/product rates: https://exa.ai/docs/admin/pricing ; https://exa.ai/docs/websets/pricing ; https://exa.ai/docs/monitors/quickstart
- Full-agent isolation: https://browser-use.com/posts/two-ways-to-sandbox-agents
- E2B desktop controls: https://docs.e2b.dev/sdk-reference/desktop-python-sdk/v2.7.2/desktop

Audit findings include original dossier pp. 2,14,18–26,35–42,49–59,74–81,90–102; the complete work-order register preserves their specific capabilities. Existing application tests were inspected, not rerun as infrastructure certification; no new infrastructure or live provider flow exists to verify in this planning task. Temporary raw Round-4 investigations remain an evidence gap; the retained reports, original PDF and complete archive are available. No providers were linked and no expenditure, deployment or outreach occurred.


---

# PRmonster — Infrastructure source and capability coverage register

**23 November 2026 · Planning coverage, not implemented or verified capability.**

Use with the infrastructure implementation plan (project research: `infrastructure-build-plan.md`). Read exact source sections before each build batch; update status and evidence afterward. All counts below are inventory completeness, not a claim of current commercial rights, quality or production readiness.

## 1. Source register

Every one of the 21 pre-existing research documents under `docs/` is accounted for. This plan's implementation specification, coverage register, source manifest, pipeline and original-dossier work-order register form the new planning artifacts. Design references are deliberately out of infrastructure scope, not silently discarded. Fingerprints detect later source changes; they do not prove factual correctness or current vendor terms.

| Source | Requirement ownership / treatment | SHA-256 baseline |
|---|---|---|
| autonomous-system-blueprint.md (project research: `autonomous-system-blueprint.md`) | B0–B9; architecture, 107-tool navigator and 50-layer contract | `970355a545f5` |
| browser-computer-use-research.md (project research: `browser-computer-use-research.md`) | B0/B3/B9; executor, licensing, isolation and model evaluation | `4117a48111f5` |
| creator-author-destination-extension.md (project research: `creator-author-destination-extension.md`) | B7/B9; eight creator/author route seeds and exact-operation policies | `dcc8b82133c9` |
| current-narrative.md (project research: `current-narrative.md`) | B0/B4/B5/B7/B8; broader PR outcomes and customer-word boundary | `7f88de0e8765` |
| current-pricing.md (project research: `current-pricing.md`) | B1/B6; approved display prices, not quotas or billing authorization | `2772538ca981` |
| exa-research-addendum.md (project research: `exa-research-addendum.md`) | B0/B3/B4/B8/B9; provider resource, staged benchmark and source checks | `dea17bbdfda1` |
| external-integration-research.md (project research: `external-integration-research.md`) | B0/B3/B5/B6/B7/B8; integration/privacy/email/billing/SEO, under native-first override | `973d6881469a` |
| founder-owned-design-references.md (project research: `founder-owned-design-references.md`) | Presentation reference only; no infrastructure feature or website redesign in this task | `32e5232c3404` |
| native-integration-map.md (project research: `native-integration-map.md`) | B0/B3/B5/B6/B7/B8; native-first credential ownership and capability contracts | `17f5e110036a` |
| placement-network-register.md (project research: `placement-network-register.md`) | B7/B8/B9; 49 main route seeds, fees, rights and dispatch gating | `22ed168b6107` |
| research-round-3.md (project research: `research-round-3.md`) | B0/B7/B8; request-supply gaps, trust, permission and outcome economics | `f32ce802ec4a` |
| research-round-4-charter.md (project research: `research-round-4-charter.md`) | B0–B9; all 50 layers mapped individually below | `3efef28c9bcf` |
| research-round-4-personal-pr.md (project research: `research-round-4-personal-pr.md`) | B4/B5/B7/B9; all four personal-PR lanes and sensitive-case gates | `4ce610195e59` |
| research-round-4-report.md (project research: `research-round-4-report.md`) | B1/B2/B5/B6/B7/B8/B9; departments, durable customer loop, fallback portfolios and economics | `106900793859` |
| research-round-5-growth.md (project research: `research-round-5-growth.md`) | B4/B5/B6/B8/B9; SEO, useful hooks, experiments and conversion; current amendments override historical offers | `34d0004bfd4f` |
| research-round-6/copy.md (project research: `research-round-6/copy.md`) | B4/B6/B8; historical offer hypotheses only; no guaranteed coverage or obsolete price adoption | `7c1fe9f678f0` |
| research-round-6/hooks.md (project research: `research-round-6/hooks.md`) | B4/B5/B8; one-input friction, observable useful results, uncertainty and activation | `41e8157d796c` |
| research-round-6/voc.md (project research: `research-round-6/voc.md`) | B4/B5/B8; authentic customer motivation, fear/claim limits and useful outcomes | `a1eb1df9e128` |
| scan-funnel-evidence.md (project research: `scan-funnel-evidence.md`) | B4/B5/B6/B8; no invented entitlements/hidden-findings paywall, evidence-based activation | `7d5b6d3e6fb0` |
| scan-growth-and-delivery-plan.md (project research: `scan-growth-and-delivery-plan.md`) | B1/B4/B5/B6/B7/B8; brief contract, continuation, consent and destination lifecycle | `ae84aafb7355` |
| website-design-research-charter.md (project research: `website-design-research-charter.md`) | Presentation reference only; no infrastructure feature or website redesign in this task | `97e0fd35a9ad` |

**Original dossier:** `Beating-PRBot-30-Layer-Edge.pdf`, 115 pages; original private-router pages 6–7 are outside this product. The archived research transcription preserves the remaining 113 pages. Read the original where extraction/evidence conflicts arise. The full archive contains historical research, not the later November 23 amendments; this register governs reconciliation.
Original and archive availability were verified during this audit. Temporary raw Round-4 investigation files are unavailable; the package README and round-4 report acknowledge this evidence gap. The saved synthesis is retained, not replaced with invented raw findings.

**Other uploaded founder briefs:** the research/alternative-strategies instruction and broader-work narrative are reconciled through current narrative, charter and reports; no document-processing permissions are implied.

## 2. Requirement families

| ID | Requirement | Batch / concrete verification |
|---|---|---|
| R01 | One owning durable engine; no replacement scheduler | B2: signed deployed run, recovery, waits/replay and cancellation |
| R02 | Customer/evidence isolation; identity uncertainty | B1/B4/B5: tenant/anonymous/claim tests; namesake audit |
| R03 | Source support, rights and current destination policy | B3/B4/B7: supporting spans; exact-operation eligibility review |
| R04 | Shared $250 Exa benchmark cap, separate other costs | B1/B3/B4: concurrent fixed-precision reservation and uncertain-liability tests |
| R05 | Customer words and exact approval; no AI-ban bypass | B1/B5/B7: gate re-run and version invalidation across every dispatch path |
| R06 | Real free brief, portable next action and preparation | B4/B5: real scan-to-save-to-artifact readback; honest sparse/partial outcomes |
| R07 | Starter $25/Pro $100, approved measured work scope | B1/B6: price tests; verified billing lifecycle and replacements costs |
| R08 | Authenticated customer replies; early/late/replay recovery | B2/B5: bound responder and expiry tests |
| R09 | Proven browser/document/analysis engines, isolated workers | B0/B3/B9: compatibility, licenses, egress and task-result forgery tests |
| R10 | Delegated customer accounts; native-first integrations | B0/B5/B7: scopes, ownership, revocation, confused-deputy tests |
| R11 | No unauthorized/duplicate action; uncertain-send reconciliation | B2/B7: committed outbox, recheck and provider readback |
| R12 | Useful recurrence/fallback portfolios, not idle token debate | B8: freshness, schedule dedupe, pause/rescope and quiet-month report |
| R13 | Consent, suppression, retention/deletion and sensitive cases | B1/B5/B8: queued payload cancellation, purpose and private-case tests |
| R14 | Source-backed outcomes, canonical families and honest classifications | B7/B8: observed result and duplicate-family audit |
| R15 | Evaluation, economics, reliability, duty and restoration | B0–B9: representative task quality/cost, outages, restore and kill drills |
| R16 | Full research capability preservation and justified expansion | B9: all layers/tools assigned below; compare before adoption |
| R17 | Growth/SEO evidence without fake scores or manufactured authority | B4/B8/B9: authorized property observations, consented experiments and quality review |
| R18 | Both business PR and all four personal-PR segments | B4/B9: audience-routing cases, private reputation and profession/rights gates |
| R19 | Operational specificity for original-dossier superpowers | S01–S23 in the dossier work-order register: distinct permissions, dependencies, measured cost and tests before activation |

## 3. All 50 layers — implementation ownership

No layer is deleted. Foundation support does not imply that every paid desk is available on launch day. Every row is **planned** until its concrete evidence is recorded.
Before activating **each** L01–L50, attach the charter's full evidence contract: mechanism, eligibility, mature tools, source evidence, output class, repeatability, expert input, read/retain/draft/submit/redistribute rights, cost and labor, failure mode, falsifiable experiment and useful combinations. Cost/frequency is presently unmeasured, not zero or unlimited; activation requires approved bounds plus observed replacement-cost evidence. The batch column below assigns ownership; it is not a completed per-layer commercial clearance.

| Layer | Original research requirement | Build ownership and prerequisite |
|---|---|---|
| L01 | Free and low-cost press-release publishing: actual availability, indexing, audience and restrictions. | B7 destination/policy/approval/outcome contracts; B8/B9 channel expansion |
| L02 | Paid wire economics: syndication versus real newsroom pickup, small-business packages and rights. | B7 destination/policy/approval/outcome contracts; B8/B9 channel expansion |
| L03 | Owned newsroom and canonical publishing: a durable asset versus duplicate-content noise. | B7 destination/policy/approval/outcome contracts; B8/B9 channel expansion |
| L04 | Founder launches, product directories and discovery communities: eligibility and repeatability. | B7 destination/policy/approval/outcome contracts; B8/B9 channel expansion |
| L05 | Specialist newsletters and independently run trade publications: contribution and sponsorship access. | B7 destination/policy/approval/outcome contracts; B8/B9 channel expansion |
| L06 | Local and regional media: authentic local angles, submission routes and geographic expansion. | B7 destination/policy/approval/outcome contracts; B8/B9 channel expansion |
| L07 | Trade journals and professional association publications: expert contributions and member access. | B7 destination/policy/approval/outcome contracts; B8/B9 channel expansion |
| L08 | Podcast, webinar and interview guest acquisition: bookings, preparation and measurable outcomes. | B7 destination/policy/approval/outcome contracts; B8/B9 channel expansion |
| L09 | Bylines, op-eds and contributed articles: editorial criteria, rights and AI rules. | B7 destination/policy/approval/outcome contracts; B8/B9 channel expansion |
| L10 | University, alumni, chambers and ecosystem media: affiliation-based distribution and eligibility. | B7 destination/policy/approval/outcome contracts; B8/B9 channel expansion |
| L11 | Public-data research and reproducible original statistics: credible low-cost news assets. | B3 reproducible worker/source contracts; B9 original-data/evidence desk after rights/method review |
| L12 | Micro-surveys and audience panels: sample quality, costs and journalist utility. | B3 reproducible worker/source contracts; B9 original-data/evidence desk after rights/method review |
| L13 | Customer-owned anonymized data and benchmarks: consent, privacy and differentiation. | B3 reproducible worker/source contracts; B9 original-data/evidence desk after rights/method review |
| L14 | Experiments, demonstrations and open tools as news: real utility and verifiable findings. | B3 reproducible worker/source contracts; B9 original-data/evidence desk after rights/method review |
| L15 | Recurring indices, reports and calendars: sustainable production and repeat citations. | B3 reproducible worker/source contracts; B9 original-data/evidence desk after rights/method review |
| L16 | Broken-link and resource-page opportunities: legitimate value replacement, not link spam. | B4 identity/evidence; B7/B8/B9 authorized presence/citation measurement |
| L17 | Unlinked mentions, attribution repair and image credit: recovery workflows and realistic yield. | B4 identity/evidence; B7/B8/B9 authorized presence/citation measurement |
| L18 | Expert profiles, business listings and structured identity: legitimate eligibility and search benefits. | B4 identity/evidence; B7/B8/B9 authorized presence/citation measurement |
| L19 | Public repositories, datasets and knowledge resources: citation opportunities and governance. | B4 identity/evidence; B7/B8/B9 authorized presence/citation measurement |
| L20 | AI search and answer-engine discovery: observable evidence versus speculative optimization claims. | B4 identity/evidence; B7/B8/B9 authorized presence/citation measurement |
| L21 | Co-authored reports and joint research with noncompeting businesses. | B7 relationship/rights registry; B9 permitted partnership/appearance expansion |
| L22 | Partner marketplaces, integrations and case-study programs: access and earned distribution. | B7 relationship/rights registry; B9 permitted partnership/appearance expansion |
| L23 | Creator, newsletter and community collaborations: permissions, pricing and real audience quality. | B7 relationship/rights registry; B9 permitted partnership/appearance expansion |
| L24 | Events, panels, awards and speaking: legitimate authority versus pay-to-play vanity. | B7 relationship/rights registry; B9 permitted partnership/appearance expansion |
| L25 | Mutual expert networks and collective newsrooms: incentives without manufactured endorsements. | B7 relationship/rights registry; B9 permitted partnership/appearance expansion |
| L26 | Newsjacking and expert commentary triggered by news: relevance and contact permission. | B3 source retrieval; B7 fit/policy; B8 one recurrence owner and conflict allocation |
| L27 | Regulatory, procurement and policy changes as expert opportunities. | B3 source retrieval; B7 fit/policy; B8 one recurrence owner and conflict allocation |
| L28 | Seasonal, anniversary and editorial calendars: recurring proactive campaigns. | B3 source retrieval; B7 fit/policy; B8 one recurrence owner and conflict allocation |
| L29 | Competitor coverage reverse engineering: outlet-fit signals, not copying or scraping restricted data. | B3 source retrieval; B7 fit/policy; B8 one recurrence owner and conflict allocation |
| L30 | Reporter requests and personal feeds: a permission-aware supplementary pipeline. | B3 source retrieval; B7 fit/policy; B8 one recurrence owner and conflict allocation |
| L31 | Open web discovery, RSS and public news datasets: coverage, licences and operational cost. | B0–B3 mature execution/ingestion; B5/B7 delivery and B8 verification |
| L32 | Extraction, transcription, multilingual processing and evidence-grounded authoring tools. | B0–B3 mature execution/ingestion; B5/B7 delivery and B8 verification |
| L33 | Outreach preparation and human-approved delivery infrastructure: lawful workflows and deliverability. | B0–B3 mature execution/ingestion; B5/B7 delivery and B8 verification |
| L34 | Monitoring, attribution and publication verification: canonical pages, duplicates and deletions. | B0–B3 mature execution/ingestion; B5/B7 delivery and B8 verification |
| L35 | Workflow orchestration, self-hosting and reliability: licence constraints and true cost of operation. | B0–B3 mature execution/ingestion; B5/B7 delivery and B8 verification |
| L36 | Monthly deliverable portfolio and idle-month fallback: valuable outputs under expert control. | B4/B5 activation; B6 approved scope/economics; B8 recurring value and pause/cancel |
| L37 | Unit economics and capacity: subscription margin at explicit price hypotheses and labour assumptions. | B4/B5 activation; B6 approved scope/economics; B8 recurring value and pause/cancel |
| L38 | Customer segmentation by genuine newsworthiness, budget and access: what not to promise. | B4/B5 activation; B6 approved scope/economics; B8 recurring value and pause/cancel |
| L39 | Retention, onboarding and outcome reporting: avoid activity theatre and false attribution. | B4/B5 activation; B6 approved scope/economics; B8 recurring value and pause/cancel |
| L40 | Service-plus-software, credits and partner fulfilment: risk allocation and pause/cancel design. | B4/B5 activation; B6 approved scope/economics; B8 recurring value and pause/cancel |
| L41 | Geographic and multilingual whitespace: lower competition, local credibility and qualified translation. | B1/B3/B7 source rights/policy; B9 localization/supply after legal/quality gates |
| L42 | Supply partnerships, reseller rights and overlooked permitted access: contractual opportunities. | B1/B3/B7 source rights/policy; B9 localization/supply after legal/quality gates |
| L43 | Sponsorship and native placement: honest disclosure, economics and customer usefulness. | B1/B3/B7 source rights/policy; B9 localization/supply after legal/quality gates |
| L44 | Earned/paid/syndicated/owned quality classification: audience, permanence, relevance and fraud detection. | B1/B3/B7 source rights/policy; B9 localization/supply after legal/quality gates |
| L45 | Legal and platform constraints for proactive channels: consent, copyright, AI, privacy and spam. | B1/B3/B7 source rights/policy; B9 localization/supply after legal/quality gates |
| L46 | Expert evidence graph and reusable story inventory: customer-specific compounding assets. | B1 evidence contracts; B7/B8 outcomes; B9 validated reuse/learning after sufficient lawful data |
| L47 | Owned data/report → specialist coverage → wider coverage: escalation ladder. | B1 evidence contracts; B7/B8 outcomes; B9 validated reuse/learning after sufficient lawful data |
| L48 | Useful tool → community adoption → citations → expert inbound: utility-led distribution. | B1 evidence contracts; B7/B8 outcomes; B9 validated reuse/learning after sufficient lawful data |
| L49 | Podcast/partner appearances → reusable source material → editorial contributions: rights-aware reuse. | B1 evidence contracts; B7/B8 outcomes; B9 validated reuse/learning after sufficient lawful data |
| L50 | Adaptive portfolio allocation and defensibility: learning from verified outcomes without empty guarantees. | B1 evidence contracts; B7/B8 outcomes; B9 validated reuse/learning after sufficient lawful data |

## 4. All 107 retained tools — disposition, not shopping list

Names/roles are preserved from blueprint Appendix A. A recommended foundation can still be unconnected and unverified. Alternatives remain alternatives, not competing engines. Exact license, account, cost, runtime, data handling and destination permission gates apply before use. Additional original-dossier and later-research tools are tracked separately in section 6.

| ID / tool | Retained role | Recorded adoption boundary | Build/evaluation owner |
|---|---|---|---|
| T001 **Exa** | Public discovery, retrieval and candidate opportunity research | Recommended foundation; not newly connected | B0–B3 foundation/typed tool evaluation (MCP allowlisted only) |
| T002 **GDELT** | Public news intelligence and monitoring | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T003 **Miniflux** | Permitted RSS intake | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T004 **FreshRSS** | Alternative RSS intake | Alternative, not an additional default layer | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T005 **changedetection.io** | Source-change monitoring | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T006 **Bluesky** | Public-source journalist request discovery | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T007 **ResponseSource** | Licensed journalist-request access candidate | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T008 **Featured** | Request marketplace / competitor; commercial rights require review | Restricted/manual or written-rights gate; reverify policy | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T009 **Qwoted** | Human-only request lane; no AI-written pitches | Restricted/manual or written-rights gate; reverify policy | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T010 **SourceBottle** | Request discovery subject to source terms | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T011 **MentionMatch** | Specialist expert-request route | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T012 **Recherchescout** | German-language request ecosystem | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T013 **Reportaro** | Spanish-language request ecosystem | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T014 **Rajaa** | French-language request ecosystem | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T015 **Egab** | Regional editorial ecosystem | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T016 **Mastra** | Bounded specialist-agent reasoning | Recommended foundation; not newly connected | B0–B3 foundation/typed tool evaluation (MCP allowlisted only) |
| T017 **Inngest** | Durable scheduling, events and waits | Recommended foundation; not newly connected | B0–B3 foundation/typed tool evaluation (MCP allowlisted only) |
| T018 **DBOS** | Postgres-backed durable-workflow alternative | Alternative, not an additional default layer | B0 alternative decision only; never another durable owner |
| T019 **Cloudflare Workflows** | Workflow infrastructure candidate | Alternative, not an additional default layer | B0 alternative decision only; never another durable owner |
| T020 **Temporal** | Durable orchestration alternative; pilot complexity warning | Alternative, not an additional default layer | B0 alternative decision only; never another durable owner |
| T021 **Activepieces** | Automation candidate with deployment/licence boundaries | Alternative, not an additional default layer | B0 alternative decision only; never another durable owner |
| T022 **n8n** | Automation candidate; Sustainable Use License restrictions | Alternative, not an additional default layer | B0 alternative decision only; never another durable owner |
| T023 **Kestra** | Workflow alternative | Alternative, not an additional default layer | B0 alternative decision only; never another durable owner |
| T024 **MCP** | Tool interoperability and connector research | Recommended foundation; not newly connected | B0–B3 foundation/typed tool evaluation (MCP allowlisted only) |
| T025 **A2A** | Agent-to-agent interoperability experiment | Advanced candidate after evidence/quality gates | B9 after need/data/quality evaluation; B1 preserves compatible evidence contracts |
| T026 **Langfuse** | Model observability and evaluation | Capability-specific candidate; verify eligibility, rights and cost | B0/B4/B8 evaluation/measurement |
| T027 **Trafilatura** | Web-page text extraction | Capability-specific candidate; verify eligibility, rights and cost | B3 ingestion contract; B9 advanced justified modalities/archives |
| T028 **Crawl4AI** | Retrieval/extraction candidate | Capability-specific candidate; verify eligibility, rights and cost | B3 ingestion contract; B9 advanced justified modalities/archives |
| T029 **cdx_toolkit** | Common Crawl/archive access tooling | Capability-specific candidate; verify eligibility, rights and cost | B3 ingestion contract; B9 advanced justified modalities/archives |
| T030 **warcio** | Web archive processing | Capability-specific candidate; verify eligibility, rights and cost | B3 ingestion contract; B9 advanced justified modalities/archives |
| T031 **Whisper** | Speech transcription | Capability-specific candidate; verify eligibility, rights and cost | B3 ingestion contract; B9 advanced justified modalities/archives |
| T032 **Voxtral** | Multilingual transcription candidate | Capability-specific candidate; verify eligibility, rights and cost | B3 ingestion contract; B9 advanced justified modalities/archives |
| T033 **Pipecat** | Optional live interview framework | Advanced candidate after evidence/quality gates | B3 ingestion contract; B9 advanced justified modalities/archives |
| T034 **LiveKit** | Optional voice/video interview infrastructure | Advanced candidate after evidence/quality gates | B3 ingestion contract; B9 advanced justified modalities/archives |
| T035 **Outlines** | Structured model output | Capability-specific candidate; verify eligibility, rights and cost | B3 ingestion contract; B9 advanced justified modalities/archives |
| T036 **Browsertrix** | Archival capture candidate | Capability-specific candidate; verify eligibility, rights and cost | B3 ingestion contract; B9 advanced justified modalities/archives |
| T037 **Cloudflare** | Edge infrastructure, storage, queues and compatible workers | Capability-specific candidate; verify eligibility, rights and cost | B0/B3 execution/hosting; B9 only if demonstrated need |
| T038 **Neon** | Postgres hosting candidate | Alternative, not an additional default layer | B0/B3 execution/hosting; B9 only if demonstrated need |
| T039 **Oracle** | Free-tier compute candidate; capacity not assured | Alternative, not an additional default layer | B0/B3 execution/hosting; B9 only if demonstrated need |
| T040 **Hetzner** | Conventional worker hosting alternative | Alternative, not an additional default layer | B0/B3 execution/hosting; B9 only if demonstrated need |
| T041 **Steel** | Browser infrastructure candidate | Alternative, not an additional default layer | B0/B3 execution/hosting; B9 only if demonstrated need |
| T042 **E2B** | Sandbox execution candidate | Capability-specific candidate; verify eligibility, rights and cost | B0/B3 execution/hosting; B9 only if demonstrated need |
| T043 **Playwright** | Browser verification automation where source access permits | Capability-specific candidate; verify eligibility, rights and cost | B0/B3 execution/hosting; B9 only if demonstrated need |
| T044 **Eurostat** | Official statistical releases and API data | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T045 **ONS** | Official UK statistical data and release calendar | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T046 **CYSTAT** | Cyprus official statistical data | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T047 **ECB** | Official financial/economic releases | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T048 **TED** | Procurement notices and reuse API | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T049 **Federal Register** | Official regulatory-document API | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T050 **Regulations.gov** | Official regulatory participation data | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T051 **Prolific** | Paid research participants; consent and sampling review | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T052 **OpenDP** | Privacy-preserving analysis candidate | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T053 **Datawrapper** | Charts and data publishing; API/plan distinctions | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T054 **Vega-Lite** | Reproducible declarative charts | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T055 **ECharts** | Charting candidate | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T056 **Zenodo** | Research-data publication and citation infrastructure | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T057 **Didit** | Identity verification candidate | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T058 **Stripe Identity** | Identity verification alternative | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T059 **ORCID** | Research identity / attribution | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T060 **C2PA** | Signed provenance standard; does not prove claim truth | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T061 **CAWG** | Identity/provenance assertions | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T062 **MiniCheck** | Claim-checking models; exact model licence matters | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T063 **Google Fact Check** | Claim-review discovery/API research | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T064 **Pangram** | AI-detection research; not proof of expertise or authorship | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T065 **WordPress** | Authorized owned-newsroom publishing | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T066 **openPR** | Press-release publishing; submission software prohibited in research | Restricted/manual or written-rights gate; reverify policy | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T067 **PRLog** | Promotional publishing, not earned coverage | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T068 **PR.com** | Promotional publishing candidate | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T069 **EIN Presswire** | Paid distribution; automation rights not assumed | Restricted/manual or written-rights gate; reverify policy | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T070 **Business Wire** | Paid wire distribution | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T071 **PRWeb** | Paid release distribution | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T072 **BetaList** | Maker discovery / agent-drafting candidate | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T073 **Product Hunt** | Maker-led launch / discovery | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T074 **Show HN** | Maker-led community submission | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T075 **HubSpot** | Customer/partner story programmes | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T076 **Zapier** | Partner/integration ecosystem | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T077 **Shopify** | Marketplace / partner eligibility candidate | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T078 **WOCCU** | Educational speaker/appearance route | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T079 **Screaming Frog** | Site and attribution audits; free URL limit | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T080 **Ahrefs** | Verified-site audits / source discovery | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T081 **Bing Webmaster** | Search / observed AI-citation reporting candidate | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T082 **PostHog** | Product analytics and experiments | Capability-specific candidate; verify eligibility, rights and cost | B0/B4/B8 evaluation/measurement |
| T083 **GrowthBook** | Experimentation and cohort analysis | Capability-specific candidate; verify eligibility, rights and cost | B0/B4/B8 evaluation/measurement |
| T084 **Google Business Profile** | Eligible local-business identity and presence | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T085 **Google Alerts** | Mention monitoring candidate | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T086 **HIBP** | Utility-led expert visibility precedent; data rights are scoped | Capability-specific candidate; verify eligibility, rights and cost | B3 source/evidence; B7 policy-qualified destination/operation or B9 scoped expansion |
| T087 **AMEC** | Outcome measurement framework | Capability-specific candidate; verify eligibility, rights and cost | B0/B4/B8 evaluation/measurement |
| T088 **Splink** | Entity resolution / namesake disambiguation | Advanced candidate after evidence/quality gates | B9 after need/data/quality evaluation; B1 preserves compatible evidence contracts |
| T089 **Graphiti** | Graph-memory candidate; defer absent demonstrated need | Advanced candidate after evidence/quality gates | B9 after need/data/quality evaluation; B1 preserves compatible evidence contracts |
| T090 **Neo4j** | Graph database alternative; not required for pilot | Advanced candidate after evidence/quality gates | B9 after need/data/quality evaluation; B1 preserves compatible evidence contracts |
| T091 **LightGBM** | Outcome-based ranking candidate | Advanced candidate after evidence/quality gates | B9 after need/data/quality evaluation; B1 preserves compatible evidence contracts |
| T092 **Vowpal Wabbit** | Bandit/learning candidate requiring valid logged outcomes | Advanced candidate after evidence/quality gates | B9 after need/data/quality evaluation; B1 preserves compatible evidence contracts |
| T093 **DSPy** | Prompt/program optimization research | Advanced candidate after evidence/quality gates | B9 after need/data/quality evaluation; B1 preserves compatible evidence contracts |
| T094 **GEPA** | Prompt-evolution research | Advanced candidate after evidence/quality gates | B9 after need/data/quality evaluation; B1 preserves compatible evidence contracts |
| T095 **Telegram** | Bound customer request/reply channel | Capability-specific candidate; verify eligibility, rights and cost | B5/B8 consented authenticated customer communication; one selected sender path |
| T096 **WhatsApp** | Business-verified, opted-in messaging candidate | Capability-specific candidate; verify eligibility, rights and cost | B5/B8 consented authenticated customer communication; one selected sender path |
| T097 **Amazon SES** | Opt-in transactional/service email infrastructure | Capability-specific candidate; verify eligibility, rights and cost | B5/B8 consented authenticated customer communication; one selected sender path |
| T098 **listmonk** | Owned opt-in mailing list candidate | Capability-specific candidate; verify eligibility, rights and cost | B5/B8 consented authenticated customer communication; one selected sender path |
| T099 **Mautic** | Marketing automation alternative | Alternative, not an additional default layer | B5/B8 consented authenticated customer communication; one selected sender path |
| T100 **Groq** | Model/transcription provider candidate; free-tier scope review | Alternative, not an additional default layer | B0 procurement/model eligibility; not authorized spend or replacement gateway |
| T101 **OpenRouter** | Model-routing/provider candidate | Alternative, not an additional default layer | B0 procurement/model eligibility; not authorized spend or replacement gateway |
| T102 **DeepSeek** | Model candidate; old version/rate claims need recheck | Alternative, not an additional default layer | B0 procurement/model eligibility; not authorized spend or replacement gateway |
| T103 **Gemini** | Model candidate; free-tier regional/data-use limits | Alternative, not an additional default layer | B0 procurement/model eligibility; not authorized spend or replacement gateway |
| T104 **AWS** | Cloud credits and infrastructure candidates | Capability-specific candidate; verify eligibility, rights and cost | B0 procurement/model eligibility; not authorized spend or replacement gateway |
| T105 **Microsoft** | Startup-credit programme research | Capability-specific candidate; verify eligibility, rights and cost | B0 procurement/model eligibility; not authorized spend or replacement gateway |
| T106 **Google** | Startup-credit programme research | Capability-specific candidate; verify eligibility, rights and cost | B0 procurement/model eligibility; not authorized spend or replacement gateway |
| T107 **Stripe Atlas** | Company-formation/perks candidate; not a grant guarantee | Capability-specific candidate; verify eligibility, rights and cost | B0 procurement/model eligibility; not authorized spend or replacement gateway |

## 5. All 57 destination routes — retained seeds

Exact records and official-policy citations remain in the 49-route register (project research: `placement-network-register.md`) and eight-route creator extension (project research: `creator-author-destination-extension.md`). B7 imports these as candidates; B8 maintains policy/freshness; B9 broadens niche coverage. They are routes with overlap, not 57 independent editorial audiences, partners or authorized integrations.

| Route range | Coverage | Ownership / gate |
|---|---|---|
| D01–D08 | Request/expert supply | B7; licensing, platform AI restrictions and customer fit |
| D09–D16 | Podcast/editorial discovery, including restricted tip routes | B7; verify invitation and purpose, no general promotional use of sensitive tip lines |
| D17–D28 | Contributions/owned/community publishing | B7; rights, editorial control, AI/manual policy and exact approval |
| D29–D31 | Research deposits | B7/B9; methodology/rights, not independent editorial wins |
| D32–D36 | Local/professional profiles | B7; actual affiliation/credentials and authorized owned-property access |
| D37–D43 | Showcases/speaking/awards | B7/B9; requirements, fees, attendance and authority |
| D44–D49 | Paid release distribution | B7; explicit extra budget and paid/syndicated classification |
| D50–D57 | Creator/author review/art routes | B7/B9; fee-for-consideration, paid reviews, copyright and organiser-specific rules |

## 6. Additional dossier and later tools

Preserve non-107 entries under the same evaluate-before-adoption standard: Browserbase/Stagehand, browser-use, Agent S, Agent Browser, Skyvern, AgentQL, Nova Act, E2B Desktop, Cua Driver/Lume, UI-TARS weights, OpenHands, BrowserGym/OSWorld, Docling/LlamaParse, Modal, Trigger.dev/Hatchet/Restate, LangGraph/Pydantic AI/VoltAgent/Agno/Letta/OpenAI Agents SDK/Microsoft Agent Framework/AG2, DataForSEO, embedding/reranking options, native delegated connectors and conditional Nango/Pipedream/Composio alternatives. B0 selects capabilities; B3 establishes safe contracts; B9 requires comparative quality/cost/rights evidence. These are not installed engines or purchased products.
The original-dossier work-order register (project research: `infrastructure-dossier-work-orders.md`) maps **S01–S23** explicitly, including journalist-side supply, CFP/feed radar, entity corrections, media purpose/clip rights, inbound digest parsing, outward MCP, ecosystem events and learning-ready decision instrumentation. Tool names alone are not operational specifications.

## 7. Evidence and status discipline

Each implementation requirement records: source section/page, source fingerprint, current provider/policy evidence, owner, batch/dependencies, decision, implementation references, tests, deployed readback, measurement window, release state and blocker. Never mark source inventory completeness as operational completion.

**Status now:** this is the planning register. No infrastructure batch is released by creating it, and no benchmark credits are consumed. Provider account terms, real deployment, selected retention/abuse protection, first niche, other-service budget and free/paid scope remain gates.


---

# PRmonster — Original-dossier superpower work orders

**23 November 2026 · Explicit planning coverage, not approved features, spend or external actions.**

Complements the build plan (project research: `infrastructure-build-plan.md`) and coverage register (project research: `infrastructure-coverage-register.md`). The audit found these capabilities absent or insufficiently operationalized in the earlier blueprint. They are retained as **planned evaluation work**, not silently dropped and not all installed at launch. Page references are physical pages in the original 115-page dossier; unrelated pages 6–7 are excluded.

## Activation contract for every work order

Record the mechanism, intended customer/reader, source evidence, eligible niche/geography/language, mature tool/component and exact version, output artifact, permitted read/retain/match/draft/submit/redistribute operations, rights/consent, unit cost and human labor, cadence/expiry, failure/denial behavior, falsifiable quality test and combinations with other desks. Current cost, execution frequency, entitlement and source rights are **unmeasured/unapproved unless specifically verified**, never assumed free or unlimited.

Each work order needs a stored input envelope, typed output, tenant/purpose, evidence IDs, job and operation key, dependency/approval versions, reservation, deadline and cancellation/deletion path. These are application domain contracts around established tools—not permission to build a replacement browser, scheduler, search index or payment engine. B1 should preserve reusable event/rights/lineage fields now; specialized workflows stay behind their stated gates.

## 23 work orders with explicit dependencies and tests

| ID / original pages | Capability and concrete output | Mature tools / dependencies | Rights, cost and activation test |
|---|---|---|---|
| S01 · pp. 2,24–26 | Journalist toolkit and owned request supply: source-verification brief, pasted-pitch evidence assessment, inbox triage and moderated capped request intake | B1/B3 evidence/identity; B9 bounded Mastra/retrieval plus existing form/mail/moderation mechanisms; do not create a general search/mail engine | Journalist authority, mailbox scopes, anti-abuse, response-cap choice and private pitch handling; independently assess usefulness/support, reject fabricated sender/source evidence and test request withdrawals. No guarantee journalists adopt it |
| S02 · pp. 2,100–102 | Multilingual owned request network with journalist-selected language/topic and authenticated request controls | B8/B9 shared policy/translation/intake contracts; regional sources and established language tooling | Translation/adoption, source permissions and audience opt-in; test equivalent requirements/deadlines across languages and withdrawal; no 50 unbounded regional crawlers |
| S03 · pp. 18–19 | Unified CFP radar: normalized invitations, event identity, dates/timezone, deduped reminders and fit brief | B3 retrieval; B7 policy; B8 one recurrence owner; current official CFP/feed sources | Actual eligibility/fees/attendance; bounded fetch/model/mail costs; test duplicate events, changed deadline, false affiliation and expired reminders |
| S04 · pp. 18–19 | Structured podcast discovery and `podcast:person` loop: guest-role/episode/source record, proposal and post-publication metadata observation | Established RSS/feed parsers, permitted indexes, Exa and browser checks; B7/B8 appearance/outcome contracts | Feed reuse/recording/metadata permissions; compare role match precision, observed episode readback and legitimate metadata proposals; never falsely mark customer as a guest |
| S05 · pp. 20–21 | Wikipedia attention and YouTube velocity as candidate timing signals, with baseline/window and uncertainty | Authorized public APIs/datasets and maintained statistical libraries; B8/B9 shared signal layer | API/data rights, no manufactured traffic or vote behavior; measure incremental useful opportunities versus baseline and suppress anomalous/noisy signals; not a newsworthiness verdict |
| S06 · pp. 21–23 | Entity consistency/correction ladder: contradictions across owned/third-party sources, authorized schema proposal, eligible panel claim and disclosed Wikidata edit pack | B4 identity/evidence; B7 delegated owned tools; B9 current official correction mechanisms | Owner authority/notability/editorial policies; keep corrections separate from self-promotion; test namesakes, stale claims and correct versus refused changes; manual policy lanes persist |
| S07 · pp. 22–23 | Cross-engine AI-answer error casebook: dated query/engine/locale observations, supported correction proposal and outcome | B9 authorized engine measurements/provider workflows, source verification and repeat sampling | Sensitive-person handling and engine terms; test repeat variability, false-claim adjudication, disputed/unknown states and correction—not assumed removal or universal accuracy |
| S08 · pp. 74–78 | Crawler-to-citation measurement: authorized first-party logs/exports separate from sampled answers and citations | Native property measurement, established log/analytics tools and B8/B9 observation registry | Customer property rights/log minimization; distinguish crawler visit from citation/recommendation; test observation denominators and avoid causal claims from correlation |
| S09 · pp. 78–81 | Opt-in verified profiles/topic hubs/request archives: publication and indexing qualification record, canonical asset and withdrawal | B7 approved CMS; B9 public-asset registry and established search measurement | Publication consent, archive licenses and unique reader value; no automatic public/private scan leakage, thin pages or notability laundering; test correction, delisting and permission revocation |
| S10 · pp. 14,16–17 | Customer-scoped browser identity and human/phone handoff: encrypted scoped session, live handoff state, expiry and audit | B3 isolated Playwright/Stagehand/browser provider; B9 only when session continuity needed | Least privilege, MFA/challenge human step, no host secrets or cross-tenant cookies; test revocation, expiry, concurrent tenants and prohibited GUI-action enforcement; no evasion of no-automation policies |
| S11 · pp. 49–50 | Real-voice soundbite: approved source clip, normalized audio, captions and clip-level provenance | Maintained media/transcription tooling in isolated worker; B9 clip artifact linked to evidence/rights | Original recording/likeness/publication and music rights; separate model/runtime/media costs; test exact spans/names/numbers, caption alignment, no synthetic speech and withdrawal |
| S12 · pp. 49–50 | Purpose-specific voice/likeness rights ledger: transcription, real-clip sharing, translation and distinct synthetic permissions | B1 rights contracts; B5 signed customer permissions; B9 media workflow | Default no synthetic customer opinions/voice; each purpose separate and revocable, no blanket consent; test derivative/source deletion propagation and missing-purpose denial |
| S13 · pp. 50–53 | Nonpublishing rehearsal and authorized existing-call capture: private feedback and customer-confirmed evidence extraction | Existing audio/live interview frameworks evaluated B9; secure recording/storage | Participants, retention, recording law and distinct sharing permission; test accidental external publication blocks, erroneous transcript correction and nonconsenting participants |
| S14 · pp. 54–56 | Dedicated customer inbound inbox/digest intake: verified sender/message, safe attachments, source/rights-tagged extracted opportunities | Native delegated inbox or mature unified-mail/inbound provider, chosen B5/B8/B9; no DIY mail sync engine | Mailbox owner and marketplace processing/reuse permission; test forged/forwarded messages, poison content, attachments, expired offers and tenant segregation |
| S15 · pp. 57–58 | Outward PRmonster MCP product: scoped customer tools and journalist read-only approved-material discovery | B9 supported MCP hosting/auth transport; existing identity/authority contracts | Separate read/preparation/external-action scopes; deny arbitrary data/tool access, test authenticated tenant selection, prompt injection and exact action gates. MCP itself grants no authority |
| S16 · pp. 58–59 | Ecosystem events: Zapier/n8n/CRM hooks, delegated CMS proof block and supported agency surfaces | Mature native adapters/platform tooling; B1 event contract, B7 verified outcomes, B9 product integrations | Signed event delivery, scoped embeds and public opt-in; test duplicate/reordered hooks, stale outcome display, withdrawal and permission expiry. White-label commercial scope remains unapproved |
| S17 · pp. 35–36 | License-aware chart/reproducible-number receipts: frozen query manifest, row/series license rules, automatic source credits and reproducible output | B3/B9 established statistical/chart libraries, official datasets and analysis sandbox | Redistribution/privacy/method rights; measure reproduction equality and valid licenses/credits; invalid series blocks publication, missing values do not become zero |
| S18 · pp. 38–39 | Survey methods/tables pipeline and journalist-co-owned question: consented human sample, disclosure/methods asset, disagreement and publication reservations | Mature panel/survey tools plus reproducible analysis; B9 methodological review | Participant spend/consent, weighting/human N/sponsor/fieldwork disclosed; synthetic pretests never human data; test sample denominators, disagreement, exclusivity and no invented representativeness |
| S19 · pp. 41–42 | Localized embeds/living data pages: versioned locale/filters/credits, source-update invalidation and correction | B9 existing charts/CMS/data pipelines, one recurrence owner | Dataset/embed/translation redistribution rights; test locale number/date formats, stale/corrected source propagation and accessible output, not silent regeneration |
| S20 · pp. 90–91 | Temporal journalist operations: observed beat drift/successors, request→article lineage and quote-reuse relationships | B1 relational lineage/events first; B8 observations; B9 temporal graph only if query need proven | Professional-source retention rights and suppression across derived stores; test deletion/correction propagation, inferred versus observed relationships and wrong-successor avoidance |
| S21 · pp. 92–94 | Learning-ready decision log: eligible/chosen/skipped candidates, rank, current policies, observed propensity only where known and delayed/censored outcomes | B1 immutable decision/lineage fields; B8 reliable outcomes; B9 evaluated learning tools | No fabricated probabilities or blind exploration affecting real journalists; test denied alternatives, missing/delayed outcomes and selection bias/holdout readiness before optimization |
| S22 · pp. 97–98 | Customer-facing learning/change explanation: change, rationale, evidence, evaluation result and rollback version | B8/B9 versioned evaluation/traces and established experiment tools | Private/conflict data excluded; compare representative quality before promotion; test rollback/reproducibility and unsupported explanation rejection |
| S23 · pp. 2–3,59 | Outcome-priced credits/agency white-label: distinct proposed accounting and authority contracts, not approved price or guarantee | B6/B9 supported payments/entitlements/agency access; no DIY billing engine | Requires explicit commercial approval, precise billable outcome, refunds/tax/rights and intermediary authority; test disputed/unverified/duplicate outcomes and agency tenant isolation; preserve current $25/$100 until changed |

## Baseline acceptance and disposition

All S01–S23 are retained; no capability above is authorized for live execution merely by listing it. B0 reviews the intended mechanism and current tool/terms; B1 makes reusable fields possible; B3/B5/B7/B8 supply secure integration primitives; B9 commissions each justified specialized workflow separately.

- Each activation needs independently verified useful output, bounded reservation/reconciliation, source-policy review, tenant isolation and real end-to-end readback.
- Comparative tools must use equivalent tasks and valid quality criteria. Other-service/model/worker/media/panel expenses are outside the **$250 shared first Exa benchmark** and require approval.
- Each desk declares human dependencies: actual expertise, attendance, rights, adopted words, professional/legal review and extra expenses. Agents do not fabricate those inputs.
- The original style-learning bridge-sentence/70–90% verbal reuse proposal does not weaken the later customer-origin wording rule. Human-only platforms do not become automatable through receipts or phone handoffs.
- Original weekly journalist probabilities, automatic exploration, novelty claims, near-zero costs and vendor/version/free-tier statements are hypotheses or historical descriptions, not present launch commitments.
- Temporary raw Round-4 investigation files are unavailable; the original PDF and saved synthesis/complete archive are available. Future evidence verification must close specific gaps, not fabricate recovered findings.

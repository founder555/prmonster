# PRmonster: foundation plan (2026-11-23), re-ordered around blueprint §9 gates

Inputs: lovable-2026-11-23/autonomous-system-blueprint.md (§3 roles, §4 scan, §5 firm loop, §7 controls, §9 gates), infrastructure-build-plan.md (§5 contracts, §6 batches), research-expansion.md (consent/follow-up, destination registry), 22-build-here-plan.md.
Repo: github founder555/prmonster. Live: https://prmonster.samueladu1970.workers.dev

## Stack mapping (blueprint choice -> our build)
| Blueprint plane | Blueprint pick | Our build |
|---|---|---|
| App/runtime | TanStack Start on Lovable | Cloudflare Worker + Hono, HTML served from Worker (no static-assets binding) |
| System of record | Lovable Cloud | Supabase Postgres (eu-central-1 Frankfurt, ref <SUPABASE_PROJECT_REF>), RLS on every table, service role only in Worker |
| Durable owner | Inngest | Inngest (same). `/api/inngest` serve handler; single retry owner |
| Specialist reasoning | Mastra + Lovable AI | **StaRouter only** (rule). Typed desk framework in-repo, bounded iterations/tools; Mastra can sit on top later via OpenAI-compatible base URL if its Workers compatibility is proven |
| Discovery | Exa Search/Contents | Exa (same), always via reserve-then-settle ledger |
| Browser/analysis workers | Browserbase+Stagehand, E2B/Modal | Oracle Always Free (Playwright+Stagehand) + Daytona sandboxes; web reads via Exa/Oracle (Daytona free tier has no open web) |
| Documents | Docling | Docling on Oracle (later, file path stage) |
| Abuse protection | "mature provider" | Cloudflare Turnstile + Workers rate limiting, required before public launch |
| Observability | Langfuse candidate | Deferred; trace_id column on every job/event/audit row now |

## Stages (gate = must pass before the next)
**S0 Preflight** — Supabase connected (done), Cloudflare deploy (done), GitHub (done). Missing: Inngest app + keys, StaRouter key, Exa key. Gate: Inngest sync of deployed `/api/inngest` succeeds and one signed canary run completes; spend ceilings confirmed.

**S1 Shared operating foundation (this build)** — migrations for: subjects/identities, scans + scan_events (streamed progress), desks/desk_jobs, evidence_items with provenance, briefs, consent_records, outreach (consent-first, approval-bound), placements (earned/paid/owned/syndicated + nofollow rule), Exa budget pools/reservations (reserve-then-settle, $250 shared cap), audit_log, purge (30-day private research deletion, pg_cron 03:15 UTC), kill switches. Worker: typed role/desk framework with ownership boundaries, budget guard, StaRouter client (stub until key), Inngest scan pipeline (intake -> identity -> parallel desks -> quality gate -> result), capability tokens (hashed) for anonymous result access. Gate: typecheck, migrations applied, RLS denies anon, concurrent reservations cannot exceed cap, duplicate scan-create idempotent, health + scan-create live.

**S2 Complete free-scan slice** — wire Exa into desks, SSRF guard on URLs, identity resolution with namesake disambiguation, homepage streaming result. Gate: 30 varied identities, >=95% precision on asserted identity matches, zero private disclosure, honest empty/partial outcomes. Turnstile + rate limits on before any public traffic.

**S3 Scan-to-firm continuation** — Supabase Auth, atomic claim (token + account), mandate, one signed email question/reply loop (Inngest waitForEvent). Gate: early/late/duplicate replies; changed wording/destination invalidates approval; no outreach on signup.

**S4 First desk + controlled action: Practitioner Evidence desk** — exact-version approval, permissioned draft/selective approach, placement verifier. Gate: human duty review on canary actions; no duplicate dispatch; outcome reads back with source.

**S5 Recurring firm + second desk: Release-Day / Rapid Reaction** — shared monitoring, official-release route, arbitration, idle-month alternatives. Gate: freshness, budget exhaustion, suppression, provider-timeout reconciliation.

**S6 Expert Wire, then AI-citation layer** — then Websets/Agent, analysis worker, multilingual, learned ranking only with demonstrated advantage.

## Standing rules encoded in schema/code
- Global launch: `country_rules` table (per-country engine: consent basis, outreach allowed, retention overrides); default row `*`.
- Device limit OFF (no device table/enforcement).
- No outcome/placement guarantees: brief copy has none; placements are observed facts only.
- Expert's own words: evidence/quote rows carry `origin` (customer_verbatim vs source); drafts can't contain invented first-person text (gate in S4).
- Silence != consent: consent_records require an explicit `granted` event; no default grants; outreach insert blocked unless matching active consent + approval.
- nofollow: placements with label paid/syndicated are forced `link_rel='nofollow'` (constraint).
- No unverified stats: brief claims require evidence_ids; evidence with `verification='unverified'` cannot back a published claim (gate).

## Conflicts / decisions to flag
1. Blueprint §8 says founder approved **$25** for the first Exa benchmark; infra plan B1 and Sam say **$250** shared cap. Built: global pool $250 (hard cap) + `benchmark` sub-pool $25. Sam to confirm the $25 sub-cap still applies.
2. Blueprint picks Mastra + Lovable AI; standing rule is StaRouter only. Built our own typed desk framework on StaRouter; Mastra deferred.
3. Blueprint keeps TanStack/Lovable Cloud ("no needless migration"); Sam chose Workers + Supabase. Lovable stays live until parity.
4. Blueprint §10 wants retention decided before release: Sam's 30-day private-research purge is implemented; public/shared signals and audit log are kept (audit rows have PII stripped on purge).
5. Blueprint names Browserbase/E2B; we use Oracle + Daytona (cost). Same isolation boundary.
6. Inngest per-tenant key queues are Enterprise; we use function-level concurrency keyed by subject only where plan allows.

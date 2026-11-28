# PRmonster

**New here? Start with [docs/HANDOFF.md](docs/HANDOFF.md)** (vision, rules, architecture, live state, history, next steps). Progress log: [docs/PROGRESS.md](docs/PROGRESS.md).

Press coverage for everyone. Cloudflare Worker (Hono) + Supabase (Frankfurt) + Inngest + Exa + StaRouter.
Plan: docs/foundation-plan.md (stages S0–S6 with release gates).

## Layout
- `supabase/migrations/` schema, RLS, ledger functions, outreach gate, 30-day purge (pg_cron 03:15 UTC)
- `supabase/tests/db_gates.sql` DB gate tests (run via Management API; ends with `ALL_OK` and rolls back)
- `src/agents/roles.ts` firm roles + ownership (records owned, tools allowed)
- `src/agents/desk.ts` typed desk framework; `src/agents/desks/*` free-scan desks; `src/agents/quality.ts` quality gate + brief
- `src/inngest/scan.ts` free-scan pipeline (intake → identity → parallel desks → quality gate → result) + outbox sweeper
- `src/lib/budget.ts` reserve-then-settle Exa guard; `src/lib/llm.ts` StaRouter (only LLM layer); `src/lib/exa.ts`
- `src/routes/api.ts` `/api/health`, `POST /api/scans`, `GET /api/scans/:id`, SSE `/api/scans/:id/events`, `/api/inngest`

## Test
`npm run typecheck && npm test`; DB gates: `supabase/tests/db_gates.sql`; local e2e: Inngest dev server + `test/mock_exa.py` (see docs/foundation-plan.md).

## Secrets (Worker)
SUPABASE_SERVICE_ROLE_KEY (set). Pending: INNGEST_EVENT_KEY, INNGEST_SIGNING_KEY, STAROUTER_API_KEY, EXA_API_KEY, TURNSTILE_SECRET_KEY (+ PUBLIC_LAUNCH=true before launch).

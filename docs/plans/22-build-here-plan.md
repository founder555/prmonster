# PRmonster: build-it-here plan (2026-11-23)

Inputs: Lovable docs saved in work/better-prbot/lovable-2026-11-23/ (research-expansion.md, infrastructure-build-plan.md, autonomous-system-blueprint.md) + Lovable state as of 19:16 (Stages 1,2,3,5 built; 4 mostly; 0 partial; 6-9 not started).

## Constraint
Hark Pages are static (no server code). The real app is built as a codebase in this workspace, tested with headless Chromium here, pushed to GitHub, deployed to Cloudflare Workers. Lovable stays live until the new build passes the same tests.

## Stack (keeps Lovable's decisions, removes its runtime limits)
- App: TanStack Start (or Next.js) on Cloudflare Workers (free, commercial OK).
- Records/auth/storage: Supabase (Postgres + RLS, Google/email auth, private storage, pg_cron 30-day purge). Port Lovable schema: scans, sources, budget ledger ($250 Exa reserve/settle), questions, briefs.
- Durable jobs: Inngest from day one (scan runs fully in background; resumable steps). Fixes Lovable gap: brief only progresses with page open.
- LLM: StaRouter (rule).
- Research: Exa Search/Contents behind the reserve-then-settle ledger.
- Browser workers: Oracle Always Free (Frankfurt) running Playwright+Stagehand/browser-use; Daytona for task-scoped sandboxes (free tier can't reach open web, so web reads via Exa or Oracle).
- Docs: Docling worker on Oracle.
- Email (reminders, continuation links): Resend, needs a domain.

## Better than Lovable (UX)
1. Scan result renders on the homepage itself (Sam's ask), streaming live, then inline sign-in, then auto-continue.
2. "Is this you?" disambiguation -> self-describe + upload fallback (files actually tested).
3. Signed-in pages in the homepage (Concept C) look, not the old newspaper style.
4. Every brief claim source-linked; unsourced stats never shown.
5. Device limit OFF for now (Sam); abuse protection (Turnstile + rate limit) before public launch.

## Phases
P0 Setup: GitHub repo, Cloudflare token, Supabase project, link Inngest/Exa/Daytona keys.
P1 Port records + ledger + purge, with tests.
P2 Homepage scan -> stream -> inline auth -> continue -> disambiguation (Inngest-run).
P3 Brief (4 steps) + questions loop (Stage 5) + uploads.
P4 Workers (Oracle browser, Docling) + reminder email.
P5 Paid plans (needs Sam: plan contents, payment provider, outreach rules) -> Stage 7-9.
Gate per phase: real-browser end-to-end test before moving on.

# 33. App foundation, Phase 1 (branch feat/app-foundation)

Status: code and migrations on the branch, NOT applied to production, NOT deployed. Plan: work/better-prbot/33-app-blueprint.md.

## Migrations (apply in order, after 24)
| File | What it does |
|---|---|
| 26 subject_anchor | subjects get one_line, active_scan_id, retention, event_seq; subject_id added (and backfilled, and filled on insert from the scan) on briefs, scores, customer_questions, agent_tasks, agent_messages; `owns_subject()` + subject-owner read policies; `anchor_subject(scan, user)` (service role) sets the paid scan. |
| 27 retention | Day-30 purge no longer deletes kept work. A claimed scan becomes `claimed`, a paying user's scans and subjects become `customer`: purge_after cleared on scan, evidence, files, subject; the purge skips retained rows. Backfills every already-claimed scan. Note: claimed scans (even unpaid) are kept indefinitely until D10 (retention after cancel) is decided. |
| 28 firm_core | The one CREATE for `mandates` and `voice_lines`; mandate guard (needs a granted `outreach_on_behalf` consent for the same subject, PM004); one active mandate per subject; scopes check; subject-owner RLS. |
| 29 app_core | channel_routes + route_rank (listings, other, journalists last), plan_limits (journalist_pitching Pro only) + usage_counters, matches, approvals (the one queue, guarded state machine), brief_changes, connections, subject_events, `stop_subject` / `resume_subject`, outbound_items view, scan FKs on outreach/submissions to ON DELETE SET NULL (`app.fix_scan_fks()`). |

Dry run: `tools/foundation/dryrun.sh checks` (26-29 alone) and `tools/foundation/dryrun-branches.sh before|after` (with 25 and 30), each one transaction ending in ROLLBACK.

## Branch reconciliation: how 25 and 30 drop their duplicate mandates / voice_lines

`mandates` and `voice_lines` are owned by migration 28. Both branch migrations were written with `create table if not exists`
and the exact same columns, so the dry run passes in either order today (checked: one table each, guard, unique index,
scopes check and owner policies all present). The duplicates still have to go, so a later edit to one copy cannot drift.

**feat/pitch-desk, migration 25 (`20261127000025_pitch_desk.sql`)**
1. Delete the `create table if not exists public.voice_lines (...)` block, its `voice_lines_subject_idx` index and the
   `alter table public.voice_lines enable row level security;` line. Keep only the `outreach` column additions.
2. Change `add column if not exists scan_id uuid references public.scans(id) on delete cascade` to `... on delete set null`
   (sent history must survive a scan purge).
3. Append at the end: `select app.fix_scan_fks(); select app.refresh_outbound_items();`
4. The edited file depends on 28 and 29, so give it a version after 29 (e.g. `20261128000031_pitch_desk.sql`) so `supabase db push` orders it correctly.

**feat/submission-desk, migration 30 (`20261127000030_submission_desk.sql`)**
1. Delete the `create table if not exists public.mandates (...)` block, its `mandates_subject_active_idx` index, the
   `alter table public.mandates enable row level security;` line, the `mandates_owner_read` policy, and `public.mandates`
   from both `grant` lines (28 grants it).
2. `submissions.scan_id`: make it `uuid references public.scans(id) on delete set null` (nullable), and add the
   index/unique on `subject_id` the app will read by.
3. Append at the end: `select app.fix_scan_fks(); select app.refresh_outbound_items();` (adds submissions to outbound_items).
4. Same ordering rule: it already sorts after 29 (version 30); keep it there.

**If a branch migration is applied before the foundation anyway** (allowed, the dry run covers it): 28 adopts the existing
table (`if not exists` + `add column if not exists` + named constraint/index/policies), and 29 runs `fix_scan_fks()` and
`refresh_outbound_items()` itself. The branch's extra `mandates_owner_read` policy (user_id = auth.uid()) stays as a second
permissive read policy; drop it when convenient.

**If applied after the foundation without the edits:** the scan FKs come back as CASCADE (dry run "after" shows
`outreach:c, submissions:c` before the reconciliation calls). Run step 3 of each branch to fix.

## Code
- `src/lib/{routes,plan,consent,approvals,subject}.ts`; `src/inngest/app.ts` (subject-stop, approval-expiry, approval-sweep);
  `STOP_CANCEL` in `src/inngest/client.ts` for every subject-scoped function's `cancelOn`.
- `/api/app` routes (owner only): approvals queue, decide, stop, resume. Off unless `APP_APPROVALS_ENABLED="true"`.
- Tests: `test/foundation.test.ts` (mocked; in `npm test`).

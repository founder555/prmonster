# 35. Phase 2 build: drafts reach Review on their own (2026-12-01)

Branch `feat/phase2-autodrafts`. Plan: `34-phase2-plan.md` (Sam approved defaults S1-S9, 2026-12-01 14:30). Step 4 (live Today
screen) was dropped by Sam at 14:35: Today is being redesigned separately. Nothing here is deployed; no prod DB write.

## What is built
| Piece | Where |
|---|---|
| `match-plan` (on `prmonster/brief.updated`, debounce 10 min per subject; from `desk-daily`) | `src/inngest/desks.ts`, `runMatchPlan` in `src/lib/autodraft.ts` |
| `desk-dispatch` (after match-plan; one run per subject) | same, `runDispatch` |
| `desk-daily` cron 06:00 Europe/Nicosia | same |
| `approval-digest` hourly, sends at 09:00 local | `src/inngest/desks.ts`, `src/lib/approval-notify.ts` |
| Desks write cards: `saveDraft` (Pitch Desk), `runPlan` (Submission Desk) call `requestItemApproval`; approve / reject / edit on the item screens close or renew the card | `src/lib/approvals.ts`, `src/agents/firm/pitch-service.ts`, `submission-desk.ts`, `src/routes/submissions.ts` |
| `brief.updated` sent after scan, rescore, recompose; rescore waits for the next UTC day past 3 rewrites (paying subjects only) | `src/inngest/firm.ts` |
| Migration 32 (additive) | `supabase/migrations/20261201000032_autodrafts.sql` |
| Tests | `test/autodraft.test.ts` (in `npm test`) |

Rules as built:
- **Matches.** The brief's team places (opportunities, plan order first), then up to 40 verified Place Bank rows the brief matched (never dead, closed, pay to play or do-not-misroute). No LLM, no Exa.
- **Order.** By `route_rank`: easy listings first, journalists last.
- **Caps.** `plan_limits`: Starter 3 a day and 30 a month, Pro 5 a day and 80 a month, via `usage_consume`. A missing cap row means no autodrafts (fail closed).
- **StaRouter room.** Dispatch leaves 5 calls per draft under `llm_caps.daily` (3,000). The 300 per scan cap stays enforced by `LlmMeter`.
- **Journalists.** Journalist matches and editor emails (`journalist_email`) are drafted only when `plan_allows(journalist_pitching)`, which means Pro. The DB gates (PM007) stay as the backstop.
- **Dedupe.**
  - Matches are unique per (subject, place); the new index covers (subject, opportunity).
  - A match is claimed (`drafting`) before any work.
  - Each draft row carries `match_id` (unique while live) and `operation_key match:<id>`. Inngest events carry `id match:<id>`.
  - Places that already have a live draft or an open submission are skipped.
  - There is one pending card per item (`approvals_one_pending_uq`).
- **Drafting only.** Nothing sends or submits. Submission Desk runs stay `dry_run` and `SUBMISSIONS_LIVE` is untouched.
- **Credit.** Events are written by the desk that did the work (`actor desk:pitch` / `desk:submission`). The 4 Aloya rows seeded on 28 Nov have no event and no match, so nothing credits them to a desk.

New flags (code defaults, NOT added to `wrangler.jsonc`, so nothing changes on deploy):
| Flag | Default | Meaning |
|---|---|---|
| `AUTODRAFT_SUBJECTS` | unset = nobody | Comma list of subject ids, or `*` |
| `AUTODRAFT_SUBMISSION_ROUTE` | unset = off | When `true`, verified form listings go to the Submission Desk (dry run). Off because /app/review does not show submission plans yet, so listings are drafted by the Pitch Desk (directory listings), which Review shows |
| `APPROVAL_DIGEST_ENABLED` | unset = off | Daily digest. While on, it still mails only allowlisted subjects |

## Migration 32
Adds:
- `outreach.match_id` and `submissions.match_id`, each with a unique index while the row is live
- the `matches (subject, opportunity)` unique index
- `approval_prefs` and `approval_digests`
- six `plan_limits` rows
- the [S5] backfill of `subjects.active_scan_id` from claimed scans. It only runs when exactly one user owns a subject's scans, and it picks that user's newest scan that has a brief.

`owner_user_id` is not written. It stays the verified-domain claim, as in `anchor_subject`; `subject_plan()` and `owns_subject()` already read the active scan's owner.

Tested on a fresh copy of migrations 1 to 31 in PGlite 0.6.1 (Postgres in WASM; prod runs a different major version) inside BEGIN/ROLLBACK (`tools/phase2/m32-test.sql`, runner `tools/phase2/pglite-run.mjs`). The backfill covered four cases:
- one owner: anchored on the newest scan that has a brief
- two owners: left alone
- already anchored: kept
- claimed by another user: left alone

After ROLLBACK nothing persists. It was not run on prod: the Supabase management token answers "Invalid access token".

## Go-live (each step needs Sam's yes)
1. Apply migration 32 on prod: BEGIN/ROLLBACK check first, then its own transaction. This needs a fresh Supabase access token, or `supabase db push` with the DB password.
2. Merge `feat/phase2-autodrafts`, deploy, run `PUT /api/inngest`. The four new functions appear; with no flags set they do nothing.
3. Run S9 (prepared SQL, kept in Hark's workspace, not in the repo). It sets the TechIsland map draft back to waiting and writes its pending card.
4. Aloya's owner subscription is `canceled`, so `subject_plan` is null and dispatch would skip it (`no_active_plan`). It needs an active Starter or Pro to draft.
5. Set `AUTODRAFT_SUBJECTS=<Aloya subject id>` and deploy. Watch for 3 days: drafts a day, cost, duplicates.
6. Then `APPROVAL_DIGEST_ENABLED=true`. A Novu swap is later, behind `ApprovalNotifier`, and needs Sam's yes for the account and key.

## Cost per subject per day (from the v5 measurements)
- **Pitch draft:** about 0.10 StaRouter credits (about 4 calls). Angle plan: about 0.16 credits per run.
- **Starter (3 drafts):** about 0.3 to 0.5 credits a day, 0 Exa.
- **Pro (5 drafts):** about 0.5 to 0.7 credits a day, 0 Exa.
- **match-plan and the digest:** no LLM and no Exa calls.
- **Rescore** (only when the customer answers, at most 3 a day): about 12 calls. Exa use there is not measured.

## Not done / differs from plan 34
- **No immediate email for deadlines under 72 h.** Only the 09:00 digest (as briefed).
- **Digest link.** It opens /app/review after sign-in. There is no signed link.
- **Daily cron time.** It runs at 06:00 Europe/Nicosia for everyone, not at 06:00 in each subject's own zone.
- **Billing trigger.** Nothing fires on `billing/subscription.changed` (no such event exists). The daily cron covers it.
- **`brief_changes` not written yet.** Not in the brief for this run.
- **Submission plans.** `/app/review` does not show them yet. Hence `AUTODRAFT_SUBMISSION_ROUTE` is off.

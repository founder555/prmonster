# 34. Phase 2 plan: drafts reach Review on their own (2026-12-01)

PLAN ONLY. No live deploy, no prod writes, no flag or secret change. Read: 33-app-blueprint §2.1, §4, §8, "Talk to the firm"; HANDOFF; main `19fa3a7`; prod read only (Aloya CY).
**[S#] = Sam decides. Default in bold.**

## 1. Where we are (checked today)
| Piece | State |
|---|---|
| `approvals` table, guard, expiry timer, hourly sweep, stop switch, `POST /api/app/approvals/:id/decide` | Built (migr. 29, `src/inngest/app.ts`) |
| `requestApproval()` | Built, **no caller**. Aloya: 0 approvals rows. /app/review reads `outreach` directly |
| Pitch Desk | Manual only (`POST /api/pitches`). 4 Aloya drafts (3 waiting, 1 approved on 28 Nov during Hark's live check, not by Sam) |
| Submission Desk | Manual plan only, dry run; `SUBMISSIONS_LIVE` false |
| `matches`, `subject_events`, `brief_changes`, `usage_counters` | Tables exist, **0 rows**, no writers |
| Subject anchor | Aloya `subjects.owner_user_id` and `active_scan_id` are **null**, so `subject_plan()` finds no plan (this is why the journalist draft hit PM007) |
| Brief refresh | `firm-rescore` (answers) and `firm-recompose` exist; neither writes `brief_changes` |
| StaRouter | **Working.** One 7-token call today: HTTP 200, gemini-3.8-flash |

## 2. How drafts get into Review
New file `src/inngest/desks.ts`, three functions, all `cancelOn` STOP_CANCEL, concurrency keyed by `subject_id`.
1. **`match-plan`**: builds the subject's `matches` from the brief plan (`strategy.destinations`) plus verified Place Bank rows that fit the profile, ordered by the existing `route_rank` (easy listing 11 ... journalist 34). No LLM (the fit critic already ran in the scan). Triggers: `prmonster/brief.updated` (new, sent after scan, rescore, recompose), `billing/subscription.changed` to active, and a daily cron. Debounce 10 min per subject.
2. **`desk-dispatch`**: daily cron (06:00 subject local) and after `match-plan`. It takes the top queued matches up to the day's cap and routes each one:
   - a verified, easy listing with a form goes to the Submission Desk (`submissions.plan`, dry run). These go first.
   - other listings, programs, podcasts and showcases go to the Pitch Desk.
   - journalists go to the Pitch Desk only when `plan_allows(journalist_pitching)`, which is Pro only (row exists).
3. **Hook**: `pitch-service.saveDraft` and `submission-desk.runPlan` call `requestApproval()` when a draft is ready. That writes the approval, sends `approval.requested` (the expiry timer already listens) and appends a `subject_events` line.

**Dedupe.** Existing guards: unique (subject, destination) on matches and one pending approval per item. New: a `match_id` on outreach and submissions, the Inngest idempotency key `match:<id>`, and a skip when the place already has a live draft or submission.
**Caps** (`usage_consume`, keys `drafts_per_day`/`drafts_per_month`) [S1]: **Starter 3 a day and 30 a month; Pro 5 a day and 80 a month.** Global limits stay as they are: Pitch Desk concurrency 3, one Submission Desk browser.
**Cost per subject** (measured on the v5 runs):
- Pitch draft: about 0.10 StaRouter credits (13 drafts, 0.06 to 0.16, about 4 calls each), and 0 Exa.
- Angle plan: about 0.16 credits, once per run.
- Submission plan: 1 LLM call plus under 1 minute of Browser Rendering.
- Rescore: about 12 calls (Exa use not measured).
- At 3 drafts a day that is about 0.5 credits per subject per day, or 10 to 15 credits a month.

## 3. Today screen (lab built: prmonster-lab `/today`, version fe7bb562)
| Block | Source now (lab) | Source in app |
|---|---|---|
| Needs you (focal + one button "Review drafts") | outreach awaiting_approval + gap counts; open questions | `approvals` pending by route_rank/expires_at, gaps from `outreach.draft.placeholders`, `customer_questions` open |
| What your team did | outreach/brief timestamps, `firm.team` | `subject_events` (customer-safe), `brief_changes` |
| Next | brief plan places not drafted; usage-number question | `matches` queued/proposed top 2, else the brief's `holding_back` |
Code: the view model goes in `src/lib/today-view.ts`, the route `/app/today` in `appui.ts` (it becomes the app home), the data in `GET /api/app/subjects/:id/today`, and the page in `tools/build-app1.py`. Realtime comes later; the page reads fresh data on each load.

## 4. Approval-needed email [S3, S4]
**I recommend Novu, with our Resend set as its email provider.** Sam approved Novu on 27 Nov, and it covers the golden rule: digest, per-user preferences, an in-app Inbox and later push are all built in. Its free tier is 10k runs and 5 workflows (as read 27 Nov). The alternative is Resend alone, with the digest and preferences built by hand on Inngest `debounce`/`batchEvents`. That is the hand-built path the golden rule says to avoid.
- Phase 2 needs one workflow, `approval-needed`, triggered from `approval.requested`.
- Cadence default: **a daily digest at 09:00 local, plus an immediate email when a deadline is under 72 hours.**
- Email links: **a signed link opens the item in Review. There is no one-tap approve inside the email yet.**
- The Novu account and API key are a new vendor and a new secret, so they wait for Sam's go.

## 5. Brief refresh on approvals and answers
- **Answers:** keep `answers_provided` -> `firm-rescore`. At the end it writes `brief_changes` (cause, summary, sections) and a `subject_events` line, then sends `brief.updated`.
- **Approvals:** an approval is not evidence. It writes a `brief_changes` row with `no_change=true` ("You approved X. Your brief changes once it is live."). The rewrite happens on `submission.submitted` or a verified placement (Phase 3).
- Debounce: 10 min per subject. Cap: `brief_rewrites_per_day` [S7], **default 3**.

## 6. Talk to the firm [S6]
**Default: Phase 2b, after Today and email are live.** v1 is an AgentKit network with tools scoped to the subject:
- ask about the brief and progress
- give answers and files (existing pipelines)
- request "list us on X": the verifier checks it, then match, then a draft in Review
Every outbound item still goes through Review.

## 7. Files, migration, tests
- **Change:**
  - `src/inngest/{desks.ts (new), client.ts (events), firm.ts}`
  - `src/agents/firm/{pitch-service.ts, submission-desk.ts}`
  - `src/lib/{today-view.ts (new), novu.ts (new)}`
  - `src/routes/{app.ts, appui.ts}`, `src/index.ts`, `tools/build-app1.py`
  - `wrangler.jsonc`: new flags `AUTODRAFT_SUBJECTS` (allowlist, empty) and `NOVU_ENABLED=false`.
- **Migration 32 (additive):**
  - `outreach.match_id`, `submissions.match_id`, each with an index
  - `approval_prefs` (subject, cadence, digest_hour, tz)
  - `plan_limits` rows for the caps above
  - a backfill of `subjects.owner_user_id`/`active_scan_id` from claimed scans [S5] **(yes)**
- **Tests:**
  - autodraft: caps, dedupe, route by plan, idempotency, stop cancels
  - the producers write approvals
  - today-view: empty, queued and paused states
  - novu: payload, and no send while the flag is off
  - the embeds guard stays

## 8. Rollout (lab first)
1. Lab `/today` (done). Sam picks the design and approves the copy [S8].
2. Build on `feat/phase2` with tests.
3. Check migration 32 on prod in BEGIN/ROLLBACK, then apply on Sam's yes.
4. Deploy with `AUTODRAFT_SUBJECTS` empty. Allowlist Aloya only, watch for 3 days (drafts, cost, dupes).
5. Novu to Sam's address only, then to all paying customers.

**Effort:** about 3 to 4 agent build days. **Usage:** build tests are free. The canary costs about 0.5 StaRouter credits a day for Aloya, with 0 Exa.

## Decisions for Sam
| # | Decision | Default |
|---|---|---|
| S1 | Draft caps per plan | **Starter 3 a day and 30 a month; Pro 5 a day and 80 a month** |
| S2 | Order of work | **Verified easy listings first, then medium, then other routes; journalists last and Pro only** |
| S3 | Email tool | **Novu, sending through our Resend** |
| S4 | Cadence and email links | **Digest at 09:00 plus immediate under 72 h; links open the app** |
| S5 | Backfill subject owners | **Yes** |
| S6 | Talk to the firm | **Phase 2b** |
| S7 | Brief rewrites a day | **3** |
| S8 | Today copy and design | Review the lab page |
| S9 | Reset the TechIsland approval Hark made while testing | **Yes, set it back to waiting** |

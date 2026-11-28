# 30 Onboarding: backend plan (2026-11-27, draft, nothing applied)

What a customer sees right after paying Starter ($25) or Pro ($100). The UI concepts are in the lab (prmonster-lab /onboard-a, /onboard-b, /onboard-c; source work/ui/onboard/). This doc covers what the server needs. No migration is written or applied.

## Inputs we already have (never re-ask)
- `briefs.content` (latest version for the paid scan): `firm.profile.one_line`, `subject`, `sections.identity[]` (lead name, city), `sections.work[].passage` (own words with `url`), `strategy.destinations[]` and `firm.first_move` (first places).
- `subscriptions` (from the Stripe branch, migration 20261127000024): plan and status. Onboarding opens only when status is active or trialing.
- Account email from Supabase auth.
- Existing tables we reuse: `subjects` (who we represent), `consent_records` (mandate and consent; already has purpose, channel, action, policy_version, evidence, expires_at), `outreach` (already has approved_hash, approved_by, approved_at; every send stays behind it), `suppressions`.

## New tables (one migration, additive, RLS owner-read like `subscriptions`)
1. `onboardings`: `id`, `user_id`, `scan_id`, `subject_id`, `brief_id`, `brief_version`, `state` (`open` | `done`), `step` (int, for concept A resume), `started_at`, `completed_at`. Unique (user_id, subject_id).
2. `mandates`: `id`, `subject_id`, `user_id`, `scopes text[]` (`list_submit`, `apply_programs`, `draft_pitches`), `rule_version` (text of the plain rule shown, hashed), `consent_id` (FK `consent_records`), `granted_at`, `revoked_at`. One active row per subject. Scope is permission to prepare; every outbound item still needs an `outreach` approval.
3. `voice_lines`: `id`, `subject_id`, `text`, `source_url`, `evidence_id` (FK `evidence_items` when the line came from one), `origin` (`scan` | `customer_edit`), `original_text` (scan version when edited), `approved_at`, `retired_at`. Pitch and submission writers may use only approved lines plus evidence passages (plan guardrail: expert's own words only).
4. `approval_prefs`: `user_id` + `subject_id` PK, `email`, `email_verified_at`, `cadence` (`each` | `daily`), `digest_hour_local` (default 9), `timezone`, `updated_at`.
5. `first_moves`: `id`, `subject_id`, `rank` (1 to 3), `destination_key` (placekey from `strategy.destinations` / place bank), `action`, `state` (`queued` | `drafting` | `awaiting_approval` | `submitted` | `skipped`), `created_at`. Seeds the Command Center queue.

`subjects`: name and site edits update `display_name` and `primary_url`; add one column `one_line text` for the edited one-line (the only change to an existing table).

## Endpoints (Worker, owner session required, ops token not accepted)
- `GET /api/onboarding` : returns the prefill from the latest brief: who (name, site, one_line, lead, city, source urls), mandate scopes with defaults, 3 voice lines (own-word passages from `sections.work`/`identity` with owned or profile origin, shortest first, no metrics), account email, first 3 moves (`firm.first_move` destination first, then the next two `strategy.destinations` by fit), plus `state` and `step`. 402 if no active subscription.
- `PATCH /api/onboarding` : saves a partial step (concept A/C resume). Body: any of `who`, `mandate`, `voice`, `contact`, `step`.
- `POST /api/onboarding/complete` : one transaction. Writes `subjects` edits, a `consent_records` row (purpose `act_on_behalf`, action `granted`, policy_version, evidence = the exact rule text shown and the scopes), `mandates`, `voice_lines`, `approval_prefs`, `first_moves`; sets `onboardings.state=done`; sends an Inngest event `firm/onboarded` (subject_id). 409 if already done. Refuses without consent=true or with zero scopes.
- `POST /api/onboarding/email/verify` : only when the approval email differs from the account email; sends a Resend link (reuse src/lib/notify.ts pattern and claim-hash style). Until verified, approvals go to the account email.
- `POST /api/mandate/revoke` : sets `revoked_at`, pauses the subject's queue. Linked from every approval email.

## Agents and jobs
- `firm/onboarded` (Inngest): for each `first_moves` row, run the place desk to draft the submission or application from `voice_lines` + evidence, set `awaiting_approval`, create an `outreach` row in `pending_approval`. Nothing is sent before `approved_at`.
- Approval mail: `cadence=each` sends one email per item; `daily` is a cron at `digest_hour_local` in `approval_prefs.timezone`. Approve links carry a single-use hash bound to `outreach.body_hash` (an edit after approval voids it).
- Guardrails enforced server side, not in the UI: no send without `outreach.approved_at`; writer refuses text not traceable to an approved voice line or evidence passage; pay-to-play or fee forms stop at `awaiting_approval` with the fee shown; no guarantee wording (copy desk banned-phrase list already exists).

## Open for Sam
1. Pick a concept (recommendation: A, one question per screen, on both desktop and mobile).
2. Default cadence: each item (proposed) or daily digest.
3. Pro difference in onboarding: show 5 first moves instead of 3, or keep 3 for both.
4. Whether `apply_programs` should be off by default (applications can bind the company to programme terms).

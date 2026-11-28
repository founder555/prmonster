# 33. PRmonster app (Command Center) blueprint, wired on paper (2026-11-27)

Status: PLAN ONLY. No code, no migrations, no deploys, no spend. Supersedes the screen list in 32-app-plan.md v0 and folds in 21, 24, 28, 30, 31, the Lovable autonomous-system blueprint, INFRA-LOG and the real code on `main` (fe865d5), `feat/pitch-desk` (021b3ab) and `feat/submission-desk` (0732a15).
Marking: [file] = read in a repo file; [src] = opened web source (list in section 10); [infer] = my inference, not verified.

---

## 0. What the audit found (read this first)

1. **Paid customers' work is deleted on day 30.** `scans.purge_after` defaults to now()+30 days and the daily pg_cron job `purge_private_research()` deletes scans past it [file: migrations 01, 02, 03]. Nothing extends it on claim or payment [file: grep]. `briefs`, `customer_questions`, `scores`, `agent_tasks`, `submissions` and (pitch branch) `outreach.scan_id` all cascade from `scans`. Must fix before the first paying customer reaches day 30.
2. **Onboarding consent would fail the DB check.** 30-onboarding-plan writes `consent_records.purpose = 'act_on_behalf'`; the table only allows `outreach_on_behalf` (plus service_request, report_delivery, alerts, marketing, publication) [file: migration 01]. The outreach guard trigger needs an active consent row to queue/send [file: migration 02].
3. **Everything ongoing is keyed to a scan, not a subject.** `submissions.scan_id NOT NULL`, `customer_questions`, `scores`, `briefs`, `agent_tasks`, `agent_messages` key on `scan_id`; owner RLS goes through `scans.owner_user_id` [file]. The app is per subject and lives for months. Needs a subject anchor.
4. **Two copies of the same tables.** `mandates` (30-onboarding plan and submission migration 30, identical columns) and `voice_lines` (30-onboarding plan and pitch migration 25, created "if not exists") [file].
5. **Two approval systems.** `outreach` (body_hash, approved_hash, trigger guard) and `submissions` (approved_payload_hash, stops_approved) approve differently; the Review screen needs one queue [file].
6. **No model at all for replies, threads, follow-ups, journalist contacts, cross-customer dedupe, connected accounts, plan limits or usage counters** [file: table list].
7. **Reading replies from the customer's Gmail is a restricted scope.** `gmail.send` is sensitive (verification only); `gmail.readonly`, `gmail.modify`, `gmail.metadata`, `gmail.compose` are restricted, and storing or transmitting restricted data on servers requires a security assessment [src: Google scopes]. CASA is repeated at least every 12 months; unverified apps are capped at 100 users [src: Composio article]. 32-app-plan's "own OAuth app so consent says PRmonster" therefore means annual CASA the moment we read the inbox.
8. **Cold pitching conflicts with the v3 guardrail.** 21-master-plan-v3 §7: "reply-only and invited routes at launch; cold pitching only after per-country legal advice" [file]. Sending pitches from the customer's Gmail to journalists we found is cold outreach. Needs a Sam decision plus counsel.
9. **Two durable engines would break a stated rule.** The Lovable blueprint §3: Cloudflare Workflows and others "remain alternatives to the durable owner, not additional workflow layers" [file]. 32's plan to use Agents SDK Workflows with `waitForApproval` next to Inngest would add a second one.

---

## 1. Architecture in one picture

```
Browser (app)  <- Supabase Realtime (RLS) <-  Postgres (single source of truth)
     |  HTTPS                                       ^
     v                                              | writes
Hono Worker (Cloudflare) -- inngest.send --> Inngest (one event bus + durable steps)
     ^                                              | runs
     | webhooks: Stripe, Composio, Exa Monitors,    v
     | Cloudflare Email Routing (inbound)      AgentKit agents + desks (StaRouter, Exa,
     |                                          Cloudflare Browser Rendering)
     +-- Novu (notifications: email via Resend, in-app inbox, digest, later push)
     +-- Composio (customer Gmail/Outlook: send, triggers)
     +-- Stripe (billing), PostHog (analytics + flags, later)
```
Rules: Postgres is the only state; Inngest is the only scheduler/retry owner (blueprint §7.5); every side effect goes through a DB row with a guard (existing pattern: `app.guard_outreach`); UI only reads rows and calls Worker endpoints; agents never call providers outside a tool that writes a row first.

Realtime choice [infer, decision D3]: Supabase Realtime (Postgres Changes on subject-scoped tables, RLS-filtered) needs no new infra; free 200 peak connections and 2M messages/month, Pro 500 and 5M then $2.50 per 1M [src: Supabase]. Cloudflare Agents SDK gives per-customer Durable Object state synced over WebSockets and durable `waitForApproval()` Workflows [src: CF HITL], but it is a second state store and a second durable engine (finding 9). Recommend Supabase Realtime now; Agents SDK only if we later need server-pushed streaming (for example token-by-token agent narration).

---

## 2. Screens

Navigation (recommendation, decision D9): six destinations. Phone: bottom bar with Today, Review, Out the door, Results, More (Brief, Places, You). Desktop: left rail with all six plus You; content column max 640px for reading, wider for tables [file: 28 §2 rules]. Inbox is not a separate screen (merged, see section 5). Every screen obeys 28: one focal point, one primary button, no badges, no fake numbers, every fact sourced, states designed.

Common states for every screen [file: 28 §4 and §6]: loading = rows render in place (skeleton rows, never a spinner page); error = keep last data, one plain line ("We couldn't refresh this. Trying again.") and an Inngest-visible error; offline = read-only with last sync time; paused (mandate revoked, payment failed, connection expired) = one line at top saying why and the one action that clears it.

### 2.1 Today (home)
- Reads: `approvals` (state=pending, count + top 3 by deadline), `subject_events` (last 10, customer-safe only), latest `placements` (verified), `usage_counters` vs `plan_limits`, pause reasons.
- Actions: approve the top item inline (opens the same card as Review), "See all" to Review, open the event, open the result.
- Fed by: every event that writes `approvals` or `subject_events` (section 4).
- Empty: "Nothing needs you. Your team is working on: <next real queued task>". If nothing is queued: say what it is waiting for (blueprint §5: never invent work).
- Phone: Needs-you card first, then feed. Desktop: same order, feed on the right only if it does not compete (28: one focal point).

### 2.2 Review (the approval queue; also holds replies that need an answer)
- Reads: `approvals` joined to the item: `outreach` draft (parts, claims with sources per sentence, guard notes), `submissions` plan (fields, stops incl. fee/terms/account, questions), `customer_questions`, reply threads needing a response, follow-up drafts.
- Actions: Approve (binds to payload hash), Edit (runs Copy Desk + claim check, new hash, re-approve), Skip with reason, Answer question (text/number/url/file/yes-no per `customer_questions.answer_type`), Approve stop (fee shown), Bulk approve within one kind, Approve from email (single-use link bound to hash; decision D5).
- Fed by: pitch desk (`prmonster/pitch.requested`), submission planner (`prmonster/submissions.plan`), interviewer (`ask_customer`), reply classifier (new), follow-up planner (new).
- States: stale (payload changed after approval: trigger voids it, card says why), expired (deadline passed; never auto-revived, blueprint §5), blocked (needs connection or upgrade).
- Phone: one card per screen, swipe not required, buttons at thumb height. Desktop: list left, card right.

### 2.3 Firm at work (reachable from Today, not a tab)
- Reads: `agent_tasks` (agent, goal, state), `agent_messages` (kind finding/plan/verdict, rewritten customer-safe), `subject_events`, upcoming scheduled work (follow-ups due, rechecks due).
- Actions: Pause firm / Resume (writes `kill_switches` tenant row + event), open a source.
- Fed by: `prmonster/agent.run` and all desks. Hide job ids, costs, tokens, internal stages [file: 28 §4].
- Empty: "Idle until <date of next recheck>" with the reason.
- Motion only when a real step completes [file: 28 scene 3].

### 2.4 Out the door
- Reads: view `outbound_items` = `outreach` (journalist emails, podcast pitches) UNION `submissions` (forms), each with thread status from `threads`/`messages`, follow-up schedule, verification state.
- Status vocabulary (one list for both): drafted, waiting for you, approved, sent, submitted, submitted (unconfirmed), replied, follow-up scheduled, listed/published, declined, no answer (after cadence ends), bounced, opted out, withdrawn, failed.
- Actions: open thread, withdraw (only before dispatch), mark handled, retry failed (re-approval if payload changed).
- Fed by: dispatch, submission run, inbound mail, follow-up timer, placement verifier.
- "Opened" is not shown: no tracking pixels in pitches [infer; decision D7].
- Empty: "Nothing has gone out yet. First items are in Review."

### 2.5 Results (Placement Proof)
- Reads: `placements` (url, outlet, label earned/paid/owned/syndicated, earned_kind, link_rel, verification, observed_at), proof screenshot (`submission_proofs` or a new capture), chain back to approval and send.
- Actions: open live page, report a problem ("this is wrong" opens a correction ticket), share proof card (Later).
- Fed by: placement verifier (listing live check), Exa Monitors coverage webhook, reply classifier ("published").
- Honest rules: zero coverage stays visible, syndicated copies are not separate wins, paid/syndicated must carry nofollow/sponsored (DB check exists) [file: blueprint §7.10, migration 01].
- Empty: "No results yet." plus the real pending count and typical wait per place type when we have measured it (not before).

### 2.6 Live brief (fully unblurred)
- Reads: latest `briefs` row for the subject (content v10 shape), `scores` for that version, `brief_changes` (what changed, which event caused it, sources), open `customer_questions`.
- Actions: answer a question, correct a fact (correction flow from 24 §6), view version history, view source for every line.
- Fed by: `brief.refresh_requested` (section 4.3); Brief Editor + scorer + Copy Desk rewrite; guard `app.guard_brief` refuses contradicted or foreign evidence [file: migration 02].
- Phone and desktop: single reading column; "What changed" line at top after each update.

### 2.7 Places
- Reads: `matches` (subject x destination, fit 1-5 with reason from outlet_fit_critic, rank, state, plan-visible flag), `destinations` (verify_status, cost_kind, fee_text, deadline_at, open_state, red_flags, how_to).
- Actions: queue this place, skip, "already listed there" (creates an owned/earned placement to verify), filter by type.
- Locked count shown honestly by plan (no fake counts) [file: 24 §2].
- Fed by: matcher at onboarding and weekly, place_verifier, place_harvester.

### 2.8 You
- Reads: `subjects` (name, site, one_line), `voice_lines` (approved, edited, retired), `scan_files`, `mandates` + latest `consent_records`, `approval_prefs`, identity check status.
- Actions: edit/approve/retire a voice line (edit keeps `original_text`), upload a file (quarantine path), change scopes, Revoke mandate (immediate stop, section 4.6), change approval cadence and digest hour, export my data, delete my data.

### 2.9 Integrations (connected accounts)
- Reads: `connections` (provider, account email, scopes in plain words, status active/expired/revoked, last used).
- Actions: Connect (Composio Connect Link), Disconnect, Send a test to myself.
- Fed by: Composio `composio.connected_account.expired` webhook [src: Composio article] -> pause dispatch for that subject + notify.
- Empty: "Pitches go out from your own address once you connect Gmail or Outlook." Until connected, pitch items stop at "ready to send" (decision D2).

### 2.10 Plan and billing
- Reads: `subscriptions` (plan, status, period end, cancel_at_period_end), `usage_counters` vs `plan_limits` this period.
- Actions: Manage billing (Stripe Customer Portal, exists), upgrade sheet (Checkout, exists).
- Fed by: Stripe webhook (6 events, idempotent) [file: 31].
- States: past_due = banner + new outbound paused (inbound replies still processed) [infer].

### 2.11 Notifications
- Bell + Novu in-app inbox component for system notices (connection expired, payment failed, limit reached, weekly report). Replies that need action appear in Review; all threads live in Out the door. Email per Novu workflow; push Later.

---

## 3. Data model

### 3.1 Anchor change
Everything the app shows hangs off `subjects` (who we represent). A subject has one `active_scan_id` (the paid scan) and many briefs over time. Add `subject_id` to tables that only carry `scan_id` and switch owner RLS to `subjects.owner_user_id` (or a `subject_members` table when seats arrive). On payment: set `subjects.retention = 'customer'`, set `purge_after = null` on the subject's paid scan, briefs and evidence, and make `purge_private_research()` skip customer subjects (fixes finding 1). Free scans keep the 30-day purge.

### 3.2 Entities (E = exists on main, B = on a branch, P = planned in 30, N = new)

| Entity | Status | Key fields / relationships | Notes |
|---|---|---|---|
| user | E (auth.users) | 1-n subscriptions, subjects | |
| subscription | E `subscriptions` | user_id PK, plan starter/pro, status, period end | one per user today |
| plan_limits | N | plan, key, value | keys in 4.5; values = decision D4 |
| usage_counters | N | user_id/subject_id, period_start, key, used | incremented in the same txn as the action |
| subject | E `subjects` | owner_user_id, kind, display_name, primary_url, aliases, country; add one_line (P), active_scan_id, retention | multi-subject = decision D4 |
| identity | E `identities` | subject_id, kind, url, confidence, state | namesake guard |
| scan | E `scans` | subject_id, owner_user_id, state, purge_after | becomes history for paid subjects |
| scan_event | E `scan_events` | scan_id, seq, kind | scan theatre only |
| evidence_item | E | scan_id, subject_id, source_id, claim, supporting_passage | facts need passage + source (check) |
| source | E `sources` | url, canonical, family_key, origin_class | dedupe syndication |
| brief (versions) | E `briefs` | scan_id, version, state, content, evidence_ids; add subject_id, cause_event_id | |
| brief_change | N | brief_id, from_version, to_version, cause (event name + id), summary, changed sections | powers "what changed" |
| score | E `scores` | scan_id, brief_version, total, dimensions; add subject_id | |
| customer_question | E | scan_id, question, why, answer_type, state; add subject_id | |
| destination (place) | E `destinations` | ~9k rows, place_key unique, verify_status, submission_kind, cost_kind, pay_to_play, do_not_misroute | shared bank |
| place_verification | E | destination_id, status, result | |
| opportunity | E `opportunities` | scan_id, dated invitation, readiness, automation_status | keep for dated calls |
| match | N | subject_id, destination_id (or opportunity_id), fit 1-5, reason, rank, state queued/drafting/awaiting/sent/skipped, visible_on_plan | replaces P `first_moves` |
| onboarding | P `onboardings` | user_id, subject_id, brief_id, state, step | keep |
| consent_record | E | subject_id, user_id, purpose, channel, action, policy_version, evidence | use purpose `outreach_on_behalf` (finding 2) |
| mandate | P + B `mandates` | subject_id, scopes[], rule_version, consent_id, granted_at, revoked_at | ONE migration (finding 4) |
| voice_line | P + B `voice_lines` | subject_id, text, source_url, evidence_id, origin scan/customer_edit, original_text, approved_at, retired_at | ONE migration; owned by subject; read by desks |
| approval_prefs | P | user_id+subject_id, email, cadence each/daily, digest_hour_local, timezone | Novu holds channel prefs; cadence stays ours |
| contact (journalist/editor/host) | N | id, contact_hash, name, outlet_destination_id, role, beat, email (encrypted), source_url, source_passage, found_by, found_at, art14_notice_sent_at, status active/opted_out/bounced | never guessed (press_scout rule) [file: catalog.ts] |
| draft/pitch | B `outreach` (+ pitch columns) | subject_id, opportunity/destination, channel, recipient_hash, subject_line, body, body_hash, approved_hash, state enum, draft parts, claims, guard | send gate trigger exists |
| submission | B `submissions` | scan_id, subject_id, destination_id, mode dry_run/live, state, plan, stops, approved_payload_hash | one open live per place |
| proof (submission) | B `submission_proofs` | submission_id, kind, storage_path, page_url, confirmation_text | |
| approval | N | id, subject_id, kind (outreach, submission, question, stop, follow_up, reply_response), ref_id, payload_hash, state pending/approved/rejected/stale/expired, requested_at, decided_by, decided_at, via app/email, expires_at | the single queue (finding 5); item tables keep their own hash checks |
| thread | N | id, subject_id, outreach_id, contact_id, provider (composio_gmail/cf_inbound), provider_thread_id, reply_to_token, state open/replied/closed, next_follow_up_at, follow_ups_sent | |
| message | N | thread_id, direction in/out, provider_message_id, received_at, from_hash, body (encrypted, retention-limited), classification, classified_by | inbound + outbound copies |
| recipient_ledger | N (or view) | contact_hash, outlet domain, subject_id, sent_at | cross-customer dedupe and outlet rate limits |
| suppression | E `suppressions` | contact_hash, channel, reason | already global across customers: good |
| result/placement | E `placements` | subject_id, outreach_id, url, label, earned_kind, link_rel, verification, family_key; add submission_id, last_checked_at, live bool, screenshot_path | |
| connection | N | user_id, subject_id, provider, composio_connected_account_id, account_email_hash, scopes, status, last_used_at | tokens stay at Composio |
| agent run | E `agent_tasks`, `agent_steps`, `agent_messages` | add subject_id; scan_id nullable already (migration 10) | |
| desk job | E `desk_jobs` | scan-scoped | legacy scan desks |
| subject_event (activity) | N | subject_id, seq, kind, actor (agent id), message (customer-safe), refs, created_at | feed for Today and Firm at work |
| event log / audit | E `audit_log` | actor, action, entity, entity_id, trace_id, detail | write on every approval, send, revoke, edit |
| budget | E `budget_pools`, `budget_reservations`, `llm_caps`, `llm_usage_*` | add pool per user `user:<id>` with cap from plan | cost caps per customer |
| kill switch | E `kill_switches` | scope global/provider/tenant/channel/job | revoke + pause use tenant scope |
| country rule | E `country_rules` | outreach_allowed, consent_basis | |
| billing event | E `billing_events` | Stripe idempotency | |

### 3.3 Reconciliations
1. **mandates**: move the CREATE out of submission migration 30 and the onboarding plan into one shared migration `firm_core` applied before both desks. Columns as both define them (identical). Scopes add `send_pitches` (separate from `draft_pitches`).
2. **voice_lines**: same, into `firm_core`. Owner = subject. Writers: onboarding complete, You screen edits. Readers: pitch desk, submission desk. Pitch migration 25 keeps only its `outreach` column additions.
3. **outreach vs submissions**: keep both execution tables (different payloads and guards). Add `approvals` as the one queue and a read view `outbound_items` with the shared status vocabulary. Map `app.outreach_state` (draft, awaiting_approval, approved, queued, sent, uncertain, failed, cancelled, suppressed) and submission states (planning ... submitted_unconfirmed) into it.
4. **first_moves -> matches**: first_moves is a special case of a ranked match; one table serves onboarding and ongoing planning.
5. **consent purpose**: use `outreach_on_behalf` for the mandate consent; add a new purpose only by migrating the check (prefer reuse).
6. **outreach.scan_id ON DELETE CASCADE** (pitch migration 25) and `submissions.scan_id` cascade: change to `subject_id` ownership with `scan_id ... on delete set null` so purging a scan never deletes sent history.
7. **placements vs submission_proofs**: a confirmation page is proof of submission, not a result; a placement is created only when the verifier sees the live listing/article.

---

## 4. Event flow (one bus: Inngest)

Naming: `prmonster/<domain>.<verb>` like the existing ones. Every function that touches a subject sets `cancelOn` for `prmonster/subject.stopped` matching `subject_id` (existing pattern: firm-scan cancels on `scan.cancelled`) [file: firm.ts]. Concurrency keyed by `subject_id` for writers of the same rows. Realtime = the row write itself (Supabase Realtime pushes it). Notification = a Novu trigger in the same function step, after the write.

### 4.1 Catalogue

| Trigger event | Producer | Consumer (function / agent) | Writes | UI update | Notification |
|---|---|---|---|---|---|
| `scan.requested` (E) | homepage | free-scan, firm-scan (E) | scans, evidence, briefs, scores | scan theatre via scan_events | scan ready (if email) |
| `billing/subscription.changed` (N) | Stripe webhook (E handler) | entitlements sync | subscriptions, plan_limits cache, retention flip (3.1) | Plan screen, gates | payment failed / welcome |
| `firm/onboarded` (P) | POST /api/onboarding/complete | match planner (matcher + outlet_fit_critic) | matches, subject_events | Today, Places | none |
| `match.ready` (N) | match planner | route by place type: `pitch.requested` (B) or `submissions.plan` (B) | outreach draft or submission plan | Firm at work | none |
| `approval.requested` (N) | pitch desk, submission planner, interviewer, follow-up planner, reply drafter | approvals writer | approvals | Today count, Review | Novu `approval-needed` (each or digest per approval_prefs) |
| `approval.decided` (N) | Review / email link endpoint | resumes the waiting function via `step.waitForEvent` (pattern exists for identity replies) | approvals, item approved_hash, audit_log | Review, Out the door | none |
| `outreach.dispatch` (N) | after approval, at send window | dispatcher: re-check mandate active, consent, suppression, contact status, recipient_ledger limits, plan limit, budget, kill switch, deadline, connection active; then Composio GMAIL_SEND_EMAIL | outreach state queued->sent/uncertain, thread, message(out), recipient_ledger, usage_counters | Out the door | none |
| `submissions.run` (B) | after approval | submission run (live only with mandate list_submit + SUBMISSIONS_LIVE) | submissions, submission_proofs | Out the door | none |
| `mail.inbound` (N) | Composio GMAIL_NEW_GMAIL_MESSAGE trigger or Cloudflare Email Routing worker | thread matcher (In-Reply-To / reply token / provider thread id) | message(in) | Out the door thread | none yet |
| `reply.received` (N) | thread matcher | reply classifier agent (new, alias balanced): interested, needs info, declined, auto-reply/out-of-office, opt-out, bounce, published | message.classification, thread state, suppression on opt-out, contact status on bounce | Review (if needs answer), Out the door | Novu `reply-received` |
| `followup.due` (N) | `step.sleepUntil` inside the dispatch function; cancelled by `reply.received` for that thread | follow-up drafter (or pre-approved text) | outreach (follow-up), approval | Review | via approval-needed |
| `placement.check` (N) | after submission (delays e.g. 2d, 7d, 21d) + weekly cron for live placements | placement verifier (reuse place-verify fetch + Browser Rendering) | placements (live, link_rel, screenshot), placement lost | Results | Novu `result-live` |
| `coverage.found` (N) | Exa Monitors webhook per subject (decision on cadence) | fact_checker verdict + placement verifier | placements (earned, unverified->supported), evidence | Results | result-live |
| `brief.refresh_requested` (N) | emitted by: answers_provided (E), placement verified/lost, reply classified interested/published, submission submitted, coverage.found, voice line changed, evidence found by any desk | firm-recompose (E) / rescore (E) extended: Brief Editor decides what changes, scorer rescores, Copy Desk polishes; debounce per subject (Inngest flow control, verify exact option) | briefs vN+1, scores, brief_changes | Live brief "what changed" | only in weekly report |
| `usage.limit_reached` (N) | usage_counters increment | gate: stop creating that work type, keep items in Review | subject_events | Plan screen, Today line | account-attention |
| `connection.expired` (N) | Composio webhook | pause dispatch for subject | connections, kill_switches(channel) | Integrations, Today line | account-attention |
| `subject.stopped` (N) | mandate revoke, subscription ended, ops pause, abuse | cancelOn everywhere + void pending approvals | mandates.revoked_at, kill_switches(tenant), approvals stale | all screens show paused | confirmation email |
| cron `weekly.report` (N) | Inngest cron per subject tz | report builder (facts only) | subject_events | Today | Novu weekly |

Existing place-bank crons (place-verify, place-harvest, missions, seed) stay as they are; they feed `destinations` for everyone.

### 4.2 Gates before any side effect (one function, called by dispatch and submission run)
mandate active with the right scope -> consent row active (`consent_active`) -> payload hash equals approved hash -> approval not expired -> recipient not suppressed and contact active -> recipient_ledger: this contact not pitched by any PRmonster customer in the last N days and outlet under its daily cap (D8) -> country rule allows -> plan limit not reached -> budget pool has room -> no kill switch (global, provider, tenant, channel) -> connection active. The DB trigger keeps enforcing the first ones on `outreach` [file: migration 02]; add the same for `submissions` live mode. Re-check right before the provider call (blueprint §5).

### 4.3 Live brief rewrite without hard-coded rules (Sam 04:15)
The trigger list above only decides WHEN the Brief Editor looks; the agent decides WHAT changes (or "no change", recorded). Guards: debounce per subject, max rewrites per subject per day from `plan_limits`, budget reservation, `app.guard_brief`, every new line must cite evidence. Each run writes one `brief_changes` row with the cause event, so the customer sees "Updated after your listing on X went live."

### 4.4 Reply detection paths (decision D2)
- A. Composio managed Gmail app: consent screen names Composio; managed connection was observed granting `https://mail.google.com/`; no Google verification or CASA on our side; email content flows through Composio; trigger delivery observed at 40 to 75 s with polling [src: Composio article]. Search results say Gmail triggers moved to realtime push on 2026-11-12 [search excerpt only, not opened]. Fastest for a 20-customer pilot.
- B. Our own Google app with `gmail.send` only (sensitive: verification, no assessment) [src: Google scopes], pitches carry `Reply-To: r+<token>@replies.<our domain>` received by Cloudflare Email Routing (inbound unlimited on Free and Paid) [src: CF email pricing] -> Worker -> `mail.inbound`, then forwarded to the customer. [infer] Journalists see the customer's From and our Reply-To; test whether that hurts replies.
- C. Our own app with a read scope: restricted verification + yearly assessment, 100-user cap until verified [src: Google scopes, Composio article]. Avoid unless A and B fail.
Outlook: not researched in this pass.

### 4.5 Plan limits enforcement
Keys (values are decision D4; the blueprint §8 says no allowance is approved yet [file]): subjects, matches_visible, pitches_per_month, submissions_per_month, follow_ups_per_item, brief_rewrites_per_day, monitors, connected_accounts, seats, llm_usd_per_month. Enforced in one place (the gate in 4.2 and the planner before drafting) and shown on Plan screen. Pro vs Starter difference in onboarding (3 vs 5 first moves) is the 30-onboarding open question [file].

### 4.6 Stop means stop
Revoke mandate or subscription end -> `subject.stopped` -> Inngest cancels running and sleeping runs for that subject (cancelOn), approvals go stale, tenant kill switch set, Composio triggers disabled for the subject, scheduled follow-ups cancelled. Cancellation cannot undo a provider action already completed [file: blueprint §5, Inngest cancellation doc cited there]; Out the door keeps those rows. Subscription cancel at period end: stop new work at `cancel_at_period_end` date, keep read access, then retention policy (decision).

---

## 5. Gaps (Must = before first paying customer uses that feature; Later = after pilot)

| # | Gap | Must/Later | Fix |
|---|---|---|---|
| 1 | Day-30 purge deletes paid work (finding 1) | Must | retention flip on payment; purge skips customer subjects; scan FKs set null |
| 2 | Consent purpose mismatch (finding 2) | Must | use outreach_on_behalf |
| 3 | Scan-keyed data and RLS (finding 3) | Must | subject_id everywhere, RLS via subjects |
| 4 | Duplicate mandates / voice_lines (finding 4) | Must | firm_core migration |
| 5 | One approval queue (finding 5) | Must | approvals table + outbound_items view |
| 6 | Legal basis for pitching journalists (finding 8) | Must | Sam + counsel; launch with listings/submissions and invited routes if not cleared |
| 7 | GDPR Art 14 notice to journalists whose data we sourced: identity of controller, purposes, source of the data, rights; at the latest at first communication [src: GDPR Art 14] | Must (if pitching EU contacts) | footer line + link to a notice page per pitch; store art14_notice_sent_at |
| 8 | Opt-out and global suppression for recipients; honour on every customer | Must | link in every pitch, suppression by contact_hash (table exists) |
| 9 | Cross-customer dedupe and per-outlet rate limits ("two customers spamming one journalist") | Must | recipient_ledger + gate; portfolio allocator rule from 24 §6 |
| 10 | Reply handling (detect, classify, route, stop follow-ups) | Must (with pitching) | 4.4 + reply classifier |
| 11 | Follow-up cadence (max one follow-up, stop on any reply/bounce/opt-out) | Must (with pitching) | step.sleepUntil + cancel on reply; numbers D8 |
| 12 | Journalist contact sourcing (never guess emails) | Must (with pitching) | v1: public pitch/tip routes read on the outlet's own page with source passage; licensed DB Later |
| 13 | Deliverability of our own mail (approvals, digests) | Must | Resend on a sending subdomain with SPF, DKIM, DMARC (24 §6); Gmail requires SPF or DKIM for all senders and spam rate under 0.3% [src: Gmail guidelines] |
| 14 | Deliverability from customer mailboxes | Must | low daily cap per mailbox (D8), plain text, no tracking pixels, consistent sending; [infer] warmup tools not needed at single-digit daily volume |
| 15 | Plan limits per tier + usage counters | Must | 4.5 |
| 16 | Cost caps per customer | Must | budget pool per user, StaRouter per-subject cap (budget tables exist) |
| 17 | Revoke/cancel stops everything | Must | 4.6 |
| 18 | Audit log written on approve/send/edit/revoke | Must | table exists; add writes |
| 19 | Failure recovery: uncertain sends, provider timeouts, stuck runs | Must | outreach state `uncertain` exists; reconcile with provider before retry (blueprint §7.8); ops view of failed/uncertain |
| 20 | Ops console (pause tenant, view queue, retry, refund link) | Must (minimal) | Supabase Studio + Inngest dashboard + one /ops page behind ops_keys (table exists) |
| 21 | Abuse / KYC of what customers promote; reputation repair gating | Must | attest "I am or represent this subject" + owned-domain or profile match check; content policy; reputation and regulated cases to manual review (blueprint §4 file path note) |
| 22 | Refund policy and process | Must | policy text (no guarantees, 21 §2); refunds in Stripe dashboard |
| 23 | Support channel | Must | support email on Stripe profile (31 gap 4) routed via Cloudflare Email Routing to Sam |
| 24 | Data export and deletion across vendors (Resend, Composio, Novu, PostHog) | Must | one deletion job; 24 §6 |
| 25 | Customer edits learning into voice | Later | store edit diffs now (origin customer_edit exists); prompt changes versioned and evaluated, never self-promoted (blueprint §6) |
| 26 | Multi-subject per account | Later (decision D4) | subjects already 1-n per user |
| 27 | Team seats | Later | subject_members table |
| 28 | Mobile push | Later | Novu push or PWA web push |
| 29 | Traffic attribution from placements | Later | UTM on links we control; customer analytics connection via Composio; PostHog on our app |
| 30 | Feature flags per customer (canary) | Later (env flags fine for pilot) | PostHog flags |
| 31 | Licensed journalist database | Later | evaluate after pilot (see 6) |
| 32 | Weekly report / zero-coverage months honesty | Must (light) | weekly.report cron, facts only |

---

## 6. Add / remove / merge

Screens
- Merge Inbox into Review (replies needing an answer) + Out the door (all threads) + bell (system notices). One less screen.
- Firm at work becomes a page under Today, not a tab.
- Places sits under Brief (More on phone); Brief links "See all places".
- You, Integrations, Plan grouped under You.
- Add: thread view inside Out the door; correction flow on Brief.

Agents and functions
- Add: reply classifier (agent), reply drafter (agent, drafts only, needs approval), match planner (reuse matcher + outlet_fit_critic), placement verifier (outcomes role from blueprint §5; reuse place-verify fetch code), dispatcher (deterministic, not an agent), follow-up planner (deterministic timer + drafter).
- Merge: `fit-refresh` ops function into the match planner; Interviewer is the only agent that asks the customer anything (questions from any desk go through it).
- Keep deterministic: gates, limits, dedupe, retention. No agent decides permission.

Tables
- Add: approvals, matches, brief_changes, contacts, threads, messages, recipient_ledger (or view over outreach), connections, plan_limits, usage_counters, subject_events.
- Remove before they ship: `first_moves` (use matches). Do not create a separate `email_outbox` from 24 §3 for customer pitches; use `outreach` (it already is the outbox with guards). Product mail outbox goes to Novu.
- Merge: mandates + voice_lines into `firm_core`; approval state into `approvals`.

---

## 7. Super tools (golden rule: use proven tools)

| Need | Tool | Replaces | Free tier (as read) | Fit | Source |
|---|---|---|---|---|---|
| Durable events, waits, cancel, cron | Inngest (have) | any second engine | Free: 50k executions/mo (a run with 5 steps = 6 executions), 5 concurrent steps, 30-day max run incl. sleeps; Pro: 1M, 100 steps, 90-day runs | Core. [infer] agent fan-out will pass 50k quickly; budget Pro at launch. Follow-ups longer than 30 days need Pro or re-scheduling | inngest.com/docs/durable-execution/limits |
| Realtime UI | Supabase Realtime (have Supabase) | custom WebSocket server | Free 200 peak conns, 2M msgs/mo; Pro 500 + 5M, then $10/1k conns, $2.50/1M msgs | Best fit now, RLS reuse | supabase.com/docs/guides/realtime/pricing |
| Realtime + approvals alt. | Cloudflare Agents SDK | the above | not checked this pass | Strong primitives (state sync, waitForApproval with timeouts, audit via SQL, bulk/multi approver) but second engine; borrow the patterns | developers.cloudflare.com/agents/concepts/agentic-patterns/human-in-the-loop |
| Notifications (email, in-app inbox, digest, prefs, push) | Novu | hand-built digest + prefs + inbox | Free 10k workflow runs/mo, up to 5 workflows, 3 members, 24h activity retention; Pro from $30 (30k runs, $1.20/1k) | Recommended: cheap upgrade, Inbox component; fit our 5 workflows | novu.co/pricing |
| Notifications alt. | Knock | same | Free 10k messages/mo, unlimited workflows, batching; Starter $250/mo | Fine on free; $250 cliff | knock.app/pricing |
| Customer Gmail send + triggers | Composio | own OAuth + token store + Pub/Sub | Hobby: 100k tool calls/mo, up to 20k on managed auth apps, then $0.0005/call (as stated in Composio's article FAQ; the /pricing page I opened shows the consumer plan, platform pricing not re-opened) | Pilot path A | composio.dev/content/ship-gmail-integration-in-minutes |
| Inbound replies on our domain | Cloudflare Email Routing (Email Workers) | IMAP polling, Nylas | Inbound unlimited on Free and Paid; outbound sending 3k/mo on Workers Paid then $0.35/1k | Path B, support inbox | developers.cloudflare.com/email-service/platform/pricing/ |
| Product email | Resend (have) | | not re-checked | keep as Novu's email provider | file: 24, 31 |
| Coverage discovery | Exa Monitors | custom recurring search + dedupe | $2/1k requests (+$1/1k results above 10); Exa Starter $10 free credits monthly | New-mention detection per subject | exa.ai/docs/admin/pricing |
| Known-URL change/listing checks | changedetection.io | custom diff crawler | self-host free (Apache-2.0); hosted $8.99/mo for 5,000 watches | Later; v1 reuses our place-verify fetch + Browser Rendering | changedetection.io |
| Analytics + feature flags + session replay | PostHog | env-var flags, ad-hoc metrics | 1M events, 1M flag requests, 5k recordings/mo free; free plan stops at limits | Later (Phase 4) | posthog.com/pricing |
| Sender compliance reference | Gmail sender guidelines | | | SPF/DKIM, spam rate <0.3%, one-click unsubscribe for 5k+/day bulk | support.google.com/mail/answer/81126 |
| Admin | Supabase Studio + Inngest dashboard (have) | Retool | n/a | enough for pilot; Retool not researched | file |
| Journalist DBs | Semrush AI PR Toolkit (ex-Prowly), Muck Rack API, Medialyst lookup API, JournalistDB API | manual sourcing | NOT verified: search excerpts only (Prowly $149 to $499/mo; Muck Rack API Premier-only) | Later, after legal decision | not opened |
| Approval UI pattern | Cloudflare OS Gatekeeper pattern (agent queues side effect, person approves, bulk approve) | | n/a | adopt the pattern, not the product | file: 32 |

---

## 8. Build order

Phase 0: decide and design (no code). Sam decisions D1 to D10; three concepts in the lab with real Aloya data.
Phase 1: foundation fixes (depends on nothing new). `firm_core` migration (subject anchor, mandates, voice_lines, approvals, matches, subject_events, brief_changes, plan_limits, usage_counters, connections); retention flip + purge fix; consent purpose fix; scan FK changes; Supabase Realtime on subject tables; `subject.stopped` + cancelOn plumbing; audit writes; onboarding backend per 30 (adjusted).
Phase 2: approve-only loop (depends on 1). Pitch desk + submission desk (dry-run) write approvals; Today, Review, Brief (live, with brief_changes), Places screens; Novu approval-needed (each/digest); brief refresh on answers and approvals. Nothing leaves the building.
Phase 3: submissions live (depends on 2; lower legal risk than pitching). SUBMISSIONS_LIVE canary per subject, proofs, placement verifier, Results and Out the door screens, plan limits enforced, cost caps, ops page, support, refund policy.
Phase 4: pitches sent (depends on 3 + D1 legal + D2 path). Composio connect, Integrations screen, contacts with source + Art 14 notice, opt-out + suppression, recipient_ledger dedupe and outlet caps, dispatcher, reply detection + classifier, follow-ups, threads in Out the door, replies in Review.
Phase 5: scale. Exa Monitors coverage, PostHog analytics + per-customer flags, weekly report polish, push, multi-subject, seats, attribution, licensed journalist DB, Agents SDK only if needed.

### The 3 concepts to design first
1. **The approval card** (Today + Review): exact payload, sources per sentence, fee/terms stops, Approve / Edit / Skip, bulk, the email-link version, stale and expired states. Everything outbound passes through it.
2. **The live brief with "what changed"**: unblurred brief, cause line after each event, version history, correction flow.
3. **The outbound timeline** (one row in Out the door opened): draft -> approved -> sent/submitted -> reply -> follow-up -> listed/published -> verified result, phone and desktop.

---

## 9. Decisions for Sam
- D1. Pitch journalists cold at launch (needs counsel, conflicts with v3 §7) or launch with listings, submissions and invited routes only?
- D2. Gmail path: A Composio managed app (consent says Composio, fastest), B own app send-only + Reply-To on our domain, C own app with read scope + yearly security assessment.
- D3. Realtime: Supabase Realtime (recommended) or Cloudflare Agents SDK.
- D4. Plan limits per tier (keys in 4.5) and subjects per account.
- D5. Approval default cadence (each vs daily digest) and approve-from-email yes/no.
- D6. Notifications: Novu (recommended) or Knock.
- D7. No open tracking in pitches (recommended) yes/no.
- D8. Caps: pitches per customer mailbox per day, days between any two PRmonster pitches to one journalist, per-outlet daily cap, follow-ups per pitch.
- D9. Navigation (six destinations as proposed) and phone-first or desktop-first.
- D10. Retention after cancellation (how long we keep a former customer's brief and history).

---

## 10. Sources
Files: better-prbot/32-app-plan.md, 21-master-plan-v3.md, 24-scan-to-paid-plan.md, 30-onboarding-plan.md, 31-stripe-review.md, lovable-2026-11-23/autonomous-system-blueprint.md, INFRA-LOG.md (tail); prmonster/docs/28-first-3-minutes-brief.md; prmonster/supabase/migrations/20261123000001 to 20261127000024; prmonster/src/agents/firm/catalog.ts; prmonster/src/inngest/{client,firm,places,scan}.ts; prm-pitch/supabase/migrations/20261127000025_pitch_desk.sql, prm-pitch/src/inngest/pitch.ts; prm-subdesk/supabase/migrations/20261127000030_submission_desk.sql, prm-subdesk/src/agents/firm/submission-desk.ts, prm-subdesk/src/inngest/submissions.ts.
Opened web sources (2026-11-27): https://developers.google.com/workspace/gmail/api/auth/scopes ; https://composio.dev/content/ship-gmail-integration-in-minutes ; https://composio.dev/pricing ; https://developers.cloudflare.com/agents/concepts/agentic-patterns/human-in-the-loop ; https://supabase.com/docs/guides/realtime/pricing ; https://www.inngest.com/docs/durable-execution/limits ; https://www.novu.co/pricing ; https://knock.app/pricing ; https://developers.cloudflare.com/email-service/platform/pricing/ ; https://exa.ai/docs/admin/pricing ; https://changedetection.io/ ; https://posthog.com/pricing ; https://support.google.com/mail/answer/81126 ; https://gdpr-info.eu/art-14-gdpr/
Seen only as search excerpts (verify before relying): Composio realtime Gmail triggers changelog 2026-11-12; Muck Rack API Premier-only; Semrush AI PR Toolkit pricing; Medialyst and JournalistDB APIs; Supabase Realtime per-second limits.
Not researched: Outlook/Microsoft Graph scopes, Nylas pricing, Retool, Plausible, Stripe Identity, CAN-SPAM text.

## Sam's decisions (2026-11-27 04:37 EET)
Sam: "Awesome plan! You should add the Later ones also to now! Perfect plan I approve everything."
- All "Later" items move into launch scope: learning from customer edits, team seats, mobile push, traffic attribution from placements, paid journalist database (vendor still to pick), changedetection listing checks, PostHog analytics and flags.
- Accepted recommendations: Gmail path A (Composio managed app) for pilot, B (own app, send only, replies to our domain) as branded path; Supabase Realtime for live updates; Novu for notifications; no open-tracking pixels; keep Inngest as the only durable engine; six destinations; table merges; new agents.
- Still open (no recommendation was made, so "approve everything" does not settle them): cold pitching at launch (legal); numeric plan limits and caps; retention after cancel; approvals default and approve-from-email; navigation and phone vs desktop first. Hark proposed defaults pending Sam: Starter 1 subject, Pro 3; 20 pitches per mailbox per day; 30 days minimum between any two PRmonster pitches to one journalist; 1 follow up after 5 business days; per outlet 3 pitches per day across all customers; keep former customer data 90 days after cancel; approvals per item with daily digest option, approve from email allowed via signed one-tap link that opens the app; phone first, bottom tabs.
- Live deploys and prod migrations still need Sam's go ahead per standing rule.
- Sam 04:38: "The app should feel native on every platform." Plan: adaptive shell, bottom tabs and sheets on phone, sidebar on desktop, platform type and gestures, installable PWA with web push (iOS home screen supports it); wrap with a proven shell (e.g. Capacitor) later if app store presence is wanted. Settles navigation question: adaptive, not phone-only.
- Sam 04:41: cold journalist pitching STAYS in launch scope; Sam will have a lawyer read before launch. Agent priority order: easy listings, then medium, then hard listings, then other routes (podcasts, programs, showcases), journalists last. Sam leaning ("maybe") journalist pitching = Pro only, not Starter; built as a plan_limits flag defaulting Pro-only, easy to change.

- 2026-11-28 11:25 EET (Sam): customer data kept 90 days after cancel, then purged. Not yet implemented (needs cancel webhook to set retention back to standard with purge_after = cancel + 90 days).

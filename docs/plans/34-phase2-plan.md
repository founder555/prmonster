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

## 9. Today = presence dashboard (Sam 1 Dec 14:35; lab prmonster-lab `/today`, version d9dcded4)
Today now answers one question: where the business stands now compared with its first scan. Drafts and questions are one compact block ("What needs you", the only button). Every pillar shows a real reading with its date, or says plainly that it is not tracked yet. Nothing is invented.

**Lab reading for Aloya CY (1 Dec 2026).** Score 22 at the first scan (25 Nov 15:00 EET) and 35 now (v6, 26 Nov). The 13 points came from its own site, LinkedIn and an answer; outside mentions were 0 then and 0 now. AI answers: 0 of 6 named Aloya CY (Gemini 3.8 Flash and Claude Opus 5.5 through StaRouter, 3 prompts, no web search; one answer took "Aloya" for a US credit union). Search: 90 sitemap pages (45 Greek), crawlable, no noindex; indexing not tracked. Earned links: 0. Entity: 3 of 6 (Organization schema with founder and sameAs, AI crawlers allowed, LinkedIn profile; missing llms.txt, Wikidata item, directory profiles). Listings and coverage: 0 directories, 0 articles, 1 listing approved, 9 places in the plan. Spend: 7 StaRouter calls, 0 Exa. Scripts: `lab/concepts/app1/live/presence_check.py`, data in `lab/concepts/app1/data/` (presence.json, scores.json, ai-check/).

| Pillar | What it shows | Source (proven tools, per 04) | Cadence | Cost per subject per month | Exists / missing |
|---|---|---|---|---|---|
| Headline | Score now vs first scan; outside mentions now vs then | `scores` (v1 = baseline) + the pillars below | On each rescore, plus the weekly snapshot | 0 | Scores exist. Missing: `presence_snapshots` (subject_id, taken_at, pillar, value jsonb) so "then vs now" does not depend on brief versions |
| AI answers (AEO/GEO) | Of N answers to the subject's target prompts, how many name it and cite its pages; confusions with other entities | Now: StaRouter (models without web search). UI-true: DataForSEO LLM Scraper for ChatGPT and Gemini ($0.0012 per answer). Perplexity later via OpenRouter `:online`. Elmo (MIT) as reference for the judge-model mention match | Weekly | StaRouter: 10 prompts x 2 models x 4.3 = 86 calls, about 2 credits (estimate). DataForSEO: 10 x 2 x 4.3 x $0.0012 = about $0.10 | Lab check only. Missing: per-subject target prompts, `ai_checks` rows, mention judge, Inngest cron |
| Search (SEO) | Findable pages (sitemap, robots, noindex, canonical); indexed pages, branded impressions and clicks when connected | Own fetch checks (lab script); Google Search Console API and Bing Webmaster Tools API (free, owner connects); DataForSEO SERP for "brand name" ($0.0006 per SERP) when GSC is not connected | Weekly | About $0.01 (4 SERPs); GSC/Bing free | Lab fetch check only. Missing: GSC/Bing OAuth connectors, branded SERP check |
| Earned links | Sites that link to or mention the subject, each verified live (200, no noindex, link rel, in main content) | DataForSEO Backlinks (new/lost, `first_seen`) + Open PageRank for the linking domain (free); own link checker (Playwright/trafilatura rules in 04 §3); mentions from GDELT + Google Alerts RSS (free) | Weekly backlink diff; each found link re-checked weekly for 90 days | About $0.12 (one call a week, about 100 rows) | `placements` table exists (empty for Aloya). Missing: backlink diff job, link checker, mention feeds |
| Entity | Name and facts the same everywhere: own schema (Organization, founder, sameAs), llms.txt (announced), robots for AI crawlers, Wikidata item, directory and profile pages naming the same name, URL and city | Own checks (JSON-LD parse, robots, llms.txt), Wikidata API `wbsearchentities` (free), sameAs targets fetched | Weekly | 0 | Lab check only. Missing: consistency diff across found profiles, suggested fixes as Review items |
| Listings and coverage | Directories live, articles live, approved and waiting, places in the plan | `outreach`, `submissions`, `placements` (verified), brief plan | On each event | 0 | Tables exist (Phase 1/2). Missing: listing live check feeding `placements` |
| What needs you | Drafts with gap counts, open questions | `approvals`, `outreach`, `customer_questions` | On load | 0 | Exists (section 3) |
| What the team did | Dated feed since the first scan, including each presence check | `subject_events` (customer-safe) | On each event | 0 | Table exists, empty for Aloya. Presence checks must write events |

**Total:** about $0.25 a month per subject in data (with DataForSEO) plus about 2 StaRouter credits. Without DataForSEO it is $0 plus the credits, and the AI pillar stays labelled "models without web search".

**Build (Phase 2c, after auto-drafts):** `src/lib/presence/*.ts` (one module per pillar, same rules as the lab script), Inngest cron `presence/weekly` per active subject plus a run at the first scan (that run is the baseline), `presence_snapshots` migration, Today reads the latest and the first snapshot. About 3 agent days without vendor accounts; plus 1 day per connector (DataForSEO, GSC).

### Decisions for Sam (Today = presence)
| # | Decision | Default |
|---|---|---|
| T1 | AI answers source | **StaRouter weekly now, labelled "without web search"; add DataForSEO LLM Scraper for ChatGPT and Gemini as people see them when you open a DataForSEO account (not opened; new vendor)** |
| T2 | Target prompts per subject | **10, written by the brief from its angles and place types; the owner edits them in Brief** |
| T3 | Backlinks | **DataForSEO Backlinks weekly once the account exists; until then the pillar says "first check pending" and only verifies links we placed** |
| T4 | Search Console and Bing | **Optional connect in You; without it, Search shows readable pages only** |
| T5 | Snapshot cadence | **Weekly, Monday 06:00 EET, plus one at the first scan as the baseline** |
| T6 | llms.txt and Wikidata | **Suggest as Review items with a ready draft; Wikidata only after one independent source exists (its notability rule); never edit on the owner's behalf without approval** |
| T7 | Headline number | **Keep the brief score (now vs first scan) beside "outside mentions"** |

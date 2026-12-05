# 37. Ladder features: Placement Proof, Rapid Reaction, AI-citation tracking

Built 2026-12-05 (EET) on branch `feat/ladder-features` (off `feat/app-build`). Sam, 5 Dec: "we are still building"; Pro is more of everything and faster. Plan copy already names these three; this is the code behind it. Not merged, not deployed, every flag off, migration 35 not applied.

Read first: `docs/VISION.md` (§2 #12 rapid reaction, #19/#20 AI citations and corrections, #24 Placement Proof).

## 1. Placement Proof (Starter and Pro)

What it does
- Watches every item that went out or was submitted: `outreach` rows in `sent`/`uncertain`, `submissions` in `submitted`/`submitted_unconfirmed` (today there are none, `SUBMISSIONS_LIVE=false`).
- Checks each on a schedule (`lib/proof.ts dueNow`): days 0, 1, 2, 3, 5, 7, 10, 14, 21, 30, 45, 60 (Starter, once a day, watch ends at day 60); Pro twice a day for the first 14 days, then the same offsets, to day 90 (`plan-caps.ts proof_checks_per_day`, `proof_watch_days`). Stateless: no schedule table.
- A check: the item's known pages first (submission confirmation page, the place URL), then Exa Search restricted to the place's own site for the customer's name (evidence only), each candidate read live (`agents/firm/evidence.ts liveRead`: Worker fetch, then the browser chain with the VPS browserless first; a forced render when the fetch shows nothing). At most 4 pages and 1 Exa call per item per check. The customer counts as found when the page links to their site (rel read from the HTML, e.g. nofollow) or names them as a whole phrase (also without a trailing legal or country suffix, "Aloya CY" -> "Aloya"). Their own pages never count.
- A find writes (no migration): one `placements` row (verification `supported`; label owned for listings, showcases, profiles and community posts, earned contributed for articles, podcasts, talks and applications, earned reported for journalist and editor emails and reactions, syndicated for releases), one customer-visible `subject_events` row (kind `result`, "Your listing on Crunchbase is live.", refs carry url, found_at, went_at, passage, match, rel, screenshot path), one `audit_log` line. Screenshot through browserless `/screenshot` into the private `uploads` bucket (`proof/<subject>/<placement>.jpg`).
- Shown on **Results** (`/app/results`, the Results tab now links): what is live (type and place, date found, date it went out, the passage, Open the live page, Screenshot, Proof card), what is still being checked with the next check date, and "Nothing is live yet" when nothing is (zero coverage stays visible). Today's feed shows the event line; Today's "Listings and coverage" count now counts `supported` placements (it looked for `verified`/`live`, which the enum does not have).
- Proof card: `/proof/<placement id>.<HMAC>` (public, noindex, light), only with `PROOF_SHARE_SECRET` set.

Cost per run: per item checked, 1 to 4 page reads (VPS browser or Worker fetch, no per-call cost) and at most one Exa fast search ($0.004 list price; $0.007 billed in the dry run) plus one screenshot when found. No LLM calls.

## 2. Rapid Reaction (Pro only)

What it does (`lib/rapid-reaction.ts`)
- Three times a day (08:00, 13:00, 18:00 Europe/Nicosia) for Pro subjects: Exa Search, category news, published in the last 36 hours, one query per topic from the brief's profile (topics, then segments; the customer's own region added from `profile.regions`), 5 results each, highlights on; the customer's own site and stories already used are skipped.
- One StaRouter call (alias balanced, mission block) is the desk editor: it picks only the stories the customer's own sourced facts and voice lines give them standing on (none is a fine answer; tragic or political stories and listicles skipped), with a reason, an angle and how long the story stays fresh. Picks without a reason and an angle are dropped.
- Each pick becomes one draft through the existing Writer: an `outreach` row (origin `pitch_desk`, `place.item_type = rapid_reaction`, `place.desk = rapid_reaction`, the story on `place.story`, `place.deadline`), the Pitch Desk event, then the Writer, Copy Desk and claim check as for every item. The story is a cited source for the Writer (`pitch-service.ts newsSources`, ref N1). The approval card is labelled "Rapid reaction · <outlet>" and **expires at the deadline** (`draftCard` passes `expiresAt`; the existing expiry timer and sweep close it). Review, edits and approve work unchanged. Nothing is sent.
- Caps: Pro 5 a week (`rapid_reactions_per_week`, counted under `rapid_reactions_per_week_pro` by `usage_consume`, no plan_limits row), 4 topics a run, at most 2 new drafts a run; Starter 0. Stopped subjects are skipped.

Cost per run per Pro subject: up to 4 Exa searches with highlights (about $0.007 to $0.012 each; $0.014 for 2 topics in the dry run) plus one StaRouter call; plus the Writer's usual calls per draft.

## 3. AI-citation tracking (Pro only)

What it does (`lib/ai-citations.ts`)
- Weekly (Monday 05:00 Europe/Nicosia) for Pro subjects: up to 8 questions (`ai_citation_queries`), the brand question ("What is X?" / "Who is X?") plus category questions a buyer would ask an AI assistant (one StaRouter call the first week, then the same set every week so the trend compares like with like).
- Engines (proven APIs only): **Exa Answer** (web-grounded AI answer with citations) and the **StaRouter model** answering from what it knows (the way assistants answer without browsing), asked for the sites it would point to. Optional `AI_CITATIONS_PAGES` for public AI answer pages whose terms allow automated reads; default none. Google AI Overviews, ChatGPT, Perplexity and Copilot are not checked by browser (their terms do not allow automated queries; no bots on human-only platforms).
- Per answer: named, own site cited, other sites cited. Brand answers echo the name, so there the customer counts as named only when the answer is about them (cites their site, gives the domain, or uses a word of what they do); an answer that uses the name for someone else is a **misread**. Up to 3 cited third-party pages per run are read live (VPS browser chain) to count earned citations that name the customer.
- Stored per question x engine in `ai_citation_checks` (migration 35). Results shows the trend ("named in N of M, cited in K", week on week), the latest questions and **What to fix**: a misread becomes "Correct how AI answers describe you"; a brand question with no mention becomes a profile fix; the sites engines cite instead of the customer become "Get listed or featured on X", and when X is a verified place in the Place Bank a **proposed match** is added to the plan (created_by `desk:ai_citations`), so the desks prepare it like any other item. One customer-visible feed line per run.

Cost per run per Pro subject: 8 Exa Answer calls ($0.005 each list, $0.005 billed in the dry run) = about $0.04, 8 to 9 StaRouter calls, up to 3 page reads.

## 4. Flags, caps, migration

| Flag | Default | What |
|---|---|---|
| `PROOF_ENABLED` | off | proof-check cron, `/app/results`, screenshot route, `/proof/:token` |
| `PROOF_SHARE_SECRET` | unset | secret: proof cards (sharing off when unset) |
| `RAPID_REACTION_ENABLED` | off | rapid-reaction cron (also needs `PITCH_DESK_ENABLED`) |
| `AI_CITATIONS_ENABLED` | off | ai-citations cron and the AI answers block on Results (needs migration 35) |
| `AI_CITATIONS_PAGES` | unset | operator allowlist of public answer pages, `name|https://.../?q={q}` |

All three also need the subject in `AUTODRAFT_SUBJECTS` and an active plan.

Caps in `src/lib/plan-caps.ts` (proposed defaults, Sam to confirm): Starter proof 1 check a day for 60 days, no rapid reaction, no AI checks; Pro proof 2 a day for 90 days, 5 reactions a week over 4 topics, 8 AI questions once a week.

Migration `supabase/migrations/20261205000035_ladder_features.sql` (NOT applied): Exa sub-pool `exa:ladder` ($25 proposed, under the shared `exa` cap) and table `ai_citation_checks` (owner read through `owns_subject`). Until it is applied every ladder Exa call is refused (`unknown_pool`), so turning a flag on before it spends nothing on Exa. Proof and Rapid Reaction need no other schema change.

## 5. Tests

`test/proof.test.ts`, `test/rapid-reaction.test.ts`, `test/ai-citations.test.ts` (in `npm test`). Schedule, detection, writes, dry runs writing nothing, plan gates, caps, the Writer source and card expiry, analysis and fixes, the Results page and nav, share tokens and the public card, the migration file. No network.

## 6. Dry runs on real data (2026-12-05, nothing written or sent)

`tools/ladder/dry-run.ts <fixture> <proof|react|cite>`: the subject's real rows (read only, fixture not committed), real providers through the sandbox gateway (run with `NODE_USE_ENV_PROXY=1`), an in-memory DB that refuses writes, `dryRun` everywhere. Subject: Aloya CY (Sam's own test workspace, Starter; the Pro runs were told Pro for the dry run only).
- Proof: watch list simulated (nothing has gone out): the approved TechIsland ecosystem map item and one drafted listing as if sent yesterday, plus a control page known to name Aloya (stauniverse.tech). 3 due, 3 checked, 9 pages read, 2 Exa calls: the two real places correctly not live (nothing was submitted), the control found by its link to aloya.cy with the passage; VPS screenshot 67 KB. Exa $0.014.
- Rapid Reaction: topics mobility and public transport (+ Cyprus), 6 fresh stories (Knews, Cyprus Mail, CBN, Afora, AlphaNews), the editor picked 2 (Cyprus Public Transport chief on making transit practical; the metaCCAZE shared mobility event in Limassol) with angles from Aloya's own facts. Exa $0.014 a run, 1 StaRouter call. A first run showed a cut-off pick (token limit): fixed (more tokens, picks without a reason and angle dropped).
- AI citations: 3 questions x 2 engines. Exa Answer named and cited Aloya on all 3; the model did not name Aloya on the two category questions and misread "What is Aloya CY?" as Alloya, a US credit union. Fixes: "Correct how AI answers describe you", then get listed on moovitapp.com, publictransport.com.cy, motionbuscard.org.cy. Exa $0.015 a run, 4 StaRouter calls.
- Total Exa spend for all dry runs about $0.10.

## 7. Open before go-live

1. Sam's yes on the caps above and on applying migration 35.
2. Placement Proof only has work once items go out (`SUBMISSIONS_LIVE` and the outreach sender are still off). Until then Results shows the zero state.
3. Rapid reactions are prepared for the reporter or editor of the story; who receives one is decided when sending exists (journalist rules, Pro only, lawyer read).
4. Results screenshot links open a private image route; the Out the door tab stays disabled.

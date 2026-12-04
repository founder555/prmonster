# PRmonster progress log

Newest first. One entry per meaningful change, with its commit hash (and Worker version when it went live). Rule from Sam (2026-11-28): every commit adds an entry here. Full context: [HANDOFF.md](HANDOFF.md).
Dates: hand-written entries are EET (UTC+02:00); entries generated from git use the commit date.

## 2026-12-04 (hand-written, EET)
- 13:4x `1c0b7f2` fix(verify) on `feat/phase2-exa-vps`: Place Bank freshness via Exa Decisions read open_state as a 3-way choice, so Exa's split between "open" and "rolling" (e.g. 0.21/0.77, closed 0.01) never cleared 0.85 and no re-check ever settled. Now gated on closed vs not closed (`readOpenState`), the likelier of open/rolling kept; a status change still goes to the judge. Found in the live Exa Decisions quality test (27 searches, $0.182, no DB writes, no deploy); tests pass.
- 05:4x `feat/phase2-exa-vps` = `feat/vps-runner` (`bdf5dc4`, live as Worker `cf2b9c76`) merged with `feat/exa-decisions` (`25369b8`, `80bd5a6`, `b18c9be`). Conflicts only in package.json (test script now runs runner, exa-decisions and decide tests) and this log (both entry sets kept). verify.ts, places.ts, place-desk.ts, env.ts and api.ts auto-merged: VPS renderer pick and Exa Decisions freshness re-check sit side by side. npm ci, tsc --noEmit and npm test (27 files) pass. Not merged to main, not deployed, no secret, flag or DB change. (this commit)
- 05:2x LIVE VPS browser (Sam 04:24 approval): `feat/vps-runner` `f754c8b` + `5de3887` (read function returns the page object as browserless sends it; wrangler vars RUNNER_ENABLED, RUNNER_URL, PROFILES_VPS_BROWSER, AUTODRAFT_SUBJECTS "*", keep_vars) deployed with `wrangler versions upload/deploy` from the branch (not main). Worker `cf2b9c76-bf30-4701-9b14-3d71bc783e25`; rollback `60e68e7c-9cf2-4225-8e6c-0c7cb4ce4b18` (`npx wrangler rollback 60e68e7c-9cf2-4225-8e6c-0c7cb4ce4b18 --name prmonster`; it also has the RUNNER_TOKEN secret version in between, flags off there). Box: setup run via Alibaba Cloud Assistant, security group adds 443 only. Verified through the Worker: `/api/ops/runner` health ok, browse-test `vps_browser` on aloya.cy HTTP 200 (9,780 chars, 8.3 s), metadata URL refused (`private_ip`); on the box 401 without auth, 404 on other paths, metadata and the Docker gateway refused by the egress wall. Inngest re-synced. SUBMISSIONS_LIVE false. (this commit)
- 05:xx VPS browser on `feat/vps-runner` (Sam 04:24 "wire it up to production straight away"; golden rule: proven tools). Alibaba ECS box runs browserless (official `ghcr.io/browserless/chromium:v2.64.4`, Docker Compose, restart policy, memory/CPU caps, queue 3+10, 60 s timeout) behind Caddy (HTTPS, Basic auth, bcrypt only on the box), ufw 22/443, fail2ban, unattended-upgrades, iptables DOCKER-USER SSRF wall (`vps/`). Worker: thin typed client `src/lib/runner.ts` (`VpsBrowser`: /function read with the same shape as `daytona.browse`, /content, /screenshot, URL guard, typed errors); new social Source `vps_browser` after Cloudflare, before Daytona (flag `PROFILES_VPS_BROWSER`); runtime `browse` tries it before Daytona; Place Verifier renderer VPS first, Cloudflare fallback (`pickRenderer`); ops `GET /api/ops/runner`, browse-test `via: vps_browser`. Flags `RUNNER_ENABLED`, `RUNNER_URL`, secret `RUNNER_TOKEN`. Submission Desk stays on Cloudflare (interactive fill). test/runner.test.ts (success, timeout, auth, busy, SSRF, fallback, chain order). (this commit)
- 04:xx `25369b8` Exa Decisions on `feat/exa-decisions` (Sam: "Straight up integrate, we will use it everywhere necessary"): typed `searchDecide` in `src/lib/exa.ts` (noul/choice/score, Exa limits checked before spend, BudgetGuard op key, refusal or spread answer = unsettled, threshold 0.85 via `EXA_DECISIONS_THRESHOLD`); fit sweep asks Decisions on each place's own site first and sends only unsettled, refused or errored places to StaRouter. Flag `EXA_DECISIONS` (on unless "off"). test/exa-decisions.test.ts. Not deployed, no secret or wrangler change.
- 04:xx `80bd5a6` Decisions call sites: match-plan checks new team places for an open way in (settled closed = `skipped`, reason quotes the page; unsettled = queued as before; `EXA_DECISIONS_MATCH_MAX` default 20); identity desk entity consistency on name scans (settled answer decides the identity stop, else the model's `ambiguous`); Place Verifier freshness re-check confirms a settled status without StaRouter, any status change goes to the judge; `src/agents/firm/decide.ts` presence (Today) and placement (Phase 3) hooks, not wired yet. test/decide.test.ts. Not deployed.

## 2026-12-01 (hand-written, EET)
- 15:xx Phase 2 BUILD on `feat/phase2-autodrafts` (Sam approved S1-S9 defaults 14:30; Today step dropped by Sam 14:35). Inngest `match-plan`, `desk-dispatch`, `desk-daily`, `approval-digest` (`src/inngest/desks.ts`, `src/lib/autodraft.ts`, `src/lib/approval-notify.ts`); Pitch Desk and Submission Desk now write approval cards (`requestItemApproval`), item-screen decisions close them; `brief.updated` after scan/rescore/recompose; rescore capped at 3 rewrites a UTC day for paying subjects; caps Starter 3/30, Pro 5/80; journalists Pro only; dedupe by match id. Migration 32 written and checked in BEGIN/ROLLBACK on a PGlite copy of 1-31 (not applied). New flags default off and are not in wrangler.jsonc. Drafting only. Build notes and go-live steps: `docs/plans/35-phase2-build.md`. Not deployed. (this commit)
- 14:4x Phase 2 PLAN + lab Today (Sam approved the plan task 14:08). `docs/plans/34-phase2-plan.md`: drafts reach Review on their own (`match-plan`, `desk-dispatch`, producers call `requestApproval`), dedupe and daily caps, cost per subject, Today data sources, Novu over Resend for approval email, brief refresh on answers/approvals, migration 32 (additive), tests, rollout with an Aloya-only allowlist, decisions S1-S9 with defaults. Found: `requestApproval` has no caller (0 approvals rows), `matches`/`subject_events`/`brief_changes` empty, Aloya subject has no owner/active scan (plan gate cannot see a plan). StaRouter: one 7-token call returned 200. Lab: `/today` on prmonster-lab `fe7bb562` (real Aloya state read from prod, GET only; builder `lab/concepts/app1/build_today.py`, snapshot `live/today_read.py`), Today tab now links in every app1 lab page. No src/, live deploy, migration, flag or secret change. (this commit)

## 2026-11-28 (hand-written, EET)
- 16:2x LIVE fix app Brief (Sam 16:02): (1) hero for scan b3e674b2 (Aloya CY) showed aloya.cy's cookie banner: one-off data fix, uploaded the lab's banner-free capture (Reject pressed) as `heroes/b3e674b2.../site-nocookie-20261128.jpg` and pointed latest brief (v6, id c5aa0156) `content.firm.hero.url` at it (public /brief shows the same clean image; old content backed up in work/.ops/files). Capture code unchanged: future Microlink heroes can still catch banners. (2) version / What changed times now re-rendered in the viewer's local zone in the browser (Intl.DateTimeFormat, same "26 Nov, 21:21" shape; server owner-zone fmt kept as fallback) via `LOCAL_WHEN` in `src/routes/appui.ts`. Worker `53ac77aa`.
- 16:3x LIVE app screens for signed-in owners (Sam 15:45 "Wire it live with brief page in the app also"): `/app/brief/:id` (scan id; live /brief design + lab app shell, app header, no step bar, no subscribe block, "What changed" card + version history from `briefs`), `/app/brief` (302 to newest brief), `/app/review` (lab /review: Desk list, Margin view with sources, underline approve, Approved folder) reading the owner's Pitch Desk drafts (`outreach` origin pitch_desk, awaiting_approval/approved). Approve = existing `POST /api/pitches/:id/approve` (filled gaps first go through `/edit`); marks approved only, nothing sends (`SUBMISSIONS_LIVE` false). Owner only: signed out -> /account, other owners' briefs 404, drafts filtered by owned scans. Built by `tools/build-app1.py` -> `src/pages/app1.gen.ts`; view model `src/lib/review-view.ts`; routes `src/routes/appui.ts`; test/appui.test.ts. Data: 4 real Pitch Desk v5 Aloya drafts inserted as outreach rows (`tools/app1-seed-aloya.py`; journalist draft refused by plan gate PM007). No migration, flag or secret change. Worker `95401a96`, rollback `72f38354`. (`c282516` + this commit)
- 15:5x lab: final Review screen `/review` (lab only, prmonster-lab `ab16f907`): Desk list (Ready / Needs your words with gap counts; phone list first, tap opens, back returns) + Margin item view (each line shows its source quote on the side, used words underlined) + Deck approve (lines underline in turn, a document icon falls into the Approved folder, count updates as it lands, folder opens the approved list; reduced motion fades). Review tab in every lab route now points to `/review`; `/review-1..3` otherwise unchanged. Source in `lab/concepts/app1/`, APP1 block in `lab/worker.js` (scan ids and a third-party host name scrubbed). No src/, live deploy, flag, migration or secret change. (this commit)
- 14:4x fix(brief): signed-in owner brief failed ("We could not reach PRmonster.") because migration 26 added `subjects.active_scan_id`, making the `scans`→`subjects` embed in `src/routes/brief10.ts` ambiguous (PostgREST PGRST201, reproduced with service role). Now `subjects!scans_subject_id_fkey(...)`; it was the only bare scans/subjects embed in src/. New guard test/embeds.test.ts (in npm test). Sam approved 14:31. No flag, secret or migration change. (this commit)
- 14:2x docs: plans (`docs/plans/`: research 00-16, plans 17-33 incl. `33-app-blueprint.md`, scrubbed `INFRA-LOG.md`) and lab source (`lab/`: prmonster-lab Worker, concept builders, CRAFT.md, brand subset) added with READMEs; ids, third-party people and non-founder emails scrubbed (Sam approved 14:11). No src/, deploy or flag change. (this commit)
- 13:5x docs: HANDOFF.md + this progress log; README points to the handoff (`316a29a`).
- 13:43 Rule (Sam): never fake dark mode by inverting colours or the logo; light only until dark mode is designed. App concepts A/B/C called lazy and basic; they are rejected and must be redone at the craft level of the scan flow. Auto dark/invert removed from the concept builder (lab not redeployed).
- 11:42 GO-LIVE, drafting-only (Sam "Yes" 11:26): foundation + Pitch Desk + Submission Desk merged to main (`447416e`, `90e22a0`, `fd17da8`, `9384fb6`, `7845f39`); migrations 31 (pitch desk, was 25) and 30 applied; flags `APP_APPROVALS_ENABLED`, `PITCH_DESK_ENABLED`, `SUBMISSION_DESK_ENABLED` true, `SUBMISSIONS_LIVE` false; newline-in-input could submit a form, fixed. Worker `158e6112`, rollback `13a4c89d`. Row counts unchanged.
- 11:40 90-day retention after cancel (Sam "90 days yes" 11:25, decision D10): `customer.subscription.deleted` releases kept data to standard with purge in 90 days; resubscribe restores (`9384fb6`, test/retention.test.ts).
- 11:23 Foundation migrations 26-29 applied to production (Sam "Yes" 11:21): dry run 47/47, counts unchanged, 45 claimed scans now kept from the 30-day purge. No deploy.
- 11:01 Sam "Approved" the Pitch Desk v5 approach. v6 sense rules built (`ecc4ed4`); reruns blocked by StaRouter "Workspace credit limit reached".
- 09:22 App concepts A/B/C (lab) judged "Nothing impressive" by Sam.
- 03:5x Foundation Phase 1 finished on branch (`28fee6a`, `567bab7`, `73600c4`); Pitch Desk no-repeat v5 (`f19a8c3`, `7aa0767`): repeats 6 to 0, 3 of 10 drafts read well.

## Generated from git (newest first)

### 2026-11-28
- `7845f39` Go-live flags: APP_APPROVALS_ENABLED, PITCH_DESK_ENABLED, SUBMISSION_DESK_ENABLED true; SUBMISSIONS_LIVE false. Submission Desk: a newline typed into a one-line input becomes a space (Enter would submit the form implicitly); test
- `9384fb6` Go-live 2026-11-28: migrations reconciled (pitch desk 25 -> 31 without voice_lines, submission desk 30 without mandates; scan FKs set null, subject-owner read, outbound_items refreshed); 90-day retention after cancel (customer.subscription.deleted releases...
- `447416e` Merge branch 'feat/submission-desk' into release/go-live-1128
- `90e22a0` Merge branch 'feat/pitch-desk' into release/go-live-1128
- `fd17da8` Merge branch 'feat/app-foundation' into release/go-live-1128
- `ecc4ed4` Pitch Desk v6 sense rules: first person in emails and maker comments (no full self-name, no third person; full-name sign-off becomes the first name), asks may not imply data/features/events the sources lack, off_job verdict in the claim check (each line...
- `7aa0767` Pitch Desk no-repeat rewrite: angle plan wired into the writer (one planner call per customer or per draft; one angle per place, lead and angle varied across drafts, each fact once, distinct part jobs; subject lines preview the lead and the body tells it),...
- `73600c4` Foundation: stop_subject revocation sorts after its grant (clock_timestamp; consent_active read the newest row and tied inside one transaction); tools/foundation/dryrun-branches.sh (26-29 with branch migrations 25 and 30 before/after, rollback);...
- `567bab7` Foundation: Inngest stop switch (subject-stop voids pending cards, runs stop_subject when the producer did not), approval-expiry (sleepUntil, cancelOn stop + decision) and hourly sweep; /api/app owner-only approvals queue, decide, stop, resume behind...
- `28fee6a` WIP: Phase 1 foundation (migrations 26-29, routes/plan/consent/approvals/subject libs, inngest client events)

### 2026-11-27
- `f19a8c3` WIP Pitch Desk anti-repetition: pitch-plan.ts (atomic facts from the pack, fastest-levenshtein + Dice repeat check, planner prompt/schema, checkPlan, part jobs, gap placeholders). Not wired into the writer yet; no tests yet
- `5cdb4ad` Pitch Desk: editor's read. Template-phrase linter (soft for the writer, refuses a Copy Desk rewrite or claim fix that adds one), opening/subject variety across a customer's drafts (others passed to writer + Copy Desk, editorRead warnings), Copy Desk sees...
- `021b3ab` Pitch Desk claim check: keep tense and hedges from the source (plan/roadmap/aspiration stays hedged, 'starts with' lists are not proof each item is live); no event verbs (launched, announced, raised, won...) without a source stating the event; mocked tests
- `f3f4ced` Pitch Desk: writer writes like the other side (per-type craft, voice lines for tone, good vs robotic examples in copy-style.ts); Copy Desk agent rewrites every draft for engagement, hard checks re-run on the rewrite (failing parts keep the writer's...
- `41e7e33` Pitch Desk: cite exact passages only (our one-line evidence summary is never citable); gendered pronouns and self-statements in connective lines refused; style notes sent back once, then accepted with warnings
- `fe865d5` Billing on in test mode (Sam 03:30): BILLING_ENABLED true; shared Hire your PR firm sheet subscribes through Stripe Checkout (Starter $25/mo, Pro $100/mo; signed out: one-tap email link first, checkout resumes on /account via pm_buy_sheet; 409 links Manage...
- `0732a15` Submission Desk (dry run by default): read submit forms with the browser's own form semantics (labels, autocomplete, aria, required) via page.evaluate on @cloudflare/puppeteer; map fields to subject data (rules, then one StaRouter call), questions for...
- `4caa669` Pitch Desk: firm drafts pitches and submissions for customer approval (lab only, not deployed)
- `061571e` Billing: sign-in email field on the brief uses the existing input style (no flex-basis gap)
- `66d2606` Stripe billing (Sam 02:58): Checkout (subscription, hosted) + Customer Portal on the official stripe SDK (fetch client, SubtleCrypto webhook verify); prices by lookup_key (prmonster_starter_monthly $25, prmonster_pro_monthly $100) via POST...
- `1c42633` Main address: / is the approved homepage handing off to /scan/:id (first-3-minutes flow), firm briefs at /brief/:id; /v3, /v3/scan/:id, /v3/brief/:id 301 to the new paths; legacy scan page retired; internal links, pushState, callback and notify claim...

### 2026-11-26
- `6c37a91` Brief questions: Why we ask back to a tooltip (Sam 01:52)
- `b3d7096` UI polish: rescore line nowrap, hide progress after answers, places tooltip tap, one CTA on scan screen
- `dc33811` Brief questions with context and typed inputs (why, example, check, answer_type: number+unit/url/file/yes_no/choice; vague and stacked questions refused), file answers through the upload pipeline (self_supplied, Story only), real rescore progress (GET...
- `e47b13f` Custom domain prmonster.stauniverse.tech (keep workers.dev)
- `b5b6509` Place Bank: audience tags for seeded/mission places (audience.ts; seed + missions write segments/topics; backfill tool), matchBank shown vs locked (only counted places shown; unverified fits count in the locked pool, never...
- `13e36e4` Place seed/missions: URL-encode place keys and domains in PostgREST in.() filters (a key with & or # failed the first production seed)
- `68b2167` Place Verifier: dead only on HTTP evidence (bot walls and crawler stubs go to review), closed before no_route; from the 10-verdict hand check
- `eae8de0` Turn on PLACE_VERIFY_ENABLED and HARVEST_MIX_ENABLED
- `e808714` Place Bank items 5+6: Place Verifier (fetch/Exa/browser read, one StaRouter call per 6 places, quote rule, statuses) and category mix (seed lists from GitHub, Exa missions, weighted fair-share match) behind PLACE_VERIFY_ENABLED / HARVEST_MIX_ENABLED;...
- `df304e3` Profiles: 'Linked from your site' identity basis (own_site_link) behind PROFILES_OWN_SITE_LINK_ENABLED (default off)
- `bc12fb9` Agent steps with many calls: max_completion_tokens 8000 (a fact-checker step was cut off at 3000 mid-arguments and failed the task on every retry), AgentKit's OpenAI parser patched with patch-package so a cut-off or malformed call becomes an error the...
- `540346d` Social finder: Instagram and Facebook login pages count as walls whatever their length
- `5c1d353` Social finder: report a short sample of what each rejected page showed; ignore the fbml namespace link
- `ba40102` Social finder: own-site platform links also read from the page source (site builders keep them in JSON); video channels pass the name filter too
- `55748d9` Social finder: name filter needs every significant word of the name; notes say how the own-site link read went
- `090fd98` Social finder: own-site links read directly (htmlparser2), YouTube consent page answered with SOCS=CAI (reject all) and treated as a wall, candidates whose handle and title carry a different name are rejected before any read
- `b34187c` Social finder: one Cloudflare browser per run reused across pages (the account allows one new browser every 20 s; 429 waits once), Daytona probe for reachability tests
- `307a616` Profiles desk: find_social finds and verifies Facebook, Instagram, TikTok, YouTube, X, Crunchbase and Product Hunt (Exa own-site links + platform search + Contents, keyless oEmbed, YouTube channel page and RSS, Cloudflare Browser Rendering binding via...
- `ff46ae3` Agents finish cleanly: parallel tool calls back on (AgentKit's OpenAI adapter sent parallel_tool_calls:false, so one-tool-per-step routes spent the whole budget), router hands a closing step restricted to finish (tool_choice) at the step limit or after a...
- `cd1a6f6` File evidence stays self-supplied: an 'affiliated' verdict no longer relabels the customer's file as a partner page, and the score treats file:// sources and identity_basis self_supplied as the customer's own claim (portfolio d7d75fdd had 3 Proof points...
- `ea5b8d8` Brief tabs fit one line on phones (16px/16px gap at <=440 px, 14px at <=360 px); 'Evidence' was clipped at 390 px
- `1008ccc` Homepage drop zone: shorter formats line so it stays one line and clear of the icons at 320 px
- `a9176dc` Identity stop: 'None of these', Skip or no answer moves the scan back to running (it stayed awaiting_information while the team worked, so a reload showed the stop again and a second answer was accepted; seen on d8c3e157)
- `3028bbe` Homepage drop zone uploads the file: POST /api/scans multipart (file + optional name or link) and opens /v3/scan/:id, which shows the 'What should we promote?' stop; accepts the formats the server reads, up to 25 MB (it used to say 'File scans open soon'...
- `2808ff6` File scans: a typed link or name always wins over the file's options; on a file scan the identity stop only offers results that name the subject from the file (none left: no stop, 'nothing public names X yet')
- `138b61f` Document Desk: a subject must be written in the file; a vision description of a photo is never a name to search (a photo-only scan once searched 'A black-and-white photograph of a young man')
- `c57265c` File scans: parser MIME from the sniffed type; photo-only scans run a flagged reverse image search (Google Cloud Vision web detection, SerpApi Lens exact matches or TinEye; never face matching) whose pages go to 'Which one is you?'; a file that names...
- `183619a` File scans (backend, first cut): POST /api/scans takes multipart (file up to 25 MB, optional name or link); file-type sniffing refuses programs and scripts; private 'uploads' bucket; parsers: Workers AI toMarkdown (AI binding), MarkItDown + striprtf +...
- `f86b0c6` Scan location: the IP country (cf-ipcountry) is kept apart as ip_country and never sets dates; country + timezone come from an explicit country in the request or from explicit location statements on confirmed pages (locate.ts: 'Location:', 'based in',...

### 2026-11-25
- `9012391` Names never break at a hyphen: hyphenated words in a nowrap span on the identity and photo cards, brief header, headline, type card and Confirm doc header; fitNames() steps the size down (three 8% steps) instead of overflowing at 320 px, and only a name...
- `107755d` Questions: real date and time zone for every agent (scan country via countries-and-timezones), full date block for the Interviewer, chrono-node date check refuses questions that call a past period upcoming, a future one past, or a backwards range...
- `34b89c4` brief: mobile score bars end at one edge (live in 10bf28d5)
- `854a367` Hero upload records the image size (image-size) so a small uploaded portrait shows at its own size
- `97ed7e6` Brief v10 at 320 px: score number above the four bars and the score block spans the column, so the values keep the gutter
- `5c359e9` Photo stop: small portraits (200-480 px) pass to the vision check and show at their own size on the brief; one-option copy ('Is this you?'); photo cards drop a credit that only repeats the name; larger photo thumbnails
- `5875ab3` Identity stop UI: multi-select bordered cards with red stroke ticks, one Continue, None of these, upload; step bar centred and one line at 320 px on the scan screens; clustering also merges a page naming the other's organisation and the same product...
- `27556ed` Identity stop: cluster the same person across name variants and sites (fastest-levenshtein names, Wikidata ids, shared photo, links, org/place/role/birth year), multi-select answers ({picks:[..]}, old {pick} still works), aliases on the subject and used by...
- `c35b4c6` Picture desk: Exa operation keys carry the run (task id), so an ops re-run does not hit budget_denied:duplicate_operation_key
- `f84428c` Brief hero credit: no repeated source name (no repeated credit)
- `55f8aed` Hero rule: the subject type decides the business path (a band classed as an organisation is a musician, ranked by the picture desk score); TheSportsDB note says when the source was unavailable
- `826b99f` Classify: 1200-token budget and one retry on the json route when the answer is malformed (a footballer scan failed at classify on invalid JSON)
- `6a56177` Picture desk: a Wikidata entry whose English Wikipedia article is the page the customer confirmed at the identity stop counts as confirmed
- `d6066fe` Picture desk: vision images go inline as data URLs (the gateway cannot fetch Wikimedia and many CDNs), 1600-token verdicts, full candidate ids in check reports, own-site images counted. AgentKit: read summary, turns and token counts from the NetworkRun's...
- `19bd154` Picture desk: AgentKit agent (find_images, check_images, drop_image) finds an image that belongs to the subject. Sources by type: own site (Microlink with 429 backoff + Exa image links incl. about/gallery pages), Wikidata P18 + Commons licence/credit,...
- `24e2f8f` Brief v10 hero frame always spans its column (type card no longer shrinks to its text on narrow screens)
- `970c9bc` Brief v10 type card: long names step down a size and clamp at three lines; domain never squeezed; room under the red dot
- `1d6ff52` Hero: migration 16 allows kind site_image; rank own-site images by what fills the 40:21 frame, the page's lead image (Microlink) first; re-derive replaces the old site_image
- `d4f5bd9` Hero: never a favicon, logo or site-builder default. heroimg.ts judges real sizes (Microlink metadata, else image-size on the header): refuse short side <400, small squares, icon/logo names, builder defaults. People: pick > upload > confirmed match >...
- `123400d` Turn on the agent firm as the default engine for new scans (FIRM_DEFAULT=true in wrangler vars)
- `2b39e67` LLM caps: count every StaRouter call and its tokens per scan and per day (migration 15: llm_gate, llm_usage_scan/day, llm_caps, ('provider','llm') kill switch). Agents gate each AgentKit inference in a memoized step (cap 300/scan, 3,000/day), wind down at...
- `d2a5746` Brief v10: keep the space before the fix dimension; refresh the summary when a rescore lands
- `332dbaf` Rescore: never move a finished scan's state (scans_state_guard PM001 made firm-rescore fail at load); report progress as scan events. Brief v10 shows 'rescoring' while answers are newer than the brief
- `d4de92d` Brief v10 live: /v3/brief/:id renders firm briefs (schema v3) at runtime from GET /api/v3/scans/:id/brief (team, fixes, stories, evidence source clusters, Place Bank pool, hero, open questions); questions post to /answers and poll for the rescore; plans...
- `065cf05` Score: profile follower figures count for numbers and profiles only, not work, angles or timing
- `5574457` Profiles desk: follower counts dated by page capture date; 10 turns, batch platform families, finish with per-platform summary
- `3fffb83` Profiles desk: Microlink timeout 45s with logged errors, Exa og/image fallback for own-site hero, hero_only ops mode
- `f36de1e` Profiles desk: public platforms via Exa categories/domain filters and official APIs (Wikidata, Wikipedia, GitHub, iTunes); identity match required for any platform evidence; hero candidates (own-site screenshot via Microlink, stored in Supabase),...
- `3b73c48` Copy Desk: journalist-trained copy chief after the Brief Editor (style guide from plain-language, inverted-pyramid and headline guidance; checks via retext-simplify, text-readability, write-good; fact guard; pass loop; own task, steps and board messages)
- `1dc100b` Harvest: fix Place Bank writes (service_role had no INSERT on destinations), map enrichments by id, bulk upsert on (domain,category), self-healing ingest of finished websets, segment-fit criterion, real Exa costDollars
- `a5d545d` Firm brief: dedupe places per site, drop closed deadlines and past-edition pages, strip agent notes from copy
- `b17d6fd` Harvest: Websets spend through budget guard (exa:harvest $100), actual cost logged
- `288ba4d` Firm: core bench always runs in round 1; editor timeout fix + recompose op; critic rates every place
- `3f18222` Agent firm on Inngest AgentKit (replaces hand-written loop); Place Bank harvest via Exa Websets; ops keys
- `d336721` Agent firm v1: reasoning agents with tools and shared board, Chief of Staff rounds, fact-checker and fit critic, interviewer, evidence score, brief editor, rescore on answers, Place Bank harvester
- `22a7710` Agent firm: schema (tasks, board, steps, customer questions, scores, growing registry) and Daytona agent computer client
- `6b86789` Confirm: brief header tick as red stroke, no disc; align step ticks
- `0340999` Confirm screen: Seal breaks (real brief opens row by row); step bar without filled discs
- `69bc21e` v3 sign-in: Sealed brief gate (real own-words line open, mentions/openings/readiness sealed)
- `61d7f58` v3 scan: Pages scene (real pages read, lines marked, counters), min 7s; mobile grid overflow fix

### 2026-11-24
- `9eaa57a` /v3 scan screen in the Lovable build's style: step bar, radar intro, found-places headline, bordered cards with skeletons, inline cream sign-up card
- `c8e05d6` /v3: revert homepage to the approved homepage (Sam); scan hands off to /v3/scan
- `eac6d95` docs: /v3 verification and gaps
- `4630856` /v3: strip evidence ids from strategy text, one source link per site, done CTA above the feed, borderless plan rows, nothing-found and sheet fixes; build notes (docs/29)
- `22087da` /v3 first-3-minutes flow: homepage, which-one-is-you, live firm feed from real pipeline rows with inline magic-link sheet, press brief, upgrade sheet to waitlist (GET /api/v3/scans/:id); live routes untouched
- `698c75d` docs: v5 scan results build notes
- `c73a3e4` Report v5 polish: header aligned to frame, versioned asset URLs, destination kind labels without unknown/duplicates, 320px fit, desk track on narrow stages, honest ~30 s ETA
- `a0dcff1` Scan results v5 'The Debrief': verdict frame continuing the control room (readiness estimate ring from counted evidence, desk track, filed-in clock), sticky two-column chapter spreads, sealed envelopes for locked items, 'Your firm needs you' answers that...
- `d15043d` Scan theatre in one frame (control room: desks pane + stage with mission clock, objects, counters, seen-on; identity pick inside the pane), no page scroll at 1440/1280/1024/390; mascot removed from UI (favicon only), new glass chart object for Benchmark
- `b50280a` Which one is you: show tappable identity matches (name, one line, source), None of these -> any page about you, skip; picked platform pages anchor the name and steer coverage
- `f0fffa9` docs: v3 scan report build notes
- `a8bb977` Report: evidence pack collapsed behind one button, tolerant timestamp parsing for report date and desk log
- `c18c43d` Scan reveal as a press report: cover verdict + ledger, five chapters (who, what exists, where you could appear, your story with the pitch as a letter, hire), inline save card, blurred locked stacks
- `e779962` Report shell: slim sticky header (logo, subject, one Hire button) and press-report styles replace the workspace tab rail / right rail
- `06acce5` docs: experience v2 build notes
- `b4ea4a4` Theatre copy: coverage line no longer implies every checked page mentions you; compact mobile save sheet
- `e98ca11` Paywall: invite email field above the plans for signed-out visitors
- `b5d4bc0` Pitch agent: larger token budget (StaRouter returned empty content at 900)
- `5a01492` Brief as an application workspace: app bar, tab rail (Overview, Mentions, Opportunities, Angles & Pitches, Credibility, Route), panels, tables, sticky Hire panel; Inter type system 400-700 across all private pages
- `1a6f53e` Fix service_role grants: claim_scan, scans_for_user, upgrade_intents (claim and account listing were failing)
- `62844f2` Gate polish: hero still life, one unlock CTA in mention map, lock captions on gaps, plan tags on superpowers
- `26193fd` Theatre: live counters inside the stage card, mobile order headline > stage > desks
- `c286b61` Design polish from screenshot review: destination layout, evidence heads, pack numbering, mobile sheet/nav, alpha objects
- `c4bbdbf` Experience v2: shared design system (ui.css/ui.js), scan theatre, server-side locking, gated brief, pitch drafting, waitlist, restyled account/callback
- `528babf` docs: experience v2, autonomous PR firm narrative and gated flow
- `aabcefb` Homepage: port approved Concept C page into the Worker, wire real scan, embedded webp assets
- `81ea16c` Direction pick + free evidence pack; experience plan doc; remove temp debug route
- `11d3440` Brief v2: direction, destination matching from registry, next move, PR route, continuation; strategy step in pipeline
- `d4401cc` Branded sign-in email via Resend (admin magic link); pricing 5/00
- `084fcc9` Destination registry (57 seed routes) + opportunities table; scan-to-paid plan

### 2026-11-23
- `3e7109b` Owned vs earned labels; passwordless sign-in, session cookies, scan claim, account page
- `dfcbb01` Editor step: short claims backed by exact short quotes
- `0b33b9d` S1 foundation: Supabase schema+RLS+ledger+purge, role/desk framework, Inngest free-scan pipeline, StaRouter/Exa clients, scan API
- `c27d787` P0: first live deploy to Cloudflare Workers (prmonster.samueladu1970.workers.dev)
- `ee14a7e` P0: Cloudflare Workers skeleton (Hono + static assets), plan docs

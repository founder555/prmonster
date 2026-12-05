# 38. The plan to launch (and the first months after)

Written 2026-12-05 03:30 EET for Sam. Sam: "a clear plan from now until the end, not build everything randomly."
This is the one plan. Work happens in this order. Anything not on it waits until it is added here first.

Read with: `docs/VISION.md` (what PRmonster is), `docs/HANDOFF.md` (launch gate, rules, flags), `docs/plans/34`, `35`, `37`, and `docs/plans/39-app-complete.md` (Phase A, App complete).

**Update 2026-12-05 (Sam, 03:21 EET: "Let's build all app features and screens first").** A new **Phase A, App complete** (`docs/plans/39-app-complete.md`) runs after Phase 0 and before Phase 1: every screen a customer needs from sign-up to month 3 (Today redesign, Review, Out the door, Needs you with the manual-step kit, Places, Settings, Onboarding with the consent step, Brief, Firm at work, emails into the app, PWA and QA). Phase 0's dated items still happen on their dates alongside it.

How to read it
- Each phase has a goal, tasks, done criteria, what needs Sam, and rough effort.
- **[BLOCKS LAUNCH]** means public launch cannot happen until it is done. **[AFTER LAUNCH]** means it can wait.
- "Sam: yes" means his explicit yes in chat (HANDOFF rule 4). "Sam: money" means it costs money. "Sam: lawyer" means a lawyer's read.
- Effort is in agent build days (one focused build session of a few hours), plus Sam's own time where he has to act.
- Rule for every phase: lab or branch first, tests pass, deploy only on Sam's yes, PROGRESS line on every commit, push to GitHub.

---

## 0. Where we are now (2026-12-05 03:10 EET)

**Live in production** (Worker `a5b8eccb-bea2-46ee-a94d-751575b79a67`, code `feat/app-build` `6d43e29`, deployed from the branch, not main; rollback `5460223b`)
- Homepage, Press Scan (agent firm on Inngest AgentKit), sealed brief sign-in, Confirm, Brief v10 with questions and rescore.
- Stripe billing in **test mode** (Starter $25, Pro $100), Customer Portal, 90-day retention after cancel.
- App: Today, Review, Brief, workspaces (Free/Starter 1, Pro 5).
- Autodrafts for every paying subject (`AUTODRAFT_SUBJECTS="*"`): match-plan, desk-dispatch (06:00, Pro also 14:00 Nicosia), the Writer, Copy Desk, claim check, items named by type.
- Approval digest email through Novu (Front Page design), Resend fallback.
- Place Bank (verifier, harvest, missions, seed crons), VPS browser on the Alibaba box, Exa as evidence only.

**Built but OFF** (code is live, flag off or migration not applied)
| Piece | Held by | Also needs |
|---|---|---|
| Submission Desk pressing submit | `SUBMISSIONS_LIVE=false` | Sam's yes, policies for sign-in walls and tier pickers |
| Send desk (real emails, follow-ups, "Send on my behalf") | `EMAIL_SEND_LIVE=false` and `SUBMISSIONS_LIVE=false` | Resend webhook secret, consent record from onboarding, caps sign-off |
| Needs you (asks + emails) | `NEEDS_YOU_ENABLED=false` | migration 34 |
| Placement Proof, Results, proof cards | `PROOF_ENABLED` unset, `PROOF_SHARE_SECRET` unset | something must actually go out first |
| Rapid Reaction (Pro) | `RAPID_REACTION_ENABLED` unset | migration 35 (Exa pool) |
| AI-citation tracking (Pro) | `AI_CITATIONS_ENABLED` unset | migration 35 |
| Ready-email dedupe | branch `fix/ready-email-dedupe` | Sam's yes on four copy lines, rebase |

**Not built yet** (named in VISION, not in code as a working desk)
- Producers for showcases, awards, grants and programs beyond the generic application draft; podcast depth (CFP radar, `podcast:person` credits); data stories; Expert Wire; owned newsroom; entity hygiene (Wikidata readiness, schema `sameAs`, Knowledge Panel claims); AI-answer correction requests; unlinked-citation reclaims; "As quoted in" pages.
- Inbound reply handling on our own domain; onboarding chat with the consent step; ops page; per-customer cost caps; monitoring and alerts.
- Legal and business: Privacy and Terms pages (footer links point to `#top`), refund policy, support email, company name and number on site and invoices, Stripe live mode, Turnstile and `PUBLIC_LAUNCH`, homepage still `noindex`.

**Money and dates that cannot slip**
- Supabase access token "hark-prmonster-dec4" expires **11 Dec 2026**. Migrations 34 and 35 need it (or a new one).
- Alibaba VPS trial ends about **12 Dec 2026**, then about $33 a month.
- Novu trial ends **18 Dec 2026**. No card on file, and none will be added.
- StaRouter credit (Lovable workspace) has run out once before; every desk depends on it.

---

## Phase 0. Keep the lights on and make the docs true [BLOCKS LAUNCH]

**Goal.** No surprise bills, no expired keys, one source of truth.

Tasks
1. **Alibaba VPS (decide by 11 Dec).** The VPS browser is used by Placement Proof screenshots, live reads in the verifier and evidence, and profiles. Options:
   - a. Keep it (about $33 a month).
   - b. Release it and move browserless to a cheaper box (a small VPS at a few euros a month; price to be checked before deciding).
   - c. Release it and fall back to Cloudflare Browser Rendering (free plan is about 10 browser minutes a day, too little once Proof runs).
   - Recommendation: **b**, because money is tight and the box only runs one Docker container (`vps/README.md`). Until a paying customer covers it.
2. **Novu (decide by 17 Dec).** Check in the Novu dashboard what the account becomes after the trial (free tier or stopped). If it drops to free, check the workflows we use (`approval-needed`, `needs-you`) still run. If it stops, set `NOVU_ENABLED=false`; the Resend fallback already sends the same Front Page emails. Never add a card.
3. **Supabase token.** Apply migrations 34 and 35 in Phase 1 before 11 Dec, or mint a new token.
4. **StaRouter credit.** Sam checks the Lovable workspace limit and sets a monthly ceiling he is comfortable with.
5. **Docs.** Fix stale HANDOFF sections: §5 (migration 32 row says "not applied" though autodrafts run live; confirm against the database and correct), §9, §11 to §13 (replace with a pointer to this plan). Merge `feat/app-build` into `main` so main is what is live. Delete merged branches.

Done when: a decision is written for the VPS and Novu, both carried out; the Supabase token is valid or the migrations are in; HANDOFF matches production; main = live code.
Needs Sam: VPS choice (money); Novu check in dashboard (5 minutes); StaRouter limit; yes to merge into main.
Effort: 1 agent day, 30 minutes of Sam's time.

---

## Phase A. App complete [BLOCKS LAUNCH]

The full plan is `docs/plans/39-app-complete.md`: screen inventory and gap audit, the manual-step recommendation (guided checklist now, OAuth where a platform offers it, live browser handoff not before launch), the Today pick (concept A, Morning briefing, `lab/today-concepts/`), and tasks A1 to A13 with done criteria, effort and what needs Sam.
Done when: every screen in plan 39 §1 is live, or built with its honest off state, or listed there as not in Phase A; Sam has said yes to Today, Settings and Onboarding as built; smoke test green; deployed with Sam's yes.
Effort: about 22 agent days, plus Sam's concept picks.

---

## Phase 1. Switch on what is built, safely, Aloya first [BLOCKS LAUNCH]

**Goal.** Every feature already in code runs in production for one workspace, then for all, with nothing reaching an outside person yet.

Tasks
1. **Per-workspace canary switch.** Today the ladder flags are global and `AUTODRAFT_SUBJECTS="*"`, so a flag on means every paying subject. Add one small allowlist per feature (`PROOF_SUBJECTS`, `RAPID_REACTION_SUBJECTS`, `AI_CITATIONS_SUBJECTS`, `NEEDS_YOU_SUBJECTS`, `SEND_SUBJECTS`, `SUBMIT_SUBJECTS`; empty = nobody, `*` = everyone), checked next to each flag. Tests for each.
2. **Caps sign-off.** One table for Sam to approve or change (defaults from `src/lib/plan-caps.ts` and plans 33, 34, 37):
   - Drafts: Starter 3 a day / 30 a month, Pro 5 / 80 (already approved, S1).
   - Emails sent: 3 a day Starter, 5 Pro; never the same address twice in 30 days from any workspace; one follow-up after 5 days; quiet hours 20:00 to 08:00 and weekends.
   - Per outlet across all customers: 3 a day.
   - Needs you: 1 bundled email a day Starter, 2 Pro; urgent up to 3.
   - Proof: Starter 1 check a day for 60 days; Pro 2 a day for 14 days then the schedule, to 90 days.
   - Rapid Reaction: Pro 5 a week, 4 topics, 2 drafts a run. AI citations: Pro 8 questions once a week.
   - Exa: `exa:ladder` $25 sub-pool under the shared $250 cap; confirm the $25 benchmark pool still applies.
3. **Migrations 34 and 35.** BEGIN/ROLLBACK dry run on prod, then apply each in its own transaction. Record in HANDOFF §5 and the infra log.
4. **Canary on Aloya CY** (Sam's own workspace, Starter): `NEEDS_YOU_ENABLED` and `PROOF_ENABLED` with the allowlist set to Aloya only. Needs-you emails go to Sam's address only. Proof shows the honest zero state until Phase 2 sends something.
5. **Pro canary.** Aloya is Starter. Use the test-mode Pro workspace (founder+apptest alias, or Aloya moved to Pro in test mode) for `RAPID_REACTION_ENABLED` and `AI_CITATIONS_ENABLED`. Watch three runs each: picks make sense, drafts land in Review with deadlines, AI answer checks show a trend and fixes, cost per run matches plan 37.
6. **Widen** to every paying subject after 3 clean days (still test mode, so only test customers).

Done when: migrations 34 and 35 applied; Aloya gets a real needs-you email and sees Results; a Pro workspace gets at least 2 rapid reaction drafts and one AI answers report; 3 days with no errors in Inngest and spend inside caps; caps table signed off and written into `plan-caps.ts` and `plan_limits`.
Needs Sam: yes on caps; yes on each migration; yes on each flag; check one needs-you email and the Results page (async, by email or screenshot).
Effort: 2 to 3 agent days, plus 3 calendar days of watching.

---

## Phase 2. Submission Desk live: the first real wins [BLOCKS LAUNCH]

**Goal.** "Time to first live listing" becomes a real number. The firm submits easy listings for real, and Placement Proof proves them. Wins first (Sam, 27 Nov).

Tasks
1. **Submission Desk policies** (HANDOFF §11.11), as code plus tests:
   - Sign-in walls, account creation, payment, CAPTCHA: always the customer's own step, sent as a needs-you ask with a link and clear steps (rule 32).
   - Tier pickers built from buttons: read them, pick the free tier, or hand off as an ask.
   - Refuse upvote, badge and "share to unlock" asks.
   - Category: closest option only when the page's own wording supports it, else ask.
2. **`SUBMISSIONS_LIVE` canary, Aloya only** (`SUBMIT_SUBJECTS`), easy verified listings only, after Sam approves each item in Review.
3. **Placement Proof on the real items.** Check schedule runs; Results shows live link, date, passage, screenshot.
4. **Failure recovery.** Uncertain submissions reconcile before any retry; stuck runs show on the ops view (Phase 6).
5. Widen to all paying subjects after 10 real submissions with no wrong or duplicate submit.

Done when: at least 10 real submissions for Aloya (and StaUniverse ventures if Sam wants: Vuneli, ILM Papers, StaUniverse), at least 3 proven live with link and screenshot in Results, zero duplicate or wrong-category submits, every blocked step arrived as a clear needs-you ask.
Needs Sam: explicit yes to `SUBMISSIONS_LIVE` for Aloya; approve the items in Review; do the customer-only steps (sign-ins) for his own workspaces.
Effort: 3 to 4 agent days, plus 1 to 2 weeks of real submissions.

---

## Phase 3. Email out the door, journalists excluded [BLOCKS LAUNCH]

**Goal.** Podcast guest requests, talk proposals, article proposals, newsletter features, emails to editors and rapid reactions to editors go out for real, with replies seen and follow-ups stopped by a reply.

Tasks
1. **Resend webhook** (Sam, Resend dashboard, 5 minutes): endpoint `https://prmonster.stauniverse.tech/api/email/resend-webhook`, events delivered, bounced, complained; then `wrangler secret put RESEND_WEBHOOK_SECRET`. Until then the endpoint answers 401.
2. **Inbound reply domain.** Cloudflare Email Routing on a reply subdomain (proposed `replies.stauniverse.tech`, MX on the subdomain only so the main mailboxes are untouched). Reply-To becomes `r+<token>@replies...`; an Email Worker matches the token to the thread, marks it replied, stops the follow-up, and forwards the reply to the customer's own email. Proven tool, inbound free.
3. **Deliverability.** SPF, DKIM, DMARC checked on the sending domain; plain text first, no tracking; send from a subdomain so a complaint never hurts stauniverse.tech mail.
4. **Consent at onboarding** (built in Phase A, task A9; this phase only turns it on for sending). A short step after payment: who we represent, "I am or represent this subject", consent to send on their behalf (`consent_id`, purpose outreach_on_behalf), "Ask me first" as the default. The DB guard already refuses a send without it. Onboarding concept C (chat style) is the design; build only this step now, the rest after launch.
5. **Canary.** `EMAIL_SEND_LIVE` with `SEND_SUBJECTS` = Aloya, "Ask me first", podcast and editor emails only, 1 a day for a week.
6. Widen after a clean week.

Done when: webhook verified (a real delivered event recorded); a reply to a canary email is detected and forwarded and its follow-up withdrawn; 7 sends, zero bounces into suppression by mistake, zero complaints; consent step live for new customers.
Needs Sam: create the webhook in Resend; yes to the reply subdomain DNS; yes to the consent step copy; yes to `EMAIL_SEND_LIVE` for Aloya.
Effort: 3 to 4 agent days, plus 1 week of canary.

---

## Phase 4. Quality bar and outcome data (the moat) [BLOCKS LAUNCH: the bar; outcome data grows after]

**Goal.** Nothing basic goes out, and every result is recorded so the firm learns where people like the customer actually get featured.

Tasks
1. **Written quality bar per item type** (listing, application, article proposal, podcast request, editor email, rapid reaction): what a passing item must have (one clear hook, the outlet's readers in mind, only sourced claims, no template phrases, right length). The Copy Desk and claim check test against it.
2. **Quality run.** The old note says only 3 of 10 Pitch Desk drafts read well (v5) and v6 was never rerun. Rerun 20 drafts across types on real workspaces, stop after two identical failures, show Sam a sample, fix, rerun. Target: at least 8 of 10 pass Sam's read.
3. **Outcome record.** For every item: sent or submitted, accepted, live (from Proof), reply, time to live. Per place: acceptance rate, time to live, last success. Feed route rank and the Place Bank (places that never accept drop; places that accept fast rise).
4. **Learning from edits.** Store every customer edit as a diff now (origin `customer_edit` exists); use it in voice lines later, versioned, never self-promoted.
5. **Headline metrics** on the ops page: time to first live listing, live listings per customer per month, acceptance rate, edit rate.

Done when: the bar is written in the repo and enforced in Copy Desk; 8 of 10 sample drafts pass Sam; outcome rows are written for every Phase 2 and 3 item; metrics visible on the ops page.
Needs Sam: read 10 sample drafts (async) and say pass or fail on each.
Effort: 3 agent days, then ongoing.

---

## Phase 5. Make the plan copy true: the ladder items customers are promised [BLOCKS LAUNCH]

**Goal.** Every word on the homepage, paywall and `/account` describes something that runs. The launch gate in HANDOFF is extended to cover these.

What the copy names today and what must run before launch
| Named in copy | State | Needed before launch |
|---|---|---|
| Listings, applications | Drafted; submit in Phase 2 | Phase 2 done |
| Articles, podcasts, stories | Drafted as article proposals and guest requests; send in Phase 3 | Phase 3 done, quality bar met |
| Profile upgrades (Starter) | Item type `profile_fix` exists; no producer that drafts fixes for the customer's own profiles | A Profile desk producer: reads the brief's profiles, drafts concrete fixes (bio, links, `sameAs`, consistent facts) as Review items the customer applies (their logins, their step) |
| Placement Proof | Phase 1 and 2 | Proven on real items |
| Rapid reaction, AI-citation tracking (Pro) | Phase 1 | Running for every Pro subject |
| Emails to journalists (Pro) | Built, held for the lawyer | Lawyer's read, then Phase 3 rules plus GDPR Art 14 notice, or the words come out of the copy |

Tasks
1. **Lawyer's read on cold journalist email** (rule 31). Brief for the lawyer: GDPR Art 6 legitimate interest, Art 14 notice at first contact, ePrivacy for B2B email in the EU and UK, CAN-SPAM, how contacts are sourced (only public pitch addresses read on the outlet's own page, with the passage), opt-out and global suppression, caps. Hark drafts the brief and the Art 14 notice page; the lawyer reads.
2. **Decision if the lawyer says no or is not affordable yet:** remove "emails to journalists" from the Pro copy before launch (launch gate rule), and keep editor emails to public pitch routes only if the lawyer clears that narrower case.
3. **Profile desk producer** (above).
4. **Extend the launch gate table** in HANDOFF and `test/pricing-copy.test.ts` with profile upgrades and emails to journalists.

Done when: every row above is either running in production or its words are out of the copy, and the pricing-copy test passes on that.
Needs Sam: lawyer (money; ask for a fixed fee for a one-page read); the decision in task 2; yes on the profile fix copy.
Effort: 2 to 3 agent days, plus the lawyer's turnaround.

---

## Phase 6. Ops, safety and cost control [BLOCKS LAUNCH]

**Goal.** Sam can see and stop anything, costs cannot run away, and the site is protected from abuse.

Tasks
1. **Ops page** (`/ops`, behind `ops_keys`): per workspace pause and resume, queue of pending and stuck items, uncertain sends and submissions with retry, spend today and this month by provider, Inngest failures, refund link to Stripe. Read from existing tables; no new state.
2. **Cost caps per customer** (blueprint gap 16): a budget pool per paying user for Exa and a StaRouter call cap per subject per day, on top of the global caps (3,000 LLM calls a day, $250 Exa). A workspace that hits its cap pauses its desks and tells the customer plainly.
3. **Purge, finished and proven.** The day-30 purge no longer deletes paid work (migration 27). Still open: owned subject rows survive the 90-day purge after cancel (HANDOFF §12), and the 90-day cancel path was never exercised live. Fix the owned-subject case, then prove both paths on a test subscription (cancel, purge date set to cancel + 90 days, purge job removes the data on a forced date in a test copy, resubscribe restores before the date).
4. **Monitoring.** Proven tools only: Cloudflare Workers observability (already on) with an alert on error rate; Inngest failure notifications to founder@stauniverse.tech; a free uptime check on `/api/health`; one daily ops email to Sam (runs, sends, submits, spend, failures). Watch the Inngest Hobby limit (50k executions a month).
5. **Abuse protection.** Turnstile keys in, `PUBLIC_LAUNCH=true` makes Turnstile mandatory on scans; rate limits already on. Attestation "I am or represent this subject" (Phase 3 consent step). Reputation repair and regulated subjects go to manual review.
6. **Data deletion across vendors** (gap 24): one job that removes a customer from Supabase, Resend, Novu and Stripe metadata on request.

Done when: Sam can pause a workspace from `/ops` and it stops within one minute; a test workspace hitting its cap pauses; purge proven on both paths; one alert fired and arrived in a test; Turnstile live.
Needs Sam: Turnstile keys (free, Cloudflare dashboard); yes on the cap numbers per customer.
Effort: 4 to 5 agent days. Can run alongside Phases 2 to 4.

---

## Phase 7. Business and legal readiness [BLOCKS LAUNCH]

**Goal.** A real company can take real money from strangers.

Tasks
1. **Company details.** Which legal entity sells PRmonster (StaUniverse or another), its registration number, registered address, VAT status. Pending: the company number. These go in the footer, Terms, invoices and Stripe.
2. **Privacy Policy** (what we collect in a scan, files, retention 30 days for anonymous scans and 90 days after cancel, vendors list, rights, contact). **Terms of Service** (no guaranteed coverage, the customer approves every item, the customer's own steps, acceptable use, cancellation). Hark drafts both from the real data flows; the lawyer from Phase 5 reads them in the same engagement if possible.
3. **Refund policy.** Proposed: cancel any time, access until the period ends, no refunds for a started month, a full refund within 14 days of the first payment if nothing went out (EU consumer withdrawal rules apply to consumers; lawyer to confirm). Refunds by hand in the Stripe dashboard.
4. **Support email.** `support@` on the product domain, routed with Cloudflare Email Routing to Sam's inbox; shown in the footer, Stripe profile, receipts and every email.
5. **Footer.** Real Privacy and Terms links (today both point to `#top`), company name and number, support email. Homepage copy otherwise unchanged (rule 7).
6. **Search.** Remove `noindex` from the homepage at launch only (keep it on app and scan pages), add a sitemap.

Done when: the pages are live and linked; company number in the footer and Stripe; support email receives a test message.
Needs Sam: company details and number; yes on Privacy, Terms and refund wording; the lawyer read (money, shared with Phase 5).
Effort: 2 agent days, plus Sam's paperwork.

---

## Phase 8. Stripe live mode and a private paid pilot [BLOCKS LAUNCH]

**Goal.** Real customers pay real money and get real results before the public sees it.

Tasks
1. **Stripe live switch** (plan 31): decide Stripe Tax (head office, registrations, exclusive or inclusive) or Stripe Managed Payments (Stripe as merchant of record, worth a look for a one-person company); branding, support email, receipts, failed payment emails, Smart Retries; selling currency (prices are USD, account default EUR); create live prices by the same lookup keys, the live webhook pinned to the SDK API version, live secrets in the Worker. Test with one real card payment and a refund.
2. **First customers (private pilot).** First the StaUniverse ventures as dogfood (Aloya, Vuneli, ILM Papers, StaUniverse). Then 5 to 10 outside founders and creators found by email and written invites (no calls needed), Starter at full price or a pilot code from `allow_promotion_codes`. PRmonster also runs its own listings for PRmonster itself.
3. **Weekly pilot review** from the ops page: time to first live listing, live listings, quality fails, complaints, cost per customer against $25 and $100.

Done when: one real live-mode payment and refund done; at least 5 paying pilot customers; each has at least 1 proven live placement within 14 days; cost per Starter customer under its price; no complaint unanswered over 24 hours.
Needs Sam: Stripe Tax or Managed Payments decision and the dashboard steps (only he can); yes to live mode; pilot price or code; the invite list or a yes to Hark drafting invites for his review.
Effort: 2 agent days, plus 2 to 4 weeks of pilot.

---

## Phase 9. Public launch [THE LAUNCH]

**Goal.** PRmonster is open to everyone, globally.

Tasks
1. Launch gate check: every row in the HANDOFF launch gate and the Phase 5 table is green; `test/pricing-copy.test.ts` passes.
2. `PUBLIC_LAUNCH=true`, homepage indexed, sitemap submitted.
3. **Launch post.** Written, low-key underdog tone (Sam's preference): what PRmonster does, real pilot results with live links (only with each customer's permission), no invented numbers, no "Founder" headline. Channels Sam already uses: his personal LinkedIn and the StaUniverse page, plus launch and directory sites the firm itself submits PRmonster to (BetaList, SaaSHub, AlternativeTo and similar from the Place Bank).
4. Watch the first 72 hours on the ops page: scans per hour against Exa, StaRouter and Inngest limits; pause new scans if a cap nears.

Done when: launched, first 72 hours with no outage and spend inside caps.
Needs Sam: the final yes; approve the launch post.
Effort: 1 agent day.

---

## Phase 10. The first three months after launch [AFTER LAUNCH]

**Goal.** Climb the rest of the ladder, in the dispatch order (easy wins first, journalists last), each built only when the one before it is producing results.

Month 1
1. **Showcases and launches:** a real producer for launch platforms, galleries and exhibitions, with each platform's rules and dates from the Place Bank.
2. **Awards, grants and programs:** deadlines tracked from the place's own page, applications drafted in the customer's words, deadline asks through needs-you.
3. **Podcasts depth:** a CFP and guest-call radar, a one-sheet per customer, `podcast:person` credits so an episode becomes a crawlable credit.
4. **Onboarding chat** (concept C) in full; Talk to the firm v1 (ask about the brief, give answers and files, "list us on X").

Month 2
5. **Profile, Wikidata, schema and AI-answer fixes:** Wikidata readiness checks (never create Wikipedia articles), Organization and Person schema with `sameAs`, Knowledge Panel and Google profile claims as customer steps, AI-answer correction drafts (and the GDPR Art 16 request where it applies), fed by the AI-citation fixes.
6. **Unlinked-citation reclaims:** a polite note offering the source link when coverage names the customer without linking (found by Proof and AI citations).
7. **Data stories:** honest data packs and charts under CC BY, regional data kits with a DOI; never synthetic polls.

Month 3
8. **Expert Wire:** human-origin articles under a free republish licence for local, trade and newsletter outlets, with pickup tracking (Sam said yes to this desk). This is supply side, part of the moat.
9. **Owned newsroom** with NewsArticle schema; "As quoted in" pages after verification plus one live placement.
10. **Growth and scale items:** PostHog analytics, mobile push, team seats, traffic attribution, journalist database vendor, reverse image search provider, Exa Monitors.

Done when (each item): it produces at least one approved, live, proven result for a real customer, and its cost per run is known.
Needs Sam: yes on each desk before build; vendor choices with a price (journalist database, reverse image, PostHog plan).
Effort: about 2 to 4 agent days per item.

---

## Order at a glance

| # | Phase | Blocks launch | Main done criteria |
|---|---|---|---|
| 0 | Keep the lights on, docs true | yes | VPS and Novu decided and done, token valid, HANDOFF true, main = live |
| A | App complete (plan 39) | yes | Every customer screen live or honestly off, Today/Settings/Onboarding approved by Sam, smoke test green |
| 1 | Switch on what is built, Aloya first | yes | Migrations 34/35 in, needs-you, Proof, Rapid Reaction, AI citations running 3 clean days, caps signed off |
| 2 | Submission Desk live | yes | 10 real submissions, 3 proven live in Results, no wrong submits |
| 3 | Email out the door (no journalists) | yes | Webhook and reply domain working, 7 clean canary sends, consent step live |
| 4 | Quality bar and outcome data | yes (bar) | Bar enforced, 8 of 10 drafts pass Sam, outcome rows for every item |
| 5 | Make the copy true | yes | Profile fixes running, lawyer read or journalist words removed, gate test green |
| 6 | Ops, safety, cost caps | yes | /ops pause works, per-customer caps, purge proven, alerts, Turnstile |
| 7 | Business and legal | yes | Privacy, Terms, refund, support email, company number in footer and Stripe |
| 8 | Stripe live + private pilot | yes | Live payment and refund, 5 paying pilots, each with a live placement in 14 days |
| 9 | Public launch | the launch | Gate green, launched, 72 calm hours |
| 10 | First three months | no | Each ladder desk proven on a real customer |

Phases 6 and 7 run alongside 2 to 4 (they touch different code and mostly need Sam's paperwork). Phase A comes before Phase 1. Phases 1 to 5 run in order: each depends on the one before.

Rough total to launch: about 44 to 50 agent days of build (22 to 28 for Phases 0 to 9, plus about 22 for Phase A), plus about 4 to 6 weeks of canaries and pilot, plus the lawyer's turnaround. Earliest realistic public launch: about mid February 2027 (was mid to late January before Phase A), if the decisions below come quickly; overlapping Phase A with the canary weeks could pull it toward early February.

---

## Decisions Sam must make (in the order they are needed)

| When | Decision | Recommendation |
|---|---|---|
| by 11 Dec | Alibaba VPS: keep (~$33/mo), move to a cheaper box, or release | Move to a cheaper box |
| by 11 Dec | Mint a new Supabase token, or apply 34/35 before the old one expires | Apply before 11 Dec |
| by 17 Dec | Novu after the trial: stay on free tier if it exists, else Resend only | Free tier if it works, never a card |
| Phase 0 | StaRouter monthly credit ceiling | Sam sets a number |
| Phase 0 | Merge `feat/app-build` into main | Yes |
| Phase A | Today concept pick (A, B or C in `lab/today-concepts/`); concept picks for Needs you, Settings, Firm at work; consent, cancel, delete and manual-step wording | A, Morning briefing |
| Phase 1 | Caps table (emails, cooldown, follow-ups, needs-you, proof, rapid reaction, AI questions, per-outlet limit, Exa pools) | Defaults as listed |
| Phase 1 | Yes to migrations 34 and 35 on prod | Yes |
| Phase 1 | Yes to each flag on for Aloya, then for everyone | Yes after 3 clean days |
| Phase 2 | Yes to `SUBMISSIONS_LIVE` for Aloya; the Submission Desk policies | Yes, policies as listed |
| Phase 3 | Create the Resend webhook; reply subdomain DNS; consent step copy; `EMAIL_SEND_LIVE` for Aloya | Yes |
| Phase 4 | Pass or fail on 10 sample drafts | Sam reads async |
| Phase 5 | Hire a lawyer for a one-page read (journalist email, Privacy, Terms, refund) | Fixed fee, one engagement |
| Phase 5 | If no lawyer yet: remove "emails to journalists" from Pro copy before launch | Yes, remove until cleared |
| Phase 6 | Turnstile keys; per-customer cost caps | Yes |
| Phase 7 | Selling entity, company number, VAT status; Privacy, Terms and refund wording | Sam supplies details |
| Phase 8 | Stripe Tax vs Managed Payments; selling currency; live mode; pilot price or code; invite list | Look at Managed Payments first; USD |
| Phase 9 | Final launch yes; launch post | Low-key, real results only |
| Ongoing | Ready-email dedupe copy (four lines) | Approve and ship in Phase 1 |
| After launch | Vendors: journalist database, reverse image search, PostHog plan | Decide in month 3 |

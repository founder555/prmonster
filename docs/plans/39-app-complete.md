# 39. App complete: every screen and feature a customer needs, before the switch-on

Written 2026-12-05 for Sam. Sam, 03:21 EET: "Let's build all app features and screens first, I don't like the UI for the today page. We have to build other pages and screens too, settings and all others. Let's make sure all gaps are closed." He also wants a clear plan before building, not random builds.

This plan adds **Phase A, App complete**, to `docs/plans/38-plan-to-launch.md`. It runs after plan 38's Phase 0 (keep the lights on) and before its Phase 1 (switch on what is built). Phase 0's dated items (VPS by 11 Dec, Supabase token by 11 Dec, Novu by 17 Dec) still happen on their dates, alongside Phase A.

Read with: `docs/VISION.md`, `docs/HANDOFF.md` (rules 9 to 21 on visuals and copy, rule 32 on customer-only steps), `docs/plans/33-app-blueprint.md` §2 (screens wired on paper, approved 27 Nov), `lab/CRAFT.md`, `lab/today-concepts/README.md`.

Why before Phase 1: Phases 1 to 3 switch on Proof, Needs you, submissions and sending for Aloya. Each needs a screen where the customer sees it and acts on it (Results, Needs you, Out the door, Settings for autonomy and email). Building the screens first means each switch-on in Phase 1 to 3 lands in a finished app instead of a half one, and Sam judges each feature where a customer will see it.

Rules for every task here
- Lab first: a static concept from real Aloya data for any screen that has no approved design yet, Sam picks, then the real build on the branch. Screens that follow an approved pattern (Settings rows, lists) skip the concept round.
- Light only. No em or en dashes. One focal point and one primary button per screen. No pills, chips, badges, stat tiles, score rings, cards or shadows (HANDOFF rule 10). Phone 390 and 320, desktop 1280 and 1440, every state.
- Screens read rows and call Worker endpoints that exist or are added here; no new state outside Postgres (blueprint rule). A screen for a feature whose flag is off shows the honest off state, never fake data.
- Tests pass, PROGRESS line on every commit, push to GitHub, deploy only on Sam's yes.

---

## 1. Screen inventory and gap audit (2026-12-05, code `feat/app-build` 849c301)

Status: **Live** (routed and reachable for a paying owner), **Built, off** (routed but behind a flag that is off), **Partial** (exists but missing parts the blueprint or this plan require), **Missing** (no route).

| # | Screen | Status | What exists | Gap | What it must do |
|---|---|---|---|---|---|
| 1 | Sign up and sign in | Live | Homepage scan, sealed brief sign-in, magic link (Resend), `/auth/callback` Confirm, `/account` | `/account` is a pre-app page (brief list, plan, Manage billing) with its own look, not part of the app shell | Keep the scan flow as is (rule 7). After sign-in, a paying owner lands in `/app/today`; `/account` becomes a redirect for paying owners and stays the free-brief list for free users |
| 2 | Pay (hire the firm) | Live (Stripe test) | "Hire your PR firm" sheet, Stripe hosted Checkout, `/app/paid` landing | `/app/paid` goes to Brief; there is no onboarding between payment and the app | After payment, open Onboarding (row 3) |
| 3 | Onboarding (after payment) | Missing | Concept C (chat style) picked in the lab; backend plan in plan 30; consent table and DB guard exist | No route. No consent record is written, so live sending can never pass the DB guard | Five short steps, one per screen: who we represent and "I am or represent this subject" (consent `outreach_on_behalf`); how your team sends emails (Ask me first default); where to email you and when (digest hour, time zone); voice check (3 own-words lines from the brief to keep or fix); first three moves from the brief, then Today. Skippable after step 1, resumable |
| 4 | App shell and navigation | Partial | Desktop left rail, phone bottom tabs (Today, Review, Out the door, Results, Brief, You) in `app1.gen` | Out the door and You tabs go nowhere; no Places; no Settings; no More sheet on phone; six tabs on phone is one too many | Desktop rail: Today, Review, Out the door, Results, Brief, Places, Settings at the foot. Phone tabs: Today, Review, Out the door, Results, More (sheet: Brief, Places, Needs you, Settings, Help). Active state, safe areas, 48px targets |
| 5 | Workspace switcher | Live | `/app/w`, cookie `pm_ws`, switcher in the header, View only line (Free/Starter 1, Pro 5) | No way to add a workspace from the app (only by running a new scan); no rename; the switcher is missing on Needs you | Switcher on every app screen. "Add a workspace" opens the homepage scan with the workspace intent; at the limit it shows the plan line and Upgrade (Pro) |
| 6 | Today | Live, redesign | `today-html.ts` / `today-view.ts`: score headline, base numbers, presence, needs you, team feed, next | Sam does not like it. It leads with a score and counts (dashboard), "Next" repeats brief text, needs-you is a box | Concept A, Morning briefing (section 3): headline on the most important true thing, items ready for approval with one button, Only you can do this, Since yesterday, Coming up. Empty and first-day states |
| 7 | Review (approval queue) | Live, partial | Item cards with sources, gaps, Approve bound to the hash, edit route, autonomy panel ("How your team sends emails") and Out the door list at the foot | Order is by type not `route_rank` (VISION audit 8); Skip with reason, bulk approve within one kind, stale and expired states, approve-from-email link are not built; autonomy and sent list belong in Settings and Out the door | Order by `route_rank`. Approve, Edit, Skip with reason. Gaps filled inline (as concept B). Stale, expired, blocked, view only states. Bulk approve within one kind. Signed one-tap approve link from the digest opens the card. Move autonomy to Settings, sent list to Out the door |
| 8 | Brief (in app) | Live, partial | `/app/brief/:id` live brief v10 with versions | "What changed" cause line per version, correction flow ("this is wrong"), and answering questions in place are not all wired | "What changed" line at the top after each update, version history, correct a fact (writes a correction ask), answer questions in place |
| 9 | Places | Missing | `matches`, `destinations`, `subject_plan` RPC, the Place Bank | No screen | The customer's places in route order: name, type, fit reason, state (C's track), fee or deadline. Actions: queue, skip, "already listed there" (creates a placement for Proof to verify). Locked count shown honestly by plan |
| 10 | Results (Placement Proof) | Built, off | `/app/results`, proof cards, screenshots, AI answers on Pro (`PROOF_ENABLED` unset) | Off; the zero state, "report a problem" and share card copy need a pass; no Results tab target while off | Live link, date, passage, screenshot, label. Zero state that stays honest. Report a problem. Share card. AI answers block on Pro |
| 11 | Needs you | Built, off | `/app/needs-you`, asks table (migration 34 applied), answers with text, yes/no, Done, file | `NEEDS_YOU_ENABLED=false`; page has no workspace switcher; manual steps are a bare ask with a link | Lives on Today (Only you can do this) and as its own screen in More. Manual steps use the step kit (section 2). Done, not possible, and "I need help" answers |
| 12 | Out the door (sent and submitted) | Partial | A list at the foot of Review (`send-html.ts`) with status words | No screen of its own; no timeline per item | Own screen: every item drafted, approved, sent or submitted with its status (one vocabulary for emails and forms), opened row shows the timeline (drafted, approved, sent, reply, follow-up, live, verified). Withdraw before dispatch, "They replied", retry failed |
| 13 | Inbox and replies | Missing | Reply-To is the customer's own email; "They replied" button; no inbound domain yet | No reply view; replies cannot be detected until plan 38 Phase 3 (reply subdomain) | Replies that need an answer appear in Review; the thread lives in the Out the door row. Built now with the manual "They replied" path, the automatic path joins in plan 38 Phase 3 |
| 14 | Firm at work | Missing | `agent_tasks`, `subject_events`, schedules | No view | Reached from Today's "Since yesterday": what the team is doing now and next, in customer words, with Pause your team and Resume (stop switch exists in `/api/app/subjects/:id/stop`) |
| 15 | Settings: Profile, brand voice and facts | Missing | `subjects`, voice lines, brief facts | No screen | Name, site, one line, photo or logo (identity rules 22 to 24); voice lines to keep, edit or retire; facts the team may use (with source) and facts it must not use |
| 16 | Settings: Workspaces | Missing | `listWorkspaces`, limits | No screen | List with plan state (Active, View only), add, rename label, which one is active and why, upgrade line at the limit |
| 17 | Settings: Autonomy | Partial | Ask me first / Send on my behalf on Review (`/api/app/subjects/:id/autonomy`, audit row) | Lives on Review | Moved here per workspace, with the exact words shown and who changed it when; journalist emails always ask while the lawyer's read is pending |
| 18 | Settings: Notifications and email preferences | Missing | Digest and needs-you emails (Novu, Resend fallback), per-plan caps | No preferences, no unsubscribe from our own emails (outreach opt-out exists for recipients only) | Digest on or off and its hour, needs-you emails on or off (urgent always), weekly report on or off, time zone; one-click unsubscribe link in every PRmonster email (List-Unsubscribe) that lands on a signed preferences page without sign-in |
| 19 | Settings: Team and members | Missing | Nothing (blueprint `subject_members` planned) | Moved into launch scope by Sam on 27 Nov, scheduled in plan 38 month 3 | Not built in Phase A. Settings shows nothing for it (no "coming soon" row). Build in plan 38 Phase 10 |
| 20 | Settings: Plan and billing | Partial | `/account` Manage billing (Stripe Customer Portal: invoices, card, cancel), upgrade sheet | Not in the app; usage against caps not shown; cancel does not say what happens to data | In Settings: plan, renewal date, drafts used this month against the cap from `plan-caps.ts`, Upgrade, Manage billing (Portal for invoices, card and cancel), and the line "Cancel any time. We keep your work 90 days, then delete it." Past due banner |
| 21 | Settings: Connected accounts and sign-in steps | Missing | No connections table use yet; Composio path A approved 27 Nov for Gmail later | No screen; no record of which site the customer has done their own step on | A list of the sites where the customer has an account step to do or done (from asks of kind manual_step), and later OAuth connections (section 2). Disconnect where we hold a token |
| 22 | Settings: Data export and delete | Missing | Retention rules (30 days anonymous, 90 after cancel); deletion job planned in plan 38 Phase 6 | No customer-facing export or delete | Export my data (brief, items, results as a zip of JSON and CSV, emailed link). Delete this workspace, Delete my account (typed confirmation, cancels the plan, runs the vendor deletion job) |
| 23 | Help and support | Missing | Support email planned (plan 38 Phase 7) | No screen | Short answers (what the team does, what only you do, why something waits, no guarantees), contact by email (support@), status of a request. Written only, no calls (Sam's preference for async) |
| 24 | Legal pages | Missing | Footer links point to `#top` | Plan 38 Phase 7 | Linked from Settings and Help once they exist |
| 25 | Empty, error, loading, offline, paused states | Partial | Some screens have empty lines | Not designed as a kit; no skeleton rows; no paused banner (payment failed, team paused, flag off) | One kit used by every screen: skeleton rows in place, error keeps last data with one line, offline read only with last sync, paused banner with the one action that clears it, first-day empty for each screen |
| 26 | Mobile and PWA | Partial | Bottom tabs, sheets in Review | No manifest or install, no More sheet, push later (plan 38 month 3) | Web app manifest, icons, installable; More sheet; check 320px on every screen |
| 27 | Public proof card | Built, off | `/proof/:token` (`PROOF_SHARE_SECRET` unset) | Off until something is live | Copy pass with Results |
| 28 | Emails that open the app | Live, partial | Digest and needs-you in the Front Page layout | CTA links open Review generically; no signed one-tap approve; unsubscribe missing (row 18) | Each email links to the exact card; one-tap approve link bound to the hash; unsubscribe and preferences links |

Gaps outside screens that Phase A also closes, because screens depend on them: Review order by `route_rank`; the item-type kicker in the digest ("Listing · Crunchbase", VISION audit 1); "Your team drafted" instead of "The Pitch Desk drafted" in the Today feed (audit 2); "ready for your approval" wording (audit 4).

---

## 2. The manual step: when only the customer can do it

Many places need something only the customer can do: sign in to Product Hunt to launch, claim a profile with an @aloya.cy email, create an account, pay a fee, pass a CAPTCHA. HANDOFF rule 32: payment, CAPTCHA, logins and account creation are always the customer's own step.

Three ways it could work

| | (a) Guided checklist, the customer does it | (b) Live browser handoff, the customer signs in inside a remote browser and the agent continues | (c) OAuth connection where the platform offers it |
|---|---|---|---|
| How | A needs-you ask of kind `manual_step`: why it matters, the steps, every field ready to copy one at a time, a deep link to the form, then "I did it" and paste the live link (Proof verifies) | The app opens a remote browser view; the customer signs in; we keep the session (cookies) and the agent fills and submits | The customer presses Connect, the platform's consent screen, we hold a scoped token |
| Works for | Every site | Sites without CAPTCHA walls or device checks that block remote browsers | Only platforms with an API that does what we need: Google Business Profile, YouTube, GitHub, WordPress.com, Wikidata edits, Gmail or Outlook for sending (Composio path A, approved 27 Nov). Not Product Hunt: its API cannot create launches, write access is case by case, and its terms forbid commercial use of the API |
| Security | We hold no credentials and no sessions. Nothing to leak | We would hold live sessions to customers' accounts: the highest-value thing we could ever lose. Needs encrypted session storage, per-site expiry, audit, breach plan | Scoped, revocable tokens, held by the provider (Composio) or encrypted by us. Standard and reviewable |
| Terms of service | Clean: the account owner acts | Risky: many platforms forbid automated use or third parties acting in an account (Product Hunt terms: use only for your own personal non-commercial use, not on behalf of a third party). Submissions in the customer's name by our agent may breach them | Clean when the scope is what the API is for |
| Tooling | Ours: asks table (migration 34), `/app/needs-you`, Proof | The open-source browserless image on our VPS does **not** have live URLs (`Browserless.liveURL` is a commercial feature; browserless/browserless issue 4353, docs.browserless.io hybrid automation). Options: Browserless paid cloud, Browserbase Live View plus Contexts (Developer plan $20 a month, 100 browser hours, docs.browserbase.com session live view), or a home-made noVNC box (not a proven tool, rule 1) | Composio for Gmail and Outlook; each platform's own OAuth |
| Effort | 2 agent days (step kit on top of asks) | 5 to 8 agent days plus a vendor bill and a security review | 1 to 2 agent days per platform, plus each platform's app review |

**Recommendation: (a) as the default for every manual step now, (c) for the few platforms where an API does the job, (b) not before launch.**
- (a) needs no new vendor, holds nothing that can leak, matches rule 32 word for word, and is honest about who acts. The step kit makes it a 3 to 5 minute job: one step per screen, copy buttons on each field, the form opens in the customer's own browser where they are already signed in, then they paste the live link.
- (c) only where it is the platform's intended use. First candidates after launch: Google Business Profile (claims and posts for local subjects) and Gmail or Outlook sending through Composio when Sam chooses to send from the customer's own address.
- (b) is the most magical and the most dangerous. Revisit after the pilot only if fewer than half of the manual steps get done in a week, and then only with Browserbase Live View, sites whose terms allow it, Sam's yes and a security review. It is not needed to launch.

What the step kit shows (one ask, Aloya example)
1. "Claim Aloya on TechIsland. It needs a sign-in with your @aloya.cy email, so it has to be you. About 5 minutes."
2. Why: "Your listing is submitted. Claiming it lets you edit it and shows TechIsland the company is real."
3. Steps, one at a time, each with its field ready to copy: open the page (button opens a new tab), sign in or create the account with samuel@aloya.cy, press Claim, paste the tagline, paste the description.
4. Answers: "Done, here is the link", "I can't do this" (with a reason: no access, not ours, other), "Remind me tomorrow".
5. After Done: Proof checks the link; the item moves on in Out the door.

---

## 3. Today: the pick

Concepts in `lab/today-concepts/` (HTML, 390 and 1280 screenshots, `shots/board.png`): A Morning briefing, B Decisions, C The ladder. **Pick: A**, with B's idea that a single waiting item opens inline. Reasons in `lab/today-concepts/README.md`: it answers "what happened, and what do you need from me?" in that order; it stays true when nothing is live (no fake numbers); it carries the manual steps; it speaks in the same voice as the Front Page email. C's track becomes the row design for Out the door and Places.

---

## 4. Phase A, App complete [BLOCKS LAUNCH]

**Goal.** A paying customer can do everything from sign-up to month 3 inside the app, on phone and desktop, and every feature plan 38 switches on lands on a finished screen.

Order: A1 to A3 first (they shape every other screen), then A4 to A10 in the order given, A11 to A13 last. Sam picks concepts for A2, A6, A8 and A11 before they are built.

| Task | What | Done when | Effort | Needs Sam |
|---|---|---|---|---|
| A1. Shell and navigation | Rail and tabs as in row 4, More sheet, workspace switcher on every screen, Settings route | Every tab and More item opens a real screen or the honest off state; no dead tab; 320, 390, 1280, 1440 checked | 1 day | No |
| A2. States kit | Skeleton rows, error, offline, paused banner (payment failed, team paused, feature off), first-day empty per screen | Each state rendered for each screen in a lab page and in tests | 1 day | Look at the lab page |
| A3. Today, concept A | Build from `today-view.ts` data: headline rules (what is most important today, in order: a result went live, something is waiting, a step only you can do, what the team did), Ready for your approval, Only you can do this, Since yesterday, Coming up | Real Aloya data renders; empty and first-day states; no counts without a source; copy fixes from VISION audit 2, 4, 7 | 2 days | Yes on the built screen (screenshot) |
| A4. Review complete | Order by `route_rank`; Skip with reason; gaps inline; stale, expired, blocked, view only; bulk within one kind; one-tap approve link from email; autonomy and sent list moved out | Tests for each state; an approve from the digest link lands on the right card bound to the hash | 2 days | Yes on the one-tap approve link |
| A5. Out the door | Own screen and timeline (C's track), one status vocabulary, withdraw, They replied, retry | Every outreach and submission row of a test workspace shows the right status and timeline | 2 days | No |
| A6. Needs you and the step kit | Today block plus own screen; `manual_step` kit (section 2 (a)); answers Done with link, can't do, remind me | An Aloya ask (claim TechIsland) is answered end to end in the lab; Proof picks up the link | 2 days | Pick the concept; yes on the step copy |
| A7. Places | Route order list, fit reason, state, fee and deadline, queue, skip, already listed | Aloya's plan places render with real states; already listed creates a placement to verify | 1.5 days | No |
| A8. Settings | Profile, voice and facts; Workspaces; Autonomy; Notifications and email preferences with unsubscribe; Plan and billing (usage against caps, Portal, cancel line); Connected accounts and steps; Export and delete; Help | Each section reads and writes real rows; unsubscribe link in every PRmonster email works without sign-in; export zip arrives; delete runs on a test account | 4 days | Pick the concept; yes on the cancel and delete wording |
| A9. Onboarding | Five steps after payment (row 3), consent record written, then Today | A test checkout lands in onboarding, writes `consent_records` with purpose `outreach_on_behalf`, and opens Today | 2 days | Yes on the consent words |
| A10. Brief in app | What changed line, versions, correct a fact, answer in place | A correction creates an ask and a new version shows its cause line | 1 day | No |
| A11. Firm at work | View from Today, Pause your team and Resume | Pause stops runs within a minute in a test; resume restarts | 1 day | Pick the concept |
| A12. Emails into the app | Each email links to its exact screen; item-type kicker in the digest (VISION audit 1); List-Unsubscribe on our own emails | Test digest shows "Listing · software.gallery" and its link opens that card | 1 day | Yes on the digest copy |
| A13. PWA and QA pass | Manifest, icons, install; Playwright smoke of every screen at 320, 390, 1280, 1440 with no overflow; dash test on all app copy; reduced motion | Smoke test green in CI; installable on iOS and Android | 1.5 days | No |

Not in Phase A, on purpose: team seats (plan 38 Phase 10, month 3); push notifications (month 3); onboarding chat and Talk to the firm (month 1); the live browser handoff (section 2, after the pilot); dark mode (HANDOFF rule 9).

Done when (the phase): every row in the section 1 table is Live, or Built, off with its honest off state, or listed above as not in Phase A; Sam has said yes to Today, Settings and Onboarding as built; the smoke test is green; deployed with Sam's yes.

Needs Sam (in order): concept picks for Needs you, Settings, Firm at work (A6, A8, A11; async by screenshot); yes on built Today (A3); yes on consent, cancel, delete and step wording (A6, A8, A9); yes to deploy.

Effort: about 22 agent days of build, plus Sam's concept picks. It can share days with plan 38 Phase 0 (mostly Sam's decisions) and Phase 6 and 7 (different code).

---

## 5. How Phase A changes plan 38

- New order: Phase 0, then **Phase A (this plan)**, then Phases 1 to 10 as written.
- Phase 1 canaries (Needs you, Proof) land on finished screens: Needs you (A6) and Results (row 10, copy pass in A13).
- Phase 3 consent step is built in A9 (Onboarding); Phase 3 keeps the reply domain, deliverability and the canary.
- Rough total to launch grows by about 22 agent days, to about 44 to 50 agent days of build plus the same 4 to 6 weeks of canaries and pilot. Earliest realistic public launch moves from mid to late January 2027 to about mid February 2027, if decisions come quickly. Some Phase A work can overlap the canary weeks, which would pull it back toward early February.

Sources: code on `feat/app-build` (849c301): `src/routes/appui.ts`, `src/routes/send.ts`, `src/routes/app.ts`, `src/lib/today-html.ts`, `src/lib/today-view.ts`, `src/lib/send-html.ts`, `src/lib/workspaces.ts`, `web/account.html`; `docs/plans/33-app-blueprint.md` §2 and §5; `docs/HANDOFF.md`; `docs/VISION.md` §5. Web, opened 2026-12-05: docs.browserless.io/baas/recipes/hybrid-automation and github.com/browserless/browserless/issues/4353 (live URL is commercial only, not in the open-source image); docs.browserbase.com/platform/browser/observability/session-live-view, docs.browserbase.com/platform/identity/authentication, browserbase.com/pricing (Live View and Contexts, Developer $20 a month); github.com/producthunt/producthunt-api/issues/199 (opened: "We can't create posts via the API"). Seen only as search excerpts, verify before relying: api.producthunt.com/v2/docs (write access case by case, API not for commercial use by default) and producthunt.com/legal (own personal non-commercial use, not on behalf of a third party).

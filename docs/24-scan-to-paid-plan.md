# 24 — Scan → glued → paid: plan for the build here (2026-11-24)

Source: Sam's Lovable research expansion (files/uploads/PRmonster-Research-Expansion-2026-11-23 (1)-*.md, 1,699 lines). This file maps it onto what is actually live at prmonster.samueladu1970.workers.dev.

## 1. What the live scan misses (vs the Opportunity Brief contract)

| Contract section | Live now | Gap to build |
|---|---|---|
| 1 Your work, understood | identity + identities | Ambiguity state: "is this you?" choice / ask one link before diagnosing. Namesake guard (Solana Atlas, AURA). |
| 2 What we found | coverage (earned) + presence (owned) | Dates (published/observed), syndication families, "contributed" and "unverified" classes, drop LinkedIn post noise from presence. |
| 3 Strongest direction | — | NEW: one story direction + evidence ids + "missing in your own words" question. |
| 4 Where it could belong | routes (candidates) | Match against the destination registry; show state (candidate / verified_eligible / needs_information / manual_only), fee, deadline+tz, access route, proof missing. |
| 5 Comparable route | comparables | Add "why comparable" + channel; no implied endorsement. |
| 6 Next useful move | — | NEW: one free action they can do today. |
| 7 PR route | — | NEW: Now / Prepare next / After approval / Monitor later. |
| 8 Continue with the firm | claim box only | NEW: what commissioning unlocks, price, scope, approvals. |
| Brief state | succeeded/failed | complete / partial / ambiguous / insufficient_evidence / failed, with "what we checked" and unknowns. |

## 2. Free → paid journey ("exhaust where it gets interesting")

1. Anonymous scan, full brief, real sources. No email needed to see it.
2. Save (magic link via Resend) → claim the scan.
3. Pick a direction (one click among 1–3 evidence-backed directions).
4. One free preparation artifact: evidence pack OR channel-fit brief for the top destination, plus one precise question for their own words.
5. The moment: "Your [verified work] fits [verified destination]. Here's what's needed." Everything stays visible.
6. Paywall = delegated execution: we pursue, prepare, monitor, submit with approval, verify outcomes. Never hide findings, no fake counts or countdowns.
7. Declined: brief + artifact stay; with marketing consent, real new-signal teasers only.

Free allowance (proposal, benchmark first): 1 scan + 1 direction + 1 artifact per subject. Rescans of the same subject reuse results.

## 3. Follow-up loops (Inngest + Resend)

- Service: scan ready (only if they gave an email), sign-in link, missing-info requests (signed link, durable wait).
- Nurture (needs marketing consent checkbox): day 2 "one direction for you", day 7 "a destination your work fits", then stop. New-opportunity alerts by preference only.
- Every teaser must cite evidence_id + opportunity_id + observed_at; no evidence → not sent. Suppression checked at dispatch; unsubscribe never cancels paid service.
- Build: `email_outbox` table (dedupe_key, purpose, consent_basis, template_version, state), `email_suppressions`, Inngest functions `scan/completed`, `nurture/day2`, `nurture/day7` with `step.sleep` and cancel-on events (claimed, commissioned, unsubscribed). Resend webhooks for bounce/complaint.

## 4. Integrations (buy, don't build)

First: Resend (product mail) · Stripe (+Entitlements) or Paddle (MoR) · PostHog (analytics + flags) · Turnstile · one OAuth broker (Nango or Composio) for customer Gmail/Outlook drafts, Drive, Slack approvals.
Next: Notion, HubSpot, Google/MS calendar, RSS + GDELT, Google Search Console + Bing Webmaster, DataForSEO on demand.
Later on demand: Brand24/Mention API, journalist DBs (licensed), WhatsApp, Loops/Customer.io.
Browser work: Playwright for repeatable; benchmark Stagehand / browser-use; desktop operator only if a browser can't. Runs in Daytona (our choice; doc says E2B).
Not applicable here: "native Lovable connectors" section (we're off Lovable).

## 5. Destination network

- Seeded 2026-11-24: `destinations` table, 57 routes (18 earned, 8 owned, 6 directory, 4 contributed, 4 research deposit, 10 paid, 7 unclassified), all `freshness_state=seed_unverified`, automation `unknown`. Tip lines (ProPublica, Reuters, TechCrunch) flagged do_not_misroute; Qwoted = AI pitches prohibited (human-only lane). Seed: supabase/seed/destinations.json, migration 20261124000005.
- `opportunities` table: dated invitations with state machine.
- Next: Policy Analyst agent rechecks each row (fees, AI rules, automation, excerpt + date); Scout agent expands per niche (book reviewers, podcasts, local press, associations, CFPs, awards, galleries) and writes new rows as candidates.
- Rules: unknown fee ≠ free; unknown policy ≠ auto-submit; syndication copies ≠ separate wins; no PBNs, bought follow links, mass guest posts.

## 6. Things not yet covered (incl. what Sam missed)

- Pricing conflict: research says Starter $25 / Pro $100; our pilot says $99 Operate / $199 Specialist. Needs Sam's decision.
- Editorial scarcity: 10 customers fitting one request → portfolio allocator + conflict rules.
- Sender reputation: separate sending subdomain (e.g. mail.<domain>), SPF/DKIM/DMARC, complaint monitoring.
- Outcome proof: Placement Verifier (real mentions/links/rel attrs/dates), not "submitted" counters.
- Correction/appeal flow on a brief; deletion across vendors (Resend, PostHog).
- Denial-of-wallet: Turnstile + per-IP/per-subject quotas before public launch.
- Private file intake (CV upload) needs quarantine + extraction (Docling) path.
- Legal pages (privacy, terms, marketing consent wording).

## 7. Build order from here

1. Resend wired (auth emails via custom SMTP + product mail API) → test sign-in/claim end to end.
2. Brief v2: state, direction, next move, PR route, registry matching, dates, presence filter.
3. Direction pick + one free artifact + continuation panel.
4. Outbox + nurture loop (day 2 / day 7) with consent + suppression.
5. Policy Analyst recheck of the 57 seeds; Scout niche expansion.
6. Stripe/Paddle + entitlements, PostHog, Turnstile → pilot.
7. Desks in order: Practitioner Evidence → Rapid Reaction → Expert Wire → AI-citation.

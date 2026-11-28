# PRmonster app (Command Center) plan, DRAFT v0 (2026-11-27 03:55 EET)

Status: planning with Sam. No building until plan + concepts are agreed (Sam, 03:54).

## Principle
After onboarding the customer lands straight in the app. The app is the firm's office: what needs you, what the firm is doing right now, what went out, what worked.

## Flow
Homepage -> scan -> brief -> pay (Stripe) -> onboarding (chat style, concept C) -> app.

## Proposed screens
1. Today (home): one focal point = "Needs you" (approvals waiting). Below: the firm at work (live agent feed), latest result.
2. Review: pitch drafts, submission plans, customer questions. Approve / edit / skip. Sources shown per line.
3. Firm at work: desks and agents live (scout, writer, copy desk, submission desk, verifier), what each is doing, queue.
4. Out the door: every pitch sent and submission made, status per place (sent, opened if known, replied, listed, rejected, no answer).
5. Results (Placement Proof): live listings and coverage with link, screenshot, date, how it happened. Honest: no guarantees.
5b. Live brief (Sam 04:15): the full brief, nothing blurred, updated by the agents (Brief Editor + scorer rescore and rewrite on every event: new submission, listing live, reply, new evidence found). No hard-coded update rules.
6. Places: matched places (shown + locked count), filters by type, why each fits.
7. You: brief, score and checks, voice lines, files, mandate and consent (revoke), approvals cadence.
8. Plan and billing: plan, portal link.

## Existing pieces to fold in
Brief v10, pitch desk (feat/pitch-desk), submission desk (feat/submission-desk), place bank + verifier, rescore, Stripe, onboarding plan (30-onboarding-plan.md).

## Open questions for Sam
- Navigation: single feed (everything on Today) vs left tabs vs bottom tabs on phone.
- How visible the agents are: live theatre like the scan screen vs a quiet activity log.
- Phone first or desktop first.
- Approvals: in app only, or also approve from email.

## Process
1. Agree this map and flows.
2. Three concepts of Today + Review in the lab with real Aloya data.
3. Sam picks; then the rest of the screens; then backend wiring.

## Cloudflare OS question (Sam 04:15)
- Cloudflare OS = open-source internal AI workspace for a company's own staff (Workers, Gatekeepers, Access). Not a customer-facing multi-tenant app. Don't build the product inside it.
- Borrow: Gatekeeper pattern (agent queues side effects, person approves, bulk approve) = our approval queue.
- Use: Cloudflare Agents SDK (github.com/cloudflare/agents): per-customer agent (Durable Object), realtime WebSockets for the live brief and feed, Workflows with human approval, email send/receive via Cloudflare Email Service.
- Sending on their behalf: option A customer connects Gmail/Outlook (OAuth send scope, Google app review) so pitches come from their own address and replies land in their inbox; option B send from our domain with reply-to them. Recommend A for journalist pitches, B as fallback. Needs Sam decision.

## Integrations page (Sam 04:17: existing system, not built from scratch)
- Recommend Nango (nango.dev): drop-in white-label Connect UI, per-customer connections, token refresh, API proxy, agent sessions as MCP, 1,000+ APIs, source public (ELv2), self-host on Enterprise. Pricing Oct 2026: free 10 connections; PAYG $50/mo incl credits, $0.29/connection/mo.
- Alternative: Composio (1,600+ toolkits, Hobby free 100k calls, Pro $29/mo; its brand on consent screen unless we bring our own OAuth apps).
- Either way: Gmail/Outlook send needs our own Google/Microsoft OAuth app with app review, so consent screen says PRmonster.
- Agents call connected accounts through it (send pitch from customer's Gmail, post to their LinkedIn, read replies).
- Free: Nango Cloud free tier 10 connections (build/test); free self-host = Auth+Proxy+Connect UI, no branding/webhooks/MCP, needs Docker host. Plan: build on free cloud, decide at launch.
- 04:22 free alternatives check: Composio Hobby $0 = 100k tool calls/mo, 50k triggers, unlimited connected accounts; with OUR OAuth apps consent shows PRmonster and full allowance (Composio-managed apps: 20k). Closed runtime, tokens on their cloud, SOC2/ISO. -> Recommended free start. Executor.sh (MIT, runs on Cloudflare Workers) = gateway for a team's own agents (members/invites), not customer connect UI: no fit. Open Connector (AGPL, waitlist, early): watch. Auth0 Token Vault: tokens only, no tools. Nango free self-host = fallback.

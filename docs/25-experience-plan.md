# 25 · Experience plan: pages, flow, design system

Goal: every page premium and calm, one continuous journey from first scan to paid run. No raw pages ship to the pilot.

## Design system (one source, all pages)
- Brand: Fur logo; #E8201B accent (one use per screen), #111111 ink, #FFFFFF, #0E0E0E dark, #F5F3EF paper.
- Type: editorial serif for headlines, clean sans for UI and body; strict scale (display / h1 / h2 / body / small).
- Layout: 12-col grid, generous whitespace, one headline + one sub + one CTA per section. Flat, no idle motion.
- Motion: only on input (jelly hover on the monster, soft reveal of results as they stream, 200–300 ms ease-out).
- Components (shared CSS + tiny JS, served by the Worker): header, button (primary/ghost), input, card, evidence row (claim, label chip earned/owned/paid/syndicated, source link), direction card, destination row, route board (Now / Prepare / After approval / Monitor), stepper, plan card, toast, empty/error states, skeleton loaders.
- Accessibility: WCAG AA contrast, focus rings, keyboard flow, reduced-motion, readable at 320 px.

## Page map and flow
1. Home `/` — hero (headline, sub, one field: link, name or CV), proof strip, how it works (Scan, Shape, Spread), sample brief, pricing teaser, footer. Submitting never leaves the page: the scan streams in place, then morphs into the brief.
2. Scan in progress (same page, then `/scan/:id`) — stepper of the five desks with live lines ("Reading your site…", "Checking coverage…"); skeleton of the brief fills as evidence lands. Turnstile invisible.
3. Brief `/scan/:id` — sticky mini-nav: Who you are · What exists · Your direction · Where it belongs · Your route. "Is this you?" gate first if ambiguous. Choosing a direction is the main CTA.
4. Save moment (inline sheet, not a page) — "Keep this brief" email field → magic link → `/auth/callback` returns them to the exact spot, scan already claimed.
5. Evidence pack (inline under the chosen direction, also `/scan/:id/pack`) — what you can show, outline, your-words questions with answer fields that save as you type; print/PDF.
6. Upgrade sheet — opens from the pack's "Have us run it": Starter $25 / Pro $100 side by side, what each unlocks, terms; Stripe/Paddle checkout returns to Workspace.
7. Workspace `/app` — after sign-in: your briefs, chosen direction, route board as cards that move Now → Done, approvals inbox (approve / edit / decline each draft), verified placements, settings.
8. Account `/account` — email, plan, billing portal, marketing consent toggle, delete my data.
9. Public pages — `/pricing`, `/how-it-works`, `/for/{founders,authors,artists,professionals}`, `/guides/*` (SEO), `/privacy`, `/terms`, `/contact`.
10. Emails (Resend) — same brand template: sign-in, scan ready, missing info, day 2, day 7, new opportunity, placement verified.

## Continuity rules
- One accent action per screen; the next step is always visible.
- No dead ends: every empty, error or "not enough evidence" state offers the next useful move.
- State survives: anonymous token → claim on sign-in → same brief in Workspace.
- Every number or claim on screen links to its evidence; estimates labelled.
- Page transitions via View Transitions API; header and brief nav persist.

## Build order
1. Design tokens + component sheet (one page to review all parts).
2. Home with in-place streaming scan → brief (Concept C port).
3. Brief + pack + save sheet restyle.
4. Upgrade sheet + Workspace + Account.
5. Public pages + email template.
Sam reviews each step on the live Worker before the next.

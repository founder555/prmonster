# 27 · Experience v2 build notes (2026-11-24)

What is live on prmonster.samueladu1970.workers.dev:
- Shared design system: web/ui.css + web/ui.js, served at /a/ui.css, /a/ui.js (generated into src/pages/ui.gen.ts by tools/build-ui.py; edit web/, rerun). Type: Inter 400-700, tabular numerals, no light weights (owner rule).
- Home submit: hero folds, scan card lifts, cross-document View Transition into /scan/:id#t=token (fade fallback; reduced motion skips).
- /scan/:id theatre: five desks light from real scan_events, 3D objects light per desk, live counters from evidence_items (matched facts/quotes; verified brief counts once the brief exists), real outlet domains fade in. Poll 2 s.
- Results = application workspace: app bar (subject, status, tier), tab rail (Overview, Mentions, Opportunities, Angles & Pitches, Credibility, Route), panels/tables, sticky right rail (save card for visitors, Hire your PR firm, desks by plan).
- Locking is server-side (src/lib/redact.ts). anon: identity, counts, labels, outlet domains only. free (signed in + claimed): mention map, gaps, next move, angle 1 + evidence pack, destination 1 + drafted pitch. Route board is locked for everyone until paid.
- Owners can open /scan/:id without the token (signed-in owner access).
- POST /api/scans/:id/pitch (free tier, index 0): src/agents/pitch.ts, first-person draft grounded in brief evidence ids; numbers not in cited evidence become [figure]; always status draft.
- POST /api/waitlist -> upgrade_intents (RLS on, service_role only). Payments not wired.
- Fixed: service_role lacked EXECUTE on claim_scan / scans_for_user (claims and account listing failed before).
Screens: work/ui/screens-v2/.

## v3 · /scan/:id as a press report (2026-11-24)
Owner rejected the v2 workspace ("middle page that leads to the app, don't make it look like a dashboard"). Inspiration and pick in work/ui/inspo-reveal/NOTES.md: Leakly's sample audit (finding-as-headline, blurred "more in the full report"), Stripe's annual letter (report as a document), Linear Method (centred reading column, numbered chapters).
- Shell: tab rail, right rail and tiles removed. Sticky slim header: Fur logo, subject + "Your press report", one red "Hire your PR firm" button (opens the paywall sheet).
- Cover: masthead (Press report · date · Preview/Saved), a two-tone verdict headline built only from real counts (earned mentions, places matched), one line on pages read and scan time, a 3-number ledger (earned / owned / matched).
- 01 Who we found: identity lines, confirmed link, desk log with real timings.
- 02 What already exists: earned vs owned split bar, outlet names (earned in ink, owned in grey), "Written about you" and "Yours" rows (anon: domain + label visible, line blurred, one lock line).
- 03 Where you could appear (paper band): anon gets the inline dark save card (magic link) then blurred cards with only the destination type; free gets destination 1 in full (fit, still needed, access, status, Draft my pitch, guidelines) then blurred cards for the rest + "Hire your PR firm" lock line; free also lists gaps.
- 04 Your story: free gets angle 1 (why, cites, question, evidence), the drafted pitch rendered as a letter (To, Subject, body with [brackets] highlighted, Approve and send -> paywall, Copy, Redraft), evidence pack behind one button, other angles blurred, one "Do this today" line. Anon gets a blurred angle and a blurred letter with "Save to read your pitch".
- 05 Hire your PR firm (the one dark chapter): six powers with plan tags, Starter $25 / Pro $100 cards (open the waitlist sheet), terms line, disclaimers, footer links.
- Unchanged: theatre, server-side redaction (src/lib/redact.ts), save/claim via magic link, free tier = angle 1 + destination 1 with pitch, 402 beyond, waitlist sheet. The floating save sheet now shows only while the inline save card is off-screen.
- Timestamps: the client tolerates non-ISO stamps for the report date and desk log.
Screens: work/ui/screens-v3/ (live-signedout-* from the real scan ab00ceda…; mock-free-* rendered from the same build against a mock API with a real brief, because no signed-in session was available to the headless browser).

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

# 29 · First 3 minutes — /v3 build notes (2026-11-24)

Spec: docs/28-first-3-minutes-brief.md (Sam). Served at **/v3** (home) and **/v3/scan/:id** (scan → brief). Live routes `/`, `/scan/:id`, `/account` are untouched; the only shared change is `/auth/callback`, which now returns to `/v3/scan/:id` when the claim was started from /v3 (`pm_claim.v === 3`), and otherwise behaves exactly as before.

## Inspiration (Dribbble)
150 shots from 15 searches downloaded to `work/ui/inspo-dribbble/<scene>/`, reviewed on contact sheets; picks and what each one gives are in `work/ui/inspo-dribbble/PICKS.md`.
- Scene 1: Yanalitics minimal SaaS hero (27375101) + Drift Desk freelance marketplace (27155356)
- Scene 2: Spliq select component (26544698) + Done.app workspace picker (24349450)
- Scene 3: Merit "Overnight Run Trace" (27692006) + AI Agent Tracker (26490547)
- Scene 4: Hospitality B2B editorial article (27430397) + Dinaro numbered blog list (27741919)
- Scene 5: Luxury fashion paywall (27418876) + Healthcare plan selection (27205096)

## Files
- `web/v3/index.html` — the whole flow (one page, client-routed, inline CSS/JS). Build: `python3 tools/build-v3.py` → `src/pages/v3.gen.ts`.
- `src/routes/v3.ts` — `GET /api/v3/scans/:id` (token or owner access, same `authorizeScan` as the live API).
- `src/routes/api.ts` — only exports `authorizeScan`, `accessFor`, `Authorized` (no behaviour change).
- `src/index.ts` — mounts `/api/v3` and the `/v3` page routes.
- `web/callback.html` — `/v3` return path (see above).

## How each scene is wired (no fake data)
1. **Home** — headline, one sentence, the box, the pebble drop row. Scan → `POST /api/scans` (unchanged). The box and the next screen's head share `view-transition-name: scanbox`, so the box morphs into the scan head immediately while the request runs (fallback: instant swap; reduced motion: none). Files: drop/choose says "Reading files opens soon" (file scans are not built). Example section uses the real aloya.cy scan (Sifted, HackerNoon from its strategy; the MaaS Europe 2027 call for speakers from its opportunities), each with its source link, marked as an example.
2. **Which one is you?** — shown only when the pipeline itself pauses (`awaiting_information` with `identity_candidates`). Rows → `POST /api/scans/:id/identity {pick}`; "None of these" → link field → `{url}`; "Skip" → `{skip:true}`.
3. **Firm at work** — the page polls `GET /api/v3/scans/:id` every 2 s. `feed` is built server-side from rows the Inngest pipeline already wrote: scan_events (start, quality, strategy, result) and evidence_items / opportunities as each desk persists them, one templated line per real row with its source domain and favicon. Only `matched` facts with an exact passage are used about the person; comparables are labelled as how an outlet covers *people like you*; caps keep it to ~16 lines; ids are content hashes so retried desk rows never duplicate a line. When several rows land at once they are shown one per 650 ms (presentation pacing of completed rows, no typing effect). Progress: "Researching · Shaping · Matching" from the event stages; elapsed clock; after 90 s the sub-line says in plain words what is slow. Teaser: the first named opening found; the server sends only its length until the brief is ready, then the name (unblur). Sign-in: after the 3rd line, an inline sheet ("Save your brief — we'll keep working.") → `POST /api/auth/start` (magic link, unchanged). The page polls `/api/me` every 3 s; when the link is opened in the same browser it claims the scan and carries on in place.
4. **Press brief** — shaped on the server (`shapeBrief`): headline = the subject's own sentence from their own page (linked); readiness sentence from five checks counted from sourced rows (own site, public profile, proof of work, coverage by others, something dated in the last year); angles = strategy directions with their evidence links; destinations = strategy destinations, 1–2 in full (why, what they need, "Good fit" when ≥2 cited sources else "Stretch"), 3–5 named but locked (text never sent); what's missing = the failed checks (max 3) with a fix; first move = strategy next_move + pitch preview (first two paragraphs, ≤260 chars, evidence-id brackets stripped) — if no pitch exists yet the page calls the existing `POST /api/scans/:id/pitch {index:0}` and shows "Your Writer is drafting…". Anonymous viewers get only the header + readiness and the save sheet.
5. **Upgrade** — sheet opened by "Approve and send" or a locked destination. Starter preselected, Pro "for founders who want weekly press pushes", honest line, "Keep using Free". Submit → existing `POST /api/waitlist` (`upgrade_intents`); confirmation says payments open shortly.

States designed: starting, rate-limited / network error (long-name screenshot), expired link (404), scan stopped/failed/expired, nothing found ("We couldn't find much public about you yet — that's exactly what we fix. Tell us about you." + link field that starts a new scan), drafting pitch, pitch unavailable, anon brief (locked), reduced motion.

## Verification
Screens in `work/ui/screens-v5/` (1440×900 and 375×812): home, identity, feed (live and recorded-state), sign-in sheet, brief, upgrade, states. Real end-to-end runs in `e2e-1440/`, `e2e-375/`, `e2e-final-1440/`. Magic links minted server-side (Supabase admin generate_link) — no email used; `/api/auth/start` stubbed only inside the test browser.

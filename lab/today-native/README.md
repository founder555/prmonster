# Today, native feel (lab, 2026-12-05)

Sam, 5 Dec: "I want it to feel native not like a website." Concepts A, B and C in `lab/today-concepts/` read like web pages (long paragraphs, serif headlines, page flow). This folder redraws the pick (A, Morning briefing, with B's inline open item) as a phone app screen, light mode, using the rules in `docs/plans/39-app-complete.md` section 3a.

| Shot (390x844 @3x) | What it shows |
|---|---|
| `shots/1-today.png` | Today: small wordmark and workspace switcher in the nav bar, large title, compact status header (team on, next run), pull to refresh hint, top story, Ready for you with the first item open inline (B), then rows |
| `shots/2-today-sheet.png` | Today with the bottom sheet open on the Made In Cyprus Podcast guest request: the email in short blocks, the one line only Sam can write, Approve, Edit, Skip (Skip asks why: not a fit, not now, already there, other) |
| `shots/3-review.png` | Review: large title, segmented control by kind, grouped lists in route order (listings, programs, emails), Approve ready for bulk within a kind, a ready row mid swipe showing Approve, pull to refresh spinner |
| `shots/4-needs-you-step.png` | Needs you step kit for a Product Hunt style manual step: why, step 2 of 5, copy buttons per field, open the site in your own browser, Done with link, I can't do this, Remind me tomorrow. No tab bar (pushed screen) |
| `shots/5-today-scrolled.png` | Today scrolled: the large title has collapsed into the translucent nav bar |

Real data: Aloya CY's Review items drafted 27 and 28 Nov (`lab/concepts/app1/data/review.json`): software.gallery showcase (1 gap), PWA Directory listing form (ready), IDEA Innovation Center 12th Cycle (4 gaps, closes 12 Feb 2027), Made In Cyprus Podcast guest request (1 gap), in-cyprus newsroom email (1 gap). The Cyprus Tech Ecosystem Map item is shown as already sent, as in the earlier concepts.

Illustrative (marked on screen): the top story (TechIsland submission sent Thursday), the Since yesterday feed, and the whole Product Hunt step. Nothing has been submitted for Aloya yet (`SUBMISSIONS_LIVE=false`) and Aloya has no Product Hunt item; the step reuses the software.gallery name and tagline to show the kit.

Lab only: the status bar (9:41) and home indicator are drawn so screenshots look like the phone; on a real phone they are the system's, and the layout uses `env(safe-area-inset-*)`. Behaviour in `native.js`: large title collapse, pull to refresh, swipe rows (right approves only when nothing is missing, otherwise opens the item; left skips), sheet open and close, copy with a toast.

```
python3 build.py   # writes today.html, review.html, step.html from one kit (native.css, native.js)
python3 shot.py    # shots/*.png at 390x844 @3x, first screen only; reports overflow and clipped text
```
Needs `pip install playwright && python3 -m playwright install chromium`. Inter (SIL Open Font License) is served from `font/` as the fallback for SF Pro, so Linux screenshots use Inter; iPhones render SF Pro. Favicons in `img/` are the places' own icons; the wordmark is `lab/brand/logo/prmonster-logo-transparent-onlight-600.png`.

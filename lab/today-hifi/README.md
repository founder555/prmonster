# Today, hi-fi pass (lab, 2026-12-05)

Sam, 5 Dec, on `lab/today-native/` (076f9f8): "You're getting there but these look basic. We need hi fi, hq premium UI CLEAN." This folder is a craft pass on the same four screens: same structure, same content, same Aloya data. Not a new concept.

| Shot (390x844 @3x, flat app screen) | What it shows |
|---|---|
| `shots/1-today.png` | Today: wordmark and workspace switcher, large title with the date, status module with the real mascot (blinks, looks around, breathes), pull to refresh hint, top story, Ready for you with software.gallery open inline, then the rest |
| `shots/2-today-sheet.png` | Today with the Made In Cyprus Podcast guest request open in a bottom sheet; the screen behind steps back as on iOS |
| `shots/3-review.png` | Review: segmented control, lists by kind in route order, Approve ready, the PWA Directory row mid swipe, pull to refresh indicator |
| `shots/4-needs-you-step.png` | Needs you step kit for Product Hunt: step 2 of 5, copy fields, open in your own browser, Done with link, I can't do this, Remind me tomorrow |

## The rules this pass holds to

- One 4pt grid. Every size, gap, radius and line height in `hifi.css` is a multiple of 4 (hairlines excepted). 16px screen inset, 32px text inset for section headers and footnotes, 12px group radius, rows 64px (52px single line), buttons 44px inline and 48px pinned.
- Type: Geist (Vercel, SIL Open Font License), self hosted in `font/`. Weights 400 to 700 only, never thin or light. Tabular figures everywhere. Scale: title 28/36 bold, sheet title 20/28, body 16/24, row title 16/20 medium, detail 14/20, labels 13/16 semibold, footnotes 13/20, tab labels 11/12. Secondary text is #55555C (7.4:1 on white) and tertiary #6B6B73 (above 4.5:1 on both surfaces), so small text stays readable for older eyes.
- Near monochrome. PRmonster red (#E8201B) only on the primary button, the swipe Approve, Approve ready, and what the customer must act on (Only you can write this, 1 to fill, the current step, Answer). Active tab, progress and done steps are ink, not red.
- Flat. No drop shadows and no lifted cards: white groups with a 0.5px hairline on a #F6F6F7 surface. The segmented control thumb is flat with a hairline.
- Only you can write this is no longer a pink block: a red label with a Phosphor pencil, the question in body text, and a real input field.
- Buttons are solid and firm: one red primary per screen, a white hairline secondary, text buttons for the rest. The inline primary is no longer full width.
- The mascot on Today's status is the real PRmonster monster (`lab/brand/icon/prmonster-monster-512.png`), not a redraw. `monster.py` cuts it into layers (body with the outline defringed, eyeball with the iris area filled from its own pixels, iris, an eyelid made of its own fur) so the eye can blink twice in a 6 s loop, glance at the text and around, while the body breathes and sways by 2px. 52px on a 76px row. `prefers-reduced-motion` stops it on the open eye. `clip.py` steps the loop frame by frame into `shots/monster-status.mp4` (h264, 1170x780, 6 s, 30 fps) and `.gif`.
- Icons: Phosphor (MIT), regular weight, fill for the active tab, inlined from `icons/`.
- Logos: each place's own mark from its own site, never a letter tile. Aloya CY (aloya.cy favicon), software.gallery (its own squircle mark, icon.svg), PWA Directory (the install marque from its own header, not its letter favicon), Made In Cyprus (the show's own cover art from its Apple Podcasts listing, host Martin Zarian), IDEA Innovation Center (ideacy.net logo, 750px), TechIsland (the sun and waves logo SVG from thetechisland.org), in-cyprus (en.philenews.com icon), Product Hunt (its own icon). `assets.sh` fetches them again.
- Content as in 076f9f8. One wording move: the sheet header joins "Guest request" and the show line into one detail line so the whole email fits above the action bar.

Real data and illustrative lines are unchanged: Aloya CY's Review items drafted 27 and 28 Nov (`lab/concepts/app1/data/review.json`). The top story, Since yesterday and the whole Product Hunt step are illustrative and marked on screen. Nothing has been submitted for Aloya yet (`SUBMISSIONS_LIVE=false`).

Lab only: the status bar and home indicator are drawn so the screenshots look like the phone; on a phone they are the system's.

```
bash assets.sh .   # logos, font, icons
python3 monster.py # mascot layers into img/ (numpy, opencv-python-headless)
python3 build.py   # today.html, review.html, step.html from one kit (hifi.css, hifi.js)
python3 shot.py    # shots/*.png at 390x844 @3x; reports overflow and clipped text
python3 clip.py    # shots/monster-status.mp4 and .gif
```

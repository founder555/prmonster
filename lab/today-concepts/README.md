# Today concepts (lab, 2026-12-05)

Sam, 03:21 EET: "I don't like the UI for the today page." Three different ideas of what Today is for, static HTML in the app's light style (Plus Jakarta Sans, white, ink, one red for what the customer can act on), built from Aloya CY's real records: brief v6 (score 35, 4 open questions), the Pitch Desk drafts of 28 Nov (software.gallery showcase listing, Made In Cyprus Podcast guest request, IDEA Innovation Center 12th Cycle application, Cyprus Tech Ecosystem Map listing), and the brief's plan places (Cyprus Startup Directory, in-cyprus, Cyprus Mail). Field text and gap counts come from `lab/concepts/app1/data/review.json`.

Illustrative, not real events: "submitted to the Cyprus Tech Ecosystem Map on Thursday, checking it is live" and the 06:00 feed lines show Today as it will read once Phase 2 (Submission Desk live) runs. Nothing has been submitted for Aloya yet (`SUBMISSIONS_LIVE=false`).

| File | Idea | Today is for |
|---|---|---|
| `a-briefing.html` | **A. Morning briefing** | The firm reporting to its client: one headline about the most important thing that happened, the items ready for approval with one button, the one step only the customer can do, what the team did since yesterday, and what is coming up. Reads like the Front Page emails. |
| `b-decisions.html` | **B. Decisions** | Getting through today's decisions: the first item open in full (fields, the one gap only the customer can fill, Approve), the rest queued on the left with a time cost. Today becomes Review's front door. |
| `c-ladder.html` | **C. The ladder** | Showing progress: every place on the route ladder (listings, showcases and programs, podcasts and articles, journalists last) with a track Drafted, Approved, Sent, Live, and where each one waits. |

**Pick: A, Morning briefing**, with one idea borrowed from B (when only one item waits, it opens inline on Today).
- It answers the question a client asks a PR firm every morning ("what happened, and what do you need from me?") in that order, which is the plot in VISION §1. B answers only the second half and duplicates Review; C answers only "where are we" and turns Today into a dashboard, which Sam's visual rules (no stat boards) push against.
- It degrades honestly. With nothing live and nothing waiting, A still has a true headline ("Your team checked 2 new places this morning") and never needs a fake number. C looks empty and broken until items move; B is blank when the queue is empty.
- It carries the needs-you steps (sign-ins, files, deadlines) as their own short block, which the manual-step flow in plan 39 needs.
- It is continuous with the approved Front Page email: the email says the same thing as the screen, so the customer recognises one voice.
- C's track is still worth building: it becomes the row in Out the door and the place row in Places.

Build and screenshots
```
python3 build.py      # writes the three HTML files from one shell (rail on desktop, bottom tabs on phone)
python3 shot.py       # shots/<name>-390.png (390x844 @2x, first screen), <name>-390-full.png, <name>-1280.png, board.png
```
Needs `pip install playwright && python3 -m playwright install chromium`. The font is served locally from `font/` (Plus Jakarta Sans, SIL Open Font License) so screenshots do not depend on Google Fonts. Favicons in `img/` are the places' own icons (Google s2 favicon service); the Aloya mark is aloya.cy's own favicon.

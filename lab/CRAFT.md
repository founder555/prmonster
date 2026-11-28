# UI craft rules (written before Orbit v2, 2026-11-25)

Why: Sam says concepts are good but my UI is generic and "vibe coded". These are the checks every screen passes before it goes out.

1. Grid: 8px spacing scale only (4, 8, 16, 24, 32, 48, 64). Every edge snaps to a column; measure in screenshots.
2. Type: exactly three sizes per screen (32 display serif, 17 body, 13 meta) and two weights (400, 600). Wordmark exempt. No 11-12px grey labels.
3. Colour: paper #F5F3EF, ink #111, one grey (ink at 55%), red #E8201B only for what the user can act on or what matches them.
4. Every element must carry information. No legend if the encoding can be read in place; no decorative icons; favicons only where they identify a publisher.
5. Lines: a line exists only if it separates two things that would otherwise merge, or carries meaning (a thread of evidence). No boxes around content.
6. Motion: one easing family (cubic-bezier(.2,.7,.1,1) for entrances, springs for physics), entrances 400-600ms, nothing loops except the slow orbit, which stops for reduced motion and while hovering.
7. Text sits on the baseline grid; labels never collide (place on the outer side of their node, flip by side).
8. Empty space is either a margin from the scale or the subject of the screen. No dead half-filled panels.
9. Audit: screenshot at 1440x900, 1280x720, 390x844; zoom 2x into every label cluster before sending.

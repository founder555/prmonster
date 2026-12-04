# Email concepts, round 2 (lab only, 2026-12-04)

Sam on round 1 (`feat/email-brand` e3f05e5): "Looks too basic. Please redesign better concept." Three concepts, each on one
PR-specific idea. Nothing in `src/` uses these yet; the live templates are unchanged. Pick one, then it replaces
`src/lib/email-layout.ts` for every email (sign-in, paid sign-in, brief ready, digest, Novu body).

- **A. The Front Page**: every email is the day's edition of a paper about the customer. Masthead (real wordmark between a
  heavy rule and a thin-thick rule), dateline ear, each draft is a story (red kicker = where it goes, serif headline = the
  story), lead plus two columns with a column rule, the furry monster as the columnist photo "From the editor's desk".
  Sign-in is the "Stop press" edition.
- **B. The Release**: every email is a press release from your PR team. The embargo line is the product rule:
  "Embargoed until you approve". Numbered items, mono wire labels, a red notary seal (flat monster upright inside a ring of
  mono text), the `###` end mark and an "About PRmonster" boilerplate taken word for word from the live site. Sign-in seal
  reads "For the addressee only".
- **C. The Desk Note**: every email is a memo on agency letterhead. "Memo." in the serif, TO / FROM / DATE / RE grid, the
  team's photo (the furry monster) clipped to the sheet with an ink paper clip, drafts as an unticked checklist, signed
  "Your PR team".

Shared: one red full stop per headline (brand rule), 8px spacing, Newsreader 600 / 400 italic, Plus Jakarta Sans 400/600,
IBM Plex Mono 500/600 with Georgia / Arial / Courier New fallbacks (Outlook forced to them), light only, flat (no shadows),
table based, inline CSS, 600px, VML button for Outlook, every image flattened on its own background with alt text.

Build: `python3 lab/email/concepts/build-assets.py` (PNGs in `img/`, drawn from `lab/brand`; fonts in `fonts/` are SIL OFL),
then `node --experimental-strip-types lab/email/concepts/concepts.ts` (HTML in `out/`, images as `cid:<file>`).

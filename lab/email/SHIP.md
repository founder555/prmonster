# Front Page emails: ship steps (prepared 2026-12-04, NOT run)

Branch `feat/email-front-page` (off `feat/email-concepts`, which is off `feat/email-brand`). Previews only: nothing deployed,
nothing merged into `feat/app-build`, Novu untouched. Run these only after Sam says yes.

## What changes
- One shared layout `src/lib/email-layout.ts`: Concept A "The Front Page" made to read as an email (research in
  `lab/email/RESEARCH-front-page.md`). Compact masthead (140px wordmark, dateline, thin-thick rule), red edition kicker,
  one serif headline with the red full stop, one or two sentences, one red button near the top (VML in Outlook), small
  print, a stacked list of drafts in the digest (max 5, then "And N more on your Review page."), a 24px monster sign-off,
  a small grey footer. 560px content inside 600px, table based, inline CSS, light only, flat, text first.
- Editions and headlines:
  | Email | Source | Edition | Headline |
  |---|---|---|---|
  | Sign-in link | `src/lib/mail.ts` signInEmail (from `src/lib/auth.ts`) | Stop press | Your sign-in link is here. |
  | Sign-in after payment | signInEmail + PAID_LINE (`src/routes/paid.ts`) | Extra | Your payment went through. |
  | Brief ready | `src/lib/notify.ts` readyEmail | First edition | Your press brief is ready. |
  | Fresh brief link | readyEmail(fresh) | Reprint | A fresh link to your brief. |
  | Approval digest (Resend fallback) | `src/lib/approval-notify.ts` digestEmail | <subject name> edition | Three drafts wait for your yes. |
  | Novu `approval-needed` body | `lab/email/novu-approval-needed.html` (from `tools/email-preview.ts`) | <subject name> edition | same, in Liquid |
- Subjects and plain-text parts are unchanged. `PAID_LINE` lost its expiry sentence (the expiry now sits under the button).
- The dateline is the send day in Europe/Nicosia (digest: the owner's zone); the Novu body uses Liquid `"now" | date` (UTC,
  same day at a 09:00 local send).
- Images: `/a/email-masthead-v2.png` (280x46, shown 140x23) and `/a/email-monster-editor-v2.png` (48x48, shown 24x24),
  flattened on the newsprint colour #F5F3EF, in `src/pages/email-assets.gen.ts` (`python3 tools/build-email-assets.py`).
  The v1 PNGs stay served. The `/a/:name` route already reads `emailAssets` (round 1), no route change needed.

## Order (images must be live before any Front Page email goes out)
1. Merge or cherry-pick `feat/email-front-page` onto the branch that deploys (today `feat/app-build`). It carries
   `feat/email-brand` and `feat/email-concepts` with it (concepts are lab only).
2. `npm run typecheck` and at least `tsx test/email-layout.test.ts`, `tsx test/questions.test.ts`, `tsx test/paid.test.ts`,
   `tsx test/autodraft.test.ts`, `tsx test/novu.test.ts`.
3. Deploy the Worker the usual way (`npx wrangler versions upload` then `versions deploy`), note the version and the rollback id.
4. Check the images answer 200 image/png:
   `curl -sI https://prmonster.stauniverse.tech/a/email-masthead-v2.png` and `.../a/email-monster-editor-v2.png`.
5. One real sign-in to founder@stauniverse.tech from the live site; check masthead, monster and button in Gmail web + iPhone.
6. Novu (below), Dev first, then promote to Prod.

## Novu `approval-needed` (Dev, then Prod)
Workflow `approval-needed`, one email step `approval-email`, editorType `html`. Dev workflow _id `6b130491a1a77a6994bba642`,
Prod _id `6b130615cdc355060c9b9e1b`. Keep the subject as it is:
`{{ payload.items | size }} {% if payload.items.size == 1 %}item{% else %}items{% endif %} waiting for your approval`.
Only the body changes, to `lab/email/novu-approval-needed.html` (Liquid on payload.items[].title, payload.items[].kind,
payload.link, payload.subjectName; same payload as today, no code change in `src/lib/novu.ts`).
Before uploading, re-check the Liquid: `NODE_PATH=<dir with liquidjs> node tools/novu-liquid-check.mjs` (renders 1, 3, 7
and untitled-item payloads). In the Novu preview, confirm the dateline renders (Novu's Liquid `date` filter on "now").

Dashboard route: eu.dashboard.novu.co > Development > Workflows > Approval needed > Email step > HTML editor > paste the file >
Save > Preview with payload `{"subjectName":"Aloya CY","link":"https://prmonster.stauniverse.tech/app/review","items":[{"title":"Pitch to Cyprus Mail: Test","kind":"outreach"}]}`
> Test send to founder@stauniverse.tech > then "Sync to Production" and confirm in Production.

API route: `tools/novu-update-approval-body.sh` (prepared, not run). It GETs the workflow, swaps only
`steps[0].controlValues.body`, PUTs it back, and saves the old body first. Needs the Dev secret key for Dev and the Prod key for
Prod (vault has "Novu secret key PRmonster prod"; a Dev key is not in the vault yet).

Rollback: the script saves `novu-approval-needed.<env>.before.json`; PUT that file back. Worker: `wrangler rollback <previous version>`.

## Open points for Sam
- No unsubscribe or notification-settings link yet; the digest footer only says "You get this once a day while drafts wait
  for you." `approval_prefs.cadence = off` exists in the DB but has no UI.
- Novu free tier still appends its own "Powered by Novu" footer under our layout.
- HANDOFF rule 15 (mascot only as favicon/app icon) has an email exception, per Sam 2026-12-04. Add a line to HANDOFF when shipped.

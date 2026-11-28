# lab: design concepts and the prmonster-lab Worker

Source for `prmonster-lab`, the Cloudflare Worker that serves static design concepts for Sam to review (A/B/C concepts per screen). It never touches the live `prmonster` Worker, its database or its secrets: every page is static HTML with fixture data, and API calls are mocked in the page.

| Path | What |
|---|---|
| `worker.js` | The deployed lab Worker (about 3.4 MB: fonts and page HTML are inlined). Pages live in `PAGES`; each concept builder owns one block between markers such as `/*ONB-START*/ ... /*ONB-END*/`, `/*PITCH-START*/`, `/*SUBDESK-START*/`, `/*APP0-START*/`, `/*APP1-START*/`, `/*Q27-START*/` |
| `wrangler.toml` | Worker config (`prmonster-lab`, workers.dev only, no bindings, no secrets) |
| `CRAFT.md` | The craft bar the concepts are held to |
| `alive/` | First "alive" scan-theatre concepts (orbit, galley, tuning) and their Python builders |
| `concepts/<name>/` | Builders per screen: `scan7` (scan screen), `signin7` (sign-in gate), `confirm7` (Confirm screen), `brief7`/`brief8` (brief and actions), `onboard` (post-payment onboarding), `subdesk` (Submission Desk plan), `dedupe` (ready-email dedupe shots), `pitch` (Pitch Desk review), `app0` (app concepts A/B/C, rejected 2026-11-28 as too basic), `app1` (app shell, /app-brief, final /review and its concepts /review-1..3) |
| `brand/` | Brand kit subset: README (colours, rules), logo PNGs, icons up to 512 px. The 1024 px icons, social and web sets stay in the project workspace (kit is 11 MB) |

Notes
- Builders were written in Hark's workspace layout (`work/ui/<name>/build.py` writing into `work/ui/alive/lab/worker.js`). To rerun one here, point its path constant at `lab/worker.js`. `shot.py` scripts take screenshots with Playwright and read any proxy from `HTTPS_PROXY`.
- Fixture data is Aloya CY (Sam's company) and Tally test data. One fixture of a real third-party scan was neutralised (`[real public person]`, example.com). Non-founder email addresses in fixtures are `[email redacted]`.
- Screenshots (`shots/`, `*.png`), recordings and files over 1 MB were not copied.

## Deploy
```
cd lab
export CLOUDFLARE_ACCOUNT_ID=<CLOUDFLARE_ACCOUNT_ID>   # your own account
export CLOUDFLARE_API_TOKEN=...                        # a token with Workers Scripts edit
npx wrangler deploy --no-bundle
```
`--no-bundle` is used because bundling the 3.4 MB file was slow. Pages are then at `https://prmonster-lab.<your-subdomain>.workers.dev/<page>` (for example `/onboard-a`, `/pitch-review`, `/submission-plan`, `/app-a`). Paths under `/a/` are proxied to the live site for shared assets.

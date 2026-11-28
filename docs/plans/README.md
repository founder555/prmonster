# docs/plans: research, plans and infra log

A snapshot (2026-11-28) of the planning documents written while PRmonster was built in Hark's project workspace, copied here so the handoff is self-contained. They are history and reasoning, not the source of truth for the code: when a plan and `src/` disagree, the code and [../HANDOFF.md](../HANDOFF.md) win.

| Files | What |
|---|---|
| `00`-`16` | Round 1 and round 2 research: feeds, competitors and risk, agent stack, SEO/data tools, the PRBot teardown, open source, agent fleets, earned media, journalist trust, data stories, voice capture, channels, free compute, growth, intelligence, business and legal |
| `17-master-plan-v2.md`, `21-master-plan-v3.md` | Master plans after each research round |
| `18-starouter.md` | StaRouter (Sam's OpenAI-compatible model router) and how the Worker calls it |
| `19-blind-spots.md`, `19a-channel-map.md`, `19b-blind-spots.md` | Blind-spot reviews and the channel map |
| `20-lovable-package-review.md`, `22-build-here-plan.md` | Review of the Lovable package and the decision to build here |
| `23-foundation-plan.md`, `24-scan-to-paid-plan.md` | Foundation and scan-to-paid plans |
| `30-onboarding-plan.md`, `31-stripe-review.md`, `32-app-plan.md` | Onboarding backend plan, Stripe billing review, app plan |
| `33-app-blueprint.md` | The full app blueprint (approved 2026-11-27); summarised in HANDOFF section 8 |
| `round2-findings-raw.md` | Raw round 2 findings behind 17-21 |
| `INFRA-LOG.md` | Scrubbed snapshot of the infra and build log (newest entries at the bottom) |

Already in `docs/` (not duplicated here): `24`-`29` experience docs, `28-first-3-minutes-brief.md` (governing UX spec), `33-foundation-phase1.md`, `foundation-plan.md`.

## What was scrubbed (the repo is public)
- Cloudflare account and zone ids, the Supabase project ref, Stripe test ids and vault entry ids are replaced with placeholders such as `<CLOUDFLARE_ACCOUNT_ID>`, `<SUPABASE_PROJECT_REF>`, `<STRIPE_PRICE_ID>`. Secrets were never in these files; they are named only by env var.
- Real third-party people whose sites were used as test scans are written as `[real public person]`; their handles, sites and full scan ids are removed. Company test subjects (Aloya CY, which is Sam's company, Tally, Plausible) are kept.
- Email addresses other than the founder's are redacted or described.

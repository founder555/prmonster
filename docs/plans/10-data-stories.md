# L10–L12: Original Data, Surveys & Data-Journalism Assets
*Research 19 Nov 2026. Goal: give every client a newsworthy original-data angle (Muck Rack SoJ 2026: 40% of journalists want original data) using free/OSS-first tooling. Status: COMPLETE (L10–L12).*

**Why this layer:** Muck Rack State of Journalism 2026: 40% of journalists want original data in pitches (see round2 L7). PRBot answers requests; it never *creates* a story. A "data desk" that turns open statistics + a client's own anonymised data into an exclusive angle makes the client the *source*, not one of ~42 responders.

---

## L10 — Original data generation (open data + client first-party data)

### Source table (verified 19 Nov 2026 unless marked)
| Source | Access | Licence / commercial reuse | Status / gotchas | URL |
|---|---|---|---|---|
| **Eurostat** | Free REST: Statistics API (JSON-stat 2.0, CORS), SDMX 2.1 & 3.0, Catalogue (TOC), Async; no key. Updated twice daily 11:00 & 23:00 CET | Data reusable commercially "provided the source is acknowledged" (Commission Decision 2011/833); editorial content CC BY 4.0. **Exceptions:** data for non-EU/EFTA/candidate countries (e.g. US, JP, CN) and some CH/LI/AT trade data are *non-commercial only*; modified data must say so + Eurostat non-responsibility disclaimer. Cite by dataset DOI + access date | **Tested live.** No versioning of past data (snapshot what you publish). **HICP moved to ECOICOP v2 in 2026:** old `prc_hicp_manr` is frozen at 2025-12; use `prc_hicp_minr` (to 2026-10, updated 18 Nov 2026). TOC lists ~12.4K datasets | https://ec.europa.eu/eurostat/web/user-guides/data-browser/api-data-access/api-introduction · https://ec.europa.eu/eurostat/help/copyright-notice |
| **ECB Data Portal** | Free SDMX 2.1 REST (`data-api.ecb.europa.eu`), no key | ECB disclaimer & copyright page (not opened; reuse with source attribution is customary — **unverified**) | Tested live (EXR series). Rates, credit, bank lending, payments — strong for fintech clients | https://data.ecb.europa.eu/help/api/overview |
| **OECD Data Explorer** | Free SDMX REST `sdmx.oecd.org/public/rest` (NSI v10.11.8), no key | **CC BY 4.0** for content published from 1 Jul 2024 ("any purpose"); cite as OECD (year), Title, URL | Tested live (dataflow list) | https://www.oecd.org/en/about/terms-conditions.html |
| **World Bank** | Free Indicators API v2 (`api.worldbank.org`), no key; `wbgapi` (MIT) | **CC BY 4.0** default + mandatory mediation/arbitration clause; some sets ODbL or custom; microdata under restrictive Research License (no redistribution) | API timed out from sandbox twice today — add retries/caching | https://datacatalog.worldbank.org/public-licenses |
| **Our World in Data** | Chart Data API: append `.csv` / `.metadata.json` to any grapher URL; no key | OWID-produced data & charts **CC BY**; most data is third-party (check each provider). **Grapher code is no longer MIT** — now a custom licence, reuse needs written permission (old MIT versions stay MIT) | Tested live (`/grapher/life-expectancy.csv?country=CYP`). Live or archived iframe embeds | https://ourworldindata.org/faqs |
| **data.europa.eu** | Free search API `data.europa.eu/api/hub/search/` + SPARQL; no key | Per dataset (mostly CC BY / national open licences) | Tested live: "cyprus" → 10,699 datasets. Good discovery layer across 36 national portals | https://data.europa.eu |
| **CYSTAT (Cyprus)** | **PxWeb API** `cystatdb.cystat.gov.cy/api/v1/en/8.CYSTAT-DB`, no key | Not opened — **verify** licence (likely Cyprus open-data licence / attribution) | **Tested live** (topic tree returns JSON). Home-market edge: no PR tool mines CYSTAT | https://cystatdb.cystat.gov.cy |
| **ONS (UK)** | Beta API `api.beta.ons.gov.uk/v1`, "open and unrestricted — no API keys"; filter → CSV/XLSX | **Open Government Licence v3.0** | Beta: "occasionally breaking changes"; has an endpoint-retirement guide | https://developer.ons.gov.uk/ |
| **US Census API** | Free; key required (no-key call now redirects to `missing_key.html`) | US federal data, public domain (customary; not opened) | Tested: key enforced. Low priority (EU/UK first) | https://api.census.gov |
| **FRED** | Free with API key; FRED now also ships an **official MCP connector** | API ToS: many series are **third-party copyrighted** (search "copyright"); must show "This product uses the FRED® API but is not endorsed or certified by the Federal Reserve Bank of St. Louis"; may not replicate FRED's UX; your users must be bound by FRED ToS; St. Louis Fed can terminate anytime | Use only public-domain series in published packs | https://fred.stlouisfed.org/docs/api/terms_of_use.html |
| **Google Dataset Search** | **No official API** (third-party SERP APIs e.g. SearchAPI.io resell it) | Per dataset | Returned **zero results for ~24 h on 16 Oct 2026** (SERoundtable); since Nov 2025 Dataset schema is used only by Dataset Search, not Google Search. Treat as optional discovery, not a dependency | https://www.seroundtable.com/google-dataset-search-broken-42315.html |

### OSS libraries (PyPI, checked 19 Nov 2026)
| Library | Version | Licence | Use |
|---|---|---|---|
| `sdmx1` | 2.28.0 | Apache-2.0 | One client for Eurostat, ECB, OECD, ONS/ILO/IMF SDMX endpoints (maintained fork; `pandasdmx` 1.10 is older) |
| `eurostat` | 1.1.1 | MIT | Simple Eurostat pulls |
| `pyjstat` | 2.4.0 | Apache-2.0 | JSON-stat ↔ pandas |
| `wbgapi` | 1.0.14 | MIT | World Bank |
| `opendp` | 0.16.0 | MIT | Differential privacy for client first-party aggregates |
| `smartnoise-synth` | 1.0.8 | MIT | DP synthetic tables (for demo data / sharing raw-ish tables) |
| `anonymeter` | 1.1.0 | Clear BSD | Measures re-identification risk (singling-out, linkability, inference) — matches EDPB/Art 29 anonymisation criteria |
| `sdv` (Synthetic Data Vault) | 2.2.0 (6 Nov 2026) | **BUSL-1.1 — not OSS**; avoid in a commercial SaaS without a licence | — |

### How a "data story" gets made automatically (pipeline)
1. **Beat → indicator map:** each client gets 10–30 relevant series (e.g. Cyprus fintech: ECB lending rates, Eurostat digital-payments, CYSTAT business register).
2. **Release watcher:** poll Eurostat TOC "last update" column (twice daily) + ONS/CYSTAT; when a mapped series updates, run the story detectors.
3. **Story detectors (deterministic, not LLM):** record high/low, rank change among EU-27, first time above/below EU average, biggest YoY mover, gap closing/widening, Cyprus-vs-Greece-vs-Malta comparison, per-capita re-cut, client-sector cut.
4. **Newsworthiness score:** magnitude × novelty (not already covered — check GDELT/news for the same number) × proximity (journalist's geography/beat) × timeliness.
5. **LLM writes only the framing**; every number is a bound variable from the dataset with its DOI + access date; fabrication guard from 09 blocks unbound numbers.
6. **Expert reaction:** the client records a 30-second voice note on "why this matters" → the quote (L2 voice-capture wedge).
7. **Output:** data pack (L12) + pitch to journalists whose beat matches.

### First-party (client) data
- Aggregate first, then DP noise (`opendp`) on small cells; suppress cells <10 (common statistical-disclosure rule — ONS/Eurostat use similar thresholds; **exact threshold unverified**); run `anonymeter` before publication; keep a methods note.
- GDPR: truly anonymised aggregates fall outside GDPR (Recital 26), but the *processing* to create them needs a lawful basis and a DPA with the client (Hark is processor).
- Typical client stories: "median invoice payment delay in Cyprus SMEs", "% of bookings from X country", "price index for Y", built from the client's own anonymised records — exclusive by definition.

### Implications
- Every source the EU/UK wedge needs is **free, keyless (except FRED/Census) and commercially reusable with attribution** — data cost ≈ €0; the cost is engineering and editorial checks.
- Licence engine is mandatory: Eurostat non-EU rows, FRED copyrighted series, World Bank microdata and OWID third-party series must be filtered *before* a chart ships.
- Snapshot every dataset version used (Eurostat keeps no history) so a journalist's fact-check months later reproduces the number.

### Novel features (≥3)
1. **"Release-day newsjacker":** the minute Eurostat/ONS/CYSTAT publishes a series a client's beat cares about, auto-detect the angle ("Cyprus now has the EU's 3rd-highest X"), get a 30-s expert voice reaction, and pitch matched journalists the same morning — turning official releases into client quotes. No PR tool joins statistical release calendars to expert reactions.
2. **Reproducible-number receipts:** every stat in a pitch carries a link to a frozen, hashed snapshot of the exact query (dataset DOI, filters, access time) + one-click "re-run" — answers journalists' "I can tell if you use AI" distrust with verifiable provenance (pairs with 09 Proof Card).
3. **Licence-aware chart compiler:** automatically drops or flags rows that cannot be reused commercially (Eurostat non-EU, FRED ©), writes the exact required credit line ("Source: Eurostat, DOI…, accessed…; modified by…"), and refuses to ship otherwise.
4. **Privacy-safe client data index:** clients connect a CSV/DB; the system publishes a recurring branded index (e.g. "Cyprus SME Late-Payment Index") with differential privacy + anonymeter risk score in the methodology box — a repeatable earned-media asset journalists cite monthly.
5. **Small-country angle finder:** for Cyprus/Malta/Baltic clients, auto-generate "where we rank in the EU-27" and "vs Greece" cuts — local press (Cyprus Mail, Phileleftheros, Kathimerini Cyprus) loves rankings and nobody produces them systematically (editorial judgement, not measured).

*L10 saved 19 Nov 2026.*

---

## L11 — Surveys & polls (cheap human panels, OSS tools, synthetic respondents, press standards)

### Panels & survey tools (verified 19 Nov 2026 unless marked)
| Tool | Type / licence | Free tier | Price | Status / notes | URL |
|---|---|---|---|---|---|
| **Prolific** | Human panel, pay-as-you-go, API + **MCP** | No subscription; free signup | Participant reward (min **£6/$8 per hour**, recommended £9/$12) + platform fee **42.8% corporate** (33.3% academic/non-profit). Worked example: 5-min survey at £9/h = £0.75 + fee ≈ **£1.07/response → ~£1,070 per 1,000 UK responses** | 300K+ active participants, 40+ countries, strong US/UK/EU; "Protocol" 40+ identity/behaviour checks. Opt-in (non-probability) — must be disclosed as such. Cyprus depth **unverified** (likely thin) | https://www.prolific.com/pricing |
| **Pollfish (Prodege)** | Human panel DIY | Free account, free AI survey builder, pay on launch | From **$0.95/response** (1–5 Qs <2 min, no screeners); +$0.50–5.75 for screeners, +$0.55 per quota; full service from **$5K/market**; enterprise $10K+/yr | 120M+ consumers claimed; ESOMAR-certified panel; has a dedicated "PR and content marketing surveys" use case | https://www.pollfish.com/pricing/ |
| **Cint Exchange** | Programmatic sample marketplace (800+ suppliers, 130 countries) | **No free plan/trial**; contact sales | CPI rate card or dynamic pricing, billed monthly by completes; **Theorem by Cint** (US academic) $1.50/complete nat-rep | Enterprise-ish but has a Demand API — the route to Cyprus/Greece sample at scale | https://help.cint.com/docs/cint-exchange-faq · https://www.cint.com/products/theorem/ |
| **Google Surveys** | — | — | — | **Consumer product sunset 1 Nov 2022**; only a legacy "Surveys 360" help page remains (Google Marketing Platform) — do not plan on it | https://support.google.com/surveys/answer/2447244 |
| **Tally** | Form builder (SaaS, not OSS) | **Unlimited forms & submissions free** (fair use), webhooks, logic, payments | Pro **€20/mo** (branding removal, custom domain, partial submissions) | EU company (Belgium); good for client-own-audience surveys (newsletter, customers) | https://tally.so/pricing |
| **Formbricks** | OSS survey platform, **AGPLv3** Community Edition (JS SDK MIT, v5.3.0) | Self-host free forever | Enterprise "Experience Suite" annual licence, custom quote; EU-managed cloud "coming soon" | AGPL: fine to self-host as an internal tool; modifying + offering it to clients as a network service triggers source-sharing | https://formbricks.com/pricing |
| **LimeSurvey** | OSS (GPL-2.0+ — licence from project history, not re-fetched) | Self-host free; Cloud free tier exists | Cloud plans (page loaded; figures not extracted) | Mature, multilingual (Greek supported), quotas, tokens — best OSS for rigorous methodology | https://www.limesurvey.org/pricing |

### Synthetic respondents ("silicon sampling") — credibility
- **Pew Research Center, 30 Sep 2026** ("Can AI Stand In for Human Survey-Takers? Not Really"): digital twins of real ATP panelists built on Claude Opus 4.6 missed human results by **~12 points on average across ~300 questions**; >15 pts on ~28% of questions; nearly half of questions had an option no AI respondent chose; stereotyping (e.g. 97% of Hispanic adults "likely to follow the World Cup" vs 43% real); humans picked "not sure" ~4× more; GPT-5.1 vs Opus 4.6 skew in opposite directions. Pew "has no current or future plans to use AI models to generate survey results". https://www.pewresearch.org/data-labs/2026/09/30/can-ai-stand-in-for-human-survey-takers-not-really/
- Bisbee et al., *Political Analysis* 2024: means OK, variance too low, regression coefficients wrong. https://www.cambridge.org/core/journals/political-analysis/article/synthetic-replacements-for-human-survey-data-the-perils-of-large-language-models/B92267DC26195C7F36E63EA04A47D2FE
- Cummins 2026 (AMPPS): 252 configurations; re-running Argyle et al. with 66 defensible configs gave human–silicon correlations from r=.23 to r=.84 → "analytic flexibility" (p-hacking risk). https://journals.sagepub.com/doi/10.1177/25152459261461505
- EMNLP 2026 Findings (Jang et al.): instruction-tuned models collapse to one answer per persona >50% of items — calls aren't independent draws. https://aclanthology.org/2026.findings-emnlp.2278.pdf
- Constructive path: ACL 2026 (search excerpt) — LLM synthesis alone 24–86% bias; **synthesis + statistical rectification with a small human sample cut bias to <5%** (prediction-powered-inference style). https://aclanthology.org/2026.acl-long.498.pdf

### Press / industry standards
| Body | Rule that binds a PR survey | URL |
|---|---|---|
| **AAPOR Code (revised June 2026)** | AI-generated cases are **not "participants"**; "poll"/"survey" imply human respondents and **"should not be used to describe data created through AI"**; immediate disclosure of sponsor, full question wording, population, sample source (probability / opt-in / AI-generated), dates, N of **human** responses, weighting, quality checks, **AI task + human oversight**; opt-in samples may not report margin of error without a stated model | https://aapor.org/standards-and-ethics/ |
| **ICC/ESOMAR Code 2025** | Clients must be told when AI/synthetic data/synthetic personas are used and the extent of human oversight; synthetic personas used in data collection must be notified to participants | https://esomar.org/icc-esomar-code-of-conduct |
| **British Polling Council** (members; social/political polls in the UK) | Published results must state client, fieldwork dates, method, universe, sample size & geography, percentages; full tables online within 2 working days (PR polls: on reasonable request); complaints process with journalist + academic panels | https://www.britishpollingcouncil.org/objects-and-rules/ |
| **MRS (UK)** | Synthetic data is not automatically anonymous (GDPR still applies); disclose provenance | https://www.mrs.org.uk/pdf/MRS_SyntheticData%2BAI_Paper_Mar2025%20final.pdf |

### Implications
- **Never sell synthetic polls as polls.** Under AAPOR 2026 the word "survey" is reserved for humans; Pew's 12-point error is a ready-made journalist rebuttal. Synthetic respondents are allowed only as *internal* question pre-testing ("which question will produce a story?").
- Real human data is cheap enough: a 1,000-person UK sample of a 3-min survey costs ~£640 on Prolific or ~$950+ on Pollfish — inside a PR retainer, and far below the $5K+ agency omnibus.
- Small markets (Cyprus ~1M people) are the hard part — use Cint API or the client's own audience (Tally/Formbricks) and label it honestly ("survey of 412 Cypriot SME owners from X's customer base, not representative").
- Ship BPC/AAPOR-style disclosure automatically and the pitch looks more rigorous than most PR polls.

### Novel features (≥3)
1. **Story-first survey designer:** before fielding, the agent drafts the headline each answer would produce, pre-tests wording on a *synthetic* panel only to find dull or leading questions, then fields to humans. Synthetic stays internal, labelled as pre-testing (AAPOR-compliant).
2. **Auto-generated disclosure box + public tables page:** every survey ships with an AAPOR-2026/BPC-style methods block (sponsor, wording, sample source, human N, weighting, AI use) and a hosted computer-tables page within 2 days — a "Transparency badge" journalists can trust; no PR tool does this.
3. **Hybrid "rectified" micro-polls for small countries:** 150–300 real Cypriot/Maltese respondents + LLM synthesis corrected with prediction-powered inference, published only with the human N up front and the method named, or kept internal if the CI is too wide. (Experimental; legal/ethics review needed.)
4. **Journalist-co-owned polls:** let a journalist add one question to the client's next wave for free in exchange for first-publication rights — turns a pitch into a collaboration (classic omnibus trick, automated and matched by beat).
5. **Fraud-proof panel mix:** split fieldwork across two panels (e.g. Prolific + Pollfish) and auto-flag results where they disagree beyond noise — a quality check that doubles as a methods-note line.

*L11 saved 19 Nov 2026.*

---

## L12 — Data-journalism assets (charts, maps, embeds, licensing, data packs, link-earning)

### Chart / map tools (verified 19 Nov 2026; npm/PyPI versions checked same day)
| Tool | Licence / model | Free tier | Paid | Notes for a PR agent | URL |
|---|---|---|---|---|---|
| **Datawrapper** | SaaS (Berlin) | **Free: unlimited charts/maps/tables, publish & embed, PNG export**, no view limits; must keep "Created with Datawrapper" credit; **user holds full copyright, commercial use OK**. **API free tier: 500 create + 1,000 publish + 3,000 export ops/month**, then $0.04 / $0.02 / $0.01 per op | Pro **$21**/user/mo (no attribution, SVG/PDF); Business $39; custom theme +$499/mo | Newsroom standard (NYT, Reuters, Times). Embeds set **no cookies, no tracking** (GDPR-friendly for EU newsrooms). Pledge to keep published charts online forever | https://www.datawrapper.de/pricing |
| **Flourish (Canva)** | SaaS | Free: unlimited projects, all 50+ templates, **public** publish/embed with attribution; **MCP "Flourish Connector" on all plans** | Presenter via Canva Business; Publisher/Enterprise by quote (no attribution, live data, HTML export; API only on Enterprise) | No image/SVG export on Free; no API below Enterprise → manual only | https://flourish.studio/pricing/ |
| **Observable Plot** | **ISC** (v0.6.19) | OSS | — | Best for server-side SVG generation with d3 (ISC 7.9.2) | npm `@observablehq/plot` |
| **Vega-Lite** | **BSD-3-Clause** (v6.5.0); `vega-embed` 7.3.0 BSD-3; `vl-convert-python` 1.9 BSD-3 (spec → PNG/SVG/PDF headless); Altair 6.3 (BSD) | OSS | — | JSON spec = an LLM-writable, diffable, reproducible chart; ideal "chart-as-data" format for packs | https://vega.github.io |
| **Apache ECharts** | **Apache-2.0** (v6.1.0) | OSS | — | Rich interactive + SSR SVG; good for branded embeddable widgets | npm `echarts` |
| **Kepler.gl** | **MIT** (3.3.0-alpha.24 latest tag) | OSS | — | Big geospatial exploration; heavy for embeds — use **MapLibre GL** (BSD-3, v6.19) for lightweight maps | npm `kepler.gl` |
| Also: Chart.js 4.6.1 MIT · Plotly.py 7.1 MIT · DuckDB-WASM (MIT) for in-browser "explore the data" tables | | | | | |

### Licensing rules for press-ready assets
- **License our charts & data packs CC BY 4.0** (attribution = client name + link). Journalists reuse freely; the attribution requirement is what turns reuse into a **link** request ("Source: X, CC BY 4.0, link").
- Inbound data obligations flow through (L10): Eurostat "source acknowledged" + modification note; OECD/World Bank CC BY 4.0; ONS OGL v3; OWID CC BY (OWID-produced only); FRED copyrighted series excluded.
- **Map trap:** Eurostat **GISCO administrative boundaries (countries/communes/postal codes) are licensed for non-commercial use only** and need "© EuroGeographics for the administrative boundaries"; commercial use requires a EuroGeographics licence. For client maps use permissively licensed boundaries instead — Natural Earth (public domain) / geoBoundaries (CC BY) / OSM (ODbL) — **these three licences not re-verified today**. https://ec.europa.eu/eurostat/web/gisco/geodata/administrative-units
- Datawrapper Free charts are usable commercially but carry Datawrapper's credit; Flourish Free must be public.

### Press-ready data pack (what we ship per story)
1. Landing page (client domain) with headline findings, 3–5 charts, methodology box (L11 disclosure), embargo time, expert quote + voice-note proof (L2/09).
2. **Embeds:** Datawrapper iframe (zero-cookie) + static PNG/SVG (Vega-Lite via vl-convert) in 16:9, 1:1, 9:16; alt text written per chart.
3. **Raw data:** CSV + `datapackage.json` (Frictionless Data spec) + data dictionary + dataset DOIs/access dates + snapshot hash (L10 reproducibility).
4. **Local cuts:** auto-generated per-country/per-region tables so a Cypriot, Greek or Maltese reporter gets "their" number.
5. **Licence & credit line** pre-written: "Data: [Client] analysis of Eurostat (DOI…), CC BY 4.0 — [link]".
6. Schema.org `Dataset` markup on the landing page (since Nov 2025 used only by Google Dataset Search, not Google Search — low SEO value, but helps discovery by data journalists and AI crawlers).

### Evidence that data studies earn links/coverage
| Evidence | Finding | Source |
|---|---|---|
| **WORTLIGA (22 Sep 2026)**, 2,063 trade-media articles DE/AT/CH, 2,382 outbound links | **618 articles cite a study but only 111 link to it** (~18%); ~1 in 5 editorial backlinks come from sender-supplied tools (12%) or studies (7%) | https://wortliga.de/studie/pr-verschenkt-seo-potenzial (verified) |
| Reboot Online Digital PR Statistics 2025 | Data-driven campaigns = **42.3%** of campaigns analysed (2023–24) | https://www.rebootonline.com/media/static/images/digital-pr-statistics-2025/digital-pr-statistics-report.pdf (excerpt only) |
| PressForge (May 2026), 800+ campaigns (agency self-report) | Median 12–18 links/campaign; top quartile 25–50; data studies drive the outliers | https://www.getpressforge.com/blog/how-many-backlinks-from-pr (excerpt only) |
| Agency case studies (self-reported) | Root Digital "A Life of Tax" (ACS + CES public data) **727 backlinks**; Fractl single study **904 links**; Prism PR monthly data studies → 117 linked stories in 9 months (avg DR 79) | Search Engine Land guide; frac.tl; prismpragency.com (excerpts) |
| Muck Rack SoJ 2026 | 40% of journalists want original data | round2 L7 |
| Narrative Bent (Oct 2026) | A report's links pointed at a product page took it from 26 → 105 **AI Overview** appearances in a year (self-reported) | https://www.narrativebent.com/blog/digital-pr-campaign-examples |

Caveat: apart from WORTLIGA and Muck Rack, link numbers are agency marketing — survivorship bias; treat as upper-bound anecdotes.

### Implications
- Free stack is enough: Datawrapper API free tier (500 charts/mo created) covers ~100 clients × 5 charts; Vega-Lite + vl-convert gives unlimited self-hosted static charts at €0.
- The big leak is **mentions without links** (82% of study citations in WORTLIGA's sample). Recovering those is cheap, measurable and plugs straight into the existing link tracker (04).
- EU newsrooms care about cookie-free embeds — Datawrapper (no cookies) or our own static/MapLibre embeds; avoid trackers in widgets.

### Novel features (≥3)
1. **Unlinked-citation reclaimer:** monitor every article that cites the client's study (GDELT + DataForSEO Content Analysis from 04) and, where no link exists, auto-draft a polite one-line note to the journalist offering the CC BY chart/data link for readers ("so your readers can check the figure"). Targets the 82% unlinked gap with evidence.
2. **"Localise-me" embeds:** one embed URL with `?geo=CY` / `?nuts=EL30` / `?lang=el` parameters re-renders the chart for the reporter's country/region and language — every regional outlet gets its own version of the story (and links to the same canonical page).
3. **Chart-as-proof:** each embed carries a tiny "verify" link that opens the frozen dataset snapshot + query + C2PA/hash manifest (pairs with 09 Proof Card and L10 receipts) — data provenance journalists can check in one click.
4. **Living data pages:** the client's study page auto-refreshes when Eurostat/ONS/CYSTAT update the series ("updated 18 Nov 2026 with October data"), giving journalists a reason to re-cite and a recurring news peg; Datawrapper republish via API (within 1,000 free publishes/mo).
5. **AI-citation-ready packs:** publish each finding as a short, quotable, dated sentence + `Dataset`/`ClaimReview`-style structured block + CSV, so AI answer engines (tracked in 04's GEO layer) can quote the client's number with attribution; measure which findings get cited and feed back into L10's story scoring.

*L12 saved 19 Nov 2026.*

---

## Summary for the master plan
- **Data desk wedge:** PRBot only answers requests; we *create* stories. Free official data (Eurostat, ECB, OECD, World Bank, ONS, CYSTAT — all keyless and commercially reusable with attribution) + cheap human samples (~£640–1,070 per 1,000 UK responses on Prolific; $0.95+/response on Pollfish) + free newsroom-grade charts (Datawrapper free API tier).
- **Rules that become features:** licence filtering (Eurostat non-EU rows, FRED ©, GISCO non-commercial maps), AAPOR-2026 "survey = humans" disclosure, reproducible snapshots.
- **Do not** sell synthetic polls (Pew: ~12-pt average error; AAPOR forbids calling them surveys).

### Unverified / to check before build
- ECB data reuse terms; CYSTAT licence; US Census licence; LimeSurvey exact licence and Cloud prices; Prolific Cyprus/Greece panel depth; Natural Earth / geoBoundaries / OSM licence details; Reboot/PressForge/agency link figures (excerpts only); ACL 2026 rectification numbers (excerpt only); exact statistical-disclosure small-cell threshold; GISCO NUTS (statistical units) licence — only the administrative-units page was read; World Bank API timed out from sandbox (worked historically).

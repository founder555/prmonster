# 15 — Intelligence layer: journalist graph, learning from outcomes, self-improving agents

Compiled 2026-11-19. Round-2 layers **L25–L27**. Builds on `03-agent-stack.md` §3 (outcome-weighted reranker) and §6 (eval set), and on `04-seo-data-tools.md` §2–3 (news APIs, live-article detection). Nothing here repeats those; it is the layer that sits *on top* of them and turns every pitch into training data.

Verification key: **✔** = checked on the primary page today (repo/PyPI/official doc). **~** = from an earlier round-2 pass, not re-opened today. **?** = unverified / secondary.
Licences were checked through the PyPI JSON API (`pypi.org/pypi/<pkg>/json`) and raw `LICENSE` files on raw.githubusercontent.com, because the GitHub REST API was rate-limited.

**One-line thesis:** PRBot matches a query to a profile. We match a query to a profile *given what this journalist, this outlet and this beat have actually accepted before*, and the drafting agent gets measurably better every week from selection/publication labels. The graph (L25) is the memory, the ranker/bandit (L26) is the decision, the optimiser loop (L27) is the improvement. The moat is the labelled outcome data, which no competitor can scrape.

---

## L25 — Journalist graph & entity resolution

### Tool table

| Tool | Role | Licence | Status (2026-11-19) | Notes | URL |
|---|---|---|---|---|---|
| **Graphiti** (Zep) | Temporal knowledge graph for agent memory | Apache-2.0 ✔ | Active; `graphiti-core` 0.31.2, 20 Oct 2026 ✔; ~32.9K stars ~ | Facts carry validity windows (`valid_at`/`invalid_at`), so "X moved from FT to Bloomberg" is an edge that expires, not an overwrite. Hybrid search (BM25 + vector + graph). Backends Neo4j / FalkorDB / Neptune. `identity_properties` dedupe ~. **Reference MCP/REST servers ship with no auth and telemetry on by default** ~: put behind our own gateway, set telemetry off. | https://github.com/getzep/graphiti · https://pypi.org/project/graphiti-core/ |
| **Splink** | Probabilistic record linkage (Fellegi–Sunter) | MIT ✔ | **Splink 5.0.0 released 28 Sep 2026** ✔ | ~1M records/min on a laptop ~; DuckDB / Spark / Postgres backends. Unsupervised (EM) so it works before we have labels. The right tool for "is this byline the same human as this HARO requester and this Bluesky account?" | https://github.com/moj-analytical-services/splink · https://pypi.org/project/splink/ |
| **dedupe** | Active-learning record linkage | MIT ✔ | Last release 3.0.3, Aug 2024 ✔ (slow-moving) | Good when a human labels 20–50 pairs; weaker than Splink on scale. Backup only. | https://github.com/dedupeio/dedupe |
| **Neo4j Community** | Graph DB | GPLv3 ~ | Active | GPL is fine for running it as our backend (no distribution). Clustering/RBAC need Enterprise. | https://neo4j.com/licensing/ |
| **FalkorDB** | Graph DB (Redis-module lineage, GraphBLAS) | **Server: SSPLv1** ✔ (Python client MIT ✔) | Active; client 1.8.2, 11 Nov 2026 ✔; ~10.5K stars ~ | **SSPL caveat:** fine to use internally behind our app; it bites only if we offer FalkorDB itself (or a service whose value is the DB) to third parties — then the whole service stack must be released under SSPL. Not OSI-approved; some investors' / acquirers' OSS policies flag it. Prefer Neo4j CE or Postgres. | https://github.com/FalkorDB/FalkorDB |
| **Kuzu** | Embedded graph DB | MIT ✔ | **ARCHIVED** — last PyPI release 0.11.3 on 10 Oct 2025 ✔. Community fork *LadybugDB* (licence not verified ?) | Do not build on it. | https://pypi.org/project/kuzu/ |
| **Apache AGE** | Cypher inside Postgres | Apache-2.0 ~ | Active ~ | Keeps the graph in the Supabase Postgres we already use (03 §0). Supabase extension availability not verified ?. | https://github.com/apache/age |
| **cognee** | Graph+vector memory pipeline | Apache-2.0 ~ (v1.6.1) | Active ~ | Alternative to Graphiti; less temporal modelling. | https://github.com/topoteretes/cognee |
| **GLiNER** | Zero-shot NER (person / outlet / beat) | Apache-2.0 ~ | Active ~ | Cheap extraction of names/outlets from request text and bylines before linkage. Check individual model-weight licences. | https://github.com/urchade/GLiNER |
| **microsoft/graphrag** | Community-summary GraphRAG | MIT ~ | Active ~ | Overkill for us; useful idea: auto "beat community" summaries. | https://github.com/microsoft/graphrag |
| **trafilatura** | Article text + **author/date metadata** | Apache-2.0 ✔ (v1.8.0+; earlier GPLv3+) | Active; 2.3.1, 6 Oct 2026 ✔ | Byline extraction is the raw material for the graph. Already chosen in 04 §3 for text. | https://pypi.org/project/trafilatura/ |
| **newspaper4k** | Article + authors extraction | MIT ✔ | Active; 0.9.6.1, 1 Nov 2026 ✔ | Second extractor for author names; ensemble with trafilatura. | https://github.com/AndyTheFactory/newspaper4k |
| **news-please** | News crawler + CC-NEWS extractor | Apache-2.0 ✔ | **ARCHIVED 15 Oct 2026, read-only** ✔ | 04 §3 lists it — **replace**: CC-NEWS backfill = `commoncrawl/news-crawl` index (Apache-2.0 ~) or `cdx_toolkit` + `warcio` to pull records, then trafilatura/newspaper4k for extraction. Its code is still a usable reference (Apache-2.0). | https://github.com/fhamborg/news-please |

### Data sources for the graph (licensing matters more than tech here)

**GDELT GKG 2.1** ✔ (codebook: http://data.gdeltproject.org/documentation/GDELT-Global_Knowledge_Graph_Codebook-V2.1.pdf)
- One row per article, tab-delimited, new batch every 15 minutes; 65 languages machine-translated (record ID gets a `T`, e.g. `20150203033000-T5`).
- Fields we use: `GKGRECORDID`, `V2.1DATE` (publication time), `V2SOURCECOMMONNAME` (outlet domain), `V2DOCUMENTIDENTIFIER` (URL), `V2ENHANCEDPERSONS` / `V2ENHANCEDORGANIZATIONS` / `V2.1ALLNAMES` (with **character offsets**), `V2ENHANCEDTHEMES` (300+ GKG theme codes), `V1.5TONE` (tone, polarity, word count), `V2GCAM` (2,300+ emotion/theme dimensions), and **`V2.1QUOTATIONS`** (`offset|length|verb|quote` — who-said-what, with the introducing verb).
- **Gap: GKG has no byline/author field.** Journalist identity must come from our own fetch of the URL (trafilatura/newspaper4k metadata) — GDELT gives us *which articles to fetch*, not *who wrote them*.
- Offsets let us approximate "which person was quoted near which theme": proximity, not true attribution (codebook says so explicitly). Codebook advises discarding names that appear only once or twice (false-positive control).
- **Terms** ✔ (https://www.gdeltproject.org/about.html#termsofuse): "unlimited and unrestricted use for any academic, commercial, or governmental use of any kind without fee"; redistribution allowed **with a citation to the GDELT Project and a link to gdeltproject.org**. Commercially clean.

**Common Crawl CC-NEWS** ✔ (ToU last updated 7 Mar 2024: https://commoncrawl.org/terms-of-use)
- Common Crawl grants only a "limited, non-exclusive… licence to access and use the Service"; crawled content "may be subject to separate terms" of the owners; you agree to "respect the copyrights… of third parties".
- Explicitly prohibited: (b) "invading other people's privacy" and **(l) "collecting or harvesting any personally identifiable information… for use separately from the Crawled Content"**. Building a standalone journalist-contact database *from* CC-NEWS sits uncomfortably close to (l). Also an indemnity clause covering AI-system use and Generated Content (§9 ii–iii).
- Implication: use CC-NEWS for **article-level backfill and beat/topic statistics** (what outlets published on a topic, which quotes ran) and keep journalist profiles sourced from public bylines we fetch ourselves + opt-in, not from CC-NEWS bulk harvesting. Get a lawyer's read before any bulk PII extraction.

**Wikidata** ✔ (CC0: https://www.wikidata.org/wiki/Wikidata:Licensing)
- All structured data (main, Property, Lexeme, EntitySchema namespaces) is **CC0** — no attribution needed, commercial use fine. *CC0 waives copyright, not data protection*: GDPR still applies to the personal data in it (see L27 §GDPR).
- Journalist properties: **P106 occupation** = journalist (Q1930187) / reporter (Q42909) / columnist (Q1086863) / science journalist (Q17433421) / freelance journalist (Q5394545) etc.; **P108 employer**; **P6872 "has written for"**; **P1412 languages**; identifiers **P6005 Muck Rack journalist ID** (formatter `https://muckrack.com/$1`), **P1714 Journalisted ID**, **P7943 Washington Post contributor ID**, **P8297 NYT contributor ID**, **P6791 Atlantic author ID**, **P9420 CNN contributor ID**, **P9772 New Yorker contributor ID**, **P14609 torial username**; outlets via **P9035 Muck Rack media outlet ID** ✔ (all listed on https://www.wikidata.org/wiki/Property:P6005). (X/Bluesky handle properties not re-checked today ?.)
- Use: free, CC0 "spine" of stable IDs for well-known journalists → blocking keys and high-precision anchors for Splink. Coverage is thin for freelancers/trade press (P6005 marked "always incomplete").

### Architecture

```
 SOURCES                                 RESOLVE                         GRAPH                          CONSUMERS
 ───────                                 ───────                         ─────                          ─────────
 Request feeds (03 §7, 06 B) ──┐                                                                       
 Bylines: our fetch of GDELT ──┤  GLiNER/LLM extract   Splink 5 (DuckDB)     Postgres = system of record   ▶ Matcher (03 §3)
   GKG URLs + outlet RSS       ├─▶ person/outlet/beat ─▶ blocking: email      (journalist, outlet,         ▶ L26 ranker features
   (trafilatura+newspaper4k)   │   mentions            domain, Wikidata QID,  article, request, pitch,     ▶ Pitch agent context
 GKG quotes / themes / tone ───┤                       Muck Rack ID, name+    outcome tables)               ▶ Journalist-facing tools
 Wikidata (CC0) SPARQL dump ───┤                       outlet; EM-trained    + Graphiti temporal layer       (09: profile claim / opt-out)
 Opt-in journalist profiles ───┘                       m/u weights → cluster  (Neo4j CE) for agent memory:
   (highest trust)                                     ID = journalist_id     edges with valid_at/invalid_at
                                                       human review < 0.9 p   (WORKS_AT, COVERS_BEAT,
                                                                              REQUESTED, ACCEPTED_FROM,
                                                                              QUOTED, PREFERS_FORMAT)
```

- **System of record stays in Postgres** (one DB, as 03 §0). The graph is a projection; Graphiti is used for the agent's temporal memory and multi-hop questions ("who replaced the health reporter who accepted us in March?"), not as primary storage.
- **Entity resolution first, graph second.** A graph over unresolved names is noise. Splink runs nightly; matches below ~0.9 match probability go to a review queue; opt-in profiles override everything.
- **Edges are time-bounded facts.** Beats and employers change constantly; temporal edges stop the matcher pitching someone's old beat.
- **Provenance on every edge** (source, fetched_at, lawful basis tag) so a journalist's Art 15/17/21 request can be executed by deleting/suppressing by `journalist_id` across Postgres + graph.
- Pick **Neo4j CE** (GPLv3, internal use) or **Apache AGE** (in-Postgres) over FalkorDB (SSPL) and Kuzu (archived).

### Implications
1. GDELT + Wikidata are commercially clean; CC-NEWS is fine for article backfill but its ToU (2(l)) argues against using it as a PII harvest source.
2. The scarce asset is not the journalist list (Muck Rack, Featured already have one) but the **resolved identity across request platforms + bylines + outcomes**. That join is ours.
3. Byline-level signals (what they actually published after a request) beat database "beat" labels; GKG tells us which URLs to fetch, our extractor tells us who wrote them.
4. Replace news-please in 04 §3 before production.

### Novel features (data moat)
1. **Request→article lineage graph.** Link each journalist request to the article it became (fuzzy-match request topic + journalist byline + publish window, then quote match from GKG `V2.1QUOTATIONS`). Gives *which kinds of expert answers actually ran*, per journalist — nobody publishes this.
2. **Beat-drift alerts.** Temporal edges + 30-day byline theme histogram (GKG themes on their articles) flag "this reporter has moved from fintech to AI policy" before databases update; the matcher stops sending stale-beat pitches (the #1 delete reason in Muck Rack's survey, 09).
3. **"Who replaced X" resolution.** When a journalist leaves an outlet (edge invalidated), surface the successor on that beat to clients who had a relationship with the outlet — relationship continuity as a feature.
4. **Quote-reuse map.** GKG quotations + our live-article watcher show where a client's quote was syndicated/re-quoted across outlets (citation chains feed 04 §6 AI-citation attribution without repeating it).
5. **Journalist-claimable profile with consent switches** (ties to 09): the opt-in record is the highest-trust node and the GDPR control surface at once.

---

## L26 — Learning from outcomes

03 §3 already proposes "weight the reranker output by historical acceptance per beat". This layer makes that concrete: **what to log, which learner at which data volume, and how to test pitch variants without fooling ourselves.**

### Tool table

| Tool | Role | Licence | Status (2026-11-19) | Notes | URL |
|---|---|---|---|---|---|
| **LightGBM** `lambdarank` / `rank_xendcg` | Learning-to-rank (LambdaMART) | MIT ✔ (raw LICENSE) | Active; 4.7.0, 18 Jul 2026 ✔ | `rank_xendcg` "faster than and achieves the similar performance as lambdarank" ✔; `lambdarank_truncation_level` (default 30) focuses on top-k ✔; **`lambdarank_position_bias_regularization`** — position-bias modelling when positional info is supplied ✔. Labels are ints (0 not selected, 1 replied, 2 selected, 3 published). | https://lightgbm.readthedocs.io/en/latest/Parameters.html |
| **XGBoost** `XGBRanker` (`rank:ndcg`, `rank:map`, `rank:pairwise`) | LTR alternative | Apache-2.0 ✔ | Active; 3.4.1, 15 Aug 2026 ✔ | **Unbiased LambdaMART** via `lambdarank_unbiased` (since 2.0) ✔ to debias position-dependent feedback; `lambdarank_pair_method` = `mean`/`topk` ✔. Doc's guidance: with binary labels, choose objective by number of *effective pairs*; NDCG makes more than MAP ✔. | https://xgboost.readthedocs.io/en/stable/tutorials/learning_to_rank.html |
| TF-Ranking | LTR (TF) | Apache-2.0 | **ARCHIVED 21 May 2025** ✔ | Do not use. | https://github.com/tensorflow/ranking |
| **Vowpal Wabbit** | Contextual bandits + off-policy evaluation | BSD-3-Clause ✔ | Active; 9.11.9, 27 Sep 2026 ✔ | `--cb_explore_adf` for **changing action sets with rich per-action features** (our case: candidate clients per request) ✔; estimators `ips`/`dr`/`dm`/`mtr` ✔; explorers epsilon, bag, cover, softmax ✔. Logs `action:cost:probability`, which makes later off-policy evaluation valid. | https://vowpalwabbit.org/docs/vowpal_wabbit/python/latest/tutorials/python_Contextual_bandits_and_Vowpal_Wabbit.html |
| **mabwiser** (Fidelity) | Simple (contextual) MAB in Python | Apache-2.0 ✔ | Not archived ✔; last release 2.7.4, Aug 2024 ✔ (slow) | Thompson/UCB/LinUCB in a few lines; good for per-segment pitch-style arms. | https://github.com/fidelity/mabwiser |
| **contextualbandits** | CB + offline policy eval | BSD-2-Clause ✔ | 0.3.31, 28 Oct 2026 ✔ | Alternative to VW in pure Python. | https://github.com/david-cortes/contextualbandits |
| **Open Bandit Pipeline (obp)** | Off-policy evaluation estimators | Apache-2.0 ✔ | Stale: 0.5.7, Apr 2023 ✔ | Use as reference for IPS/DR/SNIPS maths; not as a dependency. | https://github.com/st-tech/zr-obp |
| **river** | Online/streaming ML | BSD-3-Clause ✔ | Active; 0.27.0, 13 Nov 2026 ✔ | Per-journalist preference models updated one outcome at a time. | https://github.com/online-ml/river |
| **implicit** / LightFM | Collaborative filtering (journalist × expert-type) | MIT ✔ / MIT ✔ | implicit 0.7.3 May 2026 ✔; **LightFM stale (1.17, Mar 2023)** ✔ | Cold-start via side features; LightFM is the classic but unmaintained. | https://github.com/benfred/implicit |
| **GrowthBook** | Experiment platform (feature flags, A/B, bandits) | MIT outside `enterprise/` dirs; those dirs under GrowthBook Enterprise Licence ✔ | Active; Python SDK 4.0.1, 12 Nov 2026 ✔ | Bandits use **Thompson sampling**, ≥1% traffic floor per arm, single decision metric, Bayesian engine only ✔. **Contextual Bandits = BETA** ✔. Cohort-weighting across update periods to handle delayed conversions ✔ — relevant because selection lands days after the pitch. Self-host free. | https://docs.growthbook.io/bandits/overview · https://github.com/growthbook/growthbook |

### What to log (the part that makes everything else possible)

One row per **(request, candidate client, decision)**, not per pitch sent:
- context: request features (beat, outlet tier, deadline, platform, credential asks, "no AI" flag), journalist_id (from L25), time since request posted, number of competing responses if visible;
- action: pitched / skipped, which client, which pitch variant (length band, data-led vs opinion vs anecdote, credential-first, voice-note quote), **propensity** (probability our policy gave that action — needed for IPS/DR);
- position analogues: rank shown to the client approver; **submission order / minutes after request** (a typical request draws ~42 responses on Connectively, 09 L7) — treat as the "position" in Unbiased LambdaMART;
- outcomes with timestamps: delivered → opened-by-platform (if exposed) → reply → selected → article live (04 §3 watcher) → link/AI-citation (04 §6). Never use email open-tracking pixels on journalists (ePrivacy/consent and trust risk); rewards come from replies/selections only.

### Learner by data volume (honest staging)

| Stage | Labelled outcomes | Approach |
|---|---|---|
| 0 | < ~300 | Rules + LLM fit classifier (03 §3) + per-beat acceptance prior with Bayesian shrinkage (Beta(α,β) per beat → outlet → journalist). Log propensities from day 1 by adding small ε-exploration (e.g. 10% of borderline requests pitched anyway). |
| 1 | ~300–5,000 | **Contextual bandit** (VW `--cb_explore_adf`, softmax or bag explorer) choosing which client(s) to pitch and which variant; off-policy evaluation (DR) of any new policy on the logs before it ships. |
| 2 | ~5,000+ | **LightGBM `rank_xendcg`/`lambdarank`** (query group = request; docs = candidate clients) with submission-order debiasing; reranker score from 03 §3 becomes one feature. Keep the bandit on top for exploration. |
| always | — | Per-journalist preference model (river) with hierarchical priors; refit nightly. |

Thresholds are planning estimates, not sourced.

### Pitch A/B testing at PR volumes
- Volume is the constraint: a 10% → 13% selection lift needs on the order of a couple of thousand pitches per arm for a classic test (rough power arithmetic, not sourced). So: **few arms, one decision metric (selection rate), Thompson sampling, weekly update cadence** (GrowthBook's cohort weighting is designed for exactly this delayed-conversion problem ✔).
- Randomise at the **request** level (not pitch) to avoid two variants competing in one inbox; stratify by platform.
- Never test deceptive variants (fake urgency, fabricated data); every variant must pass the 03 §5 grounding gate. Never expose the detector or score to senders (09 Qwoted lesson).

### Implications
1. Exploration + propensity logging must ship in v1; retrofitting it later throws away the first months of data for off-policy evaluation.
2. The unit of learning is the **journalist-request**, and the label is a selection, which competitors without a submission loop (pure drafting tools) never see.
3. LTR is only worth it once there are thousands of labels; before that, priors + bandits beat a model.

### Novel features (data moat)
1. **"Worth a credit?" score.** Calibrated P(selected) per request×client shown before spending a paid platform credit (Qwoted/Featured); a credit-budget knapsack picks the week's highest-EV requests. Turns learning directly into money saved.
2. **Revealed-preference journalist cards.** Per-journalist learned preferences (length, data vs anecdote, credential types, turnaround) vs what their request text *says*. Internally drives drafting; optionally offered to the journalist as their own private analytics (a reason to claim their profile, L25).
3. **Speed curve per platform/beat.** Learned decay of P(selected) vs minutes-after-request; the scheduler knows when a 20-minute draft beats a 2-hour perfect one.
4. **Counterfactual win library.** Anonymised pattern of "the pitch that won this request type" across clients (no client text shared) feeds L27 optimisation targets.
5. **Off-policy "what if" for clients.** "If you had answered these 12 requests you skipped, expected selections = 2.1" from DR estimates — an upsell grounded in data, not guesses.

## L27 — Self-improving agents + GDPR basis for journalist data

Goal: a drafting/matching agent that is **measurably better every week**, with human selection decisions (not an LLM judge) as ground truth.

### Tool table

| Tool | What it optimises | Licence | Status (2026-11-19) | Current claims (source) | URL |
|---|---|---|---|---|---|
| **DSPy** | Programs of LLM modules; optimisers (MIPROv2, GEPA via `dspy.GEPA` ~) | MIT ✔ | Active; 3.5.0, 10 Nov 2026 ✔ | Declarative signatures + metric → compiled prompts/few-shots. Our metric = gates + calibrated selection proxy. | https://github.com/stanfordnlp/dspy |
| **GEPA** | Reflective prompt evolution (Genetic-Pareto) | MIT ✔ | Active; 0.1.4, 15 Jul 2026 ✔; paper ICLR 2026 Oral ✔ | "Outperforms GRPO by 6% on average and by up to 20%, while using up to 35x fewer rollouts"; ">10%" over MIPROv2 (e.g. +12% AIME-2025) — **across six tasks, authors' benchmarks** ✔ (arXiv 2507.19457 v2, 14 Feb 2026). Key property for us: learns from **natural-language feedback** (why a pitch lost), not just a scalar. | https://arxiv.org/abs/2507.19457 · https://github.com/gepa-ai/gepa |
| **TextGrad** | "Textual gradients" through LLM pipelines | MIT ✔ | **Stale: last release 0.1.8, Mar 2025** ✔ (repo not archived) | Superseded in practice by GEPA/DSPy for our use. | https://github.com/zou-group/textgrad |
| **OpenEvolve** | Open-source AlphaEvolve: LLM-driven evolution of *code* against an evaluator | Apache-2.0 ✔ | Active; 0.4.1, 2 Nov 2026 ✔ | Use for evolving scoring/parsing **code** (matcher features, request parser) against offline metrics on logged outcomes — not pitch text. | https://github.com/algorithmicsuperintelligence/openevolve |
| **ShinkaEvolve** (Sakana) | Sample-efficient program evolution | Apache-2.0 ✔ | Active; 0.0.8, 13 Nov 2026 ✔; ~1.5K stars ✔; ICLR 2026 ✔ | Islands + archive, LLM ensemble with **UCB bandit model selection**, `max_api_costs` budget cap, optional `use_text_feedback`, prompt-evolution loop ✔. Inspired by AlphaEvolve/AI Scientist/DGM ✔. Same use as OpenEvolve; the cost cap matters for a bootstrapped team. | https://github.com/SakanaAI/ShinkaEvolve |
| **Unsloth** | Fast LoRA/QLoRA SFT, DPO, GRPO on one GPU | Apache-2.0 ✔ | Active; 2026.11.6, 17 Nov 2026 ✔ | Speed/VRAM claims are vendor's; not re-verified ?. ART builds on it ✔. | https://github.com/unslothai/unsloth |
| **TRL** (Hugging Face) | SFT / DPO / GRPO trainers | Apache-2.0 ✔ | Active; 1.18.1, 17 Nov 2026 ✔ | Standard path for preference tuning (DPO) on client-edit pairs. | https://github.com/huggingface/trl |
| **verl** (ByteDance/Volcengine) | Large-scale RL (PPO/GRPO) | Apache-2.0 ✔ | Active; 0.9.1, 20 Sep 2026 ✔ | Multi-GPU scale; overkill until we have serious data. | https://github.com/volcengine/verl |
| **OpenPipe ART** | GRPO for multi-step agents; **RULER** LLM-judged relative rewards | Apache-2.0 ✔ (raw LICENSE + README) | Active; `openpipe-art` 0.5.24, 4 Nov 2026 ✔; ~10.9K stars ✔ | Client/server loop, LoRA hot-loaded into vLLM ✔; W&B Serverless RL backend claims "40% lower cost / 28% faster" (vendor) ✔; ART·E claim: Qwen 2.5 14B email agent beats o3 (vendor blog) ✔. | https://github.com/OpenPipe/ART |
| **PrimeIntellect verifiers** | Reusable RL environments + rubrics | MIT ✔ | Active; 0.4.1, 3 Nov 2026 ✔ | Package our "pitch environment" (request → draft → gates → reward) once, run it in any trainer. Environments Hub details not re-verified ~. | https://github.com/PrimeIntellect-ai/verifiers |

### What "the pitch gets better every week" looks like

```
            ┌───────────────────────────── weekly loop (runs Sun night, ships Thu) ─────────────────────────────┐
 OUTCOMES   │ 1 HARVEST   last 8 weeks: selected / replied / ignored / published (L26 log) + client edits      │
 (ground    │             (draft vs approved diff) + journalist "why not" reasons (09 free tools) + gate fails │
 truth)     │ 2 DATASETS  a) DSPy trainset: request→approved pitch, metric = hard gates × calibrated P(select) │
            │             b) preference pairs: (approved, original) and (selected, not-selected same request) │
            │             c) textual feedback per example (reasons, edits) → GEPA reflection input             │
            │ 3 OPTIMISE  GEPA on drafter modules (angle → draft → subject), Pareto per beat/platform         │
            │             OpenEvolve/Shinka on matcher feature code vs offline NDCG on logged outcomes         │
            │ 4 EVALUATE  held-out last 2 weeks + doubly-robust off-policy estimate (L26) + promptfoo gates    │
            │             (03 §6): grounding 100%, ≤200 words, request compliance, no "AI-tell" regressions    │
            │ 5 SHIP      challenger to 10–20% of requests via bandit; auto-rollback if selection drops         │
            │ 6 EXPLAIN   human-readable "what changed this week" (GEPA's learned rules) to ops + clients      │
            └──────────────────────────────────────────────────────────────────────────────────────────────────┘
 MONTHLY    once ≥ a few thousand pairs: LoRA SFT + DPO of an open model (TRL/Unsloth) to cut cost and lock house style;
            GRPO (ART/verl) only with a reward anchored on real selections — LLM-judge rewards get Goodharted.
```

Rules for the loop:
- **Ground truth is the journalist's selection**, then publication. LLM judges are proxies and must be re-calibrated monthly against actual selections (03 §6 already sets selection rate as the online metric).
- **Never use AI-detector scores as a reward** (optimising to evade detection is exactly the behaviour journalists and platforms are banning; 09). Detector checks stay internal and pass/fail is never exposed.
- **Hard gates are multiplicative** (a fabricated credential = 0 reward, whatever the judge says).
- **Client data isolation:** cross-client optimisation only on de-identified patterns and only where the client contract allows training use; per-client style lives in a per-client adapter/prompt, not the shared model.
- Journalists who opt out (Art 21) are excluded from training sets and from the preference model, not just from outreach.

### GDPR basis for journalist data (EU/Cyprus-based controller; UK equivalents noted)

| Question | Position | Source |
|---|---|---|
| Lawful basis | **Art 6(1)(f) legitimate interests** is the realistic basis (consent is impractical for public bylines). Three cumulative conditions: legitimate interest; necessity; data subject's interests don't override. Not a "last resort", not a default either. | EDPB **Guidelines 1/2024 v2.0, adopted 10 Nov 2026** ✔ https://www.edpb.europa.eu/system/files/2026-11/edpb_guidelines_202401_legitimateinterest_v2_en.pdf |
| "It's public, so it's fine"? | **No.** "The fact that personal data have been manifestly made public does not automatically mean that they may be processed under Article 6(1)(f)" — only a factor in the balancing (CJEU C-13/16, C-708/18, C-468/10). Example 6: people who published their own photos still don't expect a third party to reuse them. | EDPB 1/2024 v2.0, fn 65 & Example 6 ✔ |
| Reasonable expectations | Decisive in the balancing; "common practice in a sector" ≠ reasonable expectation; merely meeting Art 13/14 information duties is "not sufficient in itself". A journalist who posts a public request reasonably expects relevant expert replies to *that* request; they are much less likely to expect cross-platform profiling of their revealed preferences. → Treat L25 lineage/L26 preference models as the higher-risk processing. | EDPB 1/2024 v2.0 §2.3.3 paras 47–51 ✔ |
| Extra safeguards EDPB lists | Unconditional opt-out up front beyond Art 21; erasure even where Art 17(1) grounds don't apply; extra transparency (FAQs, emails, transparency reports); delay between collection and use (direct marketing). | EDPB 1/2024 v2.0 (mitigating measures) ✔ |
| Art 14 notice | Data not obtained from the journalist → must tell them controller identity, purposes, **legal basis and the legitimate interest pursued**, categories, recipients, retention, rights (incl. objection), **source and whether publicly accessible**, and any profiling logic. Timing: within one month, or **at the latest at first communication** if used to contact them. | GDPR Art 14(1)–(3) ✔ https://gdpr-info.eu/art-14-gdpr/ |
| Can we skip Art 14 as "disproportionate effort"? | Art 14(5)(b) is aimed mainly at archiving/research/statistics and still requires safeguards incl. publishing the information. Don't rely on it for a commercial journalist database; a short notice link in every first pitch + a public "journalist privacy centre" is cheap. | GDPR Art 14(5)(b) ✔ |
| Right to object | Art 21; where processing is for direct marketing the objection is absolute (21(3)). Global suppression list keyed by `journalist_id` (L25) across all clients. | GDPR Art 21 (not re-opened today ~) |
| DPIA | Likely advisable: evaluation/scoring + combining datasets + large scale are WP248 high-risk criteria (endorsed by EDPB, cited in 1/2024 v2.0). | WP248 rev.01 via EDPB 1/2024 v2.0 fn 73 ✔ (criteria list itself ~) |
| Art 85 journalism exemption | Doesn't help us — it protects journalistic processing, not PR vendors processing data *about* journalists. | Reasoned, not sourced ? |
| ePrivacy for cold pitches | Answering a journalist's request is solicited. Cold pitches to work email fall under national ePrivacy rules (Cyprus: Law 112(I)/2004 ?; UK PECR "corporate subscriber" rules ?) — verify before any unsolicited outreach feature. | Unverified ? |
| UK | ICO legitimate-interests guidance and the Data (Use and Access) Act 2025 "recognised legitimate interests" changes — **not verified today** ?. | ? |

### Implications
1. Prompt optimisation (GEPA/DSPy) is the right first engine: works with hundreds of examples, uses the richest signal we have (textual reasons and client edits), and needs no GPUs. RL fine-tuning is a month-6+ cost-reduction move, not a launch feature.
2. The loop is only as good as the outcome log (L26) and identity resolution (L25); build those before any optimiser.
3. GDPR shapes the product: Art 14 notice in first contact, global opt-out, and training exclusion are features journalists will notice — and PRBot-style mass tools rarely show them.

### Novel features (data moat)
1. **Weekly "what your agent learned" changelog** for each client: GEPA's learned rules in plain English ("lead with the number for fintech requests at tier-1 outlets"). Trust + retention; no competitor exposes its learning.
2. **Client-edit learning:** every edit a client makes before approving becomes a DPO pair and per-client style signal; the edit rate falling week over week is a visible KPI.
3. **Journalist "why not" one-tap reasons** in our free journalist tools (09: triage add-on / request board) → textual feedback for GEPA. Scalar rewards can't tell us *why*; journalists can, and they get a better inbox in return.
4. **Evolved matcher code** (OpenEvolve/ShinkaEvolve with a cost cap) against offline NDCG on logged outcomes — the matching function itself improves, not just prompts.
5. **Journalist privacy centre as a feature:** see what we hold, why (Art 14), object or erase in one click, and the learning loop provably honours it (excluded from training). Turns compliance into the journalist-side trust signal that 09 argues is the real wedge.

---

## Unverified / to check before relying on them
- Graphiti star count (~32.9K), `identity_properties`, "no auth / telemetry on" in reference servers — from earlier pass, not re-opened.
- Splink "~1M records/min" throughput; Apache AGE availability on Supabase; LadybugDB licence.
- Neo4j CE = GPLv3 (well known, not re-opened); cognee, GLiNER, graphrag, commoncrawl/news-crawl licences (from earlier pass).
- Wikidata X/Bluesky username property IDs.
- GDPR Art 21 wording, WP248 criteria list, ePrivacy rules for Cyprus/UK cold pitching, UK ICO/DUAA 2025 position — legal review needed; nothing here is legal advice.
- Unsloth speed/VRAM claims; `dspy.GEPA` API name in DSPy 3.5; verifiers Environments Hub.
- Data-volume thresholds in L26 staging and the A/B sample-size figure are planning estimates.

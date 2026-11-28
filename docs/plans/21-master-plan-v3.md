# Master plan v3: one merged plan (23 Nov 2026)
Merges: dossier rounds 1-2 (00-18), StaRouter (18), blind spots (19), PRmonster gap report, and Sam's Lovable package (20). Where they conflict, v3 decides as noted. Unverified items are marked 🔶.

## 1. What we are
**Narrative (Sam, 23 Nov 2026): press coverage for everyone.** We give people and businesses PR: what they say, their work, their projects and their art, taken into newspapers, magazines, blogs, podcasts, articles, research and every other place reputation is built. The goal is a strong digital presence and real credibility. Not only expert quotes.
- Headline: "Be known for what you do."
- Sub: "We take your work, your ideas and your projects into the press, onto the web and into the places that build real credibility. You approve every word."
- Hook (section after the hero): "Where does your work belong?" The visitor gives a website, project, portfolio, art, name or CV. The scan shows where it belongs. Free.
- Steps: Scan (map where people like you get featured) → Shape (stories, articles and pitches in your words) → Spread (place them and show every mention, article and earned link).
- Say "earned links", never "backlinks for sale" (Google link-spam policy; nofollow on paid or syndicated placements).

How it runs: autonomous agents scout, prepare, publish where authorised and verify outcomes. The client supplies only their own words, work, permissions and decisions, by email, Telegram or WhatsApp. **Supply outlets; don't chase requests.** Journalist requests are one input, never the product. The specialist-practitioner desks below are the pilot wedge, not the limit of the market.
Rejected as the edge: request answering (HARO, Featured, PRBot clones) and voice input. Voice capture and Quote Receipts stay as internal controls only.

## 2. Customer and pilot
- Long-term audience: everyone (individuals, creators, artists, businesses). Pilot wedge: specialist B2B practitioners with publishable evidence, because they convert and place fastest. Pilot niches (Sam to pick two): accountants/tax, employment law, procurement, sector economists, fintech, health.
- Pilot: 20 customers, $99 Operate and $199 Specialist. $49 Maintain comes later, after costs are measured.
- No outcome guarantee and no "Get Featured or refunded" until cohort data and legal review exist (v3 overrides the 07 copy doc).
- Market: global. The company may be based in Cyprus; the legal plan is per-country inside a global engine.

## 3. Desks (build order)
1. **Practitioner Evidence Desk:** case inventory → contributed trade articles → owned newsroom (NewsArticle schema) → verification.
2. **Release-Day / Rapid Reaction Desk:** official releases and breaking triggers (central banks, earnings, regulation, Eurostat/ONS/TED) → reproducible analysis + an expert reaction within hours → one roundup to opted-in journalists (business Science Media Centre).
3. **Expert Wire:** human-origin expert articles under a free republish licence (The Conversation model: credit, backlink, pickup pixel, no AI training, no systematic copying) for starved local, trade and newsletter outlets. The moat is outlets subscribed to the feed plus pickup data. 🔶 Outlet demand is unproven; this is the key test.
4. **AI-citation layer:** versions on LinkedIn, YouTube, Wikidata, Medium and the newsroom; measure observed citations in ChatGPT and Perplexity, and never promise them.
5. Later: Regional data kits (Zenodo DOI, a distinct version per region), Vendor Implementation Story Desk, Useful Resource Clinic, Permissioned Request-Response Desk (Bluesky, X, invited routes only; no Featured MCP, no Connectively or Qwoted bots).
Free-release record (PRLog, openPR, EIN): distinct versions, nofollow, human text, labelled "syndicated", never "as seen on".

## 4. Compounding loop
Data → regional kits → Wire pickups (tracked) → release record → owned and social versions → AI citations → higher pickup rates → pooled outcome data picks the next stories.

## 5. Stack
- **LLM: StaRouter** for every model call (aliases fast/balanced/smart; draft-pitch and fact-check presets never downgrade). Keep a direct-provider fallback (OpenRouter). Check DPAs and regions before client data goes through it.
- **Discovery: Exa** ($2,500 credits 🔶 verify expiry and eligible products) for Press Scan, Opportunity Scout, Newsroom Watch and Placement Tracker. Server-side only; Exa never sends anything.
- **Orchestration:** TypeScript + Mastra + one durable engine (Inngest). 🔶 Verify it runs alongside the Lovable app (Supabase edge functions as the endpoint); DBOS is the fallback.
- Data: a relational claims/rights/outcomes ledger. No graph DB and no learning-to-rank at launch.
- Hosting: Lovable Cloud plus a worker plane (Cloudflare Workers Paid or Vercel Pro; not Vercel Hobby).

## 6. Economics
- Package estimates at 100 customers: 76/83/86% base margin and 35/51/60% stress for $49/$99/$199 (before CAC and salaries).
- 🔶 Replace the assumed model rates with StaRouter /usage figures from the pilot. Fast models measured about 0.00001 credits per short call; Claude Haiku costs about 15× more, so keep it off the default path.

## 7. Guardrails
- Pitch prose in the expert's name uses only their words. Edits that change meaning need their wording. Silence is never consent.
- Consent-first outreach: reply-only and invited routes at launch; cold pitching only after per-country legal advice.
- Google: nofollow or brand links, a unique version per outlet, never sell links.
- EU AI Act Art 50 disclosure; GDPR/PECR/CAN-SPAM review per launch market.
- Outcome labels: earned / paid / owned / syndicated, plus distribution context.

## 8. Six-week plan
- W1: Exa preflight + budget; StaRouter project and budget; mandate/consent model; pick 2 niches; recruit 20 pilot experts.
- W2: Evidence Desk + Release-Day Desk prototypes; Press Scan hook (one input, real sourced result).
- W3: Expert Wire test: 5 experts, 10 articles, offered to 200 single-source-county papers and 50 trade newsletters; measure the pickup rate.
- W4: Rapid Reaction test: 3 events, 20 opted-in journalists; Placement Tracker with duplicate clustering.
- W5: Cost reconciliation (StaRouter + Exa + human minutes); security, prompt-injection and credit-exhaustion tests.
- W6: Decide on renewal through zero-coverage months, cost per useful task, and Wire pickup rate. Keep, narrow or kill desks.

## 9. Open decisions (Sam)
1. Two pilot niches. 2. Name (Earnedby recommended over PRmonster). 3. Expert Wire as desk #3: YES (Sam, 23 Nov 2026). 4. Counsel for the first launch markets. 5. Start the build after W1 checks.

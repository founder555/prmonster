# 19: Blind spots — supply outlets, don't chase requests (19 Nov 2026, first cut)

Sam's brief: answering journalist requests and adding voice input are copyable features, not an edge. Find gaps and channel combinations that compound and that incumbents structurally won't copy.

Status: two research passes were cut short. Verified facts are marked ✅ (page fetched), search excerpts 🔎, and my inferences 🔶. Raw notes are in 19a-channel-map.md and 19b-blind-spots.md.

## The core flip 🔶
Every incumbent (Featured, PRBot, Qwoted, Muck Rack) sells to experts so they can chase journalists. The blind spot is the other side: outlets and AI engines starving for credible content. Supply them directly, track every pickup, and charge experts for outcomes.

## Evidence
- ✅ Local news collapse (Medill 2025): about 3,500 papers gone since 2005, 212 US counties have no local news, 1,525 have only one source, newspaper jobs are down 75%+, and Patch has 11,000+ sites but only 535 do original reporting.
- ✅ The Conversation proves the model: expert articles under CC BY-ND 4.0, free for any outlet to republish with credit and a backlink, and a pixel that tracks each republication by URL.
- ✅ The Science Media Centre (UK, since 2002) pushes rapid expert reactions to journalists on breaking stories without being asked, with sister centres in other countries. Nobody runs this for business, finance, law or tech.
- ✅ Google spam policy (28 Aug 2026): wire services and news syndication are NOT site-reputation abuse. Optimized anchor links, paid links and mass identical copies ARE spam. So: nofollow by default, a distinct version per outlet, the outlet keeps editorial control.
- 🔎 AI engines cite Wikipedia, Reddit, YouTube and LinkedIn most (Profound, Similarweb, Peec, Ahrefs 2025-26). Shares swing a lot.
- ✅ Free press-release sites that still work: PRLog (nofollow, no Google News on the free plan, bans machine-generated text), openPR (1 a month), EIN (1 free after review), PRsync and Patch Neighbor News. Their value is a dated, crawlable record, not links.

## Ranked strategies 🔶
1. **Expert Wire (a "Conversation for business").** Vetted, human-origin expert articles and data briefs under a free republish licence, sent to local papers, trade outlets, newsletters and Patch-type sites. Each copy carries a pickup pixel and a canonical/credit line.
   - *Why incumbents won't copy it:* they sell request access; giving content to outlets free undercuts their supply partners and seat pricing.
   - *Moat:* a two-sided network. Outlets subscribe to the feed, and the pickup data is ours alone.
   - *2-week test:* 5 experts, 10 articles, pitched to 200 single-source-county papers and 50 trade newsletters. Measure the pickup rate.
2. **Rapid Reaction Desk (a business SMC).** Watch public triggers (central bank decisions, earnings, filings, new regulation, viral news), collect 60-second expert reactions within an hour, and push one roundup to opted-in journalists.
   - *Moat:* journalists come to us. This builds the opt-in journalist list legally, which incumbents get only from requests.
   - *Test:* 3 events in one beat, 20 opted-in journalists. Track the share who quote anything.
3. **Localised data kits.** One original dataset (DOI on Zenodo) is turned into a distinct story version per region or county, with a chart and an expert quote. This fits Google's rules (no identical copies) and starved local desks.
   - *Test:* one dataset, 50 regional versions, then count pickups.
4. **AI-citation layer (GEO as a product).** Put each expert's take where AI engines cite: LinkedIn articles, YouTube explainers, Wikidata, an own newsroom page with NewsArticle schema, Medium. Track whether ChatGPT and Perplexity cite the expert on target questions.
   - *Moat:* incumbents measure placements, not AI citations.
5. **Outcome pricing.** Charge per verified pickup or per AI citation (credits) on top of a low base. This conflicts with incumbents' seat and subscription models.
6. **Free-release record.** Every story also goes to PRLog, openPR and EIN in distinct versions with nofollow links, for dated, crawlable proof that AI crawlers find. Write it human-origin, since PRLog bans machine text.
7. **Underserved segments.** Non-English markets, nonprofits, academics and open-source projects. The Conversation's academic model plus a multilingual wire is wide open.
8. **Requests as one input, not the product.** Bluesky and X journorequests and forwarded digests feed the same pipeline, never the headline.

## The compounding chain 🔶
Original data (DOI) → regional kits → Expert Wire pickups (tracked) → free-release record → LinkedIn/YouTube/newsroom versions → AI engines cite the expert → credibility raises future pickup rates → pooled outcome data improves which stories we make. Each loop makes the next one cheaper. That data loop is the edge, not voice input.

## Risks
- Google link-spam rules: nofollow or brand links only, a unique version per outlet, never sell links.
- Content quality: human-origin text, a fact-check preset in StaRouter, and editorial approval by the expert.
- Outlet AI policies: disclose AI processing and follow Art 50 marking.
- Republish licence abuse: no AI-training clause, as The Conversation uses.

## Still to research
Matte-release syndicators (StatePoint, Family Features, NAPS, Brandpoint) as paid comparables; ProPublica republishing; Newswise and SciLine; PodMatch; Wikipedia COI and reliable-source rules; Reddit, LinkedIn and Medium automation terms; open-submission op-ed and trade-mag lists at scale.

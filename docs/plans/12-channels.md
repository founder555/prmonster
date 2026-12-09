# 12 · Channels: messaging apps, AI-assistant directories & MCP, integration marketplaces

Compiled 2026-11-19 from round-2 research notes (`round2-findings-raw.md`, section L16–18). These figures came from subagent reads and search excerpts and are **unverified** unless a verification note says otherwise. Where the notes gave no URL, the row points to the official page we'd expect and marks it (unverified).

**Main takeaway:** PRBot is a web dashboard plus email. Experts (doctors, lawyers, founders) don't live in dashboards. They live in WhatsApp, Telegram, Slack and, more and more, inside ChatGPT/Claude/Gemini. Three cheap channel moves: (1) a **voice-note approval loop** on WhatsApp/Telegram (approve a pitch in 10 seconds, which is also our human-origin proof, see 09); (2) an **earned-media MCP server** listed in every AI-assistant directory, with billing on our own site (ChatGPT bans selling inside plugins); (3) **integrations** (Zapier, n8n, WordPress, HubSpot) as distribution, not just features.

---

## L16 · Messaging channels

| Channel / fact | Price | Free tier | Licence / status | Date | Source |
|---|---|---|---|---|---|
| **WhatsApp Cloud API** | Marketing $0.025/msg; utility/auth/service $0.0034/msg (rates vary by country; unverified) | Service messages charged per message again from 1 Oct 2026 (the "1,000 free/mo" figure is unverified) | **Meta Terms for WhatsApp Business Platform §4.7 "AI Providers" (verified):** providers of LLMs, gen-AI platforms, general-purpose assistants are banned from using the platform to offer those technologies *when they are the primary (not incidental or ancillary) functionality*. Allowed only where Meta is legally required: Italy (from 16 Feb 2026), Brazil (11 Mar 2026, charged), EEA incl. **Cyprus**, Greece, Germany etc. (11 Mar 2026; free since 13 May 2026), Türkiye (15 Oct 2026, free). **UK is not on the list.** Also: WhatsApp data can't train AI models, except fine-tuning a model for your exclusive use | Terms last modified 2026-09-23 | https://www.whatsapp.com/legal/business-solution-terms · https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing/ai-providers |
| **Telegram Bot API** | Free | Free | Telegram ToS; digital goods must be sold in Telegram Stars (~$0.013/Star); since May 2026 users can connect a bot to reply from their own account | 2026-05 | https://core.telegram.org/bots/api (unverified) |
| **Slack** (non-Marketplace apps) | Free | — | Rate limit **1 req/min** on `conversations.history`/`replies`; no LLM training on Slack data; AI disclosure required | 2025–26 | https://api.slack.com/changelog (unverified) |
| **Discord Premium Apps** | Discord takes 15% up to $1M, then 30% | — | Seller must be in US/EU/UK | 2026 | (unverified) |
| **iMessage** | No public API. Sendblue $100/mo/line; LoopMessage from $59.99/mo; BlueBubbles free (needs always-on Mac) | BlueBubbles | Grey-zone (relays via Apple ID) | 2026 | (unverified) |
| **Chrome extension** | $5 one-time developer fee | — | Single-purpose + data-use rules tightened from 1 Aug 2026 | 2026-08-01 | https://developer.chrome.com/docs/webstore/program-policies (unverified) |
| **AgentMail** (inboxes for agents) | Developer $20/mo | 3 inboxes, 3K emails/mo | Proprietary; has MCP | 2026 | https://agentmail.to/ (unverified) |
| **Twilio SMS (US)** | $0.0083/segment + carrier fees; 10DLC brand $4.50–46, $15/campaign | Trial credit | Proprietary | 2026 | https://www.twilio.com/en-us/sms/pricing/us (unverified) |

### What it means for us
- **WhatsApp should be fine for our use case, worldwide.** We are not offering a general-purpose assistant; AI drafting is *ancillary* to a PR service we deliver to our own customers, which §4.7 does not ban ("primary rather than incidental or ancillary", Meta's sole discretion). Keep the bot narrow (approve/edit/skip pitches, no open chat) so it can't be read as an assistant. Do not train shared models on WhatsApp message data. Marketing-rate templates (~$0.025) are only needed for proactive "new request matched" pings outside the 24h window; utility templates are ~$0.0034. 100 clients × 20 pings/mo ≈ $7–50/mo.
- **Telegram is free** and good for the EU/Cyprus/Eastern-Europe market. Sell subscriptions on our website, not via Stars, so the bot only delivers service (check Telegram's rule that digital goods *inside* the bot must use Stars).
- **Slack's 1 req/min history limit** for non-Marketplace apps kills "read the channel" features; design Slack as notify + slash-command approve only, or go through Marketplace review.
- **iMessage is not worth it** at launch (cost per line, grey-zone relays). US clients can use SMS or email.
- **AgentMail** gives each client a dedicated inbox to forward request digests (HARO, SourceBottle, Qwoted emails) into: cheap, and it avoids us needing Gmail OAuth scopes (Google's restricted-scope audit is expensive).

### Novel features
1. **Voice-note approval loop (WhatsApp/Telegram, EU/UK first).** *What:* when a strong match lands, the expert gets a message: request summary, draft pitch (≤200 words), buttons "Send / Edit / Skip". They can reply with a voice note ("make it shorter, mention our 2025 study"); we transcribe, redraft, and ask again. Approval is time-stamped and signed into the Proof Card (09, L8) as human-origin proof. *Why nobody does it:* PRBot sends autonomously; others use web dashboards. *Free build:* Telegram Bot API (free), WhatsApp Cloud API (≈free at our volumes), Whisper (MIT), our drafter.
2. **Per-client agent inbox for digest parsing.** *What:* each client gets `name@in.ourdomain` (AgentMail or our own SES/Postfix); they subscribe that address to HARO, Qwoted, SourceBottle etc. We parse every digest, match, and push matches to their chat channel. *Why nobody does it:* tools either scrape platforms (ToS risk) or ask for full Gmail access. *Free build:* AgentMail free tier for pilots, then Amazon SES inbound (cheap) or Postfix + our parser.
3. **"Reply from your own account" Telegram mode.** *What:* using Telegram's May-2026 feature letting users connect a bot to their account, the expert can let our bot draft replies to journalists who DM them on Telegram, approved with one tap. *Why nobody does it:* very new feature; PR tools ignore Telegram. *Free build:* Telegram Bot API.
4. **Slack/Teams "PR desk" for agencies.** *What:* a slash command (`/pitch approve 42`) and a daily digest in the agency's channel, no history reading (avoids the 1 req/min limit). *Why nobody does it:* agency PR tools are dashboard-first. *Free build:* Slack Bolt (MIT), Teams Bot Framework (MIT).

---

## L17 · AI-assistant directories & MCP

| Directory / fact | Price | Free tier | Licence / status | Date | Source |
|---|---|---|---|---|---|
| **ChatGPT App Directory → renamed Plugin Directory** | Free to list | — | **Selling digital goods/subscriptions inside the plugin banned**; custom GPTs retire 11 Dec 2026 | 2026-07-09 | (unverified) |
| **Claude Connectors Directory** | Free to list | — | Submitter needs a paid Claude plan; remote HTTPS MCP server, OAuth, `readOnlyHint`/`destructiveHint` on tools, test account required; ~1,002 connectors | 2026 | https://support.claude.com/ (unverified) |
| **Official MCP Registry** | Free | — | Preview; namespace verified by DNS or GitHub; ~45–62K servers | 2026 | https://registry.modelcontextprotocol.io/ (unverified) |
| **Smithery** | — | — | **Hosting shut 31 Oct 2026**; now a directory run by Arcade | 2026-10-31 | (unverified) |
| **Glama** | Free; "boosted" listing $49/mo | Yes | ~120K servers | 2026 | https://glama.ai/mcp/servers (unverified) |
| **mcp.so** | Free, or $39 for a dofollow link | Yes | Directory | 2026 | https://mcp.so/ (unverified) |
| **Gemini Connected Apps Platform** | — | — | Preview | 2026-10-28 | (unverified) |
| **Microsoft 365 Copilot Agent Store** | — | — | Needs Partner Center validation | 2026 | (unverified) |

### What it means for us
- **One MCP server, many directories.** Build a remote HTTPS MCP server once (OAuth, annotated tools) and list it in Claude Connectors, the ChatGPT Plugin Directory, the official MCP Registry, Glama, mcp.so, and Gemini when it opens. Each listing is a backlink and a discovery channel.
- **Billing stays on our site** (ChatGPT bans in-plugin sales). The MCP server is free to connect; useful tools require a logged-in paid account (OAuth).
- Featured (HARO owner) and Medialyst already ship MCP servers (see 06). An MCP that *only* lists requests is not differentiated. Ours should do the full loop with human approval and proof.
- Directory SEO: mcp.so's $39 dofollow link and Glama's free listing are cheap authority links for a new domain (see 14 growth).

### Novel features
1. **Earned-media MCP server with human-approval tools.** *What:* tools such as `find_opportunities(beat, region)`, `draft_pitch(request_id)`, `request_expert_approval(pitch_id)` (sends to the expert's WhatsApp/Telegram, marked `destructiveHint: false`), `get_proof_card(expert)`, `log_ai_answer_error(...)` (08, L6). The send tool is only available after approval, so the assistant can't spam on its own. *Why nobody does it:* existing PR MCPs are read-only feeds or auto-send. *Free build:* official MCP TypeScript SDK (MIT), Vercel deploy, our OAuth.
2. **"Ask your AI who to pitch" for journalists.** *What:* a separate read-only MCP for journalists: "find me 5 verified cardiologists in the UK who've commented on statins" → returns Proof Cards. Goes in the same directories. *Why nobody does it:* nobody serves the journalist side inside AI assistants. *Free build:* same SDK, our verified expert index (09).
3. **Directory-wide listing pack.** *What:* one manifest generator that outputs the metadata each directory needs (MCP Registry `server.json`, Claude test account notes, ChatGPT plugin metadata, Glama/mcp.so entries) and tracks listing status. Could later be a free tool for other builders (SEO magnet). *Why nobody does it:* directories are new and fragmented. *Free build:* a small script + GitHub Action.

---

## L18 · Integration marketplaces

| Marketplace / fact | Price / cut | Free tier | Rules / status | Date | Source |
|---|---|---|---|---|---|
| **Zapier** | Free to build | — | ~1-week review; 90-day beta; Silver partner tier at 50 active users | 2026 | https://docs.zapier.com/platform/publish/integration-publishing-requirements (unverified) |
| **n8n** verified community nodes | Free | — | From 1 May 2026: must be MIT and published with GitHub Actions provenance | 2026-05-01 | https://docs.n8n.io/integrations/community-nodes/ (unverified) |
| **Make** | Free | — | Public apps are permanent once published | 2026 | (unverified) |
| **Shopify App Store** | 0% on first $1M, then 15% | — | — | 2026 | (unverified) |
| **WordPress.org plugin directory** | Free | — | Bans trialware; Guideline 9 bans "offering to drive more traffic"-style claims | 2026 | https://developer.wordpress.org/plugins/wordpress-org/detailed-plugin-guidelines/ (unverified) |
| **Webflow Marketplace** | No listing fee | — | — | 2026 | (unverified) |
| **HubSpot App Marketplace** | Free | — | Listing needs 3 installs; certification needs 60 installs within 6 months | 2026 | (unverified) |
| **AppSumo** | AppSumo split 95%/70% (by who drove the sale); founders report ~24–33% net | — | Lifetime-deal marketplace | 2026 | (unverified) |
| **Product Hunt** | Free | — | ~3–4% of launches featured in 2026; ~80 upvotes typical for featured | 2026 | (unverified) |

### What it means for us
- **Zapier + n8n first.** Both are free; the PR/SEO crowd lives there (06 shows n8n HARO templates). n8n requires an MIT node, which fits an open-core play.
- **WordPress plugin, carefully worded.** Huge reach to the SMB/blogger market PRBot targets, but no trialware and no "drive more traffic" claims; it must be useful free (e.g. a live "As featured in" + Proof Card block).
- **HubSpot** fits agencies; the 3-install threshold is easy, 60 for certification is a 6-month target.
- **AppSumo is a cash/launch lever, not a business** (~24–33% net and lifetime-deal customers churn support). Use only for a capped launch if at all.
- **Product Hunt** is cheap to do but only ~3–4% get featured; treat as a backlink, not a growth plan.

### Novel features
1. **Zapier/n8n trigger "new journalist request matched".** *What:* a trigger that fires with request, fit score, draft pitch and approval link; actions "approve pitch", "add placement". Users wire it into their CRM, Notion, Slack. *Why nobody does it:* request platforms don't expose matched-request triggers; PRBot has no integrations. *Free build:* Zapier Platform CLI, n8n node (MIT, GitHub Actions provenance).
2. **WordPress "live press trust card" plugin.** *What:* a block showing the client's verified placements (logos linked to articles), podcast appearances and Proof Card, auto-updated from our API, with Organization/Person schema (`subjectOf`, `sameAs`) for AI visibility (08, L6). Free forever; the paid product is getting the placements. *Why nobody does it:* "As featured in" bars are static images with no proof or schema. *Free build:* WordPress block API (GPL-compatible), our public API.
3. **Agency white-label.** *What:* agencies run the whole thing under their brand: custom domain Proof Cards, their WhatsApp/Telegram number, client sub-accounts, HubSpot sync. *Why nobody does it at this price:* PRBot charges per client per year; white-label PR tools are enterprise. *Free build:* multi-tenant Next.js, Telegram bots per agency, HubSpot API.

---

## Verification notes (2026-11-19)
Checked by opening the source pages on 2026-11-19.

1. **WhatsApp "AI Providers" clause verified, with corrections.** It is not in the WhatsApp Business *Messaging Policy* (https://business.whatsapp.com/policy, updated 2026-09-23, has no AI clause). It is **§4.7 of the Meta Terms for WhatsApp Business Platform** (https://www.whatsapp.com/legal/business-solution-terms, last modified 2026-09-23). The ban only bites when AI is the *primary* functionality offered; using an AI Provider as your Solution Provider is allowed; WhatsApp data may not train AI models except a fine-tune for your exclusive use. Allowed markets per Meta's AI-provider pricing page (updated 2026-10-15): Italy, the EEA (all 27 EU states minus Italy listed separately, plus Iceland, Liechtenstein, Norway; Cyprus included), Brazil and Türkiye. **The UK is not included.** The notes' "EEA interim measures 9 Jun 2026 under appeal T-521/26" was not on these pages and stays unverified. Source for markets: https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing/ai-providers
2. **Effect on our plan:** the voice-note approval loop (L16 feature 1) is a narrow, ancillary use, so it should be allowed in every market including the UK. If we ever add an open "ask our PR AI anything" chat on WhatsApp, it is only safe in EEA/Italy/Brazil/Türkiye.

**Still unverified in this file:** per-message WhatsApp rates and the 1,000-free figure; Telegram Stars rate and the May 2026 "reply from own account" feature; Slack 1 req/min limit; Discord Premium Apps split; iMessage relay prices; Chrome policy date; AgentMail tiers; Twilio/10DLC fees; all L17 directory facts (ChatGPT Plugin Directory rename/ban, custom GPT retirement date, Claude Connectors requirements and count, MCP Registry counts, Smithery shutdown, Glama/mcp.so prices, Gemini/M365 status); all L18 marketplace rules and splits.

## Post-launch idea: Photon (added 2026-12-09, Sam said yes)
Photon (photon.codes) gives one API for iMessage, WhatsApp, Telegram, SMS, Slack, Discord, email from our domain, and voice calls (SIP to Retell, ElevenLabs, LiveKit, Twilio), with polls, mini apps and audit logs. Idea: customers approve or reject a submission by replying on WhatsApp or iMessage, and get the Monday impact report there. Not before launch (Feb 2027); email via Novu covers it now. Check pricing and the free plan before building.

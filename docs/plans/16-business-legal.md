# Better-PRBot research, layer 16: segments, business models, legal & funding (L28–L30)

Captured 2026-11-19. Source: round2-findings-raw.md §"L28–30" plus 10 verification fetches on 2026-11-19 (log in §7). Avoids repeating 02-competitors-risk.md (risk register R1–R12, wedges 1–10); this file goes deeper on markets, pricing mechanics, country-by-country email law, launch compliance and non-dilutive funding.

> **This is research, not legal advice.** Have a Cyprus-qualified lawyer (and a UK/US one before selling there) confirm every item marked as legal before launch.

Verification key: ✅ checked against the primary source on 2026-11-19 · ◐ secondary source only (vendor blog, law-firm note, press) · ❌ unverified, from earlier subagent notes · ⚠ corrected during verification.

---

## 0. TL;DR

- **Market gap looks real and local (unverified this round):** every non-English journalist-request service the earlier research found (DACH, France, Spain, MENA, Africa) is human-run and fragmented; **none AI-led, and none found for Greek/Cyprus**. A bilingual EL/EN request board is a supply wedge PRBot cannot copy from the US.
- **Outcome pricing is now normal SaaS:** Intercom $0.99/resolution, Zendesk $1.50–2.00/resolution (unverified). "Pay per verified placement" is not exotic; the mechanics push us to **prepaid credits released on verified live placement**, not escrow: card holds last 7 days, and Stripe's 30-day extended auth is IC+-only, +0.08% for our merchant category, Visa/Mastercard only for SaaS, and networks intend it for cases where the final amount is unknown (✅ Stripe docs).
- **Cold pitching is a per-country legal problem:** CY, GR, DE, ES, IT, NL treat unsolicited marketing email to companies as opt-in; FR and UK are opt-out for B2B; US is opt-out (CAN-SPAM). **Cyprus is confirmed and strict** (✅): s.106 covers natural persons; Order 34/2005 extends consent to legal persons; the Commissioner says addresses taken from public sources cannot be used and that **an email asking for consent is itself unlawful**. Replying to a journalist's own request is treated as solicited (our inference). So: reply-first product, cold outreach only behind a country switch.
- **AI Act Art 50 (✅ EUR-Lex + Commission FAQ):** the 2 Dec 2026 grace (new Art 111(4)) covers only 50(2) marking for systems already on the market before 2 Aug 2026. **A new product must machine-mark outputs (50(2)) from day one**, and must tell people when they are talking to an AI (50(1)), e.g. a journalist-facing chatbot on our board. Pitches are private correspondence, so 50(4) deployer disclosure probably does not bite, but keeping a human-review log is cheap insurance and a sales feature.
- **Funding (✅):** Cyprus RIF Pre-Seed/0526 (up to €119,999) closed 11 Sep 2026 with 284 proposals; no SEED call planned. ⚠ The €80k Pre-Seed / €250k Seed-GO figures come from RIF's **2028–2034 portfolio** consultation (closed 2 Nov 2026), so they are years away, not the next round. EIC Accelerator short proposals are always open; 2027 full-proposal cut-offs are 20 Jan, 17 Mar, 1 Sep, 4 Nov 2027. The EU AI Office EDIH call closes **17 Dec 2026, 17:00 CET**, and wants mature, deployed products only (no MVPs), so we are probably too early for round 1. Cyprus IP Box (~3% effective) suits a software company (unverified).

---

## 1. L28: Segments and markets

### 1a. Facts

| Fact | Figure | Date | Source | Verified? |
|---|---|---|---|---|
| DACH journalist-request services are fragmented | Recherchescout 2,000+ journalists; idw (science); Linkship counted 11 DACH services | 2026 | recherchescout.de; idw-online.de; linkship.de (blog) | ❌ |
| French request services, all human-run | Rajaa, PressValue, ResponseSource.fr, Mediateeze | 2026 | vendor sites | ❌ |
| Spain | Reportaro | 2026 | reportaro.com | ❌ |
| MENA | Presscale, 5,000+ experts | 2026 | presscale.com | ❌ |
| Africa | Media Alerts ZA, MyPR, SourceHer, Egab (3,000+ journalists) | 2026 | vendor sites | ❌ |
| Greek / Cyprus journalist-request service | **none found** | 2026-11 | absence of evidence in round-2 search | ❌ (negative finding) |
| Academic expert directories | ExpertFile $399/mo; Science Media Centres and SciLine free | 2026 | expertfile.com; sciline.org | ❌ |
| US local news deserts | 238 news-desert counties; ~170 newspaper closures in the past year | 2026 | Medill State of Local News 2026 | ❌ |
| EU "Have Your Say" consultations | ~4,100 initiatives listed | 2026 | ec.europa.eu/info/law/better-regulation/have-your-say | ❌ |
| Crypto PR pricing | Chainwire $1,399–$13,499 (nofollow links); Cointelegraph sponsored ~$6–7k | 2026 | chainwire.org; media kits | ❌ |
| PR software market size | $9–17B (2025), estimates vary widely by analyst | 2025 | analyst reports | ❌ (use as a range only) |

### 1b. What it means for us

- PRBot is US-only (02-competitors-risk §5 wedge 10). The non-English request market has **demand-side supply already organised by humans**, so we can aggregate rather than build journalist networks from scratch, and add the AI layer nobody has.
- The **Greek/Cypriot gap** is the cheapest beachhead: small, founder-local, bilingual, and EL is under-served by LLM tooling (a quality moat if we tune for it).
- **Academics** are a high-quality, under-monetised supply of experts (journalists trust them; SMCs are free but slow). A cheap university tier undercuts ExpertFile.
- **Crypto/Web3** buyers already pay $1.4k–$13k per nofollow placement: high willingness to pay, but MiCA marketing rules make a compliance pack mandatory (§3).
- US local-news collapse shrinks one supply pool; do not build on US local outlets.

### 1c. Novel features / moves (L28)

1. **"Ρεπορτάζ Request" bilingual EL/EN journalist request board (Cyprus + Greece).**
   - Free for journalists: post a request in Greek or English via web form, email-to-post address, or WhatsApp/Viber bot (Cypriot newsrooms run on Viber).
   - Experts see requests auto-translated both ways; reply drafted in the journalist's language from the expert's own voice note.
   - Seed supply: Cyprus Union of Journalists members, CNA, Philenews, in-cyprus, Kathimerini Cyprus, Greek regional press; offer journalists "verified expert in 1 hour" SLA.
   - Moat: we own first-party request data (Featured owns HARO's; nobody owns this).
   - KPI: 30 active journalists and 50 requests/month by month 3.
2. **Aggregator-partner layer for fragmented EU services.** Instead of competing with Recherchescout/Reportaro/PressValue, offer them a white-label "AI-assisted, human-approved answer" widget and a revenue share (e.g. 20% of expert subscriptions referred). We get supply, they get monetisation; their journalists see only human-approved replies.
3. **University tier (<$399/mo ExpertFile anchor).** €99/mo per faculty or €2,500/yr per press office: verified academic profiles (ORCID + institutional email check), alerts matched to publications, press-office approval queue, bilingual output. Free for individual PhD students with an .ac/.edu email (supply + word of mouth).
4. **EU consultation response assistant.** Matches clients to open "Have Your Say" consultations in their sector, drafts a position from their own inputs, tracks deadlines, and pitches the submitted position to trade press ("we told the Commission X"). Turns a regulatory chore into earned media; nobody packages this.
5. **Vertical compliance packs** as paid add-ons: Crypto/MiCA, Legal (ABA/SRA), Medical (GMC/ASA/national codes), Finance (FCA/ESMA). Each pack = rule-checklist prompts + forbidden-claim filters + mandatory disclaimers + reviewer sign-off field (specs in §3c).

---

## 2. L29: Business models

### 2a. Facts

| Fact | Figure | Date | Source | Verified? |
|---|---|---|---|---|
| Intercom Fin outcome pricing | $0.99 per resolution on $49 base seat; $9.99 per sales qualification | 2026 | intercom.com/pricing | ❌ |
| Zendesk outcome pricing | $1.50–2.00 per automated resolution; "Outcome Budget" launched 10 Nov 2026 | 2026-11 | zendesk.com | ❌ |
| Payper (NZ) | pitch fee + success fee model | 2026 | vendor site | ❌ |
| Place & Pay | €2,400–8,900, charged only after publication | 2026 | vendor site | ❌ |
| Presscart | refund or credit if placement fails | 2026 | presscart.com | ❌ |
| Stripe card authorisation window | 7 days for online customer-initiated card payments (Visa merchant-initiated: 5 days) | 2026 | https://docs.stripe.com/payments/place-a-hold-on-a-payment-method | ✅ |
| Stripe extended authorisation: availability | **IC+ pricing only** (blended-pricing accounts must ask support); Visa, Mastercard, Amex, Discover only; not for Link as separate method | 2026-11 | https://docs.stripe.com/payments/extended-authorization | ✅ |
| Stripe extended authorisation: window and fee | Mastercard 30 days all categories; Visa 29 d 18 h; for Visa "all other merchant categories" (i.e. ours) **+0.08% per transaction**; Amex and Discover only travel/lodging/rental categories, so **no extended auth for a SaaS on Amex/Discover**; customer-initiated only | 2026-11 | same | ✅ |
| Stripe compliance note | "for many networks extended validity windows are only for cases where you don't know the final amount" at authorisation | 2026-11 | same | ✅ |
| Stripe Connect manual payouts | funds can be held up to 90 days (EU) | 2026 | docs.stripe.com/connect/manual-payouts | ❌ |
| Escrow | Stripe is not a licensed escrow; use credits / delayed capture | 2026 | Stripe docs (inference) | ◐ |
| Marketplace take rates | Upwork 18.7%, Fiverr 28.0% | 2025–26 | company filings | ❌ |
| Agency economics | 2–3x markup, 30–50% gross margin; Reporter Outreach $3,000/mo for ~7 placements | 2026 | agency sites | ❌ |
| Stripe Atlas | perks partner form exists (we can list a perk) | 2026 | stripe.com/atlas | ❌ |

### 2b. What it means for us

- Buyers now accept "pay for outcome" from mainstream SaaS. PRBot's guarantee is weak (refund once, first month: 02 R12/wedge 8). We can make the outcome the unit of price.
- Card holds cannot cover the 2–8 week lag between pitch and publication. **Prepaid credits** (revenue held as a liability until a verified placement, or rolled over/refunded) are the clean mechanism; extended auth is only useful for short-cycle products (e.g. a 30-day "first quote" trial).
- The agency benchmark is ~$430/placement (Reporter Outreach $3,000/7). Pricing at $99–199 per verified placement still leaves room for a 60%+ margin if our cost per placement (LLM + human review time) stays under ~$40 (see 03-cost-model.py).
- A white-label tier lets agencies keep their 2–3x markup while we take platform revenue: we become their supply, not their competitor.

### 2c. Novel features / moves (L29)

1. **Placement Credits ("pay only for what goes live").**
   - Customer buys credit packs (e.g. 3 credits €390, 10 credits €1,100). Stripe Checkout one-off payment; credits recorded as deferred revenue.
   - A credit is consumed only when the **Placement Verifier** confirms: URL live, customer named, quote present (fuzzy match ≥0.8 against the approved pitch), and, if sold as such, link present with rel attribute recorded. Screenshot + Wayback snapshot saved as evidence.
   - Unused credits roll over 12 months, then refundable on request (removes the FTC "refund-guarantee" trap seen in Air AI: 02 R7).
   - Disputes: customer can contest a consumed credit within 14 days; human review.
2. **Hybrid "base + outcome" plan (Intercom-style).** €49/mo base (alerts, drafting, approval app, journalist CRM) + €0.99 per approved pitch sent + €99 per verified placement, with a customer-set monthly **Outcome Budget cap** (copying Zendesk's Nov 2026 move) so spend is predictable.
3. **"First quote in 30 days or no charge" trial, built on a card-on-file, not a hold.** Verification changed this spec: extended auth needs IC+ pricing, costs +0.08% on Visa for our category, is unavailable on Amex/Discover for SaaS, and networks intend it for an unknown final amount (ours is known), so a 30-day hold is a network-rules risk. Instead: SetupIntent saves the card at signup (€0), we charge the fixed price only after the Placement Verifier confirms the first live placement, and the user is emailed 48 h before charge with a one-click dispute. Keep extended auth as an option only if Stripe confirms it in writing for our MCC.
4. **Agency white-label tier.** €299/mo for 10 client workspaces, client-branded approval links and reports, per-client verified expert profiles, agency sets its own resale price. No take rate on placements (vs Upwork 18.7%/Fiverr 28%), which is the pitch.
5. **Public yield ledger as pricing proof.** Live page with cost per verified placement by vertical and country; doubles as FTC substantiation (02 wedge 7) and marketing.
6. **Perk bundles:** list a perk on Stripe Atlas, and partner with Cyprus programmes (IDEA, RIF grantees, EDIHs) to give every funded startup 3 free credits: distribution to exactly the founders who need press.

---

## 3. L30: Legal

### 3a. Facts

| Fact | Figure | Date | Source | Verified? |
|---|---|---|---|---|
| Digital Omnibus on AI, Reg (EU) 2026/1744 | new Art 111(4): providers of generative systems "placed on the market before 2 August 2026 shall take the necessary steps in order to comply with Article 50(2) by 2 December 2026" (recital 38: four-month transition); all other Art 50 duties apply from 2 Aug 2026 | in force 27 Jul 2026 | https://eur-lex.europa.eu/eli/reg/2026/1744/oj/eng ; https://digital-strategy.ec.europa.eu/en/faqs/transparency-obligations-under-article-50-ai-act | ✅ |
| Art 50(1) | systems that interact directly with people must tell them they are talking to an AI, from first interaction, unless obvious | applies 2 Aug 2026 | Commission FAQ (same URL) | ✅ |
| Art 50(2) scope limits | not required for "assistive function for standard editing"; a **narrow B2B / industrial-context exemption** exists under conditions in the guidelines; machine-to-machine outputs and source code out of scope; AI translation listed as standard editing (guidelines point 92, per secondary source) | 2026 | Commission FAQ; governancedocs.com (translation point) | ✅ (FAQ) / ◐ (translation) |
| Art 50 Code of Practice | voluntary; assessed as adequate by Commission and AI Board; signatories get presumption-like legal certainty; non-signatories face more information requests | 2026 | Commission FAQ | ✅ |
| Art 50(4) deployer disclosure exemption | text must be (1) published, (2) informative to the public, (3) on matters of public interest; exempt if it underwent human review or editorial control and a person holds editorial responsibility | Commission guidelines C/2026/6005 | Commission FAQ; https://eur-lex.europa.eu/eli/C/2026/6005/oj/eng | ✅ (FAQ) |
| "Human review" definition | "deliberate examination of the substance of the content by one or more natural persons possessing relevant knowledge and professional judgement"; editorial control includes fact-checking and source trustworthiness; spell/grammar checks do not count; editorial responsibility = a person holds ultimate legal responsibility for publication | 2026 | Commission FAQ | ✅ |
| Private professional correspondence | treated as "not published", so pitches to journalists are likely outside 50(4); provider still bears 50(2) marking | 2026 | C/2026/6005 (via Orrick) | ◐ |
| Art 50 fines | up to €15M or 3% worldwide turnover; proportionality for SMEs and small mid-caps; enforced mainly by national market-surveillance authorities | 2026 | Commission FAQ | ✅ |
| Cyprus cold email: statute | s.106(1): email for direct marketing allowed only to subscribers who gave prior consent; a following subsection limits (1)–(2) to natural persons and leaves legal persons to separate protection (numbered (3) on CyLaw, (5) in Revexa's reading of the consolidated text) | Law 112(I)/2004 as amended to 23(I)/2022 | https://cylaw.org/nomoi/enop/ind/2004_1_112/section-scb7627575-4540-c8ab-74d1-0d41670d2dd7-aie4e9734a-b7f5-b839-d2fa-60e10b6b456c.html | ✅ (Greek text via search excerpt; page fetched but garbled encoding) |
| Cyprus: legal persons | Order KDP 34/2005 (telecoms regulator) art 5: marketing email to a company only if it has declared it wants such messages; consent obtained in printed/electronic form | 2005 | ICLG Cyprus 2024; Legal 500 (Ktenas) 2024; Revexa 2026-11-02 | ◐ (3 concurring secondary sources; Order text not fetched) |
| Cyprus Commissioner guidance | Aug 2023 guidance: consent must be obtained from legal persons too; notice 16 Feb 2024: contacts from publicly accessible sources may not be used for ads; **an email asking for consent is itself unlawful**; unsubscribe link alone does not make it lawful | 2023–24 | archived dataprotection.gov.cy copies via Revexa; Harris Kyriakides 2024-04-22 | ◐ (gov.cy returned 403 to our fetch) |
| Cyprus fines | Commissioner up to €200,000 (s.107B); OCECPR up to €170,800 (€341,720 repeat) for Order breaches; no published B2B-email decision found | 2026 | Revexa (citing KDP 300/2008) | ◐ |
| Countries with B2B opt-in for email marketing | GR, DE, ES, IT, NL (plus CY) | 2026 | general law-firm guides | ◐ |
| Countries with B2B opt-out | UK (corporate subscribers), FR (if relevant to the recipient's job) | 2026 | ICO PECR guidance; CNIL | ◐ |
| Solicited replies | answering a journalist's own published request is not unsolicited marketing | inference | — | ◐ (inference) |
| GDPR basis for journalist data | legitimate interest; Art 14 notice when data not collected from the person | GDPR | GDPR Arts 6(1)(f), 14 | ✅ (statute text well known) |
| Opt-in journalist data exists | Matris (FR) sells "100% opt-in RGPD" journalist database | 2026 | matris.fr | ❌ |
| DSA micro/small enterprise relief | exempt from Art 15 (transparency reporting) and Arts 19–28 (online platform duties); hosting duties Arts 11–14, 16–18 still apply | DSA 2022/2065 Art 19 | eur-lex DSA | ◐ |
| UK DMCC Act Sch 20 | banned practice 12 (paid editorial content without disclosure), 13 (fake reviews) | in force 6 Apr 2025 | legislation.gov.uk | ◐ |
| CMA enforcement | ~£4.7M fines in year 1; 5 fake-review investigations | 2026 | CMA press | ❌ |
| FTC Fake Reviews Rule 16 CFR 465 | civil penalty ~$51,744 per violation (2026 inflation adjustment cancelled) | 2026 | ecfr.gov; FTC | ❌ |
| FTC Endorsement Guides §255.3 | expert endorsements must reflect genuine expertise and exercise of it | 2023 | ecfr.gov/.../section-255.3 | ✅ (cited in 02) |
| CAN-SPAM | no B2B exemption; up to $53,088 per email; identify as ad, valid postal address, opt-out honoured within 10 business days | 2025–26 | ftc.gov CAN-SPAM guide | ◐ |
| ABA Model Rule 7.2(b) | lawyers may pay for advertising/publicists but not give value for a recommendation | current | americanbar.org | ◐ |
| New York | bars paying for inclusion in a news item (attorney advertising rules) | current | NY Rules of Prof. Conduct 7.1 | ❌ |
| MiCA Arts 7, 29, 53 | crypto-asset marketing must be identifiable as marketing, fair, clear, not misleading, consistent with the white paper, with mandatory disclaimer | in force 30 Dec 2024 | MiCA Reg (EU) 2023/1114 | ◐ |
| UK doctors (GMC Good Medical Practice 2024, paras 88–93) | all professional communication accurate, not false or misleading: check accuracy, do not omit relevant info, do not minimise risk, **do not present opinion as established fact**; public communication (media, advertising, endorsement): declare conflicts of interest, do not exploit vulnerability or lack of medical knowledge; para 82: be honest about experience, qualifications and current role; social-media guidance adds: comply with CAP/ASA/CMA codes | in effect since 30 Jan 2024 | https://www.gmc-uk.org/professional-standards/the-professional-standards/good-medical-practice/domain-4-trust-and-professionalism | ✅ |
| UK solicitors (SRA Code of Conduct, 8.8–8.9) | 8.8 publicity accurate and not misleading (incl. charges); 8.9 no unsolicited approaches to members of the public (except current/former clients) to advertise legal services; 1.4 do not mislead or be complicit in others misleading; 5.1–5.2 referral-fee rules; paras 8.1–8.11 apply when serving the public; SRA has a separate "Misuse of AI" warning notice | current version from 11 Apr 2025 | https://www.sra.org.uk/solicitors/standards-regulations/code-conduct-solicitors | ✅ |

### 3b. What it means for us

- **Art 50(2) from day one** is a hard engineering requirement, not a roadmap item. PRBot removed its marking statement on 17 Nov 2026 (02 R8); we can make "compliant from launch" a sales line, honestly.
- The **core product is reply-based** (solicited), which sidesteps most ePrivacy cold-email law in all nine target countries. Any proactive pitching module must be **country-gated**.
- Pitches are private correspondence, so 50(4) disclosure likely does not apply to us or our customers, **but** the article the journalist publishes may quote AI-assisted text; a human-review log protects the customer if a regulator or publisher asks.
- Regulated professionals (lawyers, doctors, crypto, finance) are the highest-WTP segment and the highest-risk; packs must block the specific claims their regulators ban.

### 3c. Novel features / moves (L30)

1. **Art 50 Compliance Kit (built-in, exportable).**
   - 50(2) marking: every generated text carries (a) an invisible machine-readable marker in exported files (C2PA manifest for PDFs/images, `X-AI-Generated` / custom metadata in our API output, embedded metadata in .docx), and (b) a provenance record in our DB (model, prompt hash, timestamp, generation ID). Plain-text email bodies cannot carry robust watermarks; document this limitation and offer a signed provenance lookup URL instead (check against Code of Practice wording before launch).
   - Human-review log: per pitch, record who approved, when, which claims were fact-checked (checkbox per extracted claim with source link), and the diff between AI draft and sent text. Export as signed PDF/CSV per customer per month.
   - "Fact-check gate": the approve button stays disabled until each factual claim is ticked or deleted. Record the reviewer's relevant expertise (the Commission defines human review as examination of substance by someone with "relevant knowledge and professional judgement"), and name the person holding editorial responsibility. Spell/grammar edits are logged but never count as review.
   - B2B exemption check: the guidelines contain a narrow B2B exemption from 50(2) marking. Do not rely on it at launch; mark everything, and revisit with counsel.
   - 50(1): any AI that talks directly to journalists or experts (chat on the request board, voice-note assistant) shows "You're talking to an AI assistant" at first interaction.
2. **Reply-only compliance mode per country.** Workspace setting derived from the customer's and recipient's country (see §4 matrix): in opt-in countries, the outbound module only allows (a) replies to a journalist's published request, (b) contacts with a logged consent/prior relationship. Cold sends are blocked with an explanation. UK/FR/US allow B2B cold pitches with mandatory sender ID, opt-out link and suppression list sync.
3. **Journalist privacy layer (GDPR Art 14 by default).** First contact includes a one-line notice + link ("we process your work contact details on the basis of legitimate interest; source: your public request on X; opt out here"); a global journalist suppression list shared across all customers so one opt-out silences everyone (journalist-friendly positioning, 02 R3). Legitimate-interest assessment published.
4. **Vertical compliance packs** (paid add-on, €19–49/mo each):
   - *Legal (UK SRA / US ABA):* maps to SRA 8.8 (accurate publicity: no success-rate or award claims without proof), 8.9 (pitches go to journalists, never to members of the public; any consumer-facing outreach blocked), 8.10 (regulatory status line + SRA number in signature), 5.1–5.2 (no referral-fee-like payments for coverage); ABA 7.2(b) and NY ban on paying for inclusion in a news item; keeps a copy of all published publicity.
   - *Medical (GMC / national codes):* maps to GMP paras 82, 89–90: "opinion vs established fact" classifier (forces "in my view" phrasing or an evidence link), mandatory conflict-of-interest field, block on minimising risk or exploiting lack of medical knowledge, verified role/qualification line pulled from the GMC register; flags prescription-only-medicine mentions (UK POMs may not be advertised to the public; unverified here) and CAP/ASA claims.
   - *Crypto (MiCA):* inserts the MiCA disclaimer, checks claims against the uploaded white paper, labels any paid placement as marketing, blocks yield/return promises.
5. **Paid-placement disclosure guard (DMCC / UCPD / FTC).** If a placement is bought (sponsored, Chainwire-style), the system forces a "sponsored/advertisement" label in the brief and refuses to market it as earned. Testimonials on our own site only from verified customers with consent records (FTC 16 CFR 465, DMCC fake reviews).
6. **DSA-light hosting duties.** If we host journalist requests or expert profiles (the EL/EN board), implement notice-and-action form (Art 16), statement of reasons (Art 17), points of contact (Arts 11–12), T&Cs on content moderation (Art 14). Keep headcount/turnover evidence to claim the micro/small exemption from Art 15 and Arts 19–28.

---

## 4. Per-country cold-pitch matrix

Scope: **unsolicited** promotional email (a pitch for coverage to a journalist or business that did not ask). Replies to a journalist's own published request are treated as solicited in every row (inference; confirm with counsel). Journalists' work emails at a media company = legal-person/corporate recipient unless the address is personal (firstname@gmail) or the journalist is a freelancer (often treated as an individual/sole trader).

| Country | Law | Unsolicited B2B email to companies | To individuals / freelancers | Reply to journalist request | Product default | Verified? |
|---|---|---|---|---|---|---|
| **CY** | Law 112(I)/2004 s.106; Order KDP 34/2005; GDPR | **Opt-in** incl. legal persons (company must have declared it wants such email); public-source addresses unusable; consent-request emails unlawful | Opt-in; soft opt-in only for own customers, own similar products | Allowed (inference) | Reply-only; no "may I pitch you?" emails | ✅ statute / ◐ Order + Commissioner |
| **GR** | Law 3471/2006 Art 11; GDPR | **Opt-in** (Greek DPA applies to legal persons too) | Opt-in | Allowed | Reply-only | ◐ |
| **DE** | UWG §7(2) Nr. 2 (express prior consent for email ads, B2B included); GDPR | **Opt-in** (high litigation risk: Abmahnung by competitors) | Opt-in | Allowed | Reply-only | ◐ |
| **ES** | LSSI Art 21; GDPR | **Opt-in** (applies to legal persons) | Opt-in | Allowed | Reply-only | ◐ |
| **IT** | Codice Privacy Art 130; GDPR | **Opt-in** (Garante applies to company addresses) | Opt-in | Allowed | Reply-only | ◐ |
| **NL** | Telecommunicatiewet Art 11.7; GDPR | **Opt-in** (legal persons covered since 2009; narrow exceptions) | Opt-in | Allowed | Reply-only | ◐ |
| **FR** | CPCE L34-5; CNIL guidance; GDPR | **Opt-out** if the message relates to the recipient's profession; info + opt-out at collection | Opt-in for B2C | Allowed | Cold allowed with job-relevance check, opt-out, Art 14 notice | ◐ |
| **UK** | PECR reg 22 (individual subscribers only); UK GDPR; DUA Act 2025 (PECR fines raised to UK GDPR level) | **Opt-out** for corporate subscribers (Ltd, plc, LLP) | Opt-in for sole traders/partnerships | Allowed | Cold allowed to corporate addresses, opt-out, ID; blocked for sole-trader/freelancer addresses unless consent | ◐ |
| **US** | CAN-SPAM (15 USC 7701 ff.) | **Opt-out**, no B2B exemption | Opt-out | Allowed (transactional/relationship content not covered, but treat as commercial to be safe) | Cold allowed with ad ID, postal address, working unsubscribe honoured ≤10 business days | ◐ |

Also: LinkedIn/X DMs are governed by platform ToS rather than ePrivacy email rules in most countries; automation there is a ToS risk (02 R1), not a legal one.

---

## 5. Launch compliance checklist

This is research, not legal advice. Tick with counsel.

**EU AI Act**
- [ ] **Art 50(2):** machine-readable marking on all generated text/images we output (metadata/C2PA in files, provenance ID per generation, API flag); documented limits for plain email; check against the Art 50 Code of Practice (Jun 2026). From **launch day**, no Omnibus grace (new system).
- [ ] **Art 50(4) human-review log:** per pitch approver identity, timestamp, claim-level fact-check ticks with sources, AI-draft-vs-sent diff; monthly export per customer; named editorial-responsibility holder per workspace. Approve button gated on fact-check.
- [ ] **Art 50(1):** any AI that converses with journalists/experts discloses itself at first interaction.
- [ ] Decide whether to sign the Art 50 Code of Practice (legal certainty; fewer information requests).
- [ ] AI literacy note (Art 4) for our own staff/reviewers; short internal training record.
- [ ] Public AI transparency page that matches what the product actually does (PRBot's contradiction is the anti-pattern).

**GDPR**
- [ ] Art 14 notice on first contact with any journalist whose data we did not collect from them (source, purpose, legal basis, rights, opt-out link).
- [ ] Legitimate-interest assessment for journalist contact data; records of processing (Art 30); DPA with customers (we are processor for their data, controller for our journalist index).
- [ ] Global journalist suppression list; erasure within 30 days.
- [ ] Sub-processor list (LLM providers, email provider); SCCs/DPF for US model APIs; no training on customer data.

**ePrivacy / email**
- [ ] Country gate per §4; reply-only default in CY/GR/DE/ES/IT/NL.
- [ ] Cyprus: no addresses scraped from public sources for cold sends; no consent-request emails; consent records for any company contact.
- [ ] Consent/relationship log for any cold contact in opt-in countries.

**DSA (if we host the EL/EN request board or public expert profiles)**
- [ ] Points of contact (Arts 11–12), legal representative not needed (EU-established), T&Cs on moderation (Art 14), notice-and-action (Art 16), statement of reasons (Art 17), notify suspected criminal offences (Art 18).
- [ ] Evidence of micro/small status (<50 staff, ≤€10M turnover) for Art 15 and Arts 19–28 exemption.

**UK DMCC Act / CMA**
- [ ] No undisclosed paid editorial (Sch 20 para 12); paid placements labelled.
- [ ] No fake or incentivised-but-undisclosed reviews (para 13); review-integrity policy published.
- [ ] Drip pricing: show total price incl. mandatory fees up front.

**FTC (US)**
- [ ] Every performance claim (placement rates, "Forbes", yield) substantiated by the public yield ledger.
- [ ] Testimonials only from real, verified customers (16 CFR 465); no AI-generated reviews.
- [ ] Refund/credit terms stated plainly; no "guarantee" we cannot honour (Air AI precedent).
- [ ] Expert-claim guard (§255.3): customer profiles verified before "expert" label.

**CAN-SPAM (any US commercial email, incl. our own marketing)**
- [ ] Clear sender ID and non-deceptive subject; identified as advertisement where commercial.
- [ ] Valid physical postal address (Cyprus registered office is fine).
- [ ] One-click/working opt-out, honoured within 10 business days; suppression sync with customers' sends.

**Regulated customers (UK)**
- [ ] GMC pack on for any customer with a GMC number (paras 82, 88–90).
- [ ] SRA pack on for any SRA-regulated customer (8.8–8.10, 5.1–5.2).

**Commercial**
- [ ] ToS: customer is responsible for truth of approved content; we log and can produce approvals.
- [ ] Credit terms (rollover, refund, dispute window) consistent across site, checkout and ToS.

---

## 6. Funding

### 6a. Facts

| Fact | Figure | Date | Source | Verified? |
|---|---|---|---|---|
| Cyprus RIF PRE-SEED/0526 | up to €119,999; call budget €1M; 284 proposals; evaluation Sep 2026–Mar 2027; contracts ~Jun 2027; 70% pre-financing; up to 18 months | closed 11 Sep 2026 | https://www.fundingprogrammesportal.gov.cy/en/2026/05/new-call-for-proposals-for-the-creation-and-initial-development-of-startups-with-international-orientation-pre-seed-programme-pre-seed-0526/ ; RIF press release 11 Sep 2026; RIF Pre-Seed presentation PDF | ✅ (search excerpts of official pages) |
| RIF SEED | €500k, for startups with a prototype; "at the moment we do not have plans to announce a seed call" | webinar 12 Jun 2026 | YouTube RIF webinar | ◐ |
| ⚠ RIF 2028–2034 portfolio consultation | **Pre-Seed €80k** (companies ≤1 yr old, 18 mo, two-stage, ≥17.6% own contribution); **Seed-GO €250k** (≤5 yr, pre-revenue, 2 yr); also Future Founders €25k, Venture Explorer €5k, Go Global €30k, Seed-EQ €400k (equity-matched), InnoVoucher €10k, IP-Voucher €10k, EIC 2nd Opportunity €100k. Consultation on portfolio design only; closed 2 Nov 2026; each programme gets its own consultation later | announced 29 Sep 2026 | https://www.research.org.cy/en/public-consultation-on-the-proposed-research-and-innovation-funding-portfolio-2028-2034 ; portfolio PDF on research.org.cy | ✅ (PDF fetched) |
| EIC Accelerator 2027 | grant up to €2.5M (TRL 6–8) + investment €1M–10M (TRL 6–9); Accelerator Open €428M, Challenges €150M; short proposal (12 pages + 10 slides + 3-min video) any time, feedback ~4–6 weeks; **full-proposal cut-offs 20 Jan, 17 Mar, 1 Sep, 4 Nov 2027, 17:00 Brussels** | WP2027 adopted 5 Nov 2026 | https://eic.ec.europa.eu/eic-funding-opportunities/eic-accelerator_en | ✅ |
| EIT Digital / 28DIGITAL LLM-BRIDGE | call closed 18 Nov 2026; 2027 edition likely | 2026-11 | eitdigital.eu | ❌ |
| EU AI Office call for expression of interest | up to 100 European AI providers (HQ in EU/DEP-associated country; Cyprus eligible) with **mature, deployment-ready** solutions (no PoCs/MVPs); EU survey in English; listed as "EDIH Ready" on the AI-on-Demand Platform Business Navigator; onboarding 2nd half Jan 2027; EDIH info sessions Q1 2027; may close early at 100 | opened 17 Nov 2026; **deadline 17 Dec 2026, 17:00 CET** | https://digital-strategy.ec.europa.eu/en/news/call-expression-interest-european-ai-providers | ✅ |
| IDEA Innovation Center (Cyprus) | €20k + 9-month programme; 2026 call closed 13 Feb 2026 | 2026 | idea.org.cy | ❌ |
| Cyprus IP Box | ~3% effective tax on qualifying IP profit at 15% CIT (80% exemption) | 2026 | Cyprus tax law | ◐ |
| Cyprus R&D super-deduction | 120% of qualifying R&D spend | 2026 | Cyprus tax law | ◐ |
| Cyprus angel investor relief | income-tax deduction for investment in innovative SMEs | 2026 | Cyprus tax law | ◐ |

### 6b. What it means for us
- ⚠ Correction: the €80k Pre-Seed is a 2028–2034 design, not the next call. Near-term Cyprus money is whatever RIF announces under the current programme (watch fundingprogrammesportal.gov.cy); a PRE-SEED/0526-style call (€119,999) is the template to prepare for. Under the proposed 2028+ rules, Pre-Seed is limited to companies ≤1 year old, so **incorporation timing matters**.
- EIC short proposal costs little and gets feedback, but the EIC funds TRL 6–8 "market-creating" deep tech; an AI PR agent is a weak fit unless we lead with novel tech (bilingual low-resource-language grounding, provenance/marking). Treat as a stretch.
- EDIH call: realistic only if a live, paying product exists by 17 Dec 2026; otherwise watch for a second round (none planned, "depending on the success of this pilot").
- Register Cyprus IP (software copyright) from day one so revenue can qualify for the IP Box.

### 6c. Novel moves (funding)
1. **Grant-ready data room** built as we go: technical risk log, Art 50 compliance design (counts as "innovation" in RIF/EIC scoring), letters of intent from 3 Cypriot newsrooms (the EL/EN board) and 2 universities.
2. **EDIH distribution:** if the product is live by mid-December, file the EU survey before 17 Dec 2026 (or before 100 slots fill) so Cyprus/Greek EDIHs can recommend us to SMEs as "EDIH Ready"; offer EDIH-referred SMEs 3 free credits and an Art 50 compliance-log demo (fits the AI Office's own agenda). If not live, prepare the entry now for any follow-up call.
3. **"Funded founders get press" partnership:** 3 free placement credits for every RIF, IDEA and EIC grantee in Cyprus/Greece, announced with the programme; we gain the founders most likely to have newsworthy stories.

---

## 7. Verification log (2026-11-19, 10 of 12 fetches used)

| # | Item | Result | Source |
|---|---|---|---|
| 1 | Cyprus Law 112(I)/2004 s.106 | ✅ Confirmed: prior consent for email direct marketing; statute itself limits the consent right to natural persons. ◐ Legal persons are covered by Order KDP 34/2005 art 5 (declared wish to receive), per ICLG 2024, Legal 500/Ktenas 2024 and Revexa 2026. Commissioner's Aug 2023 guidance and 16 Feb 2024 notice (archived copies quoted by Revexa) add: no public-source addresses, no consent-request emails. **dataprotection.gov.cy / gov.cy returned 403**, so the Commissioner text was not read directly. Subsection numbering differs between CyLaw ((3)) and Revexa ((5)); the substance agrees. | cylaw.org (s.106 page); https://iclg.com/practice-areas/data-protection-laws-and-regulations/cyprus/ ; https://revexa.io/en/blog/is-cold-email-legal-in-cyprus |
| 2 | Stripe extended authorisation fees | ✅ +0.08% per transaction for Visa "all other merchant categories"; IC+-only; Mastercard 30 days all categories; Amex/Discover travel-type categories only; customer-initiated only; network rules generally expect an unknown final amount. Raw note "30 days +0.08%" was right but incomplete. | https://docs.stripe.com/payments/extended-authorization |
| 3 | Digital Omnibus 2026/1744 Art 50 grace | ✅ Exact text of new Art 111(4) and recital 38 (via EUR-Lex excerpt); Commission FAQ confirms grace covers only 50(2) for pre-2 Aug 2026 systems. New finding: narrow B2B exemption from 50(2) marking exists in the guidelines. | https://eur-lex.europa.eu/eli/reg/2026/1744/oj/eng ; https://digital-strategy.ec.europa.eu/en/faqs/transparency-obligations-under-article-50-ai-act |
| 4 | RIF Pre-Seed / Seed-GO consultation | ⚠ Corrected: €80k / €250k are in the **2028–2034** portfolio consultation (29 Sep–2 Nov 2026), not a near-term call. Full eligibility details captured in §6a. | RIF portfolio PDF on research.org.cy; RIF press release 5 Oct 2026 |
| 5 | EU AI Office EDIH call 17 Nov 2026 | ✅ Deadline 17 Dec 2026 17:00 CET; ≤100 providers; mature solutions only; HQ-based eligibility; AIoD "EDIH Ready" catalogue. | https://digital-strategy.ec.europa.eu/en/news/call-expression-interest-european-ai-providers |
| 6 | EIC Accelerator 2027 cut-offs | ✅ 20 Jan, 17 Mar, 1 Sep, 4 Nov 2027 at 17:00 Brussels (four, down from six in 2026). Short proposals any time. | https://eic.ec.europa.eu/eic-funding-opportunities/eic-accelerator_en |
| 7 | GMC doctors' advertising | ✅ Good Medical Practice 2024 paras 82, 88–93 | https://www.gmc-uk.org/professional-standards/the-professional-standards/good-medical-practice/domain-4-trust-and-professionalism |
| 8 | SRA solicitors' publicity | ✅ Code of Conduct 1.4, 5.1–5.3, 8.8–8.11 (version from 11 Apr 2025) | https://www.sra.org.uk/solicitors/standards-regulations/code-conduct-solicitors |

### Still unverified (treat as leads, not facts)
- **All L28 market facts** (Recherchescout, idw, Linkship's 11 DACH services, French/Spanish/MENA/African services and counts, the "no Greek/Cyprus service" negative finding, ExpertFile $399, Medill 238 counties/170 closures, ~4,100 Have Your Say initiatives, Chainwire/Cointelegraph prices, $9–17B market size).
- **All L29 pricing facts except Stripe holds**: Intercom Fin $0.99/$9.99, Zendesk $1.50–2.00 and Outcome Budget (10 Nov 2026), Payper, Place & Pay €2,400–8,900, Presscart, Stripe Connect 90-day manual payout hold, Upwork 18.7%/Fiverr 28.0%, agency margins, Reporter Outreach $3,000/7, Stripe Atlas perks form.
- **Country matrix rows other than CY** (GR, DE, ES, IT, NL, FR, UK, US): based on standard law-firm summaries and general knowledge, not fetched this round. UK PECR fine increase under the Data (Use and Access) Act 2025 also unfetched.
- Cyprus Order 34/2005 text and the Commissioner's own guidance pages (403); Cyprus fine levels.
- Art 50(4) "private correspondence is not published" point (from Orrick, Aug 2026; the Commission FAQ is consistent but does not say it in those words); AI translation = standard editing (secondary source).
- DSA micro/small exemption article numbers; DMCC Sch 20 paras 12–13 and CMA £4.7M / 5 probes; FTC $51,744 per violation and the cancelled 2026 adjustment; CAN-SPAM $53,088; ABA 7.2(b) and NY rule; MiCA Arts 7/29/53.
- EIT/28DIGITAL LLM-BRIDGE (closed 18 Nov 2026); IDEA €20k (closed 13 Feb 2026); Cyprus IP Box ~3%, 120% R&D deduction, angel relief.
- UK prescription-only-medicine advertising ban (well known, not fetched).

---

## 8. Sources
- round2-findings-raw.md §L28–30 (this workspace); 02-competitors-risk.md (risk register R1–R12 and wedges 1–10; not repeated here)
- Verified primary sources: see §7 table (EUR-Lex 2026/1744; Commission Art 50 FAQ; CyLaw s.106; Stripe docs; RIF portfolio PDF; EU AI Office EDIH call; EIC Accelerator page; GMC GMP Domain 4; SRA Code of Conduct)

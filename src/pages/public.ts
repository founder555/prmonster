/**
 * Public pages (2026-12-14, Google for Startups screening; 2026-12-15 audit gaps): /about, /pricing, /faq, /contact,
 * /privacy, /terms, /refunds, /security, the branded 404, robots.txt, sitemap.xml, security.txt and the web manifest.
 * Light, flat, system font. Operator, contact and base URL come from src/lib/site.ts only; plan numbers from
 * src/lib/plan-caps.ts only. Copy rules: short, plain, no em or en dashes, no claims about features that are not switched on.
 */
import { PUBLIC_ORIGIN, OPERATOR_NAME, OPERATOR_PERSON, OPERATOR_ADDRESS, OPERATOR_LINE, FOOTER_LINE, CONTACT_EMAIL, PUBLIC_PAGES } from "../lib/site";
import { PLAN_CAPS } from "../lib/plan-caps";
import { shotAssets } from "./shots.gen";

const UPDATED = "15 December 2026";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const mail = `<a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>`;
/** The operator sentence, exactly as Samuel gave it, with the address as a mail link. */
const operatorLine = OPERATOR_LINE.replace(CONTACT_EMAIL, mail);
const S = PLAN_CAPS.starter, P = PLAN_CAPS.pro;
/** Prices (existing pricing copy: Free / $25 / $100, test/pricing-copy.test.ts), written with the currency. */
export const PRICES = { starter: 25, pro: 100 } as const;

const CSS = `
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:#fff;color:#111;font:17px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif}
a{color:#111;text-decoration:underline;text-underline-offset:3px;text-decoration-thickness:1px}
a:hover{color:#E8201B}
.top,.main,.foot{max-width:760px;margin:0 auto;padding:0 24px}
.top{padding:28px 0;border-bottom:1px solid #e6e6e6;max-width:none}
.top .in{max-width:760px;margin:0 auto;padding:0 24px;display:flex;align-items:center;justify-content:space-between;gap:16px}
.top img{height:26px;width:auto;display:block}
.top nav{display:flex;gap:20px;font-size:15px;flex-wrap:wrap;justify-content:flex-end}
.top nav a{text-decoration:none}
.top nav a[aria-current]{text-decoration:underline}
.main{padding-top:48px;padding-bottom:64px}
h1{font-size:40px;line-height:1.15;font-weight:700;letter-spacing:-.01em;margin:0 0 20px}
h2{font-size:22px;line-height:1.3;font-weight:700;margin:40px 0 10px}
h3{font-size:18px;line-height:1.35;font-weight:700;margin:24px 0 6px}
p,ul,ol{margin:0 0 16px}
ul,ol{padding-left:22px}
li{margin:0 0 6px}
.lede{font-size:20px;line-height:1.5}
.muted{color:#555;font-size:15px}
.shots{display:grid;gap:28px;margin:20px 0 0}
.shots figure{margin:0}
.shots img{display:block;max-width:100%;width:auto;height:auto;border:1px solid #e6e6e6;border-radius:8px}
.shots figcaption{color:#555;font-size:15px;margin-top:8px}
.plans{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:16px;margin:24px 0}
.plan{border:1px solid #e6e6e6;border-radius:8px;padding:20px}
.plan h2{margin:0 0 4px;font-size:20px}
.price{font-size:28px;font-weight:700;margin:0 0 12px}
.price small{font-size:15px;font-weight:400;color:#555}
.plan ul{font-size:15px}
.btn{display:inline-block;border:1px solid #111;border-radius:999px;padding:8px 16px;font-size:15px;text-decoration:none;background:#fff;color:#111}
.btn[aria-disabled="true"]{border-color:#ccc;color:#777;cursor:not-allowed}
.form{border:1px solid #e6e6e6;border-radius:8px;padding:16px 20px;font-size:15px}
.form p{margin:0 0 10px}
.foot{border-top:1px solid #e6e6e6;padding-top:24px;padding-bottom:40px;display:flex;flex-wrap:wrap;gap:8px 20px;font-size:15px;color:#555}
.foot p{margin:0;flex:1 1 100%}
.foot a{color:#555}
@media (max-width:600px){h1{font-size:32px}.top nav{gap:14px}}
`;

/** Structured data for the homepage and /pricing: only what those pages show. No ratings or reviews. */
export const jsonLd = () => `<script type="application/ld+json">${JSON.stringify({
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", "@id": `${PUBLIC_ORIGIN}/#org`, name: "PRmonster", url: `${PUBLIC_ORIGIN}/`, logo: `${PUBLIC_ORIGIN}/a/prmonster-logo-transparent-onlight-1200.webp`,
      email: CONTACT_EMAIL, founder: { "@type": "Person", name: OPERATOR_PERSON },
      address: { "@type": "PostalAddress", streetAddress: "Michael Krasia 16", postalCode: "2660", addressLocality: "Kokkinotrimithia, Nicosia", addressCountry: "CY" } },
    { "@type": "SoftwareApplication", name: "PRmonster", url: `${PUBLIC_ORIGIN}/`, applicationCategory: "BusinessApplication", operatingSystem: "Web",
      publisher: { "@id": `${PUBLIC_ORIGIN}/#org` },
      offers: [
        { "@type": "Offer", name: "Press Scan", price: "0", priceCurrency: "USD" },
        { "@type": "Offer", name: "Starter", price: String(PRICES.starter), priceCurrency: "USD", url: `${PUBLIC_ORIGIN}/pricing` },
        { "@type": "Offer", name: "Pro", price: String(PRICES.pro), priceCurrency: "USD", url: `${PUBLIC_ORIGIN}/pricing` },
      ] },
  ],
}).replace(/</g, "\\u003c")}</script>`;

const FOOT_LINKS: [string, string][] = [["/", "Home"], ["/about", "About"], ["/pricing", "Pricing"], ["/faq", "FAQ"], ["/contact", "Contact"],
  ["/privacy", "Privacy"], ["/terms", "Terms"], ["/refunds", "Refunds"], ["/security", "Security"], ["/account", "Sign in"]];

function layout(path: string, title: string, description: string, body: string, opts: { ld?: boolean; noindex?: boolean } = {}) {
  const nav = [["/", "Home"], ["/pricing", "Pricing"], ["/faq", "FAQ"], ["/about", "About"], ["/account", "Sign in"]]
    .map(([h, t]) => `<a href="${h}"${h === path ? ' aria-current="page"' : ""}>${t}</a>`).join("");
  const canon = opts.noindex ? `<meta name="robots" content="noindex">` : `<link rel="canonical" href="${PUBLIC_ORIGIN}${path}">`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${canon}
<meta property="og:type" content="website">
<meta property="og:site_name" content="PRmonster">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${PUBLIC_ORIGIN}${path}">
<meta property="og:image" content="${PUBLIC_ORIGIN}/a/og-light.png">
<meta property="og:image:alt" content="PRmonster">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#ffffff">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" type="image/png" href="/a/favicon-32.png" sizes="32x32">
<link rel="apple-touch-icon" href="/a/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
${opts.ld ? jsonLd() + "\n" : ""}<style>${CSS}</style>
</head>
<body>
<header class="top"><div class="in"><a href="/" aria-label="PRmonster home"><img src="/a/prmonster-logo-transparent-onlight-1200.webp" width="1200" height="198" alt="PRmonster"></a><nav aria-label="Main">${nav}</nav></div></header>
<main class="main">
${body}
</main>
<footer class="foot"><p>${esc(FOOTER_LINE)}</p>${FOOT_LINKS.map(([h, t]) => `<a href="${h}">${t}</a>`).join("")}</footer>
</body>
</html>`;
}

const SHOTS: [string, string][] = [
  ["shot-score.webp", "The score from a free Press Scan of Samuel's own GitHub profile, out of 100 across four checks."],
  ["shot-gaps.webp", "From the same brief: what is holding him back, each with a fix."],
  ["shot-places.webp", "Places that take submissions like his, grouped by kind."],
];
const shotsHtml = () => {
  const have = SHOTS.filter(([n]) => shotAssets[n]);
  if (!have.length) return "";
  return `<h2>What it looks like</h2>
<p>Real screens from the product, run on Samuel's own public profile.</p>
<div class="shots">${have.map(([n, cap]) => `<figure><img src="/a/${n}" width="${shotAssets[n][2]}" height="${shotAssets[n][3]}" loading="lazy" alt="${esc(cap)}"><figcaption>${esc(cap)}</figcaption></figure>`).join("")}</div>`;
};

export const aboutPage = () => layout("/about", "About PRmonster", "About PRmonster: PR software that does the work of getting known, who builds it, where it is now and real product screens.", `
<h1>About PRmonster</h1>
<p class="lede">PRmonster is software that does the everyday work of getting known.</p>
<p>You give it a link, your name or a file. It reads what is public about you, finds the places where people like you get featured, and drafts the work for each one in your own words. Then it keeps track of what goes live.</p>
<h2>What it does</h2>
<ul>
<li>A free Press Scan: how you show up online today, and where you fit.</li>
<li>Drafts for directory listings, awards, programs and podcast guest spots, ready for you to approve.</li>
<li>Fixes to your public profiles, so the basics about you match everywhere.</li>
<li>Proof tracking: each mention that goes live is kept with its link and date.</li>
</ul>
<p>Nothing goes out without your yes. PRmonster never promises coverage, because editors and publishers decide that.</p>
<h2>Where it is now</h2>
<p>PRmonster is in early access and parts of it are still being built. Sending on your behalf is not switched on yet, so for now you approve each draft and send it yourself.</p>
${shotsHtml()}
<h2>Who builds it</h2>
<p>PRmonster is built by Samuel Adu-Berekorang in Nicosia, Cyprus. Work on it started in November 2026.</p>
<p><a href="https://www.linkedin.com/in/samueladuberekorangx" rel="noopener">Samuel on LinkedIn</a> · <a href="https://github.com/programmeradu" rel="noopener">Samuel on GitHub</a></p>
<h2>Get in touch</h2>
<p>${mail}</p>
`);


const billingSoon = `<span class="btn" aria-disabled="true">Billing opens soon</span>`;
export const pricingPage = () => layout("/pricing", "Pricing · PRmonster", `PRmonster pricing: a free Press Scan, Starter at USD ${PRICES.starter} a month and Pro at USD ${PRICES.pro} a month, billed monthly.`, `
<h1>Pricing</h1>
<p class="lede">Start with a free Press Scan. Pay monthly only if you want PRmonster to keep working for you.</p>
<p class="muted">PRmonster is in early access. Billing opens soon: subscriptions are not open yet, and the free Press Scan works today.</p>
<div class="plans">
<section class="plan" aria-labelledby="p-free">
<h2 id="p-free">Press Scan</h2>
<p class="price">Free</p>
<ul>
<li>How you show up online today, scored out of 100</li>
<li>The places where people like you get featured</li>
<li>A press brief with what is holding you back and a fix for each</li>
</ul>
<a class="btn" href="/#scan">Run free Press Scan</a>
</section>
<section class="plan" aria-labelledby="p-starter">
<h2 id="p-starter">Starter</h2>
<p class="price">USD ${PRICES.starter} <small>/ month</small></p>
<ul>
<li>Listings, applications, articles, podcasts and stories drafted in your words, ready to approve</li>
<li>Up to ${S.drafts_per_day} drafts a day, ${S.drafts_per_month} a month</li>
<li>Up to ${S.brief_rewrites_per_day} brief rewrites a day</li>
<li>${S.workspaces} workspace, worked once a day</li>
<li>Profile upgrades and Placement Proof</li>
</ul>
${billingSoon}
</section>
<section class="plan" aria-labelledby="p-pro">
<h2 id="p-pro">Pro</h2>
<p class="price">USD ${PRICES.pro} <small>/ month</small></p>
<ul>
<li>Everything in Starter, more of it, and faster</li>
<li>Up to ${P.drafts_per_day} drafts a day, ${P.drafts_per_month} a month</li>
<li>Up to ${P.brief_rewrites_per_day} brief rewrites a day</li>
<li>Up to ${P.workspaces} workspaces, worked twice a day and first in line</li>
<li>Rapid reaction, AI-citation tracking and journalist emails drafted for you</li>
</ul>
${billingSoon}
</section>
</div>
<h2>How billing works</h2>
<ul>
<li>Prices are in US dollars (USD). Plans are billed monthly in advance through Stripe.</li>
<li>Cancel any time from your account. Your plan runs until the end of the month you paid for.</li>
<li>If you are a consumer in the EU, you can withdraw within 14 days. See <a href="/refunds">Refunds and cancellation</a>.</li>
<li>Nothing is sent or submitted in your name without your approval.</li>
<li>We never guarantee placement. Editors and publishers decide what they cover.</li>
</ul>
<p>Questions? Read the <a href="/faq">FAQ</a>, the <a href="/terms">Terms</a> or email ${mail}.</p>
`, { ld: true });

const QA: [string, string][] = [
  ["What is PRmonster?", "PR software that does the everyday work of getting known. It reads what is public about you, finds the places where people like you get featured, and drafts the work for each one in your own words."],
  ["What is a Press Scan?", "A free check of how you show up online today. Give it a link, your name or a file. You get a score out of 100, the places that fit you, such as directories, awards, programs and podcasts, and a press brief with what is holding you back and a fix for each."],
  ["What information does PRmonster read?", "Only what anyone can open: web pages found through search, your own site and profiles, and public posts on Reddit, YouTube and TikTok when you scan a social profile. It never logs into accounts and never reads anything behind a password."],
  ["What happens to files I upload?", "They are kept in private storage in the EU. A file is read in a temporary sandbox and deleted from it afterwards. Files are never run, never shared and never used to train AI models. Research and files from a free scan are deleted after 30 days."],
  ["Does PRmonster send emails or submit forms for me?", "Not yet. PRmonster drafts the work and you approve each item. Sending on your behalf is not switched on, so for now you send each approved draft yourself."],
  ["Do you guarantee coverage?", "No. Editors, journalists and publishers decide what they cover. PRmonster shows you what happened, including what did not land."],
  ["Can I scan someone else?", "Only with their permission. Scan yourself, your own work, or someone who has asked you to."],
  ["Someone scanned me. Can I have it removed?", `Yes. Email ${mail} and we will delete it.`],
  ["How do I sign in?", `Go to <a href="/account">Sign in</a> and enter your email. We send a one-tap link. There is no password.`],
  ["How much does it cost?", `The Press Scan is free. Starter is USD ${PRICES.starter} a month and Pro is USD ${PRICES.pro} a month. Billing opens soon. See <a href="/pricing">Pricing</a>.`],
  ["How do I cancel?", "From your account, open Manage billing and cancel. Your plan runs until the end of the month you paid for."],
  ["Can I get a refund?", `Consumers in the EU can withdraw within 14 days. We also refund duplicate charges and charges for a service that did not work. See <a href="/refunds">Refunds and cancellation</a>.`],
  ["Where is my data stored?", `The database and file storage are in Frankfurt, in the EU. Some services we use may process data outside the EU. The <a href="/privacy">Privacy Policy</a> lists each one.`],
  ["Who builds PRmonster?", `${OPERATOR_PERSON}, in Nicosia, Cyprus. PRmonster is in early access and parts of it are still being built. More on the <a href="/about">About</a> page.`],
];
export const faqPage = () => layout("/faq", "FAQ · PRmonster", "Answers about PRmonster: the free Press Scan, what it reads, your files, sending, coverage, sign in, pricing, cancelling and refunds.", `
<h1>Frequently asked questions</h1>
${QA.map(([q, a]) => `<h2>${esc(q)}</h2>\n<p>${a}</p>`).join("\n")}
<h2>Anything else?</h2>
<p>Email ${mail}.</p>
`);

export const contactPage = () => layout("/contact", "Contact PRmonster", "How to reach PRmonster by email, for questions, billing, privacy requests and removal of a scan.", `
<h1>Contact</h1>
<p class="lede">Email ${mail}.</p>
<p>Write to us about:</p>
<ul>
<li>a question about PRmonster, your plan or billing</li>
<li>a refund, a cancellation or withdrawing from your plan</li>
<li>a scan someone ran about you that you want removed</li>
<li>a privacy request: to see, correct, export or delete your information</li>
<li>a security issue (see <a href="/security">Security</a>)</li>
</ul>
<p>We reply by email.</p>
<h2>Contact for authorities and users</h2>
<p>Our single point of contact under the EU Digital Services Act, for authorities and for users, is ${mail}. Write in English or Greek. To report illegal content, see <a href="/terms#notices">Terms</a>.</p>
<h2>Who we are</h2>
<p>${operatorLine}</p>
`);

export const privacyPage = () => layout("/privacy", "Privacy Policy · PRmonster", "How PRmonster collects, uses, shares and protects personal information, the legal basis for each use, and your rights under the GDPR.", `
<h1>Privacy Policy</h1>
<p class="muted">Last updated: ${UPDATED}</p>
<h2>Who is responsible</h2>
<p>${operatorLine}</p>
<p>${OPERATOR_PERSON} decides how personal information is used in PRmonster and is the data controller under the GDPR. We have not appointed a Data Protection Officer. For any question or request, email ${mail}.</p>
<h2>What we collect</h2>
<p><b>What you give us.</b> The link, name or file you scan (website, portfolio, CV, press kit, artwork, images or audio, up to 25 MB), your answers to our questions, the drafts you approve or edit, and your email address when you save a report or sign in.</p>
<p><b>Public information.</b> To build a Press Scan we search and read pages anyone can open on the web: articles, profiles, directories and your own site. We do not log into accounts, buy private data or read anything behind a password.</p>
<p><b>Billing.</b> If you subscribe, Stripe handles your payment. We never see or store your full card number. We keep your plan, its status and your Stripe customer ID.</p>
<p><b>Logs.</b> Security and service logs (such as IP address, browser and request times) that keep the service working and protect it from abuse.</p>
<h2>Why we use it, and the legal basis</h2>
<ul>
<li><b>Running your Press Scan, drafts, workspace and sign-in, and telling you when a report is ready or something needs you.</b> Basis: contract (GDPR Art. 6(1)(b)), because you asked for the service.</li>
<li><b>Running your subscription and billing.</b> Basis: contract. <b>Keeping billing records</b> for as long as tax and accounting law requires. Basis: legal obligation (Art. 6(1)(c)).</li>
<li><b>Reading public information about the person being scanned</b>, when that person is not the one who ran the scan. Basis: legitimate interest (Art. 6(1)(f)): mapping public information so the person who asked, who must have that person's permission under our Terms, can get featured. We only read public pages and delete free scans after 30 days.</li>
<li><b>Security, abuse prevention and fixing problems.</b> Basis: legitimate interest in keeping PRmonster safe and working.</li>
<li><b>Marketing emails.</b> Basis: consent (Art. 6(1)(a)). They only go out if you opt in, and you can opt out at any time.</li>
</ul>
<h2>What you have to give us</h2>
<p>You can run a Press Scan with only a link, a name or a file. You need to give an email address to save a report, sign in or subscribe. Without it we cannot provide those parts of the service. No law requires you to give us your information.</p>
<h2>The automated score</h2>
<p>A Press Scan gives an automated score from 0 to 100 of how a public presence looks, and matches it to places that may fit. Software, including AI models, makes it without a person involved. It is a suggestion to help you decide where to apply. It has no legal effect and no similarly significant effect on anyone, so it is not an automated decision under GDPR Art. 22. You can disagree with it and ask a person to review it by emailing ${mail}.</p>
<h2>Your files</h2>
<p>Files you upload are stored in a private bucket. They are read to understand your work, never run, and never shown or shared with anyone else. A file is copied into a temporary processing sandbox only while it is read, then deleted from it. We do not sell your files or use them to train AI models.</p>
<h2>If someone scanned you</h2>
<p>If someone else ran a Press Scan about you, we may hold:</p>
<ul>
<li>your name, and public profiles or handles that appear to be yours</li>
<li>public articles, posts, listings and images that mention you</li>
<li>public contact pages</li>
<li>the score and brief PRmonster wrote from these</li>
</ul>
<p>Sources: web pages found through search, public posts on Reddit, YouTube and TikTok, and public pages our server opens. The legal basis is legitimate interest, explained above. The person who ran the scan sees the result. Free scans are deleted after 30 days; if that person subscribes, their research is kept as described under How long we keep it.</p>
<p>We usually have no way to contact the people in a scan, and telling each one would take a disproportionate effort, so this public notice is how we inform them (GDPR Art. 14(5)(b)). You have every right listed under Your rights. To object or have it deleted, email ${mail}.</p>
<h2>Who helps us run PRmonster</h2>
<p>We share only what each service needs to do its job. Where it is and what protects a transfer outside the EU:</p>
<ul>
<li>Cloudflare: hosting, security and some AI processing. Global network, US company. Safeguard: (a).</li>
<li>Supabase: database and private file storage in Frankfurt, EU. US company, which may reach data for support. Safeguard: (a).</li>
<li>Stripe: payments. EU and US. Safeguard: (a).</li>
<li>Resend: sign-in and notification emails. US. Safeguard: (a).</li>
<li>Novu: notification emails. EU region.</li>
<li>Exa: web search for public information (names and search words are sent). US. Safeguard: (a).</li>
<li>Monid: search of public posts on Reddit, YouTube and TikTok (handles and names are sent). May be outside the EU. Safeguard: (a).</li>
<li>Open PageRank: public scores for websites. Only web addresses are sent, no personal information.</li>
<li>Alibaba Cloud: a server we run in Singapore to open public web pages. Safeguard: (a).</li>
<li>Daytona: temporary sandbox for reading files. EU region.</li>
<li>Inngest: running scan steps in the background. US. Safeguard: (a).</li>
<li>An AI gateway and the AI model providers behind it, to read and write text. May be outside the EU, including the US. Safeguard: (a).</li>
</ul>
<p>(a) The EU Standard Contractual Clauses in the provider's data processing terms, or the EU-US Data Privacy Framework where the provider is certified under it. Email ${mail} for a copy of the safeguard that applies.</p>
<p>We do not sell personal information.</p>
<h2>How long we keep it</h2>
<ul>
<li>Press Scan research and uploaded files from a free scan: deleted automatically after 30 days.</li>
<li>If you subscribe: kept while your subscription is active, and for 90 days after it ends, then deleted. Resubscribe within that window and it comes back.</li>
<li>Your sign-in email address: kept while you have an account. Ask us and we delete it.</li>
<li>Billing records: kept as long as tax and accounting law requires.</li>
<li>Hosting request logs (IP address, browser, page and time): kept for up to 7 days.</li>
<li>Records of actions in the service (such as approvals and plan changes): kept for security and to settle disputes, and deleted no later than 12 months after the account data they relate to.</li>
</ul>
<h2>Cookies and local storage</h2>
<p>PRmonster uses only what is strictly needed for the service you ask for. There are no analytics or advertising cookies, so we do not show a cookie banner.</p>
<ul>
<li><b>pm_at</b> (cookie, up to 1 hour) and <b>pm_rt</b> (cookie, 30 days): keep you signed in.</li>
<li><b>pm_ws</b> (cookie, 1 year): remembers which workspace you have open.</li>
<li><b>Local storage in your browser:</b> a link back to a scan you started, a scan you are saving while you sign in, answers you have typed but not sent, and your display setting. They stay on your device until you clear them.</li>
</ul>
<p>If we ever add analytics, we will ask first, with Accept and Reject given the same weight.</p>
<h2>Security</h2>
<p>How we protect information is on our <a href="/security">Security</a> page.</p>
<h2>Your rights</h2>
<p>You can ask to see, correct, export or delete your information, to restrict or object to how we use it, and to withdraw consent at any time. Email ${mail}. You can also complain to the Cyprus Commissioner for Personal Data Protection: <a href="https://www.gov.cy/dataprotection/en/" rel="noopener">gov.cy/dataprotection</a>.</p>
<p>PRmonster is not meant for children under 16.</p>
<h2>Changes</h2>
<p>If we change this policy, we will update the date above and tell subscribers by email about anything important.</p>
`);

const MODEL_FORM = `<div class="form" id="model-form">
<p>To: ${OPERATOR_PERSON} (PRmonster), ${OPERATOR_ADDRESS}, ${CONTACT_EMAIL}</p>
<p>I hereby give notice that I withdraw from my contract for the provision of the following service: PRmonster (plan: ________)</p>
<p>Ordered on: ________</p>
<p>Name of consumer: ________</p>
<p>Address of consumer: ________</p>
<p>Email used for PRmonster: ________</p>
<p>Signature of consumer (only if this form is sent on paper): ________</p>
<p>Date: ________</p>
</div>`;

export const refundsPage = () => layout("/refunds", "Refunds and cancellation · PRmonster", "How to cancel a PRmonster plan, the 14-day right of withdrawal for EU consumers, refunds and disputes.", `
<h1>Refunds and cancellation</h1>
<p class="muted">Last updated: ${UPDATED}</p>
<p>${operatorLine}</p>
<h2>Cancelling</h2>
<ul>
<li>Cancel any time from your account: open Manage billing and cancel your plan.</li>
<li>Your plan keeps working until the end of the month you paid for, and is not renewed after that.</li>
<li>Outside the 14-day withdrawal period below, we do not refund part months, except where the law requires it.</li>
<li>Changing plan: moving up to Pro is billed straight away for the rest of the month; moving down to Starter is credited against your next bills.</li>
</ul>
<h2>Your right to withdraw within 14 days</h2>
<p>If you are a consumer in the EU, you can withdraw from your plan within 14 days of the day you subscribed, without giving a reason.</p>
<p>To withdraw, tell us before the 14 days end with a clear statement, for example by email to ${mail}. You can use the model withdrawal form below, but you do not have to. It is enough to send your statement before the period ends. We confirm receipt by email.</p>
<p><b>Starting straight away.</b> If you asked us to start your plan during the 14 days, you agree that the service starts at once. If you then withdraw, you pay only for the days the service ran up to your withdrawal, and we refund the rest.</p>
<p><b>Refund.</b> We refund what we owe you within 14 days of receiving your withdrawal, to the same payment method you used, with no fee.</p>
<h3>Model withdrawal form</h3>
<p>Complete and return this form only if you wish to withdraw from the contract.</p>
${MODEL_FORM}
<h2>Other refunds</h2>
<ul>
<li>Charged twice, or charged after you cancelled: we refund the extra charge in full.</li>
<li>The service did not work as described: tell us, and we fix it or refund you.</li>
</ul>
<h2>Legal guarantee</h2>
<p>If you are a consumer, you have the legal guarantee of conformity for digital services under EU and Cyprus law, including the minimum 2-year legal guarantee where it applies. For a subscription, PRmonster must work as described for the whole time you are subscribed. Nothing in our Terms limits this.</p>
<h2>Disputes</h2>
<p>If something is wrong with a charge, please email ${mail} before you open a dispute with your card provider. Most problems are fixed quickly that way. We reply by email. Opening a card dispute does not take away any of your rights.</p>
<p>See also the <a href="/terms">Terms</a> and <a href="/pricing">Pricing</a>.</p>
`);

export const termsPage = () => layout("/terms", "Terms of Service · PRmonster", "The terms for using PRmonster: plans, billing, withdrawal, promotions, acceptable use, illegal content notices and liability.", `
<h1>Terms of Service</h1>
<p class="muted">Last updated: ${UPDATED}</p>
<p>${operatorLine}</p>
<p>These terms are an agreement between you and ${OPERATOR_PERSON}, trading as PRmonster ("we"). By using PRmonster you agree to them.</p>
<h2>What PRmonster does</h2>
<p>PRmonster is software that helps you get featured. A free Press Scan maps where your work could be featured. Paid plans find openings, draft listings, applications and stories in your words, and show you what each one earns. PRmonster is in early access: some features are still being built, and sending on your behalf is not switched on yet.</p>
<p><b>We never guarantee placement.</b> Editors, journalists and publishers decide what they cover. We show you exactly what happened, including what did not land.</p>
<h2>Your account</h2>
<p>You sign in with a one-tap email link. Keep access to that email safe. You must be at least 16, or the age of digital consent where you live.</p>
<h2>Plans and billing</h2>
<ul>
<li>Starter: USD ${PRICES.starter} a month. Pro: USD ${PRICES.pro} a month. What each plan includes is on <a href="/pricing">Pricing</a>.</li>
<li>Billed monthly in advance through Stripe, in US dollars. Prices exclude any tax that applies.</li>
<li>Cancel anytime from your account. Your plan runs until the end of the month you paid for. We do not refund part months, except where the law requires it or as set out in <a href="/refunds">Refunds and cancellation</a>.</li>
<li>If we change a price, we will email you at least 30 days before it applies to you.</li>
</ul>
<h2 id="withdrawal">Your right to withdraw</h2>
<p>If you are a consumer in the EU, you can withdraw from a paid plan within 14 days of subscribing, without giving a reason, by telling us with a clear statement, for example by email to ${mail}. You may use the <a href="/refunds#model-form">model withdrawal form</a>. If you asked us to start the service during those 14 days and then withdraw, you pay only for the days it ran, and we refund the rest within 14 days. Full details are in <a href="/refunds">Refunds and cancellation</a>.</p>
<h2>Promotions</h2>
<p>We may offer promotion codes, which you enter at checkout. Each code comes with its terms: the discount, which plan it is for, how long it lasts and who can use it. Unless a code says otherwise, it is for new subscriptions only, one per customer, has no cash value and cannot be combined with another code. When the promotion period ends, your plan continues at the normal price unless you cancel. We may end a promotion at any time, but a discount already applied keeps running for the period it promised.</p>
<h2>Your approval</h2>
<p>Nothing is sent or submitted in your name without your approval. You are responsible for checking anything you approve before it goes out.</p>
<h2>Your content</h2>
<p>You keep ownership of everything you upload or write. You give us permission to use it only to provide PRmonster to you. You confirm you have the right to share it and that what you approve is true.</p>
<p>Only scan yourself, your own work, or someone who has asked you to.</p>
<h2>Acceptable use</h2>
<p>Don't use PRmonster to:</p>
<ul>
<li>harass, impersonate, mislead or defame anyone, or scan a person without their permission</li>
<li>upload illegal content, malware or content you have no right to share</li>
<li>send spam or bulk unsolicited messages</li>
<li>try to break, overload or get around the limits of the service, scrape it, or resell it without our written permission</li>
</ul>
<h2>How we moderate</h2>
<p>We act on notices, on reports and on what our own checks find. A person reviews each case before we act. Depending on how serious it is, we may remove content, pause a feature, or suspend or close an account. When we do, we tell you by email what we did, why, and which rule or law it rests on, unless the law stops us. You can ask us to look again by replying to that email or writing to ${mail}; a person reviews your request and tells you the outcome. You can also use any route the law gives you, including the courts.</p>
<h2 id="notices">Reporting illegal content</h2>
<p>To report content on PRmonster you believe is illegal, email ${mail} with: why you believe it is illegal, the exact web address or other details that let us find it, your name and email address, and a statement that you believe in good faith that the report is accurate and complete. We confirm receipt, decide carefully and without undue delay, and tell you what we decided.</p>
<p>Our single point of contact under the EU Digital Services Act, for authorities and users, is ${mail}, in English or Greek.</p>
<h2>Our work</h2>
<p>PRmonster's software, design and name belong to ${OPERATOR_PERSON}. Drafts we write for you are yours to use once you approve them.</p>
<h2>Legal guarantee</h2>
<p>If you are a consumer, you have the legal guarantee of conformity for digital services under EU and Cyprus law, including the minimum 2-year legal guarantee where it applies. "As is" below does not limit it.</p>
<h2>Liability</h2>
<p>PRmonster is provided as is. We work to keep it accurate and available, but we cannot promise it will be error-free or uninterrupted, and we are not responsible for decisions made by third parties such as publishers. To the extent the law allows, our total liability to you is limited to what you paid us in the 12 months before the claim. Nothing here limits rights you have as a consumer that cannot be limited by law.</p>
<h2>Ending</h2>
<p>You can stop using PRmonster and delete your account at any time. How long we keep your data after that is set out in our <a href="/privacy">Privacy Policy</a>.</p>
<h2>Law</h2>
<p>These terms are governed by the laws of the Republic of Cyprus. If you are a consumer in the EU, you also keep the protection of your own country's mandatory laws and can bring a claim in your own country's courts.</p>
<h2>Contact</h2>
<p>${mail}</p>
`);

export const securityPage = () => layout("/security", "Security · PRmonster", "How PRmonster protects your information: Stripe payments, HTTPS, EU storage, private files, email sign-in and how to report a vulnerability.", `
<h1>Security</h1>
<p class="lede">How PRmonster keeps your information safe.</p>
<ul>
<li><b>Payments.</b> Card payments happen on Stripe's hosted checkout. Your card number goes to Stripe, never to PRmonster.</li>
<li><b>Encryption in transit.</b> PRmonster is served over HTTPS, and browsers are told to use HTTPS only (HSTS).</li>
<li><b>Storage.</b> The database and file storage are in Frankfurt, in the EU.</li>
<li><b>Your files.</b> Uploads sit in a private bucket. They are read in a temporary sandbox, deleted from it afterwards, and never run.</li>
<li><b>Sign in.</b> A one-tap email link, so there is no password to steal. Sign-in cookies cannot be read by page scripts and are only sent over HTTPS.</li>
<li><b>Your approval.</b> Nothing is sent or submitted in your name without your yes.</li>
<li><b>Deletion.</b> Free scans are deleted after 30 days. Retention for subscribers is in the <a href="/privacy">Privacy Policy</a>.</li>
</ul>
<h2>Report a vulnerability</h2>
<p>If you find a security problem, email ${mail} with the details and how to reproduce it. Please give us a reasonable time to fix it before you share it, and do not access other people's data or disrupt the service while testing. Our <a href="/.well-known/security.txt">security.txt</a> has the same contact.</p>
`);

export const notFoundPage = () => layout("/404", "Page not found · PRmonster", "This page does not exist.", `
<h1>Page not found</h1>
<p class="lede">We could not find that page.</p>
<ul>
<li><a href="/">Home</a></li>
<li><a href="/#scan">Run a free Press Scan</a></li>
<li><a href="/pricing">Pricing</a></li>
<li><a href="/contact">Contact</a></li>
</ul>
`, { noindex: true });

/** robots.txt: public pages open, private flows closed. On a host that is not the public site, everything is closed. */
export const robotsTxt = (publicHost: boolean) => publicHost
  ? `User-agent: *\nDisallow: /api/\nDisallow: /app/\nDisallow: /scan/\nDisallow: /brief/\nDisallow: /account\nDisallow: /auth/\nDisallow: /proof/\nAllow: /\n\nSitemap: ${PUBLIC_ORIGIN}/sitemap.xml\n`
  : "User-agent: *\nDisallow: /\n";

export const sitemapXml = () => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${PUBLIC_PAGES.map((p) => `  <url><loc>${PUBLIC_ORIGIN}${p}</loc><lastmod>2026-12-15</lastmod></url>`).join("\n")}
</urlset>
`;

/** RFC 9116. Expires one year after it was written (2026-12-15). */
export const securityTxt = () => `Contact: mailto:${CONTACT_EMAIL}
Expires: 2027-12-15T00:00:00.000Z
Preferred-Languages: en
Canonical: ${PUBLIC_ORIGIN}/.well-known/security.txt
Policy: ${PUBLIC_ORIGIN}/security
`;

export const webManifest = () => JSON.stringify({
  name: "PRmonster", short_name: "PRmonster", start_url: "/", scope: "/", display: "browser", background_color: "#ffffff", theme_color: "#ffffff",
  icons: [
    { src: "/a/favicon-32.png", sizes: "32x32", type: "image/png" },
    { src: "/a/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
  ],
});

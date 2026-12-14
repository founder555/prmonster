/**
 * Public pages (2026-12-14, Google for Startups screening): /about, /privacy, /terms, /contact, plus robots.txt and
 * sitemap.xml. Light, flat, system font. Operator, contact and base URL come from src/lib/site.ts only.
 * Copy rules: short, plain, no em or en dashes, no claims about features that are not switched on.
 */
import { PUBLIC_ORIGIN, OPERATOR_NAME, CONTACT_EMAIL, PUBLIC_PAGES } from "../lib/site";
import { shotAssets } from "./shots.gen";

const UPDATED = "14 December 2026";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const mail = `<a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>`;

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
.top nav{display:flex;gap:20px;font-size:15px}
.top nav a{text-decoration:none}
.top nav a[aria-current]{text-decoration:underline}
.main{padding-top:48px;padding-bottom:64px}
h1{font-size:40px;line-height:1.15;font-weight:700;letter-spacing:-.01em;margin:0 0 20px}
h2{font-size:22px;line-height:1.3;font-weight:700;margin:40px 0 10px}
p,ul{margin:0 0 16px}
ul{padding-left:22px}
li{margin:0 0 6px}
.lede{font-size:20px;line-height:1.5}
.muted{color:#555;font-size:15px}
.shots{display:grid;gap:28px;margin:20px 0 0}
.shots figure{margin:0}
.shots img{display:block;width:100%;height:auto;border:1px solid #e6e6e6;border-radius:8px}
.shots figcaption{color:#555;font-size:15px;margin-top:8px}
.foot{border-top:1px solid #e6e6e6;padding-top:24px;padding-bottom:40px;display:flex;flex-wrap:wrap;gap:8px 20px;font-size:15px;color:#555}
.foot p{margin:0;flex:1 1 100%}
.foot a{color:#555}
@media (max-width:600px){h1{font-size:32px}.top nav{gap:14px}}
`;

function layout(path: string, title: string, description: string, body: string) {
  const nav = [["/", "Home"], ["/about", "About"], ["/contact", "Contact"]]
    .map(([h, t]) => `<a href="${h}"${h === path ? ' aria-current="page"' : ""}>${t}</a>`).join("");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${PUBLIC_ORIGIN}${path}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${PUBLIC_ORIGIN}${path}">
<meta property="og:image" content="${PUBLIC_ORIGIN}/a/og-light.png">
<meta name="theme-color" content="#ffffff">
<link rel="icon" href="/a/favicon.ico" sizes="48x48">
<link rel="icon" type="image/png" href="/a/favicon-32.png" sizes="32x32">
<style>${CSS}</style>
</head>
<body>
<header class="top"><div class="in"><a href="/" aria-label="PRmonster home"><img src="/a/prmonster-logo-transparent-onlight-1200.webp" width="1200" height="198" alt="PRmonster"></a><nav aria-label="Main">${nav}</nav></div></header>
<main class="main">
${body}
</main>
<footer class="foot"><p>© 2026 ${OPERATOR_NAME} · Nicosia, Cyprus</p><a href="/">Home</a><a href="/about">About</a><a href="/contact">Contact</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a></footer>
</body>
</html>`;
}

const SHOTS: [string, string][] = [
  ["shot-scan.webp", "A free Press Scan at work, reading what is public about Samuel's own GitHub profile."],
  ["shot-brief.webp", "The finished brief for the same scan: how he shows up online and where he fits."],
  ["shot-places.webp", "Places from that brief that fit him, each with the reason it fits."],
];
const shotsHtml = () => {
  const have = SHOTS.filter(([n]) => shotAssets[n]);
  if (!have.length) return "";
  return `<h2>What it looks like</h2>
<p>Real screens from the product, run on Samuel's own public profile.</p>
<div class="shots">${have.map(([n, cap]) => `<figure><img src="/a/${n}" width="${shotAssets[n][2]}" height="${shotAssets[n][3]}" loading="lazy" alt="${esc(cap)}"><figcaption>${esc(cap)}</figcaption></figure>`).join("")}</div>`;
};

export const aboutPage = () => layout("/about", "About PRmonster", "PRmonster is PR software that does the work: listings, awards, programs, podcasts, profile fixes and proof tracking.", `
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

export const contactPage = () => layout("/contact", "Contact PRmonster", "How to reach PRmonster.", `
<h1>Contact</h1>
<p class="lede">Email ${mail}.</p>
<p>Write to us about:</p>
<ul>
<li>a question about PRmonster, your plan or billing</li>
<li>a scan someone ran about you that you want removed</li>
<li>a privacy request: to see, correct, export or delete your information</li>
</ul>
<p>${OPERATOR_NAME}, Nicosia, Cyprus.</p>
`);

export const privacyPage = () => layout("/privacy", "Privacy Policy · PRmonster", "How PRmonster collects, uses and protects your information.", `
<h1>Privacy Policy</h1>
<p class="muted">Last updated: ${UPDATED}</p>
<p>PRmonster is run by ${OPERATOR_NAME}, based in Nicosia, Cyprus. We decide how your information is used here, so we are the "controller" under the GDPR.</p>
<p>Questions or requests: ${mail}</p>
<h2>What we collect</h2>
<p><b>What you give us.</b> The link, name or file you scan (website, portfolio, CV, press kit, artwork, images or audio, up to 25 MB), your answers to our questions, the drafts you approve or edit, and your email address when you save a report or sign in.</p>
<p><b>Public information.</b> To build your Press Scan we search and read pages anyone can open on the web: articles, profiles, directories and your own site. We do not log into accounts, buy private data or read anything behind a password.</p>
<p><b>Billing.</b> If you subscribe, Stripe handles your payment. We never see or store your full card number. We keep your plan, its status and your Stripe customer ID.</p>
<p><b>Basics.</b> Security and service logs (such as IP address, browser and request times) that keep the service working and protect it from abuse.</p>
<h2>How we use it</h2>
<ul>
<li>To run your Press Scan and show you where your work could be featured.</li>
<li>To draft listings, applications, stories and profile updates for you to review. Nothing is sent or submitted in your name without your approval.</li>
<li>To sign you in with a one-tap email link (no passwords) and to tell you when your report is ready.</li>
<li>To run your subscription and billing.</li>
<li>To keep the service secure and fix problems.</li>
</ul>
<p>We use your information because you asked for the service (contract), and for security and fraud prevention (legitimate interest). Marketing emails only go out if you opt in.</p>
<h2>Your files</h2>
<p>Files you upload are stored in a private bucket. They are read to understand your work, never run, and never shown or shared with anyone else. A file is copied into a temporary processing sandbox only while it is read, then deleted from it. We do not sell your files or use them to train AI models.</p>
<h2>Who helps us run PRmonster</h2>
<p>We share only what each service needs to do its job:</p>
<ul>
<li>Cloudflare: hosting, security and some AI processing</li>
<li>Supabase: database and private file storage (Frankfurt, EU)</li>
<li>Stripe: payments</li>
<li>Resend and Novu: sign-in and notification emails</li>
<li>Exa: web search for public information</li>
<li>Monid: search of public posts on Reddit, YouTube and TikTok</li>
<li>Open PageRank: public scores for websites (only web addresses are sent)</li>
<li>Alibaba Cloud: a server we run to open public web pages</li>
<li>Daytona: temporary sandbox for reading files</li>
<li>Inngest: running scan steps in the background</li>
<li>AI model providers, reached through an AI gateway, to read and write text</li>
</ul>
<p>Some of these companies may process data outside the EU. Where they do, we rely on safeguards such as the EU Standard Contractual Clauses.</p>
<p>We do not sell personal information.</p>
<h2>How long we keep it</h2>
<ul>
<li>Press Scan research and uploaded files from a free scan: deleted automatically after 30 days.</li>
<li>If you subscribe: kept while your subscription is active, and for 90 days after it ends, then deleted. Resubscribe within that window and it comes back.</li>
<li>Billing records: kept as long as tax and accounting law requires.</li>
</ul>
<h2>If someone scanned you</h2>
<p>PRmonster only reads public information. If someone ran a scan about you and you want it removed, or want to object, email ${mail} and we will delete it.</p>
<h2>Your rights</h2>
<p>You can ask to see, correct, export or delete your information, to restrict or object to how we use it, and to withdraw consent at any time. Email ${mail}. You can also complain to the Cyprus Commissioner for Personal Data Protection (dataprotection.gov.cy).</p>
<p>PRmonster is not meant for children under 16.</p>
<h2>Changes</h2>
<p>If we change this policy, we will update the date above and tell subscribers by email about anything important.</p>
`);

export const termsPage = () => layout("/terms", "Terms of Service · PRmonster", "The terms for using PRmonster.", `
<h1>Terms of Service</h1>
<p class="muted">Last updated: ${UPDATED}</p>
<p>These terms are an agreement between you and ${OPERATOR_NAME}, based in Nicosia, Cyprus. By using PRmonster you agree to them.</p>
<h2>What PRmonster does</h2>
<p>PRmonster is software that helps you get featured. A free Press Scan maps where your work could be featured. Paid plans find openings, draft listings, applications and stories in your words, and show you what each one earns. PRmonster is in early access: some features are still being built, and sending on your behalf is not switched on yet.</p>
<p><b>We never guarantee placement.</b> Editors, journalists and publishers decide what they cover. We show you exactly what happened, including what did not land.</p>
<h2>Your account</h2>
<p>You sign in with a one-tap email link. Keep access to that email safe. You must be at least 16, or the age of digital consent where you live.</p>
<h2>Plans and billing</h2>
<ul>
<li>Starter: $25 a month. Pro: $100 a month.</li>
<li>Billed monthly in advance through Stripe. Prices exclude any tax that applies.</li>
<li>Cancel anytime from your account. Your plan runs until the end of the month you paid for. We do not refund part months, except where the law requires it.</li>
<li>If we change a price, we will email you at least 30 days before it applies to you.</li>
</ul>
<h2>Your approval</h2>
<p>Nothing is sent or submitted in your name without your approval. You are responsible for checking anything you approve before it goes out.</p>
<h2>Your content</h2>
<p>You keep ownership of everything you upload or write. You give us permission to use it only to provide PRmonster to you. You confirm you have the right to share it and that what you approve is true.</p>
<p>Only scan yourself, your own work, or someone who has asked you to. Don't use PRmonster to harass, impersonate or mislead anyone.</p>
<h2>Fair use</h2>
<p>Don't upload malware, try to break or overload the service, scrape it, or resell it without our written permission. We may limit or close an account that does.</p>
<h2>Our work</h2>
<p>PRmonster's software, design and name belong to ${OPERATOR_NAME}. Drafts we write for you are yours to use once you approve them.</p>
<h2>Liability</h2>
<p>PRmonster is provided as is. We work to keep it accurate and available, but we cannot promise it will be error-free or uninterrupted, and we are not responsible for decisions made by third parties such as publishers. To the extent the law allows, our total liability to you is limited to what you paid us in the 12 months before the claim. Nothing here limits rights you have as a consumer that cannot be limited by law.</p>
<h2>Ending</h2>
<p>You can stop using PRmonster and delete your account at any time. How long we keep your data after that is set out in our <a href="/privacy">Privacy Policy</a>.</p>
<h2>Law</h2>
<p>These terms are governed by the laws of the Republic of Cyprus. If you are a consumer in the EU, you also keep the protection of your own country's mandatory laws.</p>
<h2>Contact</h2>
<p>${mail}</p>
`);

/** robots.txt: public pages open, private flows closed. On a host that is not the public site, everything is closed. */
export const robotsTxt = (publicHost: boolean) => publicHost
  ? `User-agent: *\nDisallow: /api/\nDisallow: /app/\nDisallow: /scan/\nDisallow: /brief/\nDisallow: /account\nDisallow: /auth/\nDisallow: /proof/\nAllow: /\n\nSitemap: ${PUBLIC_ORIGIN}/sitemap.xml\n`
  : "User-agent: *\nDisallow: /\n";

export const sitemapXml = () => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${PUBLIC_PAGES.map((p) => `  <url><loc>${PUBLIC_ORIGIN}${p}</loc><lastmod>2026-12-14</lastmod></url>`).join("\n")}
</urlset>
`;

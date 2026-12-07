export interface Env {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  STAROUTER_API_KEY?: string;          // sr_live_... (Worker secret). Absent => LLM stubbed.
  STAROUTER_BASE_URL?: string;
  EXA_API_KEY?: string;
  EXA_DECISIONS?: string;              // Exa as EVIDENCE for the StaRouter judge (live read + dated Exa quotes; Exa never decides): "off" = old paths (default on)
  EXA_DECISIONS_FIT_MAX?: string;      // places per fit sweep read through the evidence path (default 0 = old judge path; opt-in, e.g. "40"; one Exa search each, about $0.011)
  EXA_DECISIONS_MATCH_MAX?: string;    // new matches per match-plan run given an open check (default 20; one Exa search each + one judge call per 4)
  EXA_BASE_URL?: string;               // test override only                // Absent => research desks report "provider not connected".
  INNGEST_EVENT_KEY?: string;
  INNGEST_SIGNING_KEY?: string;
  INNGEST_SIGNING_KEY_FALLBACK?: string;
  INNGEST_DEV?: string;                // "1" only for local dev server tests
  INNGEST_BASE_URL?: string;
  TURNSTILE_SECRET_KEY?: string;       // Required before public launch (standing rule).
  PUBLIC_LAUNCH?: string;              // "true" => Turnstile becomes mandatory.
  RESEND_API_KEY?: string;
  DAYTONA_API_KEY?: string;           // agents' computer (Daytona sandbox)
  DEBUG_TOKEN?: string;               // operator-only endpoints
  FIRM_DEFAULT?: string;              // "true" => new scans run on the agent firm            // product + auth email via Resend
  // Profiles desk: paid or keyed platform APIs, each off unless its key AND its flag are set (Sam approves spend first).
  X_BEARER_TOKEN?: string; PROFILES_X_ENABLED?: string;                 // X API pay-per-use: $0.010 per user read (2026)
  CRUNCHBASE_API_KEY?: string; PROFILES_CRUNCHBASE_ENABLED?: string;    // sales-licensed only, no public price
  PRODUCTHUNT_TOKEN?: string; PROFILES_PRODUCTHUNT_ENABLED?: string;    // developer token; non-commercial by default
  SPOTIFY_CLIENT_ID?: string; PROFILES_SPOTIFY_ENABLED?: string;        // registered app required
  GOOGLE_PLACES_API_KEY?: string; PROFILES_GOOGLE_PLACES_ENABLED?: string; // paid per request
  // Reverse image search (photo-only scans): exact and near-identical copies, never face matching. Off until a key AND the flag are set.
  REVERSE_IMAGE_ENABLED?: string; REVERSE_IMAGE_PROVIDER?: string; GOOGLE_VISION_API_KEY?: string; SERPAPI_API_KEY?: string; TINEYE_API_KEY?: string;
  // Profiles desk social finder (social.ts): each source behind its own flag (wrangler vars, not secrets).
  PROFILES_EXA_SOCIAL?: string; PROFILES_OEMBED?: string; PROFILES_YOUTUBE_PAGE?: string; PROFILES_CF_BROWSER?: string; PROFILES_DAYTONA_BROWSE?: string;
  PROFILES_BROWSERBASE_ENABLED?: string; BROWSERBASE_API_KEY?: string;   // Browserbase Fetch API: off, no key approved
  PROFILES_OWN_SITE_LINK_ENABLED?: string; // "Linked from your site" identity basis (exists.ts); needs migration 20 applied first. Default off.
  // Billing (Stripe Checkout + Customer Portal): off unless BILLING_ENABLED="true" (var) AND STRIPE_SECRET_KEY (secret) are set.
  BILLING_ENABLED?: string; STRIPE_SECRET_KEY?: string; STRIPE_WEBHOOK_SECRET?: string;
  // App approvals queue + stop switch routes (/api/app): off unless APP_APPROVALS_ENABLED="true" (var). Default off.
  APP_APPROVALS_ENABLED?: string;
  PITCH_DESK_ENABLED?: string;        // Pitch Desk (drafts for approval; never sends). Default off; needs migration 25.
  SUBMISSION_DESK_ENABLED?: string;   // Submission Desk endpoints + Inngest functions (default off)
  SUBMISSIONS_LIVE?: string;          // pressing submit at all (default off: dry runs only)
  EMAIL_SEND_LIVE?: string;           // send desk: "true" AND SUBMISSIONS_LIVE "true" = real emails; else dry run (default off). Sam's explicit yes only.
  RESEND_WEBHOOK_SECRET?: string;     // whsec_... of the Resend webhook for /api/email/resend-webhook (secret)
  EMAIL_LINK_SECRET?: string;         // signs opt-out links (secret; falls back to the service role key)
  NEEDS_YOU_ENABLED?: string;         // "needs you" emails (Novu workflow needs-you, Resend fallback). Default off.
  AUTODRAFT_SUBJECTS?: string;        // Phase 2 autodrafts: unset/empty = nobody, "*" = every paying subject, else subject ids (comma list)
  AUTODRAFT_SUBMISSION_ROUTE?: string; // "true" = verified form listings go to the Submission Desk (dry run); default Pitch Desk
  APPROVAL_DIGEST_ENABLED?: string;   // Phase 2 daily approval digest email. Default off.
  NOVU_ENABLED?: string;              // "true" = the digest goes through Novu workflow approval-needed (Resend fallback). Default off.
  NOVU_SECRET_KEY?: string;           // Novu EU Production secret key (wrangler secret).
  NOVU_API_URL?: string;              // default https://eu.api.novu.co
  // VPS browser (browserless Docker on Alibaba ECS behind Caddy, vps/): off unless RUNNER_ENABLED="true" (var) AND RUNNER_URL (var) AND RUNNER_TOKEN (secret).
  RUNNER_ENABLED?: string; RUNNER_URL?: string; RUNNER_TOKEN?: string;
  PROFILES_VPS_BROWSER?: string;        // social.ts Source "vps_browser" (after Cloudflare, before Daytona); needs the runner on too
  // Ladder features (2026-12-05, feat/ladder-features). Each off unless its flag is "true". Docs: docs/plans/37-ladder-features.md.
  PROOF_ENABLED?: string;               // Placement Proof: re-check each item that went out, save the live link + evidence, Results page
  PROOF_SHARE_SECRET?: string;          // HMAC secret for public proof cards (/proof/:token); unset = sharing off
  RAPID_REACTION_ENABLED?: string;      // Rapid Reaction desk (Pro): news in the customer's topics -> reaction drafts with a deadline
  AI_CITATIONS_ENABLED?: string;        // AI-citation tracking (Pro): weekly checks of AI answers for the customer's key queries; needs migration 35
  AI_CITATIONS_PAGES?: string;          // optional allowlist of public AI answer page templates ("name|https://.../?q={q}"), default none (ToS)
  // Impact on Today (2026-12-06, lab/today-impact README tasks 2 to 5; migration 37). Each off unless "true".
  AUTHORITY_ENABLED?: string;           // Open PageRank site authority (monthly, day 2) and CrUX popularity buckets
  OPENPAGERANK_API_KEY?: string;        // direct key (secret); Sam's key is locked to the VPS IP, so the relay is the usual way
  OPENPAGERANK_RELAY?: string;          // "true": call Open PageRank through the VPS Caddy route /opr/* (vps/README.md), key kept on the box
  MENTIONS_ENABLED?: string;            // weekly mentions sweep (GDELT, HN, 1 Exa search from exa:ladder), every page read live
  // Monid Free Social API (2026-12-07, Sam's yes 22:23 EET; lib/monid.ts): Reddit, YouTube, TikTok search for the mentions sweep and
  // Rapid Reaction. Free /free/* endpoints only, maxCost 0, guarded at 150 calls a UTC day. The key stays on the VPS (vps/monid-relay.caddy).
  SOCIAL_MENTIONS_ENABLED?: string;     // "true": social sources on
  MONID_RELAY?: string;                 // "true": call Monid through the VPS Caddy route /monid/v1/run (key on the box, Basic auth as the browser)
  MONID_API_KEY?: string;               // direct key (secret), only if ever set; the relay is the usual way
  BROWSER?: Fetcher;                   // Cloudflare Browser Rendering binding (wrangler 'browser'). Not a secret.
  AI?: Ai;                             // Workers AI binding (wrangler 'ai'): toMarkdown + Whisper for file scans. Not a secret.
  SCAN_LIMITER?: RateLimit;            // Workers rate-limiting binding.
}

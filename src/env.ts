export interface Env {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  STAROUTER_API_KEY?: string;          // sr_live_... (Worker secret). Absent => LLM stubbed.
  STAROUTER_BASE_URL?: string;
  EXA_API_KEY?: string;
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
  SCAN_LIMITER?: RateLimit;            // Workers rate-limiting binding.
}

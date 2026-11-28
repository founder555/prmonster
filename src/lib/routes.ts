/**
 * Route order (Sam 2026-11-27 04:41): easy listings, then medium, then hard listings, then other routes (podcasts,
 * programs, showcases, awards, communities...), journalists last. Mirrors public.channel_routes + public.route_rank()
 * (migration 20261127000029); the database is the source of truth, this copy orders in-memory lists and lets agents
 * turn what they saw on a place's page into a difficulty.
 */
export type RouteKind = "listing" | "other" | "journalist";
export type Difficulty = "easy" | "medium" | "hard";
export type DifficultyReason =
  | "short_form" | "long_form" | "login_wall" | "account_required" | "captcha" | "fee" | "paid_only"
  | "reciprocal_link" | "reciprocal_ask" | "review_queue" | "manual_only" | "email_only" | "unknown_form";

/** Same seed as channel_routes. Unknown channel types are "other" (never ahead of listings, never behind journalists). */
export const CHANNEL_ROUTES: Record<string, RouteKind> = {
  listing_directory: "listing", backlink_resource: "listing", review_platform: "listing", marketplace: "listing",
  local_directory: "listing", research_deposit: "listing",
  launch_showcase: "other", showcase_speaking_award: "other", gallery_exhibition: "other", award: "other", grant_program: "other",
  podcast: "other", podcast_editorial: "other", speaking_event: "other", community: "other", newsletter: "other",
  contributed_article: "other", contribution_publishing: "other", creator_review_call: "other", paid_release: "other",
  press_outlet: "journalist", journalist: "journalist", expert_request: "journalist",
};
export const routeKindOf = (channelType: string | null | undefined): RouteKind => CHANNEL_ROUTES[channelType ?? ""] ?? "other";

/** Lower is sooner: listing 11..14, other 21..24, journalist 31..34 (difficulty easy 1, medium 2, hard 3, unknown 4). */
export function routeRank(kind: RouteKind, difficulty: Difficulty | null | undefined): number {
  const k = kind === "listing" ? 1 : kind === "journalist" ? 3 : 2;
  const d = difficulty === "easy" ? 1 : difficulty === "medium" ? 2 : difficulty === "hard" ? 3 : 4;
  return k * 10 + d;
}

/** What an agent observed on the place's own submit page. Unknown stays undefined; never guessed. */
export interface PlaceSignals {
  formFields?: number;          // visible fields to fill
  loginRequired?: boolean;      // login wall before the form
  accountRequired?: boolean;    // must create an account (incl. email verification)
  captcha?: boolean;
  feeRequired?: boolean;        // any fee to be listed / submit
  paidOnly?: boolean;           // no free path at all
  reciprocalLink?: boolean;     // asks for a backlink / badge on the customer's site
  reciprocalAsk?: boolean;      // asks for something else in return (review, vote, post, referral)
  editorialReview?: boolean;    // a human queue decides
  manualOnly?: boolean;         // automation not permitted: the customer must press submit
  emailOnly?: boolean;          // no form; submit by email
}

/**
 * Difficulty from observed signals. Hard: paid only, manual only, login wall + captcha, or 3+ friction points.
 * Easy: a short form (<= 8 fields) with no login, account, captcha, fee or reciprocal ask. Otherwise medium.
 * With no signals at all the difficulty stays unknown (null), which ranks after hard inside the same route kind.
 */
export function assessDifficulty(s: PlaceSignals): { difficulty: Difficulty | null; reasons: DifficultyReason[] } {
  const reasons: DifficultyReason[] = [];
  if (s.formFields != null) reasons.push(s.formFields <= 8 ? "short_form" : "long_form");
  if (s.loginRequired) reasons.push("login_wall");
  if (s.accountRequired) reasons.push("account_required");
  if (s.captcha) reasons.push("captcha");
  if (s.paidOnly) reasons.push("paid_only"); else if (s.feeRequired) reasons.push("fee");
  if (s.reciprocalLink) reasons.push("reciprocal_link");
  if (s.reciprocalAsk) reasons.push("reciprocal_ask");
  if (s.editorialReview) reasons.push("review_queue");
  if (s.manualOnly) reasons.push("manual_only");
  if (s.emailOnly) reasons.push("email_only");
  if (Object.values(s).every((v) => v === undefined)) return { difficulty: null, reasons: ["unknown_form"] };
  const friction = reasons.filter((r) => r !== "short_form" && r !== "review_queue" && r !== "email_only").length;
  if (s.paidOnly || s.manualOnly || (s.loginRequired && s.captcha) || friction >= 3) return { difficulty: "hard", reasons };
  const clean = !s.loginRequired && !s.accountRequired && !s.captcha && !s.feeRequired && !s.reciprocalLink && !s.reciprocalAsk;
  if (clean && s.formFields != null && s.formFields <= 8) return { difficulty: "easy", reasons };
  return { difficulty: "medium", reasons };
}

/** Stable queue order: route_rank, then the planner's rank, then soonest deadline, then oldest. */
export function byRoute<T extends { route_rank?: number | null; rank?: number | null; expires_at?: string | null; created_at?: string | null }>(a: T, b: T): number {
  const r = (a.route_rank ?? 99) - (b.route_rank ?? 99); if (r) return r;
  const k = (a.rank ?? 1e9) - (b.rank ?? 1e9); if (k) return k;
  const e = (a.expires_at ? Date.parse(a.expires_at) : Infinity) - (b.expires_at ? Date.parse(b.expires_at) : Infinity); if (e && Number.isFinite(e)) return e;
  if (a.expires_at && !b.expires_at) return -1; if (!a.expires_at && b.expires_at) return 1;
  return (a.created_at ?? "").localeCompare(b.created_at ?? "");
}

/**
 * Item types (2026-12-05, docs/VISION.md §4 and audit fixes 1 to 3). What the firm prepares is named by what it is: a
 * listing, an application, an article, a podcast guest request, a journalist email. "Pitch" is only an email to a journalist.
 *
 * Two layers:
 * - ItemType: what the customer sees ("Listing · Crunchbase"). Kept on the outreach row inside `place.item_type` (jsonb,
 *   no migration) and, for the approval card, written into the existing `approvals.summary` column as the label.
 * - Format (outreach.place_type, DB check constraint of five values): the shape the writer fills and the plan gate reads.
 *   Only real journalist emails use the journalist_email format, so only they are Pro only (outreach_plan_gate).
 *   Email-shaped items that are not journalist emails (articles, newsletters, community posts, talks...) use the
 *   podcast_guest format (subject line plus body). lab/migrations/20261205000033_item_types.sql (prepared, not applied)
 *   would give the type its own columns; nothing here needs it.
 * Pure: no I/O, safe to import from any lib or view.
 */
export const ITEM_TYPES = [
  "listing", "showcase", "application", "award_entry", "podcast_guest", "talk_proposal", "article", "newsletter_feature",
  "community_post", "review_request", "release", "data_story", "rapid_reaction", "wire_piece", "profile_fix", "editor_email", "journalist_email",
] as const;
export type ItemType = (typeof ITEM_TYPES)[number];
export type ItemFormat = "directory_listing" | "saas_showcase" | "journalist_email" | "podcast_guest" | "program_application";

interface ItemDef {
  /** Kicker word, title case ("Listing", "Application"). */ label: string;
  /** In a sentence ("a listing", "an application"). */ line: string;
  /** Plural noun ("listings"). */ plural: string;
  /** Review screen: [family, type line, approve button]. */ review: [string, string, string];
  format: ItemFormat;
  /** Written in the third person (no sender voice in the body). */ third?: boolean;
}
export const ITEM: Record<ItemType, ItemDef> = {
  listing: { label: "Listing", line: "a listing", plural: "listings", review: ["listing", "Directory listing", "Approve listing"], format: "directory_listing" },
  showcase: { label: "Showcase", line: "a showcase listing", plural: "showcase listings", review: ["listing", "Showcase listing", "Approve listing"], format: "saas_showcase" },
  application: { label: "Application", line: "an application", plural: "applications", review: ["application", "Application", "Approve application"], format: "program_application" },
  award_entry: { label: "Award entry", line: "an award entry", plural: "award entries", review: ["application", "Award entry", "Approve entry"], format: "program_application" },
  podcast_guest: { label: "Podcast", line: "a podcast guest request", plural: "podcast guest requests", review: ["email", "Podcast guest request", "Approve request"], format: "podcast_guest" },
  talk_proposal: { label: "Talk", line: "a talk proposal", plural: "talk proposals", review: ["email", "Talk proposal", "Approve proposal"], format: "podcast_guest" },
  article: { label: "Article", line: "an article proposal", plural: "article proposals", review: ["email", "Article proposal", "Approve proposal"], format: "podcast_guest" },
  newsletter_feature: { label: "Newsletter", line: "a newsletter feature request", plural: "newsletter feature requests", review: ["email", "Newsletter feature request", "Approve request"], format: "podcast_guest" },
  community_post: { label: "Community post", line: "a community post", plural: "community posts", review: ["email", "Community post", "Approve post"], format: "podcast_guest" },
  review_request: { label: "Review request", line: "a review request", plural: "review requests", review: ["email", "Review request", "Approve request"], format: "podcast_guest" },
  release: { label: "Release", line: "a release", plural: "releases", review: ["email", "Release", "Approve release"], format: "podcast_guest", third: true },
  data_story: { label: "Data story", line: "a data story", plural: "data stories", review: ["email", "Data story", "Approve story"], format: "podcast_guest", third: true },
  rapid_reaction: { label: "Rapid reaction", line: "a rapid reaction", plural: "rapid reactions", review: ["email", "Rapid reaction", "Approve reaction"], format: "podcast_guest" },
  wire_piece: { label: "Wire piece", line: "an Expert Wire piece", plural: "Expert Wire pieces", review: ["email", "Expert Wire piece", "Approve piece"], format: "podcast_guest", third: true },
  profile_fix: { label: "Profile fix", line: "a profile fix", plural: "profile fixes", review: ["listing", "Profile fix", "Approve fix"], format: "directory_listing", third: true },
  editor_email: { label: "Email to an editor", line: "an email to an editor", plural: "emails to editors", review: ["email", "Email to an editor", "Approve email"], format: "podcast_guest" },
  journalist_email: { label: "Journalist email", line: "a journalist email", plural: "journalist emails", review: ["email", "Journalist email", "Approve email"], format: "journalist_email" },
};

/** Place Bank / brief category (channel type) -> what the firm prepares there. Unknown channels are an email to an editor, never a journalist email. */
export const CHANNEL_ITEM: Record<string, ItemType> = {
  listing_directory: "listing", review_platform: "listing", marketplace: "listing", backlink_resource: "listing", research_deposit: "listing", local_directory: "listing",
  launch_showcase: "showcase", gallery_exhibition: "showcase",
  grant_program: "application", award: "award_entry", showcase_speaking_award: "award_entry",
  podcast: "podcast_guest", podcast_editorial: "podcast_guest", speaking_event: "talk_proposal",
  contributed_article: "article", contribution_publishing: "article", newsletter: "newsletter_feature", community: "community_post",
  creator_review_call: "review_request", paid_release: "release", press_release: "release", free_release: "release",
  data_story: "data_story", rapid_reaction: "rapid_reaction", expert_wire: "wire_piece", profile_fix: "profile_fix", entity_fix: "profile_fix",
  press_outlet: "journalist_email", journalist: "journalist_email", expert_request: "journalist_email",
};
export const isItemType = (t: unknown): t is ItemType => typeof t === "string" && (ITEM_TYPES as readonly string[]).includes(t);
export const itemTypeOf = (channel: string | null | undefined): ItemType => CHANNEL_ITEM[String(channel ?? "")] ?? "editor_email";
export const formatOf = (t: ItemType): ItemFormat => ITEM[t].format;
/** Only real journalist emails are Pro only (Sam, 5 Dec 2026: Starter keeps bylines and articles). */
export const proOnly = (t: ItemType) => t === "journalist_email";

/** Old format values (outreach.place_type) read as an item type, for rows written before item types existed. */
const FROM_FORMAT: Record<string, ItemType> = { directory_listing: "listing", saas_showcase: "showcase", journalist_email: "journalist_email",
  podcast_guest: "podcast_guest", program_application: "application", submission: "listing" };
/**
 * The item type of a row, newest source first: place.item_type, then the place's channel type, then the stored format.
 * A journalist-format row whose channel says article, newsletter or community (older rows) still reads as what it is.
 */
export function itemOfRow(o: { place_type?: string | null; place?: Record<string, any> | null; kind?: string | null } | null | undefined): ItemType {
  const pl = o?.place ?? {};
  if (isItemType(pl.item_type)) return pl.item_type;
  if (pl.channel_type && CHANNEL_ITEM[String(pl.channel_type)]) return CHANNEL_ITEM[String(pl.channel_type)];
  if (o?.place_type && FROM_FORMAT[o.place_type]) return FROM_FORMAT[o.place_type];
  if (o?.kind === "submission") return "listing";
  return "editor_email";
}

/** Place name without a trailing "(...)" note or " - subtitle". */
export const shortPlace = (n: string) => String(n ?? "").replace(/\s*\([^)]*\)\s*$/, "").replace(/\s+-\s+.*$/, "").trim() || String(n ?? "");
/** "Listing · Crunchbase", "Application · EIT", "Journalist email · Cyprus Mail". */
export function itemLabel(t: ItemType, place?: string | null) {
  const p = shortPlace(String(place ?? "").trim());
  return p ? `${ITEM[t].label} \u00b7 ${p}` : ITEM[t].label;
}
/** A label written by itemLabel, split back into its kicker and place; null when the text is not one. */
export function splitLabel(s: string | null | undefined): { kicker: string; place: string } | null {
  const t = String(s ?? "").trim(); const k = t.indexOf(" \u00b7 ");
  if (k <= 0) return null;
  const kicker = t.slice(0, k);
  return Object.values(ITEM).some((d) => d.label === kicker) ? { kicker, place: t.slice(k + 3) } : null;
}

/** "One", "Two" ... "Ten", then digits. Capitalised for a headline start. */
const WORDS = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
export const numberWord = (n: number) => WORDS[n] ?? String(n);
/** "Three items are ready for your approval" / "One item is ready for your approval". */
export const readyLine = (n: number) => `${numberWord(n)} ${n === 1 ? "item is" : "items are"} ready for your approval`;

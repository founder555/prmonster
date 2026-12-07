-- 38 social mentions (2026-12-07). PREPARED, NOT APPLIED: a production apply needs Sam's explicit yes.
-- The mentions sweep now also reads Reddit, YouTube and TikTok through Monid's Free Social API (src/lib/monid.ts), and every
-- web_mentions row says where it was found in found_via. Migration 37 allowed only scan, proof, exa, gdelt, hn, alerts_rss,
-- bing_wmt and customer, so Postgres refuses a social row (23514) and the sweep reports store "migration_pending" while
-- the web rows still go in. This widens the check to the social platforms (and instagram, linkedin and x, for later free
-- sources). No new column: found_via is the source field, host already names the platform's site.
-- Dry run first: begin; <this file>; rollback;  Apply each statement in one transaction. Rollback at the end (not run).
begin;
alter table public.web_mentions drop constraint if exists web_mentions_found_via_check;
alter table public.web_mentions add constraint web_mentions_found_via_check
  check (found_via in ('scan','proof','exa','gdelt','hn','alerts_rss','bing_wmt','customer','reddit','youtube','tiktok','instagram','linkedin','x'));
commit;
-- Rollback (only once no social rows remain): begin; delete from public.web_mentions where found_via in ('reddit','youtube','tiktok','instagram','linkedin','x');
--   alter table public.web_mentions drop constraint web_mentions_found_via_check; alter table public.web_mentions add constraint web_mentions_found_via_check
--   check (found_via in ('scan','proof','exa','gdelt','hn','alerts_rss','bing_wmt','customer')); commit;

-- Place Bank audience tags + harvest budget (Sam approved 2026-11-26 23:09 EET). Additive only: one new column and two
-- guarded value changes. Nothing is dropped or deleted.
--
-- 1. Who a seeded / mission place is for. audience.ts (AUDIENCE_VERSION) writes segments and audience_topics on new seed
--    and mission rows; the backfill of the existing seeded rows (tools/place-segments/backfill.ts) only fills rows whose
--    segments are empty and stamps them, so it can be told apart (and reverted: set segments '{}' where audience_source =
--    'audience_map:v1') without touching any curated row.
alter table public.destinations add column if not exists audience_source text;

-- 2. exa:harvest pool +$25 (from $100 to $125). Guarded so a re-run never raises it twice. Parent pool 'exa' ($250) unchanged.
update public.budget_pools set cap_usd = 125,
  description = 'Place Bank harvest (Websets, missions, verifier reads); Sam approved $100 (2026-11-25 14:49) + $25 (2026-11-26 23:09)'
  where id = 'exa:harvest' and cap_usd = 100;

-- 3. Missions' daily Exa allowance back on: 300 cents/day (was throttled to 0 on 2026-11-26 while the pool was nearly spent).
update public.llm_caps set value = 300 where key = 'place_harvest_cents_daily' and value = 0;

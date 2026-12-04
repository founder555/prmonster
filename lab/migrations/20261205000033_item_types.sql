-- PREPARED 2026-12-05, NOT APPLIED, OPTIONAL. Needs Sam's explicit yes before any apply (HANDOFF: BEGIN/ROLLBACK dry run first).
-- The vision fixes ship WITHOUT this migration: the item type is kept in outreach.place->>'item_type' (jsonb) and the card
-- label in approvals.summary (existing columns). This file only makes the type a first-class, queryable column later.
begin;
alter table public.approvals add column if not exists item_type text;
comment on column public.approvals.item_type is 'What the card is (src/lib/item-types.ts ItemType): listing, application, article, journalist_email ...';
-- Backfill from the label the desks already write ("Listing · Crunchbase") and from outreach rows.
update public.approvals a set item_type = coalesce(o.place ->> 'item_type',
    case o.place_type when 'directory_listing' then 'listing' when 'saas_showcase' then 'showcase' when 'journalist_email' then 'journalist_email'
                      when 'podcast_guest' then 'podcast_guest' when 'program_application' then 'application' end)
  from public.outreach o where a.kind = 'outreach' and a.ref_id = o.id and a.item_type is null;
update public.approvals set item_type = 'listing' where kind = 'submission' and item_type is null;
create index if not exists approvals_item_type_idx on public.approvals (subject_id, item_type) where state = 'pending';
commit;

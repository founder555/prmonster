-- Agent findings carry the section they belong to; customer answers are first-class evidence (origin customer_verbatim).
alter table public.evidence_items add column if not exists section text;
alter table public.evidence_items add column if not exists found_by text;
alter table public.evidence_items drop constraint if exists evidence_items_check;
alter table public.evidence_items add constraint evidence_items_check
  check (kind not in ('fact','quote') or origin = 'customer_verbatim' or (supporting_passage is not null and source_id is not null));
alter table public.scans add column if not exists engine text not null default 'pipeline' check (engine in ('pipeline','firm'));

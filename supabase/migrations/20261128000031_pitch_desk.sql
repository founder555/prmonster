-- Pitch Desk (2026-11-27). Additive only. Applied with the foundation (26-29) on 2026-11-28.
-- The firm drafts a pitch or submission for one place the brief chose; the draft lives in outreach (state draft ->
-- awaiting_approval); approval sets approved_at/approved_hash (state approved). Nothing here sends: queued/sent stay behind
-- app.guard_outreach (consent + exact-version approval + kill switches), unchanged.

-- voice_lines is owned by migration 28 (firm_core); not redefined here (docs/33-foundation-phase1.md).
-- Version renumbered 25 -> 31 so it sorts after 28/29, which it depends on.

-- Draft metadata on the existing outbox row.
alter table public.outreach
  add column if not exists scan_id uuid references public.scans(id) on delete set null,
  add column if not exists brief_id uuid references public.briefs(id) on delete set null,
  add column if not exists origin text not null default 'manual',
  add column if not exists place jsonb,                       -- {name,url,channel_type,type,fit_reason,access,missing_proof,questions}
  add column if not exists place_type text check (place_type is null or place_type in ('directory_listing','saas_showcase','journalist_email','podcast_guest','program_application')),
  add column if not exists draft jsonb not null default '{}', -- {parts:[{key,label,text,segments}], placeholders:[]}
  add column if not exists claims jsonb not null default '[]',-- [{text,part,sources:[{ref,id,kind,url,label,quote}]}]
  add column if not exists guard jsonb not null default '{}', -- {passed, dropped, warnings, customer_claims, llm_calls, turns}
  add column if not exists edited_at timestamptz,
  add column if not exists rejected_at timestamptz,
  add column if not exists reject_reason text,
  add column if not exists last_error text;
create index if not exists outreach_scan_idx on public.outreach (scan_id, created_at desc) where scan_id is not null;
create index if not exists outreach_brief_idx on public.outreach (brief_id) where brief_id is not null;

-- Sent history survives a scan purge (scan FKs set null) and outbound_items picks up the new columns.
select app.fix_scan_fks();
select app.refresh_outbound_items();

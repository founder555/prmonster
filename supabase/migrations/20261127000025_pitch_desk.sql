-- Pitch Desk (2026-11-27). Additive only. NOT applied to production (lab build on feat/pitch-desk).
-- The firm drafts a pitch or submission for one place the brief chose; the draft lives in outreach (state draft ->
-- awaiting_approval); approval sets approved_at/approved_hash (state approved). Nothing here sends: queued/sent stay behind
-- app.guard_outreach (consent + exact-version approval + kill switches), unchanged.

-- Approved voice lines (30-onboarding-plan.md). Created here only if onboarding has not created it yet; same columns.
create table if not exists public.voice_lines (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  text text not null check (length(text) between 3 and 600),
  source_url text,
  evidence_id uuid references public.evidence_items(id) on delete set null,
  origin text not null default 'scan' check (origin in ('scan','customer_edit')),
  original_text text,
  approved_at timestamptz,
  retired_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists voice_lines_subject_idx on public.voice_lines (subject_id) where approved_at is not null and retired_at is null;
alter table public.voice_lines enable row level security;

-- Draft metadata on the existing outbox row.
alter table public.outreach
  add column if not exists scan_id uuid references public.scans(id) on delete cascade,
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

-- File scans (2026-11-26): a customer can scan with a file alone or a file plus a name or link. Files sit in a PRIVATE bucket,
-- are read by proven parsers (Workers AI toMarkdown, Microsoft MarkItDown in the agents' sandbox, StaRouter vision, Workers AI
-- Whisper) and never executed; macro parts of Office files are removed before reading. File content is evidence the customer
-- supplied: sources.origin_class 'self_supplied', never counted as independent proof or authority.
alter table public.scans drop constraint if exists scans_input_kind_check;
alter table public.scans add constraint scans_input_kind_check check (input_kind in ('url','name','work','file'));
alter table public.sources drop constraint if exists sources_origin_class_check;
alter table public.sources add constraint sources_origin_class_check check (origin_class in ('owned','earned_reported','earned_contributed','paid','syndicated','partner','profile','directory','unknown','self_supplied'));
alter table public.evidence_items drop constraint if exists evidence_items_identity_basis_check;
alter table public.evidence_items add constraint evidence_items_identity_basis_check check (identity_basis is null or identity_basis in ('links_to_site','name_and_location','user_confirmed','official_api_link','self_supplied'));

create table if not exists public.scan_files (
  id uuid primary key default gen_random_uuid(),
  scan_id uuid not null references public.scans(id) on delete cascade,
  name text not null check (char_length(name) <= 200),
  ext text,
  declared_mime text,
  sniffed_mime text,
  family text not null,                    -- text | tomarkdown | markitdown | image | audio
  size_bytes int not null check (size_bytes > 0 and size_bytes <= 26214400),
  sha256 text not null,
  storage_path text not null,
  state text not null default 'uploaded' check (state in ('uploaded','reading','read','failed','unsupported')),
  parser text,
  pages int,
  extracted_chars int,
  text text,
  image_kind text,
  warnings jsonb not null default '[]',
  error text,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  purge_after timestamptz not null default now() + interval '30 days'
);
create index if not exists scan_files_scan_idx on public.scan_files (scan_id);
alter table public.scan_files enable row level security;
grant select, insert, update, delete on public.scan_files to service_role;

insert into storage.buckets (id, name, public, file_size_limit) values ('uploads', 'uploads', false, 26214400)
on conflict (id) do update set public = false, file_size_limit = 26214400;

insert into public.desks (id, name, department, owner_role, phase, build_order, enabled, description) values
 ('document_desk','Document Desk','evidence','scout','free_scan',5,true,'Reads the file a customer gives us (CV, deck, press kit, artwork, manuscript, one-sheet), decides what it is and what could be promoted, records self-supplied facts and asks the customer when the subject is not obvious')
on conflict (id) do nothing;
notify pgrst, 'reload schema';

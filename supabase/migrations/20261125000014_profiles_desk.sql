-- Profiles desk: public platform profiles as identity-matched evidence, and hero image candidates that a person
-- or artist confirms themselves. No personal image is shown until the user picks one (or uploads their own).
alter table public.evidence_items add column if not exists identity_basis text
  check (identity_basis is null or identity_basis in ('links_to_site','name_and_location','user_confirmed','official_api_link'));

create table if not exists public.hero_candidates (
  id uuid primary key default gen_random_uuid(),
  scan_id uuid not null references public.scans(id) on delete cascade,
  url text not null,                       -- the image itself
  source_url text,                         -- the public page it came from
  kind text not null check (kind in ('site_screenshot','og_image','uploaded','work','profile_image')),
  match_basis text not null check (match_basis in ('own_domain','links_to_site','name_and_location','user_confirmed','user_uploaded','pending_user')),
  match_evidence text,
  confidence numeric(3,2) not null default 0.5,
  identity_index int,                      -- which "Which one is you?" candidate it belongs to, when shown at that stop
  chosen boolean not null default false,
  chosen_by text check (chosen_by is null or chosen_by in ('auto_own_domain','user')),
  found_by text,
  created_at timestamptz not null default now(),
  unique (scan_id, url)
);
create index if not exists hero_candidates_scan_idx on public.hero_candidates (scan_id);
alter table public.hero_candidates enable row level security;
grant select, insert, update, delete on public.hero_candidates to service_role;

insert into public.desks (id, name, department, owner_role, phase, build_order, enabled, description) values
 ('profiles_desk','Profiles Desk','intelligence','scout','free_scan',25,true,'Finds the subject on public platforms via proven APIs and indexes; identity-matched profiles become evidence; proposes hero image candidates')
on conflict (id) do nothing;

-- Public bucket for hero images: own-site screenshots copied from the screenshot service, and user uploads.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('heroes','heroes', true, 5242880, array['image/png','image/jpeg','image/webp'])
on conflict (id) do nothing;
notify pgrst, 'reload schema';

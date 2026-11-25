-- Picture desk: licensed and catalogue sources (Wikimedia Commons, MusicBrainz/Cover Art Archive, Deezer, TheSportsDB, Open Library),
-- a vision check per image, and the facts the brief needs to credit an image (licence, credit) and rank it (confidence, frame fit).
alter table public.hero_candidates
  add column if not exists source_api text,
  add column if not exists licence text,
  add column if not exists licence_url text,
  add column if not exists credit text,
  add column if not exists width integer,
  add column if not exists height integer,
  add column if not exists frame_fit numeric,
  add column if not exists vision_class text,
  add column if not exists vision_fit boolean,
  add column if not exists vision_confidence numeric,
  add column if not exists vision_note text,
  add column if not exists checked_at timestamptz,
  add column if not exists rejected_reason text,
  add column if not exists entity_label text;
alter table public.hero_candidates drop constraint if exists hero_candidates_kind_check;
alter table public.hero_candidates add constraint hero_candidates_kind_check
  check (kind = any (array['site_screenshot','og_image','site_image','uploaded','work','profile_image','portrait','cover_art']));
alter table public.hero_candidates drop constraint if exists hero_candidates_match_basis_check;
alter table public.hero_candidates add constraint hero_candidates_match_basis_check
  check (match_basis = any (array['own_domain','links_to_site','name_and_location','name_and_context','user_confirmed','user_uploaded','pending_user']));
alter table public.hero_candidates drop constraint if exists hero_candidates_vision_class_check;
alter table public.hero_candidates add constraint hero_candidates_vision_class_check
  check (vision_class is null or vision_class = any (array['person_photo','artwork_or_work','product_or_ui','logo_or_icon','placeholder','unrelated']));
insert into public.desks (id, name, department, owner_role, phase, build_order, enabled, description) values
 ('picture_desk','Picture Desk','evidence','scout','free_scan',22,true,'Finds an image that truly belongs to the subject (own site, licensed and catalogue sources, matched profiles), checks it by size and by a vision model, and never shows an unconfirmed image of a person')
on conflict (id) do nothing;
notify pgrst, 'reload schema';

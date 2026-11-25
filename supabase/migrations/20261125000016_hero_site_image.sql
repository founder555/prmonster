-- Hero: the largest size-checked content image on the subject's own site (never an icon, logo or builder default).
alter table public.hero_candidates drop constraint if exists hero_candidates_kind_check;
alter table public.hero_candidates add constraint hero_candidates_kind_check
  check (kind = any (array['site_screenshot','og_image','site_image','uploaded','work','profile_image']));

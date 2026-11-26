-- "Linked from your site" identity basis (Sam, 2026-11-26): a social profile linked FROM the subject's own confirmed site
-- counts as identity evidence when a public signal proves the profile page exists (src/agents/firm/exists.ts), even if the
-- platform hides the content behind a login wall. Identity only: such rows carry no follower figures or page content.
-- Additive: widens the allowed values; every existing row stays valid. Written behind PROFILES_OWN_SITE_LINK_ENABLED.
alter table public.evidence_items drop constraint if exists evidence_items_identity_basis_check;
alter table public.evidence_items add constraint evidence_items_identity_basis_check check (identity_basis is null or identity_basis in
  ('links_to_site','name_and_location','user_confirmed','official_api_link','self_supplied','own_site_link'));

#!/bin/bash
# Dry-run the foundation migrations (26-29) together with the branch migrations 25 (feat/pitch-desk) and
# 30 (feat/submission-desk) against production in ONE transaction that always rolls back.
#   tools/foundation/dryrun-branches.sh before   # 25, 30, then 26-29 (branches applied first)
#   tools/foundation/dryrun-branches.sh after    # 26-29, then 25, 30, then the two reconciliation calls
# Branch files: M25=/path M30=/path (default: the committed HEAD of the sibling worktrees ../prm-pitch, ../prm-subdesk).
# Runs tools/foundation/checks.sql plus branch checks (one mandates/voice_lines table each, scan FKs set null,
# outbound_items covers submissions, guard on branch-created mandates). Hark sandbox, credentials supabase.
set -euo pipefail
cd "$(dirname "$0")/../.."
ORDER="${1:?before|after}"
W="$(cd ../ && pwd)"
m25="$(mktemp)"; m30="$(mktemp)"
if [ -n "${M25:-}" ]; then cp "$M25" "$m25"; else git -C "$W/prm-pitch" show HEAD:supabase/migrations/20261127000025_pitch_desk.sql > "$m25"; fi
if [ -n "${M30:-}" ]; then cp "$M30" "$m30"; else git -C "$W/prm-subdesk" show HEAD:supabase/migrations/20261127000030_submission_desk.sql > "$m30"; fi
F=(supabase/migrations/20261127000026_subject_anchor.sql supabase/migrations/20261127000027_retention.sql
   supabase/migrations/20261127000028_firm_core.sql supabase/migrations/20261127000029_app_core.sql)
SQL="begin;"
add() { SQL+=$'\n'"$(cat "$1")"; }
if [ "$ORDER" = before ]; then add "$m25"; add "$m30"; for f in "${F[@]}"; do add "$f"; done
else
  for f in "${F[@]}"; do add "$f"; done; add "$m25"; add "$m30"
  # FK state as the branch files leave it, before the documented reconciliation calls.
  SQL+=$'\n'"create temp table _pre on commit drop as select c.conrelid::regclass::text tbl, c.confdeltype::text del from pg_constraint c join pg_attribute a on a.attrelid=c.conrelid and a.attnum=any(c.conkey) where c.contype='f' and c.confrelid='public.scans'::regclass and a.attname='scan_id' and c.conrelid::regclass::text in ('outreach','submissions');"
  SQL+=$'\n'"select app.fix_scan_fks(); select app.refresh_outbound_items();"
fi
# checks.sql without its final select, then branch checks, then one result set.
SQL+=$'\n'"$(sed '$d' tools/foundation/checks.sql)"
SQL+=$'\n'"$(cat <<'EOF'
insert into _chk(name, ok, detail) select 'one mandates table', count(*) = 1, string_agg(table_schema, ',') from information_schema.tables where table_name = 'mandates';
insert into _chk(name, ok, detail) select 'one voice_lines table', count(*) = 1, string_agg(table_schema, ',') from information_schema.tables where table_name = 'voice_lines';
insert into _chk(name, ok, detail) select 'mandates guard trigger', count(*) = 1, null from pg_trigger where tgname = 'mandates_guard' and not tgisinternal;
insert into _chk(name, ok, detail) select 'mandates one active per subject', count(*) = 1, null from pg_indexes where indexname = 'mandates_one_active_per_subject';
insert into _chk(name, ok, detail) select 'mandates scopes check', count(*) = 1, null from pg_constraint where conname = 'mandates_scopes_check';
insert into _chk(name, ok, detail) select 'voice_lines owner policy', count(*) = 1, null from pg_policies where tablename = 'voice_lines' and policyname = 'voice_lines_subject_owner_read';
insert into _chk(name, ok, detail) select 'scan FKs on outreach/submissions set null', bool_and(c.confdeltype = 'n') and count(*) = 2, string_agg(c.conrelid::regclass::text || ':' || c.confdeltype::text, ',')
  from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
 where c.contype = 'f' and c.confrelid = 'public.scans'::regclass and a.attname = 'scan_id' and c.conrelid::regclass::text in ('outreach','submissions');
insert into _chk(name, ok, detail) select 'submissions.scan_id nullable', is_nullable = 'YES', null from information_schema.columns where table_schema = 'public' and table_name = 'submissions' and column_name = 'scan_id';
insert into _chk(name, ok, detail) select 'outbound_items covers submissions', pg_get_viewdef('public.outbound_items'::regclass) ilike '%submissions%', null;
insert into _chk(name, ok, detail) select 'outreach pitch columns present', count(*) = 3, null from information_schema.columns where table_schema = 'public' and table_name = 'outreach' and column_name in ('place_type','draft','claims');
EOF
)"
if [ "$ORDER" = after ]; then SQL+=$'\n'"insert into _chk(name, ok, detail) select 'info: FKs as branch files leave them (c=cascade)', true, string_agg(tbl || ':' || del, ',') from _pre;"; fi
SQL+=$'\n'"select n, name, ok, detail from _chk order by n;"
SQL+=$'\n'"rollback;"
printf '%s' "$SQL" | jq -Rs '{query:.}' > /tmp/foundation-dryrun-branches.json
curl -s -X POST "https://api.supabase.com/v1/projects/okrcbidkmpkgjamhrbyd/database/query" \
  -H "Content-Type: application/json" --data-binary @/tmp/foundation-dryrun-branches.json
echo
rm -f "$m25" "$m30"

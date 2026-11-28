#!/bin/bash
# Dry-run migrations 26-29 + checks.sql against production in ONE transaction that always rolls back.
# usage (Hark sandbox, credentials supabase): tools/foundation/dryrun.sh [checks]
# Without "checks" it only applies and lists the new objects; with it, it also runs tools/foundation/checks.sql.
set -euo pipefail
cd "$(dirname "$0")/../.."
SQL="begin;"
for f in supabase/migrations/20261127000026_subject_anchor.sql supabase/migrations/20261127000027_retention.sql \
         supabase/migrations/20261127000028_firm_core.sql supabase/migrations/20261127000029_app_core.sql; do
  SQL+=$'\n'"$(cat "$f")"
done
if [ "${1:-}" = "checks" ]; then SQL+=$'\n'"$(cat tools/foundation/checks.sql)"; else
  SQL+=$'\n'"select count(*) as new_tables from information_schema.tables where table_schema='public' and table_name in ('mandates','voice_lines','approvals','matches','brief_changes','connections','plan_limits','usage_counters','subject_events','channel_routes');"
fi
# The management API returns the last statement's rows; keep the result query last by rolling back in a final DO-less step.
SQL+=$'\n'"rollback;"
printf '%s' "$SQL" | jq -Rs '{query:.}' > /tmp/foundation-dryrun.json
curl -s -X POST "https://api.supabase.com/v1/projects/okrcbidkmpkgjamhrbyd/database/query" \
  -H "Content-Type: application/json" --data-binary @/tmp/foundation-dryrun.json
echo

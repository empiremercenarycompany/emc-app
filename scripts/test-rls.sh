#!/usr/bin/env bash
# Rebuild a local test database and run the RLS suite.
# Refuses a hosted Supabase URL. Do not point this at a project you care about.
set -euo pipefail

cd "$(dirname "$0")/.."

if [[ "${DATABASE_URL:-}" == *supabase.co* || "${DATABASE_URL:-}" == *supabase.com* ]]; then
  echo "Refusing to run RLS tests against a hosted Supabase database." >&2
  exit 1
fi

run_sql() {
  if [[ -n "${DATABASE_URL:-}" ]]; then
    psql "$DATABASE_URL" -v ON_ERROR_STOP=1 "$@"
  else
    sudo -u postgres psql -d emc_test -v ON_ERROR_STOP=1 "$@"
  fi
}

if [[ -z "${DATABASE_URL:-}" ]]; then
  sudo -u postgres psql -d postgres -v ON_ERROR_STOP=1 -c "SELECT 1 FROM pg_database WHERE datname = 'emc_test'" | grep -q 1 \
    || sudo -u postgres createdb emc_test
fi

echo "Resetting test schemas"
run_sql -c "DROP SCHEMA IF EXISTS public CASCADE; DROP SCHEMA IF EXISTS auth CASCADE; DROP SCHEMA IF EXISTS test CASCADE; CREATE SCHEMA public; GRANT ALL ON SCHEMA public TO postgres;"

echo "Auth stub"
run_sql -f supabase/tests/00_auth_stub.sql

for file in supabase/migrations/*.sql; do
  echo "Applying $file"
  run_sql -f "$file"
done

echo "RLS tests"
run_sql -f supabase/tests/rls.test.sql
run_sql -f supabase/tests/backgrounds.test.sql
run_sql -f supabase/tests/proficiency_grants.test.sql
run_sql -f supabase/tests/intake.test.sql
run_sql -f supabase/tests/saturday_tables.test.sql
run_sql -f supabase/tests/evening_slot.test.sql
run_sql -f supabase/tests/saturday_choice.test.sql
run_sql -f supabase/tests/site_seat_holds.test.sql
run_sql -f supabase/tests/signup_lookup_secret.test.sql
run_sql -f supabase/tests/signup_notice.test.sql
run_sql -f supabase/tests/staff_edit.test.sql
run_sql -f supabase/tests/clearance.test.sql
run_sql -f supabase/tests/level_four.test.sql
run_sql -f supabase/tests/goal_owner.test.sql
run_sql -f supabase/tests/grew_up.test.sql
run_sql -f supabase/tests/checkin_week.test.sql
run_sql -f supabase/tests/dm_dashboard.test.sql
run_sql -f supabase/tests/sirath_leak.test.sql
run_sql -f supabase/tests/character_claims.test.sql
run_sql -f supabase/tests/growth_bundle.test.sql
run_sql -f supabase/tests/growth_raise.test.sql
run_sql -f supabase/tests/inventory_downtime.test.sql
run_sql -f supabase/tests/downtime_earn.test.sql
run_sql -f supabase/tests/auto_mission_progress.test.sql
run_sql -f supabase/tests/archivist_loot.test.sql
run_sql -f supabase/tests/dm_live_dashboard.test.sql
run_sql -f supabase/tests/dm_soundboard.test.sql
run_sql -f supabase/tests/dm_shared_prep.test.sql
run_sql -f supabase/tests/dm_sound_preload.test.sql
run_sql -f supabase/tests/dm_squad_aliases.test.sql
echo "RLS tests passed"

echo "Test account seed"
run_sql -f supabase/seed/test_accounts.sql
run_sql -f supabase/seed/test_accounts.sql
run_sql -f supabase/tests/test_accounts.test.sql
run_sql -f supabase/seed/delete_test_accounts.sql
run_sql -f supabase/tests/test_accounts_deleted.test.sql
echo "Test account seed passed"

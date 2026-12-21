#!/usr/bin/env bash
# Apply supabase/migrations and deploy the Edge Functions to BOTH Supabase
# projects, staging first so a bad migration stops before production:
#
#   purrhaps-staging  sunqrwhsspopwxajppuk  staging.purrhaps.io (Stripe sandbox)
#   purrhaps          qvskhrntyactrowgazqv  purrhaps.io        (Stripe live)
#
# Usage: pnpm supabase:push [--dry-run] [--yes]
# Needs `npx supabase login`.
set -euo pipefail
cd "$(dirname "$0")/.."

STAGING=sunqrwhsspopwxajppuk
PRODUCTION=qvskhrntyactrowgazqv
dry=false
for arg in "$@"; do [ "$arg" = "--dry-run" ] && dry=true; done

for ref in "$STAGING" "$PRODUCTION"; do
  echo "== $ref: migrations"
  npx supabase db push --remote="$ref" "$@"
  if [ "$dry" = false ]; then
    echo "== $ref: Edge Functions"
    npx supabase functions deploy --project-ref "$ref" --use-api "$@"
  fi
done

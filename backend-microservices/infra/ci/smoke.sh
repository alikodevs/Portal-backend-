#!/usr/bin/env bash
set -euo pipefail
: "${BACKEND_IMAGE:?Build and tag the release image first}"
cd "$(dirname "$0")/../.."
umask 077
tmp=$(mktemp -d)
project="backend-ci-$(openssl rand -hex 8)"
compose=(docker compose -p "$project" --project-directory "$tmp" --env-file "$tmp/.env"
  -f docker-compose.prod.yml -f docker-compose.release.yml -f infra/ci/compose.yml)
cleanup() {
  "${compose[@]}" down -v --remove-orphans || true
  rm -rf -- "$tmp"
}
trap cleanup EXIT
mkdir "$tmp/.secrets"
openssl rand -hex 32 > "$tmp/.secrets/staff-mfa.key"
openssl rand -hex 32 > "$tmp/.secrets/stripe.key"
export STRIPE_TEST_DB_PASSWORD
STRIPE_TEST_DB_PASSWORD=$(openssl rand -hex 24)
{
  echo NODE_ENV=production
  echo STRIPE_MODE=TEST
  echo ENABLE_DEMO_SEED=false
  echo "POSTGRES_PASSWORD=$STRIPE_TEST_DB_PASSWORD"
  for name in JWT_SECRET JWT_PLATFORM_SECRET INTERNAL_SERVICE_KEY CONTROL_PLANE_WEBHOOK_SECRET PORTAL_RUNTIME_PASSWORD STRIPE_RUNTIME_PASSWORD; do
    echo "$name=$(openssl rand -hex 32)"
  done
} > "$tmp/.env"
"${compose[@]}" config -q
if ! "${compose[@]}" up --no-build -d --wait --wait-timeout 240; then
  "${compose[@]}" ps -a
  "${compose[@]}" logs --no-color --tail=40
  exit 1
fi
curl -fsS --max-time 10 "http://$("${compose[@]}" port api-gateway 3000)/health"

# Replaying the migration must preserve the same schema. Check RLS and settlement in a transaction.
"${compose[@]}" run --no-deps --rm -T migrate
{
  echo 'BEGIN; SET LOCAL search_path TO app;'
  cat infra/test/tenant-isolation.sql
  echo 'ROLLBACK;'
} | "${compose[@]}" exec -T postgres psql -X -v ON_ERROR_STOP=1 -U postgres -d serawitlaw_shared
address=$("${compose[@]}" port postgres 5432)
export STRIPE_TEST_DB_PORT="${address##*:}"
npm run test:stripe:local

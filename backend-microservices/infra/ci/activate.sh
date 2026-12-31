#!/usr/bin/env bash
# Run on the VPS. Preserve the project name and volume identities across releases.
set -euo pipefail
umask 077
cd /opt/serawitlaw/backend-microservices
sha=${1:?Expected a full backend release commit}
[[ "$sha" =~ ^[0-9a-f]{40}$ && -s .env ]]
exec 9>.deploy.lock
flock -n 9 || { echo "Another release is in progress" >&2; exit 1; }
export BACKEND_IMAGE="serawitlaw-backend:$sha"
docker image inspect "$BACKEND_IMAGE" >/dev/null
compose=(docker compose -p backend-microservices --project-directory "$PWD" --env-file "$PWD/.env"
  -f "releases/$sha/docker-compose.prod.yml" -f "releases/$sha/docker-compose.release.yml")
"${compose[@]}" config -q
"${compose[@]}" up --no-build -d --wait --wait-timeout 240
if [[ -f current && $(<current) != "$sha" ]]; then
  cp current previous
fi
printf '%s\n' "$sha" > current.next
mv current.next current
echo "Healthy backend release $sha"

#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
: "${VPS_HOST:?}" "${VPS_USER:?}" "${VPS_SSH_KEY:?}" "${VPS_KNOWN_HOSTS:?}"
port=${VPS_PORT:-22}
[[ "$GITHUB_REF" == refs/heads/main && "$GITHUB_SHA" =~ ^[0-9a-f]{40}$ ]]
[[ "$VPS_HOST" =~ ^[a-zA-Z0-9][a-zA-Z0-9.-]*$ && "$VPS_USER" =~ ^[a-z_][a-z0-9_-]*$ ]]
[[ "$port" =~ ^[0-9]{1,5}$ && -s backend.tar.gz ]]
keys=$(mktemp -d)
trap 'rm -rf -- "$keys"' EXIT
printf '%s\n' "$VPS_SSH_KEY" | tr -d '\r' > "$keys/id"
printf '%s\n' "$VPS_KNOWN_HOSTS" | tr -d '\r' > "$keys/known_hosts"
unset VPS_SSH_KEY VPS_KNOWN_HOSTS
remote=(ssh -T -F /dev/null -i "$keys/id" -p "$port" -o BatchMode=yes -o IdentitiesOnly=yes
  -o StrictHostKeyChecking=yes -o UserKnownHostsFile="$keys/known_hosts" -o ConnectTimeout=20
  "$VPS_USER@$VPS_HOST")
root=/opt/serawitlaw/backend-microservices
release="$root/releases/$GITHUB_SHA"
"${remote[@]}" "set -eu; umask 077; cd $root; test -s .env; docker compose version; mkdir -p $release"
tar -cf - docker-compose.prod.yml docker-compose.release.yml infra/ci/activate.sh |
  "${remote[@]}" "umask 077; tar -xf - -C $release"
"${remote[@]}" 'docker image load' < backend.tar.gz
"${remote[@]}" "bash $release/infra/ci/activate.sh $GITHUB_SHA"

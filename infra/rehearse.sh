#!/usr/bin/env bash
# Run from the repository root. Use two locally built, schema-compatible image tags.
set -euo pipefail
candidate=${1:?candidate tag}
previous=${2:?previous tag}
for target in services web; do
  new=$(docker image inspect -f '{{.Id}}' "rowhop-$target:$candidate")
  old=$(docker image inspect -f '{{.Id}}' "rowhop-$target:$previous")
  [[ "$new" != "$old" ]] || { echo "$target images must differ"; exit 1; }
done
project="rh-drill-$(openssl rand -hex 8)"
compose() {
  if [[ -n "${COMPOSE_BIN:-}" ]]; then "$COMPOSE_BIN" -p "$project" -f compose.yaml -f infra/rehearsal.yaml "$@"
  else docker compose -p "$project" -f compose.yaml -f infra/rehearsal.yaml "$@"; fi
}
export ORIGIN=http://127.0.0.1:4910 MAIL_URL=http://127.0.0.1:4911 ROWHOP_ENV=sandbox
export GOOGLE_CLIENT_ID='' GOOGLE_CLIENT_SECRET='' APPLE_CLIENT_ID='' APPLE_CLIENT_SECRET=''
for key in DB_PASSWORD AUTH_SECRET STAFF_SECRET INVITE_TOKEN; do
  export "$key=$(openssl rand -hex 32)"
done
export RELEASE="$candidate" DRILL_DB=rowhop
export DATABASE_URL="postgres://postgres:$DB_PASSWORD@127.0.0.1:4912/$DRILL_DB"
trap 'compose down --volumes' EXIT
db() { compose exec -T db "$@"; }
smoke() {
  curl -fsS --retry 15 --retry-all-errors --retry-delay 1 --max-time 5 "$ORIGIN/api/v1/ready" >/dev/null
  node --import tsx tests/staging.ts
}
deploy() {
  export RELEASE="$1"
  compose up -d --no-deps --wait --wait-timeout 100 api worker web
  for service in api worker web; do
    target=services
    if [[ "$service" == web ]]; then target=web; fi
    [[ $(docker inspect -f '{{.Image}}' "$(compose ps -q "$service")") == $(docker image inspect -f '{{.Id}}' "rowhop-$target:$RELEASE") ]]
  done
  smoke
  echo "Verified running images $RELEASE"
}
compose up -d --wait --wait-timeout 150
smoke
node --import tsx tests/checkout-flow.ts --reverse --retain-drill
compose stop api worker
db pg_dump -U postgres -Fc -f /tmp/booking.dump rowhop
started=$SECONDS
db createdb -U postgres restored
db pg_restore -U postgres --exit-on-error --single-transaction -d restored /tmp/booking.dump
echo "Database restored in $((SECONDS-started))s"
fingerprint() {
  db psql -XAtq -v ON_ERROR_STOP=1 -U postgres -d "$1" < infra/verify-restore.sql
}
original=$(fingerprint rowhop)
[[ -n "$original" && "$original" == "$(fingerprint restored)" ]]
export DRILL_DB=restored DATABASE_URL="postgres://postgres:$DB_PASSWORD@127.0.0.1:4912/restored"
deploy "$candidate"
echo "Recovery including smoke checks took $((SECONDS-started))s"
started=$SECONDS
deploy "$previous"
echo "Rollback including smoke checks took $((SECONDS-started))s"
deploy "$candidate"
[[ "$original" == "$(fingerprint restored)" ]]
node --import tsx tests/admission.ts
echo "Recovery, rollback and post-recovery gate checks passed"

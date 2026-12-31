# Source from the repository root for local Node processes.
set -a
. ./.env
set +a
export DATABASE_URL="postgres://postgres:$DB_PASSWORD@127.0.0.1:4812/rowhop"
export ROWHOP_ENV=sandbox MAIL_URL=http://127.0.0.1:4811

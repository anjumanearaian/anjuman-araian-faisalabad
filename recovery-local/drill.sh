#!/bin/sh
# GOV-05/11. Only synthetic cluster inside the dedicated ephemeral database container.
set -eu
unset PGHOST PGPORT PGDATABASE PGSERVICE PGUSER
work=$(mktemp -d)
db=drill_check_$$
createdb -U drill -T template0 "$db"
trap 'dropdb -U drill "$db"; rm -rf "$work"' EXIT
pg_dump -U drill -Fc --schema=public -f "$work/schema.dump" drill
# GOV-05/11. Only the fresh drill database above. RESTRICT refuses nonempty schemas.
# PostgreSQL 17 can include CREATE SCHEMA public in a schema-filtered archive.
pg_restore --list "$work/schema.dump" > "$work/toc"
if grep -Eq ' SCHEMA - public( |$)' "$work/toc"; then
  psql -X -U drill -v ON_ERROR_STOP=1 -d "$db" -c 'DROP SCHEMA public RESTRICT'
fi
pg_restore -U drill --exit-on-error --single-transaction --no-owner --no-privileges -d "$db" "$work/schema.dump"
psql -X -U drill -v ON_ERROR_STOP=1 -d "$db" -c 'SELECT count(*) FROM "Member"; SELECT count(*) FROM "StoredFile";'
psql -X -U drill -v ON_ERROR_STOP=1 -d "$db" -c "CREATE TABLE drill_marker(id int primary key); INSERT INTO drill_marker VALUES (77);"
pg_dump -U drill -Fc -t drill_marker -f "$work/row.dump" "$db"
psql -X -U drill -v ON_ERROR_STOP=1 -d "$db" -c 'DROP TABLE drill_marker'
pg_restore -U drill --exit-on-error -d "$db" "$work/row.dump"
test "$(psql -XAt -U drill -d "$db" -c 'SELECT id FROM drill_marker')" = 77
echo 'Synthetic PostgreSQL round trip passed'

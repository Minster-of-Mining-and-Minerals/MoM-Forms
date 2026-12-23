#!/usr/bin/env bash
# Back up the database and the uploaded files to ./backups; copies older than 14 days are removed.
# deploy.sh runs it before each update; on the server cron also runs it every night.
# The backups hold personal data (IDs, CVs): keep them private, and keep a copy on another machine.
set -euo pipefail
cd "$(dirname "$0")"
umask 077
mkdir -p backups
stamp=$(date +%F-%H%M%S)
db=backups/db-$stamp.dump
files=backups/files-$stamp.tgz
trap 'rm -f "$db.part" "$files.part"' EXIT

docker compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$db.part"
docker compose exec -T postgres pg_restore -l < "$db.part" > /dev/null # it can be read back
mv "$db.part" "$db"
docker compose run --rm -T --no-deps --entrypoint tar backend czf - -C /app storage uploads > "$files.part"
gzip -t "$files.part"
mv "$files.part" "$files"

find backups -maxdepth 1 -type f \( -name 'db-*.dump' -o -name 'files-*.tgz' \) -mtime +14 -delete
echo "Backup saved: $db ($(du -h "$db" | cut -f1)), $files ($(du -h "$files" | cut -f1))"

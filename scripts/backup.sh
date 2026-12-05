#!/usr/bin/env bash
# Nightly database backup. Keeps the last 14 days in ./backups.
# Cron (as the deploy user): 30 2 * * * cd ~/flowreach-ai && bash scripts/backup.sh >> backups/backup.log 2>&1
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p backups
file="backups/flowreach-$(date +%Y%m%d-%H%M).sql.gz"
docker compose -f docker-compose.prod.yml --env-file .env.production exec -T postgres \
  pg_dump -U flowreach -d flowreach | gzip > "$file"
find backups -name 'flowreach-*.sql.gz' -mtime +14 -delete
echo "$(date -Is) backup written: $file"

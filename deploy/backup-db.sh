#!/usr/bin/env bash
# Free local backup script for MySQL + KYC uploads (keeps 14 days of compressed backups on EBS).
# Add to crontab (`crontab -e`) for automatic 2:30 AM daily backups:
#   30 2 * * * /home/ubuntu/pg-crm/deploy/backup-db.sh >> /home/ubuntu/pg-crm/backups/backup.log 2>&1
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${ROOT_DIR}/.env.prod"
BACKUP_DIR="${ROOT_DIR}/backups"
STAMP="$(date +%Y%m%d-%H%M%S)"

if [ ! -f "$ENV_FILE" ]; then
  echo "Missing ${ENV_FILE}" >&2
  exit 1
fi

set -a
# shellcheck source=/dev/null
source "$ENV_FILE"
set +a

mkdir -p "$BACKUP_DIR"

echo "[${STAMP}] Dumping MySQL database (${MYSQL_DATABASE:-pg_crm})..."
docker exec pg-crm-mysql sh -c 'exec mysqldump -u root -p"$MYSQL_ROOT_PASSWORD" --single-transaction --routines --triggers "$MYSQL_DATABASE"' \
  | gzip > "${BACKUP_DIR}/db-${STAMP}.sql.gz"

echo "[${STAMP}] Archiving uploaded KYC documents..."
docker run --rm \
  -v pg-crm_pg_crm_uploads:/data:ro \
  -v "${BACKUP_DIR}:/backup" \
  alpine:3.20 tar -czf "/backup/uploads-${STAMP}.tar.gz" -C /data .

echo "[${STAMP}] Pruning backups older than 14 days..."
find "$BACKUP_DIR" -type f \( -name "db-*.sql.gz" -o -name "uploads-*.tar.gz" \) -mtime +14 -delete

echo "[${STAMP}] Backup complete."

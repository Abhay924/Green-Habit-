#!/usr/bin/env bash
set -euo pipefail

if [ $# -lt 1 ]; then
  echo "Usage: $0 <path-to-backup.sql.gz>"
  exit 1
fi

BACKUP_FILE="$1"
if [ -f "${BACKUP_FILE}.sha256" ]; then
  sha256sum -c "${BACKUP_FILE}.sha256"
fi

echo "[Restore] Restoring ${BACKUP_FILE} into greenhabit_postgres..."
gunzip -c "${BACKUP_FILE}" | docker exec -i greenhabit_postgres psql -U "${POSTGRES_USER:-greenhabit}" -d "${POSTGRES_DB:-green_habit}"
echo "[Restore] Completed successfully."

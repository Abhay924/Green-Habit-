#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups}"
TIMESTAMP=$(date -u +"%Y%m%dT%H%M%SZ")
FILE="${BACKUP_DIR}/green_habit_${TIMESTAMP}.sql.gz"

mkdir -p "${BACKUP_DIR}"
echo "[Backup] Starting PostgreSQL + PostGIS dump to ${FILE}..."
docker exec greenhabit_postgres pg_dump -U "${POSTGRES_USER:-greenhabit}" -d "${POSTGRES_DB:-green_habit}" | gzip > "${FILE}"
sha256sum "${FILE}" > "${FILE}.sha256"
echo "[Backup] Completed successfully: ${FILE}"

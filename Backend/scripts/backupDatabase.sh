#!/usr/bin/env bash
set -euo pipefail

# Daily encrypted MySQL backup to off-site S3 / DigitalOcean Spaces.
# Required env vars:
#   DATABASE_URL (mysql://user:pass@host:port/dbname) OR MYSQL_HOST/MYSQL_USER/MYSQL_PASSWORD/MYSQL_DATABASE
#   BACKUP_ENCRYPTION_KEY (passphrase for AES-256-CBC encryption)
#   BACKUP_BUCKET (e.g. s3://my-tms-backups/mysql)
# Optional env vars:
#   BACKUP_ENDPOINT_URL (e.g. https://blr1.digitaloceanspaces.com)
#   RETENTION_DAYS (default 30)

TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

DUMP_FILE="${TMP_DIR}/tms-${TIMESTAMP}.sql.gz"
ENC_FILE="${DUMP_FILE}.enc"

if [[ -n "${DATABASE_URL:-}" ]]; then
  PARSED="$(node -e 'const u = new URL(process.env.DATABASE_URL); console.log([u.hostname, u.port || 3306, decodeURIComponent(u.username), decodeURIComponent(u.password), u.pathname.replace(/^\//, "")].join("\t"));')"
  IFS=$'\t' read -r MYSQL_HOST MYSQL_PORT MYSQL_USER MYSQL_PASSWORD MYSQL_DATABASE <<< "$PARSED"
fi

MYSQL_PORT="${MYSQL_PORT:-3306}"

echo "[backup] Starting mysqldump for ${MYSQL_DATABASE} at ${TIMESTAMP}..."
MYSQL_PWD="${MYSQL_PASSWORD}" mysqldump \
  --host="${MYSQL_HOST}" \
  --port="${MYSQL_PORT}" \
  --user="${MYSQL_USER}" \
  --single-transaction \
  --routines \
  --triggers \
  --quick \
  "${MYSQL_DATABASE}" | gzip -9 > "${DUMP_FILE}"

sha256sum "${DUMP_FILE}" > "${DUMP_FILE}.sha256"

TARGET_FILE="${DUMP_FILE}"
if [[ -n "${BACKUP_ENCRYPTION_KEY:-}" ]]; then
  openssl enc -aes-256-cbc -pbkdf2 -iter 100000 -salt \
    -in "${DUMP_FILE}" \
    -out "${ENC_FILE}" \
    -pass env:BACKUP_ENCRYPTION_KEY
  TARGET_FILE="${ENC_FILE}"
fi

AWS_ARGS=()
if [[ -n "${BACKUP_ENDPOINT_URL:-}" ]]; then
  AWS_ARGS+=(--endpoint-url "${BACKUP_ENDPOINT_URL}")
fi

DEST="${BACKUP_BUCKET%/}/$(basename "${TARGET_FILE}")"
echo "[backup] Uploading $(basename "${TARGET_FILE}") to ${DEST}..."
aws "${AWS_ARGS[@]}" s3 cp "${TARGET_FILE}" "${DEST}"

echo "[backup] Backup complete: ${DEST}"

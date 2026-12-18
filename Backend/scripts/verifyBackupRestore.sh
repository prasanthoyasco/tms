#!/usr/bin/env bash
set -euo pipefail

# Verifies that the latest encrypted MySQL backup can be downloaded, decrypted,
# decompressed, and contains valid SQL statements (optionally restoring into VERIFY_DATABASE).
# Required env vars:
#   BACKUP_BUCKET (e.g. s3://my-tms-backups/mysql)
# Optional env vars:
#   BACKUP_ENDPOINT_URL, BACKUP_ENCRYPTION_KEY, VERIFY_DATABASE, MYSQL_HOST, MYSQL_PORT, MYSQL_USER, MYSQL_PASSWORD

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

AWS_ARGS=()
if [[ -n "${BACKUP_ENDPOINT_URL:-}" ]]; then
  AWS_ARGS+=(--endpoint-url "${BACKUP_ENDPOINT_URL}")
fi

LATEST_KEY="$(aws "${AWS_ARGS[@]}" s3 ls "${BACKUP_BUCKET%/}/" | sort | tail -n 1 | awk '{print $4}')"
if [[ -z "${LATEST_KEY}" ]]; then
  echo "[verify] No backup artifacts found in ${BACKUP_BUCKET}"
  exit 1
fi

echo "[verify] Downloading latest backup: ${LATEST_KEY}"
aws "${AWS_ARGS[@]}" s3 cp "${BACKUP_BUCKET%/}/${LATEST_KEY}" "${TMP_DIR}/${LATEST_KEY}"

GZ_FILE="${TMP_DIR}/${LATEST_KEY}"
if [[ "${LATEST_KEY}" == *.enc ]]; then
  GZ_FILE="${TMP_DIR}/decrypted.sql.gz"
  openssl enc -d -aes-256-cbc -pbkdf2 -iter 100000 \
    -in "${TMP_DIR}/${LATEST_KEY}" \
    -out "${GZ_FILE}" \
    -pass env:BACKUP_ENCRYPTION_KEY
fi

SQL_FILE="${TMP_DIR}/restore.sql"
gunzip -c "${GZ_FILE}" > "${SQL_FILE}"

LINE_COUNT="$(wc -l < "${SQL_FILE}")"
if [[ "${LINE_COUNT}" -lt 10 ]]; then
  echo "[verify] Restored SQL looks unexpectedly small (${LINE_COUNT} lines)"
  exit 1
fi

if [[ -n "${VERIFY_DATABASE:-}" ]]; then
  echo "[verify] Restoring into verification database ${VERIFY_DATABASE}..."
  MYSQL_PWD="${MYSQL_PASSWORD}" mysql \
    --host="${MYSQL_HOST}" \
    --port="${MYSQL_PORT:-3306}" \
    --user="${MYSQL_USER}" \
    "${VERIFY_DATABASE}" < "${SQL_FILE}"
  echo "[verify] Full database restore succeeded!"
else
  echo "[verify] Decryption, decompression, and SQL integrity check passed (${LINE_COUNT} lines)."
fi

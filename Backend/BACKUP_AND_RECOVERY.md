# Backup, Recovery & Horizontal Scale Runbook

## Automated Daily MySQL Backups
- Workflow: `.github/workflows/db-backup.yml` runs daily at `02:00 UTC` (and can be triggered manually via `workflow_dispatch`).
- Script: `Backend/scripts/backupDatabase.sh` performs a consistent `mysqldump --single-transaction --routines --triggers`, compresses with `gzip -9`, encrypts with AES-256-CBC (`PBKDF2`, 100k iterations) using `BACKUP_ENCRYPTION_KEY`, and uploads to DigitalOcean Spaces / S3 (`BACKUP_BUCKET`).

## Restore Verification Procedure
1. Automated integrity check runs right after each backup via `Backend/scripts/verifyBackupRestore.sh`.
2. To run a full restore drill into a staging/temporary MySQL database:
   ```bash
   export BACKUP_BUCKET="s3://your-backup-bucket/mysql"
   export BACKUP_ENDPOINT_URL="https://blr1.digitaloceanspaces.com"
   export BACKUP_ENCRYPTION_KEY="..."
   export MYSQL_HOST="..." MYSQL_USER="..." MYSQL_PASSWORD="..."
   export VERIFY_DATABASE="tms_restore_drill"
   bash Backend/scripts/verifyBackupRestore.sh
   ```
3. Verify row counts on `endusers`, `project`, `task`, `tasktimings`, and `activity_logs` after restore.

## Multi-Replica Horizontal Scale & Monitoring
- **Redis (`REDIS_URL`):** Enables shared `rate-limit-redis` counters across replicas, Redis pub/sub bridging for SSE (`/api/v1/tms/events`), and distributed locking for `notificationOutboxService`.
- **Sentry (`SENTRY_DSN` / `VITE_SENTRY_DSN`):** Captures backend 5xx errors and frontend React `ErrorBoundary` crashes.
- **Prometheus (`/metrics`):** Exposes Node default metrics, `tms_http_requests_total`, `tms_http_request_duration_seconds`, and `tms_sse_active_connections`. Set `METRICS_TOKEN` to require `Authorization: Bearer <token>` on `/metrics`.

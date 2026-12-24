# RecruitmentAlert Backup System

Status: code built 2026-12-24, not live until private bucket env is set and
the first encrypted backup is uploaded and externally verified.

## Two backup kinds

1. **Redacted export** (`json_redacted_v1`): content tables only. Users,
   subscribers, auth, settings and push tables are excluded; secret-like
   columns are redacted and the export aborts if secret material is
   detected. Safe to download from admin. Snapshot records store metadata
   and SHA-256 only, never the payload.
2. **Full encrypted backup** (`json_full_encrypted_v1`): every table
   including people/settings/auth, AES-256-GCM encrypted before upload to
   a separate private R2 bucket. Disposable tables excluded by name:
   `auth_sessions`, `rate_limits`, `preview_tokens`, `sqlite_sequence`.
   `media_assets.data_base64` is excluded; image bytes live in the public
   media R2 bucket and the backup carries the manifest rows
   (`object_key`, `public_url`, `sha256`, `byte_size`). Plainly: if both
   Turso and the media bucket are lost, images are not in this backup.
   Copying media objects to the private bucket is a later step.

Both exports read inside one read transaction when the client supports it,
so a parallel multi-table export is one consistent point in time.

## Owner setup (one time)

1. Create a **private** R2 bucket, e.g. `recruitmentalert-backups-private`.
   No public access, no custom domain. It must differ from the media
   bucket; the code refuses to run if they match.
2. Create a bucket-scoped Object Read & Write token for that bucket only.
   Ideal separation: backup writer token used by the server, separate
   restore reader token kept offline, neither used for anything else.
   Enable bucket versioning/object lock if available so old backups
   cannot be deleted by a compromised writer.
3. Generate the encryption key: 32 random bytes, base64. Store one copy
   in Vercel Production env as `BACKUP_ENCRYPTION_KEY` (sensitive) and one
   offline copy with the owner. Losing the key makes every full backup
   unreadable. Never put the key in the repo, database, bucket, or chat.
4. Set env: `BACKUP_R2_BUCKET`, `BACKUP_R2_ACCESS_KEY_ID`,
   `BACKUP_R2_SECRET_ACCESS_KEY`, `BACKUP_ENCRYPTION_KEY`, optional
   `BACKUP_ENCRYPTION_KEY_ID` (default `v1`; bump on rotation, the id is
   recorded in every envelope). `R2_ACCOUNT_ID` is shared.
5. Admin > Analytics > Backups & Recovery shows configuration status.
   Run "Run Full Encrypted Backup" once manually, then verify externally
   (below) before trusting the daily schedule.

## Schedule

- `daily-full-encrypted-backup` background job runs every 24h and uploads
  to `backups/YYYY-MM/recruitmentalert-full-<timestamp>-<sha8>.json.enc`.
  Until env is set it reports `skipped_not_configured`.
- `daily-backup-snapshot` keeps recording redacted snapshot metadata.
- Retention proposal (owner decision, not yet enforced by code): keep
  daily backups 14 days, weekly 8 weeks, monthly 12 months, then delete.
  Old backups contain personal data, so retention is also a deletion
  rule. Enforce with an R2 lifecycle rule once the owner approves numbers.

## Restore order

Never restore into production first. Always isolated database first.

1. Download the `.json.enc` object with the restore reader credentials.
2. Verify externally:
   `BACKUP_ENCRYPTION_KEY=<key> npx tsx scripts/verify-backup-restore.mts <file>`
   This decrypts, checks SHA-256, restores schema then rows into an
   isolated `:memory:` database, checks row counts and `quick_check`.
   Redacted exports verify the same way without a key.
3. For a real restore: create a fresh Turso database, apply schema from
   the backup, load reference data, users, content, subscribers and
   settings, then verify media manifest objects exist in R2 before
   pointing the site at the new database. Sessions/rate limits/preview
   tokens start empty by design; everyone signs in again.
4. Weekly: download the newest backup and run the external verifier.
   Alert the owner on failure. Only after this works on a real private
   backup may native libsql leave the production bundle (the in-admin
   dry-run is what traces it in today).

## Key rotation

Set a new `BACKUP_ENCRYPTION_KEY` with a new `BACKUP_ENCRYPTION_KEY_ID`.
Old backups still need the old key, so keep retired keys offline with
their ids until every backup under them passes retention.

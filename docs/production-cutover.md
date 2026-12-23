# Production cutover and recovery runbook

This runbook assumes a Linux production host, MySQL, a private environment store,
and a public HTTPS application origin. Do not copy production credentials into
the repository, shell history, support tickets, or application logs.

## 1. Production configuration gate

The Next.js server validates production configuration before it becomes ready.
Startup fails if required origins, database credentials, Daraja settings, or
secrets are missing, weak, placeholders, or inconsistent.

Configure these values in the host's secret manager:

- `DATABASE_URL`: MySQL URL for a dedicated non-root application account with a
  non-empty password. URL-encode reserved characters in credentials.
- `BETTER_AUTH_URL` and `NEXT_PUBLIC_APP_URL`: the same canonical public HTTPS
  origin, with no path, query, or fragment.
- `BETTER_AUTH_SECRET`: unique random secret, at least 32 characters.
- `MPESA_ENVIRONMENT=production`, the Safaricom-issued production consumer key,
  consumer secret, shortcode, and passkey.
- `MPESA_CALLBACK_URL`: public HTTPS
  `/api/payments/mpesa/callback` endpoint.
- `MPESA_CALLBACK_SECRET`: an independent unique random secret, at least 32
  characters. Prefer the `x-mpesa-callback-secret` header if the provider
  supports it. If the callback URL carries `callbackSecret`, redact that query
  parameter from reverse-proxy, CDN, and access logs.
- Provider credentials for Cloudinary, Resend, and Africa's Talking when those
  services are enabled by business operations.

Do not use the example `.env.example` values in production. Do not enable
production seeding or use demo users, contact data, payment details, or
credentials.

### Transactional email sender-domain verification

Before go-live, configure `RESEND_API_KEY` and `EMAIL_FROM` in the deployment
secret manager and verify the sender domain in Resend. Publish the exact SPF
and DKIM records Resend provides, configure DMARC according to the approved
domain policy, and confirm the records and sender-domain status in the DNS
provider and Resend console. Send a controlled staging email and inspect its
headers for the expected sender, reply-to, and authentication results. The
application readiness check reports only whether credentials and a valid
sender address are configured; it does not inspect DNS, authenticate with
Resend, or expose secret values. Do not put credentials or customer content in
sign-off notes.

## 2. Daily encrypted MySQL backup

Use a dedicated MySQL backup account and a mode-`0600` client option file kept
outside the application directory, for example `/etc/mysql/solar-backup.cnf`.
Keep the GPG encryption key/passphrase outside the backup host and backup
storage. The following streams SQL directly into encryption and does not create
an unencrypted dump file:

```sh
set -o pipefail
umask 077

DB_NAME=solar_db
BACKUP_DIR=/srv/encrypted-mysql-backups
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
BACKUP_FILE="$BACKUP_DIR/${DB_NAME}-${STAMP}.sql.gpg"

mkdir -p "$BACKUP_DIR"
mysqldump --defaults-extra-file=/etc/mysql/solar-backup.cnf \
  --single-transaction --routines --triggers --events --hex-blob \
  "$DB_NAME" |
  gpg --symmetric --cipher-algo AES256 --output "$BACKUP_FILE"
sha256sum "$BACKUP_FILE" > "${BACKUP_FILE}.sha256"
```

Schedule daily and alert on any non-zero exit, missing/empty output, or
checksum failure. Apply encrypted-storage lifecycle retention for five years
for financial/tax recovery copies, subject to the organization's approved
retention schedule and privacy review. Restrict access, retain key access
separately, and log backup/restore access. Backup retention does not replace
record-level retention and deletion/anonymization controls.

## 3. Non-destructive restore verification

Verify a backup at least quarterly in an isolated non-production MySQL instance.
Use a fresh, unique restore database name; never point the restore command at
the production schema. The restricted database account should not have access
to production from the restore host.

```sh
set -o pipefail
umask 077

BACKUP_FILE=/srv/encrypted-mysql-backups/solar_db-YYYYMMDDTHHMMSSZ.sql.gpg
RESTORE_DB="solar_restore_$(date -u +%Y%m%d%H%M%S)"

sha256sum --check "${BACKUP_FILE}.sha256"
case "$RESTORE_DB" in
  solar_restore_[0-9]*) ;;
  *) echo "Unsafe restore database name" >&2; exit 1 ;;
esac

mysql --defaults-extra-file=/etc/mysql/restore-test.cnf \
  -e "CREATE DATABASE \`$RESTORE_DB\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
gpg --decrypt "$BACKUP_FILE" |
  mysql --defaults-extra-file=/etc/mysql/restore-test.cnf "$RESTORE_DB"
mysql --defaults-extra-file=/etc/mysql/restore-test.cnf \
  -e "SELECT COUNT(*) AS restored_tables FROM information_schema.tables WHERE table_schema = '$RESTORE_DB'"
```

Confirm the table count is non-zero, verify `_prisma_migrations` and critical
order/refund records, and run application smoke checks against the isolated
restore. Record the test date, backup checksum, restore database name, and
result. Preserve the restored database until verification is reviewed; remove
only that specifically named temporary database through the approved database
change process.

## 4. Secret rotation

1. Schedule a maintenance window and ensure a verified backup exists.
2. Rotate `BETTER_AUTH_SECRET` in the secret manager and deploy. Expect existing
   sessions or signed tokens to require re-authentication; communicate the
   impact and verify login/session renewal.
3. Generate a new `MPESA_CALLBACK_SECRET`, update Safaricom's configured
   callback URL/header as applicable, update the secret store, then deploy.
   Verify a valid callback is accepted and a missing/wrong secret is rejected.
   Never log the callback URL query secret.
4. Rotate Daraja keys through Safaricom's production credential process, update
   the secret manager, deploy, and perform a controlled live STK payment.
5. Rotate the database password by creating/updating the dedicated DB account
   through the database change process, update `DATABASE_URL`, deploy, and
   verify health before revoking the old credential.
6. Rotate provider keys and storage encryption keys under each provider's
   documented procedure. Track owner, date, and completion without recording
   secret values.

## 5. Migration and payment cutover

Before migration, verify production backup completion and restoration. Run
commands from the application directory with production variables injected by
the secret manager:

```sh
npx prisma migrate status
npx prisma migrate deploy
npx prisma migrate status
npx prisma generate
npm run build
```

Review the pending migration list before applying it. Stop if the configured
database, migration history, or schema state is unexpected. Never use
`migrate dev` against production.

After deployment, verify:

- The canonical HTTPS site loads, login succeeds, and cookies are secure.
- An L4 Super Admin completes the role-based staging/tabletop drills at
  `/admin/readiness`, resolves every live readiness check, records evidence
  notes, and verifies the resulting `GO_LIVE_READINESS_SIGNED_OFF` audit entry.
- A controlled checkout sends an STK prompt through production Daraja.
- The provider callback is accepted only with the configured shared secret;
  amount mismatches are rejected, and retrying a callback does not repeat stock
  decrement or create another receipt/payment event.
- The order is paid with its M-Pesa receipt and internal receipt number, with a
  persisted payment callback event. Do not manually forge production callbacks.
- An authorized L3 user can create a refund request; a distinct L4 Super Admin
  can approve/reject it; self-approval is blocked. Any real payout/reversal is
  performed only through the approved external finance process.
- Configured notifications and technician media uploads work, and failures are
  visible in operational logs without exposing customer secrets or provider
  payloads.
- Resend confirms the production sender domain and SPF/DKIM/DMARC records pass
  the organization's launch policy; controlled transactional test emails are
  received with the expected sender and reply-to.

Keep the application port private behind the HTTPS reverse proxy. The proxy
must overwrite client forwarding headers, enforce upload limits, and redact
callback query credentials if that integration mode is used.

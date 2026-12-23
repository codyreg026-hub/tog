# Production deployment

For the detailed production environment gate, encrypted backup/restore
procedure, secret rotation, and payment cutover checklist, see
[`docs/production-cutover.md`](./docs/production-cutover.md).

## Before deployment

- Use a supported Node.js release for the installed Next.js version and install the locked dependencies with `npm ci`.
- Copy `.env.example` to a private production environment file or configure variables in the hosting platform. Do not commit `.env` or paste real credentials into `.env.example`.
- Set `DATABASE_URL` to a dedicated MySQL production database user with only the permissions the app needs. URL-encode special characters in credentials.
- Generate a unique `BETTER_AUTH_SECRET` with at least 32 bytes of entropy. Set `BETTER_AUTH_URL` to the canonical public HTTPS origin; set `NEXT_PUBLIC_APP_URL` to the same origin when customer notification links need an absolute URL.
- Keep `SEED_USER_PASSWORD` out of production unless it is required for a controlled non-production seed. Never use the seed script to create or reset production accounts.
- Use a public HTTPS `MPESA_CALLBACK_URL` and Safaricom production credentials before setting `MPESA_ENVIRONMENT=production`. Keep Daraja credentials server-side.
- Set a unique `MPESA_CALLBACK_SECRET` in production. Callback requests must include it in the `x-mpesa-callback-secret` header or as the `callbackSecret` query parameter on `MPESA_CALLBACK_URL`; an unset secret causes production callbacks to fail closed. For local/sandbox testing, the secret may be left unset, or requests may include the header. If the query parameter is used with a provider callback, redact it from reverse-proxy/access logs.
- Configure Cloudinary if technicians need inspection photo uploads. Configure Resend and/or Africa's Talking only if those notification channels are enabled.
- Configure `RESEND_API_KEY` and `EMAIL_FROM` in production if customers must use password recovery. With no Resend key, development prints the reset link to the server console; production does not expose the link and cannot deliver recovery email.
- Configure production `SiteSettings` (branding, support channels, service counties, M-Pesa details, and EPRA information) through the admin settings workflow.
- Verify that the production Super Admin account is active and rotate any initial or temporary password through an approved secure process. Do not reuse demo credentials.
- Before applying migrations, take a MySQL backup and verify that the backup can be restored to a non-production database. The local database's migration status is not evidence of production state.
- If staging needs demo records, test the seed there with a temporary `SEED_USER_PASSWORD` and verify the resulting accounts/catalog/surveys. Never set `ALLOW_PRODUCTION_SEED=true` for a normal deployment.
- Do not run `prisma/seed.ts` against production. The seed aborts when
  `NODE_ENV=production`; `ALLOW_PRODUCTION_SEED=true` explicitly bypasses this
  safeguard and should not be used for normal production deployments.

## Build and run

Run these commands from the application directory after production environment variables are available:

```sh
npm ci
npx prisma validate
npx prisma migrate status
npx prisma generate
npx prisma migrate deploy
npx prisma migrate status
npm run build
npm run start -- --hostname 127.0.0.1 --port 3000
```

Run the start command under a process supervisor such as systemd or PM2. Keep the Node.js port private and allow public traffic only through the HTTPS reverse proxy. Review the migration set before applying it, monitor the deploy output, and do not proceed if migration status is unexpected.

## Nginx reverse proxy example

Replace the example hostname and certificate paths with the deployment's values. Configure TLS certificates before enabling the HTTPS server block.

```nginx
server {
    listen 80;
    server_name app.example.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    server_name app.example.com;

    ssl_certificate /etc/letsencrypt/live/app.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/app.example.com/privkey.pem;
    client_max_body_size 9m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
```

The proxy must replace, not trust, client-supplied forwarding headers. The application's request throttles use `X-Real-IP` (then `X-Forwarded-For`) to identify a client. Keep port 3000 inaccessible from the public network.

## Production checks and known limits

- `next.config.ts` applies clickjacking, MIME-sniffing, referrer, and permissions headers. HSTS is sent only in production; serve the public site exclusively over HTTPS before enabling production traffic.
- Login, registration, session renewal, customer password-reset request/redemption, M-Pesa and cash checkout, checkout-status polling, M-Pesa callbacks, tracking, survey booking, technician photo uploads, and logo uploads have request throttles. The current throttle store is in-process memory: keep one application process for these limits to be consistent. For multiple processes or hosts, add a shared rate-limit store or enforce equivalent limits at the edge.
- The cookie and privacy banner is rendered from the root layout. It stores the selected essential/all choice for 180 days; the application currently uses essential cookies and does not load advertising or analytics cookies. Review the privacy notice and data-handling practices for the deployed services as part of KDPA readiness.
- The site-settings logo upload writes under `public/uploads/brand`. On hosts with ephemeral deployments, mount persistent storage for that directory or move logo storage to a durable object store.
- Quote conversion rechecks product stock and initiates M-Pesa STK Push for M-Pesa orders. Stock is not reserved after conversion; simultaneous pending orders can still compete at payment confirmation. Reconcile payment-provider charges whose callbacks cannot complete because stock is unavailable.
- A timeout during STK initiation can leave Daraja's acceptance status uncertain. Check provider/handset activity before retrying a quote conversion to avoid sending a duplicate prompt.
- Refund recording updates the internal ledger only. It does not issue a Safaricom reversal or transfer money. Quote/order documents are printable HTML saved through the browser; the app does not generate or attach binary PDF files.
- After rollout, verify:
  - Login, session renewal, customer ownership, role/capability boundaries, and a password change with other sessions revoked.
  - Storefront and admin branding/payment details, plus the active Super Admin and production service coverage.
  - M-Pesa checkout and quote conversion STK Push, callback authorization, duplicate callbacks, payment-amount validation, and callback retries.
  - Cash confirmation, order fulfillment, cancellation stock restoration, refund caps/ledger audit, and manual refund handling outside the app.
  - Survey booking, technician assignment and scoped field updates, photo upload, public tracking privacy, and notification delivery.
  - Quote email and WhatsApp links, quote-document owner/staff/token access and expiry, quote acceptance/conversion, and stock-shortage handling.
- Check application and reverse-proxy logs for configuration/provider failures without logging environment values, passwords, reset tokens, callback secrets, or raw provider payloads.

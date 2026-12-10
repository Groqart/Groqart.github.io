# NexusByte — Digital Goods Marketplace

Multi-vendor digital marketplace for software, SaaS starters, bots, scripts, 3D assets, and license keys powered by **React 19 + React Router v8.5 + Tailwind CSS v4** on the frontend and **Cloudflare Workers + D1 + Backblaze B2 + NOWPayments + Resend** on the backend.

---

## Architecture

- **Frontend (`/Frontend`)**: React Router Framework Mode (`ssr: false` SPA), Tailwind CSS v4, Magic Link passwordless authentication with stateless HMAC-SHA256 JWT (`Authorization: Bearer <token>`), guest checkout & token-protected order tracking, and isolated multi-vendor studio.
- **Backend (`/Workers/nexusbyte-backend`)**: Zero-dependency Cloudflare Worker using WebCrypto (`crypto.subtle`), Cloudflare D1 (`schema.sql` / `seed.sql`), Backblaze B2 AWS SigV4 presigned PUT/GET URLs (with `response-content-disposition`), NOWPayments Hosted Invoices + HMAC-SHA512 IPN webhooks + USDC Base payouts, and Resend transactional emails.
- **Local Dev Sandbox (`Frontend/src/server/`)**: Vite middleware replicating D1 + Auth + B2 + NOWPayments workflows locally so checkout, magic links (`devVerifyUrl`), vendor onboarding, uploads, and withdrawals run end-to-end without external secrets.

---

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

### Unit Tests

```bash
npx --yes tsx --test Frontend/src/server/marketplaceStore.test.ts
```

### Typecheck & Build

```bash
npm run lint
npm run build
```

---

## Cloudflare D1 & Worker Deployment

1. **Fresh D1 installation** (`Workers/nexusbyte-backend`):

```bash
cd Workers/nexusbyte-backend
npx wrangler d1 execute nexusbyte-db --remote --file=schema.sql
# Optional: seed demo listings ONLY if real files exist under seed/ in your B2 bucket:
CONFIRM_SEED_PRODUCTION=YES node scripts/migrate.mjs --remote --seed
```

2. **Upgrading an existing D1 database (tracked migrations)**:

`scripts/migrate.mjs` records each applied file in `schema_migrations` so destructive/PRAGMA migrations (`0002`, `0004`) are never re-run once applied:

```bash
cd Workers/nexusbyte-backend
node scripts/migrate.mjs --remote --dry-run
node scripts/migrate.mjs --remote
```

> **Seed Safety Policy**: Never execute `seed.sql` in production unless real objects exist under `seed/*` in your private Backblaze B2 bucket. `scripts/migrate.mjs` blocks remote seeding unless `CONFIRM_SEED_PRODUCTION=YES` is explicitly passed.

3. **Configure Worker secrets**:

Set the same `JWT_SECRET`, `OPENROUTER_API_KEY`, and `AI_MARKUP_MULTIPLIER` on `nexusbyte-backend` (and bind `BACKEND` service binding on `zenxusbay-builder` to `nexusbyte-backend` so `/builder/api/ai/complete` deducts FIFO credits cleanly):

```bash
npx wrangler secret put JWT_SECRET
npx wrangler secret put OPENROUTER_API_KEY
npx wrangler secret put GATEWAY_ENCRYPTION_KEY
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put EMAIL_FROM
npx wrangler secret put NOWPAYMENTS_API_KEY
npx wrangler secret put NOWPAYMENTS_IPN_SECRET
npx wrangler secret put NOWPAYMENTS_EMAIL
npx wrangler secret put NOWPAYMENTS_PASSWORD
npx wrangler secret put NOWPAYMENTS_TOTP_SECRET
npx wrangler secret put B2_APP_KEY
npx wrangler secret put CF_API_TOKEN
npx wrangler secret put CF_ZONE_ID
# Optional: Cloudflare Turnstile bot protection on magic links & checkout
npx wrangler secret put CF_TURNSTILE_SECRET
```

4. **Promote your first Platform Admin**:

Sign in once via Magic Link, then promote your user in D1 (in the local Vite sandbox, `admin@nexusbyte.io` is pre-seeded with `role = 'admin'`):

```bash
npx wrangler d1 execute nexusbyte-db --remote --command "UPDATE users SET role = 'admin' WHERE email = 'you@yourdomain.com';"
```

5. **Deploy Workers & Builder**:

```bash
npm --prefix Workers/nexusbyte-backend run check
cd Workers/nexusbyte-backend && npx wrangler deploy
cd ../zenxusbay-builder && npm run build && npx wrangler deploy
```

---

## Production Operations, Backups & Rollback Playbook

### Pre-Release D1 Backup (Mandatory before schema migrations)

```bash
cd Workers/nexusbyte-backend
npx wrangler d1 export nexusbyte-db --remote --output="./backups/d1-$(date +%Y%m%d-%H%M%S).sql"
```

Verify the backup SQL is non-empty before running `node scripts/migrate.mjs --remote`. Note that Cloudflare D1 Time Travel (`npx wrangler d1 time-travel info nexusbyte-db`) also retains point-in-time bookmarks.

### Rollback Procedure

1. **Worker Code Rollback**:
   ```bash
   cd Workers/nexusbyte-backend
   npx wrangler deployments list
   npx wrangler rollback <DEPLOYMENT_ID>
   ```
   Do the same inside `Workers/zenxusbay-builder` if a storefront builder release introduced regressions.
2. **D1 Database Restore**:
   Restore from Cloudflare D1 Time Travel (`npx wrangler d1 time-travel restore nexusbyte-db --timestamp="..."`) or import the pre-migration dump exported above. Never run `seed.sql` against a live customer database.
3. **Monitoring & Stuck Operations**:
   - Check `GET /api/admin/monitoring` (or `/admin` Console -> Runtime Monitoring) for 24h HTTP `5xx` errors, Resend email failures, `expired`/`partially_paid` spikes, and `pending_verification` / `creating` withdrawals.
   - All moderation, trust toggles, report resolutions, and manual order/withdrawal resolutions (`POST /api/admin/orders/:id/resolve`, `POST /api/admin/withdrawals/:id/resolve`) are persisted to `admin_audit_logs`.

### Core & Operations APIs

- `POST /api/licenses/verify` — Public license verification endpoint (`{ product_id, license_key, increment_activation }`)
- `POST /api/reviews` — Verified buyer review creation (JWT + completed order required)
- `PATCH /api/products/:id` — Vendor metadata updates, new version releases, and changelog entries
- `GET /api/sitemap.xml` — Dynamic XML sitemap of all published products & public stores
- `GET /api/admin/overview`, `GET /api/admin/monitoring` — Admin moderation, 24h health counters, monitoring events & audit logs
- `POST /api/admin/products/:id/moderate`, `POST /api/admin/sellers/:id/trust`, `POST /api/admin/reports/:id/resolve`, `POST /api/admin/orders/:id/resolve`, `POST /api/admin/withdrawals/:id/resolve` — Audited admin moderation & manual resolution controls


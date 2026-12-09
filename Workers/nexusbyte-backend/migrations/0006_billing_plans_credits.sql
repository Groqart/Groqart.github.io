-- NexusByte / ZenxusBay Migration 0006: Billing Plans, Prepaid Credits, Storage Quotas & BYOG Webhooks
-- Run with: wrangler d1 execute nexusbyte-db --remote --file=migrations/0006_billing_plans_credits.sql

ALTER TABLE sellers ADD COLUMN plan TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'pro'));
ALTER TABLE sellers ADD COLUMN plan_expires_at TEXT;
ALTER TABLE sellers ADD COLUMN grace_until TEXT;
ALTER TABLE sellers ADD COLUMN credits_cents INTEGER NOT NULL DEFAULT 0;
ALTER TABLE sellers ADD COLUMN extra_storage_gb INTEGER NOT NULL DEFAULT 0;

ALTER TABLE stores ADD COLUMN gateway_api_key_enc TEXT;

ALTER TABLE products ADD COLUMN file_size_bytes INTEGER NOT NULL DEFAULT 0;

ALTER TABLE transactions ADD COLUMN payment_mode TEXT NOT NULL DEFAULT 'platform_escrow' CHECK (payment_mode IN ('platform_escrow', 'merchant_direct'));
ALTER TABLE transactions ADD COLUMN platform_fee_pct INTEGER NOT NULL DEFAULT 5;

CREATE TABLE IF NOT EXISTS credit_batches (
  id TEXT PRIMARY KEY,
  seller_id TEXT NOT NULL REFERENCES sellers(id) ON DELETE CASCADE,
  amount_cents INTEGER NOT NULL,
  remaining_cents INTEGER NOT NULL,
  source TEXT NOT NULL,
  meta_json TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS credit_ledger (
  id TEXT PRIMARY KEY,
  seller_id TEXT NOT NULL REFERENCES sellers(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  meta_json TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS billing_invoices (
  id TEXT PRIMARY KEY,
  seller_id TEXT NOT NULL REFERENCES sellers(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('pro_monthly', 'pro_yearly', 'credits_topup')),
  amount_cents INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid')),
  access_token TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  paid_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_credit_batches_seller_expires ON credit_batches(seller_id, expires_at);
CREATE INDEX IF NOT EXISTS idx_credit_ledger_seller_created ON credit_ledger(seller_id, created_at);
CREATE INDEX IF NOT EXISTS idx_billing_invoices_seller_created ON billing_invoices(seller_id, created_at);

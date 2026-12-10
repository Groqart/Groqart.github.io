-- Migration 0008: Production Hardening, Custom Hostnames, Audit/Monitoring, Key Pool, Versions, Promos & Order Disputes

CREATE TABLE IF NOT EXISTS schema_migrations (
  name TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE stores ADD COLUMN cf_hostname_id TEXT;

ALTER TABLE transactions ADD COLUMN tier_name TEXT;
ALTER TABLE transactions ADD COLUMN promo_code TEXT;
ALTER TABLE transactions ADD COLUMN discount_cents INTEGER NOT NULL DEFAULT 0;

ALTER TABLE reports ADD COLUMN order_id TEXT;
ALTER TABLE reports ADD COLUMN resolution_notes TEXT;

CREATE TABLE IF NOT EXISTS license_key_pool (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  license_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'assigned', 'revoked')),
  assigned_order_id TEXT,
  max_activations INTEGER NOT NULL DEFAULT 3,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  assigned_at TEXT
);

CREATE TABLE IF NOT EXISTS product_versions (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  b2_file_key TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_size TEXT NOT NULL,
  file_size_bytes INTEGER NOT NULL DEFAULT 0,
  changelog_note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS promo_codes (
  id TEXT PRIMARY KEY,
  seller_id TEXT NOT NULL REFERENCES sellers(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  discount_pct INTEGER NOT NULL CHECK (discount_pct BETWEEN 1 AND 90),
  product_id TEXT REFERENCES products(id) ON DELETE CASCADE,
  max_uses INTEGER,
  uses_count INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(seller_id, code)
);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id TEXT PRIMARY KEY,
  admin_id TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  details_json TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS monitoring_events (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'error',
  route TEXT,
  message TEXT NOT NULL,
  meta_json TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_license_key_pool_product ON license_key_pool(product_id, status);
CREATE INDEX IF NOT EXISTS idx_product_versions_product ON product_versions(product_id, created_at);
CREATE INDEX IF NOT EXISTS idx_promo_codes_seller_code ON promo_codes(seller_id, code);
CREATE INDEX IF NOT EXISTS idx_reports_order_id ON reports(order_id);
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created ON admin_audit_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_monitoring_events_kind_created ON monitoring_events(kind, created_at);

INSERT OR IGNORE INTO schema_migrations (name) VALUES ('0008_platform_hardening_and_features.sql');

-- Store Engine 2.0 Published Storefront Builds
-- Run with: wrangler d1 execute nexusbyte-db --remote --file=migrations/0005_storefront_builds.sql

CREATE TABLE IF NOT EXISTS storefront_builds (
  store_slug TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  template_id TEXT NOT NULL,
  doc_json TEXT NOT NULL,
  published_html TEXT,
  published_at TEXT,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_storefront_builds_owner
  ON storefront_builds(owner_id);

-- NexusByte / ZenxusBay Migration 0007: Production Alignment (Invoice URLs, Seeded Stores & Product Artwork)
-- Run with: wrangler d1 execute nexusbyte-db --remote --file=migrations/0007_production_alignment.sql

ALTER TABLE billing_invoices ADD COLUMN invoice_url TEXT;

INSERT OR IGNORE INTO stores (
  id, owner_id, name, slug, custom_domain, dns_verified, ssl_status,
  is_public_in_feed, theme_config, gateway, wallet_address, preferred_currency
) VALUES
  (
    'store_vendor_alex_dev',
    'vendor_alex_dev',
    'Vortex Labs',
    'vortex-labs',
    NULL,
    0,
    'none',
    1,
    '{"template":"featured_hero","templateId":"dev-saas","accentColor":"#3B82F6","defaultTheme":"dark","heroTitle":"Vortex Labs — Full-Stack Boilerplates & UI Kits","heroSubtitle":"Ship production software faster with audited React & Next.js kits.","heroCtaLabel":"Browse Releases","hasCustomApiKey":false}',
    'nowpayments',
    '0x1111111111111111111111111111111111111111',
    'USDT'
  ),
  (
    'store_vendor_satoshi_forge',
    'vendor_satoshi_forge',
    'SatoshiForge Systems',
    'satoshi-forge',
    NULL,
    0,
    'none',
    1,
    '{"template":"developer_portfolio","templateId":"dev-saas","accentColor":"#10B981","defaultTheme":"dark","heroTitle":"SatoshiForge — Automation & Quantitative Infrastructure","heroSubtitle":"Low-latency Rust bots, trading engines, and anti-detect APIs.","heroCtaLabel":"Inspect Tools","hasCustomApiKey":false}',
    'nowpayments',
    '0x2222222222222222222222222222222222222222',
    'USDT'
  ),
  (
    'store_vendor_polygon_studio',
    'vendor_polygon_studio',
    'PolygonArts Interactive',
    'polygon-arts',
    NULL,
    0,
    'none',
    1,
    '{"template":"minimal_grid","templateId":"ui-assets","accentColor":"#F59E0B","defaultTheme":"dark","heroTitle":"PolygonArts — Rigged 3D Assets & Shaders","heroSubtitle":"AAA Unreal Engine 5, Unity, and Blender production packs.","heroCtaLabel":"View Assets","hasCustomApiKey":false}',
    'nowpayments',
    '0x3333333333333333333333333333333333333333',
    'USDT'
  );

UPDATE products
SET store_id = COALESCE(store_id, 'store_vendor_alex_dev'),
    preview_media_url = COALESCE(preview_media_url, '/assets/products/hypersaas.jpg'),
    preview_images_json = CASE WHEN preview_images_json = '[]' OR preview_images_json IS NULL THEN '["/assets/products/hypersaas.jpg"]' ELSE preview_images_json END
WHERE id = 'prod_hypersaas_next15';

UPDATE products
SET store_id = COALESCE(store_id, 'store_vendor_satoshi_forge'),
    preview_media_url = COALESCE(preview_media_url, '/assets/products/telebot-sniper.jpg'),
    preview_images_json = CASE WHEN preview_images_json = '[]' OR preview_images_json IS NULL THEN '["/assets/products/telebot-sniper.jpg"]' ELSE preview_images_json END
WHERE id = 'prod_telebot_sniper';

UPDATE products
SET store_id = COALESCE(store_id, 'store_vendor_polygon_studio'),
    preview_media_url = COALESCE(preview_media_url, '/assets/products/cybermech-2099.jpg'),
    preview_images_json = CASE WHEN preview_images_json = '[]' OR preview_images_json IS NULL THEN '["/assets/products/cybermech-2099.jpg"]' ELSE preview_images_json END
WHERE id = 'prod_cybermech_3d';

UPDATE products
SET store_id = COALESCE(store_id, 'store_vendor_satoshi_forge'),
    preview_media_url = COALESCE(preview_media_url, '/assets/products/fintech-quantum.jpg'),
    preview_images_json = CASE WHEN preview_images_json = '[]' OR preview_images_json IS NULL THEN '["/assets/products/fintech-quantum.jpg"]' ELSE preview_images_json END
WHERE id = 'prod_rust_arbitrage';

UPDATE products
SET store_id = COALESCE(store_id, 'store_vendor_alex_dev'),
    preview_media_url = COALESCE(preview_media_url, '/assets/products/aura-ui-pro.jpg'),
    preview_images_json = CASE WHEN preview_images_json = '[]' OR preview_images_json IS NULL THEN '["/assets/products/aura-ui-pro.jpg"]' ELSE preview_images_json END
WHERE id = 'prod_aura_ui_system';

UPDATE products
SET store_id = COALESCE(store_id, 'store_vendor_satoshi_forge'),
    preview_media_url = COALESCE(preview_media_url, '/assets/products/omniscrape-engine.jpg'),
    preview_images_json = CASE WHEN preview_images_json = '[]' OR preview_images_json IS NULL THEN '["/assets/products/omniscrape-engine.jpg"]' ELSE preview_images_json END
WHERE id = 'prod_omniscrape_cloud';

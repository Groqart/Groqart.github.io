import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import worker from './worker.js';
import {
  buildCanonicalStoreDoc,
  generateStandaloneHtmlBundle,
  mapDigitalProductRowToSku,
  sanitizeStorefrontHtml,
} from '../shared/storefrontRenderer.mjs';
import {
  calculateAiCostCents,
  checkSlidingRateLimit,
  checkStorageQuotaLimits,
  computeSellerPlanLifecycleTransition,
  decryptGatewayApiKey,
  deleteCloudflareCustomHostname,
  encryptGatewayApiKey,
  ensureCloudflareCustomHostname,
  EXTRA_STORAGE_PACK_BYTES,
  FREE_STORAGE_QUOTA_BYTES,
  getSellerStorageQuotaBytes,
  hasB2StorageConfig,
  hasNowPaymentsCheckoutConfig,
  hasNowPaymentsIpnConfig,
  hasNowPaymentsPayoutConfig,
  isDevSandboxEnabled,
  isSellerProActive,
  isValidWorkerWallet,
  isWalletConnectEnabled,
  maskBackendError,
  md5Hex,
  parseAiMarkupMultiplier,
  parseCryptomusCredentials,
  PRO_GRACE_MS,
  PRO_STORAGE_QUOTA_BYTES,
  resolveCorsOrigin,
  resolvePaymentRouting,
  resolveSitemapOrigin,
  utf8ToBase64,
  validateGatewayWebhookAmount,
  validateSafeAiBaseUrl,
  verifyDomainDnsRecords,
  verifyStoreGatewayWebhookSignature,
} from './lib/productionGuards.mjs';
import { planPendingMigrations, shouldAllowSeedExecution } from './scripts/migrate.mjs';

test('production env gates sandbox modes and localhost CORS origins', () => {
  const prodEnv = {
    ENVIRONMENT: 'production',
    APP_DOMAIN: 'nexusbyte.de5.net',
    ALLOWED_ORIGIN: 'https://nexusbyte.de5.net',
    ALLOW_DEV_ORIGINS: 'false',
    ALLOW_DEV_SANDBOX: 'false',
  };

  assert.equal(isDevSandboxEnabled(prodEnv), false);
  assert.deepEqual(resolveCorsOrigin('http://localhost:3000', prodEnv), {
    allowOrigin: 'https://nexusbyte.de5.net',
    isAllowed: false,
  });
  assert.deepEqual(resolveCorsOrigin('https://store1.nexusbyte.de5.net', prodEnv), {
    allowOrigin: 'https://store1.nexusbyte.de5.net',
    isAllowed: true,
  });

  const devEnv = {
    ...prodEnv,
    ALLOW_DEV_ORIGINS: 'true',
    ALLOW_DEV_SANDBOX: 'true',
  };
  assert.equal(isDevSandboxEnabled(devEnv), true);
  assert.deepEqual(resolveCorsOrigin('http://localhost:3000', devEnv), {
    allowOrigin: 'http://localhost:3000',
    isAllowed: true,
  });
});

test('payment and B2 readiness checks fail closed when required secrets are missing', () => {
  assert.equal(hasNowPaymentsCheckoutConfig({}), false);
  assert.equal(hasNowPaymentsIpnConfig({}), false);
  assert.equal(hasNowPaymentsPayoutConfig({ NOWPAYMENTS_API_KEY: 'k' }), false);
  assert.equal(
    hasNowPaymentsPayoutConfig({
      NOWPAYMENTS_API_KEY: 'k',
      NOWPAYMENTS_EMAIL: 'ops@example.com',
      NOWPAYMENTS_PASSWORD: 'secret',
      NOWPAYMENTS_TOTP_SECRET: 'BASE32SECRET',
    }),
    true,
  );
  assert.equal(hasB2StorageConfig({ B2_KEY_ID: 'id', B2_BUCKET_NAME: 'b' }), false);
  assert.equal(
    hasB2StorageConfig({
      B2_KEY_ID: 'id',
      B2_APP_KEY: 'app',
      B2_BUCKET_NAME: 'bucket',
      B2_ENDPOINT: 's3.us-east-005.backblazeb2.com',
      B2_REGION: 'us-east-005',
    }),
    true,
  );
});

test('checkSlidingRateLimit enforces caps and evicts stale keys', () => {
  const store = new Map();
  const base = 1_700_000_000_000;
  for (let i = 0; i < 5; i++) {
    assert.equal(checkSlidingRateLimit(store, 'ip:1.2.3.4', { maxRequests: 5, windowMs: 1000, now: base }).allowed, true);
  }
  const blocked = checkSlidingRateLimit(store, 'ip:1.2.3.4', { maxRequests: 5, windowMs: 1000, now: base + 200 });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.retryAfterSec, 1);

  const afterWindow = checkSlidingRateLimit(store, 'ip:1.2.3.4', { maxRequests: 5, windowMs: 1000, now: base + 1200 });
  assert.equal(afterWindow.allowed, true);
});

test('verifyDomainDnsRecords validates CNAME and TXT records via DNS-over-HTTPS', async () => {
  const mockFetchCname = async (url) => ({
    ok: true,
    json: async () =>
      String(url).includes('type=CNAME')
        ? { Answer: [{ data: 'shops.nexusbyte.de5.net.' }] }
        : { Answer: [] },
  });

  const cnameOk = await verifyDomainDnsRecords('shop.acme.com', 'acme', 'nexusbyte.de5.net', mockFetchCname);
  assert.equal(cnameOk.verified, true);
  assert.equal(cnameOk.recordType, 'CNAME');

  const mockFetchTxt = async (url) => ({
    ok: true,
    json: async () =>
      String(url).includes('type=TXT')
        ? { Answer: [{ data: '"nexusbyte-verify=acme"' }] }
        : { Answer: [] },
  });
  const txtOk = await verifyDomainDnsRecords('shop.acme.com', 'acme', 'nexusbyte.de5.net', mockFetchTxt);
  assert.equal(txtOk.verified, true);
  assert.equal(txtOk.recordType, 'TXT');

  const mockFetchPending = async () => ({ ok: true, json: async () => ({ Answer: [] }) });
  const pending = await verifyDomainDnsRecords('shop.acme.com', 'acme', 'nexusbyte.de5.net', mockFetchPending);
  assert.equal(pending.verified, false);
});

test('maskBackendError strips raw errors in production', () => {
  const err = new Error('SQLITE_CONSTRAINT');
  assert.equal(maskBackendError(err, { ENVIRONMENT: 'production' }), 'Internal service error');
  assert.equal(maskBackendError(err, { ENVIRONMENT: 'development' }), 'SQLITE_CONSTRAINT');
});

test('Pro plan lifecycle handles active window, 48h grace period, and post-grace downgrade', () => {
  const now = 1_750_000_000_000;
  const activePro = {
    plan: 'pro',
    plan_expires_at: new Date(now + 3600_000).toISOString(),
    grace_until: new Date(now + 3600_000 + PRO_GRACE_MS).toISOString(),
  };
  assert.equal(isSellerProActive(activePro, now), true);
  assert.equal(computeSellerPlanLifecycleTransition(activePro, now).changed, false);

  const inGraceMissingField = {
    plan: 'pro',
    plan_expires_at: new Date(now - 60_000).toISOString(),
    grace_until: null,
  };
  assert.equal(isSellerProActive(inGraceMissingField, now), true);
  const enteredGrace = computeSellerPlanLifecycleTransition(inGraceMissingField, now);
  assert.equal(enteredGrace.changed, true);
  assert.equal(enteredGrace.expiredFromGrace, false);
  assert.equal(enteredGrace.nextPlan, 'pro');

  const pastGrace = {
    plan: 'pro',
    plan_expires_at: new Date(now - PRO_GRACE_MS - 120_000).toISOString(),
    grace_until: new Date(now - 60_000).toISOString(),
  };
  assert.equal(isSellerProActive(pastGrace, now), false);
  const downgraded = computeSellerPlanLifecycleTransition(pastGrace, now);
  assert.equal(downgraded.changed, true);
  assert.equal(downgraded.expiredFromGrace, true);
  assert.equal(downgraded.nextPlan, 'free');
  assert.equal(downgraded.nextGraceUntil, null);
});

test('Storage quota calculation & per-file/cumulative enforcement work cleanly', () => {
  const now = 1_750_000_000_000;
  const freeSeller = { plan: 'free', extra_storage_gb: 2 };
  assert.equal(
    getSellerStorageQuotaBytes(freeSeller, now),
    FREE_STORAGE_QUOTA_BYTES + 2 * EXTRA_STORAGE_PACK_BYTES,
  );

  const proSeller = {
    plan: 'pro',
    plan_expires_at: new Date(now + 86_400_000).toISOString(),
    extra_storage_gb: 1,
  };
  assert.equal(
    getSellerStorageQuotaBytes(proSeller, now),
    PRO_STORAGE_QUOTA_BYTES + EXTRA_STORAGE_PACK_BYTES,
  );

  const tooBigSingle = checkStorageQuotaLimits(0, 550 * 1024 * 1024, FREE_STORAGE_QUOTA_BYTES);
  assert.equal(tooBigSingle.ok, false);
  assert.equal(tooBigSingle.status, 413);

  const quotaExceeded = checkStorageQuotaLimits(
    FREE_STORAGE_QUOTA_BYTES - 1024,
    2048,
    FREE_STORAGE_QUOTA_BYTES,
  );
  assert.equal(quotaExceeded.ok, false);
  assert.equal(quotaExceeded.code, 'STORAGE_QUOTA_EXCEEDED');

  const withinLimit = checkStorageQuotaLimits(1024, 2048, FREE_STORAGE_QUOTA_BYTES);
  assert.equal(withinLimit.ok, true);
});

test('AI markup calculation uses OpenRouter usage cost and safely falls back to token estimate', () => {
  assert.equal(parseAiMarkupMultiplier('2.5'), 2.5);
  assert.equal(parseAiMarkupMultiplier('0.2'), 2.0);

  const fromUsage = calculateAiCostCents({ costUsd: 0.015, markupMultiplier: 2 });
  assert.deepEqual(fromUsage, { costCents: 3, costSource: 'openrouter_usage' });

  const fallback = calculateAiCostCents({
    promptTokens: 5000,
    completionTokens: 5000,
    markupMultiplier: 2,
  });
  assert.equal(fallback.costSource, 'token_estimate_fallback');
  assert.ok(fallback.costCents >= 1);
});

test('AES-256-GCM gateway API key encryption round-trips and rejects wrong secret', async () => {
  const secret = 'super-secret-master-key-32-bytes';
  const plaintext = 'np_live_secret_api_key_12345';
  const encrypted = await encryptGatewayApiKey(plaintext, secret);
  assert.ok(encrypted && encrypted.startsWith('v1.'));
  assert.equal(await decryptGatewayApiKey(encrypted, secret), plaintext);
  assert.equal(await encryptGatewayApiKey('', secret), null);
  await assert.rejects(() => decryptGatewayApiKey(encrypted, 'wrong-secret'));
});

test('BYOG webhook HMAC verification validates NOWPayments SHA-512 and Cryptomus SHA-256', async () => {
  const key = 'merchant-secret-key';
  const payload = { order_id: 'ORD-123', payment_status: 'finished', pay_currency: 'usdttrc20' };
  const rawBody = JSON.stringify(payload);

  const encoder = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(key),
    { name: 'HMAC', hash: 'SHA-512' },
    false,
    ['sign'],
  );
  const sigBytes = new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(rawBody)));
  const npSig = [...sigBytes].map((b) => b.toString(16).padStart(2, '0')).join('');

  assert.equal(
    await verifyStoreGatewayWebhookSignature('nowpayments', key, rawBody, { 'x-nowpayments-sig': npSig }, payload),
    true,
  );
  assert.equal(
    await verifyStoreGatewayWebhookSignature('nowpayments', key, rawBody, { 'x-nowpayments-sig': 'deadbeef' }, payload),
    false,
  );

  const cKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(key),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const cBytes = new Uint8Array(await crypto.subtle.sign('HMAC', cKey, encoder.encode(rawBody)));
  const cryptomusSig = [...cBytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  assert.equal(
    await verifyStoreGatewayWebhookSignature('cryptomus', key, rawBody, { 'x-cryptomus-sign': cryptomusSig }, payload),
    true,
  );
});

test('resolvePaymentRouting selects 0% merchant_direct only for active Pro with gateway key', () => {
  const now = 1_750_000_000_000;
  const activePro = { plan: 'pro', plan_expires_at: new Date(now + 60_000).toISOString() };
  const expiredPro = { plan: 'pro', plan_expires_at: new Date(now - PRO_GRACE_MS - 60_000).toISOString() };
  const storeRow = { gateway: 'cryptomus' };

  assert.deepEqual(resolvePaymentRouting(activePro, storeRow, 'api-key', now), {
    paymentMode: 'merchant_direct',
    platformFeePct: 0,
    gateway: 'cryptomus',
  });
  assert.deepEqual(resolvePaymentRouting(expiredPro, storeRow, 'api-key', now), {
    paymentMode: 'platform_escrow',
    platformFeePct: 5,
    gateway: 'cryptomus',
  });
  assert.deepEqual(resolvePaymentRouting(activePro, storeRow, null, now), {
    paymentMode: 'platform_escrow',
    platformFeePct: 5,
    gateway: 'cryptomus',
  });
});

test('resolveSitemapOrigin respects x-forwarded-proto and x-forwarded-host', () => {
  const req = new Request('http://internal.worker/api/sitemap.xml', {
    headers: {
      'x-forwarded-proto': 'https',
      'x-forwarded-host': 'shop.nexusbyte.de5.net',
    },
  });
  assert.equal(resolveSitemapOrigin(req, {}), 'https://shop.nexusbyte.de5.net');
});

test('parseCryptomusCredentials and Cryptomus MD5 webhook sign verification work end-to-end', async () => {
  assert.deepEqual(parseCryptomusCredentials('merch_uuid_123:secret_api_456'), {
    merchantId: 'merch_uuid_123',
    apiKey: 'secret_api_456',
  });
  assert.deepEqual(parseCryptomusCredentials('{"merchantId":"m1","apiKey":"k1"}'), {
    merchantId: 'm1',
    apiKey: 'k1',
  });

  const apiKey = 'cryptomus-payment-key';
  const bodyWithoutSign = {
    order_id: 'ORDER-777',
    status: 'paid',
    amount: '25.00',
    currency: 'USD',
  };
  const sign = md5Hex(utf8ToBase64(JSON.stringify(bodyWithoutSign)) + apiKey);
  const fullPayload = { ...bodyWithoutSign, sign };
  const rawBody = JSON.stringify(fullPayload);

  assert.equal(
    await verifyStoreGatewayWebhookSignature('cryptomus', `merch_1:${apiKey}`, rawBody, {}, fullPayload),
    true,
  );
  assert.equal(
    await verifyStoreGatewayWebhookSignature(
      'cryptomus',
      `merch_1:${apiKey}`,
      rawBody,
      {},
      { ...bodyWithoutSign, sign: '00000000000000000000000000000000' },
    ),
    false,
  );
});

test('resolvePaymentRouting keeps walletconnect in 5% platform_escrow even for Pro sellers', () => {
  const now = 1_750_000_000_000;
  const activePro = { plan: 'pro', plan_expires_at: new Date(now + 60_000).toISOString() };
  assert.deepEqual(resolvePaymentRouting(activePro, { gateway: 'walletconnect' }, 'wc_project_id', now), {
    paymentMode: 'platform_escrow',
    platformFeePct: 5,
    gateway: 'walletconnect',
  });
  assert.deepEqual(resolvePaymentRouting(activePro, { gateway: 'nowpayments' }, 'np_key', now), {
    paymentMode: 'merchant_direct',
    platformFeePct: 0,
    gateway: 'nowpayments',
  });
});

test('validateSafeAiBaseUrl blocks SSRF metadata, loopback, private IPs, and credentials', () => {
  assert.deepEqual(validateSafeAiBaseUrl(''), { ok: true, url: 'https://api.openai.com/v1' });
  assert.deepEqual(validateSafeAiBaseUrl('https://openrouter.ai/api/v1/'), {
    ok: true,
    url: 'https://openrouter.ai/api/v1',
  });
  assert.equal(validateSafeAiBaseUrl('http://169.254.169.254/latest/meta-data').ok, false);
  assert.equal(validateSafeAiBaseUrl('https://127.0.0.1:8080/v1').ok, false);
  assert.equal(validateSafeAiBaseUrl('https://user:pass@api.openai.com/v1').ok, false);
  assert.equal(validateSafeAiBaseUrl('https://10.0.0.1/v1').ok, false);
});

test('validateGatewayWebhookAmount enforces NOWPayments and Cryptomus totals within tolerance', () => {
  assert.equal(
    validateGatewayWebhookAmount(
      'nowpayments',
      { price_amount: 25.0, pay_amount: 25.0, actually_paid: 24.7 },
      2500,
    ).ok,
    true,
  );
  assert.equal(
    validateGatewayWebhookAmount(
      'nowpayments',
      { price_amount: 5.0, pay_amount: 25.0, actually_paid: 25.0 },
      2500,
    ).ok,
    false,
  );
  assert.equal(
    validateGatewayWebhookAmount(
      'nowpayments',
      { price_amount: 25.0, pay_amount: 1.0, actually_paid: 0.5 },
      2500,
    ).ok,
    false,
  );
  assert.equal(
    validateGatewayWebhookAmount('cryptomus', { amount: '25.00', currency: 'USD' }, 2500).ok,
    true,
  );
  assert.equal(
    validateGatewayWebhookAmount('cryptomus', { amount: '12.00', currency: 'USD' }, 2500).ok,
    false,
  );
  assert.equal(
    validateGatewayWebhookAmount('cryptomus', { amount: '25.00', currency: 'USD', payment_amount_usd: '10.00' }, 2500).ok,
    false,
  );
  assert.equal(validateGatewayWebhookAmount('cryptomus', { status: 'paid' }, 2500).ok, false);
});

test('0xadmin wallet and walletconnect gateway are blocked in production and allowed in sandbox', () => {
  const prodEnv = { ENVIRONMENT: 'production', ALLOW_DEV_SANDBOX: 'false' };
  const devEnv = { ENVIRONMENT: 'production', ALLOW_DEV_SANDBOX: 'true' };
  const activePro = { plan: 'pro', plan_expires_at: new Date(Date.now() + 3600_000).toISOString() };

  assert.equal(isWalletConnectEnabled(prodEnv), false);
  assert.equal(isWalletConnectEnabled(devEnv), true);

  assert.equal(isValidWorkerWallet('0xadmin', prodEnv), false);
  assert.equal(isValidWorkerWallet('0xadmin', devEnv), true);
  assert.equal(isValidWorkerWallet('0x742d35Cc6634C0532925a3b844Bc454e4438f44e', prodEnv), true);

  assert.deepEqual(resolvePaymentRouting(activePro, { gateway: 'walletconnect' }, 'wc_id', Date.now(), prodEnv), {
    paymentMode: 'platform_escrow',
    platformFeePct: 5,
    gateway: 'nowpayments',
  });
});

test('Cloudflare for SaaS Custom Hostname keeps ssl_status pending until active and supports deletion', async () => {
  const prodEnv = {
    ENVIRONMENT: 'production',
    ALLOW_DEV_SANDBOX: 'false',
    CF_ZONE_ID: 'zone_123',
    CF_API_TOKEN: 'cf_tok_123',
  };

  let createdCalled = false;
  const pendingRes = await ensureCloudflareCustomHostname('shop.custom.dev', prodEnv, async (url, init) => {
    if (init?.method === 'GET') {
      return { ok: true, json: async () => ({ success: true, result: [] }) };
    }
    createdCalled = true;
    return {
      ok: true,
      json: async () => ({
        success: true,
        result: { id: 'ch_abc', status: 'pending', ssl: { status: 'pending_validation' } },
      }),
    };
  });
  assert.equal(createdCalled, true);
  assert.equal(pendingRes.ok, true);
  assert.equal(pendingRes.hostnameId, 'ch_abc');
  assert.equal(pendingRes.sslStatus, 'pending');

  const activeRes = await ensureCloudflareCustomHostname('shop.custom.dev', prodEnv, async () => ({
    ok: true,
    json: async () => ({
      success: true,
      result: [{ id: 'ch_abc', status: 'active', ssl: { status: 'active' } }],
    }),
  }));
  assert.equal(activeRes.sslStatus, 'active');

  let deletedUrl = '';
  const delRes = await deleteCloudflareCustomHostname('ch_abc', prodEnv, async (url, init) => {
    deletedUrl = `${init?.method} ${url}`;
    return { ok: true, status: 200 };
  });
  assert.equal(delRes.ok, true);
  assert.ok(deletedUrl.includes('DELETE'));
  assert.ok(deletedUrl.includes('/custom_hostnames/ch_abc'));
});

test('Migration planner tracks schema_migrations and blocks unconfirmed remote seeding', () => {
  const files = [
    '0002_commerce_trust.sql',
    '0003_store_builder.sql',
    '0008_platform_hardening_and_features.sql',
  ];
  const applied = new Set(['0002_commerce_trust.sql', '0003_store_builder.sql']);
  assert.deepEqual(planPendingMigrations(files, applied), ['0008_platform_hardening_and_features.sql']);

  assert.equal(shouldAllowSeedExecution(['--remote', '--seed']).allowed, false);
  assert.equal(
    shouldAllowSeedExecution(['--remote', '--seed', '--confirm-seed-b2-objects']).allowed,
    true,
  );
});

// ==========================================
// Веха 3: Full SQLite D1 + Worker HTTP E2E Helpers & Tests
// ==========================================
function createTestD1FromSchema() {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(schemaSql);

  const normalizeArg = (v) => (v === undefined ? null : v);

  const makeStmt = (sql, params = []) => {
    const bound = params.map(normalizeArg);
    return {
      bind(...args) {
        return makeStmt(sql, args);
      },
      async first() {
        const stmt = sqlite.prepare(sql);
        return stmt.get(...bound) ?? null;
      },
      async all() {
        const stmt = sqlite.prepare(sql);
        const results = stmt.all(...bound);
        return { results, success: true, meta: { changes: 0 } };
      },
      async run() {
        const stmt = sqlite.prepare(sql);
        const info = stmt.run(...bound);
        return { success: true, meta: { changes: Number(info?.changes || 0) } };
      },
    };
  };

  return {
    sqlite,
    prepare(sql) {
      return makeStmt(sql, []);
    },
    async batch(statements) {
      const out = [];
      sqlite.exec('BEGIN');
      try {
        for (const s of statements) {
          out.push(await s.run());
        }
        sqlite.exec('COMMIT');
        return out;
      } catch (err) {
        sqlite.exec('ROLLBACK');
        throw err;
      }
    },
  };
}

function sortDeep(obj) {
  if (Array.isArray(obj)) return obj.map(sortDeep);
  if (obj && typeof obj === 'object') {
    const out = {};
    for (const k of Object.keys(obj).sort()) {
      out[k] = sortDeep(obj[k]);
    }
    return out;
  }
  return obj;
}

async function signNowPaymentsHmac(payloadObj, secret) {
  const sorted = JSON.stringify(sortDeep(payloadObj));
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-512' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(sorted));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function createAuthJwt(user, secret) {
  const enc = new TextEncoder();
  const b64url = (input) => {
    const bytes = typeof input === 'string' ? enc.encode(input) : new Uint8Array(input);
    let bin = '';
    bytes.forEach((b) => (bin += String.fromCharCode(b)));
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = b64url(
    JSON.stringify({
      sub: user.id,
      email: user.email,
      role: user.role || 'vendor',
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
  );
  const data = `${header}.${payload}`;
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(data));
  return `${data}.${b64url(sig)}`;
}

// Known Base32 secret for RFC-6238 TOTP generation in payout verification tests
function base32ToBytesTest(secret) {
  const alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const clean = secret.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let val = 0;
  const out = [];
  for (let i = 0; i < clean.length; i++) {
    val = (val << 5) | alpha.indexOf(clean[i]);
    bits += 5;
    if (bits >= 8) {
      out.push((val >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

test('Unified storefront generator matches /s/:slug initial render and emits ?buy=1&tier_id links', async () => {
  const db = createTestD1FromSchema();
  const env = {
    DB: db,
    ENVIRONMENT: 'production',
    ALLOW_DEV_SANDBOX: 'false',
    APP_DOMAIN: 'nexusbyte.de5.net',
    JWT_SECRET: 'test-jwt-secret-12345',
  };

  db.sqlite.prepare(
    "INSERT INTO users (id, email, role, display_name) VALUES ('usr_1', 'dev@example.com', 'vendor', 'DevKit')",
  ).run();
  db.sqlite.prepare(
    "INSERT INTO sellers (id, display_name, wallet_address, balance_cents, is_trusted) VALUES ('usr_1', 'DevKit', '0x742d35Cc6634C0532925a3b844Bc454e4438f44e', 0, 1)",
  ).run();
  db.sqlite.prepare(
    `INSERT INTO stores (id, owner_id, name, slug, gateway, wallet_address, theme_config)
     VALUES ('str_1', 'usr_1', 'DevKit Studio', 'devkit', 'nowpayments', '0x742d35Cc6634C0532925a3b844Bc454e4438f44e', '{"templateId":"dev-saas"}')`,
  ).run();

  const tiersJson = JSON.stringify([
    { id: 'tier_solo', name: 'Solo License', priceUSD: 49 },
    { id: 'tier_team', name: 'Team License', priceUSD: 149 },
  ]);
  db.sqlite.prepare(
    `INSERT INTO products (id, seller_id, store_id, title, slug, tagline, description, category, price_cents, b2_file_key, file_name, file_size, file_size_bytes, delivery_type, version, license_tiers_json, status, is_active)
     VALUES ('prod_tiers', 'usr_1', 'str_1', 'Edge API Kit', 'edge-api-kit', 'Fast kit', 'Full docs', 'APIs & SaaS', 4900, 'uploads/edge-api-kit.zip', 'edge-api-kit.zip', '1.0 MB', 1048576, 'both', '2.1.0', ?, 'published', 1)`,
  ).run(tiersJson);

  const res = await worker.fetch(new Request('https://nexusbyte.de5.net/s/devkit'), env);
  assert.equal(res.status, 200);
  const servedHtml = await res.text();

  const sku = mapDigitalProductRowToSku({
    id: 'prod_tiers',
    title: 'Edge API Kit',
    category: 'APIs & SaaS',
    price_cents: 4900,
    delivery_type: 'both',
    version: '2.1.0',
    license_tiers_json: tiersJson,
  });
  const canonicalDoc = buildCanonicalStoreDoc('dev-saas', { name: 'DevKit Studio', slug: 'devkit' }, [sku]);
  const expectedHtml = sanitizeStorefrontHtml(generateStandaloneHtmlBundle(canonicalDoc, [sku]));

  assert.equal(servedHtml, expectedHtml);
  assert.ok(servedHtml.includes('/product/prod_tiers?buy=1&amp;tier_id=tier_solo'));
});

test('Staging Flow A (platform_escrow 5%): checkout, signed IPN, 95% balance, order-status, and withdrawal retry', async () => {
  const db = createTestD1FromSchema();
  const env = {
    DB: db,
    ENVIRONMENT: 'production',
    ALLOW_DEV_SANDBOX: 'false',
    ALLOW_DEV_ORIGINS: 'true',
    APP_DOMAIN: 'nexusbyte.de5.net',
    JWT_SECRET: 'test-jwt-secret-stage-a',
    NOWPAYMENTS_API_KEY: 'np_plat_key',
    NOWPAYMENTS_IPN_SECRET: 'np_plat_ipn_secret',
    NOWPAYMENTS_EMAIL: 'ops@zenxusbay.test',
    NOWPAYMENTS_PASSWORD: 'secret-password',
    NOWPAYMENTS_TOTP_SECRET: 'JBSWY3DPEHPK3PXP',
    B2_KEY_ID: 'k1',
    B2_APP_KEY: 'k2',
    B2_BUCKET_NAME: 'zb-bucket',
    B2_ENDPOINT: 's3.us-east-005.backblazeb2.com',
    B2_REGION: 'us-east-005',
  };

  db.sqlite.prepare(
    "INSERT INTO users (id, email, role, display_name) VALUES ('usr_a', 'seller-a@example.com', 'vendor', 'Seller A')",
  ).run();
  db.sqlite.prepare(
    "INSERT INTO sellers (id, display_name, wallet_address, balance_cents, is_trusted) VALUES ('usr_a', 'Seller A', '0x742d35Cc6634C0532925a3b844Bc454e4438f44e', 0, 1)",
  ).run();
  db.sqlite.prepare(
    `INSERT INTO products (id, seller_id, title, slug, tagline, description, category, price_cents, file_name, b2_file_key, file_size, file_size_bytes, delivery_type, version, status, is_active)
     VALUES ('prod_a', 'usr_a', 'Escrow Boilerplate', 'escrow-boilerplate', 'Tag', 'Desc', 'Scripts', 10000, 'kit.zip', 'uploads/kit.zip', '100 KB', 102400, 'both', '1.0.0', 'published', 1)`,
  ).run();

  const origFetch = globalThis.fetch;
  let verifyAttempt = 0;
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.includes('api.nowpayments.io/v1/estimate')) {
      return new Response(JSON.stringify({ estimated_amount: 100 }), { status: 200 });
    }
    if (u.includes('api.nowpayments.io/v1/invoice')) {
      return new Response(JSON.stringify({ id: 'inv_plat_1', invoice_url: 'https://nowpayments.io/pay/inv_plat_1' }), { status: 200 });
    }
    if (u.includes('api.nowpayments.io/v1/auth')) {
      return new Response(JSON.stringify({ token: 'np_jwt' }), { status: 200 });
    }
    if (u.includes('api.nowpayments.io/v1/payout/') && u.endsWith('/verify')) {
      verifyAttempt += 1;
      if (verifyAttempt === 1) {
        return new Response('temporary 2fa error', { status: 502 });
      }
      return new Response(JSON.stringify({ status: 'OK' }), { status: 200 });
    }
    if (u.includes('api.nowpayments.io/v1/payout')) {
      return new Response(JSON.stringify({ batch_withdrawal_id: 'batch_999' }), { status: 200 });
    }
    return origFetch(url, init);
  };

  try {
    const createRes = await worker.fetch(
      new Request('https://nexusbyte.de5.net/api/create-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_id: 'prod_a',
          buyer_email: 'buyer@example.com',
          pay_currency: 'usdcbase',
        }),
      }),
      env,
    );
    assert.equal(createRes.status, 200);
    const created = await createRes.json();
    assert.equal(created.payment_mode, 'platform_escrow');
    assert.equal(created.platform_fee_pct, 5);
    assert.equal(created.amount, 100);

    const ipnPayload = {
      payment_id: 'inv_plat_1',
      invoice_id: 'inv_plat_1',
      order_id: created.order_id,
      payment_status: 'finished',
      pay_currency: 'usdcbase',
      price_amount: 100,
      pay_amount: 100,
      actually_paid: 100,
    };
    const sig = await signNowPaymentsHmac(ipnPayload, env.NOWPAYMENTS_IPN_SECRET);
    const ipnRes = await worker.fetch(
      new Request('https://nexusbyte.de5.net/api/nowpayments-ipn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-nowpayments-sig': sig },
        body: JSON.stringify(ipnPayload),
      }),
      env,
    );
    assert.equal(ipnRes.status, 200);

    const sellerRow = db.sqlite.prepare("SELECT balance_cents FROM sellers WHERE id = 'usr_a'").get();
    assert.equal(sellerRow.balance_cents, 9500); // 95% of $100

    const statusRes = await worker.fetch(
      new Request(
        `https://nexusbyte.de5.net/api/order-status?order_id=${encodeURIComponent(created.order_id)}&token=${encodeURIComponent(created.access_token)}`,
      ),
      env,
    );
    assert.equal(statusRes.status, 200);
    const statusJson = await statusRes.json();
    assert.equal(statusJson.status, 'finished');
    assert.ok(statusJson.license_key && statusJson.license_key.startsWith('KEY-'));
    assert.ok(statusJson.download_url && statusJson.download_url.includes('uploads/kit.zip'));

    const vendorJwt = await createAuthJwt({ id: 'usr_a', email: 'seller-a@example.com', role: 'vendor' }, env.JWT_SECRET);
    const wdRes1 = await worker.fetch(
      new Request('https://nexusbyte.de5.net/api/withdraw', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${vendorJwt}` },
        body: JSON.stringify({ amount_to_withdraw: 50 }),
      }),
      env,
    );
    assert.equal(wdRes1.status, 502);
    const wdJson1 = await wdRes1.json();
    assert.equal(wdJson1.status, 'pending_verification');
    assert.equal(wdJson1.batchId, 'batch_999');

    // Seller balance must NOT be restored when batchId already exists
    const sellerAfterFail = db.sqlite.prepare("SELECT balance_cents FROM sellers WHERE id = 'usr_a'").get();
    assert.equal(sellerAfterFail.balance_cents, 4500);

    const retryRes = await worker.fetch(
      new Request(`https://nexusbyte.de5.net/api/withdraw/${encodeURIComponent(wdJson1.id)}/retry-verify`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${vendorJwt}` },
      }),
      env,
    );
    assert.equal(retryRes.status, 200);
    const retryJson = await retryRes.json();
    assert.equal(retryJson.status, 'processing');
    assert.ok(base32ToBytesTest(env.NOWPAYMENTS_TOTP_SECRET).length === 10);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('Staging Flow B (merchant_direct 0%): NOWPayments & Cryptomus direct webhooks settle idempotently without platform balance credit', async () => {
  const db = createTestD1FromSchema();
  const encKey = 'test-aes-master-key-32-chars-ok!';
  const env = {
    DB: db,
    ENVIRONMENT: 'production',
    ALLOW_DEV_SANDBOX: 'false',
    APP_DOMAIN: 'nexusbyte.de5.net',
    JWT_SECRET: 'test-jwt-secret-stage-b',
    GATEWAY_ENCRYPTION_KEY: encKey,
  };

  const npMerchantKey = 'np_merchant_secret_key';
  const cryptomusCreds = 'merch_uuid_direct:cryptomus_secret_key';
  const npEnc = await encryptGatewayApiKey(npMerchantKey, encKey);
  const cmEnc = await encryptGatewayApiKey(cryptomusCreds, encKey);

  const futureIso = new Date(Date.now() + 86_400_000).toISOString();
  db.sqlite.prepare(
    "INSERT INTO users (id, email, role, display_name) VALUES ('usr_np', 'np@example.com', 'vendor', 'NP Direct'), ('usr_cm', 'cm@example.com', 'vendor', 'CM Direct')",
  ).run();
  db.sqlite.prepare(
    `INSERT INTO sellers (id, display_name, wallet_address, balance_cents, is_trusted, plan, plan_expires_at, grace_until)
     VALUES ('usr_np', 'NP Direct', '0x742d35Cc6634C0532925a3b844Bc454e4438f44e', 0, 1, 'pro', ?, ?),
            ('usr_cm', 'CM Direct', '0x742d35Cc6634C0532925a3b844Bc454e4438f44e', 0, 1, 'pro', ?, ?)`,
  ).run(futureIso, futureIso, futureIso, futureIso);

  db.sqlite.prepare(
    `INSERT INTO stores (id, owner_id, name, slug, gateway, wallet_address, gateway_api_key_enc)
     VALUES ('str_np', 'usr_np', 'NP Store', 'npstore', 'nowpayments', '0x742d35Cc6634C0532925a3b844Bc454e4438f44e', ?),
            ('str_cm', 'usr_cm', 'CM Store', 'cmstore', 'cryptomus', '0x742d35Cc6634C0532925a3b844Bc454e4438f44e', ?)`,
  ).run(npEnc, cmEnc);

  db.sqlite.prepare(
    `INSERT INTO products (id, seller_id, store_id, title, slug, tagline, description, category, price_cents, b2_file_key, file_name, file_size, delivery_type, version, status, is_active)
     VALUES ('prod_np', 'usr_np', 'str_np', 'Direct NP Key', 'direct-np-key', 'T', 'D', 'Keys', 5000, '', 'license.txt', '0 KB', 'license_key', '1.0', 'published', 1),
            ('prod_cm', 'usr_cm', 'str_cm', 'Direct CM Key', 'direct-cm-key', 'T', 'D', 'Keys', 3500, '', 'license.txt', '0 KB', 'license_key', '1.0', 'published', 1)`,
  ).run();

  const origFetch = globalThis.fetch;
  let capturedNpIpnUrl = '';
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.includes('api.nowpayments.io/v1/invoice')) {
      const parsed = JSON.parse(String(init?.body || '{}'));
      capturedNpIpnUrl = parsed.ipn_callback_url;
      return new Response(JSON.stringify({ id: 'inv_np_dir', invoice_url: 'https://nowpayments.io/pay/dir' }), { status: 200 });
    }
    if (u.includes('api.cryptomus.com/v1/payment')) {
      return new Response(JSON.stringify({ state: 0, result: { uuid: 'cm_uuid_1', url: 'https://pay.cryptomus.com/pay/1' } }), { status: 200 });
    }
    return origFetch(url, init);
  };

  try {
    // 1) NOWPayments direct
    const createNp = await worker.fetch(
      new Request('https://nexusbyte.de5.net/api/create-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product_id: 'prod_np', buyer_email: 'buyer1@example.com' }),
      }),
      env,
    );
    assert.equal(createNp.status, 200);
    const npData = await createNp.json();
    assert.equal(npData.payment_mode, 'merchant_direct');
    assert.equal(npData.platform_fee_pct, 0);
    assert.equal(npData.gateway, 'nowpayments');
    assert.ok(capturedNpIpnUrl.endsWith('/api/webhooks/nowpayments/npstore'));

    const npWebhookPayload = {
      order_id: npData.order_id,
      payment_status: 'finished',
      price_amount: 50,
      pay_amount: 50,
      actually_paid: 50,
      pay_currency: 'usdttrc20',
    };
    const npRaw = JSON.stringify(npWebhookPayload);
    const npSig = await signNowPaymentsHmac(npWebhookPayload, npMerchantKey);

    const whNp1 = await worker.fetch(
      new Request('https://nexusbyte.de5.net/api/webhooks/nowpayments/npstore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-nowpayments-sig': npSig },
        body: npRaw,
      }),
      env,
    );
    assert.equal(whNp1.status, 200);

    // Idempotent replay
    const whNp2 = await worker.fetch(
      new Request('https://nexusbyte.de5.net/api/webhooks/nowpayments/npstore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-nowpayments-sig': npSig },
        body: npRaw,
      }),
      env,
    );
    assert.equal(whNp2.status, 200);

    const npSeller = db.sqlite.prepare("SELECT balance_cents FROM sellers WHERE id = 'usr_np'").get();
    assert.equal(npSeller.balance_cents, 0); // Direct payouts never inflate platform escrow
    const npKeys = db.sqlite.prepare('SELECT COUNT(*) AS cnt FROM license_keys WHERE order_id = ?').get(npData.order_id);
    assert.equal(npKeys.cnt, 1);

    // 2) Cryptomus direct
    const createCm = await worker.fetch(
      new Request('https://nexusbyte.de5.net/api/create-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product_id: 'prod_cm', buyer_email: 'buyer2@example.com' }),
      }),
      env,
    );
    assert.equal(createCm.status, 200);
    const cmData = await createCm.json();
    assert.equal(cmData.payment_mode, 'merchant_direct');
    assert.equal(cmData.platform_fee_pct, 0);
    assert.equal(cmData.gateway, 'cryptomus');

    const cmBodyNoSign = {
      order_id: cmData.order_id,
      status: 'paid',
      amount: '35.00',
      currency: 'USD',
      pay_currency: 'USDT',
    };
    const cmSign = md5Hex(utf8ToBase64(JSON.stringify(cmBodyNoSign)) + 'cryptomus_secret_key');
    const whCm = await worker.fetch(
      new Request('https://nexusbyte.de5.net/api/webhooks/cryptomus/cmstore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...cmBodyNoSign, sign: cmSign }),
      }),
      env,
    );
    assert.equal(whCm.status, 200);
    const cmTx = db.sqlite.prepare('SELECT status, license_key FROM transactions WHERE order_id = ?').get(cmData.order_id);
    assert.equal(cmTx.status, 'finished');
    assert.ok(cmTx.license_key && cmTx.license_key.startsWith('KEY-'));
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('Staging Flow C (billing IPN): Pro subscription activation and credit_batches top-up via signed IPN', async () => {
  const db = createTestD1FromSchema();
  const env = {
    DB: db,
    ENVIRONMENT: 'production',
    ALLOW_DEV_SANDBOX: 'false',
    APP_DOMAIN: 'nexusbyte.de5.net',
    JWT_SECRET: 'test-jwt-secret-stage-c',
    NOWPAYMENTS_IPN_SECRET: 'np_billing_ipn_secret',
  };

  db.sqlite.prepare(
    "INSERT INTO users (id, email, role, display_name) VALUES ('usr_b', 'bill@example.com', 'vendor', 'Billing Seller')",
  ).run();
  db.sqlite.prepare(
    "INSERT INTO sellers (id, display_name, wallet_address, balance_cents, plan) VALUES ('usr_b', 'Billing Seller', '0x742d35Cc6634C0532925a3b844Bc454e4438f44e', 0, 'free')",
  ).run();

  const proInvId = 'INV-PRO-TEST-1';
  const credInvId = 'INV-CRED-TEST-1';
  const nowIso = new Date().toISOString();
  db.sqlite.prepare(
    `INSERT INTO billing_invoices (id, seller_id, kind, amount_cents, status, invoice_url, access_token, created_at)
     VALUES (?, 'usr_b', 'pro_monthly', 1900, 'pending', 'https://np.io/pro', 'tok1', ?),
            (?, 'usr_b', 'credits_topup', 1000, 'pending', 'https://np.io/cred', 'tok2', ?)`,
  ).run(proInvId, nowIso, credInvId, nowIso);

  const proPayload = {
    order_id: proInvId,
    invoice_id: proInvId,
    payment_status: 'finished',
    price_amount: 19,
    pay_amount: 19,
    actually_paid: 19,
  };
  const proSig = await signNowPaymentsHmac(proPayload, env.NOWPAYMENTS_IPN_SECRET);
  const resPro = await worker.fetch(
    new Request('https://nexusbyte.de5.net/api/nowpayments-ipn', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-nowpayments-sig': proSig },
      body: JSON.stringify(proPayload),
    }),
    env,
  );
  assert.equal(resPro.status, 200);

  const credPayload = {
    order_id: credInvId,
    invoice_id: credInvId,
    payment_status: 'finished',
    price_amount: 10,
    pay_amount: 10,
    actually_paid: 10,
  };
  const credSig = await signNowPaymentsHmac(credPayload, env.NOWPAYMENTS_IPN_SECRET);
  const resCred = await worker.fetch(
    new Request('https://nexusbyte.de5.net/api/nowpayments-ipn', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-nowpayments-sig': credSig },
      body: JSON.stringify(credPayload),
    }),
    env,
  );
  assert.equal(resCred.status, 200);

  const seller = db.sqlite.prepare("SELECT plan, credits_cents, plan_expires_at, grace_until FROM sellers WHERE id = 'usr_b'").get();
  assert.equal(seller.plan, 'pro');
  assert.equal(seller.credits_cents, 1000);
  assert.ok(seller.plan_expires_at);
  assert.ok(seller.grace_until);

  const invRows = db.sqlite.prepare("SELECT status FROM billing_invoices WHERE seller_id = 'usr_b'").all();
  assert.deepEqual(invRows.map((r) => r.status), ['paid', 'paid']);
  const batchRow = db.sqlite.prepare("SELECT remaining_cents FROM credit_batches WHERE seller_id = 'usr_b'").get();
  assert.equal(batchRow.remaining_cents, 1000);
});

test('Admin audit logs, manual order/withdrawal resolution, and monitoring telemetry work end-to-end', async () => {
  const db = createTestD1FromSchema();
  const env = {
    DB: db,
    ENVIRONMENT: 'production',
    ALLOW_DEV_SANDBOX: 'false',
    APP_DOMAIN: 'nexusbyte.de5.net',
    JWT_SECRET: 'test-jwt-secret-admin-ops',
    RESEND_API_KEY: 're_test_key',
  };

  db.sqlite.prepare(
    "INSERT INTO users (id, email, role, display_name) VALUES ('usr_adm', 'admin@zenxusbay.test', 'admin', 'Admin'), ('usr_sel', 'sel@zenxusbay.test', 'vendor', 'Seller')"
  ).run();
  db.sqlite.prepare(
    "INSERT INTO sellers (id, display_name, wallet_address, balance_cents, is_trusted) VALUES ('usr_sel', 'Seller', '0x742d35Cc6634C0532925a3b844Bc454e4438f44e', 2000, 0)"
  ).run();
  db.sqlite.prepare(
    `INSERT INTO products (id, seller_id, title, slug, tagline, description, category, price_cents, b2_file_key, file_name, file_size, delivery_type, version, status, is_active)
     VALUES ('prod_m', 'usr_sel', 'Mod App', 'mod-app', 'T', 'D', 'Scripts', 4000, '', 'app.txt', '0 KB', 'license_key', '1.0', 'pending_review', 1)`
  ).run();
  db.sqlite.prepare(
    `INSERT INTO transactions (id, order_id, access_token, product_id, seller_id, buyer_email, total_cents, seller_share_cents, platform_share_cents, payment_mode, platform_fee_pct, pay_currency, status)
     VALUES ('inv_p1', 'ORD-PART-1', 'tok_p1', 'prod_m', 'usr_sel', 'buyer@test.dev', 4000, 3800, 200, 'platform_escrow', 5, 'usdcbase', 'partially_paid')`
  ).run();
  db.sqlite.prepare(
    `INSERT INTO withdrawals (id, seller_id, amount_cents, wallet_address, status)
     VALUES ('wd_stuck_1', 'usr_sel', 1500, '0x742d35Cc6634C0532925a3b844Bc454e4438f44e', 'pending_verification')`
  ).run();

  const adminJwt = await createAuthJwt({ id: 'usr_adm', email: 'admin@zenxusbay.test', role: 'admin' }, env.JWT_SECRET);

  // Trigger a Resend email failure during magic link request so monitoring records email_failure
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url).includes('api.resend.com/emails')) {
      return new Response('rate limit exceeded', { status: 429 });
    }
    return origFetch(url, init);
  };

  try {
    const mlRes = await worker.fetch(
      new Request('https://nexusbyte.de5.net/api/auth/request-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'buyer@test.dev' }),
      }),
      env,
    );
    assert.equal(mlRes.status, 500);

    // 1) Approve product -> audit logged
    const modRes = await worker.fetch(
      new Request('https://nexusbyte.de5.net/api/admin/products/prod_m/moderate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminJwt}` },
        body: JSON.stringify({ action: 'approve' }),
      }),
      env,
    );
    assert.equal(modRes.status, 200);

    // 2) Manually finish partially_paid order -> settles license & seller balance
    const ordRes = await worker.fetch(
      new Request('https://nexusbyte.de5.net/api/admin/orders/ORD-PART-1/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminJwt}` },
        body: JSON.stringify({ action: 'mark_finished', note: 'Verified on-chain tx' }),
      }),
      env,
    );
    assert.equal(ordRes.status, 200);
    const ordJson = await ordRes.json();
    assert.equal(ordJson.status, 'finished');

    // 3) Fail & refund stuck withdrawal -> restores 1500 cents to seller
    const wdRes = await worker.fetch(
      new Request('https://nexusbyte.de5.net/api/admin/withdrawals/wd_stuck_1/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminJwt}` },
        body: JSON.stringify({ action: 'fail_refund', note: 'Batch expired' }),
      }),
      env,
    );
    assert.equal(wdRes.status, 200);
    const sellerRow = db.sqlite.prepare("SELECT balance_cents FROM sellers WHERE id = 'usr_sel'").get();
    // 2000 initial + 3800 finished escrow order + 1500 refunded withdrawal = 7300
    assert.equal(sellerRow.balance_cents, 7300);

    // 4) Check /api/admin/monitoring
    const monRes = await worker.fetch(
      new Request('https://nexusbyte.de5.net/api/admin/monitoring', {
        headers: { Authorization: `Bearer ${adminJwt}` },
      }),
      env,
    );
    assert.equal(monRes.status, 200);
    const mon = await monRes.json();
    assert.ok(mon.summary.http5xx24h >= 1);
    assert.ok(mon.summary.emailFailures24h >= 1);
    assert.equal(mon.summary.stuckWithdrawals, 0);
    assert.ok(mon.auditLogs.length >= 3);
    assert.deepEqual(
      mon.auditLogs.slice(0, 3).map((a) => a.action),
      ['withdrawal.fail_refund', 'order.mark_finished', 'product.approve'],
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('Step 5: Product tiers/metadata, license key pool FIFO & revoke/reset, receipt metadata, invoice recreation, and disputes', async () => {
  const db = createTestD1FromSchema();
  const env = {
    DB: db,
    ENVIRONMENT: 'production',
    ALLOW_DEV_SANDBOX: 'false',
    APP_DOMAIN: 'nexusbyte.de5.net',
    JWT_SECRET: 'test-jwt-secret-step5',
    NOWPAYMENTS_API_KEY: 'np_test_key',
    NOWPAYMENTS_IPN_SECRET: 'np_test_ipn',
  };

  db.sqlite.prepare(
    `INSERT INTO users (id, email, role, display_name)
     VALUES ('usr_s5', 'seller5@zenxusbay.test', 'vendor', 'Seller Five'),
            ('usr_b5', 'buyer5@zenxusbay.test', 'buyer', 'Buyer Five'),
            ('usr_a5', 'admin5@zenxusbay.test', 'admin', 'Admin Five')`,
  ).run();
  db.sqlite.prepare(
    `INSERT INTO sellers (id, display_name, wallet_address, balance_cents, is_trusted)
     VALUES ('usr_s5', 'Seller Five', '0x742d35Cc6634C0532925a3b844Bc454e4438f44e', 0, 1)`,
  ).run();

  const sellerJwt = await createAuthJwt({ id: 'usr_s5', email: 'seller5@zenxusbay.test', role: 'vendor' }, env.JWT_SECRET);
  const buyerJwt = await createAuthJwt({ id: 'usr_b5', email: 'buyer5@zenxusbay.test', role: 'buyer' }, env.JWT_SECRET);
  const adminJwt = await createAuthJwt({ id: 'usr_a5', email: 'admin5@zenxusbay.test', role: 'admin' }, env.JWT_SECRET);

  // 1) Create license_key product with demoUrl, repoUrl, previewMediaUrl, and licenseTiers
  const createRes = await worker.fetch(
    new Request('https://nexusbyte.de5.net/api/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sellerJwt}` },
      body: JSON.stringify({
        title: 'Quantum CLI Suite',
        tagline: 'Enterprise automation toolkit',
        description: 'Full automation suite with tiered licensing.',
        category: 'CLI Tools',
        priceUSD: 25,
        deliveryType: 'license_key',
        version: '2.1.0',
        demoUrl: 'https://demo.zenxusbay.test/quantum',
        repoUrl: 'https://github.com/zenxusbay/quantum-cli',
        previewMediaUrl: 'https://cdn.zenxusbay.test/quantum-preview.mp4',
        licenseTiers: [
          { id: 'personal', name: 'Personal', priceUSD: 25, seats: 1 },
          { id: 'team', name: 'Team 5-Seat', priceUSD: 79, seats: 5 },
        ],
      }),
    }),
    env,
  );
  assert.equal(createRes.status, 201);
  const created = await createRes.json();
  const productId = created.product.id;
  assert.equal(created.product.demoUrl, 'https://demo.zenxusbay.test/quantum');
  assert.equal(created.product.repoUrl, 'https://github.com/zenxusbay/quantum-cli');
  assert.equal(created.product.previewMediaUrl, 'https://cdn.zenxusbay.test/quantum-preview.mp4');
  assert.equal(created.product.licenseTiers.length, 2);

  // 2) Import two pooled keys with maxActivations = 2
  const importRes = await worker.fetch(
    new Request(`https://nexusbyte.de5.net/api/vendor/products/${productId}/keys/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sellerJwt}` },
      body: JSON.stringify({
        keys: ['POOL-AAAA-1111', 'POOL-BBBB-2222'],
        maxActivations: 2,
      }),
    }),
    env,
  );
  assert.equal(importRes.status, 201);
  const importData = await importRes.json();
  assert.equal(importData.importedCount, 2);

  const origFetch = globalThis.fetch;
  let npSeq = 1;
  globalThis.fetch = async (url, init) => {
    if (String(url).includes('api.nowpayments.io/v1/invoice')) {
      const id = `np_inv_s5_${npSeq++}`;
      return new Response(
        JSON.stringify({ id, invoice_url: `https://nowpayments.io/payment/?iid=${id}` }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    if (String(url).includes('api.resend.com')) {
      return new Response(JSON.stringify({ id: 'email_mock' }), { status: 200 });
    }
    return origFetch(url, init);
  };

  try {
    // 3) Create Order 1 on 'team' tier ($79), confirm via IPN -> should receive POOL-AAAA-1111 (FIFO)
    const pay1Res = await worker.fetch(
      new Request('https://nexusbyte.de5.net/api/create-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_id: productId,
          tier_id: 'team',
          buyer_email: 'buyer5@zenxusbay.test',
          pay_currency: 'usdcbase',
        }),
      }),
      env,
    );
    assert.equal(pay1Res.status, 200);
    const pay1 = await pay1Res.json();
    assert.equal(pay1.amount, 79);
    assert.equal(pay1.tier_name, 'Team 5-Seat');

    const ipn1Payload = {
      order_id: pay1.order_id,
      invoice_id: pay1.invoice_id,
      payment_status: 'finished',
      price_amount: 79,
      pay_amount: 79,
      actually_paid: 79,
    };
    const ipn1Sig = await signNowPaymentsHmac(ipn1Payload, env.NOWPAYMENTS_IPN_SECRET);
    const ipn1Res = await worker.fetch(
      new Request('https://nexusbyte.de5.net/api/nowpayments-ipn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-nowpayments-sig': ipn1Sig },
        body: JSON.stringify(ipn1Payload),
      }),
      env,
    );
    assert.equal(ipn1Res.status, 200);

    // Verify enriched receipt status on Order 1
    const status1Res = await worker.fetch(
      new Request(
        `https://nexusbyte.de5.net/api/order-status?order_id=${encodeURIComponent(pay1.order_id)}&token=${encodeURIComponent(pay1.access_token)}`,
      ),
      env,
    );
    assert.equal(status1Res.status, 200);
    const status1 = await status1Res.json();
    assert.equal(status1.status, 'finished');
    assert.equal(status1.license_key, 'POOL-AAAA-1111');
    assert.equal(status1.tier_name, 'Team 5-Seat');
    assert.equal(status1.total_usd, 79);
    assert.equal(status1.product_title, 'Quantum CLI Suite');

    // Verify license activation & reset & revoke
    const verify1 = await worker.fetch(
      new Request('https://nexusbyte.de5.net/api/licenses/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ license_key: 'POOL-AAAA-1111', product_id: productId, increment_activation: true }),
      }),
      env,
    );
    assert.equal(verify1.status, 200);
    const verify1Json = await verify1.json();
    assert.equal(verify1Json.valid, true);
    assert.equal(verify1Json.activationsCount, 1);

    const keysListRes = await worker.fetch(
      new Request(`https://nexusbyte.de5.net/api/vendor/products/${productId}/keys`, {
        headers: { Authorization: `Bearer ${sellerJwt}` },
      }),
      env,
    );
    assert.equal(keysListRes.status, 200);
    const keysList = await keysListRes.json();
    const issuedRow = keysList.issued.find((k) => k.licenseKey === 'POOL-AAAA-1111');
    assert.ok(issuedRow);
    assert.equal(issuedRow.activationsCount, 1);
    assert.equal(issuedRow.maxActivations, 2);

    const resetRes = await worker.fetch(
      new Request(`https://nexusbyte.de5.net/api/vendor/keys/${issuedRow.id}/reset`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${sellerJwt}` },
      }),
      env,
    );
    assert.equal(resetRes.status, 200);
    const postResetRow = db.sqlite.prepare('SELECT activations_count FROM license_keys WHERE id = ?').get(issuedRow.id);
    assert.equal(postResetRow.activations_count, 0);

    const revokeRes = await worker.fetch(
      new Request(`https://nexusbyte.de5.net/api/vendor/keys/${issuedRow.id}/revoke`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${sellerJwt}` },
      }),
      env,
    );
    assert.equal(revokeRes.status, 200);

    const verifyAfterRevoke = await worker.fetch(
      new Request('https://nexusbyte.de5.net/api/licenses/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ license_key: 'POOL-AAAA-1111', product_id: productId, increment_activation: true }),
      }),
      env,
    );
    assert.equal(verifyAfterRevoke.status, 200);
    const verifyAfterRevokeJson = await verifyAfterRevoke.json();
    assert.equal(verifyAfterRevokeJson.valid, false);
    assert.equal(verifyAfterRevokeJson.status, 'revoked');

    // 4) Open a dispute on Order 1 as the buyer, confirm it appears on /api/orders/my, and resolve as admin
    const disputeRes = await worker.fetch(
      new Request(`https://nexusbyte.de5.net/api/orders/${pay1.order_id}/dispute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${buyerJwt}` },
        body: JSON.stringify({ reason: 'not_as_described', details: 'Missing team seat allocation.' }),
      }),
      env,
    );
    assert.equal(disputeRes.status, 201);
    const disputeJson = await disputeRes.json();
    assert.ok(disputeJson.id);

    const resolveDisputeRes = await worker.fetch(
      new Request(`https://nexusbyte.de5.net/api/admin/reports/${disputeJson.id}/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminJwt}` },
        body: JSON.stringify({ status: 'resolved', resolutionNotes: 'Seller replenished seats.' }),
      }),
      env,
    );
    assert.equal(resolveDisputeRes.status, 200);

    // 5) Create an expired order, recreate its invoice, then finish two more orders (1 from pool, 1 fallback)
    const pay2Res = await worker.fetch(
      new Request('https://nexusbyte.de5.net/api/create-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_id: productId,
          tier_id: 'personal',
          buyer_email: 'buyer5@zenxusbay.test',
          pay_currency: 'usdcbase',
        }),
      }),
      env,
    );
    assert.equal(pay2Res.status, 200);
    const pay2 = await pay2Res.json();
    db.sqlite.prepare("UPDATE transactions SET status = 'expired' WHERE order_id = ?").run(pay2.order_id);

    const myOrdersBeforeRecreateRes = await worker.fetch(
      new Request('https://nexusbyte.de5.net/api/orders/my', {
        headers: { Authorization: `Bearer ${buyerJwt}` },
      }),
      env,
    );
    assert.equal(myOrdersBeforeRecreateRes.status, 200);
    const myOrders = await myOrdersBeforeRecreateRes.json();
    const order1Row = myOrders.orders.find((o) => o.id === pay1.order_id);
    assert.ok(order1Row);
    assert.equal(order1Row.tierName, 'Team 5-Seat');
    assert.equal(order1Row.dispute?.resolutionNotes, 'Seller replenished seats.');
    assert.ok(myOrders.orders.some((o) => o.id === pay2.order_id && o.status === 'expired'));

    const recreateRes = await worker.fetch(
      new Request(`https://nexusbyte.de5.net/api/orders/${pay2.order_id}/recreate-invoice`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${buyerJwt}` },
      }),
      env,
    );
    assert.equal(recreateRes.status, 200);
    const recreated = await recreateRes.json();
    assert.equal(recreated.order_id, pay2.order_id);
    assert.notEqual(recreated.invoice_id, pay2.invoice_id);
    assert.equal(recreated.amount, 25);

    // Settle recreated order -> gets POOL-BBBB-2222; settle one more -> pool empty so gets random KEY-
    const ipn2Payload = {
      order_id: recreated.order_id,
      invoice_id: recreated.invoice_id,
      payment_status: 'finished',
      price_amount: 25,
      pay_amount: 25,
      actually_paid: 25,
    };
    const ipn2Sig = await signNowPaymentsHmac(ipn2Payload, env.NOWPAYMENTS_IPN_SECRET);
    await worker.fetch(
      new Request('https://nexusbyte.de5.net/api/nowpayments-ipn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-nowpayments-sig': ipn2Sig },
        body: JSON.stringify(ipn2Payload),
      }),
      env,
    );
    const tx2 = db.sqlite.prepare('SELECT license_key FROM transactions WHERE order_id = ?').get(recreated.order_id);
    assert.equal(tx2.license_key, 'POOL-BBBB-2222');

    const pay3Res = await worker.fetch(
      new Request('https://nexusbyte.de5.net/api/create-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_id: productId,
          buyer_email: 'buyer5@zenxusbay.test',
          pay_currency: 'usdcbase',
        }),
      }),
      env,
    );
    const pay3 = await pay3Res.json();
    const ipn3Payload = {
      order_id: pay3.order_id,
      invoice_id: pay3.invoice_id,
      payment_status: 'finished',
      price_amount: 25,
      pay_amount: 25,
      actually_paid: 25,
    };
    const ipn3Sig = await signNowPaymentsHmac(ipn3Payload, env.NOWPAYMENTS_IPN_SECRET);
    await worker.fetch(
      new Request('https://nexusbyte.de5.net/api/nowpayments-ipn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-nowpayments-sig': ipn3Sig },
        body: JSON.stringify(ipn3Payload),
      }),
      env,
    );
    const tx3 = db.sqlite.prepare('SELECT license_key FROM transactions WHERE order_id = ?').get(pay3.order_id);
    assert.ok(tx3.license_key && tx3.license_key.startsWith('KEY-'));
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('Step 6: Promo codes, product version archives + quota, CSV export neutralization, and draft storefront preview', async () => {
  const db = createTestD1FromSchema();
  const deletedB2Keys = [];
  const env = {
    DB: db,
    ENVIRONMENT: 'production',
    ALLOW_DEV_SANDBOX: 'false',
    APP_DOMAIN: 'nexusbyte.de5.net',
    JWT_SECRET: 'test-jwt-secret-step6',
    NOWPAYMENTS_API_KEY: 'np_test_key',
    NOWPAYMENTS_IPN_SECRET: 'step6_ipn_secret',
    B2_BUCKET_NAME: 'step6-bucket',
    B2_ENDPOINT: 'https://s3.us-west-004.backblazeb2.com',
    B2_REGION: 'us-west-004',
    B2_KEY_ID: 'step6-key',
    B2_APP_KEY: 'step6-app-key',
  };

  const now = new Date().toISOString();
  db.sqlite.prepare(
    `INSERT INTO users (id, email, role, display_name, created_at)
     VALUES ('seller_step6', 'seller6@zenxusbay.test', 'vendor', 'Seller Six', ?),
            ('buyer_step6', 'buyer6@zenxusbay.test', 'buyer', 'Buyer Six', ?)`
  ).run(now, now);
  db.sqlite.prepare(
    `INSERT INTO sellers (id, display_name, wallet_address, balance_cents, is_trusted, plan, created_at)
     VALUES ('seller_step6', '=SellerSix()', '0x1234567890abcdef1234567890abcdef12345678', 0, 1, 'pro', ?)`
  ).run(now);

  const sellerJwt = await createAuthJwt({ id: 'seller_step6', role: 'vendor', email: 'seller6@zenxusbay.test' }, env.JWT_SECRET);
  const buyerJwt = await createAuthJwt({ id: 'buyer_step6', role: 'buyer', email: 'buyer6@zenxusbay.test' }, env.JWT_SECRET);

  // Create storefront with unpublished draft doc_json
  const createStoreRes = await worker.fetch(
    new Request('https://nexusbyte.de5.net/api/stores', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sellerJwt}` },
      body: JSON.stringify({
        name: 'Six Studio',
        slug: 'six-studio',
        walletAddress: '0x742d35Cc6634C0532925a3b844Bc454e4438f44e',
        themeConfig: { heroTitle: 'Published Hero Title' },
      }),
    }),
    env
  );
  assert.equal(createStoreRes.status, 201);
  const createStoreJson = await createStoreRes.json();
  const assertPaymentConfigShape = (storeObj) => {
    assert.ok(storeObj && typeof storeObj === 'object', 'store object must be present');
    assert.ok(storeObj.paymentConfig && typeof storeObj.paymentConfig === 'object', 'store.paymentConfig must be present');
    assert.equal(storeObj.paymentConfig.gateway, 'nowpayments');
    assert.equal(storeObj.paymentConfig.walletAddress, '0x742d35Cc6634C0532925a3b844Bc454e4438f44e');
    assert.equal(typeof storeObj.paymentConfig.apiKeyMasked, 'string');
    assert.equal(storeObj.paymentConfig.hasApiKey, false);
    assert.equal(storeObj.paymentConfig.preferredCurrency, 'USDT');
  };
  assertPaymentConfigShape(createStoreJson.store);

  const getVendorStoreRes = await worker.fetch(
    new Request('https://nexusbyte.de5.net/api/vendor/store', {
      headers: { Authorization: `Bearer ${sellerJwt}` },
    }),
    env
  );
  assert.equal(getVendorStoreRes.status, 200);
  const getVendorStoreJson = await getVendorStoreRes.json();
  assertPaymentConfigShape(getVendorStoreJson.store);

  const authMeRes = await worker.fetch(
    new Request('https://nexusbyte.de5.net/api/auth/me', {
      headers: { Authorization: `Bearer ${sellerJwt}` },
    }),
    env
  );
  assert.equal(authMeRes.status, 200);
  const authMeJson = await authMeRes.json();
  assertPaymentConfigShape(authMeJson.store);
  const draftDoc = buildCanonicalStoreDoc('dev-saas', { name: 'Six Studio', slug: 'six-studio' }, []);
  draftDoc.hero.headline = 'UNPUBLISHED DRAFT HERO V2';
  draftDoc.hero.subtitle = 'Draft only subtitle';
  db.sqlite.prepare('UPDATE storefront_builds SET doc_json = ?, updated_at = ? WHERE store_slug = ?').run(
    JSON.stringify(draftDoc),
    now,
    'six-studio'
  );

  // Stub fetch for B2 HEAD & DELETE, NOWPayments invoice, and Resend email
  const origFetch = globalThis.fetch;
  let npSeq = 1;
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    const m = (init?.method || 'GET').toUpperCase();
    if (u.includes('api.nowpayments.io/v1/invoice')) {
      const id = `np_inv_s6_${npSeq++}`;
      return new Response(
        JSON.stringify({ id, invoice_url: `https://nowpayments.io/payment/?iid=${id}` }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (u.includes('api.resend.com')) {
      return new Response(JSON.stringify({ id: 'email_mock' }), { status: 200 });
    }
    if (u.includes('backblazeb2.com')) {
      if (m === 'HEAD') {
        return new Response(null, { status: 200, headers: { 'content-length': '1500' } });
      }
      if (m === 'DELETE') {
        deletedB2Keys.push(u);
        return new Response(null, { status: 204 });
      }
      return new Response('ok', { status: 200 });
    }
    return origFetch(url, init);
  };

  try {
    // 1) Publish v1.0.0 product (size 1500 bytes), then update to v2.0.0 (another 1500 bytes)
    const createProdRes = await worker.fetch(
      new Request('https://nexusbyte.de5.net/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sellerJwt}` },
        body: JSON.stringify({
          title: '=SUM(1,2) Suite',
          tagline: 'Archived release test',
          description: 'Full step 6 product',
          priceUSD: 40,
          category: 'Scripts & Code',
          deliveryType: 'file',
          version: 'v1.0.0',
          b2_file_key: 'products/seller_step6/suite-v1.zip',
          fileInfo: { fileName: 'suite-v1.zip', fileSize: '1.5 KB', format: 'ZIP' },
        }),
      }),
      env
    );
    assert.equal(createProdRes.status, 201);
    const prodJson = await createProdRes.json();
    const productId = prodJson.product.id;

    const updateProdRes = await worker.fetch(
      new Request(`https://nexusbyte.de5.net/api/products/${productId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sellerJwt}` },
        body: JSON.stringify({
          version: 'v2.0.0',
          b2_file_key: 'products/seller_step6/suite-v2.zip',
          fileInfo: { fileName: 'suite-v2.zip', fileSize: '1.5 KB', format: 'ZIP' },
          changelog: [{ version: 'v2.0.0', date: '2026-12-01', changes: ['Added cluster support'] }],
        }),
      }),
      env
    );
    assert.equal(updateProdRes.status, 200);
    // Outgoing v1 object must NOT be deleted from B2
    assert.equal(deletedB2Keys.length, 0);

    const archivedVersions = db.sqlite
      .prepare('SELECT * FROM product_versions WHERE product_id = ?')
      .all(productId);
    assert.equal(archivedVersions.length, 1);
    assert.equal(archivedVersions[0].version, 'v1.0.0');
    assert.equal(archivedVersions[0].b2_file_key, 'products/seller_step6/suite-v1.zip');

    // Storage usage must include active (1500) + archived (1500) = 3000 bytes
    const billingRes = await worker.fetch(
      new Request('https://nexusbyte.de5.net/api/vendor/billing', {
        headers: { Authorization: `Bearer ${sellerJwt}` },
      }),
      env
    );
    assert.equal(billingRes.status, 200);
    const billingJson = await billingRes.json();
    assert.equal(billingJson.storageUsedBytes, 3000);

    // 2) Promo CRUD, validate, and checkout usage limit enforcement (maxUses = 1)
    const createPromoRes = await worker.fetch(
      new Request('https://nexusbyte.de5.net/api/vendor/promos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sellerJwt}` },
        body: JSON.stringify({ code: 'LAUNCH25', discountPct: 25, productId, maxUses: 1 }),
      }),
      env
    );
    assert.equal(createPromoRes.status, 201);
    const promoCreated = await createPromoRes.json();
    const promoId = promoCreated.promo.id;

    const listPromosRes = await worker.fetch(
      new Request('https://nexusbyte.de5.net/api/vendor/promos', {
        headers: { Authorization: `Bearer ${sellerJwt}` },
      }),
      env
    );
    assert.equal(listPromosRes.status, 200);
    const promosList = await listPromosRes.json();
    assert.equal(promosList.promos.length, 1);

    const validateRes = await worker.fetch(
      new Request('https://nexusbyte.de5.net/api/promos/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product_id: productId, code: 'launch25' }),
      }),
      env
    );
    assert.equal(validateRes.status, 200);
    const valJson = await validateRes.json();
    assert.equal(valJson.valid, true);
    assert.equal(valJson.discountUSD, 10);
    assert.equal(valJson.finalPriceUSD, 30);

    // Checkout 1 consumes the single allowed use -> total_usd = 30
    const pay1Res = await worker.fetch(
      new Request('https://nexusbyte.de5.net/api/create-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_id: productId,
          buyer_email: 'buyer6@zenxusbay.test',
          pay_currency: 'usdcbase',
          promo_code: 'LAUNCH25',
        }),
      }),
      env
    );
    assert.equal(pay1Res.status, 200);
    const pay1 = await pay1Res.json();
    assert.equal(pay1.promo_code, 'LAUNCH25');
    assert.equal(pay1.discount_usd, 10);
    assert.equal(pay1.amount, 30);

    // Checkout 2 with exhausted LAUNCH25 returns 409
    const pay2FailRes = await worker.fetch(
      new Request('https://nexusbyte.de5.net/api/create-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_id: productId,
          buyer_email: 'buyer6@zenxusbay.test',
          pay_currency: 'usdcbase',
          promo_code: 'LAUNCH25',
        }),
      }),
      env
    );
    assert.equal(pay2FailRes.status, 409);

    // Version download must reject unpaid order with 403
    const verDownloadUnpaid = await worker.fetch(
      new Request(
        `https://nexusbyte.de5.net/api/orders/${pay1.order_id}/versions/${archivedVersions[0].id}/download?format=json`,
        { headers: { Authorization: `Bearer ${buyerJwt}` } }
      ),
      env
    );
    assert.equal(verDownloadUnpaid.status, 403);

    // Settle Order 1 -> verify archived version download & myOrders versions array
    const ipnPayload = {
      order_id: pay1.order_id,
      invoice_id: pay1.invoice_id,
      payment_status: 'finished',
      price_amount: 30,
      pay_amount: 30,
      actually_paid: 30,
    };
    const ipnSig = await signNowPaymentsHmac(ipnPayload, env.NOWPAYMENTS_IPN_SECRET);
    const ipnRes = await worker.fetch(
      new Request('https://nexusbyte.de5.net/api/nowpayments-ipn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-nowpayments-sig': ipnSig },
        body: JSON.stringify(ipnPayload),
      }),
      env
    );
    assert.equal(ipnRes.status, 200);

    const verDownloadPaid = await worker.fetch(
      new Request(
        `https://nexusbyte.de5.net/api/orders/${pay1.order_id}/versions/${archivedVersions[0].id}/download?format=json`,
        { headers: { Authorization: `Bearer ${buyerJwt}` } }
      ),
      env
    );
    assert.equal(verDownloadPaid.status, 200);
    const verJson = await verDownloadPaid.json();
    assert.equal(verJson.version, 'v1.0.0');
    assert.ok(String(verJson.downloadUrl).includes('suite-v1.zip'));

    // Delete promo code
    const delPromoRes = await worker.fetch(
      new Request(`https://nexusbyte.de5.net/api/vendor/promos/${promoId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${sellerJwt}` },
      }),
      env
    );
    assert.equal(delPromoRes.status, 200);

    // 3) Vendor CSV export verifies Excel formula injection neutralization
    const csvRes = await worker.fetch(
      new Request('https://nexusbyte.de5.net/api/vendor/export/orders.csv', {
        headers: { Authorization: `Bearer ${sellerJwt}` },
      }),
      env
    );
    assert.equal(csvRes.status, 200);
    assert.ok(csvRes.headers.get('content-type').includes('text/csv'));
    const csvText = await csvRes.text();
    assert.ok(csvText.includes("'=SUM(1,2) Suite"));
    assert.ok(csvText.includes('LAUNCH25'));

    // 4) Storefront draft preview endpoint & gated route
    const draftLinkRes = await worker.fetch(
      new Request('https://nexusbyte.de5.net/api/vendor/store/draft-preview', {
        headers: { Authorization: `Bearer ${sellerJwt}` },
      }),
      env
    );
    assert.equal(draftLinkRes.status, 200);
    const draftLinkJson = await draftLinkRes.json();
    assert.ok(draftLinkJson.previewUrl);

    const draftPageRes = await worker.fetch(
      new Request(`https://nexusbyte.de5.net${draftLinkJson.previewUrl}`),
      env
    );
    assert.equal(draftPageRes.status, 200);
    assert.equal(draftPageRes.headers.get('cache-control'), 'no-store');
    const draftHtml = await draftPageRes.text();
    assert.ok(draftHtml.includes('UNPUBLISHED DRAFT HERO V2'));

    const invalidDraftRes = await worker.fetch(
      new Request('https://nexusbyte.de5.net/s/six-studio?preview=draft&token=invalid.jwt.token'),
      env
    );
    assert.equal(invalidDraftRes.status, 403);
  } finally {
    globalThis.fetch = origFetch;
  }
});



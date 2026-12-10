import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAiCostCents,
  checkSlidingRateLimit,
  checkStorageQuotaLimits,
  computeSellerPlanLifecycleTransition,
  decryptGatewayApiKey,
  encryptGatewayApiKey,
  EXTRA_STORAGE_PACK_BYTES,
  FREE_STORAGE_QUOTA_BYTES,
  getSellerStorageQuotaBytes,
  hasB2StorageConfig,
  hasNowPaymentsCheckoutConfig,
  hasNowPaymentsIpnConfig,
  hasNowPaymentsPayoutConfig,
  isDevSandboxEnabled,
  isSellerProActive,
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


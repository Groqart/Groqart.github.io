import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkSlidingRateLimit,
  hasB2StorageConfig,
  hasNowPaymentsCheckoutConfig,
  hasNowPaymentsIpnConfig,
  hasNowPaymentsPayoutConfig,
  isDevSandboxEnabled,
  maskBackendError,
  resolveCorsOrigin,
  verifyDomainDnsRecords,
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

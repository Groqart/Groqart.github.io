import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAiCostCents,
  checkBoundedRateLimit,
  maskWorkerError,
  parseAiMarkupMultiplier,
  resolveBuilderCorsOrigin,
  resolveOpenRouterPlatformModel,
  shouldUseLocalDraftOverServer,
  stripRuntimeConfigFromDoc,
  validateSafeAiBaseUrl,
} from './workerSecurity.ts';

test('validateSafeAiBaseUrl blocks SSRF targets and non-HTTPS schemes', () => {
  assert.deepEqual(validateSafeAiBaseUrl(undefined), {
    ok: true,
    url: 'https://api.openai.com/v1',
  });
  assert.deepEqual(validateSafeAiBaseUrl('https://api.together.xyz/v1/'), {
    ok: true,
    url: 'https://api.together.xyz/v1',
  });

  for (const bad of [
    'http://api.openai.com/v1',
    'https://localhost:3000/v1',
    'https://127.0.0.1/v1',
    'https://169.254.169.254/latest/meta-data',
    'https://10.0.0.5/v1',
    'https://192.168.1.10/v1',
    'https://user:pass@api.openai.com/v1',
    'not-a-url',
  ]) {
    const res = validateSafeAiBaseUrl(bad);
    assert.equal(res.ok, false, `Expected ${bad} to be rejected`);
  }
});

test('resolveBuilderCorsOrigin gates localhost and preview origins in production', () => {
  const prodEnv = {
    APP_DOMAIN: 'nexusbyte.de5.net',
    ALLOWED_ORIGIN: 'https://nexusbyte.de5.net',
    ALLOW_DEV_ORIGINS: 'false',
    ENVIRONMENT: 'production',
  };

  assert.deepEqual(resolveBuilderCorsOrigin('https://cybercode.nexusbyte.de5.net', prodEnv), {
    allowOrigin: 'https://cybercode.nexusbyte.de5.net',
    matchedRequestOrigin: true,
  });
  assert.deepEqual(resolveBuilderCorsOrigin('http://localhost:3000', prodEnv), {
    allowOrigin: 'https://nexusbyte.de5.net',
    matchedRequestOrigin: false,
  });
  assert.deepEqual(resolveBuilderCorsOrigin('https://evil-app.pages.dev', prodEnv), {
    allowOrigin: 'https://nexusbyte.de5.net',
    matchedRequestOrigin: false,
  });

  const devEnv = { ...prodEnv, ALLOW_DEV_ORIGINS: 'true' };
  assert.deepEqual(resolveBuilderCorsOrigin('http://localhost:3000', devEnv), {
    allowOrigin: 'http://localhost:3000',
    matchedRequestOrigin: true,
  });
});

test('checkBoundedRateLimit enforces cap and bounds map size', () => {
  const store = new Map<string, number[]>();
  const t0 = 1_700_000_000_000;
  for (let i = 0; i < 3; i++) {
    assert.equal(checkBoundedRateLimit(store, 'usr_1', { maxRequests: 3, windowMs: 1000, now: t0 }).allowed, true);
  }
  const blocked = checkBoundedRateLimit(store, 'usr_1', { maxRequests: 3, windowMs: 1000, now: t0 + 100 });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.retryAfterSec, 1);

  for (let i = 0; i < 20; i++) {
    checkBoundedRateLimit(store, `other_${i}`, { maxRequests: 3, windowMs: 1000, maxEntries: 5, now: t0 + 2000 });
  }
  assert.ok(store.size <= 6);
});

test('shouldUseLocalDraftOverServer prevents stale localStorage drafts from clobbering newer D1 docs', () => {
  assert.equal(shouldUseLocalDraftOverServer('2026-12-08T10:00:00.000Z', '2026-12-08T12:00:00.000Z'), false);
  assert.equal(shouldUseLocalDraftOverServer('2026-12-08T14:00:00.000Z', '2026-12-08T12:00:00.000Z'), true);
  assert.equal(shouldUseLocalDraftOverServer(undefined, '2026-12-08T12:00:00.000Z'), false);
});

test('maskWorkerError hides internal details outside development', () => {
  const err = new Error('D1 SQL syntax near SELECT');
  assert.equal(maskWorkerError(err, { ENVIRONMENT: 'production' }), 'Internal builder service error.');
  assert.equal(maskWorkerError(err, { ENVIRONMENT: 'development' }), 'D1 SQL syntax near SELECT');
});

test('builder OpenRouter cost calculation, model resolution, and runtime field stripping enforce boundaries', () => {
  assert.equal(parseAiMarkupMultiplier('3.0'), 3.0);
  assert.equal(parseAiMarkupMultiplier('0.5'), 2.0);
  assert.deepEqual(calculateAiCostCents({ costUsd: 0.02, markupMultiplier: 2 }), {
    costCents: 4,
    costSource: 'openrouter_usage',
  });
  assert.equal(resolveOpenRouterPlatformModel('gemini-2.5-flash', 'openai/gpt-4o-mini'), 'openai/gpt-4o-mini');
  assert.equal(resolveOpenRouterPlatformModel('anthropic/claude-3.5-sonnet', 'openai/gpt-4o-mini'), 'anthropic/claude-3.5-sonnet');

  const cleaned = stripRuntimeConfigFromDoc({
    storeName: 'Demo',
    plan: 'pro',
    graceUntil: '2026-12-31T00:00:00Z',
    customDomain: 'shop.example.com',
    gatewayApiKey: 'secret',
    nodes: {},
  });
  assert.equal(cleaned.storeName, 'Demo');
  assert.equal('plan' in cleaned, false);
  assert.equal('graceUntil' in cleaned, false);
  assert.equal('customDomain' in cleaned, false);
  assert.equal('gatewayApiKey' in cleaned, false);
});


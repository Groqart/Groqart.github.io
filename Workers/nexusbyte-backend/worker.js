import {
  calculateAiCostCents,
  checkSlidingRateLimit,
  checkStorageQuotaLimits,
  computeSellerPlanLifecycleTransition,
  CREDITS_TOPUP_PACKAGES_CENTS,
  CREDIT_EXPIRY_MS,
  decryptGatewayApiKey,
  deleteCloudflareCustomHostname,
  encryptGatewayApiKey,
  ensureCloudflareCustomHostname,
  EXTRA_STORAGE_PACK_CENTS,
  getAllowedOrigins,
  getSecurityHeaders,
  getSellerStorageQuotaBytes,
  hasB2StorageConfig,
  hasCloudflareSaasConfig,
  hasNowPaymentsCheckoutConfig,
  hasNowPaymentsIpnConfig,
  hasNowPaymentsPayoutConfig,
  isDevSandboxEnabled,
  isSellerProActive,
  isValidWorkerWallet,
  isWalletConnectEnabled,
  maskBackendError,
  maskSecretValue,
  md5Hex,
  parseAiMarkupMultiplier,
  parseCryptomusCredentials,
  PRO_GRACE_MS,
  PRO_MONTHLY_CENTS,
  PRO_YEARLY_CENTS,
  resolveCorsOrigin,
  resolvePaymentRouting,
  resolveSitemapOrigin,
  utf8ToBase64,
  validateGatewayWebhookAmount,
  validateSafeAiBaseUrl,
  verifyDomainDnsRecords,
  verifyStoreGatewayWebhookSignature,
} from './lib/productionGuards.mjs';
import {
  buildCanonicalStoreDoc,
  generateStandaloneHtmlBundle as generateCanonicalStorefrontHtml,
  mapDigitalProductRowToSku,
  sanitizeStorefrontHtml as sanitizeSharedStorefrontHtml,
} from '../shared/storefrontRenderer.mjs';

const USER_SELECT_COLS =
  'id, email, password_hash, wallet_address, telegram_id, oauth_providers_json, totp_secret, totp_enabled, role, display_name, created_at';
const SELLER_SELECT_COLS =
  'id, display_name, wallet_address, balance_cents, is_trusted, plan, plan_expires_at, grace_until, credits_cents, extra_storage_gb, created_at';
const EXTERNAL_FETCH_TIMEOUT_MS = 15_000;
const routeRateLimitMap = new Map();

async function applyRateLimit(request, env, routeKey, cors, maxRequests = 20, windowMs = 60_000) {
  const ip =
    String(request.headers.get('CF-Connecting-IP') || '')
      .split(',')[0]
      .trim() || 'unknown';
  const limitKey = `${routeKey}:${ip}`;

  const cfBinding = routeKey.startsWith('auth:')
    ? env?.AUTH_RATE_LIMITER
    : routeKey.startsWith('checkout:')
    ? env?.CHECKOUT_RATE_LIMITER
    : routeKey.startsWith('builder:')
    ? env?.BUILDER_AI_RATE_LIMITER
    : null;

  if (cfBinding && typeof cfBinding.limit === 'function') {
    try {
      const outcome = await cfBinding.limit({ key: limitKey });
      if (outcome && outcome.success === false) {
        return jsonResponse(
          { error: 'Too many requests. Please wait a moment and retry.' },
          429,
          { ...cors, 'Retry-After': '60' }
        );
      }
      return null;
    } catch {
      // Fall through to bounded sliding-window fallback if binding errors
    }
  }

  const rate = checkSlidingRateLimit(routeRateLimitMap, limitKey, {
    maxRequests,
    windowMs,
  });
  if (!rate.allowed) {
    return jsonResponse(
      { error: `Too many requests. Please retry in ${rate.retryAfterSec}s.` },
      429,
      { ...cors, 'Retry-After': String(rate.retryAfterSec) }
    );
  }
  return null;
}

function getAppDomain(env) {
  return String(env.APP_DOMAIN || 'nexusbyte.de5.net').trim().toLowerCase();
}

function getAllowedOriginsList(env) {
  return getAllowedOrigins(env);
}

function getSiteBase(request, env) {
  const appUrl = String(env.APP_URL || '').trim().replace(/\/+$/, '');
  if (appUrl) return appUrl;
  const list = getAllowedOriginsList(env);
  if (env.ALLOWED_ORIGIN && list[0]) return list[0];
  if (env.APP_DOMAIN) return `https://${getAppDomain(env)}`;
  if (request) {
    try {
      return new URL(request.url).origin;
    } catch {
      // ignore
    }
  }
  return list[0] || 'https://nexusbyte.de5.net';
}

function getCorsHeaders(request, env) {
  const origin = request.headers.get('Origin') || '';
  const { allowOrigin } = resolveCorsOrigin(origin, env);

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-marketplace-token',
    Vary: 'Origin',
  };
}

function jsonResponse(data, status = 200, corsHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      ...getSecurityHeaders(true),
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

function htmlResponse(html, status = 200, corsHeaders = {}) {
  return new Response(html, {
    status,
    headers: {
      ...corsHeaders,
      ...getSecurityHeaders(false),
      'Content-Type': 'text/html; charset=utf-8',
    },
  });
}

const EVM_ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_DELIVERY_TYPES = new Set(['file', 'license_key', 'both']);
const ALLOWED_PAY_CURRENCIES = new Set(['usdttrc20', 'usdtbsc', 'usdcbase', 'btc', 'eth', 'ltc', 'sol']);
const MAX_UPLOAD_BYTES = 500 * 1024 * 1024; // 500 MB

function centsToUsd(cents) {
  return Number((Number(cents || 0) / 100).toFixed(2));
}

function usdToCents(usd) {
  return Math.round(Number(usd || 0) * 100);
}

function formatFileSize(bytes) {
  const num = Number(bytes || 0);
  if (!Number.isFinite(num) || num <= 0) return 'Unknown';
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

function maskEmail(email) {
  const str = String(email || '').trim();
  const [local, domain] = str.split('@');
  if (!local || !domain) return '***';
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

function safeParseJsonArray(raw, fallback = []) {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function safeParseJsonObject(raw, fallback = null) {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function sanitizeRedirectPath(input) {
  if (typeof input !== 'string') return '/purchases';
  const trimmed = input.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/purchases';
  return trimmed;
}

function validateSellerB2Key(sellerId, key) {
  const k = String(key || '').trim();
  const expectedPrefix = `products/${sellerId}/`;
  if (!k.startsWith(expectedPrefix)) return false;
  if (k.includes('..') || k.includes('//') || k.includes('\\') || k.length <= expectedPrefix.length) {
    return false;
  }
  return true;
}

async function verifyTurnstileIfConfigured(request, body, env) {
  if (!env.CF_TURNSTILE_SECRET) return { ok: true };
  const token = String(body?.cf_turnstile_token || request.headers.get('cf-turnstile-response') || '').trim();
  if (!token) {
    return { ok: false, error: 'Human verification (Turnstile) token required' };
  }
  const form = new URLSearchParams({
    secret: env.CF_TURNSTILE_SECRET,
    response: token,
  });
  const ip = request.headers.get('CF-Connecting-IP');
  if (ip) form.set('remoteip', ip);

  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return { ok: false, error: 'Turnstile verification service error' };
  const data = await res.json();
  if (!data.success) return { ok: false, error: 'Turnstile verification failed' };
  return { ok: true };
}

export default {
  async fetch(request, env) {
    const cors = getCorsHeaders(request, env);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    const url = new URL(request.url);

    try {
      // Redirect /builder -> /builder/
      if (url.pathname === '/builder' && request.method === 'GET') {
        const target = new URL(`/builder/${url.search}`, url.origin);
        return Response.redirect(target.toString(), 302);
      }

      // Builder AI completion proxy (BYOK vs Platform Credits / OpenRouter)
      if (url.pathname === '/builder/api/ai/complete' && request.method === 'POST') {
        const limited = await applyRateLimit(request, env, 'builder:ai', cors, 20, 60_000);
        return limited || (await handleBuilderAiComplete(request, env, cors));
      }

      // Dynamic SEO Sitemap
      if ((url.pathname === '/api/sitemap.xml' || url.pathname === '/sitemap.xml') && request.method === 'GET') {
        return await handleSitemap(request, env, cors);
      }

      // Store Engine 2.0 Published & Draft Preview Storefront (/s/:slug or custom domain / subdomain)
      if (request.method === 'GET' && !url.pathname.startsWith('/api/') && !url.pathname.startsWith('/builder')) {
        const legacyBypass =
          url.searchParams.get('legacy') === '1' ||
          String(env.USE_LEGACY_STOREFRONT || '').toLowerCase() === 'true';
        if (!legacyBypass) {
          const draftOptions =
            url.searchParams.get('preview') === 'draft'
              ? { isDraftPreview: true, token: url.searchParams.get('token') || '' }
              : null;
          const standaloneMatch = url.pathname.match(/^\/s\/([a-z0-9-]+)\/?$/i);
          if (standaloneMatch) {
            const served = await handleServePublishedStorefront(
              standaloneMatch[1].toLowerCase(),
              env,
              draftOptions
            );
            if (served) return served;
          } else if (url.pathname === '/' || url.pathname === '') {
            const hostLookup = resolveStoreLookupFromHost(url.hostname, env);
            if (hostLookup) {
              const served = await handleServePublishedStorefront(hostLookup, env, draftOptions);
              if (served) return served;
            }
          }
        }
      }

      if (url.pathname === '/api/health' && request.method === 'GET') {
        let dbHealthy = false;
        try {
          await env.DB.prepare('SELECT 1 AS ok').first();
          dbHealthy = true;
        } catch {
          dbHealthy = false;
        }
        return jsonResponse(
          {
            ok: dbHealthy && Boolean(env.JWT_SECRET),
            service: 'nexusbyte-backend',
            environment: String(env.ENVIRONMENT || 'production'),
            checks: {
              db: dbHealthy,
              jwtConfigured: Boolean(env.JWT_SECRET),
              nowpaymentsCheckoutConfigured: hasNowPaymentsCheckoutConfig(env),
              nowpaymentsIpnConfigured: hasNowPaymentsIpnConfig(env),
              nowpaymentsPayoutConfigured: hasNowPaymentsPayoutConfig(env),
              b2StorageConfigured: hasB2StorageConfig(env),
            },
          },
          dbHealthy ? 200 : 503,
          cors
        );
      }

      // Auth (Magic Links + OAuth + Telegram + Web3 Wallet + Password + 2FA)
      if (url.pathname === '/api/auth/request-link' && request.method === 'POST') {
        return (await applyRateLimit(request, env, 'auth:magic', cors, 10, 60_000)) || (await handleAuthRequestLink(request, env, cors));
      }
      if (url.pathname === '/api/auth/verify' && request.method === 'POST') {
        return await handleAuthVerify(request, env, cors);
      }
      if (url.pathname === '/api/auth/me' && request.method === 'GET') {
        return await handleAuthMe(request, env, cors);
      }
      if (url.pathname.startsWith('/api/auth/oauth/') && url.pathname.endsWith('/start') && request.method === 'GET') {
        const provider = url.pathname.slice('/api/auth/oauth/'.length, -'/start'.length).toLowerCase();
        return await handleOAuthStart(provider, request, env, cors);
      }
      if (
        url.pathname.startsWith('/api/auth/oauth/') &&
        (url.pathname.endsWith('/callback') || url.pathname.endsWith('/callback/')) &&
        request.method === 'GET'
      ) {
        const cleanPath = url.pathname.endsWith('/') ? url.pathname.slice(0, -1) : url.pathname;
        const provider = cleanPath.slice('/api/auth/oauth/'.length, -'/callback'.length).toLowerCase();
        return await handleOAuthCallback(provider, request, env, cors);
      }
      if (url.pathname === '/api/auth/telegram' && request.method === 'POST') {
        return (await applyRateLimit(request, env, 'auth:telegram', cors, 20, 60_000)) || (await handleTelegramLogin(request, env, cors));
      }
      if (url.pathname === '/api/auth/wallet/nonce' && request.method === 'POST') {
        return (await applyRateLimit(request, env, 'auth:wallet-nonce', cors, 20, 60_000)) || (await handleWalletNonce(request, env, cors));
      }
      if (url.pathname === '/api/auth/wallet/verify' && request.method === 'POST') {
        return (await applyRateLimit(request, env, 'auth:wallet-verify', cors, 20, 60_000)) || (await handleWalletVerify(request, env, cors));
      }
      if (url.pathname === '/api/auth/login-password' && request.method === 'POST') {
        return (await applyRateLimit(request, env, 'auth:password', cors, 15, 60_000)) || (await handleLoginPassword(request, env, cors));
      }
      if (url.pathname === '/api/auth/verify-2fa' && request.method === 'POST') {
        return (await applyRateLimit(request, env, 'auth:verify-2fa', cors, 15, 60_000)) || (await handleVerify2fa(request, env, cors));
      }
      if (url.pathname === '/api/auth/security/link-email' && request.method === 'POST') {
        return await handleSecurityLinkEmail(request, env, cors);
      }
      if (url.pathname === '/api/auth/security/set-password' && request.method === 'POST') {
        return await handleSecuritySetPassword(request, env, cors);
      }
      if (url.pathname === '/api/auth/security/2fa/setup' && request.method === 'POST') {
        return await handleSecurity2faSetup(request, env, cors);
      }
      if (url.pathname === '/api/auth/security/2fa/confirm' && request.method === 'POST') {
        return await handleSecurity2faConfirm(request, env, cors);
      }
      if (url.pathname === '/api/auth/security/2fa/disable' && request.method === 'POST') {
        return await handleSecurity2faDisable(request, env, cors);
      }

      // Public Catalog & Product Detail
      if (url.pathname === '/api/products' && request.method === 'GET') {
        return await handleGetProducts(env, cors);
      }
      if (url.pathname.startsWith('/api/products/') && request.method === 'GET') {
        const id = decodeURIComponent(url.pathname.replace('/api/products/', ''));
        return await handleGetProductById(id, request, env, cors);
      }
      if (url.pathname === '/api/products' && request.method === 'POST') {
        return await handleCreateProduct(request, env, cors);
      }
      if (url.pathname.startsWith('/api/products/') && request.method === 'PATCH') {
        const id = decodeURIComponent(url.pathname.replace('/api/products/', ''));
        return await handleUpdateProduct(id, request, env, cors);
      }
      if (url.pathname.startsWith('/api/products/') && request.method === 'DELETE') {
        const id = decodeURIComponent(url.pathname.replace('/api/products/', ''));
        return await handleDeleteProduct(id, request, env, cors);
      }

      // Direct B2 Presigned PUT Upload (Seller JWT required)
      if (url.pathname === '/api/upload-url' && request.method === 'POST') {
        return await handleGetUploadUrl(request, env, cors);
      }

      // NOWPayments Checkout, Promos & IPN
      if (url.pathname === '/api/promos/validate' && request.method === 'POST') {
        return await handlePromoValidate(request, env, cors);
      }
      if (url.pathname === '/api/create-payment' && request.method === 'POST') {
        return (await applyRateLimit(request, env, 'checkout:create', cors, 20, 60_000)) || (await handleCreatePayment(request, env, cors));
      }
      if (url.pathname === '/api/nowpayments-ipn' && request.method === 'POST') {
        return await handleIPN(request, env);
      }

      // Order Status, Recreate Invoice, Version Downloads, Disputes & Buyer Library
      if (url.pathname === '/api/order-status' && request.method === 'GET') {
        return await handleOrderStatus(request, env, cors);
      }
      if (
        url.pathname.startsWith('/api/orders/') &&
        url.pathname.includes('/versions/') &&
        url.pathname.endsWith('/download') &&
        request.method === 'GET'
      ) {
        const inner = url.pathname.slice('/api/orders/'.length, -'/download'.length);
        const parts = inner.split('/versions/');
        if (parts.length === 2 && parts[0] && parts[1]) {
          return await handleDownloadOrderVersion(
            decodeURIComponent(parts[0]),
            decodeURIComponent(parts[1]),
            request,
            env,
            cors
          );
        }
      }
      if (url.pathname.startsWith('/api/orders/') && url.pathname.endsWith('/recreate-invoice') && request.method === 'POST') {
        const orderId = decodeURIComponent(url.pathname.slice('/api/orders/'.length, -'/recreate-invoice'.length));
        return await handleRecreateOrderInvoice(orderId, request, env, cors);
      }
      if (url.pathname.startsWith('/api/orders/') && url.pathname.endsWith('/dispute') && request.method === 'POST') {
        const orderId = decodeURIComponent(url.pathname.slice('/api/orders/'.length, -'/dispute'.length));
        return await handleCreateOrderDispute(orderId, request, env, cors);
      }
      if (url.pathname === '/api/orders/my' && request.method === 'GET') {
        return await handleMyOrders(request, env, cors);
      }

      // Trust Layer: Licenses Verification, Reviews, Reports
      if (url.pathname === '/api/licenses/verify' && request.method === 'POST') {
        return await handleVerifyLicense(request, env, cors);
      }
      if (url.pathname === '/api/reviews' && request.method === 'POST') {
        return await handleCreateReview(request, env, cors);
      }
      if (url.pathname === '/api/reports' && request.method === 'POST') {
        return await handleCreateReport(request, env, cors);
      }

      // Multi-Vendor Onboarding, Inventory, Keys, Promos, CSV Export, Stats, Withdrawals
      if (url.pathname === '/api/vendor/onboarding' && request.method === 'POST') {
        return await handleVendorOnboarding(request, env, cors);
      }
      if (url.pathname === '/api/vendor/products' && request.method === 'GET') {
        return await handleVendorProducts(request, env, cors);
      }
      if (url.pathname.startsWith('/api/vendor/products/') && url.pathname.endsWith('/keys/import') && request.method === 'POST') {
        const prodId = decodeURIComponent(url.pathname.slice('/api/vendor/products/'.length, -'/keys/import'.length));
        return await handleVendorImportKeys(prodId, request, env, cors);
      }
      if (url.pathname.startsWith('/api/vendor/products/') && url.pathname.endsWith('/keys') && request.method === 'GET') {
        const prodId = decodeURIComponent(url.pathname.slice('/api/vendor/products/'.length, -'/keys'.length));
        return await handleVendorGetProductKeys(prodId, request, env, cors);
      }
      if (url.pathname.startsWith('/api/vendor/keys/') && url.pathname.endsWith('/revoke') && request.method === 'POST') {
        const keyId = decodeURIComponent(url.pathname.slice('/api/vendor/keys/'.length, -'/revoke'.length));
        return await handleVendorRevokeKey(keyId, request, env, cors);
      }
      if (url.pathname.startsWith('/api/vendor/keys/') && url.pathname.endsWith('/reset') && request.method === 'POST') {
        const keyId = decodeURIComponent(url.pathname.slice('/api/vendor/keys/'.length, -'/reset'.length));
        return await handleVendorResetKeyActivations(keyId, request, env, cors);
      }
      if (url.pathname === '/api/vendor/promos' && request.method === 'GET') {
        return await handleVendorPromosList(request, env, cors);
      }
      if (url.pathname === '/api/vendor/promos' && request.method === 'POST') {
        return await handleVendorCreatePromo(request, env, cors);
      }
      if (url.pathname.startsWith('/api/vendor/promos/') && request.method === 'DELETE') {
        const promoId = decodeURIComponent(url.pathname.slice('/api/vendor/promos/'.length));
        return await handleVendorDeletePromo(promoId, request, env, cors);
      }
      if (url.pathname === '/api/vendor/export/orders.csv' && request.method === 'GET') {
        return await handleVendorExportOrdersCsv(request, env, cors);
      }
      if (url.pathname === '/api/vendor/stats' && request.method === 'GET') {
        return await handleVendorStats(request, env, cors);
      }
      if (url.pathname === '/api/vendor/billing' && request.method === 'GET') {
        return await handleVendorBilling(request, env, cors);
      }
      if (url.pathname === '/api/vendor/billing/pro-invoice' && request.method === 'POST') {
        return await handleCreateProInvoice(request, env, cors);
      }
      if (url.pathname === '/api/vendor/billing/credits-invoice' && request.method === 'POST') {
        return await handleCreateCreditsInvoice(request, env, cors);
      }
      if (url.pathname === '/api/vendor/billing/confirm-invoice' && request.method === 'POST') {
        return await handleConfirmBillingInvoice(request, env, cors);
      }
      if (url.pathname === '/api/vendor/billing/transfer-credits' && request.method === 'POST') {
        return await handleTransferEarningsToCredits(request, env, cors);
      }
      if (url.pathname === '/api/vendor/billing/storage-pack' && request.method === 'POST') {
        return await handleBuyStoragePack(request, env, cors);
      }
      if (url.pathname.startsWith('/api/webhooks/') && request.method === 'POST') {
        const segments = url.pathname.slice('/api/webhooks/'.length).split('/').filter(Boolean);
        if (segments.length !== 2) {
          return jsonResponse({ error: 'Expected /api/webhooks/:gateway/:storeSlug' }, 400, cors);
        }
        return await handleStoreGatewayWebhook(
          decodeURIComponent(segments[0]),
          decodeURIComponent(segments[1]),
          request,
          env,
          cors
        );
      }
      if (url.pathname === '/api/withdraw' && request.method === 'POST') {
        return await handleWithdraw(request, env, cors);
      }
      if (url.pathname.startsWith('/api/withdraw/') && url.pathname.endsWith('/retry-verify') && request.method === 'POST') {
        const id = decodeURIComponent(url.pathname.slice('/api/withdraw/'.length, -'/retry-verify'.length));
        return await handleRetryWithdrawVerify(id, request, env, cors);
      }

      // Admin Moderation, Audit, Monitoring & Manual Ops
      if (url.pathname === '/api/admin/overview' && request.method === 'GET') {
        return await handleAdminOverview(request, env, cors);
      }
      if (url.pathname === '/api/admin/monitoring' && request.method === 'GET') {
        return await handleAdminMonitoring(request, env, cors);
      }
      if (url.pathname.startsWith('/api/admin/products/') && url.pathname.endsWith('/moderate') && request.method === 'POST') {
        const id = decodeURIComponent(url.pathname.slice('/api/admin/products/'.length, -'/moderate'.length));
        return await handleAdminModerateProduct(id, request, env, cors);
      }
      if (url.pathname.startsWith('/api/admin/sellers/') && url.pathname.endsWith('/trust') && request.method === 'POST') {
        const id = decodeURIComponent(url.pathname.slice('/api/admin/sellers/'.length, -'/trust'.length));
        return await handleAdminSetSellerTrust(id, request, env, cors);
      }
      if (url.pathname.startsWith('/api/admin/reports/') && url.pathname.endsWith('/resolve') && request.method === 'POST') {
        const id = decodeURIComponent(url.pathname.slice('/api/admin/reports/'.length, -'/resolve'.length));
        return await handleAdminResolveReport(id, request, env, cors);
      }
      if (url.pathname.startsWith('/api/admin/orders/') && url.pathname.endsWith('/resolve') && request.method === 'POST') {
        const id = decodeURIComponent(url.pathname.slice('/api/admin/orders/'.length, -'/resolve'.length));
        return await handleAdminResolveOrder(id, request, env, cors);
      }
      if (url.pathname.startsWith('/api/admin/withdrawals/') && url.pathname.endsWith('/resolve') && request.method === 'POST') {
        const id = decodeURIComponent(url.pathname.slice('/api/admin/withdrawals/'.length, -'/resolve'.length));
        return await handleAdminResolveWithdrawal(id, request, env, cors);
      }

      // Dual-Mode Storefront Builder & Merchant Domains API
      if (url.pathname === '/api/stores/check-slug' && request.method === 'GET') {
        return await handleCheckStoreSlug(request, env, cors);
      }
      if (url.pathname === '/api/stores' && request.method === 'GET') {
        return await handleListPublicStores(env, cors);
      }
      if (url.pathname === '/api/stores' && request.method === 'POST') {
        return await handleCreateStore(request, env, cors);
      }
      if (url.pathname.startsWith('/api/stores/') && request.method === 'GET') {
        const slugOrHost = decodeURIComponent(url.pathname.slice('/api/stores/'.length));
        return await handleGetStoreBySlugOrHost(slugOrHost, env, cors);
      }
      if (url.pathname === '/api/vendor/store' && request.method === 'GET') {
        return await handleGetVendorStore(request, env, cors);
      }
      if (url.pathname === '/api/vendor/store' && request.method === 'PATCH') {
        return await handlePatchVendorStore(request, env, cors);
      }
      if (url.pathname === '/api/vendor/store/verify-dns' && request.method === 'POST') {
        return await handleVerifyVendorStoreDns(request, env, cors);
      }
      if (url.pathname === '/api/vendor/store/draft-preview' && request.method === 'GET') {
        return await handleGetVendorDraftPreview(request, env, cors);
      }

      return jsonResponse({ error: 'Endpoint Not Found' }, 404, cors);
    } catch (globalError) {
      await recordMonitoringEvent(
        env,
        'http_5xx',
        'error',
        `${request.method} ${url.pathname}`,
        globalError instanceof Error ? globalError.message : String(globalError || 'Unhandled error'),
        { pathname: url.pathname }
      );
      return jsonResponse(
        { error: 'Internal Server Error', details: maskBackendError(globalError, env) },
        500,
        cors
      );
    }
  },
};

// ==========================================
// DYNAMIC SITEMAP
// ==========================================
async function handleSitemap(request, env, cors) {
  const siteBase = resolveSitemapOrigin(request, env);
  const { results } = await env.DB.prepare(
    "SELECT id, slug, created_at FROM products WHERE status = 'published' ORDER BY created_at DESC"
  ).all();
  const { results: publicStores } = await env.DB.prepare(
    'SELECT slug, updated_at FROM stores WHERE is_public_in_feed = 1 ORDER BY created_at DESC LIMIT 200'
  )
    .all()
    .catch(() => ({ results: [] }));

  const staticUrls = ['/', '/purchases', '/vendor', '/privacy-policy', '/terms-of-service'].map(
    (path) => `  <url><loc>${escapeXml(`${siteBase}${path}`)}</loc><changefreq>daily</changefreq><priority>${path === '/' ? '1.0' : '0.6'}</priority></url>`
  );

  const productUrls = (results || []).map((p) => {
    const lastmod = p.created_at ? `<lastmod>${escapeXml(String(p.created_at).slice(0, 10))}</lastmod>` : '';
    return `  <url><loc>${escapeXml(`${siteBase}/product/${encodeURIComponent(p.id)}`)}</loc>${lastmod}<changefreq>weekly</changefreq><priority>0.8</priority></url>`;
  });

  const storeUrls = (publicStores || [])
    .filter((s) => s?.slug && s.slug !== 'admin')
    .map((s) => {
      const lastmod = s.updated_at ? `<lastmod>${escapeXml(String(s.updated_at).slice(0, 10))}</lastmod>` : '';
      return `  <url><loc>${escapeXml(`${siteBase}/@${encodeURIComponent(s.slug)}`)}</loc>${lastmod}<changefreq>weekly</changefreq><priority>0.7</priority></url>`;
    });

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...staticUrls, ...productUrls, ...storeUrls].join('\n')}\n</urlset>`;
  return new Response(xml, {
    status: 200,
    headers: { ...cors, 'Content-Type': 'application/xml; charset=utf-8' },
  });
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// ==========================================
// AUTHENTICATION (MAGIC LINKS + STATELESS JWT)
// ==========================================
async function handleAuthRequestLink(request, env, cors) {
  const body = await request.json().catch(() => ({}));
  const turnstile = await verifyTurnstileIfConfigured(request, body, env);
  if (!turnstile.ok) {
    return jsonResponse({ error: turnstile.error }, 400, cors);
  }

  const email = String(body.email || '').trim().toLowerCase();
  const redirectPath = sanitizeRedirectPath(body.redirectPath);

  if (!EMAIL_RE.test(email)) {
    return jsonResponse({ error: 'Valid email address is required' }, 400, cors);
  }

  // Rate limit: max 3 magic links per email within 10 minutes
  const recentCountRow = await env.DB.prepare(
    "SELECT COUNT(*) AS cnt FROM magic_tokens WHERE email = ? AND created_at > datetime('now', '-10 minutes')"
  )
    .bind(email)
    .first();

  if (Number(recentCountRow?.cnt || 0) >= 3) {
    return jsonResponse(
      { error: 'Too many sign-in link requests. Please wait 10 minutes before trying again.' },
      429,
      cors
    );
  }

  const rawBytes = new Uint8Array(32);
  crypto.getRandomValues(rawBytes);
  const rawToken = base64UrlEncode(rawBytes);
  const tokenHash = await sha256Hex(rawToken);
  const expiresAt = Date.now() + 15 * 60 * 1000;

  await env.DB.prepare(
    'INSERT INTO magic_tokens (token_hash, email, purpose, expires_at) VALUES (?, ?, ?, ?)'
  )
    .bind(tokenHash, email, 'login', expiresAt)
    .run();

  const siteBase = getSiteBase(request, env);
  const verifyUrl = `${siteBase}/auth/verify?token=${encodeURIComponent(rawToken)}&redirect=${encodeURIComponent(redirectPath)}`;

  if (env.RESEND_API_KEY) {
    await sendResendEmail(env, {
      to: email,
      subject: 'Your ZenxusBay Sign-In Link',
      html: `
        <div style="font-family: system-ui, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; background: #0f172a; color: #e2e8f0; border-radius: 12px;">
          <h2 style="color: #22d3ee; margin-top: 0;">Sign in to ZenxusBay</h2>
          <p>Click the secure magic link below to access your purchases vault, vendor portal, or admin console. This link expires in 15 minutes and can only be used once.</p>
          <p style="margin: 24px 0;">
            <a href="${verifyUrl}" style="display: inline-block; background: #06b6d4; color: #020617; font-weight: 700; padding: 12px 24px; border-radius: 8px; text-decoration: none;">Sign in to ZenxusBay</a>
          </p>
          <p style="font-size: 12px; color: #94a3b8;">If you did not request this email, you can safely ignore it.</p>
        </div>
      `,
    });
  } else {
    console.log(`[ZenxusBay Magic Link] ${email} -> ${verifyUrl}`);
  }

  return jsonResponse({ success: true, message: 'Magic sign-in link sent to your email' }, 200, cors);
}

async function handleAuthVerify(request, env, cors) {
  if (!env.JWT_SECRET) {
    return jsonResponse({ error: 'Server auth configuration missing (JWT_SECRET)' }, 500, cors);
  }

  const body = await request.json().catch(() => ({}));
  const rawToken = String(body.token || '').trim();
  if (!rawToken) {
    return jsonResponse({ error: 'Token is required' }, 400, cors);
  }

  const tokenHash = await sha256Hex(rawToken);
  const record = await env.DB.prepare(
    'SELECT token_hash, email, expires_at, used_at FROM magic_tokens WHERE token_hash = ?'
  )
    .bind(tokenHash)
    .first();

  if (!record || record.used_at || Number(record.expires_at) < Date.now()) {
    return jsonResponse({ error: 'Invalid or expired magic link token' }, 401, cors);
  }

  const markUsed = await env.DB.prepare(
    'UPDATE magic_tokens SET used_at = CURRENT_TIMESTAMP WHERE token_hash = ? AND used_at IS NULL'
  )
    .bind(tokenHash)
    .run();

  if (!markUsed.meta || markUsed.meta.changes !== 1) {
    return jsonResponse({ error: 'Magic link token has already been used' }, 401, cors);
  }

  let user = await env.DB.prepare(`SELECT ${USER_SELECT_COLS} FROM users WHERE email = ?`)
    .bind(record.email)
    .first();

  if (!user) {
    const newId = `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    const defaultName = record.email.split('@')[0];
    await env.DB.prepare('INSERT INTO users (id, email, role, display_name) VALUES (?, ?, ?, ?)')
      .bind(newId, record.email, 'buyer', defaultName)
      .run();

    user = await env.DB.prepare(`SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`)
      .bind(newId)
      .first();
  }

  const rawSeller = await env.DB.prepare(
    `SELECT ${SELLER_SELECT_COLS} FROM sellers WHERE id = ?`
  )
    .bind(user.id)
    .first();
  const sellerRow = rawSeller ? await enforceSellerPlanLifecycleD1(env, rawSeller) : null;
  const storageUsedBytes = sellerRow ? await getSellerStorageUsageBytesD1(env, sellerRow.id) : 0;

  const jwt = await signJwt(
    { sub: user.id, email: user.email, role: user.role },
    env.JWT_SECRET,
    7 * 24 * 3600
  );

  return jsonResponse(
    {
      token: jwt,
      user: formatUser(user),
      seller: sellerRow ? formatSeller(sellerRow, storageUsedBytes) : null,
    },
    200,
    cors
  );
}

async function handleAuthMe(request, env, cors) {
  const auth = await requireAuth(request, env);
  if (!auth) {
    return jsonResponse({ error: 'Unauthorized' }, 401, cors);
  }
  const ownedStore = await env.DB.prepare('SELECT * FROM stores WHERE owner_id = ? LIMIT 1')
    .bind(auth.user.id)
    .first()
    .catch(() => null);
  const storageUsedBytes = auth.seller ? await getSellerStorageUsageBytesD1(env, auth.seller.id) : 0;
  return jsonResponse(
    {
      user: formatUser(auth.user),
      seller: auth.seller ? formatSeller(auth.seller, storageUsedBytes) : null,
      store: ownedStore ? formatStoreRow(ownedStore, env) : null,
    },
    200,
    cors
  );
}

function renderOAuthPopupCallbackHtml(payload) {
  const jsonPayload = JSON.stringify(
    payload.ok
      ? {
          type: 'OAUTH_AUTH_SUCCESS',
          token: payload.token,
          redirectPath: payload.redirectPath || '/purchases',
        }
      : {
          type: 'OAUTH_AUTH_ERROR',
          error: payload.error || 'OAuth authentication failed',
        }
  );
  const fallbackHref = payload.ok
    ? `/auth/callback?token=${encodeURIComponent(payload.token || '')}&redirect=${encodeURIComponent(payload.redirectPath || '/purchases')}`
    : '/purchases';

  return `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8" /><title>ZenxusBay Sign In</title></head>
  <body style="font-family:system-ui,sans-serif;background:#090D16;color:#e2e8f0;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;">
    <div style="text-align:center;padding:24px;">
      <p style="font-size:14px;">${payload.ok ? 'Authentication successful. Returning to ZenxusBay...' : 'Authentication could not be completed.'}</p>
      <script>
        (function(){
          var data = ${jsonPayload};
          if (window.opener) {
            try { window.opener.postMessage(data, '*'); } catch (e) {}
            window.close();
          } else {
            window.location.replace(${JSON.stringify(fallbackHref)});
          }
        })();
      </script>
    </div>
  </body>
</html>`;
}

async function buildSessionResponsePayload(user, env) {
  const rawSeller = await env.DB.prepare(
    `SELECT ${SELLER_SELECT_COLS} FROM sellers WHERE id = ?`
  )
    .bind(user.id)
    .first();
  const sellerRow = rawSeller ? await enforceSellerPlanLifecycleD1(env, rawSeller) : null;
  const storageUsedBytes = sellerRow ? await getSellerStorageUsageBytesD1(env, sellerRow.id) : 0;

  const token = await signJwt(
    { sub: user.id, email: user.email || undefined, role: user.role },
    env.JWT_SECRET,
    7 * 24 * 3600
  );

  const ownedStore = await env.DB.prepare('SELECT * FROM stores WHERE owner_id = ? LIMIT 1')
    .bind(user.id)
    .first()
    .catch(() => null);

  return {
    token,
    user: formatUser(user),
    seller: sellerRow ? formatSeller(sellerRow, storageUsedBytes) : null,
    store: ownedStore ? formatStoreRow(ownedStore, env) : null,
  };
}

async function handleOAuthStart(provider, request, env, cors) {
  if (!env.JWT_SECRET) {
    return jsonResponse({ error: 'Server auth configuration missing (JWT_SECRET)' }, 500, cors);
  }
  if (provider !== 'google' && provider !== 'github' && provider !== 'discord') {
    return jsonResponse({ error: 'Unsupported OAuth provider' }, 400, cors);
  }
  const url = new URL(request.url);
  const redirectPath = sanitizeRedirectPath(url.searchParams.get('redirect'));
  const wantsJson = url.searchParams.get('format') === 'json';
  const baseUrl = new URL(request.url).origin;
  const callbackUri = `${baseUrl}/api/auth/oauth/${provider}/callback`;

  const clientId =
    provider === 'google'
      ? env.GOOGLE_CLIENT_ID
      : provider === 'github'
      ? env.GITHUB_CLIENT_ID
      : env.DISCORD_CLIENT_ID;
  const clientSecret =
    provider === 'google'
      ? env.GOOGLE_CLIENT_SECRET
      : provider === 'github'
      ? env.GITHUB_CLIENT_SECRET
      : env.DISCORD_CLIENT_SECRET;

  const sandboxAllowed = isDevSandboxEnabled(env);
  if (!clientId || !clientSecret) {
    if (!sandboxAllowed) {
      return jsonResponse(
        { error: `OAuth provider "${provider}" is not configured on this server.` },
        503,
        cors
      );
    }
    const sandboxState = await signJwt({ provider, redirectPath, sandbox: true }, env.JWT_SECRET, 600);
    const sandboxPath = `/api/auth/oauth/${provider}/callback?code=${encodeURIComponent(`sandbox_${provider}`)}&state=${encodeURIComponent(sandboxState)}`;
    if (wantsJson) {
      return jsonResponse({ mode: 'sandbox', sandboxCallbackUrl: `${sandboxPath}&format=json` }, 200, cors);
    }
    return Response.redirect(`${baseUrl}${sandboxPath}`, 302);
  }

  const state = await signJwt({ provider, redirectPath, sandbox: false }, env.JWT_SECRET, 600);

  let authUrl = '';
  if (provider === 'google') {
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: callbackUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      prompt: 'select_account',
    });
    authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  } else if (provider === 'github') {
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: callbackUri,
      scope: 'read:user user:email',
      state,
    });
    authUrl = `https://github.com/login/oauth/authorize?${params.toString()}`;
  } else {
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: callbackUri,
      response_type: 'code',
      scope: 'identify email',
      state,
    });
    authUrl = `https://discord.com/api/oauth2/authorize?${params.toString()}`;
  }

  if (wantsJson) {
    return jsonResponse({ mode: 'oauth', url: authUrl }, 200, cors);
  }
  return Response.redirect(authUrl, 302);
}

async function handleOAuthCallback(provider, request, env, cors) {
  if (!env.JWT_SECRET) {
    return jsonResponse({ error: 'Server auth configuration missing (JWT_SECRET)' }, 500, cors);
  }
  if (provider !== 'google' && provider !== 'github' && provider !== 'discord') {
    return jsonResponse({ error: 'Unsupported OAuth provider' }, 400, cors);
  }
  const url = new URL(request.url);
  const wantsJson = url.searchParams.get('format') === 'json';
  const code = url.searchParams.get('code') || '';
  const stateRaw = url.searchParams.get('state') || '';
  const statePayload = await verifyJwt(stateRaw, env.JWT_SECRET);

  if (!statePayload || statePayload.provider !== provider) {
    if (wantsJson) return jsonResponse({ error: 'Invalid or expired OAuth state' }, 400, cors);
    return htmlResponse(renderOAuthPopupCallbackHtml({ ok: false, error: 'Invalid or expired OAuth state' }), 400, cors);
  }

  const redirectPath = sanitizeRedirectPath(
    typeof statePayload.redirectPath === 'string' ? statePayload.redirectPath : '/purchases'
  );
  const baseUrl = new URL(request.url).origin;
  const callbackUri = `${baseUrl}/api/auth/oauth/${provider}/callback`;

  let email = '';
  let displayName = '';

  if (statePayload.sandbox === true && code.startsWith('sandbox_')) {
    if (!isDevSandboxEnabled(env)) {
      const msg = 'OAuth sandbox login is disabled in production';
      if (wantsJson) return jsonResponse({ error: msg }, 403, cors);
      return htmlResponse(renderOAuthPopupCallbackHtml({ ok: false, error: msg }), 403, cors);
    }
    email = `${provider}.creator@zenxusbay.dev`;
    displayName = `${provider[0].toUpperCase()}${provider.slice(1)} Creator`;
  } else {
    try {
      if (provider === 'google') {
        const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            code,
            client_id: env.GOOGLE_CLIENT_ID || '',
            client_secret: env.GOOGLE_CLIENT_SECRET || '',
            redirect_uri: callbackUri,
            grant_type: 'authorization_code',
          }),
          signal: AbortSignal.timeout(EXTERNAL_FETCH_TIMEOUT_MS),
        });
        const tokenData = await tokenRes.json();
        if (!tokenData.access_token) throw new Error('Google token exchange failed');
        const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
          signal: AbortSignal.timeout(EXTERNAL_FETCH_TIMEOUT_MS),
        });
        const profile = await userRes.json();
        if (!profile.email || profile.email_verified === false) {
          throw new Error('Verified Google email required');
        }
        email = String(profile.email).trim().toLowerCase();
        displayName = String(profile.name || '').trim();
      } else if (provider === 'github') {
        const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
          method: 'POST',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify({
            client_id: env.GITHUB_CLIENT_ID || '',
            client_secret: env.GITHUB_CLIENT_SECRET || '',
            code,
            redirect_uri: callbackUri,
          }),
          signal: AbortSignal.timeout(EXTERNAL_FETCH_TIMEOUT_MS),
        });
        const tokenData = await tokenRes.json();
        if (!tokenData.access_token) throw new Error('GitHub token exchange failed');
        const [userRes, emailsRes] = await Promise.all([
          fetch('https://api.github.com/user', {
            headers: { Authorization: `Bearer ${tokenData.access_token}`, 'User-Agent': 'ZenxusBay-Auth' },
            signal: AbortSignal.timeout(EXTERNAL_FETCH_TIMEOUT_MS),
          }),
          fetch('https://api.github.com/user/emails', {
            headers: { Authorization: `Bearer ${tokenData.access_token}`, 'User-Agent': 'ZenxusBay-Auth' },
            signal: AbortSignal.timeout(EXTERNAL_FETCH_TIMEOUT_MS),
          }),
        ]);
        const profile = await userRes.json();
        const emails = await emailsRes.json();
        const primaryVerified =
          (Array.isArray(emails) &&
            (emails.find((e) => e.primary && e.verified) || emails.find((e) => e.verified))) ||
          null;
        email = String(primaryVerified?.email || profile.email || '').trim().toLowerCase();
        displayName = String(profile.name || profile.login || '').trim();
      } else {
        const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: env.DISCORD_CLIENT_ID || '',
            client_secret: env.DISCORD_CLIENT_SECRET || '',
            grant_type: 'authorization_code',
            code,
            redirect_uri: callbackUri,
          }),
          signal: AbortSignal.timeout(EXTERNAL_FETCH_TIMEOUT_MS),
        });
        const tokenData = await tokenRes.json();
        if (!tokenData.access_token) throw new Error('Discord token exchange failed');
        const userRes = await fetch('https://discord.com/api/users/@me', {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
          signal: AbortSignal.timeout(EXTERNAL_FETCH_TIMEOUT_MS),
        });
        const profile = await userRes.json();
        if (!profile.email || profile.verified === false) {
          throw new Error('Verified Discord email required');
        }
        email = String(profile.email).trim().toLowerCase();
        displayName = String(profile.global_name || profile.username || '').trim();
      }
    } catch (oauthErr) {
      const msg = oauthErr?.message || 'OAuth verification failed';
      if (wantsJson) return jsonResponse({ error: msg }, 401, cors);
      return htmlResponse(renderOAuthPopupCallbackHtml({ ok: false, error: msg }), 401, cors);
    }
  }

  if (!EMAIL_RE.test(email)) {
    const msg = 'Verified email is required from OAuth provider';
    if (wantsJson) return jsonResponse({ error: msg }, 400, cors);
    return htmlResponse(renderOAuthPopupCallbackHtml({ ok: false, error: msg }), 400, cors);
  }

  let user = await env.DB.prepare(`SELECT ${USER_SELECT_COLS} FROM users WHERE email = ?`)
    .bind(email)
    .first();

  if (!user) {
    const newId = `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    const finalName = displayName || email.split('@')[0];
    await env.DB.prepare(
      'INSERT INTO users (id, email, oauth_providers_json, role, display_name) VALUES (?, ?, ?, ?, ?)'
    )
      .bind(newId, email, JSON.stringify([provider]), 'buyer', finalName)
      .run();
    user = await env.DB.prepare(`SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`)
      .bind(newId)
      .first();
  } else {
    const providers = safeParseJsonArray(user.oauth_providers_json, []);
    if (!providers.includes(provider)) {
      providers.push(provider);
      await env.DB.prepare('UPDATE users SET oauth_providers_json = ? WHERE id = ?')
        .bind(JSON.stringify(providers), user.id)
        .run();
      user.oauth_providers_json = JSON.stringify(providers);
    }
  }

  const sessionPayload = await buildSessionResponsePayload(user, env);
  if (wantsJson) {
    return jsonResponse({ ...sessionPayload, redirectPath }, 200, cors);
  }
  return htmlResponse(
    renderOAuthPopupCallbackHtml({
      ok: true,
      token: sessionPayload.token,
      redirectPath,
    }),
    200,
    cors
  );
}

async function handleTelegramLogin(request, env, cors) {
  if (!env.JWT_SECRET) {
    return jsonResponse({ error: 'Server auth configuration missing (JWT_SECRET)' }, 500, cors);
  }
  const body = await request.json().catch(() => ({}));
  const botToken = String(env.TELEGRAM_BOT_TOKEN || '').trim();
  const verification = await verifyTelegramLogin(body, botToken);
  if (!verification.ok || !verification.telegramId) {
    return jsonResponse({ error: verification.error || 'Telegram verification failed' }, 401, cors);
  }

  let user = await env.DB.prepare(`SELECT ${USER_SELECT_COLS} FROM users WHERE telegram_id = ?`)
    .bind(verification.telegramId)
    .first();

  if (!user) {
    const newId = `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    await env.DB.prepare(
      'INSERT INTO users (id, email, telegram_id, oauth_providers_json, role, display_name) VALUES (?, NULL, ?, ?, ?, ?)'
    )
      .bind(
        newId,
        verification.telegramId,
        JSON.stringify(['telegram']),
        'buyer',
        verification.displayName || `tg_${verification.telegramId}`
      )
      .run();
    user = await env.DB.prepare(`SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`)
      .bind(newId)
      .first();
  } else {
    const providers = safeParseJsonArray(user.oauth_providers_json, []);
    if (!providers.includes('telegram')) {
      providers.push('telegram');
      await env.DB.prepare('UPDATE users SET oauth_providers_json = ? WHERE id = ?')
        .bind(JSON.stringify(providers), user.id)
        .run();
      user.oauth_providers_json = JSON.stringify(providers);
    }
  }

  return jsonResponse(await buildSessionResponsePayload(user, env), 200, cors);
}

async function handleWalletNonce(request, env, cors) {
  const body = await request.json().catch(() => ({}));
  const walletAddress = String(body.walletAddress || body.address || '').trim();
  if (!EVM_ADDRESS_RE.test(walletAddress)) {
    return jsonResponse({ error: 'Valid EVM wallet address (0x...) is required' }, 400, cors);
  }
  const normalizedAddress = walletAddress.toLowerCase();
  const raw = new Uint8Array(16);
  crypto.getRandomValues(raw);
  const nonce = bytesToHex(raw);
  const expiresAt = Date.now() + 5 * 60 * 1000;

  await env.DB.prepare('DELETE FROM auth_nonces WHERE expires_at < ?').bind(Date.now()).run();
  await env.DB.prepare(
    'INSERT INTO auth_nonces (nonce, wallet_address, expires_at) VALUES (?, ?, ?)'
  )
    .bind(nonce, normalizedAddress, expiresAt)
    .run();

  const domain = getAppDomain(env);
  const message = buildWeb3SignMessage(normalizedAddress, nonce, domain);
  return jsonResponse({ nonce, message, expiresAt }, 200, cors);
}

async function handleWalletVerify(request, env, cors) {
  if (!env.JWT_SECRET) {
    return jsonResponse({ error: 'Server auth configuration missing (JWT_SECRET)' }, 500, cors);
  }
  const body = await request.json().catch(() => ({}));
  const walletAddress = String(body.walletAddress || body.address || '').trim();
  const nonce = String(body.nonce || '').trim();
  const signature = String(body.signature || '').trim();

  if (!EVM_ADDRESS_RE.test(walletAddress) || !nonce || !signature) {
    return jsonResponse({ error: 'walletAddress, nonce, and signature are required' }, 400, cors);
  }

  const normalizedAddress = walletAddress.toLowerCase();
  const record = await env.DB.prepare(
    'SELECT nonce, wallet_address, expires_at FROM auth_nonces WHERE nonce = ?'
  )
    .bind(nonce)
    .first();

  if (!record || Number(record.expires_at) < Date.now() || String(record.wallet_address).toLowerCase() !== normalizedAddress) {
    return jsonResponse({ error: 'Invalid or expired wallet sign-in challenge' }, 401, cors);
  }

  // Consume nonce atomically to prevent replay attacks
  const consumed = await env.DB.prepare('DELETE FROM auth_nonces WHERE nonce = ? AND wallet_address = ?')
    .bind(nonce, record.wallet_address)
    .run();

  if (!consumed.meta || consumed.meta.changes !== 1) {
    return jsonResponse({ error: 'Wallet sign-in challenge already consumed' }, 401, cors);
  }

  const domain = getAppDomain(env);
  const message = buildWeb3SignMessage(normalizedAddress, nonce, domain);
  if (!verifyWeb3PersonalSign(normalizedAddress, message, signature)) {
    return jsonResponse({ error: 'Invalid wallet cryptographic signature' }, 401, cors);
  }

  let user = await env.DB.prepare(
    `SELECT ${USER_SELECT_COLS} FROM users WHERE LOWER(wallet_address) = ?`
  )
    .bind(normalizedAddress)
    .first();

  if (!user) {
    const newId = `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    const shortAddr = `${normalizedAddress.slice(0, 6)}...${normalizedAddress.slice(-4)}`;
    await env.DB.prepare(
      'INSERT INTO users (id, email, wallet_address, oauth_providers_json, role, display_name) VALUES (?, NULL, ?, ?, ?, ?)'
    )
      .bind(newId, normalizedAddress, JSON.stringify(['wallet']), 'buyer', shortAddr)
      .run();
    user = await env.DB.prepare(`SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`)
      .bind(newId)
      .first();
  } else {
    const providers = safeParseJsonArray(user.oauth_providers_json, []);
    if (!providers.includes('wallet')) {
      providers.push('wallet');
      await env.DB.prepare('UPDATE users SET oauth_providers_json = ? WHERE id = ?')
        .bind(JSON.stringify(providers), user.id)
        .run();
      user.oauth_providers_json = JSON.stringify(providers);
    }
  }

  return jsonResponse(await buildSessionResponsePayload(user, env), 200, cors);
}

async function handleLoginPassword(request, env, cors) {
  if (!env.JWT_SECRET) {
    return jsonResponse({ error: 'Server auth configuration missing (JWT_SECRET)' }, 500, cors);
  }
  const body = await request.json().catch(() => ({}));
  const identifier = String(body.identifier || '').trim().toLowerCase();
  const password = String(body.password || '');

  if (!identifier || !password) {
    return jsonResponse({ error: 'Email or wallet address and password are required' }, 400, cors);
  }

  let user = null;
  if (EVM_ADDRESS_RE.test(identifier)) {
    user = await env.DB.prepare(`SELECT ${USER_SELECT_COLS} FROM users WHERE LOWER(wallet_address) = ?`)
      .bind(identifier)
      .first();
  } else {
    user = await env.DB.prepare(`SELECT ${USER_SELECT_COLS} FROM users WHERE LOWER(email) = ?`)
      .bind(identifier)
      .first();
  }

  if (!user || !user.password_hash) {
    return jsonResponse(
      { error: 'Invalid credentials or password not yet configured for this account' },
      401,
      cors
    );
  }

  const valid = await verifyPassword(password, user.password_hash);
  if (!valid) {
    return jsonResponse({ error: 'Invalid credentials' }, 401, cors);
  }

  if (Boolean(user.totp_enabled) && user.totp_secret) {
    const tempToken = await signJwt(
      { sub: user.id, purpose: '2fa_pending' },
      env.JWT_SECRET,
      5 * 60
    );
    return jsonResponse({ requires2fa: true, tempToken }, 200, cors);
  }

  return jsonResponse(await buildSessionResponsePayload(user, env), 200, cors);
}

async function handleVerify2fa(request, env, cors) {
  if (!env.JWT_SECRET) {
    return jsonResponse({ error: 'Server auth configuration missing (JWT_SECRET)' }, 500, cors);
  }
  const body = await request.json().catch(() => ({}));
  const tempToken = String(body.tempToken || '').trim();
  const code = String(body.code || '').trim();

  if (!tempToken || !code) {
    return jsonResponse({ error: 'tempToken and 6-digit code are required' }, 400, cors);
  }

  const payload = await verifyJwt(tempToken, env.JWT_SECRET);
  if (!payload || payload.purpose !== '2fa_pending' || typeof payload.sub !== 'string') {
    return jsonResponse({ error: 'Invalid or expired 2FA session token' }, 401, cors);
  }

  const user = await env.DB.prepare(`SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`)
    .bind(payload.sub)
    .first();
  if (!user || !Boolean(user.totp_enabled) || !user.totp_secret) {
    return jsonResponse({ error: '2FA is not active on this account' }, 400, cors);
  }

  const ok = await verifyTotpCode(user.totp_secret, code);
  if (!ok) {
    return jsonResponse({ error: 'Invalid 6-digit authenticator code' }, 401, cors);
  }

  return jsonResponse(await buildSessionResponsePayload(user, env), 200, cors);
}

async function handleSecurityLinkEmail(request, env, cors) {
  const auth = await requireAuth(request, env);
  if (!auth) return jsonResponse({ error: 'Unauthorized' }, 401, cors);

  const body = await request.json().catch(() => ({}));
  const cleanEmail = String(body.email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(cleanEmail)) {
    return jsonResponse({ error: 'Valid email address is required' }, 400, cors);
  }

  const existing = await env.DB.prepare('SELECT id FROM users WHERE LOWER(email) = ? AND id != ?')
    .bind(cleanEmail, auth.user.id)
    .first();
  if (existing) {
    return jsonResponse({ error: 'This email is already linked to another account' }, 409, cors);
  }

  await env.DB.prepare('UPDATE users SET email = ? WHERE id = ?')
    .bind(cleanEmail, auth.user.id)
    .run();

  const updated = await env.DB.prepare(`SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`)
    .bind(auth.user.id)
    .first();

  return jsonResponse({ success: true, user: formatUser(updated) }, 200, cors);
}

async function handleSecuritySetPassword(request, env, cors) {
  const auth = await requireAuth(request, env);
  if (!auth) return jsonResponse({ error: 'Unauthorized' }, 401, cors);

  const body = await request.json().catch(() => ({}));
  const newPassword = String(body.newPassword || '');
  const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
  const cleanEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';

  if (newPassword.length < 8) {
    return jsonResponse({ error: 'New password must be at least 8 characters' }, 400, cors);
  }

  if (auth.user.password_hash) {
    if (!currentPassword || !(await verifyPassword(currentPassword, auth.user.password_hash))) {
      return jsonResponse({ error: 'Current password is incorrect' }, 401, cors);
    }
  }

  let nextEmail = auth.user.email || null;
  if (cleanEmail) {
    if (!EMAIL_RE.test(cleanEmail)) {
      return jsonResponse({ error: 'Valid email address is required' }, 400, cors);
    }
    const existing = await env.DB.prepare('SELECT id FROM users WHERE LOWER(email) = ? AND id != ?')
      .bind(cleanEmail, auth.user.id)
      .first();
    if (existing) {
      return jsonResponse({ error: 'This email is already linked to another account' }, 409, cors);
    }
    nextEmail = cleanEmail;
  }

  const newHash = await hashPassword(newPassword);
  await env.DB.prepare('UPDATE users SET password_hash = ?, email = ? WHERE id = ?')
    .bind(newHash, nextEmail, auth.user.id)
    .run();

  const updated = await env.DB.prepare(`SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`)
    .bind(auth.user.id)
    .first();

  return jsonResponse({ success: true, user: formatUser(updated) }, 200, cors);
}

async function handleSecurity2faSetup(request, env, cors) {
  const auth = await requireAuth(request, env);
  if (!auth) return jsonResponse({ error: 'Unauthorized' }, 401, cors);

  const secret = generateTotpSecret(20);
  await env.DB.prepare('UPDATE users SET totp_secret = ?, totp_enabled = 0 WHERE id = ?')
    .bind(secret, auth.user.id)
    .run();

  const label = auth.user.email || auth.user.wallet_address || auth.user.display_name || auth.user.id;
  const otpauthUri = buildTotpUri(secret, label, env.APP_NAME || 'ZenxusBay');
  return jsonResponse({ secret, otpauthUri }, 200, cors);
}

async function handleSecurity2faConfirm(request, env, cors) {
  const auth = await requireAuth(request, env);
  if (!auth) return jsonResponse({ error: 'Unauthorized' }, 401, cors);

  const body = await request.json().catch(() => ({}));
  const code = String(body.code || '').trim();
  if (!auth.user.totp_secret) {
    return jsonResponse({ error: 'Start 2FA setup first before confirming' }, 400, cors);
  }

  const valid = await verifyTotpCode(auth.user.totp_secret, code);
  if (!valid) {
    return jsonResponse({ error: 'Invalid 6-digit authenticator code' }, 401, cors);
  }

  await env.DB.prepare('UPDATE users SET totp_enabled = 1 WHERE id = ?')
    .bind(auth.user.id)
    .run();

  const updated = await env.DB.prepare(`SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`)
    .bind(auth.user.id)
    .first();

  return jsonResponse({ success: true, user: formatUser(updated) }, 200, cors);
}

async function handleSecurity2faDisable(request, env, cors) {
  const auth = await requireAuth(request, env);
  if (!auth) return jsonResponse({ error: 'Unauthorized' }, 401, cors);

  const body = await request.json().catch(() => ({}));
  const code = String(body.code || '').trim();
  if (!Boolean(auth.user.totp_enabled) || !auth.user.totp_secret) {
    return jsonResponse({ error: '2FA is not currently enabled' }, 400, cors);
  }

  const valid = await verifyTotpCode(auth.user.totp_secret, code);
  if (!valid) {
    return jsonResponse({ error: 'Invalid 6-digit authenticator code' }, 401, cors);
  }

  await env.DB.prepare('UPDATE users SET totp_enabled = 0, totp_secret = NULL WHERE id = ?')
    .bind(auth.user.id)
    .run();

  const updated = await env.DB.prepare(`SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`)
    .bind(auth.user.id)
    .first();

  return jsonResponse({ success: true, user: formatUser(updated) }, 200, cors);
}

async function requireAuth(request, env) {
  if (!env.JWT_SECRET) return null;
  const header = request.headers.get('Authorization') || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  if (!token) return null;

  const payload = await verifyJwt(token, env.JWT_SECRET);
  if (!payload || !payload.sub || payload.purpose === '2fa_pending') return null;

  const user = await env.DB.prepare(`SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`)
    .bind(String(payload.sub))
    .first();
  if (!user) return null;

  const rawSeller = await env.DB.prepare(
    `SELECT ${SELLER_SELECT_COLS} FROM sellers WHERE id = ?`
  )
    .bind(user.id)
    .first();
  const seller = rawSeller ? await enforceSellerPlanLifecycleD1(env, rawSeller) : null;

  return { user, seller, jwtPayload: payload };
}

async function requireSeller(request, env, cors) {
  const auth = await requireAuth(request, env);
  if (!auth) {
    return { error: jsonResponse({ error: 'Unauthorized: authentication required' }, 401, cors) };
  }
  if (!auth.seller) {
    return { error: jsonResponse({ error: 'Forbidden: complete vendor onboarding first' }, 403, cors) };
  }
  return { auth };
}

async function requireAdmin(request, env, cors) {
  const auth = await requireAuth(request, env);
  if (!auth) {
    return { error: jsonResponse({ error: 'Unauthorized: authentication required' }, 401, cors) };
  }
  if (auth.user.role !== 'admin') {
    return { error: jsonResponse({ error: 'Forbidden: admin access required' }, 403, cors) };
  }
  return { auth };
}

function formatUser(user) {
  const fallbackName =
    (user.email ? String(user.email).split('@')[0] : null) ||
    (user.wallet_address ? `${user.wallet_address.slice(0, 6)}...${user.wallet_address.slice(-4)}` : null) ||
    (user.telegram_id ? `tg_${user.telegram_id}` : null) ||
    user.id;
  return {
    id: user.id,
    email: user.email || null,
    walletAddress: user.wallet_address || null,
    telegramId: user.telegram_id || null,
    oauthProviders: safeParseJsonArray(user.oauth_providers_json, []),
    hasPassword: Boolean(user.password_hash),
    totpEnabled: Boolean(user.totp_enabled),
    role: user.role,
    displayName: user.display_name || fallbackName,
    createdAt: user.created_at,
  };
}

function formatSeller(seller, storageUsedBytes = 0) {
  const creditsCents = Number(seller.credits_cents || 0);
  const extraStorageGb = Math.max(0, Number(seller.extra_storage_gb || 0));
  const nowMs = Date.now();
  const isPro = seller.plan === 'pro';
  const expMs = seller.plan_expires_at ? Date.parse(seller.plan_expires_at) : NaN;
  const graceMs = seller.grace_until ? Date.parse(seller.grace_until) : NaN;
  const planActive = Boolean(isPro && (!Number.isFinite(expMs) || expMs > nowMs));
  const inGracePeriod = Boolean(
    isPro &&
      !planActive &&
      ((Number.isFinite(graceMs) && graceMs > nowMs) ||
        (Number.isFinite(expMs) && expMs + PRO_GRACE_MS > nowMs))
  );
  return {
    id: seller.id,
    displayName: seller.display_name,
    walletAddress: seller.wallet_address,
    balanceUSD: centsToUsd(seller.balance_cents),
    balanceCents: Number(seller.balance_cents || 0),
    isTrusted: Boolean(seller.is_trusted),
    plan: isPro ? 'pro' : 'free',
    planExpiresAt: seller.plan_expires_at || null,
    graceUntil: seller.grace_until || null,
    planActive,
    inGracePeriod,
    creditsCents,
    creditsUSD: centsToUsd(creditsCents),
    extraStorageGb,
    storageQuotaBytes: getSellerStorageQuotaBytes(seller),
    storageUsedBytes: Number(storageUsedBytes || 0),
    createdAt: seller.created_at,
  };
}

// ==========================================
// PRODUCTS (D1 + REAL STATS + LIFECYCLE)
// ==========================================
function sanitizeOptionalHttpUrl(raw) {
  const val = String(raw || '').trim();
  if (!val) return null;
  if (/^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(val)) {
    return val.slice(0, 500);
  }
  return null;
}

function normalizeLicenseTiersInput(rawTiers) {
  if (rawTiers === undefined || rawTiers === null) return { ok: true, tiers: undefined };
  if (!Array.isArray(rawTiers)) {
    return { ok: false, error: 'licenseTiers must be an array' };
  }
  const normalized = [];
  for (let i = 0; i < rawTiers.length; i += 1) {
    const item = rawTiers[i];
    if (!item || typeof item !== 'object') {
      return { ok: false, error: 'Each license tier must be an object' };
    }
    const name = String(item.name || '').trim().slice(0, 80);
    const priceUSD = Number(item.priceUSD);
    if (!name || !Number.isFinite(priceUSD) || priceUSD <= 0) {
      return { ok: false, error: 'Each license tier requires a name and positive priceUSD' };
    }
    const id =
      String(item.id || '')
        .trim()
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 48) || `tier_${i + 1}`;
    const description = item.description ? String(item.description).trim().slice(0, 240) : undefined;
    normalized.push({
      id,
      name,
      priceUSD: Number(priceUSD.toFixed(2)),
      ...(description ? { description } : {}),
    });
  }
  return { ok: true, tiers: normalized };
}

function mapProductRow(p, changelogEntries = [], includePrivate = false) {
  const tags = safeParseJsonArray(p.tags_json, [p.category || 'Software']);
  const features = safeParseJsonArray(p.features_json, [
    'Instant crypto checkout via NOWPayments',
    'Protected cloud file delivery',
  ]);
  const previewImages = safeParseJsonArray(p.preview_images_json, []);
  const parsedTiers = safeParseJsonArray(p.license_tiers_json, []);
  const licenseTiers =
    parsedTiers.length > 0
      ? parsedTiers
          .filter((t) => t && t.name && Number(t.priceUSD) > 0)
          .map((t, idx) => ({
            id: String(t.id || `tier_${idx + 1}`),
            name: String(t.name),
            priceUSD: Number(t.priceUSD),
            description: t.description ? String(t.description) : undefined,
          }))
      : undefined;
  const codeSnippetPreview = safeParseJsonObject(p.code_snippet_json, undefined);
  const reviewsCount = Number(p.reviews_count || 0);
  const avgRating = reviewsCount > 0 ? Number(Number(p.avg_rating || 0).toFixed(2)) : 0;

  const base = {
    id: p.id,
    slug: p.slug || p.id,
    title: p.title,
    tagline: p.tagline || 'Digital software package',
    description: p.description || p.title,
    priceUSD: centsToUsd(p.price_cents),
    category: p.category || 'Scripts & Code',
    deliveryType: p.delivery_type || 'both',
    licenseType: 'Commercial',
    version: p.version || 'v1.0.0',
    status: p.status || 'published',
    rejectionReason: p.rejection_reason || undefined,
    fileInfo: {
      fileName: p.file_name || 'package.zip',
      fileSize: p.file_size || 'ZIP',
      format: p.repo_url && !p.b2_file_key ? 'GitHub Repo' : 'Archive',
    },
    fileSizeBytes: Number(p.file_size_bytes || 0),
    demoUrl: p.demo_url || undefined,
    repoUrl: p.repo_url || undefined,
    previewMediaUrl: p.preview_media_url || previewImages[0] || undefined,
    licenseTiers,
    licenseKeysAvailable:
      p.license_keys_available !== undefined && p.license_keys_available !== null
        ? Number(p.license_keys_available)
        : undefined,
    vendorId: p.seller_id,
    vendorName: p.seller_display_name || p.seller_id,
    isTrustedVendor: Boolean(p.seller_is_trusted),
    rating: avgRating,
    reviewsCount,
    salesCount: Number(p.sales_count || 0),
    bannerGradient: p.banner_gradient || 'from-cyan-600 via-blue-600 to-indigo-700',
    previewImages,
    storeId: p.store_id || undefined,
    storeSlug: p.store_slug || undefined,
    tags,
    features,
    changelog: changelogEntries,
    codeSnippetPreview,
    downloadContentSample: '',
    createdAt: p.created_at || new Date().toISOString(),
  };

  if (includePrivate) {
    base.b2FileKey = p.b2_file_key;
  }

  return base;
}

async function fetchChangelogsMap(env, productIds) {
  const map = new Map();
  if (!productIds || productIds.length === 0) return map;
  const { results } = await env.DB.prepare(
    'SELECT product_id, version, changes_json, created_at FROM product_changelog ORDER BY created_at DESC'
  ).all();
  const idSet = new Set(productIds);
  for (const row of results || []) {
    if (!idSet.has(row.product_id)) continue;
    if (!map.has(row.product_id)) map.set(row.product_id, []);
    map.get(row.product_id).push({
      version: row.version,
      date: String(row.created_at || '').slice(0, 10),
      changes: safeParseJsonArray(row.changes_json, []),
    });
  }
  return map;
}

async function handleGetProducts(env, cors) {
  await sweepExpiredProPlansD1(env);
  const { results } = await env.DB.prepare(
    `SELECT p.id, p.seller_id, p.store_id, p.title, p.slug, p.price_cents, p.b2_file_key, p.file_name, p.file_size, p.file_size_bytes,
            p.category, p.tagline, p.description, p.version, p.delivery_type, p.demo_url, p.repo_url, p.preview_media_url, p.license_tiers_json,
            p.tags_json, p.features_json, p.banner_gradient, p.preview_images_json,
            p.code_snippet_json, p.status, p.created_at,
            s.display_name AS seller_display_name, s.is_trusted AS seller_is_trusted,
            st.slug AS store_slug,
            (SELECT COUNT(*) FROM transactions t WHERE t.product_id = p.id AND t.status = 'finished') AS sales_count,
            (SELECT COUNT(*) FROM reviews r WHERE r.product_id = p.id) AS reviews_count,
            (SELECT COALESCE(AVG(r.rating), 0) FROM reviews r WHERE r.product_id = p.id) AS avg_rating,
            (SELECT COUNT(*) FROM license_key_pool kp WHERE kp.product_id = p.id AND kp.status = 'available') AS license_keys_available
     FROM products p
     LEFT JOIN sellers s ON p.seller_id = s.id
     LEFT JOIN stores st ON (st.id = p.store_id OR (p.store_id IS NULL AND st.owner_id = p.seller_id))
     WHERE p.status = 'published' AND (st.id IS NULL OR st.is_public_in_feed = 1)
     ORDER BY p.created_at DESC`
  ).all();

  const ids = (results || []).map((r) => r.id);
  const changelogMap = await fetchChangelogsMap(env, ids);
  const mapped = (results || []).map((p) => mapProductRow(p, changelogMap.get(p.id) || []));

  return jsonResponse({ products: mapped }, 200, cors);
}

async function handleGetProductById(idOrSlug, request, env, cors) {
  const p = await env.DB.prepare(
    `SELECT p.*, s.display_name AS seller_display_name, s.is_trusted AS seller_is_trusted,
            st.slug AS store_slug,
            (SELECT COUNT(*) FROM transactions t WHERE t.product_id = p.id AND t.status = 'finished') AS sales_count,
            (SELECT COUNT(*) FROM reviews r WHERE r.product_id = p.id) AS reviews_count,
            (SELECT COALESCE(AVG(r.rating), 0) FROM reviews r WHERE r.product_id = p.id) AS avg_rating,
            (SELECT COUNT(*) FROM license_key_pool kp WHERE kp.product_id = p.id AND kp.status = 'available') AS license_keys_available
     FROM products p
     LEFT JOIN sellers s ON p.seller_id = s.id
     LEFT JOIN stores st ON (st.id = p.store_id OR (p.store_id IS NULL AND st.owner_id = p.seller_id))
     WHERE p.id = ? OR p.slug = ?`
  )
    .bind(idOrSlug, idOrSlug)
    .first();

  if (!p) {
    return jsonResponse({ error: 'Product not found' }, 404, cors);
  }

  if (p.status !== 'published') {
    const auth = await requireAuth(request, env);
    const isOwner = Boolean(auth?.seller && auth.seller.id === p.seller_id);
    const isAdmin = Boolean(auth?.user?.role === 'admin');
    if (!isOwner && !isAdmin) {
      return jsonResponse({ error: 'Product not found' }, 404, cors);
    }
  }

  const changelogRes = await env.DB.prepare(
    'SELECT version, changes_json, created_at FROM product_changelog WHERE product_id = ? ORDER BY created_at DESC'
  )
    .bind(p.id)
    .all();

  const changelog = (changelogRes.results || []).map((row) => ({
    version: row.version,
    date: String(row.created_at || '').slice(0, 10),
    changes: safeParseJsonArray(row.changes_json, []),
  }));

  const reviewsRes = await env.DB.prepare(
    'SELECT id, product_id, order_id, buyer_email, rating, comment, created_at FROM reviews WHERE product_id = ? ORDER BY created_at DESC LIMIT 50'
  )
    .bind(p.id)
    .all();

  const reviews = (reviewsRes.results || []).map((r) => ({
    id: r.id,
    productId: r.product_id,
    reviewerName: maskEmail(r.buyer_email),
    rating: Number(r.rating),
    comment: r.comment,
    verifiedPurchase: true,
    createdAt: r.created_at,
  }));

  return jsonResponse(
    {
      product: mapProductRow(p, changelog),
      changelog,
      reviews,
    },
    200,
    cors
  );
}

async function handleCreateProduct(request, env, cors) {
  const { auth, error } = await requireSeller(request, env, cors);
  if (error) return error;

  const body = await request.json().catch(() => ({}));
  const title = String(body.title || '').trim();
  const priceCents = usdToCents(body.priceUSD);
  const b2FileKey = String(body.b2_file_key || '').trim();
  const deliveryType = ALLOWED_DELIVERY_TYPES.has(body.deliveryType) ? body.deliveryType : 'both';
  const demoUrl = sanitizeOptionalHttpUrl(body.demoUrl);
  const repoUrl = sanitizeOptionalHttpUrl(body.repoUrl);
  const previewMediaUrl = sanitizeOptionalHttpUrl(body.previewMediaUrl);
  const tiersRes = normalizeLicenseTiersInput(body.licenseTiers);
  if (!tiersRes.ok) {
    return jsonResponse({ error: tiersRes.error }, 400, cors);
  }
  const licenseTiersJson =
    tiersRes.tiers && tiersRes.tiers.length > 0 ? JSON.stringify(tiersRes.tiers) : null;

  if (!title || !Number.isFinite(priceCents) || priceCents <= 0) {
    return jsonResponse({ error: 'title and positive priceUSD are required' }, 400, cors);
  }
  if (!b2FileKey && !repoUrl && deliveryType !== 'license_key') {
    return jsonResponse({ error: 'b2_file_key or repoUrl is required' }, 400, cors);
  }

  let b2Check = { ok: true, sizeBytes: 0, formattedSize: repoUrl ? 'GitHub Repo' : 'License Key' };
  let incomingBytes = 0;

  if (b2FileKey) {
    if (!validateSellerB2Key(auth.seller.id, b2FileKey)) {
      return jsonResponse(
        { error: 'Forbidden: b2_file_key must belong to your seller prefix' },
        403,
        cors
      );
    }

    b2Check = await verifyB2ObjectAndSize(b2FileKey, env);
    if (!b2Check.ok) {
      return jsonResponse({ error: b2Check.error }, b2Check.status || 400, cors);
    }

    incomingBytes = Number(b2Check.sizeBytes || 0);
    if (!isDevSandboxEnabled(env) && incomingBytes <= 0) {
      return jsonResponse(
        {
          error: 'Uploaded file size could not be confirmed in cloud storage (B2).',
          code: 'B2_SIZE_UNCONFIRMED',
        },
        400,
        cors
      );
    }
    if (incomingBytes > 0) {
      const usedBytes = await getSellerStorageUsageBytesD1(env, auth.seller.id);
      const quotaBytes = getSellerStorageQuotaBytes(auth.seller);
      const quotaRes = checkStorageQuotaLimits(usedBytes, incomingBytes, quotaBytes, MAX_UPLOAD_BYTES);
      if (!quotaRes.ok) {
        return jsonResponse(
          {
            error: quotaRes.error,
            code: quotaRes.code || 'STORAGE_QUOTA_EXCEEDED',
            usedBytes: quotaRes.usedBytes,
            incomingBytes,
            quotaBytes,
          },
          quotaRes.status,
          cors
        );
      }
    }
  }

  const ownedStore = await env.DB.prepare('SELECT id FROM stores WHERE owner_id = ? LIMIT 1')
    .bind(auth.user.id)
    .first()
    .catch(() => null);

  const tags = Array.isArray(body.tags)
    ? body.tags.map((t) => String(t).trim()).filter(Boolean)
    : String(body.tags || '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

  const features = Array.isArray(body.features)
    ? body.features.map((f) => String(f).trim()).filter(Boolean)
    : String(body.features || '')
        .split('\n')
        .map((f) => f.trim())
        .filter(Boolean);

  const previewImages = Array.isArray(body.previewImages)
    ? body.previewImages.map((u) => String(u).trim()).filter((u) => u.startsWith('https://'))
    : [];

  const codeSnippet =
    body.codeSnippet && typeof body.codeSnippet === 'object' && body.codeSnippet.code
      ? JSON.stringify({
          language: String(body.codeSnippet.language || 'typescript'),
          filename: String(body.codeSnippet.filename || 'index.ts'),
          code: String(body.codeSnippet.code),
        })
      : null;

  const productId = `prod_${crypto.randomUUID().slice(0, 8)}`;
  const category = String(body.category || 'Scripts & Code');
  const version = String(body.version || 'v1.0.0').trim() || 'v1.0.0';
  const bannerGradient = String(body.bannerGradient || 'from-cyan-600 via-blue-600 to-indigo-700').trim();
  const finalTags = tags.length > 0 ? tags : [category];
  const finalFeatures =
    features.length > 0
      ? features
      : ['Instant crypto checkout via NOWPayments', 'Protected cloud file delivery'];

  const initialStatus =
    auth.seller.is_trusted === 1 || auth.user.role === 'admin' ? 'published' : 'pending_review';
  const realFileSize = b2Check.formattedSize || String(body.fileSize || 'Unknown');

  await env.DB.prepare(
    `INSERT INTO products (
      id, seller_id, store_id, title, slug, price_cents, b2_file_key, file_name, file_size, file_size_bytes,
      category, tagline, description, version, delivery_type, demo_url, repo_url, preview_media_url, license_tiers_json,
      tags_json, features_json, banner_gradient, preview_images_json, code_snippet_json, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      productId,
      auth.seller.id,
      ownedStore?.id || null,
      title,
      productId,
      priceCents,
      b2FileKey,
      String(body.fileName || (repoUrl ? 'github-repo-access.txt' : 'package.zip')),
      realFileSize,
      incomingBytes,
      category,
      String(body.tagline || ''),
      String(body.description || ''),
      version,
      deliveryType,
      demoUrl,
      repoUrl,
      previewMediaUrl,
      licenseTiersJson,
      JSON.stringify(finalTags),
      JSON.stringify(finalFeatures),
      bannerGradient,
      JSON.stringify(previewImages),
      codeSnippet,
      initialStatus
    )
    .run();

  const initialNotes = Array.isArray(body.changelogNotes)
    ? body.changelogNotes.map((c) => String(c).trim()).filter(Boolean)
    : [String(body.changelogNote || 'Initial release').trim() || 'Initial release'];

  await env.DB.prepare(
    'INSERT INTO product_changelog (id, product_id, version, changes_json) VALUES (?, ?, ?, ?)'
  )
    .bind(`chg_${crypto.randomUUID().slice(0, 10)}`, productId, version, JSON.stringify(initialNotes))
    .run();

  const createdRow = await env.DB.prepare(
    `SELECT p.*, s.display_name AS seller_display_name, s.is_trusted AS seller_is_trusted,
            0 AS sales_count, 0 AS reviews_count, 0 AS avg_rating, 0 AS license_keys_available
     FROM products p LEFT JOIN sellers s ON p.seller_id = s.id WHERE p.id = ?`
  )
    .bind(productId)
    .first();

  return jsonResponse(
    {
      success: true,
      id: productId,
      status: initialStatus,
      fileSize: realFileSize,
      fileSizeBytes: incomingBytes,
      product: createdRow ? mapProductRow(createdRow, [{ version, date: new Date().toISOString().slice(0, 10), changes: initialNotes }], true) : undefined,
    },
    201,
    cors
  );
}

async function handleUpdateProduct(id, request, env, cors) {
  const { auth, error } = await requireSeller(request, env, cors);
  if (error) return error;

  const existing = await env.DB.prepare(
    "SELECT * FROM products WHERE id = ? AND seller_id = ? AND status != 'archived'"
  )
    .bind(String(id), auth.seller.id)
    .first();

  if (!existing) {
    return jsonResponse({ error: 'Product not found or access denied' }, 404, cors);
  }

  const body = await request.json().catch(() => ({}));
  const title = body.title !== undefined ? String(body.title).trim() : existing.title;
  const priceCents = body.priceUSD !== undefined ? usdToCents(body.priceUSD) : existing.price_cents;

  if (!title || !Number.isFinite(priceCents) || priceCents <= 0) {
    return jsonResponse({ error: 'title and positive priceUSD are required' }, 400, cors);
  }

  let nextB2Key = existing.b2_file_key;
  let nextFileName = existing.file_name;
  let nextFileSize = existing.file_size;
  let nextFileSizeBytes = Number(existing.file_size_bytes || 0);
  let oldB2KeyToCleanup = null;
  let fileUpdated = false;

  if (body.b2_file_key && String(body.b2_file_key).trim() !== existing.b2_file_key) {
    const candidateKey = String(body.b2_file_key).trim();
    if (!validateSellerB2Key(auth.seller.id, candidateKey)) {
      return jsonResponse({ error: 'Forbidden: b2_file_key must belong to your seller prefix' }, 403, cors);
    }
    const b2Check = await verifyB2ObjectAndSize(candidateKey, env);
    if (!b2Check.ok) {
      return jsonResponse({ error: b2Check.error }, b2Check.status || 400, cors);
    }
    const incomingBytes = Number(b2Check.sizeBytes || 0);
    if (!isDevSandboxEnabled(env) && incomingBytes <= 0) {
      return jsonResponse(
        {
          error: 'Replacement file size could not be confirmed in cloud storage (B2).',
          code: 'B2_SIZE_UNCONFIRMED',
        },
        400,
        cors
      );
    }
    // Outgoing file is archived into product_versions so storage usage retains existing bytes
    const usedBytes = await getSellerStorageUsageBytesD1(env, auth.seller.id);
    const quotaBytes = getSellerStorageQuotaBytes(auth.seller);
    const quotaRes = checkStorageQuotaLimits(usedBytes, incomingBytes, quotaBytes, MAX_UPLOAD_BYTES);
    if (!quotaRes.ok) {
      return jsonResponse(
        {
          error: quotaRes.error,
          code: quotaRes.code || 'STORAGE_QUOTA_EXCEEDED',
          usedBytes,
          incomingBytes,
          quotaBytes,
        },
        quotaRes.status,
        cors
      );
    }
    nextFileSizeBytes = incomingBytes;
    nextB2Key = candidateKey;
    nextFileName = String(body.fileName || existing.file_name);
    nextFileSize = b2Check.formattedSize || String(body.fileSize || 'Unknown');
    fileUpdated = true;
  }

  const nextVersion = body.version !== undefined ? String(body.version).trim() || existing.version : existing.version;
  const versionChanged = nextVersion !== existing.version;
  const deliveryType =
    body.deliveryType && ALLOWED_DELIVERY_TYPES.has(body.deliveryType)
      ? body.deliveryType
      : existing.delivery_type;

  const demoUrl =
    body.demoUrl !== undefined ? sanitizeOptionalHttpUrl(body.demoUrl) : existing.demo_url;
  const repoUrl =
    body.repoUrl !== undefined ? sanitizeOptionalHttpUrl(body.repoUrl) : existing.repo_url;
  const previewMediaUrl =
    body.previewMediaUrl !== undefined
      ? sanitizeOptionalHttpUrl(body.previewMediaUrl)
      : existing.preview_media_url;

  let licenseTiersJson = existing.license_tiers_json;
  if (body.licenseTiers !== undefined) {
    const tiersRes = normalizeLicenseTiersInput(body.licenseTiers);
    if (!tiersRes.ok) {
      return jsonResponse({ error: tiersRes.error }, 400, cors);
    }
    licenseTiersJson =
      tiersRes.tiers && tiersRes.tiers.length > 0 ? JSON.stringify(tiersRes.tiers) : null;
  }

  const tagsJson =
    body.tags !== undefined
      ? JSON.stringify(
          Array.isArray(body.tags)
            ? body.tags.map((t) => String(t).trim()).filter(Boolean)
            : String(body.tags)
                .split(',')
                .map((t) => t.trim())
                .filter(Boolean)
        )
      : existing.tags_json;

  const featuresJson =
    body.features !== undefined
      ? JSON.stringify(
          Array.isArray(body.features)
            ? body.features.map((f) => String(f).trim()).filter(Boolean)
            : String(body.features)
                .split('\n')
                .map((f) => f.trim())
                .filter(Boolean)
        )
      : existing.features_json;

  const previewImagesJson =
    body.previewImages !== undefined
      ? JSON.stringify(
          Array.isArray(body.previewImages)
            ? body.previewImages.map((u) => String(u).trim()).filter((u) => u.startsWith('https://'))
            : []
        )
      : existing.preview_images_json;

  const codeSnippetJson =
    body.codeSnippet !== undefined
      ? body.codeSnippet && body.codeSnippet.code
        ? JSON.stringify({
            language: String(body.codeSnippet.language || 'typescript'),
            filename: String(body.codeSnippet.filename || 'index.ts'),
            code: String(body.codeSnippet.code),
          })
        : null
      : existing.code_snippet_json;

  // If previously rejected and updated, resubmit for review (or publish if trusted)
  let nextStatus = existing.status;
  let nextRejectionReason = existing.rejection_reason;
  if (existing.status === 'rejected') {
    nextStatus = auth.seller.is_trusted === 1 || auth.user.role === 'admin' ? 'published' : 'pending_review';
    nextRejectionReason = null;
  }
  if (
    !isDevSandboxEnabled(env) &&
    nextStatus === 'published' &&
    !repoUrl &&
    deliveryType !== 'license_key' &&
    nextFileSizeBytes <= 0
  ) {
    return jsonResponse(
      {
        error: 'Cannot publish product without confirmed file size in cloud storage (B2).',
        code: 'B2_SIZE_UNCONFIRMED',
      },
      400,
      cors
    );
  }

  const changelogNote = String(body.changelogNote || '').trim();
  if (fileUpdated && existing.b2_file_key) {
    await env.DB.prepare(
      `INSERT INTO product_versions (
         id, product_id, version, b2_file_key, file_name, file_size, file_size_bytes, changelog_note
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        `ver_${crypto.randomUUID().slice(0, 12)}`,
        existing.id,
        existing.version || 'v1.0.0',
        existing.b2_file_key,
        existing.file_name || 'archive.zip',
        existing.file_size || 'Unknown',
        Number(existing.file_size_bytes || 0),
        changelogNote ? `Archived before release ${nextVersion}: ${changelogNote}` : `Replaced by ${nextVersion}`
      )
      .run();
  }

  await env.DB.prepare(
    `UPDATE products SET
       title = ?, tagline = ?, description = ?, price_cents = ?, category = ?,
       delivery_type = ?, version = ?, b2_file_key = ?, file_name = ?, file_size = ?, file_size_bytes = ?,
       demo_url = ?, repo_url = ?, preview_media_url = ?, license_tiers_json = ?,
       tags_json = ?, features_json = ?, banner_gradient = ?, preview_images_json = ?,
       code_snippet_json = ?, status = ?, rejection_reason = ?
     WHERE id = ? AND seller_id = ?`
  )
    .bind(
      title,
      body.tagline !== undefined ? String(body.tagline) : existing.tagline,
      body.description !== undefined ? String(body.description) : existing.description,
      priceCents,
      body.category !== undefined ? String(body.category) : existing.category,
      deliveryType,
      nextVersion,
      nextB2Key,
      nextFileName,
      nextFileSize,
      nextFileSizeBytes,
      demoUrl,
      repoUrl,
      previewMediaUrl,
      licenseTiersJson,
      tagsJson,
      featuresJson,
      body.bannerGradient !== undefined ? String(body.bannerGradient) : existing.banner_gradient,
      previewImagesJson,
      codeSnippetJson,
      nextStatus,
      nextRejectionReason,
      existing.id,
      auth.seller.id
    )
    .run();

  if (versionChanged || fileUpdated || changelogNote) {
    const notes = changelogNote
      ? changelogNote.split('\n').map((s) => s.trim()).filter(Boolean)
      : [`Updated package to ${nextVersion}`];
    await env.DB.prepare(
      'INSERT INTO product_changelog (id, product_id, version, changes_json) VALUES (?, ?, ?, ?)'
    )
      .bind(`chg_${crypto.randomUUID().slice(0, 10)}`, existing.id, nextVersion, JSON.stringify(notes))
      .run();
  }

  if ((versionChanged || fileUpdated) && body.notifyBuyers !== false) {
    try {
      await notifyBuyersOfUpdate(env, existing.id, title, nextVersion, changelogNote);
    } catch (emailErr) {
      console.error('Update notification error (non-fatal):', emailErr);
    }
  }

  const updatedRow = await env.DB.prepare(
    `SELECT p.*, s.display_name AS seller_display_name, s.is_trusted AS seller_is_trusted,
            (SELECT COUNT(*) FROM transactions t WHERE t.product_id = p.id AND t.status = 'finished') AS sales_count,
            (SELECT COUNT(*) FROM reviews r WHERE r.product_id = p.id) AS reviews_count,
            (SELECT COALESCE(AVG(r.rating), 0) FROM reviews r WHERE r.product_id = p.id) AS avg_rating,
            (SELECT COUNT(*) FROM license_key_pool kp WHERE kp.product_id = p.id AND kp.status = 'available') AS license_keys_available
     FROM products p LEFT JOIN sellers s ON p.seller_id = s.id WHERE p.id = ?`
  )
    .bind(existing.id)
    .first();
  const changelogMap = await fetchChangelogsMap(env, [existing.id]);

  return jsonResponse(
    {
      success: true,
      id: existing.id,
      version: nextVersion,
      status: nextStatus,
      fileSize: nextFileSize,
      product: updatedRow ? mapProductRow(updatedRow, changelogMap.get(existing.id) || [], true) : undefined,
    },
    200,
    cors
  );
}

async function notifyBuyersOfUpdate(env, productId, title, version, changelogNote) {
  if (!env.RESEND_API_KEY) return;
  const { results } = await env.DB.prepare(
    "SELECT DISTINCT buyer_email FROM transactions WHERE product_id = ? AND status = 'finished'"
  )
    .bind(productId)
    .all();

  const siteBase = getSiteBase(null, env);
  for (const row of results || []) {
    await sendResendEmail(env, {
      to: row.buyer_email,
      subject: `Update Available: ${title} (${version})`,
      html: `
        <div style="font-family: system-ui, sans-serif; max-width: 540px; margin: 0 auto; padding: 24px; background: #0f172a; color: #e2e8f0; border-radius: 12px;">
          <h2 style="color: #22d3ee; margin-top: 0;">New Release: ${escapeHtml(title)} ${escapeHtml(version)}</h2>
          <p>The creator has published an update for a digital product in your ZenxusBay Library.</p>
          ${changelogNote ? `<p style="background: #1e293b; padding: 12px; border-radius: 8px; font-size: 13px;">${escapeHtml(changelogNote)}</p>` : ''}
          <p style="margin: 24px 0;">
            <a href="${siteBase}/purchases" style="display: inline-block; background: #06b6d4; color: #020617; font-weight: 700; padding: 12px 24px; border-radius: 8px; text-decoration: none;">Download Update in My Library</a>
          </p>
        </div>
      `,
    });
  }
}

async function handleDeleteProduct(id, request, env, cors) {
  const { auth, error } = await requireSeller(request, env, cors);
  if (error) return error;

  const existing = await env.DB.prepare(
    "SELECT id, b2_file_key, status FROM products WHERE id = ? AND seller_id = ? AND status != 'archived'"
  )
    .bind(String(id), auth.seller.id)
    .first();

  if (!existing) {
    return jsonResponse({ error: 'Product not found or access denied' }, 404, cors);
  }

  const txCountRow = await env.DB.prepare(
    'SELECT COUNT(*) AS cnt FROM transactions WHERE product_id = ?'
  )
    .bind(existing.id)
    .first();

  if (Number(txCountRow?.cnt || 0) > 0) {
    await env.DB.prepare("UPDATE products SET status = 'archived' WHERE id = ? AND seller_id = ?")
      .bind(existing.id, auth.seller.id)
      .run();
    return jsonResponse({ success: true, archived: true }, 200, cors);
  }

  const archivedVersionKeysRes = await env.DB.prepare(
    'SELECT b2_file_key FROM product_versions WHERE product_id = ?'
  )
    .bind(existing.id)
    .all()
    .catch(() => ({ results: [] }));

  await env.DB.prepare('DELETE FROM products WHERE id = ? AND seller_id = ?')
    .bind(existing.id, auth.seller.id)
    .run();

  const keysToConsider = [
    existing.b2_file_key,
    ...(archivedVersionKeysRes.results || []).map((r) => r.b2_file_key),
  ].filter((k) => k && String(k).startsWith(`products/${auth.seller.id}/`));

  for (const key of keysToConsider) {
    const refRow = await env.DB.prepare(
      'SELECT COUNT(*) AS cnt FROM products WHERE b2_file_key = ?'
    )
      .bind(key)
      .first();
    if (Number(refRow?.cnt || 0) === 0) {
      try {
        await deleteB2Object(key, env);
      } catch (b2Err) {
        console.error('B2 delete cleanup error (non-fatal):', b2Err);
      }
    }
  }

  return jsonResponse({ success: true, deleted: true }, 200, cors);
}

// ==========================================
// DIRECT BACKBLAZE B2 UPLOAD & OBJECT CHECKS
// ==========================================
async function handleGetUploadUrl(request, env, cors) {
  const { auth, error } = await requireSeller(request, env, cors);
  if (error) return error;

  if (!hasB2StorageConfig(env)) {
    return jsonResponse({ error: 'File object storage is not configured on this server.' }, 503, cors);
  }

  const body = await request.json().catch(() => ({}));
  const fileName = String(body.fileName || '').trim();
  if (!fileName) {
    return jsonResponse({ error: 'fileName is required' }, 400, cors);
  }

  const fileSizeBytes = Number(body.fileSizeBytes || 0);
  if (Number.isFinite(fileSizeBytes) && fileSizeBytes > 0) {
    // Replacements archive previous releases in product_versions, so keep full storage usage
    const usedBytes = await getSellerStorageUsageBytesD1(env, auth.seller.id);
    const quotaBytes = getSellerStorageQuotaBytes(auth.seller);
    const quotaRes = checkStorageQuotaLimits(usedBytes, fileSizeBytes, quotaBytes, MAX_UPLOAD_BYTES);
    if (!quotaRes.ok) {
      return jsonResponse(
        {
          error: quotaRes.error,
          code: quotaRes.code || 'STORAGE_QUOTA_EXCEEDED',
          usedBytes,
          incomingBytes: fileSizeBytes,
          quotaBytes,
        },
        quotaRes.status,
        cors
      );
    }
  }

  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const fileKey = `products/${auth.seller.id}/${Date.now()}_${crypto.randomUUID().slice(0, 6)}_${safeName}`;

  const uploadUrl = await createB2PresignedUrl({
    method: 'PUT',
    key: fileKey,
    expiresIn: 900,
    env,
  });

  return jsonResponse({ uploadUrl, fileKey }, 200, cors);
}

async function verifyB2ObjectAndSize(key, env) {
  if (!hasB2StorageConfig(env)) {
    if (isDevSandboxEnabled(env)) {
      return { ok: true, sizeBytes: 0, formattedSize: null };
    }
    return { ok: false, status: 503, error: 'Object storage is not configured on this server.' };
  }
  const headUrl = await createB2PresignedUrl({
    method: 'HEAD',
    key,
    expiresIn: 120,
    env,
  });
  const res = await fetch(headUrl, { method: 'HEAD', signal: AbortSignal.timeout(EXTERNAL_FETCH_TIMEOUT_MS) });
  if (!res.ok) {
    return { ok: false, status: 400, error: 'Uploaded file not found in cloud storage' };
  }
  const contentLength = Number(res.headers.get('content-length') || 0);
  if (!Number.isFinite(contentLength) || contentLength <= 0) {
    return { ok: false, status: 400, error: 'Uploaded file cannot be empty' };
  }
  if (contentLength > MAX_UPLOAD_BYTES) {
    return { ok: false, status: 413, error: 'Uploaded file exceeds the 500 MB limit' };
  }
  return { ok: true, sizeBytes: contentLength, formattedSize: formatFileSize(contentLength) };
}

async function deleteB2Object(key, env) {
  if (!hasB2StorageConfig(env)) {
    return;
  }
  const deleteUrl = await createB2PresignedUrl({
    method: 'DELETE',
    key,
    expiresIn: 120,
    env,
  });
  await fetch(deleteUrl, { method: 'DELETE', signal: AbortSignal.timeout(EXTERNAL_FETCH_TIMEOUT_MS) });
}

// ==========================================
// CHECKOUT (PLATFORM ESCROW + PRO BYOG DIRECT)
// ==========================================
async function createGatewayCheckoutInvoice({
  env,
  request,
  cors,
  routing,
  storeRow,
  decryptedStoreKey,
  seller,
  orderId,
  accessToken,
  totalAmount,
  description,
  payCurrency,
  siteBase,
}) {
  const isDirectMerchant = routing.paymentMode === 'merchant_direct';
  const activeNowPaymentsKey =
    isDirectMerchant && routing.gateway === 'nowpayments'
      ? decryptedStoreKey
      : env.NOWPAYMENTS_API_KEY;

  if (routing.gateway === 'nowpayments' && !isDirectMerchant && !hasNowPaymentsCheckoutConfig(env)) {
    return { error: jsonResponse({ error: 'Crypto checkout gateway is not configured on this server.' }, 503, cors) };
  }

  let invoiceId = `${Math.floor(5000000000 + Math.random() * 900000000)}`;
  let invoiceUrl = `${siteBase}/purchases?order_id=${encodeURIComponent(orderId)}&token=${encodeURIComponent(accessToken)}`;
  let estimatedAmount = null;
  let walletconnectMeta = null;

  if (routing.gateway === 'nowpayments' && activeNowPaymentsKey) {
    if (payCurrency) {
      try {
        const estRes = await fetch(
          `https://api.nowpayments.io/v1/estimate?amount=${totalAmount}&currency_from=usd&currency_to=${encodeURIComponent(payCurrency)}`,
          {
            headers: { 'x-api-key': activeNowPaymentsKey },
            signal: AbortSignal.timeout(8000),
          }
        );
        if (estRes.ok) {
          const estData = await estRes.json();
          if (estData.estimated_amount) {
            estimatedAmount = Number(estData.estimated_amount);
          }
        }
      } catch {
        // non-fatal
      }
    }

    const ipnUrl =
      isDirectMerchant && storeRow?.slug
        ? `${new URL(request.url).origin}/api/webhooks/nowpayments/${encodeURIComponent(storeRow.slug)}`
        : `${new URL(request.url).origin}/api/nowpayments-ipn`;

    const invoicePayload = {
      price_amount: totalAmount,
      price_currency: 'usd',
      order_id: orderId,
      order_description: description,
      ipn_callback_url: ipnUrl,
      success_url: `${siteBase}/purchases?order_id=${encodeURIComponent(orderId)}&token=${encodeURIComponent(accessToken)}`,
      cancel_url: `${siteBase}/?canceled=1`,
    };
    if (payCurrency) {
      invoicePayload.pay_currency = payCurrency;
    }

    const invoiceRes = await fetch('https://api.nowpayments.io/v1/invoice', {
      method: 'POST',
      headers: {
        'x-api-key': activeNowPaymentsKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(invoicePayload),
      signal: AbortSignal.timeout(EXTERNAL_FETCH_TIMEOUT_MS),
    });

    if (!invoiceRes.ok) {
      const errorText = await invoiceRes.text();
      return { error: jsonResponse({ error: `NOWPayments error: ${errorText}` }, invoiceRes.status, cors) };
    }

    const invoiceData = await invoiceRes.json();
    invoiceId = String(invoiceData.id);
    invoiceUrl = invoiceData.invoice_url || invoiceUrl;
  } else if (routing.gateway === 'cryptomus') {
    const creds = isDirectMerchant
      ? parseCryptomusCredentials(decryptedStoreKey)
      : parseCryptomusCredentials(env.CRYPTOMUS_API_KEY, env.CRYPTOMUS_MERCHANT_ID);

    if (!creds.merchantId || !creds.apiKey) {
      return {
        error: jsonResponse(
          {
            error: isDirectMerchant
              ? 'Cryptomus requires "merchantId:apiKey" credentials in Vendor Store settings.'
              : 'Cryptomus gateway is not configured on this server.',
          },
          isDirectMerchant ? 400 : 503,
          cors
        ),
      };
    }

    const callbackUrl = storeRow?.slug
      ? `${new URL(request.url).origin}/api/webhooks/cryptomus/${encodeURIComponent(storeRow.slug)}`
      : `${new URL(request.url).origin}/api/webhooks/cryptomus/platform`;

    const cryptomusPayload = {
      amount: totalAmount.toFixed(2),
      currency: 'USD',
      order_id: orderId,
      url_return: `${siteBase}/purchases?order_id=${encodeURIComponent(orderId)}&token=${encodeURIComponent(accessToken)}`,
      url_success: `${siteBase}/purchases?order_id=${encodeURIComponent(orderId)}&token=${encodeURIComponent(accessToken)}`,
      url_callback: callbackUrl,
      is_payment_multiple: false,
    };
    const payloadStr = JSON.stringify(cryptomusPayload);
    const sign = md5Hex(utf8ToBase64(payloadStr) + creds.apiKey);

    const cryptomusRes = await fetch('https://api.cryptomus.com/v1/payment', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        merchant: creds.merchantId,
        sign,
      },
      body: payloadStr,
      signal: AbortSignal.timeout(EXTERNAL_FETCH_TIMEOUT_MS),
    });
    const cryptomusData = await cryptomusRes.json().catch(() => ({}));
    if (!cryptomusRes.ok || cryptomusData?.state !== 0 || !cryptomusData?.result?.url) {
      return {
        error: jsonResponse(
          { error: cryptomusData?.message || `Cryptomus error (${cryptomusRes.status})` },
          cryptomusRes.ok ? 502 : cryptomusRes.status,
          cors
        ),
      };
    }
    invoiceId = String(cryptomusData.result.uuid || invoiceId);
    invoiceUrl = String(cryptomusData.result.url);
  } else if (routing.gateway === 'walletconnect') {
    if (!isWalletConnectEnabled(env)) {
      return {
        error: jsonResponse(
          {
            error:
              'WalletConnect checkout is disabled in production until on-chain tx_hash verification is implemented.',
          },
          400,
          cors
        ),
      };
    }
    const recipientAddress = String(storeRow?.wallet_address || seller?.wallet_address || '').trim();
    if (!recipientAddress || recipientAddress.toLowerCase() === '0xadmin') {
      return {
        error: jsonResponse(
          { error: 'Seller EVM payout wallet address is required for WalletConnect checkout.' },
          400,
          cors
        ),
      };
    }
    const preferredCurrency = String(storeRow?.preferred_currency || 'USDT').trim().toUpperCase();
    invoiceUrl = `${siteBase}/purchases?order_id=${encodeURIComponent(orderId)}&token=${encodeURIComponent(accessToken)}&gateway=walletconnect&wallet=${encodeURIComponent(recipientAddress)}`;
    walletconnectMeta = {
      projectId: isDirectMerchant ? decryptedStoreKey : String(env.WALLETCONNECT_PROJECT_ID || '').trim() || null,
      recipientAddress,
      amountUSD: totalAmount,
      preferredCurrency,
    };
  }

  return { invoiceId, invoiceUrl, estimatedAmount, walletconnectMeta };
}

async function validatePromoForCheckoutD1(env, sellerId, productId, rawCode, baseCents) {
  const normalizedCode = String(rawCode || '').trim().toUpperCase();
  if (!normalizedCode) {
    return { ok: false, status: 400, error: 'Promo code is required' };
  }
  const promo = await env.DB.prepare(
    'SELECT * FROM promo_codes WHERE seller_id = ? AND UPPER(code) = ? AND is_active = 1 LIMIT 1'
  )
    .bind(sellerId, normalizedCode)
    .first()
    .catch(() => null);

  if (!promo) {
    return { ok: false, status: 404, error: 'Promo code not found or inactive' };
  }
  if (promo.product_id && promo.product_id !== productId) {
    return { ok: false, status: 400, error: 'Promo code is not valid for this product' };
  }
  if (promo.expires_at && Date.parse(promo.expires_at) <= Date.now()) {
    return { ok: false, status: 400, error: 'Promo code has expired' };
  }
  if (promo.max_uses !== null && promo.max_uses !== undefined && Number(promo.uses_count || 0) >= Number(promo.max_uses)) {
    return { ok: false, status: 409, error: 'Promo code usage limit reached' };
  }

  const pct = Math.min(90, Math.max(1, Number(promo.discount_pct || 0)));
  const rawDiscount = Math.round((baseCents * pct) / 100);
  const finalCents = Math.max(100, baseCents - rawDiscount);
  const discountCents = Math.max(0, baseCents - finalCents);

  return {
    ok: true,
    promo,
    code: promo.code,
    discountPct: pct,
    discountCents,
    finalCents,
  };
}

async function handlePromoValidate(request, env, cors) {
  const body = await request.json().catch(() => ({}));
  const productId = String(body.product_id || '').trim();
  const code = String(body.code || '').trim();
  const tierId = typeof body.tier_id === 'string' ? body.tier_id.trim() : '';

  if (!productId || !code) {
    return jsonResponse({ error: 'product_id and code are required' }, 400, cors);
  }

  const product = await env.DB.prepare(
    "SELECT id, seller_id, price_cents, license_tiers_json FROM products WHERE (id = ? OR slug = ?) AND status = 'published'"
  )
    .bind(productId, productId)
    .first();

  if (!product) {
    return jsonResponse({ error: 'Product not found' }, 404, cors);
  }

  let unitPriceCents = Number(product.price_cents);
  if (tierId && product.license_tiers_json) {
    const tiers = safeParseJsonArray(product.license_tiers_json, []);
    const matchedTier = tiers.find((t) => t && t.id === tierId && Number(t.priceUSD) > 0);
    if (matchedTier) {
      unitPriceCents = usdToCents(matchedTier.priceUSD);
    }
  }

  const check = await validatePromoForCheckoutD1(env, product.seller_id, product.id, code, unitPriceCents);
  if (!check.ok) {
    return jsonResponse({ valid: false, error: check.error }, check.status, cors);
  }

  return jsonResponse(
    {
      valid: true,
      code: check.code,
      discountPct: check.discountPct,
      originalUSD: centsToUsd(unitPriceCents),
      discountUSD: centsToUsd(check.discountCents),
      finalPriceUSD: centsToUsd(check.finalCents),
    },
    200,
    cors
  );
}

async function handleCreatePayment(request, env, cors) {
  const body = await request.json().catch(() => ({}));
  const turnstile = await verifyTurnstileIfConfigured(request, body, env);
  if (!turnstile.ok) {
    return jsonResponse({ error: turnstile.error }, 400, cors);
  }

  const productId = String(body.product_id || '').trim();
  const buyerEmail = String(body.buyer_email || '').trim().toLowerCase();
  const rawPayCurrency = String(body.pay_currency || '').trim().toLowerCase();
  const payCurrency = ALLOWED_PAY_CURRENCIES.has(rawPayCurrency) ? rawPayCurrency : null;
  const tierId = typeof body.tier_id === 'string' ? body.tier_id.trim() : '';
  const promoCodeRaw = typeof body.promo_code === 'string' ? body.promo_code.trim() : '';

  if (!productId) {
    return jsonResponse({ error: 'product_id is required' }, 400, cors);
  }
  if (!EMAIL_RE.test(buyerEmail)) {
    return jsonResponse({ error: 'Valid buyer_email is required' }, 400, cors);
  }

  const product = await env.DB.prepare(
    "SELECT id, seller_id, store_id, title, price_cents, license_tiers_json FROM products WHERE (id = ? OR slug = ?) AND status = 'published'"
  )
    .bind(productId, productId)
    .first();

  if (!product) {
    return jsonResponse({ error: 'Product not found in database' }, 404, cors);
  }

  let unitPriceCents = Number(product.price_cents);
  let tierName = null;
  if (tierId && product.license_tiers_json) {
    const tiers = safeParseJsonArray(product.license_tiers_json, []);
    const matchedTier = tiers.find((t) => t && t.id === tierId && Number(t.priceUSD) > 0);
    if (matchedTier) {
      unitPriceCents = usdToCents(matchedTier.priceUSD);
      tierName = String(matchedTier.name || '').trim() || null;
    }
  }

  let appliedPromoCode = null;
  let discountCents = 0;
  let totalCents = unitPriceCents;
  let promoIdToConsume = null;

  if (promoCodeRaw) {
    const promoCheck = await validatePromoForCheckoutD1(
      env,
      product.seller_id,
      product.id,
      promoCodeRaw,
      unitPriceCents
    );
    if (!promoCheck.ok) {
      return jsonResponse({ error: promoCheck.error }, promoCheck.status, cors);
    }
    appliedPromoCode = promoCheck.code;
    discountCents = promoCheck.discountCents;
    totalCents = promoCheck.finalCents;
    promoIdToConsume = promoCheck.promo.id;
  }

  const rawSeller = await env.DB.prepare(`SELECT ${SELLER_SELECT_COLS} FROM sellers WHERE id = ?`)
    .bind(product.seller_id)
    .first();
  const seller = rawSeller ? await enforceSellerPlanLifecycleD1(env, rawSeller) : null;

  const storeRow = product.store_id
    ? await env.DB.prepare('SELECT * FROM stores WHERE id = ?').bind(product.store_id).first()
    : await env.DB.prepare('SELECT * FROM stores WHERE owner_id = ? LIMIT 1').bind(product.seller_id).first();

  let decryptedStoreKey = null;
  if (storeRow?.gateway_api_key_enc && env.GATEWAY_ENCRYPTION_KEY) {
    try {
      decryptedStoreKey = await decryptGatewayApiKey(storeRow.gateway_api_key_enc, env.GATEWAY_ENCRYPTION_KEY);
    } catch {
      decryptedStoreKey = null;
    }
  }

  if (storeRow?.gateway === 'walletconnect' && !isWalletConnectEnabled(env)) {
    return jsonResponse(
      {
        error:
          'WalletConnect checkout is disabled in production until on-chain tx_hash verification is implemented.',
      },
      400,
      cors
    );
  }

  const routing = resolvePaymentRouting(seller, storeRow, decryptedStoreKey, Date.now(), env);
  const isDirectMerchant = routing.paymentMode === 'merchant_direct';

  const orderId = `ORDER-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  const accessToken = crypto.randomUUID();
  const sellerShareCents = isDirectMerchant ? totalCents : Math.round(totalCents * 0.95);
  const platformShareCents = totalCents - sellerShareCents;
  const totalAmount = centsToUsd(totalCents);
  const siteBase = getSiteBase(request, env);

  if (promoIdToConsume) {
    const consumeRes = await env.DB.prepare(
      'UPDATE promo_codes SET uses_count = uses_count + 1 WHERE id = ? AND is_active = 1 AND (max_uses IS NULL OR uses_count < max_uses)'
    )
      .bind(promoIdToConsume)
      .run();
    if (!consumeRes?.meta || consumeRes.meta.changes !== 1) {
      return jsonResponse({ error: 'Promo code usage limit reached' }, 409, cors);
    }
  }

  const inv = await createGatewayCheckoutInvoice({
    env,
    request,
    cors,
    routing,
    storeRow,
    decryptedStoreKey,
    seller,
    orderId,
    accessToken,
    totalAmount,
    description: `Purchase: ${product.title}${tierName ? ` (${tierName})` : ''}`,
    payCurrency,
    siteBase,
  });
  if (inv.error) return inv.error;

  await env.DB.prepare(
    `INSERT INTO transactions (
      id, order_id, access_token, product_id, seller_id, store_id, buyer_email,
      total_cents, seller_share_cents, platform_share_cents, payment_mode, platform_fee_pct,
      pay_currency, tier_name, promo_code, discount_cents, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'waiting')`
  )
    .bind(
      inv.invoiceId,
      orderId,
      accessToken,
      String(product.id),
      String(product.seller_id),
      storeRow?.id || null,
      buyerEmail,
      totalCents,
      sellerShareCents,
      platformShareCents,
      routing.paymentMode,
      routing.platformFeePct,
      payCurrency,
      tierName,
      appliedPromoCode,
      discountCents
    )
    .run();

  return jsonResponse(
    {
      order_id: orderId,
      invoice_id: inv.invoiceId,
      invoice_url: inv.invoiceUrl,
      access_token: accessToken,
      amount: totalAmount,
      pay_currency: payCurrency,
      tier_name: tierName,
      promo_code: appliedPromoCode,
      discount_usd: centsToUsd(discountCents),
      estimated_amount: inv.estimatedAmount,
      payment_mode: routing.paymentMode,
      platform_fee_pct: routing.platformFeePct,
      gateway: routing.gateway,
      ...(inv.walletconnectMeta ? { walletconnect: inv.walletconnectMeta } : {}),
    },
    200,
    cors
  );
}

// ==========================================
// NOWPAYMENTS IPN WEBHOOK (ATOMIC + INTERMEDIATE + SMART LICENSES)
// ==========================================
async function claimPooledLicenseKeyD1(env, productId, orderId) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const candidate = await env.DB.prepare(
      "SELECT id, license_key, max_activations FROM license_key_pool WHERE product_id = ? AND status = 'available' ORDER BY created_at ASC LIMIT 1"
    )
      .bind(productId)
      .first()
      .catch(() => null);
    if (!candidate) return null;

    const claim = await env.DB.prepare(
      "UPDATE license_key_pool SET status = 'assigned', assigned_order_id = ?, assigned_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'available'"
    )
      .bind(orderId, candidate.id)
      .run();
    if (claim?.meta?.changes === 1) {
      return {
        licenseKey: candidate.license_key,
        maxActivations: Number(candidate.max_activations || 3),
      };
    }
  }
  return null;
}

async function settleOrderTransactionD1(env, tx, nextStatus, payCurrencyRaw = null) {
  const status = String(nextStatus || '').toLowerCase();
  const normalizedPayCurrency = payCurrencyRaw ? String(payCurrencyRaw).toLowerCase() : null;

  if (status === 'finished' || status === 'confirmed' || status === 'paid' || status === 'paid_over') {
    if (tx.status !== 'finished') {
      const product = await env.DB.prepare('SELECT id, title, delivery_type FROM products WHERE id = ?')
        .bind(tx.product_id)
        .first();
      const needsLicenseKey = product?.delivery_type === 'license_key' || product?.delivery_type === 'both';

      let licenseKey = null;
      let maxActivations = 3;
      if (needsLicenseKey) {
        const pooled = await claimPooledLicenseKeyD1(env, tx.product_id, tx.order_id);
        if (pooled) {
          licenseKey = pooled.licenseKey;
          maxActivations = pooled.maxActivations;
        } else {
          licenseKey = `KEY-${crypto.randomUUID().slice(0, 4).toUpperCase()}-${crypto.randomUUID().slice(0, 4).toUpperCase()}-${crypto.randomUUID().slice(0, 4).toUpperCase()}`;
        }
      }

      // Atomic conditional update to prevent double-credit race condition
      const updateRes = await env.DB.prepare(
        "UPDATE transactions SET status = 'finished', license_key = ?, pay_currency = COALESCE(?, pay_currency), paid_at = CURRENT_TIMESTAMP WHERE id = ? AND status != 'finished'"
      )
        .bind(licenseKey, normalizedPayCurrency, tx.id)
        .run();

      if (updateRes.meta && updateRes.meta.changes === 1) {
        if (tx.payment_mode !== 'merchant_direct') {
          await env.DB.prepare('UPDATE sellers SET balance_cents = balance_cents + ? WHERE id = ?')
            .bind(tx.seller_share_cents, tx.seller_id)
            .run();
        }

        if (licenseKey) {
          await env.DB.prepare(
            `INSERT OR IGNORE INTO license_keys (
              id, license_key, product_id, order_id, buyer_email, status, activations_count, max_activations
            ) VALUES (?, ?, ?, ?, ?, 'active', 0, ?)`
          )
            .bind(
              `lic_${crypto.randomUUID().slice(0, 10)}`,
              licenseKey,
              tx.product_id,
              tx.order_id,
              tx.buyer_email,
              maxActivations
            )
            .run();
        }

        try {
          await sendOrderNotifications(env, tx, licenseKey, product);
        } catch (emailErr) {
          console.error('Transactional email error (ignored for webhook 200 OK):', emailErr);
        }
      }
      return { status: 'finished', licenseKey };
    }
    return { status: 'finished', licenseKey: tx.license_key || null };
  } else if (status === 'confirming' || status === 'sending' || status === 'partially_paid') {
    await env.DB.prepare(
      "UPDATE transactions SET status = ?, pay_currency = COALESCE(?, pay_currency) WHERE id = ? AND status NOT IN ('finished', 'expired', 'failed')"
    )
      .bind(status, normalizedPayCurrency, tx.id)
      .run();
    return { status };
  } else if (status === 'expired' || status === 'failed' || status === 'cancel') {
    const mapped = status === 'cancel' ? 'failed' : status;
    await env.DB.prepare(
      "UPDATE transactions SET status = ? WHERE id = ? AND status NOT IN ('finished', 'expired', 'failed')"
    )
      .bind(mapped, tx.id)
      .run();
    return { status: mapped };
  }
  return { status: tx.status };
}

async function handleIPN(request, env) {
  if (!hasNowPaymentsIpnConfig(env)) {
    return new Response('IPN secret not configured', { status: 503 });
  }
  const signature = request.headers.get('x-nowpayments-sig');
  if (!signature) return new Response('Missing signature', { status: 401 });

  const rawPayload = await request.text();
  let event;
  try {
    event = JSON.parse(rawPayload);
  } catch {
    return new Response('Invalid JSON', { status: 400 });
  }

  const sortedPayload = JSON.stringify(sortObjectDeep(event));
  const isValid = await verifySignature(sortedPayload, signature, env.NOWPAYMENTS_IPN_SECRET);
  if (!isValid) return new Response('Invalid signature', { status: 401 });

  const paymentId = String(event.payment_id || '');
  const invoiceId = String(event.invoice_id || '');
  const orderId = String(event.order_id || '');
  const status = String(event.payment_status || '').toLowerCase();

  const tx = await env.DB.prepare(
    'SELECT * FROM transactions WHERE id = ? OR id = ? OR order_id = ?'
  )
    .bind(invoiceId, paymentId, orderId)
    .first();

  if (!tx) {
    const billingInv = await env.DB.prepare(
      'SELECT id, seller_id, kind, amount_cents, status, invoice_url, created_at, paid_at FROM billing_invoices WHERE id = ? OR id = ? LIMIT 1'
    )
      .bind(orderId, invoiceId)
      .first();

    if (billingInv && (status === 'finished' || status === 'confirmed' || status === 'paid' || status === 'paid_over')) {
      const expectedAmount = centsToUsd(billingInv.amount_cents);
      const paidPriceAmount = parseFloat(event.price_amount || 0);
      const actuallyPaid = parseFloat(event.actually_paid || 0);
      const payAmount = parseFloat(event.pay_amount || 0);

      if (Math.abs(paidPriceAmount - expectedAmount) > 0.05) {
        return new Response('Price amount mismatch', { status: 400 });
      }
      if (payAmount > 0 && actuallyPaid < payAmount * 0.98) {
        return new Response('Underpaid transaction', { status: 400 });
      }
      await settleBillingInvoiceD1(env, billingInv);
    }
    return new Response('OK', { status: 200 });
  }

  if ((status === 'finished' || status === 'confirmed' || status === 'paid' || status === 'paid_over') && tx.status !== 'finished') {
    const expectedAmount = centsToUsd(tx.total_cents);
    const paidPriceAmount = parseFloat(event.price_amount || 0);
    const actuallyPaid = parseFloat(event.actually_paid || 0);
    const payAmount = parseFloat(event.pay_amount || 0);

    if (Math.abs(paidPriceAmount - expectedAmount) > 0.05) {
      return new Response('Price amount mismatch', { status: 400 });
    }
    if (payAmount > 0 && actuallyPaid < payAmount * 0.98) {
      return new Response('Underpaid transaction', { status: 400 });
    }
  }

  await settleOrderTransactionD1(env, tx, status, event.pay_currency);
  return new Response('OK', { status: 200 });
}

async function sendOrderNotifications(env, tx, licenseKey, product) {
  const sellerUser = await env.DB.prepare('SELECT email, display_name FROM users WHERE id = ?')
    .bind(tx.seller_id)
    .first();

  const siteBase = getSiteBase(null, env);
  const vaultUrl = `${siteBase}/purchases?order_id=${encodeURIComponent(tx.order_id)}&token=${encodeURIComponent(tx.access_token)}`;
  const productTitle = product?.title || 'Digital Product';

  const buyerEmailHtml = `
    <div style="font-family: system-ui, sans-serif; max-width: 540px; margin: 0 auto; padding: 24px; background: #0f172a; color: #e2e8f0; border-radius: 12px;">
      <h2 style="color: #22d3ee; margin-top: 0;">Order Confirmed: ${escapeHtml(productTitle)}</h2>
      <p>Thank you for your crypto purchase on ZenxusBay (Order <code>${escapeHtml(tx.order_id)}</code>).</p>
      ${licenseKey && product?.delivery_type !== 'file' ? `<p style="background: #1e293b; padding: 12px; border-radius: 8px; font-family: monospace; color: #fbbf24;">License Key: <strong>${escapeHtml(licenseKey)}</strong></p>` : ''}
      <p style="margin: 24px 0;">
        <a href="${vaultUrl}" style="display: inline-block; background: #10b981; color: #020617; font-weight: 700; padding: 12px 24px; border-radius: 8px; text-decoration: none;">Download Your Digital Asset</a>
      </p>
      <p style="font-size: 12px; color: #94a3b8;">Your signed download link is valid for 15 minutes and can be regenerated anytime in ${siteBase}/purchases.</p>
    </div>
  `;

  if (env.RESEND_API_KEY) {
    await sendResendEmail(env, {
      to: tx.buyer_email,
      subject: `Your ZenxusBay Purchase: ${productTitle}`,
      html: buyerEmailHtml,
    });
  } else {
    console.log(`[ZenxusBay Buyer Email] ${tx.buyer_email} -> ${vaultUrl} (${licenseKey || 'no-key'})`);
  }

  if (sellerUser?.email) {
    const shareUsd = centsToUsd(tx.seller_share_cents).toFixed(2);
    const isDirect = tx.payment_mode === 'merchant_direct' || Number(tx.platform_fee_pct) === 0;
    const earningsLabel = isDirect
      ? 'Direct Merchant Payout Received (100% — 0% platform fee)'
      : 'Net Earnings Credited (95%)';
    const sellerHtml = `
      <div style="font-family: system-ui, sans-serif; max-width: 540px; margin: 0 auto; padding: 24px; background: #0f172a; color: #e2e8f0; border-radius: 12px;">
        <h2 style="color: #34d399; margin-top: 0;">New Sale Completed!</h2>
        <p>Your product <strong>${escapeHtml(productTitle)}</strong> was purchased (Order <code>${escapeHtml(tx.order_id)}</code>).</p>
        <p style="font-size: 16px;">${earningsLabel}: <strong style="color: #22d3ee;">$${shareUsd} USD</strong></p>
        <p style="margin: 24px 0;">
          <a href="${siteBase}/vendor" style="display: inline-block; background: #06b6d4; color: #020617; font-weight: 700; padding: 12px 24px; border-radius: 8px; text-decoration: none;">Open Vendor Studio</a>
        </p>
      </div>
    `;
    if (env.RESEND_API_KEY) {
      await sendResendEmail(env, {
        to: sellerUser.email,
        subject: `New ZenxusBay Sale: +$${shareUsd} USD (${productTitle})`,
        html: sellerHtml,
      });
    } else {
      console.log(`[ZenxusBay Seller Email] ${sellerUser.email} -> +$${shareUsd} USD`);
    }
  }
}

// ==========================================
// SECURE ORDER STATUS & AUTHENTICATED LIBRARY
// ==========================================
async function handleOrderStatus(request, env, cors) {
  const url = new URL(request.url);
  const orderId = url.searchParams.get('order_id');
  const accessToken = url.searchParams.get('token');
  if (!orderId) return jsonResponse({ error: 'order_id is required' }, 400, cors);

  const tx = await env.DB.prepare('SELECT * FROM transactions WHERE order_id = ?')
    .bind(orderId)
    .first();
  if (!tx) return jsonResponse({ error: 'Order not found' }, 404, cors);

  const hasValidToken = Boolean(accessToken && accessToken === tx.access_token);
  let hasBuyerAuth = false;
  if (!hasValidToken) {
    const auth = await requireAuth(request, env);
    hasBuyerAuth = Boolean(
      auth && auth.user.email && auth.user.email.toLowerCase() === tx.buyer_email.toLowerCase()
    );
  }

  if (!hasValidToken && !hasBuyerAuth) {
    return jsonResponse({ error: 'Forbidden: valid access token or buyer authentication required' }, 403, cors);
  }

  const product = await env.DB.prepare(
    'SELECT title, file_name, b2_file_key, digital_content, delivery_type, version FROM products WHERE id = ?'
  )
    .bind(tx.product_id)
    .first();

  const receiptBase = {
    status: tx.status,
    order_id: tx.order_id,
    pay_currency: tx.pay_currency,
    product_id: tx.product_id,
    product_title: product?.title || 'Digital Asset',
    product_version: product?.version || 'v1.0.0',
    total_usd: centsToUsd(tx.total_cents),
    tier_name: tx.tier_name || null,
    promo_code: tx.promo_code || null,
    discount_usd: tx.discount_cents ? centsToUsd(tx.discount_cents) : 0,
    payment_mode: tx.payment_mode || 'platform_escrow',
    buyer_email_masked: maskEmail(tx.buyer_email),
    created_at: tx.created_at,
    paid_at: tx.paid_at || null,
  };

  if (tx.status === 'finished') {
    let downloadUrl = null;
    if (product?.b2_file_key && product?.delivery_type !== 'license_key') {
      downloadUrl = await createB2PresignedUrl({
        method: 'GET',
        key: product.b2_file_key,
        expiresIn: 900,
        downloadFileName: product.file_name || 'archive.zip',
        env,
      });
    }

    const { results: versionRows } = await env.DB.prepare(
      'SELECT id, version, file_name, file_size, changelog_note, created_at FROM product_versions WHERE product_id = ? ORDER BY created_at DESC LIMIT 20'
    )
      .bind(tx.product_id)
      .all()
      .catch(() => ({ results: [] }));

    return jsonResponse(
      {
        ...receiptBase,
        file_name: product?.file_name || 'archive.zip',
        delivery_type: product?.delivery_type || 'both',
        license_key: tx.license_key || null,
        download_url: downloadUrl,
        digital_content: product?.digital_content || null,
        versions: (versionRows || []).map((v) => ({
          id: v.id,
          version: v.version,
          fileName: v.file_name,
          fileSize: v.file_size,
          changelogNote: v.changelog_note || undefined,
          createdAt: v.created_at,
          downloadUrl: `/api/orders/${encodeURIComponent(tx.order_id)}/versions/${encodeURIComponent(v.id)}/download?token=${encodeURIComponent(tx.access_token)}`,
        })),
      },
      200,
      cors
    );
  }

  return jsonResponse(receiptBase, 200, cors);
}

async function authorizeBuyerOrderAccess(orderId, bodyToken, request, env, cors) {
  const tx = await env.DB.prepare('SELECT * FROM transactions WHERE order_id = ?')
    .bind(orderId)
    .first();
  if (!tx) {
    return { error: jsonResponse({ error: 'Order not found' }, 404, cors) };
  }
  const hasValidToken = Boolean(bodyToken && bodyToken === tx.access_token);
  let hasBuyerAuth = false;
  if (!hasValidToken) {
    const auth = await requireAuth(request, env);
    hasBuyerAuth = Boolean(
      auth && auth.user.email && auth.user.email.toLowerCase() === tx.buyer_email.toLowerCase()
    );
  }
  if (!hasValidToken && !hasBuyerAuth) {
    return {
      error: jsonResponse(
        { error: 'Forbidden: valid access token or buyer authentication required' },
        403,
        cors
      ),
    };
  }
  return { tx };
}

async function handleDownloadOrderVersion(orderId, versionId, request, env, cors) {
  const url = new URL(request.url);
  const tokenParam = url.searchParams.get('token') || '';
  const { tx, error } = await authorizeBuyerOrderAccess(orderId, tokenParam.trim(), request, env, cors);
  if (error) return error;

  if (tx.status !== 'finished') {
    return jsonResponse({ error: 'Order is not paid yet' }, 403, cors);
  }

  const ver = await env.DB.prepare(
    'SELECT * FROM product_versions WHERE id = ? AND product_id = ? LIMIT 1'
  )
    .bind(versionId, tx.product_id)
    .first()
    .catch(() => null);

  if (!ver) {
    return jsonResponse({ error: 'Product version not found' }, 404, cors);
  }

  const downloadUrl = ver.b2_file_key
    ? await createB2PresignedUrl({
        method: 'GET',
        key: ver.b2_file_key,
        expiresIn: 900,
        downloadFileName: ver.file_name || 'archive.zip',
        env,
      })
    : null;

  if (url.searchParams.get('format') === 'json' || String(request.headers.get('Accept') || '').includes('application/json')) {
    return jsonResponse(
      {
        version: ver.version,
        fileName: ver.file_name,
        fileSize: ver.file_size,
        downloadUrl,
      },
      200,
      cors
    );
  }

  if (!downloadUrl) {
    return jsonResponse({ error: 'Version file is not available in cloud storage' }, 404, cors);
  }
  return Response.redirect(downloadUrl, 302);
}

async function handleRecreateOrderInvoice(orderId, request, env, cors) {
  const body = await request.json().catch(() => ({}));
  const { tx, error } = await authorizeBuyerOrderAccess(
    orderId,
    typeof body.token === 'string' ? body.token.trim() : '',
    request,
    env,
    cors
  );
  if (error) return error;

  if (!['expired', 'partially_paid', 'failed', 'waiting'].includes(tx.status)) {
    return jsonResponse(
      { error: `Cannot recreate invoice for order in status "${tx.status}"` },
      409,
      cors
    );
  }

  const product = await env.DB.prepare('SELECT id, title FROM products WHERE id = ?')
    .bind(tx.product_id)
    .first();
  const rawSeller = await env.DB.prepare(`SELECT ${SELLER_SELECT_COLS} FROM sellers WHERE id = ?`)
    .bind(tx.seller_id)
    .first();
  const seller = rawSeller ? await enforceSellerPlanLifecycleD1(env, rawSeller) : null;
  const storeRow = tx.store_id
    ? await env.DB.prepare('SELECT * FROM stores WHERE id = ?').bind(tx.store_id).first()
    : null;

  let decryptedStoreKey = null;
  if (storeRow?.gateway_api_key_enc && env.GATEWAY_ENCRYPTION_KEY) {
    try {
      decryptedStoreKey = await decryptGatewayApiKey(
        storeRow.gateway_api_key_enc,
        env.GATEWAY_ENCRYPTION_KEY
      );
    } catch {
      decryptedStoreKey = null;
    }
  }

  const routing = resolvePaymentRouting(seller, storeRow, decryptedStoreKey, Date.now(), env);
  const rawPayCurrency = String(body.pay_currency || tx.pay_currency || '').trim().toLowerCase();
  const payCurrency = ALLOWED_PAY_CURRENCIES.has(rawPayCurrency) ? rawPayCurrency : tx.pay_currency;
  const totalAmount = centsToUsd(tx.total_cents);
  const siteBase = getSiteBase(request, env);

  const inv = await createGatewayCheckoutInvoice({
    env,
    request,
    cors,
    routing,
    storeRow,
    decryptedStoreKey,
    seller,
    orderId: tx.order_id,
    accessToken: tx.access_token,
    totalAmount,
    description: `Purchase: ${product?.title || 'Digital Asset'}${tx.tier_name ? ` (${tx.tier_name})` : ''}`,
    payCurrency,
    siteBase,
  });
  if (inv.error) return inv.error;

  await env.DB.prepare(
    "UPDATE transactions SET id = ?, status = 'waiting', pay_currency = COALESCE(?, pay_currency) WHERE order_id = ?"
  )
    .bind(inv.invoiceId, payCurrency, tx.order_id)
    .run();

  return jsonResponse(
    {
      success: true,
      order_id: tx.order_id,
      invoice_id: inv.invoiceId,
      invoice_url: inv.invoiceUrl,
      status: 'waiting',
      amount: totalAmount,
      pay_currency: payCurrency,
    },
    200,
    cors
  );
}

async function handleCreateOrderDispute(orderId, request, env, cors) {
  const body = await request.json().catch(() => ({}));
  const { tx, error } = await authorizeBuyerOrderAccess(
    orderId,
    typeof body.token === 'string' ? body.token.trim() : '',
    request,
    env,
    cors
  );
  if (error) return error;

  const reason = String(body.reason || '').trim();
  const details = String(body.details || '').trim();
  if (reason.length < 3) {
    return jsonResponse({ error: 'Dispute reason is required (min 3 characters)' }, 400, cors);
  }

  const reportId = `rep_${crypto.randomUUID().slice(0, 10)}`;
  await env.DB.prepare(
    "INSERT INTO reports (id, product_id, order_id, reporter_email, reason, details, status) VALUES (?, ?, ?, ?, ?, ?, 'open')"
  )
    .bind(
      reportId,
      tx.product_id,
      tx.order_id,
      tx.buyer_email,
      reason.slice(0, 120),
      details.slice(0, 1000)
    )
    .run();

  return jsonResponse(
    { success: true, id: reportId, orderId: tx.order_id, status: 'open' },
    201,
    cors
  );
}

async function handleMyOrders(request, env, cors) {
  const auth = await requireAuth(request, env);
  if (!auth) {
    return jsonResponse({ error: 'Unauthorized: sign in to access your library' }, 401, cors);
  }

  if (!auth.user.email) {
    return jsonResponse(
      {
        orders: [],
        emailLinked: false,
        hint: 'No email address is linked to this account yet. Link an email in Account & Security to access purchases delivered to your email.',
      },
      200,
      cors
    );
  }

  const { results } = await env.DB.prepare(
    `SELECT t.*, p.title AS product_title, p.category AS product_category, p.version AS product_version,
            p.file_name, p.b2_file_key, p.delivery_type,
            r.id AS review_id, r.rating AS review_rating,
            rep.status AS dispute_status, rep.reason AS dispute_reason, rep.resolution_notes AS dispute_resolution_notes
     FROM transactions t
     LEFT JOIN products p ON t.product_id = p.id
     LEFT JOIN reviews r ON r.order_id = t.order_id
     LEFT JOIN reports rep ON rep.order_id = t.order_id
     WHERE t.buyer_email = ? AND t.status IN ('finished', 'partially_paid', 'expired', 'failed')
     ORDER BY t.created_at DESC`
  )
    .bind(auth.user.email.toLowerCase())
    .all();

  const finishedProductIds = [...new Set(
    (results || []).filter((r) => r.status === 'finished' && r.product_id).map((r) => r.product_id)
  )];
  const versionsByProduct = new Map();
  if (finishedProductIds.length > 0) {
    const placeholders = finishedProductIds.map(() => '?').join(',');
    const { results: verRows } = await env.DB.prepare(
      `SELECT id, product_id, version, file_name, file_size, changelog_note, created_at
       FROM product_versions WHERE product_id IN (${placeholders}) ORDER BY created_at DESC`
    )
      .bind(...finishedProductIds)
      .all()
      .catch(() => ({ results: [] }));
    for (const v of verRows || []) {
      const list = versionsByProduct.get(v.product_id) || [];
      list.push(v);
      versionsByProduct.set(v.product_id, list);
    }
  }

  const statusMap = {
    finished: 'paid',
    partially_paid: 'partially_paid',
    expired: 'expired',
    failed: 'failed',
    waiting: 'pending',
    confirming: 'confirming',
    sending: 'sending',
  };

  const orders = await Promise.all(
    (results || []).map(async (row) => {
      const mappedStatus = statusMap[row.status] || 'pending';
      let downloadUrl = null;
      if (row.status === 'finished' && row.b2_file_key && row.delivery_type !== 'license_key') {
        downloadUrl = await createB2PresignedUrl({
          method: 'GET',
          key: row.b2_file_key,
          expiresIn: 900,
          downloadFileName: row.file_name || 'package.zip',
          env,
        });
      }
      const rawVersions = row.status === 'finished' ? versionsByProduct.get(row.product_id) || [] : [];
      return {
        id: row.order_id,
        buyerEmail: row.buyer_email,
        buyerName: row.buyer_email,
        productId: row.product_id,
        productTitle: row.product_title || 'Digital Product',
        productCategory: row.product_category || 'Software',
        productVersion: row.product_version || 'v1.0.0',
        deliveryType: row.delivery_type || 'both',
        priceUSD: centsToUsd(row.total_cents),
        tierName: row.tier_name || undefined,
        promoCode: row.promo_code || undefined,
        discountUSD: row.discount_cents ? centsToUsd(row.discount_cents) : undefined,
        status: mappedStatus,
        accessToken: row.access_token,
        hasReviewed: Boolean(row.review_id),
        reviewRating: row.review_rating ? Number(row.review_rating) : undefined,
        dispute: row.dispute_status
          ? {
              status: row.dispute_status,
              reason: row.dispute_reason,
              resolutionNotes: row.dispute_resolution_notes || undefined,
            }
          : undefined,
        versions:
          rawVersions.length > 0
            ? rawVersions.map((v) => ({
                id: v.id,
                version: v.version,
                fileName: v.file_name,
                fileSize: v.file_size,
                changelogNote: v.changelog_note || undefined,
                createdAt: v.created_at,
                downloadUrl: `/api/orders/${encodeURIComponent(row.order_id)}/versions/${encodeURIComponent(v.id)}/download?token=${encodeURIComponent(row.access_token)}`,
              }))
            : undefined,
        paymentMeta: {
          trackId: row.id,
          cryptoCurrency: (row.pay_currency || 'CRYPTO').toUpperCase(),
          paymentMode: row.payment_mode || 'platform_escrow',
          platformFeePct: row.platform_fee_pct !== undefined ? Number(row.platform_fee_pct) : 5,
        },
        secureDelivery:
          row.status === 'finished'
            ? {
                downloadUrl,
                downloadToken: row.order_id,
                downloadExpiresAt: Date.now() + 900 * 1000,
                downloadCount: 0,
                maxDownloads: 99,
                licenseKey: row.license_key || undefined,
                fileName: row.file_name || 'package.zip',
              }
            : undefined,
        createdAt: row.created_at,
        paidAt: row.paid_at,
      };
    })
  );

  return jsonResponse({ orders, emailLinked: true, hint: null }, 200, cors);
}

// ==========================================
// TRUST LAYER: LICENSES, REVIEWS, REPORTS
// ==========================================
async function handleVerifyLicense(request, env, cors) {
  const body = await request.json().catch(() => ({}));
  const productId = String(body.product_id || '').trim();
  const licenseKey = String(body.license_key || '').trim();
  const incrementActivation = Boolean(body.increment_activation);

  if (!productId || !licenseKey) {
    return jsonResponse({ valid: false, error: 'product_id and license_key are required' }, 400, cors);
  }

  const record = await env.DB.prepare(
    'SELECT * FROM license_keys WHERE product_id = ? AND license_key = ?'
  )
    .bind(productId, licenseKey)
    .first();

  if (!record) {
    return jsonResponse({ valid: false, error: 'License key not found for this product' }, 404, cors);
  }

  if (record.status !== 'active') {
    return jsonResponse(
      {
        valid: false,
        status: record.status,
        error: `License key is ${record.status}`,
      },
      200,
      cors
    );
  }

  let activationsCount = Number(record.activations_count || 0);
  const maxActivations = Number(record.max_activations || 3);

  if (incrementActivation) {
    const incRes = await env.DB.prepare(
      "UPDATE license_keys SET activations_count = activations_count + 1 WHERE id = ? AND status = 'active' AND activations_count < max_activations"
    )
      .bind(record.id)
      .run();

    if (!incRes.meta || incRes.meta.changes !== 1) {
      return jsonResponse(
        {
          valid: false,
          status: record.status,
          activationsCount,
          maxActivations,
          error: 'Maximum activation limit reached',
        },
        200,
        cors
      );
    }
    activationsCount += 1;
  }

  return jsonResponse(
    {
      valid: true,
      status: record.status,
      productId: record.product_id,
      orderId: record.order_id,
      activationsCount,
      maxActivations,
    },
    200,
    cors
  );
}

async function handleCreateReview(request, env, cors) {
  const auth = await requireAuth(request, env);
  if (!auth) {
    return jsonResponse({ error: 'Unauthorized: sign in to leave a verified review' }, 401, cors);
  }

  const body = await request.json().catch(() => ({}));
  const productId = String(body.product_id || '').trim();
  const orderId = body.order_id ? String(body.order_id).trim() : null;
  const rating = Number(body.rating);
  const comment = String(body.comment || '').trim();

  if (!productId || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    return jsonResponse({ error: 'product_id and integer rating (1-5) are required' }, 400, cors);
  }
  if (comment.length < 5 || comment.length > 1000) {
    return jsonResponse({ error: 'Review comment must be between 5 and 1000 characters' }, 400, cors);
  }

  if (!auth.user.email) {
    return jsonResponse(
      { error: 'Link your checkout email in Account & Security before leaving a verified review' },
      403,
      cors
    );
  }

  const buyerEmailLower = auth.user.email.toLowerCase();
  let tx;
  if (orderId) {
    tx = await env.DB.prepare(
      "SELECT order_id, product_id, buyer_email FROM transactions WHERE order_id = ? AND product_id = ? AND buyer_email = ? AND status = 'finished'"
    )
      .bind(orderId, productId, buyerEmailLower)
      .first();
  } else {
    tx = await env.DB.prepare(
      `SELECT t.order_id, t.product_id, t.buyer_email
       FROM transactions t
       LEFT JOIN reviews r ON r.order_id = t.order_id
       WHERE t.product_id = ? AND t.buyer_email = ? AND t.status = 'finished' AND r.id IS NULL
       ORDER BY t.created_at DESC LIMIT 1`
    )
      .bind(productId, buyerEmailLower)
      .first();
  }

  if (!tx) {
    return jsonResponse(
      { error: 'Verified purchase required: no eligible completed order found for this product' },
      403,
      cors
    );
  }

  const existingReview = await env.DB.prepare('SELECT id FROM reviews WHERE order_id = ?')
    .bind(tx.order_id)
    .first();
  if (existingReview) {
    return jsonResponse({ error: 'You have already reviewed this purchase' }, 409, cors);
  }

  const reviewId = `rev_${crypto.randomUUID().slice(0, 10)}`;
  await env.DB.prepare(
    'INSERT INTO reviews (id, product_id, order_id, buyer_email, rating, comment) VALUES (?, ?, ?, ?, ?, ?)'
  )
    .bind(reviewId, productId, tx.order_id, buyerEmailLower, rating, comment)
    .run();

  return jsonResponse(
    {
      success: true,
      review: {
        id: reviewId,
        productId,
        reviewerName: maskEmail(auth.user.email),
        rating,
        comment,
        verifiedPurchase: true,
        createdAt: new Date().toISOString(),
      },
    },
    201,
    cors
  );
}

async function handleCreateReport(request, env, cors) {
  const auth = await requireAuth(request, env);
  const body = await request.json().catch(() => ({}));
  const productId = String(body.product_id || '').trim();
  const reason = String(body.reason || '').trim();
  const details = String(body.details || '').trim();
  const reporterEmail = auth?.user.email
    ? auth.user.email.toLowerCase()
    : String(body.reporter_email || '').trim().toLowerCase();

  if (!productId || reason.length < 3) {
    return jsonResponse({ error: 'product_id and reason are required' }, 400, cors);
  }
  if (!EMAIL_RE.test(reporterEmail)) {
    return jsonResponse({ error: 'Valid reporter_email is required' }, 400, cors);
  }

  const prod = await env.DB.prepare('SELECT id FROM products WHERE id = ?')
    .bind(productId)
    .first();
  if (!prod) {
    return jsonResponse({ error: 'Product not found' }, 404, cors);
  }

  const reportId = `rep_${crypto.randomUUID().slice(0, 10)}`;
  await env.DB.prepare(
    "INSERT INTO reports (id, product_id, reporter_email, reason, details, status) VALUES (?, ?, ?, ?, ?, 'open')"
  )
    .bind(reportId, productId, reporterEmail, reason.slice(0, 120), details.slice(0, 1000))
    .run();

  return jsonResponse({ success: true, id: reportId }, 201, cors);
}

// ==========================================
// MULTI-VENDOR ONBOARDING, INVENTORY, STATS & PAYOUTS
// ==========================================
async function handleVendorOnboarding(request, env, cors) {
  const auth = await requireAuth(request, env);
  if (!auth) {
    return jsonResponse({ error: 'Unauthorized' }, 401, cors);
  }

  const body = await request.json().catch(() => ({}));
  const displayName = String(body.display_name || '').trim();
  const walletAddress = String(body.wallet_address || '').trim();

  if (displayName.length < 2) {
    return jsonResponse({ error: 'display_name must be at least 2 characters' }, 400, cors);
  }
  if (!EVM_ADDRESS_RE.test(walletAddress)) {
    return jsonResponse({ error: 'Valid Base/EVM wallet address (0x...) is required' }, 400, cors);
  }

  await env.DB.prepare(
    `INSERT INTO sellers (id, display_name, wallet_address, balance_cents, is_trusted)
     VALUES (?, ?, ?, 0, 0)
     ON CONFLICT(id) DO UPDATE SET
       display_name = excluded.display_name,
       wallet_address = excluded.wallet_address`
  )
    .bind(auth.user.id, displayName, walletAddress)
    .run();

  if (auth.user.role !== 'admin') {
    await env.DB.prepare('UPDATE users SET role = ?, display_name = ? WHERE id = ?')
      .bind('vendor', displayName, auth.user.id)
      .run();
  }

  const updatedUser = await env.DB.prepare(`SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`)
    .bind(auth.user.id)
    .first();
  const updatedSeller = await env.DB.prepare(
    `SELECT ${SELLER_SELECT_COLS} FROM sellers WHERE id = ?`
  )
    .bind(auth.user.id)
    .first();
  const storageUsedBytes = updatedSeller ? await getSellerStorageUsageBytesD1(env, updatedSeller.id) : 0;

  return jsonResponse(
    {
      success: true,
      user: formatUser(updatedUser),
      seller: updatedSeller ? formatSeller(updatedSeller, storageUsedBytes) : null,
    },
    200,
    cors
  );
}

async function handleVendorProducts(request, env, cors) {
  const { auth, error } = await requireSeller(request, env, cors);
  if (error) return error;

  const { results } = await env.DB.prepare(
    `SELECT p.*, s.display_name AS seller_display_name, s.is_trusted AS seller_is_trusted,
            st.slug AS store_slug,
            (SELECT COUNT(*) FROM transactions t WHERE t.product_id = p.id AND t.status = 'finished') AS sales_count,
            (SELECT COUNT(*) FROM reviews r WHERE r.product_id = p.id) AS reviews_count,
            (SELECT COALESCE(AVG(r.rating), 0) FROM reviews r WHERE r.product_id = p.id) AS avg_rating,
            (SELECT COUNT(*) FROM license_key_pool kp WHERE kp.product_id = p.id AND kp.status = 'available') AS license_keys_available
     FROM products p
     LEFT JOIN sellers s ON p.seller_id = s.id
     LEFT JOIN stores st ON (st.id = p.store_id OR (p.store_id IS NULL AND st.owner_id = p.seller_id))
     WHERE p.seller_id = ? AND p.status != 'archived'
     ORDER BY p.created_at DESC`
  )
    .bind(auth.seller.id)
    .all();

  const ids = (results || []).map((r) => r.id);
  const changelogMap = await fetchChangelogsMap(env, ids);
  const mapped = (results || []).map((p) => mapProductRow(p, changelogMap.get(p.id) || [], true));

  return jsonResponse({ products: mapped }, 200, cors);
}

async function handleVendorGetProductKeys(productId, request, env, cors) {
  const { auth, error } = await requireSeller(request, env, cors);
  if (error) return error;

  const prod = await env.DB.prepare('SELECT id, title FROM products WHERE id = ? AND seller_id = ?')
    .bind(productId, auth.seller.id)
    .first();
  if (!prod) return jsonResponse({ error: 'Product not found' }, 404, cors);

  const poolRes = await env.DB.prepare(
    'SELECT id, license_key, status, assigned_order_id, max_activations, created_at, assigned_at FROM license_key_pool WHERE product_id = ? ORDER BY created_at DESC LIMIT 200'
  )
    .bind(productId)
    .all();

  const issuedRes = await env.DB.prepare(
    'SELECT id, license_key, order_id, buyer_email, status, activations_count, max_activations, created_at FROM license_keys WHERE product_id = ? ORDER BY created_at DESC LIMIT 200'
  )
    .bind(productId)
    .all();

  return jsonResponse(
    {
      productId: prod.id,
      productTitle: prod.title,
      pool: (poolRes.results || []).map((k) => ({
        id: k.id,
        licenseKey: k.license_key,
        status: k.status,
        assignedOrderId: k.assigned_order_id || null,
        maxActivations: Number(k.max_activations || 3),
        createdAt: k.created_at,
        assignedAt: k.assigned_at || null,
      })),
      issued: (issuedRes.results || []).map((k) => ({
        id: k.id,
        licenseKey: k.license_key,
        orderId: k.order_id,
        buyerEmailMasked: maskEmail(k.buyer_email),
        status: k.status,
        activationsCount: Number(k.activations_count || 0),
        maxActivations: Number(k.max_activations || 3),
        createdAt: k.created_at,
      })),
    },
    200,
    cors
  );
}

async function handleVendorImportKeys(productId, request, env, cors) {
  const { auth, error } = await requireSeller(request, env, cors);
  if (error) return error;

  const prod = await env.DB.prepare("SELECT id FROM products WHERE id = ? AND seller_id = ? AND status != 'archived'")
    .bind(productId, auth.seller.id)
    .first();
  if (!prod) return jsonResponse({ error: 'Product not found' }, 404, cors);

  const body = await request.json().catch(() => ({}));
  const maxActivationsRaw = Number(body.maxActivations || 3);
  const maxActivations = Number.isInteger(maxActivationsRaw) && maxActivationsRaw > 0 && maxActivationsRaw <= 100 ? maxActivationsRaw : 3;

  const rawList = Array.isArray(body.keys)
    ? body.keys
    : String(body.keys || '').split(/[\r\n,]+/);

  const uniqueKeys = [...new Set(rawList.map((k) => String(k || '').trim()).filter((k) => k.length >= 4 && k.length <= 128))];
  if (uniqueKeys.length === 0) {
    return jsonResponse({ error: 'Provide at least one valid license key (4-128 chars)' }, 400, cors);
  }
  if (uniqueKeys.length > 500) {
    return jsonResponse({ error: 'Import at most 500 keys per request' }, 400, cors);
  }

  let importedCount = 0;
  const stmts = uniqueKeys.map((keyStr) =>
    env.DB.prepare(
      "INSERT OR IGNORE INTO license_key_pool (id, product_id, license_key, status, max_activations) VALUES (?, ?, ?, 'available', ?)"
    ).bind(`kp_${crypto.randomUUID().slice(0, 12)}`, productId, keyStr, maxActivations)
  );
  const results = await env.DB.batch(stmts);
  for (const r of results || []) {
    if (r?.meta?.changes === 1) importedCount += 1;
  }

  const countRow = await env.DB.prepare(
    "SELECT COUNT(*) AS cnt FROM license_key_pool WHERE product_id = ? AND status = 'available'"
  )
    .bind(productId)
    .first();

  return jsonResponse(
    {
      success: true,
      importedCount,
      skippedDuplicates: uniqueKeys.length - importedCount,
      totalAvailable: Number(countRow?.cnt || 0),
    },
    201,
    cors
  );
}

async function handleVendorRevokeKey(keyId, request, env, cors) {
  const { auth, error } = await requireSeller(request, env, cors);
  if (error) return error;

  const poolRow = await env.DB.prepare(
    `SELECT kp.id, kp.license_key FROM license_key_pool kp
     JOIN products p ON kp.product_id = p.id
     WHERE kp.id = ? AND p.seller_id = ?`
  )
    .bind(keyId, auth.seller.id)
    .first();

  const issuedRow = !poolRow
    ? await env.DB.prepare(
        `SELECT lk.id, lk.license_key FROM license_keys lk
         JOIN products p ON lk.product_id = p.id
         WHERE lk.id = ? AND p.seller_id = ?`
      )
        .bind(keyId, auth.seller.id)
        .first()
    : null;

  const match = poolRow || issuedRow;
  if (!match) {
    return jsonResponse({ error: 'License key not found' }, 404, cors);
  }

  await env.DB.batch([
    env.DB.prepare("UPDATE license_key_pool SET status = 'revoked' WHERE license_key = ?").bind(match.license_key),
    env.DB.prepare("UPDATE license_keys SET status = 'revoked' WHERE license_key = ?").bind(match.license_key),
  ]);

  return jsonResponse({ success: true, id: keyId, licenseKey: match.license_key, status: 'revoked' }, 200, cors);
}

async function handleVendorResetKeyActivations(keyId, request, env, cors) {
  const { auth, error } = await requireSeller(request, env, cors);
  if (error) return error;

  const issuedRow = await env.DB.prepare(
    `SELECT lk.id, lk.license_key FROM license_keys lk
     JOIN products p ON lk.product_id = p.id
     WHERE lk.id = ? AND p.seller_id = ?`
  )
    .bind(keyId, auth.seller.id)
    .first();

  if (!issuedRow) {
    return jsonResponse({ error: 'Issued license key not found' }, 404, cors);
  }

  await env.DB.prepare('UPDATE license_keys SET activations_count = 0 WHERE id = ?')
    .bind(issuedRow.id)
    .run();

  return jsonResponse(
    { success: true, id: issuedRow.id, licenseKey: issuedRow.license_key, activationsCount: 0 },
    200,
    cors
  );
}

function formatCsvCell(val) {
  const raw = val === null || val === undefined ? '' : String(val);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

async function handleVendorPromosList(request, env, cors) {
  const { auth, error } = await requireSeller(request, env, cors);
  if (error) return error;

  const { results } = await env.DB.prepare(
    `SELECT pr.*, p.title AS product_title
     FROM promo_codes pr
     LEFT JOIN products p ON pr.product_id = p.id
     WHERE pr.seller_id = ?
     ORDER BY pr.created_at DESC`
  )
    .bind(auth.seller.id)
    .all();

  return jsonResponse(
    {
      promos: (results || []).map((pr) => ({
        id: pr.id,
        sellerId: pr.seller_id,
        code: pr.code,
        discountPct: Number(pr.discount_pct),
        productId: pr.product_id || null,
        productTitle: pr.product_title || null,
        maxUses: pr.max_uses !== null && pr.max_uses !== undefined ? Number(pr.max_uses) : null,
        usesCount: Number(pr.uses_count || 0),
        expiresAt: pr.expires_at || null,
        isActive: Boolean(pr.is_active),
        createdAt: pr.created_at,
      })),
    },
    200,
    cors
  );
}

async function handleVendorCreatePromo(request, env, cors) {
  const { auth, error } = await requireSeller(request, env, cors);
  if (error) return error;

  const body = await request.json().catch(() => ({}));
  const code = String(body.code || '').trim().toUpperCase();
  const discountPct = Number(body.discountPct);
  const productId = body.productId ? String(body.productId).trim() : null;
  const maxUses =
    body.maxUses !== undefined && body.maxUses !== null && body.maxUses !== ''
      ? Number(body.maxUses)
      : null;
  const expiresAt = body.expiresAt ? String(body.expiresAt).trim() : null;

  if (!/^[A-Z0-9_-]{3,24}$/.test(code)) {
    return jsonResponse({ error: 'Promo code must be 3-24 uppercase letters, numbers, _ or -' }, 400, cors);
  }
  if (!Number.isInteger(discountPct) || discountPct < 1 || discountPct > 90) {
    return jsonResponse({ error: 'discountPct must be an integer between 1 and 90' }, 400, cors);
  }
  if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses < 1)) {
    return jsonResponse({ error: 'maxUses must be a positive integer' }, 400, cors);
  }
  if (expiresAt && !Number.isFinite(Date.parse(expiresAt))) {
    return jsonResponse({ error: 'Invalid expiresAt timestamp' }, 400, cors);
  }

  let productTitle = null;
  if (productId) {
    const prod = await env.DB.prepare('SELECT id, title FROM products WHERE id = ? AND seller_id = ?')
      .bind(productId, auth.seller.id)
      .first();
    if (!prod) {
      return jsonResponse({ error: 'Selected product not found in your catalog' }, 404, cors);
    }
    productTitle = prod.title;
  }

  const clash = await env.DB.prepare(
    'SELECT id FROM promo_codes WHERE seller_id = ? AND UPPER(code) = ? LIMIT 1'
  )
    .bind(auth.seller.id, code)
    .first();
  if (clash) {
    return jsonResponse({ error: `Promo code "${code}" already exists` }, 409, cors);
  }

  const id = `prm_${crypto.randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO promo_codes (id, seller_id, code, discount_pct, product_id, max_uses, uses_count, expires_at, is_active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?, 1, ?)`
  )
    .bind(id, auth.seller.id, code, discountPct, productId, maxUses, expiresAt, now)
    .run();

  return jsonResponse(
    {
      success: true,
      promo: {
        id,
        sellerId: auth.seller.id,
        code,
        discountPct,
        productId,
        productTitle,
        maxUses,
        usesCount: 0,
        expiresAt,
        isActive: true,
        createdAt: now,
      },
    },
    201,
    cors
  );
}

async function handleVendorDeletePromo(promoId, request, env, cors) {
  const { auth, error } = await requireSeller(request, env, cors);
  if (error) return error;

  const res = await env.DB.prepare('DELETE FROM promo_codes WHERE id = ? AND seller_id = ?')
    .bind(promoId, auth.seller.id)
    .run();
  if (!res?.meta || res.meta.changes === 0) {
    return jsonResponse({ error: 'Promo code not found' }, 404, cors);
  }
  return jsonResponse({ success: true, id: promoId }, 200, cors);
}

async function handleVendorExportOrdersCsv(request, env, cors) {
  const { auth, error } = await requireSeller(request, env, cors);
  if (error) return error;

  const { results } = await env.DB.prepare(
    `SELECT t.order_id, t.created_at, t.paid_at, t.product_id, p.title AS product_title,
            t.tier_name, t.promo_code, t.discount_cents, t.total_cents, t.seller_share_cents,
            t.payment_mode, t.status, t.pay_currency, t.buyer_email
     FROM transactions t
     LEFT JOIN products p ON t.product_id = p.id
     WHERE t.seller_id = ?
     ORDER BY t.created_at DESC
     LIMIT 5000`
  )
    .bind(auth.seller.id)
    .all();

  const header = [
    'order_id',
    'created_at',
    'paid_at',
    'product_id',
    'product_title',
    'tier_name',
    'promo_code',
    'discount_usd',
    'total_usd',
    'seller_share_usd',
    'payment_mode',
    'status',
    'pay_currency',
    'buyer_email_masked',
  ];

  const rows = [header.join(',')];
  for (const r of results || []) {
    rows.push(
      [
        formatCsvCell(r.order_id),
        formatCsvCell(r.created_at || ''),
        formatCsvCell(r.paid_at || ''),
        formatCsvCell(r.product_id),
        formatCsvCell(r.product_title || 'Digital Asset'),
        formatCsvCell(r.tier_name || ''),
        formatCsvCell(r.promo_code || ''),
        formatCsvCell(centsToUsd(r.discount_cents || 0).toFixed(2)),
        formatCsvCell(centsToUsd(r.total_cents || 0).toFixed(2)),
        formatCsvCell(centsToUsd(r.seller_share_cents || 0).toFixed(2)),
        formatCsvCell(r.payment_mode || 'platform_escrow'),
        formatCsvCell(r.status || ''),
        formatCsvCell(r.pay_currency ? String(r.pay_currency).toUpperCase() : ''),
        formatCsvCell(maskEmail(r.buyer_email)),
      ].join(',')
    );
  }

  return new Response(rows.join('\r\n'), {
    status: 200,
    headers: {
      ...cors,
      ...getSecurityHeaders(false),
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="zenxusbay-orders.csv"',
      'Cache-Control': 'no-store',
    },
  });
}

async function handleVendorStats(request, env, cors) {
  const { auth, error } = await requireSeller(request, env, cors);
  if (error) return error;

  const sellerId = auth.seller.id;
  await syncSellerCreditBatchesD1(env, sellerId);
  const freshSeller = await env.DB.prepare(`SELECT ${SELLER_SELECT_COLS} FROM sellers WHERE id = ?`)
    .bind(sellerId)
    .first();
  const seller = freshSeller || auth.seller;

  const prodCount = await env.DB.prepare(
    "SELECT COUNT(*) as cnt FROM products WHERE seller_id = ? AND status != 'archived'"
  )
    .bind(sellerId)
    .first();

  const sales = await env.DB.prepare(
    "SELECT COUNT(*) as cnt, COALESCE(SUM(total_cents), 0) as gross_cents, COALESCE(SUM(seller_share_cents), 0) as net_cents FROM transactions WHERE seller_id = ? AND status = 'finished'"
  )
    .bind(sellerId)
    .first();

  const recentOrdersRes = await env.DB.prepare(
    `SELECT t.order_id, t.product_id, t.buyer_email, t.total_cents, t.seller_share_cents,
            t.payment_mode, t.platform_fee_pct, t.status, t.pay_currency, t.created_at, t.paid_at, p.title AS product_title
     FROM transactions t
     LEFT JOIN products p ON t.product_id = p.id
     WHERE t.seller_id = ?
     ORDER BY t.created_at DESC
     LIMIT 25`
  )
    .bind(sellerId)
    .all();

  const recentOrders = (recentOrdersRes.results || []).map((o) => ({
    id: o.order_id,
    productId: o.product_id,
    productTitle: o.product_title || 'Digital Asset',
    totalUSD: centsToUsd(o.total_cents),
    sellerShareUSD: centsToUsd(o.seller_share_cents),
    paymentMode: o.payment_mode || 'platform_escrow',
    platformFeePct: o.platform_fee_pct !== undefined && o.platform_fee_pct !== null ? Number(o.platform_fee_pct) : 5,
    status: o.status,
    payCurrency: o.pay_currency ? String(o.pay_currency).toUpperCase() : null,
    buyerEmailMasked: maskEmail(o.buyer_email),
    createdAt: o.created_at,
    paidAt: o.paid_at || null,
  }));

  const withdrawalsRes = await env.DB.prepare(
    'SELECT id, amount_cents, wallet_address, batch_id, status, created_at FROM withdrawals WHERE seller_id = ? ORDER BY created_at DESC LIMIT 25'
  )
    .bind(sellerId)
    .all();

  const recentWithdrawals = (withdrawalsRes.results || []).map((w) => ({
    id: w.id,
    amountUSD: centsToUsd(w.amount_cents),
    walletAddress: w.wallet_address,
    batchId: w.batch_id,
    status: w.status,
    createdAt: w.created_at,
  }));

  const storageUsedBytes = await getSellerStorageUsageBytesD1(env, sellerId);

  return jsonResponse(
    {
      sellerId,
      displayName: seller.display_name,
      walletAddress: seller.wallet_address,
      isTrusted: Boolean(seller.is_trusted),
      plan: seller.plan === 'pro' ? 'pro' : 'free',
      planExpiresAt: seller.plan_expires_at || null,
      graceUntil: seller.grace_until || null,
      creditsCents: Number(seller.credits_cents || 0),
      creditsUSD: centsToUsd(seller.credits_cents || 0),
      extraStorageGb: Number(seller.extra_storage_gb || 0),
      storageUsedBytes,
      storageQuotaBytes: getSellerStorageQuotaBytes(seller),
      totalProducts: Number(prodCount?.cnt || 0),
      totalSalesCount: Number(sales?.cnt || 0),
      totalRevenueUSD: centsToUsd(sales?.gross_cents || 0),
      netEarningsUSD: centsToUsd(sales?.net_cents || 0),
      availableBalanceUSD: centsToUsd(seller.balance_cents || 0),
      recentOrders,
      recentWithdrawals,
    },
    200,
    cors
  );
}

async function handleWithdraw(request, env, cors) {
  const { auth, error } = await requireSeller(request, env, cors);
  if (error) return error;

  if (!hasNowPaymentsPayoutConfig(env)) {
    return jsonResponse(
      { error: 'Automated USDC payout gateway is not configured on this server.' },
      503,
      cors
    );
  }

  const sellerId = auth.seller.id;
  if (!EVM_ADDRESS_RE.test(auth.seller.wallet_address || '')) {
    return jsonResponse({ error: 'Configure a valid USDC Base wallet address before withdrawing' }, 400, cors);
  }

  const body = await request.json().catch(() => ({}));

  if (Boolean(auth.user.totp_enabled) && auth.user.totp_secret) {
    const code = String(body.totp_code || body.code || '').trim();
    if (!code) {
      return jsonResponse(
        { error: '2FA verification code is required to withdraw USDC', requires2fa: true },
        403,
        cors
      );
    }
    const validTotp = await verifyTotpCode(auth.user.totp_secret, code);
    if (!validTotp) {
      return jsonResponse({ error: 'Invalid 2FA verification code' }, 403, cors);
    }
  }

  const amountCents = usdToCents(body.amount_to_withdraw);

  if (!Number.isFinite(amountCents) || amountCents < 500) {
    return jsonResponse({ error: 'Minimum withdrawal is $5.00 USD' }, 400, cors);
  }

  const deduct = await env.DB.prepare(
    'UPDATE sellers SET balance_cents = balance_cents - ? WHERE id = ? AND balance_cents >= ?'
  )
    .bind(amountCents, sellerId, amountCents)
    .run();

  if (!deduct.meta || deduct.meta.changes === 0) {
    return jsonResponse({ error: 'Insufficient funds' }, 400, cors);
  }

  const withdrawalId = `wd_${crypto.randomUUID().slice(0, 12)}`;
  const amountUsd = centsToUsd(amountCents);

  // Record withdrawal as 'creating' BEFORE any external API call
  await env.DB.prepare(
    "INSERT INTO withdrawals (id, seller_id, amount_cents, wallet_address, batch_id, status) VALUES (?, ?, ?, ?, NULL, 'creating')"
  )
    .bind(withdrawalId, sellerId, amountCents, auth.seller.wallet_address)
    .run();

  let batchId = null;
  let token = null;

  try {
    const authRes = await fetch('https://api.nowpayments.io/v1/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: env.NOWPAYMENTS_EMAIL, password: env.NOWPAYMENTS_PASSWORD }),
      signal: AbortSignal.timeout(EXTERNAL_FETCH_TIMEOUT_MS),
    });
    if (!authRes.ok) throw new Error(`Auth failed: ${await authRes.text()}`);
    const authData = await authRes.json();
    token = authData.token;

    const payoutRes = await fetch('https://api.nowpayments.io/v1/payout', {
      method: 'POST',
      headers: {
        'x-api-key': env.NOWPAYMENTS_API_KEY,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        withdrawals: [{ address: auth.seller.wallet_address, amount: amountUsd, currency: 'usdc', network: 'base' }],
      }),
      signal: AbortSignal.timeout(EXTERNAL_FETCH_TIMEOUT_MS),
    });
    if (!payoutRes.ok) throw new Error(`Payout error: ${await payoutRes.text()}`);
    const payoutData = await payoutRes.json();
    batchId = String(payoutData.batch_withdrawal_id || payoutData.id);

    // Immediately persist batch_id and transition to pending_verification
    await env.DB.prepare(
      "UPDATE withdrawals SET batch_id = ?, status = 'pending_verification' WHERE id = ?"
    )
      .bind(batchId, withdrawalId)
      .run();
  } catch (createErr) {
    // Only restore seller balance when payout creation failed BEFORE obtaining batch_id
    await env.DB.prepare("UPDATE withdrawals SET status = 'failed' WHERE id = ?")
      .bind(withdrawalId)
      .run();
    await env.DB.prepare('UPDATE sellers SET balance_cents = balance_cents + ? WHERE id = ?')
      .bind(amountCents, sellerId)
      .run();
    return jsonResponse(
      { error: 'Payout creation failed, funds restored', details: maskBackendError(createErr, env, 'Gateway unavailable') },
      502,
      cors
    );
  }

  try {
    const code = await generateTOTP(env.NOWPAYMENTS_TOTP_SECRET);
    const verifyRes = await fetch(`https://api.nowpayments.io/v1/payout/${batchId}/verify`, {
      method: 'POST',
      headers: {
        'x-api-key': env.NOWPAYMENTS_API_KEY,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ verification_code: code }),
      signal: AbortSignal.timeout(EXTERNAL_FETCH_TIMEOUT_MS),
    });
    if (!verifyRes.ok) throw new Error(`Verification error: ${await verifyRes.text()}`);

    await env.DB.prepare("UPDATE withdrawals SET status = 'processing' WHERE id = ?")
      .bind(withdrawalId)
      .run();

    return jsonResponse({ success: true, id: withdrawalId, batchId, status: 'processing' }, 200, cors);
  } catch (verifyErr) {
    // Do NOT restore balance because batchId was already created in NOWPayments!
    return jsonResponse(
      {
        error: 'Payout batch created but verification is pending. Please retry verification.',
        id: withdrawalId,
        batchId,
        status: 'pending_verification',
        details: maskBackendError(verifyErr, env, 'Verification pending'),
      },
      502,
      cors
    );
  }
}

async function handleRetryWithdrawVerify(withdrawalId, request, env, cors) {
  const auth = await requireAuth(request, env);
  if (!auth) return jsonResponse({ error: 'Unauthorized' }, 401, cors);

  if (!hasNowPaymentsPayoutConfig(env)) {
    return jsonResponse(
      { error: 'Automated USDC payout gateway is not configured on this server.' },
      503,
      cors
    );
  }

  const w = await env.DB.prepare('SELECT * FROM withdrawals WHERE id = ?')
    .bind(withdrawalId)
    .first();
  if (!w) return jsonResponse({ error: 'Withdrawal not found' }, 404, cors);

  const isOwner = Boolean(auth.seller && auth.seller.id === w.seller_id);
  const isAdmin = auth.user.role === 'admin';
  if (!isOwner && !isAdmin) {
    return jsonResponse({ error: 'Forbidden' }, 403, cors);
  }
  if (w.status !== 'pending_verification' || !w.batch_id) {
    return jsonResponse({ error: 'Withdrawal is not awaiting verification' }, 400, cors);
  }

  try {
    const authRes = await fetch('https://api.nowpayments.io/v1/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: env.NOWPAYMENTS_EMAIL, password: env.NOWPAYMENTS_PASSWORD }),
      signal: AbortSignal.timeout(EXTERNAL_FETCH_TIMEOUT_MS),
    });
    if (!authRes.ok) throw new Error(`Auth failed: ${await authRes.text()}`);
    const authData = await authRes.json();

    const code = await generateTOTP(env.NOWPAYMENTS_TOTP_SECRET);
    const verifyRes = await fetch(`https://api.nowpayments.io/v1/payout/${w.batch_id}/verify`, {
      method: 'POST',
      headers: {
        'x-api-key': env.NOWPAYMENTS_API_KEY,
        Authorization: `Bearer ${authData.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ verification_code: code }),
      signal: AbortSignal.timeout(EXTERNAL_FETCH_TIMEOUT_MS),
    });
    if (!verifyRes.ok) throw new Error(`Verification error: ${await verifyRes.text()}`);

    await env.DB.prepare("UPDATE withdrawals SET status = 'processing' WHERE id = ?")
      .bind(w.id)
      .run();

    return jsonResponse({ success: true, id: w.id, batchId: w.batch_id, status: 'processing' }, 200, cors);
  } catch (err) {
    return jsonResponse(
      { error: 'Retry verification failed', details: maskBackendError(err, env, 'Upstream verification failed') },
      502,
      cors
    );
  }
}

// ==========================================
// ADMIN MODERATION, AUDIT & MONITORING CONSOLE
// ==========================================
async function recordAdminAuditLog(env, adminUser, action, targetType, targetId, details = null) {
  try {
    if (!env?.DB) return;
    await env.DB.prepare(
      'INSERT INTO admin_audit_logs (id, admin_id, action, target_type, target_id, details_json) VALUES (?, ?, ?, ?, ?, ?)'
    )
      .bind(
        `aud_${crypto.randomUUID().slice(0, 12)}`,
        String(adminUser?.id || adminUser?.sub || 'admin'),
        String(action || 'unknown'),
        String(targetType || 'system'),
        String(targetId || ''),
        details ? JSON.stringify(details) : null
      )
      .run();
  } catch {
    // Non-blocking audit persistence
  }
}

async function recordMonitoringEvent(env, kind, severity, route, message, meta = null) {
  try {
    if (!env?.DB) return;
    await env.DB.prepare(
      'INSERT INTO monitoring_events (id, kind, severity, route, message, meta_json) VALUES (?, ?, ?, ?, ?, ?)'
    )
      .bind(
        `mon_${crypto.randomUUID().slice(0, 12)}`,
        String(kind || 'system'),
        String(severity || 'error'),
        route ? String(route).slice(0, 200) : null,
        String(message || 'Unexpected error').slice(0, 1000),
        meta ? JSON.stringify(meta) : null
      )
      .run();
  } catch {
    // Never mask primary error if monitoring insert fails
  }
}

async function getAdminMonitoringSnapshot(env) {
  const countsRow = await env.DB.prepare(
    `SELECT
       (SELECT COUNT(*) FROM monitoring_events WHERE kind = 'http_5xx' AND created_at > datetime('now', '-24 hours')) AS http_5xx_24h,
       (SELECT COUNT(*) FROM monitoring_events WHERE kind = 'email_failure' AND created_at > datetime('now', '-24 hours')) AS email_failures_24h,
       (SELECT COUNT(*) FROM transactions WHERE created_at > datetime('now', '-24 hours')) AS total_orders_24h,
       (SELECT COUNT(*) FROM transactions WHERE status IN ('expired', 'partially_paid') AND created_at > datetime('now', '-24 hours')) AS problem_orders_24h,
       (SELECT COUNT(*) FROM withdrawals WHERE status IN ('creating', 'pending_verification')) AS stuck_withdrawals`
  )
    .first()
    .catch(() => null);

  const recentEventsRes = await env.DB.prepare(
    'SELECT * FROM monitoring_events ORDER BY created_at DESC LIMIT 30'
  )
    .all()
    .catch(() => ({ results: [] }));

  const recentAuditRes = await env.DB.prepare(
    'SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT 30'
  )
    .all()
    .catch(() => ({ results: [] }));

  const totalOrders24h = Number(countsRow?.total_orders_24h || 0);
  const problemOrders24h = Number(countsRow?.problem_orders_24h || 0);
  const expiredOrPartialPct24h =
    totalOrders24h > 0 ? Math.round((problemOrders24h / totalOrders24h) * 1000) / 10 : 0;

  return {
    summary: {
      http5xx24h: Number(countsRow?.http_5xx_24h || 0),
      emailFailures24h: Number(countsRow?.email_failures_24h || 0),
      totalOrders24h,
      problemOrders24h,
      expiredOrPartialPct24h,
      stuckWithdrawals: Number(countsRow?.stuck_withdrawals || 0),
    },
    recentEvents: (recentEventsRes.results || []).map((ev) => ({
      id: ev.id,
      kind: ev.kind,
      severity: ev.severity,
      route: ev.route,
      message: ev.message,
      meta: ev.meta_json ? safeParseJsonObject(ev.meta_json, null) : null,
      createdAt: ev.created_at,
    })),
    auditLogs: (recentAuditRes.results || []).map((a) => ({
      id: a.id,
      adminId: a.admin_id,
      action: a.action,
      targetType: a.target_type,
      targetId: a.target_id,
      details: a.details_json ? safeParseJsonObject(a.details_json, null) : null,
      createdAt: a.created_at,
    })),
  };
}

async function handleAdminMonitoring(request, env, cors) {
  const { error } = await requireAdmin(request, env, cors);
  if (error) return error;
  const snapshot = await getAdminMonitoringSnapshot(env);
  return jsonResponse(snapshot, 200, cors);
}

async function handleAdminOverview(request, env, cors) {
  const { error } = await requireAdmin(request, env, cors);
  if (error) return error;

  const statsRow = await env.DB.prepare(
    `SELECT
       (SELECT COUNT(*) FROM users) AS total_users,
       (SELECT COUNT(*) FROM sellers) AS total_sellers,
       (SELECT COUNT(*) FROM products WHERE status != 'archived') AS total_products,
       (SELECT COUNT(*) FROM products WHERE status = 'pending_review') AS pending_review_count,
       (SELECT COUNT(*) FROM transactions WHERE status = 'finished') AS finished_orders,
       (SELECT COALESCE(SUM(platform_share_cents), 0) FROM transactions WHERE status = 'finished') AS platform_revenue_cents,
       (SELECT COUNT(*) FROM reports WHERE status = 'open') AS open_reports_count`
  ).first();

  const moderationQueueRes = await env.DB.prepare(
    `SELECT p.*, s.display_name AS seller_display_name, s.is_trusted AS seller_is_trusted
     FROM products p
     LEFT JOIN sellers s ON p.seller_id = s.id
     WHERE p.status IN ('pending_review', 'rejected', 'published')
     ORDER BY CASE p.status WHEN 'pending_review' THEN 0 WHEN 'rejected' THEN 1 ELSE 2 END, p.created_at DESC
     LIMIT 50`
  ).all();

  const sellersRes = await env.DB.prepare(
    `SELECT s.*, u.email,
            (SELECT COUNT(*) FROM products p WHERE p.seller_id = s.id AND p.status != 'archived') AS product_count
     FROM sellers s
     LEFT JOIN users u ON s.id = u.id
     ORDER BY s.created_at DESC LIMIT 50`
  ).all();

  const disputedOrdersRes = await env.DB.prepare(
    `SELECT t.order_id, t.product_id, t.buyer_email, t.total_cents, t.status, t.pay_currency, t.payment_mode, t.created_at, p.title AS product_title
     FROM transactions t
     LEFT JOIN products p ON t.product_id = p.id
     WHERE t.status IN ('partially_paid', 'failed', 'expired', 'waiting', 'confirming', 'sending', 'finished')
     ORDER BY CASE t.status WHEN 'partially_paid' THEN 0 WHEN 'failed' THEN 1 WHEN 'expired' THEN 2 ELSE 3 END, t.created_at DESC
     LIMIT 30`
  ).all();

  const pendingWithdrawalsRes = await env.DB.prepare(
    `SELECT w.*, s.display_name AS seller_name
     FROM withdrawals w
     LEFT JOIN sellers s ON w.seller_id = s.id
     WHERE w.status IN ('creating', 'pending_verification', 'processing')
     ORDER BY w.created_at DESC`
  ).all();

  const reportsRes = await env.DB.prepare(
    `SELECT r.*, p.title AS product_title
     FROM reports r
     LEFT JOIN products p ON r.product_id = p.id
     ORDER BY CASE r.status WHEN 'open' THEN 0 ELSE 1 END, r.created_at DESC
     LIMIT 50`
  ).all();

  const monitoring = await getAdminMonitoringSnapshot(env);

  return jsonResponse(
    {
      stats: {
        totalUsers: Number(statsRow?.total_users || 0),
        totalSellers: Number(statsRow?.total_sellers || 0),
        totalProducts: Number(statsRow?.total_products || 0),
        pendingReviewCount: Number(statsRow?.pending_review_count || 0),
        finishedOrders: Number(statsRow?.finished_orders || 0),
        platformRevenueUSD: centsToUsd(statsRow?.platform_revenue_cents || 0),
        openReportsCount: Number(statsRow?.open_reports_count || 0),
      },
      moderationQueue: (moderationQueueRes.results || []).map((p) => mapProductRow(p, [], true)),
      sellers: (sellersRes.results || []).map((s) => ({
        id: s.id,
        email: s.email,
        displayName: s.display_name,
        walletAddress: s.wallet_address,
        balanceUSD: centsToUsd(s.balance_cents),
        isTrusted: Boolean(s.is_trusted),
        productCount: Number(s.product_count || 0),
        createdAt: s.created_at,
      })),
      orders: (disputedOrdersRes.results || []).map((o) => ({
        id: o.order_id,
        productId: o.product_id,
        productTitle: o.product_title || 'Digital Asset',
        buyerEmailMasked: maskEmail(o.buyer_email),
        totalUSD: centsToUsd(o.total_cents),
        status: o.status,
        payCurrency: o.pay_currency,
        paymentMode: o.payment_mode || 'platform_escrow',
        createdAt: o.created_at,
      })),
      pendingWithdrawals: (pendingWithdrawalsRes.results || []).map((w) => ({
        id: w.id,
        sellerId: w.seller_id,
        sellerName: w.seller_name || w.seller_id,
        amountUSD: centsToUsd(w.amount_cents),
        walletAddress: w.wallet_address,
        batchId: w.batch_id,
        status: w.status,
        createdAt: w.created_at,
      })),
      reports: (reportsRes.results || []).map((r) => ({
        id: r.id,
        productId: r.product_id,
        productTitle: r.product_title || r.product_id,
        orderId: r.order_id || undefined,
        reporterEmailMasked: maskEmail(r.reporter_email),
        reason: r.reason,
        details: r.details,
        status: r.status,
        resolutionNotes: r.resolution_notes || undefined,
        createdAt: r.created_at,
      })),
      monitoring: monitoring.summary,
      recentMonitoringEvents: monitoring.recentEvents,
      auditLogs: monitoring.auditLogs,
    },
    200,
    cors
  );
}

async function handleAdminModerateProduct(productId, request, env, cors) {
  const { auth, error } = await requireAdmin(request, env, cors);
  if (error) return error;

  const body = await request.json().catch(() => ({}));
  const action = String(body.action || '').trim().toLowerCase();
  const reason = String(body.reason || '').trim();

  if (action !== 'approve' && action !== 'reject') {
    return jsonResponse({ error: 'action must be "approve" or "reject"' }, 400, cors);
  }

  const existingProd = await env.DB.prepare("SELECT * FROM products WHERE id = ? AND status != 'archived'")
    .bind(productId)
    .first();
  if (!existingProd) {
    return jsonResponse({ error: 'Product not found' }, 404, cors);
  }

  const nextStatus = action === 'approve' ? 'published' : 'rejected';
  const rejectionReason = action === 'reject' ? reason || 'Does not meet marketplace guidelines' : null;
  let confirmedSize = existingProd.file_size;
  let confirmedSizeBytes = Number(existingProd.file_size_bytes || 0);

  if (
    action === 'approve' &&
    !isDevSandboxEnabled(env) &&
    existingProd.delivery_type !== 'license_key' &&
    confirmedSizeBytes <= 0
  ) {
    const b2Check = await verifyB2ObjectAndSize(existingProd.b2_file_key, env);
    if (!b2Check.ok || Number(b2Check.sizeBytes || 0) <= 0) {
      return jsonResponse(
        {
          error:
            b2Check.error ||
            'Cannot publish product without confirmed file size in cloud storage (B2).',
          code: 'B2_SIZE_UNCONFIRMED',
        },
        400,
        cors
      );
    }
    confirmedSize = b2Check.formattedSize || existingProd.file_size;
    confirmedSizeBytes = Number(b2Check.sizeBytes);
  }

  const res = await env.DB.prepare(
    "UPDATE products SET status = ?, rejection_reason = ?, file_size = ?, file_size_bytes = ? WHERE id = ? AND status != 'archived'"
  )
    .bind(nextStatus, rejectionReason, confirmedSize, confirmedSizeBytes, productId)
    .run();

  if (!res.meta || res.meta.changes === 0) {
    return jsonResponse({ error: 'Product not found' }, 404, cors);
  }

  await recordAdminAuditLog(env, auth.user, `product.${action}`, 'product', productId, {
    status: nextStatus,
    rejectionReason,
  });

  return jsonResponse({ success: true, id: productId, status: nextStatus, rejectionReason }, 200, cors);
}

async function handleAdminSetSellerTrust(sellerId, request, env, cors) {
  const { auth, error } = await requireAdmin(request, env, cors);
  if (error) return error;

  const body = await request.json().catch(() => ({}));
  const isTrusted = body.is_trusted ? 1 : 0;

  const res = await env.DB.prepare('UPDATE sellers SET is_trusted = ? WHERE id = ?')
    .bind(isTrusted, sellerId)
    .run();

  if (!res.meta || res.meta.changes === 0) {
    return jsonResponse({ error: 'Seller not found' }, 404, cors);
  }

  await recordAdminAuditLog(env, auth.user, 'seller.trust', 'seller', sellerId, {
    isTrusted: Boolean(isTrusted),
  });

  return jsonResponse({ success: true, sellerId, isTrusted: Boolean(isTrusted) }, 200, cors);
}

async function handleAdminResolveReport(reportId, request, env, cors) {
  const { auth, error } = await requireAdmin(request, env, cors);
  if (error) return error;

  const body = await request.json().catch(() => ({}));
  const status = String(body.status || '').trim().toLowerCase();
  const resolutionNotes =
    typeof body.resolutionNotes === 'string'
      ? body.resolutionNotes.trim().slice(0, 1000)
      : typeof body.resolution_notes === 'string'
      ? body.resolution_notes.trim().slice(0, 1000)
      : null;
  if (status !== 'resolved' && status !== 'dismissed') {
    return jsonResponse({ error: 'status must be "resolved" or "dismissed"' }, 400, cors);
  }

  const res = await env.DB.prepare('UPDATE reports SET status = ?, resolution_notes = ? WHERE id = ?')
    .bind(status, resolutionNotes, reportId)
    .run();

  if (!res.meta || res.meta.changes === 0) {
    return jsonResponse({ error: 'Report not found' }, 404, cors);
  }

  await recordAdminAuditLog(env, auth.user, `report.${status}`, 'report', reportId, {
    status,
    resolutionNotes,
  });

  return jsonResponse({ success: true, id: reportId, status, resolutionNotes }, 200, cors);
}

async function handleAdminResolveOrder(orderId, request, env, cors) {
  const { auth, error } = await requireAdmin(request, env, cors);
  if (error) return error;

  const body = await request.json().catch(() => ({}));
  const action = String(body.action || '').trim().toLowerCase();
  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 500) : '';
  if (!['mark_finished', 'mark_failed', 'refund'].includes(action)) {
    return jsonResponse(
      { error: 'action must be "mark_finished", "mark_failed", or "refund"' },
      400,
      cors
    );
  }

  const tx = await env.DB.prepare('SELECT * FROM transactions WHERE order_id = ?')
    .bind(orderId)
    .first();
  if (!tx) {
    return jsonResponse({ error: 'Order not found' }, 404, cors);
  }

  let nextStatus = tx.status;
  if (action === 'mark_finished') {
    if (tx.status !== 'finished') {
      await settleOrderTransactionD1(env, tx, 'finished', tx.pay_currency || 'manual');
    }
    nextStatus = 'finished';
  } else {
    nextStatus = 'failed';
    const wasFinishedEscrow =
      tx.status === 'finished' &&
      tx.payment_mode !== 'merchant_direct' &&
      Number(tx.seller_share_cents || 0) > 0;

    if (wasFinishedEscrow) {
      await env.DB.batch([
        env.DB.prepare("UPDATE transactions SET status = 'failed' WHERE order_id = ?").bind(orderId),
        env.DB.prepare(
          'UPDATE sellers SET balance_cents = MAX(0, balance_cents - ?) WHERE id = ?'
        ).bind(Number(tx.seller_share_cents), tx.seller_id),
      ]);
    } else {
      await env.DB.prepare("UPDATE transactions SET status = 'failed' WHERE order_id = ?")
        .bind(orderId)
        .run();
    }
  }

  await recordAdminAuditLog(env, auth.user, `order.${action}`, 'order', orderId, {
    previousStatus: tx.status,
    nextStatus,
    note: note || null,
  });

  return jsonResponse({ success: true, orderId, status: nextStatus }, 200, cors);
}

async function handleAdminResolveWithdrawal(withdrawalId, request, env, cors) {
  const { auth, error } = await requireAdmin(request, env, cors);
  if (error) return error;

  const body = await request.json().catch(() => ({}));
  const action = String(body.action || '').trim().toLowerCase();
  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 500) : '';
  const batchIdOverride = typeof body.batchId === 'string' ? body.batchId.trim().slice(0, 128) : '';
  if (!['complete', 'mark_processing', 'fail_refund'].includes(action)) {
    return jsonResponse(
      { error: 'action must be "complete", "mark_processing", or "fail_refund"' },
      400,
      cors
    );
  }

  const w = await env.DB.prepare('SELECT * FROM withdrawals WHERE id = ?')
    .bind(withdrawalId)
    .first();
  if (!w) {
    return jsonResponse({ error: 'Withdrawal not found' }, 404, cors);
  }

  let nextStatus = w.status;
  if (action === 'complete') {
    nextStatus = 'completed';
    await env.DB.prepare('UPDATE withdrawals SET status = ?, batch_id = COALESCE(?, batch_id) WHERE id = ?')
      .bind('completed', batchIdOverride || null, withdrawalId)
      .run();
  } else if (action === 'mark_processing') {
    nextStatus = 'processing';
    await env.DB.prepare('UPDATE withdrawals SET status = ?, batch_id = COALESCE(?, batch_id) WHERE id = ?')
      .bind('processing', batchIdOverride || null, withdrawalId)
      .run();
  } else if (action === 'fail_refund') {
    if (w.status === 'failed' || w.status === 'completed') {
      return jsonResponse({ error: `Cannot refund withdrawal already in status "${w.status}"` }, 409, cors);
    }
    nextStatus = 'failed';
    const [upd] = await env.DB.batch([
      env.DB.prepare(
        "UPDATE withdrawals SET status = 'failed' WHERE id = ? AND status IN ('creating', 'pending_verification', 'processing')"
      ).bind(withdrawalId),
      env.DB.prepare('UPDATE sellers SET balance_cents = balance_cents + ? WHERE id = ?').bind(
        Number(w.amount_cents || 0),
        w.seller_id
      ),
    ]);
    if (!upd?.meta?.changes) {
      return jsonResponse({ error: 'Withdrawal status changed concurrently' }, 409, cors);
    }
  }

  await recordAdminAuditLog(env, auth.user, `withdrawal.${action}`, 'withdrawal', withdrawalId, {
    previousStatus: w.status,
    nextStatus,
    amountCents: Number(w.amount_cents || 0),
    note: note || null,
  });

  return jsonResponse(
    { success: true, id: withdrawalId, status: nextStatus, batchId: batchIdOverride || w.batch_id },
    200,
    cors
  );
}

// ==========================================
// AWS SIGV4 PRESIGNED URL FOR BACKBLAZE B2
// ==========================================
async function createB2PresignedUrl({ method, key, expiresIn = 900, downloadFileName, env }) {
  const accessKeyId = env.B2_KEY_ID;
  const secretAccessKey = env.B2_APP_KEY;
  const bucket = env.B2_BUCKET_NAME;
  const endpoint = env.B2_ENDPOINT;
  const region = env.B2_REGION;

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);

  const encodedKey = key
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  const canonicalUri = `/${bucket}/${encodedKey}`;
  const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;

  const queryParams = [
    ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
    ['X-Amz-Credential', `${accessKeyId}/${credentialScope}`],
    ['X-Amz-Date', amzDate],
    ['X-Amz-Expires', String(expiresIn)],
    ['X-Amz-SignedHeaders', 'host'],
  ];

  if (method === 'GET' && downloadFileName) {
    const safeFileName = String(downloadFileName).replace(/["\r\n\\]/g, '_');
    queryParams.push([
      'response-content-disposition',
      `attachment; filename="${safeFileName}"`,
    ]);
  }

  queryParams.sort((a, b) => a[0].localeCompare(b[0]));

  const canonicalQueryString = queryParams
    .map(([k, v]) => `${awsEncode(k)}=${awsEncode(v)}`)
    .join('&');

  const canonicalHeaders = `host:${endpoint}\n`;
  const canonicalRequest = [
    method,
    canonicalUri,
    canonicalQueryString,
    canonicalHeaders,
    'host',
    'UNSIGNED-PAYLOAD',
  ].join('\n');

  const canonicalHash = await sha256Hex(canonicalRequest);
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, credentialScope, canonicalHash].join('\n');

  const kDate = await hmacRaw(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = await hmacRaw(kDate, region);
  const kService = await hmacRaw(kRegion, 's3');
  const kSigning = await hmacRaw(kService, 'aws4_request');
  const signature = await hmacHex(kSigning, stringToSign);

  return `https://${endpoint}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`;
}

function awsEncode(str) {
  return encodeURIComponent(str).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

// ==========================================
// WEBCRYPTO HELPERS (JWT, HASH, EMAIL, TOTP)
// ==========================================
async function sendResendEmail(env, { to, subject, html }) {
  const from = env.EMAIL_FROM || 'ZenxusBay <onboarding@resend.dev>';
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, to: [to], subject, html }),
      signal: AbortSignal.timeout(EXTERNAL_FETCH_TIMEOUT_MS),
    });
    if (!res.ok) {
      const text = await res.text();
      const errMsg = `Resend API error (${res.status}): ${text}`;
      await recordMonitoringEvent(env, 'email_failure', 'error', 'resend', errMsg, {
        status: res.status,
        toMasked: maskEmail(to),
        subject,
      });
      throw new Error(errMsg);
    }
    return await res.json();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!msg.startsWith('Resend API error (')) {
      await recordMonitoringEvent(env, 'email_failure', 'error', 'resend', msg, {
        toMasked: maskEmail(to),
        subject,
      });
    }
    throw err;
  }
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function base64UrlEncode(input) {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecodeBytes(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function signJwt(payload, secret, expiresInSec) {
  const now = Math.floor(Date.now() / 1000);
  const headerB64 = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payloadB64 = base64UrlEncode(JSON.stringify({ ...payload, iat: now, exp: now + expiresInSec }));
  const signingInput = `${headerB64}.${payloadB64}`;
  const sig = await hmacRaw(secret, signingInput);
  return `${signingInput}.${base64UrlEncode(new Uint8Array(sig))}`;
}

async function verifyJwt(token, secret) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const sigBytes = base64UrlDecodeBytes(sigB64);
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes,
      new TextEncoder().encode(`${headerB64}.${payloadB64}`)
    );
    if (!valid) return null;
    const payload = JSON.parse(new TextDecoder().decode(base64UrlDecodeBytes(payloadB64)));
    if (typeof payload.exp === 'number' && payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

async function sha256Hex(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function hmacRaw(key, data) {
  const rawKey = typeof key === 'string' ? new TextEncoder().encode(key) : key;
  const cryptoKey = await crypto.subtle.importKey('raw', rawKey, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return await crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(data));
}

async function hmacHex(key, data) {
  const sig = await hmacRaw(key, data);
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function sortObjectDeep(obj) {
  if (typeof obj !== 'object' || obj === null || Array.isArray(obj)) return obj;
  return Object.keys(obj)
    .sort()
    .reduce((acc, key) => {
      acc[key] = sortObjectDeep(obj[key]);
      return acc;
    }, {});
}

async function verifySignature(payload, signature, secret) {
  try {
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-512' },
      false,
      ['verify']
    );
    const matches = signature.trim().match(/.{1,2}/g);
    if (!matches) return false;
    const sigBytes = new Uint8Array(matches.map((byte) => parseInt(byte, 16)));
    return await crypto.subtle.verify('HMAC', key, sigBytes, encoder.encode(payload));
  } catch {
    return false;
  }
}

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const PBKDF2_ITERATIONS = 100000;
const HEX_RE = /^[0-9a-fA-F]+$/;

function bytesToHex(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex) {
  const clean = hex.startsWith('0x') || hex.startsWith('0X') ? hex.slice(2) : hex;
  if (!clean || clean.length % 2 !== 0 || !HEX_RE.test(clean)) {
    throw new Error('Invalid hex string');
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function timingSafeEqualBytes(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function timingSafeEqualStrings(a, b) {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) {
    let dummy = 1;
    for (let i = 0; i < ab.length; i++) dummy |= ab[i] ^ ab[i];
    return dummy === 0 && false;
  }
  return timingSafeEqualBytes(ab, bb);
}

async function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 8) {
    throw new Error('Password must be at least 8 characters');
  }
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return `${bytesToHex(salt)}:${bytesToHex(new Uint8Array(bits))}`;
}

async function verifyPassword(password, storedHash) {
  if (!password || !storedHash || !storedHash.includes(':')) return false;
  const [saltHex, expectedHex] = storedHash.split(':');
  if (!saltHex || !expectedHex) return false;
  try {
    const salt = hexToBytes(saltHex);
    const expectedBytes = hexToBytes(expectedHex);
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
      keyMaterial,
      expectedBytes.length * 8
    );
    return timingSafeEqualBytes(new Uint8Array(bits), expectedBytes);
  } catch {
    return false;
  }
}

function generateTotpSecret(byteLength = 20) {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  let bits = '';
  for (let i = 0; i < bytes.length; i++) {
    bits += bytes[i].toString(2).padStart(8, '0');
  }
  let secret = '';
  for (let i = 0; i < bits.length; i += 5) {
    const chunk = bits.slice(i, i + 5).padEnd(5, '0');
    secret += BASE32_ALPHABET[parseInt(chunk, 2)];
  }
  return secret;
}

function base32Decode(secret) {
  const clean = String(secret || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = '';
  for (let i = 0; i < clean.length; i++) {
    const val = BASE32_ALPHABET.indexOf(clean[i]);
    if (val === -1) continue;
    bits += val.toString(2).padStart(5, '0');
  }
  const bytes = new Uint8Array(Math.floor(bits.length / 8));
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
  }
  return bytes;
}

function buildTotpUri(secret, accountLabel, issuer = 'ZenxusBay') {
  const cleanIssuer = encodeURIComponent(issuer);
  const cleanLabel = encodeURIComponent(accountLabel || 'user');
  return `otpauth://totp/${cleanIssuer}:${cleanLabel}?secret=${encodeURIComponent(secret)}&issuer=${cleanIssuer}&algorithm=SHA1&digits=6&period=30`;
}

async function generateTotpCodeAt(secret, stepOffset = 0, nowMs = Date.now()) {
  const keyBytes = base32Decode(secret);
  const counter = Math.floor(nowMs / 1000 / 30) + stepOffset;
  const timeBuffer = new ArrayBuffer(8);
  const timeView = new DataView(timeBuffer);
  timeView.setUint32(0, Math.floor(counter / 0x100000000), false);
  timeView.setUint32(4, counter >>> 0, false);

  const cryptoKey = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const signatureBuffer = await crypto.subtle.sign('HMAC', cryptoKey, timeBuffer);
  const sigBytes = new Uint8Array(signatureBuffer);
  const offset = sigBytes[sigBytes.length - 1] & 0xf;
  const binary =
    ((sigBytes[offset] & 0x7f) << 24) |
    ((sigBytes[offset + 1] & 0xff) << 16) |
    ((sigBytes[offset + 2] & 0xff) << 8) |
    (sigBytes[offset + 3] & 0xff);
  return (binary % 1000000).toString().padStart(6, '0');
}

async function generateTOTP(secret) {
  return generateTotpCodeAt(secret, 0, Date.now());
}

async function verifyTotpCode(secret, codeRaw, window = 1, nowMs = Date.now()) {
  const code = String(codeRaw || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(code) || !secret) return false;
  let matched = false;
  for (let offset = -window; offset <= window; offset++) {
    const candidate = await generateTotpCodeAt(secret, offset, nowMs);
    if (timingSafeEqualStrings(candidate, code)) {
      matched = true;
    }
  }
  return matched;
}

async function verifyTelegramLogin(payload, botToken, nowSec = Math.floor(Date.now() / 1000)) {
  if (!botToken) {
    return { ok: false, error: 'TELEGRAM_BOT_TOKEN is not configured' };
  }
  const hash = String(payload.hash || '').trim().toLowerCase();
  const id = String(payload.id || '').trim();
  const authDate = Number(payload.auth_date);

  if (!id || !hash || !Number.isFinite(authDate)) {
    return { ok: false, error: 'Missing required Telegram auth fields' };
  }
  if (Math.abs(nowSec - authDate) > 300) {
    return { ok: false, error: 'Telegram authorization expired (older than 5 minutes)' };
  }

  const entries = Object.entries(payload)
    .filter(([k, v]) => k !== 'hash' && v !== undefined && v !== null && String(v) !== '')
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${String(v)}`);

  const dataCheckString = entries.join('\n');
  const secretKeyBuf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(botToken));
  const hmacKey = await crypto.subtle.importKey('raw', secretKeyBuf, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', hmacKey, new TextEncoder().encode(dataCheckString)));
  const expectedHex = bytesToHex(sig);
  if (!timingSafeEqualStrings(expectedHex, hash)) {
    return { ok: false, error: 'Invalid Telegram signature' };
  }

  const firstName = String(payload.first_name || '').trim();
  const lastName = String(payload.last_name || '').trim();
  const username = String(payload.username || '').trim();
  const displayName = [firstName, lastName].filter(Boolean).join(' ') || (username ? `@${username}` : `tg_${id}`);
  return { ok: true, telegramId: id, displayName };
}

const KECCAK_RC = [
  0x0000000000000001n, 0x0000000000008082n, 0x800000000000808an, 0x8000000080008000n,
  0x000000000000808bn, 0x0000000080000001n, 0x8000000080008081n, 0x8000000000008009n,
  0x000000000000008an, 0x0000000000000088n, 0x0000000080008009n, 0x000000008000000an,
  0x000000008000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n,
  0x8000000000008002n, 0x8000000000000080n, 0x000000000000800an, 0x800000008000000an,
  0x8000000080008081n, 0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n,
];
const KECCAK_ROTC = [0, 1, 62, 28, 27, 36, 44, 6, 55, 20, 3, 10, 43, 25, 39, 41, 45, 15, 21, 8, 18, 2, 61, 56, 14];
const KECCAK_PILN = [0, 6, 12, 18, 24, 3, 9, 10, 16, 22, 1, 7, 13, 19, 20, 4, 5, 11, 17, 23, 2, 8, 14, 15, 21];
const MASK64 = 0xffffffffffffffffn;

function rotl64(x, n) {
  if (n === 0) return x;
  return ((x << BigInt(n)) | (x >> BigInt(64 - n))) & MASK64;
}

function keccakF1600(state) {
  const b = new Array(25).fill(0n);
  const c = new Array(5).fill(0n);
  for (let round = 0; round < 24; round++) {
    for (let x = 0; x < 5; x++) {
      c[x] = state[x] ^ state[x + 5] ^ state[x + 10] ^ state[x + 15] ^ state[x + 20];
    }
    for (let x = 0; x < 5; x++) {
      const d = c[(x + 4) % 5] ^ rotl64(c[(x + 1) % 5], 1);
      for (let y = 0; y < 25; y += 5) state[x + y] ^= d;
    }
    for (let i = 0; i < 25; i++) {
      b[i] = rotl64(state[KECCAK_PILN[i]], KECCAK_ROTC[i]);
    }
    for (let y = 0; y < 25; y += 5) {
      for (let x = 0; x < 5; x++) {
        state[y + x] = b[y + x] ^ ((~b[y + ((x + 1) % 5)] & MASK64) & b[y + ((x + 2) % 5)]);
      }
    }
    state[0] ^= KECCAK_RC[round];
  }
}

function keccak256(input) {
  const rate = 136;
  const paddedLen = Math.ceil((input.length + 1) / rate) * rate;
  const padded = new Uint8Array(paddedLen);
  padded.set(input);
  padded[input.length] ^= 0x01;
  padded[paddedLen - 1] ^= 0x80;
  const state = new Array(25).fill(0n);
  const view = new DataView(padded.buffer, padded.byteOffset, padded.byteLength);
  for (let offset = 0; offset < padded.length; offset += rate) {
    for (let i = 0; i < rate / 8; i++) {
      const lo = BigInt(view.getUint32(offset + i * 8, true));
      const hi = BigInt(view.getUint32(offset + i * 8 + 4, true));
      state[i] ^= lo | (hi << 32n);
    }
    keccakF1600(state);
  }
  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  for (let i = 0; i < 4; i++) {
    const lane = state[i];
    outView.setUint32(i * 8, Number(lane & 0xffffffffn), true);
    outView.setUint32(i * 8 + 4, Number((lane >> 32n) & 0xffffffffn), true);
  }
  return out;
}

const SECP_P = 0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2fn;
const SECP_N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
const SECP_GX = 0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n;
const SECP_GY = 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n;

function ecMod(a, m) {
  const r = a % m;
  return r >= 0n ? r : r + m;
}
function ecModPow(base, exp, m) {
  let res = 1n;
  let b = ecMod(base, m);
  let e = exp;
  while (e > 0n) {
    if (e & 1n) res = ecMod(res * b, m);
    b = ecMod(b * b, m);
    e >>= 1n;
  }
  return res;
}
function ecModInv(a, m) {
  let lm = 1n;
  let hm = 0n;
  let low = ecMod(a, m);
  let high = m;
  while (low > 1n) {
    const ratio = high / low;
    const nm = hm - lm * ratio;
    const nw = high - low * ratio;
    hm = lm;
    high = low;
    lm = nm;
    low = nw;
  }
  return ecMod(lm, m);
}
function jacDouble(p) {
  if (p.z === 0n || p.y === 0n) return { x: 0n, y: 1n, z: 0n };
  const A = ecMod(p.x * p.x, SECP_P);
  const B = ecMod(p.y * p.y, SECP_P);
  const C = ecMod(B * B, SECP_P);
  const D = ecMod(2n * (ecMod((p.x + B) * (p.x + B), SECP_P) - A - C), SECP_P);
  const E = ecMod(3n * A, SECP_P);
  const F = ecMod(E * E, SECP_P);
  const X3 = ecMod(F - 2n * D, SECP_P);
  const Y3 = ecMod(E * (D - X3) - 8n * C, SECP_P);
  const Z3 = ecMod(2n * p.y * p.z, SECP_P);
  return { x: X3, y: Y3, z: Z3 };
}
function jacAdd(p, q) {
  if (p.z === 0n) return q;
  if (q.z === 0n) return p;
  const Z1Z1 = ecMod(p.z * p.z, SECP_P);
  const Z2Z2 = ecMod(q.z * q.z, SECP_P);
  const U1 = ecMod(p.x * Z2Z2, SECP_P);
  const U2 = ecMod(q.x * Z1Z1, SECP_P);
  const S1 = ecMod(p.y * q.z * Z2Z2, SECP_P);
  const S2 = ecMod(q.y * p.z * Z1Z1, SECP_P);
  if (U1 === U2) {
    if (S1 === S2) return jacDouble(p);
    return { x: 0n, y: 1n, z: 0n };
  }
  const H = ecMod(U2 - U1, SECP_P);
  const I = ecMod(4n * H * H, SECP_P);
  const J = ecMod(H * I, SECP_P);
  const r = ecMod(2n * (S2 - S1), SECP_P);
  const V = ecMod(U1 * I, SECP_P);
  const X3 = ecMod(r * r - J - 2n * V, SECP_P);
  const Y3 = ecMod(r * (V - X3) - 2n * S1 * J, SECP_P);
  const Z3 = ecMod(((p.z + q.z) * (p.z + q.z) - Z1Z1 - Z2Z2) * H, SECP_P);
  return { x: X3, y: Y3, z: Z3 };
}
function jacMul(p, scalar) {
  let k = ecMod(scalar, SECP_N);
  let acc = { x: 0n, y: 1n, z: 0n };
  let cur = p;
  while (k > 0n) {
    if (k & 1n) acc = jacAdd(acc, cur);
    cur = jacDouble(cur);
    k >>= 1n;
  }
  return acc;
}
function toAffine(p) {
  if (p.z === 0n) return null;
  const zInv = ecModInv(p.z, SECP_P);
  const zInv2 = ecMod(zInv * zInv, SECP_P);
  const zInv3 = ecMod(zInv2 * zInv, SECP_P);
  return { x: ecMod(p.x * zInv2, SECP_P), y: ecMod(p.y * zInv3, SECP_P) };
}
function bigIntToBytes32(val) {
  return hexToBytes(val.toString(16).padStart(64, '0'));
}
function bytesToBigInt(bytes) {
  return BigInt('0x' + bytesToHex(bytes));
}
function ethereumPersonalMessageHash(message) {
  const msgBytes = new TextEncoder().encode(message);
  const prefixBytes = new TextEncoder().encode(`\x19Ethereum Signed Message:\n${msgBytes.length}`);
  const combined = new Uint8Array(prefixBytes.length + msgBytes.length);
  combined.set(prefixBytes, 0);
  combined.set(msgBytes, prefixBytes.length);
  return keccak256(combined);
}
function recoverPersonalSignAddress(message, signatureHex) {
  try {
    const sigBytes = hexToBytes(signatureHex);
    if (sigBytes.length !== 65) return null;
    const r = bytesToBigInt(sigBytes.slice(0, 32));
    const s = bytesToBigInt(sigBytes.slice(32, 64));
    let v = sigBytes[64];
    if (v === 0 || v === 1) v += 27;
    if (v !== 27 && v !== 28) return null;
    if (r <= 0n || r >= SECP_N || s <= 0n || s >= SECP_N) return null;
    const recoveryId = v - 27;
    const x = r;
    if (x >= SECP_P) return null;
    const alpha = ecMod(ecModPow(x, 3n, SECP_P) + 7n, SECP_P);
    const beta = ecModPow(alpha, (SECP_P + 1n) / 4n, SECP_P);
    if (ecMod(beta * beta, SECP_P) !== alpha) return null;
    const y = (beta & 1n) === BigInt(recoveryId & 1) ? beta : SECP_P - beta;
    const R = { x, y, z: 1n };
    const e = bytesToBigInt(ethereumPersonalMessageHash(message));
    const rInv = ecModInv(r, SECP_N);
    const u1 = ecMod(SECP_N - ecMod(e * rInv, SECP_N), SECP_N);
    const u2 = ecMod(s * rInv, SECP_N);
    const G = { x: SECP_GX, y: SECP_GY, z: 1n };
    const Q = toAffine(jacAdd(jacMul(G, u1), jacMul(R, u2)));
    if (!Q) return null;
    const pubBytes = new Uint8Array(64);
    pubBytes.set(bigIntToBytes32(Q.x), 0);
    pubBytes.set(bigIntToBytes32(Q.y), 32);
    const hash = keccak256(pubBytes);
    return '0x' + bytesToHex(hash.slice(12));
  } catch {
    return null;
  }
}
function verifyWeb3PersonalSign(expectedAddress, message, signatureHex) {
  if (!EVM_ADDRESS_RE.test(String(expectedAddress || '').trim())) return false;
  const recovered = recoverPersonalSignAddress(message, signatureHex);
  if (!recovered) return false;
  return recovered.toLowerCase() === expectedAddress.trim().toLowerCase();
}
function buildWeb3SignMessage(walletAddress, nonce, domain) {
  return [
    `${domain} wants you to sign in with your Ethereum account:`,
    walletAddress,
    '',
    'Sign this one-time cryptographic challenge to authenticate your session. No gas fee or transaction is triggered.',
    '',
    `Nonce: ${nonce}`,
  ].join('\n');
}

// ==========================================
// STORE ENGINE 2.0 & STOREFRONT ROUTES (D1)
// ==========================================
const STOREFRONT_CSP =
  "default-src 'none'; img-src https: data:; style-src 'unsafe-inline'; font-src https: data:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; script-src 'none'";

const RESERVED_STORE_SLUGS = new Set([
  'admin',
  'api',
  'auth',
  'builder',
  'buy',
  'cart',
  'checkout',
  'explore',
  'feed',
  'home',
  'legal',
  'login',
  'marketplace',
  'nexusbyte',
  'pricing',
  'privacy',
  'privacy-policy',
  'product',
  'products',
  'purchases',
  's',
  'search',
  'settings',
  'shop',
  'shops',
  'store',
  'stores',
  'support',
  'terms',
  'terms-of-service',
  'vendor',
  'vendors',
  'www',
  'zenxusbay',
]);

const STORE_SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])?$/;
const STORE_DOMAIN_RE = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
const DIGITAL_TEMPLATE_META = {
  'dev-saas': {
    name: 'Dev SaaS & Scripts',
    accentColor: '#3B82F6',
    defaultTheme: 'dark',
    legacyTemplate: 'developer_portfolio',
    heroHeadline: 'Production Code & Developer Toolkits',
    heroSubtitle: 'Self-hosted boilerplates, workers, and CLI scripts with instant Git-ready download and crypto checkout.',
    ctaLabel: 'Browse Dev Kits',
    promoText: 'INSTANT ZIP & LICENSE DELIVERY · VERIFIED BUILDS',
    navLinks: ['Home', 'Tools', 'Docs'],
    showPromoTicker: true,
    showTrustBadges: true,
    showFeaturedCollection: true,
  },
  'ui-assets': {
    name: 'UI Kits & Design Assets',
    accentColor: '#18181B',
    defaultTheme: 'light',
    legacyTemplate: 'minimal_grid',
    heroHeadline: 'Architectural Design Systems & UI Kits',
    heroSubtitle: 'Tokenized Figma libraries and React components crafted for fast product launches.',
    ctaLabel: 'Explore UI Assets',
    promoText: 'COMMERCIAL DESIGN LICENSES · INSTANT DOWNLOAD',
    navLinks: ['Home', 'UI Kits', 'Changelog'],
    showPromoTicker: false,
    showTrustBadges: true,
    showFeaturedCollection: true,
  },
  'ai-pack': {
    name: 'AI Prompts & Workflows',
    accentColor: '#FF3E00',
    defaultTheme: 'dark',
    legacyTemplate: 'featured_hero',
    heroHeadline: 'Autonomous AI Packs & Prompt Pipelines',
    heroSubtitle: 'Tested system prompts, JSON schemas, and automation templates ready to deploy.',
    ctaLabel: 'Get AI Packs',
    promoText: 'READY-TO-RUN AI WORKFLOWS · INSTANT ACCESS',
    navLinks: ['Home', 'AI Packs', 'FAQ'],
    showPromoTicker: true,
    showTrustBadges: true,
    showFeaturedCollection: false,
  },
  'license-keys': {
    name: 'License Keys & Access',
    accentColor: '#2563EB',
    defaultTheme: 'light',
    legacyTemplate: 'minimal_grid',
    heroHeadline: 'Verified Software Licenses & Pro Keys',
    heroSubtitle: 'Automated license key vault delivery right after on-chain confirmation.',
    ctaLabel: 'View Licenses',
    promoText: '100% VERIFIED SERIAL KEYS · CRYPTO ESCROW',
    navLinks: ['Home', 'Keys', 'Support'],
    showPromoTicker: true,
    showTrustBadges: true,
    showFeaturedCollection: false,
  },
  'creator-flagship': {
    name: 'Creator Flagship',
    accentColor: '#78350F',
    defaultTheme: 'dark',
    legacyTemplate: 'featured_hero',
    heroHeadline: 'Independent Digital Releases & Studio Goods',
    heroSubtitle: 'Curated tools, templates, and digital editions crafted by independent creators.',
    ctaLabel: 'Browse Flagship',
    promoText: 'DIRECT FROM CREATOR · INSTANT VAULT ACCESS',
    navLinks: ['Home', 'Releases', 'About'],
    showPromoTicker: false,
    showTrustBadges: true,
    showFeaturedCollection: true,
  },
};

function isValidWorkerStoreSlug(slug) {
  const s = String(slug || '').trim().toLowerCase();
  if (!STORE_SLUG_RE.test(s)) return false;
  return !RESERVED_STORE_SLUGS.has(s);
}

function sanitizeWorkerDomain(domain) {
  return String(domain || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '');
}

function isValidWorkerCustomDomain(domain, env) {
  const d = sanitizeWorkerDomain(domain);
  const appDomain = getAppDomain(env);
  if (!d) return false;
  if (d === appDomain || d.endsWith(`.${appDomain}`)) return false;
  if (d === 'localhost' || d.endsWith('.local')) return false;
  return STORE_DOMAIN_RE.test(d);
}

function formatStoreRow(row, env) {
  const appDomain = getAppDomain(env);
  const parsedTheme = safeParseJsonObject(row.theme_config, {}) || {};
  const subdomainUrl = `https://${row.slug}.${appDomain}`;
  const canonicalUrl =
    row.custom_domain && Boolean(row.dns_verified) ? `https://${row.custom_domain}` : subdomainUrl;
  const hasApiKey = Boolean(row.gateway_api_key_enc || parsedTheme.hasCustomApiKey);
  const gateway = row.gateway || 'nowpayments';
  const walletAddress = row.wallet_address || '';
  const preferredCurrency = row.preferred_currency || 'USDT';
  return {
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    slug: row.slug,
    customDomain: row.custom_domain || null,
    cfHostnameId: row.cf_hostname_id || null,
    dnsVerified: Boolean(row.dns_verified),
    sslStatus: row.ssl_status || 'none',
    isPublicInFeed: row.is_public_in_feed !== 0,
    themeConfig: parsedTheme,
    paymentConfig: {
      gateway,
      walletAddress,
      apiKeyMasked: hasApiKey ? maskSecretValue(row.gateway_api_key_enc) || '••••••' : '',
      hasApiKey,
      preferredCurrency,
    },
    gateway,
    walletAddress,
    preferredCurrency,
    hasCustomApiKey: hasApiKey,
    subdomainUrl,
    canonicalUrl,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function resolveStoreLookupFromHost(hostnameRaw, env) {
  const host = String(hostnameRaw || '')
    .trim()
    .toLowerCase()
    .replace(/:\d+$/, '');
  const appDomain = getAppDomain(env);
  if (
    !host ||
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === appDomain ||
    host === `www.${appDomain}` ||
    host.endsWith('.workers.dev') ||
    host.endsWith('.pages.dev') ||
    host.endsWith('.run.app')
  ) {
    return null;
  }
  if (host.endsWith(`.${appDomain}`)) {
    const sub = host.slice(0, -`.${appDomain}`.length);
    return isValidWorkerStoreSlug(sub) ? sub : null;
  }
  return host.includes('.') ? host : null;
}

function sanitizeStorefrontHtmlWorker(html) {
  return sanitizeSharedStorefrontHtml(html);
}

function escapeHtmlWorker(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildWorkerInitialStorefrontBuild(storeRow, templateId, productsRows) {
  const catalog = (productsRows || []).map((row, idx) => mapDigitalProductRowToSku(row, idx));
  const doc = buildCanonicalStoreDoc(
    templateId,
    {
      name: storeRow.name || storeRow.slug,
      slug: storeRow.slug,
      customDomain: storeRow.custom_domain || null,
    },
    catalog,
  );
  const rawHtml = generateCanonicalStorefrontHtml(doc, catalog);
  return {
    docJson: JSON.stringify(doc),
    publishedHtml: sanitizeStorefrontHtmlWorker(rawHtml),
  };
}

async function handleCheckStoreSlug(request, env, cors) {
  const url = new URL(request.url);
  const slug = String(url.searchParams.get('slug') || '')
    .trim()
    .toLowerCase();
  if (!isValidWorkerStoreSlug(slug)) {
    return jsonResponse(
      {
        available: false,
        valid: false,
        slug,
        reason: 'Use 3-32 lowercase letters, numbers, or hyphens (reserved names blocked).',
      },
      200,
      cors
    );
  }
  const auth = await requireAuth(request, env);
  const taken = await env.DB.prepare('SELECT id, owner_id FROM stores WHERE LOWER(slug) = ? LIMIT 1')
    .bind(slug)
    .first();
  if (taken && (!auth || taken.owner_id !== auth.user.id)) {
    return jsonResponse(
      { available: false, valid: true, slug, reason: 'This storefront URL is already claimed.' },
      200,
      cors
    );
  }
  return jsonResponse({ available: true, valid: true, slug }, 200, cors);
}

async function handleCreateStore(request, env, cors) {
  const auth = await requireAuth(request, env);
  if (!auth) {
    return jsonResponse({ error: 'Unauthorized' }, 401, cors);
  }

  const body = await request.json().catch(() => ({}));
  const name = String(body.name || '').trim();
  const slug = String(body.slug || '')
    .trim()
    .toLowerCase();
  const walletAddress = String(body.walletAddress || '').trim();
  const apiKey = String(body.apiKey || '').trim();
  const gateway =
    body.gateway === 'cryptomus' || body.gateway === 'walletconnect' ? body.gateway : 'nowpayments';
  if (gateway === 'walletconnect' && !isWalletConnectEnabled(env)) {
    return jsonResponse(
      {
        error:
          'WalletConnect gateway is disabled in production until on-chain tx_hash verification is enabled.',
      },
      400,
      cors
    );
  }
  const preferredCurrency = String(body.preferredCurrency || 'USDT')
    .trim()
    .toUpperCase();
  const rawTpl = String(body.templateId || '').trim();
  const templateId =
    rawTpl === 'blank' || Boolean(DIGITAL_TEMPLATE_META[rawTpl]) ? rawTpl : 'dev-saas';
  const legacyTpl =
    templateId === 'blank'
      ? 'minimal_grid'
      : DIGITAL_TEMPLATE_META[templateId]?.legacyTemplate || 'featured_hero';

  if (name.length < 2 || name.length > 60) {
    return jsonResponse({ error: 'Store name must be 2-60 characters' }, 400, cors);
  }
  if (!isValidWorkerStoreSlug(slug)) {
    return jsonResponse({ error: 'Invalid or reserved storefront slug' }, 400, cors);
  }
  if (!walletAddress && !apiKey) {
    return jsonResponse({ error: 'Provide a crypto payout wallet or gateway API key' }, 400, cors);
  }
  if (!walletAddress && !isDevSandboxEnabled(env)) {
    return jsonResponse(
      { error: 'A valid crypto payout wallet address is required in production' },
      400,
      cors
    );
  }
  if (walletAddress && !isValidWorkerWallet(walletAddress, env)) {
    return jsonResponse({ error: 'Valid crypto payout wallet address is required' }, 400, cors);
  }

  const resolvedWallet = walletAddress || '0xadmin';
  const existingSeller = auth.seller
    ? await enforceSellerPlanLifecycleD1(env, auth.seller)
    : null;
  if (apiKey && (!existingSeller || !isSellerProActive(existingSeller))) {
    return jsonResponse(
      {
        error: 'ZenxusBay Pro ($19/mo) is required to configure a custom gateway API key (0% fee).',
        code: 'PRO_PLAN_REQUIRED',
      },
      403,
      cors
    );
  }
  if (apiKey && !String(env.GATEWAY_ENCRYPTION_KEY || '').trim()) {
    return jsonResponse(
      { error: 'GATEWAY_ENCRYPTION_KEY is not configured on the server.' },
      503,
      cors
    );
  }

  const owned = await env.DB.prepare('SELECT * FROM stores WHERE owner_id = ? LIMIT 1')
    .bind(auth.user.id)
    .first();

  const slugTaken = await env.DB.prepare('SELECT id, owner_id FROM stores WHERE LOWER(slug) = ? LIMIT 1')
    .bind(slug)
    .first();
  if (slugTaken && (!owned || slugTaken.id !== owned.id)) {
    return jsonResponse({ error: 'Storefront URL slug is already taken' }, 409, cors);
  }

  let nextGatewayApiKeyEnc = owned?.gateway_api_key_enc || null;
  if (apiKey) {
    nextGatewayApiKeyEnc = await encryptGatewayApiKey(apiKey, env.GATEWAY_ENCRYPTION_KEY);
  }

  const storeId = owned?.id || `str_${crypto.randomUUID().slice(0, 10)}`;
  const tplMeta = DIGITAL_TEMPLATE_META[templateId];
  const prevTheme = safeParseJsonObject(owned?.theme_config, {}) || {};
  const accentColor =
    typeof body.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.accentColor.trim())
      ? body.accentColor.trim()
      : tplMeta
      ? tplMeta.accentColor
      : prevTheme.accentColor || '#3B82F6';

  const themeConfig = {
    ...prevTheme,
    template: legacyTpl,
    templateId,
    accentColor,
    defaultTheme: tplMeta ? tplMeta.defaultTheme : prevTheme.defaultTheme || 'dark',
    heroTitle: `${name} — Digital Software & Tools`,
    heroSubtitle:
      prevTheme.heroSubtitle ||
      'Production-ready codebases, scripts, and automation kits with instant crypto delivery.',
    heroCtaLabel: prevTheme.heroCtaLabel || 'Explore Catalog',
    hasCustomApiKey: Boolean(nextGatewayApiKeyEnc),
    sections: Array.isArray(prevTheme.sections) ? prevTheme.sections : [],
  };
  const now = new Date().toISOString();

  await env.DB.prepare(
    `INSERT INTO sellers (id, display_name, wallet_address, balance_cents, is_trusted)
     VALUES (?, ?, ?, 0, ?)
     ON CONFLICT(id) DO UPDATE SET
       display_name = excluded.display_name,
       wallet_address = excluded.wallet_address`
  )
    .bind(auth.user.id, name, resolvedWallet, auth.user.role === 'admin' ? 1 : 0)
    .run();

  if (auth.user.role !== 'admin') {
    await env.DB.prepare("UPDATE users SET role = 'vendor', display_name = ? WHERE id = ?")
      .bind(name, auth.user.id)
      .run();
  }

  let migratedBuild = null;
  if (owned) {
    await env.DB.prepare(
      `UPDATE stores SET
         name = ?, slug = ?, theme_config = ?, gateway = ?, wallet_address = ?,
         gateway_api_key_enc = ?, preferred_currency = ?, updated_at = ?
       WHERE id = ?`
    )
      .bind(
        name,
        slug,
        JSON.stringify(themeConfig),
        gateway,
        resolvedWallet,
        nextGatewayApiKeyEnc,
        preferredCurrency,
        now,
        storeId
      )
      .run();

    if (owned.slug && owned.slug !== slug) {
      const prevBuild = await env.DB.prepare(
        'SELECT store_slug, owner_id, template_id, doc_json, published_html, published_at, updated_at FROM storefront_builds WHERE store_slug = ? LIMIT 1'
      )
        .bind(owned.slug)
        .first();
      if (prevBuild) {
        await env.DB.batch([
          env.DB.prepare(
            `INSERT INTO storefront_builds (store_slug, owner_id, template_id, doc_json, published_html, published_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(store_slug) DO UPDATE SET
               owner_id = excluded.owner_id,
               template_id = excluded.template_id,
               doc_json = excluded.doc_json,
               published_html = excluded.published_html,
               published_at = excluded.published_at,
               updated_at = excluded.updated_at`
          ).bind(
            slug,
            prevBuild.owner_id || auth.user.id,
            prevBuild.template_id || templateId,
            prevBuild.doc_json,
            prevBuild.published_html,
            prevBuild.published_at,
            now
          ),
          env.DB.prepare('DELETE FROM storefront_builds WHERE store_slug = ?').bind(owned.slug),
        ]);
        migratedBuild = prevBuild;
      }
    }
  } else {
    await env.DB.prepare(
      `INSERT INTO stores (
         id, owner_id, name, slug, custom_domain, dns_verified, ssl_status,
         is_public_in_feed, theme_config, gateway, wallet_address, gateway_api_key_enc,
         preferred_currency, created_at, updated_at
       ) VALUES (?, ?, ?, ?, NULL, 0, 'none', 1, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        storeId,
        auth.user.id,
        name,
        slug,
        JSON.stringify(themeConfig),
        gateway,
        resolvedWallet,
        nextGatewayApiKeyEnc,
        preferredCurrency,
        now,
        now
      )
      .run();
  }

  await env.DB.prepare('UPDATE products SET store_id = ? WHERE seller_id = ? AND store_id IS NULL')
    .bind(storeId, auth.user.id)
    .run();

  const { results: liveProducts } = await env.DB.prepare(
    "SELECT id, title, category, price_cents, preview_media_url, delivery_type, version, license_tiers_json FROM products WHERE (store_id = ? OR seller_id = ?) AND status != 'archived' ORDER BY created_at DESC"
  )
    .bind(storeId, auth.user.id)
    .all();

  const storeRow = await env.DB.prepare('SELECT * FROM stores WHERE id = ?').bind(storeId).first();
  const updatedUser = await env.DB.prepare(`SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`)
    .bind(auth.user.id)
    .first();
  const updatedSeller = await env.DB.prepare(
    `SELECT ${SELLER_SELECT_COLS} FROM sellers WHERE id = ?`
  )
    .bind(auth.user.id)
    .first();
  const storageUsedBytes = updatedSeller
    ? await getSellerStorageUsageBytesD1(env, updatedSeller.id)
    : 0;

  const existingTargetBuild = migratedBuild
    ? migratedBuild
    : await env.DB.prepare('SELECT store_slug FROM storefront_builds WHERE store_slug = ? LIMIT 1')
        .bind(slug)
        .first();

  if (!existingTargetBuild) {
    const build = buildWorkerInitialStorefrontBuild(storeRow, templateId, liveProducts || []);
    await env.DB.prepare(
      `INSERT INTO storefront_builds (store_slug, owner_id, template_id, doc_json, published_html, published_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(store_slug) DO UPDATE SET
         template_id = excluded.template_id,
         doc_json = excluded.doc_json,
         published_html = excluded.published_html,
         published_at = excluded.published_at,
         updated_at = excluded.updated_at`
    )
      .bind(slug, auth.user.id, templateId, build.docJson, build.publishedHtml, now, now)
      .run();
  }

  return jsonResponse(
    {
      success: true,
      store: formatStoreRow(storeRow, env),
      user: updatedUser ? formatUser(updatedUser) : null,
      seller: updatedSeller ? formatSeller(updatedSeller, storageUsedBytes) : null,
      builderUrl: `/builder/?slug=${encodeURIComponent(slug)}&autostart=1`,
      storeUrl: `/s/${slug}`,
    },
    owned ? 200 : 201,
    cors
  );
}

async function handleListPublicStores(env, cors) {
  await sweepExpiredProPlansD1(env);

  const { results } = await env.DB.prepare(
    `SELECT st.id, st.owner_id, st.name, st.slug, st.custom_domain, st.dns_verified, st.ssl_status,
            st.is_public_in_feed, st.theme_config, st.gateway, st.preferred_currency,
            st.created_at, st.updated_at,
            s.is_trusted AS seller_is_trusted,
            (SELECT COUNT(*) FROM products p WHERE (p.store_id = st.id OR p.seller_id = st.owner_id) AND p.status = 'published' AND p.is_active = 1) AS product_count
     FROM stores st
     LEFT JOIN sellers s ON st.owner_id = s.id
     WHERE st.is_public_in_feed = 1
     ORDER BY product_count DESC, st.created_at DESC
     LIMIT 24`
  ).all();

  const appDomain = getAppDomain(env);
  const stores = (results || [])
    .filter((row) => !(Number(row.product_count || 0) === 0 && row.slug === 'admin'))
    .map((row) => {
      const parsedTheme = safeParseJsonObject(row.theme_config, {}) || {};
      const subdomainUrl = `https://${row.slug}.${appDomain}`;
      const canonicalUrl =
        row.custom_domain && Boolean(row.dns_verified) ? `https://${row.custom_domain}` : subdomainUrl;
      return {
        id: row.id,
        name: row.name,
        slug: row.slug,
        accentColor: typeof parsedTheme.accentColor === 'string' ? parsedTheme.accentColor : '#0EA5E9',
        heroTitle: typeof parsedTheme.heroTitle === 'string' ? parsedTheme.heroTitle : row.name,
        heroSubtitle: typeof parsedTheme.heroSubtitle === 'string' ? parsedTheme.heroSubtitle : '',
        productCount: Number(row.product_count || 0),
        isTrustedVendor: Boolean(row.seller_is_trusted),
        customDomain: row.custom_domain || null,
        dnsVerified: Boolean(row.dns_verified),
        canonicalUrl,
        subdomainUrl,
        gateway: row.gateway || 'nowpayments',
        preferredCurrency: row.preferred_currency || 'USDT',
      };
    });

  return jsonResponse({ stores }, 200, cors);
}

async function handleGetStoreBySlugOrHost(slugOrHostRaw, env, cors) {
  const needle = String(slugOrHostRaw || '')
    .trim()
    .toLowerCase()
    .replace(/^@/, '')
    .replace(/:\d+$/, '');
  if (!needle) {
    return jsonResponse({ error: 'Store identifier is required' }, 400, cors);
  }

  await sweepExpiredProPlansD1(env);

  const storeRow = await env.DB.prepare(
    'SELECT * FROM stores WHERE LOWER(slug) = ? OR LOWER(custom_domain) = ? LIMIT 1'
  )
    .bind(needle, needle)
    .first();

  if (!storeRow) {
    return jsonResponse({ error: 'Storefront not found' }, 404, cors);
  }

  const { results } = await env.DB.prepare(
    `SELECT p.*, s.display_name AS seller_display_name, s.is_trusted AS seller_is_trusted,
            (SELECT COUNT(*) FROM transactions t WHERE t.product_id = p.id AND t.status = 'finished') AS sales_count,
            (SELECT COUNT(*) FROM reviews r WHERE r.product_id = p.id) AS reviews_count,
            (SELECT COALESCE(AVG(r.rating), 0) FROM reviews r WHERE r.product_id = p.id) AS avg_rating
     FROM products p
     LEFT JOIN sellers s ON p.seller_id = s.id
     WHERE (p.store_id = ? OR p.seller_id = ?) AND p.status = 'published' AND p.is_active = 1
     ORDER BY p.created_at DESC`
  )
    .bind(storeRow.id, storeRow.owner_id)
    .all();

  const ids = (results || []).map((r) => r.id);
  const changelogMap = await fetchChangelogsMap(env, ids);
  const products = (results || []).map((p) => mapProductRow(p, changelogMap.get(p.id) || []));

  return jsonResponse(
    {
      store: formatStoreRow(storeRow, env),
      products,
    },
    200,
    cors
  );
}

async function handleGetVendorStore(request, env, cors) {
  const auth = await requireAuth(request, env);
  if (!auth) {
    return jsonResponse({ error: 'Unauthorized' }, 401, cors);
  }
  const owned = await env.DB.prepare('SELECT * FROM stores WHERE owner_id = ? LIMIT 1')
    .bind(auth.user.id)
    .first();
  return jsonResponse({ store: owned ? formatStoreRow(owned, env) : null }, 200, cors);
}

async function handlePatchVendorStore(request, env, cors) {
  const auth = await requireAuth(request, env);
  if (!auth) {
    return jsonResponse({ error: 'Unauthorized' }, 401, cors);
  }
  const existing = await env.DB.prepare('SELECT * FROM stores WHERE owner_id = ? LIMIT 1')
    .bind(auth.user.id)
    .first();
  if (!existing) {
    return jsonResponse({ error: 'Store not found. Create your store first.' }, 404, cors);
  }

  const rawSeller = await env.DB.prepare(`SELECT ${SELLER_SELECT_COLS} FROM sellers WHERE id = ?`)
    .bind(auth.user.id)
    .first();
  const seller = rawSeller ? await enforceSellerPlanLifecycleD1(env, rawSeller) : null;
  const proActive = seller ? isSellerProActive(seller) : false;

  const patch = await request.json().catch(() => ({}));

  if (!proActive) {
    if (patch.customDomain !== undefined && String(patch.customDomain || '').trim() !== '') {
      return jsonResponse(
        {
          error: 'Custom domains require ZenxusBay Pro ($19/mo or $180/yr).',
          code: 'PRO_PLAN_REQUIRED',
        },
        403,
        cors
      );
    }
    if (patch.isPublicInFeed === false) {
      return jsonResponse(
        {
          error: 'Private storefronts (hiding from the marketplace feed) require ZenxusBay Pro.',
          code: 'PRO_PLAN_REQUIRED',
        },
        403,
        cors
      );
    }
    if (typeof patch.apiKey === 'string' && patch.apiKey.trim().length > 0) {
      return jsonResponse(
        {
          error: 'Custom payment gateway API keys (0% platform fee) require ZenxusBay Pro.',
          code: 'PRO_PLAN_REQUIRED',
        },
        403,
        cors
      );
    }
  }

  let nextName = existing.name;
  let nextIsPublic = existing.is_public_in_feed;
  let nextDomain = existing.custom_domain;
  let nextDnsVerified = existing.dns_verified;
  let nextSslStatus = existing.ssl_status;
  let nextCfHostnameId = existing.cf_hostname_id || null;
  let hostnameToDelete = null;
  let nextThemeConfig = existing.theme_config;
  let nextGateway = existing.gateway;
  let nextWallet = existing.wallet_address;
  let nextCurrency = existing.preferred_currency;
  let nextGatewayKeyEnc = existing.gateway_api_key_enc || null;

  if (typeof patch.name === 'string' && patch.name.trim().length >= 2) {
    nextName = patch.name.trim();
  }
  if (typeof patch.isPublicInFeed === 'boolean') {
    nextIsPublic = patch.isPublicInFeed ? 1 : 0;
  }
  if (patch.customDomain !== undefined) {
    if (!patch.customDomain || String(patch.customDomain).trim() === '') {
      if (existing.cf_hostname_id) {
        hostnameToDelete = existing.cf_hostname_id;
      }
      nextDomain = null;
      nextDnsVerified = 0;
      nextSslStatus = 'none';
      nextCfHostnameId = null;
    } else {
      const clean = sanitizeWorkerDomain(patch.customDomain);
      if (!isValidWorkerCustomDomain(clean, env)) {
        return jsonResponse(
          { error: 'Enter a valid external domain (e.g. shop.yourdomain.com)' },
          400,
          cors
        );
      }
      const clash = await env.DB.prepare(
        'SELECT id FROM stores WHERE LOWER(custom_domain) = ? AND id != ? LIMIT 1'
      )
        .bind(clean, existing.id)
        .first();
      if (clash) {
        return jsonResponse({ error: 'This custom domain is already bound to another store' }, 409, cors);
      }
      if (clean !== existing.custom_domain) {
        if (existing.cf_hostname_id) {
          hostnameToDelete = existing.cf_hostname_id;
        }
        nextDomain = clean;
        nextDnsVerified = 0;
        nextSslStatus = 'pending';
        nextCfHostnameId = null;
      }
    }
  }

  const parsedThemeObj = safeParseJsonObject(existing.theme_config, {}) || {};
  const mergedTheme =
    patch.themeConfig && typeof patch.themeConfig === 'object'
      ? { ...parsedThemeObj, ...patch.themeConfig }
      : { ...parsedThemeObj };

  if (patch.clearApiKey === true || (patch.apiKey !== undefined && String(patch.apiKey).trim() === '')) {
    nextGatewayKeyEnc = null;
    mergedTheme.hasCustomApiKey = false;
  } else if (typeof patch.apiKey === 'string' && patch.apiKey.trim().length > 0) {
    if (!String(env.GATEWAY_ENCRYPTION_KEY || '').trim()) {
      return jsonResponse(
        { error: 'GATEWAY_ENCRYPTION_KEY is not configured on the server.' },
        503,
        cors
      );
    }
    nextGatewayKeyEnc = await encryptGatewayApiKey(patch.apiKey.trim(), env.GATEWAY_ENCRYPTION_KEY);
    mergedTheme.hasCustomApiKey = true;
  }

  nextThemeConfig = JSON.stringify(mergedTheme);

  if (patch.gateway === 'walletconnect' && !isWalletConnectEnabled(env)) {
    return jsonResponse(
      {
        error:
          'WalletConnect gateway is disabled in production until on-chain tx_hash verification is enabled.',
      },
      400,
      cors
    );
  }
  if (patch.gateway === 'nowpayments' || patch.gateway === 'cryptomus' || patch.gateway === 'walletconnect') {
    nextGateway = patch.gateway;
  }
  if (patch.walletAddress !== undefined && String(patch.walletAddress).trim()) {
    const w = String(patch.walletAddress).trim();
    if (!isValidWorkerWallet(w, env)) {
      return jsonResponse({ error: 'Invalid wallet address format' }, 400, cors);
    }
    nextWallet = w;
  }
  if (typeof patch.preferredCurrency === 'string' && patch.preferredCurrency.trim()) {
    nextCurrency = patch.preferredCurrency.trim().toUpperCase();
  }

  if (hostnameToDelete) {
    await deleteCloudflareCustomHostname(hostnameToDelete, env);
  }

  const now = new Date().toISOString();
  await env.DB.prepare(
    `UPDATE stores SET
       name = ?, is_public_in_feed = ?, custom_domain = ?, dns_verified = ?, ssl_status = ?, cf_hostname_id = ?,
       theme_config = ?, gateway = ?, wallet_address = ?, gateway_api_key_enc = ?,
       preferred_currency = ?, updated_at = ?
     WHERE id = ?`
  )
    .bind(
      nextName,
      nextIsPublic,
      nextDomain,
      nextDnsVerified,
      nextSslStatus,
      nextCfHostnameId,
      nextThemeConfig,
      nextGateway,
      nextWallet,
      nextGatewayKeyEnc,
      nextCurrency,
      now,
      existing.id
    )
    .run();

  const updated = await env.DB.prepare('SELECT * FROM stores WHERE id = ?').bind(existing.id).first();
  return jsonResponse({ success: true, store: formatStoreRow(updated, env) }, 200, cors);
}

async function handleVerifyVendorStoreDns(request, env, cors) {
  const auth = await requireAuth(request, env);
  if (!auth) {
    return jsonResponse({ error: 'Unauthorized' }, 401, cors);
  }
  const existing = await env.DB.prepare('SELECT * FROM stores WHERE owner_id = ? LIMIT 1')
    .bind(auth.user.id)
    .first();
  if (!existing) {
    return jsonResponse({ error: 'Store not found' }, 404, cors);
  }

  const rawSeller = await env.DB.prepare(`SELECT ${SELLER_SELECT_COLS} FROM sellers WHERE id = ?`)
    .bind(auth.user.id)
    .first();
  const seller = rawSeller ? await enforceSellerPlanLifecycleD1(env, rawSeller) : null;
  if (!seller || !isSellerProActive(seller)) {
    return jsonResponse(
      { error: 'Custom domain DNS verification requires ZenxusBay Pro.', code: 'PRO_PLAN_REQUIRED' },
      403,
      cors
    );
  }

  const body = await request.json().catch(() => ({}));
  const cleanOverride = sanitizeWorkerDomain(body.domain || '');
  let domainToVerify = existing.custom_domain || '';
  if (cleanOverride) {
    if (!isValidWorkerCustomDomain(cleanOverride, env)) {
      return jsonResponse({ error: 'Invalid custom domain format' }, 400, cors);
    }
    const clash = await env.DB.prepare(
      'SELECT id FROM stores WHERE LOWER(custom_domain) = ? AND id != ? LIMIT 1'
    )
      .bind(cleanOverride, existing.id)
      .first();
    if (clash) {
      return jsonResponse({ error: 'This custom domain is already bound to another store' }, 409, cors);
    }
    domainToVerify = cleanOverride;
  }

  if (!domainToVerify) {
    return jsonResponse({ error: 'Enter a custom domain before checking DNS' }, 400, cors);
  }

  const appDomain = getAppDomain(env);
  const now = new Date().toISOString();
  const dnsCheck = isDevSandboxEnabled(env)
    ? {
        verified: true,
        recordType: 'CNAME',
        matchedTarget: `shops.${appDomain}`,
        cnameTarget: `shops.${appDomain}`,
        message: 'DNS verified in sandbox mode',
      }
    : await verifyDomainDnsRecords(domainToVerify, existing.slug, appDomain);

  if (existing.custom_domain && existing.custom_domain !== domainToVerify && existing.cf_hostname_id) {
    await deleteCloudflareCustomHostname(existing.cf_hostname_id, env);
  }

  let nextSslStatus = 'pending';
  let nextCfHostnameId = existing.custom_domain === domainToVerify ? existing.cf_hostname_id || null : null;
  let statusMessage = dnsCheck.message;

  if (dnsCheck.verified) {
    const cfHostnameRes = await ensureCloudflareCustomHostname(domainToVerify, env);
    if (cfHostnameRes.hostnameId) {
      nextCfHostnameId = cfHostnameRes.hostnameId;
    }
    nextSslStatus = cfHostnameRes.sslStatus === 'active' ? 'active' : 'pending';
    statusMessage = cfHostnameRes.error
      ? `${dnsCheck.message} (${cfHostnameRes.error})`
      : cfHostnameRes.message || dnsCheck.message;
  }

  const sslIsActive = nextSslStatus === 'active';

  await env.DB.prepare(
    'UPDATE stores SET custom_domain = ?, dns_verified = ?, ssl_status = ?, cf_hostname_id = ?, updated_at = ? WHERE id = ?'
  )
    .bind(
      domainToVerify,
      dnsCheck.verified ? 1 : 0,
      nextSslStatus,
      nextCfHostnameId,
      now,
      existing.id
    )
    .run();

  const updated = await env.DB.prepare('SELECT * FROM stores WHERE id = ?').bind(existing.id).first();
  return jsonResponse(
    {
      success: true,
      verified: Boolean(dnsCheck.verified),
      domain: domainToVerify,
      checkedAt: now,
      dnsVerified: Boolean(dnsCheck.verified),
      sslStatus: nextSslStatus,
      cfHostnameId: nextCfHostnameId,
      recordType: dnsCheck.recordType,
      matchedTarget: dnsCheck.matchedTarget,
      cnameTarget: dnsCheck.cnameTarget,
      canonicalUrl:
        dnsCheck.verified && sslIsActive
          ? `https://${domainToVerify}`
          : `https://${existing.slug}.${appDomain}`,
      message: statusMessage,
      store: formatStoreRow(updated, env),
    },
    200,
    cors
  );
}

async function handleGetVendorDraftPreview(request, env, cors) {
  const auth = await requireAuth(request, env);
  if (!auth) {
    return jsonResponse({ error: 'Unauthorized' }, 401, cors);
  }
  const storeRow = await env.DB.prepare('SELECT id, slug, owner_id FROM stores WHERE owner_id = ? LIMIT 1')
    .bind(auth.user.id)
    .first()
    .catch(() => null);
  if (!storeRow) {
    return jsonResponse({ error: 'Create your storefront first' }, 404, cors);
  }
  if (!env.JWT_SECRET) {
    return jsonResponse({ error: 'JWT_SECRET is not configured' }, 503, cors);
  }
  const expiresInSec = 900;
  const token = await signJwt(
    {
      sub: storeRow.owner_id,
      role: auth.user.role,
      slug: storeRow.slug,
      purpose: 'storefront_draft_preview',
    },
    env.JWT_SECRET,
    expiresInSec
  );
  return jsonResponse(
    {
      success: true,
      slug: storeRow.slug,
      token,
      expiresInSec,
      previewUrl: `/s/${encodeURIComponent(storeRow.slug)}?preview=draft&token=${encodeURIComponent(token)}`,
    },
    200,
    cors
  );
}

async function handleServePublishedStorefront(slugOrHost, env, previewOptions = null) {
  const needle = String(slugOrHost || '').trim().toLowerCase();
  if (!needle) return null;

  await sweepExpiredProPlansD1(env);

  const storeRow = await env.DB.prepare(
    'SELECT id, slug, name, owner_id, theme_config, custom_domain, dns_verified, ssl_status FROM stores WHERE LOWER(slug) = ? OR LOWER(custom_domain) = ? LIMIT 1'
  )
    .bind(needle, needle)
    .first()
    .catch(() => null);
  if (!storeRow) return null;

  if (previewOptions?.isDraftPreview) {
    const tokenPayload =
      previewOptions.token && env.JWT_SECRET
        ? await verifyJwt(String(previewOptions.token), env.JWT_SECRET)
        : null;
    const isAuthorized = Boolean(
      tokenPayload &&
        tokenPayload.purpose === 'storefront_draft_preview' &&
        tokenPayload.slug === storeRow.slug &&
        (tokenPayload.sub === storeRow.owner_id || tokenPayload.role === 'admin')
    );
    if (!isAuthorized) {
      return new Response('Forbidden: invalid or expired draft preview token', {
        status: 403,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      });
    }

    const draftBuild = await env.DB.prepare(
      'SELECT template_id, doc_json FROM storefront_builds WHERE store_slug = ? LIMIT 1'
    )
      .bind(storeRow.slug)
      .first()
      .catch(() => null);

    const { results: liveProducts } = await env.DB.prepare(
      "SELECT id, title, category, price_cents, preview_media_url, delivery_type, version, license_tiers_json FROM products WHERE (store_id = ? OR seller_id = ?) AND status != 'archived' ORDER BY created_at DESC"
    )
      .bind(storeRow.id, storeRow.owner_id)
      .all()
      .catch(() => ({ results: [] }));
    const catalog = (liveProducts || []).map((row, idx) => mapDigitalProductRowToSku(row, idx));
    const parsedDoc = draftBuild?.doc_json ? safeParseJsonObject(draftBuild.doc_json, null) : null;
    const parsedTheme = safeParseJsonObject(storeRow.theme_config, {}) || {};
    const templateId =
      draftBuild?.template_id ||
      (typeof parsedTheme.templateId === 'string' ? parsedTheme.templateId : 'dev-saas');
    const docToRender =
      parsedDoc && parsedDoc.nodes
        ? parsedDoc
        : buildCanonicalStoreDoc(
            templateId,
            {
              name: storeRow.name || storeRow.slug,
              slug: storeRow.slug,
              customDomain: storeRow.custom_domain || null,
            },
            catalog
          );
    const cleanDraftHtml = sanitizeStorefrontHtmlWorker(generateCanonicalStorefrontHtml(docToRender, catalog));
    return new Response(cleanDraftHtml, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy': STOREFRONT_CSP,
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'Cache-Control': 'no-store',
      },
    });
  }

  const isCustomHostRequest = needle !== String(storeRow.slug || '').toLowerCase();
  if (isCustomHostRequest && (!storeRow.dns_verified || storeRow.ssl_status !== 'active')) {
    return null;
  }

  const buildRow = await env.DB.prepare(
    'SELECT published_html FROM storefront_builds WHERE store_slug = ? LIMIT 1'
  )
    .bind(storeRow.slug)
    .first()
    .catch(() => null);

  let htmlToServe = buildRow?.published_html ? String(buildRow.published_html) : '';
  if (!htmlToServe) {
    const parsedTheme = safeParseJsonObject(storeRow.theme_config, {}) || {};
    const templateId =
      typeof parsedTheme.templateId === 'string' &&
      (parsedTheme.templateId === 'blank' || Boolean(DIGITAL_TEMPLATE_META[parsedTheme.templateId]))
        ? parsedTheme.templateId
        : 'dev-saas';
    const { results: liveProducts } = await env.DB.prepare(
      "SELECT id, title, category, price_cents, preview_media_url, delivery_type, version, license_tiers_json FROM products WHERE (store_id = ? OR seller_id = ?) AND status != 'archived' ORDER BY created_at DESC"
    )
      .bind(storeRow.id, storeRow.owner_id)
      .all()
      .catch(() => ({ results: [] }));
    const fallbackBuild = buildWorkerInitialStorefrontBuild(storeRow, templateId, liveProducts || []);
    htmlToServe = fallbackBuild.publishedHtml;
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO storefront_builds (store_slug, owner_id, template_id, doc_json, published_html, published_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(store_slug) DO UPDATE SET
         published_html = COALESCE(storefront_builds.published_html, excluded.published_html),
         published_at = COALESCE(storefront_builds.published_at, excluded.published_at)`
    )
      .bind(storeRow.slug, storeRow.owner_id, templateId, fallbackBuild.docJson, htmlToServe, now, now)
      .run()
      .catch(() => null);
  }

  const cleanHtml = sanitizeStorefrontHtmlWorker(htmlToServe);
  return new Response(cleanHtml, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': STOREFRONT_CSP,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Cache-Control': 'public, max-age=60',
    },
  });
}

// ==========================================
// BILLING PLANS, FIFO CREDITS, STORAGE QUOTAS, BYOG WEBHOOKS & AI PROXY (D1)
// ==========================================
async function enforceSellerPlanLifecycleD1(env, sellerRow, nowMs = Date.now()) {
  if (!sellerRow) return null;
  const transition = computeSellerPlanLifecycleTransition(sellerRow, nowMs);
  if (!transition.changed) return sellerRow;

  await env.DB.prepare(
    'UPDATE sellers SET plan = ?, plan_expires_at = ?, grace_until = ? WHERE id = ?'
  )
    .bind(transition.nextPlan, transition.nextPlanExpiresAt, transition.nextGraceUntil, sellerRow.id)
    .run();

  if (transition.expiredFromGrace) {
    const nowIso = new Date(nowMs).toISOString();
    const { results: ownedStores } = await env.DB.prepare(
      'SELECT id, cf_hostname_id FROM stores WHERE owner_id = ? AND cf_hostname_id IS NOT NULL'
    )
      .bind(sellerRow.id)
      .all()
      .catch(() => ({ results: [] }));
    for (const s of ownedStores || []) {
      if (s.cf_hostname_id) {
        await deleteCloudflareCustomHostname(s.cf_hostname_id, env);
      }
    }
    await env.DB.prepare(
      "UPDATE stores SET is_public_in_feed = 1, custom_domain = NULL, dns_verified = 0, ssl_status = 'none', cf_hostname_id = NULL, updated_at = ? WHERE owner_id = ?"
    )
      .bind(nowIso, sellerRow.id)
      .run();
  }

  return {
    ...sellerRow,
    plan: transition.nextPlan,
    plan_expires_at: transition.nextPlanExpiresAt,
    grace_until: transition.nextGraceUntil,
  };
}

async function sweepExpiredProPlansD1(env, nowMs = Date.now()) {
  const { results } = await env.DB.prepare(
    `SELECT ${SELLER_SELECT_COLS} FROM sellers WHERE plan = 'pro' AND plan_expires_at IS NOT NULL`
  )
    .all()
    .catch(() => ({ results: [] }));
  for (const row of results || []) {
    await enforceSellerPlanLifecycleD1(env, row, nowMs);
  }
}

async function getSellerStorageUsageBytesD1(env, sellerId) {
  const prodRow = await env.DB.prepare(
    'SELECT COALESCE(SUM(file_size_bytes), 0) AS used_bytes FROM products WHERE seller_id = ?'
  )
    .bind(sellerId)
    .first()
    .catch(() => null);
  const verRow = await env.DB.prepare(
    `SELECT COALESCE(SUM(pv.file_size_bytes), 0) AS archived_bytes
     FROM product_versions pv
     JOIN products p ON pv.product_id = p.id
     WHERE p.seller_id = ?`
  )
    .bind(sellerId)
    .first()
    .catch(() => null);
  return Number(prodRow?.used_bytes || 0) + Number(verRow?.archived_bytes || 0);
}

async function syncSellerCreditBatchesD1(env, sellerId, nowMs = Date.now()) {
  const nowIso = new Date(nowMs).toISOString();
  const { results: expiredRows } = await env.DB.prepare(
    'SELECT id, remaining_cents, expires_at FROM credit_batches WHERE seller_id = ? AND remaining_cents > 0 AND expires_at <= ?'
  )
    .bind(sellerId, nowIso)
    .all()
    .catch(() => ({ results: [] }));

  for (const batch of expiredRows || []) {
    const expiredAmount = Number(batch.remaining_cents || 0);
    if (expiredAmount <= 0) continue;
    await env.DB.prepare('UPDATE credit_batches SET remaining_cents = 0 WHERE id = ?')
      .bind(batch.id)
      .run();
    await env.DB.prepare(
      `INSERT INTO credit_ledger (id, seller_id, type, amount_cents, meta_json, created_at)
       VALUES (?, ?, 'expiry', ?, ?, ?)`
    )
      .bind(
        `cleg_${crypto.randomUUID().slice(0, 12)}`,
        sellerId,
        -expiredAmount,
        JSON.stringify({ batchId: batch.id, expiredAt: batch.expires_at }),
        nowIso
      )
      .run();
  }

  const sumRow = await env.DB.prepare(
    'SELECT COALESCE(SUM(remaining_cents), 0) AS total FROM credit_batches WHERE seller_id = ? AND remaining_cents > 0 AND expires_at > ?'
  )
    .bind(sellerId, nowIso)
    .first()
    .catch(() => null);

  const totalCents = Math.max(0, Number(sumRow?.total || 0));
  await env.DB.prepare('UPDATE sellers SET credits_cents = ? WHERE id = ?')
    .bind(totalCents, sellerId)
    .run();

  return totalCents;
}

async function grantCreditsBatchD1(env, sellerId, amountCents, source, meta = {}, nowMs = Date.now()) {
  await syncSellerCreditBatchesD1(env, sellerId, nowMs);
  const cents = Math.round(Number(amountCents || 0));
  if (!Number.isFinite(cents) || cents <= 0) {
    throw new Error('Credit grant amount must be positive');
  }
  const nowIso = new Date(nowMs).toISOString();
  const expiresAt = new Date(nowMs + CREDIT_EXPIRY_MS).toISOString();
  const batchId = `cb_${crypto.randomUUID().slice(0, 12)}`;

  await env.DB.prepare(
    `INSERT INTO credit_batches (id, seller_id, amount_cents, remaining_cents, source, meta_json, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(batchId, sellerId, cents, cents, source, JSON.stringify(meta || {}), expiresAt, nowIso)
    .run();

  await env.DB.prepare(
    `INSERT INTO credit_ledger (id, seller_id, type, amount_cents, meta_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  )
    .bind(
      `cleg_${crypto.randomUUID().slice(0, 12)}`,
      sellerId,
      source,
      cents,
      JSON.stringify({ ...meta, batchId, expiresAt }),
      nowIso
    )
    .run();

  const remainingCreditsCents = await syncSellerCreditBatchesD1(env, sellerId, nowMs);
  return { batchId, remainingCreditsCents };
}

async function consumeCreditsFifoD1(
  env,
  sellerId,
  requestedCents,
  type,
  meta = {},
  nowMs = Date.now()
) {
  await syncSellerCreditBatchesD1(env, sellerId, nowMs);
  const nowIso = new Date(nowMs).toISOString();
  const target = Math.max(0, Math.round(Number(requestedCents || 0)));
  if (target <= 0) {
    const sellerRow = await env.DB.prepare('SELECT credits_cents FROM sellers WHERE id = ?')
      .bind(sellerId)
      .first();
    return { chargedCents: 0, remainingCreditsCents: Number(sellerRow?.credits_cents || 0) };
  }

  let remainingToDeduct = target;
  let chargedCents = 0;

  for (let pass = 0; pass < 5 && remainingToDeduct > 0; pass++) {
    const { results: batches } = await env.DB.prepare(
      'SELECT id, remaining_cents FROM credit_batches WHERE seller_id = ? AND remaining_cents > 0 AND expires_at > ? ORDER BY expires_at ASC, created_at ASC'
    )
      .bind(sellerId, nowIso)
      .all();

    if (!batches || batches.length === 0) break;

    let madeProgress = false;
    for (const batch of batches) {
      if (remainingToDeduct <= 0) break;
      let avail = Number(batch.remaining_cents || 0);
      if (avail <= 0) continue;

      let take = Math.min(avail, remainingToDeduct);
      let upd = await env.DB.prepare(
        'UPDATE credit_batches SET remaining_cents = remaining_cents - ? WHERE id = ? AND remaining_cents >= ? AND expires_at > ?'
      )
        .bind(take, batch.id, take, nowIso)
        .run();

      if (Number(upd?.meta?.changes || 0) === 0) {
        // Re-read current batch balance if a concurrent deduction reduced it
        const refreshed = await env.DB.prepare(
          'SELECT remaining_cents FROM credit_batches WHERE id = ? AND remaining_cents > 0 AND expires_at > ?'
        )
          .bind(batch.id, nowIso)
          .first();
        avail = Number(refreshed?.remaining_cents || 0);
        if (avail > 0) {
          take = Math.min(avail, remainingToDeduct);
          upd = await env.DB.prepare(
            'UPDATE credit_batches SET remaining_cents = remaining_cents - ? WHERE id = ? AND remaining_cents >= ? AND expires_at > ?'
          )
            .bind(take, batch.id, take, nowIso)
            .run();
        }
      }

      if (Number(upd?.meta?.changes || 0) === 1) {
        remainingToDeduct -= take;
        chargedCents += take;
        madeProgress = true;
      }
    }

    if (!madeProgress) break;
  }

  if (chargedCents > 0) {
    await env.DB.prepare(
      `INSERT INTO credit_ledger (id, seller_id, type, amount_cents, meta_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
      .bind(
        `cleg_${crypto.randomUUID().slice(0, 12)}`,
        sellerId,
        type,
        -chargedCents,
        JSON.stringify(meta || {}),
        nowIso
      )
      .run();
  }

  const remainingCreditsCents = await syncSellerCreditBatchesD1(env, sellerId, nowMs);
  return { chargedCents, remainingCreditsCents };
}

function formatBillingInvoiceRow(row, sandbox = false) {
  return {
    id: row.id,
    sellerId: row.seller_id,
    kind: row.kind,
    amountCents: Number(row.amount_cents || 0),
    status: row.status,
    invoiceUrl:
      row.invoice_url ||
      `/vendor?tab=payouts&billing_invoice=${encodeURIComponent(row.id)}${sandbox ? '&sandbox=1' : ''}`,
    createdAt: row.created_at,
    paidAt: row.paid_at || null,
  };
}

async function handleVendorBilling(request, env, cors) {
  const { auth, error } = await requireSeller(request, env, cors);
  if (error) return error;

  const sellerId = auth.seller.id;
  await syncSellerCreditBatchesD1(env, sellerId);
  const freshSeller = await env.DB.prepare(`SELECT ${SELLER_SELECT_COLS} FROM sellers WHERE id = ?`)
    .bind(sellerId)
    .first();
  const seller = freshSeller || auth.seller;
  const storageUsedBytes = await getSellerStorageUsageBytesD1(env, sellerId);
  const nowIso = new Date().toISOString();
  const nextExpiryRow = await env.DB.prepare(
    'SELECT MIN(expires_at) AS next_expiry FROM credit_batches WHERE seller_id = ? AND remaining_cents > 0 AND expires_at > ?'
  )
    .bind(sellerId, nowIso)
    .first()
    .catch(() => null);
  const nextCreditExpiryAt = nextExpiryRow?.next_expiry || null;

  const { results: ledgerRows } = await env.DB.prepare(
    'SELECT id, seller_id, type, amount_cents, meta_json, created_at FROM credit_ledger WHERE seller_id = ? ORDER BY created_at DESC LIMIT 50'
  )
    .bind(sellerId)
    .all();

  const { results: invoiceRows } = await env.DB.prepare(
    'SELECT id, seller_id, kind, amount_cents, status, invoice_url, created_at, paid_at FROM billing_invoices WHERE seller_id = ? ORDER BY created_at DESC LIMIT 20'
  )
    .bind(sellerId)
    .all();

  const ledger = (ledgerRows || []).map((row) => ({
    id: row.id,
    sellerId: row.seller_id,
    type: row.type,
    amountCents: Number(row.amount_cents || 0),
    meta: safeParseJsonObject(row.meta_json, {}) || {},
    createdAt: row.created_at,
  }));

  const sandbox = isDevSandboxEnabled(env);
  const invoices = (invoiceRows || []).map((inv) => formatBillingInvoiceRow(inv, sandbox && inv.status === 'pending'));

  return jsonResponse(
    {
      seller: {
        ...formatSeller(seller, storageUsedBytes),
        nextCreditExpiryAt,
      },
      plan: seller.plan === 'pro' ? 'pro' : 'free',
      planExpiresAt: seller.plan_expires_at || null,
      graceUntil: seller.grace_until || null,
      creditsCents: Number(seller.credits_cents || 0),
      creditsUSD: centsToUsd(seller.credits_cents || 0),
      nextCreditExpiryAt,
      extraStorageGb: Number(seller.extra_storage_gb || 0),
      storageUsedBytes,
      storageQuotaBytes: getSellerStorageQuotaBytes(seller),
      proMonthlyCents: PRO_MONTHLY_CENTS,
      proYearlyCents: PRO_YEARLY_CENTS,
      extraStoragePackCents: EXTRA_STORAGE_PACK_CENTS,
      ledger,
      invoices,
    },
    200,
    cors
  );
}

async function createBillingHostedInvoiceUrl(request, env, { id, amountCents, description }) {
  if (isDevSandboxEnabled(env)) {
    return {
      ok: true,
      invoiceUrl: `/vendor?tab=payouts&billing_invoice=${encodeURIComponent(id)}&sandbox=1`,
      sandbox: true,
    };
  }
  if (!hasNowPaymentsCheckoutConfig(env)) {
    return {
      ok: false,
      status: 503,
      error: 'Billing crypto checkout is not configured on this server.',
    };
  }

  const siteBase = getSiteBase(request, env);
  const ipnCallbackUrl = `${new URL(request.url).origin}/api/nowpayments-ipn`;
  const invoiceRes = await fetch('https://api.nowpayments.io/v1/invoice', {
    method: 'POST',
    headers: {
      'x-api-key': env.NOWPAYMENTS_API_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      price_amount: centsToUsd(amountCents),
      price_currency: 'usd',
      order_id: id,
      order_description: description,
      ipn_callback_url: ipnCallbackUrl,
      success_url: `${siteBase}/vendor?tab=payouts&billing_invoice=${encodeURIComponent(id)}`,
      cancel_url: `${siteBase}/vendor?tab=payouts&billing_canceled=1`,
    }),
    signal: AbortSignal.timeout(EXTERNAL_FETCH_TIMEOUT_MS),
  });

  if (!invoiceRes.ok) {
    const errText = await invoiceRes.text().catch(() => '');
    return {
      ok: false,
      status: invoiceRes.status,
      error: `NOWPayments billing invoice error: ${errText || invoiceRes.statusText}`,
    };
  }
  const data = await invoiceRes.json().catch(() => ({}));
  return {
    ok: true,
    invoiceUrl: data.invoice_url || `${siteBase}/vendor?tab=payouts&billing_invoice=${encodeURIComponent(id)}`,
    sandbox: false,
  };
}

async function settleBillingInvoiceD1(env, invoice, nowMs = Date.now()) {
  if (!invoice || invoice.status === 'paid') {
    return { settled: false, alreadyPaid: true };
  }
  const sellerId = invoice.seller_id;
  const paidAtIso = new Date(nowMs).toISOString();
  const upd = await env.DB.prepare(
    "UPDATE billing_invoices SET status = 'paid', paid_at = ? WHERE id = ? AND status != 'paid'"
  )
    .bind(paidAtIso, invoice.id)
    .run();

  if (!upd.meta || upd.meta.changes !== 1) {
    return { settled: false, alreadyPaid: true };
  }

  if (invoice.kind === 'pro_monthly' || invoice.kind === 'pro_yearly') {
    const currentSeller = await env.DB.prepare(`SELECT ${SELLER_SELECT_COLS} FROM sellers WHERE id = ?`)
      .bind(sellerId)
      .first();
    const durationMs = invoice.kind === 'pro_yearly' ? 365 * 24 * 3600_000 : 30 * 24 * 3600_000;
    const currentExpMs = currentSeller?.plan_expires_at ? Date.parse(currentSeller.plan_expires_at) : 0;
    const baseMs = Number.isFinite(currentExpMs) && currentExpMs > nowMs ? currentExpMs : nowMs;
    const nextExpMs = baseMs + durationMs;
    const nextExpIso = new Date(nextExpMs).toISOString();
    const nextGraceIso = new Date(nextExpMs + PRO_GRACE_MS).toISOString();

    await env.DB.prepare(
      "UPDATE sellers SET plan = 'pro', plan_expires_at = ?, grace_until = ? WHERE id = ?"
    )
      .bind(nextExpIso, nextGraceIso, sellerId)
      .run();
  } else if (invoice.kind === 'credits_topup') {
    await grantCreditsBatchD1(
      env,
      sellerId,
      Number(invoice.amount_cents),
      'topup_invoice',
      { invoiceId: invoice.id },
      nowMs
    );
  }
  return { settled: true, alreadyPaid: false, paidAtIso };
}

async function handleCreateProInvoice(request, env, cors) {
  const { auth, error } = await requireSeller(request, env, cors);
  if (error) return error;

  const body = await request.json().catch(() => ({}));
  const intervalRaw = body.interval;
  if (intervalRaw !== 'monthly' && intervalRaw !== 'yearly') {
    return jsonResponse({ error: 'interval must be "monthly" or "yearly"' }, 400, cors);
  }

  const kind = intervalRaw === 'yearly' ? 'pro_yearly' : 'pro_monthly';
  const amountCents = intervalRaw === 'yearly' ? PRO_YEARLY_CENTS : PRO_MONTHLY_CENTS;
  const id = `INV-PRO-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;
  const accessToken = crypto.randomUUID();
  const nowIso = new Date().toISOString();

  const hosted = await createBillingHostedInvoiceUrl(request, env, {
    id,
    amountCents,
    description: intervalRaw === 'yearly' ? 'ZenxusBay Pro Annual Plan ($180/yr)' : 'ZenxusBay Pro Monthly Plan ($19/mo)',
  });
  if (!hosted.ok) {
    return jsonResponse({ error: hosted.error }, hosted.status || 503, cors);
  }

  await env.DB.prepare(
    `INSERT INTO billing_invoices (id, seller_id, kind, amount_cents, status, invoice_url, access_token, created_at, paid_at)
     VALUES (?, ?, ?, ?, 'pending', ?, ?, ?, NULL)`
  )
    .bind(id, auth.seller.id, kind, amountCents, hosted.invoiceUrl, accessToken, nowIso)
    .run();

  return jsonResponse(
    {
      success: true,
      invoice: {
        id,
        sellerId: auth.seller.id,
        kind,
        amountCents,
        status: 'pending',
        invoiceUrl: hosted.invoiceUrl,
        createdAt: nowIso,
        paidAt: null,
      },
      ...(hosted.sandbox ? { accessToken } : {}),
    },
    200,
    cors
  );
}

async function handleCreateCreditsInvoice(request, env, cors) {
  const { auth, error } = await requireSeller(request, env, cors);
  if (error) return error;

  const body = await request.json().catch(() => ({}));
  const amountCents =
    body.amountUSD === undefined
      ? Math.round(Number(body.amountCents ?? 0))
      : usdToCents(Number(body.amountUSD ?? 0));

  if (!CREDITS_TOPUP_PACKAGES_CENTS.has(amountCents)) {
    return jsonResponse({ error: 'Top-up package must be $5, $10, or $25 USD' }, 400, cors);
  }

  const id = `INV-CRED-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;
  const accessToken = crypto.randomUUID();
  const nowIso = new Date().toISOString();

  const hosted = await createBillingHostedInvoiceUrl(request, env, {
    id,
    amountCents,
    description: `ZenxusBay Prepaid Credits Top-up ($${centsToUsd(amountCents).toFixed(2)})`,
  });
  if (!hosted.ok) {
    return jsonResponse({ error: hosted.error }, hosted.status || 503, cors);
  }

  await env.DB.prepare(
    `INSERT INTO billing_invoices (id, seller_id, kind, amount_cents, status, invoice_url, access_token, created_at, paid_at)
     VALUES (?, ?, 'credits_topup', ?, 'pending', ?, ?, ?, NULL)`
  )
    .bind(id, auth.seller.id, amountCents, hosted.invoiceUrl, accessToken, nowIso)
    .run();

  return jsonResponse(
    {
      success: true,
      invoice: {
        id,
        sellerId: auth.seller.id,
        kind: 'credits_topup',
        amountCents,
        status: 'pending',
        invoiceUrl: hosted.invoiceUrl,
        createdAt: nowIso,
        paidAt: null,
      },
      ...(hosted.sandbox ? { accessToken } : {}),
    },
    200,
    cors
  );
}

async function handleConfirmBillingInvoice(request, env, cors) {
  const { auth, error } = await requireSeller(request, env, cors);
  if (error) return error;

  if (!isDevSandboxEnabled(env) && auth.user.role !== 'admin') {
    return jsonResponse(
      { error: 'Sandbox invoice confirmation is disabled in production' },
      403,
      cors
    );
  }

  const body = await request.json().catch(() => ({}));
  const invoiceId = String(body.invoiceId || body.invoice_id || '').trim();
  if (!invoiceId) {
    return jsonResponse({ error: 'invoiceId is required' }, 400, cors);
  }

  const invoice = await env.DB.prepare(
    'SELECT id, seller_id, kind, amount_cents, status, invoice_url, created_at, paid_at FROM billing_invoices WHERE id = ? LIMIT 1'
  )
    .bind(invoiceId)
    .first();
  if (!invoice) {
    return jsonResponse({ error: 'Billing invoice not found' }, 404, cors);
  }
  if (invoice.seller_id !== auth.seller.id && auth.user.role !== 'admin') {
    return jsonResponse({ error: 'Forbidden' }, 403, cors);
  }

  const sellerId = invoice.seller_id;
  if (invoice.status === 'paid') {
    const freshSeller = await env.DB.prepare(`SELECT ${SELLER_SELECT_COLS} FROM sellers WHERE id = ?`)
      .bind(sellerId)
      .first();
    const owned = await env.DB.prepare('SELECT * FROM stores WHERE owner_id = ? LIMIT 1')
      .bind(sellerId)
      .first();
    const storageUsedBytes = await getSellerStorageUsageBytesD1(env, sellerId);
    return jsonResponse(
      {
        success: true,
        alreadyPaid: true,
        invoice: formatBillingInvoiceRow(invoice, false),
        seller: freshSeller ? formatSeller(freshSeller, storageUsedBytes) : null,
        store: owned ? formatStoreRow(owned, env) : null,
      },
      200,
      cors
    );
  }

  const nowMs = Date.now();
  const res = await settleBillingInvoiceD1(env, invoice, nowMs);

  const freshSeller = await env.DB.prepare(`SELECT ${SELLER_SELECT_COLS} FROM sellers WHERE id = ?`)
    .bind(sellerId)
    .first();
  const owned = await env.DB.prepare('SELECT * FROM stores WHERE owner_id = ? LIMIT 1')
    .bind(sellerId)
    .first();
  const storageUsedBytes = await getSellerStorageUsageBytesD1(env, sellerId);
  const freshInv = await env.DB.prepare(
    'SELECT id, seller_id, kind, amount_cents, status, invoice_url, created_at, paid_at FROM billing_invoices WHERE id = ?'
  )
    .bind(invoice.id)
    .first();

  return jsonResponse(
    {
      success: true,
      alreadyPaid: Boolean(res.alreadyPaid),
      invoice: formatBillingInvoiceRow(freshInv || { ...invoice, status: 'paid', paid_at: res.paidAtIso || new Date(nowMs).toISOString() }, false),
      seller: freshSeller ? formatSeller(freshSeller, storageUsedBytes) : null,
      store: owned ? formatStoreRow(owned, env) : null,
    },
    200,
    cors
  );
}

async function handleTransferEarningsToCredits(request, env, cors) {
  const { auth, error } = await requireSeller(request, env, cors);
  if (error) return error;

  const body = await request.json().catch(() => ({}));
  const amountCents =
    body.amountUSD === undefined
      ? Math.round(Number(body.amountCents ?? 0))
      : usdToCents(Number(body.amountUSD ?? 0));

  if (!Number.isFinite(amountCents) || amountCents < 100) {
    return jsonResponse(
      { error: 'Minimum transfer from earnings to credits is $1.00 USD' },
      400,
      cors
    );
  }

  const upd = await env.DB.prepare(
    'UPDATE sellers SET balance_cents = balance_cents - ? WHERE id = ? AND balance_cents >= ?'
  )
    .bind(amountCents, auth.seller.id, amountCents)
    .run();

  if (!upd.meta || upd.meta.changes !== 1) {
    return jsonResponse({ error: 'Insufficient withdrawable earnings balance' }, 400, cors);
  }

  await grantCreditsBatchD1(env, auth.seller.id, amountCents, 'transfer_from_earnings', {
    transferredFromBalanceCents: amountCents,
  });

  const freshSeller = await env.DB.prepare(`SELECT ${SELLER_SELECT_COLS} FROM sellers WHERE id = ?`)
    .bind(auth.seller.id)
    .first();
  const storageUsedBytes = await getSellerStorageUsageBytesD1(env, auth.seller.id);

  return jsonResponse(
    {
      success: true,
      seller: freshSeller ? formatSeller(freshSeller, storageUsedBytes) : null,
      transferredCents: amountCents,
    },
    200,
    cors
  );
}

async function handleBuyStoragePack(request, env, cors) {
  const { auth, error } = await requireSeller(request, env, cors);
  if (error) return error;

  const sellerId = auth.seller.id;
  const creditsCents = await syncSellerCreditBatchesD1(env, sellerId);
  const body = await request.json().catch(() => ({}));
  const packs = Math.floor(Number(body.packs ?? 1));
  if (!Number.isFinite(packs) || packs < 1 || packs > 100) {
    return jsonResponse(
      { error: 'Specify between 1 and 100 storage packs (1 GB each)' },
      400,
      cors
    );
  }

  const costCents = packs * EXTRA_STORAGE_PACK_CENTS;
  if (creditsCents < costCents) {
    return jsonResponse(
      {
        error: `Insufficient credits ($${centsToUsd(costCents).toFixed(2)} required for +${packs} GB). Top up credits first.`,
        requiredCents: costCents,
        creditsCents,
      },
      402,
      cors
    );
  }

  await consumeCreditsFifoD1(env, sellerId, costCents, 'storage_overage', {
    packs,
    addedGb: packs,
  });

  await env.DB.prepare(
    'UPDATE sellers SET extra_storage_gb = COALESCE(extra_storage_gb, 0) + ? WHERE id = ?'
  )
    .bind(packs, sellerId)
    .run();

  const freshSeller = await env.DB.prepare(`SELECT ${SELLER_SELECT_COLS} FROM sellers WHERE id = ?`)
    .bind(sellerId)
    .first();
  const storageUsedBytes = await getSellerStorageUsageBytesD1(env, sellerId);

  return jsonResponse(
    {
      success: true,
      addedGb: packs,
      costCents,
      seller: freshSeller ? formatSeller(freshSeller, storageUsedBytes) : null,
    },
    200,
    cors
  );
}

async function handleStoreGatewayWebhook(gatewayRaw, storeSlugRaw, request, env, cors) {
  const gateway = String(gatewayRaw || '').trim().toLowerCase();
  const slug = String(storeSlugRaw || '').trim().toLowerCase();

  if (gateway === 'walletconnect') {
    return jsonResponse(
      {
        error:
          'WalletConnect direct webhooks are disabled until on-chain tx_hash verification is implemented.',
      },
      400,
      cors
    );
  }
  if (gateway !== 'nowpayments' && gateway !== 'cryptomus') {
    return jsonResponse({ error: 'Unsupported payment gateway' }, 400, cors);
  }

  const storeRow = await env.DB.prepare('SELECT * FROM stores WHERE LOWER(slug) = ? LIMIT 1')
    .bind(slug)
    .first();
  if (!storeRow) {
    return jsonResponse({ error: 'Storefront not found' }, 404, cors);
  }
  if (storeRow.gateway !== gateway) {
    return jsonResponse(
      { error: `Store is configured for ${storeRow.gateway}, not ${gateway}` },
      400,
      cors
    );
  }
  if (!storeRow.gateway_api_key_enc) {
    return jsonResponse(
      { error: 'Custom gateway API key is not configured for this store' },
      403,
      cors
    );
  }
  if (!String(env.GATEWAY_ENCRYPTION_KEY || '').trim()) {
    return jsonResponse(
      { error: 'GATEWAY_ENCRYPTION_KEY is not configured on the server' },
      503,
      cors
    );
  }

  let apiKeyRaw;
  try {
    apiKeyRaw = await decryptGatewayApiKey(storeRow.gateway_api_key_enc, env.GATEWAY_ENCRYPTION_KEY);
  } catch {
    return jsonResponse({ error: 'Failed to decrypt store gateway credentials' }, 500, cors);
  }

  const rawBody = await request.text();
  let parsedBody = {};
  if (rawBody.trim()) {
    try {
      parsedBody = JSON.parse(rawBody);
    } catch {
      return jsonResponse({ error: 'Invalid JSON webhook body' }, 400, cors);
    }
  }

  const sigOk = await verifyStoreGatewayWebhookSignature(
    gateway,
    apiKeyRaw,
    rawBody,
    request.headers,
    parsedBody
  );
  if (!sigOk) {
    return jsonResponse({ error: 'Invalid webhook signature' }, 401, cors);
  }

  const orderId = String(parsedBody.order_id || parsedBody.orderId || '').trim();
  if (!orderId) {
    return jsonResponse({ error: 'order_id is required in webhook payload' }, 400, cors);
  }

  const tx = await env.DB.prepare('SELECT * FROM transactions WHERE order_id = ? OR id = ? LIMIT 1')
    .bind(orderId, orderId)
    .first();
  if (!tx) {
    return jsonResponse({ error: 'Order not found' }, 404, cors);
  }

  const belongsToStore =
    (tx.store_id && tx.store_id === storeRow.id) || tx.seller_id === storeRow.owner_id;
  if (!belongsToStore) {
    return jsonResponse({ error: 'Forbidden: order does not belong to this store' }, 403, cors);
  }

  const rawStatus = String(parsedBody.payment_status || parsedBody.status || 'finished')
    .trim()
    .toLowerCase();
  const mappedStatus =
    rawStatus === 'paid' || rawStatus === 'paid_over' || rawStatus === 'finished' || rawStatus === 'confirmed'
      ? 'finished'
      : rawStatus === 'confirming'
      ? 'confirming'
      : rawStatus === 'sending'
      ? 'sending'
      : rawStatus === 'partially_paid'
      ? 'partially_paid'
      : rawStatus === 'expired'
      ? 'expired'
      : rawStatus === 'failed' || rawStatus === 'cancel'
      ? 'failed'
      : 'confirming';

  if (mappedStatus === 'finished' && tx.status !== 'finished') {
    const amountCheck = validateGatewayWebhookAmount(gateway, parsedBody, tx.total_cents);
    if (!amountCheck.ok) {
      return jsonResponse({ error: amountCheck.error }, 400, cors);
    }
  }

  const result = await settleOrderTransactionD1(
    env,
    tx,
    mappedStatus,
    parsedBody.pay_currency || null
  );
  return jsonResponse({ success: true, orderId: tx.order_id, status: result.status }, 200, cors);
}

function buildWorkerOpenAiAiPayload(requestedModel, aiReq) {
  const rawMsgs = Array.isArray(aiReq?.messages) ? aiReq.messages : [];
  const messages = [];
  if (typeof aiReq?.systemPrompt === 'string' && aiReq.systemPrompt.trim()) {
    messages.push({ role: 'system', content: aiReq.systemPrompt.trim() });
  }
  for (const m of rawMsgs) {
    const role = m?.role === 'assistant' ? 'assistant' : m?.role === 'system' ? 'system' : 'user';
    messages.push({ role, content: String(m?.content || '') });
  }
  const payload = {
    model: requestedModel,
    messages,
    temperature: typeof aiReq?.temperature === 'number' ? aiReq.temperature : 0.25,
    max_tokens: typeof aiReq?.maxTokens === 'number' ? aiReq.maxTokens : 4096,
  };
  if (aiReq?.jsonSchema) {
    payload.response_format = { type: 'json_object' };
  }
  return payload;
}

async function handleBuilderAiComplete(request, env, cors) {
  const auth = await requireAuth(request, env);
  if (!auth) {
    return jsonResponse({ error: 'Authentication token required.' }, 401, cors);
  }

  const body = await request.json().catch(() => ({}));
  if (typeof body?.slug === 'string' && body.slug.trim()) {
    const slug = body.slug.trim().toLowerCase();
    const storeRow = await env.DB.prepare('SELECT id, owner_id FROM stores WHERE LOWER(slug) = ? LIMIT 1')
      .bind(slug)
      .first();
    if (!storeRow) {
      return jsonResponse({ error: 'Storefront not found.' }, 404, cors);
    }
    if (storeRow.owner_id !== auth.user.id && auth.user.role !== 'admin') {
      return jsonResponse({ error: 'Forbidden: you do not own this storefront.' }, 403, cors);
    }
  }

  const apiKey = typeof body?.apiKey === 'string' ? body.apiKey.trim() : '';
  const explicitMode =
    body?.mode === 'byok' || (body?.mode !== 'platform_credits' && Boolean(apiKey))
      ? 'byok'
      : 'platform_credits';
  const aiReq = body?.request && typeof body.request === 'object' ? body.request : {};
  const expectJson = Boolean(aiReq?.jsonSchema);

  if (explicitMode === 'byok') {
    if (!apiKey) {
      return jsonResponse(
        { error: 'Your own API key is required when using BYOK mode.' },
        400,
        cors
      );
    }
    const provider = String(body?.provider || 'gemini');
    const requestedModel = String(body?.model || 'gemini-2.5-flash').trim();

    if (provider === 'openai' || provider === 'openrouter') {
      let endpoint = 'https://openrouter.ai/api/v1/chat/completions';
      if (provider === 'openai') {
        const safeBase = validateSafeAiBaseUrl(body?.baseUrl, 'https://api.openai.com/v1');
        if (!safeBase.ok) {
          return jsonResponse({ error: safeBase.error }, 400, cors);
        }
        endpoint = `${safeBase.url}/chat/completions`;
      }
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(buildWorkerOpenAiAiPayload(requestedModel, aiReq)),
        signal: AbortSignal.timeout(EXTERNAL_FETCH_TIMEOUT_MS),
      });
      const raw = await res.json().catch(() => ({}));
      if (!res.ok) {
        return jsonResponse(
          { error: raw?.error?.message || `AI upstream returned ${res.status}` },
          502,
          cors
        );
      }
      const text = String(raw?.choices?.[0]?.message?.content || '');
      let jsonVal;
      if (expectJson) {
        try {
          jsonVal = JSON.parse(text);
        } catch {
          // client handles fence extraction
        }
      }
      return jsonResponse(
        {
          text,
          json: jsonVal,
          toolCalls: [],
          provider,
          mode: 'byok',
          model: requestedModel,
          usedServerFallback: false,
        },
        200,
        cors
      );
    }

    if (provider === 'anthropic') {
      const jsonSchema = aiReq?.jsonSchema;
      const systemText = [
        typeof aiReq?.systemPrompt === 'string' ? aiReq.systemPrompt : '',
        jsonSchema
          ? `Respond strictly with valid JSON matching this schema:\n${JSON.stringify(jsonSchema.schema)}`
          : '',
      ]
        .filter(Boolean)
        .join('\n\n');
      const rawMsgs = Array.isArray(aiReq?.messages) ? aiReq.messages : [];
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: requestedModel,
          max_tokens: typeof aiReq?.maxTokens === 'number' ? aiReq.maxTokens : 4096,
          ...(systemText ? { system: systemText } : {}),
          messages: rawMsgs.map((m) => ({
            role: m?.role === 'assistant' ? 'assistant' : 'user',
            content: String(m?.content || ''),
          })),
        }),
        signal: AbortSignal.timeout(EXTERNAL_FETCH_TIMEOUT_MS),
      });
      const raw = await res.json().catch(() => ({}));
      if (!res.ok) {
        return jsonResponse(
          { error: raw?.error?.message || `Anthropic returned ${res.status}` },
          502,
          cors
        );
      }
      const text = Array.isArray(raw?.content)
        ? raw.content
            .filter((b) => b?.type === 'text')
            .map((b) => String(b.text || ''))
            .join('\n')
        : '';
      return jsonResponse(
        {
          text,
          toolCalls: [],
          provider: 'anthropic',
          mode: 'byok',
          model: requestedModel,
          usedServerFallback: false,
        },
        200,
        cors
      );
    }

    const geminiModel = requestedModel.startsWith('gemini-') ? requestedModel : 'gemini-2.5-flash';
    const rawMsgs = Array.isArray(aiReq?.messages) ? aiReq.messages : [];
    const contents = rawMsgs.map((m) => {
      const parts = [];
      const imgs = Array.isArray(m?.images) ? m.images : [];
      for (const img of imgs) {
        parts.push({
          inlineData: {
            mimeType: img.mimeType,
            data: img.dataBase64,
          },
        });
      }
      parts.push({ text: String(m?.content || '') });
      return {
        role: m?.role === 'assistant' ? 'model' : 'user',
        parts,
      };
    });
    const payload = {
      contents,
      generationConfig: {
        ...(typeof aiReq?.maxTokens === 'number' ? { maxOutputTokens: aiReq.maxTokens } : {}),
        ...(expectJson ? { responseMimeType: 'application/json' } : {}),
      },
    };
    if (typeof aiReq?.systemPrompt === 'string' && aiReq.systemPrompt) {
      payload.systemInstruction = { parts: [{ text: aiReq.systemPrompt }] };
    }
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(EXTERNAL_FETCH_TIMEOUT_MS),
      }
    );
    const raw = await res.json().catch(() => ({}));
    if (!res.ok) {
      return jsonResponse(
        { error: raw?.error?.message || `Gemini API returned ${res.status}` },
        502,
        cors
      );
    }
    const text = String(raw?.candidates?.[0]?.content?.parts?.[0]?.text || '');
    let jsonVal;
    if (expectJson) {
      try {
        jsonVal = JSON.parse(text);
      } catch {
        // client handles fence extraction
      }
    }
    return jsonResponse(
      {
        text,
        json: jsonVal,
        toolCalls: [],
        provider: 'gemini',
        mode: 'byok',
        model: geminiModel,
        usedServerFallback: false,
      },
      200,
      cors
    );
  }

  // Platform credits mode -> check credits first, then route exclusively to OpenRouter
  if (!auth.seller) {
    return jsonResponse(
      {
        error:
          'No prepaid credits available. Complete onboarding & top up credits, or provide your own BYOK API key.',
        code: 'INSUFFICIENT_CREDITS',
      },
      402,
      cors
    );
  }

  const currentCreditsCents = await syncSellerCreditBatchesD1(env, auth.seller.id);
  if (currentCreditsCents <= 0) {
    return jsonResponse(
      {
        error:
          'Insufficient prepaid credits. Top up credits in Vendor Studio or switch to your own BYOK key.',
        code: 'INSUFFICIENT_CREDITS',
        creditsCents: currentCreditsCents,
      },
      402,
      cors
    );
  }

  const openRouterKey = String(env.OPENROUTER_API_KEY || '').trim();
  if (!openRouterKey) {
    return jsonResponse(
      {
        error:
          'OPENROUTER_API_KEY is not configured on the server. Provide your own BYOK key in AI Settings to continue.',
      },
      503,
      cors
    );
  }

  const requestedModel = String(
    body?.model || env.OPENROUTER_AI_MODEL || 'google/gemini-2.5-flash'
  ).trim();
  const payload = {
    ...buildWorkerOpenAiAiPayload(requestedModel, aiReq),
    usage: { include: true },
  };

  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${openRouterKey}`,
      'HTTP-Referer': String(env.OPENROUTER_HTTP_REFERER || getSiteBase(request, env)),
      'X-Title': String(env.OPENROUTER_APP_TITLE || 'ZenxusBay Store Engine'),
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(EXTERNAL_FETCH_TIMEOUT_MS),
  });
  const raw = await res.json().catch(() => ({}));
  if (!res.ok) {
    return jsonResponse(
      { error: raw?.error?.message || `OpenRouter returned ${res.status}` },
      502,
      cors
    );
  }

  const text = String(raw?.choices?.[0]?.message?.content || '');
  let jsonVal;
  if (expectJson) {
    try {
      jsonVal = JSON.parse(text);
    } catch {
      // client handles fence extraction
    }
  }

  const markupMultiplier = parseAiMarkupMultiplier(env.AI_MARKUP_MULTIPLIER);
  const { costCents, costSource } = calculateAiCostCents({
    costUsd: raw?.usage?.cost,
    promptTokens: raw?.usage?.prompt_tokens,
    completionTokens: raw?.usage?.completion_tokens,
    markupMultiplier,
  });

  const billed = await consumeCreditsFifoD1(env, auth.seller.id, costCents, 'ai_usage', {
    provider: 'openrouter',
    model: requestedModel,
    promptTokens: raw?.usage?.prompt_tokens ?? null,
    completionTokens: raw?.usage?.completion_tokens ?? null,
    providerCostUsd: raw?.usage?.cost ?? null,
    costSource,
    markupMultiplier,
    actualCostCents: costCents,
  });

  return jsonResponse(
    {
      text,
      json: jsonVal,
      toolCalls: [],
      provider: 'openrouter',
      mode: 'platform_credits',
      model: requestedModel,
      chargedCents: billed.chargedCents,
      remainingCreditsCents: billed.remainingCreditsCents,
      costSource,
    },
    200,
    cors
  );
}



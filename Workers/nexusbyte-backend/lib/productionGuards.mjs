export function isDevSandboxEnabled(env) {
  return (
    String(env?.ALLOW_DEV_SANDBOX || '').trim().toLowerCase() === 'true' ||
    String(env?.ENVIRONMENT || '').trim().toLowerCase() === 'development'
  );
}

export function isDevOriginsEnabled(env) {
  return (
    String(env?.ALLOW_DEV_ORIGINS || '').trim().toLowerCase() === 'true' ||
    String(env?.ENVIRONMENT || '').trim().toLowerCase() === 'development'
  );
}

export function getAllowedOrigins(env) {
  const domain = String(env?.APP_DOMAIN || 'nexusbyte.de5.net').trim().toLowerCase();
  const raw = String(env?.ALLOWED_ORIGIN || `https://${domain}`);
  const list = raw
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  if (list.length === 0) list.push(`https://${domain}`);
  return list;
}

export function resolveCorsOrigin(originRaw, env) {
  const allowedList = getAllowedOrigins(env);
  const primaryAllowed = allowedList[0];
  const origin = String(originRaw || '').trim();
  const appDomain = String(env?.APP_DOMAIN || 'nexusbyte.de5.net').trim().toLowerCase();

  if (!origin) {
    return { allowOrigin: primaryAllowed, isAllowed: false };
  }
  if (allowedList.includes(origin)) {
    return { allowOrigin: origin, isAllowed: true };
  }

  try {
    const parsed = new URL(origin);
    const host = parsed.hostname.toLowerCase();
    const allowDev = isDevOriginsEnabled(env);
    const isProdOrigin =
      parsed.protocol === 'https:' && (host === appDomain || host.endsWith(`.${appDomain}`));
    const isDevOrigin =
      allowDev &&
      ((parsed.protocol === 'http:' && (host === 'localhost' || host === '127.0.0.1')) ||
        (parsed.protocol === 'https:' &&
          (host.endsWith('.pages.dev') || host.endsWith('.run.app') || host.endsWith('.workers.dev'))));
    if (isProdOrigin || isDevOrigin) {
      return { allowOrigin: origin, isAllowed: true };
    }
  } catch {
    // ignore malformed origin
  }

  return { allowOrigin: primaryAllowed, isAllowed: false };
}

export function getSecurityHeaders(isApi = true) {
  const headers = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  };
  if (isApi) {
    headers['X-Frame-Options'] = 'DENY';
  }
  return headers;
}

export function checkSlidingRateLimit(store, key, options = {}) {
  const now = options.now ?? Date.now();
  const windowMs = options.windowMs ?? 60_000;
  const maxRequests = options.maxRequests ?? 20;
  const maxEntries = options.maxEntries ?? 10_000;

  if (store.size > maxEntries) {
    for (const [k, list] of store.entries()) {
      const fresh = list.filter((ts) => now - ts < windowMs);
      if (fresh.length === 0) store.delete(k);
      else store.set(k, fresh);
      if (store.size <= maxEntries * 0.8) break;
    }
    while (store.size > maxEntries) {
      const firstKey = store.keys().next().value;
      if (firstKey === undefined) break;
      store.delete(firstKey);
    }
  }

  const history = (store.get(key) || []).filter((ts) => now - ts < windowMs);
  if (history.length >= maxRequests) {
    const oldest = history[0] || now;
    const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
    store.set(key, history);
    return { allowed: false, retryAfterSec };
  }
  history.push(now);
  store.set(key, history);
  return { allowed: true, retryAfterSec: 0 };
}

export function hasNowPaymentsCheckoutConfig(env) {
  return Boolean(String(env?.NOWPAYMENTS_API_KEY || '').trim());
}

export function hasNowPaymentsIpnConfig(env) {
  return Boolean(String(env?.NOWPAYMENTS_IPN_SECRET || '').trim());
}

export function hasNowPaymentsPayoutConfig(env) {
  return Boolean(
    String(env?.NOWPAYMENTS_API_KEY || '').trim() &&
      String(env?.NOWPAYMENTS_EMAIL || '').trim() &&
      String(env?.NOWPAYMENTS_PASSWORD || '').trim() &&
      String(env?.NOWPAYMENTS_TOTP_SECRET || '').trim(),
  );
}

export function hasB2StorageConfig(env) {
  return Boolean(
    String(env?.B2_KEY_ID || '').trim() &&
      String(env?.B2_APP_KEY || '').trim() &&
      String(env?.B2_BUCKET_NAME || '').trim() &&
      String(env?.B2_ENDPOINT || '').trim() &&
      String(env?.B2_REGION || '').trim(),
  );
}

export function maskBackendError(err, env, fallback = 'Internal service error') {
  const isDev = String(env?.ENVIRONMENT || '').trim().toLowerCase() === 'development';
  if (isDev && err && typeof err === 'object' && 'message' in err && err.message) {
    return String(err.message);
  }
  return fallback;
}

export async function verifyDomainDnsRecords(
  domainRaw,
  storeSlugRaw,
  appDomainRaw,
  fetchFn = fetch,
) {
  const domain = String(domainRaw || '').trim().toLowerCase().replace(/\.+$/, '');
  const storeSlug = String(storeSlugRaw || '').trim().toLowerCase();
  const appDomain = String(appDomainRaw || 'nexusbyte.de5.net').trim().toLowerCase();
  const cnameTarget = `shops.${appDomain}`;

  if (!domain) {
    return {
      verified: false,
      recordType: null,
      matchedTarget: null,
      cnameTarget,
      message: 'Enter a custom domain before verifying DNS.',
    };
  }

  const dohHeaders = { Accept: 'application/dns-json' };
  const queryDns = async (type) => {
    const url = `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=${type}`;
    const res = await fetchFn(url, {
      headers: dohHeaders,
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.Answer) ? data.Answer : [];
  };

  try {
    const [cnameAnswers, txtAnswers] = await Promise.all([queryDns('CNAME'), queryDns('TXT')]);

    for (const ans of cnameAnswers) {
      const target = String(ans?.data || '')
        .trim()
        .toLowerCase()
        .replace(/\.+$/, '');
      if (
        target === cnameTarget ||
        target === appDomain ||
        (storeSlug && target === `${storeSlug}.${appDomain}`)
      ) {
        return {
          verified: true,
          recordType: 'CNAME',
          matchedTarget: target,
          cnameTarget,
          message: `DNS verified via CNAME -> ${target}`,
        };
      }
    }

    const expectedTokens = storeSlug
      ? [`nexusbyte-verify=${storeSlug}`, `zenxusbay-verify=${storeSlug}`]
      : [];
    for (const ans of txtAnswers) {
      const txt = String(ans?.data || '')
        .replace(/^"+|"+$/g, '')
        .trim()
        .toLowerCase();
      if (expectedTokens.some((tok) => txt.includes(tok))) {
        return {
          verified: true,
          recordType: 'TXT',
          matchedTarget: txt,
          cnameTarget,
          message: 'DNS verified via domain TXT ownership token',
        };
      }
    }

    return {
      verified: false,
      recordType: 'CNAME',
      matchedTarget: null,
      cnameTarget,
      message: `Pending DNS propagation: point CNAME ${domain} -> ${cnameTarget} or add TXT nexusbyte-verify=${storeSlug || 'yourstore'}`,
    };
  } catch {
    return {
      verified: false,
      recordType: 'CNAME',
      matchedTarget: null,
      cnameTarget,
      message: 'DNS resolver lookup timed out. Please retry in a few minutes.',
    };
  }
}

export const PRO_MONTHLY_CENTS = 1900;
export const PRO_YEARLY_CENTS = 18000;
export const PRO_GRACE_MS = 48 * 3600_000;
export const CREDIT_EXPIRY_MS = 365 * 24 * 3600_000;
export const CREDITS_TOPUP_PACKAGES_CENTS = new Set([500, 1000, 2500]);

export const GB_BYTES = 1024 * 1024 * 1024;
export const FREE_STORAGE_QUOTA_BYTES = 1 * GB_BYTES;
export const PRO_STORAGE_QUOTA_BYTES = 30 * GB_BYTES;
export const EXTRA_STORAGE_PACK_BYTES = 1 * GB_BYTES;
export const EXTRA_STORAGE_PACK_CENTS = 100;
export const MAX_SINGLE_UPLOAD_BYTES = 500 * 1024 * 1024;

export function isSellerProActive(seller, nowMs = Date.now()) {
  if (!seller || seller.plan !== 'pro') return false;
  const planExpiresAt = seller.plan_expires_at ?? seller.planExpiresAt;
  const graceUntil = seller.grace_until ?? seller.graceUntil;
  const expMs = planExpiresAt ? Date.parse(planExpiresAt) : NaN;
  const graceMs = graceUntil ? Date.parse(graceUntil) : NaN;
  if (Number.isFinite(expMs) && expMs > nowMs) return true;
  if (Number.isFinite(graceMs) && graceMs > nowMs) return true;
  if (Number.isFinite(expMs) && expMs + PRO_GRACE_MS > nowMs) return true;
  return !planExpiresAt;
}

export function computeSellerPlanLifecycleTransition(seller, nowMs = Date.now()) {
  if (!seller || seller.plan !== 'pro') {
    return { changed: false, expiredFromGrace: false };
  }
  const planExpiresAt = seller.plan_expires_at ?? seller.planExpiresAt ?? null;
  const graceUntil = seller.grace_until ?? seller.graceUntil ?? null;
  if (!planExpiresAt) {
    return { changed: false, expiredFromGrace: false };
  }
  const expMs = Date.parse(planExpiresAt);
  if (!Number.isFinite(expMs) || expMs > nowMs) {
    return { changed: false, expiredFromGrace: false };
  }

  const resolvedGraceIso = graceUntil || new Date(expMs + PRO_GRACE_MS).toISOString();
  const graceMs = Date.parse(resolvedGraceIso);
  if (Number.isFinite(graceMs) && graceMs <= nowMs) {
    return {
      changed: true,
      expiredFromGrace: true,
      nextPlan: 'free',
      nextPlanExpiresAt: planExpiresAt,
      nextGraceUntil: null,
    };
  }

  if (!graceUntil) {
    return {
      changed: true,
      expiredFromGrace: false,
      nextPlan: 'pro',
      nextPlanExpiresAt: planExpiresAt,
      nextGraceUntil: resolvedGraceIso,
    };
  }

  return { changed: false, expiredFromGrace: false };
}

export function getSellerStorageQuotaBytes(seller, nowMs = Date.now()) {
  const base = isSellerProActive(seller, nowMs) ? PRO_STORAGE_QUOTA_BYTES : FREE_STORAGE_QUOTA_BYTES;
  const extraGb = Math.max(0, Number(seller?.extra_storage_gb ?? seller?.extraStorageGb ?? 0));
  return base + extraGb * EXTRA_STORAGE_PACK_BYTES;
}

export function checkStorageQuotaLimits(
  currentUsedBytes,
  incomingBytes,
  quotaBytes,
  maxUploadBytes = MAX_SINGLE_UPLOAD_BYTES
) {
  if (!Number.isFinite(incomingBytes) || incomingBytes <= 0) {
    return { ok: false, status: 400, error: 'File cannot be empty' };
  }
  if (incomingBytes > maxUploadBytes) {
    return { ok: false, status: 413, error: 'Uploaded file exceeds the 500 MB limit' };
  }
  if (currentUsedBytes + incomingBytes > quotaBytes) {
    return {
      ok: false,
      status: 413,
      code: 'STORAGE_QUOTA_EXCEEDED',
      error:
        'Storage quota exceeded. Upgrade to ZenxusBay Pro (30 GB) or purchase additional 1 GB storage packs from prepaid credits.',
      usedBytes: currentUsedBytes,
      incomingBytes,
      quotaBytes,
    };
  }
  return { ok: true, usedBytes: currentUsedBytes, quotaBytes };
}

export function parseAiMarkupMultiplier(raw) {
  const parsed = Number(raw);
  if (Number.isFinite(parsed) && parsed >= 1) return parsed;
  return 2.0;
}

export function calculateAiCostCents({
  costUsd,
  promptTokens = 0,
  completionTokens = 0,
  markupMultiplier = 2.0,
} = {}) {
  const markup = Number.isFinite(Number(markupMultiplier)) && Number(markupMultiplier) >= 1
    ? Number(markupMultiplier)
    : 2.0;
  if (typeof costUsd === 'number' && Number.isFinite(costUsd) && costUsd > 0) {
    return {
      costCents: Math.max(1, Math.round(costUsd * 100 * markup)),
      costSource: 'openrouter_usage',
    };
  }
  const estUsd = Math.max(0, Number(promptTokens || 0)) * 0.00000015 +
    Math.max(0, Number(completionTokens || 0)) * 0.0000006;
  return {
    costCents: Math.max(1, Math.round(estUsd * 100 * markup)),
    costSource: 'token_estimate_fallback',
  };
}

export function resolveSitemapOrigin(request, env) {
  const fwdProto = String(request?.headers?.get?.('x-forwarded-proto') || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const fwdHost = String(request?.headers?.get?.('x-forwarded-host') || '')
    .split(',')[0]
    .trim();
  if (fwdHost) {
    const proto = fwdProto === 'http' || fwdProto === 'https' ? fwdProto : 'https';
    return `${proto}://${fwdHost}`.replace(/\/+$/, '');
  }
  const hostHeader = String(request?.headers?.get?.('host') || '').split(',')[0].trim();
  if (hostHeader) {
    let urlProto = 'https';
    try {
      urlProto = new URL(request.url).protocol.replace(':', '') || 'https';
    } catch {
      // default https
    }
    const proto = fwdProto === 'http' || fwdProto === 'https' ? fwdProto : urlProto;
    return `${proto}://${hostHeader}`.replace(/\/+$/, '');
  }
  const appUrl = String(env?.APP_URL || '').trim().replace(/\/+$/, '');
  if (appUrl) return appUrl;
  try {
    return new URL(request.url).origin;
  } catch {
    const domain = String(env?.APP_DOMAIN || 'nexusbyte.de5.net').trim().toLowerCase();
    return `https://${domain}`;
  }
}

export function maskSecretValue(raw) {
  const str = String(raw || '').trim();
  if (!str) return '';
  if (str.length > 6) return `${str.slice(0, 3)}••••${str.slice(-3)}`;
  return '••••••';
}

function bytesToB64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function b64UrlToBytes(str) {
  const padded = String(str || '').replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(str || '').length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

async function importAesGcmKey(rawSecret, usages) {
  const secret = String(rawSecret || '').trim();
  if (!secret) throw new Error('GATEWAY_ENCRYPTION_KEY is required');
  const keyHash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  return await crypto.subtle.importKey('raw', keyHash, { name: 'AES-GCM' }, false, usages);
}

export async function encryptGatewayApiKey(plaintext, encryptionSecret) {
  const clean = String(plaintext || '').trim();
  if (!clean) return null;
  const key = await importAesGcmKey(encryptionSecret, ['encrypt']);
  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(clean)
  );
  return `v1.${bytesToB64Url(iv)}.${bytesToB64Url(new Uint8Array(encrypted))}`;
}

export async function decryptGatewayApiKey(ciphertext, encryptionSecret) {
  const raw = String(ciphertext || '').trim();
  if (!raw) return null;
  const parts = raw.split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') {
    throw new Error('Unsupported encrypted gateway key format');
  }
  const key = await importAesGcmKey(encryptionSecret, ['decrypt']);
  const iv = b64UrlToBytes(parts[1]);
  const data = b64UrlToBytes(parts[2]);
  const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data);
  return new TextDecoder().decode(decrypted);
}

function stableSortObject(val) {
  if (val === null || typeof val !== 'object') return val;
  if (Array.isArray(val)) return val.map((v) => stableSortObject(v));
  return Object.keys(val)
    .sort()
    .reduce((acc, k) => {
      acc[k] = stableSortObject(val[k]);
      return acc;
    }, {});
}

async function hmacHexWithAlgo(algo, secret, message) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: algo },
    false,
    ['sign']
  );
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message)));
  return [...sig].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function timingSafeHexEqual(a, b) {
  const ca = String(a || '').trim().toLowerCase();
  const cb = String(b || '').trim().toLowerCase();
  if (!ca || ca.length !== cb.length) return false;
  let diff = 0;
  for (let i = 0; i < ca.length; i++) diff |= ca.charCodeAt(i) ^ cb.charCodeAt(i);
  return diff === 0;
}

export async function verifyStoreGatewayWebhookSignature(
  gatewayRaw,
  apiKeyRaw,
  rawBody,
  headersGetter,
  parsedBody = null
) {
  if (!apiKeyRaw) return false;
  const gateway = String(gatewayRaw || '').trim().toLowerCase();
  const getH = (name) => {
    if (typeof headersGetter === 'function') return String(headersGetter(name) || '');
    if (headersGetter && typeof headersGetter.get === 'function') return String(headersGetter.get(name) || '');
    return String(headersGetter?.[name.toLowerCase()] ?? headersGetter?.[name] ?? '');
  };

  if (gateway === 'nowpayments') {
    const sig = getH('x-nowpayments-sig') || getH('x-webhook-signature');
    if (!sig) return false;
    const rawSha512 = await hmacHexWithAlgo('SHA-512', apiKeyRaw, rawBody);
    if (timingSafeHexEqual(sig, rawSha512)) return true;
    if (parsedBody && typeof parsedBody === 'object' && Object.keys(parsedBody).length > 0) {
      const sorted = JSON.stringify(stableSortObject(parsedBody));
      const sortedSha512 = await hmacHexWithAlgo('SHA-512', apiKeyRaw, sorted);
      if (timingSafeHexEqual(sig, sortedSha512)) return true;
    }
    const rawSha256 = await hmacHexWithAlgo('SHA-256', apiKeyRaw, rawBody);
    return timingSafeHexEqual(sig, rawSha256);
  }

  const sig =
    getH('x-webhook-signature') ||
    getH('x-cryptomus-sign') ||
    getH('sign') ||
    getH('x-nowpayments-sig');
  if (!sig) return false;
  const sha256 = await hmacHexWithAlgo('SHA-256', apiKeyRaw, rawBody);
  if (timingSafeHexEqual(sig, sha256)) return true;
  const sha512 = await hmacHexWithAlgo('SHA-512', apiKeyRaw, rawBody);
  return timingSafeHexEqual(sig, sha512);
}

export function resolvePaymentRouting(seller, storeRow, decryptedApiKey, nowMs = Date.now()) {
  const gateway =
    storeRow?.gateway === 'cryptomus' || storeRow?.gateway === 'walletconnect'
      ? storeRow.gateway
      : 'nowpayments';
  const hasKey = Boolean(decryptedApiKey && String(decryptedApiKey).trim().length > 0);
  const direct = Boolean(seller && isSellerProActive(seller, nowMs) && storeRow && hasKey);
  return {
    paymentMode: direct ? 'merchant_direct' : 'platform_escrow',
    platformFeePct: direct ? 0 : 5,
    gateway,
  };
}


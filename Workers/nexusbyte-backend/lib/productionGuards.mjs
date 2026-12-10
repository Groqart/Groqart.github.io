export function isDevSandboxEnabled(env) {
  return (
    String(env?.ALLOW_DEV_SANDBOX || '').trim().toLowerCase() === 'true' ||
    String(env?.ENVIRONMENT || '').trim().toLowerCase() === 'development'
  );
}

export function isWalletConnectEnabled(env) {
  return isDevSandboxEnabled(env);
}

const GUARD_EVM_ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;

export function isValidWorkerWallet(raw, env = null) {
  const w = String(raw || '').trim();
  if (!w) return false;
  if (w.toLowerCase() === '0xadmin') {
    return isDevSandboxEnabled(env);
  }
  return (
    GUARD_EVM_ADDRESS_RE.test(w) ||
    /^(EQ|UQ)[A-Za-z0-9_-]{46}$/.test(w) ||
    /^(bc1|[13])[a-zA-HJ-NP-Z0-9]{25,62}$/.test(w) ||
    /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(w)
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

export function hasCloudflareSaasConfig(env) {
  return Boolean(String(env?.CF_ZONE_ID || '').trim() && String(env?.CF_API_TOKEN || '').trim());
}

export async function ensureCloudflareCustomHostname(hostnameRaw, env, fetchImpl = fetch) {
  const hostname = String(hostnameRaw || '').trim().toLowerCase();
  if (!hostname) {
    return { ok: false, configured: false, hostnameId: null, sslStatus: 'none', status: 'none', error: 'Missing hostname' };
  }
  if (!hasCloudflareSaasConfig(env)) {
    if (isDevSandboxEnabled(env)) {
      return {
        ok: true,
        configured: false,
        hostnameId: null,
        sslStatus: 'active',
        status: 'active',
        message: 'Custom hostname simulated in sandbox mode.',
      };
    }
    return {
      ok: false,
      configured: false,
      hostnameId: null,
      sslStatus: 'pending',
      status: 'pending',
      error: 'Cloudflare for SaaS (CF_ZONE_ID / CF_API_TOKEN) is not configured.',
    };
  }

  const zoneId = String(env.CF_ZONE_ID).trim();
  const apiToken = String(env.CF_API_TOKEN).trim();
  const base = `https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(zoneId)}/custom_hostnames`;
  const headers = {
    Authorization: `Bearer ${apiToken}`,
    'Content-Type': 'application/json',
  };

  try {
    const lookupRes = await fetchImpl(`${base}?hostname=${encodeURIComponent(hostname)}`, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(10_000),
    });
    const lookupData = await lookupRes.json().catch(() => ({}));
    if (lookupRes.ok && lookupData?.success && Array.isArray(lookupData.result) && lookupData.result.length > 0) {
      const existing = lookupData.result[0];
      const sslStatus = existing?.ssl?.status === 'active' && existing?.status === 'active' ? 'active' : 'pending';
      return {
        ok: true,
        configured: true,
        hostnameId: existing.id || null,
        sslStatus,
        status: existing.status || 'pending',
        message:
          sslStatus === 'active'
            ? 'Custom hostname SSL certificate is active.'
            : `Custom hostname SSL provisioning (${existing?.ssl?.status || 'pending_validation'}).`,
      };
    }

    const createRes = await fetchImpl(base, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        hostname,
        ssl: {
          method: 'http',
          type: 'dv',
          settings: { min_tls_version: '1.2' },
        },
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const createData = await createRes.json().catch(() => ({}));
    if (!createRes.ok || !createData?.success || !createData?.result?.id) {
      const errMsg = createData?.errors?.[0]?.message || `Cloudflare Custom Hostname API returned ${createRes.status}`;
      return {
        ok: false,
        configured: true,
        hostnameId: null,
        sslStatus: 'pending',
        status: 'pending',
        error: errMsg,
      };
    }

    const created = createData.result;
    const sslStatus = created?.ssl?.status === 'active' && created?.status === 'active' ? 'active' : 'pending';
    return {
      ok: true,
      configured: true,
      hostnameId: created.id,
      sslStatus,
      status: created.status || 'pending',
      message:
        sslStatus === 'active'
          ? 'Custom hostname provisioned and active.'
          : 'Custom hostname created; SSL certificate provisioning is pending.',
    };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      hostnameId: null,
      sslStatus: 'pending',
      status: 'pending',
      error: err instanceof Error ? err.message : 'Cloudflare Custom Hostname request failed',
    };
  }
}

export async function deleteCloudflareCustomHostname(hostnameIdRaw, env, fetchImpl = fetch) {
  const hostnameId = String(hostnameIdRaw || '').trim();
  if (!hostnameId || !hasCloudflareSaasConfig(env)) {
    return { ok: true, skipped: true };
  }
  const zoneId = String(env.CF_ZONE_ID).trim();
  const apiToken = String(env.CF_API_TOKEN).trim();
  try {
    const res = await fetchImpl(
      `https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(zoneId)}/custom_hostnames/${encodeURIComponent(hostnameId)}`,
      {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${apiToken}`,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(10_000),
      },
    );
    return { ok: res.ok || res.status === 404 };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Delete failed' };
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

export function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(String(str || ''));
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

const MD5_K = [
  0xd76aa478, 0xe8c7b756, 0x242070db, 0xc1bdceee, 0xf57c0faf, 0x4787c62a, 0xa8304613, 0xfd469501,
  0x698098d8, 0x8b44f7af, 0xffff5bb1, 0x895cd7be, 0x6b901122, 0xfd987193, 0xa679438e, 0x49b40821,
  0xf61e2562, 0xc040b340, 0x265e5a51, 0xe9b6c7aa, 0xd62f105d, 0x02441453, 0xd8a1e681, 0xe7d3fbc8,
  0x21e1cde6, 0xc33707d6, 0xf4d50d87, 0x455a14ed, 0xa9e3e905, 0xfcefa3f8, 0x676f02d9, 0x8d2a4c8a,
  0xfffa3942, 0x8771f681, 0x6d9d6122, 0xfde5380c, 0xa4beea44, 0x4bdecfa9, 0xf6bb4b60, 0xbebfbc70,
  0x289b7ec6, 0xeaa127fa, 0xd4ef3085, 0x04881d05, 0xd9d4d039, 0xe6db99e5, 0x1fa27cf8, 0xc4ac5665,
  0xf4292244, 0x432aff97, 0xab9423a7, 0xfc93a039, 0x655b59c3, 0x8f0ccc92, 0xffeff47d, 0x85845dd1,
  0x6fa87e4f, 0xfe2ce6e0, 0xa3014314, 0x4e0811a1, 0xf7537e82, 0xbd3af235, 0x2ad7d2bb, 0xeb86d391,
];

const MD5_S = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
];

export function md5Hex(input) {
  const utf8 = new TextEncoder().encode(String(input || ''));
  const origLen = utf8.length;
  const padLen = ((origLen + 8) >> 6 << 4) + 16;
  const words = new Uint32Array(padLen);
  for (let i = 0; i < origLen; i++) {
    words[i >> 2] |= utf8[i] << ((i % 4) * 8);
  }
  words[origLen >> 2] |= 0x80 << ((origLen % 4) * 8);
  const bitLen = origLen * 8;
  words[padLen - 2] = bitLen >>> 0;
  words[padLen - 1] = Math.floor(bitLen / 0x100000000) >>> 0;

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;

  for (let i = 0; i < padLen; i += 16) {
    let A = a0;
    let B = b0;
    let C = c0;
    let D = d0;

    for (let j = 0; j < 64; j++) {
      let F;
      let g;
      if (j < 16) {
        F = (B & C) | (~B & D);
        g = j;
      } else if (j < 32) {
        F = (D & B) | (~D & C);
        g = (5 * j + 1) % 16;
      } else if (j < 48) {
        F = B ^ C ^ D;
        g = (3 * j + 5) % 16;
      } else {
        F = C ^ (B | ~D);
        g = (7 * j) % 16;
      }
      const dTemp = D;
      D = C;
      C = B;
      const sum = (A + F + MD5_K[j] + words[i + g]) >>> 0;
      const s = MD5_S[j];
      B = (B + ((sum << s) | (sum >>> (32 - s)))) >>> 0;
      A = dTemp;
    }

    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }

  return [a0, b0, c0, d0]
    .map((w) =>
      [w & 0xff, (w >>> 8) & 0xff, (w >>> 16) & 0xff, (w >>> 24) & 0xff]
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
    )
    .join('');
}

export function parseCryptomusCredentials(rawKey, fallbackMerchantId = '') {
  const clean = String(rawKey || '').trim();
  const fallbackId = String(fallbackMerchantId || '').trim();
  if (!clean) {
    return { merchantId: fallbackId, apiKey: '' };
  }
  if (clean.startsWith('{')) {
    try {
      const parsed = JSON.parse(clean);
      const merchantId = String(parsed.merchantId || parsed.merchant || parsed.shopId || fallbackId).trim();
      const apiKey = String(parsed.apiKey || parsed.paymentKey || parsed.key || '').trim();
      return { merchantId, apiKey };
    } catch {
      // fall through
    }
  }
  const colonIdx = clean.indexOf(':');
  if (colonIdx > 0 && colonIdx < clean.length - 1) {
    return {
      merchantId: clean.slice(0, colonIdx).trim(),
      apiKey: clean.slice(colonIdx + 1).trim(),
    };
  }
  return { merchantId: fallbackId, apiKey: clean };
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

  if (gateway === 'cryptomus') {
    const { apiKey } = parseCryptomusCredentials(apiKeyRaw);
    const effectiveKey = apiKey || String(apiKeyRaw).trim();
    const headerSig =
      getH('x-cryptomus-sign') ||
      getH('x-webhook-signature') ||
      getH('sign');
    const bodySign =
      parsedBody && typeof parsedBody === 'object' && typeof parsedBody.sign === 'string'
        ? parsedBody.sign
        : '';
    const sig = bodySign || headerSig;
    if (!sig) return false;

    if (parsedBody && typeof parsedBody === 'object') {
      const rest = { ...parsedBody };
      delete rest.sign;
      const bodyStr = JSON.stringify(rest);
      const md5Direct = md5Hex(utf8ToBase64(bodyStr) + effectiveKey);
      if (timingSafeHexEqual(sig, md5Direct)) return true;
      const phpEscaped = bodyStr.replace(/\//g, '\\/');
      if (phpEscaped !== bodyStr) {
        const md5Php = md5Hex(utf8ToBase64(phpEscaped) + effectiveKey);
        if (timingSafeHexEqual(sig, md5Php)) return true;
      }
    }

    if (rawBody) {
      const md5Raw = md5Hex(utf8ToBase64(rawBody) + effectiveKey);
      if (timingSafeHexEqual(sig, md5Raw)) return true;
    }

    const sha256 = await hmacHexWithAlgo('SHA-256', effectiveKey, rawBody);
    if (timingSafeHexEqual(sig, sha256)) return true;
    const sha512 = await hmacHexWithAlgo('SHA-512', effectiveKey, rawBody);
    return timingSafeHexEqual(sig, sha512);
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

const PRIVATE_OR_LOCAL_AI_IPV4_RE =
  /^(127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/;

function isPrivateOrLocalAiHostname(hostnameRaw) {
  const host = String(hostnameRaw || '')
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal' ||
    host === '0.0.0.0' ||
    host === '::' ||
    host === '::1' ||
    host.startsWith('fe80:') ||
    host.startsWith('fc') ||
    host.startsWith('fd') ||
    host.startsWith('::ffff:')
  ) {
    return true;
  }
  return PRIVATE_OR_LOCAL_AI_IPV4_RE.test(host);
}

export function validateSafeAiBaseUrl(rawUrl, fallback = 'https://api.openai.com/v1') {
  const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!trimmed) {
    return { ok: true, url: fallback };
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Invalid AI baseUrl format.' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'AI baseUrl must use HTTPS.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Credentials are not permitted in AI baseUrl.' };
  }
  if (isPrivateOrLocalAiHostname(parsed.hostname)) {
    return {
      ok: false,
      error: 'Private, loopback, or metadata hosts are blocked for AI baseUrl.',
    };
  }
  const normalizedPath = parsed.pathname.replace(/\/+$/, '');
  return {
    ok: true,
    url: `${parsed.origin}${normalizedPath}`,
  };
}

export function validateGatewayWebhookAmount(gatewayRaw, parsedBody, expectedTotalCents) {
  const gateway = String(gatewayRaw || '').trim().toLowerCase();
  const expectedUsd = Number((Math.max(0, Number(expectedTotalCents || 0)) / 100).toFixed(2));
  if (!Number.isFinite(expectedUsd) || expectedUsd <= 0) {
    return { ok: false, error: 'Invalid order total amount' };
  }
  const body = parsedBody && typeof parsedBody === 'object' ? parsedBody : {};

  if (gateway === 'nowpayments') {
    const paidPriceAmount = Number(body.price_amount);
    if (!Number.isFinite(paidPriceAmount) || paidPriceAmount <= 0) {
      return { ok: false, error: 'Missing price_amount in NOWPayments webhook' };
    }
    if (Math.abs(paidPriceAmount - expectedUsd) > 0.05) {
      return { ok: false, error: 'Price amount mismatch' };
    }
    const payAmount = Number(body.pay_amount || 0);
    const actuallyPaid = Number(body.actually_paid || 0);
    if (Number.isFinite(payAmount) && payAmount > 0 && (!Number.isFinite(actuallyPaid) || actuallyPaid < payAmount * 0.98)) {
      return { ok: false, error: 'Underpaid transaction' };
    }
    return { ok: true };
  }

  if (gateway === 'cryptomus') {
    const currency = String(body.currency || '').trim().toUpperCase();
    const hasAmount = body.amount !== undefined && body.amount !== null && String(body.amount).trim() !== '';
    const amountVal = hasAmount ? Number(body.amount) : NaN;
    const hasUsdPaid =
      body.payment_amount_usd !== undefined &&
      body.payment_amount_usd !== null &&
      String(body.payment_amount_usd).trim() !== '';
    const usdPaidVal = hasUsdPaid ? Number(body.payment_amount_usd) : NaN;

    let verifiedUsd = false;
    if (currency === 'USD') {
      if (!Number.isFinite(amountVal) || amountVal <= 0) {
        return { ok: false, error: 'Missing USD amount in Cryptomus webhook' };
      }
      if (Math.abs(amountVal - expectedUsd) > 0.05) {
        return { ok: false, error: 'Price amount mismatch' };
      }
      verifiedUsd = true;
    }

    if (hasUsdPaid) {
      if (!Number.isFinite(usdPaidVal) || usdPaidVal <= 0) {
        return { ok: false, error: 'Invalid payment_amount_usd in Cryptomus webhook' };
      }
      if (usdPaidVal < expectedUsd - 0.05 && usdPaidVal < expectedUsd * 0.98) {
        return { ok: false, error: 'Underpaid transaction' };
      }
      if (!verifiedUsd && Math.abs(usdPaidVal - expectedUsd) > 0.05) {
        return { ok: false, error: 'Price amount mismatch' };
      }
      verifiedUsd = true;
    }

    if (!verifiedUsd) {
      return { ok: false, error: 'Missing verifiable USD amount in Cryptomus webhook' };
    }

    const payerAmount = Number(body.payer_amount || 0);
    const paymentAmount = Number(body.payment_amount || 0);
    if (
      Number.isFinite(payerAmount) &&
      payerAmount > 0 &&
      Number.isFinite(paymentAmount) &&
      paymentAmount > 0 &&
      paymentAmount < payerAmount * 0.98
    ) {
      return { ok: false, error: 'Underpaid transaction' };
    }

    return { ok: true };
  }

  return { ok: false, error: 'Unsupported gateway for webhook amount validation' };
}

export function resolvePaymentRouting(seller, storeRow, decryptedApiKey, nowMs = Date.now(), env = null) {
  const rawGateway =
    storeRow?.gateway === 'cryptomus' || storeRow?.gateway === 'walletconnect'
      ? storeRow.gateway
      : 'nowpayments';
  const walletConnectDisabled = rawGateway === 'walletconnect' && env !== null && !isWalletConnectEnabled(env);
  const gateway = walletConnectDisabled ? 'nowpayments' : rawGateway;
  const hasKey = !walletConnectDisabled && Boolean(decryptedApiKey && String(decryptedApiKey).trim().length > 0);
  const supportsMerchantDirect = gateway === 'nowpayments' || gateway === 'cryptomus';
  const direct = Boolean(
    seller && isSellerProActive(seller, nowMs) && storeRow && hasKey && supportsMerchantDirect,
  );
  return {
    paymentMode: direct ? 'merchant_direct' : 'platform_escrow',
    platformFeePct: direct ? 0 : 5,
    gateway,
  };
}

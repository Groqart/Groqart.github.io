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

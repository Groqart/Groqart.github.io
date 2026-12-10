export interface BuilderCorsEnv {
  APP_DOMAIN?: string;
  ALLOWED_ORIGIN?: string;
  ALLOW_DEV_ORIGINS?: string;
  ENVIRONMENT?: string;
}

const PRIVATE_OR_LOCAL_IPV4_RE =
  /^(127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/;

function isPrivateOrLocalHostname(hostnameRaw: string): boolean {
  const host = hostnameRaw.trim().toLowerCase().replace(/^\[|\]$/g, '');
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
    host.startsWith('fd')
  ) {
    return true;
  }
  if (PRIVATE_OR_LOCAL_IPV4_RE.test(host)) {
    return true;
  }
  return false;
}

export function validateSafeAiBaseUrl(
  rawUrl: unknown,
  fallback = 'https://api.openai.com/v1',
): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!trimmed) {
    return { ok: true, url: fallback };
  }
  let parsed: URL;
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
  if (isPrivateOrLocalHostname(parsed.hostname)) {
    return { ok: false, error: 'Private, loopback, or metadata hosts are blocked for AI baseUrl.' };
  }
  const normalizedPath = parsed.pathname.replace(/\/+$/, '');
  return {
    ok: true,
    url: `${parsed.origin}${normalizedPath}`,
  };
}

export function isDevOriginsEnabled(env: Pick<BuilderCorsEnv, 'ALLOW_DEV_ORIGINS' | 'ENVIRONMENT'>): boolean {
  return (
    String(env.ALLOW_DEV_ORIGINS || '').trim().toLowerCase() === 'true' ||
    String(env.ENVIRONMENT || '').trim().toLowerCase() === 'development'
  );
}

export function resolveBuilderCorsOrigin(originRaw: string, env: BuilderCorsEnv): {
  allowOrigin: string;
  matchedRequestOrigin: boolean;
} {
  const appDomain = String(env.APP_DOMAIN || 'nexusbyte.de5.net').trim().toLowerCase();
  const rawAllowed = String(env.ALLOWED_ORIGIN || `https://${appDomain}`)
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  const primary = rawAllowed[0] || `https://${appDomain}`;
  const origin = originRaw.trim();
  if (!origin) {
    return { allowOrigin: primary, matchedRequestOrigin: false };
  }
  if (rawAllowed.includes(origin)) {
    return { allowOrigin: origin, matchedRequestOrigin: true };
  }

  try {
    const parsed = new URL(origin);
    const host = parsed.hostname.toLowerCase();
    const allowDev = isDevOriginsEnabled(env);
    const isProdDomain =
      parsed.protocol === 'https:' && (host === appDomain || host.endsWith(`.${appDomain}`));
    const isDevDomain =
      allowDev &&
      ((parsed.protocol === 'http:' && (host === 'localhost' || host === '127.0.0.1')) ||
        (parsed.protocol === 'https:' && (host.endsWith('.pages.dev') || host.endsWith('.workers.dev'))));

    if (isProdDomain || isDevDomain) {
      return { allowOrigin: origin, matchedRequestOrigin: true };
    }
  } catch {
    // ignore malformed Origin headers
  }

  return { allowOrigin: primary, matchedRequestOrigin: false };
}

export function getBuilderSecurityHeaders(isApi = true): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  };
  if (isApi) {
    headers['X-Frame-Options'] = 'DENY';
    headers['Cache-Control'] = 'no-store';
  }
  return headers;
}

export function checkBoundedRateLimit(
  store: Map<string, number[]>,
  key: string,
  options: { maxRequests?: number; windowMs?: number; maxEntries?: number; now?: number } = {},
): { allowed: boolean; retryAfterSec: number } {
  const now = options.now ?? Date.now();
  const windowMs = options.windowMs ?? 60_000;
  const maxRequests = options.maxRequests ?? 20;
  const maxEntries = options.maxEntries ?? 5000;

  if (store.size > maxEntries) {
    for (const [entryKey, timestamps] of store.entries()) {
      const fresh = timestamps.filter((ts) => now - ts < windowMs);
      if (fresh.length === 0) {
        store.delete(entryKey);
      } else {
        store.set(entryKey, fresh);
      }
      if (store.size <= maxEntries * 0.8) break;
    }
    while (store.size > maxEntries) {
      const oldestKey = store.keys().next().value;
      if (oldestKey === undefined) break;
      store.delete(oldestKey);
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

export function shouldUseLocalDraftOverServer(
  localUpdatedAtRaw: string | undefined | null,
  serverUpdatedAtRaw: string | undefined | null,
): boolean {
  if (!serverUpdatedAtRaw) return true;
  if (!localUpdatedAtRaw) return false;
  const localMs = Date.parse(localUpdatedAtRaw);
  const serverMs = Date.parse(serverUpdatedAtRaw);
  if (!Number.isFinite(localMs) || !Number.isFinite(serverMs)) return false;
  return localMs > serverMs;
}

export function maskWorkerError(err: unknown, env?: { ENVIRONMENT?: string }): string {
  const isDev = String(env?.ENVIRONMENT || '').trim().toLowerCase() === 'development';
  if (isDev && err instanceof Error && err.message) {
    return err.message;
  }
  return 'Internal builder service error.';
}

export function parseAiMarkupMultiplier(raw: unknown): number {
  const parsed = Number(raw);
  if (Number.isFinite(parsed) && parsed >= 1) return parsed;
  return 2.0;
}

export function calculateAiCostCents(params: {
  costUsd?: unknown;
  promptTokens?: unknown;
  completionTokens?: unknown;
  markupMultiplier?: unknown;
} = {}): { costCents: number; costSource: 'openrouter_usage' | 'token_estimate_fallback' } {
  const markup =
    Number.isFinite(Number(params.markupMultiplier)) && Number(params.markupMultiplier) >= 1
      ? Number(params.markupMultiplier)
      : 2.0;
  if (typeof params.costUsd === 'number' && Number.isFinite(params.costUsd) && params.costUsd > 0) {
    return {
      costCents: Math.max(1, Math.round(params.costUsd * 100 * markup)),
      costSource: 'openrouter_usage',
    };
  }
  const estUsd =
    Math.max(0, Number(params.promptTokens || 0)) * 0.00000015 +
    Math.max(0, Number(params.completionTokens || 0)) * 0.0000006;
  return {
    costCents: Math.max(1, Math.round(estUsd * 100 * markup)),
    costSource: 'token_estimate_fallback',
  };
}

export function resolveOpenRouterPlatformModel(requestedModelRaw: unknown, envModelRaw: unknown): string {
  const requested = typeof requestedModelRaw === 'string' ? requestedModelRaw.trim() : '';
  if (requested && requested.includes('/')) {
    return requested;
  }
  const envDefault = typeof envModelRaw === 'string' ? envModelRaw.trim() : '';
  return envDefault || 'google/gemini-2.5-flash';
}

const RUNTIME_ONLY_DOC_KEYS = [
  'customDomain',
  'plan',
  'planExpiresAt',
  'graceUntil',
  'gateway',
  'gatewayApiKey',
  'gatewaySecret',
  'apiKey',
  'secretKey',
  'walletAddress',
] as const;

export function stripRuntimeConfigFromDoc<T extends Record<string, unknown>>(doc: T): T {
  const clean = { ...doc } as Record<string, unknown>;
  for (const key of RUNTIME_ONLY_DOC_KEYS) {
    if (key in clean) {
      delete clean[key];
    }
  }
  return clean as T;
}

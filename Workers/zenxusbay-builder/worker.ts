import { extractBearerToken, verifyHs256Jwt, type VerifiedJwtPayload } from './src/engine/auth.ts';
import {
  applyStorefrontTemplate,
  buildInitialStoreDoc,
  DIGITAL_TEMPLATES,
  mapDigitalProductToSku,
  sanitizeStorefrontHtml,
  syncGridCardsWithCatalog,
  type DigitalProductRow,
} from './src/engine/digitalAdapter.ts';
import { DIGITAL_PLACEHOLDER_CATALOG } from './src/engine/initialData.ts';
import { STOCK_MEDIA_LIBRARY } from './src/engine/presets.ts';
import { generateStandaloneHtmlBundle } from './src/engine/storeEngine.ts';
import type {
  DigitalTemplateMode,
  ProductSku,
  StoreDocument,
} from './src/engine/types.ts';
import {
  calculateAiCostCents,
  checkBoundedRateLimit,
  getBuilderSecurityHeaders,
  maskWorkerError,
  parseAiMarkupMultiplier,
  resolveBuilderCorsOrigin,
  resolveOpenRouterPlatformModel,
  stripRuntimeConfigFromDoc,
  validateSafeAiBaseUrl,
} from './src/engine/workerSecurity.ts';

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ success: boolean }>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

interface Fetcher {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

export interface BuilderEnv {
  ASSETS: Fetcher;
  DB: D1Database;
  JWT_SECRET?: string;
  OPENROUTER_API_KEY?: string;
  OPENROUTER_AI_MODEL?: string;
  AI_MARKUP_MULTIPLIER?: string;
  OPENROUTER_HTTP_REFERER?: string;
  OPENROUTER_APP_TITLE?: string;
  APP_URL?: string;
  APP_DOMAIN?: string;
  ALLOWED_ORIGIN?: string;
  ALLOW_DEV_ORIGINS?: string;
  ENVIRONMENT?: string;
}

interface StoreRow {
  id: string;
  owner_id: string;
  name: string;
  slug: string;
  custom_domain: string | null;
  theme_config: string | null;
}

interface StorefrontBuildRow {
  store_slug: string;
  owner_id: string;
  template_id: string;
  doc_json: string;
  published_html: string | null;
  published_at: string | null;
  updated_at: string;
}

interface ProductDbRow {
  id: string;
  title: string;
  category: string | null;
  price_cents: number;
  preview_media_url: string | null;
  delivery_type: string | null;
  version: string | null;
  status: string | null;
}

const VALID_MODES = new Set<string>([
  'blank',
  ...DIGITAL_TEMPLATES.map((t) => t.id),
]);

// Bounded sliding-window in-memory AI rate limit (20 requests per 60 seconds per user)
const aiRateLimitMap = new Map<string, number[]>();
const AI_FETCH_TIMEOUT_MS = 25_000;

function getCorsHeaders(request: Request, env: BuilderEnv): Record<string, string> {
  const origin = request.headers.get('Origin') || '';
  const { allowOrigin } = resolveBuilderCorsOrigin(origin, env);
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    Vary: 'Origin',
  };
}

function jsonRes(data: unknown, status = 200, cors: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...cors,
      ...getBuilderSecurityHeaders(true),
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

function normalizeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '');
}

async function authenticateRequest(
  request: Request,
  env: BuilderEnv,
): Promise<{ user: VerifiedJwtPayload | null; errorStatus?: number; errorMsg?: string }> {
  const secret = env.JWT_SECRET || '';
  if (!secret) {
    return { user: null, errorStatus: 500, errorMsg: 'Server auth configuration missing.' };
  }
  const token = extractBearerToken(request);
  if (!token) {
    return { user: null, errorStatus: 401, errorMsg: 'Authentication token required.' };
  }
  const payload = await verifyHs256Jwt(token, secret);
  if (!payload || !payload.sub) {
    return { user: null, errorStatus: 401, errorMsg: 'Invalid or expired authentication token.' };
  }
  return { user: payload };
}

async function loadStoreAndAuthorize(
  db: D1Database,
  slug: string,
  user: VerifiedJwtPayload,
): Promise<{ store?: StoreRow; errorStatus?: number; errorMsg?: string }> {
  const store = slug
    ? await db
        .prepare(
          'SELECT id, owner_id, name, slug, custom_domain, theme_config FROM stores WHERE slug = ? LIMIT 1',
        )
        .bind(slug)
        .first<StoreRow>()
    : await db
        .prepare(
          'SELECT id, owner_id, name, slug, custom_domain, theme_config FROM stores WHERE owner_id = ? LIMIT 1',
        )
        .bind(String(user.sub))
        .first<StoreRow>();

  if (!store) {
    return {
      errorStatus: 404,
      errorMsg: slug
        ? `Store "${slug}" not found.`
        : 'Create a storefront first before opening the visual builder.',
    };
  }

  if (store.owner_id !== user.sub && user.role !== 'admin') {
    return { errorStatus: 403, errorMsg: 'Forbidden: you do not own this store.' };
  }

  return { store };
}

async function loadLiveCatalogForStore(db: D1Database, store: StoreRow): Promise<ProductSku[]> {
  const { results } = await db
    .prepare(
      `SELECT id, title, category, price_cents, preview_media_url, delivery_type, version, status
       FROM products
       WHERE (store_id = ? OR seller_id = ?) AND status != 'archived'
       ORDER BY created_at DESC`,
    )
    .bind(store.id, store.owner_id)
    .all<ProductDbRow>();

  return (results || []).map((row, idx) => {
    const productRow: DigitalProductRow = {
      id: row.id,
      title: row.title,
      category: row.category || 'Digital',
      price: Number(((Number(row.price_cents) || 0) / 100).toFixed(2)),
      imageUrl: row.preview_media_url,
      deliveryType: (row.delivery_type || 'file').toLowerCase().includes('key')
        ? 'LICENSE_KEY'
        : 'INSTANT_FILE',
      version: row.version || '1.0.0',
      status: row.status || 'published',
    };
    return mapDigitalProductToSku(productRow, idx);
  });
}

function inferInitialTemplateFromStore(store: StoreRow): DigitalTemplateMode {
  try {
    const parsed = JSON.parse(store.theme_config || '{}') as { templateId?: string };
    if (parsed.templateId && VALID_MODES.has(parsed.templateId)) {
      return parsed.templateId as DigitalTemplateMode;
    }
  } catch {
    // ignore
  }
  return 'dev-saas';
}

async function ensureStorefrontBuild(
  db: D1Database,
  store: StoreRow,
  catalog: ProductSku[],
): Promise<{
  doc: StoreDocument;
  templateId: DigitalTemplateMode;
  publishedAt: string | null;
  updatedAt: string;
}> {
  const existing = await db
    .prepare(
      'SELECT store_slug, owner_id, template_id, doc_json, published_html, published_at, updated_at FROM storefront_builds WHERE store_slug = ? LIMIT 1',
    )
    .bind(store.slug)
    .first<StorefrontBuildRow>();

  if (existing && existing.doc_json) {
    try {
      const parsedDoc = JSON.parse(existing.doc_json) as StoreDocument;
      const syncedDoc = syncGridCardsWithCatalog(parsedDoc, catalog);
      const tplId = VALID_MODES.has(existing.template_id)
        ? (existing.template_id as DigitalTemplateMode)
        : 'dev-saas';
      return {
        doc: syncedDoc,
        templateId: tplId,
        publishedAt: existing.published_at,
        updatedAt: existing.updated_at || existing.published_at || new Date().toISOString(),
      };
    } catch {
      // fall through to recreate clean build if corrupted JSON
    }
  }

  const templateId = inferInitialTemplateFromStore(store);
  const initialDoc = buildInitialStoreDoc(
    templateId,
    { name: store.name, slug: store.slug, customDomain: store.custom_domain },
    catalog,
  );
  const effectiveCatalog = catalog.length > 0 ? catalog : DIGITAL_PLACEHOLDER_CATALOG;
  const rawHtml = generateStandaloneHtmlBundle(
    initialDoc,
    effectiveCatalog,
    {},
  );
  const cleanHtml = sanitizeStorefrontHtml(rawHtml);
  const now = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO storefront_builds (store_slug, owner_id, template_id, doc_json, published_html, published_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(store_slug) DO UPDATE SET
         owner_id = excluded.owner_id,
         template_id = excluded.template_id,
         doc_json = excluded.doc_json,
         published_html = excluded.published_html,
         published_at = COALESCE(storefront_builds.published_at, excluded.published_at),
         updated_at = excluded.updated_at`,
    )
    .bind(
      store.slug,
      store.owner_id,
      templateId,
      JSON.stringify(initialDoc),
      cleanHtml,
      now,
      now,
    )
    .run();

  return {
    doc: initialDoc,
    templateId,
    publishedAt: now,
    updatedAt: now,
  };
}

function buildOpenAiPayload(model: string, aiReq: any): Record<string, unknown> {
  const messages: Record<string, unknown>[] = [];
  if (aiReq?.systemPrompt) {
    messages.push({ role: 'system', content: aiReq.systemPrompt });
  }
  for (const m of aiReq?.messages || []) {
    if (Array.isArray(m.images) && m.images.length > 0) {
      messages.push({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: [
          { type: 'text', text: m.content || '' },
          ...m.images.map((img: any) => ({
            type: 'image_url',
            image_url: { url: `data:${img.mimeType};base64,${img.dataBase64}` },
          })),
        ],
      });
    } else {
      messages.push({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: m.content || '',
      });
    }
  }
  const payload: Record<string, unknown> = { model, messages };
  if (aiReq?.maxTokens) payload.max_tokens = aiReq.maxTokens;
  if (aiReq?.jsonSchema) {
    payload.response_format = {
      type: 'json_schema',
      json_schema: {
        name: aiReq.jsonSchema.name || 'response',
        strict: false,
        schema: aiReq.jsonSchema.schema,
      },
    };
  }
  return payload;
}

interface AiCompletionHttpResult {
  status: number;
  body: Record<string, unknown>;
}

interface SellerCreditRow {
  id: string;
  credits_cents: number;
}

interface CreditBatchRow {
  id: string;
  remaining_cents: number;
  expires_at: string;
}

async function syncSellerCreditBatchesBuilderD1(
  db: D1Database,
  sellerId: string,
  nowMs = Date.now(),
): Promise<number> {
  const nowIso = new Date(nowMs).toISOString();
  const { results: expiredRows } = await db
    .prepare(
      'SELECT id, remaining_cents, expires_at FROM credit_batches WHERE seller_id = ? AND remaining_cents > 0 AND expires_at <= ?',
    )
    .bind(sellerId, nowIso)
    .all<CreditBatchRow>()
    .catch(() => ({ results: [] as CreditBatchRow[] }));

  for (const batch of expiredRows || []) {
    const expiredAmount = Number(batch.remaining_cents || 0);
    if (expiredAmount <= 0) continue;
    await db
      .prepare('UPDATE credit_batches SET remaining_cents = 0 WHERE id = ?')
      .bind(batch.id)
      .run();
    await db
      .prepare(
        `INSERT INTO credit_ledger (id, seller_id, type, amount_cents, meta_json, created_at)
         VALUES (?, ?, 'expiry', ?, ?, ?)`,
      )
      .bind(
        `cleg_${crypto.randomUUID().slice(0, 12)}`,
        sellerId,
        -expiredAmount,
        JSON.stringify({ batchId: batch.id, expiredAt: batch.expires_at }),
        nowIso,
      )
      .run();
  }

  const sumRow = await db
    .prepare(
      'SELECT COALESCE(SUM(remaining_cents), 0) AS total FROM credit_batches WHERE seller_id = ? AND remaining_cents > 0 AND expires_at > ?',
    )
    .bind(sellerId, nowIso)
    .first<{ total: number }>()
    .catch(() => null);

  const totalCents = Math.max(0, Number(sumRow?.total || 0));
  await db
    .prepare('UPDATE sellers SET credits_cents = ? WHERE id = ?')
    .bind(totalCents, sellerId)
    .run();

  return totalCents;
}

async function consumeCreditsFifoBuilderD1(
  db: D1Database,
  sellerId: string,
  requestedCents: number,
  meta: Record<string, unknown>,
  nowMs = Date.now(),
): Promise<{ chargedCents: number; remainingCreditsCents: number }> {
  await syncSellerCreditBatchesBuilderD1(db, sellerId, nowMs);
  const nowIso = new Date(nowMs).toISOString();
  const target = Math.max(0, Math.round(Number(requestedCents || 0)));
  if (target <= 0) {
    const sellerRow = await db
      .prepare('SELECT id, credits_cents FROM sellers WHERE id = ?')
      .bind(sellerId)
      .first<SellerCreditRow>();
    return { chargedCents: 0, remainingCreditsCents: Number(sellerRow?.credits_cents || 0) };
  }

  const { results: batches } = await db
    .prepare(
      'SELECT id, remaining_cents, expires_at FROM credit_batches WHERE seller_id = ? AND remaining_cents > 0 AND expires_at > ? ORDER BY expires_at ASC, created_at ASC',
    )
    .bind(sellerId, nowIso)
    .all<CreditBatchRow>();

  let remainingToDeduct = target;
  let chargedCents = 0;

  for (const batch of batches || []) {
    if (remainingToDeduct <= 0) break;
    const avail = Number(batch.remaining_cents || 0);
    if (avail <= 0) continue;
    const take = Math.min(avail, remainingToDeduct);
    await db
      .prepare('UPDATE credit_batches SET remaining_cents = remaining_cents - ? WHERE id = ?')
      .bind(take, batch.id)
      .run();
    remainingToDeduct -= take;
    chargedCents += take;
  }

  if (chargedCents > 0) {
    await db
      .prepare(
        `INSERT INTO credit_ledger (id, seller_id, type, amount_cents, meta_json, created_at)
         VALUES (?, ?, 'ai_usage', ?, ?, ?)`,
      )
      .bind(
        `cleg_${crypto.randomUUID().slice(0, 12)}`,
        sellerId,
        -chargedCents,
        JSON.stringify(meta || {}),
        nowIso,
      )
      .run();
  }

  const remainingCreditsCents = await syncSellerCreditBatchesBuilderD1(db, sellerId, nowMs);
  return { chargedCents, remainingCreditsCents };
}

function getBuilderSiteBase(request: Request, env: BuilderEnv): string {
  const appUrl = String(env.APP_URL || '').trim().replace(/\/+$/, '');
  if (appUrl) return appUrl;
  const domain = String(env.APP_DOMAIN || '').trim().toLowerCase();
  if (domain) return `https://${domain}`;
  try {
    return new URL(request.url).origin;
  } catch {
    return 'https://nexusbyte.de5.net';
  }
}

async function handleAiCompletion(
  body: any,
  env: BuilderEnv,
  user: VerifiedJwtPayload,
  request: Request,
): Promise<AiCompletionHttpResult> {
  const apiKey = String(body?.apiKey || '').trim();
  const mode: 'byok' | 'platform_credits' =
    body?.mode === 'byok' || (body?.mode !== 'platform_credits' && Boolean(apiKey))
      ? 'byok'
      : 'platform_credits';
  const aiReq = body?.request || {};
  const expectJson = Boolean(aiReq?.jsonSchema);

  if (mode === 'byok') {
    if (!apiKey) {
      return {
        status: 400,
        body: { error: 'Your own API key is required when using BYOK mode.' },
      };
    }

    const provider = String(body?.provider || 'gemini');
    const requestedModel = String(body?.model || 'gemini-2.5-flash').trim();

    if (provider === 'openai' || provider === 'openrouter') {
      let endpoint = 'https://openrouter.ai/api/v1/chat/completions';
      if (provider !== 'openrouter') {
        const checked = validateSafeAiBaseUrl(body?.baseUrl, 'https://api.openai.com/v1');
        if (!checked.ok) {
          return {
            status: 400,
            body: { error: 'error' in checked ? checked.error : 'Invalid AI baseUrl.' },
          };
        }
        endpoint = `${'url' in checked ? checked.url : 'https://api.openai.com/v1'}/chat/completions`;
      }
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(buildOpenAiPayload(requestedModel, aiReq)),
        signal: AbortSignal.timeout(AI_FETCH_TIMEOUT_MS),
      });
      const raw = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) {
        return {
          status: 502,
          body: { error: raw?.error?.message || `AI upstream returned ${res.status}` },
        };
      }
      const text = String(raw?.choices?.[0]?.message?.content || '');
      let jsonVal: unknown;
      if (expectJson) {
        try {
          jsonVal = JSON.parse(text);
        } catch {
          // leave undefined so client extractor handles fences
        }
      }
      return {
        status: 200,
        body: {
          text,
          json: jsonVal,
          toolCalls: [],
          provider,
          mode: 'byok',
          model: requestedModel,
          usedServerFallback: false,
        },
      };
    }

    if (provider === 'anthropic') {
      const systemText = [
        aiReq?.systemPrompt || '',
        aiReq?.jsonSchema
          ? `Respond strictly with valid JSON matching this schema:\n${JSON.stringify(aiReq.jsonSchema.schema)}`
          : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: requestedModel,
          max_tokens: aiReq?.maxTokens || 4096,
          ...(systemText ? { system: systemText } : {}),
          messages: (aiReq?.messages || []).map((m: any) => ({
            role: m.role === 'assistant' ? 'assistant' : 'user',
            content: m.content || '',
          })),
        }),
        signal: AbortSignal.timeout(AI_FETCH_TIMEOUT_MS),
      });
      const raw = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) {
        return {
          status: 502,
          body: { error: raw?.error?.message || `Anthropic returned ${res.status}` },
        };
      }
      const text = Array.isArray(raw?.content)
        ? raw.content
            .filter((b: any) => b?.type === 'text')
            .map((b: any) => b.text)
            .join('\n')
        : '';
      return {
        status: 200,
        body: {
          text,
          toolCalls: [],
          provider: 'anthropic',
          mode: 'byok',
          model: requestedModel,
          usedServerFallback: false,
        },
      };
    }

    // Gemini BYOK only (no free server fallback)
    const geminiModel = requestedModel.startsWith('gemini-') ? requestedModel : 'gemini-2.5-flash';
    const contents = (aiReq?.messages || []).map((m: any) => {
      const parts: Record<string, unknown>[] = [];
      if (Array.isArray(m.images)) {
        for (const img of m.images) {
          parts.push({
            inlineData: {
              mimeType: img.mimeType,
              data: img.dataBase64,
            },
          });
        }
      }
      parts.push({ text: String(m.content || '') });
      return {
        role: m.role === 'assistant' ? 'model' : 'user',
        parts,
      };
    });

    const payload: Record<string, unknown> = {
      contents,
      generationConfig: {
        ...(aiReq?.maxTokens ? { maxOutputTokens: aiReq.maxTokens } : {}),
        ...(expectJson ? { responseMimeType: 'application/json' } : {}),
      },
    };
    if (aiReq?.systemPrompt) {
      payload.systemInstruction = { parts: [{ text: aiReq.systemPrompt }] };
    }

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(AI_FETCH_TIMEOUT_MS),
      },
    );
    const raw = (await res.json().catch(() => ({}))) as any;
    if (!res.ok) {
      return {
        status: 502,
        body: { error: raw?.error?.message || `Gemini API returned ${res.status}` },
      };
    }
    const text = String(raw?.candidates?.[0]?.content?.parts?.[0]?.text || '');
    let jsonVal: unknown;
    if (expectJson) {
      try {
        jsonVal = JSON.parse(text);
      } catch {
        // let client parse fallback fences if any
      }
    }
    return {
      status: 200,
      body: {
        text,
        json: jsonVal,
        toolCalls: [],
        provider: 'gemini',
        mode: 'byok',
        model: geminiModel,
        usedServerFallback: false,
      },
    };
  }

  // Platform credits mode -> check prepaid seller credits first, then route to OpenRouter with markup debit
  const seller = await env.DB.prepare('SELECT id, credits_cents FROM sellers WHERE id = ? LIMIT 1')
    .bind(String(user.sub))
    .first<SellerCreditRow>();

  if (!seller) {
    return {
      status: 402,
      body: {
        error:
          'No prepaid credits available. Complete onboarding & top up credits, or provide your own BYOK API key.',
        code: 'INSUFFICIENT_CREDITS',
      },
    };
  }

  const currentCreditsCents = await syncSellerCreditBatchesBuilderD1(env.DB, seller.id);
  if (currentCreditsCents <= 0) {
    return {
      status: 402,
      body: {
        error:
          'Insufficient prepaid credits. Top up credits in Vendor Studio or switch to your own BYOK key.',
        code: 'INSUFFICIENT_CREDITS',
        creditsCents: currentCreditsCents,
      },
    };
  }

  const openRouterKey = String(env.OPENROUTER_API_KEY || '').trim();
  if (!openRouterKey) {
    return {
      status: 503,
      body: {
        error:
          'OPENROUTER_API_KEY is not configured on the server. Provide your own BYOK key in AI Settings to continue.',
      },
    };
  }

  const requestedModel = resolveOpenRouterPlatformModel(body?.model, env.OPENROUTER_AI_MODEL);
  const payload = {
    ...buildOpenAiPayload(requestedModel, aiReq),
    usage: { include: true },
  };

  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${openRouterKey}`,
      'HTTP-Referer': String(env.OPENROUTER_HTTP_REFERER || getBuilderSiteBase(request, env)),
      'X-Title': String(env.OPENROUTER_APP_TITLE || 'ZenxusBay Store Engine'),
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(AI_FETCH_TIMEOUT_MS),
  });
  const raw = (await res.json().catch(() => ({}))) as any;
  if (!res.ok) {
    return {
      status: 502,
      body: { error: raw?.error?.message || `OpenRouter returned ${res.status}` },
    };
  }

  const text = String(raw?.choices?.[0]?.message?.content || '');
  let jsonVal: unknown;
  if (expectJson) {
    try {
      jsonVal = JSON.parse(text);
    } catch {
      // let client handle fence extraction
    }
  }

  const markupMultiplier = parseAiMarkupMultiplier(env.AI_MARKUP_MULTIPLIER);
  const { costCents, costSource } = calculateAiCostCents({
    costUsd: raw?.usage?.cost,
    promptTokens: raw?.usage?.prompt_tokens,
    completionTokens: raw?.usage?.completion_tokens,
    markupMultiplier,
  });

  const billed = await consumeCreditsFifoBuilderD1(env.DB, seller.id, costCents, {
    provider: 'openrouter',
    model: requestedModel,
    promptTokens: raw?.usage?.prompt_tokens ?? null,
    completionTokens: raw?.usage?.completion_tokens ?? null,
    providerCostUsd: raw?.usage?.cost ?? null,
    costSource,
    markupMultiplier,
    actualCostCents: costCents,
  });

  return {
    status: 200,
    body: {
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
  };
}

export default {
  async fetch(request: Request, env: BuilderEnv): Promise<Response> {
    const cors = getCorsHeaders(request, env);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    const url = new URL(request.url);
    const pathname = url.pathname;

    try {
      // Redirect /builder -> /builder/
      if (pathname === '/builder' && request.method === 'GET') {
        const target = new URL(`/builder/${url.search}`, url.origin);
        return Response.redirect(target.toString(), 302);
      }

      // 1. Authenticated Builder API Routes
      if (pathname.startsWith('/builder/api/')) {
        if (pathname === '/builder/api/health' && request.method === 'GET') {
          let dbHealthy = false;
          try {
            await env.DB.prepare('SELECT 1 AS ok').first();
            dbHealthy = true;
          } catch {
            dbHealthy = false;
          }
          return jsonRes(
            {
              ok: dbHealthy && Boolean(env.JWT_SECRET),
              service: 'zenxusbay-builder',
              checks: {
                db: dbHealthy,
                jwtConfigured: Boolean(env.JWT_SECRET),
                openRouterConfigured: Boolean(env.OPENROUTER_API_KEY),
              },
            },
            dbHealthy ? 200 : 503,
            cors,
          );
        }

        if (pathname === '/builder/api/media/stock-search' && request.method === 'GET') {
          const auth = await authenticateRequest(request, env);
          if (!auth.user) {
            return jsonRes({ error: auth.errorMsg }, auth.errorStatus || 401, cors);
          }
          const q = (url.searchParams.get('q') || '').trim().toLowerCase();
          const tag = (url.searchParams.get('tag') || '').trim().toLowerCase();
          const items = STOCK_MEDIA_LIBRARY.filter((item) => {
            if (tag && tag !== 'all' && !item.tags.some((t) => t.toLowerCase() === tag)) {
              return false;
            }
            if (!q) return true;
            return (
              item.title.toLowerCase().includes(q) ||
              item.titleRu.toLowerCase().includes(q) ||
              item.tags.some((t) => t.toLowerCase().includes(q))
            );
          });
          return jsonRes({ items }, 200, cors);
        }

        if (pathname === '/builder/api/bootstrap' && request.method === 'GET') {
          const auth = await authenticateRequest(request, env);
          if (!auth.user) {
            return jsonRes({ error: auth.errorMsg }, auth.errorStatus || 401, cors);
          }
          const slug = normalizeSlug(url.searchParams.get('slug') || '');
          const storeCheck = await loadStoreAndAuthorize(env.DB, slug, auth.user);
          if (!storeCheck.store) {
            return jsonRes({ error: storeCheck.errorMsg }, storeCheck.errorStatus || 404, cors);
          }

          const store = storeCheck.store;
          const catalog = await loadLiveCatalogForStore(env.DB, store);
          const build = await ensureStorefrontBuild(env.DB, store, catalog);

          return jsonRes(
            {
              store: {
                id: store.id,
                name: store.name,
                slug: store.slug,
                customDomain: store.custom_domain,
                ownerId: store.owner_id,
              },
              catalog,
              doc: build.doc,
              templateId: build.templateId,
              publishedAt: build.publishedAt,
              updatedAt: build.updatedAt,
            },
            200,
            cors,
          );
        }

        if (pathname === '/builder/api/apply-template' && request.method === 'POST') {
          const auth = await authenticateRequest(request, env);
          if (!auth.user) {
            return jsonRes({ error: auth.errorMsg }, auth.errorStatus || 401, cors);
          }
          const body = (await request.json().catch(() => ({}))) as {
            slug?: string;
            templateId?: string;
            publishNow?: boolean;
          };
          const slug = normalizeSlug(body.slug || '');
          const templateId = String(body.templateId || '').trim();
          if (!VALID_MODES.has(templateId)) {
            return jsonRes({ error: 'Invalid templateId.' }, 400, cors);
          }

          const storeCheck = await loadStoreAndAuthorize(env.DB, slug, auth.user);
          if (!storeCheck.store) {
            return jsonRes({ error: storeCheck.errorMsg }, storeCheck.errorStatus || 404, cors);
          }

          const store = storeCheck.store;
          const catalog = await loadLiveCatalogForStore(env.DB, store);
          const current = await ensureStorefrontBuild(env.DB, store, catalog);

          const updatedDoc = applyStorefrontTemplate(
            current.doc,
            templateId as DigitalTemplateMode,
            { name: store.name, slug: store.slug, customDomain: store.custom_domain },
            catalog,
          );

          const shouldPublish = body.publishNow !== false;
          const effectiveCatalog = catalog.length > 0 ? catalog : DIGITAL_PLACEHOLDER_CATALOG;
          const cleanHtml = shouldPublish
            ? sanitizeStorefrontHtml(
                generateStandaloneHtmlBundle(updatedDoc, effectiveCatalog, {}),
              )
            : null;
          const now = new Date().toISOString();
          const nextPublishedAt = shouldPublish ? now : current.publishedAt;

          await env.DB
            .prepare(
              `UPDATE storefront_builds
               SET template_id = ?, doc_json = ?,
                   published_html = COALESCE(?, published_html),
                   published_at = COALESCE(?, published_at),
                   updated_at = ?
               WHERE store_slug = ?`,
            )
            .bind(
              templateId,
              JSON.stringify(updatedDoc),
              cleanHtml,
              shouldPublish ? now : null,
              now,
              store.slug,
            )
            .run();

          return jsonRes(
            {
              ok: true,
              slug: store.slug,
              templateId,
              doc: updatedDoc,
              catalog,
              publishedAt: nextPublishedAt,
              updatedAt: now,
              liveUrl: `/s/${store.slug}`,
              storeUrl: `/s/${store.slug}`,
            },
            200,
            cors,
          );
        }

        if (pathname === '/builder/api/save-draft' && request.method === 'POST') {
          const auth = await authenticateRequest(request, env);
          if (!auth.user) {
            return jsonRes({ error: auth.errorMsg }, auth.errorStatus || 401, cors);
          }
          const body = (await request.json().catch(() => ({}))) as {
            slug?: string;
            doc?: StoreDocument;
            templateId?: string;
          };
          const slug = normalizeSlug(body.slug || '');
          const storeCheck = await loadStoreAndAuthorize(env.DB, slug, auth.user);
          if (!storeCheck.store) {
            return jsonRes({ error: storeCheck.errorMsg }, storeCheck.errorStatus || 404, cors);
          }
          if (!body.doc || typeof body.doc !== 'object' || !body.doc.nodes) {
            return jsonRes({ error: 'Invalid StoreDocument payload.' }, 400, cors);
          }

          const store = storeCheck.store;
          const catalog = await loadLiveCatalogForStore(env.DB, store);
          const syncedDoc = stripRuntimeConfigFromDoc(
            syncGridCardsWithCatalog(body.doc, catalog) as unknown as Record<string, unknown>,
          );
          const now = new Date().toISOString();
          const tplId =
            body.templateId && VALID_MODES.has(body.templateId)
              ? body.templateId
              : inferInitialTemplateFromStore(store);

          await env.DB
            .prepare(
              `INSERT INTO storefront_builds (store_slug, owner_id, template_id, doc_json, published_html, published_at, updated_at)
               VALUES (?, ?, ?, ?, NULL, NULL, ?)
               ON CONFLICT(store_slug) DO UPDATE SET
                 template_id = excluded.template_id,
                 doc_json = excluded.doc_json,
                 updated_at = excluded.updated_at`,
            )
            .bind(store.slug, store.owner_id, tplId, JSON.stringify(syncedDoc), now)
            .run();

          return jsonRes({ ok: true, slug: store.slug, updatedAt: now }, 200, cors);
        }

        if (pathname === '/builder/api/publish' && request.method === 'POST') {
          const auth = await authenticateRequest(request, env);
          if (!auth.user) {
            return jsonRes({ error: auth.errorMsg }, auth.errorStatus || 401, cors);
          }
          const body = (await request.json().catch(() => ({}))) as {
            slug?: string;
            doc?: StoreDocument;
            publishedHtml?: string;
            templateId?: string;
          };
          const slug = normalizeSlug(body.slug || '');
          const storeCheck = await loadStoreAndAuthorize(env.DB, slug, auth.user);
          if (!storeCheck.store) {
            return jsonRes({ error: storeCheck.errorMsg }, storeCheck.errorStatus || 404, cors);
          }

          if (!body.doc || typeof body.doc !== 'object' || !body.doc.nodes) {
            return jsonRes({ error: 'Invalid StoreDocument payload.' }, 400, cors);
          }

          const store = storeCheck.store;
          const catalog = await loadLiveCatalogForStore(env.DB, store);
          const effectiveCatalog = catalog.length > 0 ? catalog : DIGITAL_PLACEHOLDER_CATALOG;
          const syncedDoc = stripRuntimeConfigFromDoc(
            syncGridCardsWithCatalog(body.doc, catalog) as unknown as Record<string, unknown>,
          ) as unknown as StoreDocument;
          const rawHtml =
            typeof body.publishedHtml === 'string' && body.publishedHtml.trim()
              ? body.publishedHtml
              : generateStandaloneHtmlBundle(syncedDoc, effectiveCatalog, {});
          const cleanHtml = sanitizeStorefrontHtml(rawHtml);
          const now = new Date().toISOString();
          const tplId =
            body.templateId && VALID_MODES.has(body.templateId)
              ? body.templateId
              : 'dev-saas';

          await env.DB
            .prepare(
              `INSERT INTO storefront_builds (store_slug, owner_id, template_id, doc_json, published_html, published_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT(store_slug) DO UPDATE SET
                 template_id = excluded.template_id,
                 doc_json = excluded.doc_json,
                 published_html = excluded.published_html,
                 published_at = excluded.published_at,
                 updated_at = excluded.updated_at`,
            )
            .bind(
              store.slug,
              store.owner_id,
              tplId,
              JSON.stringify(syncedDoc),
              cleanHtml,
              now,
              now,
            )
            .run();

          return jsonRes(
            {
              ok: true,
              slug: store.slug,
              publishedAt: now,
              updatedAt: now,
              liveUrl: `/s/${store.slug}`,
              storeUrl: `/s/${store.slug}`,
            },
            200,
            cors,
          );
        }

        if (pathname === '/builder/api/ai/complete' && request.method === 'POST') {
          const auth = await authenticateRequest(request, env);
          if (!auth.user) {
            return jsonRes({ error: auth.errorMsg }, auth.errorStatus || 401, cors);
          }
          const rate = checkBoundedRateLimit(aiRateLimitMap, String(auth.user.sub), {
            maxRequests: 20,
            windowMs: 60_000,
          });
          if (!rate.allowed) {
            return jsonRes(
              { error: `AI rate limit exceeded. Try again in ${rate.retryAfterSec}s.` },
              429,
              { ...cors, 'Retry-After': String(rate.retryAfterSec) },
            );
          }

          const body = (await request.json().catch(() => ({}))) as { slug?: string };
          if (body.slug) {
            const storeCheck = await loadStoreAndAuthorize(
              env.DB,
              normalizeSlug(body.slug),
              auth.user,
            );
            if (!storeCheck.store) {
              return jsonRes({ error: storeCheck.errorMsg }, storeCheck.errorStatus || 404, cors);
            }
          }

          const result = await handleAiCompletion(body, env, auth.user, request);
          return jsonRes(result.body, result.status, cors);
        }

        return jsonRes({ error: 'Builder API endpoint not found.' }, 404, cors);
      }

      // 2. Serve Vite SPA & static assets mounted at /builder/*
      const assetPath = pathname.startsWith('/builder')
        ? pathname.slice('/builder'.length) || '/'
        : pathname;
      const assetUrl = new URL(assetPath + url.search, url.origin);
      const assetResponse = await env.ASSETS.fetch(new Request(assetUrl.toString(), request));
      if (assetResponse.status !== 404) {
        return assetResponse;
      }

      // SPA fallback only for non-file routes
      const isStaticExt = /\.(js|mjs|css|png|jpg|jpeg|svg|webp|woff2?|json|map|ico)$/i.test(
        assetPath,
      );
      if (isStaticExt) {
        return assetResponse;
      }
      const indexUrl = new URL('/index.html', url.origin);
      return env.ASSETS.fetch(new Request(indexUrl.toString(), request));
    } catch (err: unknown) {
      return jsonRes(
        { error: maskWorkerError(err, env) },
        500,
        cors,
      );
    }
  },
};

import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import type { Plugin } from 'vite';
import {
  authorizeBuilderAiCreditsInStore,
  billBuilderAiUsageInStore,
  builderApplyTemplateInStore,
  builderBootstrapInStore,
  builderPublishInStore,
  builderSaveDraftInStore,
  buyExtraStoragePackInStore,
  calculateAiCostCents,
  centsToUsd,
  checkBuilderAiRateLimitInStore,
  checkSellerStorageQuotaInStore,
  checkStoreSlugInStore,
  confirm2faInStore,
  confirmBillingInvoiceInStore,
  createCreditsTopupInvoiceInStore,
  createMarketplaceStore,
  createOrderDisputeInStore,
  createPaymentInStore,
  createProductInStore,
  createProPlanInvoiceInStore,
  createReportInStore,
  createReviewInStore,
  createStoreInStore,
  createVendorPromoInStore,
  createWalletNonceInStore,
  deleteProductInStore,
  deleteVendorPromoInStore,
  disable2faInStore,
  enforceSellerPlanLifecycle,
  findOrCreateOAuthUserInStore,
  findStoreByOwner,
  findTransaction,
  formatAuthUser,
  formatSellerProfile,
  formatStoreRecord,
  getAdminMonitoringFromStore,
  getAdminOverviewFromStore,
  getOrderVersionsInStore,
  getProductDetailFromStore,
  getPublishedProductsFromStore,
  getPublishedStorefrontHtmlInStore,
  getStoreBySlugOrHostInStore,
  getStorefrontDraftPreviewHtmlInStore,
  getVendorBillingSummaryInStore,
  getVendorOrdersCsvInStore,
  getVendorProductKeysInStore,
  getVendorProductsFromStore,
  getVendorPromosInStore,
  getVendorStatsFromStore,
  handleStoreWebhookInStore,
  importVendorProductKeysInStore,
  linkEmailInStore,
  listPublicStoresInStore,
  loginWithPasswordInStore,
  loginWithTelegramInStore,
  maskEmail,
  MAX_UPLOAD_BYTES,
  moderateProductInStore,
  onboardSellerInStore,
  parseAiMarkupMultiplier,
  recordMonitoringEventInStore,
  recreateOrderInvoiceInStore,
  requestMagicLinkInStore,
  resetVendorKeyActivationsInStore,
  resolveOrderInStore,
  resolveReportInStore,
  resolveWithdrawalInStore,
  retryWithdrawVerifyInStore,
  revokeVendorKeyInStore,
  setPasswordInStore,
  setSellerTrustInStore,
  settleTransaction,
  setup2faInStore,
  signJwt,
  toClientOrder,
  transferEarningsToCreditsInStore,
  updateProductInStore,
  updateVendorStoreInStore,
  validatePromoEndpointInStore,
  verify2faLoginInStore,
  verifyJwt,
  verifyLicenseKeyInStore,
  verifyMagicTokenInStore,
  verifyVendorStoreDnsInStore,
  verifyWalletSignatureInStore,
  withdrawWith2faInStore,
} from './marketplaceStore';
import { STOCK_MEDIA_LIBRARY } from '../../../Workers/zenxusbay-builder/src/engine/presets';
import { detectStorefrontContext, MARKETPLACE_DOMAIN } from '../utils/storefrontLogic';

const store = createMarketplaceStore();
const DEV_JWT_SECRET = process.env.JWT_SECRET || 'nexusbyte-local-dev-jwt-secret-change-in-prod';
const BUILDER_DIST_DIR = path.resolve(import.meta.dirname, '../../../Workers/zenxusbay-builder/dist');
const STOREFRONT_CSP =
  "default-src 'self' https:; img-src 'self' https: data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; script-src 'none'; object-src 'none'; frame-ancestors 'self'";

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ico': 'image/x-icon',
  '.map': 'application/json; charset=utf-8',
};

async function readRawBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const raw = (await readRawBody(req)).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw) as Record<string, unknown>;
}

function sendJson(res: ServerResponse, status: number, data: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(data));
}

function authenticateRequest(req: IncomingMessage) {
  const header = String(req.headers.authorization || '');
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  if (!token) return null;
  const payload = verifyJwt(token, DEV_JWT_SECRET);
  if (!payload || typeof payload.sub !== 'string' || payload.purpose === '2fa_pending') return null;
  const user = store.users.get(payload.sub);
  if (!user) return null;
  const seller = store.sellers.get(user.id) || null;
  return { user, seller };
}

function getAppBaseUrl(req: IncomingMessage): string {
  const envUrl = (process.env.APP_URL || process.env.ALLOWED_ORIGIN || '').trim().replace(/\/+$/, '');
  if (envUrl) return envUrl;
  const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000')
    .split(',')[0]
    .trim();
  return `${proto}://${host}`;
}

function sanitizeRedirectPath(raw: string | null | undefined): string {
  if (typeof raw !== 'string') return '/purchases';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/purchases';
  return trimmed;
}

function sendHtml(res: ServerResponse, status: number, html: string): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.end(html);
}

function renderOAuthPopupCallbackHtml(payload: {
  ok: boolean;
  token?: string;
  redirectPath?: string;
  error?: string;
}): string {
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
    : `/purchases`;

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

function buildOpenAiAiPayload(model: string, aiReq: Record<string, unknown>): Record<string, unknown> {
  const messages: Record<string, unknown>[] = [];
  if (typeof aiReq?.systemPrompt === 'string' && aiReq.systemPrompt) {
    messages.push({ role: 'system', content: aiReq.systemPrompt });
  }
  const rawMsgs = Array.isArray(aiReq?.messages) ? (aiReq.messages as Array<Record<string, unknown>>) : [];
  for (const m of rawMsgs) {
    const imgs = Array.isArray(m.images) ? (m.images as Array<Record<string, unknown>>) : [];
    if (imgs.length > 0) {
      messages.push({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: [
          { type: 'text', text: String(m.content || '') },
          ...imgs.map((img) => ({
            type: 'image_url',
            image_url: { url: `data:${String(img.mimeType || 'image/png')};base64,${String(img.dataBase64 || '')}` },
          })),
        ],
      });
    } else {
      messages.push({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: String(m.content || ''),
      });
    }
  }
  const payload: Record<string, unknown> = { model, messages };
  if (typeof aiReq?.maxTokens === 'number') payload.max_tokens = aiReq.maxTokens;
  const jsonSchema = aiReq?.jsonSchema as Record<string, unknown> | undefined;
  if (jsonSchema && typeof jsonSchema === 'object') {
    payload.response_format = {
      type: 'json_schema',
      json_schema: {
        name: String(jsonSchema.name || 'response'),
        strict: false,
        schema: jsonSchema.schema,
      },
    };
  }
  return payload;
}

async function handleBuilderAiProxy(
  body: Record<string, unknown>,
  userId: string
): Promise<{ status: number; body: Record<string, unknown> }> {
  const apiKey = String(body?.apiKey || '').trim();
  const explicitMode = body?.mode === 'byok' || body?.mode === 'platform_credits'
    ? body.mode
    : apiKey
    ? 'byok'
    : 'platform_credits';
  const aiReq = (body?.request && typeof body.request === 'object' ? body.request : {}) as Record<string, unknown>;
  const expectJson = Boolean(aiReq?.jsonSchema);

  if (explicitMode === 'byok') {
    if (!apiKey) {
      return {
        status: 400,
        body: { error: 'Your own API key is required when using BYOK mode.' },
      };
    }
    const provider = String(body?.provider || 'gemini');
    const requestedModel = String(body?.model || 'gemini-2.5-flash').trim();

    if (provider === 'openai' || provider === 'openrouter') {
      const endpoint =
        provider === 'openrouter'
          ? 'https://openrouter.ai/api/v1/chat/completions'
          : `${String(body?.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '')}/chat/completions`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(buildOpenAiAiPayload(requestedModel, aiReq)),
      });
      const raw = (await res.json()) as {
        error?: { message?: string };
        choices?: Array<{ message?: { content?: string } }>;
      };
      if (!res.ok) {
        return { status: 502, body: { error: raw?.error?.message || `AI upstream returned ${res.status}` } };
      }
      const text = String(raw?.choices?.[0]?.message?.content || '');
      let jsonVal: unknown;
      if (expectJson) {
        try {
          jsonVal = JSON.parse(text);
        } catch {
          // fallback handled by client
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
      const jsonSchema = aiReq?.jsonSchema as Record<string, unknown> | undefined;
      const systemText = [
        typeof aiReq?.systemPrompt === 'string' ? aiReq.systemPrompt : '',
        jsonSchema ? `Respond strictly with valid JSON matching this schema:\n${JSON.stringify(jsonSchema.schema)}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');
      const rawMsgs = Array.isArray(aiReq?.messages) ? (aiReq.messages as Array<Record<string, unknown>>) : [];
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
            role: m.role === 'assistant' ? 'assistant' : 'user',
            content: String(m.content || ''),
          })),
        }),
      });
      const raw = (await res.json()) as {
        error?: { message?: string };
        content?: Array<{ type?: string; text?: string }>;
      };
      if (!res.ok) {
        return { status: 502, body: { error: raw?.error?.message || `Anthropic returned ${res.status}` } };
      }
      const text = Array.isArray(raw?.content)
        ? raw.content
            .filter((b) => b?.type === 'text')
            .map((b) => String(b.text || ''))
            .join('\n')
        : '';
      return {
        status: 200,
        body: { text, toolCalls: [], provider: 'anthropic', mode: 'byok', model: requestedModel, usedServerFallback: false },
      };
    }

    // BYOK Gemini (strictly user's own key, no platform env fallback)
    const geminiModel = requestedModel.startsWith('gemini-') ? requestedModel : 'gemini-2.5-flash';
    const rawMsgs = Array.isArray(aiReq?.messages) ? (aiReq.messages as Array<Record<string, unknown>>) : [];
    const contents = rawMsgs.map((m) => {
      const parts: Record<string, unknown>[] = [];
      const imgs = Array.isArray(m.images) ? (m.images as Array<Record<string, unknown>>) : [];
      for (const img of imgs) {
        parts.push({
          inlineData: {
            mimeType: img.mimeType,
            data: img.dataBase64,
          },
        });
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
      }
    );
    const raw = (await res.json()) as {
      error?: { message?: string };
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    if (!res.ok) {
      return { status: 502, body: { error: raw?.error?.message || `Gemini API returned ${res.status}` } };
    }
    const text = String(raw?.candidates?.[0]?.content?.parts?.[0]?.text || '');
    let jsonVal: unknown;
    if (expectJson) {
      try {
        jsonVal = JSON.parse(text);
      } catch {
        // client handles fence extraction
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

  // Platform credits mode -> check credits first, then route exclusively to OpenRouter
  const creditAuth = authorizeBuilderAiCreditsInStore(store, userId);
  if (!creditAuth.ok) {
    return { status: creditAuth.status, body: creditAuth.body };
  }

  const openRouterKey = String(process.env.OPENROUTER_API_KEY || '').trim();
  if (!openRouterKey) {
    return {
      status: 503,
      body: {
        error: 'OPENROUTER_API_KEY is not configured on the server. Provide your own BYOK key in AI Settings to continue.',
      },
    };
  }

  const requestedModel = String(
    body?.model || process.env.OPENROUTER_AI_MODEL || 'google/gemini-2.5-flash'
  ).trim();
  const payload = {
    ...buildOpenAiAiPayload(requestedModel, aiReq),
    usage: { include: true },
  };

  const refererHeader =
    process.env.OPENROUTER_HTTP_REFERER ||
    process.env.APP_URL ||
    process.env.ALLOWED_ORIGIN ||
    `https://${MARKETPLACE_DOMAIN}`;
  const titleHeader = process.env.OPENROUTER_APP_TITLE || 'ZenxusBay Store Engine';

  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${openRouterKey}`,
      'HTTP-Referer': refererHeader,
      'X-Title': titleHeader,
    },
    body: JSON.stringify(payload),
  });
  const raw = (await res.json()) as {
    error?: { message?: string };
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number };
  };
  if (!res.ok) {
    return { status: 502, body: { error: raw?.error?.message || `OpenRouter returned ${res.status}` } };
  }

  const text = String(raw?.choices?.[0]?.message?.content || '');
  let jsonVal: unknown;
  if (expectJson) {
    try {
      jsonVal = JSON.parse(text);
    } catch {
      // client handles fence extraction
    }
  }

  const markupMultiplier = parseAiMarkupMultiplier();
  const { costCents, costSource } = calculateAiCostCents({
    costUsd: raw?.usage?.cost,
    promptTokens: raw?.usage?.prompt_tokens,
    completionTokens: raw?.usage?.completion_tokens,
    markupMultiplier,
  });

  const billed = billBuilderAiUsageInStore(store, creditAuth.seller.id, costCents, {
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

async function serveBuilderStaticFile(pathname: string, res: ServerResponse): Promise<void> {
  if (!existsSync(BUILDER_DIST_DIR)) {
    res.statusCode = 503;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('Builder bundle not built. Run: npm --prefix Workers/zenxusbay-builder run build');
    return;
  }

  const relRaw = pathname.slice('/builder'.length) || '/';
  const relClean = relRaw === '/' ? 'index.html' : relRaw.replace(/^\/+/, '');
  const resolved = path.resolve(BUILDER_DIST_DIR, relClean);

  if (resolved !== BUILDER_DIST_DIR && !resolved.startsWith(BUILDER_DIST_DIR + path.sep)) {
    res.statusCode = 403;
    res.end('Forbidden');
    return;
  }

  let targetFile = resolved;
  let found = false;
  try {
    const stat = await fs.stat(targetFile);
    if (stat.isFile()) {
      found = true;
    }
  } catch {
    found = false;
  }

  if (!found) {
    const isStaticExt = /\.(js|mjs|css|png|jpg|jpeg|svg|webp|woff2?|json|map|ico)$/i.test(relClean);
    if (isStaticExt) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.end('Asset not found');
      return;
    }
    targetFile = path.join(BUILDER_DIST_DIR, 'index.html');
  }

  const ext = path.extname(targetFile).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const buf = await fs.readFile(targetFile);
  res.statusCode = 200;
  res.setHeader('Content-Type', contentType);
  if (relClean.startsWith('assets/')) {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  } else {
    res.setHeader('Cache-Control', 'no-cache');
  }
  res.end(buf);
}

function sendStandaloneStorefrontHtml(res: ServerResponse, status: number, html: string): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Content-Security-Policy', STOREFRONT_CSP);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=60');
  res.end(html);
}

export async function handleApiRequest(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  const rawUrl = req.url || '/';
  const parsedUrl = new URL(rawUrl, 'http://localhost');
  const pathname = parsedUrl.pathname;
  const method = (req.method || 'GET').toUpperCase();

  // Store Engine 2.0 Standalone Builder & /builder/api/*
  if (pathname === '/builder') {
    res.statusCode = 302;
    res.setHeader('Location', `/builder/${parsedUrl.search}`);
    res.end();
    return true;
  }

  if (pathname.startsWith('/builder/')) {
    try {
      if (pathname.startsWith('/builder/api/')) {
        if (pathname === '/builder/api/media/stock-search' && method === 'GET') {
          const auth = authenticateRequest(req);
          if (!auth) {
            sendJson(res, 401, { error: 'Authentication token required.' });
            return true;
          }
          const q = (parsedUrl.searchParams.get('q') || '').trim().toLowerCase();
          const tag = (parsedUrl.searchParams.get('tag') || '').trim().toLowerCase();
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
          sendJson(res, 200, { items });
          return true;
        }

        if (pathname === '/builder/api/bootstrap' && method === 'GET') {
          const auth = authenticateRequest(req);
          if (!auth) {
            sendJson(res, 401, { error: 'Authentication token required.' });
            return true;
          }
          const slug = parsedUrl.searchParams.get('slug') || '';
          const result = builderBootstrapInStore(store, slug, auth.user.id, auth.user.role);
          sendJson(res, result.status, result.body);
          return true;
        }

        if (pathname === '/builder/api/apply-template' && method === 'POST') {
          const auth = authenticateRequest(req);
          if (!auth) {
            sendJson(res, 401, { error: 'Authentication token required.' });
            return true;
          }
          const body = await readJsonBody(req);
          const result = builderApplyTemplateInStore(
            store,
            body as Parameters<typeof builderApplyTemplateInStore>[1],
            auth.user.id,
            auth.user.role
          );
          sendJson(res, result.status, result.body);
          return true;
        }

        if (pathname === '/builder/api/publish' && method === 'POST') {
          const auth = authenticateRequest(req);
          if (!auth) {
            sendJson(res, 401, { error: 'Authentication token required.' });
            return true;
          }
          const body = await readJsonBody(req);
          const result = builderPublishInStore(
            store,
            body as Parameters<typeof builderPublishInStore>[1],
            auth.user.id,
            auth.user.role
          );
          sendJson(res, result.status, result.body);
          return true;
        }

        if (pathname === '/builder/api/save-draft' && method === 'POST') {
          const auth = authenticateRequest(req);
          if (!auth) {
            sendJson(res, 401, { error: 'Authentication token required.' });
            return true;
          }
          const body = await readJsonBody(req);
          const result = builderSaveDraftInStore(
            store,
            body as Parameters<typeof builderSaveDraftInStore>[1],
            auth.user.id,
            auth.user.role
          );
          sendJson(res, result.status, result.body);
          return true;
        }

        if (pathname === '/builder/api/health' && method === 'GET') {
          sendJson(res, 200, { ok: true, service: 'zenxusbay-builder-dev' });
          return true;
        }

        if (pathname === '/builder/api/ai/complete' && method === 'POST') {
          const auth = authenticateRequest(req);
          if (!auth) {
            sendJson(res, 401, { error: 'Authentication token required.' });
            return true;
          }
          const rate = checkBuilderAiRateLimitInStore(store, auth.user.id);
          if (!rate.allowed) {
            sendJson(res, 429, { error: `AI rate limit exceeded. Try again in ${rate.retryAfterSec}s.` });
            return true;
          }
          const body = await readJsonBody(req);
          if (typeof body.slug === 'string' && body.slug.trim()) {
            const ownership = builderBootstrapInStore(store, body.slug, auth.user.id, auth.user.role);
            if (ownership.status !== 200) {
              sendJson(res, ownership.status, ownership.body);
              return true;
            }
          }
          const result = await handleBuilderAiProxy(body, auth.user.id);
          sendJson(res, result.status, result.body);
          return true;
        }

        sendJson(res, 404, { error: 'Builder API endpoint not found.' });
        return true;
      }

      if (method === 'GET' || method === 'HEAD') {
        await serveBuilderStaticFile(pathname, res);
        return true;
      }
      sendJson(res, 405, { error: 'Method Not Allowed' });
      return true;
    } catch (builderErr) {
      const msg = builderErr instanceof Error ? builderErr.message : 'Internal builder error';
      sendJson(res, 500, { error: msg });
      return true;
    }
  }

  // Published Storefront HTML (/s/:slug or standalone custom domain) unless ?legacy=1 rollback is requested
  const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '');
  const legacyRequested =
    parsedUrl.searchParams.get('legacy') === '1' || process.env.USE_LEGACY_STOREFRONT === 'true';
  const sfCtx = detectStorefrontContext(hostHeader, pathname);

  if (
    !legacyRequested &&
    sfCtx.mode === 'standalone' &&
    (method === 'GET' || method === 'HEAD') &&
    !pathname.startsWith('/api/') &&
    !pathname.startsWith('/assets/') &&
    !pathname.startsWith('/@') &&
    !pathname.startsWith('/src/') &&
    !pathname.startsWith('/node_modules/')
  ) {
    const isDraftPreview = parsedUrl.searchParams.get('preview') === 'draft';
    if (isDraftPreview) {
      const token = parsedUrl.searchParams.get('token') || '';
      const draftRes = getStorefrontDraftPreviewHtmlInStore(store, sfCtx.slugOrHost);
      const payload = token ? verifyJwt(token, DEV_JWT_SECRET) : null;
      const authorized = Boolean(
        draftRes.found &&
          payload &&
          payload.purpose === 'storefront_draft_preview' &&
          payload.slug === draftRes.slug &&
          (payload.sub === draftRes.ownerId || payload.role === 'admin')
      );
      if (!authorized || !draftRes.html) {
        res.statusCode = 403;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end('Draft preview token is invalid or expired.');
        return true;
      }
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Content-Security-Policy', STOREFRONT_CSP);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.end(draftRes.html);
      return true;
    }

    const published = getPublishedStorefrontHtmlInStore(store, sfCtx.slugOrHost);
    if (published.found && published.html) {
      sendStandaloneStorefrontHtml(res, 200, published.html);
      return true;
    }
    sendStandaloneStorefrontHtml(
      res,
      404,
      `<!doctype html><html lang="en"><head><meta charset="utf-8" /><title>Storefront Not Found</title></head><body style="margin:0;background:#090D16;color:#e2e8f0;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;"><div style="text-align:center;padding:32px;"><h1 style="margin:0 0 8px;font-size:24px;">Storefront Not Found</h1><p style="margin:0 0 20px;color:#94a3b8;font-size:14px;">This ZenxusBay storefront does not exist or has not been published yet.</p><a href="/" style="display:inline-block;padding:10px 18px;border-radius:8px;background:#06b6d4;color:#020617;font-weight:700;text-decoration:none;font-size:14px;">Explore ZenxusBay</a></div></body></html>`
    );
    return true;
  }

  if (!pathname.startsWith('/api/') && pathname !== '/sitemap.xml') {
    return false;
  }

  try {
    // 0. Health Check
    if (pathname === '/api/health' && method === 'GET') {
      sendJson(res, 200, { ok: true, service: 'nexusbyte-dev', timestamp: new Date().toISOString() });
      return true;
    }

    // 0a. Dynamic Sitemap
    if ((pathname === '/api/sitemap.xml' || pathname === '/sitemap.xml') && method === 'GET') {
      const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim() || 'http';
      const host =
        String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000')
          .split(',')[0]
          .trim() || 'localhost:3000';
      const origin = `${proto}://${host}`;
      const published = getPublishedProductsFromStore(store);
      const urls = [
        `<url><loc>${origin}/</loc><changefreq>daily</changefreq></url>`,
        `<url><loc>${origin}/purchases</loc><changefreq>daily</changefreq></url>`,
        `<url><loc>${origin}/vendor</loc><changefreq>daily</changefreq></url>`,
        `<url><loc>${origin}/privacy-policy</loc><changefreq>monthly</changefreq></url>`,
        `<url><loc>${origin}/terms-of-service</loc><changefreq>monthly</changefreq></url>`,
        ...published.map(
          (p) => `<url><loc>${origin}/product/${encodeURIComponent(p.id)}</loc><changefreq>weekly</changefreq></url>`
        ),
      ];
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.end(
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`
      );
      return true;
    }

    // 1. Magic Link Request
    if (pathname === '/api/auth/request-link' && method === 'POST') {
      const body = await readJsonBody(req);
      const result = requestMagicLinkInStore(
        store,
        String(body.email || ''),
        typeof body.redirectPath === 'string' ? body.redirectPath : undefined
      );
      if (result.status === 200 && result.rawToken) {
        const devVerifyUrl = `/auth/verify?token=${encodeURIComponent(result.rawToken)}&redirect=${encodeURIComponent(result.redirectPath || '/purchases')}`;
        console.log(`[NexusByte Dev Magic Link] ${body.email} -> ${devVerifyUrl}`);
        sendJson(res, 200, { ...result.body, devVerifyUrl });
        return true;
      }
      sendJson(res, result.status, result.body);
      return true;
    }

    // 2. Magic Link Verify
    if (pathname === '/api/auth/verify' && method === 'POST') {
      const body = await readJsonBody(req);
      const result = verifyMagicTokenInStore(store, String(body.token || ''), DEV_JWT_SECRET);
      sendJson(res, result.status, result.body);
      return true;
    }

    // 3. Auth Me
    if (pathname === '/api/auth/me' && method === 'GET') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      enforceSellerPlanLifecycle(store, auth.user.id);
      const ownedStore = findStoreByOwner(store, auth.user.id);
      sendJson(res, 200, {
        user: formatAuthUser(auth.user),
        seller: auth.seller ? formatSellerProfile(auth.seller, store) : null,
        store: ownedStore ? formatStoreRecord(ownedStore) : null,
      });
      return true;
    }

    // 3a. OAuth (Google, GitHub, Discord), Telegram, Web3 Wallet, Password & TOTP 2FA
    if (pathname.startsWith('/api/auth/oauth/') && pathname.endsWith('/start') && method === 'GET') {
      const provider = pathname.slice('/api/auth/oauth/'.length, -'/start'.length).toLowerCase();
      if (provider !== 'google' && provider !== 'github' && provider !== 'discord') {
        sendJson(res, 400, { error: 'Unsupported OAuth provider' });
        return true;
      }
      const redirectPath = sanitizeRedirectPath(parsedUrl.searchParams.get('redirect'));
      const wantsJson = parsedUrl.searchParams.get('format') === 'json';
      const baseUrl = getAppBaseUrl(req);
      const callbackUri = `${baseUrl}/api/auth/oauth/${provider}/callback`;

      const clientId =
        provider === 'google'
          ? process.env.GOOGLE_CLIENT_ID
          : provider === 'github'
          ? process.env.GITHUB_CLIENT_ID
          : process.env.DISCORD_CLIENT_ID;

      const state = signJwt({ provider, redirectPath, sandbox: !clientId }, DEV_JWT_SECRET, 600);

      if (!clientId) {
        const sandboxPath = `/api/auth/oauth/${provider}/callback?code=${encodeURIComponent(`sandbox_${provider}`)}&state=${encodeURIComponent(state)}`;
        if (wantsJson) {
          sendJson(res, 200, { mode: 'sandbox', sandboxCallbackUrl: `${sandboxPath}&format=json` });
          return true;
        }
        res.statusCode = 302;
        res.setHeader('Location', sandboxPath);
        res.end();
        return true;
      }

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
        sendJson(res, 200, { mode: 'oauth', url: authUrl });
        return true;
      }
      res.statusCode = 302;
      res.setHeader('Location', authUrl);
      res.end();
      return true;
    }

    if (
      pathname.startsWith('/api/auth/oauth/') &&
      (pathname.endsWith('/callback') || pathname.endsWith('/callback/')) &&
      method === 'GET'
    ) {
      const cleanPath = pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
      const provider = cleanPath.slice('/api/auth/oauth/'.length, -'/callback'.length).toLowerCase();
      if (provider !== 'google' && provider !== 'github' && provider !== 'discord') {
        sendJson(res, 400, { error: 'Unsupported OAuth provider' });
        return true;
      }
      const wantsJson = parsedUrl.searchParams.get('format') === 'json';
      const code = parsedUrl.searchParams.get('code') || '';
      const stateRaw = parsedUrl.searchParams.get('state') || '';
      const statePayload = verifyJwt(stateRaw, DEV_JWT_SECRET);

      if (!statePayload || statePayload.provider !== provider) {
        if (wantsJson) {
          sendJson(res, 400, { error: 'Invalid or expired OAuth state' });
          return true;
        }
        sendHtml(res, 400, renderOAuthPopupCallbackHtml({ ok: false, error: 'Invalid or expired OAuth state' }));
        return true;
      }

      const redirectPath = sanitizeRedirectPath(
        typeof statePayload.redirectPath === 'string' ? statePayload.redirectPath : '/purchases'
      );

      let email = '';
      let displayName = '';

      if (statePayload.sandbox === true && code.startsWith('sandbox_')) {
        email = `${provider}.creator@zenxusbay.dev`;
        displayName = `${provider[0].toUpperCase()}${provider.slice(1)} Creator`;
      } else {
        const baseUrl = getAppBaseUrl(req);
        const callbackUri = `${baseUrl}/api/auth/oauth/${provider}/callback`;
        try {
          if (provider === 'google') {
            const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
              method: 'POST',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body: new URLSearchParams({
                code,
                client_id: process.env.GOOGLE_CLIENT_ID || '',
                client_secret: process.env.GOOGLE_CLIENT_SECRET || '',
                redirect_uri: callbackUri,
                grant_type: 'authorization_code',
              }),
            });
            const tokenData = (await tokenRes.json()) as { access_token?: string };
            if (!tokenData.access_token) throw new Error('Google token exchange failed');
            const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
              headers: { Authorization: `Bearer ${tokenData.access_token}` },
            });
            const profile = (await userRes.json()) as { email?: string; email_verified?: boolean; name?: string };
            if (!profile.email || profile.email_verified === false) {
              throw new Error('Verified Google email required');
            }
            email = profile.email;
            displayName = profile.name || '';
          } else if (provider === 'github') {
            const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
              method: 'POST',
              headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
              body: JSON.stringify({
                client_id: process.env.GITHUB_CLIENT_ID || '',
                client_secret: process.env.GITHUB_CLIENT_SECRET || '',
                code,
                redirect_uri: callbackUri,
              }),
            });
            const tokenData = (await tokenRes.json()) as { access_token?: string };
            if (!tokenData.access_token) throw new Error('GitHub token exchange failed');
            const [userRes, emailsRes] = await Promise.all([
              fetch('https://api.github.com/user', {
                headers: {
                  Authorization: `Bearer ${tokenData.access_token}`,
                  'User-Agent': 'ZenxusBay-Auth',
                },
              }),
              fetch('https://api.github.com/user/emails', {
                headers: {
                  Authorization: `Bearer ${tokenData.access_token}`,
                  'User-Agent': 'ZenxusBay-Auth',
                },
              }),
            ]);
            const profile = (await userRes.json()) as { name?: string; login?: string; email?: string };
            const emails = (await emailsRes.json()) as Array<{ email: string; primary?: boolean; verified?: boolean }>;
            const primaryVerified =
              (Array.isArray(emails) &&
                (emails.find((e) => e.primary && e.verified) || emails.find((e) => e.verified))) ||
              null;
            email = primaryVerified?.email || profile.email || '';
            displayName = profile.name || profile.login || '';
          } else {
            const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
              method: 'POST',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body: new URLSearchParams({
                client_id: process.env.DISCORD_CLIENT_ID || '',
                client_secret: process.env.DISCORD_CLIENT_SECRET || '',
                grant_type: 'authorization_code',
                code,
                redirect_uri: callbackUri,
              }),
            });
            const tokenData = (await tokenRes.json()) as { access_token?: string };
            if (!tokenData.access_token) throw new Error('Discord token exchange failed');
            const userRes = await fetch('https://discord.com/api/users/@me', {
              headers: { Authorization: `Bearer ${tokenData.access_token}` },
            });
            const profile = (await userRes.json()) as { email?: string; verified?: boolean; global_name?: string; username?: string };
            if (!profile.email || profile.verified === false) {
              throw new Error('Verified Discord email required');
            }
            email = profile.email;
            displayName = profile.global_name || profile.username || '';
          }
        } catch (oauthErr) {
          const msg = oauthErr instanceof Error ? oauthErr.message : 'OAuth verification failed';
          if (wantsJson) {
            sendJson(res, 401, { error: msg });
            return true;
          }
          sendHtml(res, 401, renderOAuthPopupCallbackHtml({ ok: false, error: msg }));
          return true;
        }
      }

      const result = findOrCreateOAuthUserInStore(
        store,
        { provider, email, displayName },
        DEV_JWT_SECRET
      );
      if (result.status !== 200) {
        if (wantsJson) {
          sendJson(res, result.status, result.body);
          return true;
        }
        sendHtml(
          res,
          result.status,
          renderOAuthPopupCallbackHtml({ ok: false, error: String(result.body.error || 'Auth failed') })
        );
        return true;
      }

      if (wantsJson) {
        sendJson(res, 200, { ...result.body, redirectPath });
        return true;
      }
      sendHtml(
        res,
        200,
        renderOAuthPopupCallbackHtml({
          ok: true,
          token: String(result.body.token || ''),
          redirectPath,
        })
      );
      return true;
    }

    if (pathname === '/api/auth/telegram' && method === 'POST') {
      const body = await readJsonBody(req);
      const botToken = process.env.TELEGRAM_BOT_TOKEN || '';
      const result = await loginWithTelegramInStore(store, body, botToken, DEV_JWT_SECRET, {
        allowSandbox: !botToken,
      });
      sendJson(res, result.status, result.body);
      return true;
    }

    if (pathname === '/api/auth/wallet/nonce' && method === 'POST') {
      const body = await readJsonBody(req);
      const domain = String(req.headers['x-forwarded-host'] || req.headers.host || MARKETPLACE_DOMAIN);
      const result = createWalletNonceInStore(store, String(body.walletAddress || body.address || ''), domain);
      sendJson(res, result.status, result.body);
      return true;
    }

    if (pathname === '/api/auth/wallet/verify' && method === 'POST') {
      const body = await readJsonBody(req);
      const result = verifyWalletSignatureInStore(
        store,
        {
          walletAddress: String(body.walletAddress || body.address || ''),
          nonce: String(body.nonce || ''),
          signature: String(body.signature || ''),
        },
        DEV_JWT_SECRET
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    if (pathname === '/api/auth/login-password' && method === 'POST') {
      const body = await readJsonBody(req);
      const result = await loginWithPasswordInStore(
        store,
        {
          identifier: String(body.identifier || ''),
          password: String(body.password || ''),
        },
        DEV_JWT_SECRET
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    if (pathname === '/api/auth/verify-2fa' && method === 'POST') {
      const body = await readJsonBody(req);
      const result = await verify2faLoginInStore(
        store,
        {
          tempToken: String(body.tempToken || ''),
          code: String(body.code || ''),
        },
        DEV_JWT_SECRET
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    if (pathname === '/api/auth/security/link-email' && method === 'POST') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      const body = await readJsonBody(req);
      const result = linkEmailInStore(store, auth.user.id, String(body.email || ''));
      sendJson(res, result.status, result.body);
      return true;
    }

    if (pathname === '/api/auth/security/set-password' && method === 'POST') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      const body = await readJsonBody(req);
      const result = await setPasswordInStore(store, auth.user.id, {
        currentPassword: typeof body.currentPassword === 'string' ? body.currentPassword : undefined,
        newPassword: typeof body.newPassword === 'string' ? body.newPassword : '',
        email: typeof body.email === 'string' ? body.email : undefined,
      });
      sendJson(res, result.status, result.body);
      return true;
    }

    if (pathname === '/api/auth/security/2fa/setup' && method === 'POST') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      const result = setup2faInStore(store, auth.user.id);
      sendJson(res, result.status, result.body);
      return true;
    }

    if (pathname === '/api/auth/security/2fa/confirm' && method === 'POST') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      const body = await readJsonBody(req);
      const result = await confirm2faInStore(store, auth.user.id, String(body.code || ''));
      sendJson(res, result.status, result.body);
      return true;
    }

    if (pathname === '/api/auth/security/2fa/disable' && method === 'POST') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      const body = await readJsonBody(req);
      const result = await disable2faInStore(store, auth.user.id, String(body.code || ''));
      sendJson(res, result.status, result.body);
      return true;
    }

    // 3b. Store Builder Public & Authenticated APIs
    if (pathname === '/api/stores' && method === 'GET') {
      sendJson(res, 200, { stores: listPublicStoresInStore(store) });
      return true;
    }

    if (pathname === '/api/stores/check-slug' && method === 'GET') {
      const slug = parsedUrl.searchParams.get('slug') || '';
      const auth = authenticateRequest(req);
      sendJson(res, 200, checkStoreSlugInStore(store, slug, auth?.user.id));
      return true;
    }

    if (pathname === '/api/stores' && method === 'POST') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized: sign in first' });
        return true;
      }
      const body = await readJsonBody(req);
      const result = createStoreInStore(
        store,
        auth.user.id,
        body as Parameters<typeof createStoreInStore>[2]
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    if (pathname.startsWith('/api/stores/') && method === 'GET') {
      const slugOrHost = decodeURIComponent(pathname.replace('/api/stores/', ''));
      const auth = authenticateRequest(req);
      const result = getStoreBySlugOrHostInStore(store, slugOrHost, auth?.user.id);
      sendJson(res, result.status, result.body);
      return true;
    }

    // 4. Products list (published only) & product detail
    if (pathname === '/api/products' && method === 'GET') {
      sendJson(res, 200, { products: getPublishedProductsFromStore(store) });
      return true;
    }

    if (pathname.startsWith('/api/products/') && method === 'GET') {
      const id = decodeURIComponent(pathname.replace('/api/products/', ''));
      const auth = authenticateRequest(req);
      const detail = getProductDetailFromStore(store, id, auth);
      sendJson(res, detail.status, detail.body);
      return true;
    }

    // 5. Create product (Seller JWT required)
    if (pathname === '/api/products' && method === 'POST') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized: sign in first' });
        return true;
      }
      if (!auth.seller) {
        sendJson(res, 403, { error: 'Forbidden: complete vendor onboarding first' });
        return true;
      }
      const body = await readJsonBody(req);
      const result = createProductInStore(
        store,
        auth.seller,
        body as Parameters<typeof createProductInStore>[2]
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    // 5b. Update product / Release new version (Seller JWT + ownership required)
    if (pathname.startsWith('/api/products/') && method === 'PATCH') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      if (!auth.seller) {
        sendJson(res, 403, { error: 'Forbidden: vendor access required' });
        return true;
      }
      const id = decodeURIComponent(pathname.replace('/api/products/', ''));
      const body = await readJsonBody(req);
      const result = updateProductInStore(
        store,
        id,
        auth.seller,
        body as Parameters<typeof updateProductInStore>[3]
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    // 6. Delete / Soft-delete product (Seller JWT + ownership required)
    if (pathname.startsWith('/api/products/') && method === 'DELETE') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      if (!auth.seller) {
        sendJson(res, 403, { error: 'Forbidden: vendor access required' });
        return true;
      }
      const id = decodeURIComponent(pathname.replace('/api/products/', ''));
      const result = deleteProductInStore(store, id, auth.seller.id);
      if (!result.ok) {
        sendJson(res, 404, { error: 'Product not found or access denied' });
        return true;
      }
      sendJson(res, 200, { success: true, archived: result.archived, deleted: result.deleted });
      return true;
    }

    // 7. Upload URL (Seller JWT required + storage quota check)
    if (pathname === '/api/upload-url' && method === 'POST') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      if (!auth.seller) {
        sendJson(res, 403, { error: 'Forbidden: complete vendor onboarding first' });
        return true;
      }
      const body = await readJsonBody(req);
      const fileSizeBytes = Number(body.fileSizeBytes || body.fileSize || 0);
      if (Number.isFinite(fileSizeBytes) && fileSizeBytes > 0) {
        const quotaCheck = checkSellerStorageQuotaInStore(
          store,
          auth.seller,
          fileSizeBytes,
          typeof body.replacingProductId === 'string' ? body.replacingProductId : undefined
        );
        if (!quotaCheck.ok) {
          sendJson(res, quotaCheck.status, quotaCheck.body);
          return true;
        }
      }
      const fileName = String(body.fileName || 'package.zip');
      const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
      const fileKey = `products/${auth.seller.id}/${Date.now()}_${safeName}`;
      const replacingId =
        typeof body.replacingProductId === 'string' && body.replacingProductId.trim()
          ? body.replacingProductId.trim()
          : '';
      const uploadUrl = `/api/mock-b2-upload/${encodeURIComponent(fileKey)}${
        replacingId ? `?replacingProductId=${encodeURIComponent(replacingId)}` : ''
      }`;
      sendJson(res, 200, {
        uploadUrl,
        fileKey,
      });
      return true;
    }

    // 7b. PUT file upload receiver (enforces max file size and seller storage quota)
    if (pathname.startsWith('/api/mock-b2-upload/') && method === 'PUT') {
      const fileKey = decodeURIComponent(pathname.replace('/api/mock-b2-upload/', ''));
      const replacingProductId =
        parsedUrl.searchParams.get('replacingProductId')?.trim() || undefined;
      const buf = await readRawBody(req);
      if (buf.byteLength <= 0) {
        sendJson(res, 400, { error: 'Uploaded file cannot be empty' });
        return true;
      }
      if (buf.byteLength > MAX_UPLOAD_BYTES) {
        sendJson(res, 413, { error: 'Uploaded file exceeds the 500 MB limit' });
        return true;
      }
      const keyParts = fileKey.split('/');
      const keySellerId = keyParts[0] === 'products' ? keyParts[1] : '';
      const keySeller = keySellerId ? store.sellers.get(keySellerId) : undefined;
      if (keySeller) {
        const quotaCheck = checkSellerStorageQuotaInStore(
          store,
          keySeller,
          buf.byteLength,
          replacingProductId
        );
        if (!quotaCheck.ok) {
          sendJson(res, quotaCheck.status, quotaCheck.body);
          return true;
        }
      }
      const fileName = keyParts.pop() || 'package.zip';
      store.uploadedFiles.set(fileKey, { fileName, content: buf });
      res.statusCode = 200;
      res.end('OK');
      return true;
    }

    // 7c. Promo code validation
    if (pathname === '/api/promos/validate' && method === 'POST') {
      const body = await readJsonBody(req);
      const result = validatePromoEndpointInStore(
        store,
        body as Parameters<typeof validatePromoEndpointInStore>[1]
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    // 8. Create payment
    if (pathname === '/api/create-payment' && method === 'POST') {
      const body = await readJsonBody(req);
      const result = createPaymentInStore(
        store,
        body as Parameters<typeof createPaymentInStore>[1]
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    // 9. Sandbox confirmation helper (Dev only: simulates NOWPayments IPN statuses)
    if (pathname === '/api/sandbox/confirm-order' && method === 'POST') {
      const body = await readJsonBody(req);
      const orderId = String(body.order_id || '');
      const accessToken = String(body.token || '');
      const nextStatus = String(body.status || 'finished') as Parameters<typeof settleTransaction>[2];
      const tx = findTransaction(store, orderId);
      if (!tx || tx.accessToken !== accessToken) {
        sendJson(res, 403, { error: 'Invalid order or access token' });
        return true;
      }
      const settled = settleTransaction(store, orderId, nextStatus);
      sendJson(res, settled.status, settled.body);
      return true;
    }

    // 10. Order status
    if (pathname === '/api/order-status' && method === 'GET') {
      const orderId = parsedUrl.searchParams.get('order_id') || '';
      const accessToken = parsedUrl.searchParams.get('token') || '';
      if (!orderId) {
        sendJson(res, 400, { error: 'order_id is required' });
        return true;
      }
      const tx = findTransaction(store, orderId);
      if (!tx) {
        sendJson(res, 404, { error: 'Order not found' });
        return true;
      }

      const hasToken = Boolean(accessToken && accessToken === tx.accessToken);
      const auth = hasToken ? null : authenticateRequest(req);
      const hasJwtMatch = Boolean(
        auth && auth.user.email && auth.user.email.toLowerCase() === tx.buyerEmail.toLowerCase()
      );
      if (!hasToken && !hasJwtMatch) {
        sendJson(res, 403, { error: 'Forbidden: valid access token or buyer authentication required' });
        return true;
      }

      const product = store.products.find((p) => p.id === tx.productId);
      const receiptBase = {
        status: tx.status,
        order_id: tx.orderId,
        pay_currency: tx.payCurrency || null,
        product_id: tx.productId,
        product_title: product?.title || 'Digital Asset',
        product_version: product?.version || 'v1.0.0',
        total_usd: centsToUsd(tx.totalCents),
        tier_name: tx.tierName || null,
        promo_code: tx.promoCode || null,
        discount_usd: tx.discountCents ? centsToUsd(tx.discountCents) : 0,
        payment_mode: tx.paymentMode || 'platform_escrow',
        buyer_email_masked: maskEmail(tx.buyerEmail),
        created_at: tx.createdAt,
        paid_at: tx.paidAt || null,
      };
      if (tx.status === 'finished') {
        sendJson(res, 200, {
          ...receiptBase,
          file_name: product?.fileInfo.fileName || 'archive.zip',
          delivery_type: product?.deliveryType || 'both',
          license_key: tx.licenseKey || null,
          download_url: tx.downloadToken ? `/api/downloads/${tx.downloadToken}` : null,
          versions: getOrderVersionsInStore(store, tx),
        });
        return true;
      }
      sendJson(res, 200, receiptBase);
      return true;
    }

    // 10b. Download archived product version for finished order
    if (
      pathname.startsWith('/api/orders/') &&
      pathname.includes('/versions/') &&
      pathname.endsWith('/download') &&
      method === 'GET'
    ) {
      const rest = pathname.slice('/api/orders/'.length, -'/download'.length);
      const parts = rest.split('/versions/');
      if (parts.length !== 2) {
        sendJson(res, 404, { error: 'Version route not found' });
        return true;
      }
      const orderId = decodeURIComponent(parts[0]);
      const versionId = decodeURIComponent(parts[1]);
      const tx = findTransaction(store, orderId);
      if (!tx) {
        sendJson(res, 404, { error: 'Order not found' });
        return true;
      }
      const accessToken = parsedUrl.searchParams.get('token') || '';
      const hasToken = Boolean(accessToken && accessToken === tx.accessToken);
      const auth = hasToken ? null : authenticateRequest(req);
      const hasJwtMatch = Boolean(
        auth && auth.user.email && auth.user.email.toLowerCase() === tx.buyerEmail.toLowerCase()
      );
      if (!hasToken && !hasJwtMatch) {
        sendJson(res, 403, { error: 'Forbidden: valid access token or buyer authentication required' });
        return true;
      }
      if (tx.status !== 'finished') {
        sendJson(res, 403, { error: 'Order is not paid yet' });
        return true;
      }
      const ver = store.productVersions.find(
        (v) => v.id === versionId && v.productId === tx.productId
      );
      if (!ver) {
        sendJson(res, 404, { error: 'Product version not found' });
        return true;
      }
      const wantsJson =
        parsedUrl.searchParams.get('format') === 'json' ||
        String(req.headers.accept || '').includes('application/json');
      const downloadUrl = `/api/orders/${encodeURIComponent(tx.orderId)}/versions/${encodeURIComponent(ver.id)}/download?token=${encodeURIComponent(tx.accessToken)}`;
      if (wantsJson) {
        sendJson(res, 200, {
          version: ver.version,
          fileName: ver.fileName,
          fileSize: ver.fileSize,
          downloadUrl,
        });
        return true;
      }
      const uploaded = store.uploadedFiles.get(ver.b2FileKey);
      const content =
        uploaded?.content ||
        `NexusByte Archived Release\nOrder: ${tx.orderId}\nVersion: ${ver.version}\nFile: ${ver.fileName}\nLicense Key: ${tx.licenseKey || 'N/A'}\n`;
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${ver.fileName}"`);
      res.end(content);
      return true;
    }

    if (
      pathname.startsWith('/api/orders/') &&
      pathname.endsWith('/recreate-invoice') &&
      method === 'POST'
    ) {
      const orderId = decodeURIComponent(
        pathname.slice('/api/orders/'.length, -'/recreate-invoice'.length)
      );
      const body = await readJsonBody(req);
      const auth = authenticateRequest(req);
      const result = recreateOrderInvoiceInStore(store, orderId, {
        token: typeof body.token === 'string' ? body.token.trim() : undefined,
        email: auth?.user.email || undefined,
        payCurrency: typeof body.pay_currency === 'string' ? body.pay_currency : undefined,
      });
      sendJson(res, result.status, result.body);
      return true;
    }

    if (
      pathname.startsWith('/api/orders/') &&
      pathname.endsWith('/dispute') &&
      method === 'POST'
    ) {
      const orderId = decodeURIComponent(
        pathname.slice('/api/orders/'.length, -'/dispute'.length)
      );
      const body = await readJsonBody(req);
      const auth = authenticateRequest(req);
      const result = createOrderDisputeInStore(store, orderId, {
        token: typeof body.token === 'string' ? body.token.trim() : undefined,
        email: auth?.user.email || undefined,
        reason: typeof body.reason === 'string' ? body.reason : undefined,
        details: typeof body.details === 'string' ? body.details : undefined,
      });
      sendJson(res, result.status, result.body);
      return true;
    }

    // 11. Authenticated Buyer Orders
    if (pathname === '/api/orders/my' && method === 'GET') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized: sign in to view your purchases' });
        return true;
      }
      const orders: ReturnType<typeof toClientOrder>[] = [];
      const userEmail = auth.user.email ? auth.user.email.toLowerCase() : null;
      const visibleStatuses = new Set(['finished', 'partially_paid', 'expired', 'failed']);
      if (userEmail) {
        for (const tx of store.transactions.values()) {
          if (tx.buyerEmail === userEmail && visibleStatuses.has(tx.status)) {
            const product = store.products.find((p) => p.id === tx.productId);
            orders.push(toClientOrder(store, tx, product));
          }
        }
      }
      orders.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      sendJson(res, 200, {
        orders,
        emailLinked: Boolean(userEmail),
        hint: userEmail
          ? null
          : 'No email address is linked to this account yet. Link an email in Account & Security to access purchases delivered to your email.',
      });
      return true;
    }

    // 12. Download asset
    if (pathname.startsWith('/api/downloads/') && method === 'GET') {
      const token = decodeURIComponent(pathname.replace('/api/downloads/', ''));
      const tx = findTransaction(store, token);
      if (!tx || tx.status !== 'finished') {
        sendJson(res, 403, { error: 'Download token invalid or order unpaid' });
        return true;
      }
      const product = store.products.find((p) => p.id === tx.productId);
      const fileName = product?.fileInfo.fileName || 'nexusbyte-package.txt';
      const uploaded = product?.b2FileKey ? store.uploadedFiles.get(product.b2FileKey) : undefined;
      const content =
        uploaded?.content ||
        product?.downloadContentSample ||
        `NexusByte Verified Digital Delivery\nOrder: ${tx.orderId}\nVersion: ${product?.version || 'v1.0.0'}\nLicense Key: ${tx.licenseKey || 'N/A'}\n`;

      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      res.end(content);
      return true;
    }

    // 12b. Trust Layer: Verify License Key
    if (pathname === '/api/licenses/verify' && method === 'POST') {
      const body = await readJsonBody(req);
      const result = verifyLicenseKeyInStore(
        store,
        body as Parameters<typeof verifyLicenseKeyInStore>[1]
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    // 12c. Trust Layer: Create Review (JWT required)
    if (pathname === '/api/reviews' && method === 'POST') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized: sign in to leave a verified review' });
        return true;
      }
      if (!auth.user.email) {
        sendJson(res, 400, { error: 'Link an email address in Security settings to review orders' });
        return true;
      }
      const body = await readJsonBody(req);
      const result = createReviewInStore(
        store,
        auth.user.email,
        body as Parameters<typeof createReviewInStore>[2]
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    // 12d. Trust Layer: Report Product
    if (pathname === '/api/reports' && method === 'POST') {
      const auth = authenticateRequest(req);
      const body = await readJsonBody(req);
      const result = createReportInStore(store, {
        ...(body as Parameters<typeof createReportInStore>[1]),
        reporter_email: auth?.user.email ? auth.user.email : String(body.reporter_email || ''),
      });
      sendJson(res, result.status, result.body);
      return true;
    }

    // 13. Vendor onboarding
    if (pathname === '/api/vendor/onboarding' && method === 'POST') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      const body = await readJsonBody(req);
      const result = onboardSellerInStore(
        store,
        auth.user.id,
        String(body.display_name || ''),
        String(body.wallet_address || '')
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    // 13b. Vendor products (including pending_review / rejected / draft)
    if (pathname === '/api/vendor/products' && method === 'GET') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      if (!auth.seller) {
        sendJson(res, 403, { error: 'Complete vendor onboarding first' });
        return true;
      }
      sendJson(res, 200, { products: getVendorProductsFromStore(store, auth.seller.id) });
      return true;
    }

    if (
      pathname.startsWith('/api/vendor/products/') &&
      pathname.endsWith('/keys') &&
      method === 'GET'
    ) {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      if (!auth.seller) {
        sendJson(res, 403, { error: 'Complete vendor onboarding first' });
        return true;
      }
      const id = decodeURIComponent(pathname.slice('/api/vendor/products/'.length, -'/keys'.length));
      const result = getVendorProductKeysInStore(store, id, auth.seller.id);
      sendJson(res, result.status, result.body);
      return true;
    }

    if (
      pathname.startsWith('/api/vendor/products/') &&
      pathname.endsWith('/keys/import') &&
      method === 'POST'
    ) {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      if (!auth.seller) {
        sendJson(res, 403, { error: 'Complete vendor onboarding first' });
        return true;
      }
      const id = decodeURIComponent(
        pathname.slice('/api/vendor/products/'.length, -'/keys/import'.length)
      );
      const body = await readJsonBody(req);
      const result = importVendorProductKeysInStore(store, id, auth.seller.id, {
        keys: Array.isArray(body.keys)
          ? (body.keys as string[])
          : typeof body.keys === 'string'
          ? body.keys
          : undefined,
        maxActivations: typeof body.maxActivations === 'number' ? body.maxActivations : undefined,
      });
      sendJson(res, result.status, result.body);
      return true;
    }

    if (
      pathname.startsWith('/api/vendor/keys/') &&
      pathname.endsWith('/revoke') &&
      method === 'POST'
    ) {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      if (!auth.seller) {
        sendJson(res, 403, { error: 'Complete vendor onboarding first' });
        return true;
      }
      const keyId = decodeURIComponent(pathname.slice('/api/vendor/keys/'.length, -'/revoke'.length));
      const result = revokeVendorKeyInStore(store, keyId, auth.seller.id);
      sendJson(res, result.status, result.body);
      return true;
    }

    if (
      pathname.startsWith('/api/vendor/keys/') &&
      pathname.endsWith('/reset') &&
      method === 'POST'
    ) {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      if (!auth.seller) {
        sendJson(res, 403, { error: 'Complete vendor onboarding first' });
        return true;
      }
      const keyId = decodeURIComponent(pathname.slice('/api/vendor/keys/'.length, -'/reset'.length));
      const result = resetVendorKeyActivationsInStore(store, keyId, auth.seller.id);
      sendJson(res, result.status, result.body);
      return true;
    }

    // 13c. Vendor Promo Codes & Orders CSV Export
    if (pathname === '/api/vendor/promos' && method === 'GET') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      if (!auth.seller) {
        sendJson(res, 403, { error: 'Complete vendor onboarding first' });
        return true;
      }
      sendJson(res, 200, { promos: getVendorPromosInStore(store, auth.seller.id) });
      return true;
    }

    if (pathname === '/api/vendor/promos' && method === 'POST') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      if (!auth.seller) {
        sendJson(res, 403, { error: 'Complete vendor onboarding first' });
        return true;
      }
      const body = await readJsonBody(req);
      const result = createVendorPromoInStore(
        store,
        auth.seller.id,
        body as Parameters<typeof createVendorPromoInStore>[2]
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    if (pathname.startsWith('/api/vendor/promos/') && method === 'DELETE') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      if (!auth.seller) {
        sendJson(res, 403, { error: 'Complete vendor onboarding first' });
        return true;
      }
      const promoId = decodeURIComponent(pathname.slice('/api/vendor/promos/'.length));
      const result = deleteVendorPromoInStore(store, auth.seller.id, promoId);
      sendJson(res, result.status, result.body);
      return true;
    }

    if (pathname === '/api/vendor/export/orders.csv' && method === 'GET') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      if (!auth.seller) {
        sendJson(res, 403, { error: 'Complete vendor onboarding first' });
        return true;
      }
      const csv = getVendorOrdersCsvInStore(store, auth.seller.id);
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="zenxusbay-orders.csv"');
      res.setHeader('Cache-Control', 'no-store');
      res.end(csv);
      return true;
    }

    // 13d. Vendor Storefront Builder & Visibility/Domain Controls
    if (pathname === '/api/vendor/store' && method === 'GET') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      const ownedStore = findStoreByOwner(store, auth.user.id);
      sendJson(res, 200, { store: ownedStore ? formatStoreRecord(ownedStore) : null });
      return true;
    }

    if (pathname === '/api/vendor/store/draft-preview' && method === 'GET') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      const ownedStore = findStoreByOwner(store, auth.user.id);
      if (!ownedStore) {
        sendJson(res, 404, { error: 'Create your storefront first' });
        return true;
      }
      const expiresInSec = 900;
      const token = signJwt(
        {
          sub: ownedStore.ownerId,
          role: auth.user.role,
          slug: ownedStore.slug,
          purpose: 'storefront_draft_preview',
        },
        DEV_JWT_SECRET,
        expiresInSec
      );
      sendJson(res, 200, {
        success: true,
        slug: ownedStore.slug,
        token,
        expiresInSec,
        previewUrl: `/s/${encodeURIComponent(ownedStore.slug)}?preview=draft&token=${encodeURIComponent(token)}`,
      });
      return true;
    }

    if (pathname === '/api/vendor/store' && method === 'PATCH') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      const body = await readJsonBody(req);
      const result = updateVendorStoreInStore(
        store,
        auth.user.id,
        body as Parameters<typeof updateVendorStoreInStore>[2]
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    if (pathname === '/api/vendor/store/verify-dns' && method === 'POST') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      const body = await readJsonBody(req);
      const result = verifyVendorStoreDnsInStore(
        store,
        auth.user.id,
        typeof body.domain === 'string' ? body.domain : undefined
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    // 14. Vendor stats (JWT + Seller required)
    if (pathname === '/api/vendor/stats' && method === 'GET') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      if (!auth.seller) {
        sendJson(res, 403, { error: 'Complete vendor onboarding first' });
        return true;
      }
      sendJson(res, 200, getVendorStatsFromStore(store, auth.seller));
      return true;
    }

    // 14b. Vendor Billing Plans, Prepaid Credits & Storage Packs
    if (pathname === '/api/vendor/billing' && method === 'GET') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      const result = getVendorBillingSummaryInStore(store, auth.user.id);
      sendJson(res, result.status, result.body);
      return true;
    }

    if (pathname === '/api/vendor/billing/pro-invoice' && method === 'POST') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      const body = await readJsonBody(req);
      const result = createProPlanInvoiceInStore(
        store,
        auth.user.id,
        body.interval === 'yearly' ? 'yearly' : 'monthly'
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    if (pathname === '/api/vendor/billing/credits-invoice' && method === 'POST') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      const body = await readJsonBody(req);
      const result = createCreditsTopupInvoiceInStore(
        store,
        auth.user.id,
        Number(body.amountUSD ?? body.amountCents ?? 0),
        body.amountUSD === undefined
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    if (pathname === '/api/vendor/billing/confirm-invoice' && method === 'POST') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      const body = await readJsonBody(req);
      const result = confirmBillingInvoiceInStore(
        store,
        String(body.invoiceId || body.invoice_id || ''),
        auth.user.id
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    if (pathname === '/api/vendor/billing/transfer-credits' && method === 'POST') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      const body = await readJsonBody(req);
      const result = transferEarningsToCreditsInStore(
        store,
        auth.user.id,
        Number(body.amountUSD ?? body.amountCents ?? 0),
        body.amountUSD === undefined
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    if (pathname === '/api/vendor/billing/storage-pack' && method === 'POST') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      const body = await readJsonBody(req);
      const result = buyExtraStoragePackInStore(store, auth.user.id, Number(body.packs ?? 1));
      sendJson(res, result.status, result.body);
      return true;
    }

    // 14c. Direct Store Gateway Webhooks (BYOG)
    if (pathname.startsWith('/api/webhooks/') && method === 'POST') {
      const segments = pathname.slice('/api/webhooks/'.length).split('/').filter(Boolean);
      if (segments.length !== 2) {
        sendJson(res, 400, { error: 'Expected /api/webhooks/:gateway/:storeSlug' });
        return true;
      }
      const [gateway, storeSlug] = segments.map((s) => decodeURIComponent(s));
      const rawBody = (await readRawBody(req)).toString('utf8');
      let parsedBody: Record<string, unknown> = {};
      if (rawBody.trim()) {
        try {
          parsedBody = JSON.parse(rawBody) as Record<string, unknown>;
        } catch {
          sendJson(res, 400, { error: 'Invalid JSON webhook body' });
          return true;
        }
      }
      const result = handleStoreWebhookInStore(
        store,
        gateway,
        storeSlug,
        rawBody,
        req.headers as Record<string, string | string[] | undefined>,
        parsedBody
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    // 15. Withdraw & Retry Verify
    if (pathname === '/api/withdraw' && method === 'POST') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      if (!auth.seller) {
        sendJson(res, 403, { error: 'Complete vendor onboarding first' });
        return true;
      }
      const body = await readJsonBody(req);
      const result = await withdrawWith2faInStore(
        store,
        auth.seller,
        Number(body.amount_to_withdraw),
        typeof body.totp_code === 'string' ? body.totp_code : undefined
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    if (
      pathname.startsWith('/api/withdraw/') &&
      pathname.endsWith('/retry-verify') &&
      method === 'POST'
    ) {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      const id = decodeURIComponent(
        pathname.slice('/api/withdraw/'.length, -'/retry-verify'.length)
      );
      const result = retryWithdrawVerifyInStore(store, id, {
        sellerId: auth.seller?.id,
        isAdmin: auth.user.role === 'admin',
      });
      sendJson(res, result.status, result.body);
      return true;
    }

    // 16. Admin Moderation, Audit & Monitoring Endpoints
    if (pathname === '/api/admin/overview' && method === 'GET') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      if (auth.user.role !== 'admin') {
        sendJson(res, 403, { error: 'Forbidden: admin access required' });
        return true;
      }
      sendJson(res, 200, getAdminOverviewFromStore(store));
      return true;
    }

    if (pathname === '/api/admin/monitoring' && method === 'GET') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      if (auth.user.role !== 'admin') {
        sendJson(res, 403, { error: 'Forbidden: admin access required' });
        return true;
      }
      sendJson(res, 200, getAdminMonitoringFromStore(store));
      return true;
    }

    if (
      pathname.startsWith('/api/admin/products/') &&
      pathname.endsWith('/moderate') &&
      method === 'POST'
    ) {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      if (auth.user.role !== 'admin') {
        sendJson(res, 403, { error: 'Forbidden: admin access required' });
        return true;
      }
      const id = decodeURIComponent(
        pathname.slice('/api/admin/products/'.length, -'/moderate'.length)
      );
      const body = await readJsonBody(req);
      const result = moderateProductInStore(
        store,
        id,
        String(body.action || ''),
        typeof body.reason === 'string' ? body.reason : undefined,
        auth.user.id
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    if (
      pathname.startsWith('/api/admin/sellers/') &&
      pathname.endsWith('/trust') &&
      method === 'POST'
    ) {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      if (auth.user.role !== 'admin') {
        sendJson(res, 403, { error: 'Forbidden: admin access required' });
        return true;
      }
      const id = decodeURIComponent(
        pathname.slice('/api/admin/sellers/'.length, -'/trust'.length)
      );
      const body = await readJsonBody(req);
      const result = setSellerTrustInStore(store, id, Boolean(body.is_trusted), auth.user.id);
      sendJson(res, result.status, result.body);
      return true;
    }

    if (
      pathname.startsWith('/api/admin/reports/') &&
      pathname.endsWith('/resolve') &&
      method === 'POST'
    ) {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      if (auth.user.role !== 'admin') {
        sendJson(res, 403, { error: 'Forbidden: admin access required' });
        return true;
      }
      const id = decodeURIComponent(
        pathname.slice('/api/admin/reports/'.length, -'/resolve'.length)
      );
      const body = await readJsonBody(req);
      const notes =
        typeof body.resolutionNotes === 'string'
          ? body.resolutionNotes
          : typeof body.resolution_notes === 'string'
          ? body.resolution_notes
          : undefined;
      const result = resolveReportInStore(
        store,
        id,
        String(body.status || ''),
        notes,
        auth.user.id
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    if (
      pathname.startsWith('/api/admin/orders/') &&
      pathname.endsWith('/resolve') &&
      method === 'POST'
    ) {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      if (auth.user.role !== 'admin') {
        sendJson(res, 403, { error: 'Forbidden: admin access required' });
        return true;
      }
      const id = decodeURIComponent(
        pathname.slice('/api/admin/orders/'.length, -'/resolve'.length)
      );
      const body = await readJsonBody(req);
      const result = resolveOrderInStore(
        store,
        id,
        String(body.action || ''),
        typeof body.note === 'string' ? body.note : undefined,
        auth.user.id
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    if (
      pathname.startsWith('/api/admin/withdrawals/') &&
      pathname.endsWith('/resolve') &&
      method === 'POST'
    ) {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      if (auth.user.role !== 'admin') {
        sendJson(res, 403, { error: 'Forbidden: admin access required' });
        return true;
      }
      const id = decodeURIComponent(
        pathname.slice('/api/admin/withdrawals/'.length, -'/resolve'.length)
      );
      const body = await readJsonBody(req);
      const result = resolveWithdrawalInStore(store, id, String(body.action || ''), {
        batchId: typeof body.batchId === 'string' ? body.batchId : undefined,
        note: typeof body.note === 'string' ? body.note : undefined,
        adminId: auth.user.id,
      });
      sendJson(res, result.status, result.body);
      return true;
    }

    sendJson(res, 404, { error: 'Endpoint Not Found' });
    return true;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    recordMonitoringEventInStore(store, 'http_5xx', 'error', pathname, message);
    sendJson(res, 500, { error: 'Internal Server Error', details: message });
    return true;
  }
}

export function nexusbyteApiPlugin(): Plugin {
  return {
    name: 'nexusbyte-api-middleware',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const rawUrl = req.url || '/';
        if (
          rawUrl.startsWith('/@') ||
          rawUrl.startsWith('/src/') ||
          rawUrl.startsWith('/node_modules/')
        ) {
          next();
          return;
        }
        handleApiRequest(req, res)
          .then((handled) => {
            if (!handled) next();
          })
          .catch((err) => {
            sendJson(res, 500, {
              error: 'Internal Server Error',
              details: err instanceof Error ? err.message : String(err),
            });
          });
      });
    },
  };
}

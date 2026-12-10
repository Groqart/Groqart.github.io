import type {
  AiMerchandisingAuditResult,
  AiProviderConfig,
  AiProviderId,
} from './types.ts';

export const BYOK_STORAGE_KEY = 'store-engine-byok-v1';

export function getAuthHeaders(): Record<string, string> {
  const token =
    typeof window !== 'undefined' && window.localStorage
      ? window.localStorage.getItem('nexusbyte_auth_token') || ''
      : '';
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export interface AiProviderMeta {
  id: AiProviderId;
  label: string;
  keyPlaceholder: string;
  docsHint: string;
  models: { id: string; label: string }[];
}

export const AI_PROVIDER_CATALOG: Record<AiProviderId, AiProviderMeta> = {
  gemini: {
    id: 'gemini',
    label: 'Google Gemini',
    keyPlaceholder: 'AIzaSy...',
    docsHint: 'Direct BYOK via Google Gemini API (or leave key blank to use Platform AI Credits via OpenRouter)',
    models: [
      { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (Fast & Tool Calling)' },
      { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro (Advanced Coding)' },
      { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash' },
    ],
  },
  openai: {
    id: 'openai',
    label: 'OpenAI',
    keyPlaceholder: 'sk-proj-...',
    docsHint: 'Direct BYOK via OpenAI Chat Completions API (or leave key blank for Platform AI Credits)',
    models: [
      { id: 'gpt-4.1', label: 'GPT-4.1' },
      { id: 'gpt-4.1-mini', label: 'GPT-4.1 Mini' },
      { id: 'gpt-4o', label: 'GPT-4o' },
      { id: 'o4-mini', label: 'o4-mini' },
    ],
  },
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic Claude',
    keyPlaceholder: 'sk-ant-api03-...',
    docsHint: 'Direct BYOK via Anthropic Messages API (or leave key blank for Platform AI Credits)',
    models: [
      { id: 'claude-sonnet-4-20250514', label: 'Claude Sonnet 4' },
      { id: 'claude-3-7-sonnet-20250219', label: 'Claude 3.7 Sonnet' },
      { id: 'claude-3-5-haiku-20241022', label: 'Claude 3.5 Haiku' },
    ],
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter',
    keyPlaceholder: 'sk-or-v1-...',
    docsHint: 'Multi-model routing via OpenRouter API (also powers Platform AI Credits when BYOK is empty)',
    models: [
      { id: 'anthropic/claude-sonnet-4', label: 'Claude Sonnet 4 (OpenRouter)' },
      { id: 'openai/gpt-4.1', label: 'GPT-4.1 (OpenRouter)' },
      { id: 'google/gemini-2.5-pro', label: 'Gemini 2.5 Pro (OpenRouter)' },
      { id: 'deepseek/deepseek-r1', label: 'DeepSeek R1 (OpenRouter)' },
    ],
  },
};

export function getDefaultAiProviderConfig(provider: AiProviderId = 'openrouter'): AiProviderConfig {
  return {
    provider,
    model: AI_PROVIDER_CATALOG[provider].models[0].id,
    apiKey: '',
  };
}

export function loadByokConfig(): AiProviderConfig {
  if (typeof window === 'undefined' || !window.localStorage) {
    return getDefaultAiProviderConfig('openrouter');
  }
  try {
    const raw = window.localStorage.getItem(BYOK_STORAGE_KEY);
    if (!raw) return getDefaultAiProviderConfig('openrouter');
    const parsed = JSON.parse(raw) as Partial<AiProviderConfig>;
    const provider: AiProviderId =
      parsed.provider && parsed.provider in AI_PROVIDER_CATALOG
        ? parsed.provider
        : 'openrouter';
    return {
      provider,
      model: parsed.model?.trim() || AI_PROVIDER_CATALOG[provider].models[0].id,
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      baseUrl: typeof parsed.baseUrl === 'string' ? parsed.baseUrl : undefined,
    };
  } catch {
    return getDefaultAiProviderConfig('openrouter');
  }
}

export function saveByokConfig(config: AiProviderConfig): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(BYOK_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage quota failures
  }
}

export function clearByokKey(current: AiProviderConfig): AiProviderConfig {
  const next: AiProviderConfig = { ...current, apiKey: '' };
  saveByokConfig(next);
  return next;
}

export interface UnifiedToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface UnifiedImageAttachment {
  mimeType: string;
  dataBase64: string;
}

export interface UnifiedChatMessage {
  role: 'user' | 'assistant' | 'tool';
  content: string;
  images?: UnifiedImageAttachment[];
  toolCallId?: string;
  toolName?: string;
}

export interface UnifiedAiRequest {
  systemPrompt?: string;
  messages: UnifiedChatMessage[];
  jsonSchema?: {
    name: string;
    schema: Record<string, unknown>;
  };
  tools?: UnifiedToolDefinition[];
  maxTokens?: number;
}

export interface UnifiedToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface UnifiedAiResponse {
  text: string;
  json?: unknown;
  toolCalls: UnifiedToolCall[];
  provider: AiProviderId;
  model: string;
  mode?: 'byok' | 'platform_credits';
  usedServerFallback?: boolean;
  billing?: {
    costCents?: number;
    remainingCreditsCents?: number;
    estimated?: boolean;
  };
}

export function extractJsonFromText(raw: string): unknown | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;

  try {
    return JSON.parse(trimmed);
  } catch {
    // Try fenced code block extraction
  }

  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch?.[1]) {
    try {
      return JSON.parse(fenceMatch[1].trim());
    } catch {
      // continue to brace matching
    }
  }

  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    try {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
    } catch {
      return undefined;
    }
  }

  return undefined;
}

export class AiInsufficientCreditsError extends Error {
  status = 402;
  code = 'INSUFFICIENT_CREDITS';
  constructor(message?: string) {
    super(
      message ||
        'Недостаточно предоплаченных AI-кредитов. Пополните баланс в кабинете продавца (/vendor?tab=payouts) или укажите свой ключ BYOK.',
    );
    this.name = 'AiInsufficientCreditsError';
  }
}

export function isInsufficientCreditsError(err: unknown): boolean {
  if (err instanceof AiInsufficientCreditsError) return true;
  if (err && typeof err === 'object') {
    const rec = err as { status?: unknown; code?: unknown };
    if (rec.status === 402 || rec.code === 'INSUFFICIENT_CREDITS') return true;
  }
  const msg = err instanceof Error ? err.message : String(err || '');
  return /402|insufficient[_\s]+(prepaid\s+)?(ai\s+)?credits|кредит/i.test(msg);
}

export async function callUnifiedAi(
  request: UnifiedAiRequest,
  config?: AiProviderConfig,
  options?: { storeSlug?: string; mode?: 'byok' | 'platform_credits' },
): Promise<UnifiedAiResponse> {
  const active = config ?? loadByokConfig();
  const hasUserKey = Boolean(active.apiKey.trim());
  const resolvedMode: 'byok' | 'platform_credits' =
    options?.mode ?? (hasUserKey ? 'byok' : 'platform_credits');

  if (resolvedMode === 'byok' && !hasUserKey) {
    throw new Error(
      `API key is required for ${AI_PROVIDER_CATALOG[active.provider].label} in BYOK mode. Enter your key or switch to Platform AI Credits.`,
    );
  }

  const slugFromUrl =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('slug') || ''
      : '';

  const res = await fetch('/builder/api/ai/complete', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
    },
    body: JSON.stringify({
      slug: options?.storeSlug || slugFromUrl || undefined,
      mode: resolvedMode,
      provider: resolvedMode === 'platform_credits' ? 'openrouter' : active.provider,
      model: active.model,
      apiKey: resolvedMode === 'byok' ? active.apiKey.trim() : '',
      baseUrl: active.baseUrl?.trim() || undefined,
      request,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 402) {
      throw new AiInsufficientCreditsError(data?.error);
    }
    throw new Error(data?.error || `AI request failed with status ${res.status}`);
  }

  return data as UnifiedAiResponse;
}

export async function testAiConnection(
  config: AiProviderConfig,
): Promise<{
  ok: boolean;
  provider: AiProviderId;
  model: string;
  reply: string;
  latencyMs: number;
  mode: 'byok' | 'platform_credits';
  usedServerFallback: boolean;
}> {
  const started = Date.now();
  const hasUserKey = Boolean(config.apiKey.trim());
  const mode: 'byok' | 'platform_credits' = hasUserKey ? 'byok' : 'platform_credits';
  const response = await callUnifiedAi(
    {
      systemPrompt: 'You are verifying an API connection. Reply concisely in one short sentence.',
      messages: [
        {
          role: 'user',
          content: 'Confirm connection OK and echo your active model role in under 12 words.',
        },
      ],
      maxTokens: 120,
    },
    config,
    { mode },
  );

  return {
    ok: true,
    provider: response.provider,
    model: response.model,
    reply: response.text || 'Connection verified.',
    latencyMs: Math.max(1, Date.now() - started),
    mode: response.mode ?? mode,
    usedServerFallback: Boolean(response.usedServerFallback || mode === 'platform_credits'),
  };
}

export interface MerchandisingAuditPayload {
  storeName: string;
  hero: { headline: string; subtitle: string; ctaLabel: string };
  dynamicRules: {
    sourceMode: string;
    categoryFilter: string;
    sortBy: string;
    hideOutOfStock: boolean;
    limit: number;
  };
  cards: {
    cardId: string;
    sku: string;
    title: string;
    category: string;
    price: number;
    compareAtPrice?: number;
    stock: number;
    preset: string;
    views: number;
    addToCartRate: number;
    revenue: number;
  }[];
  fullCatalog: {
    id: string;
    sku: string;
    title: string;
    category: string;
    price: number;
    compareAtPrice?: number;
    stock: number;
    views: number;
    addToCartRate: number;
    revenue: number;
  }[];
}

export const MERCHANDISING_AUDIT_JSON_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    heroSuggestion: {
      type: 'object',
      properties: {
        headline: { type: 'string' },
        subtitle: { type: 'string' },
        ctaLabel: { type: 'string' },
      },
      required: ['headline', 'subtitle', 'ctaLabel'],
    },
    cardRecommendations: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          cardId: { type: 'string' },
          skuTitle: { type: 'string' },
          recommendedPreset: {
            type: 'string',
            enum: ['minimal', 'marketplace', 'quick-order', 'editorial'],
          },
          enableBadge: { type: 'boolean' },
          moveToTop: { type: 'boolean' },
          replacementSkuId: { type: 'string' },
          replacementSkuTitle: { type: 'string' },
          reason: { type: 'string' },
        },
        required: [
          'cardId',
          'skuTitle',
          'recommendedPreset',
          'enableBadge',
          'moveToTop',
          'reason',
        ],
      },
    },
  },
  required: ['summary', 'heroSuggestion', 'cardRecommendations'],
};

export async function runMerchandisingAuditWithAi(
  payload: MerchandisingAuditPayload,
  config?: AiProviderConfig,
): Promise<{
  result: AiMerchandisingAuditResult;
  provider: AiProviderId;
  model: string;
  usedServerFallback?: boolean;
}> {
  const active = config ?? loadByokConfig();
  const reserveSkus = payload.fullCatalog.filter(
    (s) => !payload.cards.some((c) => c.sku.toLowerCase() === s.sku.toLowerCase()),
  );
  const prompt = [
    `You are a senior digital goods CRO & merchandising strategist reviewing "${payload.storeName}".`,
    `Hero: Headline="${payload.hero.headline}", Subtitle="${payload.hero.subtitle}", CTA="${payload.hero.ctaLabel}"`,
    `Grid: mode=${payload.dynamicRules.sourceMode}, category=${payload.dynamicRules.categoryFilter}, sort=${payload.dynamicRules.sortBy}, limit=${payload.dynamicRules.limit}`,
    `Current Product Cards:`,
    ...payload.cards.map(
      (c, idx) =>
        `${idx + 1}. [${c.cardId}] ${c.title} (${c.sku}) | $${c.price} | Preset: ${c.preset} | Views: ${c.views} | Conversion: ${c.addToCartRate}% | Rev: $${c.revenue}`,
    ),
    ...(reserveSkus.length > 0
      ? [
          `Reserve Catalog Products:`,
          ...reserveSkus.map(
            (s) =>
              `- [${s.id}] ${s.title} (${s.sku}) | $${s.price} | Conversion: ${s.addToCartRate}% | Rev: $${s.revenue}`,
          ),
        ]
      : []),
    `Return valid JSON matching the schema: summary (2 sentences), heroSuggestion, and up to 3 cardRecommendations referencing only real cardIds/replacementSkuIds above.`,
  ].join('\n');

  const res = await callUnifiedAi(
    {
      systemPrompt:
        'Respond strictly as valid JSON matching the requested schema. Reference only real cardIds and replacementSkuIds provided in the prompt.',
      messages: [{ role: 'user', content: prompt }],
      jsonSchema: {
        name: 'merchandising_audit',
        schema: MERCHANDISING_AUDIT_JSON_SCHEMA,
      },
    },
    active,
  );

  const parsed = (res.json ?? extractJsonFromText(res.text)) as AiMerchandisingAuditResult | undefined;
  if (!parsed || !parsed.summary || !parsed.heroSuggestion || !Array.isArray(parsed.cardRecommendations)) {
    throw new Error('Model did not return valid merchandising audit JSON.');
  }
  return {
    result: parsed,
    provider: res.provider,
    model: res.model,
    usedServerFallback: res.usedServerFallback,
  };
}

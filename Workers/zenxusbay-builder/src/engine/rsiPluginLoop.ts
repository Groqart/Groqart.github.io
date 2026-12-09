import type {
  AiMerchandisingAuditResult,
  AiProviderConfig,
  ProductSku,
  RsiGenerationMode,
  RsiMemory,
  RsiMemoryRule,
  RsiTriggerContext,
  StoreDocument,
  StorePlugin,
  ThemeTokens,
} from './types.ts';
import {
  compilePluginJsx,
  extractDefaultPropsFromSchema,
  parsePropsSchemaJson,
  validatePluginCodeSecurity,
} from './pluginEngine.ts';
import {
  applyAiRecommendationsToDoc,
  computeEstimatedStorefrontAtc,
  estimateMonthlyRevenueLift,
} from './storeEngine.ts';
import {
  callUnifiedAi,
  extractJsonFromText,
  MERCHANDISING_AUDIT_JSON_SCHEMA,
  type UnifiedAiRequest,
  type UnifiedAiResponse,
  type UnifiedImageAttachment,
} from './aiProviderClient.ts';
import type { LogEntry } from './eventLogger.ts';

export const RSI_MAX_ACTIVE_RULES = 12;
export const RSI_MEMORY_TOKEN_BUDGET = 600;

export const STORE_PLUGIN_SDK_DOCS = `
Store Engine 2.0 Plugin Sandbox SDK:
- Export a single default React function component:
  export default function MyPlugin({ props, sku }) { ... }
- Globals ALREADY injected in sandbox scope (DO NOT import external packages like lucide-react, framer-motion, or axios):
  - React, useState, useEffect, useMemo
  - useCatalog(): { catalog: ProductSku[], getSkuById: (id?: string) => ProductSku | undefined }
  - useCart(): { cart: CartItem[], itemCount: number, addToCart: (sku: ProductSku, size?: string, variantId?: string) => void }
  - useThemeTokens(): { primaryAction, primaryActionText, surface, border, radiusScale, fontHeading, fontBody }
  - navigate(page: 'home' | 'pdp' | 'checkout', skuId?: string): void
  - <ProductArtwork sku={sku} className="..." />
- ProductSku fields: { id, sku, title, category, price, compareAtPrice?, badge?, sizes: string[], stock, analytics: { views, addToCartRate, revenue } }
- Target Kinds:
  - "section": standalone storefront banner/widget section
  - "card": replaces a product card in the grid (receives bound \`sku\` prop directly and \`props.skuId\`)
- Props Schema: JSON array of fields that auto-render in the Right Inspector:
  [{ "key": "title", "label": "Title", "type": "text" | "number" | "color" | "boolean" | "select" | "sku-binding", "defaultValue": ... }]
- Security Policy (STRICT):
  - NEVER use document.cookie, localStorage, sessionStorage, window.parent, window.top, eval(), new Function(), XMLHttpRequest, WebSocket, document.write, <script>, or fetch("https://...").
  - NEVER import lucide-react or external icon packages; use clean inline <svg> or text symbols.
  - Style exclusively with Tailwind utility classes and inline style={{ ... }} bound to themeTokens/props.
`.trim();

export function estimateRuleTokenCost(content: string): number {
  const clean = content.trim();
  if (!clean) return 0;
  return Math.max(4, Math.ceil(clean.length / 4));
}

export function estimateRsiMemoryTokens(memory: RsiMemory): number {
  return memory.rules.reduce(
    (sum, rule) =>
      sum +
      (typeof rule.tokenCost === 'number' && rule.tokenCost > 0
        ? rule.tokenCost
        : estimateRuleTokenCost(rule.content)),
    0,
  );
}

export function inferTriggerContext(
  content: string,
  kind: 'pattern' | 'anti-pattern',
): RsiTriggerContext {
  if (/cookie|localStorage|sessionStorage|eval|fetch|lucide-react|external import|security/i.test(content)) {
    return 'sandbox_security';
  }
  if (/cro|atc|quick-order|reserve sku|conversion|merchandising|lift/i.test(content)) {
    return 'cro_low_atc';
  }
  if (/jsx|compile|balanced|export default|typescript|syntax/i.test(content)) {
    return 'jsx_compile';
  }
  if (/sku|boundSku|undefined|null|stock|sizes|compareAtPrice|runtime|TypeError/i.test(content)) {
    return 'runtime_null_sku';
  }
  return kind === 'anti-pattern' ? 'jsx_compile' : 'runtime_null_sku';
}

export function normalizeRsiRule(rule: Partial<RsiMemoryRule> & { content: string }): RsiMemoryRule {
  const kind = rule.kind === 'pattern' ? 'pattern' : 'anti-pattern';
  const content = rule.content.trim();
  const hits = typeof rule.hits === 'number' && Number.isFinite(rule.hits) && rule.hits > 0 ? Math.floor(rule.hits) : 1;
  const utilityScore =
    typeof rule.utilityScore === 'number' && Number.isFinite(rule.utilityScore)
      ? Math.max(0, Math.min(1, Number(rule.utilityScore.toFixed(2))))
      : kind === 'pattern'
        ? 0.78
        : 0.74;
  const tokenCost =
    typeof rule.tokenCost === 'number' && Number.isFinite(rule.tokenCost) && rule.tokenCost > 0
      ? Math.ceil(rule.tokenCost)
      : estimateRuleTokenCost(content);

  return {
    id: rule.id || `rsi-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`,
    kind,
    content,
    sourcePluginName: rule.sourcePluginName,
    createdAt: rule.createdAt || new Date().toISOString().slice(0, 10),
    hits,
    triggerContext: rule.triggerContext || inferTriggerContext(content, kind),
    utilityScore,
    tokenCost,
  };
}

export function normalizeRsiMemory(memory: RsiMemory): RsiMemory {
  return {
    ...memory,
    rules: (memory.rules ?? []).map((r) => normalizeRsiRule(r)),
  };
}

export function createDefaultRsiMemory(): RsiMemory {
  const seed1Content =
    'Do not import lucide-react or external libraries inside plugins; use inline <svg> or Unicode icons.';
  const seed2Content =
    'Always guard optional sku (`const item = boundSku || getSkuById(props.skuId); if (!item) return null;`) and style primary actions with useThemeTokens().';

  return {
    rules: [
      {
        id: 'rsi-seed-1',
        kind: 'anti-pattern',
        content: seed1Content,
        createdAt: '2026-11-29',
        hits: 3,
        triggerContext: 'sandbox_security',
        utilityScore: 0.92,
        tokenCost: estimateRuleTokenCost(seed1Content),
      },
      {
        id: 'rsi-seed-2',
        kind: 'pattern',
        content: seed2Content,
        createdAt: '2026-11-29',
        hits: 2,
        triggerContext: 'runtime_null_sku',
        utilityScore: 0.88,
        tokenCost: estimateRuleTokenCost(seed2Content),
      },
    ],
    successCount: 0,
    healedCount: 0,
    lastUpdatedAt: '2026-11-29',
  };
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'inside',
  'always', 'never', 'avoid', 'must', 'only', 'when', 'using', 'plugin', 'plugins',
]);

function extractSemanticTokens(text: string): Set<string> {
  const raw = text
    .toLowerCase()
    .replace(/[^a-z0-9а-яё._-]+/gi, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));
  return new Set(raw);
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function recordRsiLesson(
  memory: RsiMemory,
  lesson: Omit<RsiMemoryRule, 'id' | 'createdAt' | 'hits' | 'utilityScore' | 'tokenCost'> & {
    utilityScore?: number;
    tokenCost?: number;
  },
): RsiMemory {
  const normalizedMemory = normalizeRsiMemory(memory);
  const content = lesson.content.trim();
  const normalized = content.toLowerCase();
  if (!normalized) return normalizedMemory;

  const today = new Date().toISOString().slice(0, 10);
  const incomingTokens = extractSemanticTokens(content);
  const existing = normalizedMemory.rules.find((r) => {
    if (r.content.trim().toLowerCase() === normalized) return true;
    if (r.kind !== lesson.kind) return false;
    return jaccardSimilarity(extractSemanticTokens(r.content), incomingTokens) >= 0.72;
  });

  if (existing) {
    const nextUtility = Math.min(1, Number((existing.utilityScore + 0.08).toFixed(2)));
    return {
      ...normalizedMemory,
      rules: normalizedMemory.rules.map((r) =>
        r.id === existing.id
          ? {
              ...r,
              hits: r.hits + 1,
              utilityScore: nextUtility,
              triggerContext: r.triggerContext || lesson.triggerContext || inferTriggerContext(r.content, r.kind),
            }
          : r,
      ),
      lastUpdatedAt: today,
    };
  }

  const nextRule = normalizeRsiRule({
    kind: lesson.kind,
    content,
    sourcePluginName: lesson.sourcePluginName,
    createdAt: today,
    hits: 1,
    triggerContext: lesson.triggerContext,
    utilityScore: lesson.utilityScore ?? (lesson.kind === 'pattern' ? 0.8 : 0.75),
    tokenCost: lesson.tokenCost,
  });

  return {
    ...normalizedMemory,
    rules: [nextRule, ...normalizedMemory.rules].slice(0, 48),
    lastUpdatedAt: today,
  };
}

export function pruneRsiMemory(
  memory: RsiMemory,
  options?: {
    maxRules?: number;
    maxTokens?: number;
    similarityThreshold?: number;
  },
): RsiMemory {
  const maxRules = options?.maxRules ?? RSI_MAX_ACTIVE_RULES;
  const maxTokens = options?.maxTokens ?? RSI_MEMORY_TOKEN_BUDGET;
  const similarityThreshold = options?.similarityThreshold ?? 0.45;
  const normalized = normalizeRsiMemory(memory);

  const filtered = normalized.rules.filter((rule) => !(rule.utilityScore < 0.25 && rule.hits <= 1));

  const ranked = [...filtered].sort((a, b) => {
    const scoreA = a.utilityScore * 0.7 + Math.min(1, a.hits / 5) * 0.3;
    const scoreB = b.utilityScore * 0.7 + Math.min(1, b.hits / 5) * 0.3;
    if (Math.abs(scoreB - scoreA) > 0.001) return scoreB - scoreA;
    return a.tokenCost - b.tokenCost;
  });

  const merged: RsiMemoryRule[] = [];
  const mergedTokenSets: Set<string>[] = [];

  for (const rule of ranked) {
    const tokens = extractSemanticTokens(rule.content);
    let matchedIdx = -1;
    for (let i = 0; i < merged.length; i++) {
      if (merged[i].kind !== rule.kind) continue;
      if (
        merged[i].content.trim().toLowerCase() === rule.content.trim().toLowerCase() ||
        jaccardSimilarity(mergedTokenSets[i], tokens) >= similarityThreshold
      ) {
        matchedIdx = i;
        break;
      }
    }

    if (matchedIdx !== -1) {
      const prev = merged[matchedIdx];
      const preferCurrent =
        rule.content.length < prev.content.length && rule.utilityScore >= prev.utilityScore - 0.05;
      const chosenContent = preferCurrent ? rule.content : prev.content;
      const combinedUtility = Math.min(
        1,
        Number((Math.max(prev.utilityScore, rule.utilityScore) + 0.05).toFixed(2)),
      );
      merged[matchedIdx] = {
        ...prev,
        content: chosenContent,
        hits: prev.hits + rule.hits,
        utilityScore: combinedUtility,
        tokenCost: estimateRuleTokenCost(chosenContent),
        triggerContext: prev.triggerContext || rule.triggerContext,
      };
      mergedTokenSets[matchedIdx] = extractSemanticTokens(chosenContent);
    } else {
      merged.push(rule);
      mergedTokenSets.push(tokens);
    }
  }

  const kept: RsiMemoryRule[] = [];
  let usedTokens = 0;

  for (const rule of merged) {
    if (kept.length >= maxRules) break;
    const cost = rule.tokenCost > 0 ? rule.tokenCost : estimateRuleTokenCost(rule.content);
    if (usedTokens + cost <= maxTokens) {
      kept.push({ ...rule, tokenCost: cost });
      usedTokens += cost;
    } else if (kept.length === 0 && maxTokens >= 24) {
      const maxChars = Math.max(32, maxTokens * 4 - 4);
      const compact = `${rule.content.slice(0, maxChars).trim()}...`;
      const compactCost = estimateRuleTokenCost(compact);
      kept.push({ ...rule, content: compact, tokenCost: compactCost });
      usedTokens += compactCost;
      break;
    }
  }

  return {
    ...normalized,
    rules: kept,
    lastUpdatedAt: new Date().toISOString().slice(0, 10),
  };
}

export function selectRelevantMemoryRules(
  memory: RsiMemory,
  context?: {
    targetKind?: 'card' | 'section';
    hasRuntimeLogs?: boolean;
    mode?: 'plugin' | 'cro';
    userPrompt?: string;
    maxRules?: number;
    maxTokens?: number;
  },
): RsiMemoryRule[] {
  const maxRules = context?.maxRules ?? 5;
  const maxTokens = context?.maxTokens ?? RSI_MEMORY_TOKEN_BUDGET;
  const normalized = normalizeRsiMemory(memory);
  if (normalized.rules.length === 0) return [];

  const promptText = (context?.userPrompt ?? '').toLowerCase();
  const promptTokens = extractSemanticTokens(promptText);
  const looksLikeCardPrompt =
    context?.targetKind === 'card' ||
    /card|sku|карточ|рассроч|license|price|товар/i.test(promptText);

  const scored = normalized.rules.map((rule) => {
    let score = rule.utilityScore * 2 + Math.min(1, rule.hits * 0.15);
    const ctx = rule.triggerContext;

    if (context?.mode === 'cro') {
      if (ctx === 'cro_low_atc') score += 2.6;
      if (ctx === 'sandbox_security') score -= 0.4;
    } else {
      if (ctx === 'sandbox_security') score += 1.1;
      if (looksLikeCardPrompt && ctx === 'runtime_null_sku') score += 2.1;
      if (context?.hasRuntimeLogs && (ctx === 'runtime_null_sku' || ctx === 'jsx_compile')) {
        score += 2.2;
      }
    }

    if (promptTokens.size > 0) {
      score += jaccardSimilarity(promptTokens, extractSemanticTokens(rule.content)) * 1.8;
    }

    return { rule, score };
  });

  scored.sort((a, b) => b.score - a.score);

  const selected: RsiMemoryRule[] = [];
  let tokenTotal = 0;
  for (const { rule } of scored) {
    if (selected.length >= maxRules) break;
    if (tokenTotal + rule.tokenCost <= maxTokens) {
      selected.push(rule);
      tokenTotal += rule.tokenCost;
    }
  }
  return selected;
}

export interface PluginVerificationResult {
  ok: boolean;
  errors: string[];
  compileErrorLine?: number;
  securityViolations: string[];
}

function createSandboxFactory(compiledCode: string) {
  return new Function(
    'React',
    'useState',
    'useEffect',
    'useMemo',
    'useCatalog',
    'useCart',
    'useThemeTokens',
    'navigate',
    'ProductArtwork',
    'document',
    'window',
    'localStorage',
    'sessionStorage',
    'globalThis',
    compiledCode,
  );
}

const DEFAULT_PROBE_THEME: ThemeTokens = {
  primaryAction: '#18181B',
  primaryActionText: '#FAFAFA',
  surface: '#FFFFFF',
  border: '#E4E4E7',
  radiusScale: 10,
  fontHeading: 'Outfit',
  fontBody: 'Plus Jakarta Sans',
};

export interface PluginEdgeProbeResult {
  ok: boolean;
  failures: string[];
  testedCases: string[];
}

export function probePluginEdgeCases(params: {
  sourceCode: string;
  propsSchema: unknown;
  themeTokens?: ThemeTokens;
}): PluginEdgeProbeResult {
  const { sourceCode, propsSchema, themeTokens = DEFAULT_PROBE_THEME } = params;
  const testedCases: string[] = [];
  const failures: string[] = [];

  const compileRes = compilePluginJsx(sourceCode, 'ProbePlugin.tsx');
  if (compileRes.error || !compileRes.compiledCode) {
    return {
      ok: false,
      failures: [compileRes.error?.message || 'Compilation failed prior to probe.'],
      testedCases,
    };
  }

  const schemaRes = parsePropsSchemaJson(JSON.stringify(propsSchema ?? []));
  const defaultProps = schemaRes.schema ? extractDefaultPropsFromSchema(schemaRes.schema) : {};

  const probeCases: Array<{
    name: string;
    sku: ProductSku | undefined;
    catalog: ProductSku[];
  }> = [
    {
      name: 'empty_sku',
      sku: undefined,
      catalog: [],
    },
    {
      name: 'digital_license_default',
      sku: {
        id: 'probe-lic',
        sku: 'PROBE-LIC',
        title: 'Probe License Key',
        category: 'Dev Tools',
        price: 49,
        compareAtPrice: 79,
        badge: 'Instant Key',
        sizes: ['License'],
        artworkId: 'digital-saas',
        stock: 999,
        analytics: { views: 25, addToCartRate: 8.1, revenue: 392 },
      },
      catalog: [],
    },
    {
      name: 'missing_compare_at_price',
      sku: {
        id: 'probe-no-compare',
        sku: 'PROBE-NC',
        title: 'Probe No Compare Price',
        category: 'UI Kits',
        price: 29,
        compareAtPrice: undefined,
        badge: undefined,
        sizes: ['License'],
        artworkId: 'digital-ui',
        stock: 999,
        analytics: { views: 40, addToCartRate: 8.5, revenue: 352 },
      },
      catalog: [],
    },
    {
      name: 'empty_sizes',
      sku: {
        id: 'probe-empty-sizes',
        sku: 'PROBE-ES',
        title: 'Probe Empty Sizes',
        category: 'AI Packs',
        price: 39,
        compareAtPrice: 59,
        sizes: [],
        artworkId: 'digital-ai',
        stock: 999,
        analytics: { views: 30, addToCartRate: 6.4, revenue: 280 },
      },
      catalog: [],
    },
  ];

  const mockReact = {
    createElement: (type: unknown, props: Record<string, unknown> | null, ...children: unknown[]) => ({
      $$typeof: 'mock-react-el',
      type,
      props: props ?? {},
      children,
    }),
    Fragment: Symbol('Fragment'),
  };

  for (const probe of probeCases) {
    testedCases.push(probe.name);
    try {
      const factory = createSandboxFactory(compileRes.compiledCode);
      const catalogList = probe.sku ? [probe.sku, ...probe.catalog] : probe.catalog;
      const Comp = factory(
        mockReact,
        (init: unknown) => [typeof init === 'function' ? (init as () => unknown)() : init, () => {}],
        () => {},
        (fn: () => unknown) => fn(),
        () => ({
          catalog: catalogList,
          getSkuById: (id?: string) =>
            probe.name === 'empty_sku'
              ? undefined
              : catalogList.find((s) => s.id === id) ?? probe.sku,
        }),
        () => ({ cart: [], itemCount: 0, addToCart: () => {} }),
        () => themeTokens,
        () => {},
        () => null,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
      ) as ((arg: { props: Record<string, unknown>; sku?: ProductSku }) => unknown) | undefined;

      if (typeof Comp !== 'function') {
        failures.push(`Probe failed (${probe.name}): default export is not a function.`);
        continue;
      }
      Comp({ props: { ...defaultProps }, sku: probe.sku });
    } catch (err) {
      failures.push(
        `Probe failed (${probe.name}): ${err instanceof Error ? err.message : 'Runtime exception'}`,
      );
    }
  }

  return {
    ok: failures.length === 0,
    failures,
    testedCases,
  };
}

export function verifyPluginCandidate(candidate: {
  sourceCode?: string;
  propsSchema?: unknown;
}): PluginVerificationResult {
  const errors: string[] = [];
  const sourceCode = typeof candidate.sourceCode === 'string' ? candidate.sourceCode : '';

  if (!sourceCode.trim()) {
    errors.push('sourceCode is empty.');
  }

  const schemaCheck = parsePropsSchemaJson(JSON.stringify(candidate.propsSchema ?? []));
  if (schemaCheck.error) {
    errors.push(`propsSchema error: ${schemaCheck.error}`);
  }

  const externalImportMatches = sourceCode.match(/^\s*import\s+[\s\S]*?from\s+['"]([^'"]+)['"]/gm);
  if (externalImportMatches && externalImportMatches.length > 0) {
    errors.push(
      `External imports are not bundled in plugin sandbox (${externalImportMatches[0].trim()}). Use sandbox globals (useCatalog, useCart, useThemeTokens, ProductArtwork) and inline <svg>.`,
    );
  }

  const sec = validatePluginCodeSecurity(sourceCode);
  if (!sec.valid) {
    errors.push(...sec.violations.map((v) => `Security violation: ${v}`));
  }

  let compileErrorLine: number | undefined;
  const compileRes = compilePluginJsx(sourceCode, 'AiGeneratedPlugin.tsx');
  if (compileRes.error || !compileRes.compiledCode) {
    compileErrorLine = compileRes.error?.line;
    errors.push(
      `JSX compile error${compileErrorLine ? ` at line ${compileErrorLine}` : ''}: ${
        compileRes.error?.message || 'Empty compilation result'
      }`,
    );
  } else if (!compileRes.compiledCode.includes('__PluginDefaultExport__')) {
    errors.push('Plugin must declare `export default function ComponentName({ props, sku }) { ... }`.');
  } else {
    try {
      const factory = createSandboxFactory(compileRes.compiledCode);
      const dummyHook = () => ({});
      const comp = factory(
        { createElement: () => null, Fragment: Symbol('Fragment') },
        (v: unknown) => [v, () => {}],
        () => {},
        (fn: () => unknown) => fn(),
        () => ({ catalog: [], getSkuById: () => undefined }),
        () => ({ cart: [], itemCount: 0, addToCart: () => {} }),
        dummyHook,
        () => {},
        () => null,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
      );
      if (typeof comp !== 'function') {
        errors.push('Plugin must export a default React component function.');
      }
    } catch (err) {
      errors.push(
        `Sandbox instantiation error: ${err instanceof Error ? err.message : 'Failed to instantiate plugin'}`,
      );
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    compileErrorLine,
    securityViolations: sec.violations,
  };
}

export function extractAntiPatternRuleFromErrors(errors: string[]): string | null {
  return extractAntiPatternRulesFromErrors(errors)[0] ?? null;
}

export function extractAntiPatternRulesFromErrors(errors: string[]): string[] {
  const joined = errors.join(' ');
  const rules: string[] = [];
  if (/lucide-react|external imports/i.test(joined)) {
    rules.push('Never import lucide-react or external packages inside plugins; render inline <svg> icons instead.');
  }
  if (/document\.cookie/i.test(joined)) {
    rules.push('Never access document.cookie inside plugins; use sandbox hooks only.');
  }
  if (/localStorage|sessionStorage/i.test(joined)) {
    rules.push('Never access localStorage or sessionStorage inside plugins; keep UI state in React useState.');
  }
  if (/eval|Function/i.test(joined)) {
    rules.push('Never use eval() or new Function() inside plugin components.');
  }
  if (/External fetch/i.test(joined)) {
    rules.push('Never call fetch() to external http(s) URLs from plugins; read data from useCatalog() or props.');
  }
  if (/JSX compile error/i.test(joined)) {
    rules.push('Ensure all JSX tags are balanced, TypeScript syntax is clean, and export default function Plugin({ props, sku }) is returned.');
  }
  if (/Probe failed|Cannot read properties of (undefined|null)|null|undefined/i.test(joined)) {
    rules.push('Always null-guard sku, compareAtPrice, and sizes[] (`sku?.sizes ?? []`, `if (!item) return null;`).');
  }
  if (rules.length === 0 && errors[0]) {
    rules.push(`Avoid: ${errors[0].slice(0, 140)}`);
  }
  return rules;
}

export interface RsiTournamentCandidateResult {
  label: 'A' | 'B' | 'C';
  strategyName: string;
  status: 'selected' | 'rejected' | 'passed';
  score: number;
  pluginName?: string;
  hasThemeTokens: boolean;
  codeLength: number;
  compileErrors: number;
  probePassed: boolean;
  errors: string[];
}

export interface RsiStepLog {
  iteration: number;
  phase: 'generate' | 'verify' | 'heal' | 'passed' | 'failed' | 'tournament';
  message: string;
  errors?: string[];
  tournamentResults?: RsiTournamentCandidateResult[];
}

export const GENERATED_PLUGIN_JSON_SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string' },
    description: { type: 'string' },
    category: {
      type: 'string',
      enum: ['Catalog', 'Marketing', 'Merchandising', 'Social Proof', 'Custom'],
    },
    targetKind: {
      type: 'string',
      enum: ['section', 'card'],
    },
    propsSchema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          key: { type: 'string' },
          label: { type: 'string' },
          labelRu: { type: 'string' },
          type: {
            type: 'string',
            enum: ['text', 'number', 'color', 'boolean', 'select', 'sku-binding'],
          },
          defaultValue: { type: ['string', 'number', 'boolean'] },
        },
        required: ['key', 'label', 'type', 'defaultValue'],
      },
    },
    sourceCode: { type: 'string' },
    learnedPattern: { type: 'string' },
  },
  required: ['name', 'description', 'category', 'targetKind', 'propsSchema', 'sourceCode'],
};

export function buildPluginArchitectPrompt(params: {
  userPrompt: string;
  catalog: ProductSku[];
  themeTokens: ThemeTokens;
  rsiMemory: RsiMemory;
  existingPlugin?: StorePlugin | null;
  runtimeLogs?: LogEntry[];
  strategyDirective?: string;
}): string {
  const {
    userPrompt,
    catalog,
    themeTokens,
    rsiMemory,
    existingPlugin,
    runtimeLogs,
    strategyDirective,
  } = params;
  const skuSummary = catalog
    .slice(0, 8)
    .map(
      (s) =>
        `- ${s.id} (${s.sku}): "${s.title}" | ${s.category} | $${s.price}${
          s.compareAtPrice ? ` (was $${s.compareAtPrice})` : ''
        } | delivery=${s.deliveryType || 'INSTANT_FILE'} | ATC=${s.analytics.addToCartRate}%`,
    )
    .join('\n');

  const relevantRules = selectRelevantMemoryRules(rsiMemory, {
    targetKind: existingPlugin?.targetKind === 'card' ? 'card' : undefined,
    hasRuntimeLogs: Boolean(runtimeLogs && runtimeLogs.length > 0),
    mode: 'plugin',
    userPrompt,
    maxRules: 5,
    maxTokens: RSI_MEMORY_TOKEN_BUDGET,
  });

  const memoryBlock =
    relevantRules.length > 0
      ? relevantRules
          .map(
            (r) =>
              `- [${r.kind.toUpperCase()}${r.triggerContext ? ` · ${r.triggerContext}` : ''}] ${r.content}`,
          )
          .join('\n')
      : '- No prior memory rules yet.';

  const logsBlock =
    runtimeLogs && runtimeLogs.length > 0
      ? runtimeLogs
          .slice(-12)
          .map((l) => `[${l.timestamp}] [${l.level.toUpperCase()}] ${l.source}: ${l.message}`)
          .join('\n')
      : '';

  return [
    `You are the Store Engine 2.0 AI Plugin Architect for digital product storefronts.`,
    ``,
    STORE_PLUGIN_SDK_DOCS,
    ``,
    `Active Theme Tokens:`,
    JSON.stringify(themeTokens),
    ``,
    `Storefront Digital Products (first 8):`,
    skuSummary,
    ``,
    `RSI Skill Memory (top-5 context-matched rules, within ${RSI_MEMORY_TOKEN_BUDGET}-token budget):`,
    memoryBlock,
    ...(strategyDirective ? [``, `Candidate Strategy Directive:`, strategyDirective] : []),
    ...(existingPlugin
      ? [
          ``,
          `Existing Plugin To Modify/Patch:`,
          `Name: ${existingPlugin.name} | targetKind: ${existingPlugin.targetKind}`,
          `propsSchema: ${JSON.stringify(existingPlugin.propsSchema)}`,
          `sourceCode:\n${existingPlugin.sourceCode}`,
        ]
      : []),
    ...(logsBlock ? [``, `Recent Output Log / Runtime Telemetry:`, logsBlock] : []),
    ``,
    `User Request:`,
    userPrompt,
    ``,
    `Respond ONLY with valid JSON matching the schema: { name, description, category, targetKind, propsSchema, sourceCode, learnedPattern }.`,
    `If the request targets a product card, set targetKind="card", include a sku-binding field with key "skuId", and use \`const item = boundSku || getSkuById(props.skuId);\`.`,
  ].join('\n');
}

export type UnifiedAiCaller = (
  request: UnifiedAiRequest,
  config?: AiProviderConfig,
) => Promise<UnifiedAiResponse>;

export interface RsiGenerationResult {
  ok: boolean;
  plugin?: StorePlugin;
  steps: RsiStepLog[];
  updatedMemory: RsiMemory;
  iterationsUsed: number;
  healedCount: number;
  mode?: RsiGenerationMode;
  tournamentResults?: RsiTournamentCandidateResult[];
  error?: string;
}

export function scoreTournamentCandidate(params: {
  compileErrors: number;
  hasThemeTokens: boolean;
  codeLength: number;
}): number {
  const { compileErrors, hasThemeTokens, codeLength } = params;
  return Number((100 - compileErrors * 50 + (hasThemeTokens ? 15 : 0) - codeLength / 500).toFixed(2));
}

const TOURNAMENT_STRATEGIES: ReadonlyArray<{
  label: 'A' | 'B' | 'C';
  strategyName: string;
  directive: string;
}> = [
  {
    label: 'A',
    strategyName: 'Minimalist Native (useThemeTokens)',
    directive:
      'Strategy A: Minimalist native UI strictly bound to useThemeTokens() (primaryAction, surface, border, radiusScale), clean typography, zero bloat, defensive null checks.',
  },
  {
    label: 'B',
    strategyName: 'Conversion Interactive + Badges',
    directive:
      'Strategy B: Conversion-optimized interactive UI with micro-transitions, live state feedback (useState), instant delivery badge, and clear CTA bound to useThemeTokens().',
  },
  {
    label: 'C',
    strategyName: 'Compact High-Performance JSX',
    directive:
      'Strategy C: Ultra-compact, high-performance component with minimal JSX tree depth, inline formatting, and strict edge-case guards (empty sku, missing compareAtPrice).',
  },
];

type RawPluginCandidate = {
  name?: string;
  description?: string;
  category?: StorePlugin['category'];
  targetKind?: 'section' | 'card';
  propsSchema?: unknown;
  sourceCode?: string;
  learnedPattern?: string;
};

function materializePlugin(params: {
  rawCandidate: RawPluginCandidate;
  existingPlugin?: StorePlugin | null;
  userPrompt: string;
}): StorePlugin {
  const { rawCandidate, existingPlugin, userPrompt } = params;
  const parsedSchema = parsePropsSchemaJson(JSON.stringify(rawCandidate.propsSchema ?? []));
  const pluginId =
    existingPlugin && !existingPlugin.isSystem
      ? existingPlugin.id
      : `ai-plugin-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`;

  return {
    id: pluginId,
    name: rawCandidate.name?.trim() || existingPlugin?.name || 'AI Custom Plugin',
    version:
      existingPlugin && !existingPlugin.isSystem ? bumpPatchVersion(existingPlugin.version) : '1.0.0',
    author: 'AI Architect (RSI)',
    description: rawCandidate.description?.trim() || userPrompt.slice(0, 120),
    category: rawCandidate.category || 'Custom',
    targetKind: rawCandidate.targetKind === 'card' ? 'card' : 'section',
    basePluginId: existingPlugin?.id ?? null,
    propsSchema: parsedSchema.schema ?? [],
    sourceCode: rawCandidate.sourceCode!.trim(),
    defaultStyles: {},
    isSystem: false,
    isPublic: false,
    updatedAt: new Date().toISOString().slice(0, 10),
    reviewStatus: 'ok',
    manualReviewReason: undefined,
  };
}

export async function runRsiPluginGeneration(params: {
  userPrompt: string;
  catalog: ProductSku[];
  themeTokens: ThemeTokens;
  rsiMemory: RsiMemory;
  byokConfig?: AiProviderConfig;
  existingPlugin?: StorePlugin | null;
  runtimeLogs?: LogEntry[];
  maxHealingIterations?: number;
  mode?: RsiGenerationMode;
  referenceImage?: UnifiedImageAttachment;
  aiCaller?: UnifiedAiCaller;
  onStep?: (step: RsiStepLog) => void;
}): Promise<RsiGenerationResult> {
  const {
    userPrompt,
    catalog,
    themeTokens,
    byokConfig,
    existingPlugin,
    runtimeLogs,
    maxHealingIterations = 3,
    mode = 'fast',
    referenceImage,
    aiCaller = (req, cfg) => callUnifiedAi(req, cfg, { allowServerFallback: true }),
    onStep,
  } = params;

  let memory = normalizeRsiMemory(params.rsiMemory);
  const steps: RsiStepLog[] = [];
  let healedThisRun = 0;

  const pushStep = (step: RsiStepLog) => {
    steps.push(step);
    onStep?.(step);
  };

  let healSeedCandidate: RawPluginCandidate | undefined;
  let healSeedErrors: string[] = [];
  let tournamentResults: RsiTournamentCandidateResult[] | undefined;

  if (mode === 'rrsi-tournament') {
    pushStep({
      iteration: 1,
      phase: 'generate',
      message: 'Proposing 3 parallel candidates (A: Minimal, B: Conversion, C: Compact)...',
    });

    const proposals = await Promise.all(
      TOURNAMENT_STRATEGIES.map(async (strategy) => {
        const prompt = buildPluginArchitectPrompt({
          userPrompt,
          catalog,
          themeTokens,
          rsiMemory: memory,
          existingPlugin,
          runtimeLogs,
          strategyDirective: strategy.directive,
        });
        try {
          const resp = await aiCaller(
            {
              systemPrompt:
                'You are an expert React/TypeScript storefront plugin architect. Output strictly valid JSON matching the schema without extra prose.',
              messages: [
                {
                  role: 'user',
                  content: referenceImage
                    ? `${prompt}\n\n[Attached UI Screenshot Reference: Recreate the visual layout, spacing, hierarchy, and typography from the attached image while styling colors via useThemeTokens().]`
                    : prompt,
                  images: referenceImage ? [referenceImage] : undefined,
                },
              ],
              jsonSchema: {
                name: 'store_plugin_artifact',
                schema: GENERATED_PLUGIN_JSON_SCHEMA,
              },
            },
            byokConfig,
          );
          const raw = (resp.json ?? extractJsonFromText(resp.text)) as RawPluginCandidate | undefined;
          return { strategy, raw, callError: undefined as string | undefined };
        } catch (err) {
          return {
            strategy,
            raw: undefined,
            callError: err instanceof Error ? err.message : 'AI provider call failed.',
          };
        }
      }),
    );

    if (proposals.every((p) => p.callError)) {
      const msg = proposals[0].callError || 'AI provider call failed.';
      pushStep({ iteration: 1, phase: 'failed', message: msg });
      return {
        ok: false,
        steps,
        updatedMemory: memory,
        iterationsUsed: 1,
        healedCount: 0,
        mode,
        error: msg,
      };
    }

    const evaluated = proposals.map((proposal) => {
      const { strategy, raw, callError } = proposal;
      if (callError || !raw || typeof raw !== 'object') {
        return {
          strategy,
          raw,
          result: {
            label: strategy.label,
            strategyName: strategy.strategyName,
            status: 'rejected' as RsiTournamentCandidateResult['status'],
            score: -100,
            hasThemeTokens: false,
            codeLength: 0,
            compileErrors: 1,
            probePassed: false,
            errors: [callError || 'Invalid JSON candidate response.'],
          },
        };
      }

      const sourceCode = typeof raw.sourceCode === 'string' ? raw.sourceCode : '';
      const verification = verifyPluginCandidate({
        sourceCode,
        propsSchema: raw.propsSchema,
      });
      const probe = verification.ok
        ? probePluginEdgeCases({
            sourceCode,
            propsSchema: raw.propsSchema,
            themeTokens,
          })
        : { ok: false, failures: [] as string[], testedCases: [] as string[] };

      const allErrors = [...verification.errors, ...probe.failures];
      const compileErrors = allErrors.length;
      const hasThemeTokens = /useThemeTokens\s*\(/.test(sourceCode);
      const codeLength = sourceCode.length;
      const score = scoreTournamentCandidate({
        compileErrors,
        hasThemeTokens,
        codeLength,
      });
      const passed = verification.ok && probe.ok;

      return {
        strategy,
        raw,
        result: {
          label: strategy.label,
          strategyName: strategy.strategyName,
          status: (passed ? 'passed' : 'rejected') as RsiTournamentCandidateResult['status'],
          score,
          pluginName: raw.name,
          hasThemeTokens,
          codeLength,
          compileErrors,
          probePassed: probe.ok,
          errors: allErrors,
        },
      };
    });

    const survivors = evaluated
      .filter((e) => e.result.status === 'passed')
      .sort((a, b) => b.result.score - a.result.score);

    for (const item of evaluated) {
      if (item.result.status === 'rejected' && item.result.errors.length > 0) {
        for (const lesson of extractAntiPatternRulesFromErrors(item.result.errors)) {
          memory = recordRsiLesson(memory, {
            kind: 'anti-pattern',
            content: lesson,
            sourcePluginName: item.raw?.name,
          });
        }
      }
    }

    if (survivors.length > 0) {
      const winner = survivors[0];
      winner.result = { ...winner.result, status: 'selected' };
      tournamentResults = evaluated.map((e) => e.result);

      const plugin = materializePlugin({
        rawCandidate: winner.raw!,
        existingPlugin,
        userPrompt,
      });

      if (winner.raw?.learnedPattern?.trim()) {
        memory = recordRsiLesson(memory, {
          kind: 'pattern',
          content: winner.raw.learnedPattern.trim(),
          sourcePluginName: plugin.name,
          utilityScore: 0.88,
        });
      }

      memory = pruneRsiMemory({
        ...memory,
        successCount: memory.successCount + 1,
        healedCount: memory.healedCount + healedThisRun,
        lastUpdatedAt: new Date().toISOString().slice(0, 10),
      });

      pushStep({
        iteration: 1,
        phase: 'tournament',
        message: `Critic selected Candidate ${winner.strategy.label} (${winner.strategy.strategyName}) · Score ${winner.result.score}`,
        tournamentResults,
      });

      pushStep({
        iteration: 1,
        phase: 'passed',
        message: `Passed Babel compile, security scan & 4 edge-case probes (${plugin.name} v${plugin.version}).`,
      });

      return {
        ok: true,
        plugin,
        steps,
        updatedMemory: memory,
        iterationsUsed: 1,
        healedCount: healedThisRun,
        mode,
        tournamentResults,
      };
    }

    tournamentResults = evaluated.map((e) => e.result);
    const bestFailed = [...evaluated].sort((a, b) => b.result.score - a.result.score)[0];
    healSeedCandidate = bestFailed?.raw;
    healSeedErrors = bestFailed?.result.errors ?? ['All 3 tournament candidates failed validation.'];
    healedThisRun += 1;
    pushStep({
      iteration: 1,
      phase: 'tournament',
      message: 'All 3 candidates rejected by Critic/Probe; entering self-healing pass...',
      errors: healSeedErrors,
      tournamentResults,
    });
  }

  const basePrompt = buildPluginArchitectPrompt({
    userPrompt,
    catalog,
    themeTokens,
    rsiMemory: memory,
    existingPlugin,
    runtimeLogs,
  });

  const conversation: UnifiedAiRequest['messages'] = [
    {
      role: 'user',
      content: referenceImage
        ? `${basePrompt}\n\n[Attached UI Screenshot Reference: Recreate the visual layout, spacing, hierarchy, and typography from the attached image while styling colors via useThemeTokens().]`
        : basePrompt,
      images: referenceImage ? [referenceImage] : undefined,
    },
  ];

  if (healSeedCandidate) {
    const numberedSource = (healSeedCandidate.sourceCode ?? '')
      .split('\n')
      .map((line, idx) => `${idx + 1}: ${line}`)
      .join('\n');
    conversation.push({ role: 'assistant', content: JSON.stringify(healSeedCandidate) });
    conversation.push({
      role: 'user',
      content: [
        `Verification/Probe failed with these exact errors:`,
        ...healSeedErrors.map((e) => `- ${e}`),
        ``,
        `Offending sourceCode with line numbers:`,
        numberedSource,
        ``,
        `Fix the exact lines, null-guards (empty sku, empty sizes), and security issues. Return full corrected JSON.`,
      ].join('\n'),
    });
  }

  const startIteration = mode === 'rrsi-tournament' ? 2 : 1;
  for (let iteration = startIteration; iteration <= maxHealingIterations + 1; iteration++) {
    pushStep({
      iteration,
      phase: iteration === 1 ? 'generate' : 'heal',
      message:
        iteration === 1
          ? 'Generating plugin sourceCode + propsSchema...'
          : `Self-healing pass #${iteration - 1}: fixing compiler/security findings...`,
    });

    let aiResp: UnifiedAiResponse;
    try {
      aiResp = await aiCaller(
        {
          systemPrompt:
            'You are an expert React/TypeScript storefront plugin architect. Output strictly valid JSON matching the schema without extra prose.',
          messages: conversation,
          jsonSchema: {
            name: 'store_plugin_artifact',
            schema: GENERATED_PLUGIN_JSON_SCHEMA,
          },
        },
        byokConfig,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI provider call failed.';
      pushStep({ iteration, phase: 'failed', message: msg });
      return {
        ok: false,
        steps,
        updatedMemory: memory,
        iterationsUsed: iteration,
        healedCount: healedThisRun,
        mode,
        tournamentResults,
        error: msg,
      };
    }

    const rawCandidate = (aiResp.json ?? extractJsonFromText(aiResp.text)) as
      | RawPluginCandidate
      | undefined;

    if (!rawCandidate || typeof rawCandidate !== 'object') {
      const errMsg = 'Model response was not valid JSON matching the plugin schema.';
      pushStep({ iteration, phase: 'verify', message: errMsg, errors: [errMsg] });
      conversation.push({ role: 'assistant', content: aiResp.text || '{}' });
      conversation.push({
        role: 'user',
        content: `Verification failed: ${errMsg}\nReturn ONLY raw JSON with { name, description, category, targetKind, propsSchema, sourceCode }.`,
      });
      continue;
    }

    const verification = verifyPluginCandidate({
      sourceCode: rawCandidate.sourceCode,
      propsSchema: rawCandidate.propsSchema,
    });

    if (verification.ok) {
      const plugin = materializePlugin({
        rawCandidate,
        existingPlugin,
        userPrompt,
      });

      if (rawCandidate.learnedPattern?.trim()) {
        memory = recordRsiLesson(memory, {
          kind: 'pattern',
          content: rawCandidate.learnedPattern.trim(),
          sourcePluginName: plugin.name,
        });
      }

      memory = pruneRsiMemory({
        ...memory,
        successCount: memory.successCount + 1,
        healedCount: memory.healedCount + healedThisRun,
        lastUpdatedAt: new Date().toISOString().slice(0, 10),
      });

      pushStep({
        iteration,
        phase: 'passed',
        message: `Passed Babel JSX compile, propsSchema validation, and sandbox security check (${plugin.name} v${plugin.version}).`,
      });

      return {
        ok: true,
        plugin,
        steps,
        updatedMemory: memory,
        iterationsUsed: iteration,
        healedCount: healedThisRun,
        mode,
        tournamentResults,
      };
    }

    healedThisRun += 1;
    const lessons = extractAntiPatternRulesFromErrors(verification.errors);
    for (const lesson of lessons) {
      memory = recordRsiLesson(memory, {
        kind: 'anti-pattern',
        content: lesson,
        sourcePluginName: rawCandidate.name,
      });
    }

    pushStep({
      iteration,
      phase: 'verify',
      message: `Found ${verification.errors.length} issue(s); sending diagnostics back to model...`,
      errors: verification.errors,
    });

    const numberedSource = (rawCandidate.sourceCode ?? '')
      .split('\n')
      .map((line, idx) => `${idx + 1}: ${line}`)
      .join('\n');

    conversation.push({
      role: 'assistant',
      content: JSON.stringify(rawCandidate),
    });
    conversation.push({
      role: 'user',
      content: [
        `Verification failed with these exact errors:`,
        ...verification.errors.map((e) => `- ${e}`),
        ``,
        `Offending sourceCode with line numbers:`,
        numberedSource,
        ``,
        `Fix the exact lines and schema errors above. Remember: NO external imports (use inline <svg>), NO document.cookie/localStorage/eval/external fetch, and export default function Plugin({ props, sku }). Return full corrected JSON.`,
      ].join('\n'),
    });
  }

  return {
    ok: false,
    steps,
    updatedMemory: pruneRsiMemory(memory),
    iterationsUsed: maxHealingIterations + 1,
    healedCount: healedThisRun,
    mode,
    tournamentResults,
    error: 'Self-healing loop exhausted maximum iterations without a clean build.',
  };
}

function bumpPatchVersion(version: string): string {
  const parts = version.split('.').map((n) => parseInt(n, 10));
  if (parts.length !== 3 || parts.some(Number.isNaN)) return '1.0.1';
  return `${parts[0]}.${parts[1]}.${parts[2] + 1}`;
}

export async function runRsiLogImprovement(params: {
  plugin: StorePlugin;
  runtimeLogs: LogEntry[];
  catalog: ProductSku[];
  themeTokens: ThemeTokens;
  rsiMemory: RsiMemory;
  byokConfig?: AiProviderConfig;
  userNote?: string;
  mode?: RsiGenerationMode;
  aiCaller?: UnifiedAiCaller;
  onStep?: (step: RsiStepLog) => void;
}): Promise<RsiGenerationResult> {
  const relevantLogs = params.runtimeLogs.slice(-15);
  const prompt = [
    `Inspect the runtime Output Logs below and improve/fix the existing plugin "${params.plugin.name}".`,
    params.userNote ? `Additional user instruction: ${params.userNote}` : '',
    `Ensure zero runtime exceptions (guard missing sku/array fields), clean responsive styling, and pass all sandbox security checks.`,
  ]
    .filter(Boolean)
    .join('\n');

  return runRsiPluginGeneration({
    userPrompt: prompt,
    catalog: params.catalog,
    themeTokens: params.themeTokens,
    rsiMemory: params.rsiMemory,
    byokConfig: params.byokConfig,
    existingPlugin: params.plugin,
    runtimeLogs: relevantLogs,
    mode: params.mode,
    aiCaller: params.aiCaller,
    onStep: params.onStep,
  });
}

export interface CroCriticValidationResult {
  ok: boolean;
  reasons: string[];
  baselineAtc: number;
  projectedAtc: number;
  atcDeltaPct: number;
  estimatedMonthlyLiftUsd: number;
  projectedMonthlyRevenueUsd: number;
  optimizedDoc: StoreDocument;
}

export function criticValidateCroProposal(params: {
  doc: StoreDocument;
  catalog: ProductSku[];
  auditResult: AiMerchandisingAuditResult;
}): CroCriticValidationResult {
  const { doc, catalog, auditResult } = params;
  const reasons: string[] = [];

  for (const rec of auditResult.cardRecommendations) {
    if (!doc.cards[rec.cardId]) {
      reasons.push(`Nonexistent cardId referenced: "${rec.cardId}".`);
    }
    if (rec.replacementSkuId && !catalog.some((s) => s.id === rec.replacementSkuId)) {
      reasons.push(`Nonexistent replacementSkuId referenced: "${rec.replacementSkuId}".`);
    }
  }

  const optimizedDoc = applyAiRecommendationsToDoc(doc, auditResult, catalog);

  const gridIds = optimizedDoc.nodes['page-grid']?.childrenIds ?? [];
  const seenSkus = new Set<string>();
  const duplicateSkus = new Set<string>();
  for (const cid of gridIds) {
    const skuId = optimizedDoc.cards[cid]?.skuId;
    if (!skuId) continue;
    if (seenSkus.has(skuId)) {
      duplicateSkus.add(skuId);
    }
    seenSkus.add(skuId);
  }
  if (duplicateSkus.size > 0) {
    reasons.push(`Duplicate SKU(s) detected in grid: ${Array.from(duplicateSkus).join(', ')}.`);
  }

  const baselineAtc = computeEstimatedStorefrontAtc(doc, catalog);
  const projectedAtc = computeEstimatedStorefrontAtc(optimizedDoc, catalog);
  const lift = estimateMonthlyRevenueLift(doc, optimizedDoc, catalog);

  if (lift.atcDeltaPct <= 0) {
    reasons.push(
      `No positive Est. Conversion lift (atcDeltaPct=${lift.atcDeltaPct}%, lift=$${lift.estimatedMonthlyLiftUsd}).`,
    );
  }

  return {
    ok: reasons.length === 0,
    reasons,
    baselineAtc,
    projectedAtc,
    atcDeltaPct: lift.atcDeltaPct,
    estimatedMonthlyLiftUsd: lift.estimatedMonthlyLiftUsd,
    projectedMonthlyRevenueUsd: lift.projectedMonthlyRevenueUsd,
    optimizedDoc,
  };
}

export interface RsiAutoOptimizeProposal {
  hypothesis: string;
  auditResult: AiMerchandisingAuditResult;
  baselineAtc: number;
  projectedAtc: number;
  atcDeltaPct: number;
  estimatedMonthlyLiftUsd: number;
  projectedMonthlyRevenueUsd: number;
  optimizedDoc: StoreDocument;
  generatedPlugin?: StorePlugin;
  criticSummary?: string;
  candidatesEvaluated?: number;
  rejectedCount?: number;
}

const CRO_HYPOTHESES = [
  {
    id: 'H1',
    label: 'Instant Conversion & Quick-Order',
    focus:
      'Hypothesis H1: Switch top high-intent digital product cards to quick-order preset, enable instant delivery badges, and refine CTA urgency.',
  },
  {
    id: 'H2',
    label: 'Top Performing Digital Release Rotation',
    focus:
      'Hypothesis H2: Swap underperforming cards with high-converting reserve digital products (never duplicating existing grid items) and move best performers to top.',
  },
  {
    id: 'H3',
    label: 'Hero Messaging + Top-Row Merchandising',
    focus:
      'Hypothesis H3: Tighten Hero headline/CTA value prop and elevate top-converting software kits with quick-order + badge.',
  },
] as const;

export async function runRsiAutoOptimizeLoop(params: {
  doc: StoreDocument;
  catalog: ProductSku[];
  rsiMemory: RsiMemory;
  byokConfig?: AiProviderConfig;
  aiCaller?: UnifiedAiCaller;
}): Promise<RsiAutoOptimizeProposal> {
  const {
    doc,
    catalog,
    rsiMemory,
    byokConfig,
    aiCaller = (req, cfg) => callUnifiedAi(req, cfg, { allowServerFallback: true }),
  } = params;

  const baselineAtc = computeEstimatedStorefrontAtc(doc, catalog);
  const gridCardIds = doc.nodes['page-grid']?.childrenIds ?? [];
  const cardSummaries = gridCardIds.map((cid) => {
    const card = doc.cards[cid];
    const sku = catalog.find((s) => s.id === card?.skuId) ?? catalog[0];
    if (!sku) return `${cid}: empty`;
    return `${cid}: ${sku.title} (${sku.sku}) | $${sku.price} | preset=${card?.preset} | views=${sku.analytics.views} | ATC=${sku.analytics.addToCartRate}%`;
  });

  const reserveSkus = catalog.filter(
    (s) => !gridCardIds.some((cid) => doc.cards[cid]?.skuId === s.id),
  );

  const croRules = selectRelevantMemoryRules(rsiMemory, {
    mode: 'cro',
    maxRules: 5,
    maxTokens: RSI_MEMORY_TOKEN_BUDGET,
  });

  const hypothesisRuns = await Promise.all(
    CRO_HYPOTHESES.map(async (hyp) => {
      const prompt = [
        `You are an autonomous CRO RSI Optimizer for "${doc.header.brandName}".`,
        hyp.focus,
        `Baseline Est. Conversion: ${baselineAtc}%`,
        `Hero: "${doc.hero.headline}" | "${doc.hero.subtitle}" | CTA "${doc.hero.ctaLabel}"`,
        `Current Grid Cards:\n${cardSummaries.join('\n')}`,
        reserveSkus.length > 0
          ? `Reserve Digital Products available to swap:\n${reserveSkus
              .map(
                (s) =>
                  `- ${s.id}: ${s.title} | $${s.price} | ATC=${s.analytics.addToCartRate}% | rev=$${s.analytics.revenue}`,
              )
              .join('\n')}`
          : '',
        croRules.length > 0
          ? `CRO Memory Rules:\n${croRules.map((r) => `- ${r.content}`).join('\n')}`
          : '',
        `STRICT RULES: Never duplicate products across grid cards. Only reference real cardIds and replacementSkuIds listed above. Ensure projected Est. Conversion% strictly increases.`,
        `Return valid JSON matching the merchandising audit schema.`,
      ]
        .filter(Boolean)
        .join('\n\n');

      try {
        const res = await aiCaller(
          {
            systemPrompt:
              'Respond strictly as valid JSON matching the merchandising audit schema. Use only real cardIds and replacementSkuIds from the prompt.',
            messages: [{ role: 'user', content: prompt }],
            jsonSchema: {
              name: 'rsi_auto_optimize',
              schema: MERCHANDISING_AUDIT_JSON_SCHEMA,
            },
          },
          byokConfig,
        );

        const parsed = (res.json ?? extractJsonFromText(res.text)) as
          | AiMerchandisingAuditResult
          | undefined;
        if (
          !parsed ||
          !parsed.summary ||
          !parsed.heroSuggestion ||
          !Array.isArray(parsed.cardRecommendations)
        ) {
          return { hyp, parsed: undefined, error: 'Invalid CRO JSON payload.' };
        }
        return { hyp, parsed, error: undefined as string | undefined };
      } catch (err) {
        return {
          hyp,
          parsed: undefined,
          error: err instanceof Error ? err.message : 'AI provider call failed.',
        };
      }
    }),
  );

  if (hypothesisRuns.every((h) => h.error && !h.parsed)) {
    throw new Error(hypothesisRuns[0].error || 'RSI Auto-Optimize received invalid JSON from AI provider.');
  }

  const validCandidates: Array<{
    hyp: (typeof CRO_HYPOTHESES)[number];
    parsed: AiMerchandisingAuditResult;
    validation: CroCriticValidationResult;
  }> = [];
  const rejectionReasons: string[] = [];

  for (const run of hypothesisRuns) {
    if (!run.parsed) {
      rejectionReasons.push(`${run.hyp.id}: ${run.error || 'Malformed response'}`);
      continue;
    }
    const validation = criticValidateCroProposal({
      doc,
      catalog,
      auditResult: run.parsed,
    });
    if (validation.ok) {
      validCandidates.push({ hyp: run.hyp, parsed: run.parsed, validation });
    } else {
      rejectionReasons.push(`${run.hyp.id}: ${validation.reasons.join(' ')}`);
    }
  }

  if (validCandidates.length === 0) {
    throw new Error(
      `CRO Critic rejected all ${hypothesisRuns.length} hypotheses: ${rejectionReasons.join(' | ')}`,
    );
  }

  validCandidates.sort((a, b) => {
    if (b.validation.atcDeltaPct !== a.validation.atcDeltaPct) {
      return b.validation.atcDeltaPct - a.validation.atcDeltaPct;
    }
    return b.validation.estimatedMonthlyLiftUsd - a.validation.estimatedMonthlyLiftUsd;
  });

  const best = validCandidates[0];
  return {
    hypothesis: best.parsed.summary,
    auditResult: best.parsed,
    baselineAtc: best.validation.baselineAtc,
    projectedAtc: best.validation.projectedAtc,
    atcDeltaPct: best.validation.atcDeltaPct,
    estimatedMonthlyLiftUsd: best.validation.estimatedMonthlyLiftUsd,
    projectedMonthlyRevenueUsd: best.validation.projectedMonthlyRevenueUsd,
    optimizedDoc: best.validation.optimizedDoc,
    candidatesEvaluated: hypothesisRuns.length,
    rejectedCount: hypothesisRuns.length - validCandidates.length,
    criticSummary: `${best.hyp.id} (${best.hyp.label}) selected · ${validCandidates.length}/${hypothesisRuns.length} passed Critic`,
  };
}

export function computeErrorHash(message: string): string {
  const normalized = message
    .toLowerCase()
    .replace(/line\s+\d+|l\d+|\d+/gi, '#')
    .replace(/\s+/g, ' ')
    .trim();
  let hash = 5381;
  for (let i = 0; i < normalized.length; i++) {
    hash = (hash * 33) ^ normalized.charCodeAt(i);
  }
  return (hash >>> 0).toString(16);
}

export class RsiAutoHealCircuitBreaker {
  private attempts = new Map<string, number>();
  private inFlight = new Set<string>();
  private maxAttemptsPerError: number;

  constructor(maxAttemptsPerError = 1) {
    this.maxAttemptsPerError = maxAttemptsPerError;
  }

  getKey(pluginId: string, errorMessage: string): string {
    return `${pluginId}:${computeErrorHash(errorMessage)}`;
  }

  getAttempts(pluginId: string, errorMessage: string): number {
    return this.attempts.get(this.getKey(pluginId, errorMessage)) ?? 0;
  }

  canAttempt(pluginId: string, errorMessage: string): boolean {
    if (this.inFlight.has(pluginId)) return false;
    return this.getAttempts(pluginId, errorMessage) < this.maxAttemptsPerError;
  }

  markStart(pluginId: string, errorMessage: string): string {
    const key = this.getKey(pluginId, errorMessage);
    this.inFlight.add(pluginId);
    this.attempts.set(key, (this.attempts.get(key) ?? 0) + 1);
    return key;
  }

  markDone(pluginId: string): void {
    this.inFlight.delete(pluginId);
  }

  resetPlugin(pluginId: string): void {
    this.inFlight.delete(pluginId);
    for (const key of Array.from(this.attempts.keys())) {
      if (key.startsWith(`${pluginId}:`)) {
        this.attempts.delete(key);
      }
    }
  }
}

export interface ClosedLoopAutoHealResult {
  action: 'healed' | 'circuit_open' | 'skipped' | 'failed';
  pluginId: string;
  errorHash: string;
  updatedPlugin?: StorePlugin;
  updatedMemory: RsiMemory;
  message: string;
}

export async function runClosedLoopAutoHeal(params: {
  plugin: StorePlugin;
  errorMessage: string;
  source: string;
  runtimeLogs: LogEntry[];
  catalog: ProductSku[];
  themeTokens: ThemeTokens;
  rsiMemory: RsiMemory;
  byokConfig?: AiProviderConfig;
  circuitBreaker: RsiAutoHealCircuitBreaker;
  aiCaller?: UnifiedAiCaller;
}): Promise<ClosedLoopAutoHealResult> {
  const {
    plugin,
    errorMessage,
    source,
    runtimeLogs,
    catalog,
    themeTokens,
    rsiMemory,
    byokConfig,
    circuitBreaker,
    aiCaller,
  } = params;

  const errorHash = computeErrorHash(errorMessage);

  if (plugin.isSystem || plugin.reviewStatus === 'needs_manual_review') {
    return {
      action: 'skipped',
      pluginId: plugin.id,
      errorHash,
      updatedMemory: rsiMemory,
      message: `Skipped auto-heal for "${plugin.name}".`,
    };
  }

  if (!circuitBreaker.canAttempt(plugin.id, errorMessage)) {
    const flaggedPlugin: StorePlugin = {
      ...plugin,
      reviewStatus: 'needs_manual_review',
      manualReviewReason: `Recurring ${source} error (${errorHash}): ${errorMessage.slice(0, 140)}`,
    };
    return {
      action: 'circuit_open',
      pluginId: plugin.id,
      errorHash,
      updatedPlugin: flaggedPlugin,
      updatedMemory: rsiMemory,
      message: `Circuit breaker opened for "${plugin.name}" (${plugin.id}:${errorHash}) -> needs_manual_review.`,
    };
  }

  circuitBreaker.markStart(plugin.id, errorMessage);
  try {
    const result = await runRsiLogImprovement({
      plugin,
      runtimeLogs,
      catalog,
      themeTokens,
      rsiMemory,
      byokConfig,
      userNote: `Closed-loop auto-heal triggered by ${source}: ${errorMessage}`,
      aiCaller,
    });

    if (result.ok && result.plugin) {
      const lessonText = `Runtime fix (${source}): "${errorMessage.slice(0, 80)}" -> guard optional props/sku and validate null cases.`;
      let nextMemory = recordRsiLesson(result.updatedMemory, {
        kind: 'anti-pattern',
        content: lessonText,
        sourcePluginName: plugin.name,
        triggerContext: /jsx|compile|syntax/i.test(errorMessage) ? 'jsx_compile' : 'runtime_null_sku',
        utilityScore: 0.9,
      });
      nextMemory = pruneRsiMemory({
        ...nextMemory,
        healedCount: nextMemory.healedCount + 1,
      });

      return {
        action: 'healed',
        pluginId: plugin.id,
        errorHash,
        updatedPlugin: {
          ...result.plugin,
          reviewStatus: 'ok',
          manualReviewReason: undefined,
        },
        updatedMemory: nextMemory,
        message: `Auto-healed "${result.plugin.name}" v${result.plugin.version} from ${source} telemetry.`,
      };
    }

    const errMsg = result.error || 'Auto-heal failed.';
    const isUnconfiguredKey = /API key is required|GEMINI_API_KEY is not configured/i.test(errMsg);
    if (isUnconfiguredKey) {
      return {
        action: 'skipped',
        pluginId: plugin.id,
        errorHash,
        updatedMemory: result.updatedMemory,
        message: `Auto-heal paused: ${errMsg}`,
      };
    }

    return {
      action: 'failed',
      pluginId: plugin.id,
      errorHash,
      updatedPlugin: {
        ...plugin,
        reviewStatus: 'needs_manual_review',
        manualReviewReason: errMsg,
      },
      updatedMemory: result.updatedMemory,
      message: `Auto-heal failed for "${plugin.name}" -> needs_manual_review: ${errMsg}`,
    };
  } finally {
    circuitBreaker.markDone(plugin.id);
  }
}

export function buildDefaultPluginProps(plugin: StorePlugin): Record<string, any> {
  return extractDefaultPropsFromSchema(plugin.propsSchema);
}

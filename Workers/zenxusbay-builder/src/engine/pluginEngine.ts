import * as Babel from '@babel/standalone';
import type {
  PluginPropSchema,
  StoreDocument,
  StoreNode,
  StorePlugin,
} from './types.ts';
import { cloneDoc } from './storeEngine.ts';

export interface PluginCompileError {
  message: string;
  line?: number;
  column?: number;
}

export interface PluginCompileResult {
  compiledCode: string | null;
  error: PluginCompileError | null;
}

export interface PluginSecurityCheckResult {
  valid: boolean;
  violations: string[];
}

export function extractDefaultPropsFromSchema(
  schema: PluginPropSchema[],
): Record<string, any> {
  const defaults: Record<string, any> = {};
  for (const field of schema) {
    defaults[field.key] = field.defaultValue;
  }
  return defaults;
}

export function mergePluginProps(
  schema: PluginPropSchema[],
  nodeProps?: Record<string, any>,
): Record<string, any> {
  return {
    ...extractDefaultPropsFromSchema(schema),
    ...(nodeProps ?? {}),
  };
}

export function parsePropsSchemaJson(
  rawJson: string,
): { schema: PluginPropSchema[] | null; error: string | null } {
  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) {
      return { schema: null, error: 'propsSchema must be a JSON array.' };
    }
    const validTypes = new Set(['text', 'number', 'color', 'boolean', 'select', 'sku-binding']);
    for (let i = 0; i < parsed.length; i++) {
      const item = parsed[i];
      if (!item || typeof item !== 'object') {
        return { schema: null, error: `Field #${i + 1} must be an object.` };
      }
      if (!item.key || typeof item.key !== 'string') {
        return { schema: null, error: `Field #${i + 1} requires a string "key".` };
      }
      if (!item.label || typeof item.label !== 'string') {
        return { schema: null, error: `Field "${item.key}" requires a string "label".` };
      }
      if (!validTypes.has(item.type)) {
        return {
          schema: null,
          error: `Field "${item.key}" has unsupported type "${String(item.type)}".`,
        };
      }
    }
    return { schema: parsed as PluginPropSchema[], error: null };
  } catch (err) {
    return {
      schema: null,
      error: err instanceof Error ? err.message : 'Invalid JSON syntax.',
    };
  }
}

export function validatePluginCodeSecurity(sourceCode: string): PluginSecurityCheckResult {
  const violations: string[] = [];

  const rules: { pattern: RegExp; reason: string }[] = [
    { pattern: /\bdocument\s*\.\s*cookie\b/i, reason: 'Access to document.cookie is forbidden.' },
    { pattern: /\bwindow\s*\.\s*localStorage\b|\blocalStorage\b/i, reason: 'Access to localStorage is forbidden.' },
    { pattern: /\bwindow\s*\.\s*sessionStorage\b|\bsessionStorage\b/i, reason: 'Access to sessionStorage is forbidden.' },
    { pattern: /\bwindow\s*\.\s*(parent|top|opener)\b|\b(parent|top)\s*\.\s*(document|window|location)\b/i, reason: 'Parent frame escape (window.parent/top) is forbidden.' },
    { pattern: /\beval\s*\(/i, reason: 'Dynamic eval() execution is forbidden.' },
    { pattern: /\bnew\s+Function\b/i, reason: 'Dynamic Function constructor is forbidden.' },
    { pattern: /\bXMLHttpRequest\b/i, reason: 'Direct XMLHttpRequest calls are forbidden.' },
    { pattern: /\bnew\s+WebSocket\b/i, reason: 'Direct WebSocket connections are forbidden.' },
    { pattern: /\bdocument\s*\.\s*(write|writeln|domain)\b/i, reason: 'Mutating document.write/domain is forbidden.' },
    { pattern: /<\s*script\b/i, reason: 'Inline <script> injection is forbidden.' },
  ];

  for (const rule of rules) {
    if (rule.pattern.test(sourceCode)) {
      violations.push(rule.reason);
    }
  }

  const fetchMatches = sourceCode.matchAll(/fetch\s*\(\s*(['"`])([^'"`]+)\1/gi);
  for (const match of fetchMatches) {
    const url = match[2];
    if (/^https?:\/\//i.test(url) || /^\/\//.test(url)) {
      violations.push(`External fetch("${url}") is forbidden in storefront plugins.`);
    }
  }

  return {
    valid: violations.length === 0,
    violations,
  };
}

export function normalizePluginModuleCode(sourceCode: string): string {
  let code = sourceCode.trim();
  code = code.replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '');
  code = code.replace(/^\s*export\s+(?=(?:async\s+)?function\b|const\b|let\b|var\b|class\b|type\b|interface\b)/gm, '');
  code = code.replace(/^\s*export\s*\{[^}]*\};?\s*$/gm, '');

  if (/export\s+default\s+function\s+([A-Za-z0-9_]+)/.test(code)) {
    const match = code.match(/export\s+default\s+function\s+([A-Za-z0-9_]+)/);
    const fnName = match?.[1] || 'PluginComponent';
    code = code.replace(/export\s+default\s+function\s+([A-Za-z0-9_]+)/, 'function $1');
    code += `\nvar __PluginDefaultExport__ = ${fnName};`;
  } else if (/export\s+default\s+function\s*\(/.test(code)) {
    code = code.replace(/export\s+default\s+function\s*\(/, 'var __PluginDefaultExport__ = function(');
  } else if (/export\s+default\s+/.test(code)) {
    code = code.replace(/export\s+default\s+/, 'var __PluginDefaultExport__ = ');
  } else if (/function\s+([A-Za-z0-9_]+)/.test(code)) {
    const match = code.match(/function\s+([A-Za-z0-9_]+)/);
    code += `\nvar __PluginDefaultExport__ = ${match?.[1]};`;
  }

  return code;
}

export function compilePluginJsx(
  sourceCode: string,
  filename = 'PluginComponent.tsx',
): PluginCompileResult {
  try {
    const safeFilename =
      filename.endsWith('.tsx') || filename.endsWith('.jsx') ? filename : `${filename}.tsx`;
    const prepared = normalizePluginModuleCode(sourceCode);
    const result = Babel.transform(prepared, {
      filename: safeFilename,
      presets: [['react', { runtime: 'classic' }], 'typescript'],
    });
    const code = result.code
      ? `${result.code}\nreturn typeof __PluginDefaultExport__ !== "undefined" ? __PluginDefaultExport__ : null;`
      : '';
    return {
      compiledCode: code,
      error: null,
    };
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : 'Failed to compile plugin JSX';
    const lineMatch = rawMsg.match(/\((\d+):(\d+)\)/);
    return {
      compiledCode: null,
      error: {
        message: rawMsg,
        line: lineMatch ? Number(lineMatch[1]) : undefined,
        column: lineMatch ? Number(lineMatch[2]) : undefined,
      },
    };
  }
}

export function injectInfiniteLoopGuard(
  compiledJs: string,
  maxIterations = 200_000,
): string {
  if (!compiledJs.trim()) return compiledJs;
  let counterId = 0;

  const loopGuardPlugin = (babelApi: { types: any }) => {
    const t = babelApi.types;
    const guardVisitor = (path: any) => {
      counterId += 1;
      const varId = t.identifier(`__sbLoopCtr_${counterId}`);
      const decl = t.variableDeclaration('var', [
        t.variableDeclarator(varId, t.numericLiteral(0)),
      ]);
      const guardStmt = t.ifStatement(
        t.binaryExpression('>', t.updateExpression('++', varId, true), t.numericLiteral(maxIterations)),
        t.blockStatement([
          t.throwStatement(
            t.newExpression(t.identifier('Error'), [
              t.stringLiteral('Infinite loop protection triggered inside plugin sandbox'),
            ]),
          ),
        ]),
      );

      if (t.isBlockStatement(path.node.body)) {
        path.node.body.body.unshift(guardStmt);
      } else {
        path.node.body = t.blockStatement([guardStmt, path.node.body]);
      }

      if (path.parentPath && path.parentPath.isBlockStatement()) {
        path.insertBefore(decl);
      } else {
        const blockReplacement = t.blockStatement([decl, path.node]);
        path.replaceWith(blockReplacement);
        path.skip();
      }
    };

    return {
      visitor: {
        WhileStatement: guardVisitor,
        DoWhileStatement: guardVisitor,
        ForStatement: guardVisitor,
        ForInStatement: guardVisitor,
        ForOfStatement: guardVisitor,
      },
    };
  };

  try {
    const wrapped = `function __sbWrap__() {\n${compiledJs}\n}`;
    const transformed = Babel.transform(wrapped, {
      parserOpts: { allowReturnOutsideFunction: true },
      plugins: [loopGuardPlugin],
    } as unknown as Parameters<typeof Babel.transform>[1]);
    const out = transformed.code ?? '';
    const openIdx = out.indexOf('{');
    const closeIdx = out.lastIndexOf('}');
    if (openIdx !== -1 && closeIdx > openIdx) {
      return out.slice(openIdx + 1, closeIdx).trim();
    }
    return compiledJs;
  } catch {
    return compiledJs;
  }
}

export function compilePluginForSandbox(
  sourceCode: string,
  filename = 'PluginComponent.tsx',
  maxIterations = 200_000,
): PluginCompileResult {
  const res = compilePluginJsx(sourceCode, filename);
  if (res.error || !res.compiledCode) return res;
  return {
    compiledCode: injectInfiniteLoopGuard(res.compiledCode, maxIterations),
    error: null,
  };
}

export function forkPlugin(
  basePlugin: StorePlugin,
  authorName = 'Vendor',
  authorUid?: string,
): StorePlugin {
  const suffix = Date.now().toString(36).slice(-4);
  return {
    ...structuredClone(basePlugin),
    id: `user-fork-${basePlugin.id.replace(/^(sys-|mkt-|user-)/, '')}-${suffix}`,
    name: `${basePlugin.name} (Fork)`,
    version: '1.0.0',
    latestVersion: '1.0.0',
    author: authorName,
    authorUid,
    basePluginId: basePlugin.id,
    isSystem: false,
    isPublic: false,
    downloadsCount: 0,
    updatedAt: new Date().toISOString().slice(0, 10),
  };
}

export function compareSemver(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export function hasPluginUpdate(
  installed: StorePlugin,
  marketplaceMap: Record<string, StorePlugin>,
): StorePlugin | null {
  const direct = marketplaceMap[installed.id];
  if (direct && compareSemver(direct.version, installed.version) > 0) {
    return direct;
  }
  if (installed.basePluginId && marketplaceMap[installed.basePluginId]) {
    const upstream = marketplaceMap[installed.basePluginId];
    if (compareSemver(upstream.version, installed.version) > 0) {
      return upstream;
    }
  }
  if (installed.latestVersion && compareSemver(installed.latestVersion, installed.version) > 0) {
    return {
      ...installed,
      version: installed.latestVersion,
    };
  }
  return null;
}

export function getEffectiveNodePluginProps(
  doc: StoreDocument,
  nodeId: string,
  plugin?: StorePlugin | null,
): Record<string, any> {
  const node = doc.nodes[nodeId];
  const baseSchema = plugin ? extractDefaultPropsFromSchema(plugin.propsSchema) : {};
  const nodeProps = node?.pluginProps ?? {};

  if (nodeId === 'global-promo-ticker') {
    return {
      ...baseSchema,
      ...nodeProps,
      text: nodeProps.text ?? doc.promoTicker.text,
      bgColor: nodeProps.bgColor ?? doc.promoTicker.bgColor,
      textColor: nodeProps.textColor ?? doc.promoTicker.textColor,
      speedSeconds: nodeProps.speedSeconds ?? doc.promoTicker.speedSeconds,
    };
  }

  if (nodeId === 'page-trust-badges') {
    const items = doc.trustBadges.items;
    return {
      ...baseSchema,
      ...nodeProps,
      badge1Title: nodeProps.badge1Title ?? items[0]?.title ?? 'Instant Delivery',
      badge1Subtitle: nodeProps.badge1Subtitle ?? items[0]?.subtitle ?? '',
      badge2Title: nodeProps.badge2Title ?? items[1]?.title ?? 'Crypto Escrow Protection',
      badge2Subtitle: nodeProps.badge2Subtitle ?? items[1]?.subtitle ?? '',
      badge3Title: nodeProps.badge3Title ?? items[2]?.title ?? 'Verified Releases',
      badge3Subtitle: nodeProps.badge3Subtitle ?? items[2]?.subtitle ?? '',
    };
  }

  if (node?.kind === 'card' && doc.cards[nodeId]) {
    const card = doc.cards[nodeId];
    return {
      ...baseSchema,
      ...(card.pluginProps ?? {}),
      ...nodeProps,
      skuId: nodeProps.skuId ?? card.skuId,
      buttonLabel: nodeProps.buttonLabel ?? card.buttonLabel,
    };
  }

  return {
    ...baseSchema,
    ...nodeProps,
  };
}

export function updateNodePluginProps(
  doc: StoreDocument,
  nodeId: string,
  patch: Record<string, any>,
): StoreDocument {
  const node = doc.nodes[nodeId];
  if (!node) return doc;
  const next = cloneDoc(doc);
  const targetNode = next.nodes[nodeId];
  targetNode.pluginProps = {
    ...(targetNode.pluginProps ?? {}),
    ...patch,
  };

  if (nodeId === 'global-promo-ticker') {
    if (typeof patch.text === 'string') next.promoTicker.text = patch.text;
    if (typeof patch.bgColor === 'string') next.promoTicker.bgColor = patch.bgColor;
    if (typeof patch.textColor === 'string') next.promoTicker.textColor = patch.textColor;
    if (typeof patch.speedSeconds === 'number') next.promoTicker.speedSeconds = patch.speedSeconds;
  }

  if (nodeId === 'page-trust-badges') {
    const items = [...next.trustBadges.items];
    if (items[0]) {
      if (typeof patch.badge1Title === 'string') items[0].title = patch.badge1Title;
      if (typeof patch.badge1Subtitle === 'string') items[0].subtitle = patch.badge1Subtitle;
    }
    if (items[1]) {
      if (typeof patch.badge2Title === 'string') items[1].title = patch.badge2Title;
      if (typeof patch.badge2Subtitle === 'string') items[1].subtitle = patch.badge2Subtitle;
    }
    if (items[2]) {
      if (typeof patch.badge3Title === 'string') items[2].title = patch.badge3Title;
      if (typeof patch.badge3Subtitle === 'string') items[2].subtitle = patch.badge3Subtitle;
    }
    next.trustBadges = { items };
  }

  if (node.kind === 'card' && next.cards[nodeId]) {
    next.cards[nodeId].pluginProps = {
      ...(next.cards[nodeId].pluginProps ?? {}),
      ...patch,
    };
    if (typeof patch.skuId === 'string') {
      next.cards[nodeId].skuId = patch.skuId;
    }
    if (typeof patch.buttonLabel === 'string') {
      next.cards[nodeId].buttonLabel = patch.buttonLabel;
    }
  }

  return next;
}

export function insertCustomPluginSection(
  doc: StoreDocument,
  plugin: StorePlugin,
  insertIndex?: number,
): { doc: StoreDocument; nodeId: string } {
  const next = cloneDoc(doc);

  if (plugin.targetKind === 'promo-ticker' && next.nodes['global-promo-ticker']) {
    next.nodes['global-promo-ticker'].visible = true;
    next.nodes['global-promo-ticker'].pluginId = plugin.id;
    next.nodes['global-promo-ticker'].pluginProps = extractDefaultPropsFromSchema(plugin.propsSchema);
    return { doc: next, nodeId: 'global-promo-ticker' };
  }

  if (plugin.targetKind === 'trust-badges' && next.nodes['page-trust-badges']) {
    next.nodes['page-trust-badges'].visible = true;
    next.nodes['page-trust-badges'].pluginId = plugin.id;
    next.nodes['page-trust-badges'].pluginProps = extractDefaultPropsFromSchema(plugin.propsSchema);
    const idx =
      typeof insertIndex === 'number'
        ? Math.max(0, Math.min(insertIndex, next.pageOrder.length))
        : next.pageOrder.indexOf('page-trust-badges');
    const existing = next.pageOrder.indexOf('page-trust-badges');
    if (existing !== -1 && typeof insertIndex === 'number') {
      next.pageOrder.splice(existing, 1);
      next.pageOrder.splice(Math.min(idx, next.pageOrder.length), 0, 'page-trust-badges');
    }
    if (next.pages?.home) {
      next.pages.home.pageOrder = [...next.pageOrder];
    }
    return { doc: next, nodeId: 'page-trust-badges' };
  }

  const nodeId = `page-plugin-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`;
  const newNode: StoreNode = {
    id: nodeId,
    name: plugin.name,
    kind: 'custom-plugin',
    scope: 'page',
    visible: true,
    locked: false,
    parentId: null,
    childrenIds: [],
    pluginId: plugin.id,
    pluginProps: extractDefaultPropsFromSchema(plugin.propsSchema),
  };

  next.nodes[nodeId] = newNode;
  const targetIdx =
    typeof insertIndex === 'number'
      ? Math.max(0, Math.min(insertIndex, next.pageOrder.length))
      : next.pageOrder.length;
  next.pageOrder.splice(targetIdx, 0, nodeId);
  if (next.pages?.home) {
    next.pages.home.pageOrder = [...next.pageOrder];
  }

  return { doc: next, nodeId };
}

export function bindPluginToCardNode(
  doc: StoreDocument,
  cardId: string,
  plugin: StorePlugin,
): StoreDocument {
  const node = doc.nodes[cardId];
  const card = doc.cards[cardId];
  if (!node || !card) return doc;

  const next = cloneDoc(doc);
  const defaults = extractDefaultPropsFromSchema(plugin.propsSchema);
  const mergedProps = {
    ...defaults,
    skuId: card.skuId,
    buttonLabel: card.buttonLabel,
  };
  next.nodes[cardId].pluginId = plugin.id;
  next.nodes[cardId].pluginProps = mergedProps;
  next.cards[cardId].pluginId = plugin.id;
  next.cards[cardId].pluginProps = mergedProps;
  return next;
}

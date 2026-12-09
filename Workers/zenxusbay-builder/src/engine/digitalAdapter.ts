import {
  createInitialStoreDocument,
  DIGITAL_PLACEHOLDER_CATALOG,
  makeDefaultCard,
} from './initialData.ts';
import { applyThemePresetToDocument } from './presets.ts';
import type {
  ArtworkId,
  BuilderStoreSummary,
  CardConfig,
  DigitalTemplateId,
  DigitalTemplateMode,
  ProductSku,
  SmartCardPreset,
  StoreDocument,
  StoreNode,
  ThemePresetId,
} from './types.ts';

export interface DigitalProductRow {
  id: string;
  title: string;
  category?: string;
  price: number;
  compareAtPrice?: number;
  imageUrl?: string | null;
  deliveryType?: string;
  version?: string;
  rating?: number;
  reviewCount?: number;
  status?: string;
}

export interface DigitalTemplateDefinition {
  id: DigitalTemplateId;
  name: string;
  nameRu: string;
  description: string;
  descriptionRu: string;
  themePresetId: ThemePresetId;
  cardPreset: SmartCardPreset;
  heroHeadline: string;
  heroSubtitle: string;
  ctaLabel: string;
  promoText: string;
  navLinks: string[];
  showPromoTicker: boolean;
  showTrustBadges: boolean;
  showFeaturedCollection: boolean;
  accentHex: string;
}

export const DIGITAL_TEMPLATES: DigitalTemplateDefinition[] = [
  {
    id: 'dev-saas',
    name: 'Dev SaaS & Scripts',
    nameRu: 'Dev SaaS и Скрипты',
    description: 'Dark Tech layout built for developer boilerplates, CLI tools & APIs',
    descriptionRu: 'Тёмная технологичная витрина для скриптов, CLI, API и SaaS-наборов',
    themePresetId: 'dark-tech',
    cardPreset: 'quick-order',
    heroHeadline: 'Production Code & Developer Toolkits',
    heroSubtitle: 'Self-hosted boilerplates, workers, and CLI scripts with instant Git-ready download and crypto checkout.',
    ctaLabel: 'Browse Dev Kits',
    promoText: 'INSTANT ZIP & LICENSE DELIVERY · VERIFIED BUILDS',
    navLinks: ['Home', 'Tools', 'Docs'],
    showPromoTicker: true,
    showTrustBadges: true,
    showFeaturedCollection: true,
    accentHex: '#3B82F6',
  },
  {
    id: 'ui-assets',
    name: 'UI Kits & Design Assets',
    nameRu: 'UI-киты и Дизайн',
    description: 'Crisp Swiss Minimal grid highlighting component packs & Figma systems',
    descriptionRu: 'Минималистичная витрина для дизайн-систем, иконок и шаблонов интерфейсов',
    themePresetId: 'swiss-minimal',
    cardPreset: 'editorial',
    heroHeadline: 'Architectural Design Systems & UI Kits',
    heroSubtitle: 'Tokenized Figma libraries and React components crafted for fast product launches.',
    ctaLabel: 'Explore UI Assets',
    promoText: 'COMMERCIAL DESIGN LICENSES · INSTANT DOWNLOAD',
    navLinks: ['Home', 'UI Kits', 'Changelog'],
    showPromoTicker: false,
    showTrustBadges: true,
    showFeaturedCollection: true,
    accentHex: '#18181B',
  },
  {
    id: 'ai-pack',
    name: 'AI Prompts & Workflows',
    nameRu: 'AI Пакеты и Промпты',
    description: 'High-contrast workspace theme for agent workflows, prompts & datasets',
    descriptionRu: 'Контрастная витрина для AI-агентов, промпт-паков и автоматизаций',
    themePresetId: 'high-contrast-brutalism',
    cardPreset: 'quick-order',
    heroHeadline: 'Autonomous AI Packs & Prompt Pipelines',
    heroSubtitle: 'Tested system prompts, JSON schemas, and automation templates ready to deploy.',
    ctaLabel: 'Get AI Packs',
    promoText: 'READY-TO-RUN AI WORKFLOWS · INSTANT ACCESS',
    navLinks: ['Home', 'AI Packs', 'FAQ'],
    showPromoTicker: true,
    showTrustBadges: true,
    showFeaturedCollection: false,
    accentHex: '#FF3E00',
  },
  {
    id: 'license-keys',
    name: 'License Keys & Access',
    nameRu: 'Лицензионные ключи',
    description: 'Conversion-focused storefront for instant software serial keys & seats',
    descriptionRu: 'Быстрая витрина для мгновенной выдачи серийных ключей и подписок',
    themePresetId: 'swiss-minimal',
    cardPreset: 'marketplace',
    heroHeadline: 'Verified Software Licenses & Pro Keys',
    heroSubtitle: 'Automated license key vault delivery right after on-chain confirmation.',
    ctaLabel: 'View Licenses',
    promoText: '100% VERIFIED SERIAL KEYS · CRYPTO ESCROW',
    navLinks: ['Home', 'Keys', 'Support'],
    showPromoTicker: true,
    showTrustBadges: true,
    showFeaturedCollection: false,
    accentHex: '#2563EB',
  },
  {
    id: 'creator-flagship',
    name: 'Creator Flagship',
    nameRu: 'Флагман автора',
    description: 'Editorial studio storefront showcasing your signature digital releases',
    descriptionRu: 'Премиальная авторская витрина для курсов, плагинов и флагманских релизов',
    themePresetId: 'soft-luxury',
    cardPreset: 'editorial',
    heroHeadline: 'Independent Digital Releases & Studio Goods',
    heroSubtitle: 'Curated tools, templates, and digital editions crafted by independent creators.',
    ctaLabel: 'Browse Flagship',
    promoText: 'DIRECT FROM CREATOR · INSTANT VAULT ACCESS',
    navLinks: ['Home', 'Releases', 'About'],
    showPromoTicker: false,
    showTrustBadges: true,
    showFeaturedCollection: true,
    accentHex: '#78350F',
  },
];

const DIGITAL_ARTWORKS: ArtworkId[] = [
  'digital-saas',
  'digital-ui',
  'digital-ai',
  'digital-key',
  'digital-code',
  'digital-api',
];

function pickDigitalArtwork(category: string, index: number): ArtworkId {
  const lower = category.toLowerCase();
  if (lower.includes('ui') || lower.includes('design') || lower.includes('figma')) return 'digital-ui';
  if (lower.includes('ai') || lower.includes('prompt')) return 'digital-ai';
  if (lower.includes('key') || lower.includes('license')) return 'digital-key';
  if (lower.includes('api') || lower.includes('sdk')) return 'digital-api';
  if (lower.includes('script') || lower.includes('code')) return 'digital-code';
  return DIGITAL_ARTWORKS[index % DIGITAL_ARTWORKS.length];
}

export function mapDigitalProductToSku(
  product: DigitalProductRow,
  index = 0,
): ProductSku {
  const category = (product.category || 'Digital').trim() || 'Digital';
  const badge =
    product.deliveryType === 'LICENSE_KEY'
      ? 'Instant Key'
      : product.version
        ? `v${product.version}`
        : 'Instant File';
  const views = Math.max(120, Number(product.reviewCount || 0) * 85 + 240);
  const addToCartRate = Number(
    Math.min(28, Math.max(8, (Number(product.rating || 4.8) * 3.1))).toFixed(1),
  );
  return {
    id: product.id,
    sku: product.id.toUpperCase(),
    title: product.title,
    category,
    price: Number(product.price) || 0,
    compareAtPrice:
      typeof product.compareAtPrice === 'number' && product.compareAtPrice > product.price
        ? product.compareAtPrice
        : undefined,
    badge,
    sizes: ['License'],
    artworkId: pickDigitalArtwork(category, index),
    customImageUrl: product.imageUrl || undefined,
    stock: 999,
    isPlaceholder: false,
    deliveryType: product.deliveryType || 'INSTANT_FILE',
    version: product.version || '1.0.0',
    analytics: {
      views,
      addToCartRate,
      revenue: Math.round((Number(product.price) || 0) * Math.max(4, Number(product.reviewCount || 8))),
    },
  };
}

export function getDigitalTemplateDefinition(id: DigitalTemplateId): DigitalTemplateDefinition {
  return DIGITAL_TEMPLATES.find((t) => t.id === id) ?? DIGITAL_TEMPLATES[0];
}

export function syncGridCardsWithCatalog(
  doc: StoreDocument,
  catalogInput: ProductSku[],
  preferredPreset?: SmartCardPreset,
): StoreDocument {
  const effectiveCatalog = catalogInput.length > 0 ? catalogInput : DIGITAL_PLACEHOLDER_CATALOG;
  const next = structuredClone(doc);

  // Preserve custom card styles matched by skuId if present
  const existingBySku = new Map<string, CardConfig>();
  Object.values(next.cards).forEach((c) => {
    if (!existingBySku.has(c.skuId)) existingBySku.set(c.skuId, c);
  });

  // Remove old card nodes cleanly
  for (const [nid, node] of Object.entries(next.nodes)) {
    if (node.kind === 'card') {
      delete next.nodes[nid];
    }
  }

  const nextCards: Record<string, CardConfig> = {};
  const nextCardIds: string[] = [];

  effectiveCatalog.forEach((sku, idx) => {
    const existing = existingBySku.get(sku.id);
    const cid = existing?.id || `card-${idx + 1}`;
    nextCardIds.push(cid);
    if (existing) {
      nextCards[cid] = {
        ...existing,
        id: cid,
        skuId: sku.id,
      };
    } else {
      nextCards[cid] = makeDefaultCard(cid, sku.id, preferredPreset || 'marketplace');
    }

    next.nodes[cid] = {
      id: cid,
      name: sku.title,
      kind: 'card',
      scope: 'page',
      visible: true,
      locked: false,
      parentId: 'page-grid',
      childrenIds: [],
      pluginId: 'sys-product-card',
    };
  });

  next.cards = nextCards;
  if (next.nodes['page-grid']) {
    next.nodes['page-grid'].childrenIds = nextCardIds;
  }
  next.featuredCollection = {
    ...next.featuredCollection,
    pinnedSkuIds: effectiveCatalog.slice(0, 3).map((s) => s.id),
  };

  // Sync home pageOrder <-> doc.pageOrder
  if (next.pages?.home) {
    next.pages.home.pageOrder = [...next.pageOrder];
  }

  return next;
}

export function buildInitialStoreDoc(
  mode: DigitalTemplateMode,
  seller: Pick<BuilderStoreSummary, 'name' | 'slug'> & { customDomain?: string | null },
  catalog: ProductSku[],
): StoreDocument {
  const effectiveCatalog = catalog.length > 0 ? catalog : DIGITAL_PLACEHOLDER_CATALOG;
  const brandName = (seller.name || seller.slug || 'ZENXUSBAY').toUpperCase();
  const base = createInitialStoreDocument(effectiveCatalog);
  return applyStorefrontTemplate(base, mode, { ...seller, name: brandName }, effectiveCatalog);
}

export function applyStorefrontTemplate(
  currentDoc: StoreDocument,
  mode: DigitalTemplateMode,
  seller: Pick<BuilderStoreSummary, 'name' | 'slug'> & { customDomain?: string | null },
  catalog: ProductSku[],
): StoreDocument {
  const effectiveCatalog = catalog.length > 0 ? catalog : DIGITAL_PLACEHOLDER_CATALOG;
  const storeName = seller.name || seller.slug || currentDoc.storeName || 'ZenxusBay Store';
  const brandName = storeName.toUpperCase();
  const synced = syncGridCardsWithCatalog(
    currentDoc,
    effectiveCatalog,
    mode === 'blank' ? 'marketplace' : getDigitalTemplateDefinition(mode).cardPreset,
  );

  const canonicalHomeOrder = [
    'page-hero',
    'page-trust-badges',
    'page-featured-collection',
    'page-catalog',
  ];
  const extraPageSections = (synced.pageOrder || []).filter(
    (id) => !canonicalHomeOrder.includes(id),
  );
  const fullPageOrder = [...canonicalHomeOrder, ...extraPageSections];

  if (mode === 'blank') {
    const blankNodes: Record<string, StoreNode> = structuredClone(synced.nodes);
    if (blankNodes['global-header']) blankNodes['global-header'].visible = true;
    if (blankNodes['page-catalog']) blankNodes['page-catalog'].visible = true;
    if (blankNodes['global-footer']) blankNodes['global-footer'].visible = true;
    if (blankNodes['page-hero']) blankNodes['page-hero'].visible = false;
    if (blankNodes['page-trust-badges']) blankNodes['page-trust-badges'].visible = false;
    if (blankNodes['page-featured-collection']) blankNodes['page-featured-collection'].visible = false;
    if (blankNodes['global-promo-ticker']) blankNodes['global-promo-ticker'].visible = false;

    const blankDoc: StoreDocument = {
      ...synced,
      storeName,
      ogTitle: `${storeName} — Digital Storefront`,
      ogDescription: `${storeName} digital goods storefront powered by ZenxusBay.`,
      nodes: blankNodes,
      pageOrder: [...fullPageOrder],
      pages: {
        ...(synced.pages ?? {}),
        home: {
          id: 'home',
          slug: '',
          title: 'Home',
          seoMeta: {
            title: `${storeName} — Digital Storefront`,
            description: `${storeName} digital goods storefront.`,
          },
          pageOrder: [...fullPageOrder],
          isSystemTemplate: true,
        },
      },
      header: {
        ...synced.header,
        brandName,
        navLinks: ['Home', 'Catalog'],
      },
      footer: {
        ...synced.footer,
        copyright: `© ${new Date().getFullYear()} ${storeName}.`,
      },
    };
    return applyThemePresetToDocument(blankDoc, 'swiss-minimal');
  }

  const tpl = getDigitalTemplateDefinition(mode);
  const nodes: Record<string, StoreNode> = structuredClone(synced.nodes);
  if (nodes['global-header']) nodes['global-header'].visible = true;
  if (nodes['page-catalog']) nodes['page-catalog'].visible = true;
  if (nodes['global-footer']) nodes['global-footer'].visible = true;
  if (nodes['page-hero']) nodes['page-hero'].visible = true;
  if (nodes['page-trust-badges']) nodes['page-trust-badges'].visible = tpl.showTrustBadges;
  if (nodes['page-featured-collection']) {
    nodes['page-featured-collection'].visible = tpl.showFeaturedCollection;
  }
  if (nodes['global-promo-ticker']) {
    nodes['global-promo-ticker'].visible = tpl.showPromoTicker;
    nodes['global-promo-ticker'].pluginProps = {
      ...(nodes['global-promo-ticker'].pluginProps ?? {}),
      text: tpl.promoText,
    };
  }

  Object.keys(synced.cards).forEach((cid) => {
    const c = synced.cards[cid];
    synced.cards[cid] = {
      ...c,
      preset: tpl.cardPreset,
      buttonLabel:
        tpl.cardPreset === 'quick-order'
          ? 'Buy Instant'
          : tpl.cardPreset === 'editorial'
            ? 'Get Release'
            : 'Buy Now',
    };
  });

  const nextDoc: StoreDocument = {
    ...synced,
    storeName,
    ogTitle: `${storeName} — ${tpl.heroHeadline}`,
    ogDescription: tpl.heroSubtitle,
    nodes,
    pageOrder: [...fullPageOrder],
    pages: {
      ...(synced.pages ?? {}),
      home: {
        id: 'home',
        slug: '',
        title: 'Home',
        seoMeta: {
          title: `${storeName} — ${tpl.heroHeadline}`,
          description: tpl.heroSubtitle,
        },
        pageOrder: [...fullPageOrder],
        isSystemTemplate: true,
      },
    },
    promoTicker: {
      ...synced.promoTicker,
      text: tpl.promoText,
    },
    header: {
      ...synced.header,
      brandName,
      navLinks: tpl.navLinks,
    },
    hero: {
      ...synced.hero,
      headline: tpl.heroHeadline,
      subtitle: tpl.heroSubtitle,
      ctaLabel: tpl.ctaLabel,
    },
    footer: {
      ...synced.footer,
      copyright: `© ${new Date().getFullYear()} ${storeName}. Powered by ZenxusBay.`,
    },
  };

  return applyThemePresetToDocument(nextDoc, tpl.themePresetId);
}

/**
 * Strips executable scripts, event handlers, embedded frames, and unsafe URIs from storefront HTML,
 * preserving structured application/ld+json blocks safely.
 */
export function sanitizeStorefrontHtml(html: string): string {
  if (!html || typeof html !== 'string') return '';
  let clean = html;

  // Replace non-JSON-LD scripts entirely, and neutralize </script inside JSON-LD
  clean = clean.replace(
    /<script\b([^>]*)>([\s\S]*?)<\/script>/gi,
    (_match, attrs: string, body: string) => {
      if (/type\s*=\s*["']application\/ld\+json["']/i.test(attrs)) {
        try {
          const parsed = JSON.parse(body);
          return `<script type="application/ld+json">${JSON.stringify(parsed).replace(/</g, '\\u003c')}</script>`;
        } catch {
          return '';
        }
      }
      return '';
    },
  );

  // Remove dangerous tags (iframe, object, embed, base, meta http-equiv)
  clean = clean.replace(/<(iframe|object|embed|applet|base)\b[\s\S]*?<\/\1>/gi, '');
  clean = clean.replace(/<(iframe|object|embed|applet|base)\b[^>]*\/?>/gi, '');
  clean = clean.replace(/<meta\b[^>]*http-equiv\s*=[^>]*>/gi, '');

  // Remove inline event handlers (onclick=, onload=, onerror=, etc.)
  clean = clean.replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  // Neutralize javascript:/vbscript:/data:text/html URIs in href/src/action
  clean = clean.replace(
    /\s(href|src|action|formaction)\s*=\s*(["'])\s*(javascript:|vbscript:|data:text\/html)[^"']*\2/gi,
    ' $1="#"',
  );

  // Neutralize CSS expressions or url(javascript:)
  clean = clean.replace(/expression\s*\([^)]*\)/gi, 'none');
  clean = clean.replace(/url\s*\(\s*['"]?\s*javascript:[^)]*\)/gi, 'none');

  return clean;
}

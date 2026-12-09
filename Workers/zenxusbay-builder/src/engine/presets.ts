import { createInitialStoreDocument, makeDefaultCard, PRODUCT_CATALOG } from './initialData.ts';
import type {
  Locale,
  NichePresetId,
  ProductSku,
  SmartCardPreset,
  StoreDocument,
  StorePlugin,
  ThemePresetId,
  ThemeTokens,
} from './types.ts';

export interface ThemePresetDefinition {
  id: ThemePresetId;
  name: string;
  nameRu: string;
  description: string;
  descriptionRu: string;
  tokens: ThemeTokens;
  heroAccentBg: string;
  previewSwatches: [string, string, string];
}

export const THEME_PRESETS: ThemePresetDefinition[] = [
  {
    id: 'swiss-minimal',
    name: 'Swiss Minimal',
    nameRu: 'Swiss Minimal',
    description: 'White canvas, #18181B accents, 4px radius, crisp typography',
    descriptionRu: 'Белый фон, акценты #18181B, радиус 4px, строгая сетка',
    tokens: {
      canvasBg: '#FFFFFF',
      surface: '#FFFFFF',
      border: '#E4E4E7',
      primaryAction: '#18181B',
      primaryActionText: '#FFFFFF',
      textPrimary: '#09090B',
      textMuted: '#52525B',
      radiusScale: 6,
      fontHeading: 'Outfit',
      fontBody: 'Plus Jakarta Sans',
      cardStyle: 'clean',
      motionPreset: 'subtle',
      themePresetId: 'swiss-minimal',
    },
    heroAccentBg: '#F4F4F5',
    previewSwatches: ['#FFFFFF', '#18181B', '#E4E4E7'],
  },
  {
    id: 'dark-tech',
    name: 'Dark Tech',
    nameRu: 'Dark Tech',
    description: '#09090B canvas, #141417 cards, #3B82F6 neon accent, JetBrains Mono',
    descriptionRu: 'Тёмный фон #09090B, карточки #141417, синий неон #3B82F6, Mono',
    tokens: {
      canvasBg: '#09090B',
      surface: '#141417',
      border: '#27272A',
      primaryAction: '#3B82F6',
      primaryActionText: '#FFFFFF',
      textPrimary: '#F4F4F5',
      textMuted: '#A1A1AA',
      radiusScale: 8,
      fontHeading: 'Outfit',
      fontBody: 'JetBrains Mono',
      cardStyle: 'dark-tech',
      motionPreset: 'subtle',
      themePresetId: 'dark-tech',
    },
    heroAccentBg: '#18181B',
    previewSwatches: ['#09090B', '#141417', '#3B82F6'],
  },
  {
    id: 'soft-luxury',
    name: 'Editorial Studio',
    nameRu: 'Editorial Studio',
    description: 'Warm cream #FAF7F2, #78350F accents, 14px soft radius',
    descriptionRu: 'Кремовый фон #FAF7F2, тёплые акценты #78350F, радиус 14px',
    tokens: {
      canvasBg: '#FAF7F2',
      surface: '#FFFDF9',
      border: '#E7DDD0',
      primaryAction: '#78350F',
      primaryActionText: '#FFFBEB',
      textPrimary: '#292018',
      textMuted: '#78685A',
      radiusScale: 14,
      fontHeading: 'Outfit',
      fontBody: 'Plus Jakarta Sans',
      cardStyle: 'soft-luxury',
      motionPreset: 'editorial',
      themePresetId: 'soft-luxury',
    },
    heroAccentBg: '#F3ECE2',
    previewSwatches: ['#FAF7F2', '#78350F', '#E7DDD0'],
  },
  {
    id: 'high-contrast-brutalism',
    name: 'High-Contrast Brutalism',
    nameRu: 'Brutalism',
    description: 'Sharp 0px corners, 2px #000 borders, high-signal accents',
    descriptionRu: 'Контрастные рамки 2px #000, яркие акценты, радиус 0px',
    tokens: {
      canvasBg: '#F4F4F0',
      surface: '#FFFFFF',
      border: '#000000',
      primaryAction: '#FF3E00',
      primaryActionText: '#FFFFFF',
      textPrimary: '#000000',
      textMuted: '#27272A',
      radiusScale: 0,
      fontHeading: 'Outfit',
      fontBody: 'JetBrains Mono',
      cardStyle: 'brutalism',
      motionPreset: 'none',
      themePresetId: 'high-contrast-brutalism',
    },
    heroAccentBg: '#FFE600',
    previewSwatches: ['#F4F4F0', '#000000', '#FF3E00'],
  },
];

export function getThemePresetById(id: ThemePresetId): ThemePresetDefinition {
  return THEME_PRESETS.find((p) => p.id === id) ?? THEME_PRESETS[0];
}

export function applyThemePresetToDocument(
  doc: StoreDocument,
  presetId: ThemePresetId,
): StoreDocument {
  const preset = getThemePresetById(presetId);
  const t = preset.tokens;
  const isDark = presetId === 'dark-tech';

  const nextCards: StoreDocument['cards'] = {};
  for (const [cardId, card] of Object.entries(doc.cards)) {
    if (!card.useGlobalTokens) {
      nextCards[cardId] = card;
      continue;
    }
    nextCards[cardId] = {
      ...card,
      cardRadius: { value: t.radiusScale, unit: 'px' },
      buttonRadius: { value: presetId === 'high-contrast-brutalism' ? 0 : Math.min(t.radiusScale, 10), unit: 'px' },
      states: {
        normal: {
          ...card.states.normal,
          cardBg: t.surface,
          borderColor: t.border,
          buttonBg: t.primaryAction,
          buttonText: t.primaryActionText,
          shadowLevel: presetId === 'soft-luxury' ? 'sm' : 'none',
        },
        hover: {
          ...card.states.hover,
          cardBg: isDark ? '#1B1C22' : presetId === 'soft-luxury' ? '#FFFBF4' : '#FAFAFA',
          borderColor: t.primaryAction,
          buttonBg: t.primaryAction,
          buttonText: t.primaryActionText,
        },
        active: {
          ...card.states.active,
          cardBg: isDark ? '#181A20' : t.surface,
          borderColor: t.primaryAction,
          buttonBg: t.primaryAction,
          buttonText: t.primaryActionText,
        },
      },
    };
  }

  return {
    ...doc,
    themeTokens: {
      ...doc.themeTokens,
      ...t,
      motionPreset: t.motionPreset ?? doc.themeTokens.motionPreset ?? 'subtle',
    },
    hero: {
      ...doc.hero,
      ctaBg: t.primaryAction,
      accentCardBg: preset.heroAccentBg,
    },
    cartDrawer: {
      ...doc.cartDrawer,
      accentColor: t.primaryAction,
    },
    promoTicker: {
      ...doc.promoTicker,
      bgColor: isDark ? '#141417' : t.primaryAction,
      textColor: isDark ? '#F4F4F5' : t.primaryActionText,
    },
    cards: nextCards,
  };
}

export type StockMediaTag = 'Minimalist' | 'SaaS' | 'UI Kit' | 'AI' | 'Code';

export interface StockMediaItem {
  id: string;
  title: string;
  titleRu: string;
  url: string;
  tags: StockMediaTag[];
  aspect: 'square' | 'wide';
}

export const STOCK_MEDIA_TAGS: StockMediaTag[] = [
  'Minimalist',
  'SaaS',
  'UI Kit',
  'AI',
  'Code',
];

export const STOCK_MEDIA_LIBRARY: StockMediaItem[] = [
  {
    id: 'stk-saas-1',
    title: 'Developer Workspace Cover',
    titleRu: 'Рабочее пространство разработчика',
    url: '/assets/aistudio/image_37eabc2e.png',
    tags: ['SaaS', 'Code', 'Minimalist'],
    aspect: 'wide',
  },
  {
    id: 'stk-ui-1',
    title: 'Design System Preview Banner',
    titleRu: 'Обложка UI-системы',
    url: '/assets/aistudio/image_ff840c9a.png',
    tags: ['UI Kit', 'Minimalist'],
    aspect: 'wide',
  },
  {
    id: 'stk-ai-1',
    title: 'AI Automation Visual',
    titleRu: 'Визуал для AI-инструментов',
    url: '/assets/aistudio/photo_1_2026-11-21_20-22-45_cb0537c1.jpg',
    tags: ['AI', 'SaaS'],
    aspect: 'square',
  },
  {
    id: 'stk-code-1',
    title: 'Creator Release Card',
    titleRu: 'Карточка цифрового релиза',
    url: '/assets/aistudio/photo_2_2026-11-21_20-22-45_19e0fbfc.jpg',
    tags: ['Code', 'UI Kit'],
    aspect: 'square',
  },
];

export interface NicheStarterKitInfo {
  id: NichePresetId;
  title: string;
  titleRu: string;
  subtitle: string;
  subtitleRu: string;
  brandName: string;
  themePresetId: ThemePresetId;
  cardPreset: SmartCardPreset;
  previewImageUrl: string;
  accentHex: string;
}

export const NICHE_STARTER_KITS: NicheStarterKitInfo[] = [
  {
    id: 'tech-gadgets',
    title: 'Dev SaaS & Tools',
    titleRu: 'Dev SaaS и Скрипты',
    subtitle: 'Dark Tech canvas, monospace specs & quick-buy license cards',
    subtitleRu: 'Тёмная витрина для CLI, скриптов и SaaS-инструментов',
    brandName: 'DEV KIT',
    themePresetId: 'dark-tech',
    cardPreset: 'quick-order',
    previewImageUrl: '/assets/aistudio/image_37eabc2e.png',
    accentHex: '#3B82F6',
  },
  {
    id: 'minimalist-home',
    title: 'UI Systems & Templates',
    titleRu: 'UI-киты и Шаблоны',
    subtitle: 'Clean editorial layout for design systems & Framer kits',
    subtitleRu: 'Чистая витрина для дизайн-систем и шаблонов',
    brandName: 'UI STUDIO',
    themePresetId: 'swiss-minimal',
    cardPreset: 'editorial',
    previewImageUrl: '/assets/aistudio/image_ff840c9a.png',
    accentHex: '#18181B',
  },
];

export function buildDocumentFromCustomCatalog(params: {
  storeName: string;
  brandName: string;
  headline: string;
  subtitle: string;
  ctaLabel: string;
  heroImageUrl?: string;
  navLinks: string[];
  themePresetId: ThemePresetId;
  cardPreset: SmartCardPreset;
  catalog: ProductSku[];
  copyright: string;
  promoText: string;
}): { doc: StoreDocument; catalog: ProductSku[] } {
  const base = createInitialStoreDocument(params.catalog);
  const cards: StoreDocument['cards'] = {};
  const cardIds: string[] = [];

  params.catalog.forEach((sku, idx) => {
    const cid = `card-${idx + 1}`;
    cardIds.push(cid);
    const card = makeDefaultCard(cid, sku.id, params.cardPreset);
    card.buttonLabel =
      params.cardPreset === 'editorial'
        ? 'Get Release'
        : params.cardPreset === 'quick-order'
          ? 'Buy Instant'
          : 'Buy Now';
    cards[cid] = card;
  });

  const nextNodes: StoreDocument['nodes'] = {};
  for (const [nid, node] of Object.entries(base.nodes)) {
    if (node.kind !== 'card') {
      nextNodes[nid] = structuredClone(node);
    }
  }
  cardIds.forEach((cid, idx) => {
    const sku = params.catalog[idx];
    nextNodes[cid] = {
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
  nextNodes['page-grid'].childrenIds = cardIds;

  const rawDoc: StoreDocument = {
    ...base,
    storeName: params.storeName,
    ogTitle: `${params.storeName} — ${params.headline}`,
    ogDescription: params.subtitle,
    nodes: nextNodes,
    cards,
    promoTicker: {
      ...base.promoTicker,
      text: params.promoText,
    },
    header: {
      ...base.header,
      brandName: params.brandName,
      navLinks: params.navLinks,
    },
    hero: {
      ...base.hero,
      headline: params.headline,
      subtitle: params.subtitle,
      ctaLabel: params.ctaLabel,
      heroImageUrl: params.heroImageUrl,
    },
    featuredCollection: {
      ...base.featuredCollection,
      pinnedSkuIds: params.catalog.slice(0, 3).map((s) => s.id),
    },
    footer: {
      ...base.footer,
      copyright: params.copyright,
    },
  };

  return {
    doc: applyThemePresetToDocument(rawDoc, params.themePresetId),
    catalog: params.catalog,
  };
}

export function createNicheStarterWorkspace(
  _nicheId: NichePresetId,
  locale: Locale = 'en',
): { doc: StoreDocument; catalog: ProductSku[] } {
  const doc = createInitialStoreDocument(PRODUCT_CATALOG);
  if (locale === 'ru') {
    doc.hero.headline = 'Цифровые продукты и лицензии';
    doc.hero.ctaLabel = 'Смотреть каталог';
  }
  return { doc, catalog: structuredClone(PRODUCT_CATALOG) };
}

export function applyAiCopyUpgradeFallback(
  doc: StoreDocument,
  locale: Locale = 'en',
): StoreDocument {
  const next = structuredClone(doc);
  next.hero = {
    ...next.hero,
    headline:
      locale === 'ru'
        ? `${next.header.brandName}: Мгновенный доступ и проверенные лицензии`
        : `${next.header.brandName} · Instant Digital Releases & Verified Keys`,
    subtitle:
      locale === 'ru'
        ? 'Мгновенная выдача файлов и ключей в личный сейф сразу после оплаты криптовалютой через NOWPayments.'
        : 'Instant vault delivery with SHA-256 verification and fast crypto checkout via NOWPayments.',
    ctaLabel: locale === 'ru' ? 'Перейти к каталогу' : 'Browse Releases',
  };
  Object.keys(next.cards).forEach((cid, idx) => {
    next.cards[cid] = {
      ...next.cards[cid],
      showSaleBadge: true,
      buttonLabel:
        locale === 'ru'
          ? idx % 2 === 0
            ? 'Купить сейчас'
            : 'Получить доступ'
          : idx % 2 === 0
            ? 'Buy Instant'
            : 'Get License',
    };
  });
  return next;
}

export function applyAiPaletteHarmonizeFallback(doc: StoreDocument): StoreDocument {
  const currentId = doc.themeTokens.themePresetId ?? 'swiss-minimal';
  const order: ThemePresetId[] = [
    'swiss-minimal',
    'dark-tech',
    'soft-luxury',
    'high-contrast-brutalism',
  ];
  const nextIdx = (order.indexOf(currentId) + 1) % order.length;
  return applyThemePresetToDocument(doc, order[nextIdx]);
}

export function generateStyleMatchedFallbackPlugin(
  doc: StoreDocument,
  locale: Locale = 'en',
): StorePlugin {
  const id = `ai-style-block-${Date.now().toString(36)}`;
  const isRu = locale === 'ru';
  return {
    id,
    name: isRu ? 'Преимущества цифрового магазина' : 'Digital Trust Highlights',
    version: '1.0.0',
    author: 'Store Designer',
    description: isRu
      ? 'Промо-блок под вашу дизайн-систему для цифровых товаров.'
      : 'Theme-matched highlight banner synced to your active palette tokens.',
    category: 'Marketing',
    targetKind: 'section',
    basePluginId: null,
    isSystem: false,
    isPublic: false,
    updatedAt: new Date().toISOString().slice(0, 10),
    propsSchema: [
      { key: 'eyebrow', label: 'Badge Tag', labelRu: 'Бейдж', type: 'text', defaultValue: isRu ? 'ЦИФРОВАЯ ДОСТАВКА' : 'DIGITAL VAULT' },
      {
        key: 'headline',
        label: 'Headline',
        labelRu: 'Заголовок',
        type: 'text',
        defaultValue: isRu
          ? `${doc.header.brandName}: мгновенная выдача и защита сделки`
          : `${doc.header.brandName}: Instant Vault Delivery & Verified Builds`,
      },
      { key: 'highlight1', label: 'Point 1', labelRu: 'Пункт 1', type: 'text', defaultValue: isRu ? 'Мгновенное получение файлов и ключей' : 'Instant license & file vault access' },
      { key: 'highlight2', label: 'Point 2', labelRu: 'Пункт 2', type: 'text', defaultValue: isRu ? 'Оплата криптовалютой с эскроу' : 'Protected crypto escrow checkout' },
      { key: 'highlight3', label: 'Point 3', labelRu: 'Пункт 3', type: 'text', defaultValue: isRu ? 'Регулярные обновления и поддержка' : 'Lifetime updates & SHA-256 verification' },
    ],
    defaultStyles: {},
    sourceCode: `export default function BrandHighlightsStrip({ props }) {
  const tokens = useThemeTokens();
  const points = [props.highlight1, props.highlight2, props.highlight3].filter(Boolean);
  return (
    <div
      style={{
        backgroundColor: tokens.surface || '#FFFFFF',
        borderColor: tokens.border || '#E4E4E7',
        borderRadius: (tokens.radiusScale ?? 10) + 'px',
        color: tokens.textPrimary || '#09090B',
      }}
      className="border p-5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          style={{
            backgroundColor: tokens.primaryAction || '#18181B',
            color: tokens.primaryActionText || '#FFFFFF',
          }}
          className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider"
        >
          {props.eyebrow || 'HIGHLIGHTS'}
        </span>
      </div>
      <h2 style={{ color: tokens.textPrimary || '#09090B' }} className="text-sm font-bold">
        {props.headline}
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {points.map((pt, i) => (
          <div
            key={i}
            style={{
              borderColor: tokens.border || '#E4E4E7',
              borderRadius: Math.max(4, (tokens.radiusScale ?? 10) - 2) + 'px',
            }}
            className="border px-3 py-2 flex items-center gap-2 text-xs font-medium"
          >
            <span style={{ color: tokens.primaryAction || '#2563EB' }} className="font-bold">✓</span>
            <span>{pt}</span>
          </div>
        ))}
      </div>
    </div>
  );
}`,
  };
}

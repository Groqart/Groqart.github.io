export const DIGITAL_ARTWORK_PALETTES = {
  'digital-saas': {
    bg: '#0F172A',
    surface: '#1E293B',
    accent: '#38BDF8',
    secondary: '#6366F1',
    label: 'SAAS KIT',
  },
  'digital-ui': {
    bg: '#18181B',
    surface: '#27272A',
    accent: '#F472B6',
    secondary: '#A855F7',
    label: 'UI SYSTEM',
  },
  'digital-ai': {
    bg: '#052E16',
    surface: '#064E3B',
    accent: '#34D399',
    secondary: '#10B981',
    label: 'AI PACK',
  },
  'digital-key': {
    bg: '#1C1917',
    surface: '#292524',
    accent: '#F59E0B',
    secondary: '#F97316',
    label: 'PRO KEY',
  },
  'digital-code': {
    bg: '#111827',
    surface: '#1F2937',
    accent: '#60A5FA',
    secondary: '#3B82F6',
    label: 'SOURCE',
  },
  'digital-api': {
    bg: '#1E1B4B',
    surface: '#312E81',
    accent: '#22D3EE',
    secondary: '#818CF8',
    label: 'API SDK',
  },
};

export const SNEAKER_PALETTES = {
  'sneaker-air-grey': {
    upper: '#F4F4F5',
    overlay: '#D4D4D8',
    swoosh: '#71717A',
    sole: '#FFFFFF',
    lace: '#E4E4E7',
    shadow: 'rgba(24,24,27,0.12)',
  },
  'sneaker-dunk-blue': {
    upper: '#F8FAFC',
    overlay: '#334E7B',
    swoosh: '#1E293B',
    sole: '#F1F5F9',
    lace: '#FFFFFF',
    shadow: 'rgba(30,41,59,0.16)',
  },
  'sneaker-carbon': {
    upper: '#27272A',
    overlay: '#18181B',
    swoosh: '#A1A1AA',
    sole: '#3F3F46',
    lace: '#52525B',
    shadow: 'rgba(0,0,0,0.22)',
  },
};

export const HOODIE_PALETTES = {
  'hoodie-sage': { main: '#7C938D', shade: '#647973', highlight: '#93AAA4', rib: '#687E78', cord: '#D7E2DF' },
  'hoodie-obsidian': { main: '#1D1E22', shade: '#111215', highlight: '#2B2D33', rib: '#16171B', cord: '#3F3F46' },
  'hoodie-slate': { main: '#556578', shade: '#425061', highlight: '#6A7B8F', rib: '#495869', cord: '#CBD5E1' },
  'hoodie-heather': { main: '#B4B8BF', shade: '#989CA4', highlight: '#CBCDD3', rib: '#A1A5AD', cord: '#E4E4E7' },
  'hoodie-sand': { main: '#C6B9A6', shade: '#AE9F8B', highlight: '#D9CEBF', rib: '#B5A692', cord: '#EFEAE2' },
};

export function escapeHtml(raw) {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const SHORT_WORDS_RU =
  'в|во|к|ко|с|со|у|о|об|обо|и|а|но|да|на|по|за|из|от|до|для|без|при|про|под|над|или|ли|бы|же|не|ни|как|что|где|кто|то';
const SHORT_WORDS_EN =
  'a|an|the|in|on|at|by|to|of|for|and|or|but|as|is|if|so|no';

const RU_PREP_REGEX = new RegExp(
  `(^|[\\s\\(\\[«„"'])(${SHORT_WORDS_RU})[ \\t]+(?=\\S)`,
  'giu',
);

const EN_PREP_REGEX = new RegExp(
  `(^|[\\s\\(\\[«„"'])(${SHORT_WORDS_EN})[ \\t]+(?=\\S)`,
  'gi',
);

export function applyTypograf(input) {
  if (!input || typeof input !== 'string') return input;

  let text = input;
  text = text.replace(/[^\S\r\n]{2,}/g, ' ');
  text = text.replace(/\s--\s/g, '\u00A0— ');
  text = text.replace(/--/g, '—');
  text = text.replace(/(\S)\s+-\s+(\S)/g, '$1\u00A0— $2');

  const hasCyrillic = /[а-яёА-ЯЁ]/.test(text);
  if (hasCyrillic) {
    text = text.replace(/"([^"\r\n]+)"/g, '«$1»');
  } else {
    text = text.replace(/"([^"\r\n]+)"/g, '“$1”');
  }

  for (let pass = 0; pass < 2; pass++) {
    text = text.replace(RU_PREP_REGEX, (_match, prefix, word) => `${prefix}${word}\u00A0`);
    text = text.replace(EN_PREP_REGEX, (_match, prefix, word) => `${prefix}${word}\u00A0`);
  }

  text = text.replace(/([№§])\s+/g, '$1\u00A0');
  return text;
}

export function getArtworkSvgString(artworkId) {
  if (artworkId && Object.prototype.hasOwnProperty.call(DIGITAL_ARTWORK_PALETTES, artworkId)) {
    const p = DIGITAL_ARTWORK_PALETTES[artworkId];
    return `<svg viewBox="0 0 220 150" fill="none" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:100%;max-height:100%" aria-hidden="true">
  <rect x="14" y="14" width="192" height="122" rx="12" fill="${p.bg}" />
  <rect x="24" y="24" width="172" height="102" rx="8" fill="${p.surface}" stroke="${p.accent}" stroke-opacity="0.35" stroke-width="1.2" />
  <circle cx="38" cy="36" r="3" fill="#EF4444" />
  <circle cx="48" cy="36" r="3" fill="#F59E0B" />
  <circle cx="58" cy="36" r="3" fill="#10B981" />
  <rect x="134" y="31" width="52" height="11" rx="5.5" fill="${p.accent}" fill-opacity="0.2" />
  <rect x="34" y="54" width="90" height="10" rx="3" fill="${p.accent}" fill-opacity="0.85" />
  <rect x="34" y="71" width="136" height="6" rx="3" fill="#94A3B8" fill-opacity="0.45" />
  <rect x="34" y="83" width="110" height="6" rx="3" fill="#94A3B8" fill-opacity="0.3" />
  <rect x="34" y="99" width="54" height="16" rx="4" fill="${p.secondary}" />
  <rect x="94" y="99" width="46" height="16" rx="4" fill="#FFFFFF" fill-opacity="0.08" />
  <circle cx="174" cy="96" r="18" fill="${p.accent}" fill-opacity="0.18" stroke="${p.accent}" stroke-width="1.4" />
  <path d="M167 96L172 101L182 91" stroke="${p.accent}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
</svg>`;
  }

  if (
    artworkId === 'sneaker-air-grey' ||
    artworkId === 'sneaker-dunk-blue' ||
    artworkId === 'sneaker-carbon'
  ) {
    const p = SNEAKER_PALETTES[artworkId];
    return `<svg viewBox="0 0 220 160" fill="none" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:100%;max-height:100%" aria-hidden="true">
  <ellipse cx="110" cy="134" rx="76" ry="8" fill="${p.shadow}" />
  <path d="M32 114C32 108 36 105 42 105H174C185 105 190 112 188 121C186 127 179 129 168 129H46C36 129 32 123 32 114Z" fill="${p.sole}" stroke="#CBD5E1" stroke-width="1.2" />
  <path d="M42 106L46 66C47 58 53 53 60 55L78 63C89 67 101 61 107 52L115 41C118 37 125 38 128 43L149 74C158 85 174 87 183 94C188 98 187 106 181 106H42Z" fill="${p.upper}" stroke="#CBD5E1" stroke-width="1" />
  <path d="M66 86C84 95 109 94 146 74C122 92 98 103 73 99C65 98 62 91 66 86Z" fill="${p.swoosh}" />
</svg>`;
  }

  const h = HOODIE_PALETTES[artworkId] ?? HOODIE_PALETTES['hoodie-obsidian'];
  return `<svg viewBox="0 0 200 180" fill="none" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:100%;max-height:100%" aria-hidden="true">
  <ellipse cx="100" cy="166" rx="52" ry="6" fill="rgba(24,24,27,0.1)" />
  <path d="M58 44C72 38 128 38 142 44L147 148H53L58 44Z" fill="${h.main}" />
  <path d="M72 44C69 25 81 13 100 13C119 13 131 25 128 44C120 53 80 53 72 44Z" fill="${h.main}" stroke="${h.shade}" stroke-width="1.2" />
</svg>`;
}

export const DIGITAL_PLACEHOLDER_CATALOG = [
  {
    id: 'demo-sku-01',
    sku: 'DEMO-SAAS-01',
    title: 'SaaS Boilerplate Pro (Demo)',
    category: 'Software',
    price: 79.0,
    compareAtPrice: 99.0,
    badge: 'Placeholder',
    sizes: ['License'],
    artworkId: 'digital-saas',
    stock: 999,
    isPlaceholder: true,
    deliveryType: 'INSTANT_FILE',
    version: '2.4.0',
    analytics: { views: 1420, addToCartRate: 14.2, revenue: 2370 },
  },
  {
    id: 'demo-sku-02',
    sku: 'DEMO-UI-02',
    title: 'Design System & UI Kit (Demo)',
    category: 'Design Assets',
    price: 49.0,
    compareAtPrice: 64.0,
    badge: 'Placeholder',
    sizes: ['License'],
    artworkId: 'digital-ui',
    stock: 999,
    isPlaceholder: true,
    deliveryType: 'INSTANT_FILE',
    version: '1.9.0',
    analytics: { views: 1890, addToCartRate: 16.8, revenue: 1960 },
  },
  {
    id: 'demo-sku-03',
    sku: 'DEMO-AI-03',
    title: 'AI Workflow Automation Pack (Demo)',
    category: 'AI & Prompts',
    price: 39.0,
    badge: 'Placeholder',
    sizes: ['License'],
    artworkId: 'digital-ai',
    stock: 999,
    isPlaceholder: true,
    deliveryType: 'INSTANT_FILE',
    version: '3.0.1',
    analytics: { views: 2210, addToCartRate: 18.4, revenue: 1755 },
  },
  {
    id: 'demo-sku-04',
    sku: 'DEMO-KEY-04',
    title: 'Developer CLI Pro License Key (Demo)',
    category: 'License Keys',
    price: 29.0,
    badge: 'Placeholder',
    sizes: ['License'],
    artworkId: 'digital-key',
    stock: 999,
    isPlaceholder: true,
    deliveryType: 'LICENSE_KEY',
    version: '1.2.0',
    analytics: { views: 1120, addToCartRate: 11.9, revenue: 980 },
  },
];

export const DIGITAL_THEME_PRESETS = [
  {
    id: 'swiss-minimal',
    name: 'Swiss Minimal',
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
  },
  {
    id: 'dark-tech',
    name: 'Dark Tech',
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
  },
  {
    id: 'soft-luxury',
    name: 'Editorial Studio',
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
  },
  {
    id: 'high-contrast-brutalism',
    name: 'High-Contrast Brutalism',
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
  },
];

export const DIGITAL_TEMPLATES = [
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
    legacyTemplate: 'developer_portfolio',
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
    legacyTemplate: 'minimal_grid',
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
    legacyTemplate: 'featured_hero',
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
    legacyTemplate: 'minimal_grid',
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
    legacyTemplate: 'featured_hero',
  },
];

const DIGITAL_ARTWORKS = [
  'digital-saas',
  'digital-ui',
  'digital-ai',
  'digital-key',
  'digital-code',
  'digital-api',
];

function pickDigitalArtwork(category, index) {
  const lower = String(category || '').toLowerCase();
  if (lower.includes('ui') || lower.includes('design') || lower.includes('figma')) return 'digital-ui';
  if (lower.includes('ai') || lower.includes('prompt')) return 'digital-ai';
  if (lower.includes('key') || lower.includes('license')) return 'digital-key';
  if (lower.includes('api') || lower.includes('sdk')) return 'digital-api';
  if (lower.includes('script') || lower.includes('code')) return 'digital-code';
  return DIGITAL_ARTWORKS[index % DIGITAL_ARTWORKS.length];
}

export function normalizeProductLicenseTiers(rawTiers) {
  let list = [];
  if (Array.isArray(rawTiers)) {
    list = rawTiers;
  } else if (typeof rawTiers === 'string' && rawTiers.trim()) {
    try {
      const parsed = JSON.parse(rawTiers);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      list = [];
    }
  }
  return list
    .filter((t) => t && typeof t === 'object')
    .map((t, idx) => ({
      id: String(t.id || `tier-${idx + 1}`).trim(),
      name: String(t.name || `Tier ${idx + 1}`).trim(),
      priceUSD: Number(t.priceUSD ?? t.price ?? 0),
      description: t.description ? String(t.description).trim() : undefined,
    }))
    .filter((t) => t.id && t.name && Number.isFinite(t.priceUSD) && t.priceUSD > 0);
}

export function mapDigitalProductRowToSku(row, index = 0) {
  const category = String(row.category || 'Digital').trim() || 'Digital';
  const rawDelivery = String(row.deliveryType || row.delivery_type || 'file').toLowerCase();
  const deliveryType = rawDelivery.includes('key') ? 'LICENSE_KEY' : 'INSTANT_FILE';
  const version = String(row.version || '1.0.0').replace(/^v/i, '') || '1.0.0';
  const badge =
    deliveryType === 'LICENSE_KEY'
      ? 'Instant Key'
      : version
        ? `v${version}`
        : 'Instant File';

  const price =
    typeof row.price === 'number' && Number.isFinite(row.price)
      ? row.price
      : Number(((Number(row.price_cents) || 0) / 100).toFixed(2));
  const licenseTiers = normalizeProductLicenseTiers(row.licenseTiers ?? row.license_tiers_json);
  const defaultTierId = licenseTiers.length > 0 ? licenseTiers[0].id : undefined;

  const views = Math.max(120, Number(row.reviewCount || 0) * 85 + 240);
  const addToCartRate = Number(
    Math.min(28, Math.max(8, Number(row.rating || 4.8) * 3.1)).toFixed(1),
  );

  return {
    id: String(row.id),
    sku: String(row.id).toUpperCase(),
    title: String(row.title || 'Digital Product'),
    category,
    price,
    compareAtPrice:
      typeof row.compareAtPrice === 'number' && row.compareAtPrice > price
        ? row.compareAtPrice
        : undefined,
    badge,
    sizes: ['License'],
    artworkId: pickDigitalArtwork(category, index),
    customImageUrl: row.imageUrl || row.preview_media_url || undefined,
    stock: 999,
    isPlaceholder: false,
    deliveryType,
    version,
    ...(licenseTiers.length > 0 ? { licenseTiers, defaultTierId } : {}),
    analytics: {
      views,
      addToCartRate,
      revenue: Math.round(price * Math.max(4, Number(row.reviewCount || 8))),
    },
  };
}

export function getDigitalTemplateDefinition(id) {
  return DIGITAL_TEMPLATES.find((t) => t.id === id) ?? DIGITAL_TEMPLATES[0];
}

export function getThemePresetById(id) {
  return DIGITAL_THEME_PRESETS.find((p) => p.id === id) ?? DIGITAL_THEME_PRESETS[0];
}

export function makeDefaultCard(id, skuId, preset = 'marketplace') {
  return {
    id,
    skuId,
    preset,
    useGlobalTokens: true,
    imageFit: 'contain',
    textAlign: 'left',
    showOriginalPrice: true,
    showSaleBadge: true,
    priceTypography: 'bold',
    buttonLabel: preset === 'quick-order' ? 'Buy Instant' : preset === 'minimal' ? 'View' : 'Buy Now',
    buttonRadius: { value: 6, unit: 'px' },
    cardRadius: { value: 10, unit: 'px' },
    cardPadding: 12,
    bindings: {
      titleField: 'product.title',
      priceField: 'product.price',
      compareField: 'product.compareAtPrice',
      badgeField: 'product.badge',
    },
    conditionalRules: {
      hideBadgeWhenNoDiscount: false,
      disableWhenOutOfStock: false,
      showLowStockIndicator: false,
      showSizesCount: false,
    },
    states: {
      normal: {
        buttonBg: '#18181B',
        buttonText: '#FFFFFF',
        cardBg: '#FFFFFF',
        imageScale: 1,
        cardLiftY: 0,
        shadowLevel: 'none',
        borderColor: '#E4E4E7',
      },
      hover: {
        buttonBg: '#2563EB',
        buttonText: '#FFFFFF',
        cardBg: '#FAFAFA',
        imageScale: 1.05,
        cardLiftY: -2,
        shadowLevel: 'md',
        borderColor: '#D4D4D8',
      },
      active: {
        buttonBg: '#1D4ED8',
        buttonText: '#FFFFFF',
        cardBg: '#F4F4F5',
        imageScale: 0.98,
        cardLiftY: 0,
        shadowLevel: 'sm',
        borderColor: '#2563EB',
      },
    },
  };
}

export function createCanonicalInitialStoreDocument(catalogInput = DIGITAL_PLACEHOLDER_CATALOG) {
  const effectiveCatalog = catalogInput.length > 0 ? catalogInput : DIGITAL_PLACEHOLDER_CATALOG;
  const cardIds = effectiveCatalog.map((_, idx) => `card-${idx + 1}`);
  const cards = {};
  cardIds.forEach((cid, idx) => {
    cards[cid] = makeDefaultCard(cid, effectiveCatalog[idx].id, 'marketplace');
  });

  const nodes = {
    'global-promo-ticker': {
      id: 'global-promo-ticker',
      name: 'Promo Ticker',
      kind: 'promo-ticker',
      scope: 'global',
      visible: false,
      locked: false,
      parentId: null,
      childrenIds: [],
      pluginId: 'sys-promo-ticker',
      pluginProps: {
        text: 'INSTANT DIGITAL DELIVERY · CRYPTO CHECKOUT VIA NOWPAYMENTS',
        bgColor: '#18181B',
        textColor: '#FAFAFA',
        speedSeconds: 22,
        uppercase: true,
        badgeText: 'INSTANT',
      },
    },
    'global-header': {
      id: 'global-header',
      name: 'Header',
      kind: 'header',
      scope: 'global',
      visible: true,
      locked: false,
      parentId: null,
      childrenIds: [],
    },
    'global-cart-drawer': {
      id: 'global-cart-drawer',
      name: 'Checkout Drawer',
      kind: 'cart-drawer',
      scope: 'global',
      visible: false,
      locked: false,
      parentId: null,
      childrenIds: [],
    },
    'global-footer': {
      id: 'global-footer',
      name: 'Footer',
      kind: 'footer',
      scope: 'global',
      visible: true,
      locked: false,
      parentId: null,
      childrenIds: [],
    },
    'page-hero': {
      id: 'page-hero',
      name: 'Hero Banner',
      kind: 'hero',
      scope: 'page',
      visible: true,
      locked: false,
      parentId: null,
      childrenIds: [],
    },
    'page-trust-badges': {
      id: 'page-trust-badges',
      name: 'Trust Badges',
      kind: 'trust-badges',
      scope: 'page',
      visible: true,
      locked: false,
      parentId: null,
      childrenIds: [],
      pluginId: 'sys-trust-badges',
      pluginProps: {
        columns: '3',
        bgColor: '#FAFAFA',
        accentColor: '#18181B',
        showIcons: true,
        badge1Title: 'Instant Download',
        badge1Subtitle: 'Files & license keys delivered immediately after payment',
        badge2Title: 'Crypto Escrow Protection',
        badge2Subtitle: 'Pay with BTC, ETH, USDT, or USDC via NOWPayments',
        badge3Title: 'Verified Code & Assets',
        badge3Subtitle: 'SHA-256 checksums, clean changelogs & updates',
      },
    },
    'page-featured-collection': {
      id: 'page-featured-collection',
      name: 'Featured Collection',
      kind: 'featured-collection',
      scope: 'page',
      visible: false,
      locked: false,
      parentId: null,
      childrenIds: [],
    },
    'page-catalog': {
      id: 'page-catalog',
      name: 'Product Catalog',
      kind: 'catalog',
      scope: 'page',
      visible: true,
      locked: false,
      parentId: null,
      childrenIds: ['page-filters', 'page-grid'],
    },
    'page-filters': {
      id: 'page-filters',
      name: 'Filters',
      kind: 'filters',
      scope: 'page',
      visible: true,
      locked: false,
      parentId: 'page-catalog',
      childrenIds: [],
    },
    'page-grid': {
      id: 'page-grid',
      name: 'Item Grid',
      kind: 'grid',
      scope: 'page',
      visible: true,
      locked: false,
      parentId: 'page-catalog',
      childrenIds: cardIds,
    },
    'pdp-template': {
      id: 'pdp-template',
      name: 'Product Detail (PDP)',
      kind: 'pdp-template',
      scope: 'page',
      visible: true,
      locked: false,
      parentId: null,
      childrenIds: [],
    },
    'checkout-template': {
      id: 'checkout-template',
      name: 'Checkout Flow',
      kind: 'checkout-template',
      scope: 'page',
      visible: true,
      locked: false,
      parentId: null,
      childrenIds: [],
    },
  };

  cardIds.forEach((cid, idx) => {
    const sku = effectiveCatalog[idx];
    nodes[cid] = {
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

  const homeOrder = ['page-hero', 'page-trust-badges', 'page-featured-collection', 'page-catalog'];

  return {
    storeName: 'ZENXUSBAY STORE',
    ogTitle: 'ZENXUSBAY STORE — Curated Digital Goods & Licenses',
    ogDescription:
      'Production-ready software kits, UI systems, AI packs, and verified license keys with instant crypto checkout.',
    themeTokens: {
      primaryAction: '#18181B',
      primaryActionText: '#FFFFFF',
      surface: '#FFFFFF',
      border: '#E4E4E7',
      radiusScale: 10,
      fontHeading: 'Outfit',
      fontBody: 'Plus Jakarta Sans',
      canvasBg: '#FFFFFF',
      textPrimary: '#09090B',
      textMuted: '#52525B',
      cardStyle: 'clean',
      motionPreset: 'subtle',
      themePresetId: 'swiss-minimal',
    },
    nodes,
    globalOrder: ['global-promo-ticker', 'global-header', 'global-cart-drawer', 'global-footer'],
    pageOrder: [...homeOrder],
    pages: {
      home: {
        id: 'home',
        slug: '',
        title: 'Home',
        seoMeta: {
          title: 'ZENXUSBAY STORE — Curated Digital Goods & Licenses',
          description:
            'Production-ready software kits, UI systems, AI packs, and verified license keys with instant crypto checkout.',
        },
        pageOrder: [...homeOrder],
        isSystemTemplate: true,
      },
    },
    freeformSections: {},
    promoTicker: {
      text: 'INSTANT DIGITAL DELIVERY · CRYPTO CHECKOUT VIA NOWPAYMENTS',
      bgColor: '#18181B',
      textColor: '#FAFAFA',
      speedSeconds: 22,
    },
    header: {
      brandName: 'ZENXUSBAY',
      sticky: true,
      showSearch: true,
      showWishlist: false,
      navLinks: ['Home', 'Catalog', 'FAQ'],
    },
    hero: {
      headline: 'Digital Tools, UI Kits & Verified Licenses',
      subtitle:
        'Instant vault access with cryptographic SHA-256 verification and frictionless NOWPayments checkout.',
      ctaLabel: 'Browse Catalog',
      ctaBg: '#18181B',
      accentCardBg: '#F4F4F5',
      alignment: 'left',
      paddingY: 32,
      headlineSize: 26,
      breakpoints: {
        tablet: { paddingY: 26, headlineSize: 22 },
        mobile: { paddingY: 20, headlineSize: 20 },
      },
    },
    trustBadges: {
      items: [
        { id: 'tb-1', title: 'Instant Download', subtitle: 'Files & license keys delivered immediately after payment' },
        { id: 'tb-2', title: 'Crypto Escrow Protection', subtitle: 'Pay with BTC, ETH, USDT, or USDC via NOWPayments' },
        { id: 'tb-3', title: 'Verified Code & Assets', subtitle: 'SHA-256 checksums, clean changelogs & updates' },
      ],
    },
    featuredCollection: {
      title: 'Featured Releases',
      subtitle: 'Top digital tools and license packs in our catalog.',
      pinnedSkuIds: effectiveCatalog.slice(0, 3).map((s) => s.id),
    },
    filters: {
      showSearchInput: true,
      showSortSelect: true,
      styleVariant: 'segmented',
    },
    grid: {
      columns: 4,
      rowGap: 20,
      colGap: 20,
      gapLinked: true,
      paddingX: 24,
      paddingY: 24,
      sourceMode: 'manual',
      dynamicRules: {
        categoryFilter: 'all',
        sortBy: 'conversion',
        hideOutOfStock: false,
        limit: 12,
        pinnedCardIds: [],
      },
      conditionalRules: {
        autoQuickOrderLowStock: false,
        autoBestSellerBadge: false,
      },
      breakpoints: {
        tablet: { columns: 2, paddingX: 20, rowGap: 16, colGap: 16 },
        mobile: { columns: 1, paddingX: 16, rowGap: 14, colGap: 14 },
      },
    },
    cards,
    cartDrawer: {
      title: 'Checkout',
      freeShippingThreshold: 0,
      accentColor: '#18181B',
      checkoutLabel: 'Pay with Crypto',
      showCrossSell: false,
      enablePromoCode: false,
    },
    footer: {
      copyright: '© 2026 ZenxusBay Creator Storefront.',
      showNewsletter: false,
      columns: 3,
      colHeadings: ['Catalog', 'License & Vault', 'Support'],
    },
    pdp: {
      showSizeGuide: false,
      showStockStatus: true,
      showVariants: false,
      showCrossSell: true,
      ctaLabel: 'Buy with Crypto',
      layoutVariant: 'gallery-left',
    },
    checkout: {
      title: 'ZenxusBay Crypto Checkout',
      showPromoField: false,
      showExpressPay: true,
      requirePhone: false,
      ctaLabel: 'Proceed to NOWPayments',
      paymentGateway: 'nowpayments',
      paymentShopId: 'zenxusbay',
      paymentTestMode: false,
      deliveryMethod: 'instant-digital',
      deliveryFixedCost: 0,
      freeDeliveryThreshold: 0,
    },
    webhooks: {
      enabled: false,
      target: 'telegram',
      endpointUrl: '',
      chatOrStoreId: '',
      includeSchemaOrg: true,
    },
    automationRules: [],
  };
}

export function applyThemePresetToDocCanonical(doc, presetId) {
  const preset = getThemePresetById(presetId);
  const t = preset.tokens;
  const isDark = presetId === 'dark-tech';

  const nextCards = {};
  for (const [cardId, card] of Object.entries(doc.cards || {})) {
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

export function buildCanonicalStoreDoc(mode, seller, catalogInput) {
  const effectiveCatalog = catalogInput && catalogInput.length > 0 ? catalogInput : DIGITAL_PLACEHOLDER_CATALOG;
  const storeName = seller?.name || seller?.slug || 'ZenxusBay Store';
  const brandName = String(storeName).toUpperCase();
  const base = createCanonicalInitialStoreDocument(effectiveCatalog);
  const fullPageOrder = ['page-hero', 'page-trust-badges', 'page-featured-collection', 'page-catalog'];

  if (mode === 'blank') {
    const blankNodes = structuredClone(base.nodes);
    if (blankNodes['global-header']) blankNodes['global-header'].visible = true;
    if (blankNodes['page-catalog']) blankNodes['page-catalog'].visible = true;
    if (blankNodes['global-footer']) blankNodes['global-footer'].visible = true;
    if (blankNodes['page-hero']) blankNodes['page-hero'].visible = false;
    if (blankNodes['page-trust-badges']) blankNodes['page-trust-badges'].visible = false;
    if (blankNodes['page-featured-collection']) blankNodes['page-featured-collection'].visible = false;
    if (blankNodes['global-promo-ticker']) blankNodes['global-promo-ticker'].visible = false;

    const blankDoc = {
      ...base,
      storeName,
      ogTitle: `${storeName} — Digital Storefront`,
      ogDescription: `${storeName} digital goods storefront powered by ZenxusBay.`,
      nodes: blankNodes,
      pageOrder: [...fullPageOrder],
      pages: {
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
        ...base.header,
        brandName,
        navLinks: ['Home', 'Catalog'],
      },
      footer: {
        ...base.footer,
        copyright: `© ${new Date().getUTCFullYear()} ${storeName}.`,
      },
    };
    return applyThemePresetToDocCanonical(blankDoc, 'swiss-minimal');
  }

  const tpl = getDigitalTemplateDefinition(mode);
  const nodes = structuredClone(base.nodes);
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

  Object.keys(base.cards).forEach((cid) => {
    const c = base.cards[cid];
    base.cards[cid] = {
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

  const nextDoc = {
    ...base,
    storeName,
    ogTitle: `${storeName} — ${tpl.heroHeadline}`,
    ogDescription: tpl.heroSubtitle,
    nodes,
    pageOrder: [...fullPageOrder],
    pages: {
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
      ...base.promoTicker,
      text: tpl.promoText,
    },
    header: {
      ...base.header,
      brandName,
      navLinks: tpl.navLinks,
    },
    hero: {
      ...base.hero,
      headline: tpl.heroHeadline,
      subtitle: tpl.heroSubtitle,
      ctaLabel: tpl.ctaLabel,
    },
    footer: {
      ...base.footer,
      copyright: `© ${new Date().getUTCFullYear()} ${storeName}. Powered by ZenxusBay.`,
    },
  };

  return applyThemePresetToDocCanonical(nextDoc, tpl.themePresetId);
}

function getSkuById(skuId, catalog = DIGITAL_PLACEHOLDER_CATALOG) {
  return catalog.find((item) => item.id === skuId) ?? catalog[0];
}

function computeDiscountPercent(price, compareAtPrice) {
  if (!compareAtPrice || compareAtPrice <= price || compareAtPrice <= 0) return 0;
  return Math.round(((compareAtPrice - price) / compareAtPrice) * 100);
}

function resolveBindingValue(sku, field) {
  const discount = computeDiscountPercent(sku.price, sku.compareAtPrice);
  switch (field) {
    case 'product.title':
      return sku.title;
    case 'product.sku':
      return sku.sku;
    case 'product.price':
      return `$${Number(sku.price || 0).toFixed(2)}`;
    case 'product.compareAtPrice':
      return sku.compareAtPrice ? `$${Number(sku.compareAtPrice).toFixed(2)}` : '—';
    case 'product.badge':
      return sku.badge ?? '';
    case 'product.category':
      return sku.category;
    case 'product.stock':
      return sku.isPlaceholder ? 'Demo Item' : 'Instant Delivery';
    case 'product.discountPercent':
      return discount > 0 ? `${discount}% Off` : '';
    case 'product.sizesCount':
      return 'License';
    default:
      return '';
  }
}

function resolveCardDisplayFields(card, sku) {
  const title =
    typeof card.titleOverride === 'string' && card.titleOverride.trim().length > 0
      ? card.titleOverride.trim()
      : sku.title;
  const category =
    typeof card.categoryOverride === 'string' && card.categoryOverride.trim().length > 0
      ? card.categoryOverride.trim()
      : sku.category;
  const price =
    typeof card.priceOverride === 'number' && Number.isFinite(card.priceOverride) && card.priceOverride >= 0
      ? card.priceOverride
      : Number(sku.price || 0);
  return { title, category, price, compareAtPrice: sku.compareAtPrice };
}

function resolveCardRenderState(card, sku) {
  const discountPercent = computeDiscountPercent(sku.price, sku.compareAtPrice);
  const isSoldOut = Boolean(card.conditionalRules?.disableWhenOutOfStock && sku.stock === 0);
  const effectiveButtonLabel = isSoldOut ? 'Unavailable' : card.buttonLabel;

  let effectiveBadge = resolveBindingValue(sku, card.bindings?.badgeField || 'product.badge');
  if (card.conditionalRules?.hideBadgeWhenNoDiscount && discountPercent === 0) {
    effectiveBadge = '';
  }
  if (!card.showSaleBadge) {
    effectiveBadge = '';
  }

  return {
    effectiveBadge,
    isSoldOut,
    effectiveButtonLabel,
    discountPercent,
  };
}

function resolveGridCards(doc, catalog = DIGITAL_PLACEHOLDER_CATALOG) {
  const gridIds = doc.nodes?.['page-grid']?.childrenIds ?? [];
  const rules = doc.grid?.dynamicRules ?? {
    categoryFilter: 'all',
    sortBy: 'manual',
    hideOutOfStock: false,
    limit: 12,
    pinnedCardIds: [],
  };
  const cond = doc.grid?.conditionalRules ?? {
    autoQuickOrderLowStock: false,
    autoBestSellerBadge: false,
  };

  const applyConditionalCardRules = (card, sku) => {
    let effectiveCard = card;
    let effectiveSku = sku;
    let appliedAutoBestSeller = false;

    if (cond.autoBestSellerBadge && (sku.analytics?.addToCartRate || 0) >= 15) {
      effectiveCard = {
        ...effectiveCard,
        showSaleBadge: true,
        bindings: { ...(effectiveCard.bindings || {}), badgeField: 'product.badge' },
      };
      if (!sku.badge) {
        effectiveSku = { ...sku, badge: 'Popular' };
      }
      appliedAutoBestSeller = true;
    }

    return { effectiveCard, effectiveSku, appliedAutoFomo: false, appliedAutoBestSeller };
  };

  const visibleManualItems = [];
  const representedSkuIds = new Set();

  for (const cardId of gridIds) {
    const node = doc.nodes?.[cardId];
    const card = doc.cards?.[cardId];
    if (!node || !card || !node.visible) continue;
    const rawSku = getSkuById(card.skuId, catalog);
    if (!rawSku) continue;
    representedSkuIds.add(rawSku.id);
    const { effectiveCard, effectiveSku, appliedAutoFomo, appliedAutoBestSeller } =
      applyConditionalCardRules(card, rawSku);

    visibleManualItems.push({
      cardId,
      card: effectiveCard,
      sku: effectiveSku,
      isPinned: (rules.pinnedCardIds || []).includes(cardId),
      isVirtual: false,
      appliedAutoFomo,
      appliedAutoBestSeller,
    });
  }

  if (doc.grid?.sourceMode !== 'dynamic') {
    return visibleManualItems;
  }

  const allCandidates = [...visibleManualItems];
  for (const sku of catalog) {
    if (representedSkuIds.has(sku.id)) continue;
    const virtualId = `dyn-${sku.id}`;
    const baseCard = makeDefaultCard(virtualId, sku.id, 'marketplace');
    const { effectiveCard, effectiveSku, appliedAutoFomo, appliedAutoBestSeller } =
      applyConditionalCardRules(baseCard, sku);
    allCandidates.push({
      cardId: virtualId,
      card: effectiveCard,
      sku: effectiveSku,
      isPinned: (rules.pinnedCardIds || []).includes(virtualId),
      isVirtual: true,
      appliedAutoFomo,
      appliedAutoBestSeller,
    });
  }

  const pinnedIds = rules.pinnedCardIds || [];
  const pinnedSet = new Set(pinnedIds);
  const pinnedItems = pinnedIds
    .map((pid) => allCandidates.find((item) => item.cardId === pid))
    .filter(Boolean);

  const remaining = allCandidates.filter((item) => {
    if (pinnedSet.has(item.cardId)) return false;
    if (rules.categoryFilter !== 'all' && item.sku.category !== rules.categoryFilter) {
      return false;
    }
    return true;
  });

  remaining.sort((a, b) => {
    switch (rules.sortBy) {
      case 'conversion':
        return (b.sku.analytics?.addToCartRate || 0) - (a.sku.analytics?.addToCartRate || 0);
      case 'revenue':
        return (b.sku.analytics?.revenue || 0) - (a.sku.analytics?.revenue || 0);
      case 'price-asc':
        return a.sku.price - b.sku.price;
      case 'price-desc':
        return b.sku.price - a.sku.price;
      case 'stock-asc':
        return a.sku.stock - b.sku.stock;
      case 'manual':
      default:
        return 0;
    }
  });

  const limit = Math.max(1, rules.limit || 12);
  return [...pinnedItems, ...remaining].slice(0, limit);
}

function sanitizeFreeformLinkUrl(raw) {
  const val = String(raw || '#page-catalog').trim();
  if (val.startsWith('#') || val.startsWith('/')) return val;
  if (/^https?:\/\//i.test(val)) return val;
  return '#page-catalog';
}

function resolveFreeformSkuBadgeData(el, catalog) {
  const sku = catalog.find((s) => s.id === el.skuId) ?? catalog[0];
  if (!sku) return { title: 'Digital Product', value: '$0.00', skuId: '' };
  let value = `$${Number(sku.price || 0).toFixed(2)}`;
  if (el.bindingField === 'product.title') value = sku.title;
  else if (el.bindingField === 'product.badge') value = sku.badge || sku.category;
  else if (el.bindingField === 'product.stock') value = 'Instant License';
  return { title: sku.title, value, skuId: sku.id };
}

export function renderFreeformSectionStaticHtml(section, catalog, formatText = (t) => t) {
  const sorted = [...(section.elements ?? [])].sort((a, b) => a.zIndex - b.zIndex);
  const itemsHtml = sorted
    .map((el) => {
      const br = el.borderRadius?.map((r) => `${r}px`).join(' ') || '0px';
      const commonStyle = [
        'position:absolute',
        `left:${el.xPct}%`,
        `top:${el.yPx}px`,
        `width:${el.widthPct}%`,
        `height:${el.heightPx}px`,
        `z-index:${el.zIndex}`,
        `transform:rotate(${el.rotation || 0}deg)`,
        `border-radius:${br}`,
        `opacity:${el.styles?.opacity ?? 1}`,
        'box-sizing:border-box',
      ].join(';');

      if (el.type === 'shape') {
        const bg = el.styles?.gradient || el.styles?.backgroundColor || '#2563EB';
        return `<div style="${commonStyle};background:${escapeHtml(bg)};"></div>`;
      }
      if (el.type === 'image') {
        return `<img src="${escapeHtml(el.src || '/assets/aistudio/image_37eabc2e.png')}" alt="${escapeHtml(el.text || 'Layer image')}" style="${commonStyle};object-fit:${el.styles?.objectFit || 'cover'};" />`;
      }
      if (el.type === 'button') {
        const href = sanitizeFreeformLinkUrl(el.linkUrl);
        return `<a href="${escapeHtml(href)}" style="${commonStyle};display:flex;align-items:center;justify-content:center;text-decoration:none;background:${escapeHtml(el.styles?.backgroundColor || '#18181B')};color:${escapeHtml(el.styles?.color || '#FFFFFF')};font-size:${el.styles?.fontSize || 13}px;font-weight:${el.styles?.fontWeight || '600'};">${escapeHtml(formatText(el.text || 'Button'))}</a>`;
      }
      if (el.type === 'sku-badge') {
        const badgeData = resolveFreeformSkuBadgeData(el, catalog);
        return `<div style="${commonStyle};display:flex;flex-direction:column;justify-content:center;padding:8px 12px;background:${escapeHtml(el.styles?.backgroundColor || '#FFFFFF')};color:${escapeHtml(el.styles?.color || '#09090B')};border:1px solid ${escapeHtml(el.styles?.borderColor || '#E4E4E7')};box-shadow:0 8px 20px rgba(0,0,0,0.08);">
          <div style="font-size:11px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(formatText(badgeData.title))}</div>
          <div style="font-size:${el.styles?.fontSize || 13}px;font-weight:700;font-family:monospace;">${escapeHtml(badgeData.value)}</div>
        </div>`;
      }
      if (el.type === 'icon') {
        return `<div style="${commonStyle};display:flex;align-items:center;justify-content:center;background:${escapeHtml(el.styles?.backgroundColor || '#EFF6FF')};color:${escapeHtml(el.styles?.color || '#2563EB')};font-weight:700;font-size:12px;">★ ${escapeHtml(el.iconName || 'Sparkles')}</div>`;
      }
      return `<div style="${commonStyle};color:${escapeHtml(el.styles?.color || '#09090B')};font-size:${el.styles?.fontSize || 24}px;font-weight:${el.styles?.fontWeight || '700'};text-align:${el.styles?.textAlign || 'left'};line-height:1.2;">${escapeHtml(formatText(el.text || ''))}</div>`;
    })
    .join('\n      ');

  const baseW = section.baseWidthPx || 1200;
  const bgStyle = section.backgroundImageUrl
    ? `background-color:${escapeHtml(section.backgroundColor)};background-image:url('${escapeHtml(section.backgroundImageUrl)}');background-size:cover;background-position:center;`
    : `background-color:${escapeHtml(section.backgroundColor)};`;

  return `<section id="${escapeHtml(section.id)}" class="freeform-section motion-item" data-freeform-id="${escapeHtml(section.id)}" data-scale-mode="${escapeHtml(section.scaleMode)}" data-base-width="${baseW}" data-base-height="${section.baseHeightPx}" style="position:relative;overflow:hidden;border-radius:12px;${bgStyle}min-height:${section.baseHeightPx}px;">
      <div class="freeform-stage" style="position:relative;width:100%;max-width:${baseW}px;height:${section.baseHeightPx}px;margin:0 auto;">
      ${itemsHtml}
      </div>
    </section>`;
}

export function buildSchemaOrgJsonLd(doc, catalog) {
  const items = resolveGridCards(doc, catalog);
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: `${doc.header.brandName} Catalog`,
    numberOfItems: items.length,
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      item: {
        '@type': 'Product',
        name: item.sku.title,
        sku: item.sku.sku,
        category: item.sku.category,
        offers: {
          '@type': 'Offer',
          priceCurrency: 'USD',
          price: Number(item.sku.price || 0).toFixed(2),
          availability: 'https://schema.org/InStock',
        },
      },
    })),
  };
  return JSON.stringify(schema, null, 2);
}

export function buildProductCheckoutHref(sku) {
  if (!sku || sku.isPlaceholder) return '#page-catalog';
  const tierId =
    sku.defaultTierId ||
    (Array.isArray(sku.licenseTiers) && sku.licenseTiers.length > 0 ? sku.licenseTiers[0].id : '');
  const tierQuery = tierId ? `&tier_id=${encodeURIComponent(tierId)}` : '';
  return `/product/${encodeURIComponent(sku.id)}?buy=1${tierQuery}`;
}

export function sanitizeStorefrontHtml(html) {
  if (!html || typeof html !== 'string') return '';
  let clean = html;

  clean = clean.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (_match, attrs, body) => {
    if (/type\s*=\s*["']application\/ld\+json["']/i.test(attrs)) {
      try {
        const parsed = JSON.parse(body);
        return `<script type="application/ld+json">${JSON.stringify(parsed).replace(/</g, '\\u003c')}</script>`;
      } catch {
        return '';
      }
    }
    return '';
  });

  clean = clean.replace(/<(iframe|object|embed|applet|base)\b[\s\S]*?<\/\1>/gi, '');
  clean = clean.replace(/<(iframe|object|embed|applet|base)\b[^>]*\/?>/gi, '');
  clean = clean.replace(/<meta\b[^>]*http-equiv\s*=[^>]*>/gi, '');
  clean = clean.replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  clean = clean.replace(
    /\s(href|src|action|formaction)\s*=\s*(["'])\s*(javascript:|vbscript:|data:text\/html)[^"']*\2/gi,
    ' $1="#"',
  );
  clean = clean.replace(/expression\s*\([^)]*\)/gi, 'none');
  clean = clean.replace(/url\s*\(\s*['"]?\s*javascript:[^)]*\)/gi, 'none');

  return clean;
}

export function generateStandaloneHtmlBundle(
  doc,
  catalog,
  pluginRegistry = {},
  pageId = 'home',
) {
  const effectiveCatalog = Array.isArray(catalog) && catalog.length > 0 ? catalog : DIGITAL_PLACEHOLDER_CATALOG;
  const activePageOrder =
    pageId === 'home' ? (doc.pageOrder || []) : (doc.pages?.[pageId]?.pageOrder ?? doc.pageOrder ?? []);
  const resolvedItems = resolveGridCards(doc, effectiveCatalog);
  const includeSchemaOrg = doc.webhooks?.includeSchemaOrg !== false;

  const schemaTag = includeSchemaOrg
    ? `\n  <script type="application/ld+json">\n${buildSchemaOrgJsonLd(doc, effectiveCatalog).replace(/<\/script/gi, '<\\/script')}\n  </script>`
    : '';

  const tickerHtml = doc.nodes?.['global-promo-ticker']?.visible
    ? `<div class="promo-ticker" style="background:${escapeHtml(doc.promoTicker.bgColor)};color:${escapeHtml(doc.promoTicker.textColor)}">${escapeHtml(applyTypograf(doc.promoTicker.text))}</div>`
    : '';

  const footerHtml = doc.nodes?.['global-footer']?.visible
    ? `<footer><strong>${escapeHtml(doc.header.brandName)}</strong><span>${escapeHtml(applyTypograf(doc.footer.copyright))}</span></footer>`
    : '';

  const cardsHtml = resolvedItems
    .map(({ cardId, card, sku }) => {
      const display = resolveCardDisplayFields(card, sku);
      const artHtml = sku.customImageUrl
        ? `<img src="${escapeHtml(sku.customImageUrl)}" alt="${escapeHtml(display.title)}" style="max-height:100%;max-width:100%;object-fit:contain;" />`
        : getArtworkSvgString(sku.artworkId);
      const renderState = resolveCardRenderState(card, sku);
      const badgeHtml = renderState.effectiveBadge
        ? `<span class="badge">${escapeHtml(renderState.effectiveBadge)}</span>`
        : '';
      const checkoutHref = buildProductCheckoutHref(sku);
      const ctaText = sku.isPlaceholder
        ? 'Demo Item'
        : escapeHtml(card.buttonLabel || 'Buy Now');

      return `<article class="card" data-motion="motion-item" data-card="${escapeHtml(cardId)}" data-product-id="${escapeHtml(sku.id)}">
        <div class="thumb">${badgeHtml}${artHtml}</div>
        <div class="meta">${escapeHtml(display.category)}${sku.version ? ` · v${escapeHtml(sku.version)}` : ''}</div>
        <h3>${escapeHtml(display.title)}</h3>
        <div class="price">$${display.price.toFixed(2)}${display.compareAtPrice ? ` <s>$${display.compareAtPrice.toFixed(2)}</s>` : ''}</div>
        <a class="cta" data-product-id="${escapeHtml(sku.id)}" href="${escapeHtml(checkoutHref)}">${ctaText}</a>
      </article>`;
    })
    .join('\n      ');

  const featuredHtml = `<section class="featured" data-motion="motion-item">
      <h2>${escapeHtml(doc.featuredCollection.title)}</h2>
      <p class="sub">${escapeHtml(doc.featuredCollection.subtitle)}</p>
      <div class="featured-grid">${(doc.featuredCollection.pinnedSkuIds || [])
        .map((id) => effectiveCatalog.find((s) => s.id === id))
        .filter(Boolean)
        .map((sku) => {
          const href = buildProductCheckoutHref(sku);
          return `<a class="featured-item" href="${escapeHtml(href)}">
            <div class="mini-thumb">${sku.customImageUrl ? `<img src="${escapeHtml(sku.customImageUrl)}" alt="${escapeHtml(sku.title)}" style="max-height:100%;max-width:100%;object-fit:contain;" />` : getArtworkSvgString(sku.artworkId)}</div>
            <div><strong>${escapeHtml(sku.title)}</strong><div class="meta">$${Number(sku.price || 0).toFixed(2)}</div></div>
          </a>`;
        })
        .join('')}</div>
    </section>`;

  const trustBadgesHtml = `<section class="trust-badges" data-motion="motion-item">${(doc.trustBadges?.items || [])
    .map(
      (item) =>
        `<div class="trust-item"><strong>${escapeHtml(item.title)}</strong><div class="meta">${escapeHtml(item.subtitle)}</div></div>`,
    )
    .join('')}</section>`;

  const heroHtml = `<section class="hero" id="page-hero" data-motion="motion-item" style="background:${escapeHtml(doc.hero.accentCardBg || '#f4f4f5')};border:1px solid ${escapeHtml(doc.themeTokens.border)};display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:24px;">
      <div style="flex:1 1 320px;">
        <h1 style="margin:0 0 8px;">${escapeHtml(applyTypograf(doc.hero.headline))}</h1>
        <p style="margin:0;color:${escapeHtml(doc.themeTokens.textMuted || '#52525b')};">${escapeHtml(applyTypograf(doc.hero.subtitle))}</p>
        <a href="#page-catalog" class="cta" style="display:inline-block;width:auto;margin-top:16px;padding:10px 18px;text-decoration:none;background:${escapeHtml(doc.hero.ctaBg || doc.themeTokens.primaryAction)};color:${escapeHtml(doc.themeTokens.primaryActionText)}">${escapeHtml(applyTypograf(doc.hero.ctaLabel))}</a>
      </div>
      ${doc.hero.heroImageUrl ? `<img src="${escapeHtml(doc.hero.heroImageUrl)}" alt="${escapeHtml(doc.hero.headline)}" style="width:240px;height:165px;object-fit:cover;border-radius:10px;border:1px solid ${escapeHtml(doc.themeTokens.border)};" />` : ''}
    </section>`;

  const catalogHtml = `<section class="grid" id="page-catalog">
      ${cardsHtml}
    </section>`;

  const renderSystemBlockFallbackHtml = (pluginId, props) => {
    const p = props ?? {};
    if (pluginId === 'sys-testimonials-grid') {
      return `<section class="custom-plugin-slot motion-item" style="border:1px solid ${escapeHtml(doc.themeTokens.border)};border-radius:${doc.themeTokens.radiusScale}px;padding:20px;background:${escapeHtml(doc.themeTokens.surface)};">
        <div style="font-size:16px;font-weight:700;margin-bottom:4px;">${escapeHtml(applyTypograf(String(p.title || p.heading || 'Verified Buyer Reviews')))}</div>
        <div class="meta" style="margin-bottom:12px;">${escapeHtml(applyTypograf(String(p.subtitle || '')))}</div>
        <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;">
          <div style="padding:12px;border:1px solid ${escapeHtml(doc.themeTokens.border)};border-radius:8px;"><strong>★★★★★ ${escapeHtml(String(p.review1Author || 'Verified Buyer'))}</strong><p style="font-size:12px;margin:6px 0 0;">${escapeHtml(applyTypograf(String(p.review1Quote || '')))}</p></div>
          <div style="padding:12px;border:1px solid ${escapeHtml(doc.themeTokens.border)};border-radius:8px;"><strong>★★★★★ ${escapeHtml(String(p.review2Author || 'Verified Buyer'))}</strong><p style="font-size:12px;margin:6px 0 0;">${escapeHtml(applyTypograf(String(p.review2Quote || '')))}</p></div>
          <div style="padding:12px;border:1px solid ${escapeHtml(doc.themeTokens.border)};border-radius:8px;"><strong>★★★★★ ${escapeHtml(String(p.review3Author || 'Verified Buyer'))}</strong><p style="font-size:12px;margin:6px 0 0;">${escapeHtml(applyTypograf(String(p.review3Quote || '')))}</p></div>
        </div>
      </section>`;
    }
    if (pluginId === 'sys-faq-accordion') {
      return `<section class="custom-plugin-slot motion-item" style="border:1px solid ${escapeHtml(doc.themeTokens.border)};border-radius:${doc.themeTokens.radiusScale}px;padding:20px;background:${escapeHtml(doc.themeTokens.surface)};">
        <div style="font-size:16px;font-weight:700;margin-bottom:10px;">${escapeHtml(applyTypograf(String(p.heading || 'Frequently Asked Questions')))}</div>
        <details open style="border-top:1px solid ${escapeHtml(doc.themeTokens.border)};padding:8px 0;"><summary style="font-weight:600;cursor:pointer;">${escapeHtml(applyTypograf(String(p.q1 || 'How are digital files delivered?')))}</summary><p style="font-size:12px;margin:6px 0 0;">${escapeHtml(applyTypograf(String(p.a1 || '')))}</p></details>
        <details style="border-top:1px solid ${escapeHtml(doc.themeTokens.border)};padding:8px 0;"><summary style="font-weight:600;cursor:pointer;">${escapeHtml(applyTypograf(String(p.q2 || 'Which payment methods are supported?')))}</summary><p style="font-size:12px;margin:6px 0 0;">${escapeHtml(applyTypograf(String(p.a2 || '')))}</p></details>
        <details style="border-top:1px solid ${escapeHtml(doc.themeTokens.border)};padding:8px 0;"><summary style="font-weight:600;cursor:pointer;">${escapeHtml(applyTypograf(String(p.q3 || 'What license terms apply?')))}</summary><p style="font-size:12px;margin:6px 0 0;">${escapeHtml(applyTypograf(String(p.a3 || '')))}</p></details>
      </section>`;
    }
    if (pluginId === 'sys-flash-banner') {
      return `<section class="custom-plugin-slot motion-item" style="border-radius:${doc.themeTokens.radiusScale}px;padding:20px;background:${escapeHtml(String(p.bgColor || doc.themeTokens.primaryAction))};color:${escapeHtml(String(p.textColor || doc.themeTokens.primaryActionText))};display:flex;align-items:center;justify-content:space-between;gap:16px;">
        <div><div style="font-size:11px;font-weight:700;text-transform:uppercase;opacity:0.8;">${escapeHtml(String(p.badgeText || 'RELEASE OFFER'))}</div><div style="font-size:18px;font-weight:700;">${escapeHtml(applyTypograf(String(p.headline || 'Launch Bundle')))}</div></div>
        <a href="#page-catalog" style="padding:8px 16px;border-radius:6px;background:rgba(255,255,255,0.16);color:inherit;text-decoration:none;font-weight:700;font-size:12px;">${escapeHtml(String(p.ctaLabel || 'View Catalog'))}</a>
      </section>`;
    }
    if (pluginId === 'sys-lookbook-banner') {
      return `<section class="custom-plugin-slot motion-item" style="position:relative;min-height:220px;border-radius:${doc.themeTokens.radiusScale}px;overflow:hidden;border:1px solid ${escapeHtml(doc.themeTokens.border)};background:#18181b;color:#fff;display:flex;align-items:flex-end;padding:24px;">
        ${p.imageUrl ? `<img src="${escapeHtml(String(p.imageUrl))}" alt="${escapeHtml(String(p.headline || 'Showcase'))}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0.65;" />` : ''}
        <div style="position:relative;z-index:2;"><div style="font-size:10px;text-transform:uppercase;letter-spacing:0.14em;opacity:0.85;">${escapeHtml(String(p.eyebrow || 'FEATURED RELEASE'))}</div><h3 style="margin:4px 0;font-size:22px;">${escapeHtml(applyTypograf(String(p.headline || 'Digital Showcase')))}</h3><p style="margin:0;font-size:13px;opacity:0.9;">${escapeHtml(applyTypograf(String(p.caption || p.subtitle || '')))}</p></div>
      </section>`;
    }
    if (pluginId === 'sys-pricing-table') {
      return `<section class="custom-plugin-slot motion-item" style="border:1px solid ${escapeHtml(doc.themeTokens.border)};border-radius:${doc.themeTokens.radiusScale}px;padding:24px;background:${escapeHtml(doc.themeTokens.surface)};">
        <h2 style="margin:0 0 4px;font-size:18px;text-align:center;">${escapeHtml(applyTypograf(String(p.heading || 'License Tiers')))}</h2>
        <p class="meta" style="text-align:center;margin:0 0 16px;">${escapeHtml(applyTypograf(String(p.subtitle || '')))}</p>
        <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;">
          <div style="border:1px solid ${escapeHtml(doc.themeTokens.border)};border-radius:8px;padding:16px;"><strong>${escapeHtml(String(p.plan1Name || 'Personal'))}</strong><div style="font-size:20px;font-weight:700;margin:8px 0;">${escapeHtml(String(p.plan1Price || '$29'))}</div></div>
          <div style="border:2px solid ${escapeHtml(doc.themeTokens.primaryAction)};border-radius:8px;padding:16px;"><strong>${escapeHtml(String(p.plan2Name || 'Studio Pro'))}</strong><div style="font-size:20px;font-weight:700;margin:8px 0;">${escapeHtml(String(p.plan2Price || '$79'))}</div></div>
          <div style="border:1px solid ${escapeHtml(doc.themeTokens.border)};border-radius:8px;padding:16px;"><strong>${escapeHtml(String(p.plan3Name || 'Enterprise'))}</strong><div style="font-size:20px;font-weight:700;margin:8px 0;">${escapeHtml(String(p.plan3Price || '$199'))}</div></div>
        </div>
      </section>`;
    }
    if (pluginId === 'sys-steps-timeline') {
      return `<section class="custom-plugin-slot motion-item" style="border:1px solid ${escapeHtml(doc.themeTokens.border)};border-radius:${doc.themeTokens.radiusScale}px;padding:24px;background:${escapeHtml(doc.themeTokens.surface)};">
        <h2 style="margin:0 0 14px;font-size:18px;">${escapeHtml(applyTypograf(String(p.heading || 'How Delivery Works')))}</h2>
        <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;">
          <div><strong>01 · ${escapeHtml(applyTypograf(String(p.step1Title || 'Select')))}</strong><p class="meta">${escapeHtml(applyTypograf(String(p.step1Desc || '')))}</p></div>
          <div><strong>02 · ${escapeHtml(applyTypograf(String(p.step2Title || 'Checkout')))}</strong><p class="meta">${escapeHtml(applyTypograf(String(p.step2Desc || '')))}</p></div>
          <div><strong>03 · ${escapeHtml(applyTypograf(String(p.step3Title || 'Vault')))}</strong><p class="meta">${escapeHtml(applyTypograf(String(p.step3Desc || '')))}</p></div>
          <div><strong>04 · ${escapeHtml(applyTypograf(String(p.step4Title || 'Updates')))}</strong><p class="meta">${escapeHtml(applyTypograf(String(p.step4Desc || '')))}</p></div>
        </div>
      </section>`;
    }
    if (pluginId === 'sys-interactive-map') {
      const tg = String(p.telegramHandle || 'zenxusbay').replace(/^@/, '');
      return `<section class="custom-plugin-slot motion-item" style="border:1px solid ${escapeHtml(doc.themeTokens.border)};border-radius:${doc.themeTokens.radiusScale}px;padding:24px;background:${escapeHtml(doc.themeTokens.surface)};display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap;">
        <div><h2 style="margin:0 0 6px;font-size:18px;">${escapeHtml(applyTypograf(String(p.heading || 'Creator Support')))}</h2><div style="font-size:13px;">${escapeHtml(String(p.address || ''))}</div><div class="meta">${escapeHtml(String(p.hours || ''))} · ${escapeHtml(String(p.phone || ''))}</div></div>
        <div style="display:flex;gap:8px;"><a href="https://t.me/${escapeHtml(tg)}" style="padding:8px 14px;border-radius:6px;background:#0284c7;color:#fff;text-decoration:none;font-size:12px;">Telegram</a></div>
      </section>`;
    }
    if (pluginId === 'sys-text-media-split') {
      return `<section class="custom-plugin-slot motion-item" style="border:1px solid ${escapeHtml(doc.themeTokens.border)};border-radius:${doc.themeTokens.radiusScale}px;padding:24px;background:${escapeHtml(doc.themeTokens.surface)};display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px;align-items:center;">
        <div><div class="meta" style="text-transform:uppercase;">${escapeHtml(String(p.eyebrow || 'RELEASE'))}</div><h2 style="margin:6px 0;font-size:18px;">${escapeHtml(applyTypograf(String(p.heading || 'Release Overview')))}</h2><p style="font-size:13px;line-height:1.6;">${escapeHtml(applyTypograf(String(p.body || '')))}</p></div>
        ${p.imageUrl ? `<img src="${escapeHtml(String(p.imageUrl))}" alt="${escapeHtml(String(p.heading || 'Media'))}" style="width:100%;height:200px;object-fit:cover;border-radius:8px;" />` : ''}
      </section>`;
    }
    return null;
  };

  const orderedSectionsHtml = activePageOrder
    .filter((id) => doc.nodes?.[id]?.visible)
    .map((sectionId) => {
      if (sectionId === 'page-hero') return heroHtml;
      if (sectionId === 'page-trust-badges') return trustBadgesHtml;
      if (sectionId === 'page-featured-collection') return featuredHtml;
      if (sectionId === 'page-catalog') return catalogHtml;
      const node = doc.nodes[sectionId];
      if (node?.kind === 'freeform-section') {
        const ffSection = doc.freeformSections?.[sectionId];
        if (ffSection) {
          return renderFreeformSectionStaticHtml(ffSection, effectiveCatalog, applyTypograf);
        }
      }
      if (node?.kind === 'custom-plugin') {
        const richSystemHtml = renderSystemBlockFallbackHtml(node.pluginId, node.pluginProps ?? {});
        if (richSystemHtml) return richSystemHtml;
        const plugin = node.pluginId ? pluginRegistry[node.pluginId] : undefined;
        const propsSummary = escapeHtml(
          applyTypograf(
            String(
              node.pluginProps?.headline ||
                node.pluginProps?.title ||
                node.pluginProps?.heading ||
                node.pluginProps?.sectionTitle ||
                plugin?.name ||
                node.name,
            ),
          ),
        );
        return `<section class="custom-plugin-slot motion-item" id="${escapeHtml(sectionId)}" data-plugin-id="${escapeHtml(node.pluginId || 'custom')}">
          <div style="border:1px solid ${escapeHtml(doc.themeTokens.border)};border-radius:${doc.themeTokens.radiusScale}px;padding:18px;background:${escapeHtml(doc.themeTokens.surface)};">
            <div style="font-size:11px;font-family:monospace;color:${escapeHtml(doc.themeTokens.textMuted || '#71717a')};text-transform:uppercase;">${escapeHtml(plugin?.name || node.name)}</div>
            <h3 style="margin:6px 0 0;font-size:16px;">${propsSummary}</h3>
          </div>
        </section>`;
      }
      return '';
    })
    .filter(Boolean)
    .join('\n    ');

  const canvasBg = doc.themeTokens.canvasBg || '#FFFFFF';
  const textPrimary = doc.themeTokens.textPrimary || '#18181B';
  const textMuted = doc.themeTokens.textMuted || '#71717A';
  const surface = doc.themeTokens.surface || '#FFFFFF';
  const borderColor = doc.themeTokens.border || '#E4E4E7';
  const ogTitle = doc.ogTitle || doc.header.brandName;
  const ogDesc = doc.ogDescription || doc.hero.subtitle;
  const motionCss =
    doc.themeTokens.motionPreset === 'editorial'
      ? `@keyframes motionFadeUp { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }
    [data-motion="motion-item"], .motion-item { animation: motionFadeUp 0.65s cubic-bezier(0.22, 1, 0.36, 1) both; }`
      : doc.themeTokens.motionPreset === 'subtle'
        ? `@keyframes motionFadeIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
    [data-motion="motion-item"], .motion-item { animation: motionFadeIn 0.35s ease-out both; }`
        : '';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(doc.header.brandName)} — Storefront</title>
  <meta name="description" content="${escapeHtml(ogDesc)}" />
  <meta property="og:title" content="${escapeHtml(ogTitle)}" />
  <meta property="og:description" content="${escapeHtml(ogDesc)}" />
  <meta property="og:type" content="website" />${schemaTag}
  <style>
    * { box-sizing: border-box; }
    body { font-family: ${escapeHtml(doc.themeTokens.fontBody)}, system-ui, -apple-system, sans-serif; margin: 0; background: ${escapeHtml(canvasBg)}; color: ${escapeHtml(textPrimary)}; }
    .promo-ticker { padding: 8px 16px; text-align: center; font-size: 11px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; }
    header { display: flex; justify-content: space-between; align-items: center; padding: 16px 32px; border-bottom: 1px solid ${escapeHtml(borderColor)}; background: ${escapeHtml(canvasBg)}; }
    nav { display: flex; gap: 20px; font-size: 13px; color: ${escapeHtml(textMuted)}; }
    nav a { color: inherit; text-decoration: none; }
    .vault-link { padding: 7px 12px; border-radius: 6px; border: 1px solid ${escapeHtml(borderColor)}; background: ${escapeHtml(surface)}; color: ${escapeHtml(textPrimary)}; font-weight: 600; font-size: 12px; text-decoration: none; }
    main { max-width: 1120px; margin: 0 auto; padding: 32px 24px; display: flex; flex-direction: column; gap: 28px; min-height: 70vh; }
    .hero { border-radius: ${doc.themeTokens.radiusScale}px; padding: 36px; }
    .trust-badges { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; background: ${escapeHtml(surface)}; border: 1px solid ${escapeHtml(borderColor)}; border-radius: ${doc.themeTokens.radiusScale}px; padding: 16px; }
    .featured { background: ${escapeHtml(surface)}; border: 1px solid ${escapeHtml(borderColor)}; border-radius: ${doc.themeTokens.radiusScale}px; padding: 20px; }
    .featured h2 { margin: 0 0 4px; font-size: 16px; }
    .featured .sub { margin: 0 0 14px; font-size: 12px; color: ${escapeHtml(textMuted)}; }
    .featured-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
    .featured-item { display: flex; align-items: center; gap: 10px; background: ${escapeHtml(canvasBg)}; border: 1px solid ${escapeHtml(borderColor)}; border-radius: 8px; padding: 10px; font-size: 12px; color: inherit; text-decoration: none; }
    .mini-thumb { width: 48px; height: 48px; background: rgba(127,127,127,0.08); border-radius: 6px; padding: 4px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .grid { display: grid; grid-template-columns: repeat(${typeof doc.grid?.columns === 'number' ? doc.grid.columns : 4}, minmax(0, 1fr)); gap: ${doc.grid?.rowGap ?? 20}px ${doc.grid?.colGap ?? 20}px; }
    .card { border: ${doc.themeTokens.cardStyle === 'brutalism' ? '2px' : '1px'} solid ${escapeHtml(borderColor)}; border-radius: ${doc.themeTokens.radiusScale}px; padding: 14px; display: flex; flex-direction: column; gap: 6px; background: ${escapeHtml(surface)}; }
    .thumb { position: relative; height: 140px; border-radius: 6px; background: rgba(127,127,127,0.08); padding: 8px; display: flex; align-items: center; justify-content: center; overflow: hidden; }
    .badge { position: absolute; top: 8px; left: 8px; padding: 2px 7px; border-radius: 4px; font-size: 10px; font-weight: 700; background: ${escapeHtml(doc.themeTokens.primaryAction)}; color: ${escapeHtml(doc.themeTokens.primaryActionText)}; }
    .meta { font-size: 11px; color: ${escapeHtml(textMuted)}; }
    .card h3 { margin: 2px 0 0; font-size: 14px; }
    .price { font-weight: 700; font-variant-numeric: tabular-nums; margin-bottom: 6px; }
    .price s { opacity: 0.5; font-weight: 400; margin-left: 6px; }
    .cta { margin-top: auto; display: block; text-align: center; text-decoration: none; background: ${escapeHtml(doc.themeTokens.primaryAction)}; color: ${escapeHtml(doc.themeTokens.primaryActionText)}; border: 0; border-radius: ${Math.max(0, Math.round(doc.themeTokens.radiusScale * 0.6))}px; padding: 10px; font-size: 13px; font-weight: 600; cursor: pointer; width: 100%; }
    footer { border-top: 1px solid ${escapeHtml(borderColor)}; background: ${escapeHtml(surface)}; padding: 20px 32px; display: flex; justify-content: space-between; font-size: 12px; color: ${escapeHtml(textMuted)}; margin-top: 32px; }
    ${motionCss}
    @media (max-width: 768px) { .grid, .trust-badges, .featured-grid { grid-template-columns: repeat(2, 1fr); } }
    @media (max-width: 480px) { .grid, .trust-badges, .featured-grid { grid-template-columns: 1fr; } }
  </style>
</head>
<body>
  ${tickerHtml}
  <header>
    <strong>${escapeHtml(doc.header.brandName)}</strong>
    <nav>${(doc.header.navLinks || []).map((l) => `<a href="#${escapeHtml(String(l).toLowerCase())}">${escapeHtml(l)}</a>`).join('')}</nav>
    <a class="vault-link" href="/purchases">Purchases Vault</a>
  </header>
  <main>
    ${orderedSectionsHtml}
  </main>
  ${footerHtml}
</body>
</html>`;
}

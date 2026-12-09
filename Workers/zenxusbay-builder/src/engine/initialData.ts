import type { CampaignSnapshot, ColorSwatch, ProductSku, StoreDocument } from './types.ts';

export const DIGITAL_PLACEHOLDER_CATALOG: ProductSku[] = [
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

export const PRODUCT_CATALOG: ProductSku[] = DIGITAL_PLACEHOLDER_CATALOG;

export const PROMO_CODES: Record<string, { type: 'percent' | 'fixed'; value: number; label: string }> = {
  DIGITAL15: { type: 'percent', value: 15, label: '15% off digital license' },
  LAUNCH10: { type: 'fixed', value: 10, label: '$10 off bundle' },
};

export const COLOR_SWATCHES: ColorSwatch[] = [
  { id: 'sw-obsidian', name: 'Obsidian', hex: '#18181B', role: 'Primary Action' },
  { id: 'sw-cobalt', name: 'Cobalt Blue', hex: '#2563EB', role: 'Interactive Accent' },
  { id: 'sw-emerald', name: 'Signal Emerald', hex: '#10B981', role: 'Instant Delivery' },
  { id: 'sw-indigo', name: 'Deep Indigo', hex: '#4F46E5', role: 'SaaS Brand' },
  { id: 'sw-crimson', name: 'Signal Crimson', hex: '#DC2626', role: 'Promo Accent' },
  { id: 'sw-amber', name: 'License Gold', hex: '#D97706', role: 'Key Badge' },
  { id: 'sw-slate', name: 'Slate Steel', hex: '#475569', role: 'Muted UI' },
  { id: 'sw-chalk', name: 'Chalk White', hex: '#F4F4F5', role: 'Card Backdrop' },
];

export const UI_BLOCK_TEMPLATES = [
  { id: 'blk-card', name: 'Product Card', subtitle: 'Bound SKU card with instant buy CTA', category: 'Catalog' },
  { id: 'blk-quick-order', name: 'Quick-Order Card', subtitle: 'Compact conversion license card', category: 'Catalog' },
  { id: 'blk-editorial-card', name: 'Editorial Card', subtitle: 'Featured spotlight card layout', category: 'Catalog' },
  { id: 'blk-promo-ticker', name: 'Promo Ticker', subtitle: 'Announcement marquee strip', category: 'Marketing' },
  { id: 'blk-trust-badges', name: 'Trust Badges', subtitle: 'Instant delivery & crypto escrow strip', category: 'Marketing' },
  { id: 'blk-featured-collection', name: 'Featured Collection', subtitle: 'Pinned top-selling releases', category: 'Merchandising' },
  { id: 'blk-testimonials', name: 'Testimonials Grid', subtitle: 'Verified buyer ratings & quotes', category: 'Social Proof' },
  { id: 'blk-faq', name: 'FAQ Accordion', subtitle: 'License & instant delivery Q&A', category: 'Merchandising' },
  { id: 'blk-flash-banner', name: 'Flash Sale Timer', subtitle: 'Live countdown promo banner', category: 'Marketing' },
  { id: 'blk-lookbook', name: 'Showcase Banner', subtitle: 'Widescreen release hero banner', category: 'Merchandising' },
  { id: 'blk-freeform', name: 'Zero Block (Freeform)', subtitle: 'Free positioning, layers & Auto Scale', category: 'Creative' },
  { id: 'blk-pricing-table', name: 'Pricing Table', subtitle: '3-tier license comparison block', category: 'Business' },
  { id: 'blk-steps-timeline', name: 'Steps & Roadmap', subtitle: '4-stage workflow timeline', category: 'Business' },
  { id: 'blk-lead-form', name: 'Lead Capture Form', subtitle: 'Consultation & custom license form', category: 'Business' },
  { id: 'blk-interactive-map', name: 'Contacts & Support', subtitle: 'Support channels & community links', category: 'Business' },
  { id: 'blk-text-media-split', name: 'Text + Media Split', subtitle: '2-column release overview & preview', category: 'Business' },
];

export function makeDefaultCard(
  id: string,
  skuId: string,
  preset: StoreDocument['cards'][string]['preset'] = 'marketplace',
): StoreDocument['cards'][string] {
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

export function createInitialStoreDocument(catalogInput: ProductSku[] = DIGITAL_PLACEHOLDER_CATALOG): StoreDocument {
  const effectiveCatalog = catalogInput.length > 0 ? catalogInput : DIGITAL_PLACEHOLDER_CATALOG;
  const cardIds = effectiveCatalog.map((_, idx) => `card-${idx + 1}`);
  const cards: StoreDocument['cards'] = {};
  cardIds.forEach((cid, idx) => {
    cards[cid] = makeDefaultCard(cid, effectiveCatalog[idx].id, 'marketplace');
  });

  const nodes: StoreDocument['nodes'] = {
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

export function createDefaultCampaignSnapshots(
  baseDoc?: StoreDocument,
): CampaignSnapshot[] {
  const base = baseDoc ? structuredClone(baseDoc) : createInitialStoreDocument();
  const launchPromo = structuredClone(base);
  launchPromo.nodes['global-promo-ticker'].visible = true;
  launchPromo.promoTicker.text = 'RELEASE WEEK · INSTANT VAULT DOWNLOADS + CRYPTO ESCROW';
  launchPromo.promoTicker.bgColor = '#2563EB';
  launchPromo.themeTokens.primaryAction = '#2563EB';
  launchPromo.hero.ctaBg = '#2563EB';

  return [
    { id: 'snap-default', name: 'Live Storefront', updatedAt: new Date().toISOString().slice(0, 10), doc: base },
    { id: 'snap-launch', name: 'Release Promo', updatedAt: new Date().toISOString().slice(0, 10), doc: launchPromo },
  ];
}

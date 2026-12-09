import type {
  AiMerchandisingAuditResult,
  AutomationActionType,
  AutomationTrigger,
  Breakpoint,
  CardBindingField,
  CardConfig,
  CardStateStyle,
  CartItem,
  CopiedCardStyle,
  CssUnit,
  GridConfig,
  HeroConfig,
  HistoryState,
  InteractionState,
  ProductSku,
  SmartCardPreset,
  StoreAutomationRule,
  StoreDocument,
  StoreNode,
  StorePage,
  StorePlugin,
  UnitValue,
} from './types.ts';
import {
  createInitialStoreDocument,
  makeDefaultCard,
  PRODUCT_CATALOG,
  PROMO_CODES,
} from './initialData.ts';
import { getArtworkSvgString } from './artworkSvg.ts';
import { applyTypograf } from '../utils/typograf.ts';
import { renderFreeformSectionStaticHtml } from './freeformEngine.ts';

export function migrateStoreDocument(raw: Partial<StoreDocument> | null | undefined): StoreDocument {
  const base = createInitialStoreDocument();
  if (!raw || !raw.nodes || !raw.cards || !raw.grid || !raw.themeTokens) {
    return base;
  }
  const mergedNodes: StoreDocument['nodes'] = {
    ...raw.nodes,
    'pdp-template': raw.nodes['pdp-template'] ?? base.nodes['pdp-template'],
    'checkout-template': raw.nodes['checkout-template'] ?? base.nodes['checkout-template'],
  };
  if (mergedNodes['global-promo-ticker'] && !mergedNodes['global-promo-ticker'].pluginId) {
    mergedNodes['global-promo-ticker'] = {
      ...mergedNodes['global-promo-ticker'],
      pluginId: 'sys-promo-ticker',
      pluginProps: {
        ...(base.nodes['global-promo-ticker'].pluginProps ?? {}),
        ...(raw.promoTicker ?? {}),
      },
    };
  }
  if (mergedNodes['page-trust-badges'] && !mergedNodes['page-trust-badges'].pluginId) {
    mergedNodes['page-trust-badges'] = {
      ...mergedNodes['page-trust-badges'],
      pluginId: 'sys-trust-badges',
      pluginProps: base.nodes['page-trust-badges'].pluginProps ?? {},
    };
  }
  for (const [nid, node] of Object.entries(mergedNodes)) {
    if (node.kind === 'card' && !node.pluginId) {
      mergedNodes[nid] = { ...node, pluginId: 'sys-product-card' };
    }
  }
  const normalizedHomeOrder = Array.isArray(raw.pageOrder) ? raw.pageOrder : base.pageOrder;
  const defaultHomePage: StorePage = {
    id: 'home',
    slug: '',
    title: 'Home',
    seoMeta: {
      title: raw.ogTitle ?? base.ogTitle ?? raw.storeName ?? base.storeName,
      description: raw.ogDescription ?? base.ogDescription ?? '',
    },
    pageOrder: [...normalizedHomeOrder],
    isSystemTemplate: true,
  };
  const mergedPages: Record<string, StorePage> = {
    home: defaultHomePage,
    ...(raw.pages ?? {}),
  };
  if (mergedPages.home) {
    mergedPages.home = {
      ...defaultHomePage,
      ...mergedPages.home,
      pageOrder: [...normalizedHomeOrder],
      isSystemTemplate: true,
    };
  }
  return {
    ...base,
    ...raw,
    pageOrder: [...normalizedHomeOrder],
    ogTitle: raw.ogTitle ?? base.ogTitle,
    ogDescription: raw.ogDescription ?? base.ogDescription,
    themeTokens: { ...base.themeTokens, ...(raw.themeTokens ?? {}) },
    nodes: mergedNodes,
    pages: mergedPages,
    freeformSections: raw.freeformSections ?? base.freeformSections ?? {},
    customDomain: raw.customDomain,
    promoTicker: { ...base.promoTicker, ...(raw.promoTicker ?? {}) },
    header: { ...base.header, ...(raw.header ?? {}) },
    hero: { ...base.hero, ...(raw.hero ?? {}) },
    trustBadges: { ...base.trustBadges, ...(raw.trustBadges ?? {}) },
    featuredCollection: { ...base.featuredCollection, ...(raw.featuredCollection ?? {}) },
    filters: { ...base.filters, ...(raw.filters ?? {}) },
    grid: {
      ...base.grid,
      ...(raw.grid ?? {}),
      dynamicRules: {
        ...base.grid.dynamicRules,
        ...(raw.grid?.dynamicRules ?? {}),
      },
      conditionalRules: {
        ...base.grid.conditionalRules,
        ...(raw.grid?.conditionalRules ?? {}),
      },
    },
    cartDrawer: { ...base.cartDrawer, ...(raw.cartDrawer ?? {}) },
    footer: {
      ...base.footer,
      ...(raw.footer ?? {}),
      colHeadings: raw.footer?.colHeadings ?? base.footer.colHeadings,
    },
    pdp: { ...base.pdp, ...(raw.pdp ?? {}) },
    checkout: { ...base.checkout, ...(raw.checkout ?? {}) },
    webhooks: { ...base.webhooks, ...(raw.webhooks ?? {}) },
    automationRules: Array.isArray(raw.automationRules)
      ? raw.automationRules
      : base.automationRules,
  };
}

export function getPageOrderForPage(doc: StoreDocument, pageId: string): string[] {
  if (pageId === 'home') {
    return doc.pages?.home?.pageOrder ?? doc.pageOrder;
  }
  return doc.pages?.[pageId]?.pageOrder ?? [];
}

export function setPageOrderForPage(
  doc: StoreDocument,
  pageId: string,
  nextOrder: string[],
): StoreDocument {
  const next = cloneDoc(doc);
  if (pageId === 'home') {
    next.pageOrder = [...nextOrder];
  }
  if (!next.pages) {
    next.pages = {
      home: {
        id: 'home',
        slug: '',
        title: 'Home',
        seoMeta: { title: next.ogTitle || next.storeName, description: next.ogDescription || '' },
        pageOrder: [...next.pageOrder],
        isSystemTemplate: true,
      },
    };
  }
  if (next.pages[pageId]) {
    next.pages[pageId] = {
      ...next.pages[pageId],
      pageOrder: [...nextOrder],
    };
  }
  return next;
}

export function createCustomPage(
  doc: StoreDocument,
  title: string,
  rawSlug?: string,
): { doc: StoreDocument; pageId: string } {
  const next = cloneDoc(doc);
  if (!next.pages) {
    next.pages = {
      home: {
        id: 'home',
        slug: '',
        title: 'Home',
        seoMeta: { title: next.ogTitle || next.storeName, description: next.ogDescription || '' },
        pageOrder: [...next.pageOrder],
        isSystemTemplate: true,
      },
    };
  }
  const cleanTitle = title.trim() || 'New Page';
  const baseSlug = (rawSlug || cleanTitle)
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-|-$/g, '') || `page-${Date.now().toString(36)}`;

  let slug = baseSlug;
  let counter = 2;
  const existingSlugs = new Set(Object.values(next.pages).map((p) => p.slug));
  while (existingSlugs.has(slug) || slug === 'pdp' || slug === 'checkout' || slug === 'home') {
    slug = `${baseSlug}-${counter++}`;
  }

  const pageId = `page-${slug}`;
  const introNodeId = `sec-text-${Date.now().toString(36)}`;
  next.nodes[introNodeId] = {
    id: introNodeId,
    name: `${cleanTitle} Overview`,
    kind: 'custom-plugin',
    scope: 'page',
    visible: true,
    locked: false,
    parentId: null,
    childrenIds: [],
    pluginId: 'sys-text-media-split',
    pluginProps: {
      eyebrow: cleanTitle.toUpperCase(),
      heading: cleanTitle,
      body: 'Customize this page by adding pricing tables, freeform Zero Blocks, FAQ accordions, or product sections.',
      imageUrl: '/assets/aistudio/image_ff840c9a.png',
      mediaPosition: 'right',
    },
  };

  next.pages[pageId] = {
    id: pageId,
    slug,
    title: cleanTitle,
    seoMeta: {
      title: `${cleanTitle} — ${next.header.brandName}`,
      description: next.ogDescription || '',
    },
    pageOrder: [introNodeId],
    isSystemTemplate: false,
  };

  return { doc: next, pageId };
}

export function deleteCustomPage(
  doc: StoreDocument,
  pageId: string,
): { doc: StoreDocument; fallbackPageId: string } {
  if (pageId === 'home' || pageId === 'pdp' || pageId === 'checkout' || !doc.pages?.[pageId]) {
    return { doc, fallbackPageId: 'home' };
  }
  const next = cloneDoc(doc);
  if (next.pages) {
    delete next.pages[pageId];
  }
  return { doc: next, fallbackPageId: 'home' };
}

export function cloneDoc(doc: StoreDocument): StoreDocument {
  return structuredClone(doc);
}

export function createHistory(initial: StoreDocument): HistoryState {
  return { past: [], present: initial, future: [] };
}

export function pushHistory(history: HistoryState, next: StoreDocument): HistoryState {
  return {
    past: [...history.past.slice(-29), history.present],
    present: next,
    future: [],
  };
}

export function undoHistory(history: HistoryState): HistoryState {
  if (history.past.length === 0) return history;
  const previous = history.past[history.past.length - 1];
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
  };
}

export function redoHistory(history: HistoryState): HistoryState {
  if (history.future.length === 0) return history;
  const next = history.future[0];
  return {
    past: [...history.past, history.present],
    present: next,
    future: history.future.slice(1),
  };
}

export function getBreadcrumbPath(doc: StoreDocument, nodeId: string): StoreNode[] {
  const path: StoreNode[] = [];
  let current: StoreNode | undefined = doc.nodes[nodeId];
  const visited = new Set<string>();
  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    path.unshift(current);
    current = current.parentId ? doc.nodes[current.parentId] : undefined;
  }
  return path;
}

export function toggleNodeVisibility(doc: StoreDocument, nodeId: string): StoreDocument {
  const node = doc.nodes[nodeId];
  if (!node) return doc;
  const next = cloneDoc(doc);
  next.nodes[nodeId].visible = !next.nodes[nodeId].visible;
  return next;
}

export function toggleNodeLock(doc: StoreDocument, nodeId: string): StoreDocument {
  const node = doc.nodes[nodeId];
  if (!node) return doc;
  const next = cloneDoc(doc);
  next.nodes[nodeId].locked = !next.nodes[nodeId].locked;
  return next;
}

export function duplicateCardNode(
  doc: StoreDocument,
  cardId: string,
): { doc: StoreDocument; newCardId: string } {
  const node = doc.nodes[cardId];
  const card = doc.cards[cardId];
  if (!node || !card || node.kind !== 'card') {
    return { doc, newCardId: cardId };
  }
  const next = cloneDoc(doc);
  const newCardId = `card-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`;
  const clonedCard: CardConfig = structuredClone(card);
  clonedCard.id = newCardId;
  next.cards[newCardId] = clonedCard;

  next.nodes[newCardId] = {
    ...structuredClone(node),
    id: newCardId,
    name: `${node.name} Copy`,
    locked: false,
  };

  const gridNode = next.nodes['page-grid'];
  if (gridNode) {
    const idx = gridNode.childrenIds.indexOf(cardId);
    const insertAt = idx >= 0 ? idx + 1 : gridNode.childrenIds.length;
    gridNode.childrenIds.splice(insertAt, 0, newCardId);
  }
  return { doc: next, newCardId };
}

export function addCardFromSku(
  doc: StoreDocument,
  sku: ProductSku,
  preset: SmartCardPreset = 'marketplace',
  insertIndex?: number,
): { doc: StoreDocument; newCardId: string } {
  const next = cloneDoc(doc);
  const templateCard = Object.values(next.cards)[0];
  const newCardId = `card-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`;
  const newCard: CardConfig = templateCard
    ? {
        ...structuredClone(templateCard),
        id: newCardId,
        skuId: sku.id,
        preset,
        buttonLabel:
          preset === 'quick-order'
            ? 'Buy Instant'
            : preset === 'editorial'
              ? 'Get Release'
              : preset === 'minimal'
                ? 'View'
                : 'Buy Now',
      }
    : makeDefaultCard(newCardId, sku.id, preset);

  next.cards[newCardId] = newCard;
  next.nodes[newCardId] = {
    id: newCardId,
    name: sku.title,
    kind: 'card',
    scope: 'page',
    visible: true,
    locked: false,
    parentId: 'page-grid',
    childrenIds: [],
  };
  if (next.nodes['page-grid']) {
    const arr = next.nodes['page-grid'].childrenIds;
    if (typeof insertIndex === 'number' && insertIndex >= 0 && insertIndex <= arr.length) {
      arr.splice(insertIndex, 0, newCardId);
    } else {
      arr.push(newCardId);
    }
  }
  return { doc: next, newCardId };
}

export function moveCardNode(
  doc: StoreDocument,
  cardId: string,
  direction: 'prev' | 'next' | 'top',
): StoreDocument {
  const gridNode = doc.nodes['page-grid'];
  if (!gridNode) return doc;
  const idx = gridNode.childrenIds.indexOf(cardId);
  if (idx === -1) return doc;

  const targetIdx = direction === 'top' ? 0 : direction === 'prev' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= gridNode.childrenIds.length || targetIdx === idx) {
    return doc;
  }

  const next = cloneDoc(doc);
  const children = next.nodes['page-grid'].childrenIds;
  const [removed] = children.splice(idx, 1);
  children.splice(targetIdx, 0, removed);
  return next;
}

export function reorderCardToIndex(
  doc: StoreDocument,
  cardId: string,
  targetCardId: string,
): StoreDocument {
  if (cardId === targetCardId) return doc;
  const gridNode = doc.nodes['page-grid'];
  if (!gridNode) return doc;
  const fromIdx = gridNode.childrenIds.indexOf(cardId);
  const toIdx = gridNode.childrenIds.indexOf(targetCardId);
  if (fromIdx === -1 || toIdx === -1) return doc;

  const next = cloneDoc(doc);
  const children = next.nodes['page-grid'].childrenIds;
  const [removed] = children.splice(fromIdx, 1);
  children.splice(toIdx, 0, removed);
  return next;
}

export function reorderPageSection(
  doc: StoreDocument,
  sourceSectionId: string,
  targetSectionId: string,
): StoreDocument {
  if (sourceSectionId === targetSectionId) return doc;
  const fromIdx = doc.pageOrder.indexOf(sourceSectionId);
  const toIdx = doc.pageOrder.indexOf(targetSectionId);
  if (fromIdx === -1 || toIdx === -1) return doc;

  const next = cloneDoc(doc);
  const [removed] = next.pageOrder.splice(fromIdx, 1);
  next.pageOrder.splice(toIdx, 0, removed);
  if (next.pages?.home) next.pages.home.pageOrder = [...next.pageOrder];
  return next;
}

export function movePageSection(
  doc: StoreDocument,
  sectionId: string,
  direction: 'up' | 'down',
): StoreDocument {
  const idx = doc.pageOrder.indexOf(sectionId);
  if (idx === -1) return doc;
  const step = direction === 'up' ? -1 : 1;
  let targetIdx = idx + step;
  while (
    targetIdx >= 0 &&
    targetIdx < doc.pageOrder.length &&
    doc.nodes[doc.pageOrder[targetIdx]]?.visible === false
  ) {
    targetIdx += step;
  }
  if (targetIdx < 0 || targetIdx >= doc.pageOrder.length) {
    targetIdx = idx + step;
  }
  if (targetIdx < 0 || targetIdx >= doc.pageOrder.length) return doc;

  const next = cloneDoc(doc);
  const [removed] = next.pageOrder.splice(idx, 1);
  next.pageOrder.splice(targetIdx, 0, removed);
  if (next.pages?.home) next.pages.home.pageOrder = [...next.pageOrder];
  return next;
}

export function insertSectionAt(
  doc: StoreDocument,
  sectionId: string,
  index: number,
): StoreDocument {
  const next = cloneDoc(doc);
  if (sectionId === 'global-promo-ticker') {
    if (next.nodes['global-promo-ticker']) {
      next.nodes['global-promo-ticker'].visible = true;
    }
    return next;
  }

  if (!next.nodes[sectionId]) return doc;
  next.nodes[sectionId].visible = true;

  const existingIdx = next.pageOrder.indexOf(sectionId);
  let targetIndex = Math.max(0, Math.min(index, next.pageOrder.length));
  if (existingIdx !== -1) {
    next.pageOrder.splice(existingIdx, 1);
    if (existingIdx < targetIndex) {
      targetIndex = Math.max(0, targetIndex - 1);
    }
  }
  targetIndex = Math.max(0, Math.min(targetIndex, next.pageOrder.length));
  next.pageOrder.splice(targetIndex, 0, sectionId);
  if (next.pages?.home) next.pages.home.pageOrder = [...next.pageOrder];
  return next;
}

export function deleteCardNode(
  doc: StoreDocument,
  cardId: string,
): { doc: StoreDocument; nextSelectedId: string } {
  const gridNode = doc.nodes['page-grid'];
  if (!gridNode || gridNode.childrenIds.length <= 1) {
    return { doc, nextSelectedId: cardId };
  }
  const idx = gridNode.childrenIds.indexOf(cardId);
  if (idx === -1) return { doc, nextSelectedId: cardId };

  const next = cloneDoc(doc);
  next.nodes['page-grid'].childrenIds = next.nodes['page-grid'].childrenIds.filter(
    (id) => id !== cardId,
  );
  delete next.nodes[cardId];
  delete next.cards[cardId];

  const remaining = next.nodes['page-grid'].childrenIds;
  const nextSelectedId = remaining[Math.min(idx, remaining.length - 1)] || 'page-grid';
  return { doc: next, nextSelectedId };
}

export function updateGridGap(
  grid: GridConfig,
  axis: 'row' | 'col',
  value: number,
  breakpoint: Breakpoint = 'desktop',
): GridConfig {
  const clamped = Math.max(0, Math.min(64, Math.round(value)));
  if (breakpoint === 'desktop') {
    if (grid.gapLinked) {
      return { ...grid, rowGap: clamped, colGap: clamped };
    }
    return axis === 'row' ? { ...grid, rowGap: clamped } : { ...grid, colGap: clamped };
  }

  const prevBp = grid.breakpoints[breakpoint] ?? {};
  const nextBp = grid.gapLinked
    ? { ...prevBp, rowGap: clamped, colGap: clamped }
    : axis === 'row'
      ? { ...prevBp, rowGap: clamped }
      : { ...prevBp, colGap: clamped };

  return {
    ...grid,
    breakpoints: { ...grid.breakpoints, [breakpoint]: nextBp },
  };
}

export function resolveGridForBreakpoint(
  grid: GridConfig,
  breakpoint: Breakpoint,
): {
  columns: number | 'auto-fit';
  rowGap: number;
  colGap: number;
  paddingX: number;
  paddingY: number;
  hasOverride: boolean;
} {
  if (breakpoint === 'desktop') {
    return {
      columns: grid.columns,
      rowGap: grid.rowGap,
      colGap: grid.colGap,
      paddingX: grid.paddingX,
      paddingY: grid.paddingY,
      hasOverride: false,
    };
  }
  const ov = grid.breakpoints?.[breakpoint];
  return {
    columns: ov?.columns ?? (breakpoint === 'mobile' ? 1 : Math.min(2, typeof grid.columns === 'number' ? grid.columns : 2)),
    rowGap: ov?.rowGap ?? grid.rowGap,
    colGap: ov?.colGap ?? grid.colGap,
    paddingX: ov?.paddingX ?? grid.paddingX,
    paddingY: ov?.paddingY ?? grid.paddingY,
    hasOverride: Boolean(
      ov &&
        (ov.columns !== undefined ||
          ov.paddingX !== undefined ||
          ov.paddingY !== undefined ||
          ov.rowGap !== undefined ||
          ov.colGap !== undefined),
    ),
  };
}

export function resolveHeroForBreakpoint(
  hero: HeroConfig,
  breakpoint: Breakpoint,
): {
  paddingY: number;
  headlineSize: number;
  hasOverride: boolean;
} {
  if (breakpoint === 'desktop') {
    return { paddingY: hero.paddingY, headlineSize: hero.headlineSize, hasOverride: false };
  }
  const ov = hero.breakpoints?.[breakpoint];
  return {
    paddingY: ov?.paddingY ?? hero.paddingY,
    headlineSize: ov?.headlineSize ?? hero.headlineSize,
    hasOverride: Boolean(ov && (ov.paddingY !== undefined || ov.headlineSize !== undefined)),
  };
}

export function formatUnitValue(uv: UnitValue): string {
  return `${uv.value}${uv.unit}`;
}

export function convertUnitValue(uv: UnitValue, nextUnit: CssUnit): UnitValue {
  if (uv.unit === nextUnit) return uv;
  if (nextUnit === 'rem') {
    const px = uv.unit === 'px' ? uv.value : uv.value * 1.6;
    return { value: Number((px / 16).toFixed(2)), unit: 'rem' };
  }
  if (nextUnit === 'px') {
    const px = uv.unit === 'rem' ? uv.value * 16 : uv.value;
    return { value: Math.round(px), unit: 'px' };
  }
  const pct = uv.unit === 'rem' ? Math.round(uv.value * 25) : Math.min(50, Math.round(uv.value * 2));
  return { value: pct, unit: '%' };
}

export function applySmartCardPreset(
  card: CardConfig,
  preset: SmartCardPreset,
): CardConfig {
  if (preset === 'minimal') {
    return { ...card, preset, showOriginalPrice: false, showSaleBadge: false, buttonLabel: 'View' };
  }
  if (preset === 'quick-order') {
    return { ...card, preset, showOriginalPrice: true, showSaleBadge: true, buttonLabel: 'Buy Instant' };
  }
  if (preset === 'editorial') {
    return { ...card, preset, showOriginalPrice: false, showSaleBadge: true, buttonLabel: 'Get Release' };
  }
  return { ...card, preset: 'marketplace', showOriginalPrice: true, showSaleBadge: true, buttonLabel: 'Buy Now' };
}

export function getSkuById(skuId: string, catalog: ProductSku[] = PRODUCT_CATALOG): ProductSku {
  return catalog.find((item) => item.id === skuId) ?? catalog[0];
}

export function computeDiscountPercent(price: number, compareAtPrice?: number): number {
  if (!compareAtPrice || compareAtPrice <= price || compareAtPrice <= 0) return 0;
  return Math.round(((compareAtPrice - price) / compareAtPrice) * 100);
}

export function resolveBindingValue(sku: ProductSku, field: CardBindingField): string {
  const discount = computeDiscountPercent(sku.price, sku.compareAtPrice);
  switch (field) {
    case 'product.title':
      return sku.title;
    case 'product.sku':
      return sku.sku;
    case 'product.price':
      return `$${sku.price.toFixed(2)}`;
    case 'product.compareAtPrice':
      return sku.compareAtPrice ? `$${sku.compareAtPrice.toFixed(2)}` : '—';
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
  }
}

export function resolveCardRenderState(
  card: CardConfig,
  sku: ProductSku,
): {
  effectiveBadge: string;
  isSoldOut: boolean;
  effectiveButtonLabel: string;
  lowStockLabel: string | null;
  sizesCountLabel: string | null;
  discountPercent: number;
} {
  const discountPercent = computeDiscountPercent(sku.price, sku.compareAtPrice);
  const isSoldOut = card.conditionalRules.disableWhenOutOfStock && sku.stock === 0;
  const effectiveButtonLabel = isSoldOut ? 'Unavailable' : card.buttonLabel;

  let effectiveBadge = resolveBindingValue(sku, card.bindings.badgeField);
  if (card.conditionalRules.hideBadgeWhenNoDiscount && discountPercent === 0) {
    effectiveBadge = '';
  }
  if (!card.showSaleBadge) {
    effectiveBadge = '';
  }

  return {
    effectiveBadge,
    isSoldOut,
    effectiveButtonLabel,
    lowStockLabel: null,
    sizesCountLabel: null,
    discountPercent,
  };
}

export function resolveCardDisplayFields(
  card: CardConfig,
  sku: ProductSku,
): {
  title: string;
  category: string;
  price: number;
  compareAtPrice?: number;
} {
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
      : sku.price;
  return { title, category, price, compareAtPrice: sku.compareAtPrice };
}

export function extractCardStyleSnapshot(card: CardConfig): CopiedCardStyle {
  return {
    preset: card.preset,
    useGlobalTokens: card.useGlobalTokens,
    imageFit: card.imageFit,
    textAlign: card.textAlign,
    showOriginalPrice: card.showOriginalPrice,
    showSaleBadge: card.showSaleBadge,
    priceTypography: card.priceTypography,
    buttonLabel: card.buttonLabel,
    buttonRadius: structuredClone(card.buttonRadius),
    cardRadius: structuredClone(card.cardRadius),
    cardPadding: card.cardPadding,
    conditionalRules: structuredClone(card.conditionalRules),
    states: structuredClone(card.states),
  };
}

export function applyCardStyleSnapshot(
  card: CardConfig,
  snapshot: CopiedCardStyle,
): CardConfig {
  return {
    ...card,
    preset: snapshot.preset,
    useGlobalTokens: snapshot.useGlobalTokens,
    imageFit: snapshot.imageFit,
    textAlign: snapshot.textAlign,
    showOriginalPrice: snapshot.showOriginalPrice,
    showSaleBadge: snapshot.showSaleBadge,
    priceTypography: snapshot.priceTypography,
    buttonLabel: snapshot.buttonLabel,
    buttonRadius: structuredClone(snapshot.buttonRadius),
    cardRadius: structuredClone(snapshot.cardRadius),
    cardPadding: snapshot.cardPadding,
    conditionalRules: structuredClone(snapshot.conditionalRules),
    states: structuredClone(snapshot.states),
  };
}

export function resolveCardEffectiveStyles(
  doc: StoreDocument,
  card: CardConfig,
  state: InteractionState,
): {
  stateStyle: CardStateStyle;
  cardRadius: string;
  buttonRadius: string;
} {
  const baseState = card.states[state];
  if (!card.useGlobalTokens) {
    return {
      stateStyle: baseState,
      cardRadius: formatUnitValue(card.cardRadius),
      buttonRadius: formatUnitValue(card.buttonRadius),
    };
  }
  const tokens = doc.themeTokens;
  const stateStyle: CardStateStyle = {
    ...baseState,
    buttonBg: state === 'normal' ? tokens.primaryAction : baseState.buttonBg,
    buttonText: state === 'normal' ? tokens.primaryActionText : baseState.buttonText,
    cardBg: state === 'normal' ? tokens.surface : baseState.cardBg,
    borderColor: state === 'normal' ? tokens.border : baseState.borderColor,
  };
  const cardRadius = `${tokens.radiusScale}px`;
  const buttonRadius = `${Math.max(0, Math.round(tokens.radiusScale * 0.6))}px`;
  return { stateStyle, cardRadius, buttonRadius };
}

export type HeatmapTier = 'high' | 'medium' | 'low';

export function classifyConversionTier(addToCartRate: number): HeatmapTier {
  if (addToCartRate >= 14) return 'high';
  if (addToCartRate >= 9) return 'medium';
  return 'low';
}

export function computeOpportunityScore(views: number, addToCartRate: number): number {
  const trafficWeight = Math.min(1, views / 3500);
  const conversionGap = Math.max(0, (20 - addToCartRate) / 20);
  return Math.min(99, Math.max(8, Math.round(trafficWeight * conversionGap * 100)));
}

export function calculateCartSummary(
  items: CartItem[],
  freeShippingThreshold: number,
  catalog: ProductSku[] = PRODUCT_CATALOG,
  promoCode?: string,
): {
  itemCount: number;
  subtotal: number;
  discountAmount: number;
  finalTotal: number;
  appliedPromoLabel: string | null;
  remainingForFreeShipping: number;
  freeShippingProgress: number;
} {
  let itemCount = 0;
  let subtotal = 0;
  for (const item of items) {
    const sku = catalog.find((p) => p.id === item.skuId);
    if (!sku) continue;
    const variant = sku.variants?.find((v) => v.id === item.variantId);
    const unitPrice = sku.price + (variant?.priceDelta ?? 0);
    itemCount += item.quantity;
    subtotal += unitPrice * item.quantity;
  }

  let discountAmount = 0;
  let appliedPromoLabel: string | null = null;
  const normalizedCode = promoCode?.trim().toUpperCase();
  if (normalizedCode && PROMO_CODES[normalizedCode] && subtotal > 0) {
    const promo = PROMO_CODES[normalizedCode];
    discountAmount =
      promo.type === 'percent'
        ? Number(((subtotal * promo.value) / 100).toFixed(2))
        : Math.min(subtotal, promo.value);
    appliedPromoLabel = `${normalizedCode} (${promo.label})`;
  }

  const finalTotal = Math.max(0, Number((subtotal - discountAmount).toFixed(2)));
  const remainingForFreeShipping = Math.max(0, Number((freeShippingThreshold - finalTotal).toFixed(2)));
  const freeShippingProgress =
    freeShippingThreshold > 0
      ? Math.min(100, Math.round((finalTotal / freeShippingThreshold) * 100))
      : 100;

  return {
    itemCount,
    subtotal,
    discountAmount,
    finalTotal,
    appliedPromoLabel,
    remainingForFreeShipping,
    freeShippingProgress,
  };
}

export function getCrossSellSuggestions(
  items: CartItem[],
  catalog: ProductSku[] = PRODUCT_CATALOG,
): ProductSku[] {
  const inCart = new Set(items.map((i) => i.skuId));
  return catalog
    .filter((p) => !inCart.has(p.id) && p.stock > 0)
    .sort((a, b) => b.analytics.addToCartRate - a.analytics.addToCartRate)
    .slice(0, 2);
}

export function parseCatalogCsv(csvText: string): ProductSku[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const startIdx = lines[0].toLowerCase().includes('title') ? 1 : 0;
  const artworks: ProductSku['artworkId'][] = [
    'digital-saas',
    'digital-ui',
    'digital-ai',
    'digital-key',
    'digital-code',
    'digital-api',
  ];

  const results: ProductSku[] = [];
  for (let i = startIdx; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    if (cols.length < 4) continue;
    const [skuCode, title, rawCategory, rawPrice, rawCompare] = cols;
    const price = Number(rawPrice);
    if (!title || Number.isNaN(price) || price <= 0) continue;

    const category = rawCategory || 'Digital';
    const compareAtPrice =
      rawCompare && !Number.isNaN(Number(rawCompare)) && Number(rawCompare) > price
        ? Number(rawCompare)
        : undefined;
    const id = `sku-csv-${Date.now().toString(36)}-${i}`;

    results.push({
      id,
      sku: skuCode || id.toUpperCase(),
      title,
      category,
      price,
      compareAtPrice,
      badge: compareAtPrice ? `${computeDiscountPercent(price, compareAtPrice)}% Off` : 'Instant Delivery',
      sizes: ['License'],
      artworkId: artworks[i % artworks.length],
      stock: 999,
      analytics: {
        views: 1200 + i * 240,
        addToCartRate: 12.0,
        revenue: Math.round(price * 14),
      },
    });
  }
  return results;
}

export interface ResolvedGridCardItem {
  cardId: string;
  card: CardConfig;
  sku: ProductSku;
  isPinned: boolean;
  isVirtual: boolean;
  appliedAutoFomo: boolean;
  appliedAutoBestSeller: boolean;
}

export function resolveGridCards(
  doc: StoreDocument,
  catalog: ProductSku[] = PRODUCT_CATALOG,
): ResolvedGridCardItem[] {
  const gridIds = doc.nodes['page-grid']?.childrenIds ?? [];
  const rules = doc.grid.dynamicRules ?? {
    categoryFilter: 'all',
    sortBy: 'manual',
    hideOutOfStock: false,
    limit: 12,
    pinnedCardIds: [],
  };
  const cond = doc.grid.conditionalRules ?? {
    autoQuickOrderLowStock: false,
    autoBestSellerBadge: false,
  };

  const applyConditionalCardRules = (
    card: CardConfig,
    sku: ProductSku,
  ): {
    effectiveCard: CardConfig;
    effectiveSku: ProductSku;
    appliedAutoFomo: boolean;
    appliedAutoBestSeller: boolean;
  } => {
    let effectiveCard = card;
    let effectiveSku = sku;
    let appliedAutoBestSeller = false;

    if (cond.autoBestSellerBadge && sku.analytics.addToCartRate >= 15) {
      effectiveCard = {
        ...effectiveCard,
        showSaleBadge: true,
        bindings: { ...effectiveCard.bindings, badgeField: 'product.badge' },
      };
      if (!sku.badge) {
        effectiveSku = { ...sku, badge: 'Popular' };
      }
      appliedAutoBestSeller = true;
    }

    return { effectiveCard, effectiveSku, appliedAutoFomo: false, appliedAutoBestSeller };
  };

  const visibleManualItems: ResolvedGridCardItem[] = [];
  const representedSkuIds = new Set<string>();

  for (const cardId of gridIds) {
    const node = doc.nodes[cardId];
    const card = doc.cards[cardId];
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
      isPinned: rules.pinnedCardIds.includes(cardId),
      isVirtual: false,
      appliedAutoFomo,
      appliedAutoBestSeller,
    });
  }

  if (doc.grid.sourceMode !== 'dynamic') {
    return visibleManualItems;
  }

  const allCandidates: ResolvedGridCardItem[] = [...visibleManualItems];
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
      isPinned: rules.pinnedCardIds.includes(virtualId),
      isVirtual: true,
      appliedAutoFomo,
      appliedAutoBestSeller,
    });
  }

  const pinnedSet = new Set(rules.pinnedCardIds);
  const pinnedItems = rules.pinnedCardIds
    .map((pid) => allCandidates.find((item) => item.cardId === pid))
    .filter((item): item is ResolvedGridCardItem => Boolean(item));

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
        return b.sku.analytics.addToCartRate - a.sku.analytics.addToCartRate;
      case 'revenue':
        return b.sku.analytics.revenue - a.sku.analytics.revenue;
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

export function computeEstimatedStorefrontAtc(
  doc: StoreDocument,
  catalog: ProductSku[] = PRODUCT_CATALOG,
): number {
  const items = resolveGridCards(doc, catalog);
  if (items.length === 0) return 0;

  let total = 0;
  for (const item of items) {
    const renderState = resolveCardRenderState(item.card, item.sku);
    let score = item.sku.analytics.addToCartRate;
    if (item.card.preset === 'quick-order') score += 1.8;
    if (renderState.effectiveBadge) score += 0.9;
    total += score;
  }
  return Number((total / items.length).toFixed(1));
}

export function applyAiRecommendationsToDoc(
  doc: StoreDocument,
  auditResult: AiMerchandisingAuditResult,
  catalog: ProductSku[] = PRODUCT_CATALOG,
): StoreDocument {
  let next: StoreDocument = {
    ...cloneDoc(doc),
    hero: {
      ...doc.hero,
      headline: auditResult.heroSuggestion.headline,
      subtitle: auditResult.heroSuggestion.subtitle,
      ctaLabel: auditResult.heroSuggestion.ctaLabel,
    },
  };

  for (const rec of auditResult.cardRecommendations) {
    const existingCard = next.cards[rec.cardId];
    if (!existingCard) continue;

    let updatedCard = applySmartCardPreset(existingCard, rec.recommendedPreset);
    if (rec.enableBadge) {
      updatedCard = { ...updatedCard, showSaleBadge: true };
    }

    if (rec.replacementSkuId) {
      const replacement = catalog.find((s) => s.id === rec.replacementSkuId);
      if (replacement) {
        updatedCard = { ...updatedCard, skuId: replacement.id };
        if (next.nodes[rec.cardId]) {
          next.nodes[rec.cardId] = { ...next.nodes[rec.cardId], name: replacement.title };
        }
      }
    }

    next.cards[rec.cardId] = updatedCard;

    if (rec.moveToTop) {
      next = moveCardNode(next, rec.cardId, 'top');
    }
  }
  return next;
}

export function estimateMonthlyRevenueLift(
  currentDoc: StoreDocument,
  optimizedDoc: StoreDocument,
  catalog: ProductSku[] = PRODUCT_CATALOG,
): {
  currentMonthlyRevenueUsd: number;
  projectedMonthlyRevenueUsd: number;
  estimatedMonthlyLiftUsd: number;
  atcDeltaPct: number;
} {
  const calcMonthlyRev = (d: StoreDocument): number => {
    const items = resolveGridCards(d, catalog);
    let total = 0;
    for (const item of items) {
      const renderState = resolveCardRenderState(item.card, item.sku);
      const effectiveAtc =
        item.sku.analytics.addToCartRate +
        (item.card.preset === 'quick-order' ? 1.8 : 0) +
        (renderState.effectiveBadge ? 0.9 : 0);
      total += item.sku.analytics.views * (effectiveAtc / 100) * 0.28 * item.sku.price;
    }
    return Math.round(total);
  };

  const currentMonthlyRevenueUsd = calcMonthlyRev(currentDoc);
  const projectedMonthlyRevenueUsd = calcMonthlyRev(optimizedDoc);
  return {
    currentMonthlyRevenueUsd,
    projectedMonthlyRevenueUsd,
    estimatedMonthlyLiftUsd: projectedMonthlyRevenueUsd - currentMonthlyRevenueUsd,
    atcDeltaPct: Number(
      (computeEstimatedStorefrontAtc(optimizedDoc, catalog) -
        computeEstimatedStorefrontAtc(currentDoc, catalog)).toFixed(1),
    ),
  };
}

export function buildSchemaOrgJsonLd(
  doc: StoreDocument,
  catalog: ProductSku[],
): string {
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
          price: item.sku.price.toFixed(2),
          availability: 'https://schema.org/InStock',
        },
      },
    })),
  };
  return JSON.stringify(schema, null, 2);
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function generateReactStorefrontCode(
  doc: StoreDocument,
  catalog: ProductSku[],
): string {
  const resolvedItems = resolveGridCards(doc, catalog);
  const gridItems = resolvedItems.map(({ cardId, card, sku }) => {
    const display = resolveCardDisplayFields(card, sku);
    return {
      id: sku.id,
      cardId,
      title: display.title,
      sku: sku.sku,
      category: display.category,
      price: display.price,
      compareAtPrice: display.compareAtPrice ?? null,
      imageUrl: sku.customImageUrl ?? null,
      svg: sku.customImageUrl ? null : getArtworkSvgString(sku.artworkId),
    };
  });
  const componentName = `${doc.header.brandName.replace(/[^A-Za-z0-9]/g, '') || 'ZenxusBay'}Storefront`;
  return `import React from 'react';

const PRODUCTS = ${JSON.stringify(gridItems, null, 2)};

export function ${componentName}() {
  return (
    <div style={{ backgroundColor: '${doc.themeTokens.canvasBg || '#FFFFFF'}', color: '${doc.themeTokens.textPrimary || '#18181B'}' }} className="min-h-screen flex flex-col">
      <header className="border-b px-6 py-4 flex items-center justify-between">
        <span className="font-bold text-lg">${doc.header.brandName}</span>
        <a href="/marketplace" className="text-sm font-medium">Marketplace</a>
      </header>
      <main className="max-w-6xl w-full mx-auto px-6 py-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 flex-1">
        {PRODUCTS.map((item) => (
          <article key={item.cardId} className="border rounded-xl p-4 flex flex-col justify-between">
            <div>
              <div className="h-36 rounded-md bg-black/5 p-2 mb-3 flex items-center justify-center">
                {item.imageUrl ? <img src={item.imageUrl} alt={item.title} className="max-h-full w-auto object-contain" /> : null}
              </div>
              <span className="text-xs opacity-65">{item.category}</span>
              <h3 className="font-semibold text-sm mt-0.5">{item.title}</h3>
              <p className="font-bold text-sm mt-1 tabular-nums">\${item.price.toFixed(2)}</p>
            </div>
            <a href={'/product/' + encodeURIComponent(item.id) + '?buy=1'} className="mt-4 block text-center py-2 rounded text-xs font-semibold bg-zinc-900 text-white">
              Buy Now
            </a>
          </article>
        ))}
      </main>
    </div>
  );
}
`;
}

export function generateStandaloneHtmlBundle(
  doc: StoreDocument,
  catalog: ProductSku[],
  pluginRegistry: Record<string, StorePlugin> = {},
  pageId = 'home',
): string {
  const activePageOrder =
    pageId === 'home' ? doc.pageOrder : (doc.pages?.[pageId]?.pageOrder ?? doc.pageOrder);
  const resolvedItems = resolveGridCards(doc, catalog);
  const includeSchemaOrg = doc.webhooks?.includeSchemaOrg !== false;

  const schemaTag = includeSchemaOrg
    ? `\n  <script type="application/ld+json">\n${buildSchemaOrgJsonLd(doc, catalog).replace(/<\/script/gi, '<\\/script')}\n  </script>`
    : '';

  const tickerHtml = doc.nodes['global-promo-ticker']?.visible
    ? `<div class="promo-ticker" style="background:${escapeHtml(doc.promoTicker.bgColor)};color:${escapeHtml(doc.promoTicker.textColor)}">${escapeHtml(applyTypograf(doc.promoTicker.text))}</div>`
    : '';

  const footerHtml = doc.nodes['global-footer']?.visible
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
      const checkoutHref = sku.isPlaceholder
        ? '#page-catalog'
        : `/product/${encodeURIComponent(sku.id)}?buy=1`;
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
      <div class="featured-grid">${doc.featuredCollection.pinnedSkuIds
        .map((id) => catalog.find((s) => s.id === id))
        .filter((s): s is ProductSku => Boolean(s))
        .map((sku) => {
          const href = sku.isPlaceholder ? '#page-catalog' : `/product/${encodeURIComponent(sku.id)}?buy=1`;
          return `<a class="featured-item" href="${escapeHtml(href)}">
            <div class="mini-thumb">${sku.customImageUrl ? `<img src="${escapeHtml(sku.customImageUrl)}" alt="${escapeHtml(sku.title)}" style="max-height:100%;max-width:100%;object-fit:contain;" />` : getArtworkSvgString(sku.artworkId)}</div>
            <div><strong>${escapeHtml(sku.title)}</strong><div class="meta">$${sku.price.toFixed(2)}</div></div>
          </a>`;
        })
        .join('')}</div>
    </section>`;

  const trustBadgesHtml = `<section class="trust-badges" data-motion="motion-item">${doc.trustBadges.items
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

  const renderSystemBlockFallbackHtml = (pluginId: string | undefined, props: Record<string, unknown>): string | null => {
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
    .filter((id) => doc.nodes[id]?.visible)
    .map((sectionId) => {
      if (sectionId === 'page-hero') return heroHtml;
      if (sectionId === 'page-trust-badges') return trustBadgesHtml;
      if (sectionId === 'page-featured-collection') return featuredHtml;
      if (sectionId === 'page-catalog') return catalogHtml;
      const node = doc.nodes[sectionId];
      if (node?.kind === 'freeform-section') {
        const ffSection = doc.freeformSections?.[sectionId];
        if (ffSection) {
          return renderFreeformSectionStaticHtml(ffSection, catalog, applyTypograf);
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
    .grid { display: grid; grid-template-columns: repeat(${typeof doc.grid.columns === 'number' ? doc.grid.columns : 4}, minmax(0, 1fr)); gap: ${doc.grid.rowGap}px ${doc.grid.colGap}px; }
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
    <nav>${doc.header.navLinks.map((l) => `<a href="#${escapeHtml(l.toLowerCase())}">${escapeHtml(l)}</a>`).join('')}</nav>
    <a class="vault-link" href="/purchases">Purchases Vault</a>
  </header>
  <main>
    ${orderedSectionsHtml}
  </main>
  ${footerHtml}
</body>
</html>`;
}

export function exportCatalogToCsv(catalog: ProductSku[]): string {
  const header = 'sku,title,category,price,compareAtPrice,stock,badge';
  const escapeCell = (val: string | number | undefined): string => {
    if (val === undefined || val === null) return '';
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const rows = catalog.map((item) =>
    [
      escapeCell(item.sku),
      escapeCell(item.title),
      escapeCell(item.category),
      item.price.toFixed(2),
      item.compareAtPrice !== undefined ? item.compareAtPrice.toFixed(2) : '',
      String(item.stock),
      escapeCell(item.badge ?? ''),
    ].join(','),
  );
  return [header, ...rows].join('\n');
}

export interface AutomationEvalContext {
  cartTotal: number;
  cartItemCount: number;
  appliedPromo?: string;
  catalog: ProductSku[];
}

export interface AutomationTriggeredLog {
  ruleId: string;
  ruleName: string;
  trigger: AutomationTrigger;
  action: AutomationActionType;
  detail: string;
}

export interface AutomationEvalResult {
  effectiveDoc: StoreDocument;
  triggeredRuleIds: string[];
  highlightedSectionIds: string[];
  triggeredLogs: AutomationTriggeredLog[];
}

export function evaluateAutomationRules(
  doc: StoreDocument,
  _context: AutomationEvalContext,
): AutomationEvalResult {
  return {
    effectiveDoc: doc,
    triggeredRuleIds: [],
    highlightedSectionIds: [],
    triggeredLogs: [],
  };
}

export function buildOrderWebhookPayload(
  doc: StoreDocument,
  items: CartItem[],
  catalog: ProductSku[],
  finalTotal: number,
  orderId: string,
  customer: { fullName: string; email: string; phone?: string; address?: string },
): Record<string, unknown> {
  return {
    provider: 'nowpayments',
    orderId,
    store: doc.header.brandName,
    amount: finalTotal,
    customerEmail: customer.email,
    items: items.map((i) => {
      const sku = getSkuById(i.skuId, catalog);
      return { sku: sku?.sku || i.skuId, title: sku?.title || i.skuId, quantity: i.quantity };
    }),
  };
}

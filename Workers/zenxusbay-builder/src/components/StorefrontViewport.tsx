import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  CreditCard,
  ExternalLink,
  EyeOff,
  FileText,
  Flame,
  GripVertical,
  Heart,
  Home,
  Minus,
  Plus,
  Redo2,
  Ruler,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  Undo2,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  Breakpoint,
  CampaignSnapshot,
  CanvasMode,
  CartItem,
  CopiedCardStyle,
  EditorComplexity,
  InteractionState,
  Locale,
  PageTemplateId,
  ProductSku,
  SplitViewMode,
  StoreDocument,
  StorePlugin,
  TokenHighlightType,
} from '../engine/types';
import {
  calculateCartSummary,
  classifyConversionTier,
  computeEstimatedStorefrontAtc,
  getCrossSellSuggestions,
  getPageOrderForPage,
  getSkuById,
  resolveCardDisplayFields,
  resolveCardEffectiveStyles,
  resolveCardRenderState,
  resolveGridCards,
  resolveGridForBreakpoint,
  resolveHeroForBreakpoint,
} from '../engine/storeEngine';
import { getEffectiveNodePluginProps } from '../engine/pluginEngine';
import { applyTypograf } from '../utils/typograf';
import { tr } from '../i18n/translations';
import { FreeformSectionEditor } from './FreeformSectionEditor';
import { PluginSandboxRenderer, StoreSdkProvider, StoreSdkValue } from './PluginSandboxRenderer';
import { HeroVisualArtwork, ProductIllustration } from './ProductIllustration';

interface StorefrontViewportProps {
  doc: StoreDocument;
  catalog: ProductSku[];
  selectedId: string;
  selectedFreeformElementId: string | null;
  breakpoint: Breakpoint;
  splitView: boolean;
  splitMode: SplitViewMode;
  snapshots: CampaignSnapshot[];
  abSnapshotAId: string;
  abSnapshotBId: string;
  activePage: PageTemplateId;
  pdpSkuId: string;
  complexity: EditorComplexity;
  locale: Locale;
  hoveredTokenType: TokenHighlightType;
  canvasMode: CanvasMode;
  activeInspectorState: InteractionState;
  zoom: number;
  showGuides: boolean;
  canUndo: boolean;
  canRedo: boolean;
  cart: CartItem[];
  wishlist: string[];
  cartOpen: boolean;
  pluginRegistry: Record<string, StorePlugin>;
  highlightedSectionIds: string[];
  appliedPromo: string;
  copiedCardStyle: CopiedCardStyle | null;
  onCopyCardStyle: (cardId: string) => void;
  onPasteCardStyle: (cardId: string) => void;
  onApplyPromo: (code: string) => void;
  onSelect: (nodeId: string) => void;
  onSelectFreeformElement?: (elId: string | null) => void;
  onPageChange: (page: PageTemplateId) => void;
  onSelectPdpSku: (skuId: string) => void;
  onAbSnapshotAChange: (id: string) => void;
  onAbSnapshotBChange: (id: string) => void;
  onUpdateDoc: (updater: (prev: StoreDocument) => StoreDocument) => void;
  onDuplicateCard: (cardId: string) => void;
  onHideNode: (nodeId: string) => void;
  onMoveCard: (cardId: string, dir: 'prev' | 'next' | 'top') => void;
  onReorderCards: (sourceCardId: string, targetCardId: string) => void;
  onReorderSection: (sourceSectionId: string, targetSectionId: string) => void;
  onMoveSection: (sectionId: string, dir: 'up' | 'down') => void;
  onDropBlockAtSectionIndex: (blockId: string, insertIndex: number) => void;
  onDropPluginAtSectionIndex: (pluginId: string, insertIndex: number) => void;
  onDropPluginAtCard: (pluginId: string, targetCardId: string) => void;
  onOpenPluginIde: (pluginId: string, targetNodeId?: string) => void;
  onForkPlugin: (pluginOrId: StorePlugin | string, targetNodeId?: string) => void;
  onDropSkuAtCard: (skuId: string, targetCardId?: string) => void;
  onSwapCardSku: (cardId: string, nextSkuId: string) => void;
  onQuickOptimizeCard: (cardId: string, action: 'pin-top' | 'quick-buy' | 'enable-badge') => void;
  onDeleteCard: (cardId: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onZoomChange: (zoom: number) => void;
  onToggleGuides: () => void;
  onAddToCart: (sku: ProductSku, size?: string, variantId?: string) => void;
  onToggleWishlist: (skuId: string) => void;
  onUpdateCartQty: (skuId: string, size: string, delta: number, variantId?: string) => void;
  onRemoveCartItem: (skuId: string, size: string, variantId?: string) => void;
  onSetCartOpen: (open: boolean) => void;
  onClearCart: () => void;
}

const SHADOW_CSS: Record<'none' | 'sm' | 'md' | 'lg', string> = {
  none: 'none',
  sm: '0 2px 6px rgba(15, 23, 42, 0.06)',
  md: '0 8px 20px rgba(15, 23, 42, 0.10)',
  lg: '0 16px 34px rgba(15, 23, 42, 0.16)',
};

export const StorefrontViewport: React.FC<StorefrontViewportProps> = ({
  doc,
  catalog,
  selectedId,
  selectedFreeformElementId,
  breakpoint,
  splitView,
  splitMode,
  snapshots,
  abSnapshotAId,
  abSnapshotBId,
  activePage,
  pdpSkuId,
  complexity,
  locale,
  hoveredTokenType,
  canvasMode,
  activeInspectorState,
  zoom,
  showGuides,
  canUndo,
  canRedo,
  cart,
  wishlist,
  cartOpen,
  pluginRegistry,
  highlightedSectionIds,
  appliedPromo,
  copiedCardStyle,
  onCopyCardStyle,
  onPasteCardStyle,
  onApplyPromo,
  onSelect,
  onSelectFreeformElement,
  onPageChange,
  onSelectPdpSku,
  onAbSnapshotAChange,
  onAbSnapshotBChange,
  onUpdateDoc,
  onDuplicateCard,
  onHideNode,
  onReorderCards,
  onReorderSection,
  onMoveSection,
  onDropBlockAtSectionIndex,
  onDropPluginAtSectionIndex,
  onDropPluginAtCard,
  onOpenPluginIde,
  onDropSkuAtCard,
  onQuickOptimizeCard,
  onDeleteCard,
  onUndo,
  onRedo,
  onZoomChange,
  onToggleGuides,
  onAddToCart,
  onToggleWishlist,
  onUpdateCartQty,
  onRemoveCartItem,
  onSetCartOpen,
  onClearCart,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc'>('featured');
  const [editingInlineId, setEditingInlineId] = useState<string | null>(null);
  const [inlineDraft, setInlineDraft] = useState('');
  const [draggedSectionId, setDraggedSectionId] = useState<string | null>(null);
  const [dragOverSectionSlot, setDragOverSectionSlot] = useState<number | null>(null);
  const [draggedCardId, setDraggedCardId] = useState<string | null>(null);
  const [dragOverCardId, setDragOverCardId] = useState<string | null>(null);
  const [promoCodeInput, setPromoCodeInput] = useState(appliedPromo);
  const [checkoutDone, setCheckoutDone] = useState(false);

  const isPreview = canvasMode === 'preview';
  const isHeatmap = canvasMode === 'heatmap';

  const categories = useMemo(() => {
    const uniq = Array.from(new Set(catalog.map((item) => item.category).filter(Boolean)));
    return ['all', ...uniq];
  }, [catalog]);

  const activeSpacingBadge = showGuides
    ? `Grid ${doc.grid.paddingX}×${doc.grid.paddingY}px · Gap ${doc.grid.rowGap}/${doc.grid.colGap}px`
    : null;

  const startInlineEdit = (fieldKey: string, initialValue: string, e: React.MouseEvent) => {
    if (isPreview) return;
    e.stopPropagation();
    setEditingInlineId(fieldKey);
    setInlineDraft(initialValue);
  };

  const commitInlineEdit = (fieldKey: string, value: string) => {
    const clean = value.trim();
    setEditingInlineId(null);
    if (!clean) return;
    onUpdateDoc((prev) => {
      if (fieldKey === 'header.brandName') {
        return { ...prev, header: { ...prev.header, brandName: clean } };
      }
      if (fieldKey === 'hero.headline') {
        return { ...prev, hero: { ...prev.hero, headline: clean } };
      }
      if (fieldKey === 'hero.subtitle') {
        return { ...prev, hero: { ...prev.hero, subtitle: clean } };
      }
      if (fieldKey === 'hero.ctaLabel') {
        return { ...prev, hero: { ...prev.hero, ctaLabel: clean } };
      }
      if (fieldKey === 'footer.copyright') {
        return { ...prev, footer: { ...prev.footer, copyright: clean } };
      }
      return prev;
    });
  };

  const handleSelectableClick = (nodeId: string, e: React.MouseEvent, _frameDoc: StoreDocument) => {
    if (isPreview) return;
    e.stopPropagation();
    onSelect(nodeId);
  };

  const applyPromoCode = (rawCode: string) => {
    onApplyPromo(rawCode.trim().toUpperCase());
  };

  const renderStorefrontFrame = (
    targetDoc: StoreDocument,
    targetBreakpoint: Breakpoint,
    isSecondaryFrame: boolean,
    allowInlineAndHandles: boolean,
  ) => {
    const surfaceBg = targetDoc.themeTokens.surface || '#FFFFFF';
    const canvasBg = targetDoc.themeTokens.canvasBg || '#FFFFFF';
    const borderCol = targetDoc.themeTokens.border || '#E4E4E7';
    const textPrimary = targetDoc.themeTokens.textPrimary || '#09090B';
    const textMuted = targetDoc.themeTokens.textMuted || '#71717A';
    const motionCls =
      targetDoc.themeTokens.motionPreset === 'editorial'
        ? 'motion-reveal-editorial'
        : targetDoc.themeTokens.motionPreset === 'subtle'
          ? 'motion-reveal-subtle'
          : '';

    const promoNode = targetDoc.nodes['global-promo-ticker'];
    const headerNode = targetDoc.nodes['global-header'];
    const footerNode = targetDoc.nodes['global-footer'];
    const heroNode = targetDoc.nodes['page-hero'];
    const trustNode = targetDoc.nodes['page-trust-badges'];
    const featuredNode = targetDoc.nodes['page-featured-collection'];
    const catalogNode = targetDoc.nodes['page-catalog'];
    const filtersNode = targetDoc.nodes['page-filters'];
    const gridNode = targetDoc.nodes['page-grid'];

    const activePageOrder = getPageOrderForPage(targetDoc, activePage);
    const resolvedHero = resolveHeroForBreakpoint(targetDoc.hero, targetBreakpoint);
    const resolvedGrid = resolveGridForBreakpoint(targetDoc.grid, targetBreakpoint);
    const cartSummary = calculateCartSummary(
      cart,
      targetDoc.cartDrawer.freeShippingThreshold,
      catalog,
      appliedPromo,
    );
    const crossSells = getCrossSellSuggestions(cart, catalog);
    const showCartDrawerOverlay =
      !isSecondaryFrame && ((isPreview && cartOpen) || (!isPreview && selectedId === 'global-cart-drawer' && cartOpen));

    const sdkValue: StoreSdkValue = {
      catalog,
      cart,
      themeTokens: targetDoc.themeTokens,
      getSkuById: (id?: string) => (id ? catalog.find((s) => s.id === id) : catalog[0]),
      addToCart: onAddToCart,
      navigate: (page, skuId) => {
        if (skuId) onSelectPdpSku(skuId);
        onPageChange(page);
      },
    };

    const frameWidthStyle: React.CSSProperties =
      splitView
        ? { width: '100%' }
        : targetBreakpoint === 'desktop'
          ? { width: '100%', maxWidth: '1120px' }
          : targetBreakpoint === 'tablet'
            ? { width: '768px', maxWidth: '100%' }
            : { width: '390px', maxWidth: '100%' };

    const gridColsCount =
      resolvedGrid.columns === 'auto-fit'
        ? targetBreakpoint === 'mobile'
          ? 1
          : targetBreakpoint === 'tablet'
            ? 2
            : 4
        : Math.max(1, resolvedGrid.columns);

    const pdpSku = getSkuById(pdpSkuId, catalog);
    const pdpArtSrc = pdpSku.customImageUrl;

    const renderSectionToolbar = (sectionId: string, orderIdx: number) => {
      if (isPreview || !allowInlineAndHandles || selectedId !== sectionId) return null;
      const node = targetDoc.nodes[sectionId];
      const pluginId = node?.pluginId;
      return (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute -top-3 right-3 z-30 flex items-center gap-1 rounded-md bg-[#161920] border border-white/15 px-1.5 py-0.5 shadow-lg text-[10px] text-zinc-200"
        >
          <span className="px-1 font-mono text-zinc-400">{node?.name || sectionId}</span>
          <button
            type="button"
            disabled={orderIdx === 0}
            title={tr(locale, 'moveSectionUp')}
            onClick={() => onMoveSection(sectionId, 'up')}
            className="p-0.5 rounded hover:bg-white/10 disabled:opacity-30"
          >
            <ArrowUp className="w-3 h-3" />
          </button>
          <button
            type="button"
            disabled={orderIdx >= activePageOrder.length - 1}
            title={tr(locale, 'moveSectionDown')}
            onClick={() => onMoveSection(sectionId, 'down')}
            className="p-0.5 rounded hover:bg-white/10 disabled:opacity-30"
          >
            <ArrowDown className="w-3 h-3" />
          </button>
          {pluginId && (
            <button
              type="button"
              title="Open Plugin IDE"
              onClick={() => onOpenPluginIde(pluginId, sectionId)}
              className="px-1.5 py-0.5 rounded bg-blue-600/30 text-blue-200 hover:bg-blue-600/50"
            >
              JSX
            </button>
          )}
          <button
            type="button"
            title="Hide section"
            onClick={() => onHideNode(sectionId)}
            className="p-0.5 rounded text-zinc-400 hover:text-rose-300 hover:bg-white/10"
          >
            <EyeOff className="w-3 h-3" />
          </button>
        </div>
      );
    };

    const renderSectionDropZone = (insertIdx: number) => {
      if (isPreview || !allowInlineAndHandles) return null;
      const isOver = dragOverSectionSlot === insertIdx;
      return (
        <div
          onDragOver={(e) => {
            if (
              e.dataTransfer.types.includes('application/x-store-block') ||
              e.dataTransfer.types.includes('application/x-store-plugin') ||
              e.dataTransfer.types.includes('application/x-store-section')
            ) {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'copy';
              if (dragOverSectionSlot !== insertIdx) setDragOverSectionSlot(insertIdx);
            }
          }}
          onDragLeave={() => {
            if (dragOverSectionSlot === insertIdx) setDragOverSectionSlot(null);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setDragOverSectionSlot(null);
            const blockId = e.dataTransfer.getData('application/x-store-block');
            const pluginId = e.dataTransfer.getData('application/x-store-plugin');
            const sectionId =
              e.dataTransfer.getData('application/x-store-section') || draggedSectionId;

            if (blockId) {
              onDropBlockAtSectionIndex(blockId, insertIdx);
            } else if (pluginId) {
              onDropPluginAtSectionIndex(pluginId, insertIdx);
            } else if (sectionId) {
              const targetSecId = activePageOrder[insertIdx] || activePageOrder[activePageOrder.length - 1];
              if (targetSecId && targetSecId !== sectionId) {
                onReorderSection(sectionId, targetSecId);
              }
            }
            setDraggedSectionId(null);
          }}
          className={`mx-5 transition-all rounded ${
            isOver
              ? 'h-8 my-1.5 border-2 border-dashed border-blue-500 bg-blue-500/10 flex items-center justify-center text-[10px] font-medium text-blue-500'
              : 'h-1.5 my-0.5'
          }`}
        >
          {isOver ? tr(locale, 'dropSectionHere') : null}
        </div>
      );
    };

    const resolvedBaseCards = resolveGridCards(targetDoc, catalog);
    const filteredGridCards = resolvedBaseCards
      .filter(({ sku, card }) => {
        const display = resolveCardDisplayFields(card, sku);
        if (activeCategory !== 'all' && display.category !== activeCategory) return false;
        if (searchTerm.trim()) {
          const q = searchTerm.trim().toLowerCase();
          if (
            !display.title.toLowerCase().includes(q) &&
            !display.category.toLowerCase().includes(q) &&
            !sku.sku.toLowerCase().includes(q)
          ) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'price-asc') return a.sku.price - b.sku.price;
        if (sortBy === 'price-desc') return b.sku.price - a.sku.price;
        return 0;
      });

    return (
      <StoreSdkProvider value={sdkValue}>
      <div
        style={{
          ...frameWidthStyle,
          backgroundColor: canvasBg,
          color: textPrimary,
          fontFamily: `${targetDoc.themeTokens.fontBody}, system-ui, sans-serif`,
          transform: !splitView && zoom !== 1 ? `scale(${zoom})` : undefined,
          transformOrigin: 'top center',
        }}
        className="relative mx-auto rounded-xl border border-white/15 shadow-2xl overflow-hidden transition-all"
      >
        {/* 1. GLOBAL PROMO TICKER */}
        {promoNode?.visible && (
          <div
            data-testid="canvas-section-global-promo-ticker"
            onClick={(e) => handleSelectableClick('global-promo-ticker', e, targetDoc)}
            style={{
              backgroundColor: String(promoNode.pluginProps?.bgColor || targetDoc.promoTicker.bgColor),
              color: String(promoNode.pluginProps?.textColor || targetDoc.promoTicker.textColor),
            }}
            className={`px-4 py-2 text-center text-[11px] font-semibold tracking-wider uppercase ${
              !isPreview && selectedId === 'global-promo-ticker'
                ? 'ring-2 ring-inset ring-violet-500'
                : !isPreview
                  ? 'hover:ring-1 hover:ring-inset hover:ring-violet-400/50 cursor-pointer'
                  : ''
            }`}
          >
            {applyTypograf(String(promoNode.pluginProps?.text || targetDoc.promoTicker.text))}
          </div>
        )}

        {/* 2. GLOBAL HEADER */}
        {headerNode?.visible && (
          <header
            data-testid="canvas-section-global-header"
            onClick={(e) => handleSelectableClick('global-header', e, targetDoc)}
            style={{ backgroundColor: canvasBg, borderColor: borderCol }}
            className={`px-5 py-3.5 border-b flex items-center justify-between gap-3 ${
              targetDoc.header.sticky ? 'sticky top-0 z-20' : ''
            } ${
              !isPreview && selectedId === 'global-header'
                ? 'ring-2 ring-inset ring-violet-500'
                : !isPreview
                  ? 'hover:ring-1 hover:ring-inset hover:ring-violet-400/50 cursor-pointer'
                  : ''
            }`}
          >
            <div className="flex items-center gap-4 min-w-0">
              {editingInlineId === 'header.brandName' && allowInlineAndHandles ? (
                <input
                  type="text"
                  autoFocus
                  value={inlineDraft}
                  onChange={(e) => setInlineDraft(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  onBlur={() => commitInlineEdit('header.brandName', inlineDraft)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitInlineEdit('header.brandName', inlineDraft);
                    if (e.key === 'Escape') setEditingInlineId(null);
                  }}
                  className="bg-white text-zinc-950 border border-blue-500 rounded px-2 py-0.5 text-sm font-bold w-40 focus:outline-none"
                />
              ) : (
                <span
                  data-testid="header-brand-name"
                  onDoubleClick={(e) =>
                    allowInlineAndHandles && startInlineEdit('header.brandName', targetDoc.header.brandName, e)
                  }
                  title={!isPreview ? tr(locale, 'inlineEditHint') : undefined}
                  style={{ color: textPrimary }}
                  className="font-display font-bold text-sm tracking-tight truncate"
                >
                  {targetDoc.header.brandName}
                </span>
              )}

              <nav className="hidden sm:flex items-center gap-4 text-xs" style={{ color: textMuted }}>
                {targetDoc.header.navLinks.map((linkLabel, idx) => (
                  <button
                    key={`${linkLabel}-${idx}`}
                    type="button"
                    onClick={(e) => {
                      if (!isPreview) return;
                      e.stopPropagation();
                      const lower = linkLabel.toLowerCase();
                      if (lower === 'home') onPageChange('home');
                    }}
                    className="hover:opacity-80 transition-opacity"
                  >
                    {linkLabel}
                  </button>
                ))}
              </nav>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {targetDoc.header.showSearch && (
                <button
                  type="button"
                  aria-label="Search catalog"
                  onClick={(e) => {
                    if (!isPreview) return;
                    e.stopPropagation();
                    onPageChange('home');
                  }}
                  style={{ color: textMuted, borderColor: borderCol }}
                  className="p-1.5 rounded-md border hover:opacity-80"
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
              )}
              {targetDoc.header.showWishlist && (
                <button
                  type="button"
                  aria-label="Wishlist"
                  onClick={(e) => {
                    if (!isPreview) return;
                    e.stopPropagation();
                  }}
                  style={{ color: textMuted, borderColor: borderCol }}
                  className="px-2 py-1 rounded-md border text-[11px] flex items-center gap-1 hover:opacity-80"
                >
                  <Heart className="w-3 h-3" />
                  <span className="tabular-nums">{wishlist.length}</span>
                </button>
              )}
              <button
                type="button"
                aria-label="Open bag"
                onClick={(e) => {
                  e.stopPropagation();
                  if (isPreview) {
                    onSetCartOpen(!cartOpen);
                  } else {
                    onSelect('global-cart-drawer');
                  }
                }}
                style={{
                  backgroundColor: targetDoc.themeTokens.primaryAction,
                  color: targetDoc.themeTokens.primaryActionText || '#FFFFFF',
                }}
                className="px-2.5 py-1.5 rounded-md text-[11px] font-semibold flex items-center gap-1.5"
              >
                <ShoppingBag className="w-3 h-3" />
                <span>{cartSummary.itemCount > 0 ? `${cartSummary.itemCount}` : targetDoc.cartDrawer.title}</span>
              </button>
            </div>
          </header>
        )}

        {/* 3A. PRODUCT DETAIL PAGE (PDP) */}
        {activePage === 'pdp' && (
          <div
            data-testid="canvas-page-pdp"
            onClick={(e) => handleSelectableClick('pdp-template', e, targetDoc)}
            className={`p-6 space-y-6 ${
              !isPreview && selectedId === 'pdp-template'
                ? 'ring-2 ring-inset ring-blue-500'
                : ''
            }`}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onPageChange('home');
              }}
              style={{ color: textMuted }}
              className="inline-flex items-center gap-1.5 text-xs hover:opacity-80"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{tr(locale, 'backToCatalog')}</span>
            </button>

            <div className={`grid gap-6 ${targetBreakpoint === 'mobile' ? 'grid-cols-1' : 'grid-cols-2'}`}>
              <div
                style={{ backgroundColor: surfaceBg, borderColor: borderCol }}
                className="rounded-xl border p-6 flex items-center justify-center aspect-[4/3] overflow-hidden"
              >
                {pdpArtSrc ? (
                  <img src={pdpArtSrc} alt={pdpSku.title} className="max-h-full max-w-full object-contain" />
                ) : (
                  <ProductIllustration artworkId={pdpSku.artworkId} />
                )}
              </div>

              <div className="space-y-4">
                <div>
                  <div className="text-[11px] font-mono uppercase tracking-wider" style={{ color: textMuted }}>
                    {pdpSku.category} · {pdpSku.sku}
                  </div>
                  <h1 className="font-display font-bold text-2xl mt-1">{pdpSku.title}</h1>
                  <div className="mt-2 flex items-baseline gap-2.5">
                    <span className="text-xl font-bold font-mono tabular-nums">${pdpSku.price.toFixed(2)}</span>
                    {pdpSku.compareAtPrice && (
                      <span className="text-sm line-through font-mono" style={{ color: textMuted }}>
                        ${pdpSku.compareAtPrice.toFixed(2)}
                      </span>
                    )}
                  </div>
                </div>

                {targetDoc.pdp.showStockStatus && (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/10 text-emerald-600 text-xs font-medium">
                    <Zap className="w-3.5 h-3.5" />
                    <span>{locale === 'ru' ? 'Мгновенная цифровая выдача в сейф' : 'Instant Vault Delivery'}</span>
                  </div>
                )}

                {targetDoc.pdp.showSizeGuide && (
                  <div
                    style={{ borderColor: borderCol, backgroundColor: surfaceBg }}
                    className="rounded-lg border p-3 text-xs space-y-1"
                  >
                    <div className="font-semibold">{tr(locale, 'sizeGuide')}</div>
                    <p style={{ color: textMuted }}>
                      {locale === 'ru'
                        ? 'Коммерческая лицензия + SHA-256 проверка файлов сразу после крипто-оплаты.'
                        : 'Commercial digital license with instant vault download and checksum verification.'}
                    </p>
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAddToCart(pdpSku, pdpSku.sizes[0]);
                      if (isPreview) onSetCartOpen(true);
                    }}
                    style={{
                      backgroundColor: targetDoc.themeTokens.primaryAction,
                      color: targetDoc.themeTokens.primaryActionText || '#FFFFFF',
                    }}
                    className="flex-1 min-w-[180px] py-2.5 px-4 rounded-lg text-xs font-semibold flex items-center justify-center gap-2"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>{targetDoc.pdp.ctaLabel}</span>
                  </button>
                  {!pdpSku.isPlaceholder && (
                    <a
                      href={`/product/${encodeURIComponent(pdpSku.id)}?buy=1`}
                      onClick={(e) => e.stopPropagation()}
                      style={{ borderColor: borderCol, color: textPrimary }}
                      className="py-2.5 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <span>{locale === 'ru' ? 'Крипто-оплата' : 'Crypto Checkout'}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 3B. CHECKOUT PAGE */}
        {activePage === 'checkout' && (
          <div
            data-testid="canvas-page-checkout"
            onClick={(e) => handleSelectableClick('checkout-template', e, targetDoc)}
            className={`p-6 max-w-2xl mx-auto space-y-5 ${
              !isPreview && selectedId === 'checkout-template'
                ? 'ring-2 ring-inset ring-blue-500'
                : ''
            }`}
          >
            <div className="flex items-center justify-between">
              <h1 className="font-display font-bold text-xl">{targetDoc.checkout.title}</h1>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onPageChange('home');
                }}
                style={{ color: textMuted }}
                className="text-xs hover:opacity-80"
              >
                {tr(locale, 'backToCatalog')}
              </button>
            </div>

            <div
              style={{ backgroundColor: surfaceBg, borderColor: borderCol }}
              className="rounded-xl border p-5 space-y-4"
            >
              <div className="flex items-center justify-between text-xs pb-3 border-b" style={{ borderColor: borderCol }}>
                <span style={{ color: textMuted }}>{tr(locale, 'paymentGatewayLabel')}</span>
                <span className="font-semibold text-emerald-600">{locale === 'ru' ? 'Настраивается в кабинете' : 'Configured in Vendor Studio'}</span>
              </div>

              {cart.length === 0 ? (
                <p className="text-xs" style={{ color: textMuted }}>
                  {locale === 'ru'
                    ? 'В рабочей витрине кнопка «Купить» ведёт напрямую на страницу крипто-оплаты товара (/product/<id>?buy=1).'
                    : 'On the live published storefront, each product button links directly to ZenxusBay crypto checkout (/product/<id>?buy=1).'}
                </p>
              ) : (
                <div className="space-y-2 text-xs">
                  {cart.map((item) => {
                    const sku = getSkuById(item.skuId, catalog);
                    return (
                      <div key={`${item.skuId}-${item.size}`} className="flex items-center justify-between">
                        <span>{sku.title} × {item.quantity}</span>
                        <span className="font-mono font-semibold">${(sku.price * item.quantity).toFixed(2)}</span>
                      </div>
                    );
                  })}
                  <div className="pt-2 border-t flex items-center justify-between font-bold" style={{ borderColor: borderCol }}>
                    <span>{locale === 'ru' ? 'Итого' : 'Total'}</span>
                    <span className="font-mono">${cartSummary.finalTotal.toFixed(2)}</span>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (isPreview) {
                    setCheckoutDone(true);
                    onClearCart();
                    onSetCartOpen(true);
                  }
                }}
                style={{
                  backgroundColor: targetDoc.themeTokens.primaryAction,
                  color: targetDoc.themeTokens.primaryActionText || '#FFFFFF',
                }}
                className="w-full py-2.5 rounded-lg text-xs font-semibold"
              >
                {targetDoc.checkout.ctaLabel}
              </button>
            </div>
          </div>
        )}

        {/* 3C. HOME & CUSTOM PAGES */}
        {activePage !== 'pdp' && activePage !== 'checkout' && (
          <div className="min-h-[480px] pb-6">
            {(() => {
              const renderPageSection = (sectionId: string, orderIdx: number) => {
                if (sectionId === 'page-hero' && heroNode?.visible) {
                  return (
                    <section
                      key={sectionId}
                      id={sectionId}
                      data-testid="canvas-section-page-hero"
                      draggable={!isPreview && allowInlineAndHandles && !heroNode.locked}
                      onDragStart={(e) => {
                        if (isPreview || !allowInlineAndHandles) return;
                        setDraggedSectionId(sectionId);
                        e.dataTransfer.setData('application/x-store-section', sectionId);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragEnd={() => {
                        setDraggedSectionId(null);
                        setDragOverSectionSlot(null);
                      }}
                      onClick={(e) => handleSelectableClick(sectionId, e, targetDoc)}
                      style={{
                        backgroundColor: targetDoc.hero.accentCardBg || surfaceBg,
                        borderColor: borderCol,
                        paddingTop: `${resolvedHero.paddingY}px`,
                        paddingBottom: `${resolvedHero.paddingY}px`,
                      }}
                      className={`relative mx-5 my-3 rounded-xl border px-6 ${motionCls} ${
                        isPreview && highlightedSectionIds.includes(sectionId)
                          ? 'ring-2 ring-amber-400'
                          : !isPreview && selectedId === sectionId
                            ? 'ring-2 ring-blue-500'
                            : !isPreview
                              ? 'hover:ring-1 hover:ring-blue-400/50 cursor-pointer'
                              : ''
                      }`}
                    >
                      {renderSectionToolbar(sectionId, orderIdx)}
                      <div
                        className={`flex flex-wrap items-center justify-between gap-6 ${
                          targetDoc.hero.alignment === 'center' ? 'text-center justify-center' : ''
                        }`}
                      >
                        <div className="flex-1 min-w-[240px] space-y-2.5">
                          {editingInlineId === 'hero.headline' && allowInlineAndHandles ? (
                            <input
                              type="text"
                              autoFocus
                              value={inlineDraft}
                              onChange={(e) => setInlineDraft(e.target.value)}
                              onClick={(e) => e.stopPropagation()}
                              onBlur={() => commitInlineEdit('hero.headline', inlineDraft)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitInlineEdit('hero.headline', inlineDraft);
                                if (e.key === 'Escape') setEditingInlineId(null);
                              }}
                              className="w-full bg-white text-zinc-950 border border-blue-500 rounded px-2 py-1 text-xl font-bold focus:outline-none"
                            />
                          ) : (
                            <h1
                              data-testid="hero-headline"
                              onDoubleClick={(e) =>
                                allowInlineAndHandles && startInlineEdit('hero.headline', targetDoc.hero.headline, e)
                              }
                              title={!isPreview ? tr(locale, 'inlineEditHint') : undefined}
                              style={{
                                fontSize: `${resolvedHero.headlineSize}px`,
                                fontFamily: `${targetDoc.themeTokens.fontHeading}, sans-serif`,
                                color: textPrimary,
                              }}
                              className="font-bold leading-tight tracking-tight"
                            >
                              {applyTypograf(targetDoc.hero.headline)}
                            </h1>
                          )}

                          {editingInlineId === 'hero.subtitle' && allowInlineAndHandles ? (
                            <textarea
                              autoFocus
                              rows={2}
                              value={inlineDraft}
                              onChange={(e) => setInlineDraft(e.target.value)}
                              onClick={(e) => e.stopPropagation()}
                              onBlur={() => commitInlineEdit('hero.subtitle', inlineDraft)}
                              className="w-full bg-white text-zinc-950 border border-blue-500 rounded px-2 py-1 text-xs focus:outline-none"
                            />
                          ) : (
                            <p
                              data-testid="hero-subtitle"
                              onDoubleClick={(e) =>
                                allowInlineAndHandles && startInlineEdit('hero.subtitle', targetDoc.hero.subtitle, e)
                              }
                              title={!isPreview ? tr(locale, 'inlineEditHint') : undefined}
                              style={{ color: textMuted }}
                              className="text-xs leading-relaxed max-w-xl"
                            >
                              {applyTypograf(targetDoc.hero.subtitle)}
                            </p>
                          )}

                          <div className={`pt-1 ${targetDoc.hero.alignment === 'center' ? 'flex justify-center' : ''}`}>
                            <button
                              type="button"
                              onClick={(e) => {
                                if (!isPreview) return;
                                e.stopPropagation();
                                document.getElementById('page-catalog')?.scrollIntoView({ behavior: 'smooth' });
                              }}
                              onDoubleClick={(e) =>
                                allowInlineAndHandles && startInlineEdit('hero.ctaLabel', targetDoc.hero.ctaLabel, e)
                              }
                              style={{
                                backgroundColor: targetDoc.hero.ctaBg || targetDoc.themeTokens.primaryAction,
                                color: targetDoc.themeTokens.primaryActionText || '#FFFFFF',
                                borderRadius: `${Math.max(4, Math.round(targetDoc.themeTokens.radiusScale * 0.6))}px`,
                              }}
                              className="px-4 py-2 text-xs font-semibold shadow-sm"
                            >
                              {applyTypograf(targetDoc.hero.ctaLabel)}
                            </button>
                          </div>
                        </div>

                        {targetBreakpoint !== 'mobile' && (
                          <div className="w-56 shrink-0">
                            {targetDoc.hero.heroImageUrl ? (
                              <img
                                src={targetDoc.hero.heroImageUrl}
                                alt={targetDoc.hero.headline}
                                style={{ borderColor: borderCol }}
                                className="w-full h-40 object-cover rounded-lg border shadow-md"
                              />
                            ) : (
                              <HeroVisualArtwork />
                            )}
                          </div>
                        )}
                      </div>
                    </section>
                  );
                }

                if (sectionId === 'page-trust-badges' && trustNode?.visible) {
                  const trustPlugin = trustNode.pluginId ? pluginRegistry[trustNode.pluginId] : undefined;
                  return (
                    <section
                      key={sectionId}
                      id={sectionId}
                      data-testid="canvas-section-page-trust-badges"
                      draggable={!isPreview && allowInlineAndHandles && !trustNode.locked}
                      onDragStart={(e) => {
                        if (isPreview || !allowInlineAndHandles) return;
                        setDraggedSectionId(sectionId);
                        e.dataTransfer.setData('application/x-store-section', sectionId);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragEnd={() => {
                        setDraggedSectionId(null);
                        setDragOverSectionSlot(null);
                      }}
                      onClick={(e) => handleSelectableClick(sectionId, e, targetDoc)}
                      className={`relative mx-5 my-2 rounded-xl ${motionCls} ${
                        !isPreview && selectedId === sectionId
                          ? 'ring-2 ring-blue-500'
                          : !isPreview
                            ? 'hover:ring-1 hover:ring-blue-400/50 cursor-pointer'
                            : ''
                      }`}
                    >
                      {renderSectionToolbar(sectionId, orderIdx)}
                      {trustPlugin && trustNode.pluginProps ? (
                        <PluginSandboxRenderer
                          plugin={trustPlugin}
                          props={getEffectiveNodePluginProps(targetDoc, sectionId, trustPlugin)}
                          onOpenIde={() => onOpenPluginIde(trustPlugin.id, sectionId)}
                          onSelectNode={() => !isPreview && onSelect(sectionId)}
                        />
                      ) : (
                        <div
                          style={{ backgroundColor: surfaceBg, borderColor: borderCol }}
                          className="rounded-xl border p-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs"
                        >
                          {targetDoc.trustBadges.items.map((item) => (
                            <div key={item.id} className="flex items-start gap-2.5">
                              <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                              <div>
                                <div className="font-semibold">{item.title}</div>
                                <div className="text-[11px] mt-0.5" style={{ color: textMuted }}>
                                  {item.subtitle}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  );
                }

                if (sectionId === 'page-featured-collection' && featuredNode?.visible) {
                  const pinnedSkus = targetDoc.featuredCollection.pinnedSkuIds
                    .map((id) => catalog.find((s) => s.id === id))
                    .filter((s): s is ProductSku => Boolean(s));
                  return (
                    <section
                      key={sectionId}
                      id={sectionId}
                      data-testid="canvas-section-page-featured-collection"
                      draggable={!isPreview && allowInlineAndHandles && !featuredNode.locked}
                      onDragStart={(e) => {
                        if (isPreview || !allowInlineAndHandles) return;
                        setDraggedSectionId(sectionId);
                        e.dataTransfer.setData('application/x-store-section', sectionId);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragEnd={() => {
                        setDraggedSectionId(null);
                        setDragOverSectionSlot(null);
                      }}
                      onClick={(e) => handleSelectableClick(sectionId, e, targetDoc)}
                      style={{ backgroundColor: surfaceBg, borderColor: borderCol }}
                      className={`relative mx-5 my-2 rounded-xl border p-4 space-y-3 ${motionCls} ${
                        !isPreview && selectedId === sectionId
                          ? 'ring-2 ring-blue-500'
                          : !isPreview
                            ? 'hover:ring-1 hover:ring-blue-400/50 cursor-pointer'
                            : ''
                      }`}
                    >
                      {renderSectionToolbar(sectionId, orderIdx)}
                      <div>
                        <h2 className="font-display font-bold text-sm">{targetDoc.featuredCollection.title}</h2>
                        <p className="text-[11px]" style={{ color: textMuted }}>
                          {targetDoc.featuredCollection.subtitle}
                        </p>
                      </div>
                      <div className={`grid gap-3 ${targetBreakpoint === 'mobile' ? 'grid-cols-1' : 'grid-cols-3'}`}>
                        {pinnedSkus.map((sku) => (
                          <button
                            key={sku.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (isPreview) onSelectPdpSku(sku.id);
                              else onSelect(sectionId);
                            }}
                            style={{ backgroundColor: canvasBg, borderColor: borderCol }}
                            className="flex items-center gap-3 p-2.5 rounded-lg border text-left hover:opacity-90"
                          >
                            <div className="w-12 h-12 rounded bg-zinc-100 flex items-center justify-center p-1 shrink-0 overflow-hidden">
                              {sku.customImageUrl ? (
                                <img src={sku.customImageUrl} alt={sku.title} className="max-h-full max-w-full object-contain" />
                              ) : (
                                <ProductIllustration artworkId={sku.artworkId} />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-semibold truncate">{sku.title}</div>
                              <div className="text-[11px] font-mono" style={{ color: textMuted }}>
                                ${sku.price.toFixed(2)}
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    </section>
                  );
                }

                if (sectionId === 'page-catalog' && catalogNode?.visible) {
                  return (
                    <section
                      key={sectionId}
                      id={sectionId}
                      data-testid="canvas-section-page-catalog"
                      draggable={!isPreview && allowInlineAndHandles && !catalogNode.locked}
                      onDragStart={(e) => {
                        if (isPreview || !allowInlineAndHandles) return;
                        setDraggedSectionId(sectionId);
                        e.dataTransfer.setData('application/x-store-section', sectionId);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragEnd={() => {
                        setDraggedSectionId(null);
                        setDragOverSectionSlot(null);
                      }}
                      onClick={(e) => handleSelectableClick(sectionId, e, targetDoc)}
                      style={{
                        paddingLeft: `${resolvedGrid.paddingX}px`,
                        paddingRight: `${resolvedGrid.paddingX}px`,
                        paddingTop: `${resolvedGrid.paddingY}px`,
                        paddingBottom: `${resolvedGrid.paddingY}px`,
                      }}
                      className={`relative space-y-4 ${
                        !isPreview && selectedId === sectionId
                          ? 'ring-2 ring-inset ring-blue-500'
                          : ''
                      }`}
                    >
                      {renderSectionToolbar(sectionId, orderIdx)}

                      {filtersNode?.visible && (
                        <div
                          data-testid="canvas-section-page-filters"
                          onClick={(e) => handleSelectableClick('page-filters', e, targetDoc)}
                          className={`flex flex-wrap items-center justify-between gap-2.5 p-2 rounded-lg ${
                            !isPreview && selectedId === 'page-filters'
                              ? 'ring-2 ring-blue-500'
                              : !isPreview
                                ? 'hover:ring-1 hover:ring-blue-400/40 cursor-pointer'
                                : ''
                          }`}
                        >
                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            {categories.map((cat) => {
                              const active = activeCategory === cat;
                              return (
                                <button
                                  key={cat}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setActiveCategory(cat);
                                  }}
                                  style={
                                    active
                                      ? {
                                          backgroundColor: targetDoc.themeTokens.primaryAction,
                                          color: targetDoc.themeTokens.primaryActionText || '#FFFFFF',
                                        }
                                      : {
                                          borderColor: borderCol,
                                          color: textMuted,
                                        }
                                  }
                                  className={`px-2.5 py-1 rounded-md font-medium ${
                                    active ? '' : 'border hover:opacity-80'
                                  }`}
                                >
                                  {cat === 'all' ? tr(locale, 'allCategories') : cat}
                                </button>
                              );
                            })}
                          </div>

                          <div className="flex items-center gap-2">
                            {targetDoc.filters.showSearchInput && (
                              <input
                                type="search"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                onClick={(e) => e.stopPropagation()}
                                placeholder={locale === 'ru' ? 'Поиск по каталогу...' : 'Search catalog...'}
                                style={{ backgroundColor: surfaceBg, borderColor: borderCol, color: textPrimary }}
                                className="px-2.5 py-1 rounded-md border text-xs w-40 focus:outline-none"
                              />
                            )}
                            {targetDoc.filters.showSortSelect && (
                              <select
                                value={sortBy}
                                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                                onClick={(e) => e.stopPropagation()}
                                aria-label="Sort catalog"
                                style={{ backgroundColor: surfaceBg, borderColor: borderCol, color: textPrimary }}
                                className="px-2 py-1 rounded-md border text-xs focus:outline-none"
                              >
                                <option value="featured">{tr(locale, 'sortManual')}</option>
                                <option value="price-asc">{tr(locale, 'sortPriceAsc')}</option>
                                <option value="price-desc">{tr(locale, 'sortPriceDesc')}</option>
                              </select>
                            )}
                          </div>
                        </div>
                      )}

                      {gridNode?.visible && (
                        <div
                          data-testid="canvas-section-page-grid"
                          onClick={(e) => handleSelectableClick('page-grid', e, targetDoc)}
                          onDragOver={(e) => {
                            if (
                              !isPreview &&
                              allowInlineAndHandles &&
                              e.dataTransfer.types.includes('application/store-sku-id')
                            ) {
                              e.preventDefault();
                              e.dataTransfer.dropEffect = 'copy';
                            }
                          }}
                          onDrop={(e) => {
                            if (isPreview || !allowInlineAndHandles) return;
                            const skuId = e.dataTransfer.getData('application/store-sku-id');
                            if (skuId) {
                              e.preventDefault();
                              e.stopPropagation();
                              onDropSkuAtCard(skuId);
                            }
                          }}
                          style={{
                            display: 'grid',
                            gridTemplateColumns: `repeat(${gridColsCount}, minmax(0, 1fr))`,
                            rowGap: `${resolvedGrid.rowGap}px`,
                            columnGap: `${resolvedGrid.colGap}px`,
                          }}
                          className={`rounded-xl transition-all ${
                            !isPreview && selectedId === 'page-grid'
                              ? 'ring-2 ring-blue-500 p-1'
                              : ''
                          }`}
                        >
                          {filteredGridCards.map(({ cardId, card, sku }) => {
                            const display = resolveCardDisplayFields(card, sku);
                            const renderState = resolveCardRenderState(card, sku);
                            const { stateStyle, cardRadius, buttonRadius } = resolveCardEffectiveStyles(
                              targetDoc,
                              card,
                              !isPreview && selectedId === cardId ? activeInspectorState : 'normal',
                            );
                            const isCardSelected = !isPreview && selectedId === cardId;
                            const isTokenHighlighted =
                              !isPreview &&
                              card.useGlobalTokens &&
                              (hoveredTokenType === 'color' || hoveredTokenType === 'radius');
                            const heatmapTier = classifyConversionTier(sku.analytics.addToCartRate);

                            return (
                              <article
                                key={cardId}
                                data-testid={`canvas-card-${cardId}`}
                                draggable={!isPreview && allowInlineAndHandles && !card.id.startsWith('dyn-')}
                                onDragStart={(e) => {
                                  if (isPreview || !allowInlineAndHandles) return;
                                  e.stopPropagation();
                                  setDraggedCardId(cardId);
                                  e.dataTransfer.setData('application/x-store-card', cardId);
                                  e.dataTransfer.effectAllowed = 'move';
                                }}
                                onDragEnd={() => {
                                  setDraggedCardId(null);
                                  setDragOverCardId(null);
                                }}
                                onDragOver={(e) => {
                                  if (
                                    !isPreview &&
                                    allowInlineAndHandles &&
                                    (e.dataTransfer.types.includes('application/x-store-card') ||
                                      e.dataTransfer.types.includes('application/store-sku-id') ||
                                      e.dataTransfer.types.includes('application/x-store-plugin'))
                                  ) {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setDragOverCardId(cardId);
                                  }
                                }}
                                onDragLeave={() => {
                                  if (dragOverCardId === cardId) setDragOverCardId(null);
                                }}
                                onDrop={(e) => {
                                  if (isPreview || !allowInlineAndHandles) return;
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setDragOverCardId(null);
                                  const srcCardId = e.dataTransfer.getData('application/x-store-card') || draggedCardId;
                                  const droppedSkuId = e.dataTransfer.getData('application/store-sku-id');
                                  const droppedPluginId = e.dataTransfer.getData('application/x-store-plugin');
                                  if (droppedPluginId) {
                                    onDropPluginAtCard(droppedPluginId, cardId);
                                  } else if (droppedSkuId) {
                                    onDropSkuAtCard(droppedSkuId, cardId);
                                  } else if (srcCardId && srcCardId !== cardId) {
                                    onReorderCards(srcCardId, cardId);
                                  }
                                  setDraggedCardId(null);
                                }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (isPreview) {
                                    onSelectPdpSku(sku.id);
                                  } else {
                                    onSelect(cardId);
                                  }
                                }}
                                style={{
                                  backgroundColor: stateStyle.cardBg,
                                  borderColor: stateStyle.borderColor,
                                  borderRadius: cardRadius,
                                  padding: `${card.cardPadding}px`,
                                  boxShadow: SHADOW_CSS[stateStyle.shadowLevel],
                                  transform:
                                    stateStyle.cardLiftY !== 0
                                      ? `translateY(${stateStyle.cardLiftY}px)`
                                      : undefined,
                                }}
                                className={`relative border flex flex-col gap-2 transition-all ${motionCls} ${
                                  isCardSelected
                                    ? 'ring-2 ring-blue-500'
                                    : isTokenHighlighted
                                      ? 'ring-2 ring-cyan-400'
                                      : dragOverCardId === cardId
                                        ? 'ring-2 ring-emerald-400'
                                        : !isPreview
                                          ? 'hover:ring-1 hover:ring-blue-400/50 cursor-pointer'
                                          : 'cursor-pointer'
                                }`}
                              >
                                {isCardSelected && allowInlineAndHandles && (
                                  <div
                                    onClick={(e) => e.stopPropagation()}
                                    className="absolute -top-2.5 right-2 z-20 flex items-center gap-1 rounded bg-[#161920] border border-white/15 px-1.5 py-0.5 text-[10px] text-zinc-200 shadow-lg"
                                  >
                                    <GripVertical className="w-3 h-3 text-zinc-500" />
                                    <button
                                      type="button"
                                      title={tr(locale, 'copyStyleBtn')}
                                      onClick={() => onCopyCardStyle(cardId)}
                                      className="p-0.5 hover:text-white"
                                    >
                                      <Copy className="w-3 h-3" />
                                    </button>
                                    {copiedCardStyle && (
                                      <button
                                        type="button"
                                        title={tr(locale, 'pasteStyleBtn')}
                                        onClick={() => onPasteCardStyle(cardId)}
                                        className="p-0.5 text-blue-300 hover:text-blue-200"
                                      >
                                        <ClipboardPaste className="w-3 h-3" />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      title="Duplicate card"
                                      onClick={() => onDuplicateCard(cardId)}
                                      className="p-0.5 hover:text-white"
                                    >
                                      <Plus className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      title="Delete card"
                                      onClick={() => onDeleteCard(cardId)}
                                      className="p-0.5 text-zinc-400 hover:text-rose-400"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  </div>
                                )}

                                <div
                                  className={`relative rounded-lg bg-zinc-500/10 flex items-center justify-center overflow-hidden ${
                                    card.preset === 'editorial' ? 'aspect-[3/4]' : 'h-32'
                                  }`}
                                >
                                  {renderState.effectiveBadge && (
                                    <span
                                      style={{
                                        backgroundColor: stateStyle.buttonBg,
                                        color: stateStyle.buttonText,
                                      }}
                                      className="absolute top-2 left-2 z-10 px-1.5 py-0.5 rounded text-[10px] font-bold"
                                    >
                                      {renderState.effectiveBadge}
                                    </span>
                                  )}

                                  {isHeatmap && (
                                    <div
                                      onClick={(e) => e.stopPropagation()}
                                      className={`absolute inset-x-1.5 bottom-1.5 z-10 rounded px-2 py-1 text-[10px] font-mono flex items-center justify-between border ${
                                        heatmapTier === 'high'
                                          ? 'bg-emerald-950/85 border-emerald-500/50 text-emerald-200'
                                          : heatmapTier === 'medium'
                                            ? 'bg-amber-950/85 border-amber-500/50 text-amber-200'
                                            : 'bg-rose-950/85 border-rose-500/50 text-rose-200'
                                      }`}
                                    >
                                      <span>{sku.analytics.addToCartRate}% conv</span>
                                      <button
                                        type="button"
                                        onClick={() => onQuickOptimizeCard(cardId, 'quick-buy')}
                                        className="underline font-sans text-[10px]"
                                      >
                                        +CRO
                                      </button>
                                    </div>
                                  )}

                                  {sku.customImageUrl ? (
                                    <img
                                      src={sku.customImageUrl}
                                      alt={display.title}
                                      style={{
                                        transform:
                                          stateStyle.imageScale !== 1
                                            ? `scale(${stateStyle.imageScale})`
                                            : undefined,
                                      }}
                                      className={`w-full h-full transition-transform ${
                                        card.imageFit === 'cover' ? 'object-cover' : 'object-contain p-2'
                                      }`}
                                    />
                                  ) : (
                                    <div
                                      style={{
                                        transform:
                                          stateStyle.imageScale !== 1
                                            ? `scale(${stateStyle.imageScale})`
                                            : undefined,
                                      }}
                                      className="w-full h-full p-2 transition-transform"
                                    >
                                      <ProductIllustration artworkId={sku.artworkId} />
                                    </div>
                                  )}
                                </div>

                                <div
                                  style={{ textAlign: card.textAlign }}
                                  className="space-y-1 flex-1 flex flex-col"
                                >
                                  <div className="text-[10px] font-mono uppercase tracking-wider" style={{ color: textMuted }}>
                                    {display.category}
                                    {sku.version ? ` · v${sku.version}` : ''}
                                  </div>
                                  <h3 className="text-xs font-semibold leading-snug line-clamp-2">
                                    {display.title}
                                  </h3>

                                  <div
                                    className={`flex items-baseline gap-1.5 pt-0.5 ${
                                      card.textAlign === 'center'
                                        ? 'justify-center'
                                        : card.textAlign === 'right'
                                          ? 'justify-end'
                                          : ''
                                    }`}
                                  >
                                    <span
                                      className={`text-sm tabular-nums ${
                                        card.priceTypography === 'mono'
                                          ? 'font-mono font-bold'
                                          : card.priceTypography === 'medium'
                                            ? 'font-medium'
                                            : 'font-bold'
                                      }`}
                                    >
                                      ${display.price.toFixed(2)}
                                    </span>
                                    {card.showOriginalPrice && display.compareAtPrice && (
                                      <span className="text-[11px] line-through font-mono" style={{ color: textMuted }}>
                                        ${display.compareAtPrice.toFixed(2)}
                                      </span>
                                    )}
                                  </div>

                                  <div className="pt-2 mt-auto flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={renderState.isSoldOut}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        if (isPreview) {
                                          onAddToCart(sku, sku.sizes[0]);
                                          onSetCartOpen(true);
                                        } else {
                                          onSelect(cardId);
                                        }
                                      }}
                                      style={{
                                        backgroundColor: stateStyle.buttonBg,
                                        color: stateStyle.buttonText,
                                        borderRadius: buttonRadius,
                                      }}
                                      className="flex-1 py-1.5 px-2.5 text-[11px] font-semibold disabled:opacity-40"
                                    >
                                      {renderState.effectiveButtonLabel}
                                    </button>
                                    {targetDoc.header.showWishlist && (
                                      <button
                                        type="button"
                                        aria-label={tr(locale, 'wishlistTooltip')}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          onToggleWishlist(sku.id);
                                        }}
                                        style={{ borderColor: borderCol }}
                                        className="p-1.5 rounded border hover:opacity-80"
                                      >
                                        <Heart
                                          className={`w-3.5 h-3.5 ${
                                            wishlist.includes(sku.id) ? 'fill-rose-500 text-rose-500' : ''
                                          }`}
                                        />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  );
                }

                const customSecNode = targetDoc.nodes[sectionId];
                if (customSecNode?.kind === 'freeform-section' && customSecNode.visible) {
                  const ffConfig = targetDoc.freeformSections?.[sectionId];
                  if (!ffConfig) return null;
                  return (
                    <section
                      key={sectionId}
                      id={sectionId}
                      data-testid={`canvas-section-${sectionId}`}
                      onClick={(e) => handleSelectableClick(sectionId, e, targetDoc)}
                      className={`relative mx-5 my-3 rounded-xl ${motionCls}`}
                    >
                      {renderSectionToolbar(sectionId, orderIdx)}
                      <FreeformSectionEditor
                        sectionId={sectionId}
                        section={ffConfig}
                        catalog={catalog}
                        locale={locale}
                        isSelected={!isPreview && complexity !== 'lite' && selectedId === sectionId}
                        isPreview={isPreview || complexity === 'lite'}
                        showGuides={showGuides}
                        selectedElementId={selectedId === sectionId ? selectedFreeformElementId : null}
                        onSelectSection={() => {
                          if (!isPreview) onSelect(sectionId);
                        }}
                        onSelectElement={(elId) => {
                          onSelectFreeformElement?.(elId);
                        }}
                        onUpdateSection={(updater) => {
                          onUpdateDoc((prev) => {
                            const cur = prev.freeformSections?.[sectionId];
                            if (!cur) return prev;
                            return {
                              ...prev,
                              freeformSections: {
                                ...(prev.freeformSections ?? {}),
                                [sectionId]: updater(cur),
                              },
                            };
                          });
                        }}
                        onAddToCart={onAddToCart}
                        onNavigateLink={(href) => {
                          if (href.startsWith('#')) {
                            const targetEl = document.getElementById(href.slice(1));
                            if (targetEl) {
                              targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
                              return;
                            }
                          }
                          const normalized = href.replace(/^\//, '').toLowerCase();
                          const matchedPage = Object.values(targetDoc.pages ?? {}).find(
                            (p) =>
                              p.slug.toLowerCase() === normalized ||
                              p.id.toLowerCase() === normalized,
                          );
                          if (matchedPage) {
                            onPageChange(matchedPage.id);
                          }
                        }}
                      />
                    </section>
                  );
                }

                if (customSecNode?.kind === 'custom-plugin' && customSecNode.visible) {
                  const customPlugin = customSecNode.pluginId
                    ? pluginRegistry[customSecNode.pluginId]
                    : undefined;
                  return (
                    <section
                      key={sectionId}
                      id={sectionId}
                      data-testid={`canvas-section-${sectionId}`}
                      draggable={!isPreview && allowInlineAndHandles && !customSecNode.locked}
                      onDragStart={(e) => {
                        if (isPreview || !allowInlineAndHandles) return;
                        setDraggedSectionId(sectionId);
                        e.dataTransfer.setData('application/x-store-section', sectionId);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragEnd={() => {
                        setDraggedSectionId(null);
                        setDragOverSectionSlot(null);
                      }}
                      onClick={(e) => handleSelectableClick(sectionId, e, targetDoc)}
                      className={`relative mx-5 my-2 rounded-lg ${motionCls} ${
                        isPreview && highlightedSectionIds.includes(sectionId)
                          ? 'ring-2 ring-amber-400'
                          : !isPreview && selectedId === sectionId
                            ? 'ring-2 ring-blue-500'
                            : !isPreview
                              ? 'hover:ring-1 hover:ring-blue-400/50 cursor-pointer'
                              : ''
                      }`}
                    >
                      {renderSectionToolbar(sectionId, orderIdx)}
                      {customPlugin ? (
                        <PluginSandboxRenderer
                          plugin={customPlugin}
                          props={getEffectiveNodePluginProps(targetDoc, sectionId, customPlugin)}
                          onOpenIde={() => onOpenPluginIde(customPlugin.id, sectionId)}
                          onSelectNode={() => !isPreview && onSelect(sectionId)}
                        />
                      ) : (
                        <div className="p-4 rounded-lg border border-amber-400/40 bg-amber-50 text-xs text-amber-900">
                          Plugin "{customSecNode.pluginId}" not installed.
                        </div>
                      )}
                    </section>
                  );
                }

                return null;
              };

              return (
                <>
                  {activePageOrder.length === 0 && activePage !== 'home' && (
                    <div
                      data-testid="empty-custom-page-hint"
                      className="m-5 p-8 rounded-xl border-2 border-dashed border-zinc-300/70 text-center text-xs text-zinc-500 space-y-1"
                    >
                      <div className="font-semibold text-zinc-700">
                        {locale === 'ru'
                          ? 'Пустая страница — перетащите или добавьте любой блок слева'
                          : 'Blank page — click or drag any block from the Assets panel'}
                      </div>
                    </div>
                  )}
                  {activePageOrder.map((secId, idx) => {
                    const secEl = renderPageSection(secId, idx);
                    if (!secEl) return null;
                    return (
                      <React.Fragment key={secId}>
                        {renderSectionDropZone(idx)}
                        {secEl}
                      </React.Fragment>
                    );
                  })}
                  {renderSectionDropZone(activePageOrder.length)}
                </>
              );
            })()}
          </div>
        )}

        {/* 4. GLOBAL FOOTER */}
        {footerNode?.visible && (
          <footer
            onClick={(e) => handleSelectableClick('global-footer', e, targetDoc)}
            style={{ backgroundColor: surfaceBg, borderColor: borderCol, color: textMuted }}
            className={`border-t px-5 py-5 text-xs flex flex-wrap items-center justify-between gap-4 ${
              !isPreview && selectedId === 'global-footer'
                ? 'ring-2 ring-inset ring-violet-500'
                : !isPreview
                  ? 'hover:ring-1 hover:ring-inset hover:ring-violet-400/50 cursor-pointer'
                  : ''
            }`}
          >
            <div>
              <div style={{ color: textPrimary }} className="font-display font-bold text-sm">
                {targetDoc.header.brandName}
              </div>
              {editingInlineId === 'footer.copyright' && allowInlineAndHandles ? (
                <input
                  type="text"
                  autoFocus
                  value={inlineDraft}
                  onChange={(e) => setInlineDraft(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  onBlur={() => commitInlineEdit('footer.copyright', inlineDraft)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitInlineEdit('footer.copyright', inlineDraft);
                    if (e.key === 'Escape') setEditingInlineId(null);
                  }}
                  className="mt-1 bg-white text-zinc-950 border border-blue-500 rounded px-2 py-0.5 text-xs w-64 focus:outline-none"
                />
              ) : (
                <p
                  data-testid="footer-copyright-text"
                  onDoubleClick={(e) =>
                    allowInlineAndHandles && startInlineEdit('footer.copyright', targetDoc.footer.copyright, e)
                  }
                  title={!isPreview ? tr(locale, 'inlineEditHint') : undefined}
                  style={{ color: textMuted }}
                  className="mt-1"
                >
                  {targetDoc.footer.copyright}
                </p>
              )}
            </div>
            {targetDoc.footer.showNewsletter && (
              <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                <input
                  type="email"
                  placeholder={locale === 'ru' ? 'Email для релизов...' : 'Release alerts email...'}
                  aria-label="Newsletter email"
                  style={{ backgroundColor: canvasBg, borderColor: borderCol, color: textPrimary }}
                  className="px-3 py-1.5 rounded-md border text-xs w-40"
                />
                <button
                  type="button"
                  style={{
                    backgroundColor: targetDoc.themeTokens.primaryAction,
                    color: targetDoc.themeTokens.primaryActionText || '#FFFFFF',
                  }}
                  className="px-3 py-1.5 rounded-md font-medium text-xs"
                >
                  {locale === 'ru' ? 'Подписка' : 'Join'}
                </button>
              </div>
            )}
          </footer>
        )}

        {/* 5. SLIDE-OUT CART DRAWER (Global Component) */}
        {showCartDrawerOverlay && (
          <div
            role="dialog"
            aria-label="Shopping Bag Drawer"
            onClick={(e) => e.stopPropagation()}
            className="absolute top-0 right-0 w-80 max-w-full h-[580px] max-h-full bg-white border-l border-b border-zinc-200 rounded-bl-xl shadow-2xl z-40 flex flex-col"
          >
            <div className="px-4 py-3 border-b border-zinc-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-zinc-900" />
                <span className="font-semibold text-sm text-zinc-950">
                  {targetDoc.cartDrawer.title} ({cartSummary.itemCount})
                </span>
              </div>
              <button
                type="button"
                aria-label="Close bag drawer"
                onClick={() => {
                  onSetCartOpen(false);
                  if (!isPreview && selectedId === 'global-cart-drawer') {
                    onSelect('page-grid');
                  }
                }}
                className="p-1 rounded hover:bg-zinc-100 text-zinc-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-4 py-2 bg-emerald-50 border-b border-emerald-100 text-xs flex items-center justify-between text-emerald-800">
              <span className="flex items-center gap-1.5 font-medium">
                <Zap className="w-3.5 h-3.5 text-emerald-600" />
                <span>{locale === 'ru' ? 'Мгновенная цифровая выдача' : 'Instant Digital Delivery'}</span>
              </span>
              <span className="font-mono text-[11px] font-semibold">$0.00</span>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {checkoutDone ? (
                <div className="py-10 text-center space-y-2">
                  <CheckCircle2 className="w-9 h-9 text-emerald-600 mx-auto" />
                  <div className="text-sm font-semibold text-zinc-900">
                    {locale === 'ru' ? 'Заказ #1048 подтверждён' : 'Order #1048 Confirmed'}
                  </div>
                  <p className="text-xs text-zinc-500">
                    {locale === 'ru'
                      ? 'Тестовое оформление заказа в режиме Превью прошло успешно.'
                      : 'Simulated checkout flow succeeded inside Store Engine Preview.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setCheckoutDone(false)}
                    className="mt-2 px-3 py-1.5 text-xs font-medium bg-zinc-900 text-white rounded-md"
                  >
                    {locale === 'ru' ? 'Продолжить тест' : 'Continue Testing'}
                  </button>
                </div>
              ) : cart.length === 0 ? (
                <div className="py-8 text-center text-xs text-zinc-500">
                  {locale === 'ru'
                    ? 'Корзина пуста. Нажмите кнопку покупки на любой карточке в режиме Превью.'
                    : 'Your cart is empty. Click a product action button in Preview mode.'}
                </div>
              ) : (
                cart.map((item) => {
                  const sku = getSkuById(item.skuId, catalog);
                  const variant = sku.variants?.find((v) => v.id === item.variantId);
                  const unitPrice = sku.price + (variant?.priceDelta ?? 0);
                  return (
                    <div
                      key={`${item.skuId}-${item.size}-${item.variantId ?? 'base'}`}
                      className="flex gap-3 pb-3 border-b border-zinc-100"
                    >
                      <div className="w-14 h-14 rounded bg-zinc-100 flex items-center justify-center p-1 shrink-0">
                        <ProductIllustration artworkId={variant?.artworkId ?? sku.artworkId} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-semibold text-zinc-900 truncate">
                          {sku.title}
                        </div>
                        <div className="text-[11px] text-zinc-500 font-mono">
                          {variant ? `${variant.name} · ` : ''}{item.size} · ${unitPrice.toFixed(2)}
                        </div>
                        <div className="mt-1.5 flex items-center justify-between">
                          <div className="inline-flex items-center border border-zinc-200 rounded">
                            <button
                              type="button"
                              aria-label={`Decrease quantity for ${sku.title}`}
                              onClick={() =>
                                onUpdateCartQty(item.skuId, item.size, -1, item.variantId)
                              }
                              className="p-1 text-zinc-600 hover:bg-zinc-100"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="px-2 text-xs font-mono tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label={`Increase quantity for ${sku.title}`}
                              onClick={() =>
                                onUpdateCartQty(item.skuId, item.size, 1, item.variantId)
                              }
                              className="p-1 text-zinc-600 hover:bg-zinc-100"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              onRemoveCartItem(item.skuId, item.size, item.variantId)
                            }
                            className="text-[11px] text-zinc-400 hover:text-rose-600"
                          >
                            {locale === 'ru' ? 'Удалить' : 'Remove'}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}

              {targetDoc.cartDrawer.showCrossSell && !checkoutDone && crossSells.length > 0 && (
                <div className="pt-2 border-t border-zinc-100">
                  <div className="text-[11px] font-semibold text-zinc-800 mb-2 flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-blue-600" />
                    <span>{locale === 'ru' ? 'Рекомендуемые дополнения' : 'Recommended Add-Ons'}</span>
                  </div>
                  <div className="space-y-1.5">
                    {crossSells.map((cs) => (
                      <div
                        key={cs.id}
                        className="flex items-center justify-between gap-2 p-1.5 rounded bg-zinc-50 border border-zinc-200/70"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-9 h-9 rounded bg-white border border-zinc-200 flex items-center justify-center p-0.5 shrink-0">
                            <ProductIllustration artworkId={cs.artworkId} />
                          </div>
                          <div className="min-w-0">
                            <div className="text-[11px] font-medium text-zinc-900 truncate">
                              {cs.title}
                            </div>
                            <div className="text-[10px] font-mono text-zinc-500">
                              ${cs.price.toFixed(2)}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onAddToCart(cs, cs.sizes[0])}
                          className="px-2 py-1 rounded bg-zinc-900 hover:bg-zinc-800 text-white text-[10px] font-semibold shrink-0"
                        >
                          {locale === 'ru' ? '+ Добавить' : '+ Add'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {cart.length > 0 && !checkoutDone && (
              <div className="p-3.5 border-t border-zinc-200 bg-zinc-50 space-y-2.5">
                {targetDoc.cartDrawer.enablePromoCode && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      applyPromoCode(promoCodeInput);
                    }}
                    className="flex gap-1.5"
                  >
                    <input
                      type="text"
                      value={promoCodeInput}
                      onChange={(e) => setPromoCodeInput(e.target.value)}
                      placeholder={locale === 'ru' ? 'Промокод (DIGITAL15)' : 'Promo (DIGITAL15)'}
                      aria-label="Promo code"
                      className="flex-1 px-2.5 py-1 rounded border border-zinc-300 bg-white text-xs text-zinc-900 placeholder:text-zinc-400"
                    />
                    <button
                      type="submit"
                      className="px-2.5 py-1 rounded bg-zinc-200 hover:bg-zinc-300 text-zinc-900 text-xs font-medium"
                    >
                      {locale === 'ru' ? 'Применить' : 'Apply'}
                    </button>
                  </form>
                )}

                {cartSummary.appliedPromoLabel && (
                  <div className="flex items-center justify-between text-[11px] text-emerald-700 font-medium">
                    <span>{cartSummary.appliedPromoLabel}</span>
                    <span className="font-mono tabular-nums">
                      -${cartSummary.discountAmount.toFixed(2)}
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between text-sm">
                  <span className="text-zinc-600">{locale === 'ru' ? 'Итого' : 'Total'}</span>
                  <span className="font-bold font-mono tabular-nums text-zinc-950">
                    ${cartSummary.finalTotal.toFixed(2)}
                  </span>
                </div>
                <button
                  type="button"
                  style={{ backgroundColor: targetDoc.cartDrawer.accentColor }}
                  onClick={() => {
                    onSetCartOpen(false);
                    onPageChange('checkout');
                  }}
                  className="w-full py-2 rounded-md text-xs font-semibold text-white hover:opacity-95"
                >
                  {targetDoc.cartDrawer.checkoutLabel}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
      </StoreSdkProvider>
    );
  };

  const snapA = snapshots.find((s) => s.id === abSnapshotAId) ?? snapshots[0];
  const snapB = snapshots.find((s) => s.id === abSnapshotBId) ?? snapshots[1] ?? snapshots[0];

  const docA = snapA?.doc ?? doc;
  const docB = snapB?.doc ?? doc;
  const estAtcLive = computeEstimatedStorefrontAtc(doc, catalog);
  const estAtcA = computeEstimatedStorefrontAtc(docA, catalog);
  const estAtcB = computeEstimatedStorefrontAtc(docB, catalog);
  const estAtcDelta = Number((estAtcB - estAtcA).toFixed(1));

  const frameWidthLabel = splitView
    ? splitMode === 'ab'
      ? 'A/B Split'
      : 'Split · Desktop + 390px'
    : breakpoint === 'desktop'
      ? 'Fluid · 100%'
      : breakpoint === 'tablet'
        ? '768px'
        : '390px';

  return (
    <main className="flex-1 flex flex-col min-w-0 bg-[#0D0F13] relative overflow-hidden">
      <div className="h-9 bg-[#14171D] border-b border-white/[0.08] px-3 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          {(
            [
              { id: 'home', label: tr(locale, 'pageHome'), icon: Home, nodeTarget: 'page-grid' },
              { id: 'pdp', label: tr(locale, 'pagePdp'), icon: FileText, nodeTarget: 'pdp-template' },
              { id: 'checkout', label: tr(locale, 'pageCheckout'), icon: CreditCard, nodeTarget: 'checkout-template' },
            ] as const
          ).map(({ id, label, icon: Icon, nodeTarget }) => {
            const active = activePage === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  onPageChange(id);
                  if (id === 'checkout') onSetCartOpen(false);
                  if (!isPreview) onSelect(nodeTarget);
                }}
                className={`px-2.5 py-1.5 rounded-t text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#0D0F13] border-t-2 border-t-blue-500 border-x border-white/[0.08] text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Icon className="w-3 h-3" />
                <span>{label}</span>
              </button>
            );
          })}

          <span className="font-mono text-[10px] text-zinc-500 tabular-nums px-1.5 hidden md:inline">
            {frameWidthLabel}
          </span>

          {activeSpacingBadge && (
            <span className="px-2 py-0.5 rounded bg-blue-600 text-white font-mono text-[10px]">
              {activeSpacingBadge}
            </span>
          )}

          {isHeatmap && (
            <div className="flex items-center gap-2 px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/25 text-[10px] text-amber-200 whitespace-nowrap">
              <Flame className="w-3 h-3 text-amber-400" />
              <span>High ≥14% · Warm 9–13% · Low &lt;9%</span>
            </div>
          )}
          {isPreview && (
            <div className="px-2 py-0.5 rounded bg-blue-500/15 border border-blue-500/30 text-[10px] text-blue-300 font-medium whitespace-nowrap hidden lg:block">
              {tr(locale, 'previewHintBanner')}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[10px] font-mono text-emerald-400 tabular-nums hidden sm:inline">
            {tr(locale, 'estAtc')}: {estAtcLive}%
          </span>
          <span className="text-[11px] text-zinc-500 font-mono tabular-nums hidden sm:inline">
            {Math.round(zoom * 100)}%
          </span>
        </div>
      </div>

      <div
        className="flex-1 overflow-auto ide-canvas-bg p-5 pb-24"
        onClick={() => {
          if (!isPreview && activePage === 'home') onSelect('page-grid');
        }}
      >
        {splitView ? (
          splitMode === 'ab' ? (
            <div className="space-y-3 mx-auto">
              <div className="flex items-center justify-center gap-3 text-xs">
                <span className="font-mono text-zinc-400">
                  {tr(locale, 'abCompareLabel')} ({tr(locale, 'estAtc')}):
                </span>
                <span
                  className={`font-mono font-semibold tabular-nums px-2 py-0.5 rounded ${
                    estAtcDelta >= 0
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                  }`}
                >
                  {estAtcDelta >= 0 ? `+${estAtcDelta}%` : `${estAtcDelta}%`} vs {snapA?.name}
                </span>
              </div>

              <div className="flex items-start justify-center gap-4 mx-auto">
                <div className="space-y-2 w-[426px] shrink-0 overflow-hidden">
                  <div className="flex items-center justify-between gap-2 bg-[#14171D] border border-white/[0.08] rounded px-2.5 py-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[10px] font-mono text-zinc-400">{tr(locale, 'snapshotA')}:</span>
                      <select
                        value={abSnapshotAId}
                        onChange={(e) => onAbSnapshotAChange(e.target.value)}
                        aria-label="Select Snapshot A"
                        className="bg-[#0D0F13] border border-white/10 rounded px-1.5 py-0.5 text-xs text-zinc-100 max-w-[160px]"
                      >
                        {snapshots.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <span className="text-[11px] font-mono font-semibold text-zinc-200 tabular-nums">
                      {tr(locale, 'estAtc')}: {estAtcA}%
                    </span>
                  </div>
                  {renderStorefrontFrame(docA, 'desktop', false, false)}
                </div>

                <div className="space-y-2 w-[426px] shrink-0 overflow-hidden">
                  <div className="flex items-center justify-between gap-2 bg-[#14171D] border border-blue-500/30 rounded px-2.5 py-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[10px] font-mono text-blue-300">{tr(locale, 'snapshotB')}:</span>
                      <select
                        value={abSnapshotBId}
                        onChange={(e) => onAbSnapshotBChange(e.target.value)}
                        aria-label="Select Snapshot B"
                        className="bg-[#0D0F13] border border-white/10 rounded px-1.5 py-0.5 text-xs text-zinc-100 max-w-[160px]"
                      >
                        {snapshots.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <span className="text-[11px] font-mono font-semibold text-emerald-300 tabular-nums">
                      {tr(locale, 'estAtc')}: {estAtcB}%
                    </span>
                  </div>
                  {renderStorefrontFrame(docB, 'desktop', true, false)}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-start justify-center gap-4 mx-auto">
              <div className="space-y-1.5 flex-1 min-w-0 max-w-[520px]">
                <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
                  <span>Desktop Frame (Fluid)</span>
                  <span className="text-emerald-400 tabular-nums">
                    {tr(locale, 'estAtc')}: {estAtcLive}%
                  </span>
                </div>
                {renderStorefrontFrame(doc, 'desktop', false, true)}
              </div>
              <div className="space-y-1.5 w-[312px] shrink-0 overflow-hidden">
                <div className="flex items-center justify-between text-[11px] font-mono text-blue-400">
                  <span>Mobile Frame (390px)</span>
                  <span className="text-emerald-400 tabular-nums">
                    {tr(locale, 'estAtc')}: {estAtcLive}%
                  </span>
                </div>
                {renderStorefrontFrame(doc, 'mobile', true, false)}
              </div>
            </div>
          )
        ) : (
          renderStorefrontFrame(doc, breakpoint, false, true)
        )}
      </div>

      <div
        role="toolbar"
        aria-label="Canvas controls"
        className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-[#161A22]/95 border border-white/12 rounded-full px-3 py-1.5 shadow-2xl flex items-center gap-1.5 z-30"
      >
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          title="Undo (Cmd+Z)"
          aria-label="Undo"
          className="p-1.5 rounded-full text-zinc-300 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          title="Redo (Cmd+Shift+Z)"
          aria-label="Redo"
          className="p-1.5 rounded-full text-zinc-300 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>

        <span className="w-px h-4 bg-white/12 mx-1" />

        <button
          type="button"
          onClick={() => onZoomChange(Math.max(0.6, Number((zoom - 0.1).toFixed(2))))}
          aria-label="Zoom out"
          className="p-1.5 rounded-full text-zinc-300 hover:text-white hover:bg-white/10"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onZoomChange(1)}
          title="Reset zoom to 100%"
          className="px-2 py-0.5 rounded text-[11px] font-mono tabular-nums text-zinc-200 hover:bg-white/10"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          onClick={() => onZoomChange(Math.min(1.4, Number((zoom + 0.1).toFixed(2))))}
          aria-label="Zoom in"
          className="p-1.5 rounded-full text-zinc-300 hover:text-white hover:bg-white/10"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>

        <span className="w-px h-4 bg-white/12 mx-1" />

        <button
          type="button"
          onClick={onToggleGuides}
          aria-pressed={showGuides}
          title="Toggle spacing rulers & guides"
          aria-label="Toggle spacing guides"
          className={`px-2 py-1 rounded-full text-[11px] font-medium flex items-center gap-1 transition-colors ${
            showGuides
              ? 'bg-blue-600/30 text-blue-300 border border-blue-500/40'
              : 'text-zinc-400 hover:text-white hover:bg-white/10'
          }`}
        >
          <Ruler className="w-3 h-3" />
          <span>{tr(locale, 'guides')}</span>
        </button>
      </div>
    </main>
  );
};

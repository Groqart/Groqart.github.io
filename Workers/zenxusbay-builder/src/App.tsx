import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  Layers,
  Loader2,
  Lock,
  Rocket,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type {
  AiAuditRecommendation,
  AiMerchandisingAuditResult,
  AiProviderConfig,
  BottomDockTab,
  Breakpoint,
  BuilderBootstrapResponse,
  BuilderStoreSummary,
  CampaignSnapshot,
  CanvasMode,
  CartItem,
  ColorSwatch,
  CopiedCardStyle,
  CustomMediaAsset,
  DigitalTemplateMode,
  EditorComplexity,
  HistoryState,
  InteractionState,
  Locale,
  PageTemplateId,
  ProductSku,
  RsiMemory,
  SmartCardPreset,
  SplitViewMode,
  StoreAutomationRule,
  StoreDocument,
  StorePlugin,
  ThemePresetId,
  ThemeTokens,
  TokenHighlightType,
  WebhookConfig,
  WorkspaceLayoutPreset,
} from './engine/types';
import {
  createDefaultRsiMemory,
  RsiAutoHealCircuitBreaker,
  type RsiAutoOptimizeProposal,
} from './engine/rsiPluginLoop';
import {
  createDefaultCampaignSnapshots,
  createInitialStoreDocument,
  DIGITAL_PLACEHOLDER_CATALOG,
} from './engine/initialData';
import { buildInitialStoreDoc, syncGridCardsWithCatalog } from './engine/digitalAdapter';
import {
  addCardFromSku,
  applyAiRecommendationsToDoc,
  applyCardStyleSnapshot,
  applySmartCardPreset,
  createCustomPage,
  createHistory,
  deleteCardNode,
  deleteCustomPage,
  duplicateCardNode,
  evaluateAutomationRules,
  extractCardStyleSnapshot,
  getPageOrderForPage,
  insertSectionAt,
  migrateStoreDocument,
  moveCardNode,
  movePageSection,
  pushHistory,
  redoHistory,
  reorderCardToIndex,
  reorderPageSection,
  setPageOrderForPage,
  toggleNodeLock,
  toggleNodeVisibility,
  undoHistory,
} from './engine/storeEngine';
import {
  applyAiCopyUpgradeFallback,
  applyAiPaletteHarmonizeFallback,
  applyThemePresetToDocument,
  generateStyleMatchedFallbackPlugin,
  getThemePresetById,
} from './engine/presets';
import {
  COMMUNITY_SEED_PLUGINS,
  createBlankPluginTemplate,
  SYSTEM_FAQ_ACCORDION_PLUGIN,
  SYSTEM_FLASH_BANNER_PLUGIN,
  SYSTEM_INTERACTIVE_MAP_PLUGIN,
  SYSTEM_LEAD_FORM_PLUGIN,
  SYSTEM_LOOKBOOK_BANNER_PLUGIN,
  SYSTEM_PLUGINS,
  SYSTEM_PRICING_TABLE_PLUGIN,
  SYSTEM_STEPS_TIMELINE_PLUGIN,
  SYSTEM_TESTIMONIALS_GRID_PLUGIN,
  SYSTEM_TEXT_MEDIA_SPLIT_PLUGIN,
} from './engine/systemPlugins';
import {
  bindPluginToCardNode,
  extractDefaultPropsFromSchema,
  forkPlugin,
  insertCustomPluginSection,
} from './engine/pluginEngine';
import { createDefaultFreeformSection, createFreeformElement } from './engine/freeformEngine';
import {
  callUnifiedAi,
  extractJsonFromText,
  getAuthHeaders,
  isInsufficientCreditsError,
  loadByokConfig,
} from './engine/aiProviderClient';
import { shouldUseLocalDraftOverServer } from './engine/workerSecurity';
import { tr } from './i18n/translations';
import { TopBar } from './components/TopBar';
import { HierarchyPanel } from './components/HierarchyPanel';
import { AssetsPanel } from './components/AssetsPanel';
import { StorefrontViewport } from './components/StorefrontViewport';
import { InspectorPanel } from './components/InspectorPanel';
import { BottomDockPanel } from './components/BottomDockPanel';
import { ContentDrawerModal } from './components/ContentDrawerModal';
import { NewStoreWizardModal } from './components/NewStoreWizardModal';
import { OnboardingTour } from './components/OnboardingTour';
import { PublishModal } from './components/PublishModal';
import { AiAuditModal } from './components/AiAuditModal';
import { AiProviderSettingsModal } from './components/AiProviderSettingsModal';
import { CsvImportModal } from './components/CsvImportModal';

const WORKSPACE_STORAGE_PREFIX = 'store-engine-workspace-v4';

function getWorkspaceStorageKey(storeSlug: string): string {
  return `${WORKSPACE_STORAGE_PREFIX}:${storeSlug}`;
}

interface PersistedWorkspaceSnapshot {
  templateId?: DigitalTemplateMode;
  doc?: StoreDocument;
  snapshots?: CampaignSnapshot[];
  userPlugins?: StorePlugin[];
  customMedia?: CustomMediaAsset[];
  onboardingCompleted?: boolean;
  updatedAt?: string;
}

export default function App() {
  const [storeInfo, setStoreInfo] = useState<BuilderStoreSummary | null>(null);
  const [templateId, setTemplateId] = useState<DigitalTemplateMode>('dev-saas');
  const [templateSwitching, setTemplateSwitching] = useState(false);
  const [pendingTemplateMode, setPendingTemplateMode] = useState<DigitalTemplateMode | null>(null);
  const [bootstrapLoading, setBootstrapLoading] = useState(true);
  const [bootstrapError, setBootstrapError] = useState<{ status: number; message: string } | null>(null);

  const [catalog, setCatalog] = useState<ProductSku[]>(DIGITAL_PLACEHOLDER_CATALOG);
  const [isPlaceholderCatalog, setIsPlaceholderCatalog] = useState(true);

  const [history, setHistory] = useState<HistoryState>(() =>
    createHistory(createInitialStoreDocument(DIGITAL_PLACEHOLDER_CATALOG)),
  );
  const doc = history.present;

  const [locale, setLocale] = useState<Locale>('ru');
  const [syncStatus, setSyncStatus] = useState<'saved' | 'saving'>('saved');
  const [toast, setToast] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string>('card-1');
  const [selectedFreeformElementId, setSelectedFreeformElementId] = useState<string | null>(null);
  const [activePage, setActivePage] = useState<PageTemplateId>('home');
  const [pdpSkuId, setPdpSkuId] = useState<string>(DIGITAL_PLACEHOLDER_CATALOG[0]?.id ?? 'demo-sku-01');

  const [breakpoint, setBreakpoint] = useState<Breakpoint>(() =>
    typeof window !== 'undefined' && window.innerWidth < 1024 ? 'mobile' : 'desktop',
  );
  const [splitView, setSplitView] = useState(false);
  const [splitMode, setSplitMode] = useState<SplitViewMode>('responsive');
  const [canvasMode, setCanvasMode] = useState<CanvasMode>('design');
  const [complexity, setComplexity] = useState<EditorComplexity>('lite');
  const [activeInspectorState, setActiveInspectorState] = useState<InteractionState>('normal');
  const [zoom, setZoom] = useState(1);
  const [showGuides, setShowGuides] = useState(false);
  const [hoveredTokenType, setHoveredTokenType] = useState<TokenHighlightType>(null);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [appliedPromo, setAppliedPromo] = useState<string | null>(null);
  const [copiedCardStyle, setCopiedCardStyle] = useState<CopiedCardStyle | null>(null);

  const [snapshots, setSnapshots] = useState<CampaignSnapshot[]>(() => createDefaultCampaignSnapshots());
  const [activeSnapshotId, setActiveSnapshotId] = useState<string>('snap-default');
  const [abSnapshotAId, setAbSnapshotAId] = useState<string>('snap-default');
  const [abSnapshotBId, setAbSnapshotBId] = useState<string>('snap-launch');

  const [userPlugins, setUserPlugins] = useState<StorePlugin[]>([]);
  const marketplacePlugins = COMMUNITY_SEED_PLUGINS;
  const [customMedia, setCustomMedia] = useState<CustomMediaAsset[]>([]);
  const [byokConfig, setByokConfig] = useState<AiProviderConfig>(() => loadByokConfig());
  const [rsiMemory, setRsiMemory] = useState<RsiMemory>(() => createDefaultRsiMemory());

  const [workspaceLayout, setWorkspaceLayout] = useState<WorkspaceLayoutPreset>('default');
  const [leftSidebarCollapsed, setLeftSidebarCollapsed] = useState(false);
  const [rightSidebarCollapsed, setRightSidebarCollapsed] = useState(false);
  const [bottomDockOpen, setBottomDockOpen] = useState(false);
  const [bottomDockTab, setBottomDockTab] = useState<BottomDockTab>('data-table');
  const [bottomDockHeight, setBottomDockHeight] = useState(280);
  const [ideFullscreen, setIdeFullscreen] = useState(false);
  const [ideState, setIdeState] = useState<{ pluginId: string; targetNodeId?: string } | null>(null);

  const [wizardOpen, setWizardOpen] = useState(false);
  const [onboardingCompleted, setOnboardingCompleted] = useState(true);
  const [onboardingTourActive, setOnboardingTourActive] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [aiAuditOpen, setAiAuditOpen] = useState(false);
  const [aiSettingsOpen, setAiSettingsOpen] = useState(false);
  const [csvImportOpen, setCsvImportOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [contentDrawerOpen, setContentDrawerOpen] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false,
  );
  const [mobilePane, setMobilePane] = useState<'canvas' | 'sections' | 'properties' | 'publish'>(
    'canvas',
  );

  const syncTimerRef = useRef<number | null>(null);
  const remoteSaveTimerRef = useRef<number | null>(null);
  const lastRemoteDocJsonRef = useRef<string>('');
  const toastTimerRef = useRef<number | null>(null);
  const circuitBreakerRef = useRef<RsiAutoHealCircuitBreaker>(new RsiAutoHealCircuitBreaker());
  const hydratedSlugRef = useRef<string | null>(null);

  const [aiCreditsNotice, setAiCreditsNotice] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 1023px)');
    const syncViewport = () => {
      setIsMobileViewport(mq.matches);
      if (mq.matches) {
        setBreakpoint('mobile');
      }
    };
    syncViewport();
    mq.addEventListener('change', syncViewport);
    return () => mq.removeEventListener('change', syncViewport);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  useEffect(() => {
    return () => {
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
      if (remoteSaveTimerRef.current) window.clearTimeout(remoteSaveTimerRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const pluginRegistry = useMemo(() => {
    const map: Record<string, StorePlugin> = {};
    for (const p of SYSTEM_PLUGINS) map[p.id] = p;
    for (const p of marketplacePlugins) map[p.id] = p;
    for (const p of userPlugins) map[p.id] = p;
    return map;
  }, [marketplacePlugins, userPlugins]);

  const marketplaceMap = useMemo(() => {
    const map: Record<string, StorePlugin> = {};
    for (const p of SYSTEM_PLUGINS) map[p.id] = p;
    for (const p of marketplacePlugins) map[p.id] = p;
    return map;
  }, [marketplacePlugins]);

  const previewEvalResult = useMemo(() => {
    const cartItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);
    const cartTotal = cart.reduce((sum, item) => {
      const sku = catalog.find((s) => s.id === item.skuId);
      return sum + (sku?.price ?? 0) * item.quantity;
    }, 0);
    return evaluateAutomationRules(doc, {
      cartTotal,
      cartItemCount,
      appliedPromo: appliedPromo ?? undefined,
      catalog,
    });
  }, [appliedPromo, cart, catalog, doc]);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams(window.location.search);
    const slug = (params.get('slug') || '').trim();
    const endpoint = slug
      ? `/builder/api/bootstrap?slug=${encodeURIComponent(slug)}`
      : '/builder/api/bootstrap';

    async function loadBootstrap() {
      setBootstrapLoading(true);
      setBootstrapError(null);
      try {
        const res = await fetch(endpoint, {
          headers: {
            ...getAuthHeaders(),
          },
        });
        const data = (await res.json().catch(() => ({}))) as Partial<BuilderBootstrapResponse> & {
          error?: string;
        };
        if (!res.ok || !data.store || !data.doc) {
          if (!cancelled) {
            setBootstrapError({
              status: res.status || 500,
              message: data.error || `Failed to bootstrap builder (${res.status})`,
            });
          }
          return;
        }

        const liveCatalog =
          Array.isArray(data.catalog) && data.catalog.length > 0
            ? data.catalog
            : DIGITAL_PLACEHOLDER_CATALOG;
        const serverTemplateId: DigitalTemplateMode = data.templateId || 'dev-saas';
        let initialDoc = syncGridCardsWithCatalog(
          migrateStoreDocument(data.doc),
          liveCatalog,
        );
        let restoredSnapshots = createDefaultCampaignSnapshots(initialDoc);
        let restoredPlugins: StorePlugin[] = [];
        let restoredMedia: CustomMediaAsset[] = [];
        let completedTour = true;

        try {
          const rawSaved = localStorage.getItem(getWorkspaceStorageKey(data.store.slug));
          if (rawSaved) {
            const parsed = JSON.parse(rawSaved) as PersistedWorkspaceSnapshot;
            const serverTs = data.updatedAt || data.publishedAt;
            if (
              parsed.doc &&
              parsed.templateId === serverTemplateId &&
              shouldUseLocalDraftOverServer(parsed.updatedAt, serverTs)
            ) {
              initialDoc = syncGridCardsWithCatalog(
                migrateStoreDocument(parsed.doc),
                liveCatalog,
              );
            }
            if (Array.isArray(parsed.snapshots) && parsed.snapshots.length > 0) {
              restoredSnapshots = parsed.snapshots;
            }
            if (Array.isArray(parsed.userPlugins)) {
              restoredPlugins = parsed.userPlugins;
            }
            if (Array.isArray(parsed.customMedia)) {
              restoredMedia = parsed.customMedia;
            }
            if (typeof parsed.onboardingCompleted === 'boolean') {
              completedTour = parsed.onboardingCompleted;
            }
          }
        } catch {
          // ignore corrupted local workspace cache
        }

        if (cancelled) return;
        hydratedSlugRef.current = data.store.slug;
        lastRemoteDocJsonRef.current = JSON.stringify(initialDoc);
        setStoreInfo(data.store);
        setTemplateId(serverTemplateId);
        setCatalog(liveCatalog);
        setIsPlaceholderCatalog(
          liveCatalog.length === 0 || liveCatalog.every((sku) => sku.isPlaceholder),
        );
        setHistory(createHistory(initialDoc));
        setSnapshots(restoredSnapshots);
        setUserPlugins(restoredPlugins);
        setCustomMedia(restoredMedia);
        setOnboardingCompleted(completedTour);
        setWizardOpen(false);
        setOnboardingTourActive(false);

        const firstCard = initialDoc.nodes['page-grid']?.childrenIds[0];
        setSelectedId(firstCard || 'page-grid');
        setPdpSkuId(liveCatalog[0]?.id ?? 'demo-sku-01');
      } catch (err) {
        if (!cancelled) {
          setBootstrapError({
            status: 500,
            message: err instanceof Error ? err.message : 'Unable to reach builder API.',
          });
        }
      } finally {
        if (!cancelled) {
          setBootstrapLoading(false);
        }
      }
    }

    void loadBootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!storeInfo?.slug || hydratedSlugRef.current !== storeInfo.slug || bootstrapLoading) return;
    const payload: PersistedWorkspaceSnapshot = {
      templateId,
      doc,
      snapshots,
      userPlugins,
      customMedia,
      onboardingCompleted,
      updatedAt: new Date().toISOString(),
    };
    try {
      localStorage.setItem(getWorkspaceStorageKey(storeInfo.slug), JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }

    const serializedDoc = JSON.stringify(doc);
    if (serializedDoc === lastRemoteDocJsonRef.current) return;

    if (remoteSaveTimerRef.current) window.clearTimeout(remoteSaveTimerRef.current);
    remoteSaveTimerRef.current = window.setTimeout(() => {
      void (async () => {
        try {
          setSyncStatus('saving');
          const res = await fetch('/builder/api/save-draft', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...getAuthHeaders(),
            },
            body: JSON.stringify({
              slug: storeInfo.slug,
              templateId,
              doc,
            }),
          });
          if (res.ok) {
            lastRemoteDocJsonRef.current = serializedDoc;
          }
        } catch {
          // keep local snapshot when offline
        } finally {
          setSyncStatus('saved');
        }
      })();
    }, 1200);
  }, [
    bootstrapLoading,
    customMedia,
    doc,
    onboardingCompleted,
    snapshots,
    storeInfo?.slug,
    templateId,
    userPlugins,
  ]);

  const commitDoc = useCallback((updater: (prev: StoreDocument) => StoreDocument) => {
    setHistory((prev) => pushHistory(prev, updater(prev.present)));
    setSyncStatus('saving');
    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(() => setSyncStatus('saved'), 450);
  }, []);

  const handleUndo = useCallback(() => {
    setHistory((prev) => undoHistory(prev));
  }, []);

  const handleRedo = useCallback(() => {
    setHistory((prev) => redoHistory(prev));
  }, []);

  const handleDuplicateCard = useCallback(
    (cardId: string) => {
      const res = duplicateCardNode(doc, cardId);
      commitDoc(() => res.doc);
      setSelectedId(res.newCardId);
      showToast(locale === 'ru' ? 'Карточка товара дублирована' : 'Duplicated product card');
    },
    [commitDoc, doc, locale, showToast],
  );

  const handleDeleteCard = useCallback(
    (cardId: string) => {
      const gridChildren = doc.nodes['page-grid']?.childrenIds ?? [];
      if (gridChildren.length <= 1) {
        showToast(
          locale === 'ru'
            ? 'В сетке должна оставаться минимум 1 карточка'
            : 'Item Grid requires at least 1 card',
        );
        return;
      }
      const res = deleteCardNode(doc, cardId);
      commitDoc(() => res.doc);
      setSelectedId(res.nextSelectedId);
      showToast(locale === 'ru' ? 'Карточка удалена из сетки' : 'Removed card from grid');
    },
    [commitDoc, doc, locale, showToast],
  );

  const handleMoveCard = useCallback(
    (cardId: string, dir: 'prev' | 'next' | 'top') => {
      commitDoc((prev) => moveCardNode(prev, cardId, dir));
    },
    [commitDoc],
  );

  const handleWorkspaceLayoutChange = useCallback(
    (preset: WorkspaceLayoutPreset) => {
      setWorkspaceLayout(preset);
      if (preset === 'default') {
        setLeftSidebarCollapsed(false);
        setRightSidebarCollapsed(false);
        setBottomDockOpen(false);
        setIdeFullscreen(false);
      } else if (preset === 'plugin-dev') {
        setLeftSidebarCollapsed(false);
        setRightSidebarCollapsed(false);
        setBottomDockOpen(true);
        setBottomDockTab('ide');
        setBottomDockHeight((h) => Math.max(h, 340));
        setIdeFullscreen(false);
        setIdeState((prev) => {
          if (prev) return prev;
          const fallbackPlugin = userPlugins[0] ?? SYSTEM_PLUGINS[0];
          return fallbackPlugin ? { pluginId: fallbackPlugin.id } : null;
        });
      } else if (preset === 'clean-canvas') {
        setLeftSidebarCollapsed(true);
        setRightSidebarCollapsed(true);
        setBottomDockOpen(false);
        setIdeFullscreen(false);
      }
      showToast(locale === 'ru' ? `Режим макета: ${preset}` : `Switched layout: ${preset}`);
    },
    [locale, showToast, userPlugins],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          Boolean(target.closest('.monaco-editor')));

      if (e.key === 'Escape') {
        setPendingTemplateMode(null);
        setWizardOpen(false);
        setOnboardingTourActive(false);
        setPublishOpen(false);
        setAiAuditOpen(false);
        setAiSettingsOpen(false);
        setCsvImportOpen(false);
        setShortcutsOpen(false);
        setContentDrawerOpen(false);
        setIdeFullscreen(false);
        setCartOpen(false);
        if (canvasMode === 'preview') setCanvasMode('design');
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.code === 'Space') {
        e.preventDefault();
        setContentDrawerOpen((v) => !v);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.code === 'Backquote') {
        e.preventDefault();
        setBottomDockOpen((wasOpen) => {
          if (!wasOpen) {
            setBottomDockTab('output-log');
            return true;
          }
          if (bottomDockTab !== 'output-log') {
            setBottomDockTab('output-log');
            return true;
          }
          return false;
        });
        return;
      }

      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'b' && !isInput) {
        e.preventDefault();
        setLeftSidebarCollapsed((v) => !v);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'i' && !isInput) {
        e.preventDefault();
        setRightSidebarCollapsed((v) => !v);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        handleWorkspaceLayoutChange(workspaceLayout === 'clean-canvas' ? 'default' : 'clean-canvas');
        return;
      }

      if (isInput || ideFullscreen || contentDrawerOpen) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') {
        if (doc.cards[selectedId]) {
          e.preventDefault();
          handleDuplicateCard(selectedId);
        }
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (doc.cards[selectedId]) {
          e.preventDefault();
          handleDeleteCard(selectedId);
        }
        return;
      }

      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        if (doc.cards[selectedId]) {
          e.preventDefault();
          handleMoveCard(selectedId, e.key === 'ArrowLeft' ? 'prev' : 'next');
        }
        return;
      }

      if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    bottomDockTab,
    canvasMode,
    contentDrawerOpen,
    doc.cards,
    handleDeleteCard,
    handleDuplicateCard,
    handleMoveCard,
    handleRedo,
    handleUndo,
    handleWorkspaceLayoutChange,
    ideFullscreen,
    selectedId,
    workspaceLayout,
  ]);

  const handleComplexityChange = useCallback(
    (nextMode: EditorComplexity) => {
      setComplexity(nextMode);
      if (nextMode === 'lite' && bottomDockTab !== 'data-table') {
        setBottomDockTab('data-table');
      }
    },
    [bottomDockTab],
  );

  const handlePageChange = (nextPage: PageTemplateId) => {
    setActivePage(nextPage);
    setSelectedFreeformElementId(null);
    if (nextPage === 'pdp') {
      setSelectedId('pdp-template');
    } else if (nextPage === 'checkout') {
      setSelectedId('checkout-template');
    } else if (nextPage === 'home') {
      if (selectedId === 'pdp-template' || selectedId === 'checkout-template') {
        const firstCard = doc.nodes['page-grid']?.childrenIds[0];
        setSelectedId(firstCard || 'page-grid');
      }
    } else {
      const customOrder = getPageOrderForPage(doc, nextPage);
      setSelectedId(customOrder[0] || 'global-header');
    }
  };

  const handleCreatePage = (title: string) => {
    const res = createCustomPage(doc, title);
    commitDoc(() => res.doc);
    setActivePage(res.pageId);
    const firstNode = getPageOrderForPage(res.doc, res.pageId)[0];
    if (firstNode) setSelectedId(firstNode);
    setSelectedFreeformElementId(null);
    showToast(
      locale === 'ru'
        ? `Страница «${title.trim() || 'Новая страница'}» создана`
        : `Created page "${title.trim() || 'New Page'}"`,
    );
  };

  const handleDeletePage = (pageId: string) => {
    const res = deleteCustomPage(doc, pageId);
    commitDoc(() => res.doc);
    if (activePage === pageId) {
      setActivePage(res.fallbackPageId);
      const firstCard = res.doc.nodes['page-grid']?.childrenIds[0];
      setSelectedId(firstCard || 'page-grid');
    }
    setSelectedFreeformElementId(null);
    showToast(locale === 'ru' ? 'Страница удалена' : 'Page deleted');
  };

  const handleSelectNode = (nodeId: string) => {
    setSelectedId(nodeId);
    if (doc.nodes[nodeId]?.kind !== 'freeform-section') {
      setSelectedFreeformElementId(null);
    }
    if (nodeId === 'pdp-template') {
      setActivePage('pdp');
    } else if (nodeId === 'checkout-template') {
      setActivePage('checkout');
    } else {
      const ownerCustomPage = Object.values(doc.pages ?? {}).find(
        (p) => !p.isSystemTemplate && p.pageOrder.includes(nodeId),
      );
      if (ownerCustomPage) {
        setActivePage(ownerCustomPage.id);
      } else if (
        nodeId.startsWith('page-') ||
        nodeId.startsWith('card-') ||
        doc.pageOrder.includes(nodeId)
      ) {
        setActivePage('home');
      }
    }
    if (canvasMode === 'preview') setCanvasMode('design');
  };

  const handleReorderCards = (sourceCardId: string, targetCardId: string) => {
    commitDoc((prev) => reorderCardToIndex(prev, sourceCardId, targetCardId));
    showToast(locale === 'ru' ? 'Порядок карточек обновлён' : 'Reordered grid card');
  };

  const handleReorderSection = (sourceSectionId: string, targetSectionId: string) => {
    if (activePage === 'home') {
      commitDoc((prev) => reorderPageSection(prev, sourceSectionId, targetSectionId));
    } else {
      commitDoc((prev) => {
        const currentOrder = [...getPageOrderForPage(prev, activePage)];
        const fromIdx = currentOrder.indexOf(sourceSectionId);
        const toIdx = currentOrder.indexOf(targetSectionId);
        if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return prev;
        const [moved] = currentOrder.splice(fromIdx, 1);
        currentOrder.splice(toIdx, 0, moved);
        return setPageOrderForPage(prev, activePage, currentOrder);
      });
    }
    showToast(locale === 'ru' ? 'Порядок секций обновлён' : 'Reordered page section');
  };

  const handleMoveSection = (sectionId: string, direction: 'up' | 'down') => {
    if (activePage === 'home') {
      commitDoc((prev) => movePageSection(prev, sectionId, direction));
    } else {
      commitDoc((prev) => {
        const currentOrder = [...getPageOrderForPage(prev, activePage)];
        const idx = currentOrder.indexOf(sectionId);
        if (idx === -1) return prev;
        const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (targetIdx < 0 || targetIdx >= currentOrder.length) return prev;
        const [moved] = currentOrder.splice(idx, 1);
        currentOrder.splice(targetIdx, 0, moved);
        return setPageOrderForPage(prev, activePage, currentOrder);
      });
    }
    showToast(locale === 'ru' ? 'Секция перемещена' : 'Moved page section');
  };

  const mountNodeOnTargetPage = (
    prevDoc: StoreDocument,
    nodeId: string,
    targetPage: PageTemplateId,
    insertIndex?: number,
  ): StoreDocument => {
    const resolvedPage: PageTemplateId =
      targetPage === 'pdp' || targetPage === 'checkout' ? 'home' : targetPage;
    const order = getPageOrderForPage(prevDoc, resolvedPage).filter((id) => id !== nodeId);
    const bounded =
      typeof insertIndex === 'number'
        ? Math.max(0, Math.min(order.length, insertIndex))
        : order.length;
    order.splice(bounded, 0, nodeId);
    return setPageOrderForPage(prevDoc, resolvedPage, order);
  };

  const insertPluginOnActivePage = (
    plugin: StorePlugin,
    insertIndex?: number,
  ): { nextDoc: StoreDocument; nodeId: string; targetPage: PageTemplateId } => {
    const targetPage: PageTemplateId =
      activePage === 'pdp' || activePage === 'checkout' ? 'home' : activePage;
    const res = insertCustomPluginSection(
      doc,
      plugin,
      targetPage === 'home' ? insertIndex : undefined,
    );
    if (targetPage === 'home') {
      return { nextDoc: res.doc, nodeId: res.nodeId, targetPage };
    }
    const cleanHomeOrder = doc.pageOrder;
    const restoredDoc: StoreDocument = {
      ...res.doc,
      pageOrder: cleanHomeOrder,
      pages: res.doc.pages
        ? {
            ...res.doc.pages,
            home: res.doc.pages.home
              ? { ...res.doc.pages.home, pageOrder: cleanHomeOrder }
              : res.doc.pages.home,
          }
        : res.doc.pages,
    };
    return {
      nextDoc: mountNodeOnTargetPage(restoredDoc, res.nodeId, targetPage, insertIndex),
      nodeId: res.nodeId,
      targetPage,
    };
  };

  const handleInsertFreeformSection = (insertIndex?: number) => {
    const targetPage: PageTemplateId =
      activePage === 'pdp' || activePage === 'checkout' ? 'home' : activePage;
    const sectionId = `freeform-${Date.now().toString(36)}`;
    const sectionConfig = createDefaultFreeformSection(
      sectionId,
      locale === 'ru' ? 'Zero Block (Свободный холст)' : 'Zero Block Canvas',
    );
    commitDoc((prev) => {
      const withNode: StoreDocument = {
        ...prev,
        nodes: {
          ...prev.nodes,
          [sectionId]: {
            id: sectionId,
            name: sectionConfig.title,
            kind: 'freeform-section',
            scope: 'page',
            visible: true,
            locked: false,
            parentId: 'root-store',
            childrenIds: [],
          },
        },
        freeformSections: {
          ...(prev.freeformSections ?? {}),
          [sectionId]: sectionConfig,
        },
      };
      return mountNodeOnTargetPage(withNode, sectionId, targetPage, insertIndex);
    });
    setActivePage(targetPage);
    setSelectedId(sectionId);
    setSelectedFreeformElementId(sectionConfig.elements[0]?.id ?? null);
    showToast(
      locale === 'ru' ? 'Секция Zero Block добавлена' : 'Added Zero Block freeform canvas',
    );
  };

  const handleInsertIconToFreeform = (
    iconName: string,
    color: string,
    strokeWidth: number,
  ) => {
    const targetPage: PageTemplateId =
      activePage === 'pdp' || activePage === 'checkout' ? 'home' : activePage;
    const pageOrder = getPageOrderForPage(doc, targetPage);
    const existingFreeformId =
      doc.nodes[selectedId]?.kind === 'freeform-section' && doc.freeformSections?.[selectedId]
        ? selectedId
        : pageOrder.find(
            (id) => doc.nodes[id]?.kind === 'freeform-section' && doc.freeformSections?.[id],
          );

    if (existingFreeformId && doc.freeformSections?.[existingFreeformId]) {
      const currentSection = doc.freeformSections[existingFreeformId];
      const maxZ = currentSection.elements.reduce((m, el) => Math.max(m, el.zIndex), 0);
      const iconEl = createFreeformElement('icon', maxZ + 1, { iconName, color, strokeWidth });
      commitDoc((prev) => {
        const sec = prev.freeformSections?.[existingFreeformId];
        if (!sec) return prev;
        return {
          ...prev,
          freeformSections: {
            ...(prev.freeformSections ?? {}),
            [existingFreeformId]: { ...sec, elements: [...sec.elements, iconEl] },
          },
        };
      });
      setActivePage(targetPage);
      setSelectedId(existingFreeformId);
      setSelectedFreeformElementId(iconEl.id);
      return;
    }

    const sectionId = `freeform-${Date.now().toString(36)}`;
    const baseSection = createDefaultFreeformSection(
      sectionId,
      locale === 'ru' ? 'Zero Block (Свободный холст)' : 'Zero Block Canvas',
    );
    const maxZ = baseSection.elements.reduce((m, el) => Math.max(m, el.zIndex), 0);
    const iconEl = createFreeformElement('icon', maxZ + 1, { iconName, color, strokeWidth });
    const sectionConfig = { ...baseSection, elements: [...baseSection.elements, iconEl] };
    commitDoc((prev) => {
      const withNode: StoreDocument = {
        ...prev,
        nodes: {
          ...prev.nodes,
          [sectionId]: {
            id: sectionId,
            name: sectionConfig.title,
            kind: 'freeform-section',
            scope: 'page',
            visible: true,
            locked: false,
            parentId: 'root-store',
            childrenIds: [],
          },
        },
        freeformSections: {
          ...(prev.freeformSections ?? {}),
          [sectionId]: sectionConfig,
        },
      };
      return mountNodeOnTargetPage(withNode, sectionId, targetPage);
    });
    setActivePage(targetPage);
    setSelectedId(sectionId);
    setSelectedFreeformElementId(iconEl.id);
  };

  const handleInsertSkuCard = (
    sku: ProductSku,
    preset: SmartCardPreset = 'marketplace',
    insertIndex?: number,
  ) => {
    const res = addCardFromSku(doc, sku, preset, insertIndex);
    commitDoc(() => res.doc);
    setSelectedId(res.newCardId);
    setSelectedFreeformElementId(null);
    setActivePage('home');
    showToast(locale === 'ru' ? `${sku.title} добавлен в сетку` : `Added ${sku.title} to grid`);
  };

  const handleDropSkuAtCard = (skuId: string, targetCardId?: string) => {
    const sku = catalog.find((item) => item.id === skuId);
    if (!sku) return;
    const gridChildren = doc.nodes['page-grid']?.childrenIds ?? [];
    const insertIdx = targetCardId
      ? Math.max(0, gridChildren.indexOf(targetCardId))
      : undefined;
    handleInsertSkuCard(sku, 'marketplace', insertIdx);
  };

  const handleBindSkuToSelected = (sku: ProductSku) => {
    const card = doc.cards[selectedId];
    if (!card) {
      handleInsertSkuCard(sku);
      return;
    }
    commitDoc((prev) => ({
      ...prev,
      cards: {
        ...prev.cards,
        [selectedId]: { ...prev.cards[selectedId], skuId: sku.id },
      },
      nodes: {
        ...prev.nodes,
        [selectedId]: { ...prev.nodes[selectedId], name: sku.title },
      },
    }));
    showToast(
      locale === 'ru' ? `Товар ${sku.sku} привязан к карточке` : `Bound ${sku.sku} to selected card`,
    );
  };

  const handleSwapCardSku = (cardId: string, nextSkuId: string) => {
    const sku = catalog.find((item) => item.id === nextSkuId);
    if (!sku || !doc.cards[cardId]) return;
    commitDoc((prev) => ({
      ...prev,
      cards: {
        ...prev.cards,
        [cardId]: { ...prev.cards[cardId], skuId: sku.id },
      },
      nodes: {
        ...prev.nodes,
        [cardId]: { ...prev.nodes[cardId], name: sku.title },
      },
    }));
    showToast(locale === 'ru' ? `Товар заменён на ${sku.title}` : `Swapped card SKU to ${sku.title}`);
  };

  const handleToggleWishlist = (skuId: string) => {
    const exists = wishlist.includes(skuId);
    setWishlist((prev) => (exists ? prev.filter((id) => id !== skuId) : [...prev, skuId]));
  };

  const handleApplyBlockTemplate = (templateId: string) => {
    if (templateId === 'blk-freeform') return handleInsertFreeformSection();
    if (templateId === 'blk-card') return handleInsertSkuCard(catalog[0], 'marketplace');
    if (templateId === 'blk-quick-order') {
      return handleInsertSkuCard(catalog[2] ?? catalog[0], 'quick-order');
    }
    if (templateId === 'blk-editorial-card') {
      return handleInsertSkuCard(catalog[1] ?? catalog[0], 'editorial');
    }
    if (templateId === 'blk-promo-ticker') {
      commitDoc((prev) => ({
        ...prev,
        nodes: {
          ...prev.nodes,
          'global-promo-ticker': { ...prev.nodes['global-promo-ticker'], visible: true },
        },
      }));
      setSelectedId('global-promo-ticker');
      return;
    }
    if (templateId === 'blk-trust-badges') {
      commitDoc((prev) => ({
        ...prev,
        nodes: {
          ...prev.nodes,
          'page-trust-badges': { ...prev.nodes['page-trust-badges'], visible: true },
        },
      }));
      setActivePage('home');
      setSelectedId('page-trust-badges');
      return;
    }
    if (templateId === 'blk-featured-collection') {
      commitDoc((prev) => ({
        ...prev,
        nodes: {
          ...prev.nodes,
          'page-featured-collection': {
            ...prev.nodes['page-featured-collection'],
            visible: true,
          },
        },
      }));
      setActivePage('home');
      setSelectedId('page-featured-collection');
      return;
    }

    const sectionPluginMap: Record<string, StorePlugin> = {
      'blk-testimonials': SYSTEM_TESTIMONIALS_GRID_PLUGIN,
      'blk-faq': SYSTEM_FAQ_ACCORDION_PLUGIN,
      'blk-flash-banner': SYSTEM_FLASH_BANNER_PLUGIN,
      'blk-lookbook': SYSTEM_LOOKBOOK_BANNER_PLUGIN,
      'blk-pricing-table': SYSTEM_PRICING_TABLE_PLUGIN,
      'blk-steps-timeline': SYSTEM_STEPS_TIMELINE_PLUGIN,
      'blk-lead-form': SYSTEM_LEAD_FORM_PLUGIN,
      'blk-interactive-map': SYSTEM_INTERACTIVE_MAP_PLUGIN,
      'blk-text-media-split': SYSTEM_TEXT_MEDIA_SPLIT_PLUGIN,
    };
    const matched = sectionPluginMap[templateId];
    if (matched) {
      const inserted = insertPluginOnActivePage(matched);
      commitDoc(() => inserted.nextDoc);
      setActivePage(inserted.targetPage);
      setSelectedId(inserted.nodeId);
      setSelectedFreeformElementId(null);
      showToast(locale === 'ru' ? `Добавлен блок «${matched.name}»` : `Added ${matched.name} section`);
    }
  };

  const handleDropBlockAtSectionIndex = (blockId: string, insertIndex: number) => {
    if (blockId === 'blk-freeform') return handleInsertFreeformSection(insertIndex);
    if (blockId === 'blk-card') return handleInsertSkuCard(catalog[0], 'marketplace');
    if (blockId === 'blk-quick-order') {
      return handleInsertSkuCard(catalog[2] ?? catalog[0], 'quick-order');
    }
    if (blockId === 'blk-editorial-card') {
      return handleInsertSkuCard(catalog[1] ?? catalog[0], 'editorial');
    }
    if (blockId === 'blk-promo-ticker') {
      commitDoc((prev) => insertSectionAt(prev, 'global-promo-ticker', insertIndex));
      setSelectedId('global-promo-ticker');
      return;
    }
    if (blockId === 'blk-trust-badges') {
      commitDoc((prev) => insertSectionAt(prev, 'page-trust-badges', insertIndex));
      setActivePage('home');
      setSelectedId('page-trust-badges');
      return;
    }
    if (blockId === 'blk-featured-collection') {
      commitDoc((prev) => insertSectionAt(prev, 'page-featured-collection', insertIndex));
      setActivePage('home');
      setSelectedId('page-featured-collection');
      return;
    }

    const sectionPluginMap: Record<string, StorePlugin> = {
      'blk-testimonials': SYSTEM_TESTIMONIALS_GRID_PLUGIN,
      'blk-faq': SYSTEM_FAQ_ACCORDION_PLUGIN,
      'blk-flash-banner': SYSTEM_FLASH_BANNER_PLUGIN,
      'blk-lookbook': SYSTEM_LOOKBOOK_BANNER_PLUGIN,
      'blk-pricing-table': SYSTEM_PRICING_TABLE_PLUGIN,
      'blk-steps-timeline': SYSTEM_STEPS_TIMELINE_PLUGIN,
      'blk-lead-form': SYSTEM_LEAD_FORM_PLUGIN,
      'blk-interactive-map': SYSTEM_INTERACTIVE_MAP_PLUGIN,
      'blk-text-media-split': SYSTEM_TEXT_MEDIA_SPLIT_PLUGIN,
    };
    const matched = sectionPluginMap[blockId];
    if (matched) {
      const inserted = insertPluginOnActivePage(matched, insertIndex);
      commitDoc(() => inserted.nextDoc);
      setActivePage(inserted.targetPage);
      setSelectedId(inserted.nodeId);
      setSelectedFreeformElementId(null);
    }
  };

  const handleApplyGlobalTokenColor = (swatch: ColorSwatch) => {
    const isLight = swatch.hex === '#F4F4F5' || swatch.hex === '#C6B9A6';
    commitDoc((prev) => ({
      ...prev,
      themeTokens: {
        ...prev.themeTokens,
        primaryAction: swatch.hex,
        primaryActionText: isLight ? '#18181B' : '#FFFFFF',
      },
    }));
    showToast(locale === 'ru' ? `Цвет ${swatch.name} применён` : `Applied ${swatch.name}`);
  };

  const handleUpdateThemeTokens = (patch: Partial<ThemeTokens>) => {
    commitDoc((prev) => ({ ...prev, themeTokens: { ...prev.themeTokens, ...patch } }));
  };

  const handleApplyThemePreset = (presetId: ThemePresetId) => {
    const preset = getThemePresetById(presetId);
    commitDoc((prev) => applyThemePresetToDocument(prev, presetId));
    showToast(
      locale === 'ru'
        ? `Дизайн-система «${preset.nameRu}» применена`
        : `Applied "${preset.name}" design system`,
    );
  };

  const handleApplyHeroImage = (imageUrl: string) => {
    commitDoc((prev) => ({ ...prev, hero: { ...prev.hero, heroImageUrl: imageUrl } }));
    setActivePage('home');
    setSelectedId('page-hero');
  };

  const handleApplyLookbookImage = (imageUrl: string) => {
    const existingLookbook = Object.values(doc.nodes).find(
      (n) => n.pluginId === 'sys-lookbook-banner',
    );
    if (existingLookbook) {
      commitDoc((prev) => ({
        ...prev,
        nodes: {
          ...prev.nodes,
          [existingLookbook.id]: {
            ...prev.nodes[existingLookbook.id],
            visible: true,
            pluginProps: { ...(prev.nodes[existingLookbook.id].pluginProps ?? {}), imageUrl },
          },
        },
      }));
      setActivePage('home');
      setSelectedId(existingLookbook.id);
    } else {
      const inserted = insertCustomPluginSection(doc, SYSTEM_LOOKBOOK_BANNER_PLUGIN);
      commitDoc(() => ({
        ...inserted.doc,
        nodes: {
          ...inserted.doc.nodes,
          [inserted.nodeId]: {
            ...inserted.doc.nodes[inserted.nodeId],
            pluginProps: {
              ...(inserted.doc.nodes[inserted.nodeId].pluginProps ?? {}),
              imageUrl,
            },
          },
        },
      }));
      setActivePage('home');
      setSelectedId(inserted.nodeId);
    }
  };

  const handleCopyCardStyle = (cardId: string) => {
    const card = doc.cards[cardId];
    if (!card) return;
    setCopiedCardStyle(extractCardStyleSnapshot(card));
    showToast(locale === 'ru' ? 'Стиль карточки скопирован' : 'Copied card style');
  };

  const handlePasteCardStyle = (cardId: string) => {
    const card = doc.cards[cardId];
    if (!card || !copiedCardStyle) return;
    commitDoc((prev) => ({
      ...prev,
      cards: {
        ...prev.cards,
        [cardId]: applyCardStyleSnapshot(prev.cards[cardId], copiedCardStyle),
      },
    }));
    showToast(locale === 'ru' ? 'Стиль карточки применён' : 'Pasted card style');
  };

  const handleSelectTemplate = async (mode: DigitalTemplateMode) => {
    if (!storeInfo) return;
    setTemplateSwitching(true);
    try {
      const res = await fetch('/builder/api/apply-template', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          slug: storeInfo.slug,
          templateId: mode,
          publishNow: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || `Failed to apply template (${res.status})`);
      }

      const nextDoc = migrateStoreDocument(data.doc);
      const nextCatalog =
        Array.isArray(data.catalog) && data.catalog.length > 0 ? data.catalog : catalog;
      setTemplateId(mode);
      setCatalog(nextCatalog);
      setIsPlaceholderCatalog(
        nextCatalog.length === 0 || nextCatalog.every((sku: ProductSku) => sku.isPlaceholder),
      );
      setHistory(createHistory(nextDoc));
      const firstCard = nextDoc.nodes['page-grid']?.childrenIds[0];
      setSelectedId(firstCard || 'page-grid');
      setSelectedFreeformElementId(null);
      setActivePage('home');
      setWizardOpen(false);
      if (!onboardingCompleted) {
        setOnboardingCompleted(true);
        setOnboardingTourActive(true);
      }
      showToast(
        locale === 'ru'
          ? `Шаблон «${mode}» применён поверх живого каталога`
          : `Applied "${mode}" template`,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to apply template');
    } finally {
      setTemplateSwitching(false);
    }
  };

  const handleQuickAiCopy = async () => {
    showToast(locale === 'ru' ? 'Улучшаем тексты и офферы...' : 'Upgrading copy & offers...');
    try {
      const response = await callUnifiedAi(
        {
          systemPrompt:
            'You are a digital goods conversion copywriter. Return strictly JSON with keys: headline, subtitle, ctaLabel, buttonLabel.',
          maxTokens: 600,
          messages: [
            {
              role: 'user',
              content: `Language: ${locale === 'ru' ? 'Russian' : 'English'}. Brand: ${doc.header.brandName}. Headline: "${doc.hero.headline}". Subtitle: "${doc.hero.subtitle}".`,
            },
          ],
        },
        byokConfig,
        { storeSlug: storeInfo?.slug },
      );
      const parsed = (response.json ?? extractJsonFromText(response.text)) as
        | { headline?: string; subtitle?: string; ctaLabel?: string; buttonLabel?: string }
        | undefined;
      if (parsed?.headline) {
        commitDoc((prev) => {
          const next = structuredClone(prev);
          next.hero.headline = parsed.headline || next.hero.headline;
          next.hero.subtitle = parsed.subtitle || next.hero.subtitle;
          next.hero.ctaLabel = parsed.ctaLabel || next.hero.ctaLabel;
          if (parsed.buttonLabel) {
            for (const cid of Object.keys(next.cards)) {
              next.cards[cid].buttonLabel = parsed.buttonLabel;
            }
          }
          return next;
        });
        showToast(locale === 'ru' ? 'AI обновил тексты и CTA' : 'AI upgraded Hero & CTA copy');
        return;
      }
      throw new Error('Invalid response');
    } catch (err) {
      if (isInsufficientCreditsError(err)) {
        setAiCreditsNotice(err.message);
        return;
      }
      commitDoc((prev) => applyAiCopyUpgradeFallback(prev, locale));
      showToast(locale === 'ru' ? 'Тексты и офферы улучшены' : 'Upgraded copy & offers');
    }
  };

  const handleQuickAiPalette = async () => {
    showToast(locale === 'ru' ? 'Подбираем гармоничную палитру...' : 'Harmonizing palette...');
    try {
      const response = await callUnifiedAi(
        {
          systemPrompt:
            'Pick a theme preset ID from: "swiss-minimal", "dark-tech", "soft-luxury", "high-contrast-brutalism". Return JSON: {"themePresetId": "..."}.',
          maxTokens: 200,
          messages: [
            {
              role: 'user',
              content: `Brand: ${doc.header.brandName}. Current: ${doc.themeTokens.themePresetId ?? 'swiss-minimal'}.`,
            },
          ],
        },
        byokConfig,
        { storeSlug: storeInfo?.slug },
      );
      const parsed = (response.json ?? extractJsonFromText(response.text)) as
        | { themePresetId?: ThemePresetId }
        | undefined;
      if (parsed?.themePresetId) {
        handleApplyThemePreset(parsed.themePresetId);
        return;
      }
      throw new Error('Invalid palette');
    } catch (err) {
      if (isInsufficientCreditsError(err)) {
        setAiCreditsNotice(err.message);
        return;
      }
      commitDoc((prev) => applyAiPaletteHarmonizeFallback(prev));
      showToast(locale === 'ru' ? 'Палитра обновлена' : 'Applied harmonized palette');
    }
  };

  const handleQuickAiStyleBlock = async () => {
    showToast(locale === 'ru' ? 'Собираем блок под ваш стиль...' : 'Generating style block...');
    try {
      const response = await callUnifiedAi(
        {
          systemPrompt:
            'Return strictly JSON for a clean Store Engine React plugin: {"name": string, "description": string, "sourceCode": string}. sourceCode must export default function Block({ props }) using useThemeTokens() and Tailwind classes.',
          maxTokens: 1600,
          messages: [
            {
              role: 'user',
              content: `Language: ${locale === 'ru' ? 'Russian' : 'English'}. Brand: ${doc.header.brandName}. Primary color: ${doc.themeTokens.primaryAction}.`,
            },
          ],
        },
        byokConfig,
        { storeSlug: storeInfo?.slug },
      );
      const parsed = (response.json ?? extractJsonFromText(response.text)) as
        | { name?: string; description?: string; sourceCode?: string }
        | undefined;
      if (parsed?.sourceCode && parsed.sourceCode.includes('export default')) {
        handleInstallGeneratedPlugin(
          {
            id: `ai-style-block-${Date.now().toString(36)}`,
            name: parsed.name || (locale === 'ru' ? 'AI Стиль-блок' : 'AI Style Block'),
            version: '1.0.0',
            author: 'AI Designer',
            description: parsed.description || 'Generated style-matched section.',
            category: 'Marketing',
            targetKind: 'section',
            basePluginId: null,
            isSystem: false,
            isPublic: false,
            propsSchema: [],
            sourceCode: parsed.sourceCode,
          },
          false,
        );
        return;
      }
      throw new Error('Invalid plugin');
    } catch (err) {
      if (isInsufficientCreditsError(err)) {
        setAiCreditsNotice(err.message);
        return;
      }
      handleInstallGeneratedPlugin(generateStyleMatchedFallbackPlugin(doc, locale), false);
    }
  };

  const handleAddCustomMedia = (asset: CustomMediaAsset) => {
    setCustomMedia((prev) => [asset, ...prev]);
    showToast(locale === 'ru' ? `${asset.name} добавлен` : `Added ${asset.name}`);
  };

  const handleApplyMediaToSelectedSku = (imageUrl: string) => {
    const targetSkuId = doc.cards[selectedId]?.skuId ?? catalog[0]?.id;
    if (!targetSkuId) return;
    setCatalog((prev) =>
      prev.map((sku) => (sku.id === targetSkuId ? { ...sku, customImageUrl: imageUrl } : sku)),
    );
    showToast(locale === 'ru' ? 'Обложка применена к товару' : 'Applied media to bound SKU');
  };

  const handleQuickOptimizeCard = (
    cardId: string,
    action: 'pin-top' | 'quick-buy' | 'enable-badge',
  ) => {
    if (action === 'pin-top') {
      commitDoc((prev) => moveCardNode(prev, cardId, 'top'));
      showToast(locale === 'ru' ? 'Карточка закреплена вверху' : 'Pinned card to top');
      return;
    }
    if (action === 'quick-buy') {
      commitDoc((prev) => ({
        ...prev,
        cards: {
          ...prev.cards,
          [cardId]: applySmartCardPreset(prev.cards[cardId], 'quick-order'),
        },
      }));
      return;
    }
    commitDoc((prev) => ({
      ...prev,
      cards: {
        ...prev.cards,
        [cardId]: { ...prev.cards[cardId], showSaleBadge: true },
      },
    }));
  };

  const handleAddToCart = (sku: ProductSku, size?: string, variantId?: string) => {
    const resolvedSize = size ?? sku.sizes[0] ?? 'License';
    setCart((prev) => {
      const existing = prev.find(
        (i) =>
          i.skuId === sku.id &&
          i.size === resolvedSize &&
          (i.variantId ?? '') === (variantId ?? ''),
      );
      if (existing) {
        return prev.map((i) =>
          i.skuId === sku.id &&
          i.size === resolvedSize &&
          (i.variantId ?? '') === (variantId ?? '')
            ? { ...i, quantity: i.quantity + 1 }
            : i,
        );
      }
      return [...prev, { skuId: sku.id, variantId, size: resolvedSize, quantity: 1 }];
    });
    showToast(locale === 'ru' ? `Добавлено: ${sku.title}` : `Added ${sku.title}`);
  };

  const handleUpdateCartQty = (skuId: string, size: string, delta: number, variantId?: string) => {
    setCart((prev) =>
      prev
        .map((i) =>
          i.skuId === skuId && i.size === size && (i.variantId ?? '') === (variantId ?? '')
            ? { ...i, quantity: i.quantity + delta }
            : i,
        )
        .filter((i) => i.quantity > 0),
    );
  };

  const handleRemoveCartItem = (skuId: string, size: string, variantId?: string) => {
    setCart((prev) =>
      prev.filter(
        (i) =>
          !(i.skuId === skuId && i.size === size && (i.variantId ?? '') === (variantId ?? '')),
      ),
    );
  };

  const handleLoadSnapshot = (id: string) => {
    const snap = snapshots.find((s) => s.id === id);
    if (!snap) return;
    const migrated = syncGridCardsWithCatalog(migrateStoreDocument(structuredClone(snap.doc)), catalog);
    commitDoc(() => migrated);
    setActiveSnapshotId(id);
  };

  const handleSaveNewSnapshot = (name: string) => {
    const newSnap: CampaignSnapshot = {
      id: `snap-${Date.now().toString(36)}`,
      name,
      updatedAt: new Date().toISOString().slice(0, 10),
      doc: structuredClone(doc),
    };
    setSnapshots((prev) => [newSnap, ...prev]);
    setActiveSnapshotId(newSnap.id);
    showToast(locale === 'ru' ? `Снимок «${name}» сохранён` : `Saved snapshot "${name}"`);
  };

  const handleImportCsvSkus = (imported: ProductSku[]) => {
    setCatalog((prev) => {
      const existingCodes = new Set(prev.map((s) => s.sku.toLowerCase()));
      const fresh = imported.filter((s) => !existingCodes.has(s.sku.toLowerCase()));
      return [...fresh, ...prev];
    });
    setIsPlaceholderCatalog(false);
    showToast(`Imported ${imported.length} digital items`);
  };

  const handleApplyHeroSuggestion = (
    heroSuggestion: AiMerchandisingAuditResult['heroSuggestion'],
  ) => {
    commitDoc((prev) => ({
      ...prev,
      hero: {
        ...prev.hero,
        headline: heroSuggestion.headline,
        subtitle: heroSuggestion.subtitle,
        ctaLabel: heroSuggestion.ctaLabel,
      },
    }));
  };

  const handleApplyCardRecommendation = (rec: AiAuditRecommendation) => {
    commitDoc((prev) => {
      let next = prev;
      const existingCard = next.cards[rec.cardId];
      if (existingCard) {
        let updatedCard = applySmartCardPreset(existingCard, rec.recommendedPreset);
        if (rec.enableBadge) updatedCard = { ...updatedCard, showSaleBadge: true };
        if (rec.replacementSkuId) {
          const replacement = catalog.find((s) => s.id === rec.replacementSkuId);
          if (replacement) updatedCard = { ...updatedCard, skuId: replacement.id };
        }
        next = { ...next, cards: { ...next.cards, [rec.cardId]: updatedCard } };
        if (rec.moveToTop) next = moveCardNode(next, rec.cardId, 'top');
      }
      return next;
    });
  };

  const handleApplyAllAudit = (auditResult: AiMerchandisingAuditResult) => {
    commitDoc((prev) => applyAiRecommendationsToDoc(prev, auditResult, catalog));
    showToast(locale === 'ru' ? 'Оптимизации применены' : 'Applied AI optimizations');
  };

  const handleCreateSnapshotFromAi = (auditResult: AiMerchandisingAuditResult) => {
    const optimizedDoc = applyAiRecommendationsToDoc(doc, auditResult, catalog);
    const aiSnap: CampaignSnapshot = {
      id: `snap-ai-${Date.now().toString(36)}`,
      name: `AI · ${new Date().toTimeString().slice(0, 5)}`,
      updatedAt: new Date().toISOString().slice(0, 10),
      doc: optimizedDoc,
    };
    setSnapshots((prev) => [aiSnap, ...prev]);
    setAbSnapshotAId(activeSnapshotId);
    setAbSnapshotBId(aiSnap.id);
    setSplitMode('ab');
    setSplitView(true);
    setActiveSnapshotId(aiSnap.id);
    commitDoc(() => optimizedDoc);
    setAiAuditOpen(false);
  };

  const handleUpdateWebhooks = (patch: Partial<WebhookConfig>) => {
    commitDoc((prev) => ({ ...prev, webhooks: { ...prev.webhooks, ...patch } }));
  };

  const handleOpenPluginIde = (pluginId: string, targetNodeId?: string) => {
    setIdeState({ pluginId, targetNodeId });
    setBottomDockTab('ide');
    setBottomDockOpen(true);
  };

  const handleCreateNewPlugin = () => {
    const blank = createBlankPluginTemplate(storeInfo?.name || 'Creator', storeInfo?.ownerId);
    setUserPlugins((prev) => [blank, ...prev]);
    const inserted = insertCustomPluginSection(doc, blank);
    commitDoc(() => inserted.doc);
    setActivePage('home');
    setSelectedId(inserted.nodeId);
    setIdeState({ pluginId: blank.id, targetNodeId: inserted.nodeId });
    setBottomDockTab('ide');
    setBottomDockOpen(true);
  };

  const handleForkPlugin = (pluginOrId: StorePlugin | string, targetNodeId?: string) => {
    const source = typeof pluginOrId === 'string' ? pluginRegistry[pluginOrId] : pluginOrId;
    if (!source) return;
    const forked = forkPlugin(source, storeInfo?.name || 'Creator', storeInfo?.ownerId);
    setUserPlugins((prev) => [forked, ...prev]);
    const resolvedTarget =
      targetNodeId || (doc.nodes[selectedId]?.pluginId === source.id ? selectedId : undefined);
    if (resolvedTarget && doc.cards[resolvedTarget]) {
      commitDoc((prev) => bindPluginToCardNode(prev, resolvedTarget, forked));
      setSelectedId(resolvedTarget);
    } else if (resolvedTarget && doc.nodes[resolvedTarget]) {
      commitDoc((prev) => ({
        ...prev,
        nodes: {
          ...prev.nodes,
          [resolvedTarget]: {
            ...prev.nodes[resolvedTarget],
            pluginId: forked.id,
            pluginProps: {
              ...extractDefaultPropsFromSchema(forked.propsSchema),
              ...(prev.nodes[resolvedTarget].pluginProps ?? {}),
            },
          },
        },
      }));
      setSelectedId(resolvedTarget);
    }
    setIdeState({ pluginId: forked.id, targetNodeId: resolvedTarget });
    setBottomDockTab('ide');
    setBottomDockOpen(true);
  };

  const handleUpdateSku = (skuId: string, patch: Partial<ProductSku>) => {
    setCatalog((prev) => prev.map((sku) => (sku.id === skuId ? { ...sku, ...patch } : sku)));
  };

  const handleAddSku = () => {
    const idx = catalog.length + 1;
    const newSku: ProductSku = {
      id: `sku-digital-${Date.now().toString(36)}`,
      sku: `DIG-${String(idx).padStart(3, '0')}`,
      title: locale === 'ru' ? `Цифровой товар ${idx}` : `Digital Product ${idx}`,
      category: 'Software',
      price: 29,
      stock: 999,
      badge: 'Instant Delivery',
      artworkId: 'digital-saas',
      sizes: ['License'],
      deliveryType: 'INSTANT_FILE',
      version: '1.0.0',
      analytics: { views: 100, addToCartRate: 12.0, revenue: 0 },
    };
    setCatalog((prev) => [newSku, ...prev]);
  };

  const handleDuplicateSku = (skuId: string) => {
    const src = catalog.find((s) => s.id === skuId);
    if (!src) return;
    setCatalog((prev) => [
      {
        ...structuredClone(src),
        id: `sku-copy-${Date.now().toString(36)}`,
        sku: `${src.sku}-COPY`,
        title: `${src.title} Copy`,
      },
      ...prev,
    ]);
  };

  const handleDeleteSku = (skuId: string) => {
    if (catalog.length <= 1) return;
    setCatalog((prev) => prev.filter((s) => s.id !== skuId));
  };

  const handleAddRule = (preset?: Omit<StoreAutomationRule, 'id'>) => {
    const newRule: StoreAutomationRule = preset
      ? { ...preset, id: `rule-${Date.now().toString(36)}` }
      : {
          id: `rule-${Date.now().toString(36)}`,
          name: locale === 'ru' ? 'Новое правило триггера' : 'New Store Rule',
          enabled: true,
          trigger: 'onCartTotalChanged',
          operator: 'gt',
          thresholdValue: '100',
          action: 'showPromoTicker',
          actionPayload: 'INSTANT DIGITAL DELIVERY · PROMO DIGITAL15',
        };
    commitDoc((prev) => ({
      ...prev,
      automationRules: [newRule, ...(prev.automationRules ?? [])],
    }));
  };

  const handleUpdateRule = (ruleId: string, patch: Partial<StoreAutomationRule>) => {
    commitDoc((prev) => ({
      ...prev,
      automationRules: (prev.automationRules ?? []).map((r) =>
        r.id === ruleId ? { ...r, ...patch } : r,
      ),
    }));
  };

  const handleDeleteRule = (ruleId: string) => {
    commitDoc((prev) => ({
      ...prev,
      automationRules: (prev.automationRules ?? []).filter((r) => r.id !== ruleId),
    }));
  };

  const handleSavePlugin = (updated: StorePlugin) => {
    circuitBreakerRef.current.resetPlugin(updated.id);
    const cleanUpdated: StorePlugin = { ...updated, reviewStatus: 'ok', manualReviewReason: undefined };
    setUserPlugins((prev) => {
      const exists = prev.some((p) => p.id === cleanUpdated.id);
      return exists ? prev.map((p) => (p.id === cleanUpdated.id ? cleanUpdated : p)) : [cleanUpdated, ...prev];
    });
    commitDoc((prev) => {
      let changed = false;
      const nextNodes = { ...prev.nodes };
      const defaults = extractDefaultPropsFromSchema(cleanUpdated.propsSchema);
      for (const [nid, node] of Object.entries(nextNodes)) {
        if (node.pluginId === cleanUpdated.id) {
          changed = true;
          nextNodes[nid] = {
            ...node,
            pluginProps: { ...defaults, ...(node.pluginProps ?? {}) },
          };
        }
      }
      return changed ? { ...prev, nodes: nextNodes } : prev;
    });
    showToast(locale === 'ru' ? `Плагин «${cleanUpdated.name}» сохранён` : `Saved "${cleanUpdated.name}"`);
  };

  const handleInstallMarketplacePlugin = (
    plugin: StorePlugin,
    insertIndex?: number,
    targetCardId?: string,
  ) => {
    setUserPlugins((prev) => (prev.some((p) => p.id === plugin.id) ? prev : [{ ...plugin }, ...prev]));
    if (plugin.targetKind === 'card') {
      const cardTarget = targetCardId || (doc.cards[selectedId] ? selectedId : undefined);
      if (cardTarget) {
        commitDoc((prev) => bindPluginToCardNode(prev, cardTarget, plugin));
        setActivePage('home');
        setSelectedId(cardTarget);
      } else {
        const res = addCardFromSku(doc, catalog[0], 'marketplace');
        commitDoc(() => bindPluginToCardNode(res.doc, res.newCardId, plugin));
        setActivePage('home');
        setSelectedId(res.newCardId);
      }
      return;
    }
    const inserted = insertPluginOnActivePage(plugin, insertIndex);
    commitDoc(() => inserted.nextDoc);
    setActivePage(inserted.targetPage);
    setSelectedId(inserted.nodeId);
    setSelectedFreeformElementId(null);
  };

  const handleDropPluginAtSectionIndex = (pluginId: string, insertIndex: number) => {
    const plugin = pluginRegistry[pluginId];
    if (plugin) handleInstallMarketplacePlugin(plugin, insertIndex);
  };

  const handleDropPluginAtCard = (pluginId: string, targetCardId: string) => {
    const plugin = pluginRegistry[pluginId];
    if (plugin) handleInstallMarketplacePlugin(plugin, undefined, targetCardId);
  };

  const handleUpgradeNodePlugin = (nodeId: string, latestPlugin: StorePlugin) => {
    setUserPlugins((prev) =>
      prev.some((p) => p.id === latestPlugin.id)
        ? prev.map((p) => (p.id === latestPlugin.id ? { ...latestPlugin } : p))
        : [{ ...latestPlugin }, ...prev],
    );
    commitDoc((prev) => {
      const node = prev.nodes[nodeId];
      if (!node) return prev;
      return {
        ...prev,
        nodes: {
          ...prev.nodes,
          [nodeId]: {
            ...node,
            pluginId: latestPlugin.id,
            pluginProps: {
              ...extractDefaultPropsFromSchema(latestPlugin.propsSchema),
              ...(node.pluginProps ?? {}),
            },
          },
        },
      };
    });
  };

  const handleInstallGeneratedPlugin = (plugin: StorePlugin, openIde = false) => {
    setUserPlugins((prev) =>
      prev.some((p) => p.id === plugin.id)
        ? prev.map((p) => (p.id === plugin.id ? plugin : p))
        : [plugin, ...prev],
    );
    const alreadyMountedNode = Object.values(doc.nodes).find((n) => n.pluginId === plugin.id);
    if (alreadyMountedNode) {
      handleSavePlugin(plugin);
      setSelectedId(alreadyMountedNode.id);
    } else if (plugin.targetKind === 'card') {
      const targetCard = doc.cards[selectedId] ? selectedId : doc.nodes['page-grid']?.childrenIds[0];
      if (targetCard) {
        commitDoc((prev) => bindPluginToCardNode(prev, targetCard, plugin));
        setActivePage('home');
        setSelectedId(targetCard);
      }
    } else {
      const inserted = insertCustomPluginSection(doc, plugin);
      commitDoc(() => inserted.doc);
      setActivePage('home');
      setSelectedId(inserted.nodeId);
    }
    if (openIde) {
      setIdeState({ pluginId: plugin.id });
      setBottomDockTab('ide');
      setBottomDockOpen(true);
    }
  };

  const handleApplyCroOptimization = (proposal: RsiAutoOptimizeProposal) => {
    handleApplyAllAudit(proposal.auditResult);
  };

  const handleSnapshotCroOptimization = (proposal: RsiAutoOptimizeProposal) => {
    handleCreateSnapshotFromAi(proposal.auditResult);
  };

  const handleResetWorkspace = () => {
    if (!storeInfo) return;
    const fresh = buildInitialStoreDoc(templateId, storeInfo, catalog);
    if (storeInfo.slug) {
      try {
        localStorage.removeItem(getWorkspaceStorageKey(storeInfo.slug));
      } catch {
        // ignore storage errors
      }
    }
    setUserPlugins([]);
    setIdeState(null);
    setHistory(createHistory(fresh));
    const firstCard = fresh.nodes['page-grid']?.childrenIds[0];
    setSelectedId(firstCard || 'page-grid');
    setActivePage('home');
    setBreakpoint('desktop');
    setSplitView(false);
    setCanvasMode('design');
    setZoom(1);
    showToast(locale === 'ru' ? 'Витрина сброшена к шаблону' : 'Reset storefront to template');
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${storeInfo?.slug || 'storefront'}-schema.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (bootstrapLoading) {
    return (
      <div className="h-screen w-screen bg-[#0E1014] text-zinc-100 flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-7 h-7 text-blue-400 animate-spin" />
        <div className="text-sm font-medium text-zinc-300">
          Loading ZenxusBay Store Engine 2.0...
        </div>
      </div>
    );
  }

  if (bootstrapError || !storeInfo) {
    const isAuthError = bootstrapError?.status === 401 || bootstrapError?.status === 403;
    return (
      <div className="h-screen w-screen bg-[#0E1014] text-zinc-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-[#161920] border border-white/12 rounded-2xl p-6 space-y-4 shadow-2xl">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
              {isAuthError ? (
                <Lock className="w-5 h-5 text-rose-400" />
              ) : (
                <AlertCircle className="w-5 h-5 text-amber-400" />
              )}
            </div>
            <div>
              <h1 className="text-sm font-bold text-white">
                {isAuthError ? 'Storefront Access Required' : 'Storefront Unavailable'}
              </h1>
              <p className="text-xs text-zinc-400 mt-0.5">
                {bootstrapError?.message || 'Unable to load store configuration.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            <a
              href="/vendor?tab=builder"
              className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-zinc-100 inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Vendor Dashboard</span>
            </a>
            {isAuthError && (
              <a
                href="/?auth=1"
                className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white"
              >
                Sign In to ZenxusBay
              </a>
            )}
          </div>
        </div>
      </div>
    );
  }

  const selectedCard = doc.cards[selectedId];
  const effectiveComplexity: EditorComplexity = isMobileViewport ? 'lite' : complexity;
  const effectiveSplitView = !isMobileViewport && effectiveComplexity === 'pro' && splitView;
  const effectiveBreakpoint: Breakpoint = isMobileViewport ? 'mobile' : breakpoint;
  const effectiveCanvasMode: CanvasMode =
    effectiveComplexity === 'pro' ? canvasMode : canvasMode === 'heatmap' ? 'design' : canvasMode;
  const effectiveViewportDoc = effectiveCanvasMode === 'preview' ? previewEvalResult.effectiveDoc : doc;
  const activeIdePlugin = ideState ? pluginRegistry[ideState.pluginId] ?? null : null;
  const leftWidthClass = workspaceLayout === 'plugin-dev' ? 'w-[228px]' : 'w-[252px]';
  const rightWidthClass = workspaceLayout === 'plugin-dev' ? 'w-[236px]' : 'w-[288px]';
  const liveProductCount = isPlaceholderCatalog ? 0 : catalog.length;

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0E1014] text-zinc-100 overflow-hidden">
      <TopBar
        storeSlug={storeInfo.slug}
        isMobileViewport={isMobileViewport}
        breakpoint={effectiveBreakpoint}
        onBreakpointChange={setBreakpoint}
        splitView={effectiveSplitView}
        splitMode={splitMode}
        onToggleSplitView={() => setSplitView((v) => !v)}
        onSplitModeChange={(mode) => {
          setSplitMode(mode);
          if (!splitView) setSplitView(true);
        }}
        canvasMode={effectiveCanvasMode}
        onCanvasModeChange={(m) => {
          setCanvasMode(m);
          if (isMobileViewport && m === 'preview') setMobilePane('canvas');
          if (m !== 'preview') setCartOpen(false);
        }}
        complexity={effectiveComplexity}
        onComplexityChange={handleComplexityChange}
        locale={locale}
        onLocaleChange={setLocale}
        syncStatus={syncStatus}
        showGuides={showGuides}
        onToggleGuides={() => setShowGuides((v) => !v)}
        canUndo={history.past.length > 0}
        canRedo={history.future.length > 0}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onResetWorkspace={handleResetWorkspace}
        onExportJson={handleExportJson}
        onOpenPublish={() => {
          if (isMobileViewport) {
            setMobilePane('publish');
          } else {
            setPublishOpen(true);
          }
        }}
        onShowShortcuts={() => setShortcutsOpen(true)}
        onOpenAiAudit={() => setAiAuditOpen(true)}
        onOpenCsvImport={() => setCsvImportOpen(true)}
        snapshots={snapshots}
        activeSnapshotId={activeSnapshotId}
        onLoadSnapshot={handleLoadSnapshot}
        onSaveNewSnapshot={handleSaveNewSnapshot}
        workspaceLayout={workspaceLayout}
        onWorkspaceLayoutChange={handleWorkspaceLayoutChange}
        leftSidebarCollapsed={leftSidebarCollapsed}
        rightSidebarCollapsed={rightSidebarCollapsed}
        bottomDockOpen={bottomDockOpen}
        onToggleLeftSidebar={() => setLeftSidebarCollapsed((v) => !v)}
        onToggleRightSidebar={() => setRightSidebarCollapsed((v) => !v)}
        onToggleBottomDock={() => setBottomDockOpen((v) => !v)}
        onOpenContentDrawer={() => setContentDrawerOpen(true)}
        onOpenByokSettings={() => setAiSettingsOpen(true)}
        onOpenNewProject={() => setWizardOpen(true)}
        onQuickAiCopy={() => void handleQuickAiCopy()}
        onQuickAiPalette={() => void handleQuickAiPalette()}
        onQuickAiStyleBlock={() => void handleQuickAiStyleBlock()}
        hasByokKey={Boolean(byokConfig.apiKey.trim())}
        pages={doc.pages}
        activePage={activePage}
        onPageChange={handlePageChange}
      />

      {isMobileViewport ? (
        <>
          <div className="flex-1 flex min-h-0 overflow-hidden" data-testid="mobile-builder-stage">
            {mobilePane === 'canvas' && (
              <StorefrontViewport
                doc={effectiveViewportDoc}
                catalog={catalog}
                selectedId={selectedId}
                selectedFreeformElementId={selectedFreeformElementId}
                breakpoint="mobile"
                splitView={false}
                splitMode={splitMode}
                snapshots={snapshots}
                abSnapshotAId={abSnapshotAId}
                abSnapshotBId={abSnapshotBId}
                activePage={activePage}
                pdpSkuId={pdpSkuId}
                complexity="lite"
                locale={locale}
                hoveredTokenType={hoveredTokenType}
                canvasMode={effectiveCanvasMode}
                activeInspectorState={activeInspectorState}
                zoom={1}
                showGuides={false}
                canUndo={history.past.length > 0}
                canRedo={history.future.length > 0}
                cart={cart}
                wishlist={wishlist}
                cartOpen={cartOpen}
                pluginRegistry={pluginRegistry}
                highlightedSectionIds={
                  effectiveCanvasMode === 'preview' ? previewEvalResult.highlightedSectionIds : []
                }
                appliedPromo={appliedPromo}
                copiedCardStyle={copiedCardStyle}
                onCopyCardStyle={handleCopyCardStyle}
                onPasteCardStyle={handlePasteCardStyle}
                onApplyPromo={(code) => setAppliedPromo(code)}
                onSelect={(id) => {
                  handleSelectNode(id);
                  if (id === 'page-hero' || doc.nodes[id]?.kind === 'hero') {
                    setMobilePane('properties');
                  }
                }}
                onSelectFreeformElement={setSelectedFreeformElementId}
                onPageChange={handlePageChange}
                onSelectPdpSku={(skuId) => {
                  setPdpSkuId(skuId);
                  setActivePage('pdp');
                }}
                onAbSnapshotAChange={setAbSnapshotAId}
                onAbSnapshotBChange={setAbSnapshotBId}
                onUpdateDoc={commitDoc}
                onDuplicateCard={handleDuplicateCard}
                onHideNode={(id) => {
                  commitDoc((prev) => toggleNodeVisibility(prev, id));
                  setSelectedId('page-grid');
                }}
                onMoveCard={handleMoveCard}
                onReorderCards={handleReorderCards}
                onReorderSection={handleReorderSection}
                onMoveSection={handleMoveSection}
                onDropBlockAtSectionIndex={handleDropBlockAtSectionIndex}
                onDropPluginAtSectionIndex={handleDropPluginAtSectionIndex}
                onDropPluginAtCard={handleDropPluginAtCard}
                onOpenPluginIde={handleOpenPluginIde}
                onForkPlugin={handleForkPlugin}
                onDropSkuAtCard={handleDropSkuAtCard}
                onSwapCardSku={handleSwapCardSku}
                onQuickOptimizeCard={handleQuickOptimizeCard}
                onDeleteCard={handleDeleteCard}
                onUndo={handleUndo}
                onRedo={handleRedo}
                onZoomChange={setZoom}
                onToggleGuides={() => setShowGuides((v) => !v)}
                onAddToCart={handleAddToCart}
                onToggleWishlist={handleToggleWishlist}
                onUpdateCartQty={handleUpdateCartQty}
                onRemoveCartItem={handleRemoveCartItem}
                onSetCartOpen={setCartOpen}
                onClearCart={() => setCart([])}
              />
            )}

            {mobilePane === 'sections' && (
              <div className="w-full h-full flex flex-col min-h-0 bg-[#161920]" data-testid="mobile-sections-pane">
                <div className="px-3 py-2.5 border-b border-white/[0.08] flex flex-wrap items-center gap-1.5 bg-[#12151B]">
                  <span className="text-[11px] font-semibold text-zinc-400 mr-1">
                    {locale === 'ru' ? 'Быстро добавить:' : 'Quick Add:'}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleInsertSkuCard(catalog[0])}
                    className="px-2.5 py-1 rounded bg-blue-600/25 border border-blue-500/40 text-blue-200 text-[11px] font-medium"
                  >
                    + {locale === 'ru' ? 'Товар' : 'Product'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplyBlockTemplate('blk-faq')}
                    className="px-2.5 py-1 rounded bg-white/5 border border-white/10 text-zinc-200 text-[11px] font-medium"
                  >
                    + FAQ
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplyBlockTemplate('blk-testimonials')}
                    className="px-2.5 py-1 rounded bg-white/5 border border-white/10 text-zinc-200 text-[11px] font-medium"
                  >
                    + {locale === 'ru' ? 'Отзывы' : 'Reviews'}
                  </button>
                </div>
                <HierarchyPanel
                  doc={doc}
                  selectedId={selectedId}
                  activePage={activePage}
                  complexity="lite"
                  locale={locale}
                  onSelect={(id) => {
                    handleSelectNode(id);
                    setMobilePane('canvas');
                  }}
                  onPageChange={handlePageChange}
                  onToggleVisibility={(id) => commitDoc((prev) => toggleNodeVisibility(prev, id))}
                  onToggleLock={(id) => commitDoc((prev) => toggleNodeLock(prev, id))}
                  onAddQuickCard={() => handleInsertSkuCard(catalog[0])}
                  onReorderSection={handleReorderSection}
                  onMoveSection={handleMoveSection}
                />
              </div>
            )}

            {mobilePane === 'properties' && (
              <InspectorPanel
                doc={doc}
                catalog={catalog}
                selectedId={selectedId}
                selectedFreeformElementId={selectedFreeformElementId}
                breakpoint="mobile"
                complexity="lite"
                locale={locale}
                activeState={activeInspectorState}
                pluginRegistry={pluginRegistry}
                marketplaceMap={marketplaceMap}
                onActiveStateChange={setActiveInspectorState}
                onSelect={handleSelectNode}
                onSelectFreeformElement={setSelectedFreeformElementId}
                onUpdateDoc={commitDoc}
                onOpenPluginIde={handleOpenPluginIde}
                onForkNodePlugin={(pid, nid) => handleForkPlugin(pid, nid)}
                onUpgradeNodePlugin={handleUpgradeNodePlugin}
                mobileFocusedMode={true}
                onMoveSection={handleMoveSection}
                onToggleSectionVisibility={(id) => commitDoc((prev) => toggleNodeVisibility(prev, id))}
                onOpenPublish={() => setMobilePane('publish')}
              />
            )}

            {mobilePane === 'publish' && (
              <PublishModal
                doc={doc}
                catalog={catalog}
                locale={locale}
                pluginRegistry={pluginRegistry}
                storeSlug={storeInfo.slug}
                customDomainName={storeInfo.customDomain}
                templateId={templateId}
                embedded={true}
                onPublished={() => {
                  showToast(locale === 'ru' ? 'Витрина опубликована в D1' : 'Storefront published');
                }}
                onUpdateWebhooks={handleUpdateWebhooks}
                onUpdateOgMeta={(patch) => commitDoc((prev) => ({ ...prev, ...patch }))}
                onClose={() => setMobilePane('canvas')}
              />
            )}
          </div>

          <nav
            aria-label="Mobile builder sections"
            data-testid="mobile-builder-tabs"
            className="h-14 bg-[#14171D] border-t border-white/[0.1] grid grid-cols-4 shrink-0 z-30"
          >
            {(
              [
                { id: 'canvas', label: locale === 'ru' ? 'Холст' : 'Canvas', icon: Eye },
                { id: 'sections', label: locale === 'ru' ? 'Секции' : 'Sections', icon: Layers },
                { id: 'properties', label: locale === 'ru' ? 'Свойства' : 'Properties', icon: SlidersHorizontal },
                { id: 'publish', label: locale === 'ru' ? 'Публикация' : 'Publish', icon: Rocket },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = mobilePane === id;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`mobile-tab-${id}`}
                  onClick={() => setMobilePane(id)}
                  className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                    active ? 'text-emerald-400 bg-white/[0.04]' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </>
      ) : (
        <>
          <div className="flex-1 flex min-h-0 overflow-hidden">
            {!leftSidebarCollapsed && (
              <aside className={`${leftWidthClass} border-r border-white/[0.08] flex flex-col shrink-0 min-h-0 bg-[#161920]`}>
                <HierarchyPanel
                  doc={doc}
                  selectedId={selectedId}
                  activePage={activePage}
                  complexity={effectiveComplexity}
                  locale={locale}
                  onSelect={handleSelectNode}
                  onPageChange={handlePageChange}
                  onCreatePage={handleCreatePage}
                  onDeletePage={handleDeletePage}
                  onToggleVisibility={(id) => commitDoc((prev) => toggleNodeVisibility(prev, id))}
                  onToggleLock={(id) => commitDoc((prev) => toggleNodeLock(prev, id))}
                  onAddQuickCard={() => handleInsertSkuCard(catalog[0])}
                  onReorderSection={handleReorderSection}
                  onMoveSection={handleMoveSection}
                />
            <AssetsPanel
              catalog={catalog}
              selectedCardSkuId={selectedCard?.skuId}
              themeTokens={doc.themeTokens}
              customMedia={customMedia}
              complexity={complexity}
              locale={locale}
              userPlugins={userPlugins}
              marketplacePlugins={marketplacePlugins}
              onInsertSkuCard={(sku) => handleInsertSkuCard(sku)}
              onBindSkuToSelected={handleBindSkuToSelected}
              onApplyBlockTemplate={handleApplyBlockTemplate}
              onApplyGlobalTokenColor={handleApplyGlobalTokenColor}
              onUpdateThemeTokens={handleUpdateThemeTokens}
              onAddCustomMedia={handleAddCustomMedia}
              onApplyMediaToSelectedSku={handleApplyMediaToSelectedSku}
              onOpenCsvImport={() => setCsvImportOpen(true)}
              onHoverToken={setHoveredTokenType}
              onCreateNewPlugin={handleCreateNewPlugin}
              onOpenPluginIde={(pluginId) => handleOpenPluginIde(pluginId)}
              onInstallMarketplacePlugin={(p) => handleInstallMarketplacePlugin(p)}
              onInsertPluginBlock={(p) => handleInstallMarketplacePlugin(p)}
              onOpenDataTable={() => {
                setBottomDockTab('data-table');
                setBottomDockOpen(true);
              }}
              onApplyHeroImage={handleApplyHeroImage}
              onApplyLookbookImage={handleApplyLookbookImage}
              onApplyThemePreset={handleApplyThemePreset}
              onInsertIconToFreeform={handleInsertIconToFreeform}
            />
          </aside>
        )}

        <StorefrontViewport
          doc={effectiveViewportDoc}
          catalog={catalog}
          selectedId={selectedId}
          selectedFreeformElementId={selectedFreeformElementId}
          breakpoint={breakpoint}
          splitView={splitView}
          splitMode={splitMode}
          snapshots={snapshots}
          abSnapshotAId={abSnapshotAId}
          abSnapshotBId={abSnapshotBId}
          activePage={activePage}
          pdpSkuId={pdpSkuId}
          complexity={complexity}
          locale={locale}
          hoveredTokenType={hoveredTokenType}
          canvasMode={canvasMode}
          activeInspectorState={activeInspectorState}
          zoom={zoom}
          showGuides={showGuides}
          canUndo={history.past.length > 0}
          canRedo={history.future.length > 0}
          cart={cart}
          wishlist={wishlist}
          cartOpen={cartOpen}
          pluginRegistry={pluginRegistry}
          highlightedSectionIds={
            canvasMode === 'preview' ? previewEvalResult.highlightedSectionIds : []
          }
          appliedPromo={appliedPromo}
          copiedCardStyle={copiedCardStyle}
          onCopyCardStyle={handleCopyCardStyle}
          onPasteCardStyle={handlePasteCardStyle}
          onApplyPromo={(code) => setAppliedPromo(code)}
          onSelect={handleSelectNode}
          onSelectFreeformElement={setSelectedFreeformElementId}
          onPageChange={handlePageChange}
          onSelectPdpSku={(skuId) => {
            setPdpSkuId(skuId);
            setActivePage('pdp');
            if (canvasMode !== 'preview') setSelectedId('pdp-template');
          }}
          onAbSnapshotAChange={setAbSnapshotAId}
          onAbSnapshotBChange={setAbSnapshotBId}
          onUpdateDoc={commitDoc}
          onDuplicateCard={handleDuplicateCard}
          onHideNode={(id) => {
            commitDoc((prev) => toggleNodeVisibility(prev, id));
            setSelectedId('page-grid');
          }}
          onMoveCard={handleMoveCard}
          onReorderCards={handleReorderCards}
          onReorderSection={handleReorderSection}
          onMoveSection={handleMoveSection}
          onDropBlockAtSectionIndex={handleDropBlockAtSectionIndex}
          onDropPluginAtSectionIndex={handleDropPluginAtSectionIndex}
          onDropPluginAtCard={handleDropPluginAtCard}
          onOpenPluginIde={handleOpenPluginIde}
          onForkPlugin={handleForkPlugin}
          onDropSkuAtCard={handleDropSkuAtCard}
          onSwapCardSku={handleSwapCardSku}
          onQuickOptimizeCard={handleQuickOptimizeCard}
          onDeleteCard={handleDeleteCard}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onZoomChange={setZoom}
          onToggleGuides={() => setShowGuides((v) => !v)}
          onAddToCart={handleAddToCart}
          onToggleWishlist={handleToggleWishlist}
          onUpdateCartQty={handleUpdateCartQty}
          onRemoveCartItem={handleRemoveCartItem}
          onSetCartOpen={setCartOpen}
          onClearCart={() => setCart([])}
        />

        {!rightSidebarCollapsed && (
          <InspectorPanel
            doc={doc}
            catalog={catalog}
            selectedId={selectedId}
            selectedFreeformElementId={selectedFreeformElementId}
            breakpoint={breakpoint}
            complexity={complexity}
            locale={locale}
            activeState={activeInspectorState}
            pluginRegistry={pluginRegistry}
            marketplaceMap={marketplaceMap}
            widthClass={rightWidthClass}
            onActiveStateChange={setActiveInspectorState}
            onSelect={handleSelectNode}
            onSelectFreeformElement={setSelectedFreeformElementId}
            onUpdateDoc={commitDoc}
            onOpenPluginIde={handleOpenPluginIde}
            onForkNodePlugin={(pid, nid) => handleForkPlugin(pid, nid)}
            onUpgradeNodePlugin={handleUpgradeNodePlugin}
          />
        )}
      </div>

        {effectiveComplexity === 'pro' && (
          <BottomDockPanel
            open={bottomDockOpen}
            activeTab={bottomDockTab}
            height={bottomDockHeight}
            locale={locale}
            complexity={effectiveComplexity}
            activePlugin={activeIdePlugin}
            availablePlugins={Object.values(pluginRegistry)}
            ideFullscreen={ideFullscreen}
            onToggleOpen={() => setBottomDockOpen((v) => !v)}
            onSelectTab={(tab) => setBottomDockTab(tab)}
            onHeightChange={setBottomDockHeight}
            onToggleIdeFullscreen={() => setIdeFullscreen((v) => !v)}
            onOpenPluginIde={(pluginId) => handleOpenPluginIde(pluginId)}
            onCreateNewPlugin={handleCreateNewPlugin}
            onCloseIdePlugin={() => {
              setIdeFullscreen(false);
              setIdeState(null);
            }}
            onSavePlugin={handleSavePlugin}
            onForkPlugin={(source) => handleForkPlugin(source, ideState?.targetNodeId)}
            catalog={catalog}
            isPlaceholderCatalog={isPlaceholderCatalog}
            onUpdateSku={handleUpdateSku}
            onAddSku={handleAddSku}
            onDuplicateSku={handleDuplicateSku}
            onDeleteSku={handleDeleteSku}
            onOpenCsvImport={() => setCsvImportOpen(true)}
            automationRules={doc.automationRules ?? []}
            triggeredRuleIds={previewEvalResult.triggeredRuleIds}
            onAddRule={handleAddRule}
            onUpdateRule={handleUpdateRule}
            onDeleteRule={handleDeleteRule}
            doc={doc}
            byokConfig={byokConfig}
            rsiMemory={rsiMemory}
            userPlugins={userPlugins}
            onUpdateRsiMemory={setRsiMemory}
            onInstallGeneratedPlugin={handleInstallGeneratedPlugin}
            onApplyCroOptimization={handleApplyCroOptimization}
            onSnapshotCroOptimization={handleSnapshotCroOptimization}
            onOpenByokSettings={() => setAiSettingsOpen(true)}
            onQuickAiCopy={handleQuickAiCopy}
            onQuickAiPalette={handleQuickAiPalette}
            onQuickAiStyleBlock={handleQuickAiStyleBlock}
          />
        )}
        </>
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-14 right-4 bg-[#1B2029] border border-white/15 text-zinc-100 px-3 py-1.5 rounded-md shadow-xl text-xs font-medium z-40"
        >
          {toast}
        </div>
      )}

      {aiCreditsNotice && (
        <div
          role="alertdialog"
          aria-label={locale === 'ru' ? 'Требуются AI-кредиты' : 'AI Credits Required'}
          data-testid="ai-credits-402-banner"
          className="fixed top-14 right-4 left-4 sm:left-auto sm:w-96 bg-[#1B2029] border border-amber-500/40 text-zinc-100 p-3.5 rounded-xl shadow-2xl z-50 space-y-2.5"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="text-xs font-semibold text-amber-200">
              {locale === 'ru' ? 'Недостаточно AI-кредитов' : 'Insufficient AI Credits'}
            </div>
            <button
              type="button"
              aria-label="Dismiss AI credit prompt"
              onClick={() => setAiCreditsNotice(null)}
              className="text-zinc-400 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-[11px] text-zinc-300 leading-relaxed">{aiCreditsNotice}</p>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/vendor?tab=payouts"
              className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-[11px] font-semibold"
            >
              {locale === 'ru' ? 'Пополнить кредиты' : 'Top Up Credits'}
            </a>
            <button
              type="button"
              onClick={() => {
                setAiCreditsNotice(null);
                setAiSettingsOpen(true);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-zinc-100 text-[11px] font-medium"
            >
              {locale === 'ru' ? 'Настроить BYOK' : 'Configure BYOK'}
            </button>
          </div>
        </div>
      )}

      <ContentDrawerModal
        open={contentDrawerOpen}
        locale={locale}
        catalog={catalog}
        customMedia={customMedia}
        userPlugins={userPlugins}
        marketplacePlugins={marketplacePlugins}
        onClose={() => setContentDrawerOpen(false)}
        onInsertSkuCard={handleInsertSkuCard}
        onInstallPlugin={(plugin) => handleInstallMarketplacePlugin(plugin)}
        onOpenPluginIde={(pluginId) => handleOpenPluginIde(pluginId)}
        onOpenDataTable={() => {
          setBottomDockTab('data-table');
          setBottomDockOpen(true);
        }}
        onApplyMediaToSelectedSku={handleApplyMediaToSelectedSku}
      />

      <NewStoreWizardModal
        open={wizardOpen}
        locale={locale}
        currentTemplateId={templateId}
        switching={templateSwitching}
        liveProductCount={liveProductCount}
        onSelectTemplate={(mode) => setPendingTemplateMode(mode)}
        onClose={() => {
          const shouldShowTour = !onboardingCompleted;
          setOnboardingCompleted(true);
          setWizardOpen(false);
          if (shouldShowTour) setOnboardingTourActive(true);
        }}
      />

      {pendingTemplateMode && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={locale === 'ru' ? 'Подтверждение смены шаблона' : 'Confirm Template Switch'}
          onClick={() => !templateSwitching && setPendingTemplateMode(null)}
          className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#161920] border border-white/15 rounded-2xl p-5 shadow-2xl space-y-4"
          >
            <div className="space-y-1.5">
              <h3 className="text-sm font-semibold text-white">
                {locale === 'ru'
                  ? 'Переключить шаблон оформления?'
                  : 'Overwrite current layout with template?'}
              </h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                {locale === 'ru'
                  ? 'Текущий макет и секции будут заменены выбранным шаблоном. Живые цифровые товары продавца в D1 останутся нетронутыми.'
                  : 'Your current layout and sections will be replaced by the selected template. Your live digital products in D1 will remain intact.'}
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={templateSwitching}
                onClick={() => setPendingTemplateMode(null)}
                className="px-3.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-medium text-zinc-300"
              >
                {locale === 'ru' ? 'Отмена' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={templateSwitching}
                onClick={() => {
                  const chosen = pendingTemplateMode;
                  setPendingTemplateMode(null);
                  if (chosen) void handleSelectTemplate(chosen);
                }}
                className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white inline-flex items-center gap-1.5"
              >
                {templateSwitching && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{locale === 'ru' ? 'Применить шаблон' : 'Apply Template'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <OnboardingTour
        open={onboardingTourActive}
        locale={locale}
        onFinish={() => setOnboardingTourActive(false)}
      />

      {publishOpen && !isMobileViewport && (
        <PublishModal
          doc={doc}
          catalog={catalog}
          locale={locale}
          pluginRegistry={pluginRegistry}
          storeSlug={storeInfo.slug}
          customDomainName={storeInfo.customDomain}
          templateId={templateId}
          onPublished={() => {
            showToast(locale === 'ru' ? 'Витрина опубликована в D1' : 'Storefront published');
          }}
          onUpdateWebhooks={handleUpdateWebhooks}
          onUpdateOgMeta={(patch) => commitDoc((prev) => ({ ...prev, ...patch }))}
          onClose={() => setPublishOpen(false)}
        />
      )}

      {aiAuditOpen && (
        <AiAuditModal
          doc={doc}
          catalog={catalog}
          locale={locale}
          byokConfig={byokConfig}
          onOpenAiSettings={() => {
            setAiAuditOpen(false);
            setAiSettingsOpen(true);
          }}
          onClose={() => setAiAuditOpen(false)}
          onApplyHeroSuggestion={handleApplyHeroSuggestion}
          onApplyCardRecommendation={handleApplyCardRecommendation}
          onApplyAll={handleApplyAllAudit}
          onCreateSnapshotFromAi={handleCreateSnapshotFromAi}
        />
      )}

      {aiSettingsOpen && (
        <AiProviderSettingsModal
          config={byokConfig}
          locale={locale}
          onChangeConfig={setByokConfig}
          onClose={() => setAiSettingsOpen(false)}
        />
      )}

      {csvImportOpen && (
        <CsvImportModal
          locale={locale}
          onImport={handleImportCsvSkus}
          onClose={() => setCsvImportOpen(false)}
        />
      )}

      {shortcutsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={tr(locale, 'shortcuts')}
          onClick={() => setShortcutsOpen(false)}
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-[#161920] border border-white/12 rounded-xl shadow-2xl overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between">
              <h2 className="text-xs font-semibold text-white">{tr(locale, 'shortcuts')}</h2>
              <button
                type="button"
                aria-label="Close shortcuts"
                onClick={() => setShortcutsOpen(false)}
                className="p-1 rounded text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-2 text-xs">
              {(locale === 'ru'
                ? [
                    ['Контент-дравер', 'Ctrl+Space'],
                    ['Лог событий', 'Ctrl+~'],
                    ['Левая панель', 'Ctrl+B'],
                    ['Инспектор', 'Ctrl+I'],
                    ['Чистый холст', 'Ctrl+Shift+F'],
                    ['Отменить правку', '⌘Z / Ctrl+Z'],
                    ['Повторить правку', '⇧⌘Z / Ctrl+Shift+Z'],
                    ['Дублировать карточку', '⌘D / Ctrl+D'],
                    ['Удалить карточку', 'Del / Backspace'],
                    ['Править текст на холсте', 'Двойной клик'],
                  ]
                : [
                    ['Content Drawer', 'Ctrl+Space'],
                    ['Output Log Dock', 'Ctrl+~'],
                    ['Toggle Left Panel', 'Ctrl+B'],
                    ['Toggle Inspector', 'Ctrl+I'],
                    ['Clean Canvas Mode', 'Ctrl+Shift+F'],
                    ['Undo last edit', '⌘Z / Ctrl+Z'],
                    ['Redo edit', '⇧⌘Z / Ctrl+Shift+Z'],
                    ['Duplicate card', '⌘D / Ctrl+D'],
                    ['Delete card', 'Del / Backspace'],
                    ['Edit text inline', 'Double Click'],
                  ]
              ).map(([label, key]) => (
                <div key={label} className="flex items-center justify-between">
                  <span className="text-zinc-300">{label}</span>
                  <kbd className="px-2 py-0.5 rounded bg-[#0D0F13] border border-white/10 font-mono text-[11px] text-zinc-200">
                    {key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

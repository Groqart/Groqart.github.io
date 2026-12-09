import React, { useEffect, useState } from 'react';
import {
  Box,
  Check,
  Code2,
  Database,
  Download,
  GitFork,
  Globe,
  Image as ImageIcon,
  Layers,
  Palette,
  Plus,
  Puzzle,
  Search,
  Sparkles,
  Table2,
  Upload,
} from 'lucide-react';
import {
  AssetTab,
  ColorSwatch,
  CustomMediaAsset,
  EditorComplexity,
  Locale,
  MotionPreset,
  ProductSku,
  StorePlugin,
  ThemePresetId,
  ThemeTokens,
  TokenHighlightType,
} from '../engine/types';
import { COLOR_SWATCHES, UI_BLOCK_TEMPLATES } from '../engine/initialData';
import {
  STOCK_MEDIA_LIBRARY,
  STOCK_MEDIA_TAGS,
  StockMediaTag,
  THEME_PRESETS,
} from '../engine/presets';
import { getAuthHeaders } from '../engine/aiProviderClient';
import { ICON_CATALOG } from '../utils/iconCatalog';
import { ProductIllustration } from './ProductIllustration';
import { tr } from '../i18n/translations';

interface AssetsPanelProps {
  catalog: ProductSku[];
  selectedCardSkuId?: string;
  themeTokens: ThemeTokens;
  customMedia: CustomMediaAsset[];
  complexity?: EditorComplexity;
  locale: Locale;
  userPlugins: StorePlugin[];
  marketplacePlugins: StorePlugin[];
  marketplaceLoading?: boolean;
  onInsertSkuCard: (sku: ProductSku) => void;
  onBindSkuToSelected: (sku: ProductSku) => void;
  onApplyBlockTemplate: (templateId: string) => void;
  onApplyGlobalTokenColor: (swatch: ColorSwatch) => void;
  onUpdateThemeTokens: (patch: Partial<ThemeTokens>) => void;
  onAddCustomMedia: (asset: CustomMediaAsset) => void;
  onApplyMediaToSelectedSku: (imageUrl: string) => void;
  onOpenCsvImport: () => void;
  onHoverToken: (type: TokenHighlightType) => void;
  onCreateNewPlugin: () => void;
  onOpenPluginIde: (pluginId: string) => void;
  onInstallMarketplacePlugin: (plugin: StorePlugin) => void;
  onInsertPluginBlock: (plugin: StorePlugin) => void;
  onOpenDataTable: () => void;
  onApplyHeroImage?: (url: string) => void;
  onApplyLookbookImage?: (url: string) => void;
  onApplyThemePreset?: (presetId: ThemePresetId) => void;
  onInsertIconToFreeform?: (iconName: string, color: string, strokeWidth: number) => void;
}

export const AssetsPanel: React.FC<AssetsPanelProps> = ({
  catalog,
  selectedCardSkuId,
  themeTokens,
  customMedia,
  complexity = 'pro',
  locale,
  userPlugins,
  marketplacePlugins,
  marketplaceLoading,
  onInsertSkuCard,
  onBindSkuToSelected,
  onApplyBlockTemplate,
  onApplyGlobalTokenColor,
  onUpdateThemeTokens,
  onAddCustomMedia,
  onApplyMediaToSelectedSku,
  onOpenCsvImport,
  onHoverToken,
  onCreateNewPlugin,
  onOpenPluginIde,
  onInstallMarketplacePlugin,
  onInsertPluginBlock,
  onOpenDataTable,
  onApplyHeroImage,
  onApplyLookbookImage,
  onApplyThemePreset,
  onInsertIconToFreeform,
}) => {
  const [activeTab, setActiveTab] = useState<AssetTab>('catalog');
  const [search, setSearch] = useState('');
  const [pluginSearch, setPluginSearch] = useState('');
  const [pluginCategory, setPluginCategory] = useState<string>('All');
  const [mediaSubTab, setMediaSubTab] = useState<'presets' | 'photobank' | 'uploads'>('photobank');
  const [photoTag, setPhotoTag] = useState<'All' | StockMediaTag>('All');
  const [photoQuery, setPhotoQuery] = useState('');
  const [remotePhotos, setRemotePhotos] = useState<
    Array<{ id: string; title: string; titleRu?: string; url: string; tags: string[] }>
  >([]);
  const [photoSearching, setPhotoSearching] = useState(false);
  const [customUrlInput, setCustomUrlInput] = useState('');
  const [iconQuery, setIconQuery] = useState('');
  const [iconColor, setIconColor] = useState('#2563EB');
  const [iconStrokeWidth, setIconStrokeWidth] = useState(1.8);

  const isLite = complexity === 'lite';

  useEffect(() => {
    const q = photoQuery.trim();
    if (!q) {
      setRemotePhotos([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setPhotoSearching(true);
      try {
        const res = await fetch(`/builder/api/media/stock-search?q=${encodeURIComponent(q)}`, {
          headers: getAuthHeaders(),
        });
        if (res.ok && !cancelled) {
          const data = (await res.json()) as {
            items?: Array<{ id: string; title: string; titleRu?: string; url: string; tags: string[] }>;
          };
          if (Array.isArray(data.items)) {
            setRemotePhotos(data.items);
          }
        }
      } catch {
        // fallback to local STOCK_MEDIA_LIBRARY
      } finally {
        if (!cancelled) setPhotoSearching(false);
      }
    }, 260);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [photoQuery]);

  const tabs: { id: AssetTab; label: string; icon: React.ReactNode }[] = [
    { id: 'blocks', label: tr(locale, 'blocks'), icon: <Box className="w-3 h-3 shrink-0" /> },
    {
      id: 'catalog',
      label: isLite ? tr(locale, 'liteProduct') : tr(locale, 'catalog'),
      icon: <Database className="w-3 h-3 shrink-0" />,
    },
    { id: 'media', label: tr(locale, 'media'), icon: <ImageIcon className="w-3 h-3 shrink-0" /> },
    { id: 'icons', label: tr(locale, 'icons'), icon: <Sparkles className="w-3 h-3 shrink-0" /> },
    { id: 'styles', label: tr(locale, 'styles'), icon: <Palette className="w-3 h-3 shrink-0" /> },
  ];

  const filteredSkus = catalog.filter(
    (s) =>
      s.title.toLowerCase().includes(search.toLowerCase()) ||
      s.sku.toLowerCase().includes(search.toLowerCase()) ||
      s.category.toLowerCase().includes(search.toLowerCase()),
  );

  const handleFileUpload = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    Array.from(files).forEach((file) => {
      if (!file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          onAddCustomMedia({
            id: `media-${Date.now().toString(36)}`,
            name: file.name,
            url: reader.result,
          });
          setMediaSubTab('uploads');
        }
      };
      reader.readAsDataURL(file);
    });
  };

  return (
    <section
      aria-label="Store assets and catalog library"
      className="flex flex-col bg-[#161920] h-[340px] shrink-0"
    >
      <div className="px-3 py-2 border-b border-white/[0.07] flex items-center justify-between">
        <h2 className="text-xs font-semibold text-zinc-200 tracking-wide">
          {tr(locale, 'storeLibrary')}
        </h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenCsvImport}
            title="Import catalog CSV"
            className="text-[10px] font-medium text-blue-400 hover:text-blue-300 flex items-center gap-1"
          >
            <Upload className="w-3 h-3" />
            <span>CSV</span>
          </button>
          <span className="text-[11px] text-zinc-500 font-mono tabular-nums">
            {catalog.length} SKUs
          </span>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Store library categories"
        className="grid grid-cols-5 border-b border-white/[0.07] bg-[#12151B]"
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`assets-tab-${tab.id}`}
              onClick={() => {
                setActiveTab(tab.id);
                if (tab.id !== 'styles') onHoverToken(null);
              }}
              className={`py-1.5 px-0.5 text-[9.5px] leading-tight font-medium flex flex-col items-center justify-center gap-0.5 border-b-2 transition-colors ${
                active
                  ? 'border-blue-500 text-white bg-white/[0.03]'
                  : 'border-transparent text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {tab.icon}
              <span className="truncate max-w-full">{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div className="flex-1 overflow-y-auto p-2.5">
        {activeTab === 'catalog' && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={tr(locale, 'searchCatalogPlaceholder')}
                  aria-label="Search SKU or product"
                  className="w-full bg-[#0E1014] border border-white/[0.08] rounded-md pl-8 pr-2.5 py-1 text-xs text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500/60"
                />
              </div>
              <button
                type="button"
                data-testid="catalog-open-data-table-btn"
                onClick={onOpenDataTable}
                title={tr(locale, 'openDataTableBtn')}
                className="px-2 py-1 rounded-md bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/35 text-sky-200 text-[11px] font-medium flex items-center gap-1 shrink-0 whitespace-nowrap"
              >
                <Table2 className="w-3 h-3" />
                <span>{tr(locale, 'openDataTableBtn')}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {filteredSkus.map((sku) => {
                const isBoundToSelected = selectedCardSkuId === sku.id;
                return (
                  <div
                    key={sku.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('application/store-sku-id', sku.id);
                      e.dataTransfer.effectAllowed = 'copy';
                    }}
                    className={`group rounded-md border p-1.5 bg-[#0F1217] transition-colors cursor-grab active:cursor-grabbing ${
                      isBoundToSelected
                        ? 'border-violet-500/60 bg-violet-500/5'
                        : 'border-white/[0.08] hover:border-white/20'
                    }`}
                  >
                    <div className="h-14 rounded bg-zinc-100 flex items-center justify-center p-1 mb-1.5 relative overflow-hidden">
                      {sku.customImageUrl ? (
                        <img
                          src={sku.customImageUrl}
                          alt={sku.title}
                          referrerPolicy="no-referrer"
                          className="max-h-full w-auto object-contain"
                        />
                      ) : (
                        <ProductIllustration artworkId={sku.artworkId} className="h-12 w-auto" />
                      )}
                      <button
                        type="button"
                        onClick={() => onInsertSkuCard(sku)}
                        title={`Add ${sku.title} card to grid`}
                        aria-label={`Add ${sku.title} to grid`}
                        className="absolute top-1 right-1 w-5 h-5 rounded bg-zinc-900/80 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 hover:bg-blue-600 transition-opacity"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      {sku.isPlaceholder && (
                        <span className="absolute bottom-1 left-1 px-1 py-0.2 bg-blue-600 text-white text-[8px] font-semibold rounded">
                          DEMO
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-medium text-zinc-200 truncate">
                      {sku.title}
                    </div>
                    <div className="flex items-center justify-between mt-0.5 text-[10px]">
                      <span className="font-mono tabular-nums text-zinc-400">
                        ${sku.price.toFixed(2)}
                      </span>
                      {selectedCardSkuId ? (
                        <button
                          type="button"
                          onClick={() => onBindSkuToSelected(sku)}
                          className={`text-[10px] font-medium transition-colors ${
                            isBoundToSelected
                              ? 'text-violet-400'
                              : 'text-blue-400 hover:text-blue-300'
                          }`}
                        >
                          {isBoundToSelected ? tr(locale, 'boundBtn') : tr(locale, 'bindBtn')}
                        </button>
                      ) : (
                        <span className="text-zinc-500 font-mono truncate max-w-[70px]">
                          {sku.deliveryType === 'LICENSE_KEY' ? 'Key' : 'Instant'}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'blocks' && (
          <div className="space-y-3">
            {!isLite && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="create-new-plugin-btn"
                  onClick={onCreateNewPlugin}
                  className="flex-1 py-1.5 px-2.5 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Code2 className="w-3.5 h-3.5" />
                  <span>{tr(locale, 'newPluginBtn')}</span>
                </button>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="relative">
                <Search className="w-3 h-3 text-zinc-500 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  data-testid="blocks-search-input"
                  value={pluginSearch}
                  onChange={(e) => setPluginSearch(e.target.value)}
                  placeholder={tr(locale, 'searchPluginsPlaceholder')}
                  className="w-full bg-[#0E1014] border border-white/[0.08] rounded pl-7 pr-2 py-1 text-[11px] text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500/60"
                />
              </div>
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                {['All', 'Marketing', 'Catalog', 'Social Proof', 'Merchandising', 'Custom'].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setPluginCategory(cat)}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-medium whitespace-nowrap transition-colors ${
                      pluginCategory === cat
                        ? 'bg-blue-600/25 text-blue-300 border border-blue-500/35'
                        : 'bg-[#0E1014] text-zinc-400 border border-white/[0.06] hover:text-zinc-200'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-0.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  {tr(locale, 'systemBlocksSection')}
                </span>
                <span className="text-[10px] text-zinc-600">{tr(locale, 'dragBlockHint').split(' ')[0]}</span>
              </div>
              {UI_BLOCK_TEMPLATES.filter((blk) =>
                !pluginSearch.trim() ||
                blk.name.toLowerCase().includes(pluginSearch.toLowerCase()) ||
                blk.subtitle.toLowerCase().includes(pluginSearch.toLowerCase()),
              ).map((blk) => {
                const blockNameRu: Record<string, { name: string; sub: string }> = {
                  'blk-card': { name: 'Карточка товара', sub: 'Цифровой товар + кнопка покупки' },
                  'blk-quick-order': { name: 'Быстрая покупка', sub: 'Лицензия + моментальный чекаут' },
                  'blk-editorial-card': { name: 'Эдиториал 3:4', sub: 'Превью-обложка + hover CTA' },
                  'blk-promo-ticker': { name: 'Промо-строка', sub: 'Бегущая строка акций' },
                  'blk-trust-badges': { name: 'Преимущества', sub: 'Мгновенная выдача и защита (3 кол.)' },
                  'blk-featured-collection': { name: 'Избранная подборка', sub: 'Закрепленные релизы' },
                  'blk-testimonials': { name: 'Отзывы покупателей', sub: 'Сетка 3 карточек с рейтингом' },
                  'blk-faq': { name: 'FAQ Аккордеон', sub: 'Вопросы по лицензиям и выдаче' },
                  'blk-flash-banner': { name: 'Таймер акции', sub: 'Обратный отсчёт + кнопка CTA' },
                  'blk-lookbook': { name: 'Витрина / Галерея', sub: 'Имиджевый блок с обложкой' },
                  'blk-freeform': { name: 'Zero Block (Холст)', sub: 'Свободные слои и Auto Scale' },
                  'blk-pricing-table': { name: 'Тарифы и лицензии', sub: 'Сравнение 3 планов доступа' },
                  'blk-steps-timeline': { name: 'Этапы запуска', sub: 'Таймлайн 4 шагов интеграции' },
                  'blk-lead-form': { name: 'Форма запроса', sub: 'Захват контакта (превью)' },
                  'blk-interactive-map': { name: 'Контакты и поддержка', sub: 'Каналы поддержки и документация' },
                  'blk-text-media-split': { name: 'Текст + Медиа 50/50', sub: 'Редакционный блок о продукте' },
                };
                const displayName = locale === 'ru' ? blockNameRu[blk.id]?.name ?? blk.name : blk.name;
                const displaySub = locale === 'ru' ? blockNameRu[blk.id]?.sub ?? blk.subtitle : blk.subtitle;

                return (
                  <div
                    key={blk.id}
                    draggable
                    data-testid={`library-block-${blk.id}`}
                    onDragStart={(e) => {
                      e.dataTransfer.setData('application/x-store-block', blk.id);
                      e.dataTransfer.effectAllowed = 'copy';
                    }}
                    onClick={() => onApplyBlockTemplate(blk.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onApplyBlockTemplate(blk.id);
                      }
                    }}
                    className="w-full text-left p-2 rounded-md bg-[#0F1217] border border-white/[0.08] hover:border-blue-500/50 hover:bg-blue-500/5 transition-colors flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-8 h-6 rounded bg-slate-800/80 border border-white/10 flex items-center justify-center shrink-0">
                        <Box className="w-3.5 h-3.5 text-blue-400" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-zinc-100 truncate">
                          {displayName}
                        </div>
                        <div className="text-[10px] text-zinc-400 truncate">
                          {displaySub}
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono text-zinc-400 shrink-0 px-1.5 py-0.5 rounded bg-white/[0.04]">
                      {tr(locale, 'addBtn')}
                    </span>
                  </div>
                );
              })}
            </div>

            {!isLite && (
              <>
                <div className="pt-2 border-t border-white/[0.06] space-y-1.5" data-testid="my-plugins-section">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-violet-300">
                      {tr(locale, 'myPluginsSection')} ({userPlugins.length})
                    </span>
                  </div>
                  {userPlugins.length === 0 ? (
                    <div className="p-2 rounded bg-[#0E1014] border border-dashed border-white/[0.08] text-[10px] text-zinc-500 text-center">
                      {locale === 'ru'
                        ? 'Форкните любой блок или создайте новый плагин'
                        : 'Fork any block or click + New Plugin'}
                    </div>
                  ) : (
                    userPlugins
                      .filter(
                        (p) =>
                          (pluginCategory === 'All' || p.category === pluginCategory) &&
                          (!pluginSearch.trim() ||
                            p.name.toLowerCase().includes(pluginSearch.toLowerCase())),
                      )
                      .map((p) => (
                        <div
                          key={p.id}
                          draggable
                          data-testid={`my-plugin-${p.id}`}
                          onDragStart={(e) => {
                            e.dataTransfer.setData('application/x-store-plugin', p.id);
                            e.dataTransfer.effectAllowed = 'copy';
                          }}
                          className="p-2 rounded-md bg-[#0F1217] border border-violet-500/25 hover:border-violet-400/60 transition-colors flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing"
                        >
                          <button
                            type="button"
                            onClick={() => onInsertPluginBlock(p)}
                            className="flex items-center gap-2 min-w-0 flex-1 text-left"
                          >
                            <Puzzle className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-zinc-100 truncate flex items-center gap-1">
                                <span className="truncate">{p.name}</span>
                                {p.basePluginId && (
                                  <GitFork className="w-2.5 h-2.5 text-violet-400 shrink-0" />
                                )}
                              </div>
                              <div className="text-[10px] font-mono text-zinc-400 truncate">
                                v{p.version} · {p.targetKind}
                              </div>
                            </div>
                          </button>
                          <button
                            type="button"
                            aria-label={`Edit ${p.name} code`}
                            onClick={() => onOpenPluginIde(p.id)}
                            className="px-1.5 py-1 rounded bg-white/[0.06] hover:bg-white/[0.12] text-[10px] font-mono text-zinc-200 shrink-0"
                          >
                            &lt;/&gt;
                          </button>
                        </div>
                      ))
                  )}
                </div>

                <div className="pt-2 border-t border-white/[0.06] space-y-1.5" data-testid="marketplace-plugins-section">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300 flex items-center gap-1">
                      <Globe className="w-3 h-3" />
                      {tr(locale, 'marketplaceSection')}
                    </span>
                    <span className="text-[10px] font-mono text-zinc-500">
                      {marketplaceLoading ? '...' : marketplacePlugins.length}
                    </span>
                  </div>
                  {marketplacePlugins
                    .filter(
                      (p) =>
                        (pluginCategory === 'All' || p.category === pluginCategory) &&
                        (!pluginSearch.trim() ||
                          p.name.toLowerCase().includes(pluginSearch.toLowerCase()) ||
                          p.description?.toLowerCase().includes(pluginSearch.toLowerCase()) ||
                          p.author.toLowerCase().includes(pluginSearch.toLowerCase())),
                    )
                    .map((p) => (
                      <div
                        key={p.id}
                        draggable
                        data-testid={`marketplace-plugin-${p.id}`}
                        onDragStart={(e) => {
                          e.dataTransfer.setData('application/x-store-plugin', p.id);
                          e.dataTransfer.effectAllowed = 'copy';
                        }}
                        className="p-2 rounded-md bg-[#0F1217] border border-emerald-500/20 hover:border-emerald-400/50 transition-colors space-y-1.5 cursor-grab active:cursor-grabbing"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-zinc-100 truncate">
                              {p.name}
                            </div>
                            <div className="text-[10px] text-zinc-400 truncate">
                              {p.author} · v{p.version} · {p.downloadsCount ?? 0} ↓
                            </div>
                          </div>
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-mono text-[9px] shrink-0">
                            {p.targetKind}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenPluginIde(p.id)}
                            className="px-2 py-1 rounded bg-white/[0.05] hover:bg-white/[0.1] text-[10px] text-zinc-300 flex items-center gap-1"
                          >
                            <Code2 className="w-3 h-3" />
                            <span>&lt;/&gt;</span>
                          </button>
                          <button
                            type="button"
                            data-testid={`install-marketplace-${p.id}`}
                            onClick={() => onInstallMarketplacePlugin(p)}
                            className="flex-1 px-2 py-1 rounded bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-500/35 text-emerald-200 text-[10px] font-semibold flex items-center justify-center gap-1"
                          >
                            <Download className="w-3 h-3" />
                            <span>{tr(locale, 'installPluginBtn')}</span>
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              </>
            )}
          </div>
        )}

        {activeTab === 'media' && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-3 bg-[#0E1014] border border-white/[0.08] rounded p-0.5 text-[10px]">
              <button
                type="button"
                data-testid="media-subtab-photobank"
                onClick={() => setMediaSubTab('photobank')}
                className={`py-1 px-1 rounded font-medium truncate ${
                  mediaSubTab === 'photobank' ? 'bg-zinc-800 text-white' : 'text-zinc-400'
                }`}
              >
                {tr(locale, 'photoBankTab')}
              </button>
              <button
                type="button"
                data-testid="media-subtab-presets"
                onClick={() => setMediaSubTab('presets')}
                className={`py-1 px-1 rounded font-medium truncate ${
                  mediaSubTab === 'presets' ? 'bg-zinc-800 text-white' : 'text-zinc-400'
                }`}
              >
                {tr(locale, 'vectorStudio')}
              </button>
              <button
                type="button"
                data-testid="media-subtab-uploads"
                onClick={() => setMediaSubTab('uploads')}
                className={`py-1 px-1 rounded font-medium truncate ${
                  mediaSubTab === 'uploads' ? 'bg-zinc-800 text-white' : 'text-zinc-400'
                }`}
              >
                {tr(locale, 'customMediaTab')} ({customMedia.length})
              </button>
            </div>

            {mediaSubTab === 'photobank' ? (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="w-3 h-3 text-zinc-500 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    data-testid="photobank-search-input"
                    value={photoQuery}
                    onChange={(e) => setPhotoQuery(e.target.value)}
                    placeholder={locale === 'ru' ? 'Поиск обложек и фонов...' : 'Search stock visuals...'}
                    className="w-full bg-[#0E1014] border border-white/[0.08] rounded pl-7 pr-2 py-1 text-[11px] text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500/60"
                  />
                </div>
                <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                  {(['All', ...STOCK_MEDIA_TAGS] as const).map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      data-testid={`photobank-tag-${tag}`}
                      onClick={() => setPhotoTag(tag)}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-medium whitespace-nowrap transition-colors ${
                        photoTag === tag
                          ? 'bg-blue-600/25 text-blue-300 border border-blue-500/35'
                          : 'bg-[#0E1014] text-zinc-400 border border-white/[0.06] hover:text-zinc-200'
                      }`}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {photoSearching && (
                    <div className="text-[10px] text-zinc-400 px-1">
                      {locale === 'ru' ? 'Поиск в медиатеке...' : 'Searching media library...'}
                    </div>
                  )}
                  {(() => {
                    const combined = [...remotePhotos];
                    for (const item of STOCK_MEDIA_LIBRARY) {
                      if (!combined.some((r) => r.url === item.url)) {
                        combined.push(item);
                      }
                    }
                    return combined.filter(
                      (item) =>
                        (photoTag === 'All' || item.tags.includes(photoTag)) &&
                        (!photoQuery.trim() ||
                          item.title.toLowerCase().includes(photoQuery.toLowerCase()) ||
                          (item.titleRu || '').toLowerCase().includes(photoQuery.toLowerCase()) ||
                          item.tags.some((t) => t.toLowerCase().includes(photoQuery.toLowerCase()))),
                    );
                  })().map((item) => (
                    <div
                      key={item.id}
                      data-testid={`photobank-item-${item.id}`}
                      className="rounded-lg border border-white/[0.08] bg-[#0F1217] overflow-hidden"
                    >
                      <div className="h-20 w-full bg-zinc-900 overflow-hidden">
                        <img
                          src={item.url}
                          alt={locale === 'ru' ? (item.titleRu || item.title) : item.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-1.5 space-y-1.5">
                        <div className="text-[11px] font-medium text-zinc-200 truncate">
                          {locale === 'ru' ? (item.titleRu || item.title) : item.title}
                        </div>
                        <div className="flex items-center gap-1">
                          {onApplyHeroImage && (
                            <button
                              type="button"
                              data-testid={`photobank-apply-hero-${item.id}`}
                              onClick={() => onApplyHeroImage(item.url)}
                              className="flex-1 py-1 rounded bg-blue-600/20 hover:bg-blue-600/35 border border-blue-500/30 text-[10px] font-medium text-blue-200"
                            >
                              {tr(locale, 'applyToHeroBtn')}
                            </button>
                          )}
                          <button
                            type="button"
                            data-testid={`photobank-apply-card-${item.id}`}
                            onClick={() => onApplyMediaToSelectedSku(item.url)}
                            className="flex-1 py-1 rounded bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[10px] font-medium text-zinc-200"
                          >
                            {tr(locale, 'applyToCardBtn')}
                          </button>
                          {onApplyLookbookImage && (
                            <button
                              type="button"
                              onClick={() => onApplyLookbookImage(item.url)}
                              className="flex-1 py-1 rounded bg-violet-600/20 hover:bg-violet-600/35 border border-violet-500/30 text-[10px] font-medium text-violet-200"
                            >
                              {tr(locale, 'applyToLookbookBtn')}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : mediaSubTab === 'presets' ? (
              <div className="grid grid-cols-2 gap-2">
                {catalog.slice(0, 6).map((sku) => (
                  <button
                    key={sku.id}
                    type="button"
                    onClick={() =>
                      selectedCardSkuId ? onBindSkuToSelected(sku) : onInsertSkuCard(sku)
                    }
                    className="rounded-md border border-white/[0.08] hover:border-blue-500/50 bg-[#0F1217] p-1.5 text-left transition-colors"
                  >
                    <div className="h-14 rounded bg-zinc-100 flex items-center justify-center p-1 mb-1">
                      <ProductIllustration artworkId={sku.artworkId} className="h-12 w-auto" />
                    </div>
                    <div className="text-[10px] text-zinc-300 truncate">{sku.artworkId}.svg</div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="space-y-2">
                <label
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleFileUpload(e.dataTransfer.files);
                  }}
                  className="block border border-dashed border-white/15 hover:border-blue-500/50 rounded-md p-2.5 text-center cursor-pointer bg-[#0E1014]"
                >
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => handleFileUpload(e.target.files)}
                    className="hidden"
                  />
                  <Upload className="w-4 h-4 text-zinc-400 mx-auto mb-1" />
                  <span className="text-[11px] text-zinc-300 block">
                    {tr(locale, 'dropImageHint')}
                  </span>
                </label>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!customUrlInput.trim()) return;
                    onAddCustomMedia({
                      id: `media-${Date.now().toString(36)}`,
                      name: 'External Asset',
                      url: customUrlInput.trim(),
                    });
                    setCustomUrlInput('');
                  }}
                  className="flex gap-1"
                >
                  <input
                    type="url"
                    value={customUrlInput}
                    onChange={(e) => setCustomUrlInput(e.target.value)}
                    placeholder={tr(locale, 'pasteImageUrl')}
                    className="min-w-0 flex-1 bg-[#0E1014] border border-white/10 rounded px-2 py-1 text-[11px] text-zinc-100 placeholder:text-zinc-500"
                  />
                  <button
                    type="submit"
                    className="px-2 py-1 rounded bg-blue-600 text-white text-[11px] font-medium shrink-0"
                  >
                    {tr(locale, 'addBtn')}
                  </button>
                </form>

                {customMedia.length > 0 && (
                  <div className="grid grid-cols-2 gap-1.5">
                    {customMedia.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onApplyMediaToSelectedSku(m.url)}
                        className="rounded border border-white/10 hover:border-blue-500/50 p-1 bg-[#0F1217] text-left"
                      >
                        <img
                          src={m.url}
                          alt={m.name}
                          referrerPolicy="no-referrer"
                          className="h-12 w-full object-cover rounded bg-zinc-900 mb-1"
                        />
                        <div className="text-[10px] text-zinc-300 truncate">{m.name}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {activeTab === 'icons' && (
          <div className="space-y-2.5" data-testid="icons-library-panel">
            <div className="relative">
              <Search className="w-3 h-3 text-zinc-500 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                data-testid="icons-search-input"
                value={iconQuery}
                onChange={(e) => setIconQuery(e.target.value)}
                placeholder={tr(locale, 'searchIconsPlaceholder')}
                className="w-full bg-[#0E1014] border border-white/[0.08] rounded pl-7 pr-2 py-1 text-[11px] text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500/60"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 p-2 rounded bg-[#0E1014] border border-white/[0.08] text-[10px]">
              <label className="flex items-center justify-between gap-1.5 text-zinc-300">
                <span>{tr(locale, 'iconColorLabel')}</span>
                <input
                  type="color"
                  value={iconColor}
                  onChange={(e) => setIconColor(e.target.value)}
                  className="w-5 h-5 rounded bg-transparent border-0 cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between gap-1.5 text-zinc-300">
                <span>{tr(locale, 'iconStrokeLabel')} ({iconStrokeWidth})</span>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.2}
                  value={iconStrokeWidth}
                  onChange={(e) => setIconStrokeWidth(Number(e.target.value))}
                  className="w-14 accent-blue-500"
                />
              </label>
            </div>

            <p className="text-[10px] text-zinc-400 flex items-center gap-1">
              <Layers className="w-3 h-3 text-blue-400 shrink-0" />
              <span>{tr(locale, 'insertIconHint')}</span>
            </p>

            <div className="grid grid-cols-4 gap-1.5">
              {ICON_CATALOG.filter((entry) => {
                const q = iconQuery.trim().toLowerCase();
                if (!q) return true;
                return (
                  entry.name.toLowerCase().includes(q) ||
                  entry.label.toLowerCase().includes(q) ||
                  entry.labelRu.toLowerCase().includes(q) ||
                  entry.tags.some((t) => t.toLowerCase().includes(q))
                );
              }).map((entry) => {
                const IconComp = entry.Component;
                return (
                  <button
                    key={entry.name}
                    type="button"
                    data-testid={`icon-item-${entry.name}`}
                    title={locale === 'ru' ? entry.labelRu : entry.label}
                    onClick={() =>
                      onInsertIconToFreeform?.(entry.name, iconColor, iconStrokeWidth)
                    }
                    className="p-2 rounded-md border border-white/[0.08] hover:border-blue-500/60 bg-[#0F1217] flex flex-col items-center justify-center gap-1 transition-colors"
                  >
                    <IconComp color={iconColor} strokeWidth={iconStrokeWidth} size={18} />
                    <span className="text-[9px] text-zinc-400 truncate w-full text-center">
                      {entry.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'styles' && (
          <div className="space-y-3">
            {onApplyThemePreset && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-zinc-300">
                  {tr(locale, 'themePresetsTitle')}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {THEME_PRESETS.map((preset) => {
                    const active = themeTokens.themePresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        data-testid={`theme-preset-${preset.id}`}
                        onClick={() => onApplyThemePreset(preset.id)}
                        className={`p-2 rounded-lg border text-left transition-all ${
                          active
                            ? 'bg-blue-600/15 border-blue-500 ring-1 ring-blue-500/40'
                            : 'bg-[#0E1014] border-white/[0.08] hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-center gap-1 mb-1">
                          {preset.previewSwatches.map((hex, i) => (
                            <span
                              key={i}
                              style={{ backgroundColor: hex }}
                              className="w-3.5 h-3.5 rounded-sm border border-white/20"
                            />
                          ))}
                        </div>
                        <div className="text-[11px] font-semibold text-white truncate">
                          {locale === 'ru' ? preset.nameRu : preset.name}
                        </div>
                        <div className="text-[9px] text-zinc-400 truncate mt-0.5">
                          {preset.tokens.radiusScale}px · {preset.tokens.fontBody === 'JetBrains Mono' ? 'Mono' : 'Sans'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="pt-2 border-t border-white/[0.06] space-y-1.5">
              <div className="text-[11px] font-medium text-zinc-300">
                {tr(locale, 'motionPresetTitle')}
              </div>
              <div className="grid grid-cols-3 bg-[#0E1014] border border-white/[0.08] rounded p-0.5 text-[10px]">
                {(
                  [
                    { id: 'none', label: tr(locale, 'motionNone') },
                    { id: 'subtle', label: tr(locale, 'motionSubtle') },
                    { id: 'editorial', label: tr(locale, 'motionEditorial') },
                  ] as { id: MotionPreset; label: string }[]
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    data-testid={`motion-preset-${m.id}`}
                    onClick={() => onUpdateThemeTokens({ motionPreset: m.id })}
                    className={`py-1 rounded font-medium transition-colors ${
                      (themeTokens.motionPreset ?? 'subtle') === m.id
                        ? 'bg-blue-600 text-white'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="px-2 py-1 rounded bg-blue-500/10 border border-blue-500/20 text-[10px] text-blue-300">
              {tr(locale, 'tokenHoverHint')}
            </div>

            <div
              onMouseEnter={() => onHoverToken('color')}
              onMouseLeave={() => onHoverToken(null)}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-medium text-zinc-300">
                  {tr(locale, 'globalPrimaryToken')}
                </span>
                <span className="text-[10px] text-blue-400">
                  {tr(locale, 'allLinkedCards')}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {COLOR_SWATCHES.map((swatch) => {
                  const isActive =
                    themeTokens.primaryAction.toLowerCase() === swatch.hex.toLowerCase();
                  return (
                    <button
                      key={swatch.id}
                      type="button"
                      onClick={() => onApplyGlobalTokenColor(swatch)}
                      title={`${swatch.name} (${swatch.hex})`}
                      aria-label={`Apply global token ${swatch.name}`}
                      className="group flex flex-col items-center gap-1 text-center"
                    >
                      <span
                        className={`w-full h-8 rounded-md border flex items-center justify-center transition-transform group-hover:scale-105 ${
                          isActive
                            ? 'border-blue-400 ring-2 ring-blue-500/30'
                            : 'border-white/15'
                        }`}
                        style={{ backgroundColor: swatch.hex }}
                      >
                        {isActive && (
                          <Check
                            className={`w-3.5 h-3.5 ${
                              swatch.hex === '#F4F4F5' || swatch.hex === '#C6B9A6'
                                ? 'text-zinc-900'
                                : 'text-white'
                            }`}
                          />
                        )}
                      </span>
                      <span className="text-[10px] text-zinc-400 truncate w-full">
                        {swatch.name.split(' ')[0]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              onMouseEnter={() => onHoverToken('radius')}
              onMouseLeave={() => onHoverToken(null)}
              className="pt-2 border-t border-white/[0.06] space-y-2"
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-zinc-300">{tr(locale, 'globalRadius')}</span>
                <span className="font-mono tabular-nums text-zinc-400">
                  {themeTokens.radiusScale}px
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={24}
                step={2}
                value={themeTokens.radiusScale}
                onChange={(e) =>
                  onUpdateThemeTokens({ radiusScale: Number(e.target.value) })
                }
                aria-label="Global radius scale"
                className="w-full accent-blue-500"
              />
            </div>

            <div className="pt-2 border-t border-white/[0.06] space-y-1.5">
              <div className="text-[11px] font-medium text-zinc-300">
                {tr(locale, 'typographyTokens')}
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                {(['Outfit', 'Plus Jakarta Sans'] as const).map((font) => (
                  <button
                    key={font}
                    type="button"
                    onClick={() => onUpdateThemeTokens({ fontHeading: font })}
                    className={`px-2 py-1.5 rounded border text-left truncate ${
                      themeTokens.fontHeading === font
                        ? 'bg-blue-600/20 border-blue-500/50 text-white'
                        : 'bg-[#0E1014] border-white/[0.08] text-zinc-400'
                    }`}
                  >
                    {font}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};

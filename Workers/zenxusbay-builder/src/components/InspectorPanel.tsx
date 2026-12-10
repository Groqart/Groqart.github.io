import React, { useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  ArrowUpCircle,
  ChevronRight,
  Code2,
  Database,
  GitFork,
  Laptop,
  Layers,
  Link2,
  Link2Off,
  Pilcrow,
  Plus,
  Puzzle,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
} from 'lucide-react';
import {
  Breakpoint,
  CardBindingField,
  CardBindings,
  CardConfig,
  CssUnit,
  DeliveryMethodId,
  EditorComplexity,
  FreeformElement,
  FreeformScaleMode,
  FreeformSectionConfig,
  InteractionState,
  Locale,
  ProductSku,
  SmartCardPreset,
  StoreDocument,
  StorePlugin,
} from '../engine/types';
import {
  applySmartCardPreset,
  convertUnitValue,
  getBreadcrumbPath,
  getSkuById,
  resolveGridForBreakpoint,
  resolveHeroForBreakpoint,
  updateGridGap,
} from '../engine/storeEngine';
import {
  getEffectiveNodePluginProps,
  hasPluginUpdate,
  updateNodePluginProps,
} from '../engine/pluginEngine';
import { clampFreeformElementBounds, reorderFreeformLayer } from '../engine/freeformEngine';
import { ICON_CATALOG } from '../utils/iconCatalog';
import { applyTypograf } from '../utils/typograf';
import { DynamicSchemaRenderer } from './DynamicSchemaRenderer';
import { tr } from '../i18n/translations';

interface InspectorPanelProps {
  doc: StoreDocument;
  catalog: ProductSku[];
  selectedId: string;
  selectedFreeformElementId?: string | null;
  breakpoint: Breakpoint;
  complexity: EditorComplexity;
  locale: Locale;
  activeState: InteractionState;
  pluginRegistry: Record<string, StorePlugin>;
  marketplaceMap: Record<string, StorePlugin>;
  onActiveStateChange: (state: InteractionState) => void;
  onSelect: (id: string) => void;
  onSelectFreeformElement?: (elementId: string | null) => void;
  onUpdateDoc: (updater: (prev: StoreDocument) => StoreDocument) => void;
  onOpenPluginIde: (pluginId: string, targetNodeId?: string) => void;
  onForkNodePlugin: (pluginId: string, targetNodeId: string) => void;
  onUpgradeNodePlugin: (nodeId: string, latestPlugin: StorePlugin) => void;
  widthClass?: string;
  mobileFocusedMode?: boolean;
  onMoveSection?: (sectionId: string, direction: 'up' | 'down') => void;
  onToggleSectionVisibility?: (sectionId: string) => void;
  onOpenPublish?: () => void;
}

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  doc,
  catalog,
  selectedId,
  selectedFreeformElementId = null,
  breakpoint,
  complexity,
  locale,
  activeState,
  pluginRegistry,
  marketplaceMap,
  onActiveStateChange,
  onSelect,
  onSelectFreeformElement,
  onUpdateDoc,
  onOpenPluginIde,
  onForkNodePlugin,
  onUpgradeNodePlugin,
  widthClass = 'w-[288px]',
  mobileFocusedMode = false,
  onMoveSection,
  onToggleSectionVisibility,
  onOpenPublish,
}) => {
  const [newNavLink, setNewNavLink] = useState('');
  const selectedNode = doc.nodes[selectedId];
  const breadcrumbs = getBreadcrumbPath(doc, selectedId);
  const isPro = complexity === 'pro';

  const dynamicCategories = Array.from(
    new Set(catalog.map((s) => s.category).filter(Boolean)),
  );

  const BreakpointBadge = () => (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-300 text-[10px] font-mono">
      {breakpoint === 'desktop' ? (
        <Laptop className="w-2.5 h-2.5" />
      ) : breakpoint === 'tablet' ? (
        <Tablet className="w-2.5 h-2.5" />
      ) : (
        <Smartphone className="w-2.5 h-2.5" />
      )}
      <span>{breakpoint}</span>
    </span>
  );

  const renderSectionTitle = (title: string, badge?: React.ReactNode) => (
    <div className="flex items-center justify-between pb-2">
      <span className="text-[11px] font-semibold text-zinc-200 tracking-wide">
        {title}
      </span>
      {typeof badge === 'string' ? (
        <span className="text-[10px] font-mono text-violet-300 bg-violet-500/15 px-1.5 py-0.5 rounded">
          {badge}
        </span>
      ) : (
        badge
      )}
    </div>
  );

  const renderPluginHeader = (plugin: StorePlugin, nodeId: string) => {
    const updateAvailable = hasPluginUpdate(plugin, marketplaceMap);
    return (
      <div className="p-2.5 rounded-lg bg-[#0E1014] border border-white/[0.08] space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Puzzle className="w-3.5 h-3.5 text-violet-400 shrink-0" />
              <span className="text-xs font-semibold text-white truncate">{plugin.name}</span>
            </div>
            <div className="text-[10px] font-mono text-zinc-400 mt-0.5 truncate">
              v{plugin.version} · {plugin.author}
              {plugin.basePluginId ? ` · fork:${plugin.basePluginId}` : ''}
            </div>
          </div>
        </div>

        {updateAvailable && (
          <div className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-amber-500/15 border border-amber-500/35 text-[10px] text-amber-200">
            <span className="flex items-center gap-1 font-medium">
              <ArrowUpCircle className="w-3 h-3 text-amber-400" />
              {tr(locale, 'updateAvailableBadge')} v{updateAvailable.version}
            </span>
            <button
              type="button"
              data-testid="inspector-upgrade-plugin-btn"
              onClick={() => onUpgradeNodePlugin(nodeId, updateAvailable)}
              className="px-1.5 py-0.5 rounded bg-amber-500 text-zinc-950 font-semibold hover:bg-amber-400"
            >
              {tr(locale, 'applyUpdateBtn')}
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            data-testid="inspector-open-ide-btn"
            onClick={() => onOpenPluginIde(plugin.id, nodeId)}
            className="px-2 py-1 rounded bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[11px] font-medium text-zinc-200 flex items-center justify-center gap-1"
          >
            <Code2 className="w-3 h-3 text-blue-400" />
            <span className="truncate">{tr(locale, 'viewSourceCode')}</span>
          </button>
          <button
            type="button"
            data-testid="inspector-fork-plugin-btn"
            onClick={() => onForkNodePlugin(plugin.id, nodeId)}
            className="px-2 py-1 rounded bg-violet-600/20 hover:bg-violet-600/35 border border-violet-500/35 text-[11px] font-medium text-violet-200 flex items-center justify-center gap-1"
          >
            <GitFork className="w-3 h-3" />
            <span className="truncate">{tr(locale, 'forkPluginBtn')}</span>
          </button>
        </div>
      </div>
    );
  };

  const renderCardInspector = (card: CardConfig) => {
    const sku = getSkuById(card.skuId, catalog);
    const stateStyle = card.states[activeState];
    const cardPluginId = card.pluginId || selectedNode?.pluginId || 'sys-product-card';
    const cardPlugin = pluginRegistry[cardPluginId];
    const isCustomCardPlugin = Boolean(cardPlugin && cardPluginId !== 'sys-product-card');

    const patchCard = (patch: Partial<CardConfig>) => {
      onUpdateDoc((prev) => ({
        ...prev,
        cards: {
          ...prev.cards,
          [card.id]: {
            ...prev.cards[card.id],
            ...patch,
          },
        },
      }));
    };

    const patchStateStyle = (patch: Partial<typeof stateStyle>) => {
      onUpdateDoc((prev) => ({
        ...prev,
        cards: {
          ...prev.cards,
          [card.id]: {
            ...prev.cards[card.id],
            useGlobalTokens:
              activeState === 'normal' && patch.buttonBg !== undefined
                ? false
                : prev.cards[card.id].useGlobalTokens,
            states: {
              ...prev.cards[card.id].states,
              [activeState]: {
                ...prev.cards[card.id].states[activeState],
                ...patch,
              },
            },
          },
        },
      }));
    };

    const applyPresetToAll = () => {
      onUpdateDoc((prev) => {
        const updatedCards: StoreDocument['cards'] = {};
        for (const [cid, c] of Object.entries(prev.cards)) {
          updatedCards[cid] = {
            ...applySmartCardPreset(c, card.preset),
            buttonRadius: card.buttonRadius,
            cardRadius: card.cardRadius,
            conditionalRules: structuredClone(card.conditionalRules),
            states: structuredClone(card.states),
          };
        }
        return { ...prev, cards: updatedCards };
      });
    };

    if (isCustomCardPlugin && cardPlugin) {
      const effectiveProps = getEffectiveNodePluginProps(doc, card.id, cardPlugin);
      return (
        <div className="space-y-4">
          {isPro && renderPluginHeader(cardPlugin, card.id)}
          <div className="space-y-2">
            {renderSectionTitle(
              locale === 'ru' ? 'Параметры дизайна' : 'Card Parameters',
              isPro ? `${cardPlugin.propsSchema.length} props` : undefined,
            )}
            <DynamicSchemaRenderer
              schema={cardPlugin.propsSchema}
              values={effectiveProps}
              catalog={catalog}
              locale={locale}
              onChange={(key, val) =>
                onUpdateDoc((prev) => updateNodePluginProps(prev, card.id, { [key]: val }))
              }
            />
          </div>
          <button
            type="button"
            onClick={() =>
              onUpdateDoc((prev) => ({
                ...prev,
                nodes: {
                  ...prev.nodes,
                  [card.id]: { ...prev.nodes[card.id], pluginId: 'sys-product-card' },
                },
                cards: {
                  ...prev.cards,
                  [card.id]: { ...prev.cards[card.id], pluginId: 'sys-product-card' },
                },
              }))
            }
            className="w-full py-1.5 rounded border border-white/10 text-[11px] text-zinc-400 hover:text-zinc-200 hover:bg-white/5"
          >
            {locale === 'ru' ? 'Вернуть стандартную карточку' : 'Reset to Standard Card'}
          </button>
        </div>
      );
    }

    return (
      <div className="space-y-4">
        {isPro && cardPlugin && renderPluginHeader(cardPlugin, card.id)}

        {/* 1. Interaction State Switcher */}
        <div className="pb-3 border-b border-white/[0.07]">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-medium text-zinc-400">
              {tr(locale, 'interactionState')}
            </span>
            <span className="text-[10px] font-mono text-zinc-500">
              {tr(locale, 'livePreviewLabel')}
            </span>
          </div>
          <div
            role="tablist"
            aria-label="Component interaction state"
            className="grid grid-cols-3 bg-[#0E1014] border border-white/[0.08] rounded-md p-0.5 text-xs"
          >
            {(['normal', 'hover', 'active'] as const).map((st) => (
              <button
                key={st}
                type="button"
                role="tab"
                aria-selected={activeState === st}
                onClick={() => onActiveStateChange(st)}
                className={`py-1 rounded font-medium transition-colors ${
                  activeState === st
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {tr(locale, st === 'normal' ? 'stateNormal' : st === 'hover' ? 'stateHover' : 'stateActive')}
              </button>
            ))}
          </div>
        </div>

        {/* 2. Smart Card Preset */}
        <div className="pb-3 border-b border-white/[0.07]">
          {renderSectionTitle(isPro ? tr(locale, 'smartCardPreset') : tr(locale, 'liteCardDesign'))}
          <div className="grid grid-cols-2 gap-1 bg-[#0E1014] border border-white/[0.08] rounded-md p-1">
            {(
              [
                { id: 'minimal', label: tr(locale, 'presetMinimal') },
                { id: 'marketplace', label: tr(locale, 'presetMarket') },
                { id: 'quick-order', label: tr(locale, 'presetQuickBuy') },
                { id: 'editorial', label: tr(locale, 'presetEditorial') },
              ] as { id: SmartCardPreset; label: string }[]
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() =>
                  onUpdateDoc((prev) => ({
                    ...prev,
                    cards: {
                      ...prev.cards,
                      [card.id]: applySmartCardPreset(prev.cards[card.id], p.id),
                    },
                  }))
                }
                className={`py-1.5 px-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap truncate ${
                  card.preset === p.id
                    ? 'bg-zinc-800 text-white border border-white/10'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="mt-2 flex gap-1.5">
            <button
              type="button"
              onClick={applyPresetToAll}
              className="flex-1 py-1.5 rounded border border-white/10 bg-white/[0.03] hover:bg-white/[0.07] text-[11px] font-medium text-zinc-300 transition-colors flex items-center justify-center gap-1.5"
            >
              <Sparkles className="w-3 h-3 text-blue-400" />
              <span>{tr(locale, 'syncAll')}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateDoc((prev) => {
                  const pinned = prev.grid.dynamicRules.pinnedCardIds;
                  const exists = pinned.includes(card.id);
                  const nextPinned = exists
                    ? pinned.filter((id) => id !== card.id)
                    : [card.id, ...pinned];
                  return {
                    ...prev,
                    grid: {
                      ...prev.grid,
                      dynamicRules: {
                        ...prev.grid.dynamicRules,
                        pinnedCardIds: nextPinned,
                      },
                    },
                  };
                })
              }
              className={`px-2.5 py-1.5 rounded border text-[11px] font-medium transition-colors whitespace-nowrap ${
                doc.grid.dynamicRules.pinnedCardIds.includes(card.id)
                  ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                  : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:bg-white/[0.07]'
              }`}
            >
              {doc.grid.dynamicRules.pinnedCardIds.includes(card.id)
                ? tr(locale, 'pinned')
                : tr(locale, 'pinToTop')}
            </button>
          </div>
        </div>

        {/* 3. Data Binding & Conditional Rules */}
        <div className="pb-3 border-b border-white/[0.07] space-y-2.5">
          {renderSectionTitle(
            isPro ? tr(locale, 'dataBinding') : tr(locale, 'liteProduct'),
            isPro ? tr(locale, 'catalogSku') : undefined,
          )}

          <div className="space-y-1.5">
            <label className="text-[11px] text-zinc-400 flex items-center justify-between">
              <span>{isPro ? tr(locale, 'boundProduct') : tr(locale, 'liteProduct')}</span>
              {isPro && (
                <span className="font-mono text-[10px] text-violet-300 flex items-center gap-1">
                  <Database className="w-3 h-3" />
                  {sku.sku}
                </span>
              )}
            </label>
            <select
              value={card.skuId}
              onChange={(e) => {
                const nextSku = getSkuById(e.target.value, catalog);
                onUpdateDoc((prev) => ({
                  ...prev,
                  cards: {
                    ...prev.cards,
                    [card.id]: { ...prev.cards[card.id], skuId: nextSku.id },
                  },
                  nodes: {
                    ...prev.nodes,
                    [card.id]: { ...prev.nodes[card.id], name: nextSku.title },
                  },
                }));
              }}
              aria-label="Bound catalog SKU"
              className="w-full bg-[#0E1014] border border-white/[0.1] rounded-md px-2.5 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-blue-500"
            >
              {catalog.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title} (${item.price.toFixed(2)}{item.stock === 0 ? ' · Sold Out' : ''})
                </option>
              ))}
            </select>
          </div>

          {(card.titleOverride || card.categoryOverride || card.priceOverride !== undefined) && (
            <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded bg-blue-500/10 border border-blue-500/25 text-[11px]">
              <span className="text-blue-200 truncate">
                {locale === 'ru' ? 'Есть ручные inline-правки' : 'Inline text overrides active'}
              </span>
              <button
                type="button"
                data-testid="card-reset-inline-overrides"
                onClick={() =>
                  patchCard({
                    titleOverride: undefined,
                    categoryOverride: undefined,
                    priceOverride: undefined,
                  })
                }
                className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] text-white shrink-0"
              >
                {locale === 'ru' ? 'Сбросить' : 'Reset'}
              </button>
            </div>
          )}

          {isPro && (
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-300">{tr(locale, 'titleSource')}</span>
                <button
                  type="button"
                  onClick={() =>
                    patchCard({
                      bindings: {
                        ...card.bindings,
                        titleField:
                          card.bindings.titleField === 'product.title'
                            ? 'product.sku'
                            : 'product.title',
                      },
                    })
                  }
                  className="px-1.5 py-0.5 rounded bg-violet-500/15 border border-violet-500/30 text-violet-300 font-mono text-[10px] hover:bg-violet-500/25"
                >
                  {`{${card.bindings.titleField}}`}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-zinc-300 whitespace-nowrap shrink-0">{tr(locale, 'badgeSource')}</span>
                <select
                  value={card.bindings.badgeField}
                  onChange={(e) =>
                    patchCard({
                      bindings: {
                        ...card.bindings,
                        badgeField: e.target.value as CardBindings['badgeField'],
                      },
                    })
                  }
                  aria-label="Badge binding source"
                  className="max-w-[138px] bg-violet-500/15 border border-violet-500/30 rounded px-1.5 py-0.5 text-[10px] font-mono text-violet-200 truncate"
                >
                  <option value="product.badge">{'{product.badge}'}</option>
                  <option value="product.discountPercent">{'{product.discountPercent}'}</option>
                  <option value="product.stock">{'{product.stock}'}</option>
                  <option value="product.category">{'{product.category}'}</option>
                </select>
              </div>
            </div>
          )}

          {/* Conditional Visibility Rules */}
          <div className="pt-2 border-t border-white/[0.06] space-y-1.5">
            <div className="text-[11px] font-medium text-zinc-400">
              {tr(locale, 'conditionalVisibility')}
            </div>
            <label className="flex items-center justify-between text-xs cursor-pointer">
              <span className="text-zinc-300">{tr(locale, 'hideBadgeNoDiscount')}</span>
              <input
                type="checkbox"
                checked={card.conditionalRules.hideBadgeWhenNoDiscount}
                onChange={(e) =>
                  patchCard({
                    conditionalRules: {
                      ...card.conditionalRules,
                      hideBadgeWhenNoDiscount: e.target.checked,
                    },
                  })
                }
                className="accent-blue-500 w-3.5 h-3.5"
              />
            </label>
            <label className="flex items-center justify-between text-xs cursor-pointer">
              <span className="text-zinc-300">{tr(locale, 'disableOutOfStock')}</span>
              <input
                type="checkbox"
                checked={card.conditionalRules.disableWhenOutOfStock}
                onChange={(e) =>
                  patchCard({
                    conditionalRules: {
                      ...card.conditionalRules,
                      disableWhenOutOfStock: e.target.checked,
                    },
                  })
                }
                className="accent-blue-500 w-3.5 h-3.5"
              />
            </label>
            <label className="flex items-center justify-between text-xs cursor-pointer">
              <span className="text-zinc-300">{tr(locale, 'showLowStockAlert')}</span>
              <input
                type="checkbox"
                checked={card.conditionalRules.showLowStockIndicator}
                onChange={(e) =>
                  patchCard({
                    conditionalRules: {
                      ...card.conditionalRules,
                      showLowStockIndicator: e.target.checked,
                    },
                  })
                }
                className="accent-blue-500 w-3.5 h-3.5"
              />
            </label>
            <label className="flex items-center justify-between text-xs cursor-pointer">
              <span className="text-zinc-300">{tr(locale, 'showSizesCount')}</span>
              <input
                type="checkbox"
                checked={card.conditionalRules.showSizesCount}
                onChange={(e) =>
                  patchCard({
                    conditionalRules: {
                      ...card.conditionalRules,
                      showSizesCount: e.target.checked,
                    },
                  })
                }
                className="accent-blue-500 w-3.5 h-3.5"
              />
            </label>
          </div>
        </div>

        {/* 4. Card Content & Display */}
        <div className="pb-3 border-b border-white/[0.07] space-y-2.5">
          {renderSectionTitle(tr(locale, 'cardDisplay'))}

          <div className="flex items-center justify-between text-xs">
            <span className="text-zinc-400">{tr(locale, 'imageFit')}</span>
            <select
              value={card.imageFit}
              onChange={(e) =>
                patchCard({ imageFit: e.target.value as CardConfig['imageFit'] })
              }
              aria-label="Image fit"
              className="w-32 bg-[#0E1014] border border-white/[0.1] rounded px-2 py-1 text-xs text-zinc-100"
            >
              <option value="contain">{tr(locale, 'fitContain')}</option>
              <option value="cover">{tr(locale, 'fitCover')}</option>
            </select>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-zinc-400">{tr(locale, 'textAlign')}</span>
            <div className="flex items-center bg-[#0E1014] border border-white/[0.08] rounded p-0.5">
              {(
                [
                  { id: 'left', icon: AlignLeft },
                  { id: 'center', icon: AlignCenter },
                  { id: 'right', icon: AlignRight },
                ] as const
              ).map(({ id, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  aria-label={`Align ${id}`}
                  onClick={() => patchCard({ textAlign: id })}
                  className={`p-1 rounded ${
                    card.textAlign === id
                      ? 'bg-zinc-800 text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between text-xs cursor-pointer">
            <span className="text-zinc-300">{tr(locale, 'showOriginalPrice')}</span>
            <input
              type="checkbox"
              checked={card.showOriginalPrice}
              onChange={(e) => patchCard({ showOriginalPrice: e.target.checked })}
              className="accent-blue-500 w-3.5 h-3.5"
            />
          </label>

          <label className="flex items-center justify-between text-xs cursor-pointer">
            <span className="text-zinc-300">{tr(locale, 'showSaleBadge')}</span>
            <input
              type="checkbox"
              checked={card.showSaleBadge}
              onChange={(e) => patchCard({ showSaleBadge: e.target.checked })}
              className="accent-blue-500 w-3.5 h-3.5"
            />
          </label>
        </div>

        {/* 5. Button & State Styling */}
        <div className="pb-3 border-b border-white/[0.07] space-y-2.5">
          {renderSectionTitle(
            `${tr(locale, 'buttonAndCard')} (${tr(locale, activeState === 'normal' ? 'stateNormal' : activeState === 'hover' ? 'stateHover' : 'stateActive')})`,
          )}

          <label className="flex items-center justify-between text-xs cursor-pointer">
            <span className="text-zinc-300">{tr(locale, 'useGlobalTokens')}</span>
            <input
              type="checkbox"
              checked={card.useGlobalTokens}
              onChange={(e) => patchCard({ useGlobalTokens: e.target.checked })}
              className="accent-blue-500 w-3.5 h-3.5"
            />
          </label>

          <div className="flex items-center justify-between text-xs gap-2">
            <span className="text-zinc-400">{tr(locale, 'labelField')}</span>
            <input
              type="text"
              value={card.buttonLabel}
              onChange={(e) => patchCard({ buttonLabel: e.target.value })}
              aria-label="Button label"
              className="w-32 bg-[#0E1014] border border-white/[0.1] rounded px-2 py-1 text-xs text-zinc-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex items-center justify-between text-xs gap-2">
            <span className="text-zinc-400">{tr(locale, 'buttonFill')}</span>
            <div className="flex items-center gap-1.5 w-32 bg-[#0E1014] border border-white/[0.1] rounded px-1.5 py-1">
              <input
                type="color"
                value={
                  card.useGlobalTokens && activeState === 'normal'
                    ? doc.themeTokens.primaryAction
                    : stateStyle.buttonBg
                }
                onChange={(e) => patchStateStyle({ buttonBg: e.target.value })}
                aria-label="Button background color picker"
                className="w-5 h-4 rounded border-0 bg-transparent cursor-pointer p-0"
              />
              <span className="font-mono text-[11px] text-zinc-200 uppercase">
                {card.useGlobalTokens && activeState === 'normal'
                  ? doc.themeTokens.primaryAction
                  : stateStyle.buttonBg}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs gap-2">
            <span className="text-zinc-400">{tr(locale, 'radiusField')}</span>
            <div className="flex items-center w-32 bg-[#0E1014] border border-white/[0.1] rounded overflow-hidden">
              <input
                type="number"
                min={0}
                max={card.buttonRadius.unit === 'rem' ? 4 : 48}
                step={card.buttonRadius.unit === 'rem' ? 0.125 : 1}
                value={card.buttonRadius.value}
                onChange={(e) =>
                  patchCard({
                    useGlobalTokens: false,
                    buttonRadius: {
                      ...card.buttonRadius,
                      value: Number(e.target.value) || 0,
                    },
                  })
                }
                aria-label="Button radius value"
                className="w-full bg-transparent px-2 py-1 text-xs font-mono tabular-nums text-zinc-100 focus:outline-none"
              />
              {isPro ? (
                <select
                  value={card.buttonRadius.unit}
                  onChange={(e) =>
                    patchCard({
                      useGlobalTokens: false,
                      buttonRadius: convertUnitValue(
                        card.buttonRadius,
                        e.target.value as CssUnit,
                      ),
                    })
                  }
                  aria-label="Button radius unit"
                  className="bg-[#181C24] border-l border-white/[0.08] px-1.5 py-1 text-[11px] font-mono text-zinc-300 focus:outline-none"
                >
                  <option value="px">px</option>
                  <option value="%">%</option>
                  <option value="rem">rem</option>
                </select>
              ) : (
                <span className="bg-[#181C24] border-l border-white/[0.08] px-1.5 py-1 text-[11px] font-mono text-zinc-400">
                  px
                </span>
              )}
            </div>
          </div>

          {activeState !== 'normal' && (
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center justify-between text-xs gap-2">
                <span className="text-zinc-400">{tr(locale, 'imageZoom')}</span>
                <div className="flex items-center gap-1.5 w-32 min-w-0 shrink-0">
                  <input
                    type="range"
                    min={0.95}
                    max={1.15}
                    step={0.01}
                    value={stateStyle.imageScale}
                    onChange={(e) =>
                      patchStateStyle({ imageScale: Number(e.target.value) })
                    }
                    aria-label="Hover image scale"
                    className="flex-1 min-w-0 w-full accent-blue-500"
                  />
                  <span className="font-mono text-[11px] tabular-nums text-zinc-300 w-9 text-right shrink-0">
                    {stateStyle.imageScale.toFixed(2)}x
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs gap-2">
                <span className="text-zinc-400">{tr(locale, 'cardLift')}</span>
                <select
                  value={stateStyle.cardLiftY}
                  onChange={(e) =>
                    patchStateStyle({ cardLiftY: Number(e.target.value) })
                  }
                  aria-label="Card vertical lift"
                  className="w-32 bg-[#0E1014] border border-white/[0.1] rounded px-2 py-1 text-xs font-mono text-zinc-100"
                >
                  <option value={0}>0px</option>
                  <option value={-2}>-2px</option>
                  <option value={-4}>-4px</option>
                  <option value={-6}>-6px</option>
                </select>
              </div>

              <div className="flex items-center justify-between text-xs gap-2">
                <span className="text-zinc-400">{tr(locale, 'elevation')}</span>
                <select
                  value={stateStyle.shadowLevel}
                  onChange={(e) =>
                    patchStateStyle({
                      shadowLevel: e.target.value as typeof stateStyle.shadowLevel,
                    })
                  }
                  aria-label="Card shadow level"
                  className="w-32 bg-[#0E1014] border border-white/[0.1] rounded px-2 py-1 text-xs text-zinc-100"
                >
                  <option value="none">{tr(locale, 'elevNone')}</option>
                  <option value="sm">{tr(locale, 'elevSubtle')}</option>
                  <option value="md">{tr(locale, 'elevMedium')}</option>
                  <option value="lg">{tr(locale, 'elevHigh')}</option>
                </select>
              </div>
            </div>
          )}
        </div>

        {/* 6. Pro Mode Advanced CSS & Typography */}
        {isPro && (
          <div className="space-y-2.5">
            {renderSectionTitle(tr(locale, 'proBoxModelType'), 'PRO')}

            <div className="flex items-center justify-between text-xs gap-2">
              <span className="text-zinc-400">{tr(locale, 'paddingField')}</span>
              <div className="flex items-center gap-1.5 w-32 min-w-0 shrink-0">
                <input
                  type="range"
                  min={6}
                  max={24}
                  step={2}
                  value={card.cardPadding}
                  onChange={(e) =>
                    patchCard({ cardPadding: Number(e.target.value) })
                  }
                  aria-label="Card inner padding"
                  className="flex-1 min-w-0 w-full accent-emerald-500"
                />
                <span className="font-mono text-[11px] tabular-nums text-zinc-300 w-9 text-right shrink-0">
                  {card.cardPadding}px
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs gap-2">
              <span className="text-zinc-400">{tr(locale, 'cardRadius')}</span>
              <div className="flex items-center w-32 bg-[#0E1014] border border-white/[0.1] rounded overflow-hidden">
                <input
                  type="number"
                  min={0}
                  max={32}
                  value={card.cardRadius.value}
                  onChange={(e) =>
                    patchCard({
                      useGlobalTokens: false,
                      cardRadius: {
                        ...card.cardRadius,
                        value: Number(e.target.value) || 0,
                      },
                    })
                  }
                  aria-label="Card border radius"
                  className="w-full bg-transparent px-2 py-1 text-xs font-mono tabular-nums text-zinc-100 focus:outline-none"
                />
                <select
                  value={card.cardRadius.unit}
                  onChange={(e) =>
                    patchCard({
                      useGlobalTokens: false,
                      cardRadius: convertUnitValue(
                        card.cardRadius,
                        e.target.value as CssUnit,
                      ),
                    })
                  }
                  aria-label="Card radius unit"
                  className="bg-[#181C24] border-l border-white/[0.08] px-1.5 py-1 text-[11px] font-mono text-zinc-300 focus:outline-none"
                >
                  <option value="px">px</option>
                  <option value="%">%</option>
                  <option value="rem">rem</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs gap-2">
              <span className="text-zinc-400">{tr(locale, 'priceFont')}</span>
              <select
                value={card.priceTypography}
                onChange={(e) =>
                  patchCard({
                    priceTypography: e.target.value as CardConfig['priceTypography'],
                  })
                }
                aria-label="Price typography style"
                className="w-32 bg-[#0E1014] border border-white/[0.1] rounded px-2 py-1 text-xs text-zinc-100"
              >
                <option value="bold">{tr(locale, 'fontBold')}</option>
                <option value="medium">{tr(locale, 'fontMedium')}</option>
                <option value="mono">{tr(locale, 'fontMono')}</option>
              </select>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderGridInspector = () => {
    const resolved = resolveGridForBreakpoint(doc.grid, breakpoint);
    return (
      <div className="space-y-4">
        <div className="pb-3 border-b border-white/[0.07] space-y-3">
          {renderSectionTitle(tr(locale, 'layoutAutoGrid'), <BreakpointBadge />)}

          {breakpoint !== 'desktop' && resolved.hasOverride && (
            <div className="flex items-center justify-between text-[11px] bg-blue-500/10 border border-blue-500/25 rounded px-2 py-1 text-blue-200">
              <span>{tr(locale, 'breakpointOverrideActive')}</span>
              <button
                type="button"
                onClick={() =>
                  onUpdateDoc((prev) => {
                    const nextBp = { ...prev.grid.breakpoints };
                    delete nextBp[breakpoint];
                    return { ...prev, grid: { ...prev.grid, breakpoints: nextBp } };
                  })
                }
                className="text-[10px] underline flex items-center gap-0.5 hover:text-white"
              >
                <RotateCcw className="w-2.5 h-2.5" />
                {tr(locale, 'resetBtn')}
              </button>
            </div>
          )}

          <div className="flex items-center justify-between text-xs gap-2">
            <span className="text-zinc-400">{tr(locale, 'columnsField')}</span>
            <select
              value={String(resolved.columns)}
              onChange={(e) => {
                const v = e.target.value;
                const val = v === 'auto-fit' ? 'auto-fit' : Number(v);
                onUpdateDoc((prev) => {
                  if (breakpoint === 'desktop') {
                    return { ...prev, grid: { ...prev.grid, columns: val } };
                  }
                  return {
                    ...prev,
                    grid: {
                      ...prev.grid,
                      breakpoints: {
                        ...prev.grid.breakpoints,
                        [breakpoint]: {
                          ...prev.grid.breakpoints[breakpoint],
                          columns: val,
                        },
                      },
                    },
                  };
                });
              }}
              aria-label="Grid columns"
              className="w-32 bg-[#0E1014] border border-white/[0.1] rounded px-2 py-1 text-xs font-mono text-zinc-100"
            >
              <option value="1">1 {tr(locale, 'colSingle')}</option>
              <option value="2">2 {tr(locale, 'colPlural')}</option>
              <option value="3">3 {tr(locale, 'colPlural')}</option>
              <option value="4">4 {tr(locale, 'colPlural')}</option>
              <option value="5">5 {tr(locale, 'colPlural')}</option>
              <option value="auto-fit">{tr(locale, 'colAutoFit')}</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-400">{tr(locale, 'gapRowCol')}</span>
              <button
                type="button"
                onClick={() =>
                  onUpdateDoc((prev) => ({
                    ...prev,
                    grid: { ...prev.grid, gapLinked: !prev.grid.gapLinked },
                  }))
                }
                title={doc.grid.gapLinked ? 'Unlink row and column gap' : 'Link row and column gap'}
                aria-label="Toggle linked gap"
                className={`p-1 rounded transition-colors ${
                  doc.grid.gapLinked
                    ? 'text-blue-400 bg-blue-500/15'
                    : 'text-zinc-500 hover:text-zinc-200'
                }`}
              >
                {doc.grid.gapLinked ? (
                  <Link2 className="w-3.5 h-3.5" />
                ) : (
                  <Link2Off className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center bg-[#0E1014] border border-white/[0.1] rounded px-2 py-1">
                <span className="text-[10px] text-zinc-500 mr-1.5">R</span>
                <input
                  type="number"
                  min={0}
                  max={64}
                  value={resolved.rowGap}
                  onChange={(e) =>
                    onUpdateDoc((prev) => ({
                      ...prev,
                      grid: updateGridGap(
                        prev.grid,
                        'row',
                        Number(e.target.value) || 0,
                        breakpoint,
                      ),
                    }))
                  }
                  aria-label="Row gap pixels"
                  className="w-full bg-transparent text-xs font-mono tabular-nums text-zinc-100 focus:outline-none"
                />
                <span className="text-[10px] font-mono text-zinc-500">px</span>
              </div>
              <div className="flex items-center bg-[#0E1014] border border-white/[0.1] rounded px-2 py-1">
                <span className="text-[10px] text-zinc-500 mr-1.5">C</span>
                <input
                  type="number"
                  min={0}
                  max={64}
                  value={resolved.colGap}
                  onChange={(e) =>
                    onUpdateDoc((prev) => ({
                      ...prev,
                      grid: updateGridGap(
                        prev.grid,
                        'col',
                        Number(e.target.value) || 0,
                        breakpoint,
                      ),
                    }))
                  }
                  aria-label="Column gap pixels"
                  className="w-full bg-transparent text-xs font-mono tabular-nums text-zinc-100 focus:outline-none"
                />
                <span className="text-[10px] font-mono text-zinc-500">px</span>
              </div>
            </div>
          </div>
        </div>

        <div className="pb-3 border-b border-white/[0.07] space-y-2.5">
          {renderSectionTitle(isPro ? tr(locale, 'containerPaddingPro') : tr(locale, 'sectionSpacing'))}
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="text-zinc-400">{tr(locale, 'horizontalField')}</span>
            <input
              type="number"
              min={8}
              max={64}
              step={4}
              value={resolved.paddingX}
              onChange={(e) => {
                const px = Number(e.target.value) || 0;
                onUpdateDoc((prev) => {
                  if (breakpoint === 'desktop') {
                    return { ...prev, grid: { ...prev.grid, paddingX: px } };
                  }
                  return {
                    ...prev,
                    grid: {
                      ...prev.grid,
                      breakpoints: {
                        ...prev.grid.breakpoints,
                        [breakpoint]: {
                          ...prev.grid.breakpoints[breakpoint],
                          paddingX: px,
                        },
                      },
                    },
                  };
                });
              }}
              aria-label="Grid horizontal padding"
              className="w-24 bg-[#0E1014] border border-white/[0.1] rounded px-2 py-1 text-xs font-mono tabular-nums text-zinc-100"
            />
          </div>
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="text-zinc-400">{tr(locale, 'verticalField')}</span>
            <input
              type="number"
              min={8}
              max={64}
              step={4}
              value={resolved.paddingY}
              onChange={(e) => {
                const py = Number(e.target.value) || 0;
                onUpdateDoc((prev) => {
                  if (breakpoint === 'desktop') {
                    return { ...prev, grid: { ...prev.grid, paddingY: py } };
                  }
                  return {
                    ...prev,
                    grid: {
                      ...prev.grid,
                      breakpoints: {
                        ...prev.grid.breakpoints,
                        [breakpoint]: {
                          ...prev.grid.breakpoints[breakpoint],
                          paddingY: py,
                        },
                      },
                    },
                  };
                });
              }}
              aria-label="Grid vertical padding"
              className="w-24 bg-[#0E1014] border border-white/[0.1] rounded px-2 py-1 text-xs font-mono tabular-nums text-zinc-100"
            />
          </div>
        </div>

        {/* Dynamic Collection Mode & Auto Merchandising Rules */}
        <div className="pb-3 border-b border-white/[0.07] space-y-2.5">
          {renderSectionTitle(tr(locale, 'dynamicMerchandising'), doc.grid.sourceMode.toUpperCase())}

          <div className="flex items-center justify-between text-xs gap-2">
            <span className="text-zinc-400">{tr(locale, 'sourceMode')}</span>
            <div className="grid grid-cols-2 bg-[#0E1014] border border-white/[0.08] rounded p-0.5 w-36 text-[11px]">
              <button
                type="button"
                onClick={() =>
                  onUpdateDoc((prev) => ({
                    ...prev,
                    grid: { ...prev.grid, sourceMode: 'manual' },
                  }))
                }
                className={`py-1 rounded font-medium ${
                  doc.grid.sourceMode === 'manual'
                    ? 'bg-zinc-800 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {tr(locale, 'manualMode')}
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateDoc((prev) => ({
                    ...prev,
                    grid: { ...prev.grid, sourceMode: 'dynamic' },
                  }))
                }
                className={`py-1 rounded font-medium ${
                  doc.grid.sourceMode === 'dynamic'
                    ? 'bg-blue-600 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {tr(locale, 'dynamicMode')}
              </button>
            </div>
          </div>

          {doc.grid.sourceMode === 'dynamic' && (
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-xs gap-2">
                <span className="text-zinc-400">{tr(locale, 'categoryFilter')}</span>
                <select
                  value={doc.grid.dynamicRules.categoryFilter}
                  onChange={(e) =>
                    onUpdateDoc((prev) => ({
                      ...prev,
                      grid: {
                        ...prev.grid,
                        dynamicRules: {
                          ...prev.grid.dynamicRules,
                          categoryFilter: e.target.value,
                        },
                      },
                    }))
                  }
                  aria-label="Dynamic category filter"
                  className="w-32 bg-[#0E1014] border border-white/[0.1] rounded px-2 py-1 text-xs text-zinc-100"
                >
                  <option value="all">{tr(locale, 'allCategories')}</option>
                  {dynamicCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between text-xs gap-2">
                <span className="text-zinc-400">{tr(locale, 'sortBy')}</span>
                <select
                  value={doc.grid.dynamicRules.sortBy}
                  onChange={(e) =>
                    onUpdateDoc((prev) => ({
                      ...prev,
                      grid: {
                        ...prev.grid,
                        dynamicRules: {
                          ...prev.grid.dynamicRules,
                          sortBy: e.target.value as typeof prev.grid.dynamicRules.sortBy,
                        },
                      },
                    }))
                  }
                  aria-label="Dynamic sort rule"
                  className="w-32 bg-[#0E1014] border border-white/[0.1] rounded px-2 py-1 text-xs text-zinc-100"
                >
                  <option value="conversion">{tr(locale, 'sortAtc')}</option>
                  <option value="revenue">{tr(locale, 'sortRevenue')}</option>
                  <option value="price-asc">{tr(locale, 'sortPriceAsc')}</option>
                  <option value="price-desc">{tr(locale, 'sortPriceDesc')}</option>
                  <option value="stock-asc">{tr(locale, 'sortStockAsc')}</option>
                  <option value="manual">{tr(locale, 'sortManual')}</option>
                </select>
              </div>

              <div className="flex items-center justify-between text-xs gap-2">
                <span className="text-zinc-400">{tr(locale, 'maxCards')}</span>
                <input
                  type="number"
                  min={2}
                  max={16}
                  value={doc.grid.dynamicRules.limit}
                  onChange={(e) =>
                    onUpdateDoc((prev) => ({
                      ...prev,
                      grid: {
                        ...prev.grid,
                        dynamicRules: {
                          ...prev.grid.dynamicRules,
                          limit: Math.max(1, Number(e.target.value) || 8),
                        },
                      },
                    }))
                  }
                  aria-label="Dynamic grid max cards"
                  className="w-24 bg-[#0E1014] border border-white/[0.1] rounded px-2 py-1 text-xs font-mono tabular-nums text-zinc-100"
                />
              </div>

              <label className="flex items-center justify-between text-xs cursor-pointer">
                <span className="text-zinc-300">{tr(locale, 'hideOutOfStock')}</span>
                <input
                  type="checkbox"
                  checked={doc.grid.dynamicRules.hideOutOfStock}
                  onChange={(e) =>
                    onUpdateDoc((prev) => ({
                      ...prev,
                      grid: {
                        ...prev.grid,
                        dynamicRules: {
                          ...prev.grid.dynamicRules,
                          hideOutOfStock: e.target.checked,
                        },
                      },
                    }))
                  }
                  className="accent-blue-500 w-3.5 h-3.5"
                />
              </label>

              {doc.grid.dynamicRules.pinnedCardIds.length > 0 && (
                <div className="flex items-center justify-between text-[11px] bg-amber-500/10 border border-amber-500/25 rounded px-2 py-1 text-amber-200">
                  <span>{doc.grid.dynamicRules.pinnedCardIds.length} {tr(locale, 'pinnedCountSuffix')}</span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateDoc((prev) => ({
                        ...prev,
                        grid: {
                          ...prev.grid,
                          dynamicRules: { ...prev.grid.dynamicRules, pinnedCardIds: [] },
                        },
                      }))
                    }
                    className="underline hover:text-white"
                  >
                    {tr(locale, 'clearBtn')}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="space-y-2">
          {renderSectionTitle(tr(locale, 'gridRulesTitle'))}
          <label className="flex items-center justify-between text-xs cursor-pointer">
            <span className="text-zinc-300">{tr(locale, 'autoFomoRule')}</span>
            <input
              type="checkbox"
              checked={doc.grid.conditionalRules.autoQuickOrderLowStock}
              onChange={(e) =>
                onUpdateDoc((prev) => ({
                  ...prev,
                  grid: {
                    ...prev.grid,
                    conditionalRules: {
                      ...prev.grid.conditionalRules,
                      autoQuickOrderLowStock: e.target.checked,
                    },
                  },
                }))
              }
              className="accent-blue-500 w-3.5 h-3.5"
            />
          </label>
          <label className="flex items-center justify-between text-xs cursor-pointer">
            <span className="text-zinc-300">{tr(locale, 'autoBestSellerRule')}</span>
            <input
              type="checkbox"
              checked={doc.grid.conditionalRules.autoBestSellerBadge}
              onChange={(e) =>
                onUpdateDoc((prev) => ({
                  ...prev,
                  grid: {
                    ...prev.grid,
                    conditionalRules: {
                      ...prev.grid.conditionalRules,
                      autoBestSellerBadge: e.target.checked,
                    },
                  },
                }))
              }
              className="accent-blue-500 w-3.5 h-3.5"
            />
          </label>
        </div>
      </div>
    );
  };

  const renderHeroInspector = () => {
    const resolvedHero = resolveHeroForBreakpoint(doc.hero, breakpoint);
    return (
      <div className="space-y-3">
        {renderSectionTitle(tr(locale, 'heroBannerTitle'), <BreakpointBadge />)}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label className="text-[11px] text-zinc-400">{tr(locale, 'headlineField')}</label>
            <button
              type="button"
              data-testid="typograf-hero-headline"
              onClick={() =>
                onUpdateDoc((prev) => ({
                  ...prev,
                  hero: { ...prev.hero, headline: applyTypograf(prev.hero.headline) },
                }))
              }
              title={tr(locale, 'typografTooltip')}
              className="px-1.5 py-0.5 rounded bg-white/[0.06] hover:bg-blue-600/25 border border-white/10 text-[10px] font-mono text-blue-300 flex items-center gap-1"
            >
              <Pilcrow className="w-2.5 h-2.5" />
              <span>{tr(locale, 'typografBtn')}</span>
            </button>
          </div>
          <input
            type="text"
            value={doc.hero.headline}
            onChange={(e) =>
              onUpdateDoc((prev) => ({
                ...prev,
                hero: { ...prev.hero, headline: e.target.value },
              }))
            }
            className="w-full bg-[#0E1014] border border-white/[0.1] rounded px-2.5 py-1.5 text-xs text-zinc-100"
          />
        </div>
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label className="text-[11px] text-zinc-400">{tr(locale, 'subtitleField')}</label>
            <button
              type="button"
              data-testid="typograf-hero-subtitle"
              onClick={() =>
                onUpdateDoc((prev) => ({
                  ...prev,
                  hero: { ...prev.hero, subtitle: applyTypograf(prev.hero.subtitle) },
                }))
              }
              title={tr(locale, 'typografTooltip')}
              className="px-1.5 py-0.5 rounded bg-white/[0.06] hover:bg-blue-600/25 border border-white/10 text-[10px] font-mono text-blue-300 flex items-center gap-1"
            >
              <Pilcrow className="w-2.5 h-2.5" />
              <span>{tr(locale, 'typografBtn')}</span>
            </button>
          </div>
          <textarea
            rows={3}
            value={doc.hero.subtitle}
            onChange={(e) =>
              onUpdateDoc((prev) => ({
                ...prev,
                hero: { ...prev.hero, subtitle: e.target.value },
              }))
            }
            className="w-full bg-[#0E1014] border border-white/[0.1] rounded px-2.5 py-1.5 text-xs text-zinc-100 resize-none"
          />
        </div>

        <div className="flex items-center justify-between text-xs gap-2">
          <span className="text-zinc-400">{tr(locale, 'alignmentField')}</span>
          <div className="flex items-center bg-[#0E1014] border border-white/[0.08] rounded p-0.5">
            {(
              [
                { id: 'left', icon: AlignLeft },
                { id: 'center', icon: AlignCenter },
                { id: 'right', icon: AlignRight },
              ] as const
            ).map(({ id, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() =>
                  onUpdateDoc((prev) => ({
                    ...prev,
                    hero: { ...prev.hero, alignment: id },
                  }))
                }
                className={`p-1 rounded ${
                  doc.hero.alignment === id
                    ? 'bg-zinc-800 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between text-xs gap-2">
          <span className="text-zinc-400">{tr(locale, 'titleSizeField')}</span>
          <div className="flex items-center gap-1.5 w-32 min-w-0 shrink-0">
            <input
              type="range"
              min={18}
              max={36}
              value={resolvedHero.headlineSize}
              onChange={(e) => {
                const sz = Number(e.target.value);
                onUpdateDoc((prev) => {
                  if (breakpoint === 'desktop') {
                    return { ...prev, hero: { ...prev.hero, headlineSize: sz } };
                  }
                  return {
                    ...prev,
                    hero: {
                      ...prev.hero,
                      breakpoints: {
                        ...prev.hero.breakpoints,
                        [breakpoint]: {
                          ...prev.hero.breakpoints[breakpoint],
                          headlineSize: sz,
                        },
                      },
                    },
                  };
                });
              }}
              className="flex-1 min-w-0 w-full accent-blue-500"
            />
            <span className="font-mono text-[11px] tabular-nums text-zinc-300 w-9 text-right shrink-0">
              {resolvedHero.headlineSize}px
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs gap-2">
          <span className="text-zinc-400">{isPro ? tr(locale, 'paddingYField') : tr(locale, 'liteVerticalSpacing')}</span>
          <div className="flex items-center gap-1.5 w-32 min-w-0 shrink-0">
            <input
              type="range"
              min={16}
              max={64}
              step={2}
              value={resolvedHero.paddingY}
              onChange={(e) => {
                const py = Number(e.target.value);
                onUpdateDoc((prev) => {
                  if (breakpoint === 'desktop') {
                    return { ...prev, hero: { ...prev.hero, paddingY: py } };
                  }
                  return {
                    ...prev,
                    hero: {
                      ...prev.hero,
                      breakpoints: {
                        ...prev.hero.breakpoints,
                        [breakpoint]: {
                          ...prev.hero.breakpoints[breakpoint],
                          paddingY: py,
                        },
                      },
                    },
                  };
                });
              }}
              className="flex-1 min-w-0 w-full accent-blue-500"
            />
            <span className="font-mono text-[11px] tabular-nums text-zinc-300 w-9 text-right shrink-0">
              {resolvedHero.paddingY}px
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs gap-2">
          <span className="text-zinc-400">{tr(locale, 'ctaLabelField')}</span>
          <input
            type="text"
            value={doc.hero.ctaLabel}
            onChange={(e) =>
              onUpdateDoc((prev) => ({
                ...prev,
                hero: { ...prev.hero, ctaLabel: e.target.value },
              }))
            }
            className="w-32 bg-[#0E1014] border border-white/[0.1] rounded px-2 py-1 text-xs text-zinc-100"
          />
        </div>

        <div className="flex items-center justify-between text-xs gap-2">
          <span className="text-zinc-400">{tr(locale, 'ctaColorField')}</span>
          <div className="flex items-center gap-1.5 w-32 bg-[#0E1014] border border-white/[0.1] rounded px-1.5 py-1">
            <input
              type="color"
              value={doc.hero.ctaBg}
              onChange={(e) =>
                onUpdateDoc((prev) => ({
                  ...prev,
                  hero: { ...prev.hero, ctaBg: e.target.value },
                }))
              }
              className="w-5 h-4 bg-transparent border-0 cursor-pointer p-0"
            />
            <span className="font-mono text-[11px] text-zinc-200 uppercase">
              {doc.hero.ctaBg}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs gap-2">
          <span className="text-zinc-400">{tr(locale, 'capsuleBgField')}</span>
          <div className="flex items-center gap-1.5 w-32 bg-[#0E1014] border border-white/[0.1] rounded px-1.5 py-1">
            <input
              type="color"
              value={doc.hero.accentCardBg}
              onChange={(e) =>
                onUpdateDoc((prev) => ({
                  ...prev,
                  hero: { ...prev.hero, accentCardBg: e.target.value },
                }))
              }
              className="w-5 h-4 bg-transparent border-0 cursor-pointer p-0"
            />
            <span className="font-mono text-[11px] text-zinc-200 uppercase">
              {doc.hero.accentCardBg}
            </span>
          </div>
        </div>

        <div className="space-y-1 pt-1 border-t border-white/[0.06]">
          <div className="flex items-center justify-between text-[11px] text-zinc-400">
            <span>{locale === 'ru' ? 'URL фото в Hero' : 'Hero Image URL'}</span>
            {doc.hero.heroImageUrl && (
              <button
                type="button"
                onClick={() =>
                  onUpdateDoc((prev) => ({
                    ...prev,
                    hero: { ...prev.hero, heroImageUrl: undefined },
                  }))
                }
                className="text-[10px] text-rose-300 hover:text-rose-200"
              >
                {locale === 'ru' ? 'Очистить' : 'Clear'}
              </button>
            )}
          </div>
          <input
            type="text"
            data-testid="inspector-hero-image-input"
            value={doc.hero.heroImageUrl ?? ''}
            placeholder="/assets/aistudio/image_37eabc2e.png"
            onChange={(e) =>
              onUpdateDoc((prev) => ({
                ...prev,
                hero: { ...prev.hero, heroImageUrl: e.target.value || undefined },
              }))
            }
            className="w-full bg-[#0E1014] border border-white/[0.1] rounded px-2.5 py-1 text-[11px] font-mono text-zinc-100 placeholder:text-zinc-600"
          />
        </div>
      </div>
    );
  };

  const renderGenericComponentInspector = () => {
    if (!selectedNode) return null;

    if (selectedNode.kind === 'promo-ticker') {
      const tickerPlugin = pluginRegistry[selectedNode.pluginId || 'sys-promo-ticker'];
      if (tickerPlugin) {
        const effectiveProps = getEffectiveNodePluginProps(doc, selectedNode.id, tickerPlugin);
        return (
          <div className="space-y-3">
            {renderSectionTitle(tr(locale, 'promoTickerTitle'), isPro ? tr(locale, 'globalBadge') : undefined)}
            {isPro && renderPluginHeader(tickerPlugin, selectedNode.id)}
            {typeof effectiveProps.text === 'string' && (
              <div className="flex justify-end">
                <button
                  type="button"
                  data-testid="typograf-promo-ticker"
                  onClick={() =>
                    onUpdateDoc((prev) =>
                      updateNodePluginProps(prev, selectedNode.id, {
                        text: applyTypograf(String(effectiveProps.text)),
                      }),
                    )
                  }
                  className="px-2 py-0.5 rounded bg-white/[0.06] hover:bg-blue-600/25 border border-white/10 text-[10px] font-mono text-blue-300 flex items-center gap-1"
                >
                  <Pilcrow className="w-2.5 h-2.5" />
                  <span>{tr(locale, 'typografBtn')}</span>
                </button>
              </div>
            )}
            <DynamicSchemaRenderer
              schema={tickerPlugin.propsSchema}
              values={effectiveProps}
              catalog={catalog}
              locale={locale}
              onChange={(key, val) =>
                onUpdateDoc((prev) => updateNodePluginProps(prev, selectedNode.id, { [key]: val }))
              }
            />
          </div>
        );
      }
      return (
        <div className="space-y-3">
          {renderSectionTitle(tr(locale, 'promoTickerTitle'), isPro ? tr(locale, 'globalBadge') : undefined)}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-[11px] text-zinc-400">{tr(locale, 'announcementText')}</label>
              <button
                type="button"
                data-testid="typograf-promo-ticker"
                onClick={() =>
                  onUpdateDoc((prev) => ({
                    ...prev,
                    promoTicker: {
                      ...prev.promoTicker,
                      text: applyTypograf(prev.promoTicker.text),
                    },
                  }))
                }
                className="px-1.5 py-0.5 rounded bg-white/[0.06] hover:bg-blue-600/25 border border-white/10 text-[10px] font-mono text-blue-300 flex items-center gap-1"
              >
                <Pilcrow className="w-2.5 h-2.5" />
                <span>{tr(locale, 'typografBtn')}</span>
              </button>
            </div>
            <textarea
              rows={2}
              value={doc.promoTicker.text}
              onChange={(e) =>
                onUpdateDoc((prev) => ({
                  ...prev,
                  promoTicker: { ...prev.promoTicker, text: e.target.value },
                }))
              }
              className="w-full bg-[#0E1014] border border-white/[0.1] rounded px-2 py-1.5 text-xs text-zinc-100 resize-none"
            />
          </div>
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="text-zinc-400">{tr(locale, 'backgroundField')}</span>
            <div className="flex items-center gap-1.5 w-32 bg-[#0E1014] border border-white/[0.1] rounded px-1.5 py-1">
              <input
                type="color"
                value={doc.promoTicker.bgColor}
                onChange={(e) =>
                  onUpdateDoc((prev) => ({
                    ...prev,
                    promoTicker: { ...prev.promoTicker, bgColor: e.target.value },
                  }))
                }
                className="w-5 h-4 bg-transparent border-0 cursor-pointer p-0"
              />
              <span className="font-mono text-[11px] text-zinc-200 uppercase">
                {doc.promoTicker.bgColor}
              </span>
            </div>
          </div>
        </div>
      );
    }

    if (selectedNode.kind === 'header') {
      return (
        <div className="space-y-3">
          {renderSectionTitle(tr(locale, 'globalHeaderTitle'), tr(locale, 'globalBadge'))}
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="text-zinc-400">{tr(locale, 'brandTitleField')}</span>
            <input
              type="text"
              value={doc.header.brandName}
              onChange={(e) =>
                onUpdateDoc((prev) => ({
                  ...prev,
                  header: { ...prev.header, brandName: e.target.value },
                }))
              }
              className="w-32 bg-[#0E1014] border border-white/[0.1] rounded px-2 py-1 text-xs text-zinc-100"
            />
          </div>
          <label className="flex items-center justify-between text-xs cursor-pointer">
            <span className="text-zinc-300">{tr(locale, 'stickyHeader')}</span>
            <input
              type="checkbox"
              checked={doc.header.sticky}
              onChange={(e) =>
                onUpdateDoc((prev) => ({
                  ...prev,
                  header: { ...prev.header, sticky: e.target.checked },
                }))
              }
              className="accent-blue-500"
            />
          </label>
          <label className="flex items-center justify-between text-xs cursor-pointer">
            <span className="text-zinc-300">{tr(locale, 'showSearchIcon')}</span>
            <input
              type="checkbox"
              checked={doc.header.showSearch}
              onChange={(e) =>
                onUpdateDoc((prev) => ({
                  ...prev,
                  header: { ...prev.header, showSearch: e.target.checked },
                }))
              }
              className="accent-blue-500"
            />
          </label>
          <label className="flex items-center justify-between text-xs cursor-pointer">
            <span className="text-zinc-300">{tr(locale, 'showWishlistIcon')}</span>
            <input
              type="checkbox"
              checked={doc.header.showWishlist}
              onChange={(e) =>
                onUpdateDoc((prev) => ({
                  ...prev,
                  header: { ...prev.header, showWishlist: e.target.checked },
                }))
              }
              className="accent-blue-500"
            />
          </label>

          <div className="pt-2 border-t border-white/[0.06] space-y-2">
            <div className="text-[11px] font-medium text-zinc-400">{tr(locale, 'navLinksTitle')}</div>
            <div className="space-y-1">
              {doc.header.navLinks.map((link, idx) => (
                <div key={`${link}-${idx}`} className="flex items-center gap-1">
                  <input
                    type="text"
                    value={link}
                    onChange={(e) =>
                      onUpdateDoc((prev) => {
                        const updated = [...prev.header.navLinks];
                        updated[idx] = e.target.value;
                        return { ...prev, header: { ...prev.header, navLinks: updated } };
                      })
                    }
                    className="flex-1 bg-[#0E1014] border border-white/[0.08] rounded px-2 py-1 text-xs text-zinc-100"
                  />
                  <button
                    type="button"
                    aria-label={`Remove ${link}`}
                    onClick={() =>
                      onUpdateDoc((prev) => ({
                        ...prev,
                        header: {
                          ...prev.header,
                          navLinks: prev.header.navLinks.filter((_, i) => i !== idx),
                        },
                      }))
                    }
                    className="p-1 text-zinc-500 hover:text-rose-400"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newNavLink.trim()) return;
                onUpdateDoc((prev) => ({
                  ...prev,
                  header: {
                    ...prev.header,
                    navLinks: [...prev.header.navLinks, newNavLink.trim()],
                  },
                }));
                setNewNavLink('');
              }}
              className="flex gap-1"
            >
              <input
                type="text"
                value={newNavLink}
                onChange={(e) => setNewNavLink(e.target.value)}
                placeholder={tr(locale, 'addLinkPlaceholder')}
                className="flex-1 bg-[#0E1014] border border-white/[0.08] rounded px-2 py-1 text-xs text-zinc-100"
              />
              <button
                type="submit"
                aria-label="Add navigation link"
                className="px-2 py-1 rounded bg-blue-600 text-white text-xs"
              >
                <Plus className="w-3 h-3" />
              </button>
            </form>
          </div>
        </div>
      );
    }

    if (selectedNode.kind === 'cart-drawer') {
      return (
        <div className="space-y-3">
          {renderSectionTitle(tr(locale, 'cartDrawerTitle'), tr(locale, 'globalBadge'))}
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="text-zinc-400">{tr(locale, 'drawerTitleField')}</span>
            <input
              type="text"
              value={doc.cartDrawer.title}
              onChange={(e) =>
                onUpdateDoc((prev) => ({
                  ...prev,
                  cartDrawer: { ...prev.cartDrawer, title: e.target.value },
                }))
              }
              className="w-32 bg-[#0E1014] border border-white/[0.1] rounded px-2 py-1 text-xs text-zinc-100"
            />
          </div>
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="text-zinc-400">{tr(locale, 'freeShipField')}</span>
            <input
              type="number"
              min={0}
              step={10}
              value={doc.cartDrawer.freeShippingThreshold}
              onChange={(e) =>
                onUpdateDoc((prev) => ({
                  ...prev,
                  cartDrawer: {
                    ...prev.cartDrawer,
                    freeShippingThreshold: Number(e.target.value) || 0,
                  },
                }))
              }
              className="w-24 bg-[#0E1014] border border-white/[0.1] rounded px-2 py-1 text-xs font-mono tabular-nums text-zinc-100"
            />
          </div>
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="text-zinc-400">{tr(locale, 'checkoutCtaField')}</span>
            <input
              type="text"
              value={doc.cartDrawer.checkoutLabel}
              onChange={(e) =>
                onUpdateDoc((prev) => ({
                  ...prev,
                  cartDrawer: { ...prev.cartDrawer, checkoutLabel: e.target.value },
                }))
              }
              className="w-32 bg-[#0E1014] border border-white/[0.1] rounded px-2 py-1 text-xs text-zinc-100"
            />
          </div>
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="text-zinc-400">{tr(locale, 'ctaColorField')}</span>
            <div className="flex items-center gap-1.5 w-32 bg-[#0E1014] border border-white/[0.1] rounded px-1.5 py-1">
              <input
                type="color"
                value={doc.cartDrawer.accentColor}
                onChange={(e) =>
                  onUpdateDoc((prev) => ({
                    ...prev,
                    cartDrawer: { ...prev.cartDrawer, accentColor: e.target.value },
                  }))
                }
                className="w-5 h-4 bg-transparent border-0 cursor-pointer p-0"
              />
              <span className="font-mono text-[11px] text-zinc-200 uppercase">
                {doc.cartDrawer.accentColor}
              </span>
            </div>
          </div>
          <label className="flex items-center justify-between text-xs cursor-pointer">
            <span className="text-zinc-300">{tr(locale, 'crossSellUpsells')}</span>
            <input
              type="checkbox"
              checked={doc.cartDrawer.showCrossSell}
              onChange={(e) =>
                onUpdateDoc((prev) => ({
                  ...prev,
                  cartDrawer: { ...prev.cartDrawer, showCrossSell: e.target.checked },
                }))
              }
              className="accent-blue-500"
            />
          </label>
          <label className="flex items-center justify-between text-xs cursor-pointer">
            <span className="text-zinc-300">{tr(locale, 'promoCodeField')}</span>
            <input
              type="checkbox"
              checked={doc.cartDrawer.enablePromoCode}
              onChange={(e) =>
                onUpdateDoc((prev) => ({
                  ...prev,
                  cartDrawer: { ...prev.cartDrawer, enablePromoCode: e.target.checked },
                }))
              }
              className="accent-blue-500"
            />
          </label>
        </div>
      );
    }

    if (selectedNode.kind === 'filters') {
      return (
        <div className="space-y-3">
          {renderSectionTitle(tr(locale, 'catalogFiltersTitle'))}
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="text-zinc-400">{tr(locale, 'tabStyleField')}</span>
            <select
              value={doc.filters.styleVariant}
              onChange={(e) =>
                onUpdateDoc((prev) => ({
                  ...prev,
                  filters: {
                    ...prev.filters,
                    styleVariant: e.target.value as 'segmented' | 'underline',
                  },
                }))
              }
              className="w-32 bg-[#0E1014] border border-white/[0.1] rounded px-2 py-1 text-xs text-zinc-100"
            >
              <option value="segmented">{tr(locale, 'styleSegmented')}</option>
              <option value="underline">{tr(locale, 'styleUnderline')}</option>
            </select>
          </div>
          <label className="flex items-center justify-between text-xs cursor-pointer">
            <span className="text-zinc-300">{tr(locale, 'showSearchInput')}</span>
            <input
              type="checkbox"
              checked={doc.filters.showSearchInput}
              onChange={(e) =>
                onUpdateDoc((prev) => ({
                  ...prev,
                  filters: { ...prev.filters, showSearchInput: e.target.checked },
                }))
              }
              className="accent-blue-500"
            />
          </label>
          <label className="flex items-center justify-between text-xs cursor-pointer">
            <span className="text-zinc-300">{tr(locale, 'showSortDropdown')}</span>
            <input
              type="checkbox"
              checked={doc.filters.showSortSelect}
              onChange={(e) =>
                onUpdateDoc((prev) => ({
                  ...prev,
                  filters: { ...prev.filters, showSortSelect: e.target.checked },
                }))
              }
              className="accent-blue-500"
            />
          </label>
        </div>
      );
    }

    if (selectedNode.kind === 'trust-badges') {
      const trustPlugin = pluginRegistry[selectedNode.pluginId || 'sys-trust-badges'];
      if (trustPlugin) {
        const effectiveProps = getEffectiveNodePluginProps(doc, selectedNode.id, trustPlugin);
        return (
          <div className="space-y-3">
            {renderSectionTitle(tr(locale, 'trustBadgesTitle'), isPro ? `v${trustPlugin.version}` : undefined)}
            {isPro && renderPluginHeader(trustPlugin, selectedNode.id)}
            <DynamicSchemaRenderer
              schema={trustPlugin.propsSchema}
              values={effectiveProps}
              catalog={catalog}
              locale={locale}
              onChange={(key, val) =>
                onUpdateDoc((prev) => updateNodePluginProps(prev, selectedNode.id, { [key]: val }))
              }
            />
          </div>
        );
      }
      return (
        <div className="space-y-3">
          {renderSectionTitle(tr(locale, 'trustBadgesTitle'))}
          {doc.trustBadges.items.map((tb, idx) => (
            <div key={tb.id} className="p-2 rounded bg-[#0E1014] border border-white/[0.08] space-y-1.5">
              <input
                type="text"
                value={tb.title}
                onChange={(e) =>
                  onUpdateDoc((prev) => {
                    const items = [...prev.trustBadges.items];
                    items[idx] = { ...items[idx], title: e.target.value };
                    return { ...prev, trustBadges: { items } };
                  })
                }
                className="w-full bg-transparent text-xs font-medium text-white focus:outline-none"
              />
              <input
                type="text"
                value={tb.subtitle}
                onChange={(e) =>
                  onUpdateDoc((prev) => {
                    const items = [...prev.trustBadges.items];
                    items[idx] = { ...items[idx], subtitle: e.target.value };
                    return { ...prev, trustBadges: { items } };
                  })
                }
                className="w-full bg-transparent text-[11px] text-zinc-400 focus:outline-none"
              />
            </div>
          ))}
        </div>
      );
    }

    if (selectedNode.kind === 'freeform-section') {
      const section = doc.freeformSections?.[selectedNode.id];
      if (!section) {
        return (
          <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
            Freeform section data missing.
          </div>
        );
      }

      const patchSection = (updater: (prevSec: FreeformSectionConfig) => FreeformSectionConfig) => {
        onUpdateDoc((prev) => {
          const cur = prev.freeformSections?.[selectedNode.id];
          if (!cur) return prev;
          return {
            ...prev,
            freeformSections: {
              ...(prev.freeformSections ?? {}),
              [selectedNode.id]: updater(cur),
            },
          };
        });
      };

      const sortedLayers = [...section.elements].sort((a, b) => b.zIndex - a.zIndex);
      const selectedEl = section.elements.find((el) => el.id === selectedFreeformElementId) ?? null;

      const patchSelectedEl = (updater: (el: FreeformElement) => FreeformElement) => {
        if (!selectedEl) return;
        patchSection((prevSec) => ({
          ...prevSec,
          elements: prevSec.elements.map((el) =>
            el.id === selectedEl.id ? clampFreeformElementBounds(updater(el)) : el,
          ),
        }));
      };

      return (
        <div className="space-y-4">
          {renderSectionTitle(tr(locale, 'freeformSectionTitle'), section.scaleMode === 'auto-scale' ? 'AUTO' : 'GRID')}

          {/* Section Canvas Controls */}
          <div className="pb-3 border-b border-white/[0.07] space-y-2.5">
            <div className="flex items-center justify-between text-xs gap-2">
              <span className="text-zinc-400">{tr(locale, 'scaleModeLabel')}</span>
              <select
                data-testid="freeform-scale-mode-select"
                value={section.scaleMode}
                onChange={(e) =>
                  patchSection((s) => ({
                    ...s,
                    scaleMode: e.target.value as FreeformScaleMode,
                  }))
                }
                className="w-36 bg-[#0E1014] border border-white/[0.1] rounded px-2 py-1 text-xs text-zinc-100"
              >
                <option value="auto-scale">{tr(locale, 'scaleModeAuto')}</option>
                <option value="fixed-grid">{tr(locale, 'scaleModeFixed')}</option>
              </select>
            </div>

            <div className="flex items-center justify-between text-xs gap-2">
              <span className="text-zinc-400">{locale === 'ru' ? 'Высота холста (px)' : 'Canvas Height (px)'}</span>
              <input
                type="number"
                min={220}
                max={1200}
                step={20}
                value={section.baseHeightPx}
                onChange={(e) =>
                  patchSection((s) => ({
                    ...s,
                    baseHeightPx: Math.max(220, Math.min(1200, Number(e.target.value) || 420)),
                  }))
                }
                className="w-24 bg-[#0E1014] border border-white/[0.1] rounded px-2 py-1 text-xs font-mono text-zinc-100"
              />
            </div>

            <div className="flex items-center justify-between text-xs gap-2">
              <span className="text-zinc-400">{tr(locale, 'backgroundField')}</span>
              <div className="flex items-center gap-1.5 w-32 bg-[#0E1014] border border-white/[0.1] rounded px-1.5 py-1">
                <input
                  type="color"
                  value={section.backgroundColor}
                  onChange={(e) =>
                    patchSection((s) => ({ ...s, backgroundColor: e.target.value }))
                  }
                  className="w-5 h-4 bg-transparent border-0 cursor-pointer p-0"
                />
                <span className="font-mono text-[11px] text-zinc-200 uppercase">
                  {section.backgroundColor}
                </span>
              </div>
            </div>
          </div>

          {/* Layer Stack */}
          <div className="pb-3 border-b border-white/[0.07] space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-zinc-400">
              <span className="flex items-center gap-1 font-medium text-zinc-300">
                <Layers className="w-3 h-3 text-blue-400" />
                <span>{locale === 'ru' ? 'Слои Zero Block' : 'Zero Block Layers'}</span>
              </span>
              <span className="font-mono text-[10px]">{sortedLayers.length}</span>
            </div>
            <div className="space-y-1 max-h-36 overflow-y-auto">
              {sortedLayers.map((el) => {
                const isActive = selectedEl?.id === el.id;
                const label =
                  el.text?.slice(0, 18) ||
                  el.iconName ||
                  (el.type === 'sku-badge' ? `SKU: ${el.skuId}` : el.type.toUpperCase());
                return (
                  <button
                    key={el.id}
                    type="button"
                    onClick={() => onSelectFreeformElement?.(el.id)}
                    className={`w-full px-2 py-1 rounded text-left text-[11px] flex items-center justify-between gap-2 ${
                      isActive
                        ? 'bg-blue-600/25 border border-blue-500/40 text-white'
                        : 'bg-[#0E1014] border border-white/[0.06] text-zinc-300 hover:bg-white/[0.05]'
                    }`}
                  >
                    <span className="truncate">{label}</span>
                    <span className="font-mono text-[9px] text-zinc-500">z{el.zIndex}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Freeform Element Properties */}
          {selectedEl && (
            <div className="space-y-3" data-testid="freeform-element-inspector">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-blue-300 uppercase">
                  {selectedEl.type} · z{selectedEl.zIndex}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title="Move forward"
                    onClick={() =>
                      patchSection((s) => ({
                        ...s,
                        elements: reorderFreeformLayer(s.elements, selectedEl.id, 'forward'),
                      }))
                    }
                    className="p-1 rounded bg-[#0E1014] border border-white/10 text-zinc-300 hover:text-white"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    title="Move backward"
                    onClick={() =>
                      patchSection((s) => ({
                        ...s,
                        elements: reorderFreeformLayer(s.elements, selectedEl.id, 'backward'),
                      }))
                    }
                    className="p-1 rounded bg-[#0E1014] border border-white/10 text-zinc-300 hover:text-white"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    title="Delete element"
                    onClick={() => {
                      patchSection((s) => ({
                        ...s,
                        elements: s.elements.filter((item) => item.id !== selectedEl.id),
                      }));
                      onSelectFreeformElement?.(null);
                    }}
                    className="p-1 rounded bg-rose-500/15 border border-rose-500/30 text-rose-300 hover:bg-rose-500/25"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {/* Coordinates */}
              <div className="grid grid-cols-2 gap-1.5 text-xs">
                <label className="space-y-0.5">
                  <span className="text-[10px] text-zinc-500">X (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={96}
                    step={0.5}
                    value={selectedEl.xPct}
                    onChange={(e) =>
                      patchSelectedEl((el) => ({ ...el, xPct: Number(e.target.value) || 0 }))
                    }
                    className="w-full bg-[#0E1014] border border-white/10 rounded px-2 py-1 text-xs font-mono text-zinc-100"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-zinc-500">Y (px)</span>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    step={2}
                    value={selectedEl.yPx}
                    onChange={(e) =>
                      patchSelectedEl((el) => ({ ...el, yPx: Number(e.target.value) || 0 }))
                    }
                    className="w-full bg-[#0E1014] border border-white/10 rounded px-2 py-1 text-xs font-mono text-zinc-100"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-zinc-500">W (%)</span>
                  <input
                    type="number"
                    min={4}
                    max={100}
                    step={0.5}
                    value={selectedEl.widthPct}
                    onChange={(e) =>
                      patchSelectedEl((el) => ({ ...el, widthPct: Number(e.target.value) || 10 }))
                    }
                    className="w-full bg-[#0E1014] border border-white/10 rounded px-2 py-1 text-xs font-mono text-zinc-100"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-zinc-500">H (px)</span>
                  <input
                    type="number"
                    min={24}
                    max={800}
                    step={2}
                    value={selectedEl.heightPx}
                    onChange={(e) =>
                      patchSelectedEl((el) => ({ ...el, heightPx: Number(e.target.value) || 40 }))
                    }
                    className="w-full bg-[#0E1014] border border-white/10 rounded px-2 py-1 text-xs font-mono text-zinc-100"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-1.5 text-xs">
                <label className="space-y-0.5">
                  <span className="text-[10px] text-zinc-500">{locale === 'ru' ? 'Поворот (°)' : 'Rotation (°)'}</span>
                  <input
                    type="number"
                    min={-180}
                    max={180}
                    value={selectedEl.rotation || 0}
                    onChange={(e) =>
                      patchSelectedEl((el) => ({ ...el, rotation: Number(e.target.value) || 0 }))
                    }
                    className="w-full bg-[#0E1014] border border-white/10 rounded px-2 py-1 text-xs font-mono text-zinc-100"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-zinc-500">{locale === 'ru' ? 'Прозрачность' : 'Opacity'}</span>
                  <input
                    type="number"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={selectedEl.styles.opacity ?? 1}
                    onChange={(e) =>
                      patchSelectedEl((el) => ({
                        ...el,
                        styles: { ...el.styles, opacity: Number(e.target.value) || 1 },
                      }))
                    }
                    className="w-full bg-[#0E1014] border border-white/10 rounded px-2 py-1 text-xs font-mono text-zinc-100"
                  />
                </label>
              </div>

              {/* 4-corner Border Radius */}
              <div className="space-y-1">
                <span className="text-[10px] text-zinc-500">
                  {locale === 'ru' ? 'Скругление углов (TL / TR / BR / BL)' : 'Corner Radii (TL / TR / BR / BL)'}
                </span>
                <div className="grid grid-cols-4 gap-1">
                  {[0, 1, 2, 3].map((cornerIdx) => (
                    <input
                      key={cornerIdx}
                      type="number"
                      min={0}
                      max={160}
                      value={selectedEl.borderRadius?.[cornerIdx] ?? 0}
                      onChange={(e) => {
                        const val = Math.max(0, Number(e.target.value) || 0);
                        patchSelectedEl((el) => {
                          const nextBr: [number, number, number, number] = [
                            ...(el.borderRadius ?? [0, 0, 0, 0]),
                          ] as [number, number, number, number];
                          nextBr[cornerIdx] = val;
                          return { ...el, borderRadius: nextBr };
                        });
                      }}
                      className="w-full bg-[#0E1014] border border-white/10 rounded px-1.5 py-1 text-[11px] font-mono text-zinc-100 text-center"
                    />
                  ))}
                </div>
              </div>

              {(selectedEl.type === 'text' || selectedEl.type === 'button') && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-zinc-400">
                      {locale === 'ru' ? 'Текст слоя' : 'Layer Text'}
                    </span>
                    <button
                      type="button"
                      data-testid="typograf-freeform-text"
                      onClick={() =>
                        patchSelectedEl((el) => ({
                          ...el,
                          text: applyTypograf(el.text || ''),
                        }))
                      }
                      className="px-1.5 py-0.5 rounded bg-white/[0.06] hover:bg-blue-600/25 border border-white/10 text-[10px] font-mono text-blue-300 flex items-center gap-1"
                    >
                      <Pilcrow className="w-2.5 h-2.5" />
                      <span>{tr(locale, 'typografBtn')}</span>
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={selectedEl.text || ''}
                    onChange={(e) =>
                      patchSelectedEl((el) => ({ ...el, text: e.target.value }))
                    }
                    className="w-full bg-[#0E1014] border border-white/10 rounded px-2 py-1 text-xs text-zinc-100 resize-none"
                  />
                  {selectedEl.type === 'button' && (
                    <input
                      type="text"
                      value={selectedEl.linkUrl || ''}
                      placeholder="#page-catalog"
                      onChange={(e) =>
                        patchSelectedEl((el) => ({ ...el, linkUrl: e.target.value }))
                      }
                      className="w-full bg-[#0E1014] border border-white/10 rounded px-2 py-1 text-xs font-mono text-zinc-100"
                    />
                  )}
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="text-zinc-400">Font (px)</span>
                    <input
                      type="number"
                      min={10}
                      max={72}
                      value={selectedEl.styles.fontSize || 16}
                      onChange={(e) =>
                        patchSelectedEl((el) => ({
                          ...el,
                          styles: { ...el.styles, fontSize: Number(e.target.value) || 16 },
                        }))
                      }
                      className="w-20 bg-[#0E1014] border border-white/10 rounded px-2 py-1 text-xs font-mono text-zinc-100"
                    />
                  </div>
                </div>
              )}

              {selectedEl.type === 'image' && (
                <div className="space-y-1.5">
                  <span className="text-[11px] text-zinc-400">Image URL</span>
                  <input
                    type="text"
                    value={selectedEl.src || ''}
                    onChange={(e) =>
                      patchSelectedEl((el) => ({ ...el, src: e.target.value }))
                    }
                    className="w-full bg-[#0E1014] border border-white/10 rounded px-2 py-1 text-xs font-mono text-zinc-100"
                  />
                </div>
              )}

              {selectedEl.type === 'shape' && (
                <div className="space-y-1.5">
                  <span className="text-[11px] text-zinc-400">CSS Gradient / Fill</span>
                  <input
                    type="text"
                    value={selectedEl.styles.gradient || ''}
                    placeholder="linear-gradient(135deg, #18181B, #2563EB)"
                    onChange={(e) =>
                      patchSelectedEl((el) => ({
                        ...el,
                        styles: { ...el.styles, gradient: e.target.value || undefined },
                      }))
                    }
                    className="w-full bg-[#0E1014] border border-white/10 rounded px-2 py-1 text-[11px] font-mono text-zinc-100"
                  />
                </div>
              )}

              {selectedEl.type === 'sku-badge' && (
                <div className="space-y-2">
                  <select
                    value={selectedEl.skuId || catalog[0]?.id}
                    onChange={(e) =>
                      patchSelectedEl((el) => ({ ...el, skuId: e.target.value }))
                    }
                    className="w-full bg-[#0E1014] border border-white/10 rounded px-2 py-1 text-xs text-zinc-100"
                  >
                    {catalog.map((skuItem) => (
                      <option key={skuItem.id} value={skuItem.id}>
                        {skuItem.title} (${skuItem.price})
                      </option>
                    ))}
                  </select>
                  <select
                    value={selectedEl.bindingField || 'product.price'}
                    onChange={(e) =>
                      patchSelectedEl((el) => ({
                        ...el,
                        bindingField: e.target.value as CardBindingField,
                      }))
                    }
                    className="w-full bg-[#0E1014] border border-white/10 rounded px-2 py-1 text-xs font-mono text-zinc-100"
                  >
                    <option value="product.price">product.price</option>
                    <option value="product.title">product.title</option>
                    <option value="product.badge">product.badge</option>
                    <option value="product.stock">product.stock</option>
                  </select>
                </div>
              )}

              {selectedEl.type === 'icon' && (
                <div className="space-y-2">
                  <select
                    value={selectedEl.iconName || 'Sparkles'}
                    onChange={(e) =>
                      patchSelectedEl((el) => ({ ...el, iconName: e.target.value }))
                    }
                    className="w-full bg-[#0E1014] border border-white/10 rounded px-2 py-1 text-xs text-zinc-100"
                  >
                    {ICON_CATALOG.map((ic) => (
                      <option key={ic.name} value={ic.name}>
                        {locale === 'ru' ? ic.labelRu : ic.label} ({ic.name})
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="text-zinc-400">Stroke</span>
                    <input
                      type="range"
                      min={1}
                      max={3}
                      step={0.2}
                      value={selectedEl.styles.strokeWidth ?? 1.8}
                      onChange={(e) =>
                        patchSelectedEl((el) => ({
                          ...el,
                          styles: { ...el.styles, strokeWidth: Number(e.target.value) },
                        }))
                      }
                      className="w-28 accent-blue-500"
                    />
                  </div>
                </div>
              )}

              {/* Shared Colors */}
              <div className="grid grid-cols-2 gap-1.5">
                <label className="flex items-center justify-between px-2 py-1 rounded bg-[#0E1014] border border-white/10 text-[11px]">
                  <span className="text-zinc-400">Color</span>
                  <input
                    type="color"
                    value={selectedEl.styles.color || '#09090B'}
                    onChange={(e) =>
                      patchSelectedEl((el) => ({
                        ...el,
                        styles: { ...el.styles, color: e.target.value },
                      }))
                    }
                    className="w-5 h-4 bg-transparent border-0 p-0 cursor-pointer"
                  />
                </label>
                <label className="flex items-center justify-between px-2 py-1 rounded bg-[#0E1014] border border-white/10 text-[11px]">
                  <span className="text-zinc-400">Bg</span>
                  <input
                    type="color"
                    value={selectedEl.styles.backgroundColor || '#FFFFFF'}
                    onChange={(e) =>
                      patchSelectedEl((el) => ({
                        ...el,
                        styles: { ...el.styles, backgroundColor: e.target.value },
                      }))
                    }
                    className="w-5 h-4 bg-transparent border-0 p-0 cursor-pointer"
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      );
    }

    if (selectedNode.kind === 'custom-plugin') {
      const customPlugin = selectedNode.pluginId ? pluginRegistry[selectedNode.pluginId] : undefined;
      if (!customPlugin) {
        return (
          <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
            Plugin "{selectedNode.pluginId}" not found in workspace registry.
          </div>
        );
      }
      const effectiveProps = getEffectiveNodePluginProps(doc, selectedNode.id, customPlugin);
      return (
        <div className="space-y-3">
          {renderSectionTitle(customPlugin.name, isPro ? `v${customPlugin.version}` : undefined)}
          {isPro && renderPluginHeader(customPlugin, selectedNode.id)}
          <DynamicSchemaRenderer
            schema={customPlugin.propsSchema}
            values={effectiveProps}
            catalog={catalog}
            locale={locale}
            onChange={(key, val) =>
              onUpdateDoc((prev) => updateNodePluginProps(prev, selectedNode.id, { [key]: val }))
            }
          />
        </div>
      );
    }

    if (selectedNode.kind === 'featured-collection') {
      return (
        <div className="space-y-3">
          {renderSectionTitle(tr(locale, 'featuredCollectionTitle'))}
          <div className="space-y-1">
            <label className="text-[11px] text-zinc-400">{tr(locale, 'titleField')}</label>
            <input
              type="text"
              value={doc.featuredCollection.title}
              onChange={(e) =>
                onUpdateDoc((prev) => ({
                  ...prev,
                  featuredCollection: {
                    ...prev.featuredCollection,
                    title: e.target.value,
                  },
                }))
              }
              className="w-full bg-[#0E1014] border border-white/[0.1] rounded px-2 py-1 text-xs text-zinc-100"
            />
          </div>
          <div className="space-y-1.5">
            <div className="text-[11px] text-zinc-400">{tr(locale, 'pinnedSkusField')}</div>
            {catalog.slice(0, 6).map((skuItem) => {
              const isPinned = doc.featuredCollection.pinnedSkuIds.includes(skuItem.id);
              return (
                <label key={skuItem.id} className="flex items-center justify-between text-xs cursor-pointer">
                  <span className="text-zinc-300 truncate">{skuItem.title}</span>
                  <input
                    type="checkbox"
                    checked={isPinned}
                    onChange={(e) =>
                      onUpdateDoc((prev) => {
                        const curr = prev.featuredCollection.pinnedSkuIds;
                        const next = e.target.checked
                          ? [...curr, skuItem.id].slice(0, 3)
                          : curr.filter((id) => id !== skuItem.id);
                        return {
                          ...prev,
                          featuredCollection: {
                            ...prev.featuredCollection,
                            pinnedSkuIds: next,
                          },
                        };
                      })
                    }
                    className="accent-blue-500"
                  />
                </label>
              );
            })}
          </div>
        </div>
      );
    }

    if (selectedNode.kind === 'footer') {
      return (
        <div className="space-y-3">
          {renderSectionTitle(tr(locale, 'globalFooterTitle'), tr(locale, 'globalBadge'))}
          <div className="space-y-1">
            <label className="text-[11px] text-zinc-400">{tr(locale, 'copyrightField')}</label>
            <input
              type="text"
              value={doc.footer.copyright}
              onChange={(e) =>
                onUpdateDoc((prev) => ({
                  ...prev,
                  footer: { ...prev.footer, copyright: e.target.value },
                }))
              }
              className="w-full bg-[#0E1014] border border-white/[0.1] rounded px-2 py-1 text-xs text-zinc-100"
            />
          </div>
          <label className="flex items-center justify-between text-xs cursor-pointer">
            <span className="text-zinc-300">{tr(locale, 'newsletterForm')}</span>
            <input
              type="checkbox"
              checked={doc.footer.showNewsletter}
              onChange={(e) =>
                onUpdateDoc((prev) => ({
                  ...prev,
                  footer: { ...prev.footer, showNewsletter: e.target.checked },
                }))
              }
              className="accent-blue-500"
            />
          </label>
        </div>
      );
    }

    if (selectedNode.kind === 'pdp-template') {
      return (
        <div className="space-y-3">
          {renderSectionTitle(tr(locale, 'pdpTemplate'), '/pdp')}
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="text-zinc-400">{tr(locale, 'layoutField')}</span>
            <select
              value={doc.pdp.layoutVariant}
              onChange={(e) =>
                onUpdateDoc((prev) => ({
                  ...prev,
                  pdp: {
                    ...prev.pdp,
                    layoutVariant: e.target.value as 'split' | 'gallery-left',
                  },
                }))
              }
              className="w-32 bg-[#0E1014] border border-white/[0.1] rounded px-2 py-1 text-xs text-zinc-100"
            >
              <option value="gallery-left">{tr(locale, 'galleryLeft')}</option>
              <option value="split">{tr(locale, 'split5050')}</option>
            </select>
          </div>
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="text-zinc-400">{tr(locale, 'ctaLabelField')}</span>
            <input
              type="text"
              value={doc.pdp.ctaLabel}
              onChange={(e) =>
                onUpdateDoc((prev) => ({
                  ...prev,
                  pdp: { ...prev.pdp, ctaLabel: e.target.value },
                }))
              }
              className="w-32 bg-[#0E1014] border border-white/[0.1] rounded px-2 py-1 text-xs text-zinc-100"
            />
          </div>
          {(
            [
              ['showVariants', tr(locale, 'colorwaySwatches')],
              ['showSizeGuide', tr(locale, 'sizeGuideTable')],
              ['showStockStatus', tr(locale, 'liveStockIndicator')],
              ['showCrossSell', tr(locale, 'relatedDropsStrip')],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center justify-between text-xs cursor-pointer">
              <span className="text-zinc-300">{label}</span>
              <input
                type="checkbox"
                checked={doc.pdp[key]}
                onChange={(e) =>
                  onUpdateDoc((prev) => ({
                    ...prev,
                    pdp: { ...prev.pdp, [key]: e.target.checked },
                  }))
                }
                className="accent-blue-500 w-3.5 h-3.5"
              />
            </label>
          ))}
        </div>
      );
    }

    if (selectedNode.kind === 'checkout-template') {
      return (
        <div className="space-y-3">
          {renderSectionTitle(tr(locale, 'checkoutTemplate'), isPro ? '/pay' : undefined)}
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="text-zinc-400">{tr(locale, 'headingField')}</span>
            <input
              type="text"
              value={doc.checkout.title}
              onChange={(e) =>
                onUpdateDoc((prev) => ({
                  ...prev,
                  checkout: { ...prev.checkout, title: e.target.value },
                }))
              }
              className="w-32 bg-[#0E1014] border border-white/[0.1] rounded px-2 py-1 text-xs text-zinc-100"
            />
          </div>
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="text-zinc-400">{tr(locale, 'submitCtaField')}</span>
            <input
              type="text"
              value={doc.checkout.ctaLabel}
              onChange={(e) =>
                onUpdateDoc((prev) => ({
                  ...prev,
                  checkout: { ...prev.checkout, ctaLabel: e.target.value },
                }))
              }
              className="w-32 bg-[#0E1014] border border-white/[0.1] rounded px-2 py-1 text-xs text-zinc-100"
            />
          </div>
          {(
            [
              ['showExpressPay', tr(locale, 'expressPayField')],
              ['showPromoField', tr(locale, 'promoCodeField')],
              ['requirePhone', tr(locale, 'requirePhoneField')],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center justify-between text-xs cursor-pointer">
              <span className="text-zinc-300">{label}</span>
              <input
                type="checkbox"
                checked={doc.checkout[key]}
                onChange={(e) =>
                  onUpdateDoc((prev) => ({
                    ...prev,
                    checkout: { ...prev.checkout, [key]: e.target.checked },
                  }))
                }
                className="accent-blue-500 w-3.5 h-3.5"
              />
            </label>
          ))}

          {/* Payment Gateway & Custom Domain moved to Vendor Dashboard */}
          <div className="pt-2 border-t border-white/[0.07] space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              {locale === 'ru' ? 'Касса и домен магазина' : 'Store Checkout & Domain'}
            </div>
            <p className="text-[11px] text-zinc-400 leading-relaxed">
              {locale === 'ru'
                ? 'Платёжный шлюз (NOWPayments, Cryptomus, WalletConnect), ключи и DNS-домен настраиваются в кабинете продавца.'
                : 'Payment gateway selection (NOWPayments, Cryptomus, WalletConnect), keys, and custom DNS live in Vendor Dashboard.'}
            </p>
            <div className="flex flex-wrap gap-1.5">
              <a
                href="/vendor?tab=payouts"
                className="px-2.5 py-1.5 rounded bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/35 text-blue-200 text-[11px] font-semibold"
              >
                {locale === 'ru' ? 'Касса и выплаты' : 'Payouts & Gateway'}
              </a>
              <a
                href="/vendor?tab=domains"
                className="px-2.5 py-1.5 rounded bg-white/10 hover:bg-white/15 text-zinc-200 text-[11px] font-semibold"
              >
                {locale === 'ru' ? 'Домен и DNS' : 'Domains & DNS'}
              </a>
            </div>
          </div>

          {/* Digital Fulfillment Method & Vault */}
          <div className="pt-2 border-t border-white/[0.07] space-y-2">
            <div className="flex items-center justify-between text-xs gap-2">
              <span className="text-zinc-400">{tr(locale, 'deliveryMethodLabel')}</span>
              <select
                data-testid="inspector-delivery-method"
                value={doc.checkout.deliveryMethod ?? 'instant-digital'}
                onChange={(e) =>
                  onUpdateDoc((prev) => ({
                    ...prev,
                    checkout: {
                      ...prev.checkout,
                      deliveryMethod: e.target.value as DeliveryMethodId,
                    },
                  }))
                }
                className="w-32 bg-[#0E1014] border border-white/[0.1] rounded px-2 py-1 text-xs text-zinc-100"
              >
                <option value="instant-digital">
                  {locale === 'ru' ? 'Мгновенная выдача' : 'Instant Download'}
                </option>
                <option value="license-vault">
                  {locale === 'ru' ? 'Хранилище ключей' : 'License Key Vault'}
                </option>
              </select>
            </div>
            <div className="space-y-1">
              <span className="text-[11px] text-zinc-400">{tr(locale, 'pickupPointLabel')}</span>
              <input
                type="text"
                value={doc.checkout.selectedPickupPoint ?? 'ZenxusBay Encrypted Vault'}
                onChange={(e) =>
                  onUpdateDoc((prev) => ({
                    ...prev,
                    checkout: { ...prev.checkout, selectedPickupPoint: e.target.value },
                  }))
                }
                className="w-full bg-[#0E1014] border border-white/[0.1] rounded px-2 py-1 text-xs text-zinc-100"
              />
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-3">
        {renderSectionTitle(tr(locale, 'productCatalogSection'))}
        <p className="text-xs text-zinc-400 leading-relaxed">
          {tr(locale, 'catalogSectionHelp')}
        </p>
        <button
          type="button"
          onClick={() => onSelect('page-grid')}
          className="w-full py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors"
        >
          {isPro ? tr(locale, 'inspectItemGrid') : tr(locale, 'liteProductGrid')}
        </button>
      </div>
    );
  };

  if (mobileFocusedMode) {
    const mobileAccentSwatches = ['#059669', '#2563EB', '#7C3AED', '#DC2626', '#D97706', '#09090B'];
    return (
      <aside
        aria-label="Mobile focused inspector"
        data-testid="mobile-focused-properties"
        className="w-full h-full bg-[#161920] flex flex-col overflow-hidden"
      >
        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {/* 1. Hero Texts */}
          <div className="p-3.5 rounded-xl bg-[#0E1014] border border-white/[0.08] space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
              {locale === 'ru' ? 'Тексты Hero-экрана' : 'Hero Copy'}
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] text-zinc-400">
                {tr(locale, 'headlineField')}
              </label>
              <input
                type="text"
                data-testid="mobile-hero-headline"
                value={doc.hero.headline}
                onChange={(e) =>
                  onUpdateDoc((prev) => ({
                    ...prev,
                    hero: { ...prev.hero, headline: e.target.value },
                  }))
                }
                className="w-full bg-[#161920] border border-white/[0.12] rounded-lg px-3 py-2 text-sm text-zinc-100"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] text-zinc-400">
                {tr(locale, 'subtitleField')}
              </label>
              <textarea
                rows={3}
                data-testid="mobile-hero-subtitle"
                value={doc.hero.subtitle}
                onChange={(e) =>
                  onUpdateDoc((prev) => ({
                    ...prev,
                    hero: { ...prev.hero, subtitle: e.target.value },
                  }))
                }
                className="w-full bg-[#161920] border border-white/[0.12] rounded-lg px-3 py-2 text-xs text-zinc-100 resize-none"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] text-zinc-400">
                {tr(locale, 'ctaLabelField')}
              </label>
              <input
                type="text"
                data-testid="mobile-hero-cta"
                value={doc.hero.ctaLabel}
                onChange={(e) =>
                  onUpdateDoc((prev) => ({
                    ...prev,
                    hero: { ...prev.hero, ctaLabel: e.target.value },
                  }))
                }
                className="w-full bg-[#161920] border border-white/[0.12] rounded-lg px-3 py-2 text-xs text-zinc-100"
              />
            </div>
          </div>

          {/* 2. Accent Color */}
          <div className="p-3.5 rounded-xl bg-[#0E1014] border border-white/[0.08] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                {locale === 'ru' ? 'Акцентный цвет' : 'Accent Color'}
              </span>
              <span className="font-mono text-xs text-zinc-400 uppercase">
                {doc.themeTokens.primaryAction}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {mobileAccentSwatches.map((hex) => {
                const active = doc.themeTokens.primaryAction.toLowerCase() === hex.toLowerCase();
                return (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Accent ${hex}`}
                    onClick={() =>
                      onUpdateDoc((prev) => ({
                        ...prev,
                        themeTokens: { ...prev.themeTokens, primaryAction: hex },
                        hero: { ...prev.hero, ctaBg: hex },
                        cartDrawer: { ...prev.cartDrawer, accentColor: hex },
                      }))
                    }
                    style={{ backgroundColor: hex }}
                    className={`w-8 h-8 rounded-lg border transition-transform ${
                      active ? 'border-white ring-2 ring-blue-500 scale-105' : 'border-white/20'
                    }`}
                  />
                );
              })}
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#161920] border border-white/12 text-xs text-zinc-200 cursor-pointer">
                <input
                  type="color"
                  aria-label="Custom accent color"
                  value={doc.themeTokens.primaryAction}
                  onChange={(e) => {
                    const hex = e.target.value;
                    onUpdateDoc((prev) => ({
                      ...prev,
                      themeTokens: { ...prev.themeTokens, primaryAction: hex },
                      hero: { ...prev.hero, ctaBg: hex },
                      cartDrawer: { ...prev.cartDrawer, accentColor: hex },
                    }));
                  }}
                  className="w-5 h-5 bg-transparent border-0 p-0 cursor-pointer"
                />
                <span>{locale === 'ru' ? 'Свой' : 'Pick'}</span>
              </label>
            </div>
          </div>

          {/* 3. Sections Visibility & Order */}
          <div className="p-3.5 rounded-xl bg-[#0E1014] border border-white/[0.08] space-y-2.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
              {locale === 'ru' ? 'Секции и порядок' : 'Sections & Order'}
            </div>
            <div className="space-y-1.5">
              {doc.pageOrder.map((sectionId, idx) => {
                const node = doc.nodes[sectionId];
                if (!node) return null;
                return (
                  <div
                    key={sectionId}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[#161920] border border-white/[0.06]"
                  >
                    <span className={`text-xs font-medium truncate ${node.visible ? 'text-zinc-100' : 'text-zinc-500 line-through'}`}>
                      {node.name}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      {onMoveSection && (
                        <>
                          <button
                            type="button"
                            disabled={idx === 0}
                            aria-label={`Move ${node.name} up`}
                            onClick={() => onMoveSection(sectionId, 'up')}
                            className="p-1.5 rounded bg-white/5 text-zinc-300 disabled:opacity-30"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === doc.pageOrder.length - 1}
                            aria-label={`Move ${node.name} down`}
                            onClick={() => onMoveSection(sectionId, 'down')}
                            className="p-1.5 rounded bg-white/5 text-zinc-300 disabled:opacity-30"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      {onToggleSectionVisibility && (
                        <button
                          type="button"
                          onClick={() => onToggleSectionVisibility(sectionId)}
                          className={`px-2 py-1 rounded text-[11px] font-semibold ${
                            node.visible
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-zinc-800 text-zinc-400'
                          }`}
                        >
                          {node.visible ? (locale === 'ru' ? 'Вкл' : 'On') : (locale === 'ru' ? 'Выкл' : 'Off')}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 4. Links to Vendor Studio + Publish */}
          <div className="p-3.5 rounded-xl bg-[#0E1014] border border-white/[0.08] space-y-2.5">
            <div className="text-[11px] text-zinc-400">
              {locale === 'ru'
                ? 'Домен и касса настраиваются в кабинете продавца:'
                : 'Domain and payment gateway live in Vendor Dashboard:'}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <a
                href="/vendor?tab=domains"
                className="py-2 px-3 rounded-lg bg-white/5 hover:bg-white/10 text-center text-xs font-medium text-zinc-200"
              >
                {locale === 'ru' ? 'Домены' : 'Domains'}
              </a>
              <a
                href="/vendor?tab=payouts"
                className="py-2 px-3 rounded-lg bg-white/5 hover:bg-white/10 text-center text-xs font-medium text-zinc-200"
              >
                {locale === 'ru' ? 'Касса' : 'Payouts'}
              </a>
            </div>
            {onOpenPublish && (
              <button
                type="button"
                onClick={onOpenPublish}
                className="w-full py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-semibold"
              >
                {tr(locale, 'publish')}
              </button>
            )}
          </div>
        </div>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Inspector panel"
      className={`${widthClass} bg-[#161920] border-l border-white/[0.08] flex flex-col shrink-0 overflow-hidden`}
    >
      <div className="px-3 py-2 border-b border-white/[0.07] flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <SlidersHorizontal className="w-3.5 h-3.5 text-zinc-400" />
          <h2 className="text-xs font-semibold text-zinc-200 tracking-wide">
            {tr(locale, 'inspector')}
          </h2>
        </div>
        <span className="text-[10px] font-mono uppercase text-zinc-500">
          {complexity}
        </span>
      </div>

      <nav
        aria-label="Selection breadcrumbs"
        className="px-3 py-2 bg-[#11141A] border-b border-white/[0.07] flex items-center flex-wrap gap-1 text-[11px]"
      >
        {breadcrumbs.map((crumb, index) => {
          const isLast = index === breadcrumbs.length - 1;
          return (
            <React.Fragment key={crumb.id}>
              {index > 0 && (
                <ChevronRight className="w-3 h-3 text-zinc-600 shrink-0" />
              )}
              <button
                type="button"
                onClick={() => onSelect(crumb.id)}
                className={`truncate max-w-[110px] transition-colors ${
                  isLast
                    ? 'text-blue-400 font-semibold'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {crumb.name}
              </button>
            </React.Fragment>
          );
        })}
      </nav>

      <div className="flex-1 overflow-y-auto p-3">
        {selectedNode?.kind === 'card' && doc.cards[selectedId]
          ? renderCardInspector(doc.cards[selectedId])
          : selectedNode?.kind === 'grid'
            ? renderGridInspector()
            : selectedNode?.kind === 'hero'
              ? renderHeroInspector()
              : renderGenericComponentInspector()}
      </div>
    </aside>
  );
};

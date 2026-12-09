import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Code2,
  Database,
  Download,
  Image as ImageIcon,
  Layers,
  Plus,
  Puzzle,
  Search,
  Table2,
  X,
} from 'lucide-react';
import {
  CustomMediaAsset,
  Locale,
  ProductSku,
  StorePlugin,
} from '../engine/types';
import { ProductIllustration } from './ProductIllustration';
import { tr } from '../i18n/translations';

interface ContentDrawerModalProps {
  open: boolean;
  locale: Locale;
  catalog: ProductSku[];
  customMedia: CustomMediaAsset[];
  userPlugins: StorePlugin[];
  marketplacePlugins: StorePlugin[];
  onClose: () => void;
  onInsertSkuCard: (sku: ProductSku) => void;
  onInstallPlugin: (plugin: StorePlugin) => void;
  onOpenPluginIde: (pluginId: string) => void;
  onOpenDataTable: () => void;
  onApplyMediaToSelectedSku: (imageUrl: string) => void;
}

export const ContentDrawerModal: React.FC<ContentDrawerModalProps> = ({
  open,
  locale,
  catalog,
  customMedia,
  userPlugins,
  marketplacePlugins,
  onClose,
  onInsertSkuCard,
  onInstallPlugin,
  onOpenPluginIde,
  onOpenDataTable,
  onApplyMediaToSelectedSku,
}) => {
  const [tab, setTab] = useState<'all' | 'plugins' | 'catalog' | 'media'>('all');
  const [query, setQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => searchInputRef.current?.focus(), 20);
    }
  }, [open]);

  const allPlugins = useMemo(() => {
    const seen = new Set<string>();
    const list: StorePlugin[] = [];
    for (const p of [...userPlugins, ...marketplacePlugins]) {
      if (!seen.has(p.id)) {
        seen.add(p.id);
        list.push(p);
      }
    }
    return list;
  }, [marketplacePlugins, userPlugins]);

  const q = query.trim().toLowerCase();
  const filteredPlugins = useMemo(
    () =>
      allPlugins.filter(
        (p) =>
          !q ||
          p.name.toLowerCase().includes(q) ||
          (p.description ?? '').toLowerCase().includes(q) ||
          (p.category ?? '').toLowerCase().includes(q),
      ),
    [allPlugins, q],
  );

  const filteredSkus = useMemo(
    () =>
      catalog.filter(
        (s) =>
          !q ||
          s.title.toLowerCase().includes(q) ||
          s.sku.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q),
      ),
    [catalog, q],
  );

  const filteredMedia = useMemo(() => {
    const vectorPresets = catalog.map((s) => ({
      id: `vec-${s.id}`,
      name: `${s.title} (${s.artworkId})`,
      url: undefined as string | undefined,
      sku: s,
    }));
    const custom = customMedia.map((m) => ({
      id: m.id,
      name: m.name,
      url: m.url,
      sku: undefined as ProductSku | undefined,
    }));
    return [...custom, ...vectorPresets].filter((m) => !q || m.name.toLowerCase().includes(q));
  }, [catalog, customMedia, q]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tr(locale, 'contentDrawerTitle')}
      data-testid="content-drawer-modal"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4 sm:p-8"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl h-[78vh] bg-[#14171D] border border-white/15 rounded-xl shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-white/[0.08] bg-[#101318] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <Layers className="w-4 h-4 text-blue-400" />
            <h2 className="text-sm font-semibold text-white">
              {tr(locale, 'contentDrawerTitle')}
            </h2>
            <kbd className="px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/10 text-[10px] font-mono text-zinc-400">
              Ctrl + Space
            </kbd>
          </div>

          <div className="flex items-center gap-2 flex-1 max-w-md">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                data-testid="content-drawer-search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tr(locale, 'contentDrawerSearch')}
                className="w-full bg-[#0B0D11] border border-white/10 rounded-md pl-8 pr-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenDataTable();
              }}
              className="px-2.5 py-1.5 rounded bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs text-zinc-200 flex items-center gap-1.5 whitespace-nowrap"
            >
              <Table2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>{tr(locale, 'openDataTableBtn')}</span>
            </button>
            <button
              type="button"
              aria-label="Close Content Drawer"
              onClick={onClose}
              className="p-1.5 rounded text-zinc-400 hover:text-white hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-4 py-2 border-b border-white/[0.07] bg-[#161920] flex items-center gap-1.5 shrink-0">
          {(
            [
              { id: 'all', label: locale === 'ru' ? 'Всё' : 'All Assets', count: filteredPlugins.length + filteredSkus.length + filteredMedia.length },
              { id: 'plugins', label: locale === 'ru' ? 'Плагины и блоки' : 'Plugins & Blocks', count: filteredPlugins.length },
              { id: 'catalog', label: locale === 'ru' ? 'Каталог SKU' : 'Catalog SKUs', count: filteredSkus.length },
              { id: 'media', label: locale === 'ru' ? 'Медиа и векторы' : 'Media & Vectors', count: filteredMedia.length },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                tab === t.id
                  ? 'bg-blue-600/25 text-white border border-blue-500/40'
                  : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.05] border border-transparent'
              }`}
            >
              <span>{t.label}</span>
              <span className="font-mono tabular-nums text-[10px] text-zinc-400">{t.count}</span>
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-6">
          {(tab === 'all' || tab === 'plugins') && filteredPlugins.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-300">
                <Puzzle className="w-3.5 h-3.5 text-violet-400" />
                <span>{locale === 'ru' ? 'Плагины и компоненты' : 'Storefront & Custom Plugins'}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredPlugins.map((p) => (
                  <div
                    key={p.id}
                    className="p-3 rounded-lg bg-[#0F1217] border border-white/[0.09] hover:border-blue-500/45 transition-colors flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-xs font-semibold text-white truncate">{p.name}</div>
                        <span className="text-[10px] font-mono text-emerald-300 shrink-0">
                          v{p.version} · {p.targetKind}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-400 line-clamp-2">
                        {p.description || `${p.category ?? 'Custom'} plugin by ${p.author}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onInstallPlugin(p);
                          onClose();
                        }}
                        className="flex-1 py-1.5 px-2.5 rounded bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold flex items-center justify-center gap-1"
                      >
                        <Download className="w-3 h-3" />
                        <span>{locale === 'ru' ? 'Вставить на холст' : 'Insert to Canvas'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onOpenPluginIde(p.id);
                          onClose();
                        }}
                        className="py-1.5 px-2.5 rounded bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 text-[11px] font-mono flex items-center gap-1"
                      >
                        <Code2 className="w-3 h-3" />
                        <span>IDE</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {(tab === 'all' || tab === 'catalog') && filteredSkus.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-300">
                <Database className="w-3.5 h-3.5 text-sky-400" />
                <span>{locale === 'ru' ? 'Каталог товаров (SKU)' : 'Product Catalog SKUs'}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {filteredSkus.map((sku) => (
                  <div
                    key={sku.id}
                    className="p-2.5 rounded-lg bg-[#0F1217] border border-white/[0.09] hover:border-blue-500/45 transition-colors flex flex-col justify-between gap-2"
                  >
                    <div>
                      <div className="h-24 rounded-md bg-zinc-100 flex items-center justify-center p-2 mb-2 relative overflow-hidden">
                        {sku.customImageUrl ? (
                          <img
                            src={sku.customImageUrl}
                            alt={sku.title}
                            referrerPolicy="no-referrer"
                            className="max-h-full w-auto object-contain"
                          />
                        ) : (
                          <ProductIllustration artworkId={sku.artworkId} className="h-20 w-auto" />
                        )}
                      </div>
                      <div className="text-xs font-semibold text-zinc-100 truncate">{sku.title}</div>
                      <div className="text-[10px] font-mono text-zinc-400 flex items-center justify-between mt-0.5 tabular-nums">
                        <span>{sku.sku}</span>
                        <span className="text-zinc-200 font-semibold">${sku.price.toFixed(2)}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onInsertSkuCard(sku);
                        onClose();
                      }}
                      className="w-full py-1.5 rounded bg-white/[0.07] hover:bg-blue-600 text-zinc-100 text-[11px] font-medium flex items-center justify-center gap-1 transition-colors"
                    >
                      <Plus className="w-3 h-3" />
                      <span>{locale === 'ru' ? 'Добавить карточку' : 'Add Card'}</span>
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {(tab === 'all' || tab === 'media') && filteredMedia.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-300">
                <ImageIcon className="w-3.5 h-3.5 text-emerald-400" />
                <span>{locale === 'ru' ? 'Медиа и векторные иллюстрации' : 'Media & Vector Studio'}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
                {filteredMedia.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      if (m.url) {
                        onApplyMediaToSelectedSku(m.url);
                      } else if (m.sku) {
                        onInsertSkuCard(m.sku);
                      }
                      onClose();
                    }}
                    className="p-2 rounded-lg bg-[#0F1217] border border-white/[0.08] hover:border-blue-500/50 text-left transition-colors"
                  >
                    <div className="h-16 rounded bg-zinc-100 flex items-center justify-center p-1 mb-1.5 overflow-hidden">
                      {m.url ? (
                        <img
                          src={m.url}
                          alt={m.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover rounded"
                        />
                      ) : m.sku ? (
                        <ProductIllustration artworkId={m.sku.artworkId} className="h-14 w-auto" />
                      ) : null}
                    </div>
                    <div className="text-[10px] text-zinc-300 truncate">{m.name}</div>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};

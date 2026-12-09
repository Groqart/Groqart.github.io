import React, { useMemo, useState } from 'react';
import {
  Copy,
  Download,
  ExternalLink,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { Locale, ProductSku } from '../engine/types';
import { exportCatalogToCsv } from '../engine/storeEngine';
import { tr } from '../i18n/translations';

interface DataTablePanelProps {
  catalog: ProductSku[];
  isPlaceholderCatalog?: boolean;
  locale: Locale;
  onUpdateSku: (skuId: string, patch: Partial<ProductSku>) => void;
  onAddSku: () => void;
  onDuplicateSku: (skuId: string) => void;
  onDeleteSku: (skuId: string) => void;
  onOpenCsvImport: () => void;
}

const DIGITAL_CATEGORIES = [
  'Software',
  'Design Assets',
  'AI & Prompts',
  'License Keys',
  'Templates',
  'Digital',
];

export const DataTablePanel: React.FC<DataTablePanelProps> = ({
  catalog,
  isPlaceholderCatalog = false,
  locale,
  onUpdateSku,
  onAddSku,
  onDuplicateSku,
  onDeleteSku,
  onOpenCsvImport,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    catalog.forEach((item) => {
      if (item.category) set.add(item.category);
    });
    return Array.from(set);
  }, [catalog]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.filter((item) => {
      if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.sku.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        (item.badge ?? '').toLowerCase().includes(q)
      );
    });
  }, [catalog, categoryFilter, search]);

  const handleExportCsv = () => {
    const csv = exportCatalogToCsv(catalog);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'zenxusbay-catalog.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div data-testid="data-table-panel" className="h-full flex flex-col bg-[#0E1014]">
      <div className="px-3 py-1.5 border-b border-white/[0.07] bg-[#14171D] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative w-52">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={locale === 'ru' ? 'Поиск SKU или названия...' : 'Filter SKU or title...'}
              aria-label="Filter catalog table"
              className="w-full bg-[#0B0D11] border border-white/[0.08] rounded pl-7 pr-2 py-1 text-[11px] text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500/60"
            />
          </div>

          <div className="flex items-center bg-[#0B0D11] border border-white/[0.08] rounded p-0.5 text-[11px] overflow-x-auto max-w-md">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-2 py-0.5 rounded transition-colors whitespace-nowrap ${
                  categoryFilter === cat
                    ? 'bg-zinc-800 text-white font-medium'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <a
            href="/vendor?tab=products"
            className="px-2.5 py-1 rounded bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-zinc-300 text-[11px] font-medium flex items-center gap-1 whitespace-nowrap"
          >
            <ExternalLink className="w-3 h-3 text-blue-400" />
            <span>{locale === 'ru' ? 'Управление товарами (D1)' : 'Manage Real Products'}</span>
          </a>
          <button
            type="button"
            data-testid="data-table-add-sku-btn"
            onClick={onAddSku}
            className="px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{locale === 'ru' ? 'Демо-товар (превью)' : 'Add Preview Item'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenCsvImport}
            className="px-2.5 py-1 rounded bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] text-zinc-200 text-[11px] font-medium flex items-center gap-1 whitespace-nowrap"
          >
            <Upload className="w-3 h-3" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            data-testid="data-table-export-csv-btn"
            onClick={handleExportCsv}
            className="px-2.5 py-1 rounded bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/35 text-emerald-200 text-[11px] font-medium flex items-center gap-1 whitespace-nowrap"
          >
            <Download className="w-3 h-3" />
            <span>{tr(locale, 'exportCsvBtn')}</span>
          </button>
        </div>
      </div>

      <div className="px-3 py-1 bg-blue-950/35 border-b border-blue-500/20 text-[10px] text-blue-200 flex items-center justify-between gap-2 shrink-0">
        <span>
          {isPlaceholderCatalog
            ? locale === 'ru'
              ? 'Показаны демо-товары для предпросмотра. Добавьте реальные товары в кабинете продавца ZenxusBay.'
              : 'Showing demo preview items. Add real digital products in your ZenxusBay Vendor Portal.'
            : locale === 'ru'
              ? 'Живой каталог синхронизирован из D1. Локальные правки здесь действуют только для предпросмотра макета.'
              : 'Live catalog synced from ZenxusBay D1. Edits here affect preview layout only; real SKUs sync on reload.'}
        </span>
      </div>

      <div className="flex-1 overflow-auto">
        <table className="w-full border-collapse text-xs text-left">
          <thead className="sticky top-0 z-10 bg-[#12151B] border-b border-white/[0.08] text-[10px] uppercase tracking-wider text-zinc-400">
            <tr>
              <th className="px-3 py-2 font-semibold w-32">SKU</th>
              <th className="px-3 py-2 font-semibold min-w-[180px]">
                {locale === 'ru' ? 'Название' : 'Title'}
              </th>
              <th className="px-3 py-2 font-semibold w-36">
                {locale === 'ru' ? 'Категория' : 'Category'}
              </th>
              <th className="px-3 py-2 font-semibold w-24 text-right">
                {locale === 'ru' ? 'Цена ($)' : 'Price ($)'}
              </th>
              <th className="px-3 py-2 font-semibold w-28 text-right">
                {locale === 'ru' ? 'Старая ($)' : 'Compare ($)'}
              </th>
              <th className="px-3 py-2 font-semibold w-24 text-center">
                {locale === 'ru' ? 'Лицензия' : 'License'}
              </th>
              <th className="px-3 py-2 font-semibold w-32">
                {locale === 'ru' ? 'Бейдж' : 'Badge'}
              </th>
              <th className="px-3 py-2 font-semibold w-20 text-right">
                {locale === 'ru' ? 'Действия' : 'Actions'}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05]">
            {filtered.map((item) => {
              const catOptions = Array.from(new Set([...DIGITAL_CATEGORIES, item.category || 'Digital']));
              return (
                <tr
                  key={item.id}
                  data-testid={`data-table-row-${item.id}`}
                  className="hover:bg-white/[0.03] transition-colors"
                >
                  <td className="px-2 py-1.5">
                    <input
                      type="text"
                      value={item.sku}
                      aria-label={`SKU code for ${item.title}`}
                      onChange={(e) => onUpdateSku(item.id, { sku: e.target.value })}
                      className="w-full bg-[#14171D] border border-white/[0.07] focus:border-blue-500 rounded px-2 py-1 font-mono text-[11px] text-zinc-200 focus:outline-none"
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <input
                      type="text"
                      value={item.title}
                      aria-label={`Title for ${item.sku}`}
                      onChange={(e) => onUpdateSku(item.id, { title: e.target.value })}
                      className="w-full bg-[#14171D] border border-white/[0.07] focus:border-blue-500 rounded px-2 py-1 text-xs text-zinc-100 focus:outline-none"
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <select
                      value={item.category}
                      aria-label={`Category for ${item.title}`}
                      onChange={(e) =>
                        onUpdateSku(item.id, {
                          category: e.target.value,
                          sizes: ['License'],
                          stock: 999,
                        })
                      }
                      className="w-full bg-[#14171D] border border-white/[0.07] focus:border-blue-500 rounded px-2 py-1 text-[11px] text-zinc-200 focus:outline-none"
                    >
                      {catOptions.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-2 py-1.5">
                    <input
                      type="number"
                      min={0}
                      step={1}
                      data-testid={`data-table-price-${item.id}`}
                      value={item.price}
                      aria-label={`Price for ${item.title}`}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (!Number.isNaN(val) && val >= 0) {
                          onUpdateSku(item.id, { price: val });
                        }
                      }}
                      className="w-full bg-[#14171D] border border-white/[0.07] focus:border-blue-500 rounded px-2 py-1 text-right font-mono tabular-nums text-[11px] text-zinc-100 focus:outline-none"
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={item.compareAtPrice ?? ''}
                      placeholder="—"
                      aria-label={`Compare at price for ${item.title}`}
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        if (!raw) {
                          onUpdateSku(item.id, { compareAtPrice: undefined });
                          return;
                        }
                        const val = Number(raw);
                        if (!Number.isNaN(val) && val >= 0) {
                          onUpdateSku(item.id, { compareAtPrice: val });
                        }
                      }}
                      className="w-full bg-[#14171D] border border-white/[0.07] focus:border-blue-500 rounded px-2 py-1 text-right font-mono tabular-nums text-[11px] text-zinc-300 placeholder:text-zinc-600 focus:outline-none"
                    />
                  </td>
                  <td className="px-2 py-1.5 text-center">
                    <span className="inline-flex px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-mono text-[10px]">
                      {item.sizes[0] || 'License'}
                    </span>
                  </td>
                  <td className="px-2 py-1.5">
                    <input
                      type="text"
                      value={item.badge ?? ''}
                      placeholder="—"
                      aria-label={`Badge for ${item.title}`}
                      onChange={(e) =>
                        onUpdateSku(item.id, { badge: e.target.value || undefined })
                      }
                      className="w-full bg-[#14171D] border border-white/[0.07] focus:border-blue-500 rounded px-2 py-1 text-[11px] text-zinc-200 placeholder:text-zinc-600 focus:outline-none"
                    />
                  </td>
                  <td className="px-2 py-1.5 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        title={locale === 'ru' ? 'Дублировать' : 'Duplicate row'}
                        aria-label={`Duplicate ${item.title}`}
                        onClick={() => onDuplicateSku(item.id)}
                        className="p-1 rounded hover:bg-white/10 text-zinc-400 hover:text-zinc-100"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title={locale === 'ru' ? 'Удалить' : 'Delete row'}
                        aria-label={`Delete ${item.title}`}
                        disabled={catalog.length <= 1}
                        onClick={() => onDeleteSku(item.id)}
                        className="p-1 rounded hover:bg-rose-500/20 text-zinc-400 hover:text-rose-300 disabled:opacity-30"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

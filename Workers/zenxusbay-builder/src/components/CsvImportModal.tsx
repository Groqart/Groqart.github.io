import React, { useState } from 'react';
import { FileSpreadsheet, Upload, X } from 'lucide-react';
import { Locale, ProductSku } from '../engine/types';
import { parseCatalogCsv } from '../engine/storeEngine';
import { tr } from '../i18n/translations';

interface CsvImportModalProps {
  locale: Locale;
  onImport: (skus: ProductSku[]) => void;
  onClose: () => void;
}

const SAMPLE_CSV = `sku,title,category,price,compareAtPrice,stock
SAAS-EDGE-101,Edge SaaS Starter Kit,Software,49,79,999
UI-FIGMA-204,Swiss UI Token System,Design Assets,39,59,999
AI-AGENT-309,RAG & Agent Prompt Pack,AI & Prompts,29,,999`;

export const CsvImportModal: React.FC<CsvImportModalProps> = ({
  locale,
  onImport,
  onClose,
}) => {
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const parsed = parseCatalogCsv(csvText).map((item) => ({
    ...item,
    sizes: ['License'],
    stock: 999,
  }));

  const handleFile = (files: FileList | null) => {
    if (!files || !files[0]) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setCsvText(reader.result);
    };
    reader.readAsText(files[0]);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tr(locale, 'csvImportTitle')}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-[#161920] border border-white/12 rounded-xl shadow-2xl overflow-hidden flex flex-col"
      >
        <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-blue-400" />
            <h2 className="text-sm font-semibold text-white">
              {tr(locale, 'csvImportTitle')}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close CSV import"
            onClick={onClose}
            className="p-1 rounded text-zinc-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3 text-xs">
          <div className="flex items-center justify-between text-zinc-400 gap-2">
            <span className="truncate">{tr(locale, 'csvColumnsHint')}</span>
            <label className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/15 text-zinc-200 cursor-pointer flex items-center gap-1 shrink-0">
              <Upload className="w-3 h-3" />
              <span>{tr(locale, 'uploadCsvBtn')}</span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => handleFile(e.target.files)}
                className="hidden"
              />
            </label>
          </div>

          <textarea
            rows={5}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            aria-label="CSV catalog content"
            className="w-full bg-[#0D0F13] border border-white/10 rounded-lg p-3 font-mono text-[11px] text-zinc-200 focus:outline-none focus:border-blue-500"
          />

          <div className="rounded-lg bg-[#0D0F13] border border-white/[0.06] p-2.5">
            <div className="text-[11px] text-zinc-400 mb-1.5">
              {tr(locale, 'csvPreviewLabel')} ({parsed.length} {tr(locale, 'validSkusDetected')})
            </div>
            <div className="space-y-1 max-h-28 overflow-y-auto">
              {parsed.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between text-[11px] py-0.5 border-b border-white/[0.04] last:border-0"
                >
                  <span className="text-zinc-200 font-medium truncate">
                    {item.title} <span className="font-mono text-zinc-500">({item.sku})</span>
                  </span>
                  <span className="font-mono tabular-nums text-emerald-400">
                    ${item.price.toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="px-5 py-3 bg-[#12151B] border-t border-white/[0.08] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded border border-white/10 text-zinc-300 text-xs"
          >
            {tr(locale, 'cancelBtn')}
          </button>
          <button
            type="button"
            disabled={parsed.length === 0}
            onClick={() => {
              onImport(parsed);
              onClose();
            }}
            className="px-4 py-1.5 rounded bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white font-semibold text-xs"
          >
            {locale === 'ru'
              ? `Импортировать для превью (${parsed.length} SKU)`
              : `Import ${parsed.length} Preview SKUs`}
          </button>
        </div>
      </div>
    </div>
  );
};

import React from 'react';
import { Database } from 'lucide-react';
import { Locale, PluginPropSchema, ProductSku } from '../engine/types';

interface DynamicSchemaRendererProps {
  schema: PluginPropSchema[];
  values: Record<string, any>;
  catalog: ProductSku[];
  locale: Locale;
  onChange: (key: string, value: string | number | boolean) => void;
}

export const DynamicSchemaRenderer: React.FC<DynamicSchemaRendererProps> = ({
  schema,
  values,
  catalog,
  locale,
  onChange,
}) => {
  if (!schema || schema.length === 0) {
    return (
      <div className="text-[11px] text-zinc-500 py-2">
        {locale === 'ru'
          ? 'У этого плагина нет настраиваемых полей в propsSchema.'
          : 'This plugin defines no configurable fields in propsSchema.'}
      </div>
    );
  }

  return (
    <div className="space-y-2.5" data-testid="dynamic-schema-renderer">
      {schema.map((field) => {
        const label = locale === 'ru' && field.labelRu ? field.labelRu : field.label;
        const rawVal = values[field.key] !== undefined ? values[field.key] : field.defaultValue;

        if (field.type === 'boolean') {
          return (
            <label
              key={field.key}
              className="flex items-center justify-between text-xs cursor-pointer gap-2 py-0.5"
            >
              <span className="text-zinc-300 truncate">{label}</span>
              <input
                type="checkbox"
                data-testid={`schema-prop-${field.key}`}
                checked={Boolean(rawVal)}
                onChange={(e) => onChange(field.key, e.target.checked)}
                className="accent-blue-500 w-3.5 h-3.5 shrink-0"
              />
            </label>
          );
        }

        if (field.type === 'color') {
          const hexVal = String(rawVal || '#18181B');
          return (
            <div key={field.key} className="flex items-center justify-between text-xs gap-2">
              <span className="text-zinc-400 truncate">{label}</span>
              <div className="flex items-center gap-1.5 w-32 bg-[#0E1014] border border-white/[0.1] rounded px-1.5 py-1 shrink-0">
                <input
                  type="color"
                  data-testid={`schema-prop-${field.key}`}
                  value={hexVal.startsWith('#') ? hexVal : '#18181B'}
                  onChange={(e) => onChange(field.key, e.target.value)}
                  aria-label={label}
                  className="w-5 h-4 bg-transparent border-0 cursor-pointer p-0"
                />
                <span className="font-mono text-[11px] text-zinc-200 uppercase truncate">
                  {hexVal}
                </span>
              </div>
            </div>
          );
        }

        if (field.type === 'number') {
          return (
            <div key={field.key} className="flex items-center justify-between text-xs gap-2">
              <span className="text-zinc-400 truncate">{label}</span>
              <input
                type="number"
                data-testid={`schema-prop-${field.key}`}
                min={field.min}
                max={field.max}
                step={field.step ?? 1}
                value={Number(rawVal ?? 0)}
                onChange={(e) => onChange(field.key, Number(e.target.value))}
                aria-label={label}
                className="w-28 bg-[#0E1014] border border-white/[0.1] rounded px-2 py-1 text-xs font-mono tabular-nums text-zinc-100 focus:outline-none focus:border-blue-500 shrink-0"
              />
            </div>
          );
        }

        if (field.type === 'select') {
          return (
            <div key={field.key} className="flex items-center justify-between text-xs gap-2">
              <span className="text-zinc-400 truncate">{label}</span>
              <select
                data-testid={`schema-prop-${field.key}`}
                value={String(rawVal ?? '')}
                onChange={(e) => onChange(field.key, e.target.value)}
                aria-label={label}
                className="w-32 bg-[#0E1014] border border-white/[0.1] rounded px-2 py-1 text-xs text-zinc-100 focus:outline-none focus:border-blue-500 shrink-0"
              >
                {(field.options ?? []).map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          );
        }

        if (field.type === 'sku-binding') {
          return (
            <div key={field.key} className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-zinc-400">
                <span className="truncate">{label}</span>
                <span className="inline-flex items-center gap-1 font-mono text-[10px] text-violet-300">
                  <Database className="w-2.5 h-2.5" />
                  SKU
                </span>
              </div>
              <select
                data-testid={`schema-prop-${field.key}`}
                value={String(rawVal ?? catalog[0]?.id ?? '')}
                onChange={(e) => onChange(field.key, e.target.value)}
                aria-label={label}
                className="w-full bg-[#0E1014] border border-violet-500/30 rounded px-2 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-violet-400"
              >
                {catalog.map((sku) => (
                  <option key={sku.id} value={sku.id}>
                    {sku.title} (${sku.price.toFixed(2)})
                  </option>
                ))}
              </select>
            </div>
          );
        }

        return (
          <div key={field.key} className="space-y-1">
            <label className="block text-[11px] text-zinc-400 truncate">{label}</label>
            <input
              type="text"
              data-testid={`schema-prop-${field.key}`}
              value={String(rawVal ?? '')}
              onChange={(e) => onChange(field.key, e.target.value)}
              aria-label={label}
              className="w-full bg-[#0E1014] border border-white/[0.1] rounded px-2.5 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-blue-500"
            />
          </div>
        );
      })}
    </div>
  );
};

import React from 'react';
import {
  Check,
  Code2,
  Cpu,
  KeyRound,
  Layers,
  LayoutTemplate,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import { DIGITAL_TEMPLATES } from '../engine/digitalAdapter';
import type { DigitalTemplateId, DigitalTemplateMode, Locale } from '../engine/types';

interface NewStoreWizardModalProps {
  open: boolean;
  locale: Locale;
  currentTemplateId: DigitalTemplateMode;
  switching: boolean;
  liveProductCount: number;
  onSelectTemplate: (mode: DigitalTemplateMode) => void;
  onClose: () => void;
}

const TEMPLATE_ICON_MAP: Record<DigitalTemplateId, React.ReactNode> = {
  'dev-saas': <Code2 className="w-4 h-4 text-sky-400" />,
  'ui-assets': <Layers className="w-4 h-4 text-zinc-200" />,
  'ai-pack': <Cpu className="w-4 h-4 text-orange-400" />,
  'license-keys': <KeyRound className="w-4 h-4 text-blue-400" />,
  'creator-flagship': <Sparkles className="w-4 h-4 text-amber-300" />,
};

const WIZARD_TEMPLATE_IDS = new Set<DigitalTemplateId>([
  'dev-saas',
  'ui-assets',
  'creator-flagship',
]);

export const NewStoreWizardModal: React.FC<NewStoreWizardModalProps> = ({
  open,
  locale,
  currentTemplateId,
  switching,
  liveProductCount,
  onSelectTemplate,
  onClose,
}) => {
  if (!open) return null;

  const visibleTemplates = DIGITAL_TEMPLATES.filter((tpl) => WIZARD_TEMPLATE_IDS.has(tpl.id));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={locale === 'ru' ? 'Выбор шаблона витрины' : 'Choose Storefront Template'}
      data-testid="new-store-wizard-modal"
      onClick={() => !switching && onClose()}
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl bg-[#161920] border border-white/12 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
      >
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-600/20 border border-blue-500/35 flex items-center justify-center shrink-0">
              <LayoutTemplate className="w-4 h-4 text-blue-400" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-white truncate">
                {locale === 'ru'
                  ? 'Выберите шаблон цифровой витрины или начните с нуля'
                  : 'Choose a Digital Storefront Template or Start Blank'}
              </h2>
              <p className="text-[11px] text-zinc-400 truncate">
                {locale === 'ru'
                  ? `Ваши живые товары из ZenxusBay D1 (${liveProductCount} шт.) сохранятся автоматически.`
                  : `Your live ZenxusBay D1 catalog (${liveProductCount} items) remains intact—only layout and theme switch.`}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={switching}
            aria-label="Close template picker"
            onClick={onClose}
            className="p-1.5 rounded text-zinc-400 hover:text-white hover:bg-white/10 disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {visibleTemplates.map((tpl) => {
            const isActive = currentTemplateId === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                disabled={switching}
                data-testid={`template-card-${tpl.id}`}
                onClick={() => onSelectTemplate(tpl.id)}
                className={`p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between gap-3 disabled:opacity-60 ${
                  isActive
                    ? 'bg-blue-600/15 border-blue-500/60 ring-1 ring-blue-500/40'
                    : 'bg-[#0E1014] border-white/[0.08] hover:border-white/25 hover:bg-[#141820]'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="p-1.5 rounded-lg bg-white/[0.06] border border-white/10 shrink-0">
                        {TEMPLATE_ICON_MAP[tpl.id]}
                      </span>
                      <span className="font-semibold text-white truncate">
                        {locale === 'ru' ? tpl.nameRu : tpl.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className="w-3 h-3 rounded-full border border-white/20"
                        style={{ backgroundColor: tpl.accentHex }}
                      />
                      {isActive && (
                        <span className="px-1.5 py-0.5 rounded bg-blue-500/25 text-blue-200 text-[10px] font-semibold flex items-center gap-0.5">
                          <Check className="w-2.5 h-2.5" />
                          {locale === 'ru' ? 'Активен' : 'Active'}
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="text-[11px] text-zinc-400 leading-relaxed">
                    {locale === 'ru' ? tpl.descriptionRu : tpl.description}
                  </p>
                </div>

                <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500 pt-2 border-t border-white/[0.06]">
                  <span>{tpl.themePresetId}</span>
                  <span>card: {tpl.cardPreset}</span>
                </div>
              </button>
            );
          })}

          <button
            type="button"
            disabled={switching}
            data-testid="template-card-blank"
            onClick={() => onSelectTemplate('blank')}
            className={`p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between gap-3 disabled:opacity-60 ${
              currentTemplateId === 'blank'
                ? 'bg-emerald-600/15 border-emerald-500/60 ring-1 ring-emerald-500/40'
                : 'bg-[#0E1014] border-dashed border-white/20 hover:border-white/40 hover:bg-[#141820]'
            }`}
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="p-1.5 rounded-lg bg-white/[0.06] border border-white/10">
                    <LayoutTemplate className="w-4 h-4 text-emerald-400" />
                  </span>
                  <span className="font-semibold text-white">
                    {locale === 'ru' ? 'С нуля (Blank Canvas)' : 'Start Blank (Clean Canvas)'}
                  </span>
                </div>
                {currentTemplateId === 'blank' && (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/25 text-emerald-200 text-[10px] font-semibold flex items-center gap-0.5">
                    <Check className="w-2.5 h-2.5" />
                    {locale === 'ru' ? 'Активен' : 'Active'}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                {locale === 'ru'
                  ? 'Минимальный каркас: шапка, живой каталог товаров и подвал без промо-секций. Собирайте секции вручную или через Zero Block.'
                  : 'Minimal storefront skeleton: header, live D1 product catalog, and footer only—ready for custom Zero Blocks or AI sections.'}
              </p>
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500 pt-2 border-t border-white/[0.06]">
              <span>swiss-minimal</span>
              <span>header + catalog + footer</span>
            </div>
          </button>
        </div>

        <div className="px-5 py-3 bg-[#12151B] border-t border-white/[0.08] flex items-center justify-between gap-3">
          <div className="text-[11px] text-zinc-400 flex items-center gap-2">
            {switching && <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-400" />}
            <span>
              {switching
                ? locale === 'ru'
                  ? 'Применяем шаблон к витрине...'
                  : 'Applying template to storefront...'
                : locale === 'ru'
                  ? 'Можно переключить шаблон в любой момент без потери товаров.'
                  : 'You can switch templates anytime without losing your D1 catalog.'}
            </span>
          </div>
          <button
            type="button"
            disabled={switching}
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-medium disabled:opacity-40"
          >
            {locale === 'ru' ? 'Продолжить редактирование' : 'Continue Editing'}
          </button>
        </div>
      </div>
    </div>
  );
};

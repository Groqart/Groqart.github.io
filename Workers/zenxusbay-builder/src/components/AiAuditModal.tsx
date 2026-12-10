import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  ArrowUp,
  Check,
  Columns2,
  KeyRound,
  Loader2,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  AiAuditRecommendation,
  AiMerchandisingAuditResult,
  AiProviderConfig,
  Locale,
  ProductSku,
  StoreDocument,
} from '../engine/types';
import {
  applyAiRecommendationsToDoc,
  estimateMonthlyRevenueLift,
  getSkuById,
} from '../engine/storeEngine';
import {
  isInsufficientCreditsError,
  loadByokConfig,
  runMerchandisingAuditWithAi,
} from '../engine/aiProviderClient';
import { tr } from '../i18n/translations';

interface AiAuditModalProps {
  doc: StoreDocument;
  catalog: ProductSku[];
  locale: Locale;
  byokConfig?: AiProviderConfig;
  onOpenAiSettings?: () => void;
  onClose: () => void;
  onApplyHeroSuggestion: (hero: AiMerchandisingAuditResult['heroSuggestion']) => void;
  onApplyCardRecommendation: (rec: AiAuditRecommendation) => void;
  onApplyAll: (result: AiMerchandisingAuditResult) => void;
  onCreateSnapshotFromAi: (result: AiMerchandisingAuditResult) => void;
}

export const AiAuditModal: React.FC<AiAuditModalProps> = ({
  doc,
  catalog,
  locale,
  byokConfig,
  onOpenAiSettings,
  onClose,
  onApplyHeroSuggestion,
  onApplyCardRecommendation,
  onApplyAll,
  onCreateSnapshotFromAi,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isCreditError, setIsCreditError] = useState(false);
  const [result, setResult] = useState<AiMerchandisingAuditResult | null>(null);
  const [appliedIds, setAppliedIds] = useState<Record<string, boolean>>({});
  const activeConfig = byokConfig ?? loadByokConfig();

  const runAudit = async () => {
    setLoading(true);
    setError(null);
    setIsCreditError(false);
    try {
      const cardIds = doc.nodes['page-grid']?.childrenIds ?? [];
      const cardsPayload = cardIds.map((cid) => {
        const card = doc.cards[cid];
        const sku = getSkuById(card?.skuId ?? '', catalog);
        return {
          cardId: cid,
          sku: sku.sku,
          title: sku.title,
          category: sku.category,
          price: sku.price,
          compareAtPrice: sku.compareAtPrice,
          stock: sku.stock,
          preset: card?.preset ?? 'marketplace',
          views: sku.analytics.views,
          addToCartRate: sku.analytics.addToCartRate,
          revenue: sku.analytics.revenue,
        };
      });

      const fullCatalogPayload = catalog.map((s) => ({
        id: s.id,
        sku: s.sku,
        title: s.title,
        category: s.category,
        price: s.price,
        compareAtPrice: s.compareAtPrice,
        stock: s.stock,
        views: s.analytics.views,
        addToCartRate: s.analytics.addToCartRate,
        revenue: s.analytics.revenue,
      }));

      const audit = await runMerchandisingAuditWithAi(
        {
          storeName: doc.header.brandName,
          hero: {
            headline: doc.hero.headline,
            subtitle: doc.hero.subtitle,
            ctaLabel: doc.hero.ctaLabel,
          },
          dynamicRules: {
            sourceMode: doc.grid.sourceMode,
            ...doc.grid.dynamicRules,
          },
          cards: cardsPayload,
          fullCatalog: fullCatalogPayload,
        },
        activeConfig,
      );
      setResult(audit.result);
      setAppliedIds({});
    } catch (err: unknown) {
      setIsCreditError(isInsufficientCreditsError(err));
      setError(err instanceof Error ? err.message : 'Unable to complete AI audit.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tr(locale, 'aiModalTitle')}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-[#161920] border border-white/12 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
      >
        <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-violet-400 shrink-0" />
            <h2 className="text-sm font-semibold text-white truncate">
              {tr(locale, 'aiModalTitle')}
            </h2>
            <span
              data-testid="audit-provider-badge"
              className="px-1.5 py-0.5 rounded bg-[#0D0F13] border border-white/10 font-mono text-[10px] text-zinc-300 shrink-0"
            >
              {activeConfig.apiKey.trim()
                ? `${activeConfig.provider}:${activeConfig.model} (BYOK)`
                : 'openrouter (Platform Credits)'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {onOpenAiSettings && (
              <button
                type="button"
                data-testid="audit-open-byok-btn"
                onClick={onOpenAiSettings}
                className="px-2 py-1 rounded bg-[#0D0F13] border border-white/10 hover:border-emerald-500/40 text-[11px] text-emerald-300 flex items-center gap-1"
              >
                <KeyRound className="w-3 h-3" />
                <span>BYOK</span>
              </button>
            )}
            <button
              type="button"
              aria-label="Close AI audit"
              onClick={onClose}
              className="p-1 rounded text-zinc-400 hover:text-white hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {!result && !loading && !error && (
            <div className="space-y-3">
              <p className="text-zinc-300 leading-relaxed">
                {locale === 'ru'
                  ? 'Анализ текущей сетки, правил динамического мерчандайзинга, всего каталога цифровых товаров и Hero-копирайта для поиска точек роста конверсии.'
                  : 'Analyze your live grid order, dynamic merchandising rules, full digital catalog, and Hero copy to uncover conversion uplifts.'}
              </p>
              <button
                type="button"
                onClick={runAudit}
                className="w-full py-2.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <Sparkles className="w-4 h-4" />
                <span>
                  {locale === 'ru' ? 'Запустить AI аудит' : 'Run Live Merchandising Audit'}
                </span>
              </button>
            </div>
          )}

          {loading && (
            <div className="py-10 flex flex-col items-center justify-center gap-2.5 text-zinc-300">
              <Loader2 className="w-6 h-6 text-violet-400 animate-spin" />
              <span>
                {locale === 'ru'
                  ? 'Анализ телеметрии конверсии и каталога товаров...'
                  : 'Analyzing grid conversion telemetry & catalog items...'}
              </span>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-200 space-y-2">
              <div className="flex items-center gap-2 font-semibold">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>
                  {locale === 'ru' ? 'AI аудит временно недоступен' : 'AI Merchandising Audit Unavailable'}
                </span>
              </div>
              <p className="text-[11px] text-rose-200/80 leading-relaxed">{error}</p>
              <div className="flex flex-wrap items-center gap-2">
                {isCreditError && (
                  <a
                    href="/vendor?tab=payouts"
                    className="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold"
                  >
                    {locale === 'ru' ? 'Пополнить кредиты' : 'Top Up Credits'}
                  </a>
                )}
                {isCreditError && onOpenAiSettings && (
                  <button
                    type="button"
                    onClick={onOpenAiSettings}
                    className="px-3 py-1 rounded bg-white/10 hover:bg-white/20 text-white text-[11px] font-medium"
                  >
                    {locale === 'ru' ? 'Указать BYOK-ключ' : 'Set BYOK Key'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={runAudit}
                  className="px-3 py-1 rounded bg-rose-600/30 hover:bg-rose-600/40 text-white text-[11px] font-medium"
                >
                  {locale === 'ru' ? 'Повторить' : 'Retry Audit'}
                </button>
              </div>
            </div>
          )}

          {result && (() => {
            const projectedDoc = applyAiRecommendationsToDoc(doc, result, catalog);
            const lift = estimateMonthlyRevenueLift(doc, projectedDoc, catalog);
            return (
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-2">
                  <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30">
                    <div className="text-[10px] font-medium text-emerald-300 flex items-center gap-1">
                      <TrendingUp className="w-3 h-3" />
                      <span>{tr(locale, 'estMonthlyLift')}</span>
                    </div>
                    <div className="font-mono text-base font-bold text-emerald-300 tabular-nums mt-0.5">
                      {lift.estimatedMonthlyLiftUsd >= 0
                        ? `+$${lift.estimatedMonthlyLiftUsd.toLocaleString()}/mo`
                        : `-$${Math.abs(lift.estimatedMonthlyLiftUsd).toLocaleString()}/mo`}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#0D0F13] border border-white/[0.08]">
                    <div className="text-[10px] font-medium text-zinc-400">
                      {tr(locale, 'projectedRevenue')}
                    </div>
                    <div className="font-mono text-base font-bold text-white tabular-nums mt-0.5">
                      ${lift.projectedMonthlyRevenueUsd.toLocaleString()}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#0D0F13] border border-white/[0.08]">
                    <div className="text-[10px] font-medium text-zinc-400">
                      {tr(locale, 'estAtc')}
                    </div>
                    <div className="font-mono text-base font-bold text-blue-300 tabular-nums mt-0.5">
                      {lift.atcDeltaPct >= 0 ? `+${lift.atcDeltaPct}%` : `${lift.atcDeltaPct}%`}
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-[#0D0F13] border border-white/[0.08]">
                  <div className="text-[11px] font-semibold text-violet-300 mb-1">
                    {locale === 'ru' ? 'CRO резюме' : 'Executive CRO Summary'}
                  </div>
                  <p className="text-zinc-200 leading-relaxed">{result.summary}</p>
                </div>

                <div className="p-3 rounded-lg bg-[#0D0F13] border border-white/[0.08] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-zinc-200">
                      {locale === 'ru' ? 'Улучшение Hero-баннера' : 'Hero Copy Upgrade'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onApplyHeroSuggestion(result.heroSuggestion);
                        setAppliedIds((p) => ({ ...p, hero: true }));
                      }}
                      className={`px-2.5 py-1 rounded text-[11px] font-medium flex items-center gap-1 ${
                        appliedIds.hero
                          ? 'bg-emerald-600/20 text-emerald-300'
                          : 'bg-blue-600 hover:bg-blue-500 text-white'
                      }`}
                    >
                      {appliedIds.hero ? <Check className="w-3 h-3" /> : null}
                      <span>{appliedIds.hero ? 'Applied' : 'Apply Hero'}</span>
                    </button>
                  </div>
                  <div className="text-xs font-semibold text-white">
                    {result.heroSuggestion.headline}
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    {result.heroSuggestion.subtitle} · CTA: &ldquo;{result.heroSuggestion.ctaLabel}&rdquo;
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-[11px] font-semibold text-zinc-300">
                    {locale === 'ru' ? 'Оптимизации карточек и замены товаров' : 'Card & Product Optimizations'}
                  </div>
                  {result.cardRecommendations.map((rec) => {
                    const isApplied = appliedIds[rec.cardId];
                    return (
                      <div
                        key={rec.cardId}
                        className="p-3 rounded-lg bg-[#0D0F13] border border-white/[0.08] flex items-start justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-white">{rec.skuTitle}</span>
                            <span className="px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-300 font-mono text-[10px]">
                              {rec.recommendedPreset}
                            </span>
                            {rec.moveToTop && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] flex items-center gap-0.5">
                                <ArrowUp className="w-2.5 h-2.5" />
                                Pin Top
                              </span>
                            )}
                            {rec.replacementSkuTitle && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 text-[10px] flex items-center gap-0.5">
                                <ArrowRightLeft className="w-2.5 h-2.5" />
                                Swap → {rec.replacementSkuTitle}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-zinc-400 leading-relaxed">
                            {rec.reason}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onApplyCardRecommendation(rec);
                            setAppliedIds((p) => ({ ...p, [rec.cardId]: true }));
                          }}
                          className={`px-2.5 py-1 rounded text-[11px] font-medium shrink-0 ${
                            isApplied
                              ? 'bg-emerald-600/20 text-emerald-300'
                              : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-100'
                          }`}
                        >
                          {isApplied ? (locale === 'ru' ? 'Готово' : 'Applied') : (locale === 'ru' ? 'Применить' : 'Apply')}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </div>

        <div className="px-5 py-3 bg-[#12151B] border-t border-white/[0.08] flex items-center justify-between gap-2 flex-wrap">
          {result ? (
            <>
              <button
                type="button"
                onClick={runAudit}
                className="px-3 py-1.5 rounded border border-white/10 text-zinc-300 hover:bg-white/5 text-xs"
              >
                {locale === 'ru' ? 'Перезапустить' : 'Re-run'}
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onCreateSnapshotFromAi(result);
                    onClose();
                  }}
                  className="px-3 py-1.5 rounded bg-blue-600/25 hover:bg-blue-600/40 border border-blue-500/40 text-blue-200 font-medium text-xs flex items-center gap-1.5"
                >
                  <Columns2 className="w-3.5 h-3.5" />
                  <span>{tr(locale, 'createAbSnapshot')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onApplyAll(result);
                    onClose();
                  }}
                  className="px-3.5 py-1.5 rounded bg-violet-600 hover:bg-violet-500 text-white font-semibold text-xs"
                >
                  {tr(locale, 'applyAll')}
                </button>
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="ml-auto px-4 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs"
            >
              {tr(locale, 'close')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useCallback, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileCode,
  FileJson,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Webhook,
  X,
} from 'lucide-react';
import {
  DigitalTemplateMode,
  Locale,
  ProductSku,
  StoreDocument,
  StorePlugin,
  WebhookConfig,
} from '../engine/types';
import {
  buildSchemaOrgJsonLd,
  generateReactStorefrontCode,
  generateStandaloneHtmlBundle,
  resolveGridCards,
} from '../engine/storeEngine';
import { getAuthHeaders } from '../engine/aiProviderClient';
import { tr } from '../i18n/translations';
import { generateQrMatrix } from '../utils/qrCodeSvg';

interface PublishModalProps {
  doc: StoreDocument;
  catalog: ProductSku[];
  locale: Locale;
  pluginRegistry: Record<string, StorePlugin>;
  storeSlug?: string;
  customDomainName?: string | null;
  templateId?: DigitalTemplateMode;
  embedded?: boolean;
  onPublished?: (publishedAt: string) => void;
  onUpdateWebhooks: (patch: Partial<WebhookConfig>) => void;
  onUpdateOgMeta?: (patch: { ogTitle?: string; ogDescription?: string }) => void;
  onClose: () => void;
}

export const PublishModal: React.FC<PublishModalProps> = ({
  doc,
  catalog,
  locale,
  pluginRegistry,
  storeSlug,
  customDomainName,
  templateId = 'dev-saas',
  embedded = false,
  onPublished,
  onUpdateWebhooks,
  onUpdateOgMeta,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'summary' | 'webhooks' | 'react' | 'html' | 'json'>('summary');
  const [copied, setCopied] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishResult, setPublishResult] = useState<{
    slug: string;
    liveUrl: string;
    bundleSizeKb: number;
    publishedAt: string;
  } | null>(null);

  const reactCode = generateReactStorefrontCode(doc, catalog);
  const htmlCode = generateStandaloneHtmlBundle(doc, catalog, pluginRegistry);
  const jsonCode = JSON.stringify(doc, null, 2);
  const schemaLd = buildSchemaOrgJsonLd(doc, catalog);

  const runServerPublish = useCallback(async () => {
    setPublishing(true);
    setPublishError(null);
    try {
      const res = await fetch('/builder/api/publish', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          slug: storeSlug,
          doc,
          publishedHtml: htmlCode,
          templateId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPublishError(data.error || 'Publish failed');
        return;
      }
      const computedKb = Number((new Blob([htmlCode]).size / 1024).toFixed(1));
      const slug = data.slug || storeSlug || 'preview';
      const publishedAt = data.publishedAt || new Date().toISOString();
      setPublishResult({
        slug,
        liveUrl: data.liveUrl || data.storeUrl || `/s/${slug}`,
        bundleSizeKb: computedKb,
        publishedAt,
      });
      onPublished?.(publishedAt);
    } catch (err) {
      setPublishError(err instanceof Error ? err.message : 'Network error during publish');
    } finally {
      setPublishing(false);
    }
  }, [doc, htmlCode, onPublished, storeSlug, templateId]);

  const fallbackPath = `/s/${storeSlug || 'preview'}`;
  const resolvedLiveUrl = publishResult
    ? `${window.location.origin}${publishResult.liveUrl}`
    : `${window.location.origin}${fallbackPath}`;

  const handleCopy = (label: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopied(label);
    setTimeout(() => setCopied(null), 1800);
  };

  const handleDownload = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const customPages = Object.values(doc.pages ?? {}).filter(
    (p) => p.id !== 'home' && !p.isSystemTemplate && p.slug,
  );
  const visibleCards = resolveGridCards(doc, catalog).length;
  const webhooks = doc.webhooks ?? {
    enabled: true,
    target: 'telegram',
    endpointUrl: 'https://api.telegram.org/bot<TOKEN>/sendMessage',
    chatOrStoreId: '@zenxusbay_alerts',
    includeSchemaOrg: true,
  };

  const innerCard = (
    <div
      onClick={(e) => e.stopPropagation()}
      className={
        embedded
          ? 'w-full h-full bg-[#161920] flex flex-col overflow-hidden'
          : 'w-full max-w-3xl bg-[#161920] border border-white/12 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]'
      }
    >
      <div className="px-4 sm:px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <Rocket className="w-4 h-4 text-emerald-400" />
          <h2 className="text-sm font-semibold text-white">
            {tr(locale, 'publishModalTitle')}
          </h2>
        </div>
        {!embedded && (
          <button
            type="button"
            aria-label="Close publish modal"
            onClick={onClose}
            className="p-1 rounded text-zinc-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

        <div className="flex items-center gap-1 px-5 pt-2 bg-[#12151B] border-b border-white/[0.08] text-xs shrink-0 overflow-x-auto">
          {(
            [
              { id: 'summary', label: locale === 'ru' ? 'Обзор' : 'Summary', icon: Rocket },
              { id: 'webhooks', label: tr(locale, 'webhooksSeoTab'), icon: Webhook },
              { id: 'react', label: 'React + Tailwind', icon: Code2 },
              { id: 'html', label: 'Standalone HTML', icon: FileCode },
              { id: 'json', label: 'JSON Schema', icon: FileJson },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`px-2.5 py-2 flex items-center gap-1.5 border-b-2 font-medium transition-colors whitespace-nowrap ${
                activeTab === id
                  ? 'border-emerald-400 text-white'
                  : 'border-transparent text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 text-xs">
          {activeTab === 'summary' && (
            <div className="space-y-4">
              <p className="text-zinc-300 leading-relaxed">
                {publishResult ? (
                  locale === 'ru' ? (
                    <>
                      Витрина <strong className="text-white">{doc.header.brandName}</strong> опубликована в D1 с {visibleCards} активными карточками товаров и токенами (<span className="font-mono text-zinc-200">{doc.themeTokens.primaryAction}</span>).
                    </>
                  ) : (
                    <>
                      Your storefront for <strong className="text-white">{doc.header.brandName}</strong> is published to D1 with {visibleCards} active digital product cards and design tokens (<span className="font-mono text-zinc-200">{doc.themeTokens.primaryAction}</span>).
                    </>
                  )
                ) : locale === 'ru' ? (
                  <>
                    Готово к публикации: <strong className="text-white">{doc.header.brandName}</strong> ({visibleCards} карточек, акцент <span className="font-mono text-zinc-200">{doc.themeTokens.primaryAction}</span>). Нажмите кнопку ниже, чтобы сохранить сборку в D1.
                  </>
                ) : (
                  <>
                    Ready to publish <strong className="text-white">{doc.header.brandName}</strong> ({visibleCards} cards, accent <span className="font-mono text-zinc-200">{doc.themeTokens.primaryAction}</span>). Click the button below to deploy to D1.
                  </>
                )}
              </p>

              <div className="flex items-center gap-2 bg-[#0D0F13] border border-white/[0.08] rounded-lg p-2">
                <span
                  data-testid="publish-live-url"
                  className="font-mono text-emerald-300 truncate flex-1"
                >
                  {publishing
                    ? locale === 'ru'
                      ? 'Публикация витрины в D1...'
                      : 'Publishing storefront to D1...'
                    : resolvedLiveUrl}
                </span>
                {publishResult && (
                  <a
                    href={publishResult.liveUrl}
                    target="_blank"
                    rel="noreferrer"
                    data-testid="publish-open-live-link"
                    className="px-2.5 py-1 rounded bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-500/40 text-emerald-200 font-medium flex items-center gap-1 shrink-0"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>{locale === 'ru' ? 'Открыть сайт' : 'Open Live'}</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => handleCopy('url', resolvedLiveUrl)}
                  className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/15 text-zinc-100 font-medium flex items-center gap-1 shrink-0"
                >
                  {copied === 'url' ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      <span>{tr(locale, 'copiedBtn')}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>{tr(locale, 'copyBtn')}</span>
                    </>
                  )}
                </button>
              </div>

              {publishError && (
                <div className="p-2.5 rounded-lg bg-rose-950/60 border border-rose-500/40 text-rose-200">
                  {publishError}
                </div>
              )}

              {publishResult ? (
                <div className="p-3 rounded-lg bg-emerald-950/25 border border-emerald-500/25 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="flex items-center gap-1.5 text-emerald-200">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                    <span>
                      {locale === 'ru'
                        ? `Опубликовано в D1 · HTML-бандл: ${publishResult.bundleSizeKb} KB · CSP & Sanitizer активны`
                        : `Published to D1 · Bundle: ${publishResult.bundleSizeKb} KB · CSP & HTML Sanitizer active`}
                    </span>
                  </span>
                  <button
                    type="button"
                    data-testid="confirm-publish-btn"
                    onClick={() => void runServerPublish()}
                    disabled={publishing}
                    className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/15 text-zinc-200 flex items-center gap-1"
                  >
                    <RefreshCw className={`w-3 h-3 ${publishing ? 'animate-spin' : ''}`} />
                    <span>{locale === 'ru' ? 'Перепубликовать' : 'Republish'}</span>
                  </button>
                </div>
              ) : (
                <div className="p-3 rounded-lg bg-[#0D0F13] border border-emerald-500/35 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-zinc-300">
                    {locale === 'ru'
                      ? 'Сборка будет записана в storefront_builds только после подтверждения.'
                      : 'Storefront build will be written to D1 only when you confirm.'}
                  </span>
                  <button
                    type="button"
                    data-testid="confirm-publish-btn"
                    disabled={publishing}
                    onClick={() => void runServerPublish()}
                    className="px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-zinc-950 font-semibold text-xs flex items-center gap-1.5"
                  >
                    <Rocket className="w-3.5 h-3.5" />
                    <span>
                      {publishing
                        ? locale === 'ru'
                          ? 'Публикация...'
                          : 'Publishing...'
                        : locale === 'ru'
                          ? 'Опубликовать витрину'
                          : 'Publish Storefront'}
                    </span>
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {customPages.length > 0 && (
                  <div className="p-3 rounded-lg bg-[#0D0F13] border border-white/[0.08] space-y-1.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                      {locale === 'ru' ? 'Страницы витрины' : 'Storefront Pages'}
                    </div>
                    <div className="space-y-1">
                      {customPages.map((pg) => {
                        const pagePath = `${publishResult?.liveUrl || fallbackPath}#${pg.slug}`;
                        return (
                          <div key={pg.id} className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="text-zinc-200 truncate">{pg.title}</span>
                            <a
                              href={pagePath}
                              target="_blank"
                              rel="noreferrer"
                              className="font-mono text-sky-400 hover:underline truncate"
                            >
                              /{pg.slug}
                            </a>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div
                  data-testid="publish-vendor-links-box"
                  className={`p-3 rounded-lg bg-[#0D0F13] border border-white/[0.08] space-y-2.5 ${
                    customPages.length === 0 ? 'md:col-span-2' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                      {locale === 'ru' ? 'Домен и касса магазина' : 'Store Domain & Gateway'}
                    </span>
                    {customDomainName && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-mono truncate max-w-[160px]">
                        {customDomainName}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-400 leading-relaxed">
                    {locale === 'ru'
                      ? 'Кастомный домен, DNS и ключи платёжного шлюза управляются только в кабинете продавца.'
                      : 'Custom domains, DNS verification, and payment gateway keys are managed in Vendor Dashboard.'}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href="/vendor?tab=domains"
                      className="px-2.5 py-1.5 rounded bg-white/10 hover:bg-white/15 text-zinc-100 text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      <span>{locale === 'ru' ? 'Домены и DNS' : 'Domains & DNS'}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    <a
                      href="/vendor?tab=payouts"
                      className="px-2.5 py-1.5 rounded bg-blue-600/25 hover:bg-blue-600/35 border border-blue-500/35 text-blue-200 text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      <span>{locale === 'ru' ? 'Настроить кассу' : 'Configure Gateway'}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-[170px_1fr] gap-3">
                <div className="p-3 rounded-lg bg-[#0D0F13] border border-white/[0.08] flex flex-col items-center justify-center text-center gap-2">
                  {(() => {
                    const matrix = generateQrMatrix(resolvedLiveUrl);
                    const quiet = 2;
                    const dim = matrix.length + quiet * 2;
                    let d = '';
                    for (let r = 0; r < matrix.length; r++) {
                      for (let c = 0; c < matrix.length; c++) {
                        if (matrix[r][c]) {
                          d += `M${c + quiet},${r + quiet}h1v1h-1z`;
                        }
                      }
                    }
                    return (
                      <div className="p-2 rounded-lg bg-white">
                        <svg
                          data-testid="publish-qr-code"
                          viewBox={`0 0 ${dim} ${dim}`}
                          width={120}
                          height={120}
                          shapeRendering="crispEdges"
                          role="img"
                          aria-label={`QR Code for ${resolvedLiveUrl}`}
                        >
                          <rect width={dim} height={dim} fill="#FFFFFF" />
                          <path d={d} fill="#09090B" />
                        </svg>
                      </div>
                    );
                  })()}
                  <span className="text-[10px] text-zinc-400 leading-tight">
                    {tr(locale, 'qrMobilePreview')}
                  </span>
                </div>

                <div className="p-3 rounded-lg bg-[#0D0F13] border border-white/[0.08] space-y-2.5">
                  <div className="grid grid-cols-1 gap-2">
                    <div>
                      <label className="block text-[10px] font-medium text-zinc-400 mb-1">
                        {tr(locale, 'ogTitleLabel')}
                      </label>
                      <input
                        type="text"
                        data-testid="publish-og-title-input"
                        value={doc.ogTitle ?? `${doc.header.brandName} — ${doc.hero.headline}`}
                        onChange={(e) => onUpdateOgMeta?.({ ogTitle: e.target.value })}
                        className="w-full bg-[#141820] border border-white/10 rounded px-2.5 py-1 text-xs text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-medium text-zinc-400 mb-1">
                        {tr(locale, 'ogDescriptionLabel')}
                      </label>
                      <input
                        type="text"
                        data-testid="publish-og-desc-input"
                        value={doc.ogDescription ?? doc.hero.subtitle}
                        onChange={(e) => onUpdateOgMeta?.({ ogDescription: e.target.value })}
                        className="w-full bg-[#141820] border border-white/10 rounded px-2.5 py-1 text-xs text-zinc-100"
                      />
                    </div>
                  </div>

                  <div
                    data-testid="publish-og-preview"
                    className="rounded-lg border-l-4 border-emerald-500 bg-[#151A23] border border-white/[0.08] p-2.5 flex items-center gap-3"
                  >
                    <img
                      src={doc.hero.heroImageUrl || '/assets/aistudio/image_37eabc2e.png'}
                      alt={doc.header.brandName}
                      className="w-12 h-12 rounded object-cover shrink-0 bg-zinc-800"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[9px] font-mono uppercase tracking-wider text-emerald-400">
                        {tr(locale, 'sharePreviewTitle')} · {window.location.host}
                      </div>
                      <div className="text-xs font-semibold text-white truncate">
                        {doc.ogTitle || `${doc.header.brandName} — ${doc.hero.headline}`}
                      </div>
                      <div className="text-[11px] text-zinc-400 truncate">
                        {doc.ogDescription || doc.hero.subtitle}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-3 rounded-lg bg-[#0D0F13] border border-white/[0.06]">
                  <div className="font-mono text-sm font-semibold text-white tabular-nums">
                    {visibleCards}
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-0.5">
                    {tr(locale, 'activeSkusLabel')}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-[#0D0F13] border border-white/[0.06]">
                  <div className="font-mono text-sm font-semibold text-white tabular-nums">
                    {webhooks.includeSchemaOrg ? 'JSON-LD ON' : 'JSON-LD OFF'}
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-0.5">Schema.org Product</div>
                </div>
                <a
                  href="/vendor?tab=payouts"
                  className="p-3 rounded-lg bg-[#0D0F13] border border-white/[0.06] hover:border-emerald-500/40 transition-colors block"
                >
                  <div className="font-mono text-sm font-semibold text-emerald-400">
                    {locale === 'ru' ? 'Касса в кабинете' : 'Vendor Payouts'}
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-0.5">
                    {locale === 'ru' ? 'Управление шлюзом' : 'Gateway settings'}
                  </div>
                </a>
              </div>
            </div>
          )}

          {activeTab === 'webhooks' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-lg bg-[#0D0F13] border border-white/[0.08] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-zinc-100">
                    {locale === 'ru' ? 'Уведомления Telegram о продажах' : 'Telegram Sale Alerts'}
                  </span>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <span className="text-[11px] text-zinc-400">
                      {webhooks.enabled ? tr(locale, 'enabledLabel') : tr(locale, 'disabledLabel')}
                    </span>
                    <input
                      type="checkbox"
                      checked={webhooks.enabled}
                      onChange={(e) => onUpdateWebhooks({ enabled: e.target.checked })}
                      className="accent-emerald-500"
                    />
                  </label>
                </div>

                <div className="space-y-2 pt-1">
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">
                      {locale === 'ru' ? 'Telegram Bot Endpoint' : 'Telegram Bot Endpoint'}
                    </label>
                    <input
                      type="text"
                      value={webhooks.endpointUrl}
                      onChange={(e) => onUpdateWebhooks({ endpointUrl: e.target.value })}
                      className="w-full bg-[#141820] border border-white/[0.1] rounded px-2.5 py-1.5 font-mono text-[11px] text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">
                      {locale === 'ru' ? 'Chat ID / Канал' : 'Chat ID / Channel'}
                    </label>
                    <input
                      type="text"
                      value={webhooks.chatOrStoreId}
                      onChange={(e) => onUpdateWebhooks({ chatOrStoreId: e.target.value })}
                      className="w-full bg-[#141820] border border-white/[0.1] rounded px-2.5 py-1.5 font-mono text-[11px] text-zinc-100"
                    />
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-lg bg-[#0D0F13] border border-white/[0.08] space-y-2">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="font-semibold text-zinc-100">
                    Schema.org JSON-LD (Product + Offer)
                  </span>
                  <input
                    type="checkbox"
                    checked={webhooks.includeSchemaOrg}
                    onChange={(e) => onUpdateWebhooks({ includeSchemaOrg: e.target.checked })}
                    className="accent-emerald-500"
                  />
                </label>
                <pre className="p-2.5 rounded bg-[#0A0C10] border border-white/[0.06] font-mono text-[10px] text-zinc-400 max-h-36 overflow-auto">
                  {schemaLd}
                </pre>
              </div>
            </div>
          )}

          {(activeTab === 'react' || activeTab === 'html' || activeTab === 'json') && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-400">
                  {activeTab === 'react'
                    ? locale === 'ru'
                      ? 'Готовый React + Tailwind компонент с цифровыми лицензиями и SVG'
                      : 'Drop-in React + Tailwind digital storefront with licenses & SVG'
                    : activeTab === 'html'
                      ? locale === 'ru'
                        ? 'Автономный HTML-бандл со всеми секциями и Schema.org JSON-LD'
                        : 'Self-contained HTML bundle with sections, SVG & JSON-LD'
                      : locale === 'ru'
                        ? 'Сырой JSON-документ StoreDocument AST'
                        : 'Raw StoreDocument JSON AST'}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(
                        activeTab,
                        activeTab === 'react'
                          ? reactCode
                          : activeTab === 'html'
                            ? htmlCode
                            : jsonCode,
                      )
                    }
                    className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/15 text-white flex items-center gap-1"
                  >
                    {copied === activeTab ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copied === activeTab ? tr(locale, 'copiedBtn') : tr(locale, 'copyCodeBtn')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (activeTab === 'react') {
                        handleDownload('Storefront.tsx', reactCode, 'text/plain');
                      } else if (activeTab === 'html') {
                        handleDownload('storefront.html', htmlCode, 'text/html');
                      } else {
                        handleDownload('store-engine-schema.json', jsonCode, 'application/json');
                      }
                    }}
                    className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1 font-medium"
                  >
                    <Download className="w-3 h-3" />
                    <span>{tr(locale, 'downloadBtn')}</span>
                  </button>
                </div>
              </div>

              <pre className="p-3 rounded-lg bg-[#0B0D11] border border-white/[0.08] text-[11px] font-mono text-zinc-300 overflow-auto max-h-80 leading-relaxed">
                {activeTab === 'react'
                  ? reactCode
                  : activeTab === 'html'
                    ? htmlCode
                    : jsonCode}
              </pre>
            </div>
          )}
        </div>

        {!embedded && (
          <div className="px-5 py-3 bg-[#12151B] border-t border-white/[0.08] flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-md bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-xs"
            >
              {locale === 'ru' ? 'Готово' : 'Done'}
            </button>
          </div>
        )}
      </div>
  );

  if (embedded) {
    return innerCard;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tr(locale, 'publishModalTitle')}
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      onClick={onClose}
    >
      {innerCard}
    </div>
  );
};

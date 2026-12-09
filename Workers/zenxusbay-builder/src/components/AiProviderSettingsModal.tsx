import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  AI_PROVIDER_CATALOG,
  clearByokKey,
  saveByokConfig,
  testAiConnection,
} from '../engine/aiProviderClient';
import { AiProviderConfig, AiProviderId, Locale } from '../engine/types';
import { tr } from '../i18n/translations';

interface AiProviderSettingsModalProps {
  config: AiProviderConfig;
  locale: Locale;
  onChangeConfig: (next: AiProviderConfig) => void;
  onClose: () => void;
}

export const AiProviderSettingsModal: React.FC<AiProviderSettingsModalProps> = ({
  config,
  locale,
  onChangeConfig,
  onClose,
}) => {
  const [draft, setDraft] = useState<AiProviderConfig>({ ...config });
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
    latencyMs?: number;
    usedServerFallback?: boolean;
  } | null>(null);

  const meta = AI_PROVIDER_CATALOG[draft.provider];
  const presetModelIds = meta.models.map((m) => m.id);
  const isCustomModel = !presetModelIds.includes(draft.model);

  const handleSelectProvider = (provider: AiProviderId) => {
    const nextMeta = AI_PROVIDER_CATALOG[provider];
    const next: AiProviderConfig = {
      ...draft,
      provider,
      model: nextMeta.models[0].id,
    };
    setDraft(next);
    setTestResult(null);
  };

  const handleSave = () => {
    saveByokConfig(draft);
    onChangeConfig(draft);
    onClose();
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    saveByokConfig(draft);
    onChangeConfig(draft);
    try {
      const res = await testAiConnection(draft);
      setTestResult({
        ok: true,
        message: `${res.provider} (${res.model}): "${res.reply}"`,
        latencyMs: res.latencyMs,
        usedServerFallback: res.usedServerFallback,
      });
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Connection failed.',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleClearKey = () => {
    const cleared = clearByokKey(draft);
    setDraft(cleared);
    onChangeConfig(cleared);
    setTestResult(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tr(locale, 'aiSettingsTitle')}
      data-testid="byok-settings-modal"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-[#161920] border border-white/12 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
      >
        <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-white">
              {tr(locale, 'aiSettingsTitle')}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close AI settings"
            onClick={onClose}
            className="p-1 rounded text-zinc-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          <div className="space-y-1.5">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              {locale === 'ru' ? 'Провайдер AI' : 'AI Provider'}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {(Object.keys(AI_PROVIDER_CATALOG) as AiProviderId[]).map((pid) => {
                const active = draft.provider === pid;
                return (
                  <button
                    key={pid}
                    type="button"
                    data-testid={`byok-provider-${pid}`}
                    onClick={() => handleSelectProvider(pid)}
                    className={`px-2.5 py-2 rounded-lg border text-left transition-colors ${
                      active
                        ? 'bg-emerald-600/20 border-emerald-500/50 text-white'
                        : 'bg-[#0D0F13] border-white/[0.08] text-zinc-300 hover:border-white/20'
                    }`}
                  >
                    <div className="font-semibold text-[11px] truncate">
                      {AI_PROVIDER_CATALOG[pid].label}
                    </div>
                    <div className="text-[10px] text-zinc-400 font-mono truncate">{pid}</div>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-zinc-400">{meta.docsHint}</p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="byok-model-select"
              className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400"
            >
              {locale === 'ru' ? 'Модель' : 'Model'}
            </label>
            <select
              id="byok-model-select"
              data-testid="byok-model-select"
              value={isCustomModel ? '__custom__' : draft.model}
              onChange={(e) => {
                if (e.target.value !== '__custom__') {
                  setDraft({ ...draft, model: e.target.value });
                }
              }}
              className="w-full bg-[#0D0F13] border border-white/12 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-emerald-500"
            >
              {meta.models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label} ({m.id})
                </option>
              ))}
              <option value="__custom__">
                {locale === 'ru' ? 'Свой ID модели...' : 'Custom model ID...'}
              </option>
            </select>
            <input
              type="text"
              aria-label="Custom model ID"
              data-testid="byok-model-input"
              value={draft.model}
              onChange={(e) => setDraft({ ...draft, model: e.target.value })}
              placeholder="Model identifier"
              className="w-full bg-[#0D0F13] border border-white/10 rounded-lg px-3 py-1.5 font-mono text-[11px] text-zinc-200 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="byok-apikey-input"
                className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400"
              >
                {locale === 'ru' ? 'Ваш API-ключ (BYOK)' : 'Your API Key (BYOK)'}
              </label>
              {draft.apiKey && (
                <button
                  type="button"
                  data-testid="byok-clear-key-btn"
                  onClick={handleClearKey}
                  className="text-[11px] text-rose-300 hover:text-rose-200 flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>{locale === 'ru' ? 'Удалить ключ' : 'Clear key'}</span>
                </button>
              )}
            </div>
            <div className="relative flex items-center">
              <input
                id="byok-apikey-input"
                type={showKey ? 'text' : 'password'}
                data-testid="byok-apikey-input"
                value={draft.apiKey}
                onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
                placeholder={meta.keyPlaceholder}
                autoComplete="off"
                className="w-full bg-[#0D0F13] border border-white/12 rounded-lg pl-3 pr-9 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-emerald-500"
              />
              <button
                type="button"
                aria-label={showKey ? 'Hide API key' : 'Show API key'}
                onClick={() => setShowKey((v) => !v)}
                className="absolute right-2.5 text-zinc-400 hover:text-white"
              >
                {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-emerald-300/90 bg-emerald-500/10 border border-emerald-500/20 rounded-md px-2.5 py-1.5">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>{tr(locale, 'byokLocalNotice')}</span>
            </div>
            <div className="text-[11px] text-zinc-300 bg-[#0D0F13] border border-white/[0.08] rounded-md px-2.5 py-2 leading-relaxed">
              {draft.apiKey.trim()
                ? locale === 'ru'
                  ? 'Активен режим BYOK: запросы идут через ваш личный ключ, кредиты платформы не списываются.'
                  : 'BYOK Mode active: requests use your own key directly and never deduct Platform AI Credits.'
                : locale === 'ru'
                  ? 'Ключ пуст → режим Platform Credits (OpenRouter): стоимость списывается с предоплаченных кредитов продавца (/vendor?tab=payouts).'
                  : 'No BYOK key → Platform Credits mode (OpenRouter): usage is deducted from your prepaid Seller Credits (/vendor?tab=payouts).'}
            </div>
          </div>

          {(draft.provider === 'openai' || draft.provider === 'openrouter') && (
            <div className="space-y-1">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                {locale === 'ru' ? 'Custom Base URL (опционально)' : 'Custom Base URL (Optional)'}
              </label>
              <input
                type="text"
                value={draft.baseUrl ?? ''}
                onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
                placeholder={
                  draft.provider === 'openrouter'
                    ? 'https://openrouter.ai/api/v1'
                    : 'https://api.openai.com/v1'
                }
                className="w-full bg-[#0D0F13] border border-white/10 rounded-lg px-3 py-1.5 font-mono text-[11px] text-zinc-200 focus:outline-none focus:border-emerald-500"
              />
            </div>
          )}

          {testResult && (
            <div
              data-testid="byok-test-result"
              className={`p-3 rounded-lg border space-y-1 ${
                testResult.ok
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
              }`}
            >
              <div className="flex items-center justify-between font-semibold">
                <span className="flex items-center gap-1.5">
                  {testResult.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-400" />
                  )}
                  <span>
                    {testResult.ok
                      ? locale === 'ru'
                        ? 'Соединение подтверждено'
                        : 'Connection Verified'
                      : locale === 'ru'
                        ? 'Ошибка подключения'
                        : 'Connection Failed'}
                  </span>
                </span>
                {testResult.latencyMs !== undefined && (
                  <span className="font-mono text-[10px] text-emerald-300">
                    {testResult.latencyMs} ms
                    {testResult.usedServerFallback ? ' · Platform Credits' : ' · BYOK'}
                  </span>
                )}
              </div>
              <p className="text-[11px] leading-relaxed break-words">{testResult.message}</p>
            </div>
          )}
        </div>

        <div className="px-5 py-3 bg-[#12151B] border-t border-white/[0.08] flex items-center justify-between gap-2">
          <button
            type="button"
            data-testid="byok-test-connection-btn"
            disabled={testing}
            onClick={handleTest}
            className="px-3 py-1.5 rounded-md bg-blue-600/20 hover:bg-blue-600/35 border border-blue-500/40 text-blue-200 font-medium text-xs flex items-center gap-1.5 disabled:opacity-50"
          >
            {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
            <span>
              {testing ? tr(locale, 'testingConnection') : tr(locale, 'testConnectionBtn')}
            </span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs"
            >
              {tr(locale, 'cancelBtn')}
            </button>
            <button
              type="button"
              data-testid="byok-save-btn"
              onClick={handleSave}
              className="px-3.5 py-1.5 rounded-md bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-xs"
            >
              {locale === 'ru' ? 'Сохранить' : 'Save Settings'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

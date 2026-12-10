import React, { useState } from 'react';
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  Columns2,
  ImagePlus,
  KeyRound,
  Loader2,
  Palette,
  Scissors,
  Sparkles,
  Trash2,
  TrendingUp,
  Trophy,
  Type,
  Wand2,
  Wrench,
  X,
} from 'lucide-react';
import {
  AiProviderConfig,
  Locale,
  ProductSku,
  RsiGenerationMode,
  RsiMemory,
  StoreDocument,
  StorePlugin,
} from '../engine/types';
import type { UnifiedImageAttachment } from '../engine/aiProviderClient';
import { generateStyleMatchedFallbackPlugin } from '../engine/presets';
import {
  estimateRsiMemoryTokens,
  normalizeRsiMemory,
  pruneRsiMemory,
  RSI_MAX_ACTIVE_RULES,
  RSI_MEMORY_TOKEN_BUDGET,
  RsiAutoOptimizeProposal,
  RsiStepLog,
  runRsiAutoOptimizeLoop,
  runRsiLogImprovement,
  runRsiPluginGeneration,
} from '../engine/rsiPluginLoop';
import { eventLogger, LogEntry } from '../engine/eventLogger';
import { tr } from '../i18n/translations';

interface AiArchitectPanelProps {
  doc: StoreDocument;
  catalog: ProductSku[];
  locale: Locale;
  byokConfig: AiProviderConfig;
  rsiMemory: RsiMemory;
  userPlugins: StorePlugin[];
  activePlugin: StorePlugin | null;
  runtimeLogs: LogEntry[];
  onUpdateRsiMemory: (next: RsiMemory) => void;
  onInstallGeneratedPlugin: (plugin: StorePlugin, openIde?: boolean) => void;
  onApplyCroOptimization: (proposal: RsiAutoOptimizeProposal) => void;
  onSnapshotCroOptimization: (proposal: RsiAutoOptimizeProposal) => void;
  onOpenByokSettings: () => void;
  onQuickAiCopy?: () => Promise<void> | void;
  onQuickAiPalette?: () => Promise<void> | void;
  onQuickAiStyleBlock?: () => Promise<void> | void;
}

const PROMPT_PRESETS_RU = [
  'Создай таблицу сравнения лицензий (Personal vs Commercial vs Enterprise) с выбором цвета акцента',
  'Сделай промо-баннер запуска релиза с таймером обратного отсчета и кнопкой быстрого перехода в каталог',
  'Создай виджет проверенного changelog с версией сборки, SHA-256 и кнопкой быстрого скачивания',
];

const PROMPT_PRESETS_EN = [
  'Create a license comparison table (Personal vs Commercial vs Enterprise) bound to theme tokens',
  'Build a release launch countdown banner section with configurable accent CTA action',
  'Create a verified changelog & build status capsule widget with version badge and quick CTA',
];

export const AiArchitectPanel: React.FC<AiArchitectPanelProps> = ({
  doc,
  catalog,
  locale,
  byokConfig,
  rsiMemory,
  userPlugins,
  activePlugin,
  runtimeLogs,
  onUpdateRsiMemory,
  onInstallGeneratedPlugin,
  onApplyCroOptimization,
  onSnapshotCroOptimization,
  onOpenByokSettings,
  onQuickAiCopy,
  onQuickAiPalette,
  onQuickAiStyleBlock,
}) => {
  const [prompt, setPrompt] = useState('');
  const [generationMode, setGenerationMode] = useState<RsiGenerationMode>('rrsi-tournament');
  const [selectedPluginId, setSelectedPluginId] = useState<string>(
    activePlugin?.id || userPlugins[0]?.id || '',
  );
  const [generating, setGenerating] = useState(false);
  const [designBusy, setDesignBusy] = useState<'copy' | 'palette' | 'block' | null>(null);
  const [screenshotAttachment, setScreenshotAttachment] = useState<{
    name: string;
    dataUrl: string;
    attachment: UnifiedImageAttachment;
  } | null>(null);
  const [steps, setSteps] = useState<RsiStepLog[]>([]);
  const [genError, setGenError] = useState<string | null>(null);
  const [lastBuiltPlugin, setLastBuiltPlugin] = useState<StorePlugin | null>(null);

  const [optimizingCro, setOptimizingCro] = useState(false);
  const [croProposal, setCroProposal] = useState<RsiAutoOptimizeProposal | null>(null);
  const [croError, setCroError] = useState<string | null>(null);

  const presets = locale === 'ru' ? PROMPT_PRESETS_RU : PROMPT_PRESETS_EN;
  const targetPluginForLogs =
    userPlugins.find((p) => p.id === selectedPluginId) ?? activePlugin ?? userPlugins[0] ?? null;
  const normalizedMemory = normalizeRsiMemory(rsiMemory);
  const memoryTokens = estimateRsiMemoryTokens(normalizedMemory);

  const handleScreenshotUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (match) {
        setScreenshotAttachment({
          name: file.name,
          dataUrl,
          attachment: {
            mimeType: match[1],
            dataBase64: match[2],
          },
        });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleApplySmartLocalBlock = () => {
    const fallbackPlugin = generateStyleMatchedFallbackPlugin(doc, locale);
    setLastBuiltPlugin(fallbackPlugin);
    setSelectedPluginId(fallbackPlugin.id);
    setGenError(null);
    onInstallGeneratedPlugin(fallbackPlugin, false);
    eventLogger.info('AIArchitect', `Applied Smart Local Generator block: "${fallbackPlugin.name}"`);
  };

  const handleQuickAction = async (kind: 'copy' | 'palette' | 'block') => {
    if (designBusy) return;
    setDesignBusy(kind);
    try {
      if (kind === 'copy') await onQuickAiCopy?.();
      if (kind === 'palette') await onQuickAiPalette?.();
      if (kind === 'block') await onQuickAiStyleBlock?.();
    } finally {
      setDesignBusy(null);
    }
  };

  const handleGenerate = async () => {
    const clean =
      prompt.trim() ||
      (screenshotAttachment
        ? locale === 'ru'
          ? 'Воссоздай секцию витрины по приложенному скриншоту-референсу с сохранением токенов темы.'
          : 'Recreate this storefront section from the attached reference screenshot using active themeTokens.'
        : '');
    if ((!clean && !screenshotAttachment) || generating) return;
    setGenerating(true);
    setGenError(null);
    setSteps([]);
    setLastBuiltPlugin(null);

    eventLogger.info(
      'AIArchitect',
      `Started ${generationMode === 'rrsi-tournament' ? 'RRSI Tournament (3x + Critic)' : 'Fast (1 pass)'} loop: "${clean.slice(0, 80)}"`,
    );

    const result = await runRsiPluginGeneration({
      userPrompt: clean,
      catalog,
      themeTokens: doc.themeTokens,
      rsiMemory: normalizedMemory,
      byokConfig,
      mode: generationMode,
      referenceImage: screenshotAttachment?.attachment,
      onStep: (step) => setSteps((prev) => [...prev, step]),
    });

    onUpdateRsiMemory(result.updatedMemory);

    if (result.ok && result.plugin) {
      setLastBuiltPlugin(result.plugin);
      setSelectedPluginId(result.plugin.id);
      onInstallGeneratedPlugin(result.plugin, false);
      eventLogger.info(
        'AIArchitect',
        `RSI passed in ${result.iterationsUsed} pass(es) (mode=${generationMode}, healed=${result.healedCount}): ${result.plugin.name}`,
      );
    } else {
      setGenError(result.error || 'RSI loop failed to produce a valid plugin.');
      eventLogger.error('AIArchitect', result.error || 'RSI generation failed');
    }

    setGenerating(false);
  };

  const handleImproveFromLogs = async () => {
    if (!targetPluginForLogs || generating) return;
    setGenerating(true);
    setGenError(null);
    setSteps([]);

    eventLogger.info(
      'AIArchitect',
      `Running RSI Log-Improvement on "${targetPluginForLogs.name}" with ${runtimeLogs.length} log entries`,
    );

    const result = await runRsiLogImprovement({
      plugin: targetPluginForLogs,
      runtimeLogs,
      catalog,
      themeTokens: doc.themeTokens,
      rsiMemory,
      byokConfig,
      userNote: prompt.trim() || undefined,
      onStep: (step) => setSteps((prev) => [...prev, step]),
    });

    onUpdateRsiMemory(result.updatedMemory);
    if (result.ok && result.plugin) {
      setLastBuiltPlugin(result.plugin);
      onInstallGeneratedPlugin(result.plugin, true);
      eventLogger.info(
        'AIArchitect',
        `Improved "${result.plugin.name}" v${result.plugin.version} from runtime logs`,
      );
    } else {
      setGenError(result.error || 'Failed to patch plugin from logs.');
    }
    setGenerating(false);
  };

  const handleRunAutoOptimize = async () => {
    if (optimizingCro) return;
    setOptimizingCro(true);
    setCroError(null);
    setCroProposal(null);
    try {
      const proposal = await runRsiAutoOptimizeLoop({
        doc,
        catalog,
        rsiMemory,
        byokConfig,
      });
      setCroProposal(proposal);
      eventLogger.info(
        'AIArchitect',
        `RSI CRO Auto-Optimize projected +${proposal.atcDeltaPct}% conversion (+$${proposal.estimatedMonthlyLiftUsd}/mo)`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'CRO optimization failed.';
      setCroError(msg);
      eventLogger.error('AIArchitect', msg);
    } finally {
      setOptimizingCro(false);
    }
  };

  const handleDeleteRule = (ruleId: string) => {
    onUpdateRsiMemory({
      ...normalizedMemory,
      rules: normalizedMemory.rules.filter((r) => r.id !== ruleId),
    });
  };

  const handlePruneMemory = () => {
    const beforeCount = normalizedMemory.rules.length;
    const beforeTokens = estimateRsiMemoryTokens(normalizedMemory);
    const pruned = pruneRsiMemory(normalizedMemory);
    const afterTokens = estimateRsiMemoryTokens(pruned);
    onUpdateRsiMemory(pruned);
    eventLogger.info(
      'AIArchitect',
      `Pruned SIM memory: ${beforeCount} -> ${pruned.rules.length} rules (${beforeTokens} -> ${afterTokens} tokens)`,
    );
  };

  return (
    <div
      data-testid="ai-architect-panel"
      className="h-full bg-[#0E1014] flex flex-col lg:flex-row overflow-hidden text-xs"
    >
      <div className="flex-1 min-w-0 p-2.5 border-b lg:border-b-0 lg:border-r border-white/[0.08] flex flex-col gap-2 overflow-y-auto">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-violet-400" />
              <span className="font-semibold text-white">
                {tr(locale, 'dockTabAiArchitect')}
              </span>
            </div>
            <div
              role="group"
              aria-label="RSI generation mode"
              className="flex items-center bg-[#161920] border border-white/10 rounded-md p-0.5 text-[10px]"
            >
              <button
                type="button"
                data-testid="gen-mode-fast"
                aria-pressed={generationMode === 'fast'}
                onClick={() => setGenerationMode('fast')}
                className={`px-2 py-0.5 rounded font-medium transition-colors whitespace-nowrap ${
                  generationMode === 'fast'
                    ? 'bg-zinc-700 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {tr(locale, 'genModeFast')}
              </button>
              <button
                type="button"
                data-testid="gen-mode-tournament"
                aria-pressed={generationMode === 'rrsi-tournament'}
                onClick={() => setGenerationMode('rrsi-tournament')}
                className={`px-2 py-0.5 rounded font-medium flex items-center gap-1 transition-colors whitespace-nowrap ${
                  generationMode === 'rrsi-tournament'
                    ? 'bg-violet-600/35 text-violet-200 border border-violet-500/40'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Trophy className="w-2.5 h-2.5 text-amber-300" />
                <span>{tr(locale, 'genModeTournament')}</span>
              </button>
            </div>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              data-testid="architect-byok-btn"
              onClick={onOpenByokSettings}
              className="px-2 py-1 rounded bg-[#161920] border border-white/10 hover:border-emerald-500/40 text-[11px] text-zinc-200 flex items-center gap-1"
            >
              <KeyRound className="w-3 h-3 text-emerald-400" />
              <span className="font-mono">
                {byokConfig.provider}:{byokConfig.model.slice(0, 18)}
              </span>
              <span
                className={`px-1 rounded text-[9px] ${
                  byokConfig.apiKey
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-zinc-800 text-zinc-400'
                }`}
              >
                {byokConfig.apiKey ? 'BYOK' : 'Server'}
              </span>
            </button>
          </div>
        </div>

        {(onQuickAiCopy || onQuickAiPalette || onQuickAiStyleBlock) && (
          <div className="flex items-center flex-wrap gap-1.5 p-1.5 rounded-lg bg-[#14171D] border border-white/[0.08]">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-violet-300 px-1 flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              <span>{tr(locale, 'aiDesignerTitle')}</span>
            </span>
            {onQuickAiCopy && (
              <button
                type="button"
                data-testid="ai-designer-copy-btn"
                disabled={designBusy !== null}
                onClick={() => void handleQuickAction('copy')}
                className="px-2 py-1 rounded bg-[#1B2029] hover:bg-violet-600/25 border border-white/10 text-[10px] text-zinc-100 flex items-center gap-1 disabled:opacity-50"
              >
                {designBusy === 'copy' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Type className="w-3 h-3 text-sky-400" />}
                <span>{tr(locale, 'aiDesignCopyBtn')}</span>
              </button>
            )}
            {onQuickAiPalette && (
              <button
                type="button"
                data-testid="ai-designer-palette-btn"
                disabled={designBusy !== null}
                onClick={() => void handleQuickAction('palette')}
                className="px-2 py-1 rounded bg-[#1B2029] hover:bg-violet-600/25 border border-white/10 text-[10px] text-zinc-100 flex items-center gap-1 disabled:opacity-50"
              >
                {designBusy === 'palette' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Palette className="w-3 h-3 text-amber-400" />}
                <span>{tr(locale, 'aiDesignPaletteBtn')}</span>
              </button>
            )}
            {onQuickAiStyleBlock && (
              <button
                type="button"
                data-testid="ai-designer-block-btn"
                disabled={designBusy !== null}
                onClick={() => void handleQuickAction('block')}
                className="px-2 py-1 rounded bg-[#1B2029] hover:bg-violet-600/25 border border-white/10 text-[10px] text-zinc-100 flex items-center gap-1 disabled:opacity-50"
              >
                {designBusy === 'block' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Wand2 className="w-3 h-3 text-emerald-400" />}
                <span>{tr(locale, 'aiDesignBlockBtn')}</span>
              </button>
            )}
          </div>
        )}

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <label
            data-testid="screenshot-upload-label"
            className="px-2 py-0.5 rounded bg-violet-600/20 hover:bg-violet-600/35 border border-violet-500/40 text-[10px] text-violet-200 flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <ImagePlus className="w-3 h-3" />
            <span>{tr(locale, 'attachScreenshotBtn')}</span>
            <input
              type="file"
              data-testid="ai-architect-screenshot-input"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleScreenshotUpload}
              className="sr-only"
            />
          </label>
          {screenshotAttachment && (
            <div
              data-testid="ai-screenshot-preview-pill"
              className="flex items-center gap-1.5 px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-[10px] text-emerald-200 shrink-0"
            >
              <img
                src={screenshotAttachment.dataUrl}
                alt={screenshotAttachment.name}
                className="w-4 h-4 rounded object-cover"
              />
              <span className="max-w-[110px] truncate">{screenshotAttachment.name}</span>
              <button
                type="button"
                aria-label="Remove reference screenshot"
                onClick={() => setScreenshotAttachment(null)}
                className="text-emerald-200 hover:text-white"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </div>
          )}
          {presets.map((preset, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setPrompt(preset)}
              className="px-2 py-0.5 rounded bg-[#161920] hover:bg-white/[0.06] border border-white/[0.07] text-[10px] text-zinc-300 truncate max-w-[220px] shrink-0"
              title={preset}
            >
              {preset}
            </button>
          ))}
        </div>

        {(generating || designBusy) && (
          <div className="px-2.5 py-1.5 rounded bg-violet-500/15 border border-violet-500/30 text-[11px] text-violet-200 flex items-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-violet-300 shrink-0" />
            <span>{tr(locale, 'aiDesignWorking')}</span>
          </div>
        )}

        <div className="flex gap-2">
          <textarea
            data-testid="ai-architect-prompt-input"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={2}
            placeholder={tr(locale, 'aiArchitectPromptPlaceholder')}
            className="flex-1 bg-[#14171D] border border-white/12 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-violet-500 resize-none"
          />
          <div className="flex flex-col gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="ai-architect-generate-btn"
              disabled={generating || (!prompt.trim() && !screenshotAttachment)}
              onClick={handleGenerate}
              className="px-3 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-45 text-white font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              {generating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Wand2 className="w-3.5 h-3.5" />
              )}
              <span>{tr(locale, 'generatePluginBtn')}</span>
            </button>
            <button
              type="button"
              data-testid="ai-architect-improve-logs-btn"
              disabled={generating || !targetPluginForLogs}
              onClick={handleImproveFromLogs}
              title={
                targetPluginForLogs
                  ? `Improve "${targetPluginForLogs.name}" from Output Log`
                  : 'Create or select a plugin first'
              }
              className="px-3 py-1.5 rounded-lg bg-[#181C24] hover:bg-white/10 border border-white/10 disabled:opacity-40 text-zinc-200 text-[11px] flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Wrench className="w-3 h-3 text-amber-400" />
              <span>{tr(locale, 'improveFromLogsBtn')}</span>
            </button>
          </div>
        </div>

        {userPlugins.length > 0 && (
          <div className="flex items-center gap-2 text-[11px] text-zinc-400 flex-wrap">
            <span>{locale === 'ru' ? 'Плагин для патча:' : 'Target plugin for log patch:'}</span>
            <select
              value={targetPluginForLogs?.id ?? ''}
              onChange={(e) => setSelectedPluginId(e.target.value)}
              className="bg-[#14171D] border border-white/10 rounded px-2 py-0.5 text-[11px] text-zinc-200"
            >
              {userPlugins.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (v{p.version})
                  {p.reviewStatus === 'needs_manual_review' ? ' ⚠' : ''}
                </option>
              ))}
            </select>
            {targetPluginForLogs?.reviewStatus === 'needs_manual_review' && (
              <span
                data-testid="plugin-manual-review-badge"
                className="px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-rose-200 text-[10px] font-medium"
              >
                {tr(locale, 'needsManualReviewBadge')}
              </span>
            )}
            <span className="font-mono text-[10px] text-zinc-500">
              {runtimeLogs.length} logs buffered
            </span>
          </div>
        )}

        {(steps.length > 0 || genError || lastBuiltPlugin) && (
          <div
            data-testid="rsi-steps-log"
            className="p-2.5 rounded-lg bg-[#12151B] border border-white/[0.08] space-y-2"
          >
            {steps.map((s, idx) => (
              <div key={idx} className="space-y-1.5">
                <div className="flex items-start gap-2 text-[11px]">
                  {s.phase === 'passed' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                  ) : s.phase === 'tournament' ? (
                    <Trophy className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                  ) : s.phase === 'failed' || s.errors?.length ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                  ) : (
                    <Loader2
                      className={`w-3.5 h-3.5 text-violet-400 shrink-0 mt-0.5 ${
                        generating && idx === steps.length - 1 ? 'animate-spin' : ''
                      }`}
                    />
                  )}
                  <div className="min-w-0">
                    <span className="font-mono text-[10px] text-zinc-500 mr-1.5">
                      [Pass #{s.iteration} · {s.phase}]
                    </span>
                    <span className="text-zinc-200">{s.message}</span>
                    {s.errors && s.errors.length > 0 && !s.tournamentResults && (
                      <div className="text-[10px] font-mono text-rose-300 mt-0.5">
                        {s.errors.join(' | ')}
                      </div>
                    )}
                  </div>
                </div>

                {s.tournamentResults && s.tournamentResults.length > 0 && (
                  <div
                    data-testid="rsi-tournament-results"
                    className="ml-5 grid grid-cols-1 gap-1"
                  >
                    {s.tournamentResults.map((cand) => (
                      <div
                        key={cand.label}
                        data-testid={`tournament-candidate-${cand.label}`}
                        className={`px-2 py-1.5 rounded border text-[10px] flex items-center justify-between gap-2 ${
                          cand.status === 'selected'
                            ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-100'
                            : cand.status === 'passed'
                              ? 'bg-[#161A22] border-white/10 text-zinc-300'
                              : 'bg-rose-500/10 border-rose-500/25 text-rose-200'
                        }`}
                      >
                        <div className="min-w-0 truncate">
                          <span className="font-semibold">
                            {tr(locale, 'candidateLabel')} {cand.label}
                          </span>
                          <span className="text-zinc-400 ml-1">({cand.strategyName})</span>
                          {cand.status === 'rejected' && cand.errors[0] && (
                            <span className="text-rose-300/90 ml-1.5 font-mono">
                              · {cand.errors[0].slice(0, 65)}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 font-mono">
                          {cand.status !== 'rejected' && (
                            <span className="text-[9px] text-zinc-300">Score {cand.score}</span>
                          )}
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase ${
                              cand.status === 'selected'
                                ? 'bg-emerald-500/25 text-emerald-300'
                                : cand.status === 'passed'
                                  ? 'bg-sky-500/20 text-sky-300'
                                  : 'bg-rose-500/20 text-rose-300'
                            }`}
                          >
                            {cand.status === 'selected'
                              ? tr(locale, 'candidateSelected')
                              : cand.status === 'passed'
                                ? tr(locale, 'candidatePassed')
                                : tr(locale, 'candidateRejected')}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {genError && (
              <div
                data-testid="ai-architect-fallback-bar"
                className="p-2 rounded bg-amber-500/10 border border-amber-500/30 space-y-2 text-[11px] text-amber-100"
              >
                <div className="text-rose-300">{genError}</div>
                <div className="text-amber-200/90">{tr(locale, 'noKeyFallbackHint')}</div>
                <div className="flex items-center flex-wrap gap-1.5">
                  <a
                    href="/vendor?tab=payouts"
                    className="px-2 py-1 rounded bg-blue-600/25 hover:bg-blue-600/40 border border-blue-500/35 text-blue-100 font-medium"
                  >
                    {locale === 'ru' ? 'Пополнить кредиты' : 'Top Up Credits'}
                  </a>
                  <button
                    type="button"
                    data-testid="ai-fallback-byok-btn"
                    onClick={onOpenByokSettings}
                    className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-white font-medium flex items-center gap-1"
                  >
                    <KeyRound className="w-3 h-3 text-emerald-400" />
                    <span>{locale === 'ru' ? 'Ввести ключ BYOK' : 'Enter BYOK Key'}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="ai-fallback-smart-local-btn"
                    onClick={handleApplySmartLocalBlock}
                    className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>{tr(locale, 'useSmartLocalBtn')}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="w-full lg:w-[320px] shrink-0 p-2.5 border-b lg:border-b-0 lg:border-r border-white/[0.08] flex flex-col gap-1.5 overflow-y-auto">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-semibold text-white min-w-0">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="truncate">{tr(locale, 'rsiAutoOptimizeBtn')}</span>
          </div>
          <button
            type="button"
            data-testid="rsi-auto-optimize-btn"
            disabled={optimizingCro}
            onClick={handleRunAutoOptimize}
            className="px-2.5 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-500/40 text-emerald-200 text-[11px] font-semibold flex items-center gap-1 disabled:opacity-50 shrink-0 whitespace-nowrap"
          >
            {optimizingCro ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Sparkles className="w-3 h-3" />
            )}
            <span>{locale === 'ru' ? 'Запустить' : 'Run Loop'}</span>
          </button>
        </div>

        <p className="text-[11px] text-zinc-400 leading-snug">
          {locale === 'ru'
            ? 'Анализирует конверсию цифровых товаров и предлагает 1-клик оптимизацию или A/B-снэпшот.'
            : 'Evaluates catalog conversion metrics, verifies projected lift, and offers 1-click Apply or A/B Snapshot.'}
        </p>

        {croError && (
          <div className="p-2 rounded bg-amber-500/10 border border-amber-500/30 space-y-1.5 text-[11px] text-amber-100">
            <div className="text-rose-300">{croError}</div>
            <div className="flex items-center flex-wrap gap-1.5">
              <a
                href="/vendor?tab=payouts"
                className="px-2 py-0.5 rounded bg-blue-600/25 hover:bg-blue-600/40 border border-blue-500/35 text-blue-100 font-medium"
              >
                {locale === 'ru' ? 'Пополнить кредиты' : 'Top Up Credits'}
              </a>
              <button
                type="button"
                onClick={onOpenByokSettings}
                className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-white"
              >
                {locale === 'ru' ? 'Ключ BYOK' : 'Enter BYOK Key'}
              </button>
              <button
                type="button"
                onClick={() => void handleQuickAction('copy')}
                className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-medium"
              >
                {tr(locale, 'useSmartLocalBtn')}
              </button>
            </div>
          </div>
        )}

        {croProposal && (
          <div
            data-testid="rsi-cro-proposal"
            className="p-2 rounded-lg bg-[#14171D] border border-emerald-500/30 space-y-1.5"
          >
            <div className="grid grid-cols-2 gap-1.5 font-mono">
              <div className="p-1.5 rounded bg-[#0D0F13]">
                <div className="text-[9px] text-zinc-500">{tr(locale, 'estAtc')}</div>
                <div className="text-[11px] font-bold text-emerald-300">
                  {croProposal.baselineAtc}% → {croProposal.projectedAtc}% (
                  {croProposal.atcDeltaPct >= 0 ? `+${croProposal.atcDeltaPct}%` : `${croProposal.atcDeltaPct}%`}
                  )
                </div>
              </div>
              <div className="p-1.5 rounded bg-[#0D0F13]">
                <div className="text-[9px] text-zinc-500">Monthly Lift</div>
                <div className="text-[11px] font-bold text-emerald-300">
                  {croProposal.estimatedMonthlyLiftUsd >= 0
                    ? `+$${croProposal.estimatedMonthlyLiftUsd.toLocaleString()}`
                    : `-$${Math.abs(croProposal.estimatedMonthlyLiftUsd).toLocaleString()}`}
                </div>
              </div>
            </div>
            {croProposal.criticSummary && (
              <div className="text-[10px] font-mono text-emerald-300/90 bg-emerald-500/10 border border-emerald-500/25 rounded px-2 py-0.5">
                {croProposal.criticSummary}
              </div>
            )}
            <p className="text-[11px] text-zinc-200 leading-snug line-clamp-2" title={croProposal.hypothesis}>
              {croProposal.hypothesis}
            </p>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="rsi-cro-apply-btn"
                onClick={() => onApplyCroOptimization(croProposal)}
                className="flex-1 py-1 rounded bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-[11px]"
              >
                {locale === 'ru' ? 'Применить' : 'Apply'}
              </button>
              <button
                type="button"
                data-testid="rsi-cro-snapshot-btn"
                onClick={() => onSnapshotCroOptimization(croProposal)}
                className="flex-1 py-1 rounded bg-blue-600/25 hover:bg-blue-600/40 border border-blue-500/40 text-blue-200 font-medium text-[11px] flex items-center justify-center gap-1"
              >
                <Columns2 className="w-3 h-3" />
                <span>A/B Snapshot</span>
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="w-full lg:w-[336px] shrink-0 p-2.5 flex flex-col gap-1.5 overflow-y-auto">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-semibold text-white">
            <Brain className="w-3.5 h-3.5 text-sky-400" />
            <span>{tr(locale, 'rsiMemoryTitle')}</span>
          </div>
          <span className="font-mono text-[10px] text-zinc-400">
            ok:{normalizedMemory.successCount} · healed:{normalizedMemory.healedCount}
          </span>
        </div>

        <div className="p-2 rounded-lg bg-[#14171D] border border-white/[0.08] flex items-center justify-between flex-wrap gap-1.5">
          <span
            data-testid="rsi-memory-budget"
            className={`font-mono text-[10px] whitespace-nowrap ${
              normalizedMemory.rules.length > RSI_MAX_ACTIVE_RULES ||
              memoryTokens > RSI_MEMORY_TOKEN_BUDGET
                ? 'text-amber-300'
                : 'text-sky-300'
            }`}
          >
            {normalizedMemory.rules.length}/{RSI_MAX_ACTIVE_RULES}{' '}
            {locale === 'ru' ? 'прав.' : 'rules'} · ~{memoryTokens}/{RSI_MEMORY_TOKEN_BUDGET}{' '}
            {locale === 'ru' ? 'ток.' : 'tok'}
          </span>
          <button
            type="button"
            data-testid="rsi-prune-btn"
            onClick={handlePruneMemory}
            className="px-2 py-1 rounded bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-sky-200 text-[10px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <Scissors className="w-2.5 h-2.5" />
            <span>{tr(locale, 'pruneMemoryBtn')}</span>
          </button>
        </div>

        <div className="space-y-1.5" data-testid="rsi-memory-rules-list">
          {normalizedMemory.rules.map((rule) => (
            <div
              key={rule.id}
              data-testid="rsi-memory-rule-item"
              className="p-2 rounded bg-[#14171D] border border-white/[0.07] flex items-start justify-between gap-2"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex items-center flex-wrap gap-1">
                  <span
                    className={`px-1 py-0.2 rounded text-[9px] font-mono uppercase ${
                      rule.kind === 'anti-pattern'
                        ? 'bg-amber-500/15 text-amber-300'
                        : 'bg-emerald-500/15 text-emerald-300'
                    }`}
                  >
                    {rule.kind}
                  </span>
                  {rule.triggerContext && (
                    <span
                      data-testid="rsi-rule-trigger-context"
                      className="px-1 py-0.2 rounded text-[9px] font-mono bg-violet-500/15 text-violet-300"
                    >
                      {rule.triggerContext}
                    </span>
                  )}
                  <span
                    data-testid="rsi-rule-utility-score"
                    className="px-1 py-0.2 rounded text-[9px] font-mono bg-white/[0.06] text-zinc-300"
                  >
                    u:{rule.utilityScore.toFixed(2)}
                  </span>
                  <span className="text-[9px] font-mono text-zinc-500">
                    hits:{rule.hits} · ~{rule.tokenCost}t
                  </span>
                </div>
                <p className="text-[11px] text-zinc-300 leading-snug">{rule.content}</p>
              </div>
              <button
                type="button"
                aria-label="Remove RSI rule"
                onClick={() => handleDeleteRule(rule.id)}
                className="p-1 rounded text-zinc-500 hover:text-rose-300 shrink-0"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

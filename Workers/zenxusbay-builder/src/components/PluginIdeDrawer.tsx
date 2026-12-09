import React, { useEffect, useMemo, useState } from 'react';
import Editor, { type Monaco } from '@monaco-editor/react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Code2,
  FileJson,
  GitFork,
  Layers,
  Maximize2,
  Minimize2,
  Plus,
  Play,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import {
  Locale,
  PluginPropSchema,
  PluginPropType,
  StorePlugin,
} from '../engine/types';
import {
  compilePluginJsx,
  parsePropsSchemaJson,
  validatePluginCodeSecurity,
} from '../engine/pluginEngine';
import {
  BuilderPrimitiveKind,
  compileNoCodePrimitivesToPlugin,
  createBuilderPrimitive,
  NoCodeBlockPrimitive,
} from '../engine/noCodeBlockBuilder';
import { eventLogger } from '../engine/eventLogger';
import { tr } from '../i18n/translations';

let monacoConfigured = false;
function configureMonacoForPlugins(monaco: Monaco) {
  if (monacoConfigured) return;
  monacoConfigured = true;
  monaco.languages.typescript.typescriptDefaults.setCompilerOptions({
    target: monaco.languages.typescript.ScriptTarget.ES2020,
    allowNonTsExtensions: true,
    moduleResolution: monaco.languages.typescript.ModuleResolutionKind.NodeJs,
    module: monaco.languages.typescript.ModuleKind.ESNext,
    noEmit: true,
    esModuleInterop: true,
    jsx: monaco.languages.typescript.JsxEmit.React,
    reactNamespace: 'React',
    allowJs: true,
  });
  monaco.languages.typescript.typescriptDefaults.addExtraLib(
    `
    declare namespace React {
      type ReactNode = any;
      type FC<P = any> = (props: P) => any;
      function createElement(...args: any[]): any;
    }
    declare function useState<T>(initial: T | (() => T)): [T, (next: T | ((prev: T) => T)) => void];
    declare function useEffect(effect: () => void | (() => void), deps?: any[]): void;
    declare function useMemo<T>(factory: () => T, deps?: any[]): T;
    declare function useCatalog(): { catalog: any[]; getSkuById: (id?: string) => any };
    declare function useCart(): { cart: any[]; itemCount: number; addToCart: (skuOrId: any, qtyOrSize?: any) => void };
    declare function useThemeTokens(): Record<string, any>;
    declare function navigate(page: 'home' | 'pdp' | 'checkout', skuId?: string): void;
    declare const ProductArtwork: React.FC<{ sku?: any; className?: string }>;
    declare namespace JSX {
      interface IntrinsicElements {
        [elemName: string]: any;
      }
    }
    `,
    'ts:store-engine-plugin-sdk.d.ts',
  );
}

interface PluginIdeDrawerProps {
  plugin: StorePlugin;
  locale: Locale;
  mode?: 'docked' | 'fullscreen';
  onToggleFullscreen?: () => void;
  onSavePlugin: (updated: StorePlugin) => void;
  onForkPlugin: (source: StorePlugin) => void;
  onClose: () => void;
}

export const PluginIdeDrawer: React.FC<PluginIdeDrawerProps> = ({
  plugin,
  locale,
  mode = 'docked',
  onToggleFullscreen,
  onSavePlugin,
  onForkPlugin,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'visual' | 'code' | 'schema'>(
    plugin.isSystem ? 'code' : 'visual',
  );
  const [name, setName] = useState(plugin.name);
  const [description, setDescription] = useState(plugin.description ?? '');
  const [category, setCategory] = useState<StorePlugin['category']>(plugin.category ?? 'Custom');
  const [version, setVersion] = useState(plugin.version);
  const [sourceCode, setSourceCode] = useState(plugin.sourceCode);
  const [schemaText, setSchemaText] = useState(() =>
    JSON.stringify(plugin.propsSchema ?? [], null, 2),
  );
  const [primitives, setPrimitives] = useState<NoCodeBlockPrimitive[]>(() => [
    createBuilderPrimitive('badge'),
    createBuilderPrimitive('heading'),
    createBuilderPrimitive('text'),
    createBuilderPrimitive('button'),
  ]);
  const [visualAccent, setVisualAccent] = useState('#2563EB');
  const [visualBg, setVisualBg] = useState('#FFFFFF');
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    setName(plugin.name);
    setDescription(plugin.description ?? '');
    setCategory(plugin.category ?? 'Custom');
    setVersion(plugin.version);
    setSourceCode(plugin.sourceCode);
    setSchemaText(JSON.stringify(plugin.propsSchema ?? [], null, 2));
    setStatusMessage(null);
  }, [plugin]);

  const isReadOnly = Boolean(plugin.isSystem);

  const liveCompile = useMemo(
    () => compilePluginJsx(sourceCode, `${plugin.id}.tsx`),
    [sourceCode, plugin.id],
  );
  const liveSecurity = useMemo(
    () => validatePluginCodeSecurity(sourceCode),
    [sourceCode],
  );
  const parsedSchema = useMemo(
    () => parsePropsSchemaJson(schemaText),
    [schemaText],
  );

  const buildUpdatedPlugin = (): StorePlugin | null => {
    if (parsedSchema.error || !parsedSchema.schema) {
      setStatusMessage({
        type: 'error',
        text: `schema.json error: ${parsedSchema.error}`,
      });
      setActiveTab('schema');
      return null;
    }
    return {
      ...plugin,
      name: name.trim() || plugin.name,
      description: description.trim(),
      category,
      version: version.trim() || '1.0.0',
      sourceCode,
      propsSchema: parsedSchema.schema,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
  };

  const handleSaveAndRun = () => {
    if (isReadOnly) {
      onForkPlugin(plugin);
      return;
    }
    const nextPlugin = buildUpdatedPlugin();
    if (!nextPlugin) return;
    if (liveCompile.error) {
      eventLogger.error(
        'PluginIDE',
        `JSX compile error in "${nextPlugin.name}": ${liveCompile.error.message}`,
        { pluginId: nextPlugin.id, line: liveCompile.error.line },
      );
    } else if (!liveSecurity.valid) {
      eventLogger.warn(
        'PluginIDE',
        `Security policy warning in "${nextPlugin.name}": ${liveSecurity.violations.join('; ')}`,
        { pluginId: nextPlugin.id },
      );
    } else {
      eventLogger.info(
        'PluginIDE',
        `Saved & ran plugin "${nextPlugin.name}" (v${nextPlugin.version})`,
        { pluginId: nextPlugin.id, propsCount: nextPlugin.propsSchema.length },
      );
    }
    onSavePlugin(nextPlugin);
    setStatusMessage({
      type: 'success',
      text: locale === 'ru' ? 'Сохранено в рабочем пространстве и обновлено на холсте' : 'Saved locally & updated live on canvas',
    });
  };

  const handleAddSchemaField = () => {
    const current = parsedSchema.schema ?? [];
    const idx = current.length + 1;
    const next: PluginPropSchema[] = [
      ...current,
      {
        key: `customField${idx}`,
        label: `Custom Field ${idx}`,
        type: 'text',
        defaultValue: 'Sample text',
      },
    ];
    setSchemaText(JSON.stringify(next, null, 2));
  };

  const handleUpdateSchemaField = (index: number, patch: Partial<PluginPropSchema>) => {
    if (!parsedSchema.schema) return;
    const next = [...parsedSchema.schema];
    next[index] = { ...next[index], ...patch };
    setSchemaText(JSON.stringify(next, null, 2));
  };

  const handleDeleteSchemaField = (index: number) => {
    if (!parsedSchema.schema) return;
    const next = parsedSchema.schema.filter((_, i) => i !== index);
    setSchemaText(JSON.stringify(next, null, 2));
  };

  const applyPrimitivesToCode = (
    nextPrimitives: NoCodeBlockPrimitive[],
    nextAccent = visualAccent,
    nextBg = visualBg,
  ) => {
    setPrimitives(nextPrimitives);
    if (isReadOnly) return;
    const compiled = compileNoCodePrimitivesToPlugin({
      blockName: name || plugin.name,
      primitives: nextPrimitives,
      accentColor: nextAccent,
      bgColor: nextBg,
    });
    setSourceCode(compiled.sourceCode);
    setSchemaText(JSON.stringify(compiled.propsSchema, null, 2));
  };

  const handleAddPrimitive = (kind: BuilderPrimitiveKind) => {
    const next = [...primitives, createBuilderPrimitive(kind)];
    applyPrimitivesToCode(next);
  };

  const handleMovePrimitive = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= primitives.length) return;
    const next = [...primitives];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    applyPrimitivesToCode(next);
  };

  const ideShell = (
    <div
      data-testid="plugin-ide-drawer"
      onClick={(e) => e.stopPropagation()}
      className={
        mode === 'fullscreen'
          ? 'w-full max-w-6xl h-[90vh] bg-[#14171D] border border-white/12 sm:rounded-xl shadow-2xl flex flex-col overflow-hidden'
          : 'w-full h-full bg-[#14171D] flex flex-col overflow-hidden'
      }
    >
      <div className="px-3 py-1.5 border-b border-white/[0.08] bg-[#101318] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-md bg-blue-600/20 border border-blue-500/35 flex items-center justify-center shrink-0">
            <Code2 className="w-4 h-4 text-blue-400" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <input
                type="text"
                value={name}
                readOnly={isReadOnly}
                onChange={(e) => setName(e.target.value)}
                aria-label="Plugin name"
                className="bg-transparent text-xs font-semibold text-white focus:outline-none focus:bg-white/5 px-1 rounded w-44 sm:w-56 truncate"
              />
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/[0.06] text-zinc-300 shrink-0">
                v{version}
              </span>
              {plugin.basePluginId && (
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-300 border border-violet-500/30 truncate max-w-[160px]">
                  forked from {plugin.basePluginId}
                </span>
              )}
              {isReadOnly && (
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300">
                  {locale === 'ru' ? 'Системный (Read-Only)' : 'System Read-Only'}
                </span>
              )}
            </div>
            <div className="text-[11px] text-zinc-400 truncate px-1">
              {plugin.author} · {plugin.targetKind === 'card' ? 'Product Card Plugin' : 'Storefront Section Plugin'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="ide-fork-btn"
            onClick={() => onForkPlugin(plugin)}
            className="px-2.5 py-1.5 rounded-md bg-violet-600/20 hover:bg-violet-600/35 border border-violet-500/40 text-violet-200 text-xs font-medium flex items-center gap-1.5"
          >
            <GitFork className="w-3.5 h-3.5" />
            <span>{locale === 'ru' ? 'Создать на основе' : 'Fork Plugin'}</span>
          </button>

          {!isReadOnly && (
            <button
              type="button"
              data-testid="ide-save-run-btn"
              onClick={handleSaveAndRun}
              className="px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{locale === 'ru' ? 'Сохранить и запустить' : 'Save & Run'}</span>
            </button>
          )}

          {onToggleFullscreen && (
            <button
              type="button"
              data-testid="ide-toggle-fullscreen-btn"
              aria-label={mode === 'fullscreen' ? 'Dock IDE to bottom' : 'Expand IDE fullscreen'}
              title={mode === 'fullscreen' ? 'Dock to Bottom' : 'Fullscreen'}
              onClick={onToggleFullscreen}
              className="p-1.5 rounded text-zinc-400 hover:text-white hover:bg-white/10"
            >
              {mode === 'fullscreen' ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>
          )}

          <button
            type="button"
            aria-label="Close IDE"
            onClick={onClose}
            className="p-1.5 rounded text-zinc-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="px-4 py-1.5 border-b border-white/[0.08] bg-[#161920] flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
        <div className="flex items-center gap-1">
          <button
            type="button"
            data-testid="ide-tab-visual"
            onClick={() => setActiveTab('visual')}
            className={`px-2.5 py-1 rounded flex items-center gap-1.5 font-medium ${
              activeTab === 'visual'
                ? 'bg-zinc-800 text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-emerald-400" />
            <span>{tr(locale, 'visualBuilderTab')}</span>
          </button>
          <button
            type="button"
            data-testid="ide-tab-code"
            onClick={() => setActiveTab('code')}
            className={`px-2.5 py-1 rounded flex items-center gap-1.5 font-medium ${
              activeTab === 'code'
                ? 'bg-zinc-800 text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Code2 className="w-3.5 h-3.5 text-blue-400" />
            <span>Component.tsx</span>
          </button>
          <button
            type="button"
            data-testid="ide-tab-schema"
            onClick={() => setActiveTab('schema')}
            className={`px-2.5 py-1 rounded flex items-center gap-1.5 font-medium ${
              activeTab === 'schema'
                ? 'bg-zinc-800 text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <FileJson className="w-3.5 h-3.5 text-amber-400" />
            <span>schema.json ({parsedSchema.schema?.length ?? 0})</span>
          </button>
        </div>

        <div className="flex items-center gap-3">
          {!isReadOnly && (
            <div className="flex items-center gap-2">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as StorePlugin['category'])}
                aria-label="Plugin category"
                className="bg-[#0E1014] border border-white/10 rounded px-2 py-0.5 text-[11px] text-zinc-200"
              >
                <option value="Custom">Custom</option>
                <option value="Catalog">Catalog</option>
                <option value="Marketing">Marketing</option>
                <option value="Merchandising">Merchandising</option>
                <option value="Social Proof">Social Proof</option>
              </select>
              <input
                type="text"
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                aria-label="Plugin version"
                className="w-16 bg-[#0E1014] border border-white/10 rounded px-2 py-0.5 text-[11px] font-mono text-zinc-200"
              />
            </div>
          )}

          <div className="flex items-center gap-2 text-[11px]">
            {liveCompile.error ? (
              <span className="inline-flex items-center gap-1 text-rose-400 font-mono">
                <AlertTriangle className="w-3.5 h-3.5" />
                JSX Error{liveCompile.error.line ? ` L${liveCompile.error.line}` : ''}
              </span>
            ) : !liveSecurity.valid ? (
              <span className="inline-flex items-center gap-1 text-amber-400 font-mono">
                <ShieldAlert className="w-3.5 h-3.5" />
                Security Alert
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-emerald-400 font-mono">
                <CheckCircle2 className="w-3.5 h-3.5" />
                JSX & Sandbox Ready
              </span>
            )}
          </div>
        </div>
      </div>

      {statusMessage && (
        <div
          data-testid="ide-status-banner"
          className={`px-4 py-2 text-xs border-b border-white/[0.06] flex items-center justify-between ${
            statusMessage.type === 'error'
              ? 'bg-rose-950/70 text-rose-200'
              : 'bg-emerald-950/60 text-emerald-200'
          }`}
        >
          <span>{statusMessage.text}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-white/60 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="flex-1 min-h-0 flex">
        {activeTab === 'visual' ? (
          <div data-testid="visual-block-builder" className="flex-1 min-w-0 grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] divide-y lg:divide-y-0 lg:divide-x divide-white/[0.08] overflow-hidden">
            <div className="p-4 overflow-y-auto space-y-3 bg-[#12151B]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-white">
                    {locale === 'ru' ? 'Конструктор блока без кода' : 'No-Code Block Stack'}
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    {locale === 'ru'
                      ? 'Собирайте блок из готовых примитивов — JSX и настройки создадутся автоматически'
                      : 'Assemble elements visually — React JSX & Inspector props update automatically'}
                  </p>
                </div>
                {isReadOnly && (
                  <button
                    type="button"
                    onClick={() => onForkPlugin(plugin)}
                    className="px-2.5 py-1 rounded bg-violet-600 text-white text-[11px] font-semibold"
                  >
                    {locale === 'ru' ? 'Форкнуть для правок' : 'Fork to Edit'}
                  </button>
                )}
              </div>

              {!isReadOnly && (
                <div className="flex flex-wrap gap-1.5">
                  {(['badge', 'heading', 'text', 'timer', 'button', 'image'] as const).map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      data-testid={`ncb-add-${kind}`}
                      onClick={() => handleAddPrimitive(kind)}
                      className="px-2 py-1 rounded bg-white/[0.06] hover:bg-blue-600/25 border border-white/10 text-[11px] text-zinc-200 flex items-center gap-1 capitalize"
                    >
                      <Plus className="w-3 h-3 text-blue-400" />
                      <span>{kind}</span>
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 p-2.5 rounded-lg bg-[#0E1014] border border-white/[0.08] text-[11px]">
                <label className="flex items-center justify-between text-zinc-300">
                  <span>{locale === 'ru' ? 'Акцент' : 'Accent Color'}</span>
                  <input
                    type="color"
                    disabled={isReadOnly}
                    value={visualAccent}
                    onChange={(e) => {
                      setVisualAccent(e.target.value);
                      applyPrimitivesToCode(primitives, e.target.value, visualBg);
                    }}
                    className="w-6 h-5 rounded bg-transparent border-0 cursor-pointer"
                  />
                </label>
                <label className="flex items-center justify-between text-zinc-300">
                  <span>{locale === 'ru' ? 'Фон блока' : 'Surface BG'}</span>
                  <input
                    type="color"
                    disabled={isReadOnly}
                    value={visualBg}
                    onChange={(e) => {
                      setVisualBg(e.target.value);
                      applyPrimitivesToCode(primitives, visualAccent, e.target.value);
                    }}
                    className="w-6 h-5 rounded bg-transparent border-0 cursor-pointer"
                  />
                </label>
              </div>

              <div className="space-y-2">
                {primitives.map((prim, idx) => (
                  <div
                    key={prim.id}
                    data-testid={`ncb-item-${idx}`}
                    className="p-2.5 rounded-lg bg-[#0E1014] border border-white/[0.08] space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-300 font-mono text-[10px] uppercase">
                        {prim.kind}
                      </span>
                      {!isReadOnly && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleMovePrimitive(idx, -1)}
                            disabled={idx === 0}
                            className="p-1 text-zinc-400 hover:text-white disabled:opacity-30"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMovePrimitive(idx, 1)}
                            disabled={idx === primitives.length - 1}
                            className="p-1 text-zinc-400 hover:text-white disabled:opacity-30"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              applyPrimitivesToCode(primitives.filter((p) => p.id !== prim.id))
                            }
                            className="p-1 text-zinc-500 hover:text-rose-400"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                    <input
                      type="text"
                      disabled={isReadOnly}
                      value={prim.kind === 'image' ? prim.imageUrl || '' : prim.content}
                      onChange={(e) => {
                        const val = e.target.value;
                        applyPrimitivesToCode(
                          primitives.map((item) =>
                            item.id === prim.id
                              ? prim.kind === 'image'
                                ? { ...item, imageUrl: val }
                                : { ...item, content: val }
                              : item,
                          ),
                        );
                      }}
                      className="w-full bg-[#161920] border border-white/10 rounded px-2.5 py-1 text-xs text-zinc-100"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="p-4 bg-[#0D0F13] overflow-y-auto flex flex-col gap-3">
              <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                {locale === 'ru' ? 'Живой предпросмотр сборки' : 'Live Block Preview'}
              </div>
              <div
                style={{ backgroundColor: visualBg, borderColor: visualAccent }}
                className="rounded-xl border p-5 flex flex-col gap-3 shadow-lg"
              >
                {primitives.map((prim) => {
                  if (prim.kind === 'badge') {
                    return (
                      <span
                        key={prim.id}
                        style={{ backgroundColor: visualAccent }}
                        className="inline-block w-fit px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase text-white"
                      >
                        {prim.content}
                      </span>
                    );
                  }
                  if (prim.kind === 'heading') {
                    return (
                      <h3 key={prim.id} className="text-lg font-bold text-zinc-950 tracking-tight">
                        {prim.content}
                      </h3>
                    );
                  }
                  if (prim.kind === 'text') {
                    return (
                      <p key={prim.id} className="text-xs text-zinc-600 leading-relaxed">
                        {prim.content}
                      </p>
                    );
                  }
                  if (prim.kind === 'timer') {
                    return (
                      <div key={prim.id} className="flex items-center gap-2 text-xs font-mono font-semibold text-zinc-900">
                        <span>{prim.content}</span>
                        <span style={{ backgroundColor: visualAccent }} className="px-2 py-0.5 rounded text-white">
                          00:45:00
                        </span>
                      </div>
                    );
                  }
                  if (prim.kind === 'image') {
                    return (
                      <img
                        key={prim.id}
                        src={prim.imageUrl || '/assets/aistudio/image_37eabc2e.png'}
                        alt={prim.content}
                        className="w-full h-36 object-cover rounded-lg border border-zinc-200"
                      />
                    );
                  }
                  return (
                    <button
                      key={prim.id}
                      type="button"
                      style={{ backgroundColor: visualAccent }}
                      className="px-4 py-2 rounded-md text-xs font-semibold text-white w-fit"
                    >
                      {prim.content}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : activeTab === 'code' ? (
          <div className="flex-1 min-w-0 flex flex-col">
            <div className="px-4 py-1.5 bg-[#0D0F13] border-b border-white/[0.05] text-[10px] font-mono text-zinc-400 flex items-center justify-between">
              <span>
                SDK: useCatalog(), useCart(), useThemeTokens(), navigate(page, skuId), {'<ProductArtwork sku={...} />'}
              </span>
              {isReadOnly && (
                <span className="text-amber-300">
                  Click «Fork» to edit a writable copy
                </span>
              )}
            </div>
            <div className="flex-1 min-h-0">
              <Editor
                height="100%"
                defaultLanguage="typescript"
                path={`${plugin.id}.tsx`}
                theme="vs-dark"
                beforeMount={configureMonacoForPlugins}
                value={sourceCode}
                onChange={(val) => {
                  if (!isReadOnly) setSourceCode(val ?? '');
                }}
                options={{
                  readOnly: isReadOnly,
                  minimap: { enabled: false },
                  fontSize: 13,
                  fontFamily: 'JetBrains Mono, monospace',
                  tabSize: 2,
                  scrollBeyondLastLine: false,
                  automaticLayout: true,
                }}
              />
            </div>
            {(liveCompile.error || !liveSecurity.valid) && (
              <div className="px-4 py-2 bg-rose-950/60 border-t border-rose-500/30 text-[11px] font-mono text-rose-200 max-h-24 overflow-y-auto">
                {liveCompile.error?.message || liveSecurity.violations.join(' | ')}
              </div>
            )}
          </div>
        ) : (
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.08]">
            <div className="p-4 overflow-y-auto space-y-3 bg-[#12151B]">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-semibold text-white">
                    {locale === 'ru' ? 'Конструктор propsSchema' : 'Visual Props Schema Builder'}
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    {locale === 'ru'
                      ? 'Поля автоматически появятся в правом Инспекторе'
                      : 'Fields render automatically in the right Inspector'}
                  </p>
                </div>
                {!isReadOnly && (
                  <button
                    type="button"
                    onClick={handleAddSchemaField}
                    className="px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    <span>{locale === 'ru' ? 'Добавить поле' : 'Add Field'}</span>
                  </button>
                )}
              </div>

              {!isReadOnly && (
                <div className="space-y-1">
                  <label className="text-[10px] text-zinc-400 uppercase font-mono">
                    {locale === 'ru' ? 'Описание плагина' : 'Plugin Description'}
                  </label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full bg-[#0E1014] border border-white/10 rounded px-2.5 py-1.5 text-xs text-zinc-100"
                  />
                </div>
              )}

              <div className="space-y-2">
                {(parsedSchema.schema ?? []).map((field, idx) => (
                  <div
                    key={`${field.key}-${idx}`}
                    className="p-2.5 rounded-lg bg-[#0E1014] border border-white/[0.08] space-y-2 text-xs"
                  >
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="text"
                        disabled={isReadOnly}
                        value={field.key}
                        onChange={(e) => handleUpdateSchemaField(idx, { key: e.target.value })}
                        placeholder="key"
                        className="bg-[#161920] border border-white/10 rounded px-2 py-1 font-mono text-[11px] text-zinc-100"
                      />
                      <input
                        type="text"
                        disabled={isReadOnly}
                        value={field.label}
                        onChange={(e) => handleUpdateSchemaField(idx, { label: e.target.value })}
                        placeholder="Label"
                        className="bg-[#161920] border border-white/10 rounded px-2 py-1 text-[11px] text-zinc-100"
                      />
                      <div className="flex gap-1">
                        <select
                          disabled={isReadOnly}
                          value={field.type}
                          onChange={(e) =>
                            handleUpdateSchemaField(idx, {
                              type: e.target.value as PluginPropType,
                            })
                          }
                          className="flex-1 bg-[#161920] border border-white/10 rounded px-1.5 py-1 text-[11px] text-zinc-100"
                        >
                          <option value="text">text</option>
                          <option value="number">number</option>
                          <option value="color">color</option>
                          <option value="boolean">boolean</option>
                          <option value="select">select</option>
                          <option value="sku-binding">sku-binding</option>
                        </select>
                        {!isReadOnly && (
                          <button
                            type="button"
                            aria-label="Remove field"
                            onClick={() => handleDeleteSchemaField(idx)}
                            className="p-1 text-zinc-500 hover:text-rose-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono text-zinc-500">default:</span>
                      <input
                        type="text"
                        disabled={isReadOnly}
                        value={String(field.defaultValue ?? '')}
                        onChange={(e) => {
                          const raw = e.target.value;
                          const val =
                            field.type === 'number'
                              ? Number(raw) || 0
                              : field.type === 'boolean'
                                ? raw === 'true'
                                : raw;
                          handleUpdateSchemaField(idx, { defaultValue: val });
                        }}
                        className="flex-1 bg-[#161920] border border-white/10 rounded px-2 py-1 font-mono text-[11px] text-zinc-200"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col min-h-0">
              <div className="px-3 py-1.5 bg-[#0D0F13] border-b border-white/[0.06] text-[10px] font-mono text-zinc-400 flex items-center justify-between">
                <span>schema.json</span>
                {parsedSchema.error && (
                  <span className="text-rose-400">{parsedSchema.error}</span>
                )}
              </div>
              <div className="flex-1 min-h-0">
                <Editor
                  height="100%"
                  defaultLanguage="json"
                  theme="vs-dark"
                  value={schemaText}
                  onChange={(val) => {
                    if (!isReadOnly) setSchemaText(val ?? '[]');
                  }}
                  options={{
                    readOnly: isReadOnly,
                    minimap: { enabled: false },
                    fontSize: 12,
                    fontFamily: 'JetBrains Mono, monospace',
                    tabSize: 2,
                    scrollBeyondLastLine: false,
                    automaticLayout: true,
                  }}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  if (mode === 'fullscreen') {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Plugin Code IDE"
        className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-2 sm:p-4"
        onClick={onToggleFullscreen ?? onClose}
      >
        {ideShell}
      </div>
    );
  }

  return ideShell;
};

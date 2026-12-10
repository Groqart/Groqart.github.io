import React, { useState, useRef, useEffect } from 'react';
import {
  ArrowLeft,
  Bookmark,
  ChevronDown,
  CloudCheck,
  CloudUpload,
  Columns2,
  Download,
  Eye,
  Flame,
  Keyboard,
  KeyRound,
  Laptop,
  Layers,
  LayoutGrid,
  Menu,
  PanelBottom,
  PanelLeft,
  PanelRight,
  Play,
  Plus,
  Redo2,
  Rocket,
  RotateCcw,
  Ruler,
  Smartphone,
  Sparkles,
  Tablet,
  Undo2,
  Upload,
} from 'lucide-react';
import {
  Breakpoint,
  CampaignSnapshot,
  CanvasMode,
  EditorComplexity,
  Locale,
  PageTemplateId,
  SplitViewMode,
  StorePage,
  WorkspaceLayoutPreset,
} from '../engine/types';
import { tr } from '../i18n/translations';

interface TopBarProps {
  storeSlug?: string;
  breakpoint: Breakpoint;
  onBreakpointChange: (bp: Breakpoint) => void;
  splitView: boolean;
  splitMode: SplitViewMode;
  onToggleSplitView: () => void;
  onSplitModeChange: (mode: SplitViewMode) => void;
  canvasMode: CanvasMode;
  onCanvasModeChange: (mode: CanvasMode) => void;
  complexity: EditorComplexity;
  onComplexityChange: (mode: EditorComplexity) => void;
  locale: Locale;
  onLocaleChange: (locale: Locale) => void;
  syncStatus: 'saved' | 'saving';
  showGuides: boolean;
  onToggleGuides: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onResetWorkspace: () => void;
  onExportJson: () => void;
  onOpenPublish: () => void;
  onShowShortcuts: () => void;
  onOpenAiAudit: () => void;
  onOpenCsvImport: () => void;
  snapshots: CampaignSnapshot[];
  activeSnapshotId: string;
  onLoadSnapshot: (id: string) => void;
  onSaveNewSnapshot: (name: string) => void;
  workspaceLayout: WorkspaceLayoutPreset;
  onWorkspaceLayoutChange: (preset: WorkspaceLayoutPreset) => void;
  leftSidebarCollapsed: boolean;
  rightSidebarCollapsed: boolean;
  bottomDockOpen: boolean;
  onToggleLeftSidebar: () => void;
  onToggleRightSidebar: () => void;
  onToggleBottomDock: () => void;
  onOpenContentDrawer: () => void;
  onOpenByokSettings: () => void;
  onOpenNewProject: () => void;
  onQuickAiCopy: () => void;
  onQuickAiPalette: () => void;
  onQuickAiStyleBlock: () => void;
  hasByokKey: boolean;
  pages?: Record<string, StorePage>;
  activePage?: PageTemplateId;
  onPageChange?: (page: PageTemplateId) => void;
  isMobileViewport?: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  storeSlug,
  breakpoint,
  onBreakpointChange,
  splitView,
  splitMode,
  onToggleSplitView,
  onSplitModeChange,
  canvasMode,
  onCanvasModeChange,
  complexity,
  onComplexityChange,
  locale,
  onLocaleChange,
  syncStatus,
  showGuides,
  onToggleGuides,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onResetWorkspace,
  onExportJson,
  onOpenPublish,
  onShowShortcuts,
  onOpenAiAudit,
  onOpenCsvImport,
  snapshots,
  activeSnapshotId,
  onLoadSnapshot,
  onSaveNewSnapshot,
  workspaceLayout,
  onWorkspaceLayoutChange,
  leftSidebarCollapsed,
  rightSidebarCollapsed,
  bottomDockOpen,
  onToggleLeftSidebar,
  onToggleRightSidebar,
  onToggleBottomDock,
  onOpenContentDrawer,
  onOpenByokSettings,
  onOpenNewProject,
  onQuickAiCopy,
  onQuickAiPalette,
  onQuickAiStyleBlock,
  hasByokKey,
  pages,
  activePage = 'home',
  onPageChange,
  isMobileViewport = false,
}) => {
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [compactMenuTab, setCompactMenuTab] = useState<string>('File');
  const [snapshotDraft, setSnapshotDraft] = useState('');
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('mousedown', handleClickOutside);
    return () => window.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const menuItems: {
    id: string;
    label: string;
    items: {
      label: string;
      shortcut?: string;
      icon?: React.ReactNode;
      action: () => void;
      disabled?: boolean;
    }[];
  }[] = [
    {
      id: 'File',
      label: tr(locale, 'menuFile'),
      items: [
        { label: tr(locale, 'switchTemplate'), icon: <Sparkles className="w-3.5 h-3.5 text-blue-400" />, action: onOpenNewProject },
        { label: tr(locale, 'importCsv'), icon: <Upload className="w-3.5 h-3.5" />, action: onOpenCsvImport },
        { label: tr(locale, 'exportJson'), icon: <Download className="w-3.5 h-3.5" />, action: onExportJson },
        { label: tr(locale, 'publishExport'), icon: <Rocket className="w-3.5 h-3.5" />, action: onOpenPublish },
        { label: tr(locale, 'resetWorkspace'), icon: <RotateCcw className="w-3.5 h-3.5" />, action: onResetWorkspace },
      ],
    },
    {
      id: 'Edit',
      label: tr(locale, 'menuEdit'),
      items: [
        { label: tr(locale, 'undo'), shortcut: '⌘Z', icon: <Undo2 className="w-3.5 h-3.5" />, action: onUndo, disabled: !canUndo },
        { label: tr(locale, 'redo'), shortcut: '⇧⌘Z', icon: <Redo2 className="w-3.5 h-3.5" />, action: onRedo, disabled: !canRedo },
      ],
    },
    {
      id: 'View',
      label: tr(locale, 'menuView'),
      items: [
        {
          label: showGuides ? tr(locale, 'hideGuides') : tr(locale, 'showGuides'),
          icon: <Ruler className="w-3.5 h-3.5" />,
          action: onToggleGuides,
        },
        ...(!isMobileViewport && complexity === 'pro'
          ? [
              {
                label: tr(locale, 'splitResponsive'),
                icon: <Columns2 className="w-3.5 h-3.5" />,
                action: () => {
                  onSplitModeChange('responsive');
                  if (!splitView) onToggleSplitView();
                },
              },
              {
                label: tr(locale, 'splitAb'),
                icon: <Columns2 className="w-3.5 h-3.5 text-blue-400" />,
                action: () => {
                  onSplitModeChange('ab');
                  if (!splitView) onToggleSplitView();
                },
              },
              {
                label: canvasMode === 'heatmap' ? tr(locale, 'exitHeatmap') : tr(locale, 'conversionHeatmap'),
                icon: <Flame className="w-3.5 h-3.5" />,
                action: () => onCanvasModeChange(canvasMode === 'heatmap' ? 'design' : 'heatmap'),
              },
            ]
          : []),
        {
          label: canvasMode === 'preview' ? tr(locale, 'exitPreview') : tr(locale, 'interactivePreview'),
          icon: <Eye className="w-3.5 h-3.5" />,
          action: () => onCanvasModeChange(canvasMode === 'preview' ? 'design' : 'preview'),
        },
      ],
    },
    {
      id: 'Tools',
      label: tr(locale, 'menuTools'),
      items: [
        {
          label: tr(locale, 'aiAudit'),
          icon: <Sparkles className="w-3.5 h-3.5 text-violet-400" />,
          action: onOpenAiAudit,
        },
        ...(!isMobileViewport && complexity === 'pro'
          ? [
              {
                label: tr(locale, 'aiProviderSettingsBtn'),
                icon: <KeyRound className="w-3.5 h-3.5 text-emerald-400" />,
                action: onOpenByokSettings,
              },
            ]
          : []),
        ...(!isMobileViewport
          ? [
              {
                label: complexity === 'pro' ? tr(locale, 'switchToLite') : tr(locale, 'switchToPro'),
                icon: <Layers className="w-3.5 h-3.5" />,
                action: () => onComplexityChange(complexity === 'pro' ? 'lite' : 'pro'),
              },
            ]
          : []),
      ],
    },
    {
      id: 'Help',
      label: tr(locale, 'menuHelp'),
      items: [
        { label: tr(locale, 'shortcuts'), shortcut: '?', icon: <Keyboard className="w-3.5 h-3.5" />, action: onShowShortcuts },
      ],
    },
  ];

  const activeSnap = snapshots.find((s) => s.id === activeSnapshotId) ?? snapshots[0];

  return (
    <header
      ref={menuRef}
      className="h-12 w-full max-w-full bg-[#14171D] border-b border-white/[0.08] px-2 flex items-center justify-between gap-1 select-none shrink-0 z-30"
    >
      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
        <a
          href="/vendor?tab=builder"
          data-testid="back-to-vendor-link"
          title={tr(locale, 'backToVendor')}
          className="p-1.5 sm:px-2 sm:py-1 rounded-md bg-[#0D0F13] border border-white/[0.08] hover:border-white/25 text-zinc-300 hover:text-white text-[11px] font-medium flex items-center gap-1 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">{tr(locale, 'backToVendor')}</span>
        </a>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <div className="w-6 h-6 rounded-md bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-inner border border-white/15">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M2.5 5.5L8 2.5L13.5 5.5V10.5L8 13.5L2.5 10.5V5.5Z" stroke="white" strokeWidth="1.5" />
              <path d="M8 2.5V8M8 8L13.5 5.5M8 8L2.5 5.5" stroke="white" strokeWidth="1.3" />
            </svg>
          </div>
          <span className="font-display font-bold tracking-tight text-[11px] sm:text-[12px] 2xl:text-[13px] text-white whitespace-nowrap">
            ZENXUS <span className="hidden sm:inline text-blue-400">ENGINE</span>
          </span>
          {storeSlug && (
            <span className="hidden sm:inline-block px-1.5 py-0.5 rounded bg-white/[0.05] border border-white/10 font-mono text-[10px] text-zinc-300 max-w-[96px] truncate">
              /{storeSlug}
            </span>
          )}
        </div>

        <button
          type="button"
          data-testid="topbar-switch-template-btn"
          onClick={onOpenNewProject}
          className="hidden lg:inline-flex items-center gap-1 px-2 py-1 rounded bg-blue-600/15 hover:bg-blue-600/25 border border-blue-500/30 text-[11px] font-medium text-blue-200 whitespace-nowrap"
        >
          <Sparkles className="w-3 h-3" />
          <span>{tr(locale, 'switchTemplate')}</span>
        </button>

        <div className="relative flex 2xl:hidden">
          <button
            type="button"
            data-testid="compact-editor-menu-btn"
            aria-label="Editor menus"
            aria-expanded={openMenu === 'compact-menu'}
            onClick={() => setOpenMenu(openMenu === 'compact-menu' ? null : 'compact-menu')}
            className={`p-1.5 rounded transition-colors ${
              openMenu === 'compact-menu'
                ? 'bg-white/10 text-white'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/5'
            }`}
          >
            <Menu className="w-4 h-4" />
          </button>
          {openMenu === 'compact-menu' && (
            <div className="fixed left-2 right-2 top-12 sm:absolute sm:left-0 sm:right-auto sm:top-full sm:mt-1 sm:w-80 bg-[#1A1E26] border border-white/12 rounded-lg shadow-xl p-1.5 z-50">
              <div className="flex items-center gap-0.5 pb-1.5 mb-1 border-b border-white/[0.08] overflow-x-auto">
                {menuItems.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setCompactMenuTab(m.id)}
                    className={`px-2 py-1 rounded text-[11px] font-medium whitespace-nowrap transition-colors ${
                      compactMenuTab === m.id
                        ? 'bg-blue-600/25 text-white'
                        : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/5'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <div className="space-y-0.5">
                {(menuItems.find((m) => m.id === compactMenuTab) ?? menuItems[0]).items.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    disabled={item.disabled}
                    onClick={() => {
                      item.action();
                      setOpenMenu(null);
                    }}
                    className="w-full px-2.5 py-1.5 rounded text-left text-xs flex items-center justify-between gap-2 text-zinc-200 hover:bg-blue-600/20 hover:text-white disabled:opacity-40 disabled:pointer-events-none"
                  >
                    <span className="flex items-center gap-2">
                      <span className="text-zinc-400">{item.icon}</span>
                      <span>{item.label}</span>
                    </span>
                    {item.shortcut && (
                      <span className="text-[10px] font-mono text-zinc-500">{item.shortcut}</span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <nav aria-label="Editor menus" className="hidden 2xl:flex items-center gap-0.5 relative">
          {menuItems.map((menu) => (
            <div key={menu.id} className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === menu.id ? null : menu.id)}
                className={`px-1.5 py-1 text-xs rounded transition-colors whitespace-nowrap ${
                  openMenu === menu.id
                    ? 'bg-white/10 text-white'
                    : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/5'
                }`}
              >
                {menu.label}
              </button>
              {openMenu === menu.id && (
                <div className="absolute left-0 top-full mt-1 w-56 bg-[#1A1E26] border border-white/12 rounded-lg shadow-xl py-1 z-50">
                  {menu.items.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      disabled={item.disabled}
                      onClick={() => {
                        item.action();
                        setOpenMenu(null);
                      }}
                      className="w-full px-3 py-1.5 text-left text-xs flex items-center justify-between gap-2 text-zinc-200 hover:bg-blue-600/20 hover:text-white disabled:opacity-40 disabled:pointer-events-none"
                    >
                      <span className="flex items-center gap-2">
                        <span className="text-zinc-400">{item.icon}</span>
                        <span>{item.label}</span>
                      </span>
                      {item.shortcut && (
                        <span className="text-[10px] font-mono text-zinc-500">{item.shortcut}</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </nav>

        <div className="relative hidden lg:block">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'snapshots' ? null : 'snapshots')}
            aria-label={tr(locale, 'snapshotsTitle')}
            className="px-2 py-1 rounded bg-[#0D0F13] border border-white/[0.08] hover:border-white/20 text-[11px] text-zinc-300 flex items-center gap-1 whitespace-nowrap"
          >
            <Bookmark className="w-3 h-3 text-blue-400 shrink-0" />
            <span className="max-w-[82px] 2xl:max-w-[108px] truncate">{activeSnap?.name ?? 'Core Storefront'}</span>
          </button>

          {openMenu === 'snapshots' && (
            <div className="absolute left-0 top-full mt-1 w-64 bg-[#1A1E26] border border-white/12 rounded-lg shadow-xl p-2 z-50 space-y-2">
              <div className="text-[11px] font-semibold text-zinc-300 px-1">
                {tr(locale, 'snapshotsTitle')}
              </div>
              <div className="space-y-1 max-h-44 overflow-y-auto">
                {snapshots.map((snap) => (
                  <button
                    key={snap.id}
                    type="button"
                    onClick={() => {
                      onLoadSnapshot(snap.id);
                      setOpenMenu(null);
                    }}
                    className={`w-full px-2 py-1.5 rounded text-left text-xs flex items-center justify-between ${
                      snap.id === activeSnapshotId
                        ? 'bg-blue-600/25 text-white border border-blue-500/40'
                        : 'text-zinc-300 hover:bg-white/[0.06]'
                    }`}
                  >
                    <span className="truncate">{snap.name}</span>
                    <span className="text-[10px] font-mono text-zinc-500">{snap.updatedAt}</span>
                  </button>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!snapshotDraft.trim()) return;
                  onSaveNewSnapshot(snapshotDraft.trim());
                  setSnapshotDraft('');
                  setOpenMenu(null);
                }}
                className="pt-2 border-t border-white/[0.08] flex gap-1"
              >
                <input
                  type="text"
                  value={snapshotDraft}
                  onChange={(e) => setSnapshotDraft(e.target.value)}
                  placeholder={tr(locale, 'newSnapshotPlaceholder')}
                  className="flex-1 bg-[#0D0F13] border border-white/10 rounded px-2 py-1 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500"
                />
                <button
                  type="submit"
                  aria-label="Save snapshot"
                  className="px-2 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium flex items-center"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          )}
        </div>

        {onPageChange && (
          <div className="relative hidden md:block">
            <select
              data-testid="topbar-page-switcher"
              aria-label="Active page route"
              value={activePage}
              onChange={(e) => onPageChange(e.target.value as PageTemplateId)}
              className="px-2 py-1 rounded bg-[#0D0F13] border border-white/[0.08] hover:border-white/20 text-[11px] text-zinc-200 max-w-[130px] focus:outline-none focus:border-blue-500"
            >
              <option value="home">{tr(locale, 'pageHome')}</option>
              {Object.values(pages ?? {})
                .filter((p) => !p.isSystemTemplate && p.id !== 'home' && p.id !== 'pdp' && p.id !== 'checkout')
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    /{p.slug} — {p.title}
                  </option>
                ))}
              <option value="pdp">{tr(locale, 'pdpTemplate')}</option>
              <option value="checkout">{tr(locale, 'checkoutTemplate')}</option>
            </select>
          </div>
        )}
      </div>

      <div className="flex items-center gap-1 shrink-0 min-w-0">
        {/* Mobile Undo/Redo quick buttons */}
        <div className="flex lg:hidden items-center gap-0.5">
          <button
            type="button"
            aria-label={tr(locale, 'undo')}
            disabled={!canUndo}
            onClick={onUndo}
            className="p-1.5 rounded text-zinc-300 hover:bg-white/10 disabled:opacity-30"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label={tr(locale, 'redo')}
            disabled={!canRedo}
            onClick={onRedo}
            className="p-1.5 rounded text-zinc-300 hover:bg-white/10 disabled:opacity-30"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <div
          role="group"
          aria-label="Responsive breakpoint"
          className="hidden lg:flex items-center bg-[#0D0F13] border border-white/[0.08] rounded-md p-0.5 relative"
        >
          {(
            [
              { id: 'desktop', label: 'Desktop view', icon: Laptop },
              { id: 'tablet', label: 'Tablet view', icon: Tablet },
              { id: 'mobile', label: 'Mobile view', icon: Smartphone },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-label={label}
              aria-pressed={!splitView && breakpoint === id}
              onClick={() => {
                if (splitView) onToggleSplitView();
                onBreakpointChange(id);
              }}
              className={`px-2 py-1 rounded transition-colors ${
                !splitView && breakpoint === id
                  ? 'bg-zinc-800 text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
            </button>
          ))}
          {complexity === 'pro' && (
            <>
              <span className="w-px h-3.5 bg-white/10 mx-0.5" />
              <button
                type="button"
                aria-label="Split responsive view"
                aria-pressed={splitView}
                title="Compare Desktop+Mobile or A/B Snapshots"
                onClick={onToggleSplitView}
                className={`px-2 py-1 rounded-l transition-colors flex items-center gap-1 text-[11px] font-medium whitespace-nowrap ${
                  splitView
                    ? 'bg-blue-600/25 text-blue-300 border border-blue-500/35'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" />
                <span className="hidden 2xl:inline">
                  {splitView && splitMode === 'ab'
                    ? 'A/B'
                    : tr(locale, 'splitViewLabel')}
                </span>
              </button>
              <button
                type="button"
                aria-label="Split view mode"
                onClick={() => setOpenMenu(openMenu === 'split-mode' ? null : 'split-mode')}
                className={`px-1 py-1 rounded-r transition-colors ${
                  splitView ? 'text-blue-300 bg-blue-600/15' : 'text-zinc-500 hover:text-zinc-200'
                }`}
              >
                <ChevronDown className="w-3 h-3" />
              </button>
            </>
          )}

          {openMenu === 'split-mode' && (
            <div className="absolute right-0 top-full mt-1 w-44 bg-[#1A1E26] border border-white/12 rounded-lg shadow-xl py-1 z-50">
              <button
                type="button"
                onClick={() => {
                  onSplitModeChange('responsive');
                  setOpenMenu(null);
                }}
                className={`w-full px-3 py-1.5 text-left text-xs flex items-center justify-between ${
                  splitView && splitMode === 'responsive'
                    ? 'bg-blue-600/25 text-white'
                    : 'text-zinc-300 hover:bg-white/5'
                }`}
              >
                <span>{tr(locale, 'splitResponsive')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSplitModeChange('ab');
                  setOpenMenu(null);
                }}
                className={`w-full px-3 py-1.5 text-left text-xs flex items-center justify-between ${
                  splitView && splitMode === 'ab'
                    ? 'bg-blue-600/25 text-white'
                    : 'text-zinc-300 hover:bg-white/5'
                }`}
              >
                <span>{tr(locale, 'splitAb')}</span>
              </button>
            </div>
          )}
        </div>

        <div
          role="group"
          aria-label="Canvas mode"
          className="hidden lg:flex items-center bg-[#0D0F13] border border-white/[0.08] rounded-md p-0.5 text-xs"
        >
          <button
            type="button"
            onClick={() => onCanvasModeChange('design')}
            className={`px-2 py-1 rounded font-medium transition-colors whitespace-nowrap ${
              canvasMode === 'design'
                ? 'bg-zinc-800 text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {tr(locale, 'design')}
          </button>
          {complexity === 'pro' && (
            <button
              type="button"
              onClick={() => onCanvasModeChange('heatmap')}
              className={`px-2 py-1 rounded font-medium flex items-center gap-1 transition-colors whitespace-nowrap ${
                canvasMode === 'heatmap'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              <span>{tr(locale, 'heatmap')}</span>
            </button>
          )}
        </div>

        {complexity === 'lite' ? (
          <div className="relative hidden lg:block">
            <button
              type="button"
              data-testid="lite-ai-assistant-btn"
              onClick={() => setOpenMenu(openMenu === 'lite-ai' ? null : 'lite-ai')}
              className="px-2.5 py-1.5 rounded-md bg-violet-600/25 hover:bg-violet-600/35 border border-violet-500/40 text-violet-100 text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 text-violet-300" />
              <span>{tr(locale, 'aiAssistantBtn')}</span>
              <ChevronDown className="w-3 h-3 text-violet-300" />
            </button>

            {openMenu === 'lite-ai' && (
              <div
                data-testid="lite-ai-assistant-menu"
                className="absolute right-0 top-full mt-1 w-64 bg-[#1A1E26] border border-white/12 rounded-xl shadow-2xl p-2 z-50 space-y-1"
              >
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-violet-300">
                  {tr(locale, 'aiDesignerTitle')}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onQuickAiCopy();
                    setOpenMenu(null);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs text-zinc-100 hover:bg-violet-600/25 flex items-center gap-2"
                >
                  <Sparkles className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                  <span>{tr(locale, 'aiDesignCopyBtn')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onQuickAiPalette();
                    setOpenMenu(null);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs text-zinc-100 hover:bg-blue-600/25 flex items-center gap-2"
                >
                  <Layers className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                  <span>{tr(locale, 'aiDesignPaletteBtn')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onQuickAiStyleBlock();
                    setOpenMenu(null);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs text-zinc-100 hover:bg-emerald-600/25 flex items-center gap-2"
                >
                  <Plus className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>{tr(locale, 'aiDesignBlockBtn')}</span>
                </button>
                <div className="my-1 border-t border-white/[0.08]" />
                <button
                  type="button"
                  onClick={() => {
                    onOpenAiAudit();
                    setOpenMenu(null);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs text-zinc-300 hover:bg-white/[0.06] flex items-center justify-between"
                >
                  <span>{tr(locale, 'aiAudit')}</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={onOpenAiAudit}
              className="px-2 py-1.5 rounded-md bg-violet-600/20 hover:bg-violet-600/30 border border-violet-500/35 text-violet-200 text-xs font-medium flex items-center gap-1 transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 text-violet-300" />
              <span>{tr(locale, 'aiAudit')}</span>
            </button>

            <button
              type="button"
              data-testid="open-byok-settings-btn"
              aria-label={tr(locale, 'aiProviderSettingsBtn')}
              title={tr(locale, 'aiSettingsTitle')}
              onClick={onOpenByokSettings}
              className={`px-2 py-1.5 rounded-md border text-[11px] font-medium flex items-center gap-1 whitespace-nowrap transition-colors ${
                hasByokKey
                  ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                  : 'bg-[#0D0F13] border-white/[0.08] text-zinc-300 hover:bg-white/[0.06]'
              }`}
            >
              <KeyRound className="w-3 h-3 text-emerald-400" />
              <span className="hidden 2xl:inline">{tr(locale, 'aiProviderSettingsBtn')}</span>
              <span className="2xl:hidden">AI</span>
            </button>

            <div className="relative flex items-center bg-[#0D0F13] border border-white/[0.08] rounded-md p-0.5">
              <button
                type="button"
                data-testid="toggle-left-sidebar-btn"
                aria-label={tr(locale, 'toggleLeftSidebar')}
                aria-pressed={!leftSidebarCollapsed}
                title={`${tr(locale, 'toggleLeftSidebar')} (Ctrl+B)`}
                onClick={onToggleLeftSidebar}
                className={`p-1 rounded transition-colors ${
                  !leftSidebarCollapsed ? 'text-zinc-200 bg-white/[0.07]' : 'text-zinc-500 hover:text-zinc-200'
                }`}
              >
                <PanelLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-testid="toggle-bottom-dock-btn"
                aria-label={tr(locale, 'toggleBottomDock')}
                aria-pressed={bottomDockOpen}
                title={`${tr(locale, 'toggleBottomDock')} (Ctrl+~)`}
                onClick={onToggleBottomDock}
                className={`p-1 rounded transition-colors ${
                  bottomDockOpen ? 'text-blue-300 bg-blue-600/20' : 'text-zinc-500 hover:text-zinc-200'
                }`}
              >
                <PanelBottom className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-testid="toggle-right-sidebar-btn"
                aria-label={tr(locale, 'toggleRightSidebar')}
                aria-pressed={!rightSidebarCollapsed}
                title={`${tr(locale, 'toggleRightSidebar')} (Ctrl+I)`}
                onClick={onToggleRightSidebar}
                className={`p-1 rounded transition-colors ${
                  !rightSidebarCollapsed ? 'text-zinc-200 bg-white/[0.07]' : 'text-zinc-500 hover:text-zinc-200'
                }`}
              >
                <PanelRight className="w-3.5 h-3.5" />
              </button>
              <span className="w-px h-3.5 bg-white/10 mx-0.5" />
              <button
                type="button"
                data-testid="workspace-layout-btn"
                aria-label="Workspace layout preset"
                onClick={() => setOpenMenu(openMenu === 'layouts' ? null : 'layouts')}
                className="px-2 py-1 rounded text-[11px] font-medium text-zinc-200 hover:bg-white/[0.06] flex items-center gap-1 whitespace-nowrap"
              >
                <LayoutGrid className="w-3 h-3 text-sky-400" />
                <span className="hidden 2xl:inline">
                  {workspaceLayout === 'plugin-dev'
                    ? tr(locale, 'layoutPluginDev')
                    : workspaceLayout === 'clean-canvas'
                      ? tr(locale, 'layoutCleanCanvas')
                      : tr(locale, 'layoutDefault')}
                </span>
                <ChevronDown className="w-3 h-3 text-zinc-400" />
              </button>

              {openMenu === 'layouts' && (
                <div
                  data-testid="workspace-layout-menu"
                  className="absolute right-0 top-full mt-1 w-48 bg-[#1A1E26] border border-white/12 rounded-lg shadow-xl py-1 z-50"
                >
                  {(
                    [
                      { id: 'default', label: tr(locale, 'layoutDefault'), desc: 'All panels open' },
                      { id: 'plugin-dev', label: tr(locale, 'layoutPluginDev'), desc: 'IDE + Output Log dock' },
                      { id: 'clean-canvas', label: tr(locale, 'layoutCleanCanvas'), desc: 'Focus Viewport' },
                    ] as const
                  ).map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`layout-preset-${preset.id}`}
                      onClick={() => {
                        onWorkspaceLayoutChange(preset.id);
                        setOpenMenu(null);
                      }}
                      className={`w-full px-3 py-1.5 text-left text-xs flex flex-col transition-colors ${
                        workspaceLayout === preset.id
                          ? 'bg-blue-600/25 text-white'
                          : 'text-zinc-300 hover:bg-white/[0.06]'
                      }`}
                    >
                      <span className="font-medium">{preset.label}</span>
                      <span className="text-[10px] text-zinc-400">{preset.desc}</span>
                    </button>
                  ))}
                  <div className="my-1 border-t border-white/[0.08]" />
                  <button
                    type="button"
                    data-testid="menu-open-content-drawer-btn"
                    onClick={() => {
                      onOpenContentDrawer();
                      setOpenMenu(null);
                    }}
                    className="w-full px-3 py-1.5 text-left text-xs flex items-center justify-between text-sky-300 hover:bg-white/[0.06]"
                  >
                    <span>{tr(locale, 'contentDrawerBtn')}</span>
                    <span className="text-[10px] font-mono text-zinc-400">Ctrl+Space</span>
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <div
          className="hidden 2xl:flex items-center gap-1.5 text-xs text-zinc-400 px-1.5 py-1"
          aria-live="polite"
        >
          {syncStatus === 'saving' ? (
            <>
              <CloudUpload className="w-3.5 h-3.5 text-blue-400 animate-pulse" />
              <span className="text-zinc-300">{tr(locale, 'saving')}</span>
            </>
          ) : (
            <>
              <CloudCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>{tr(locale, 'saved')}</span>
            </>
          )}
        </div>

        <button
          type="button"
          aria-label="Switch interface language"
          onClick={() => onLocaleChange(locale === 'en' ? 'ru' : 'en')}
          className="px-1.5 sm:px-2 py-1 rounded bg-[#0D0F13] border border-white/[0.08] hover:border-white/20 text-[10px] sm:text-[11px] font-mono font-semibold text-zinc-200 whitespace-nowrap"
        >
          {locale.toUpperCase()}
        </button>

        <button
          type="button"
          onClick={() => onCanvasModeChange(canvasMode === 'preview' ? 'design' : 'preview')}
          aria-pressed={canvasMode === 'preview'}
          title={canvasMode === 'preview' ? tr(locale, 'exitPreviewBtn') : tr(locale, 'preview')}
          className={`p-1.5 sm:px-2.5 sm:py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 border ${
            canvasMode === 'preview'
              ? 'bg-blue-600 border-blue-500 text-white'
              : 'bg-[#1B1F27] border-white/10 text-zinc-200 hover:bg-zinc-800'
          }`}
        >
          {canvasMode === 'preview' ? (
            <>
              <Eye className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{tr(locale, 'exitPreviewBtn')}</span>
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5 fill-current" />
              <span className="hidden sm:inline">{tr(locale, 'preview')}</span>
            </>
          )}
        </button>

        <div
          role="group"
          aria-label="Editor complexity mode"
          title={locale === 'ru' ? 'Переключатель IDE плагинов, логики событий и экспериментов' : 'Advanced mode: Plugin IDE, Event Logic & Experiments'}
          className="hidden lg:flex items-center bg-[#0D0F13] border border-white/[0.08] rounded-md p-0.5 text-xs"
        >
          <button
            type="button"
            onClick={() => onComplexityChange('lite')}
            className={`px-2 py-1 rounded font-medium transition-colors whitespace-nowrap ${
              complexity === 'lite'
                ? 'bg-zinc-800 text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Lite
          </button>
          <button
            type="button"
            onClick={() => onComplexityChange('pro')}
            className={`px-2 py-1 rounded font-medium transition-colors whitespace-nowrap ${
              complexity === 'pro'
                ? 'bg-emerald-600/25 text-emerald-300 border border-emerald-500/30'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {locale === 'ru' ? 'Pro · Продв.' : 'Pro'}
          </button>
        </div>

        <button
          type="button"
          data-testid="topbar-publish-btn"
          onClick={onOpenPublish}
          className="px-2 sm:px-3 py-1.5 rounded-md bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-[11px] sm:text-xs transition-colors whitespace-nowrap shrink-0"
        >
          {tr(locale, 'publish')}
        </button>
      </div>
    </header>
  );
};

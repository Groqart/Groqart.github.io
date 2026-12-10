import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  CreditCard,
  Eye,
  EyeOff,
  FilePlus2,
  FileText,
  Filter,
  Globe,
  GripVertical,
  Layers,
  LayoutGrid,
  Lock,
  Megaphone,
  PanelBottom,
  PanelTop,
  Plus,
  Puzzle,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Square,
  Star,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  EditorComplexity,
  Locale,
  PageTemplateId,
  StoreDocument,
  StoreNode,
} from '../engine/types';
import { getPageOrderForPage } from '../engine/storeEngine';
import { tr } from '../i18n/translations';

interface HierarchyPanelProps {
  doc: StoreDocument;
  selectedId: string;
  activePage: PageTemplateId;
  complexity?: EditorComplexity;
  locale: Locale;
  onSelect: (nodeId: string) => void;
  onPageChange: (page: PageTemplateId) => void;
  onCreatePage?: (title: string) => void;
  onDeletePage?: (pageId: string) => void;
  onToggleVisibility: (nodeId: string) => void;
  onToggleLock: (nodeId: string) => void;
  onAddQuickCard: () => void;
  onReorderSection: (sourceSectionId: string, targetSectionId: string) => void;
  onMoveSection?: (sectionId: string, direction: 'up' | 'down') => void;
}

export const HierarchyPanel: React.FC<HierarchyPanelProps> = ({
  doc,
  selectedId,
  activePage,
  complexity = 'pro',
  locale,
  onSelect,
  onPageChange,
  onCreatePage,
  onDeletePage,
  onToggleVisibility,
  onToggleLock,
  onAddQuickCard,
  onReorderSection,
  onMoveSection,
}) => {
  const [query, setQuery] = useState('');
  const [creatingPage, setCreatingPage] = useState(false);
  const [newPageTitle, setNewPageTitle] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    'page-catalog': true,
    'page-grid': true,
  });
  const [draggedSectionId, setDraggedSectionId] = useState<string | null>(null);
  const [dragOverSectionId, setDragOverSectionId] = useState<string | null>(null);

  const isLite = complexity === 'lite';
  const customPages = Object.values(doc.pages ?? {}).filter(
    (p) => p.id !== 'home' && !p.isSystemTemplate,
  );
  const isCustomPage =
    activePage !== 'home' && activePage !== 'pdp' && activePage !== 'checkout';
  const activeSectionOrder = isCustomPage
    ? getPageOrderForPage(doc, activePage)
    : doc.pageOrder;

  const toggleExpand = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const getNodeIcon = (node: StoreNode) => {
    const isGlobal = node.scope === 'global';
    const colorClass = isGlobal ? 'text-violet-400' : 'text-sky-400';

    switch (node.kind) {
      case 'promo-ticker':
        return <Megaphone className={`w-3.5 h-3.5 ${colorClass}`} />;
      case 'header':
        return <PanelTop className={`w-3.5 h-3.5 ${colorClass}`} />;
      case 'cart-drawer':
        return <ShoppingBag className={`w-3.5 h-3.5 ${colorClass}`} />;
      case 'footer':
        return <PanelBottom className={`w-3.5 h-3.5 ${colorClass}`} />;
      case 'hero':
        return <Sparkles className={`w-3.5 h-3.5 ${colorClass}`} />;
      case 'trust-badges':
        return <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />;
      case 'featured-collection':
        return <Star className="w-3.5 h-3.5 text-amber-400" />;
      case 'catalog':
        return <LayoutGrid className="w-3.5 h-3.5 text-emerald-400" />;
      case 'filters':
        return <Filter className="w-3.5 h-3.5 text-zinc-400" />;
      case 'grid':
        return <LayoutGrid className="w-3.5 h-3.5 text-sky-400" />;
      case 'pdp-template':
        return <FileText className="w-3.5 h-3.5 text-sky-400" />;
      case 'checkout-template':
        return <CreditCard className="w-3.5 h-3.5 text-emerald-400" />;
      case 'card':
        return <Square className="w-3 h-3 text-zinc-400" />;
      case 'freeform-section':
        return <Layers className="w-3.5 h-3.5 text-blue-400" />;
      case 'custom-plugin':
        return <Puzzle className="w-3.5 h-3.5 text-violet-400" />;
    }
  };

  const matchesQuery = (node: StoreNode): boolean => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    if (node.name.toLowerCase().includes(q)) return true;
    return node.childrenIds.some((cid) => {
      const child = doc.nodes[cid];
      return child ? matchesQuery(child) : false;
    });
  };

  const renderNodeRow = (
    node: StoreNode,
    depth: number,
    isPageSection = false,
    sectionIndex = -1,
    totalSections = 0,
  ) => {
    if (!matchesQuery(node)) return null;
    const hasChildren = node.childrenIds.length > 0;
    const isExpanded = query.trim().length > 0 || !!expanded[node.id];
    const isSelected = selectedId === node.id;
    const isDropTarget =
      isPageSection && dragOverSectionId === node.id && draggedSectionId !== node.id;

    return (
      <div
        key={node.id}
        data-testid={isPageSection ? `hierarchy-section-${node.id}` : undefined}
        draggable={isPageSection && !node.locked}
        onDragStart={(e) => {
          if (!isPageSection) return;
          setDraggedSectionId(node.id);
          e.dataTransfer.setData('application/x-store-section', node.id);
          e.dataTransfer.effectAllowed = 'move';
        }}
        onDragOver={(e) => {
          if (!isPageSection) return;
          e.preventDefault();
          if (dragOverSectionId !== node.id) setDragOverSectionId(node.id);
        }}
        onDragLeave={() => {
          if (isPageSection && dragOverSectionId === node.id) setDragOverSectionId(null);
        }}
        onDrop={(e) => {
          if (!isPageSection) return;
          e.preventDefault();
          const src = e.dataTransfer.getData('application/x-store-section') || draggedSectionId;
          setDragOverSectionId(null);
          setDraggedSectionId(null);
          if (src && src !== node.id) {
            onReorderSection(src, node.id);
          }
        }}
        onDragEnd={() => {
          setDraggedSectionId(null);
          setDragOverSectionId(null);
        }}
        className={isDropTarget ? 'relative border-t-2 border-blue-500 pt-1 mt-1' : ''}
      >
        {isDropTarget && (
          <span className="absolute -top-2.5 right-2 px-1.5 py-0.2 rounded bg-blue-600 text-white text-[9px] font-semibold shadow z-10 pointer-events-none">
            {tr(locale, 'moveHereBadge')}
          </span>
        )}
        <div
          className={`group flex items-center justify-between pr-2 py-1 rounded text-xs cursor-pointer transition-colors ${
            isSelected
              ? 'bg-blue-600/20 text-white border border-blue-500/40'
              : 'text-zinc-300 hover:bg-white/[0.05] border border-transparent'
          } ${!node.visible ? 'opacity-45' : ''}`}
          style={{ paddingLeft: `${8 + depth * 14}px` }}
        >
          <button
            type="button"
            onClick={() => {
              if (node.scope === 'page' && (activePage === 'pdp' || activePage === 'checkout')) {
                onPageChange('home');
              }
              onSelect(node.id);
            }}
            className="flex items-center gap-1.5 min-w-0 flex-1 text-left focus:outline-none"
          >
            {isPageSection && (
              <GripVertical className="w-3 h-3 text-zinc-600 group-hover:text-zinc-400 shrink-0 -ml-1 cursor-grab" />
            )}
            {hasChildren ? (
              <span
                role="button"
                tabIndex={-1}
                aria-label={isExpanded ? `Collapse ${node.name}` : `Expand ${node.name}`}
                onClick={(e) => toggleExpand(node.id, e)}
                className="p-0.5 -ml-1 text-zinc-500 hover:text-zinc-200"
              >
                {isExpanded ? (
                  <ChevronDown className="w-3 h-3" />
                ) : (
                  <ChevronRight className="w-3 h-3" />
                )}
              </span>
            ) : (
              !isPageSection && <span className="w-3 shrink-0" />
            )}

            <span className="shrink-0">{getNodeIcon(node)}</span>
            <span className="truncate font-medium">
              {isLite && node.id === 'page-grid' ? tr(locale, 'liteProductGrid') : node.name}
            </span>
          </button>

          <div className="flex items-center gap-0.5 shrink-0">
            {isPageSection && onMoveSection && (
              <>
                <button
                  type="button"
                  disabled={sectionIndex <= 0}
                  aria-label={locale === 'ru' ? `Выше ${node.name}` : `Move ${node.name} up`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onMoveSection(node.id, 'up');
                  }}
                  className="p-1 rounded hover:bg-white/10 text-zinc-400 hover:text-zinc-100 disabled:opacity-25"
                >
                  <ArrowUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={sectionIndex < 0 || sectionIndex >= totalSections - 1}
                  aria-label={locale === 'ru' ? `Ниже ${node.name}` : `Move ${node.name} down`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onMoveSection(node.id, 'down');
                  }}
                  className="p-1 rounded hover:bg-white/10 text-zinc-400 hover:text-zinc-100 disabled:opacity-25"
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
              </>
            )}
            <button
              type="button"
              aria-label={node.visible ? `Hide ${node.name}` : `Show ${node.name}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleVisibility(node.id);
              }}
              className="p-1 rounded hover:bg-white/10 text-zinc-400 hover:text-zinc-100"
            >
              {node.visible ? (
                <Eye className="w-3 h-3" />
              ) : (
                <EyeOff className="w-3 h-3 text-amber-400" />
              )}
            </button>
            <button
              type="button"
              aria-label={node.locked ? `Unlock ${node.name}` : `Lock ${node.name}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleLock(node.id);
              }}
              className="p-1 rounded hover:bg-white/10 text-zinc-400 hover:text-zinc-100"
            >
              {node.locked ? (
                <Lock className="w-3 h-3 text-amber-400" />
              ) : (
                <Unlock className="w-3 h-3" />
              )}
            </button>
          </div>
        </div>

        {hasChildren && isExpanded && (
          <div className="mt-0.5 space-y-0.5">
            {node.childrenIds.map((cid) => {
              const child = doc.nodes[cid];
              return child ? renderNodeRow(child, depth + 1, false) : null;
            })}
          </div>
        )}
      </div>
    );
  };

  const handleSubmitNewPage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPageTitle.trim() || !onCreatePage) return;
    onCreatePage(newPageTitle.trim());
    setNewPageTitle('');
    setCreatingPage(false);
  };

  return (
    <section
      aria-label="Structure hierarchy"
      className="flex flex-col bg-[#161920] border-b border-white/[0.08] min-h-0 flex-1"
    >
      <div className="px-3 py-2 border-b border-white/[0.07] flex items-center justify-between">
        <h2 className="text-xs font-semibold text-zinc-200 tracking-wide">
          {tr(locale, 'structure')}
        </h2>
        <button
          type="button"
          onClick={onAddQuickCard}
          title="Add product card to grid"
          aria-label="Add product card"
          className="p-1 rounded hover:bg-white/10 text-zinc-400 hover:text-white transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="p-2 border-b border-white/[0.06]">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tr(locale, 'filterLayers')}
            aria-label={tr(locale, 'filterLayers')}
            className="w-full bg-[#0E1014] border border-white/[0.08] rounded-md pl-8 pr-2.5 py-1 text-xs text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500/60"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-3">
        <div>
          <div className="px-2 pb-1 flex items-center gap-1.5 text-[11px] font-medium text-violet-300/90">
            <Globe className="w-3 h-3" />
            <span>{tr(locale, 'globalComponents')}</span>
          </div>
          <div className="space-y-0.5">
            {doc.globalOrder.map((gid) => {
              const node = doc.nodes[gid];
              return node ? renderNodeRow(node, 0, false) : null;
            })}
          </div>
        </div>

        <div className="pt-2 border-t border-white/[0.06]">
          <div className="px-2 pb-1 flex items-center justify-between text-[11px] font-medium text-zinc-400">
            <span className="truncate">
              {isCustomPage
                ? doc.pages?.[activePage]?.title || activePage
                : tr(locale, 'homeSections')}
            </span>
            {!isLite && (
              <span className="font-mono text-[10px] text-zinc-500">
                {isCustomPage ? `/${doc.pages?.[activePage]?.slug || activePage}` : '/'}
              </span>
            )}
          </div>
          <div className="space-y-0.5">
            {activeSectionOrder.map((pid, idx) => {
              const node = doc.nodes[pid];
              return node ? renderNodeRow(node, 0, true, idx, activeSectionOrder.length) : null;
            })}
          </div>
        </div>

        <div className="pt-2 border-t border-white/[0.06] space-y-1">
          <div className="px-2 pb-0.5 flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              {locale === 'ru' ? 'Страницы сайта' : 'Site Pages'}
            </span>
            {onCreatePage && (
              <button
                type="button"
                data-testid="hierarchy-new-page-btn"
                onClick={() => setCreatingPage((v) => !v)}
                className="px-1.5 py-0.5 rounded bg-blue-600/20 hover:bg-blue-600/35 text-blue-300 text-[10px] font-semibold flex items-center gap-1"
              >
                <FilePlus2 className="w-2.5 h-2.5" />
                <span>{tr(locale, 'newPageBtn')}</span>
              </button>
            )}
          </div>

          {creatingPage && (
            <form onSubmit={handleSubmitNewPage} className="px-1 pb-1 flex gap-1">
              <input
                autoFocus
                type="text"
                data-testid="new-page-title-input"
                value={newPageTitle}
                onChange={(e) => setNewPageTitle(e.target.value)}
                placeholder={tr(locale, 'pageNamePlaceholder')}
                className="min-w-0 flex-1 bg-[#0E1014] border border-blue-500/50 rounded px-2 py-1 text-[11px] text-white focus:outline-none"
              />
              <button
                type="submit"
                data-testid="new-page-submit-btn"
                className="px-2 py-1 rounded bg-blue-600 text-white text-[10px] font-semibold shrink-0"
              >
                OK
              </button>
            </form>
          )}

          <button
            type="button"
            data-testid="page-switch-home"
            onClick={() => onPageChange('home')}
            className={`w-full px-2 py-1 rounded text-xs flex items-center justify-between transition-colors ${
              activePage === 'home'
                ? 'bg-blue-600/20 text-white border border-blue-500/40'
                : 'text-zinc-300 hover:bg-white/[0.05] border border-transparent'
            }`}
          >
            <span className="flex items-center gap-1.5 truncate">
              <Globe className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <span className="truncate font-medium">
                {locale === 'ru' ? 'Главная' : 'Home'}
              </span>
            </span>
            {!isLite && <span className="font-mono text-[10px] text-zinc-500">/</span>}
          </button>

          {customPages.map((pg) => (
            <div
              key={pg.id}
              className={`group px-2 py-1 rounded text-xs flex items-center justify-between transition-colors ${
                activePage === pg.id
                  ? 'bg-blue-600/20 text-white border border-blue-500/40'
                  : 'text-zinc-300 hover:bg-white/[0.05] border border-transparent'
              }`}
            >
              <button
                type="button"
                data-testid={`page-switch-${pg.id}`}
                onClick={() => onPageChange(pg.id)}
                className="flex items-center gap-1.5 min-w-0 flex-1 text-left"
              >
                <FileText className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span className="truncate font-medium">{pg.title}</span>
              </button>
              <div className="flex items-center gap-1 shrink-0">
                {!isLite && (
                  <span className="font-mono text-[10px] text-zinc-500">/{pg.slug}</span>
                )}
                {onDeletePage && (
                  <button
                    type="button"
                    aria-label={tr(locale, 'deletePageBtn')}
                    onClick={() => onDeletePage(pg.id)}
                    className="p-1 rounded text-zinc-400 hover:text-rose-400"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          ))}

          <button
            type="button"
            onClick={() => {
              onPageChange('pdp');
              onSelect('pdp-template');
            }}
            className={`w-full px-2 py-1 rounded text-xs flex items-center justify-between transition-colors ${
              activePage === 'pdp'
                ? 'bg-blue-600/20 text-white border border-blue-500/40'
                : 'text-zinc-300 hover:bg-white/[0.05] border border-transparent'
            }`}
          >
            <span className="flex items-center gap-1.5 truncate">
              <FileText className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="truncate font-medium">{tr(locale, 'pdpTemplate')}</span>
            </span>
            {!isLite && <span className="font-mono text-[10px] text-zinc-500">/pdp</span>}
          </button>

          <button
            type="button"
            onClick={() => {
              onPageChange('checkout');
              onSelect('checkout-template');
            }}
            className={`w-full px-2 py-1 rounded text-xs flex items-center justify-between transition-colors ${
              activePage === 'checkout'
                ? 'bg-emerald-600/20 text-white border border-emerald-500/40'
                : 'text-zinc-300 hover:bg-white/[0.05] border border-transparent'
            }`}
          >
            <span className="flex items-center gap-1.5 truncate">
              <CreditCard className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate font-medium">{tr(locale, 'checkoutTemplate')}</span>
            </span>
            {!isLite && <span className="font-mono text-[10px] text-zinc-500">/pay</span>}
          </button>
        </div>
      </div>
    </section>
  );
};

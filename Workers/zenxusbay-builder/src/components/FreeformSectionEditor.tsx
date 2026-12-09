import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Image as ImageIcon,
  Layers,
  Maximize2,
  MousePointerClick,
  Plus,
  ShoppingBag,
  Sparkles,
  Square,
  Trash2,
  Type,
} from 'lucide-react';
import {
  FreeformElement,
  FreeformElementType,
  FreeformSectionConfig,
  Locale,
  ProductSku,
} from '../engine/types';
import {
  clampFreeformElementBounds,
  computeAutoScaleMetrics,
  createFreeformElement,
  reorderFreeformLayer,
  resolveFreeformSkuBadgeData,
  snapPctToGrid,
} from '../engine/freeformEngine';
import { DynamicLucideIcon } from '../utils/iconCatalog';
import { applyTypograf } from '../utils/typograf';
import { ProductIllustration } from './ProductIllustration';
import { tr } from '../i18n/translations';

interface FreeformSectionEditorProps {
  sectionId: string;
  section: FreeformSectionConfig;
  catalog: ProductSku[];
  locale: Locale;
  isSelected: boolean;
  isPreview: boolean;
  showGuides: boolean;
  selectedElementId: string | null;
  onSelectSection: () => void;
  onSelectElement: (elementId: string | null) => void;
  onUpdateSection: (updater: (prev: FreeformSectionConfig) => FreeformSectionConfig) => void;
  onAddToCart: (sku: ProductSku, size?: string) => void;
  onNavigateLink?: (linkUrl: string) => void;
}

type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

const SHADOW_MAP: Record<string, string> = {
  none: 'none',
  sm: '0 2px 6px rgba(0,0,0,0.08)',
  md: '0 8px 24px rgba(0,0,0,0.14)',
  lg: '0 18px 42px rgba(0,0,0,0.22)',
};

export const FreeformSectionEditor: React.FC<FreeformSectionEditorProps> = ({
  sectionId,
  section,
  catalog,
  locale,
  isSelected,
  isPreview,
  showGuides,
  selectedElementId,
  onSelectSection,
  onSelectElement,
  onUpdateSection,
  onAddToCart,
  onNavigateLink,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [viewportWidth, setViewportWidth] = useState<number>(section.baseWidthPx || 920);
  const [editingTextElId, setEditingTextElId] = useState<string | null>(null);
  const [editingTextValue, setEditingTextValue] = useState('');

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      if (w > 0) setViewportWidth(w);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const metrics = computeAutoScaleMetrics(section, viewportWidth);
  const sortedElements = [...(section.elements ?? [])].sort((a, b) => a.zIndex - b.zIndex);
  const activeElement = sortedElements.find((el) => el.id === selectedElementId) ?? null;

  const getStageWidthPx = () =>
    section.scaleMode === 'auto-scale' ? metrics.baseWidthPx : Math.max(320, viewportWidth);

  const handleAddElement = (type: FreeformElementType) => {
    const maxZ = sortedElements.reduce((m, el) => Math.max(m, el.zIndex), 0);
    const created = createFreeformElement(type, maxZ + 1, {
      skuId: catalog[0]?.id || 'demo-sku-1',
    });
    onUpdateSection((prev) => ({
      ...prev,
      elements: [...prev.elements, created],
    }));
    onSelectSection();
    onSelectElement(created.id);
  };

  const handleDeleteSelectedElement = () => {
    if (!activeElement) return;
    onUpdateSection((prev) => ({
      ...prev,
      elements: prev.elements.filter((el) => el.id !== activeElement.id),
    }));
    onSelectElement(null);
  };

  const handleLayerMove = (dir: 'forward' | 'backward') => {
    if (!activeElement) return;
    onUpdateSection((prev) => ({
      ...prev,
      elements: reorderFreeformLayer(prev.elements, activeElement.id, dir),
    }));
  };

  const startMoveDrag = (el: FreeformElement, e: React.PointerEvent) => {
    if (isPreview) return;
    e.stopPropagation();
    onSelectSection();
    onSelectElement(el.id);

    const startX = e.clientX;
    const startY = e.clientY;
    const origXPct = el.xPct;
    const origYPx = el.yPx;
    const stageW = getStageWidthPx();
    const scale = metrics.scale || 1;

    const onMove = (moveEvt: PointerEvent) => {
      const dxStage = (moveEvt.clientX - startX) / scale;
      const dyStage = (moveEvt.clientY - startY) / scale;
      const rawXPct = origXPct + (dxStage / stageW) * 100;
      const nextXPct = moveEvt.shiftKey ? rawXPct : snapPctToGrid(rawXPct);
      const nextYPx = origYPx + dyStage;
      const clamped = clampFreeformElementBounds({
        ...el,
        xPct: nextXPct,
        yPx: nextYPx,
      });

      onUpdateSection((prev) => ({
        ...prev,
        elements: prev.elements.map((item) => (item.id === el.id ? clamped : item)),
      }));
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startResizeDrag = (el: FreeformElement, handle: ResizeHandle, e: React.PointerEvent) => {
    if (isPreview) return;
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const orig = { ...el };
    const stageW = getStageWidthPx();
    const scale = metrics.scale || 1;

    const onMove = (moveEvt: PointerEvent) => {
      const dxPct = ((moveEvt.clientX - startX) / scale / stageW) * 100;
      const dyPx = (moveEvt.clientY - startY) / scale;

      let nextX = orig.xPct;
      let nextW = orig.widthPct;
      let nextY = orig.yPx;
      let nextH = orig.heightPx;

      if (handle.includes('e')) {
        nextW = orig.widthPct + dxPct;
      }
      if (handle.includes('s')) {
        nextH = orig.heightPx + dyPx;
      }
      if (handle.includes('w')) {
        const candidateX = Math.max(0, orig.xPct + dxPct);
        const deltaX = candidateX - orig.xPct;
        nextX = candidateX;
        nextW = orig.widthPct - deltaX;
      }
      if (handle.includes('n')) {
        const candidateY = Math.max(0, orig.yPx + dyPx);
        const deltaY = candidateY - orig.yPx;
        nextY = candidateY;
        nextH = orig.heightPx - deltaY;
      }

      if (!moveEvt.shiftKey && (handle.includes('e') || handle.includes('w'))) {
        nextW = Math.max(8.33, snapPctToGrid(nextW));
      }

      const clamped = clampFreeformElementBounds({
        ...el,
        xPct: nextX,
        yPx: nextY,
        widthPct: nextW,
        heightPx: nextH,
      });

      onUpdateSection((prev) => ({
        ...prev,
        elements: prev.elements.map((item) => (item.id === el.id ? clamped : item)),
      }));
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const commitInlineText = (elId: string) => {
    onUpdateSection((prev) => ({
      ...prev,
      elements: prev.elements.map((item) =>
        item.id === elId ? { ...item, text: editingTextValue } : item,
      ),
    }));
    setEditingTextElId(null);
  };

  const resizeHandles: Array<{ id: ResizeHandle; cls: string }> = [
    { id: 'nw', cls: '-top-1.5 -left-1.5 cursor-nwse-resize' },
    { id: 'n', cls: '-top-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize' },
    { id: 'ne', cls: '-top-1.5 -right-1.5 cursor-nesw-resize' },
    { id: 'e', cls: 'top-1/2 -right-1.5 -translate-y-1/2 cursor-ew-resize' },
    { id: 'se', cls: '-bottom-1.5 -right-1.5 cursor-nwse-resize' },
    { id: 's', cls: '-bottom-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize' },
    { id: 'sw', cls: '-bottom-1.5 -left-1.5 cursor-nesw-resize' },
    { id: 'w', cls: 'top-1/2 -left-1.5 -translate-y-1/2 cursor-ew-resize' },
  ];

  return (
    <div
      id={sectionId}
      data-testid={`freeform-section-${sectionId}`}
      className="relative group/ff"
      onClick={(e) => {
        if (isPreview) return;
        e.stopPropagation();
        onSelectSection();
        onSelectElement(null);
      }}
    >
      {!isPreview && isSelected && (
        <div
          data-testid="freeform-toolbar"
          onClick={(e) => e.stopPropagation()}
          className="mb-2 pl-2.5 pr-28 py-1.5 rounded-lg bg-[#161920] border border-blue-500/40 text-zinc-100 flex flex-wrap items-center justify-between gap-2 shadow-lg"
        >
          <div className="flex flex-wrap items-center gap-1">
            <span className="px-1.5 py-0.5 rounded bg-blue-600/20 text-blue-300 text-[10px] font-mono font-semibold mr-1">
              ZERO BLOCK
            </span>
            <button
              type="button"
              data-testid="ff-add-text"
              onClick={() => handleAddElement('text')}
              className="px-2 py-1 rounded bg-white/[0.06] hover:bg-white/[0.14] text-[10px] font-medium flex items-center gap-1"
            >
              <Type className="w-3 h-3 text-blue-400" />
              <span>{tr(locale, 'addTextBtn')}</span>
            </button>
            <button
              type="button"
              data-testid="ff-add-shape"
              onClick={() => handleAddElement('shape')}
              className="px-2 py-1 rounded bg-white/[0.06] hover:bg-white/[0.14] text-[10px] font-medium flex items-center gap-1"
            >
              <Square className="w-3 h-3 text-violet-400" />
              <span>{tr(locale, 'addShapeBtn')}</span>
            </button>
            <button
              type="button"
              data-testid="ff-add-image"
              onClick={() => handleAddElement('image')}
              className="px-2 py-1 rounded bg-white/[0.06] hover:bg-white/[0.14] text-[10px] font-medium flex items-center gap-1"
            >
              <ImageIcon className="w-3 h-3 text-emerald-400" />
              <span>{tr(locale, 'addImageBtn')}</span>
            </button>
            <button
              type="button"
              data-testid="ff-add-button"
              onClick={() => handleAddElement('button')}
              className="px-2 py-1 rounded bg-white/[0.06] hover:bg-white/[0.14] text-[10px] font-medium flex items-center gap-1"
            >
              <MousePointerClick className="w-3 h-3 text-amber-400" />
              <span>{tr(locale, 'addButtonBtn')}</span>
            </button>
            <button
              type="button"
              data-testid="ff-add-sku"
              onClick={() => handleAddElement('sku-badge')}
              className="px-2 py-1 rounded bg-white/[0.06] hover:bg-white/[0.14] text-[10px] font-medium flex items-center gap-1"
            >
              <ShoppingBag className="w-3 h-3 text-rose-400" />
              <span>{tr(locale, 'addSkuBadgeBtn')}</span>
            </button>
            <button
              type="button"
              data-testid="ff-add-icon"
              onClick={() => handleAddElement('icon')}
              className="px-2 py-1 rounded bg-white/[0.06] hover:bg-white/[0.14] text-[10px] font-medium flex items-center gap-1"
            >
              <Sparkles className="w-3 h-3 text-sky-400" />
              <span>{tr(locale, 'addIconBtn')}</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {activeElement && (
              <>
                <button
                  type="button"
                  title={tr(locale, 'layerFrontBtn')}
                  onClick={() => handleLayerMove('forward')}
                  className="p-1 rounded bg-white/[0.06] hover:bg-white/[0.14] text-zinc-200"
                >
                  <ArrowUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  title={tr(locale, 'layerBackBtn')}
                  onClick={() => handleLayerMove('backward')}
                  className="p-1 rounded bg-white/[0.06] hover:bg-white/[0.14] text-zinc-200"
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
                {(activeElement.type === 'text' || activeElement.type === 'button') && (
                  <button
                    type="button"
                    data-testid="ff-typograf-btn"
                    title={tr(locale, 'typografBtn')}
                    onClick={() =>
                      onUpdateSection((prev) => ({
                        ...prev,
                        elements: prev.elements.map((item) =>
                          item.id === activeElement.id
                            ? { ...item, text: applyTypograf(item.text || '') }
                            : item,
                        ),
                      }))
                    }
                    className="px-1.5 py-0.5 rounded bg-violet-600/25 hover:bg-violet-600/40 text-violet-200 text-[10px] font-mono font-bold"
                  >
                    ¶
                  </button>
                )}
                <button
                  type="button"
                  data-testid="ff-delete-element"
                  title={locale === 'ru' ? 'Удалить слой' : 'Delete layer'}
                  onClick={handleDeleteSelectedElement}
                  className="p-1 rounded bg-rose-500/20 hover:bg-rose-500/35 text-rose-300"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </>
            )}

            <button
              type="button"
              data-testid="ff-toggle-scale-mode"
              onClick={() =>
                onUpdateSection((prev) => ({
                  ...prev,
                  scaleMode: prev.scaleMode === 'auto-scale' ? 'fixed-grid' : 'auto-scale',
                }))
              }
              className={`px-2 py-1 rounded text-[10px] font-mono font-semibold flex items-center gap-1 border ${
                section.scaleMode === 'auto-scale'
                  ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                  : 'bg-white/[0.06] border-white/10 text-zinc-300'
              }`}
            >
              <Maximize2 className="w-3 h-3" />
              <span>
                {section.scaleMode === 'auto-scale'
                  ? `Auto Scale (${metrics.scale.toFixed(2)}x)`
                  : 'Fixed Grid'}
              </span>
            </button>
          </div>
        </div>
      )}

      <div
        ref={containerRef}
        data-testid={`freeform-viewport-${sectionId}`}
        data-scale-mode={section.scaleMode}
        style={{
          height: `${metrics.renderedHeightPx}px`,
          backgroundColor: section.backgroundColor || '#F4F4F5',
          backgroundImage: section.backgroundImageUrl
            ? `url('${section.backgroundImageUrl}')`
            : undefined,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
        className={`relative overflow-hidden rounded-xl border transition-all ${
          !isPreview && isSelected
            ? 'border-blue-500 ring-2 ring-blue-500/25'
            : 'border-zinc-200'
        }`}
      >
        <div
          data-testid={`freeform-stage-${sectionId}`}
          style={{
            width: section.scaleMode === 'auto-scale' ? `${metrics.baseWidthPx}px` : '100%',
            height: `${section.baseHeightPx}px`,
            transform:
              section.scaleMode === 'auto-scale' ? `scale(${metrics.scale})` : undefined,
            transformOrigin: 'top left',
          }}
          className="relative"
        >
          {!isPreview && (showGuides || isSelected) && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 grid grid-cols-12 gap-0 z-0"
            >
              {Array.from({ length: 12 }).map((_, i) => (
                <div
                  key={i}
                  className="border-r border-blue-500/10 last:border-r-0 h-full"
                />
              ))}
            </div>
          )}

          {sortedElements.map((el) => {
            const isElSelected = !isPreview && isSelected && selectedElementId === el.id;
            const br = `${el.borderRadius?.[0] ?? 0}px ${el.borderRadius?.[1] ?? 0}px ${
              el.borderRadius?.[2] ?? 0
            }px ${el.borderRadius?.[3] ?? 0}px`;
            const sku = el.skuId ? catalog.find((s) => s.id === el.skuId) ?? catalog[0] : catalog[0];
            const skuBadgeData = el.type === 'sku-badge' ? resolveFreeformSkuBadgeData(el, catalog) : null;

            return (
              <div
                key={el.id}
                data-testid={`ff-el-${el.id}`}
                onPointerDown={(e) => startMoveDrag(el, e)}
                onClick={(e) => {
                  if (isPreview) return;
                  e.stopPropagation();
                  onSelectSection();
                  onSelectElement(el.id);
                }}
                onDoubleClick={(e) => {
                  if (isPreview || (el.type !== 'text' && el.type !== 'button')) return;
                  e.stopPropagation();
                  setEditingTextElId(el.id);
                  setEditingTextValue(el.text || '');
                }}
                style={{
                  position: 'absolute',
                  left: `${el.xPct}%`,
                  top: `${el.yPx}px`,
                  width: `${el.widthPct}%`,
                  height: `${el.heightPx}px`,
                  zIndex: el.zIndex,
                  transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                  borderRadius: br,
                  opacity: el.styles.opacity ?? 1,
                  boxShadow: el.styles.shadow ? SHADOW_MAP[el.styles.shadow] : undefined,
                }}
                className={`select-none ${!isPreview ? 'cursor-move' : ''} ${
                  isElSelected ? 'ring-2 ring-blue-500 ring-offset-1' : ''
                }`}
              >
                {el.type === 'shape' && (
                  <div
                    style={{
                      width: '100%',
                      height: '100%',
                      borderRadius: br,
                      background: el.styles.gradient || el.styles.backgroundColor || '#2563EB',
                      border: el.styles.borderWidth
                        ? `${el.styles.borderWidth}px solid ${el.styles.borderColor || '#E4E4E7'}`
                        : undefined,
                    }}
                  />
                )}

                {el.type === 'image' && (
                  <img
                    src={el.src || '/assets/aistudio/image_37eabc2e.png'}
                    alt={el.text || 'Canvas Layer'}
                    draggable={false}
                    style={{
                      width: '100%',
                      height: '100%',
                      borderRadius: br,
                      objectFit: el.styles.objectFit || 'cover',
                    }}
                  />
                )}

                {el.type === 'text' &&
                  (editingTextElId === el.id ? (
                    <textarea
                      autoFocus
                      value={editingTextValue}
                      onChange={(e) => setEditingTextValue(e.target.value)}
                      onBlur={() => commitInlineText(el.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          commitInlineText(el.id);
                        }
                        if (e.key === 'Escape') {
                          setEditingTextElId(null);
                        }
                      }}
                      onClick={(e) => e.stopPropagation()}
                      onPointerDown={(e) => e.stopPropagation()}
                      style={{
                        color: el.styles.color || '#09090B',
                        fontSize: `${el.styles.fontSize || 24}px`,
                        fontWeight: el.styles.fontWeight || '700',
                        textAlign: el.styles.textAlign || 'left',
                      }}
                      className="w-full h-full bg-white/80 rounded p-1 border border-blue-500 outline-none resize-none leading-tight"
                    />
                  ) : (
                    <div
                      style={{
                        color: el.styles.color || '#09090B',
                        fontSize: `${el.styles.fontSize || 24}px`,
                        fontWeight: el.styles.fontWeight || '700',
                        textAlign: el.styles.textAlign || 'left',
                        lineHeight: 1.2,
                      }}
                      className="w-full h-full overflow-hidden break-words"
                    >
                      {el.text || 'Text Layer'}
                    </div>
                  ))}

                {el.type === 'button' &&
                  (editingTextElId === el.id ? (
                    <input
                      autoFocus
                      type="text"
                      value={editingTextValue}
                      onChange={(e) => setEditingTextValue(e.target.value)}
                      onBlur={() => commitInlineText(el.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitInlineText(el.id);
                        if (e.key === 'Escape') setEditingTextElId(null);
                      }}
                      onClick={(e) => e.stopPropagation()}
                      onPointerDown={(e) => e.stopPropagation()}
                      className="w-full h-full bg-white text-zinc-900 rounded px-2 text-center text-xs font-semibold border border-blue-500 outline-none"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        if (!isPreview) return;
                        e.stopPropagation();
                        if (el.linkUrl && onNavigateLink) {
                          onNavigateLink(el.linkUrl);
                        }
                      }}
                      style={{
                        width: '100%',
                        height: '100%',
                        borderRadius: br,
                        backgroundColor: el.styles.backgroundColor || '#18181B',
                        color: el.styles.color || '#FFFFFF',
                        fontSize: `${el.styles.fontSize || 13}px`,
                        fontWeight: el.styles.fontWeight || '600',
                      }}
                      className="flex items-center justify-center px-3 hover:opacity-90 transition-opacity"
                    >
                      {el.text || 'Button'}
                    </button>
                  ))}

                {el.type === 'sku-badge' && skuBadgeData && (
                  <button
                    type="button"
                    onClick={(e) => {
                      if (!isPreview || !sku) return;
                      e.stopPropagation();
                      onAddToCart(sku, sku.sizes[0]);
                    }}
                    style={{
                      width: '100%',
                      height: '100%',
                      borderRadius: br,
                      backgroundColor: el.styles.backgroundColor || '#FFFFFF',
                      color: el.styles.color || '#09090B',
                      border: `${el.styles.borderWidth ?? 1}px solid ${
                        el.styles.borderColor || '#E4E4E7'
                      }`,
                    }}
                    className="px-2.5 py-1.5 flex items-center gap-2 text-left hover:shadow-md transition-shadow overflow-hidden"
                  >
                    {sku && (
                      <div className="w-9 h-9 rounded bg-zinc-100 shrink-0 flex items-center justify-center overflow-hidden p-0.5">
                        {sku.customImageUrl ? (
                          <img
                            src={sku.customImageUrl}
                            alt={sku.title}
                            className="w-full h-full object-cover rounded"
                          />
                        ) : (
                          <ProductIllustration artworkId={sku.artworkId} className="w-8 h-8" />
                        )}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-semibold truncate">{skuBadgeData.title}</div>
                      <div
                        style={{ fontSize: `${el.styles.fontSize || 13}px` }}
                        className="font-mono font-bold flex items-center gap-1"
                      >
                        <span>{skuBadgeData.value}</span>
                        {isPreview && (
                          <Plus className="w-3 h-3 text-blue-600 shrink-0" />
                        )}
                      </div>
                    </div>
                  </button>
                )}

                {el.type === 'icon' && (
                  <div
                    style={{
                      width: '100%',
                      height: '100%',
                      borderRadius: br,
                      backgroundColor: el.styles.backgroundColor || '#EFF6FF',
                    }}
                    className="flex items-center justify-center"
                  >
                    <DynamicLucideIcon
                      name={el.iconName || 'Sparkles'}
                      color={el.styles.color || '#2563EB'}
                      strokeWidth={el.styles.strokeWidth ?? 1.8}
                      size={Math.max(18, Math.min(48, Math.round(el.heightPx * 0.56)))}
                    />
                  </div>
                )}

                {isElSelected &&
                  resizeHandles.map((h) => (
                    <span
                      key={h.id}
                      data-testid={`ff-resize-${h.id}`}
                      onPointerDown={(e) => startResizeDrag(el, h.id, e)}
                      className={`absolute w-2.5 h-2.5 rounded-full bg-white border-2 border-blue-600 shadow ${h.cls}`}
                    />
                  ))}
              </div>
            );
          })}
        </div>

        {sortedElements.length === 0 && !isPreview && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-zinc-500 text-xs gap-1 pointer-events-none">
            <Layers className="w-5 h-5 text-zinc-400" />
            <span>
              {locale === 'ru'
                ? 'Zero Block пуст — добавьте элементы на панели сверху'
                : 'Empty Zero Block — add elements using the toolbar above'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

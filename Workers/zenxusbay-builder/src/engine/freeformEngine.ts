import type {
  FreeformElement,
  FreeformElementType,
  FreeformSectionConfig,
  ProductSku,
} from './types.ts';

export const FREEFORM_BASE_WIDTH_PX = 1200;
export const FREEFORM_GRID_COLUMNS = 12;

export function snapPctToGrid(pct: number, columns = FREEFORM_GRID_COLUMNS): number {
  const step = 100 / columns;
  const snapped = Math.round(pct / step) * step;
  return Number(Math.max(0, Math.min(100, snapped)).toFixed(2));
}

export function clampFreeformElementBounds(el: FreeformElement): FreeformElement {
  const widthPct = Number(Math.max(4, Math.min(100, el.widthPct)).toFixed(2));
  const xPct = Number(Math.max(0, Math.min(100 - widthPct, el.xPct)).toFixed(2));
  const yPx = Math.max(0, Math.round(el.yPx));
  const heightPx = Math.max(24, Math.round(el.heightPx));
  return {
    ...el,
    xPct,
    widthPct,
    yPx,
    heightPx,
  };
}

export function computeAutoScaleMetrics(
  section: FreeformSectionConfig,
  viewportWidthPx: number,
): {
  scale: number;
  renderedHeightPx: number;
  baseWidthPx: number;
} {
  const baseWidthPx = Math.max(320, section.baseWidthPx || FREEFORM_BASE_WIDTH_PX);
  const safeViewport = Math.max(280, viewportWidthPx);
  if (section.scaleMode !== 'auto-scale') {
    return {
      scale: 1,
      renderedHeightPx: section.baseHeightPx,
      baseWidthPx,
    };
  }
  const scale = Number((safeViewport / baseWidthPx).toFixed(4));
  const renderedHeightPx = Math.max(180, Math.round(section.baseHeightPx * scale));
  return {
    scale,
    renderedHeightPx,
    baseWidthPx,
  };
}

export function reorderFreeformLayer(
  elements: FreeformElement[],
  elementId: string,
  direction: 'forward' | 'backward' | 'front' | 'back',
): FreeformElement[] {
  const sorted = [...elements].sort((a, b) => a.zIndex - b.zIndex);
  const idx = sorted.findIndex((el) => el.id === elementId);
  if (idx === -1) return elements;

  const [item] = sorted.splice(idx, 1);
  if (direction === 'front') {
    sorted.push(item);
  } else if (direction === 'back') {
    sorted.unshift(item);
  } else if (direction === 'forward') {
    sorted.splice(Math.min(sorted.length, idx + 1), 0, item);
  } else {
    sorted.splice(Math.max(0, idx - 1), 0, item);
  }

  return sorted.map((el, i) => ({
    ...el,
    zIndex: i + 1,
  }));
}

export function createFreeformElement(
  type: FreeformElementType,
  nextZIndex: number,
  options?: {
    skuId?: string;
    src?: string;
    iconName?: string;
    text?: string;
    color?: string;
    strokeWidth?: number;
  },
): FreeformElement {
  const id = `ff-el-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`;
  switch (type) {
    case 'text':
      return {
        id,
        type: 'text',
        zIndex: nextZIndex,
        xPct: 8.33,
        yPx: 48,
        widthPct: 41.67,
        heightPx: 88,
        rotation: 0,
        borderRadius: [0, 0, 0, 0],
        text: options?.text || 'Digital Release v2.0',
        styles: {
          color: options?.color || '#09090B',
          fontSize: 28,
          fontWeight: '700',
          textAlign: 'left',
          opacity: 1,
        },
      };
    case 'shape':
      return {
        id,
        type: 'shape',
        zIndex: nextZIndex,
        xPct: 8.33,
        yPx: 32,
        widthPct: 33.33,
        heightPx: 180,
        rotation: 0,
        borderRadius: [16, 48, 16, 48],
        styles: {
          backgroundColor: options?.color || '#2563EB',
          gradient: 'linear-gradient(135deg, rgba(37,99,235,0.92), rgba(15,23,42,0.85))',
          opacity: 0.9,
          shadow: 'md',
        },
      };
    case 'image':
      return {
        id,
        type: 'image',
        zIndex: nextZIndex,
        xPct: 50,
        yPx: 32,
        widthPct: 41.67,
        heightPx: 260,
        rotation: 0,
        borderRadius: [12, 12, 12, 12],
        src: options?.src || '/assets/aistudio/image_37eabc2e.png',
        styles: {
          objectFit: 'cover',
          opacity: 1,
          shadow: 'md',
        },
      };
    case 'button':
      return {
        id,
        type: 'button',
        zIndex: nextZIndex,
        xPct: 8.33,
        yPx: 220,
        widthPct: 25,
        heightPx: 46,
        rotation: 0,
        borderRadius: [8, 8, 8, 8],
        text: options?.text || 'Browse Catalog',
        linkUrl: '#page-catalog',
        styles: {
          backgroundColor: '#18181B',
          color: '#FFFFFF',
          fontSize: 13,
          fontWeight: '600',
          textAlign: 'center',
          opacity: 1,
          shadow: 'sm',
        },
      };
    case 'sku-badge':
      return {
        id,
        type: 'sku-badge',
        zIndex: nextZIndex,
        xPct: 58.33,
        yPx: 200,
        widthPct: 25,
        heightPx: 76,
        rotation: 0,
        borderRadius: [10, 10, 10, 10],
        skuId: options?.skuId || 'sku-01',
        bindingField: 'product.price',
        styles: {
          backgroundColor: '#FFFFFF',
          color: '#09090B',
          borderColor: '#E4E4E7',
          borderWidth: 1,
          fontSize: 13,
          fontWeight: '700',
          opacity: 1,
          shadow: 'lg',
        },
      };
    case 'icon':
      return {
        id,
        type: 'icon',
        zIndex: nextZIndex,
        xPct: 16.67,
        yPx: 140,
        widthPct: 8.33,
        heightPx: 56,
        rotation: 0,
        borderRadius: [12, 12, 12, 12],
        iconName: options?.iconName || 'Sparkles',
        styles: {
          color: options?.color || '#2563EB',
          backgroundColor: '#EFF6FF',
          strokeWidth: options?.strokeWidth ?? 1.8,
          opacity: 1,
        },
      };
  }
}

export function createDefaultFreeformSection(id: string, title = 'Zero Block Canvas'): FreeformSectionConfig {
  return {
    id,
    title,
    scaleMode: 'auto-scale',
    baseWidthPx: FREEFORM_BASE_WIDTH_PX,
    baseHeightPx: 420,
    backgroundColor: '#F4F4F5',
    elements: [
      {
        id: `${id}-shape-1`,
        type: 'shape',
        zIndex: 1,
        xPct: 50,
        yPx: 28,
        widthPct: 41.67,
        heightPx: 360,
        rotation: 0,
        borderRadius: [24, 96, 24, 24],
        styles: {
          backgroundColor: '#18181B',
          gradient: 'linear-gradient(135deg, #18181B 0%, #2563EB 100%)',
          opacity: 1,
          shadow: 'lg',
        },
      },
      {
        id: `${id}-img-1`,
        type: 'image',
        zIndex: 2,
        xPct: 54,
        yPx: 48,
        widthPct: 36,
        heightPx: 320,
        rotation: -2,
        borderRadius: [16, 64, 16, 16],
        src: '/assets/aistudio/image_37eabc2e.png',
        styles: {
          objectFit: 'cover',
          opacity: 1,
          shadow: 'md',
        },
      },
      {
        id: `${id}-text-1`,
        type: 'text',
        zIndex: 3,
        xPct: 8.33,
        yPx: 72,
        widthPct: 38,
        heightPx: 112,
        rotation: 0,
        borderRadius: [0, 0, 0, 0],
        text: 'Modular Digital Products & Instant Delivery',
        styles: {
          color: '#09090B',
          fontSize: 32,
          fontWeight: '700',
          textAlign: 'left',
          opacity: 1,
        },
      },
      {
        id: `${id}-text-2`,
        type: 'text',
        zIndex: 4,
        xPct: 8.33,
        yPx: 196,
        widthPct: 36,
        heightPx: 68,
        rotation: 0,
        borderRadius: [0, 0, 0, 0],
        text: 'Arrange freeform hero badges, product spotlights, and CTAs with live catalog bindings.',
        styles: {
          color: '#52525B',
          fontSize: 15,
          fontWeight: '400',
          textAlign: 'left',
          opacity: 1,
        },
      },
      {
        id: `${id}-btn-1`,
        type: 'button',
        zIndex: 5,
        xPct: 8.33,
        yPx: 288,
        widthPct: 22,
        heightPx: 46,
        rotation: 0,
        borderRadius: [8, 8, 8, 8],
        text: 'Explore Catalog',
        linkUrl: '#page-catalog',
        styles: {
          backgroundColor: '#18181B',
          color: '#FFFFFF',
          fontSize: 13,
          fontWeight: '600',
          textAlign: 'center',
          opacity: 1,
          shadow: 'sm',
        },
      },
      {
        id: `${id}-sku-1`,
        type: 'sku-badge',
        zIndex: 6,
        xPct: 48,
        yPx: 278,
        widthPct: 22,
        heightPx: 72,
        rotation: 0,
        borderRadius: [12, 12, 12, 12],
        skuId: 'sku-01',
        bindingField: 'product.price',
        styles: {
          backgroundColor: '#FFFFFF',
          color: '#09090B',
          borderColor: '#E4E4E7',
          borderWidth: 1,
          fontSize: 13,
          fontWeight: '700',
          opacity: 1,
          shadow: 'lg',
        },
      },
    ],
  };
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function sanitizeFreeformLinkUrl(raw?: string): string {
  const val = (raw || '#page-catalog').trim();
  if (val.startsWith('#') || val.startsWith('/')) return val;
  if (/^https?:\/\//i.test(val)) return val;
  return '#page-catalog';
}

export function resolveFreeformSkuBadgeData(
  el: FreeformElement,
  catalog: ProductSku[],
): { title: string; value: string; skuId: string } {
  const sku = catalog.find((s) => s.id === el.skuId) ?? catalog[0];
  if (!sku) return { title: 'Digital Product', value: '$0.00', skuId: '' };
  let value = `$${sku.price.toFixed(2)}`;
  if (el.bindingField === 'product.title') value = sku.title;
  else if (el.bindingField === 'product.badge') value = sku.badge || sku.category;
  else if (el.bindingField === 'product.stock') value = 'Instant License';
  return { title: sku.title, value, skuId: sku.id };
}

export function renderFreeformSectionStaticHtml(
  section: FreeformSectionConfig,
  catalog: ProductSku[],
  formatText: (text: string) => string = (t) => t,
): string {
  const sorted = [...(section.elements ?? [])].sort((a, b) => a.zIndex - b.zIndex);
  const itemsHtml = sorted
    .map((el) => {
      const br = el.borderRadius?.map((r) => `${r}px`).join(' ') || '0px';
      const commonStyle = [
        'position:absolute',
        `left:${el.xPct}%`,
        `top:${el.yPx}px`,
        `width:${el.widthPct}%`,
        `height:${el.heightPx}px`,
        `z-index:${el.zIndex}`,
        `transform:rotate(${el.rotation || 0}deg)`,
        `border-radius:${br}`,
        `opacity:${el.styles.opacity ?? 1}`,
        'box-sizing:border-box',
      ].join(';');

      if (el.type === 'shape') {
        const bg = el.styles.gradient || el.styles.backgroundColor || '#2563EB';
        return `<div style="${commonStyle};background:${escapeHtml(bg)};"></div>`;
      }
      if (el.type === 'image') {
        return `<img src="${escapeHtml(el.src || '/assets/aistudio/image_37eabc2e.png')}" alt="${escapeHtml(el.text || 'Layer image')}" style="${commonStyle};object-fit:${el.styles.objectFit || 'cover'};" />`;
      }
      if (el.type === 'button') {
        const href = sanitizeFreeformLinkUrl(el.linkUrl);
        return `<a href="${escapeHtml(href)}" style="${commonStyle};display:flex;align-items:center;justify-content:center;text-decoration:none;background:${escapeHtml(el.styles.backgroundColor || '#18181B')};color:${escapeHtml(el.styles.color || '#FFFFFF')};font-size:${el.styles.fontSize || 13}px;font-weight:${el.styles.fontWeight || '600'};">${escapeHtml(formatText(el.text || 'Button'))}</a>`;
      }
      if (el.type === 'sku-badge') {
        const badgeData = resolveFreeformSkuBadgeData(el, catalog);
        return `<div style="${commonStyle};display:flex;flex-direction:column;justify-content:center;padding:8px 12px;background:${escapeHtml(el.styles.backgroundColor || '#FFFFFF')};color:${escapeHtml(el.styles.color || '#09090B')};border:1px solid ${escapeHtml(el.styles.borderColor || '#E4E4E7')};box-shadow:0 8px 20px rgba(0,0,0,0.08);">
          <div style="font-size:11px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(formatText(badgeData.title))}</div>
          <div style="font-size:${el.styles.fontSize || 13}px;font-weight:700;font-family:monospace;">${escapeHtml(badgeData.value)}</div>
        </div>`;
      }
      if (el.type === 'icon') {
        return `<div style="${commonStyle};display:flex;align-items:center;justify-content:center;background:${escapeHtml(el.styles.backgroundColor || '#EFF6FF')};color:${escapeHtml(el.styles.color || '#2563EB')};font-weight:700;font-size:12px;">★ ${escapeHtml(el.iconName || 'Sparkles')}</div>`;
      }
      return `<div style="${commonStyle};color:${escapeHtml(el.styles.color || '#09090B')};font-size:${el.styles.fontSize || 24}px;font-weight:${el.styles.fontWeight || '700'};text-align:${el.styles.textAlign || 'left'};line-height:1.2;">${escapeHtml(formatText(el.text || ''))}</div>`;
    })
    .join('\n      ');

  const isAutoScale = section.scaleMode === 'auto-scale';
  const baseW = section.baseWidthPx || FREEFORM_BASE_WIDTH_PX;
  const bgStyle = section.backgroundImageUrl
    ? `background-color:${escapeHtml(section.backgroundColor)};background-image:url('${escapeHtml(section.backgroundImageUrl)}');background-size:cover;background-position:center;`
    : `background-color:${escapeHtml(section.backgroundColor)};`;

  return `<section id="${escapeHtml(section.id)}" class="freeform-section motion-item" data-freeform-id="${escapeHtml(section.id)}" data-scale-mode="${escapeHtml(section.scaleMode)}" data-base-width="${baseW}" data-base-height="${section.baseHeightPx}" style="position:relative;overflow:hidden;border-radius:12px;${bgStyle}min-height:${section.baseHeightPx}px;">
      <div class="freeform-stage" style="position:relative;width:${isAutoScale ? '100%' : '100%'};max-width:${baseW}px;height:${section.baseHeightPx}px;margin:0 auto;">
      ${itemsHtml}
      </div>
    </section>`;
}

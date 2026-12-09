import type { StorePlugin } from './types.ts';

export const SYSTEM_PROMO_TICKER_PLUGIN: StorePlugin = {
  id: 'sys-promo-ticker',
  name: 'Promo Ticker',
  version: '1.0.0',
  author: 'Store Engine Core',
  description: 'Global announcement marquee strip synced with store promotions.',
  category: 'Marketing',
  targetKind: 'promo-ticker',
  basePluginId: null,
  isSystem: true,
  isPublic: true,
  downloadsCount: 1420,
  propsSchema: [
    {
      key: 'text',
      label: 'Announcement Text',
      labelRu: 'Текст объявления',
      type: 'text',
      defaultValue: 'INSTANT DIGITAL DELIVERY · CRYPTO CHECKOUT VIA NOWPAYMENTS',
    },
    { key: 'bgColor', label: 'Background Color', labelRu: 'Цвет фона', type: 'color', defaultValue: '#18181B' },
    { key: 'textColor', label: 'Text Color', labelRu: 'Цвет текста', type: 'color', defaultValue: '#FAFAFA' },
    { key: 'speedSeconds', label: 'Speed (sec)', labelRu: 'Скорость (сек)', type: 'number', defaultValue: 22, min: 6, max: 60, step: 2 },
    { key: 'uppercase', label: 'Uppercase Tracking', labelRu: 'Верхний регистр', type: 'boolean', defaultValue: true },
    { key: 'badgeText', label: 'Promo Tag', labelRu: 'Промо-метка', type: 'text', defaultValue: 'INSTANT' },
  ],
  defaultStyles: { padding: '6px 16px', fontSize: '10px' },
  sourceCode: `export default function PromoTickerPlugin({ props }) {
  const tokens = useThemeTokens();
  return (
    <div
      style={{
        backgroundColor: props.bgColor || tokens.primaryAction,
        color: props.textColor || '#FAFAFA',
      }}
      className={\`px-4 py-1.5 text-[10px] font-semibold tracking-wider text-center flex items-center justify-center gap-2 \${
        props.uppercase !== false ? 'uppercase' : ''
      }\`}
    >
      {props.badgeText ? (
        <span className="px-1.5 py-0.5 rounded bg-white/15 text-[9px] font-mono">
          {props.badgeText}
        </span>
      ) : null}
      <span>{props.text}</span>
    </div>
  );
}`,
};

export const SYSTEM_TRUST_BADGES_PLUGIN: StorePlugin = {
  id: 'sys-trust-badges',
  name: 'Trust Badges',
  version: '1.1.0',
  author: 'Store Engine Core',
  description: '3-column instant digital delivery, crypto escrow, and verification trust bar.',
  category: 'Marketing',
  targetKind: 'trust-badges',
  basePluginId: null,
  isSystem: true,
  isPublic: true,
  downloadsCount: 1180,
  propsSchema: [
    {
      key: 'columns',
      label: 'Columns',
      labelRu: 'Колонки',
      type: 'select',
      defaultValue: '3',
      options: [
        { label: '3 Columns', value: '3' },
        { label: '2 Columns', value: '2' },
        { label: '1 Column', value: '1' },
      ],
    },
    { key: 'bgColor', label: 'Surface Color', labelRu: 'Цвет фона', type: 'color', defaultValue: '#FAFAFA' },
    { key: 'accentColor', label: 'Icon Accent', labelRu: 'Акцент иконок', type: 'color', defaultValue: '#18181B' },
    { key: 'showIcons', label: 'Show Shield Icons', labelRu: 'Показывать иконки', type: 'boolean', defaultValue: true },
    { key: 'badge1Title', label: 'Badge 1 Title', labelRu: 'Бейдж 1 · Заголовок', type: 'text', defaultValue: 'Instant Download' },
    { key: 'badge1Subtitle', label: 'Badge 1 Subtitle', labelRu: 'Бейдж 1 · Описание', type: 'text', defaultValue: 'Files & keys unlocked right after confirmation' },
    { key: 'badge2Title', label: 'Badge 2 Title', labelRu: 'Бейдж 2 · Заголовок', type: 'text', defaultValue: 'Crypto Escrow Protection' },
    { key: 'badge2Subtitle', label: 'Badge 2 Subtitle', labelRu: 'Бейдж 2 · Описание', type: 'text', defaultValue: 'Verified NOWPayments BTC, ETH, USDT checkout' },
    { key: 'badge3Title', label: 'Badge 3 Title', labelRu: 'Бейдж 3 · Заголовок', type: 'text', defaultValue: 'Verified Checksums' },
    { key: 'badge3Subtitle', label: 'Badge 3 Subtitle', labelRu: 'Бейдж 3 · Описание', type: 'text', defaultValue: 'SHA-256 integrity checks & changelog updates' },
  ],
  defaultStyles: { borderRadius: '8px' },
  sourceCode: `export default function TrustBadgesPlugin({ props }) {
  const items = [
    { title: props.badge1Title, subtitle: props.badge1Subtitle, icon: '⚡' },
    { title: props.badge2Title, subtitle: props.badge2Subtitle, icon: '🛡' },
    { title: props.badge3Title, subtitle: props.badge3Subtitle, icon: '✓' },
  ];
  const cols = Number(props.columns || 3);
  return (
    <div
      style={{
        backgroundColor: props.bgColor || '#FAFAFA',
        gridTemplateColumns: \`repeat(\${cols}, minmax(0, 1fr))\`,
      }}
      className="rounded-lg border border-zinc-200 px-4 py-3 grid gap-3"
    >
      {items.map((item, idx) => (
        <div key={idx} className="flex items-center gap-2.5">
          {props.showIcons !== false && (
            <div
              style={{ color: props.accentColor || '#18181B' }}
              className="w-7 h-7 rounded-md bg-white border border-zinc-200 flex items-center justify-center text-xs font-bold shrink-0"
            >
              {item.icon}
            </div>
          )}
          <div className="min-w-0">
            <div className="text-xs font-semibold text-zinc-900 truncate">{item.title}</div>
            <div className="text-[11px] text-zinc-500 truncate">{item.subtitle}</div>
          </div>
        </div>
      ))}
    </div>
  );
}`,
};

export const SYSTEM_PRODUCT_CARD_PLUGIN: StorePlugin = {
  id: 'sys-product-card',
  name: 'Standard Digital Card',
  version: '1.1.0',
  author: 'Store Engine Core',
  description: 'Modular SKU-bound digital product card ready to fork for badges, ratings, or version notes.',
  category: 'Catalog',
  targetKind: 'card',
  basePluginId: null,
  isSystem: true,
  isPublic: true,
  downloadsCount: 2340,
  propsSchema: [
    { key: 'skuId', label: 'Bound SKU', labelRu: 'Привязанный SKU', type: 'sku-binding', defaultValue: 'demo-sku-01' },
    { key: 'buttonLabel', label: 'CTA Label', labelRu: 'Текст кнопки', type: 'text', defaultValue: 'Buy Now' },
    { key: 'accentColor', label: 'Accent Color', labelRu: 'Акцентный цвет', type: 'color', defaultValue: '#18181B' },
    { key: 'showBadge', label: 'Show Promo Badge', labelRu: 'Показывать бейдж', type: 'boolean', defaultValue: true },
    { key: 'showRating', label: 'Show Star Rating', labelRu: 'Показывать рейтинг', type: 'boolean', defaultValue: false },
    { key: 'customNote', label: 'Micro Copy', labelRu: 'Подпись под ценой', type: 'text', defaultValue: 'Instant digital delivery' },
  ],
  defaultStyles: { borderRadius: '10px' },
  sourceCode: `export default function ProductCardPlugin({ props, sku: boundSku }) {
  const { getSkuById } = useCatalog();
  const { addToCart } = useCart();
  const tokens = useThemeTokens();
  const item = boundSku || getSkuById(props.skuId);

  if (!item) return null;

  return (
    <div
      style={{
        borderRadius: \`\${tokens.radiusScale || 10}px\`,
        borderColor: tokens.border || '#E4E4E7',
        backgroundColor: tokens.surface || '#FFFFFF',
      }}
      className="border p-3 flex flex-col gap-2 h-full"
    >
      <div className="relative h-32 rounded-md bg-zinc-100 flex items-center justify-center overflow-hidden p-2">
        <ProductArtwork sku={item} className="max-h-full w-auto object-contain" />
        {props.showBadge && item.badge ? (
          <span
            style={{ backgroundColor: props.accentColor || tokens.primaryAction }}
            className="absolute top-2 left-2 px-1.5 py-0.5 rounded text-[10px] font-semibold text-white"
          >
            {item.badge}
          </span>
        ) : null}
      </div>

      <div className="flex-1 min-w-0">
        <div className="text-[10px] uppercase tracking-wider text-zinc-400">{item.category}</div>
        <h3 className="text-xs font-semibold text-zinc-900 truncate mt-0.5">{item.title}</h3>

        {props.showRating ? (
          <div className="flex items-center gap-1 mt-1 text-[10px] text-amber-600 font-medium">
            <span>★★★★★</span>
            <span className="text-zinc-500 font-mono">4.9</span>
          </div>
        ) : null}

        <div className="flex items-baseline gap-1.5 mt-1">
          <span className="text-sm font-bold text-zinc-950 font-mono tabular-nums">
            \${item.price.toFixed(2)}
          </span>
          {item.compareAtPrice ? (
            <span className="text-xs text-zinc-400 line-through font-mono tabular-nums">
              \${item.compareAtPrice.toFixed(2)}
            </span>
          ) : null}
        </div>
        {props.customNote ? (
          <div className="text-[10px] text-zinc-500 mt-0.5 truncate">{props.customNote}</div>
        ) : null}
      </div>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          addToCart(item, 'License');
        }}
        style={{
          backgroundColor: props.accentColor || tokens.primaryAction,
          color: tokens.primaryActionText || '#FFFFFF',
        }}
        className="w-full py-1.5 rounded-md text-xs font-semibold transition-opacity hover:opacity-90"
      >
        {props.buttonLabel || 'Buy Now'}
      </button>
    </div>
  );
}`,
};

export const SYSTEM_TESTIMONIALS_GRID_PLUGIN: StorePlugin = {
  id: 'sys-testimonials-grid',
  name: 'Testimonials Grid',
  version: '1.1.0',
  author: 'Store Engine Core',
  description: 'Verified digital buyer review cards with star ratings and product notes.',
  category: 'Social Proof',
  targetKind: 'section',
  basePluginId: null,
  isSystem: true,
  isPublic: true,
  downloadsCount: 940,
  propsSchema: [
    { key: 'title', label: 'Section Title', labelRu: 'Заголовок', type: 'text', defaultValue: 'Verified Buyer Reviews' },
    { key: 'subtitle', label: 'Subtitle', labelRu: 'Подзаголовок', type: 'text', defaultValue: 'Rated 4.9/5 across verified ZenxusBay crypto orders' },
    { key: 'columns', label: 'Columns', labelRu: 'Колонки', type: 'select', defaultValue: '3', options: [{ label: '3 Columns', value: '3' }, { label: '2 Columns', value: '2' }] },
    { key: 'review1Author', label: 'Review 1 Author', labelRu: 'Автор 1', type: 'text', defaultValue: 'Alex D. · Full-Stack Dev' },
    { key: 'review1Quote', label: 'Review 1 Quote', labelRu: 'Отзыв 1', type: 'text', defaultValue: 'Clean codebase and instant download in Purchases Vault right after USDT confirmation.' },
    { key: 'review2Author', label: 'Review 2 Author', labelRu: 'Автор 2', type: 'text', defaultValue: 'Elena M. · Product Designer' },
    { key: 'review2Quote', label: 'Review 2 Quote', labelRu: 'Отзыв 2', type: 'text', defaultValue: 'Design tokens and components dropped straight into production without refactoring.' },
    { key: 'review3Author', label: 'Review 3 Author', labelRu: 'Автор 3', type: 'text', defaultValue: 'Marcus R. · Indie Maker' },
    { key: 'review3Quote', label: 'Review 3 Quote', labelRu: 'Отзыв 3', type: 'text', defaultValue: 'SHA-256 verified release archive plus rapid changelog updates.' },
  ],
  defaultStyles: {},
  sourceCode: `export default function TestimonialsGrid({ props }) {
  const tokens = useThemeTokens();
  const reviews = [
    { author: props.review1Author || 'Alex D.', quote: props.review1Quote || 'Instant vault delivery.', tag: 'Verified Buyer', initials: 'AD' },
    { author: props.review2Author || 'Elena M.', quote: props.review2Quote || 'Production ready assets.', tag: 'Verified Buyer', initials: 'EM' },
    { author: props.review3Author || 'Marcus R.', quote: props.review3Quote || 'Verified SHA-256 build.', tag: 'Verified Buyer', initials: 'MR' },
  ];
  const cols = Number(props.columns || 3);
  return (
    <div style={{ backgroundColor: tokens.surface || '#FFFFFF', borderColor: tokens.border || '#E4E4E7', borderRadius: (tokens.radiusScale ?? 10) + 'px', color: tokens.textPrimary || '#09090B' }} className="border p-5 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 style={{ color: tokens.textPrimary || '#09090B' }} className="text-sm font-bold tracking-tight">{props.title || 'Verified Buyer Reviews'}</h2>
        <span style={{ color: tokens.textMuted || '#71717A' }} className="text-[11px]">{props.subtitle || 'Rated 4.9/5'}</span>
      </div>
      <div style={{ gridTemplateColumns: 'repeat(' + cols + ', minmax(0, 1fr))' }} className="grid gap-3">
        {reviews.map((r, i) => (
          <div key={i} style={{ borderColor: tokens.border || '#E4E4E7', borderRadius: Math.max(4, (tokens.radiusScale ?? 10) - 2) + 'px' }} className="border p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-amber-500 text-xs">★★★★★</span>
              <span style={{ color: tokens.textMuted || '#71717A' }} className="text-[10px] font-mono">{r.tag}</span>
            </div>
            <p style={{ color: tokens.textPrimary || '#18181B' }} className="text-xs leading-relaxed">"{r.quote}"</p>
            <div className="flex items-center gap-2 mt-auto pt-1">
              <span style={{ backgroundColor: tokens.primaryAction || '#18181B', color: tokens.primaryActionText || '#FFFFFF' }} className="w-6 h-6 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0">{r.initials}</span>
              <span style={{ color: tokens.textMuted || '#52525B' }} className="text-[11px] font-medium truncate">{r.author}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}`,
};

export const SYSTEM_FAQ_ACCORDION_PLUGIN: StorePlugin = {
  id: 'sys-faq-accordion',
  name: 'FAQ Accordion',
  version: '1.1.0',
  author: 'Store Engine Core',
  description: 'Interactive expandable Q&A section for digital delivery, licenses, and crypto checkout.',
  category: 'Merchandising',
  targetKind: 'section',
  basePluginId: null,
  isSystem: true,
  isPublic: true,
  downloadsCount: 860,
  propsSchema: [
    { key: 'heading', label: 'FAQ Heading', labelRu: 'Заголовок FAQ', type: 'text', defaultValue: 'Frequently Asked Questions' },
    { key: 'q1', label: 'Question 1', labelRu: 'Вопрос 1', type: 'text', defaultValue: 'How are digital files & license keys delivered?' },
    { key: 'a1', label: 'Answer 1', labelRu: 'Ответ 1', type: 'text', defaultValue: 'Immediately after NOWPayments confirms the transaction, downloads and keys appear in your ZenxusBay Purchases Vault.' },
    { key: 'q2', label: 'Question 2', labelRu: 'Вопрос 2', type: 'text', defaultValue: 'Which payment methods are supported?' },
    { key: 'a2', label: 'Answer 2', labelRu: 'Ответ 2', type: 'text', defaultValue: 'BTC, ETH, USDT (TRC20/ERC20), USDC, LTC, and SOL with automated invoice settlement.' },
    { key: 'q3', label: 'Question 3', labelRu: 'Вопрос 3', type: 'text', defaultValue: 'What license terms apply to digital assets?' },
    { key: 'a3', label: 'Answer 3', labelRu: 'Ответ 3', type: 'text', defaultValue: 'Every purchase includes a verified commercial usage license and access to version updates inside your vault.' },
  ],
  defaultStyles: {},
  sourceCode: `export default function FaqAccordion({ props }) {
  const tokens = useThemeTokens();
  const [openIdx, setOpenIdx] = useState(0);
  const items = [
    { q: props.q1 || 'How are digital files delivered?', a: props.a1 || 'Instant delivery in Purchases Vault.' },
    { q: props.q2 || 'Which payment methods are supported?', a: props.a2 || 'Crypto checkout via NOWPayments.' },
    { q: props.q3 || 'What license terms apply?', a: props.a3 || 'Commercial license included.' },
  ];
  return (
    <div style={{ backgroundColor: tokens.surface || '#FFFFFF', borderColor: tokens.border || '#E4E4E7', borderRadius: (tokens.radiusScale ?? 10) + 'px', color: tokens.textPrimary || '#09090B' }} className="border p-5 space-y-3">
      <h2 style={{ color: tokens.textPrimary || '#09090B' }} className="text-sm font-bold tracking-tight">{props.heading || 'Frequently Asked Questions'}</h2>
      <div className="space-y-2">
        {items.map((item, idx) => {
          const isOpen = openIdx === idx;
          return (
            <div key={idx} style={{ borderColor: tokens.border || '#E4E4E7', borderRadius: Math.max(4, (tokens.radiusScale ?? 10) - 2) + 'px' }} className="border overflow-hidden">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setOpenIdx(isOpen ? -1 : idx);
                }}
                style={{ color: tokens.textPrimary || '#09090B' }}
                className="w-full px-3.5 py-2.5 flex items-center justify-between text-left text-xs font-semibold"
              >
                <span>{item.q}</span>
                <span className="font-mono text-sm ml-2">{isOpen ? '−' : '+'}</span>
              </button>
              {isOpen ? (
                <div style={{ color: tokens.textMuted || '#52525B', borderColor: tokens.border || '#E4E4E7' }} className="px-3.5 pb-3 pt-1 text-xs leading-relaxed border-t">
                  {item.a}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}`,
};

export const SYSTEM_FLASH_BANNER_PLUGIN: StorePlugin = {
  id: 'sys-flash-banner',
  name: 'Flash Sale Timer',
  version: '1.0.0',
  author: 'Store Engine Core',
  description: 'High-contrast promo banner with live countdown timer and CTA action.',
  category: 'Marketing',
  targetKind: 'section',
  basePluginId: null,
  isSystem: true,
  isPublic: true,
  downloadsCount: 1090,
  propsSchema: [
    { key: 'badgeText', label: 'Badge Label', labelRu: 'Бейдж акции', type: 'text', defaultValue: 'RELEASE OFFER' },
    { key: 'headline', label: 'Headline', labelRu: 'Заголовок', type: 'text', defaultValue: 'Launch Bundle · Limited Pricing Ends Soon' },
    { key: 'promoCode', label: 'Version / Tag', labelRu: 'Метка', type: 'text', defaultValue: 'v2.0 PRO' },
    { key: 'minutesRemaining', label: 'Timer Minutes', labelRu: 'Минут на таймере', type: 'number', defaultValue: 90, min: 5, max: 720, step: 5 },
    { key: 'ctaLabel', label: 'Button Text', labelRu: 'Текст кнопки', type: 'text', defaultValue: 'Get Offer' },
    { key: 'accentColor', label: 'Banner Accent', labelRu: 'Цвет акцента', type: 'color', defaultValue: '#DC2626' },
  ],
  defaultStyles: {},
  sourceCode: `export default function FlashBanner({ props }) {
  const tokens = useThemeTokens();
  const { catalog } = useCatalog();
  const initialSec = Math.max(60, Number(props.minutesRemaining || 90) * 60);
  const [secLeft, setSecLeft] = useState(initialSec);

  useEffect(() => {
    setSecLeft(Math.max(60, Number(props.minutesRemaining || 90) * 60));
  }, [props.minutesRemaining]);

  useEffect(() => {
    const t = setInterval(() => setSecLeft((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, []);

  const h = String(Math.floor(secLeft / 3600)).padStart(2, '0');
  const m = String(Math.floor((secLeft % 3600) / 60)).padStart(2, '0');
  const s = String(secLeft % 60).padStart(2, '0');
  const accent = props.accentColor || tokens.primaryAction || '#DC2626';

  return (
    <div style={{ borderRadius: (tokens.radiusScale ?? 10) + 'px', borderColor: accent }} className="border-2 bg-zinc-950 text-white px-5 py-4 flex flex-wrap items-center justify-between gap-4">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <span style={{ backgroundColor: accent }} className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider text-white">
            {props.badgeText || 'RELEASE OFFER'}
          </span>
          <span className="text-xs sm:text-sm font-bold">{props.headline || 'Launch Bundle'}</span>
        </div>
        <div className="text-[11px] text-zinc-400">
          Release: <span className="font-mono font-semibold text-white">{props.promoCode || 'v2.0'}</span>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1 font-mono text-sm font-bold tabular-nums">
          <span className="px-2 py-1 rounded bg-white/10">{h}</span>:
          <span className="px-2 py-1 rounded bg-white/10">{m}</span>:
          <span className="px-2 py-1 rounded bg-white/10 text-rose-400">{s}</span>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (catalog[0]) navigate('pdp', catalog[0].id);
          }}
          style={{ backgroundColor: accent }}
          className="px-3.5 py-2 rounded-md text-xs font-semibold text-white hover:opacity-90"
        >
          {props.ctaLabel || 'Get Offer'}
        </button>
      </div>
    </div>
  );
}`,
};

export const SYSTEM_LOOKBOOK_BANNER_PLUGIN: StorePlugin = {
  id: 'sys-lookbook-banner',
  name: 'Showcase Banner',
  version: '1.1.0',
  author: 'Store Engine Core',
  description: 'Editorial full-bleed digital release banner with preview backdrop and typography overlay.',
  category: 'Merchandising',
  targetKind: 'section',
  basePluginId: null,
  isSystem: true,
  isPublic: true,
  downloadsCount: 920,
  propsSchema: [
    { key: 'eyebrow', label: 'Eyebrow Tag', labelRu: 'Надзаголовок', type: 'text', defaultValue: 'FEATURED RELEASE' },
    { key: 'headline', label: 'Headline', labelRu: 'Заголовок', type: 'text', defaultValue: 'Production Architecture & Clean UI' },
    { key: 'caption', label: 'Caption', labelRu: 'Описание', type: 'text', defaultValue: 'Explore modular releases delivered directly to your Purchases Vault.' },
    { key: 'imageUrl', label: 'Image URL', labelRu: 'URL изображения', type: 'text', defaultValue: '/assets/aistudio/image_37eabc2e.png' },
    { key: 'ctaLabel', label: 'CTA Label', labelRu: 'Текст кнопки', type: 'text', defaultValue: 'Inspect Release' },
  ],
  defaultStyles: {},
  sourceCode: `export default function LookbookBanner({ props }) {
  const tokens = useThemeTokens();
  const { catalog } = useCatalog();
  const imgSrc = props.imageUrl || '/assets/aistudio/image_37eabc2e.png';
  return (
    <div style={{ borderRadius: (tokens.radiusScale ?? 10) + 'px', borderColor: tokens.border || '#E4E4E7' }} className="relative border overflow-hidden min-h-[210px] flex items-end">
      <img src={imgSrc} alt={props.headline || 'Showcase'} className="absolute inset-0 w-full h-full object-cover" />
      <div style={{ background: 'linear-gradient(90deg, rgba(9,9,11,0.84) 0%, rgba(9,9,11,0.38) 60%, rgba(9,9,11,0.14) 100%)' }} className="absolute inset-0" />
      <div className="relative z-10 p-6 max-w-md space-y-2 text-white">
        <div className="text-[10px] font-mono uppercase tracking-widest text-zinc-300">{props.eyebrow || 'RELEASE'}</div>
        <h2 className="text-lg sm:text-xl font-bold leading-tight">{props.headline || 'Digital Release'}</h2>
        <p className="text-xs text-zinc-200 leading-relaxed">{props.caption}</p>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (catalog[0]) navigate('pdp', catalog[0].id);
          }}
          style={{ backgroundColor: tokens.primaryAction || '#18181B', color: tokens.primaryActionText || '#FFFFFF' }}
          className="mt-1 px-4 py-2 rounded-md text-xs font-semibold hover:opacity-90"
        >
          {props.ctaLabel || 'Inspect Release'}
        </button>
      </div>
    </div>
  );
}`,
};

export const SYSTEM_PRICING_TABLE_PLUGIN: StorePlugin = {
  id: 'sys-pricing-table',
  name: 'Pricing Table',
  version: '1.0.0',
  author: 'Store Engine Core',
  description: '3-tier license comparison table with highlighted recommended plan.',
  category: 'Merchandising',
  targetKind: 'section',
  basePluginId: null,
  isSystem: true,
  isPublic: true,
  downloadsCount: 1120,
  propsSchema: [
    { key: 'heading', label: 'Section Title', labelRu: 'Заголовок тарифов', type: 'text', defaultValue: 'License Tiers' },
    { key: 'subtitle', label: 'Subtitle', labelRu: 'Подзаголовок', type: 'text', defaultValue: 'Choose the license tailored to your team size' },
    { key: 'plan1Name', label: 'Plan 1 Name', labelRu: 'Тариф 1', type: 'text', defaultValue: 'Personal' },
    { key: 'plan1Price', label: 'Plan 1 Price', labelRu: 'Цена 1', type: 'text', defaultValue: '$29' },
    { key: 'plan1Features', label: 'Plan 1 Features (comma)', labelRu: 'Опции 1 (через запятую)', type: 'text', defaultValue: '1 commercial project,Full source files,Lifetime updates' },
    { key: 'plan2Name', label: 'Plan 2 Name (Popular)', labelRu: 'Тариф 2 (Хит)', type: 'text', defaultValue: 'Studio Pro' },
    { key: 'plan2Price', label: 'Plan 2 Price', labelRu: 'Цена 2', type: 'text', defaultValue: '$79' },
    { key: 'plan2Features', label: 'Plan 2 Features (comma)', labelRu: 'Опции 2 (через запятую)', type: 'text', defaultValue: 'Unlimited projects,Team seat access,Priority support,SHA-256 verified' },
    { key: 'plan3Name', label: 'Plan 3 Name', labelRu: 'Тариф 3', type: 'text', defaultValue: 'Enterprise' },
    { key: 'plan3Price', label: 'Plan 3 Price', labelRu: 'Цена 3', type: 'text', defaultValue: '$199' },
    { key: 'plan3Features', label: 'Plan 3 Features (comma)', labelRu: 'Опции 3 (через запятую)', type: 'text', defaultValue: 'Custom SLA,Dedicated integration,Unlimited seats' },
    { key: 'ctaLabel', label: 'Button Label', labelRu: 'Текст кнопки', type: 'text', defaultValue: 'Select Tier' },
  ],
  defaultStyles: {},
  sourceCode: `export default function PricingTablePlugin({ props }) {
  const tokens = useThemeTokens();
  const [selectedPlan, setSelectedPlan] = useState(null);
  const plans = [
    { name: props.plan1Name || 'Personal', price: props.plan1Price || '$29', features: String(props.plan1Features || '1 project,Source files,Updates').split(','), featured: false },
    { name: props.plan2Name || 'Studio Pro', price: props.plan2Price || '$79', features: String(props.plan2Features || 'Unlimited projects,Team access,Priority support').split(','), featured: true },
    { name: props.plan3Name || 'Enterprise', price: props.plan3Price || '$199', features: String(props.plan3Features || 'Custom SLA,Unlimited seats').split(','), featured: false },
  ];
  return (
    <div style={{ backgroundColor: tokens.surface || '#FFFFFF', borderColor: tokens.border || '#E4E4E7', borderRadius: (tokens.radiusScale ?? 10) + 'px' }} className="border p-6 space-y-4">
      <div className="text-center space-y-1">
        <h2 style={{ color: tokens.textPrimary || '#09090B' }} className="text-base font-bold">{props.heading || 'License Tiers'}</h2>
        <p style={{ color: tokens.textMuted || '#71717A' }} className="text-xs">{props.subtitle || 'Choose your license'}</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {plans.map((p, idx) => (
          <div
            key={idx}
            style={{
              borderColor: p.featured ? (tokens.primaryAction || '#2563EB') : (tokens.border || '#E4E4E7'),
              borderRadius: Math.max(6, (tokens.radiusScale ?? 10) - 2) + 'px',
            }}
            className={\`border p-4 flex flex-col gap-3 \${p.featured ? 'ring-1 ring-blue-500/30 bg-zinc-50/70' : 'bg-white'}\`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-zinc-900">{p.name}</span>
              {p.featured ? (
                <span style={{ backgroundColor: tokens.primaryAction || '#2563EB', color: tokens.primaryActionText || '#FFFFFF' }} className="px-2 py-0.5 rounded-full text-[9px] font-semibold uppercase">Popular</span>
              ) : null}
            </div>
            <div className="text-xl font-bold font-mono text-zinc-950">{p.price}</div>
            <ul className="space-y-1.5 flex-1">
              {p.features.map((f, fi) => (
                <li key={fi} className="text-[11px] text-zinc-600 flex items-center gap-1.5">
                  <span className="text-emerald-600 font-bold">✓</span>
                  <span>{f.trim()}</span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedPlan(p.name);
              }}
              style={{
                backgroundColor: p.featured ? (tokens.primaryAction || '#18181B') : '#F4F4F5',
                color: p.featured ? (tokens.primaryActionText || '#FFFFFF') : '#18181B',
              }}
              className="w-full py-2 rounded-md text-xs font-semibold hover:opacity-90"
            >
              {selectedPlan === p.name ? 'Selected ✓' : (props.ctaLabel || 'Select Tier')}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}`,
};

export const SYSTEM_STEPS_TIMELINE_PLUGIN: StorePlugin = {
  id: 'sys-steps-timeline',
  name: 'Steps & Roadmap',
  version: '1.0.0',
  author: 'Store Engine Core',
  description: 'Numbered workflow stages for digital delivery and activation.',
  category: 'Merchandising',
  targetKind: 'section',
  basePluginId: null,
  isSystem: true,
  isPublic: true,
  downloadsCount: 980,
  propsSchema: [
    { key: 'heading', label: 'Section Heading', labelRu: 'Заголовок этапов', type: 'text', defaultValue: 'How Delivery Works' },
    { key: 'step1Title', label: 'Step 1 Title', labelRu: 'Этап 1 · Заголовок', type: 'text', defaultValue: 'Select Product' },
    { key: 'step1Desc', label: 'Step 1 Description', labelRu: 'Этап 1 · Описание', type: 'text', defaultValue: 'Pick the digital tool, UI kit, or license key.' },
    { key: 'step2Title', label: 'Step 2 Title', labelRu: 'Этап 2 · Заголовок', type: 'text', defaultValue: 'Crypto Checkout' },
    { key: 'step2Desc', label: 'Step 2 Description', labelRu: 'Этап 2 · Описание', type: 'text', defaultValue: 'Pay fast via NOWPayments with zero hidden fees.' },
    { key: 'step3Title', label: 'Step 3 Title', labelRu: 'Этап 3 · Заголовок', type: 'text', defaultValue: 'Vault Unlock' },
    { key: 'step3Desc', label: 'Step 3 Description', labelRu: 'Этап 3 · Описание', type: 'text', defaultValue: 'Files and serial keys unlock inside your Purchases Vault.' },
    { key: 'step4Title', label: 'Step 4 Title', labelRu: 'Этап 4 · Заголовок', type: 'text', defaultValue: 'Future Updates' },
    { key: 'step4Desc', label: 'Step 4 Description', labelRu: 'Этап 4 · Описание', type: 'text', defaultValue: 'Receive automatic version updates and changelogs.' },
  ],
  defaultStyles: {},
  sourceCode: `export default function StepsTimelinePlugin({ props }) {
  const tokens = useThemeTokens();
  const steps = [
    { num: '01', title: props.step1Title || 'Select Product', desc: props.step1Desc || 'Choose digital product.' },
    { num: '02', title: props.step2Title || 'Crypto Checkout', desc: props.step2Desc || 'Pay via NOWPayments.' },
    { num: '03', title: props.step3Title || 'Vault Unlock', desc: props.step3Desc || 'Download immediately.' },
    { num: '04', title: props.step4Title || 'Updates', desc: props.step4Desc || 'Access new releases.' },
  ];
  return (
    <div style={{ backgroundColor: tokens.surface || '#FFFFFF', borderColor: tokens.border || '#E4E4E7', borderRadius: (tokens.radiusScale ?? 10) + 'px' }} className="border p-6 space-y-4">
      <h2 style={{ color: tokens.textPrimary || '#09090B' }} className="text-base font-bold">{props.heading || 'How Delivery Works'}</h2>
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        {steps.map((st, idx) => (
          <div key={idx} style={{ borderColor: tokens.border || '#E4E4E7', borderRadius: Math.max(4, (tokens.radiusScale ?? 10) - 2) + 'px' }} className="border p-3.5 bg-zinc-50/70 space-y-1.5">
            <span style={{ backgroundColor: tokens.primaryAction || '#18181B', color: tokens.primaryActionText || '#FFFFFF' }} className="inline-block px-2 py-0.5 rounded text-[10px] font-mono font-bold">{st.num}</span>
            <h3 className="text-xs font-bold text-zinc-900">{st.title}</h3>
            <p className="text-[11px] text-zinc-600 leading-relaxed">{st.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}`,
};

export const SYSTEM_LEAD_FORM_PLUGIN: StorePlugin = {
  id: 'sys-lead-form',
  name: 'Custom License Request',
  version: '1.1.0',
  author: 'Store Engine Core',
  description: 'Lead & enterprise license inquiry form without external /api/orders calls.',
  category: 'Marketing',
  targetKind: 'section',
  basePluginId: null,
  isSystem: true,
  isPublic: true,
  downloadsCount: 1240,
  propsSchema: [
    { key: 'heading', label: 'Form Heading', labelRu: 'Заголовок формы', type: 'text', defaultValue: 'Request Enterprise License' },
    { key: 'subtitle', label: 'Subtitle', labelRu: 'Подзаголовок', type: 'text', defaultValue: 'Need team seats or custom integration? Leave your contact details.' },
    { key: 'phonePrefix', label: 'Handle / Contact Label', labelRu: 'Контакт', type: 'text', defaultValue: '@telegram_or_phone' },
    { key: 'submitLabel', label: 'Submit Button', labelRu: 'Текст кнопки', type: 'text', defaultValue: 'Send Request' },
    { key: 'successMessage', label: 'Success Message', labelRu: 'Сообщение успеха', type: 'text', defaultValue: 'Request recorded! The creator will follow up shortly.' },
  ],
  defaultStyles: {},
  sourceCode: `export default function LeadFormPlugin({ props }) {
  const tokens = useThemeTokens();
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!name.trim() || !contact.trim()) return;
    if (typeof submitLead === 'function') {
      submitLead({
        customerName: name.trim(),
        phone: contact.trim(),
        email: email.trim() || 'buyer@zenxusbay.local',
      });
    }
    setSubmitted(true);
  };

  return (
    <div style={{ backgroundColor: tokens.surface || '#FFFFFF', borderColor: tokens.border || '#E4E4E7', borderRadius: (tokens.radiusScale ?? 10) + 'px' }} className="border p-6">
      <div className="max-w-lg mx-auto space-y-3">
        <div className="text-center space-y-1">
          <h2 style={{ color: tokens.textPrimary || '#09090B' }} className="text-base font-bold">{props.heading || 'Request Enterprise License'}</h2>
          <p style={{ color: tokens.textMuted || '#71717A' }} className="text-xs">{props.subtitle}</p>
        </div>
        {submitted ? (
          <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium text-center">
            {props.successMessage || 'Request recorded!'}
          </div>
        ) : (
          <form onSubmit={handleSubmit} onClick={(e) => e.stopPropagation()} className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your Name"
                className="w-full px-3 py-2 text-xs rounded-md border border-zinc-300 bg-white text-zinc-900"
              />
              <input
                type="text"
                required
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder={props.phonePrefix || '@telegram'}
                className="w-full px-3 py-2 text-xs rounded-md border border-zinc-300 bg-white text-zinc-900 font-mono"
              />
            </div>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email (optional)"
              className="w-full px-3 py-2 text-xs rounded-md border border-zinc-300 bg-white text-zinc-900"
            />
            <button
              type="submit"
              style={{ backgroundColor: tokens.primaryAction || '#18181B', color: tokens.primaryActionText || '#FFFFFF' }}
              className="w-full py-2.5 rounded-md text-xs font-semibold hover:opacity-90"
            >
              {props.submitLabel || 'Send Request'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}`,
};

export const SYSTEM_INTERACTIVE_MAP_PLUGIN: StorePlugin = {
  id: 'sys-interactive-map',
  name: 'Support & Channels',
  version: '1.1.0',
  author: 'Store Engine Core',
  description: 'Creator support links, documentation portal, and Telegram/Discord community channels.',
  category: 'Merchandising',
  targetKind: 'section',
  basePluginId: null,
  isSystem: true,
  isPublic: true,
  downloadsCount: 890,
  propsSchema: [
    { key: 'heading', label: 'Section Heading', labelRu: 'Заголовок поддержки', type: 'text', defaultValue: 'Creator Support & Docs' },
    { key: 'address', label: 'Docs / Portal', labelRu: 'Портал', type: 'text', defaultValue: '24/7 Digital License Verification' },
    { key: 'hours', label: 'Response SLA', labelRu: 'Время ответа', type: 'text', defaultValue: 'Avg response < 2 hours' },
    { key: 'phone', label: 'Support Email', labelRu: 'Email поддержки', type: 'text', defaultValue: 'support@zenxusbay.com' },
    { key: 'telegramHandle', label: 'Telegram (@handle)', labelRu: 'Telegram', type: 'text', defaultValue: 'zenxusbay' },
    { key: 'whatsappPhone', label: 'Discord / Community', labelRu: 'Discord', type: 'text', defaultValue: 'https://zenxusbay.com' },
  ],
  defaultStyles: {},
  sourceCode: `export default function InteractiveMapPlugin({ props }) {
  const tokens = useThemeTokens();
  const tg = String(props.telegramHandle || 'zenxusbay').replace(/^@/, '');
  return (
    <div style={{ backgroundColor: tokens.surface || '#FFFFFF', borderColor: tokens.border || '#E4E4E7', borderRadius: (tokens.radiusScale ?? 10) + 'px' }} className="border p-5 grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
      <div className="flex flex-col justify-between space-y-3">
        <div className="space-y-1.5">
          <h2 style={{ color: tokens.textPrimary || '#09090B' }} className="text-base font-bold">{props.heading || 'Creator Support'}</h2>
          <div className="text-xs text-zinc-700 font-medium">{props.address || '24/7 Digital License Verification'}</div>
          <div className="text-[11px] text-zinc-500">{props.hours || 'Avg response < 2 hours'}</div>
          <div className="text-xs font-mono text-zinc-900 pt-1">{props.phone || 'support@zenxusbay.com'}</div>
        </div>
        <div className="flex flex-wrap gap-2 pt-2">
          <a
            href={'https://t.me/' + tg}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="px-3 py-1.5 rounded-md bg-sky-600 text-white text-xs font-semibold hover:opacity-90"
          >
            Telegram Support
          </a>
        </div>
      </div>
      <div className="relative min-h-[140px] rounded-lg border border-zinc-200 bg-zinc-100 overflow-hidden flex items-center justify-center">
        <div className="relative z-10 px-4 py-2.5 rounded-lg bg-white border border-zinc-300 shadow-sm text-center">
          <div className="text-xs font-bold text-zinc-900">{props.address || 'Digital Vault Support'}</div>
          <div className="text-[10px] text-zinc-500 mt-0.5">{props.hours || 'Verified Creator Desk'}</div>
        </div>
      </div>
    </div>
  );
}`,
};

export const SYSTEM_TEXT_MEDIA_SPLIT_PLUGIN: StorePlugin = {
  id: 'sys-text-media-split',
  name: 'Text + Media Split',
  version: '1.1.0',
  author: 'Store Engine Core',
  description: '2-column editorial overview pairing release notes with preview media.',
  category: 'Merchandising',
  targetKind: 'section',
  basePluginId: null,
  isSystem: true,
  isPublic: true,
  downloadsCount: 910,
  propsSchema: [
    { key: 'eyebrow', label: 'Eyebrow', labelRu: 'Надзаголовок', type: 'text', defaultValue: 'ABOUT THIS RELEASE' },
    { key: 'heading', label: 'Heading', labelRu: 'Заголовок', type: 'text', defaultValue: 'Built for Production Workflows' },
    { key: 'body', label: 'Body Copy', labelRu: 'Основной текст', type: 'text', defaultValue: 'Clean TypeScript architecture, documented setup steps, and cryptographic release integrity included.' },
    { key: 'imageUrl', label: 'Image URL', labelRu: 'URL изображения', type: 'text', defaultValue: '/assets/aistudio/image_ff840c9a.png' },
    { key: 'mediaPosition', label: 'Media Position', labelRu: 'Позиция фото', type: 'select', defaultValue: 'right', options: [{ label: 'Image Right', value: 'right' }, { label: 'Image Left', value: 'left' }] },
  ],
  defaultStyles: {},
  sourceCode: `export default function TextMediaSplitPlugin({ props }) {
  const tokens = useThemeTokens();
  const isLeft = props.mediaPosition === 'left';
  return (
    <div style={{ backgroundColor: tokens.surface || '#FFFFFF', borderColor: tokens.border || '#E4E4E7', borderRadius: (tokens.radiusScale ?? 10) + 'px' }} className="border p-6 grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
      <div className={\`space-y-2 \${isLeft ? 'md:order-2' : ''}\`}>
        <div style={{ color: tokens.primaryAction || '#2563EB' }} className="text-[10px] font-mono font-bold uppercase tracking-widest">{props.eyebrow || 'RELEASE'}</div>
        <h2 style={{ color: tokens.textPrimary || '#09090B' }} className="text-lg font-bold leading-snug">{props.heading || 'Built for Production'}</h2>
        <p style={{ color: tokens.textMuted || '#52525B' }} className="text-xs leading-relaxed">{props.body}</p>
      </div>
      <div className={\`overflow-hidden rounded-lg border border-zinc-200 h-52 \${isLeft ? 'md:order-1' : ''}\`}>
        <img src={props.imageUrl || '/assets/aistudio/image_ff840c9a.png'} alt={props.heading || 'Media'} className="w-full h-full object-cover" />
      </div>
    </div>
  );
}`,
};

export const SYSTEM_PLUGINS: StorePlugin[] = [
  SYSTEM_PROMO_TICKER_PLUGIN,
  SYSTEM_TRUST_BADGES_PLUGIN,
  SYSTEM_PRODUCT_CARD_PLUGIN,
  SYSTEM_TESTIMONIALS_GRID_PLUGIN,
  SYSTEM_FAQ_ACCORDION_PLUGIN,
  SYSTEM_FLASH_BANNER_PLUGIN,
  SYSTEM_LOOKBOOK_BANNER_PLUGIN,
  SYSTEM_PRICING_TABLE_PLUGIN,
  SYSTEM_STEPS_TIMELINE_PLUGIN,
  SYSTEM_LEAD_FORM_PLUGIN,
  SYSTEM_INTERACTIVE_MAP_PLUGIN,
  SYSTEM_TEXT_MEDIA_SPLIT_PLUGIN,
];

export const COMMUNITY_SEED_PLUGINS: StorePlugin[] = [
  {
    id: 'mkt-flash-countdown',
    name: 'Release Drop Countdown',
    version: '1.2.0',
    latestVersion: '1.2.0',
    author: 'ZenxusBay',
    authorUid: 'seed-zenxusbay',
    description: 'High-urgency live countdown banner with featured digital SKU jump.',
    category: 'Marketing',
    targetKind: 'section',
    basePluginId: null,
    isSystem: false,
    isPublic: true,
    downloadsCount: 486,
    propsSchema: [
      { key: 'headline', label: 'Drop Headline', labelRu: 'Заголовок релиза', type: 'text', defaultValue: 'LAUNCH PRICING ENDS IN' },
      { key: 'promoCode', label: 'Version Tag', labelRu: 'Версия', type: 'text', defaultValue: 'v2.0 RELEASE' },
      { key: 'minutesRemaining', label: 'Countdown Minutes', labelRu: 'Минут на таймере', type: 'number', defaultValue: 45, min: 5, max: 360, step: 5 },
      { key: 'accentColor', label: 'Accent Color', labelRu: 'Акцентный цвет', type: 'color', defaultValue: '#DC2626' },
      { key: 'featuredSkuId', label: 'Spotlight SKU', labelRu: 'Товар релиза', type: 'sku-binding', defaultValue: 'demo-sku-01' },
      { key: 'showCta', label: 'Show Shop Button', labelRu: 'Кнопка перехода', type: 'boolean', defaultValue: true },
    ],
    defaultStyles: { borderRadius: '10px' },
    sourceCode: SYSTEM_FLASH_BANNER_PLUGIN.sourceCode,
  },
];

export function createBlankPluginTemplate(
  authorName = 'Creator',
  authorUid?: string,
): StorePlugin {
  const id = `user-plugin-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`;
  return {
    id,
    name: 'Custom Digital Block',
    version: '1.0.0',
    author: authorName,
    authorUid,
    description: 'Custom JSX storefront component powered by Store Engine SDK.',
    category: 'Custom',
    targetKind: 'section',
    basePluginId: null,
    isSystem: false,
    isPublic: false,
    downloadsCount: 0,
    propsSchema: [
      { key: 'title', label: 'Banner Title', labelRu: 'Заголовок блока', type: 'text', defaultValue: 'New Digital Release' },
      { key: 'subtitle', label: 'Subtitle', labelRu: 'Подзаголовок', type: 'text', defaultValue: 'Built with Store Engine Plugin IDE' },
      { key: 'accentColor', label: 'Accent Color', labelRu: 'Акцентный цвет', type: 'color', defaultValue: '#2563EB' },
      { key: 'skuId', label: 'Featured SKU', labelRu: 'Товар', type: 'sku-binding', defaultValue: 'demo-sku-01' },
      { key: 'showCta', label: 'Show Action Button', labelRu: 'Показывать кнопку', type: 'boolean', defaultValue: true },
    ],
    defaultStyles: {},
    sourceCode: `export default function CustomStoreBlock({ props }) {
  const { getSkuById } = useCatalog();
  const { addToCart } = useCart();
  const sku = getSkuById(props.skuId);

  return (
    <div
      style={{ borderColor: props.accentColor || '#2563EB' }}
      className="rounded-xl border bg-white p-5 flex flex-wrap items-center justify-between gap-4"
    >
      <div>
        <div
          style={{ color: props.accentColor || '#2563EB' }}
          className="text-[10px] font-mono font-semibold uppercase tracking-wider"
        >
          Custom Plugin
        </div>
        <h3 className="text-base font-bold text-zinc-950 mt-0.5">{props.title}</h3>
        <p className="text-xs text-zinc-500 mt-0.5">{props.subtitle}</p>
      </div>

      {props.showCta !== false && sku ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            addToCart(sku, 'License');
          }}
          style={{ backgroundColor: props.accentColor || '#2563EB' }}
          className="px-4 py-2 rounded-md text-xs font-semibold text-white hover:opacity-90"
        >
          Buy {sku.title} ($\{sku.price.toFixed(0)})
        </button>
      ) : null}
    </div>
  );
}`,
  };
}

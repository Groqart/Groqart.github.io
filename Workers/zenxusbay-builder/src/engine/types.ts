export type Breakpoint = 'desktop' | 'tablet' | 'mobile';
export type EditorComplexity = 'lite' | 'pro';
export type CanvasMode = 'design' | 'heatmap' | 'preview';
export type InteractionState = 'normal' | 'hover' | 'active';
export type CssUnit = 'px' | '%' | 'rem';
export type SmartCardPreset = 'minimal' | 'marketplace' | 'quick-order' | 'editorial';
export type TextAlign = 'left' | 'center' | 'right';
export type ImageFit = 'cover' | 'contain';
export type AssetTab = 'blocks' | 'catalog' | 'media' | 'styles' | 'icons';
export type Locale = 'en' | 'ru';
export type PageTemplateId = 'home' | 'pdp' | 'checkout' | (string & {});
export type SplitViewMode = 'responsive' | 'ab';
export type TokenHighlightType = 'color' | 'radius' | null;
export type WebhookTarget = 'telegram' | 'moysklad' | 'retailcrm' | 'stripe';
export type WorkspaceLayoutPreset = 'default' | 'plugin-dev' | 'clean-canvas';
export type BottomDockTab = 'ide' | 'ai-architect' | 'output-log' | 'data-table' | 'event-logic';
export type MotionPreset = 'none' | 'subtle' | 'editorial';
export type ThemePresetId =
  | 'swiss-minimal'
  | 'dark-tech'
  | 'soft-luxury'
  | 'high-contrast-brutalism';
export type NichePresetId =
  | 'streetwear'
  | 'minimalist-home'
  | 'tech-gadgets'
  | 'beauty-skincare';

export type DigitalTemplateId =
  | 'dev-saas'
  | 'ui-assets'
  | 'ai-pack'
  | 'license-keys'
  | 'creator-flagship';

export type DigitalTemplateMode = DigitalTemplateId | 'blank';

export type AiProviderId = 'gemini' | 'openai' | 'anthropic' | 'openrouter';

export interface AiProviderConfig {
  provider: AiProviderId;
  model: string;
  apiKey: string;
  baseUrl?: string;
}

export type RsiTriggerContext =
  | 'jsx_compile'
  | 'sandbox_security'
  | 'cro_low_atc'
  | 'runtime_null_sku';

export type RsiGenerationMode = 'fast' | 'rrsi-tournament';

export interface RsiMemoryRule {
  id: string;
  kind: 'pattern' | 'anti-pattern';
  content: string;
  sourcePluginName?: string;
  createdAt: string;
  hits: number;
  triggerContext?: RsiTriggerContext | string;
  utilityScore: number;
  tokenCost: number;
}

export interface RsiMemory {
  rules: RsiMemoryRule[];
  successCount: number;
  healedCount: number;
  lastUpdatedAt?: string;
}

export type AutomationTrigger =
  | 'onCartTotalChanged'
  | 'onProductStockLow'
  | 'onPromoApplied'
  | 'onPageLoad';

export type AutomationOperator = 'gt' | 'lt' | 'eq' | 'contains';

export type AutomationActionType =
  | 'showPromoTicker'
  | 'switchCardPreset'
  | 'applyFreeShipping'
  | 'highlightSection';

export interface StoreAutomationRule {
  id: string;
  name: string;
  enabled: boolean;
  trigger: AutomationTrigger;
  operator: AutomationOperator;
  thresholdValue: string;
  action: AutomationActionType;
  actionPayload: string;
}

export type PluginPropType =
  | 'text'
  | 'number'
  | 'color'
  | 'boolean'
  | 'select'
  | 'sku-binding';

export interface PluginPropSelectOption {
  label: string;
  value: string;
}

export interface PluginPropSchema {
  key: string;
  label: string;
  labelRu?: string;
  type: PluginPropType;
  defaultValue: string | number | boolean;
  options?: PluginPropSelectOption[];
  min?: number;
  max?: number;
  step?: number;
  group?: string;
}

export interface StorePlugin {
  id: string;
  name: string;
  version: string;
  author: string;
  authorUid?: string;
  description?: string;
  category?: 'Catalog' | 'Marketing' | 'Merchandising' | 'Social Proof' | 'Custom';
  targetKind?: 'section' | 'card' | 'promo-ticker' | 'trust-badges';
  basePluginId?: string | null;
  propsSchema: PluginPropSchema[];
  sourceCode: string;
  defaultStyles?: Record<string, string | number>;
  isSystem?: boolean;
  isPublic?: boolean;
  downloadsCount?: number;
  latestVersion?: string;
  updatedAt?: string;
  reviewStatus?: 'ok' | 'needs_manual_review';
  manualReviewReason?: string;
}

export type NodeKind =
  | 'promo-ticker'
  | 'header'
  | 'hero'
  | 'trust-badges'
  | 'featured-collection'
  | 'catalog'
  | 'filters'
  | 'grid'
  | 'card'
  | 'cart-drawer'
  | 'footer'
  | 'pdp-template'
  | 'checkout-template'
  | 'freeform-section'
  | 'custom-plugin';

export type FreeformElementType = 'text' | 'image' | 'shape' | 'button' | 'sku-badge' | 'icon';
export type FreeformScaleMode = 'fixed-grid' | 'auto-scale';

export interface FreeformElementStyles {
  color?: string;
  backgroundColor?: string;
  gradient?: string;
  fontSize?: number;
  fontWeight?: '400' | '500' | '600' | '700' | '800';
  textAlign?: TextAlign;
  borderColor?: string;
  borderWidth?: number;
  opacity?: number;
  shadow?: 'none' | 'sm' | 'md' | 'lg';
  objectFit?: ImageFit;
  strokeWidth?: number;
}

export interface FreeformElement {
  id: string;
  type: FreeformElementType;
  zIndex: number;
  xPct: number;
  yPx: number;
  widthPct: number;
  heightPx: number;
  rotation: number;
  borderRadius: [number, number, number, number];
  text?: string;
  src?: string;
  linkUrl?: string;
  skuId?: string;
  iconName?: string;
  bindingField?: CardBindingField;
  styles: FreeformElementStyles;
}

export interface FreeformSectionConfig {
  id: string;
  title: string;
  scaleMode: FreeformScaleMode;
  baseWidthPx: number;
  baseHeightPx: number;
  backgroundColor: string;
  backgroundImageUrl?: string;
  elements: FreeformElement[];
}

export interface StorePage {
  id: string;
  slug: string;
  title: string;
  seoMeta: {
    title: string;
    description: string;
  };
  pageOrder: string[];
  isSystemTemplate?: boolean;
}

export type NodeScope = 'global' | 'page';

export type ArtworkId =
  | 'digital-saas'
  | 'digital-ui'
  | 'digital-ai'
  | 'digital-key'
  | 'digital-code'
  | 'digital-api'
  | 'sneaker-air-grey'
  | 'sneaker-dunk-blue'
  | 'hoodie-sage'
  | 'hoodie-obsidian'
  | 'hoodie-slate'
  | 'hoodie-heather'
  | 'sneaker-carbon'
  | 'hoodie-sand';

export interface ProductVariant {
  id: string;
  name: string;
  colorHex: string;
  artworkId: ArtworkId;
  priceDelta?: number;
}

export interface ProductSku {
  id: string;
  sku: string;
  title: string;
  category: string;
  price: number;
  compareAtPrice?: number;
  badge?: string;
  sizes: string[];
  artworkId: ArtworkId;
  customImageUrl?: string;
  variants?: ProductVariant[];
  stock: number;
  isPlaceholder?: boolean;
  deliveryType?: string;
  version?: string;
  defaultTierId?: string;
  licenseTiers?: Array<{ id: string; name: string; priceUSD: number; description?: string }>;
  analytics: {
    views: number;
    addToCartRate: number;
    revenue: number;
  };
}

export interface CustomMediaAsset {
  id: string;
  name: string;
  url: string;
}

export interface UnitValue {
  value: number;
  unit: CssUnit;
}

export interface CardStateStyle {
  buttonBg: string;
  buttonText: string;
  cardBg: string;
  imageScale: number;
  cardLiftY: number;
  shadowLevel: 'none' | 'sm' | 'md' | 'lg';
  borderColor: string;
}

export type CardBindingField =
  | 'product.title'
  | 'product.sku'
  | 'product.price'
  | 'product.compareAtPrice'
  | 'product.badge'
  | 'product.category'
  | 'product.stock'
  | 'product.discountPercent'
  | 'product.sizesCount';

export interface CardBindings {
  titleField: 'product.title' | 'product.sku';
  priceField: 'product.price';
  compareField: 'product.compareAtPrice';
  badgeField: 'product.badge' | 'product.discountPercent' | 'product.stock' | 'product.category';
}

export interface CardConditionalRules {
  hideBadgeWhenNoDiscount: boolean;
  disableWhenOutOfStock: boolean;
  showLowStockIndicator: boolean;
  showSizesCount: boolean;
}

export interface StoreNode {
  id: string;
  name: string;
  kind: NodeKind;
  scope: NodeScope;
  visible: boolean;
  locked: boolean;
  parentId: string | null;
  childrenIds: string[];
  pluginId?: string;
  pluginProps?: Record<string, any>;
}

export interface ThemeTokens {
  primaryAction: string;
  primaryActionText: string;
  surface: string;
  border: string;
  radiusScale: number;
  fontHeading: 'Outfit' | 'Plus Jakarta Sans';
  fontBody: 'Plus Jakarta Sans' | 'JetBrains Mono';
  canvasBg?: string;
  textPrimary?: string;
  textMuted?: string;
  cardStyle?: 'clean' | 'dark-tech' | 'soft-luxury' | 'brutalism';
  motionPreset?: MotionPreset;
  themePresetId?: ThemePresetId;
}

export interface PromoTickerConfig {
  text: string;
  bgColor: string;
  textColor: string;
  speedSeconds: number;
}

export interface HeaderConfig {
  brandName: string;
  sticky: boolean;
  showSearch: boolean;
  showWishlist: boolean;
  navLinks: string[];
}

export interface HeroBreakpointOverride {
  paddingY?: number;
  headlineSize?: number;
}

export interface HeroConfig {
  headline: string;
  subtitle: string;
  ctaLabel: string;
  ctaBg: string;
  accentCardBg: string;
  heroImageUrl?: string;
  alignment: TextAlign;
  paddingY: number;
  headlineSize: number;
  breakpoints: Partial<Record<Breakpoint, HeroBreakpointOverride>>;
}

export interface TrustBadgeItem {
  id: string;
  title: string;
  subtitle: string;
}

export interface TrustBadgesConfig {
  items: TrustBadgeItem[];
}

export interface FeaturedCollectionConfig {
  title: string;
  subtitle: string;
  pinnedSkuIds: string[];
}

export interface FiltersConfig {
  showSearchInput: boolean;
  showSortSelect: boolean;
  styleVariant: 'underline' | 'segmented';
}

export interface GridBreakpointOverride {
  columns?: number | 'auto-fit';
  paddingX?: number;
  paddingY?: number;
  rowGap?: number;
  colGap?: number;
}

export interface GridDynamicRules {
  categoryFilter: 'all' | string;
  sortBy: 'manual' | 'conversion' | 'revenue' | 'price-asc' | 'price-desc' | 'stock-asc';
  hideOutOfStock: boolean;
  limit: number;
  pinnedCardIds: string[];
}

export interface GridConditionalRules {
  autoQuickOrderLowStock: boolean;
  autoBestSellerBadge: boolean;
}

export interface GridConfig {
  columns: number | 'auto-fit';
  rowGap: number;
  colGap: number;
  gapLinked: boolean;
  paddingX: number;
  paddingY: number;
  sourceMode: 'manual' | 'dynamic';
  dynamicRules: GridDynamicRules;
  conditionalRules: GridConditionalRules;
  breakpoints: Partial<Record<Breakpoint, GridBreakpointOverride>>;
}

export interface CardConfig {
  id: string;
  skuId: string;
  preset: SmartCardPreset;
  useGlobalTokens: boolean;
  imageFit: ImageFit;
  textAlign: TextAlign;
  showOriginalPrice: boolean;
  showSaleBadge: boolean;
  priceTypography: 'bold' | 'medium' | 'mono';
  buttonLabel: string;
  buttonRadius: UnitValue;
  cardRadius: UnitValue;
  cardPadding: number;
  bindings: CardBindings;
  conditionalRules: CardConditionalRules;
  states: {
    normal: CardStateStyle;
    hover: CardStateStyle;
    active: CardStateStyle;
  };
  titleOverride?: string;
  categoryOverride?: string;
  priceOverride?: number;
  pluginId?: string;
  pluginProps?: Record<string, any>;
}

export interface CopiedCardStyle {
  preset: SmartCardPreset;
  useGlobalTokens: boolean;
  imageFit: ImageFit;
  textAlign: TextAlign;
  showOriginalPrice: boolean;
  showSaleBadge: boolean;
  priceTypography: 'bold' | 'medium' | 'mono';
  buttonLabel: string;
  buttonRadius: UnitValue;
  cardRadius: UnitValue;
  cardPadding: number;
  conditionalRules: CardConditionalRules;
  states: {
    normal: CardStateStyle;
    hover: CardStateStyle;
    active: CardStateStyle;
  };
}

export interface CartDrawerConfig {
  title: string;
  freeShippingThreshold: number;
  accentColor: string;
  checkoutLabel: string;
  showCrossSell: boolean;
  enablePromoCode: boolean;
}

export interface FooterConfig {
  copyright: string;
  showNewsletter: boolean;
  columns: number;
  colHeadings?: string[];
}

export interface PdpConfig {
  showSizeGuide: boolean;
  showStockStatus: boolean;
  showVariants: boolean;
  showCrossSell: boolean;
  ctaLabel: string;
  layoutVariant: 'split' | 'gallery-left';
}

export type PaymentGatewayId = 'nowpayments' | 'cryptomus' | 'walletconnect';
export type DeliveryMethodId = 'instant-digital' | 'license-vault';

export interface CheckoutPageConfig {
  title: string;
  showPromoField: boolean;
  showExpressPay: boolean;
  requirePhone: boolean;
  ctaLabel: string;
  paymentGateway?: PaymentGatewayId;
  paymentShopId?: string;
  paymentTestMode?: boolean;
  deliveryMethod?: DeliveryMethodId;
  deliveryFixedCost?: number;
  freeDeliveryThreshold?: number;
  selectedPickupPoint?: string;
}

export interface CustomDomainConfig {
  domain: string;
  verified: boolean;
  verifiedAt?: string;
  recordType?: 'CNAME' | 'A';
  lastCheckedStatus?: string;
}

export interface WebhookConfig {
  enabled: boolean;
  target: WebhookTarget;
  endpointUrl: string;
  chatOrStoreId: string;
  includeSchemaOrg: boolean;
}

export interface StoreDocument {
  storeName: string;
  ogTitle?: string;
  ogDescription?: string;
  themeTokens: ThemeTokens;
  nodes: Record<string, StoreNode>;
  globalOrder: string[];
  pageOrder: string[];
  pages?: Record<string, StorePage>;
  freeformSections?: Record<string, FreeformSectionConfig>;
  customDomain?: CustomDomainConfig;
  promoTicker: PromoTickerConfig;
  header: HeaderConfig;
  hero: HeroConfig;
  trustBadges: TrustBadgesConfig;
  featuredCollection: FeaturedCollectionConfig;
  filters: FiltersConfig;
  grid: GridConfig;
  cards: Record<string, CardConfig>;
  cartDrawer: CartDrawerConfig;
  footer: FooterConfig;
  pdp: PdpConfig;
  checkout: CheckoutPageConfig;
  webhooks: WebhookConfig;
  automationRules: StoreAutomationRule[];
}

export interface CartItem {
  skuId: string;
  variantId?: string;
  size: string;
  quantity: number;
}

export interface ColorSwatch {
  id: string;
  name: string;
  hex: string;
  role: string;
}

export interface CampaignSnapshot {
  id: string;
  name: string;
  updatedAt: string;
  doc: StoreDocument;
}

export interface AiAuditRecommendation {
  cardId: string;
  skuTitle: string;
  recommendedPreset: SmartCardPreset;
  enableBadge: boolean;
  moveToTop: boolean;
  replacementSkuId?: string;
  replacementSkuTitle?: string;
  reason: string;
}

export interface AiMerchandisingAuditResult {
  summary: string;
  heroSuggestion: {
    headline: string;
    subtitle: string;
    ctaLabel: string;
  };
  cardRecommendations: AiAuditRecommendation[];
}

export interface HistoryState {
  past: StoreDocument[];
  present: StoreDocument;
  future: StoreDocument[];
}

export interface WorkspaceState {
  version: number;
  doc: StoreDocument;
  catalog: ProductSku[];
  customMedia: CustomMediaAsset[];
  snapshots: CampaignSnapshot[];
  activeSnapshotId: string;
  activePage: PageTemplateId;
  locale: Locale;
  userPlugins?: StorePlugin[];
  installedPlugins?: StorePlugin[];
  workspaceLayout?: WorkspaceLayoutPreset;
  leftSidebarCollapsed?: boolean;
  rightSidebarCollapsed?: boolean;
  bottomDockOpen?: boolean;
  bottomDockTab?: BottomDockTab;
  bottomDockHeight?: number;
  rsiMemory?: RsiMemory;
  projectId?: string;
  complexity?: EditorComplexity;
  onboardingCompleted?: boolean;
}

export interface BuilderStoreSummary {
  id: string;
  ownerId: string;
  name: string;
  slug: string;
  customDomain: string | null;
  preferredCurrency?: string;
}

export interface BuilderBootstrapResponse {
  store: BuilderStoreSummary;
  catalog: ProductSku[];
  doc: StoreDocument;
  templateId: DigitalTemplateMode;
  publishedAt: string | null;
  updatedAt?: string | null;
}

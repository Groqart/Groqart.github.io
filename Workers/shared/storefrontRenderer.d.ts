import type {
  ArtworkId,
  DigitalTemplateId,
  DigitalTemplateMode,
  ProductSku,
  StoreDocument,
  StorePlugin,
  ThemePresetId,
} from '../zenxusbay-builder/src/engine/types.ts';

export declare const DIGITAL_TEMPLATES: Array<{
  id: DigitalTemplateId;
  name: string;
  nameRu: string;
  description: string;
  descriptionRu: string;
  themePresetId: ThemePresetId;
  cardPreset: 'minimal' | 'marketplace' | 'quick-order' | 'editorial';
  heroHeadline: string;
  heroSubtitle: string;
  ctaLabel: string;
  promoText: string;
  navLinks: string[];
  showPromoTicker: boolean;
  showTrustBadges: boolean;
  showFeaturedCollection: boolean;
  accentHex: string;
  legacyTemplate: string;
}>;

export declare const DIGITAL_PLACEHOLDER_CATALOG: ProductSku[];

export declare function escapeHtml(raw: string): string;
export declare function applyTypograf(input: string): string;
export declare function getArtworkSvgString(artworkId: ArtworkId): string;
export declare function normalizeProductLicenseTiers(
  rawTiers: unknown,
): Array<{ id: string; name: string; priceUSD: number; description?: string }>;
export declare function mapDigitalProductRowToSku(
  row: Record<string, unknown>,
  index?: number,
): ProductSku;
export declare function getDigitalTemplateDefinition(id: DigitalTemplateId): (typeof DIGITAL_TEMPLATES)[number];
export declare function createCanonicalInitialStoreDocument(catalogInput?: ProductSku[]): StoreDocument;
export declare function buildCanonicalStoreDoc(
  mode: DigitalTemplateMode,
  seller: { name?: string; slug?: string; customDomain?: string | null },
  catalogInput?: ProductSku[],
): StoreDocument;
export declare function buildProductCheckoutHref(sku: ProductSku): string;
export declare function sanitizeStorefrontHtml(html: string): string;
export declare function generateStandaloneHtmlBundle(
  doc: StoreDocument,
  catalog: ProductSku[],
  pluginRegistry?: Record<string, StorePlugin>,
  pageId?: string,
): string;

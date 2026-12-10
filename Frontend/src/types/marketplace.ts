export type UserRole = 'buyer' | 'vendor' | 'admin';

export interface AuthUser {
  id: string;
  email: string | null;
  walletAddress?: string | null;
  telegramId?: string | null;
  oauthProviders?: string[];
  hasPassword?: boolean;
  totpEnabled?: boolean;
  role: UserRole;
  displayName: string;
  createdAt: string;
}

export type SellerPlan = 'free' | 'pro';

export type CreditLedgerType =
  | 'topup_invoice'
  | 'transfer_from_earnings'
  | 'ai_usage'
  | 'storage_overage'
  | 'expiry';

export interface CreditLedgerEntry {
  id: string;
  sellerId: string;
  type: CreditLedgerType;
  amountCents: number;
  meta: Record<string, unknown> | null;
  createdAt: string;
}

export interface BillingInvoiceRecord {
  id: string;
  sellerId: string;
  kind: 'pro_monthly' | 'pro_yearly' | 'credits_topup';
  amountCents: number;
  status: 'pending' | 'paid';
  invoiceUrl: string;
  createdAt: string;
  paidAt?: string | null;
}

export interface SellerProfile {
  id: string;
  displayName: string;
  walletAddress: string;
  balanceUSD: number;
  isTrusted?: boolean;
  plan: SellerPlan;
  planExpiresAt: string | null;
  graceUntil: string | null;
  planActive?: boolean;
  inGracePeriod?: boolean;
  creditsCents: number;
  creditsUSD?: number;
  nextCreditExpiryAt?: string | null;
  extraStorageGb: number;
  storageUsedBytes?: number;
  storageQuotaBytes?: number;
  createdAt: string;
}

export type WithdrawalStatus =
  | 'creating'
  | 'pending_verification'
  | 'processing'
  | 'completed'
  | 'failed';

export interface WithdrawalRecord {
  id: string;
  amountUSD: number;
  walletAddress: string;
  batchId: string | null;
  status: WithdrawalStatus;
  createdAt: string;
}

export interface VendorRecentOrder {
  id: string;
  productId: string;
  productTitle: string;
  totalUSD: number;
  sellerShareUSD: number;
  paymentMode?: 'platform_escrow' | 'merchant_direct';
  platformFeePct?: number;
  status: string;
  payCurrency?: string | null;
  buyerEmailMasked: string;
  createdAt: string;
  paidAt?: string | null;
}

export interface VendorStats {
  sellerId: string;
  displayName: string;
  walletAddress: string;
  isTrusted?: boolean;
  plan: SellerPlan;
  planExpiresAt: string | null;
  graceUntil: string | null;
  creditsCents: number;
  creditsUSD: number;
  nextCreditExpiryAt?: string | null;
  extraStorageGb: number;
  storageUsedBytes: number;
  storageQuotaBytes: number;
  creditLedger: CreditLedgerEntry[];
  pendingBillingInvoices?: BillingInvoiceRecord[];
  totalProducts: number;
  totalSalesCount: number;
  totalRevenueUSD: number;
  netEarningsUSD: number;
  availableBalanceUSD: number;
  recentOrders: VendorRecentOrder[];
  recentWithdrawals: WithdrawalRecord[];
}

export type ProductCategory =
  | 'All'
  | 'Scripts & Code'
  | 'SaaS Starters'
  | 'Bots & Automation'
  | '3D & Game Assets'
  | 'UI Kits & Design'
  | 'APIs & Microservices';

export type DeliveryType = 'file' | 'license_key' | 'both';

export type LicenseType = 'Commercial' | 'Personal' | 'Extended Multi-Client';

export type ProductStatus = 'draft' | 'pending_review' | 'published' | 'rejected' | 'archived';

export interface ProductChangelog {
  version: string;
  date: string;
  changes: string[];
}

export interface ProductLicenseTier {
  id: string;
  name: string;
  priceUSD: number;
  description?: string;
}

export interface Product {
  id: string;
  title: string;
  slug: string;
  tagline: string;
  description: string;
  priceUSD: number;
  category: ProductCategory;
  deliveryType: DeliveryType;
  licenseType: LicenseType;
  version: string;
  status?: ProductStatus;
  rejectionReason?: string;
  b2FileKey?: string;
  fileSizeBytes?: number;
  storeId?: string;
  storeSlug?: string;
  demoUrl?: string;
  repoUrl?: string;
  previewMediaUrl?: string;
  licenseTiers?: ProductLicenseTier[];
  virusScanStatus?: 'clean' | 'pending' | 'flagged';
  fileInfo: {
    fileName: string;
    fileSize: string;
    format: string;
  };
  licenseKeysAvailable?: number;
  vendorId: string;
  vendorName: string;
  vendorAvatar: string;
  isTrustedVendor?: boolean;
  rating: number;
  reviewsCount: number;
  salesCount: number;
  bannerGradient: string;
  previewImages?: string[];
  tags: string[];
  features: string[];
  changelog: ProductChangelog[];
  codeSnippetPreview?: {
    language: string;
    filename: string;
    code: string;
  };
  downloadContentSample: string;
  createdAt: string;
}

export type StoreTemplateId = 'minimal_grid' | 'featured_hero' | 'developer_portfolio';

export type DigitalTemplateId =
  | 'dev-saas'
  | 'ui-assets'
  | 'ai-pack'
  | 'license-keys'
  | 'creator-flagship';

export type DigitalTemplateMode = DigitalTemplateId | 'blank';

export type StoreSectionId = 'hero' | 'featured' | 'catalog' | 'about' | 'socials';

export type PaymentGatewayId = 'nowpayments' | 'cryptomus' | 'walletconnect';

export interface StoreSectionConfig {
  id: StoreSectionId;
  label: string;
  enabled: boolean;
}

export interface StoreThemeConfig {
  template: StoreTemplateId;
  templateId?: DigitalTemplateMode;
  logoUrl: string;
  faviconUrl: string;
  accentColor: string;
  defaultTheme: 'light' | 'dark';
  heroTitle: string;
  heroSubtitle: string;
  heroCtaLabel: string;
  heroMediaType: 'gradient' | 'image' | 'video';
  heroMediaUrl: string;
  featuredProductIds: string[];
  aboutMarkdown: string;
  socials: {
    github: string;
    telegram: string;
    twitter: string;
    discord: string;
    contactEmail: string;
  };
  sections: StoreSectionConfig[];
}

export interface StorePaymentConfig {
  gateway: PaymentGatewayId;
  walletAddress: string;
  apiKeyMasked: string;
  hasApiKey: boolean;
  preferredCurrency: 'USDT' | 'BTC' | 'ETH' | 'SOL' | 'TON';
}

export interface StoreRecord {
  id: string;
  ownerId: string;
  name: string;
  slug: string;
  customDomain: string | null;
  dnsVerified: boolean;
  sslStatus: 'none' | 'pending' | 'active';
  isPublicInFeed: boolean;
  themeConfig: StoreThemeConfig;
  paymentConfig: StorePaymentConfig;
  createdAt: string;
  updatedAt: string;
}

export interface PublicStoreSummary {
  id: string;
  name: string;
  slug: string;
  accentColor: string;
  heroTitle: string;
  heroSubtitle: string;
  productCount: number;
  isTrustedVendor: boolean;
}

export interface ReviewRecord {
  id: string;
  productId: string;
  reviewerName: string;
  rating: number;
  comment: string;
  verifiedPurchase: boolean;
  createdAt: string;
}

export interface ReportRecord {
  id: string;
  productId: string;
  productTitle: string;
  orderId?: string;
  reporterEmailMasked: string;
  reason: string;
  details: string;
  status: 'open' | 'resolved' | 'dismissed';
  resolutionNotes?: string;
  createdAt: string;
}

export interface AdminMonitoringSummary {
  http5xx24h: number;
  emailFailures24h: number;
  totalOrders24h: number;
  problemOrders24h: number;
  expiredOrPartialPct24h: number;
  stuckWithdrawals: number;
}

export interface MonitoringEventRecord {
  id: string;
  kind: string;
  severity: string;
  route: string | null;
  message: string;
  meta: Record<string, unknown> | null;
  createdAt: string;
}

export interface AdminAuditLogRecord {
  id: string;
  adminId: string;
  action: string;
  targetType: string;
  targetId: string;
  details: Record<string, unknown> | null;
  createdAt: string;
}

export interface AdminOverviewData {
  stats: {
    totalUsers: number;
    totalSellers: number;
    totalProducts: number;
    pendingReviewCount: number;
    finishedOrders: number;
    platformRevenueUSD: number;
    openReportsCount: number;
  };
  moderationQueue: Product[];
  sellers: Array<{
    id: string;
    email: string;
    displayName: string;
    walletAddress: string;
    balanceUSD: number;
    isTrusted: boolean;
    productCount: number;
    createdAt: string;
  }>;
  orders: Array<{
    id: string;
    productId: string;
    productTitle: string;
    buyerEmailMasked: string;
    totalUSD: number;
    status: string;
    payCurrency?: string | null;
    paymentMode?: 'platform_escrow' | 'merchant_direct';
    createdAt: string;
  }>;
  pendingWithdrawals: Array<{
    id: string;
    sellerId: string;
    sellerName: string;
    amountUSD: number;
    walletAddress: string;
    batchId: string | null;
    status: string;
    createdAt: string;
  }>;
  reports: ReportRecord[];
  monitoring?: AdminMonitoringSummary;
  recentMonitoringEvents?: MonitoringEventRecord[];
  auditLogs?: AdminAuditLogRecord[];
}

export type CryptoCurrency = 'USDT' | 'BTC' | 'ETH' | 'LTC' | 'SOL';

export type OrderStatus =
  | 'pending'
  | 'confirming'
  | 'sending'
  | 'partially_paid'
  | 'paid'
  | 'expired'
  | 'failed';

export interface ProductVersionRecord {
  id: string;
  productId?: string;
  version: string;
  fileName: string;
  fileSize: string;
  fileSizeBytes?: number;
  changelogNote?: string;
  downloadUrl?: string;
  createdAt: string;
}

export interface LicenseKeyPoolItem {
  id: string;
  licenseKey: string;
  status: 'available' | 'assigned' | 'revoked';
  assignedOrderId: string | null;
  maxActivations: number;
  createdAt: string;
  assignedAt: string | null;
}

export interface IssuedLicenseKeyItem {
  id: string;
  licenseKey: string;
  orderId: string;
  buyerEmailMasked: string;
  status: 'active' | 'revoked';
  activationsCount: number;
  maxActivations: number;
  createdAt: string;
}

export interface PromoCodeRecord {
  id: string;
  sellerId: string;
  code: string;
  discountPct: number;
  productId: string | null;
  productTitle?: string | null;
  maxUses: number | null;
  usesCount: number;
  expiresAt: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface OrderDisputeInfo {
  status: 'open' | 'resolved' | 'dismissed';
  reason: string;
  resolutionNotes?: string;
}

export interface Order {
  id: string;
  buyerEmail: string;
  buyerName: string;
  productId: string;
  productTitle: string;
  productCategory: string;
  productVersion: string;
  deliveryType: DeliveryType;
  priceUSD: number;
  tierName?: string;
  promoCode?: string;
  discountUSD?: number;
  status: OrderStatus;
  accessToken?: string;
  hasReviewed?: boolean;
  reviewRating?: number;
  dispute?: OrderDisputeInfo;
  versions?: ProductVersionRecord[];
  paymentMeta?: {
    trackId: string;
    cryptoCurrency: string;
    paymentMode?: 'platform_escrow' | 'merchant_direct';
    platformFeePct?: number;
  };
  secureDelivery?: {
    downloadUrl?: string;
    downloadToken?: string;
    downloadExpiresAt?: number;
    downloadCount: number;
    maxDownloads: number;
    licenseKey?: string;
    fileName: string;
  };
  createdAt: string;
  paidAt?: string;
}

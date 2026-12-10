import crypto from 'node:crypto';
import { INITIAL_PRODUCTS } from '../data/initialProducts';
import type {
  AdminAuditLogRecord,
  AdminMonitoringSummary,
  AdminOverviewData,
  AuthUser,
  BillingInvoiceRecord,
  CreditLedgerEntry,
  CreditLedgerType,
  DeliveryType,
  DigitalTemplateMode,
  IssuedLicenseKeyItem,
  LicenseKeyPoolItem,
  MonitoringEventRecord,
  Order,
  PaymentGatewayId,
  Product,
  ProductCategory,
  ProductLicenseTier,
  ProductStatus,
  ProductVersionRecord,
  PromoCodeRecord,
  PublicStoreSummary,
  ReportRecord,
  ReviewRecord,
  SellerPlan,
  SellerProfile,
  StoreRecord,
  StoreTemplateId,
  StoreThemeConfig,
  UserRole,
  VendorRecentOrder,
  WithdrawalRecord,
} from '../types/marketplace';
import {
  createDefaultThemeConfig,
  isValidCryptoWallet,
  isValidCustomDomain,
  isValidStoreSlug,
  mapDigitalTemplateToLegacy,
  MARKETPLACE_DOMAIN,
  normalizeLoginIdentifier,
  sanitizeDomainInput,
} from '../utils/storefrontLogic';
import {
  buildTotpUri,
  buildWeb3SignMessage,
  generateTotpSecret,
  hashPassword,
  verifyPassword,
  verifyTelegramLogin,
  verifyTotpCode,
  verifyWeb3PersonalSign,
} from './authCrypto';
import {
  applyStorefrontTemplate,
  buildInitialStoreDoc,
  DIGITAL_TEMPLATES,
  mapDigitalProductToSku,
  sanitizeStorefrontHtml,
  syncGridCardsWithCatalog,
  type DigitalProductRow,
} from '../../../Workers/zenxusbay-builder/src/engine/digitalAdapter.ts';
import { DIGITAL_PLACEHOLDER_CATALOG } from '../../../Workers/zenxusbay-builder/src/engine/initialData.ts';
import { generateStandaloneHtmlBundle } from '../../../Workers/zenxusbay-builder/src/engine/storeEngine.ts';
import type {
  ProductSku,
  StoreDocument,
} from '../../../Workers/zenxusbay-builder/src/engine/types.ts';

export interface MagicTokenRecord {
  tokenHash: string;
  email: string;
  expiresAt: number;
  createdAtMs: number;
  usedAt: string | null;
}

export type TransactionStatus =
  | 'waiting'
  | 'confirming'
  | 'confirmed'
  | 'sending'
  | 'partially_paid'
  | 'finished'
  | 'expired'
  | 'failed';

export interface TransactionRecord {
  id: string;
  orderId: string;
  accessToken: string;
  productId: string;
  sellerId: string;
  storeId?: string;
  buyerEmail: string;
  totalCents: number;
  sellerShareCents: number;
  platformShareCents: number;
  paymentMode?: 'platform_escrow' | 'merchant_direct';
  platformFeePct?: number;
  payCurrency?: string;
  tierName?: string;
  promoCode?: string;
  discountCents?: number;
  txHash?: string;
  status: TransactionStatus;
  licenseKey?: string;
  downloadToken?: string;
  createdAt: string;
  paidAt?: string;
}

export interface ProductVersionInternal extends ProductVersionRecord {
  productId: string;
  b2FileKey: string;
  fileSizeBytes: number;
}

export interface PromoCodeInternal {
  id: string;
  sellerId: string;
  code: string;
  discountPct: number;
  productId: string | null;
  maxUses: number | null;
  usesCount: number;
  expiresAt: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface LicenseKeyRecord {
  id: string;
  licenseKey: string;
  productId: string;
  orderId: string;
  buyerEmail: string;
  status: 'active' | 'revoked';
  activationsCount: number;
  maxActivations: number;
  createdAt: string;
}

export interface LicenseKeyPoolInternal {
  id: string;
  productId: string;
  licenseKey: string;
  status: 'available' | 'assigned' | 'revoked';
  assignedOrderId: string | null;
  maxActivations: number;
  createdAt: string;
  assignedAt: string | null;
}

export interface ReviewInternal {
  id: string;
  productId: string;
  orderId: string;
  buyerEmail: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface ReportInternal {
  id: string;
  productId: string;
  orderId?: string;
  reporterEmail: string;
  reason: string;
  details: string;
  status: 'open' | 'resolved' | 'dismissed';
  resolutionNotes?: string;
  createdAt: string;
}

export interface SellerInternal {
  id: string;
  displayName: string;
  walletAddress: string;
  balanceCents: number;
  isTrusted: boolean;
  plan: SellerPlan;
  planExpiresAt: string | null;
  graceUntil: string | null;
  creditsCents: number;
  extraStorageGb: number;
  createdAt: string;
}

export interface CreditBatchInternal {
  id: string;
  sellerId: string;
  amountCents: number;
  remainingCents: number;
  source: 'topup_invoice' | 'transfer_from_earnings';
  expiresAt: string;
  createdAt: string;
}

export interface BillingInvoiceInternal {
  id: string;
  sellerId: string;
  kind: 'pro_monthly' | 'pro_yearly' | 'credits_topup';
  amountCents: number;
  status: 'pending' | 'paid';
  accessToken: string;
  createdAt: string;
  paidAt: string | null;
}

export interface UserInternal {
  id: string;
  email: string | null;
  passwordHash?: string | null;
  walletAddress?: string | null;
  telegramId?: string | null;
  oauthProviders: string[];
  totpSecret?: string | null;
  totpEnabled: boolean;
  pendingTotpSecret?: string | null;
  role: UserRole;
  displayName: string;
  createdAt: string;
}

export interface AuthNonceRecord {
  nonce: string;
  walletAddress: string;
  message: string;
  expiresAt: number;
}

export interface WithdrawalInternal extends WithdrawalRecord {
  sellerId: string;
}

export interface StoreInternal {
  id: string;
  ownerId: string;
  name: string;
  slug: string;
  customDomain: string | null;
  dnsVerified: boolean;
  sslStatus: 'none' | 'pending' | 'active';
  isPublicInFeed: boolean;
  themeConfig: StoreThemeConfig;
  gateway: PaymentGatewayId;
  walletAddress: string;
  apiKeyRaw: string;
  preferredCurrency: 'USDT' | 'BTC' | 'ETH' | 'SOL' | 'TON';
  createdAt: string;
  updatedAt: string;
}

export interface StorefrontBuildInternal {
  storeSlug: string;
  ownerId: string;
  templateId: DigitalTemplateMode;
  docJson: string;
  publishedHtml: string | null;
  publishedAt: string | null;
  updatedAt: string;
}

export interface StoreState {
  users: Map<string, UserInternal>;
  sellers: Map<string, SellerInternal>;
  stores: Map<string, StoreInternal>;
  storeBuilds: Map<string, StorefrontBuildInternal>;
  aiRateLimits: Map<string, number[]>;
  products: Product[];
  productVersions: ProductVersionInternal[];
  promoCodes: PromoCodeInternal[];
  transactions: Map<string, TransactionRecord>;
  licenseKeys: Map<string, LicenseKeyRecord>;
  licenseKeyPool: LicenseKeyPoolInternal[];
  reviews: ReviewInternal[];
  reports: ReportInternal[];
  withdrawals: WithdrawalInternal[];
  magicTokens: Map<string, MagicTokenRecord>;
  authNonces: Map<string, AuthNonceRecord>;
  uploadedFiles: Map<string, { fileName: string; content: Buffer }>;
  creditBatches: CreditBatchInternal[];
  creditLedger: CreditLedgerEntry[];
  billingInvoices: Map<string, BillingInvoiceInternal>;
  adminAuditLogs: AdminAuditLogRecord[];
  monitoringEvents: MonitoringEventRecord[];
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_PAY_CURRENCIES = new Set(['usdttrc20', 'usdtbsc', 'usdcbase', 'btc', 'eth', 'ltc', 'sol']);
export const MAX_UPLOAD_BYTES = 500 * 1024 * 1024;

export const PRO_MONTHLY_CENTS = 1900;
export const PRO_YEARLY_CENTS = 18000;
export const PRO_GRACE_MS = 48 * 3600_000;
export const CREDIT_EXPIRY_MS = 365 * 24 * 3600_000;
export const CREDITS_TOPUP_PACKAGES_CENTS = new Set([500, 1000, 2500]);

export const GB_BYTES = 1024 * 1024 * 1024;
export const FREE_STORAGE_QUOTA_BYTES = 1 * GB_BYTES;
export const PRO_STORAGE_QUOTA_BYTES = 30 * GB_BYTES;
export const EXTRA_STORAGE_PACK_BYTES = 1 * GB_BYTES;
export const EXTRA_STORAGE_PACK_CENTS = 100;

export function parseHumanFileSizeToBytes(sizeStr?: string): number {
  const m = String(sizeStr || '')
    .trim()
    .match(/^([\d.]+)\s*(B|KB|MB|GB)$/i);
  if (!m) return 0;
  const num = Number(m[1]);
  if (!Number.isFinite(num) || num <= 0) return 0;
  const unit = m[2].toUpperCase();
  if (unit === 'B') return Math.round(num);
  if (unit === 'KB') return Math.round(num * 1024);
  if (unit === 'MB') return Math.round(num * 1024 * 1024);
  if (unit === 'GB') return Math.round(num * GB_BYTES);
  return 0;
}

export function centsToUsd(cents: number): number {
  return Number((Number(cents || 0) / 100).toFixed(2));
}

export function usdToCents(usd: number): number {
  return Math.round(Number(usd || 0) * 100);
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return 'Unknown';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function maskEmail(email: string): string {
  const str = String(email || '').trim();
  const [local, domain] = str.split('@');
  if (!local || !domain) return '***';
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

export function validateSellerB2Key(sellerId: string, key: string): boolean {
  const k = String(key || '').trim();
  const prefix = `products/${sellerId}/`;
  if (!k.startsWith(prefix)) return false;
  if (k.includes('..') || k.includes('//') || k.includes('\\') || k.length <= prefix.length) {
    return false;
  }
  return true;
}

export function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export function signJwt(
  payload: Record<string, unknown>,
  secret: string,
  expiresInSec = 7 * 24 * 3600
): string {
  const now = Math.floor(Date.now() / 1000);
  const headerB64 = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payloadB64 = Buffer.from(
    JSON.stringify({ ...payload, iat: now, exp: now + expiresInSec })
  ).toString('base64url');
  const signingInput = `${headerB64}.${payloadB64}`;
  const sig = crypto.createHmac('sha256', secret).update(signingInput).digest('base64url');
  return `${signingInput}.${sig}`;
}

export function verifyJwt(token: string, secret: string): Record<string, unknown> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const expectedSig = crypto
      .createHmac('sha256', secret)
      .update(`${headerB64}.${payloadB64}`)
      .digest();
    const providedSig = Buffer.from(sigB64, 'base64url');
    if (expectedSig.length !== providedSig.length) return null;
    if (!crypto.timingSafeEqual(expectedSig, providedSig)) return null;

    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as Record<
      string,
      unknown
    >;
    if (typeof payload.exp === 'number' && payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function createMarketplaceStore(): StoreState {
  const users = new Map<string, UserInternal>();
  const sellers = new Map<string, SellerInternal>();
  const stores = new Map<string, StoreInternal>();

  // Seed default platform admin for sandbox moderation workflows
  users.set('admin_nexusbyte', {
    id: 'admin_nexusbyte',
    email: 'admin@nexusbyte.io',
    oauthProviders: [],
    totpEnabled: false,
    role: 'admin',
    displayName: 'ZenxusBay Admin',
    createdAt: new Date().toISOString(),
  });

  for (const p of INITIAL_PRODUCTS) {
    if (!sellers.has(p.vendorId)) {
      const now = new Date().toISOString();
      users.set(p.vendorId, {
        id: p.vendorId,
        email: `${p.vendorId}@nexusbyte.io`,
        oauthProviders: [],
        totpEnabled: false,
        role: 'vendor',
        displayName: p.vendorName,
        createdAt: now,
      });
      sellers.set(p.vendorId, {
        id: p.vendorId,
        displayName: p.vendorName,
        walletAddress: '0x1111111111111111111111111111111111111111',
        balanceCents: 0,
        isTrusted: true,
        plan: 'pro',
        planExpiresAt: null,
        graceUntil: null,
        creditsCents: 0,
        extraStorageGb: 0,
        createdAt: now,
      });
      const slug = p.vendorName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || p.vendorId;
      const storeId = `store_${p.vendorId}`;
      stores.set(storeId, {
        id: storeId,
        ownerId: p.vendorId,
        name: p.vendorName,
        slug,
        customDomain: null,
        dnsVerified: false,
        sslStatus: 'none',
        isPublicInFeed: true,
        themeConfig: createDefaultThemeConfig(p.vendorName, 'featured_hero'),
        gateway: 'nowpayments',
        walletAddress: '0x1111111111111111111111111111111111111111',
        apiKeyRaw: '',
        preferredCurrency: 'USDT',
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  const products: Product[] = INITIAL_PRODUCTS.map((p) => {
    const storeId = `store_${p.vendorId}`;
    const store = stores.get(storeId);
    return {
      ...p,
      status: 'published' as ProductStatus,
      isTrustedVendor: true,
      storeId: store?.id,
      storeSlug: store?.slug,
      virusScanStatus: 'clean',
      b2FileKey: `seed/${p.fileInfo.fileName}`,
      fileSizeBytes: parseHumanFileSizeToBytes(p.fileInfo.fileSize),
      rating: 0,
      reviewsCount: 0,
      salesCount: 0,
    };
  });

  const transactions = new Map<string, TransactionRecord>();
  const licenseKeys = new Map<string, LicenseKeyRecord>();
  const reviews: ReviewInternal[] = [];

  // Seed 2 real verified orders & reviews so initial catalog reflects authentic D1-style aggregation
  const seedPurchases: Array<{ productId: string; email: string; rating: number; comment: string }> = [
    {
      productId: 'prod_hypersaas_next15',
      email: 'marcus.chen@devstack.io',
      rating: 5,
      comment: 'Clean Next.js 15 App Router structure and NOWPayments IPN worked on first deploy.',
    },
    {
      productId: 'prod_telebot_sniper',
      email: 'elena.k@quantdesk.org',
      rating: 5,
      comment: 'Async websocket reconnect and multi-wallet keystore are solid in production.',
    },
    {
      productId: 'prod_rust_arbitrage',
      email: 'viktor@latency.vc',
      rating: 5,
      comment: 'Zero-allocation orderbook delta parser is remarkably fast.',
    },
  ];

  seedPurchases.forEach((sp, idx) => {
    const prod = products.find((p) => p.id === sp.productId);
    if (!prod) return;
    const orderId = `ORDER-SEED-${100 + idx}`;
    const totalCents = usdToCents(prod.priceUSD);
    const sellerShareCents = Math.round(totalCents * 0.95);
    const key = `KEY-SEED-${1000 + idx}-ABCD`;
    transactions.set(orderId, {
      id: `inv_seed_${idx}`,
      orderId,
      accessToken: `seed_tok_${idx}`,
      productId: prod.id,
      sellerId: prod.vendorId,
      buyerEmail: sp.email,
      totalCents,
      sellerShareCents,
      platformShareCents: totalCents - sellerShareCents,
      payCurrency: 'usdttrc20',
      status: 'finished',
      licenseKey: prod.deliveryType === 'file' ? undefined : key,
      downloadToken: `dl_seed_${idx}`,
      createdAt: new Date(Date.now() - (idx + 2) * 86400_000).toISOString(),
      paidAt: new Date(Date.now() - (idx + 2) * 86400_000).toISOString(),
    });
    if (prod.deliveryType !== 'file') {
      licenseKeys.set(`${prod.id}:${key}`, {
        id: `lic_seed_${idx}`,
        licenseKey: key,
        productId: prod.id,
        orderId,
        buyerEmail: sp.email,
        status: 'active',
        activationsCount: 1,
        maxActivations: 3,
        createdAt: new Date().toISOString(),
      });
    }
    reviews.push({
      id: `rev_seed_${idx}`,
      productId: prod.id,
      orderId,
      buyerEmail: sp.email,
      rating: sp.rating,
      comment: sp.comment,
      createdAt: new Date(Date.now() - (idx + 1) * 86400_000).toISOString(),
    });
  });

  return {
    users,
    sellers,
    stores,
    storeBuilds: new Map(),
    aiRateLimits: new Map(),
    products,
    productVersions: [],
    promoCodes: [],
    transactions,
    licenseKeys,
    licenseKeyPool: [],
    reviews,
    reports: [],
    withdrawals: [],
    magicTokens: new Map(),
    authNonces: new Map(),
    uploadedFiles: new Map(),
    creditBatches: [],
    creditLedger: [],
    billingInvoices: new Map(),
    adminAuditLogs: [],
    monitoringEvents: [],
  };
}

export function isSellerProActive(seller: SellerInternal | undefined | null, nowMs = Date.now()): boolean {
  if (!seller || seller.plan !== 'pro') return false;
  if (!seller.planExpiresAt) return true;
  const expMs = Date.parse(seller.planExpiresAt);
  if (!Number.isFinite(expMs) || expMs > nowMs) return true;
  const graceMs = seller.graceUntil ? Date.parse(seller.graceUntil) : expMs + PRO_GRACE_MS;
  return Number.isFinite(graceMs) && graceMs > nowMs;
}

export function isSellerInGracePeriod(seller: SellerInternal | undefined | null, nowMs = Date.now()): boolean {
  if (!seller || seller.plan !== 'pro' || !seller.planExpiresAt) return false;
  const expMs = Date.parse(seller.planExpiresAt);
  if (!Number.isFinite(expMs) || expMs > nowMs) return false;
  const graceMs = seller.graceUntil ? Date.parse(seller.graceUntil) : expMs + PRO_GRACE_MS;
  return Number.isFinite(graceMs) && graceMs > nowMs;
}

export function syncSellerCreditBatches(
  store: StoreState,
  sellerId: string,
  nowMs = Date.now()
): number {
  const seller = store.sellers.get(sellerId);
  if (!seller) return 0;

  let expiredTotal = 0;
  for (const batch of store.creditBatches) {
    if (batch.sellerId === sellerId && batch.remainingCents > 0) {
      const expMs = Date.parse(batch.expiresAt);
      if (Number.isFinite(expMs) && expMs <= nowMs) {
        const expiredAmount = batch.remainingCents;
        batch.remainingCents = 0;
        expiredTotal += expiredAmount;
        seller.creditsCents = Math.max(0, seller.creditsCents - expiredAmount);
        store.creditLedger.unshift({
          id: `led_${crypto.randomBytes(5).toString('hex')}`,
          sellerId,
          type: 'expiry',
          amountCents: -expiredAmount,
          meta: { batchId: batch.id, expiredAt: batch.expiresAt },
          createdAt: new Date(nowMs).toISOString(),
        });
      }
    }
  }
  return expiredTotal;
}

export function getNextCreditExpiryAtInStore(
  store: StoreState,
  sellerId: string,
  nowMs = Date.now()
): string | null {
  const active = store.creditBatches
    .filter((b) => {
      if (b.sellerId !== sellerId || b.remainingCents <= 0) return false;
      const expMs = Date.parse(b.expiresAt);
      return Number.isFinite(expMs) && expMs > nowMs;
    })
    .sort((a, b) => Date.parse(a.expiresAt) - Date.parse(b.expiresAt));
  return active[0]?.expiresAt || null;
}

export function grantCreditsBatchInStore(
  store: StoreState,
  sellerId: string,
  amountCents: number,
  source: 'topup_invoice' | 'transfer_from_earnings',
  meta: Record<string, unknown> | null = null,
  nowMs = Date.now()
): void {
  const seller = store.sellers.get(sellerId);
  if (!seller || amountCents <= 0) return;
  const createdIso = new Date(nowMs).toISOString();
  const expiresIso = new Date(nowMs + CREDIT_EXPIRY_MS).toISOString();
  const batchId = `cb_${crypto.randomBytes(5).toString('hex')}`;
  store.creditBatches.push({
    id: batchId,
    sellerId,
    amountCents,
    remainingCents: amountCents,
    source,
    expiresAt: expiresIso,
    createdAt: createdIso,
  });
  seller.creditsCents += amountCents;
  store.creditLedger.unshift({
    id: `led_${crypto.randomBytes(5).toString('hex')}`,
    sellerId,
    type: source,
    amountCents,
    meta: { ...(meta || {}), batchId, expiresAt: expiresIso },
    createdAt: createdIso,
  });
}

export function consumeCreditsFifoInStore(
  store: StoreState,
  sellerId: string,
  requestedCents: number,
  type: 'ai_usage' | 'storage_overage',
  meta: Record<string, unknown> | null = null,
  nowMs = Date.now()
): { chargedCents: number; remainingCreditsCents: number } {
  syncSellerCreditBatches(store, sellerId, nowMs);
  const seller = store.sellers.get(sellerId);
  if (!seller || requestedCents <= 0 || seller.creditsCents <= 0) {
    return { chargedCents: 0, remainingCreditsCents: seller?.creditsCents ?? 0 };
  }

  const activeBatches = store.creditBatches
    .filter((b) => b.sellerId === sellerId && b.remainingCents > 0)
    .sort((a, b) => Date.parse(a.expiresAt) - Date.parse(b.expiresAt));

  let remainingToCharge = Math.min(requestedCents, seller.creditsCents);
  let actualCharged = 0;

  for (const batch of activeBatches) {
    if (remainingToCharge <= 0) break;
    const take = Math.min(batch.remainingCents, remainingToCharge);
    batch.remainingCents -= take;
    remainingToCharge -= take;
    actualCharged += take;
  }

  // Fallback if credits were adjusted without batch rows
  if (remainingToCharge > 0 && seller.creditsCents > actualCharged) {
    const extra = Math.min(remainingToCharge, seller.creditsCents - actualCharged);
    actualCharged += extra;
  }

  seller.creditsCents = Math.max(0, seller.creditsCents - actualCharged);
  if (actualCharged > 0) {
    store.creditLedger.unshift({
      id: `led_${crypto.randomBytes(5).toString('hex')}`,
      sellerId,
      type,
      amountCents: -actualCharged,
      meta,
      createdAt: new Date(nowMs).toISOString(),
    });
  }
  return { chargedCents: actualCharged, remainingCreditsCents: seller.creditsCents };
}

export function enforceSellerPlanLifecycle(
  store: StoreState,
  sellerId: string,
  nowMs = Date.now()
): void {
  const seller = store.sellers.get(sellerId);
  if (!seller) return;

  if (seller.plan === 'pro' && seller.planExpiresAt) {
    const expMs = Date.parse(seller.planExpiresAt);
    if (Number.isFinite(expMs) && expMs <= nowMs) {
      if (!seller.graceUntil) {
        seller.graceUntil = new Date(expMs + PRO_GRACE_MS).toISOString();
      }
      const graceMs = Date.parse(seller.graceUntil);
      if (Number.isFinite(graceMs) && graceMs <= nowMs) {
        seller.plan = 'free';
        seller.graceUntil = null;
        const ownedStore = findStoreByOwner(store, seller.id);
        if (ownedStore) {
          ownedStore.isPublicInFeed = true;
          ownedStore.customDomain = null;
          ownedStore.dnsVerified = false;
          ownedStore.sslStatus = 'none';
          ownedStore.updatedAt = new Date(nowMs).toISOString();
        }
      }
    }
  }
}

export function runPlanLifecycleSweep(store: StoreState, nowMs = Date.now()): void {
  for (const sellerId of store.sellers.keys()) {
    enforceSellerPlanLifecycle(store, sellerId, nowMs);
  }
}

export function getSellerStorageUsageBytes(store: StoreState, sellerId: string): number {
  let total = 0;
  const sellerProductIds = new Set<string>();
  for (const prod of store.products) {
    if (prod.vendorId !== sellerId) continue;
    sellerProductIds.add(prod.id);
    if (!prod.b2FileKey) continue;
    if (typeof prod.fileSizeBytes === 'number' && Number.isFinite(prod.fileSizeBytes)) {
      total += prod.fileSizeBytes;
    } else {
      const uploaded = store.uploadedFiles.get(prod.b2FileKey);
      if (uploaded) {
        total += uploaded.content.byteLength;
      } else {
        total += parseHumanFileSizeToBytes(prod.fileInfo?.fileSize);
      }
    }
  }
  for (const ver of store.productVersions) {
    if (!sellerProductIds.has(ver.productId)) continue;
    total += Number(ver.fileSizeBytes || 0);
  }
  return total;
}

export function getSellerStorageQuotaBytes(seller: SellerInternal, nowMs = Date.now()): number {
  const base = isSellerProActive(seller, nowMs) ? PRO_STORAGE_QUOTA_BYTES : FREE_STORAGE_QUOTA_BYTES;
  const extra = Math.max(0, Number(seller.extraStorageGb || 0)) * EXTRA_STORAGE_PACK_BYTES;
  return base + extra;
}

export function findStoreByOwner(store: StoreState, ownerId: string): StoreInternal | undefined {
  for (const s of store.stores.values()) {
    if (s.ownerId === ownerId) return s;
  }
  return undefined;
}

export function formatStoreRecord(s: StoreInternal): StoreRecord {
  const masked =
    s.apiKeyRaw && s.apiKeyRaw.length > 6
      ? `${s.apiKeyRaw.slice(0, 3)}••••${s.apiKeyRaw.slice(-3)}`
      : s.apiKeyRaw
      ? '••••••'
      : '';
  return {
    id: s.id,
    ownerId: s.ownerId,
    name: s.name,
    slug: s.slug,
    customDomain: s.customDomain,
    dnsVerified: s.dnsVerified,
    sslStatus: s.sslStatus,
    isPublicInFeed: s.isPublicInFeed,
    themeConfig: s.themeConfig,
    paymentConfig: {
      gateway: s.gateway,
      walletAddress: s.walletAddress,
      apiKeyMasked: masked,
      hasApiKey: Boolean(s.apiKeyRaw),
      preferredCurrency: s.preferredCurrency,
    },
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
  };
}

export function hydrateProductStats(store: StoreState, product: Product, includePrivate = false): Product {
  let salesCount = 0;
  for (const tx of store.transactions.values()) {
    if (tx.productId === product.id && tx.status === 'finished') {
      salesCount += 1;
    }
  }
  const prodReviews = store.reviews.filter((r) => r.productId === product.id);
  const reviewsCount = prodReviews.length;
  const rating =
    reviewsCount > 0
      ? Number((prodReviews.reduce((sum, r) => sum + r.rating, 0) / reviewsCount).toFixed(2))
      : 0;
  const seller = store.sellers.get(product.vendorId);
  const vendorStore =
    (product.storeId ? store.stores.get(product.storeId) : undefined) ||
    findStoreByOwner(store, product.vendorId);

  const licenseKeysAvailable = store.licenseKeyPool.filter(
    (kp) => kp.productId === product.id && kp.status === 'available'
  ).length;

  const hydrated: Product = {
    ...product,
    vendorName: seller?.displayName || product.vendorName,
    isTrustedVendor: Boolean(seller?.isTrusted),
    storeId: vendorStore?.id || product.storeId,
    storeSlug: vendorStore?.slug || product.storeSlug,
    licenseKeysAvailable,
    salesCount,
    reviewsCount,
    rating,
  };
  if (!includePrivate) {
    delete hydrated.b2FileKey;
  }
  return hydrated;
}

export function getPublishedProductsFromStore(store: StoreState): Product[] {
  runPlanLifecycleSweep(store);
  return store.products
    .filter((p) => {
      if ((p.status || 'published') !== 'published') return false;
      const vendorStore =
        (p.storeId ? store.stores.get(p.storeId) : undefined) ||
        findStoreByOwner(store, p.vendorId);
      if (vendorStore && !vendorStore.isPublicInFeed) {
        return false;
      }
      return true;
    })
    .map((p) => hydrateProductStats(store, p, false));
}

export function getProductDetailFromStore(
  store: StoreState,
  idOrSlug: string,
  requester?: { user: UserInternal; seller: SellerInternal | null } | null
): { status: number; body: Record<string, unknown> } {
  const prod = store.products.find((p) => p.id === idOrSlug || p.slug === idOrSlug);
  if (!prod) {
    return { status: 404, body: { error: 'Product not found' } };
  }
  const prodStatus = prod.status || 'published';
  if (prodStatus !== 'published') {
    const isOwner = Boolean(requester?.seller && requester.seller.id === prod.vendorId);
    const isAdmin = Boolean(requester?.user.role === 'admin');
    if (!isOwner && !isAdmin) {
      return { status: 404, body: { error: 'Product not found' } };
    }
  }

  const reviews: ReviewRecord[] = store.reviews
    .filter((r) => r.productId === prod.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map((r) => ({
      id: r.id,
      productId: r.productId,
      reviewerName: maskEmail(r.buyerEmail),
      rating: r.rating,
      comment: r.comment,
      verifiedPurchase: true,
      createdAt: r.createdAt,
    }));

  const hydrated = hydrateProductStats(store, prod, false);
  return {
    status: 200,
    body: {
      product: hydrated,
      changelog: hydrated.changelog,
      reviews,
    },
  };
}

export function formatAuthUser(u: UserInternal): AuthUser {
  return {
    id: u.id,
    email: u.email,
    walletAddress: u.walletAddress || null,
    telegramId: u.telegramId || null,
    oauthProviders: u.oauthProviders || [],
    hasPassword: Boolean(u.passwordHash),
    totpEnabled: Boolean(u.totpEnabled),
    role: u.role,
    displayName: u.displayName,
    createdAt: u.createdAt,
  };
}

export function formatSellerProfile(s: SellerInternal, store?: StoreState): SellerProfile {
  if (store) {
    enforceSellerPlanLifecycle(store, s.id);
    syncSellerCreditBatches(store, s.id);
  }
  const nowMs = Date.now();
  const isPro = s.plan === 'pro';
  const expMs = s.planExpiresAt ? Date.parse(s.planExpiresAt) : NaN;
  const graceMs = s.graceUntil ? Date.parse(s.graceUntil) : NaN;
  const planActive = Boolean(isPro && (!Number.isFinite(expMs) || expMs > nowMs));
  const inGracePeriod = Boolean(
    isPro &&
      !planActive &&
      ((Number.isFinite(graceMs) && graceMs > nowMs) || (Number.isFinite(expMs) && expMs + PRO_GRACE_MS > nowMs))
  );
  const storageUsedBytes = store ? getSellerStorageUsageBytes(store, s.id) : undefined;
  const storageQuotaBytes = getSellerStorageQuotaBytes(s);
  const creditsCents = s.creditsCents || 0;
  const nextCreditExpiryAt = store ? getNextCreditExpiryAtInStore(store, s.id) : null;
  return {
    id: s.id,
    displayName: s.displayName,
    walletAddress: s.walletAddress,
    balanceUSD: centsToUsd(s.balanceCents),
    isTrusted: s.isTrusted,
    plan: s.plan || 'free',
    planExpiresAt: s.planExpiresAt || null,
    graceUntil: s.graceUntil || null,
    planActive,
    inGracePeriod,
    creditsCents,
    creditsUSD: centsToUsd(creditsCents),
    nextCreditExpiryAt,
    extraStorageGb: s.extraStorageGb || 0,
    storageUsedBytes,
    storageQuotaBytes,
    createdAt: s.createdAt,
  };
}

export function requestMagicLinkInStore(
  store: StoreState,
  emailRaw: string,
  redirectPathRaw?: string
): { status: number; body: Record<string, unknown>; rawToken?: string; redirectPath?: string } {
  const normalized = normalizeLoginIdentifier(emailRaw);
  if (!normalized.valid) {
    return { status: 400, body: { error: 'Valid email address (or "admin" for test access) is required' } };
  }
  const email = normalized.email;

  const tenMinutesAgo = Date.now() - 10 * 60 * 1000;
  let recentCount = 0;
  for (const tok of store.magicTokens.values()) {
    if (tok.email === email && tok.createdAtMs > tenMinutesAgo) {
      recentCount += 1;
    }
  }
  if (recentCount >= 3) {
    return {
      status: 429,
      body: { error: 'Too many sign-in link requests. Please wait 10 minutes before trying again.' },
    };
  }

  const redirectPath =
    typeof redirectPathRaw === 'string' &&
    redirectPathRaw.trim().startsWith('/') &&
    !redirectPathRaw.trim().startsWith('//')
      ? redirectPathRaw.trim()
      : '/purchases';

  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = sha256Hex(rawToken);
  store.magicTokens.set(tokenHash, {
    tokenHash,
    email,
    expiresAt: Date.now() + 15 * 60 * 1000,
    createdAtMs: Date.now(),
    usedAt: null,
  });

  return {
    status: 200,
    rawToken,
    redirectPath,
    body: {
      success: true,
      message: 'Magic sign-in link sent to your email',
    },
  };
}

export function verifyMagicTokenInStore(
  store: StoreState,
  rawToken: string,
  jwtSecret: string
): { status: number; body: Record<string, unknown> } {
  const trimmed = String(rawToken || '').trim();
  if (!trimmed) {
    return { status: 400, body: { error: 'Token is required' } };
  }

  const tokenHash = sha256Hex(trimmed);
  const record = store.magicTokens.get(tokenHash);
  if (!record || record.usedAt || record.expiresAt < Date.now()) {
    return { status: 401, body: { error: 'Invalid or expired magic link token' } };
  }

  record.usedAt = new Date().toISOString();

  let user: UserInternal | undefined;
  for (const u of store.users.values()) {
    if (u.email === record.email) {
      user = u;
      break;
    }
  }

  if (!user) {
    const id = `usr_${crypto.randomBytes(6).toString('hex')}`;
    user = {
      id,
      email: record.email,
      oauthProviders: [],
      totpEnabled: false,
      role: 'buyer',
      displayName: record.email.split('@')[0],
      createdAt: new Date().toISOString(),
    };
    store.users.set(id, user);
  }

  const seller = store.sellers.get(user.id) || null;
  const ownedStore = findStoreByOwner(store, user.id);
  const jwt = signJwt({ sub: user.id, email: user.email, role: user.role }, jwtSecret);

  return {
    status: 200,
    body: {
      token: jwt,
      user: formatAuthUser(user),
      seller: seller ? formatSellerProfile(seller) : null,
      store: ownedStore ? formatStoreRecord(ownedStore) : null,
    },
  };
}

export function onboardSellerInStore(
  store: StoreState,
  userId: string,
  displayNameRaw: string,
  walletAddressRaw: string
): { status: number; body: Record<string, unknown> } {
  const user = store.users.get(userId);
  if (!user) {
    return { status: 401, body: { error: 'User not found' } };
  }

  const displayName = String(displayNameRaw || '').trim();
  const walletAddress = String(walletAddressRaw || '').trim();
  if (displayName.length < 2) {
    return { status: 400, body: { error: 'Display name must be at least 2 characters' } };
  }
  if (!isValidCryptoWallet(walletAddress)) {
    return {
      status: 400,
      body: { error: 'Valid crypto wallet address (EVM 0x..., TON, BTC, SOL, or 0xadmin) is required' },
    };
  }

  const existingSeller = store.sellers.get(userId);
  const seller: SellerInternal = {
    id: userId,
    displayName,
    walletAddress,
    balanceCents: existingSeller?.balanceCents ?? 0,
    isTrusted: existingSeller?.isTrusted ?? user.role === 'admin',
    plan: existingSeller?.plan ?? 'free',
    planExpiresAt: existingSeller?.planExpiresAt ?? null,
    graceUntil: existingSeller?.graceUntil ?? null,
    creditsCents: existingSeller?.creditsCents ?? 0,
    extraStorageGb: existingSeller?.extraStorageGb ?? 0,
    createdAt: existingSeller?.createdAt ?? new Date().toISOString(),
  };
  store.sellers.set(userId, seller);

  if (user.role !== 'admin') {
    user.role = 'vendor';
  }
  user.displayName = displayName;

  const existingStore = findStoreByOwner(store, userId);
  if (existingStore) {
    existingStore.walletAddress = walletAddress;
    existingStore.updatedAt = new Date().toISOString();
  }

  return {
    status: 200,
    body: {
      success: true,
      user: formatAuthUser(user),
      seller: formatSellerProfile(seller, store),
    },
  };
}

export function checkStoreSlugInStore(
  store: StoreState,
  slugRaw: string,
  requesterUserId?: string
): { available: boolean; slug: string; reason?: string } {
  const slug = String(slugRaw || '').trim().toLowerCase();
  if (!isValidStoreSlug(slug)) {
    return {
      available: false,
      slug,
      reason: 'Slug must be 3–32 lowercase letters, numbers, or hyphens and not reserved',
    };
  }
  for (const s of store.stores.values()) {
    if (s.slug === slug && s.ownerId !== requesterUserId) {
      return { available: false, slug, reason: 'This store handle is already taken' };
    }
  }
  return { available: true, slug };
}

export function createStoreInStore(
  store: StoreState,
  userId: string,
  input: {
    name?: string;
    slug?: string;
    template?: StoreTemplateId;
    templateId?: DigitalTemplateMode;
    accentColor?: string;
    walletAddress?: string;
    gateway?: PaymentGatewayId;
    apiKey?: string;
    preferredCurrency?: 'USDT' | 'BTC' | 'ETH' | 'SOL' | 'TON';
  }
): { status: number; body: Record<string, unknown> } {
  const user = store.users.get(userId);
  if (!user) {
    return { status: 401, body: { error: 'Sign in required' } };
  }

  const name = String(input.name || '').trim();
  const slug = String(input.slug || '').trim().toLowerCase();
  const walletAddress = String(input.walletAddress || '').trim();

  if (name.length < 2 || name.length > 60) {
    return { status: 400, body: { error: 'Store name must be 2–60 characters' } };
  }
  const slugCheck = checkStoreSlugInStore(store, slug, userId);
  if (!slugCheck.available) {
    return { status: 400, body: { error: slugCheck.reason || 'Invalid or unavailable slug' } };
  }
  const apiKey = String(input.apiKey || '').trim();
  if (!walletAddress && !apiKey) {
    return {
      status: 400,
      body: { error: 'Provide a crypto payout wallet (e.g. 0x... or 0xadmin) or gateway API key' },
    };
  }
  if (walletAddress && !isValidCryptoWallet(walletAddress)) {
    return {
      status: 400,
      body: { error: 'Valid crypto wallet (EVM 0x..., TON, BTC, SOL, or 0xadmin) is required' },
    };
  }

  const resolvedWallet = walletAddress || '0xadmin';
  const existingSeller = store.sellers.get(userId);
  if (existingSeller) {
    enforceSellerPlanLifecycle(store, userId);
  }
  if (apiKey && !isSellerProActive(existingSeller)) {
    return {
      status: 403,
      body: {
        error: 'Custom payment gateway API keys require ZenxusBay Pro ($19/mo)',
        requiresPro: true,
      },
    };
  }

  const now = new Date().toISOString();
  const seller: SellerInternal = {
    id: userId,
    displayName: existingSeller?.displayName || name,
    walletAddress: resolvedWallet,
    balanceCents: existingSeller?.balanceCents ?? 0,
    isTrusted: existingSeller?.isTrusted ?? user.role === 'admin',
    plan: existingSeller?.plan ?? 'free',
    planExpiresAt: existingSeller?.planExpiresAt ?? null,
    graceUntil: existingSeller?.graceUntil ?? null,
    creditsCents: existingSeller?.creditsCents ?? 0,
    extraStorageGb: existingSeller?.extraStorageGb ?? 0,
    createdAt: existingSeller?.createdAt ?? now,
  };
  store.sellers.set(userId, seller);
  if (user.role !== 'admin') {
    user.role = 'vendor';
  }

  const existingOwned = findStoreByOwner(store, userId);
  const storeId = existingOwned?.id || `store_${crypto.randomBytes(4).toString('hex')}`;
  const rawBuilderTpl = typeof input.templateId === 'string' ? input.templateId.trim() : '';
  const builderTemplateId: DigitalTemplateMode = VALID_BUILDER_TEMPLATE_MODES.has(rawBuilderTpl)
    ? (rawBuilderTpl as DigitalTemplateMode)
    : input.template === 'minimal_grid'
    ? 'ui-assets'
    : input.template === 'developer_portfolio'
    ? 'dev-saas'
    : 'dev-saas';

  const template: StoreTemplateId =
    input.template === 'minimal_grid' ||
    input.template === 'featured_hero' ||
    input.template === 'developer_portfolio'
      ? input.template
      : mapDigitalTemplateToLegacy(builderTemplateId);

  const newStore: StoreInternal = {
    id: storeId,
    ownerId: userId,
    name,
    slug,
    customDomain: existingOwned?.customDomain ?? null,
    dnsVerified: existingOwned?.dnsVerified ?? false,
    sslStatus: existingOwned?.sslStatus ?? 'none',
    isPublicInFeed: existingOwned?.isPublicInFeed ?? true,
    themeConfig: createDefaultThemeConfig(name, template, input.accentColor, builderTemplateId),
    gateway:
      input.gateway === 'cryptomus' || input.gateway === 'walletconnect'
        ? input.gateway
        : 'nowpayments',
    walletAddress: resolvedWallet,
    apiKeyRaw: apiKey,
    preferredCurrency: input.preferredCurrency || 'USDT',
    createdAt: existingOwned?.createdAt ?? now,
    updatedAt: now,
  };

  let migratedBuild: StorefrontBuildInternal | undefined;
  if (existingOwned) {
    migratedBuild = store.storeBuilds.get(existingOwned.slug);
    if (existingOwned.slug !== slug && migratedBuild) {
      store.storeBuilds.delete(existingOwned.slug);
      store.storeBuilds.set(slug, {
        ...migratedBuild,
        storeSlug: slug,
        updatedAt: now,
      });
    }
  }
  store.stores.set(storeId, newStore);

  // Bind any vendor products to the new store
  for (const prod of store.products) {
    if (prod.vendorId === userId) {
      prod.storeId = storeId;
      prod.storeSlug = slug;
    }
  }

  // Initialize Store Engine 2.0 build record only when none exists yet
  if (!store.storeBuilds.has(newStore.slug)) {
    const catalog = loadLiveCatalogForStoreInStore(store, newStore);
    const effectiveCatalog = catalog.length > 0 ? catalog : DIGITAL_PLACEHOLDER_CATALOG;
    const doc = buildInitialStoreDoc(
      builderTemplateId,
      { name: newStore.name, slug: newStore.slug, customDomain: newStore.customDomain },
      catalog
    );
    const cleanHtml = sanitizeStorefrontHtml(
      generateStandaloneHtmlBundle(doc, effectiveCatalog, {})
    );
    store.storeBuilds.set(newStore.slug, {
      storeSlug: newStore.slug,
      ownerId: newStore.ownerId,
      templateId: builderTemplateId,
      docJson: JSON.stringify(doc),
      publishedHtml: cleanHtml,
      publishedAt: now,
      updatedAt: now,
    });
  }

  return {
    status: existingOwned ? 200 : 201,
    body: {
      success: true,
      store: formatStoreRecord(newStore),
      user: formatAuthUser(user),
      seller: formatSellerProfile(seller, store),
    },
  };
}

export function getStoreBySlugOrHostInStore(
  store: StoreState,
  slugOrHostRaw: string,
  requesterUserId?: string
): { status: number; body: Record<string, unknown> } {
  runPlanLifecycleSweep(store);
  const needle = String(slugOrHostRaw || '')
    .trim()
    .toLowerCase()
    .replace(/^@/, '');

  let matched: StoreInternal | undefined;
  for (const s of store.stores.values()) {
    if (
      s.slug === needle ||
      (s.customDomain && s.customDomain.toLowerCase() === needle)
    ) {
      matched = s;
      break;
    }
  }

  if (!matched) {
    return { status: 404, body: { error: 'Storefront not found' } };
  }

  const isOwner = requesterUserId === matched.ownerId;
  const products = store.products
    .filter(
      (p) =>
        (p.storeId === matched!.id || p.vendorId === matched!.ownerId) &&
        ((p.status || 'published') === 'published' || (isOwner && p.status !== 'archived'))
    )
    .map((p) => hydrateProductStats(store, p, false));

  return {
    status: 200,
    body: {
      store: formatStoreRecord(matched),
      products,
    },
  };
}

export function listPublicStoresInStore(store: StoreState): PublicStoreSummary[] {
  runPlanLifecycleSweep(store);
  const list: PublicStoreSummary[] = [];
  for (const s of store.stores.values()) {
    if (!s.isPublicInFeed) continue;
    const seller = store.sellers.get(s.ownerId);
    const productCount = store.products.filter(
      (p) =>
        (p.storeId === s.id || p.vendorId === s.ownerId) &&
        (p.status || 'published') === 'published'
    ).length;
    if (productCount === 0 && s.slug === 'admin') continue;
    list.push({
      id: s.id,
      name: s.name,
      slug: s.slug,
      accentColor: s.themeConfig?.accentColor || '#0EA5E9',
      heroTitle: s.themeConfig?.heroTitle || s.name,
      heroSubtitle: s.themeConfig?.heroSubtitle || '',
      productCount,
      isTrustedVendor: Boolean(seller?.isTrusted),
    });
  }
  return list.sort((a, b) => b.productCount - a.productCount);
}

export function updateVendorStoreInStore(
  store: StoreState,
  userId: string,
  patch: {
    name?: string;
    isPublicInFeed?: boolean;
    customDomain?: string | null;
    themeConfig?: StoreThemeConfig;
    gateway?: PaymentGatewayId;
    walletAddress?: string;
    apiKey?: string;
    preferredCurrency?: 'USDT' | 'BTC' | 'ETH' | 'SOL' | 'TON';
  }
): { status: number; body: Record<string, unknown> } {
  enforceSellerPlanLifecycle(store, userId);
  const existing = findStoreByOwner(store, userId);
  if (!existing) {
    return { status: 404, body: { error: 'Create a store first using + Create Store' } };
  }

  const seller = store.sellers.get(userId);
  const proActive = isSellerProActive(seller);

  const wantsCustomDomain =
    patch.customDomain !== undefined &&
    patch.customDomain !== null &&
    String(patch.customDomain).trim() !== '';
  const wantsPrivateFeed = patch.isPublicInFeed === false;
  const wantsCustomApiKey =
    patch.apiKey !== undefined && String(patch.apiKey).trim() !== '';

  if (!proActive && (wantsCustomDomain || wantsPrivateFeed || wantsCustomApiKey)) {
    return {
      status: 403,
      body: {
        error:
          'Custom domains, private standalone storefronts, and custom gateway API keys require ZenxusBay Pro ($19/mo or $180/yr).',
        requiresPro: true,
        plan: seller?.plan || 'free',
      },
    };
  }

  if (patch.name !== undefined) {
    const clean = String(patch.name).trim();
    if (clean.length < 2) {
      return { status: 400, body: { error: 'Store name must be at least 2 characters' } };
    }
    existing.name = clean;
  }

  if (typeof patch.isPublicInFeed === 'boolean') {
    existing.isPublicInFeed = patch.isPublicInFeed;
  }

  if (patch.customDomain !== undefined) {
    if (!patch.customDomain || String(patch.customDomain).trim() === '') {
      existing.customDomain = null;
      existing.dnsVerified = false;
      existing.sslStatus = 'none';
    } else {
      const cleaned = sanitizeDomainInput(patch.customDomain);
      if (!isValidCustomDomain(cleaned)) {
        return { status: 400, body: { error: 'Enter a valid custom domain (e.g. cybercode.dev)' } };
      }
      for (const other of store.stores.values()) {
        if (other.id !== existing.id && other.customDomain === cleaned) {
          return { status: 409, body: { error: 'Domain is already bound to another store' } };
        }
      }
      if (existing.customDomain !== cleaned) {
        existing.customDomain = cleaned;
        existing.dnsVerified = false;
        existing.sslStatus = 'pending';
      }
    }
  }

  if (patch.themeConfig && typeof patch.themeConfig === 'object') {
    existing.themeConfig = {
      ...existing.themeConfig,
      ...patch.themeConfig,
      socials: {
        ...existing.themeConfig.socials,
        ...(patch.themeConfig.socials || {}),
      },
      sections: Array.isArray(patch.themeConfig.sections)
        ? patch.themeConfig.sections
        : existing.themeConfig.sections,
    };
  }

  if (patch.gateway !== undefined) {
    existing.gateway = patch.gateway;
  }

  if (patch.walletAddress !== undefined) {
    const w = String(patch.walletAddress).trim();
    if (w && !isValidCryptoWallet(w)) {
      return { status: 400, body: { error: 'Invalid wallet address format' } };
    }
    if (w) {
      existing.walletAddress = w;
      if (seller) seller.walletAddress = w;
    }
  }

  if (patch.apiKey !== undefined && String(patch.apiKey).trim() !== '') {
    existing.apiKeyRaw = String(patch.apiKey).trim();
  }

  if (patch.preferredCurrency !== undefined) {
    existing.preferredCurrency = patch.preferredCurrency;
  }

  existing.updatedAt = new Date().toISOString();
  return {
    status: 200,
    body: {
      success: true,
      store: formatStoreRecord(existing),
    },
  };
}

export function verifyVendorStoreDnsInStore(
  store: StoreState,
  userId: string,
  domainOverride?: string
): { status: number; body: Record<string, unknown> } {
  enforceSellerPlanLifecycle(store, userId);
  const existing = findStoreByOwner(store, userId);
  if (!existing) {
    return { status: 404, body: { error: 'Store not found' } };
  }
  const seller = store.sellers.get(userId);
  if (!isSellerProActive(seller)) {
    return {
      status: 403,
      body: {
        error: 'Custom domain verification requires ZenxusBay Pro ($19/mo or $180/yr).',
        requiresPro: true,
        plan: seller?.plan || 'free',
      },
    };
  }

  const cleanOverride = sanitizeDomainInput(domainOverride || '');
  if (cleanOverride) {
    if (!isValidCustomDomain(cleanOverride)) {
      return { status: 400, body: { error: 'Invalid custom domain format' } };
    }
    const domainClash = Array.from(store.stores.values()).find(
      (s) => s.id !== existing.id && s.customDomain?.toLowerCase() === cleanOverride
    );
    if (domainClash) {
      return { status: 409, body: { error: 'This custom domain is already bound to another store' } };
    }
    existing.customDomain = cleanOverride;
  }
  if (!existing.customDomain) {
    return { status: 400, body: { error: 'Enter a custom domain before checking DNS' } };
  }
  const now = new Date().toISOString();
  existing.dnsVerified = true;
  existing.sslStatus = 'active';
  existing.updatedAt = now;

  return {
    status: 200,
    body: {
      success: true,
      verified: true,
      domain: existing.customDomain,
      checkedAt: now,
      dnsVerified: true,
      sslStatus: 'active',
      cnameTarget: `shops.${MARKETPLACE_DOMAIN}`,
      canonicalUrl: `https://${existing.customDomain}`,
      store: formatStoreRecord(existing),
    },
  };
}

export function createProductInStore(
  store: StoreState,
  seller: SellerInternal,
  input: {
    title?: string;
    tagline?: string;
    description?: string;
    priceUSD?: number;
    category?: ProductCategory;
    deliveryType?: DeliveryType;
    version?: string;
    b2_file_key?: string;
    fileName?: string;
    fileSize?: string;
    tags?: string[] | string;
    features?: string[] | string;
    bannerGradient?: string;
    previewImages?: string[];
    codeSnippet?: { language: string; filename: string; code: string };
    changelogNote?: string;
    demoUrl?: string;
    repoUrl?: string;
    previewMediaUrl?: string;
    licenseTiers?: ProductLicenseTier[];
  }
): { status: number; body: Record<string, unknown> } {
  const title = (input.title || '').trim();
  const priceCents = usdToCents(Number(input.priceUSD));
  const b2Key = (input.b2_file_key || '').trim();
  const repoUrl = (input.repoUrl || '').trim();

  if (
    !title ||
    !Number.isFinite(priceCents) ||
    priceCents <= 0 ||
    (!b2Key && !repoUrl && input.deliveryType !== 'license_key')
  ) {
    return {
      status: 400,
      body: { error: 'title, positive priceUSD, and uploaded file or private repoUrl are required' },
    };
  }

  let realFileSize = repoUrl ? 'GitHub Repo' : 'License Key';
  let realFileSizeBytes = 0;
  let resolvedFileName = input.fileName || (repoUrl ? 'repository-access.txt' : 'license-key.txt');

  if (b2Key) {
    if (!validateSellerB2Key(seller.id, b2Key)) {
      return {
        status: 403,
        body: { error: 'Forbidden: b2_file_key must belong to your seller prefix' },
      };
    }

    const uploaded = store.uploadedFiles.get(b2Key);
    if (!uploaded) {
      return {
        status: 400,
        body: { error: 'Uploaded file not found in file storage' },
      };
    }
    const quotaCheck = checkSellerStorageQuotaInStore(store, seller, uploaded.content.byteLength);
    if (!quotaCheck.ok) {
      return { status: quotaCheck.status, body: quotaCheck.body };
    }
    realFileSizeBytes = uploaded.content.byteLength;
    realFileSize = formatFileSize(realFileSizeBytes);
    resolvedFileName = input.fileName || uploaded.fileName || 'package.zip';
  }

  const id = `prod_${crypto.randomBytes(4).toString('hex')}`;
  const category = input.category || 'Scripts & Code';
  const tags = Array.isArray(input.tags)
    ? input.tags.map((t) => String(t).trim()).filter(Boolean)
    : String(input.tags || '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
  const features = Array.isArray(input.features)
    ? input.features.map((f) => String(f).trim()).filter(Boolean)
    : String(input.features || '')
        .split('\n')
        .map((f) => f.trim())
        .filter(Boolean);

  const user = store.users.get(seller.id);
  const vendorStore = findStoreByOwner(store, seller.id);
  const initialStatus: ProductStatus =
    seller.isTrusted || user?.role === 'admin' ? 'published' : 'pending_review';
  const version = (input.version || '').trim() || 'v1.0.0';

  const cleanTiers = Array.isArray(input.licenseTiers)
    ? input.licenseTiers
        .filter((t) => t && t.name && Number(t.priceUSD) > 0)
        .map((t, idx) => ({
          id: t.id || `tier_${idx + 1}`,
          name: String(t.name).trim(),
          priceUSD: Number(Number(t.priceUSD).toFixed(2)),
          description: t.description ? String(t.description).trim() : undefined,
        }))
    : undefined;

  const product: Product = {
    id,
    slug: id,
    title,
    tagline: (input.tagline || '').trim() || 'Digital software package',
    description: (input.description || '').trim() || title,
    priceUSD: centsToUsd(priceCents),
    category,
    deliveryType: input.deliveryType || 'both',
    licenseType: 'Commercial',
    version,
    status: initialStatus,
    b2FileKey: b2Key || undefined,
    fileSizeBytes: realFileSizeBytes || undefined,
    storeId: vendorStore?.id,
    storeSlug: vendorStore?.slug,
    demoUrl: input.demoUrl?.trim() || undefined,
    repoUrl: repoUrl || undefined,
    previewMediaUrl: input.previewMediaUrl?.trim() || undefined,
    licenseTiers: cleanTiers && cleanTiers.length > 0 ? cleanTiers : undefined,
    virusScanStatus: 'clean',
    fileInfo: {
      fileName: resolvedFileName,
      fileSize: realFileSize,
      format: repoUrl && !b2Key ? 'GitHub Repo' : 'Archive',
    },
    vendorId: seller.id,
    vendorName: seller.displayName,
    vendorAvatar:
      'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100&h=100&fit=crop',
    isTrustedVendor: seller.isTrusted,
    rating: 0,
    reviewsCount: 0,
    salesCount: 0,
    bannerGradient: (input.bannerGradient || '').trim() || 'from-cyan-600 via-blue-600 to-indigo-700',
    previewImages: Array.isArray(input.previewImages)
      ? input.previewImages.filter((u) => typeof u === 'string' && u.startsWith('https://'))
      : [],
    tags: tags.length > 0 ? tags : [category],
    features:
      features.length > 0
        ? features
        : ['Instant crypto checkout via NOWPayments', 'Protected cloud file delivery'],
    changelog: [
      {
        version,
        date: new Date().toISOString().slice(0, 10),
        changes: [input.changelogNote?.trim() || 'Initial release'],
      },
    ],
    codeSnippetPreview:
      input.codeSnippet && input.codeSnippet.code
        ? {
            language: input.codeSnippet.language || 'typescript',
            filename: input.codeSnippet.filename || 'index.ts',
            code: input.codeSnippet.code,
          }
        : undefined,
    downloadContentSample: `Package: ${title}\nFile: ${resolvedFileName}\n${repoUrl ? `Repo: ${repoUrl}\n` : ''}Storage Key: ${b2Key || 'repo-linked'}`,
    createdAt: new Date().toISOString(),
  };

  store.products.unshift(product);
  return {
    status: 201,
    body: {
      success: true,
      id,
      status: initialStatus,
      fileSize: realFileSize,
      fileSizeBytes: realFileSizeBytes,
      product: hydrateProductStats(store, product, true),
    },
  };
}

export function checkSellerStorageQuotaInStore(
  store: StoreState,
  seller: SellerInternal,
  incomingBytes: number,
  _replacingProductId?: string
): { ok: true; usedBytes: number; quotaBytes: number } | { ok: false; status: number; body: Record<string, unknown> } {
  enforceSellerPlanLifecycle(store, seller.id);
  if (!Number.isFinite(incomingBytes) || incomingBytes <= 0) {
    return { ok: false, status: 400, body: { error: 'File cannot be empty' } };
  }
  if (incomingBytes > MAX_UPLOAD_BYTES) {
    return { status: 413, ok: false, body: { error: 'Uploaded file exceeds the 500 MB limit' } };
  }

  // Replacements archive the outgoing file into productVersions, so keep existing storage usage
  const currentUsed = getSellerStorageUsageBytes(store, seller.id);

  const quotaBytes = getSellerStorageQuotaBytes(seller);
  if (currentUsed + incomingBytes > quotaBytes) {
    return {
      ok: false,
      status: 413,
      body: {
        error:
          'Storage quota exceeded. Upgrade to ZenxusBay Pro (30 GB) or purchase additional 1 GB storage packs from prepaid credits.',
        code: 'STORAGE_QUOTA_EXCEEDED',
        usedBytes: currentUsed,
        incomingBytes,
        quotaBytes,
      },
    };
  }
  return { ok: true, usedBytes: currentUsed, quotaBytes };
}

export function updateProductInStore(
  store: StoreState,
  id: string,
  seller: SellerInternal,
  input: {
    title?: string;
    tagline?: string;
    description?: string;
    priceUSD?: number;
    category?: ProductCategory;
    deliveryType?: DeliveryType;
    version?: string;
    b2_file_key?: string;
    fileName?: string;
    tags?: string[] | string;
    features?: string[] | string;
    bannerGradient?: string;
    previewImages?: string[];
    codeSnippet?: { language: string; filename: string; code: string } | null;
    changelogNote?: string;
    demoUrl?: string;
    repoUrl?: string;
    previewMediaUrl?: string;
    licenseTiers?: ProductLicenseTier[];
  }
): { status: number; body: Record<string, unknown> } {
  const existing = store.products.find(
    (p) => p.id === id && p.vendorId === seller.id && p.status !== 'archived'
  );
  if (!existing) {
    return { status: 404, body: { error: 'Product not found or access denied' } };
  }

  const nextTitle = input.title !== undefined ? input.title.trim() : existing.title;
  const priceCents =
    input.priceUSD !== undefined ? usdToCents(Number(input.priceUSD)) : usdToCents(existing.priceUSD);

  if (!nextTitle || !Number.isFinite(priceCents) || priceCents <= 0) {
    return { status: 400, body: { error: 'title and positive priceUSD are required' } };
  }

  const prevVersion = existing.version;
  const nextVersion = input.version !== undefined ? input.version.trim() || prevVersion : prevVersion;
  const versionChanged = nextVersion !== prevVersion;
  const changelogNoteRaw = (input.changelogNote || '').trim();

  let fileUpdated = false;
  if (input.b2_file_key && input.b2_file_key.trim() !== existing.b2FileKey) {
    const candidateKey = input.b2_file_key.trim();
    if (!validateSellerB2Key(seller.id, candidateKey)) {
      return {
        status: 403,
        body: { error: 'Forbidden: b2_file_key must belong to your seller prefix' },
      };
    }
    const uploaded = store.uploadedFiles.get(candidateKey);
    if (!uploaded) {
      return { status: 400, body: { error: 'Uploaded file not found in file storage' } };
    }
    const quotaCheck = checkSellerStorageQuotaInStore(
      store,
      seller,
      uploaded.content.byteLength,
      existing.id
    );
    if (!quotaCheck.ok) {
      return { status: quotaCheck.status, body: quotaCheck.body };
    }

    if (existing.b2FileKey) {
      const archivedBytes =
        existing.fileSizeBytes ??
        store.uploadedFiles.get(existing.b2FileKey)?.content.byteLength ??
        parseHumanFileSizeToBytes(existing.fileInfo?.fileSize);
      store.productVersions.unshift({
        id: `ver_${crypto.randomBytes(6).toString('hex')}`,
        productId: existing.id,
        version: prevVersion || 'v1.0.0',
        b2FileKey: existing.b2FileKey,
        fileName: existing.fileInfo.fileName || 'archive.zip',
        fileSize: existing.fileInfo.fileSize || formatFileSize(archivedBytes),
        fileSizeBytes: archivedBytes,
        changelogNote: changelogNoteRaw
          ? `Archived before release ${nextVersion}: ${changelogNoteRaw}`
          : `Replaced by ${nextVersion}`,
        createdAt: new Date().toISOString(),
      });
    }

    existing.b2FileKey = candidateKey;
    existing.fileSizeBytes = uploaded.content.byteLength;
    existing.fileInfo = {
      ...existing.fileInfo,
      fileName: input.fileName || uploaded.fileName || existing.fileInfo.fileName,
      fileSize: formatFileSize(uploaded.content.byteLength),
    };
    existing.downloadContentSample = `Package: ${nextTitle}\nFile: ${existing.fileInfo.fileName}\nStorage Key: ${candidateKey}`;
    fileUpdated = true;
  }

  existing.title = nextTitle;
  existing.priceUSD = centsToUsd(priceCents);
  if (input.tagline !== undefined) existing.tagline = input.tagline.trim();
  if (input.description !== undefined) existing.description = input.description.trim();
  if (input.category !== undefined) existing.category = input.category;
  if (input.deliveryType !== undefined) existing.deliveryType = input.deliveryType;
  if (input.bannerGradient !== undefined) existing.bannerGradient = input.bannerGradient.trim();
  if (input.demoUrl !== undefined) existing.demoUrl = input.demoUrl.trim() || undefined;
  if (input.repoUrl !== undefined) existing.repoUrl = input.repoUrl.trim() || undefined;
  if (input.previewMediaUrl !== undefined) existing.previewMediaUrl = input.previewMediaUrl.trim() || undefined;
  if (input.licenseTiers !== undefined) {
    const cleanTiers = input.licenseTiers
      .filter((t) => t && t.name && Number(t.priceUSD) > 0)
      .map((t, idx) => ({
        id: t.id || `tier_${idx + 1}`,
        name: String(t.name).trim(),
        priceUSD: Number(Number(t.priceUSD).toFixed(2)),
        description: t.description ? String(t.description).trim() : undefined,
      }));
    existing.licenseTiers = cleanTiers.length > 0 ? cleanTiers : undefined;
  }
  if (input.previewImages !== undefined) {
    existing.previewImages = input.previewImages.filter((u) => u.startsWith('https://'));
  }
  if (input.codeSnippet !== undefined) {
    existing.codeSnippetPreview = input.codeSnippet?.code ? input.codeSnippet : undefined;
  }
  if (input.tags !== undefined) {
    existing.tags = Array.isArray(input.tags)
      ? input.tags.map((t) => String(t).trim()).filter(Boolean)
      : String(input.tags)
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean);
  }
  if (input.features !== undefined) {
    existing.features = Array.isArray(input.features)
      ? input.features.map((f) => String(f).trim()).filter(Boolean)
      : String(input.features)
          .split('\n')
          .map((f) => f.trim())
          .filter(Boolean);
  }
  existing.version = nextVersion;

  if (existing.status === 'rejected') {
    const user = store.users.get(seller.id);
    existing.status = seller.isTrusted || user?.role === 'admin' ? 'published' : 'pending_review';
    existing.rejectionReason = undefined;
  }

  const changelogNote = (input.changelogNote || '').trim();
  if (versionChanged || fileUpdated || changelogNote) {
    const changes = changelogNote
      ? changelogNote.split('\n').map((s) => s.trim()).filter(Boolean)
      : [`Updated package to ${nextVersion}`];
    existing.changelog.unshift({
      version: nextVersion,
      date: new Date().toISOString().slice(0, 10),
      changes,
    });
  }

  return {
    status: 200,
    body: {
      success: true,
      id: existing.id,
      version: existing.version,
      status: existing.status,
      fileSize: existing.fileInfo.fileSize,
      product: hydrateProductStats(store, existing, true),
    },
  };
}

export function deleteProductInStore(
  store: StoreState,
  id: string,
  sellerId: string
): { ok: boolean; archived?: boolean; deleted?: boolean } {
  const target = store.products.find(
    (p) => p.id === id && p.vendorId === sellerId && p.status !== 'archived'
  );
  if (!target) {
    return { ok: false };
  }

  let hasOrders = false;
  for (const tx of store.transactions.values()) {
    if (tx.productId === id) {
      hasOrders = true;
      break;
    }
  }

  if (hasOrders) {
    target.status = 'archived';
    return { ok: true, archived: true };
  }

  if (target.b2FileKey && target.b2FileKey.startsWith(`products/${sellerId}/`)) {
    store.uploadedFiles.delete(target.b2FileKey);
  }
  for (const ver of store.productVersions) {
    if (ver.productId === id && ver.b2FileKey.startsWith(`products/${sellerId}/`)) {
      store.uploadedFiles.delete(ver.b2FileKey);
    }
  }
  store.productVersions = store.productVersions.filter((v) => v.productId !== id);
  store.products = store.products.filter((p) => p.id !== id);
  return { ok: true, deleted: true };
}

function resolvePromoDiscountInStore(
  store: StoreState,
  sellerId: string,
  productId: string,
  rawCode: string,
  baseCents: number
):
  | { ok: true; promo: PromoCodeInternal; discountCents: number; finalCents: number }
  | { ok: false; status: number; error: string } {
  const normalized = String(rawCode || '').trim().toUpperCase();
  if (!normalized) {
    return { ok: false, status: 400, error: 'Promo code is required' };
  }
  const promo = store.promoCodes.find(
    (p) => p.sellerId === sellerId && p.code.toUpperCase() === normalized && p.isActive
  );
  if (!promo) {
    return { ok: false, status: 404, error: 'Promo code not found or inactive' };
  }
  if (promo.productId && promo.productId !== productId) {
    return { ok: false, status: 400, error: 'Promo code is not valid for this product' };
  }
  if (promo.expiresAt && Date.parse(promo.expiresAt) <= Date.now()) {
    return { ok: false, status: 400, error: 'Promo code has expired' };
  }
  if (promo.maxUses !== null && promo.usesCount >= promo.maxUses) {
    return { ok: false, status: 409, error: 'Promo code usage limit reached' };
  }
  const pct = Math.min(90, Math.max(1, promo.discountPct));
  const rawDiscount = Math.round((baseCents * pct) / 100);
  const finalCents = Math.max(100, baseCents - rawDiscount);
  const discountCents = Math.max(0, baseCents - finalCents);
  return { ok: true, promo, discountCents, finalCents };
}

export function validatePromoEndpointInStore(
  store: StoreState,
  input: { product_id?: string; code?: string; tier_id?: string }
): { status: number; body: Record<string, unknown> } {
  const product = store.products.find(
    (p) => (p.id === input.product_id || p.slug === input.product_id) && (p.status || 'published') === 'published'
  );
  if (!product) {
    return { status: 404, body: { error: 'Product not found' } };
  }
  const selectedTier =
    input.tier_id && Array.isArray(product.licenseTiers)
      ? product.licenseTiers.find((t) => t.id === input.tier_id)
      : undefined;
  const baseCents = usdToCents(selectedTier ? selectedTier.priceUSD : product.priceUSD);
  const check = resolvePromoDiscountInStore(
    store,
    product.vendorId,
    product.id,
    String(input.code || ''),
    baseCents
  );
  if (!check.ok) {
    return { status: check.status, body: { valid: false, error: check.error } };
  }
  return {
    status: 200,
    body: {
      valid: true,
      code: check.promo.code,
      discountPct: check.promo.discountPct,
      originalUSD: centsToUsd(baseCents),
      discountUSD: centsToUsd(check.discountCents),
      finalPriceUSD: centsToUsd(check.finalCents),
    },
  };
}

export function getVendorPromosInStore(store: StoreState, sellerId: string): PromoCodeRecord[] {
  return store.promoCodes
    .filter((p) => p.sellerId === sellerId)
    .map((p) => ({
      ...p,
      productTitle: p.productId
        ? store.products.find((pr) => pr.id === p.productId)?.title || null
        : null,
    }));
}

export function createVendorPromoInStore(
  store: StoreState,
  sellerId: string,
  input: {
    code?: string;
    discountPct?: number;
    productId?: string | null;
    maxUses?: number | null;
    expiresAt?: string | null;
  }
): { status: number; body: Record<string, unknown> } {
  const code = String(input.code || '').trim().toUpperCase();
  const discountPct = Number(input.discountPct);
  const productId = input.productId ? String(input.productId).trim() : null;
  const maxUses =
    input.maxUses !== undefined && input.maxUses !== null && String(input.maxUses) !== ''
      ? Number(input.maxUses)
      : null;
  const expiresAt = input.expiresAt ? String(input.expiresAt).trim() : null;

  if (!/^[A-Z0-9_-]{3,24}$/.test(code)) {
    return {
      status: 400,
      body: { error: 'Promo code must be 3-24 uppercase letters, numbers, _ or -' },
    };
  }
  if (!Number.isInteger(discountPct) || discountPct < 1 || discountPct > 90) {
    return { status: 400, body: { error: 'discountPct must be an integer between 1 and 90' } };
  }
  if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses < 1)) {
    return { status: 400, body: { error: 'maxUses must be a positive integer' } };
  }
  if (expiresAt && !Number.isFinite(Date.parse(expiresAt))) {
    return { status: 400, body: { error: 'Invalid expiresAt timestamp' } };
  }
  let productTitle: string | null = null;
  if (productId) {
    const prod = store.products.find((p) => p.id === productId && p.vendorId === sellerId);
    if (!prod) {
      return { status: 404, body: { error: 'Selected product not found in your catalog' } };
    }
    productTitle = prod.title;
  }
  if (store.promoCodes.some((p) => p.sellerId === sellerId && p.code.toUpperCase() === code)) {
    return { status: 409, body: { error: `Promo code "${code}" already exists` } };
  }
  const promo: PromoCodeInternal = {
    id: `prm_${crypto.randomBytes(6).toString('hex')}`,
    sellerId,
    code,
    discountPct,
    productId,
    maxUses,
    usesCount: 0,
    expiresAt,
    isActive: true,
    createdAt: new Date().toISOString(),
  };
  store.promoCodes.unshift(promo);
  return {
    status: 201,
    body: { success: true, promo: { ...promo, productTitle } },
  };
}

export function deleteVendorPromoInStore(
  store: StoreState,
  sellerId: string,
  promoId: string
): { status: number; body: Record<string, unknown> } {
  const before = store.promoCodes.length;
  store.promoCodes = store.promoCodes.filter((p) => !(p.id === promoId && p.sellerId === sellerId));
  if (store.promoCodes.length === before) {
    return { status: 404, body: { error: 'Promo code not found' } };
  }
  return { status: 200, body: { success: true, id: promoId } };
}

export function createPaymentInStore(
  store: StoreState,
  input: {
    product_id?: string;
    buyer_email?: string;
    pay_currency?: string;
    tier_id?: string;
    promo_code?: string;
  }
): { status: number; body: Record<string, unknown> } {
  runPlanLifecycleSweep(store);
  const product = store.products.find(
    (p) => (p.id === input.product_id || p.slug === input.product_id) && (p.status || 'published') === 'published'
  );
  if (!product) {
    return { status: 404, body: { error: 'Product not found in database' } };
  }

  const buyerEmail = String(input.buyer_email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(buyerEmail)) {
    return { status: 400, body: { error: 'Valid buyer_email is required' } };
  }

  const rawPayCurrency = String(input.pay_currency || '').trim().toLowerCase();
  const payCurrency = ALLOWED_PAY_CURRENCIES.has(rawPayCurrency) ? rawPayCurrency : undefined;

  const selectedTier =
    input.tier_id && Array.isArray(product.licenseTiers)
      ? product.licenseTiers.find((t) => t.id === input.tier_id)
      : undefined;

  const baseCents = usdToCents(selectedTier ? selectedTier.priceUSD : product.priceUSD);
  let totalCents = baseCents;
  let appliedPromo: PromoCodeInternal | null = null;
  let discountCents = 0;

  if (typeof input.promo_code === 'string' && input.promo_code.trim()) {
    const promoCheck = resolvePromoDiscountInStore(
      store,
      product.vendorId,
      product.id,
      input.promo_code,
      baseCents
    );
    if (!promoCheck.ok) {
      return { status: promoCheck.status, body: { error: promoCheck.error } };
    }
    appliedPromo = promoCheck.promo;
    discountCents = promoCheck.discountCents;
    totalCents = promoCheck.finalCents;
    appliedPromo.usesCount += 1;
  }

  const orderId = `ORDER-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  const invoiceId = `${Math.floor(5000000000 + Math.random() * 900000000)}`;
  const accessToken = crypto.randomUUID();

  const vendorStore =
    (product.storeId ? store.stores.get(product.storeId) : undefined) ||
    findStoreByOwner(store, product.vendorId);
  const seller = store.sellers.get(product.vendorId);
  const isDirectMerchant = Boolean(
    seller &&
      isSellerProActive(seller) &&
      vendorStore &&
      vendorStore.apiKeyRaw &&
      vendorStore.apiKeyRaw.trim().length > 0 &&
      (vendorStore.gateway === 'nowpayments' ||
        vendorStore.gateway === 'cryptomus' ||
        vendorStore.gateway === 'walletconnect')
  );

  const paymentMode: 'platform_escrow' | 'merchant_direct' = isDirectMerchant
    ? 'merchant_direct'
    : 'platform_escrow';
  const platformFeePct = isDirectMerchant ? 0 : 5;
  const sellerShareCents = isDirectMerchant ? totalCents : Math.round(totalCents * 0.95);
  const platformShareCents = totalCents - sellerShareCents;

  const tx: TransactionRecord = {
    id: invoiceId,
    orderId,
    accessToken,
    productId: product.id,
    sellerId: product.vendorId,
    storeId: vendorStore?.id,
    buyerEmail,
    totalCents,
    sellerShareCents,
    platformShareCents,
    paymentMode,
    platformFeePct,
    payCurrency,
    tierName: selectedTier?.name,
    promoCode: appliedPromo?.code,
    discountCents,
    status: 'waiting',
    createdAt: new Date().toISOString(),
  };

  store.transactions.set(tx.orderId, tx);

  return {
    status: 200,
    body: {
      order_id: orderId,
      invoice_id: invoiceId,
      access_token: accessToken,
      invoice_url: `/purchases?order_id=${encodeURIComponent(orderId)}&token=${encodeURIComponent(accessToken)}&sandbox=1`,
      amount: centsToUsd(totalCents),
      pay_currency: payCurrency || null,
      tier_name: selectedTier?.name || null,
      promo_code: appliedPromo?.code || null,
      discount_usd: centsToUsd(discountCents),
      payment_mode: paymentMode,
      platform_fee_pct: platformFeePct,
      gateway: vendorStore?.gateway || 'nowpayments',
    },
  };
}

export function findTransaction(store: StoreState, idOrOrderId: string): TransactionRecord | undefined {
  if (store.transactions.has(idOrOrderId)) {
    return store.transactions.get(idOrOrderId);
  }
  for (const tx of store.transactions.values()) {
    if (tx.id === idOrOrderId || tx.orderId === idOrOrderId || tx.downloadToken === idOrOrderId) {
      return tx;
    }
  }
  return undefined;
}

export function settleTransaction(
  store: StoreState,
  idOrOrderId: string,
  nextStatus: 'confirming' | 'sending' | 'partially_paid' | 'finished' | 'confirmed' | 'expired' | 'failed'
): { status: number; body: Record<string, unknown> } {
  const tx = findTransaction(store, idOrOrderId);
  if (!tx) {
    return { status: 404, body: { error: 'Order not found' } };
  }

  const product = store.products.find((p) => p.id === tx.productId);

  if (nextStatus === 'confirming' || nextStatus === 'sending' || nextStatus === 'partially_paid') {
    if (tx.status !== 'finished' && tx.status !== 'expired' && tx.status !== 'failed') {
      tx.status = nextStatus;
    }
    return {
      status: 200,
      body: { success: true, order_id: tx.orderId, status: tx.status },
    };
  }

  if (nextStatus === 'expired' || nextStatus === 'failed') {
    if (tx.status !== 'finished' && tx.status !== 'expired' && tx.status !== 'failed') {
      tx.status = nextStatus;
    }
    return {
      status: 200,
      body: {
        success: true,
        order_id: tx.orderId,
        status: tx.status,
      },
    };
  }

  if (tx.status !== 'finished') {
    const seg = () => crypto.randomBytes(2).toString('hex').toUpperCase();
    const needsLicenseKey =
      !product || product.deliveryType === 'license_key' || product.deliveryType === 'both';

    tx.status = 'finished';
    tx.paidAt = new Date().toISOString();
    tx.txHash = `0x${crypto.randomBytes(16).toString('hex')}`;

    let assignedMaxActivations = 3;
    if (needsLicenseKey && product) {
      const poolRow = store.licenseKeyPool.find(
        (kp) => kp.productId === product.id && kp.status === 'available'
      );
      if (poolRow) {
        poolRow.status = 'assigned';
        poolRow.assignedOrderId = tx.orderId;
        poolRow.assignedAt = tx.paidAt;
        tx.licenseKey = poolRow.licenseKey;
        assignedMaxActivations = poolRow.maxActivations;
      } else {
        tx.licenseKey = `KEY-${seg()}-${seg()}-${seg()}`;
      }
    } else if (needsLicenseKey) {
      tx.licenseKey = `KEY-${seg()}-${seg()}-${seg()}`;
    } else {
      tx.licenseKey = undefined;
    }

    tx.downloadToken =
      !product || product.deliveryType !== 'license_key'
        ? `dl_${crypto.randomBytes(8).toString('hex')}`
        : undefined;

    if (tx.licenseKey && product) {
      store.licenseKeys.set(`${product.id}:${tx.licenseKey}`, {
        id: `lic_${crypto.randomBytes(5).toString('hex')}`,
        licenseKey: tx.licenseKey,
        productId: product.id,
        orderId: tx.orderId,
        buyerEmail: tx.buyerEmail,
        status: 'active',
        activationsCount: 0,
        maxActivations: assignedMaxActivations,
        createdAt: tx.paidAt,
      });
    }

    if (tx.paymentMode !== 'merchant_direct') {
      const seller = store.sellers.get(tx.sellerId);
      if (seller) {
        seller.balanceCents += tx.sellerShareCents;
      }
    }
  }

  return {
    status: 200,
    body: {
      success: true,
      order_id: tx.orderId,
      status: 'finished',
      payment_mode: tx.paymentMode || 'platform_escrow',
      license_key: tx.licenseKey || null,
      download_url: tx.downloadToken ? `/api/downloads/${tx.downloadToken}` : null,
    },
  };
}

export function verifyLicenseKeyInStore(
  store: StoreState,
  input: { product_id?: string; license_key?: string; increment_activation?: boolean }
): { status: number; body: Record<string, unknown> } {
  const productId = String(input.product_id || '').trim();
  const licenseKey = String(input.license_key || '').trim();
  if (!productId || !licenseKey) {
    return { status: 400, body: { valid: false, error: 'product_id and license_key are required' } };
  }

  const record = store.licenseKeys.get(`${productId}:${licenseKey}`);
  if (!record) {
    return { status: 404, body: { valid: false, error: 'License key not found for this product' } };
  }

  if (record.status !== 'active') {
    return {
      status: 200,
      body: { valid: false, status: record.status, error: `License key is ${record.status}` },
    };
  }

  if (input.increment_activation) {
    if (record.activationsCount >= record.maxActivations) {
      return {
        status: 200,
        body: {
          valid: false,
          status: record.status,
          activationsCount: record.activationsCount,
          maxActivations: record.maxActivations,
          error: 'Maximum activation limit reached',
        },
      };
    }
    record.activationsCount += 1;
  }

  return {
    status: 200,
    body: {
      valid: true,
      status: record.status,
      productId: record.productId,
      orderId: record.orderId,
      activationsCount: record.activationsCount,
      maxActivations: record.maxActivations,
    },
  };
}

export function createReviewInStore(
  store: StoreState,
  buyerEmailRaw: string,
  input: { product_id?: string; order_id?: string; rating?: number; comment?: string }
): { status: number; body: Record<string, unknown> } {
  const buyerEmail = buyerEmailRaw.trim().toLowerCase();
  const productId = String(input.product_id || '').trim();
  const orderId = input.order_id ? String(input.order_id).trim() : undefined;
  const rating = Number(input.rating);
  const comment = String(input.comment || '').trim();

  if (!productId || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { status: 400, body: { error: 'product_id and integer rating (1-5) are required' } };
  }
  if (comment.length < 5 || comment.length > 1000) {
    return { status: 400, body: { error: 'Review comment must be between 5 and 1000 characters' } };
  }

  let matchedTx: TransactionRecord | undefined;
  for (const tx of store.transactions.values()) {
    if (tx.productId !== productId || tx.buyerEmail !== buyerEmail || tx.status !== 'finished') {
      continue;
    }
    if (orderId && tx.orderId !== orderId) continue;
    const alreadyReviewed = store.reviews.some((r) => r.orderId === tx.orderId);
    if (orderId && alreadyReviewed) {
      return { status: 409, body: { error: 'You have already reviewed this purchase' } };
    }
    if (!alreadyReviewed) {
      matchedTx = tx;
      break;
    }
  }

  if (!matchedTx) {
    return {
      status: 403,
      body: { error: 'Verified purchase required: no eligible completed order found for this product' },
    };
  }

  const review: ReviewInternal = {
    id: `rev_${crypto.randomBytes(5).toString('hex')}`,
    productId,
    orderId: matchedTx.orderId,
    buyerEmail,
    rating,
    comment,
    createdAt: new Date().toISOString(),
  };
  store.reviews.unshift(review);

  return {
    status: 201,
    body: {
      success: true,
      review: {
        id: review.id,
        productId: review.productId,
        reviewerName: maskEmail(buyerEmail),
        rating: review.rating,
        comment: review.comment,
        verifiedPurchase: true,
        createdAt: review.createdAt,
      },
    },
  };
}

export function createReportInStore(
  store: StoreState,
  input: { product_id?: string; reason?: string; details?: string; reporter_email?: string }
): { status: number; body: Record<string, unknown> } {
  const productId = String(input.product_id || '').trim();
  const reason = String(input.reason || '').trim();
  const details = String(input.details || '').trim();
  const reporterEmail = String(input.reporter_email || '').trim().toLowerCase();

  if (!productId || reason.length < 3) {
    return { status: 400, body: { error: 'product_id and reason are required' } };
  }
  if (!EMAIL_RE.test(reporterEmail)) {
    return { status: 400, body: { error: 'Valid reporter_email is required' } };
  }
  const prod = store.products.find((p) => p.id === productId);
  if (!prod) {
    return { status: 404, body: { error: 'Product not found' } };
  }

  const id = `rep_${crypto.randomBytes(5).toString('hex')}`;
  store.reports.unshift({
    id,
    productId,
    reporterEmail,
    reason: reason.slice(0, 120),
    details: details.slice(0, 1000),
    status: 'open',
    createdAt: new Date().toISOString(),
  });

  return { status: 201, body: { success: true, id } };
}

export function recreateOrderInvoiceInStore(
  store: StoreState,
  orderId: string,
  requester: { token?: string; email?: string; payCurrency?: string }
): { status: number; body: Record<string, unknown> } {
  const tx = findTransaction(store, orderId);
  if (!tx) return { status: 404, body: { error: 'Order not found' } };

  const hasValidToken = Boolean(requester.token && requester.token === tx.accessToken);
  const hasBuyerAuth = Boolean(
    requester.email && requester.email.toLowerCase() === tx.buyerEmail.toLowerCase()
  );
  if (!hasValidToken && !hasBuyerAuth) {
    return { status: 403, body: { error: 'Forbidden: valid access token or buyer authentication required' } };
  }

  if (!['expired', 'partially_paid', 'failed', 'waiting'].includes(tx.status)) {
    return { status: 409, body: { error: `Cannot recreate invoice for order in status "${tx.status}"` } };
  }

  const nextPay = String(requester.payCurrency || tx.payCurrency || '').trim().toLowerCase();
  if (nextPay && ALLOWED_PAY_CURRENCIES.has(nextPay)) {
    tx.payCurrency = nextPay;
  }
  tx.id = `${Math.floor(5000000000 + Math.random() * 900000000)}`;
  tx.status = 'waiting';

  return {
    status: 200,
    body: {
      success: true,
      order_id: tx.orderId,
      invoice_id: tx.id,
      invoice_url: `/purchases?order_id=${encodeURIComponent(tx.orderId)}&token=${encodeURIComponent(tx.accessToken)}&sandbox=1`,
      status: 'waiting',
      amount: centsToUsd(tx.totalCents),
      pay_currency: tx.payCurrency || null,
    },
  };
}

export function createOrderDisputeInStore(
  store: StoreState,
  orderId: string,
  requester: { token?: string; email?: string; reason?: string; details?: string }
): { status: number; body: Record<string, unknown> } {
  const tx = findTransaction(store, orderId);
  if (!tx) return { status: 404, body: { error: 'Order not found' } };

  const hasValidToken = Boolean(requester.token && requester.token === tx.accessToken);
  const hasBuyerAuth = Boolean(
    requester.email && requester.email.toLowerCase() === tx.buyerEmail.toLowerCase()
  );
  if (!hasValidToken && !hasBuyerAuth) {
    return { status: 403, body: { error: 'Forbidden: valid access token or buyer authentication required' } };
  }

  const reason = String(requester.reason || '').trim();
  const details = String(requester.details || '').trim();
  if (reason.length < 3) {
    return { status: 400, body: { error: 'Dispute reason is required (min 3 characters)' } };
  }

  const id = `rep_${crypto.randomBytes(5).toString('hex')}`;
  store.reports.unshift({
    id,
    productId: tx.productId,
    orderId: tx.orderId,
    reporterEmail: tx.buyerEmail,
    reason: reason.slice(0, 120),
    details: details.slice(0, 1000),
    status: 'open',
    createdAt: new Date().toISOString(),
  });
  return { status: 201, body: { success: true, id, orderId: tx.orderId, status: 'open' } };
}

export function getVendorProductKeysInStore(
  store: StoreState,
  productId: string,
  sellerId: string
): { status: number; body: Record<string, unknown> } {
  const prod = store.products.find((p) => p.id === productId && p.vendorId === sellerId);
  if (!prod) return { status: 404, body: { error: 'Product not found' } };

  const pool: LicenseKeyPoolItem[] = store.licenseKeyPool
    .filter((k) => k.productId === productId)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, 200)
    .map((k) => ({
      id: k.id,
      licenseKey: k.licenseKey,
      status: k.status,
      assignedOrderId: k.assignedOrderId,
      maxActivations: k.maxActivations,
      createdAt: k.createdAt,
      assignedAt: k.assignedAt,
    }));

  const issued: IssuedLicenseKeyItem[] = [];
  for (const k of store.licenseKeys.values()) {
    if (k.productId !== productId) continue;
    issued.push({
      id: k.id,
      licenseKey: k.licenseKey,
      orderId: k.orderId,
      buyerEmailMasked: maskEmail(k.buyerEmail),
      status: k.status,
      activationsCount: k.activationsCount,
      maxActivations: k.maxActivations,
      createdAt: k.createdAt,
    });
  }
  issued.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  return {
    status: 200,
    body: {
      productId: prod.id,
      productTitle: prod.title,
      pool,
      issued: issued.slice(0, 200),
    },
  };
}

export function importVendorProductKeysInStore(
  store: StoreState,
  productId: string,
  sellerId: string,
  input: { keys?: string[] | string; maxActivations?: number }
): { status: number; body: Record<string, unknown> } {
  const prod = store.products.find(
    (p) => p.id === productId && p.vendorId === sellerId && p.status !== 'archived'
  );
  if (!prod) return { status: 404, body: { error: 'Product not found' } };

  const maxActRaw = Number(input.maxActivations || 3);
  const maxActivations = Number.isInteger(maxActRaw) && maxActRaw > 0 && maxActRaw <= 100 ? maxActRaw : 3;
  const rawList = Array.isArray(input.keys)
    ? input.keys
    : String(input.keys || '').split(/[\r\n,]+/);
  const uniqueKeys = [...new Set(rawList.map((k) => String(k || '').trim()).filter((k) => k.length >= 4 && k.length <= 128))];
  if (uniqueKeys.length === 0) {
    return { status: 400, body: { error: 'Provide at least one valid license key (4-128 chars)' } };
  }
  if (uniqueKeys.length > 500) {
    return { status: 400, body: { error: 'Import at most 500 keys per request' } };
  }

  let importedCount = 0;
  for (const keyStr of uniqueKeys) {
    const exists = store.licenseKeyPool.some((kp) => kp.licenseKey === keyStr);
    if (!exists) {
      store.licenseKeyPool.push({
        id: `kp_${crypto.randomBytes(6).toString('hex')}`,
        productId,
        licenseKey: keyStr,
        status: 'available',
        assignedOrderId: null,
        maxActivations,
        createdAt: new Date().toISOString(),
        assignedAt: null,
      });
      importedCount += 1;
    }
  }

  const totalAvailable = store.licenseKeyPool.filter(
    (kp) => kp.productId === productId && kp.status === 'available'
  ).length;

  return {
    status: 201,
    body: {
      success: true,
      importedCount,
      skippedDuplicates: uniqueKeys.length - importedCount,
      totalAvailable,
    },
  };
}

export function revokeVendorKeyInStore(
  store: StoreState,
  keyId: string,
  sellerId: string
): { status: number; body: Record<string, unknown> } {
  let licenseKey: string | null = null;
  for (const kp of store.licenseKeyPool) {
    if (kp.id === keyId) {
      const prod = store.products.find((p) => p.id === kp.productId);
      if (prod?.vendorId === sellerId) {
        licenseKey = kp.licenseKey;
        break;
      }
    }
  }
  if (!licenseKey) {
    for (const lk of store.licenseKeys.values()) {
      if (lk.id === keyId) {
        const prod = store.products.find((p) => p.id === lk.productId);
        if (prod?.vendorId === sellerId) {
          licenseKey = lk.licenseKey;
          break;
        }
      }
    }
  }
  if (!licenseKey) return { status: 404, body: { error: 'License key not found' } };

  for (const kp of store.licenseKeyPool) {
    if (kp.licenseKey === licenseKey) kp.status = 'revoked';
  }
  for (const lk of store.licenseKeys.values()) {
    if (lk.licenseKey === licenseKey) lk.status = 'revoked';
  }
  return { status: 200, body: { success: true, id: keyId, licenseKey, status: 'revoked' } };
}

export function resetVendorKeyActivationsInStore(
  store: StoreState,
  keyId: string,
  sellerId: string
): { status: number; body: Record<string, unknown> } {
  for (const lk of store.licenseKeys.values()) {
    if (lk.id === keyId) {
      const prod = store.products.find((p) => p.id === lk.productId);
      if (prod?.vendorId === sellerId) {
        lk.activationsCount = 0;
        return {
          status: 200,
          body: { success: true, id: lk.id, licenseKey: lk.licenseKey, activationsCount: 0 },
        };
      }
    }
  }
  return { status: 404, body: { error: 'Issued license key not found' } };
}

function pushAdminAuditLog(
  store: StoreState,
  adminId: string,
  action: string,
  targetType: string,
  targetId: string,
  details: Record<string, unknown> | null = null
) {
  store.adminAuditLogs.unshift({
    id: `aud_${crypto.randomUUID().slice(0, 12)}`,
    adminId,
    action,
    targetType,
    targetId,
    details,
    createdAt: new Date().toISOString(),
  });
  if (store.adminAuditLogs.length > 200) store.adminAuditLogs.length = 200;
}

export function recordMonitoringEventInStore(
  store: StoreState,
  kind: string,
  severity: string,
  route: string | null,
  message: string,
  meta: Record<string, unknown> | null = null
) {
  store.monitoringEvents.unshift({
    id: `mon_${crypto.randomUUID().slice(0, 12)}`,
    kind,
    severity,
    route,
    message,
    meta,
    createdAt: new Date().toISOString(),
  });
  if (store.monitoringEvents.length > 200) store.monitoringEvents.length = 200;
}

export function moderateProductInStore(
  store: StoreState,
  productId: string,
  action: string,
  reason?: string,
  adminId = 'admin'
): { status: number; body: Record<string, unknown> } {
  const act = action.trim().toLowerCase();
  if (act !== 'approve' && act !== 'reject') {
    return { status: 400, body: { error: 'action must be "approve" or "reject"' } };
  }
  const prod = store.products.find((p) => p.id === productId && p.status !== 'archived');
  if (!prod) {
    return { status: 404, body: { error: 'Product not found' } };
  }

  prod.status = act === 'approve' ? 'published' : 'rejected';
  prod.rejectionReason =
    act === 'reject' ? (reason || '').trim() || 'Does not meet marketplace guidelines' : undefined;

  pushAdminAuditLog(store, adminId, `product.${act}`, 'product', productId, {
    status: prod.status,
    rejectionReason: prod.rejectionReason || null,
  });

  return {
    status: 200,
    body: {
      success: true,
      id: prod.id,
      status: prod.status,
      rejectionReason: prod.rejectionReason || null,
    },
  };
}

export function setSellerTrustInStore(
  store: StoreState,
  sellerId: string,
  isTrusted: boolean,
  adminId = 'admin'
): { status: number; body: Record<string, unknown> } {
  const seller = store.sellers.get(sellerId);
  if (!seller) {
    return { status: 404, body: { error: 'Seller not found' } };
  }
  seller.isTrusted = Boolean(isTrusted);
  pushAdminAuditLog(store, adminId, 'seller.trust', 'seller', sellerId, {
    isTrusted: seller.isTrusted,
  });
  return {
    status: 200,
    body: { success: true, sellerId, isTrusted: seller.isTrusted },
  };
}

export function resolveReportInStore(
  store: StoreState,
  reportId: string,
  status: string,
  resolutionNotes?: string,
  adminId = 'admin'
): { status: number; body: Record<string, unknown> } {
  if (status !== 'resolved' && status !== 'dismissed') {
    return { status: 400, body: { error: 'status must be "resolved" or "dismissed"' } };
  }
  const rep = store.reports.find((r) => r.id === reportId);
  if (!rep) {
    return { status: 404, body: { error: 'Report not found' } };
  }
  rep.status = status;
  if (typeof resolutionNotes === 'string' && resolutionNotes.trim()) {
    rep.resolutionNotes = resolutionNotes.trim().slice(0, 1000);
  }
  pushAdminAuditLog(store, adminId, `report.${status}`, 'report', reportId, {
    status: rep.status,
    resolutionNotes: rep.resolutionNotes || null,
  });
  return {
    status: 200,
    body: {
      success: true,
      id: rep.id,
      status: rep.status,
      resolutionNotes: rep.resolutionNotes || null,
    },
  };
}

export function resolveOrderInStore(
  store: StoreState,
  orderId: string,
  action: string,
  note?: string,
  adminId = 'admin'
): { status: number; body: Record<string, unknown> } {
  const act = action.trim().toLowerCase();
  if (!['mark_finished', 'mark_failed', 'refund'].includes(act)) {
    return { status: 400, body: { error: 'action must be "mark_finished", "mark_failed", or "refund"' } };
  }
  const tx = [...store.transactions.values()].find((t) => t.orderId === orderId);
  if (!tx) {
    return { status: 404, body: { error: 'Order not found' } };
  }
  const prevStatus = tx.status;
  if (act === 'mark_finished') {
    if (tx.status !== 'finished') {
      settleTransaction(store, tx, 'finished', tx.payCurrency || 'manual');
    }
  } else {
    const wasFinishedEscrow =
      tx.status === 'finished' && tx.paymentMode !== 'merchant_direct' && tx.sellerShareCents > 0;
    tx.status = 'failed';
    if (wasFinishedEscrow) {
      const seller = store.sellers.get(tx.sellerId);
      if (seller) {
        seller.balanceCents = Math.max(0, seller.balanceCents - tx.sellerShareCents);
      }
    }
  }
  pushAdminAuditLog(store, adminId, `order.${act}`, 'order', orderId, {
    previousStatus: prevStatus,
    nextStatus: tx.status,
    note: note || null,
  });
  return { status: 200, body: { success: true, orderId, status: tx.status } };
}

export function resolveWithdrawalInStore(
  store: StoreState,
  withdrawalId: string,
  action: string,
  options: { batchId?: string; note?: string; adminId?: string } = {}
): { status: number; body: Record<string, unknown> } {
  const act = action.trim().toLowerCase();
  if (!['complete', 'mark_processing', 'fail_refund'].includes(act)) {
    return {
      status: 400,
      body: { error: 'action must be "complete", "mark_processing", or "fail_refund"' },
    };
  }
  const w = store.withdrawals.find((item) => item.id === withdrawalId);
  if (!w) {
    return { status: 404, body: { error: 'Withdrawal not found' } };
  }
  const prevStatus = w.status;
  if (act === 'complete') {
    w.status = 'completed';
    if (options.batchId) w.batchId = options.batchId;
  } else if (act === 'mark_processing') {
    w.status = 'processing';
    if (options.batchId) w.batchId = options.batchId;
  } else {
    if (w.status === 'failed' || w.status === 'completed') {
      return { status: 409, body: { error: `Cannot refund withdrawal already in status "${w.status}"` } };
    }
    w.status = 'failed';
    const seller = store.sellers.get(w.sellerId);
    if (seller) {
      seller.balanceCents += usdToCents(w.amountUSD);
    }
  }
  pushAdminAuditLog(store, options.adminId || 'admin', `withdrawal.${act}`, 'withdrawal', withdrawalId, {
    previousStatus: prevStatus,
    nextStatus: w.status,
    note: options.note || null,
  });
  return { status: 200, body: { success: true, id: w.id, status: w.status, batchId: w.batchId } };
}

export function getAdminMonitoringFromStore(store: StoreState): {
  summary: AdminMonitoringSummary;
  recentEvents: MonitoringEventRecord[];
  auditLogs: AdminAuditLogRecord[];
} {
  const sinceMs = Date.now() - 24 * 3600_000;
  let http5xx24h = 0;
  let emailFailures24h = 0;
  for (const ev of store.monitoringEvents) {
    if (Date.parse(ev.createdAt) >= sinceMs) {
      if (ev.kind === 'http_5xx') http5xx24h += 1;
      if (ev.kind === 'email_failure') emailFailures24h += 1;
    }
  }
  let totalOrders24h = 0;
  let problemOrders24h = 0;
  for (const tx of store.transactions.values()) {
    if (Date.parse(tx.createdAt) >= sinceMs) {
      totalOrders24h += 1;
      if (tx.status === 'expired' || tx.status === 'partially_paid') {
        problemOrders24h += 1;
      }
    }
  }
  const stuckWithdrawals = store.withdrawals.filter(
    (w) => w.status === 'creating' || w.status === 'pending_verification'
  ).length;
  const expiredOrPartialPct24h =
    totalOrders24h > 0 ? Math.round((problemOrders24h / totalOrders24h) * 1000) / 10 : 0;

  return {
    summary: {
      http5xx24h,
      emailFailures24h,
      totalOrders24h,
      problemOrders24h,
      expiredOrPartialPct24h,
      stuckWithdrawals,
    },
    recentEvents: store.monitoringEvents.slice(0, 30),
    auditLogs: store.adminAuditLogs.slice(0, 30),
  };
}

export function getAdminOverviewFromStore(store: StoreState): AdminOverviewData {
  let finishedOrders = 0;
  let platformShareCents = 0;
  for (const tx of store.transactions.values()) {
    if (tx.status === 'finished') {
      finishedOrders += 1;
      platformShareCents += tx.platformShareCents;
    }
  }

  const activeProducts = store.products.filter((p) => p.status !== 'archived');
  const pendingReviewCount = activeProducts.filter((p) => p.status === 'pending_review').length;
  const openReportsCount = store.reports.filter((r) => r.status === 'open').length;

  const moderationQueue = [...activeProducts]
    .sort((a, b) => {
      const rank = (s?: ProductStatus) => (s === 'pending_review' ? 0 : s === 'rejected' ? 1 : 2);
      return rank(a.status) - rank(b.status);
    })
    .slice(0, 50)
    .map((p) => hydrateProductStats(store, p, true));

  const sellers = [...store.sellers.values()].map((s) => ({
    id: s.id,
    email: store.users.get(s.id)?.email || '',
    displayName: s.displayName,
    walletAddress: s.walletAddress,
    balanceUSD: centsToUsd(s.balanceCents),
    isTrusted: s.isTrusted,
    productCount: activeProducts.filter((p) => p.vendorId === s.id).length,
    createdAt: s.createdAt,
  }));

  const orders = [...store.transactions.values()]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 30)
    .map((tx) => {
      const prod = store.products.find((p) => p.id === tx.productId);
      return {
        id: tx.orderId,
        productId: tx.productId,
        productTitle: prod?.title || 'Digital Asset',
        buyerEmailMasked: maskEmail(tx.buyerEmail),
        totalUSD: centsToUsd(tx.totalCents),
        status: tx.status,
        payCurrency: tx.payCurrency || null,
        paymentMode: tx.paymentMode || 'platform_escrow',
        createdAt: tx.createdAt,
      };
    });

  const pendingWithdrawals = store.withdrawals
    .filter((w) => w.status === 'creating' || w.status === 'pending_verification' || w.status === 'processing')
    .map((w) => ({
      id: w.id,
      sellerId: w.sellerId,
      sellerName: store.sellers.get(w.sellerId)?.displayName || w.sellerId,
      amountUSD: w.amountUSD,
      walletAddress: w.walletAddress,
      batchId: w.batchId,
      status: w.status,
      createdAt: w.createdAt,
    }));

  const reports: ReportRecord[] = store.reports.map((r) => {
    const prod = store.products.find((p) => p.id === r.productId);
    return {
      id: r.id,
      productId: r.productId,
      productTitle: prod?.title || r.productId,
      orderId: r.orderId,
      reporterEmailMasked: maskEmail(r.reporterEmail),
      reason: r.reason,
      details: r.details,
      status: r.status,
      resolutionNotes: r.resolutionNotes,
      createdAt: r.createdAt,
    };
  });

  const monitoring = getAdminMonitoringFromStore(store);

  return {
    stats: {
      totalUsers: store.users.size,
      totalSellers: store.sellers.size,
      totalProducts: activeProducts.length,
      pendingReviewCount,
      finishedOrders,
      platformRevenueUSD: centsToUsd(platformShareCents),
      openReportsCount,
    },
    moderationQueue,
    sellers,
    orders,
    pendingWithdrawals,
    reports,
    monitoring: monitoring.summary,
    recentMonitoringEvents: monitoring.recentEvents,
    auditLogs: monitoring.auditLogs,
  };
}

export function getOrderVersionsInStore(
  store: StoreState,
  tx: TransactionRecord
): ProductVersionRecord[] {
  if (tx.status !== 'finished') return [];
  return store.productVersions
    .filter((v) => v.productId === tx.productId)
    .map((v) => ({
      id: v.id,
      version: v.version,
      fileName: v.fileName,
      fileSize: v.fileSize,
      changelogNote: v.changelogNote,
      createdAt: v.createdAt,
      downloadUrl: `/api/orders/${encodeURIComponent(tx.orderId)}/versions/${encodeURIComponent(v.id)}/download?token=${encodeURIComponent(tx.accessToken)}`,
    }));
}

export function toClientOrder(store: StoreState, tx: TransactionRecord, product?: Product): Order {
  const statusMap: Record<TransactionStatus, Order['status']> = {
    waiting: 'pending',
    confirming: 'confirming',
    confirmed: 'paid',
    sending: 'sending',
    partially_paid: 'partially_paid',
    finished: 'paid',
    expired: 'expired',
    failed: 'failed',
  };

  const review = store.reviews.find((r) => r.orderId === tx.orderId);
  const dispute = store.reports.find((r) => r.orderId === tx.orderId);
  const versions = getOrderVersionsInStore(store, tx);

  return {
    id: tx.orderId,
    buyerEmail: tx.buyerEmail,
    buyerName: tx.buyerEmail,
    productId: tx.productId,
    productTitle: product?.title || 'Digital Asset',
    productCategory: product?.category || 'Scripts & Code',
    productVersion: product?.version || 'v1.0.0',
    deliveryType: product?.deliveryType || 'both',
    priceUSD: centsToUsd(tx.totalCents),
    tierName: tx.tierName,
    promoCode: tx.promoCode,
    discountUSD: tx.discountCents ? centsToUsd(tx.discountCents) : undefined,
    status: statusMap[tx.status],
    accessToken: tx.accessToken,
    hasReviewed: Boolean(review),
    reviewRating: review?.rating,
    dispute: dispute
      ? {
          status: dispute.status,
          reason: dispute.reason,
          resolutionNotes: dispute.resolutionNotes,
        }
      : undefined,
    versions: versions.length > 0 ? versions : undefined,
    paymentMeta: {
      trackId: tx.id,
      cryptoCurrency: (tx.payCurrency || 'CRYPTO').toUpperCase(),
      paymentMode: tx.paymentMode || 'platform_escrow',
      platformFeePct: tx.platformFeePct ?? 5,
    },
    secureDelivery:
      tx.status === 'finished'
        ? {
            downloadUrl:
              product?.deliveryType !== 'license_key' && tx.downloadToken
                ? `/api/downloads/${tx.downloadToken}`
                : undefined,
            downloadToken: tx.downloadToken,
            downloadExpiresAt: Date.now() + 900 * 1000,
            downloadCount: 0,
            maxDownloads: 99,
            licenseKey: tx.licenseKey,
            fileName: product?.fileInfo.fileName || 'package.zip',
          }
        : undefined,
    createdAt: tx.createdAt,
    paidAt: tx.paidAt,
  };
}

function formatCsvCell(val: unknown): string {
  const raw = val === null || val === undefined ? '' : String(val);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function getVendorOrdersCsvInStore(store: StoreState, sellerId: string): string {
  const sellerTxs = [...store.transactions.values()]
    .filter((tx) => tx.sellerId === sellerId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const header = [
    'order_id',
    'created_at',
    'paid_at',
    'product_id',
    'product_title',
    'tier_name',
    'promo_code',
    'discount_usd',
    'total_usd',
    'seller_share_usd',
    'payment_mode',
    'status',
    'pay_currency',
    'buyer_email_masked',
  ];
  const rows = [header.join(',')];
  for (const tx of sellerTxs) {
    const prod = store.products.find((p) => p.id === tx.productId);
    rows.push(
      [
        formatCsvCell(tx.orderId),
        formatCsvCell(tx.createdAt),
        formatCsvCell(tx.paidAt || ''),
        formatCsvCell(tx.productId),
        formatCsvCell(prod?.title || 'Digital Asset'),
        formatCsvCell(tx.tierName || ''),
        formatCsvCell(tx.promoCode || ''),
        formatCsvCell(centsToUsd(tx.discountCents || 0).toFixed(2)),
        formatCsvCell(centsToUsd(tx.totalCents).toFixed(2)),
        formatCsvCell(centsToUsd(tx.sellerShareCents).toFixed(2)),
        formatCsvCell(tx.paymentMode || 'platform_escrow'),
        formatCsvCell(tx.status),
        formatCsvCell(tx.payCurrency ? tx.payCurrency.toUpperCase() : ''),
        formatCsvCell(maskEmail(tx.buyerEmail)),
      ].join(',')
    );
  }
  return rows.join('\r\n');
}

export function getVendorProductsFromStore(store: StoreState, sellerId: string): Product[] {
  return store.products
    .filter((p) => p.vendorId === sellerId && p.status !== 'archived')
    .map((p) => hydrateProductStats(store, p, true));
}

export function getVendorStatsFromStore(store: StoreState, seller: SellerInternal) {
  enforceSellerPlanLifecycle(store, seller.id);
  syncSellerCreditBatches(store, seller.id);
  const vendorProducts = getVendorProductsFromStore(store, seller.id);
  let totalSalesCount = 0;
  let grossCents = 0;
  let netCents = 0;
  const sellerTxs: TransactionRecord[] = [];

  for (const tx of store.transactions.values()) {
    if (tx.sellerId === seller.id) {
      sellerTxs.push(tx);
      if (tx.status === 'finished') {
        totalSalesCount += 1;
        grossCents += tx.totalCents;
        netCents += tx.sellerShareCents;
      }
    }
  }

  sellerTxs.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const recentOrders: VendorRecentOrder[] = sellerTxs.slice(0, 25).map((tx) => {
    const prod = store.products.find((p) => p.id === tx.productId);
    return {
      id: tx.orderId,
      productId: tx.productId,
      productTitle: prod?.title || 'Digital Asset',
      totalUSD: centsToUsd(tx.totalCents),
      sellerShareUSD: centsToUsd(tx.sellerShareCents),
      paymentMode: tx.paymentMode || 'platform_escrow',
      platformFeePct: tx.platformFeePct ?? 5,
      status: tx.status,
      payCurrency: tx.payCurrency ? tx.payCurrency.toUpperCase() : null,
      buyerEmailMasked: maskEmail(tx.buyerEmail),
      createdAt: tx.createdAt,
      paidAt: tx.paidAt || null,
    };
  });

  const storageUsedBytes = getSellerStorageUsageBytes(store, seller.id);
  const storageQuotaBytes = getSellerStorageQuotaBytes(seller);
  const creditLedger = store.creditLedger.filter((e) => e.sellerId === seller.id).slice(0, 50);
  const pendingBillingInvoices: BillingInvoiceRecord[] = [...store.billingInvoices.values()]
    .filter((inv) => inv.sellerId === seller.id && inv.status === 'pending')
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .map(({ accessToken: _at, ...rest }) => ({
      ...rest,
      invoiceUrl: `/vendor?tab=payouts&billing_invoice=${encodeURIComponent(rest.id)}&sandbox=1`,
    }));

  return {
    sellerId: seller.id,
    displayName: seller.displayName,
    walletAddress: seller.walletAddress,
    isTrusted: seller.isTrusted,
    plan: seller.plan || 'free',
    planExpiresAt: seller.planExpiresAt || null,
    graceUntil: seller.graceUntil || null,
    creditsCents: seller.creditsCents || 0,
    creditsUSD: centsToUsd(seller.creditsCents || 0),
    extraStorageGb: seller.extraStorageGb || 0,
    storageUsedBytes,
    storageQuotaBytes,
    creditLedger,
    pendingBillingInvoices,
    totalProducts: vendorProducts.length,
    totalSalesCount,
    totalRevenueUSD: centsToUsd(grossCents),
    netEarningsUSD: centsToUsd(netCents),
    availableBalanceUSD: centsToUsd(seller.balanceCents),
    recentOrders,
    recentWithdrawals: store.withdrawals
      .filter((w) => w.sellerId === seller.id)
      .slice(0, 25)
      .map(({ sellerId: _sid, ...rest }) => rest),
  };
}

export function withdrawFromStore(
  store: StoreState,
  seller: SellerInternal,
  amountRaw: number,
  options?: { simulateVerifyFailure?: boolean; simulateCreateFailure?: boolean }
): { status: number; body: Record<string, unknown> } {
  if (!isValidCryptoWallet(seller.walletAddress || '')) {
    return { status: 400, body: { error: 'Configure a valid payout wallet address before withdrawing' } };
  }

  const amountCents = usdToCents(amountRaw);
  if (!Number.isFinite(amountCents) || amountCents < 500) {
    return { status: 400, body: { error: 'Minimum withdrawal is $5.00 USD' } };
  }
  if (seller.balanceCents < amountCents) {
    return { status: 400, body: { error: 'Insufficient funds' } };
  }

  seller.balanceCents -= amountCents;
  const withdrawal: WithdrawalInternal = {
    id: `wd_${crypto.randomBytes(4).toString('hex')}`,
    sellerId: seller.id,
    amountUSD: centsToUsd(amountCents),
    walletAddress: seller.walletAddress,
    batchId: null,
    status: 'creating',
    createdAt: new Date().toISOString(),
  };
  store.withdrawals.unshift(withdrawal);

  if (options?.simulateCreateFailure) {
    withdrawal.status = 'failed';
    seller.balanceCents += amountCents;
    return {
      status: 502,
      body: { error: 'Payout creation failed, funds restored', id: withdrawal.id },
    };
  }

  const batchId = `batch_${crypto.randomBytes(4).toString('hex')}`;
  withdrawal.batchId = batchId;
  withdrawal.status = 'pending_verification';

  if (options?.simulateVerifyFailure) {
    // Do NOT restore balance when batchId was already created!
    return {
      status: 502,
      body: {
        error: 'Payout batch created but verification is pending. Please retry verification.',
        id: withdrawal.id,
        batchId,
        status: 'pending_verification',
      },
    };
  }

  withdrawal.status = 'processing';
  return {
    status: 200,
    body: {
      success: true,
      id: withdrawal.id,
      batchId,
      status: 'processing',
      remainingBalanceUSD: centsToUsd(seller.balanceCents),
    },
  };
}

export function retryWithdrawVerifyInStore(
  store: StoreState,
  withdrawalId: string,
  requester: { sellerId?: string; isAdmin?: boolean }
): { status: number; body: Record<string, unknown> } {
  const w = store.withdrawals.find((item) => item.id === withdrawalId);
  if (!w) {
    return { status: 404, body: { error: 'Withdrawal not found' } };
  }
  if (!requester.isAdmin && w.sellerId !== requester.sellerId) {
    return { status: 403, body: { error: 'Forbidden' } };
  }
  if (w.status !== 'pending_verification' || !w.batchId) {
    return { status: 400, body: { error: 'Withdrawal is not awaiting verification' } };
  }
  w.status = 'processing';
  return {
    status: 200,
    body: { success: true, id: w.id, batchId: w.batchId, status: 'processing' },
  };
}

// ==========================================
// OAUTH, TELEGRAM, WEB3 WALLET, PASSWORD & TOTP 2FA
// ==========================================
function buildAuthSessionResponse(store: StoreState, user: UserInternal, jwtSecret: string) {
  enforceSellerPlanLifecycle(store, user.id);
  const seller = store.sellers.get(user.id) || null;
  const ownedStore = findStoreByOwner(store, user.id);
  const jwt = signJwt({ sub: user.id, email: user.email, role: user.role }, jwtSecret);
  return {
    token: jwt,
    user: formatAuthUser(user),
    seller: seller ? formatSellerProfile(seller, store) : null,
    store: ownedStore ? formatStoreRecord(ownedStore) : null,
  };
}

export function findOrCreateOAuthUserInStore(
  store: StoreState,
  input: {
    provider: 'google' | 'github' | 'discord';
    email: string;
    displayName?: string;
  },
  jwtSecret: string
): { status: number; body: Record<string, unknown> } {
  const email = String(input.email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(email)) {
    return { status: 400, body: { error: 'Verified provider email is required' } };
  }

  let user: UserInternal | undefined;
  for (const u of store.users.values()) {
    if (u.email && u.email.toLowerCase() === email) {
      user = u;
      break;
    }
  }

  if (!user) {
    const id = `usr_${crypto.randomBytes(6).toString('hex')}`;
    user = {
      id,
      email,
      oauthProviders: [input.provider],
      totpEnabled: false,
      role: 'buyer',
      displayName: (input.displayName || '').trim() || email.split('@')[0],
      createdAt: new Date().toISOString(),
    };
    store.users.set(id, user);
  } else {
    if (!user.oauthProviders.includes(input.provider)) {
      user.oauthProviders.push(input.provider);
    }
    if (!user.displayName && input.displayName) {
      user.displayName = input.displayName.trim();
    }
  }

  return { status: 200, body: buildAuthSessionResponse(store, user, jwtSecret) };
}

export async function loginWithTelegramInStore(
  store: StoreState,
  payload: Record<string, unknown>,
  botToken: string,
  jwtSecret: string,
  options?: { allowSandbox?: boolean }
): Promise<{ status: number; body: Record<string, unknown> }> {
  let telegramId = '';
  let displayName = '';

  if (botToken) {
    const verified = await verifyTelegramLogin(payload, botToken);
    if (!verified.ok || !verified.telegramId) {
      return { status: 401, body: { error: verified.error || 'Invalid Telegram login' } };
    }
    telegramId = verified.telegramId;
    displayName = verified.displayName || `tg_${telegramId}`;
  } else if (options?.allowSandbox) {
    telegramId = String(payload.id || '990011223').trim();
    const first = String(payload.first_name || 'Telegram').trim();
    const username = String(payload.username || 'sandbox_user').trim();
    displayName = first || `@${username}`;
  } else {
    return { status: 503, body: { error: 'TELEGRAM_BOT_TOKEN is not configured' } };
  }

  let user: UserInternal | undefined;
  for (const u of store.users.values()) {
    if (u.telegramId === telegramId) {
      user = u;
      break;
    }
  }

  if (!user) {
    const id = `usr_${crypto.randomBytes(6).toString('hex')}`;
    user = {
      id,
      email: null,
      telegramId,
      oauthProviders: ['telegram'],
      totpEnabled: false,
      role: 'buyer',
      displayName,
      createdAt: new Date().toISOString(),
    };
    store.users.set(id, user);
  } else if (!user.oauthProviders.includes('telegram')) {
    user.oauthProviders.push('telegram');
  }

  return { status: 200, body: buildAuthSessionResponse(store, user, jwtSecret) };
}

export function createWalletNonceInStore(
  store: StoreState,
  walletAddressRaw: string,
  domain = MARKETPLACE_DOMAIN
): { status: number; body: Record<string, unknown> } {
  const walletAddress = String(walletAddressRaw || '').trim();
  if (!/^0x[a-fA-F0-9]{40}$/.test(walletAddress)) {
    return { status: 400, body: { error: 'Valid EVM wallet address (0x...) is required' } };
  }

  const now = Date.now();
  for (const [k, v] of store.authNonces.entries()) {
    if (v.expiresAt < now) store.authNonces.delete(k);
  }

  const nonce = crypto.randomBytes(16).toString('hex');
  const message = buildWeb3SignMessage(walletAddress, nonce, domain || MARKETPLACE_DOMAIN);
  store.authNonces.set(nonce, {
    nonce,
    walletAddress: walletAddress.toLowerCase(),
    message,
    expiresAt: now + 5 * 60 * 1000,
  });

  return { status: 200, body: { nonce, message } };
}

export function verifyWalletSignatureInStore(
  store: StoreState,
  input: { walletAddress?: string; nonce?: string; signature?: string },
  jwtSecret: string
): { status: number; body: Record<string, unknown> } {
  const walletAddress = String(input.walletAddress || '').trim();
  const nonce = String(input.nonce || '').trim();
  const signature = String(input.signature || '').trim();

  if (!/^0x[a-fA-F0-9]{40}$/.test(walletAddress) || !nonce || !signature) {
    return { status: 400, body: { error: 'walletAddress, nonce, and signature are required' } };
  }

  const record = store.authNonces.get(nonce);
  if (!record || record.expiresAt < Date.now() || record.walletAddress !== walletAddress.toLowerCase()) {
    return { status: 401, body: { error: 'Invalid or expired wallet sign-in challenge' } };
  }

  // Consume nonce immediately to block replay attacks
  store.authNonces.delete(nonce);

  const valid = verifyWeb3PersonalSign(walletAddress, record.message, signature);
  if (!valid) {
    return { status: 401, body: { error: 'Invalid cryptographic wallet signature' } };
  }

  const normalizedAddr = walletAddress.toLowerCase();
  let user: UserInternal | undefined;
  for (const u of store.users.values()) {
    if (u.walletAddress && u.walletAddress.toLowerCase() === normalizedAddr) {
      user = u;
      break;
    }
  }

  if (!user) {
    const id = `usr_${crypto.randomBytes(6).toString('hex')}`;
    const shortAddr = `${walletAddress.slice(0, 6)}...${walletAddress.slice(-4)}`;
    user = {
      id,
      email: null,
      walletAddress: normalizedAddr,
      oauthProviders: ['wallet'],
      totpEnabled: false,
      role: 'buyer',
      displayName: shortAddr,
      createdAt: new Date().toISOString(),
    };
    store.users.set(id, user);
  } else if (!user.oauthProviders.includes('wallet')) {
    user.oauthProviders.push('wallet');
  }

  return { status: 200, body: buildAuthSessionResponse(store, user, jwtSecret) };
}

export async function loginWithPasswordInStore(
  store: StoreState,
  input: { identifier?: string; password?: string },
  jwtSecret: string
): Promise<{ status: number; body: Record<string, unknown> }> {
  const rawId = String(input.identifier || '').trim();
  const password = String(input.password || '');
  if (!rawId || !password) {
    return { status: 400, body: { error: 'Email or wallet address and password are required' } };
  }

  const lower = rawId.toLowerCase();
  const normalizedEmail = normalizeLoginIdentifier(rawId);
  let matchedUser: UserInternal | undefined;

  for (const u of store.users.values()) {
    if (normalizedEmail.valid && u.email && u.email.toLowerCase() === normalizedEmail.email) {
      matchedUser = u;
      break;
    }
    if (u.walletAddress && u.walletAddress.toLowerCase() === lower) {
      matchedUser = u;
      break;
    }
  }

  if (!matchedUser || !matchedUser.passwordHash) {
    return { status: 401, body: { error: 'Invalid credentials or password not configured yet' } };
  }

  const ok = await verifyPassword(password, matchedUser.passwordHash);
  if (!ok) {
    return { status: 401, body: { error: 'Invalid credentials' } };
  }

  if (matchedUser.totpEnabled && matchedUser.totpSecret) {
    const tempToken = signJwt({ sub: matchedUser.id, purpose: '2fa_pending' }, jwtSecret, 300);
    return { status: 200, body: { requires2fa: true, tempToken } };
  }

  return { status: 200, body: buildAuthSessionResponse(store, matchedUser, jwtSecret) };
}

export async function verify2faLoginInStore(
  store: StoreState,
  input: { tempToken?: string; code?: string },
  jwtSecret: string
): Promise<{ status: number; body: Record<string, unknown> }> {
  const tempToken = String(input.tempToken || '').trim();
  const code = String(input.code || '').trim();
  if (!tempToken || !code) {
    return { status: 400, body: { error: 'tempToken and 6-digit authenticator code are required' } };
  }

  const payload = verifyJwt(tempToken, jwtSecret);
  if (!payload || payload.purpose !== '2fa_pending' || typeof payload.sub !== 'string') {
    return { status: 401, body: { error: '2FA session expired. Please sign in again.' } };
  }

  const user = store.users.get(payload.sub);
  if (!user || !user.totpEnabled || !user.totpSecret) {
    return { status: 401, body: { error: '2FA is not active on this account' } };
  }

  const valid = await verifyTotpCode(user.totpSecret, code);
  if (!valid) {
    return { status: 401, body: { error: 'Invalid 2FA verification code' } };
  }

  return { status: 200, body: buildAuthSessionResponse(store, user, jwtSecret) };
}

export function linkEmailInStore(
  store: StoreState,
  userId: string,
  emailRaw: string
): { status: number; body: Record<string, unknown> } {
  const user = store.users.get(userId);
  if (!user) return { status: 401, body: { error: 'User not found' } };

  const cleanEmail = String(emailRaw || '').trim().toLowerCase();
  if (!EMAIL_RE.test(cleanEmail)) {
    return { status: 400, body: { error: 'Enter a valid email address' } };
  }
  for (const other of store.users.values()) {
    if (other.id !== user.id && other.email && other.email.toLowerCase() === cleanEmail) {
      return { status: 409, body: { error: 'This email address is already linked to another account' } };
    }
  }
  user.email = cleanEmail;
  return { status: 200, body: { success: true, user: formatAuthUser(user) } };
}

export async function setPasswordInStore(
  store: StoreState,
  userId: string,
  input: { currentPassword?: string; newPassword?: string; email?: string }
): Promise<{ status: number; body: Record<string, unknown> }> {
  const user = store.users.get(userId);
  if (!user) return { status: 401, body: { error: 'User not found' } };

  const newPassword = String(input.newPassword || '');
  if (newPassword.length < 8) {
    return { status: 400, body: { error: 'Password must be at least 8 characters long' } };
  }

  if (user.passwordHash) {
    const currentOk = await verifyPassword(String(input.currentPassword || ''), user.passwordHash);
    if (!currentOk) {
      return { status: 403, body: { error: 'Current password is incorrect' } };
    }
  }

  if (typeof input.email === 'string' && input.email.trim()) {
    const linkRes = linkEmailInStore(store, userId, input.email);
    if (linkRes.status !== 200) {
      return linkRes;
    }
  }

  user.passwordHash = await hashPassword(newPassword);
  return { status: 200, body: { success: true, user: formatAuthUser(user) } };
}

export function setup2faInStore(
  store: StoreState,
  userId: string
): { status: number; body: Record<string, unknown> } {
  const user = store.users.get(userId);
  if (!user) return { status: 401, body: { error: 'User not found' } };

  const secret = generateTotpSecret();
  user.pendingTotpSecret = secret;
  const label = user.email || user.walletAddress || user.displayName || user.id;
  const otpauthUri = buildTotpUri(secret, label);

  return { status: 200, body: { secret, otpauthUri } };
}

export async function confirm2faInStore(
  store: StoreState,
  userId: string,
  codeRaw: string
): Promise<{ status: number; body: Record<string, unknown> }> {
  const user = store.users.get(userId);
  if (!user) return { status: 401, body: { error: 'User not found' } };

  const secret = user.pendingTotpSecret || user.totpSecret;
  if (!secret) {
    return { status: 400, body: { error: 'Initialize 2FA setup before confirming' } };
  }

  const valid = await verifyTotpCode(secret, codeRaw);
  if (!valid) {
    return { status: 400, body: { error: 'Invalid 6-digit verification code' } };
  }

  user.totpSecret = secret;
  user.pendingTotpSecret = null;
  user.totpEnabled = true;

  return { status: 200, body: { success: true, user: formatAuthUser(user) } };
}

export async function disable2faInStore(
  store: StoreState,
  userId: string,
  codeRaw: string
): Promise<{ status: number; body: Record<string, unknown> }> {
  const user = store.users.get(userId);
  if (!user) return { status: 401, body: { error: 'User not found' } };
  if (!user.totpEnabled || !user.totpSecret) {
    return { status: 400, body: { error: '2FA is not currently enabled' } };
  }

  const valid = await verifyTotpCode(user.totpSecret, codeRaw);
  if (!valid) {
    return { status: 401, body: { error: 'Invalid 6-digit 2FA code' } };
  }

  user.totpEnabled = false;
  user.totpSecret = null;
  user.pendingTotpSecret = null;
  return { status: 200, body: { success: true, user: formatAuthUser(user) } };
}

export async function withdrawWith2faInStore(
  store: StoreState,
  seller: SellerInternal,
  amountRaw: number,
  totpCode?: string
): Promise<{ status: number; body: Record<string, unknown> }> {
  const user = store.users.get(seller.id);
  if (user?.totpEnabled && user.totpSecret) {
    if (!totpCode || !String(totpCode).trim()) {
      return {
        status: 403,
        body: { error: '2FA verification code is required to withdraw USDC', requires2fa: true },
      };
    }
    const ok = await verifyTotpCode(user.totpSecret, totpCode);
    if (!ok) {
      return {
        status: 403,
        body: { error: 'Invalid 6-digit 2FA verification code', requires2fa: true },
      };
    }
  }
  return withdrawFromStore(store, seller, amountRaw);
}

// ==========================================
// STORE ENGINE 2.0 BUILDER & STOREFRONT BUILDS
// ==========================================
export const VALID_BUILDER_TEMPLATE_MODES = new Set<string>([
  'blank',
  ...DIGITAL_TEMPLATES.map((t) => t.id),
]);

function normalizeBuilderSlug(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '');
}

export function checkBuilderAiRateLimitInStore(
  store: StoreState,
  userId: string
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const windowMs = 60_000;
  const maxRequests = 20;
  const history = (store.aiRateLimits.get(userId) || []).filter((ts) => now - ts < windowMs);
  if (history.length >= maxRequests) {
    const oldest = history[0] || now;
    const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
    store.aiRateLimits.set(userId, history);
    return { allowed: false, retryAfterSec };
  }
  history.push(now);
  store.aiRateLimits.set(userId, history);
  return { allowed: true, retryAfterSec: 0 };
}

export function loadLiveCatalogForStoreInStore(
  store: StoreState,
  storeInternal: StoreInternal
): ProductSku[] {
  const matched = store.products.filter(
    (p) =>
      (p.storeId === storeInternal.id || p.vendorId === storeInternal.ownerId) &&
      (p.status || 'published') !== 'archived'
  );
  return matched.map((p, idx) => {
    const hydrated = hydrateProductStats(store, p, false);
    const row: DigitalProductRow = {
      id: hydrated.id,
      title: hydrated.title,
      category: hydrated.category || 'Digital',
      price: hydrated.priceUSD,
      imageUrl: hydrated.previewMediaUrl || hydrated.previewImages?.[0] || null,
      deliveryType: hydrated.deliveryType === 'license_key' ? 'LICENSE_KEY' : 'INSTANT_FILE',
      version: hydrated.version || '1.0.0',
      rating: hydrated.rating,
      reviewCount: hydrated.reviewsCount,
      status: hydrated.status || 'published',
    };
    return mapDigitalProductToSku(row, idx);
  });
}

function findStoreBySlugInStore(store: StoreState, slug: string): StoreInternal | undefined {
  for (const s of store.stores.values()) {
    if (s.slug === slug) return s;
  }
  return undefined;
}

export function ensureStoreBuildInStore(
  store: StoreState,
  storeInternal: StoreInternal
): {
  doc: StoreDocument;
  templateId: DigitalTemplateMode;
  publishedHtml: string | null;
  publishedAt: string | null;
  updatedAt: string | null;
} {
  const catalog = loadLiveCatalogForStoreInStore(store, storeInternal);
  const existing = store.storeBuilds.get(storeInternal.slug);
  if (existing && existing.docJson) {
    try {
      const parsedDoc = JSON.parse(existing.docJson) as StoreDocument;
      const syncedDoc = syncGridCardsWithCatalog(parsedDoc, catalog);
      const tplId = VALID_BUILDER_TEMPLATE_MODES.has(existing.templateId)
        ? (existing.templateId as DigitalTemplateMode)
        : 'dev-saas';
      return {
        doc: syncedDoc,
        templateId: tplId,
        publishedHtml: existing.publishedHtml,
        publishedAt: existing.publishedAt,
        updatedAt: existing.updatedAt ?? existing.publishedAt ?? null,
      };
    } catch {
      // recreate below
    }
  }

  const rawTpl = storeInternal.themeConfig.templateId || 'dev-saas';
  const templateId: DigitalTemplateMode = VALID_BUILDER_TEMPLATE_MODES.has(rawTpl)
    ? (rawTpl as DigitalTemplateMode)
    : 'dev-saas';

  const doc = buildInitialStoreDoc(
    templateId,
    {
      name: storeInternal.name,
      slug: storeInternal.slug,
      customDomain: storeInternal.customDomain,
    },
    catalog
  );
  const effectiveCatalog = catalog.length > 0 ? catalog : DIGITAL_PLACEHOLDER_CATALOG;
  const cleanHtml = sanitizeStorefrontHtml(
    generateStandaloneHtmlBundle(doc, effectiveCatalog, {})
  );
  const now = new Date().toISOString();

  store.storeBuilds.set(storeInternal.slug, {
    storeSlug: storeInternal.slug,
    ownerId: storeInternal.ownerId,
    templateId,
    docJson: JSON.stringify(doc),
    publishedHtml: cleanHtml,
    publishedAt: now,
    updatedAt: now,
  });

  return {
    doc,
    templateId,
    publishedHtml: cleanHtml,
    publishedAt: now,
    updatedAt: now,
  };
}

export function builderBootstrapInStore(
  store: StoreState,
  slugRaw: string,
  requesterUserId?: string,
  requesterRole?: UserRole
): { status: number; body: Record<string, unknown> } {
  if (!requesterUserId) {
    return { status: 401, body: { error: 'Authentication token required.' } };
  }
  const slug = normalizeBuilderSlug(slugRaw);
  const target = slug ? findStoreBySlugInStore(store, slug) : findStoreByOwner(store, requesterUserId);
  if (!target) {
    if (!slug) {
      return { status: 404, body: { error: 'Create a storefront first before opening the visual builder.' } };
    }
    return { status: 404, body: { error: `Store "${slug}" not found.` } };
  }
  if (target.ownerId !== requesterUserId && requesterRole !== 'admin') {
    return { status: 403, body: { error: 'Forbidden: you do not own this store.' } };
  }

  const catalog = loadLiveCatalogForStoreInStore(store, target);
  const build = ensureStoreBuildInStore(store, target);
  const storedRecord = store.storeBuilds.get(target.slug);

  return {
    status: 200,
    body: {
      store: {
        id: target.id,
        name: target.name,
        slug: target.slug,
        customDomain: target.customDomain,
        ownerId: target.ownerId,
      },
      catalog,
      doc: build.doc,
      templateId: build.templateId,
      publishedAt: build.publishedAt,
      updatedAt: storedRecord?.updatedAt || build.publishedAt,
    },
  };
}

export function builderApplyTemplateInStore(
  store: StoreState,
  input: { slug?: string; templateId?: string; publishNow?: boolean },
  requesterUserId?: string,
  requesterRole?: UserRole
): { status: number; body: Record<string, unknown> } {
  if (!requesterUserId) {
    return { status: 401, body: { error: 'Authentication token required.' } };
  }
  const slug = normalizeBuilderSlug(input.slug || '');
  const templateId = String(input.templateId || '').trim();
  if (!VALID_BUILDER_TEMPLATE_MODES.has(templateId)) {
    return { status: 400, body: { error: 'Invalid templateId.' } };
  }
  const target = findStoreBySlugInStore(store, slug);
  if (!target) {
    return { status: 404, body: { error: `Store "${slug}" not found.` } };
  }
  if (target.ownerId !== requesterUserId && requesterRole !== 'admin') {
    return { status: 403, body: { error: 'Forbidden: you do not own this store.' } };
  }

  const catalog = loadLiveCatalogForStoreInStore(store, target);
  const current = ensureStoreBuildInStore(store, target);
  const updatedDoc = applyStorefrontTemplate(
    current.doc,
    templateId as DigitalTemplateMode,
    { name: target.name, slug: target.slug, customDomain: target.customDomain },
    catalog
  );

  const shouldPublish = input.publishNow !== false;
  const effectiveCatalog = catalog.length > 0 ? catalog : DIGITAL_PLACEHOLDER_CATALOG;
  const cleanHtml = shouldPublish
    ? sanitizeStorefrontHtml(generateStandaloneHtmlBundle(updatedDoc, effectiveCatalog, {}))
    : current.publishedHtml;
  const now = new Date().toISOString();
  const nextPublishedAt = shouldPublish ? now : current.publishedAt;

  store.storeBuilds.set(target.slug, {
    storeSlug: target.slug,
    ownerId: target.ownerId,
    templateId: templateId as DigitalTemplateMode,
    docJson: JSON.stringify(updatedDoc),
    publishedHtml: cleanHtml,
    publishedAt: nextPublishedAt,
    updatedAt: now,
  });

  return {
    status: 200,
    body: {
      ok: true,
      templateId,
      doc: updatedDoc,
      catalog,
      publishedAt: nextPublishedAt,
      storeUrl: `/s/${target.slug}`,
    },
  };
}

export function builderPublishInStore(
  store: StoreState,
  input: {
    slug?: string;
    doc?: StoreDocument;
    publishedHtml?: string;
    templateId?: string;
  },
  requesterUserId?: string,
  requesterRole?: UserRole
): { status: number; body: Record<string, unknown> } {
  if (!requesterUserId) {
    return { status: 401, body: { error: 'Authentication token required.' } };
  }
  const slug = normalizeBuilderSlug(input.slug || '');
  const target = findStoreBySlugInStore(store, slug);
  if (!target) {
    return { status: 404, body: { error: `Store "${slug}" not found.` } };
  }
  if (target.ownerId !== requesterUserId && requesterRole !== 'admin') {
    return { status: 403, body: { error: 'Forbidden: you do not own this store.' } };
  }
  if (!input.doc || typeof input.doc !== 'object' || !input.doc.nodes) {
    return { status: 400, body: { error: 'Invalid StoreDocument payload.' } };
  }

  const catalog = loadLiveCatalogForStoreInStore(store, target);
  const effectiveCatalog = catalog.length > 0 ? catalog : DIGITAL_PLACEHOLDER_CATALOG;
  const syncedDoc = syncGridCardsWithCatalog(input.doc, catalog);
  const rawHtml =
    typeof input.publishedHtml === 'string' && input.publishedHtml.trim()
      ? input.publishedHtml
      : generateStandaloneHtmlBundle(syncedDoc, effectiveCatalog, {});
  const cleanHtml = sanitizeStorefrontHtml(rawHtml);
  const now = new Date().toISOString();
  const tplId: DigitalTemplateMode =
    input.templateId && VALID_BUILDER_TEMPLATE_MODES.has(input.templateId)
      ? (input.templateId as DigitalTemplateMode)
      : 'dev-saas';

  store.storeBuilds.set(target.slug, {
    storeSlug: target.slug,
    ownerId: target.ownerId,
    templateId: tplId,
    docJson: JSON.stringify(syncedDoc),
    publishedHtml: cleanHtml,
    publishedAt: now,
    updatedAt: now,
  });

  return {
    status: 200,
    body: {
      ok: true,
      slug: target.slug,
      publishedAt: now,
      updatedAt: now,
      liveUrl: `/s/${target.slug}`,
      storeUrl: `/s/${target.slug}`,
    },
  };
}

export function builderSaveDraftInStore(
  store: StoreState,
  input: {
    slug?: string;
    doc?: StoreDocument;
    templateId?: string;
  },
  requesterUserId?: string,
  requesterRole?: UserRole
): { status: number; body: Record<string, unknown> } {
  if (!requesterUserId) {
    return { status: 401, body: { error: 'Authentication token required.' } };
  }
  const slug = normalizeBuilderSlug(input.slug || '');
  const target = slug ? findStoreBySlugInStore(store, slug) : findStoreByOwner(store, requesterUserId);
  if (!target) {
    return { status: 404, body: { error: slug ? `Store "${slug}" not found.` : 'Store not found.' } };
  }
  if (target.ownerId !== requesterUserId && requesterRole !== 'admin') {
    return { status: 403, body: { error: 'Forbidden: you do not own this store.' } };
  }
  if (!input.doc || typeof input.doc !== 'object' || !input.doc.nodes) {
    return { status: 400, body: { error: 'Invalid StoreDocument payload.' } };
  }

  const existing = store.storeBuilds.get(target.slug);
  const catalog = loadLiveCatalogForStoreInStore(store, target);
  const syncedDoc = syncGridCardsWithCatalog(input.doc, catalog);
  const now = new Date().toISOString();
  const tplId: DigitalTemplateMode =
    input.templateId && VALID_BUILDER_TEMPLATE_MODES.has(input.templateId)
      ? (input.templateId as DigitalTemplateMode)
      : (existing?.templateId as DigitalTemplateMode) || 'dev-saas';

  store.storeBuilds.set(target.slug, {
    storeSlug: target.slug,
    ownerId: target.ownerId,
    templateId: tplId,
    docJson: JSON.stringify(syncedDoc),
    publishedHtml: existing?.publishedHtml ?? null,
    publishedAt: existing?.publishedAt ?? null,
    updatedAt: now,
  });

  return {
    status: 200,
    body: {
      ok: true,
      slug: target.slug,
      updatedAt: now,
    },
  };
}

export function getPublishedStorefrontHtmlInStore(
  store: StoreState,
  slugOrHostRaw: string
): { found: boolean; html?: string; slug?: string } {
  runPlanLifecycleSweep(store);
  const needle = String(slugOrHostRaw || '')
    .trim()
    .toLowerCase()
    .replace(/^@/, '')
    .replace(/:\d+$/, '');
  if (!needle) return { found: false };

  let matched: StoreInternal | undefined;
  for (const s of store.stores.values()) {
    if (
      s.slug === needle ||
      (s.customDomain && s.customDomain.toLowerCase() === needle)
    ) {
      matched = s;
      break;
    }
  }
  if (!matched) return { found: false };

  const build = ensureStoreBuildInStore(store, matched);
  if (!build.publishedHtml) return { found: false };
  return {
    found: true,
    slug: matched.slug,
    html: sanitizeStorefrontHtml(build.publishedHtml),
  };
}

export function getStorefrontDraftPreviewHtmlInStore(
  store: StoreState,
  slugOrHostRaw: string
): { found: boolean; html?: string; slug?: string; ownerId?: string } {
  const needle = String(slugOrHostRaw || '')
    .trim()
    .toLowerCase()
    .replace(/^@/, '')
    .replace(/:\d+$/, '');
  if (!needle) return { found: false };

  let matched: StoreInternal | undefined;
  for (const s of store.stores.values()) {
    if (
      s.slug === needle ||
      (s.customDomain && s.customDomain.toLowerCase() === needle)
    ) {
      matched = s;
      break;
    }
  }
  if (!matched) return { found: false };

  const build = ensureStoreBuildInStore(store, matched);
  const catalog = loadLiveCatalogForStoreInStore(store, matched);
  let doc: StoreDocument;
  try {
    doc = JSON.parse(build.docJson) as StoreDocument;
  } catch {
    doc = buildInitialStoreDoc(
      build.templateId,
      { name: matched.name, slug: matched.slug, customDomain: matched.customDomain },
      catalog
    );
  }
  const html = sanitizeStorefrontHtml(generateStandaloneHtmlBundle(doc, catalog));
  return {
    found: true,
    slug: matched.slug,
    ownerId: matched.ownerId,
    html,
  };
}

// ==========================================
// BILLING PLANS, CREDITS, AI METERING & BYOG WEBHOOKS
// ==========================================

export function getVendorBillingSummaryInStore(
  store: StoreState,
  userId: string
): { status: number; body: Record<string, unknown> } {
  const seller = store.sellers.get(userId);
  if (!seller) {
    return { status: 403, body: { error: 'Complete vendor onboarding first' } };
  }
  enforceSellerPlanLifecycle(store, seller.id);
  syncSellerCreditBatches(store, seller.id);

  const storageUsedBytes = getSellerStorageUsageBytes(store, seller.id);
  const storageQuotaBytes = getSellerStorageQuotaBytes(seller);
  const nextCreditExpiryAt = getNextCreditExpiryAtInStore(store, seller.id);
  const ledger = store.creditLedger.filter((e) => e.sellerId === seller.id).slice(0, 50);
  const invoices: BillingInvoiceRecord[] = [...store.billingInvoices.values()]
    .filter((inv) => inv.sellerId === seller.id)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, 20)
    .map(({ accessToken: _at, ...rest }) => ({
      ...rest,
      invoiceUrl: `/vendor?tab=payouts&billing_invoice=${encodeURIComponent(rest.id)}${rest.status === 'pending' ? '&sandbox=1' : ''}`,
    }));

  return {
    status: 200,
    body: {
      seller: formatSellerProfile(seller, store),
      plan: seller.plan,
      planExpiresAt: seller.planExpiresAt,
      graceUntil: seller.graceUntil,
      creditsCents: seller.creditsCents,
      creditsUSD: centsToUsd(seller.creditsCents),
      nextCreditExpiryAt,
      extraStorageGb: seller.extraStorageGb,
      storageUsedBytes,
      storageQuotaBytes,
      proMonthlyCents: PRO_MONTHLY_CENTS,
      proYearlyCents: PRO_YEARLY_CENTS,
      extraStoragePackCents: EXTRA_STORAGE_PACK_CENTS,
      ledger,
      invoices,
    },
  };
}

export function createProPlanInvoiceInStore(
  store: StoreState,
  userId: string,
  intervalRaw: 'monthly' | 'yearly'
): { status: number; body: Record<string, unknown> } {
  const seller = store.sellers.get(userId);
  if (!seller) {
    return { status: 403, body: { error: 'Complete vendor onboarding first' } };
  }
  if (intervalRaw !== 'monthly' && intervalRaw !== 'yearly') {
    return { status: 400, body: { error: 'interval must be "monthly" or "yearly"' } };
  }

  const kind = intervalRaw === 'yearly' ? 'pro_yearly' : 'pro_monthly';
  const amountCents = intervalRaw === 'yearly' ? PRO_YEARLY_CENTS : PRO_MONTHLY_CENTS;
  const id = `INV-PRO-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const accessToken = crypto.randomUUID();
  const invoice: BillingInvoiceInternal = {
    id,
    sellerId: seller.id,
    kind,
    amountCents,
    status: 'pending',
    accessToken,
    createdAt: new Date().toISOString(),
    paidAt: null,
  };
  store.billingInvoices.set(id, invoice);
  return {
    status: 200,
    body: {
      success: true,
      invoice: {
        id: invoice.id,
        sellerId: invoice.sellerId,
        kind: invoice.kind,
        amountCents: invoice.amountCents,
        status: invoice.status,
        invoiceUrl: `/vendor?tab=payouts&billing_invoice=${encodeURIComponent(id)}&sandbox=1`,
        createdAt: invoice.createdAt,
        paidAt: null,
      },
      accessToken,
    },
  };
}

export function createCreditsTopupInvoiceInStore(
  store: StoreState,
  userId: string,
  amountUsdOrCents: number,
  isCents = false
): { status: number; body: Record<string, unknown> } {
  const seller = store.sellers.get(userId);
  if (!seller) {
    return { status: 403, body: { error: 'Complete vendor onboarding first' } };
  }
  const amountCents = isCents ? Math.round(amountUsdOrCents) : usdToCents(amountUsdOrCents);
  if (!CREDITS_TOPUP_PACKAGES_CENTS.has(amountCents)) {
    return { status: 400, body: { error: 'Top-up package must be $5, $10, or $25 USD' } };
  }

  const id = `INV-CRED-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const accessToken = crypto.randomUUID();
  const invoice: BillingInvoiceInternal = {
    id,
    sellerId: seller.id,
    kind: 'credits_topup',
    amountCents,
    status: 'pending',
    accessToken,
    createdAt: new Date().toISOString(),
    paidAt: null,
  };
  store.billingInvoices.set(id, invoice);
  return {
    status: 200,
    body: {
      success: true,
      invoice: {
        id: invoice.id,
        sellerId: invoice.sellerId,
        kind: invoice.kind,
        amountCents: invoice.amountCents,
        status: invoice.status,
        invoiceUrl: `/vendor?tab=payouts&billing_invoice=${encodeURIComponent(id)}&sandbox=1`,
        createdAt: invoice.createdAt,
        paidAt: null,
      },
      accessToken,
    },
  };
}

export function confirmBillingInvoiceInStore(
  store: StoreState,
  invoiceId: string,
  requesterUserId: string,
  nowMs = Date.now()
): { status: number; body: Record<string, unknown> } {
  const invoice = store.billingInvoices.get(invoiceId);
  if (!invoice) {
    return { status: 404, body: { error: 'Billing invoice not found' } };
  }
  if (invoice.sellerId !== requesterUserId) {
    return { status: 403, body: { error: 'Forbidden' } };
  }

  const seller = store.sellers.get(invoice.sellerId);
  if (!seller) {
    return { status: 404, body: { error: 'Seller not found' } };
  }

  if (invoice.status === 'paid') {
    const owned = findStoreByOwner(store, seller.id);
    return {
      status: 200,
      body: {
        success: true,
        alreadyPaid: true,
        invoice: { ...invoice, accessToken: undefined },
        seller: formatSellerProfile(seller, store),
        store: owned ? formatStoreRecord(owned) : null,
      },
    };
  }

  invoice.status = 'paid';
  invoice.paidAt = new Date(nowMs).toISOString();

  if (invoice.kind === 'pro_monthly' || invoice.kind === 'pro_yearly') {
    const durationMs = invoice.kind === 'pro_yearly' ? 365 * 24 * 3600_000 : 30 * 24 * 3600_000;
    const currentExpMs = seller.planExpiresAt ? Date.parse(seller.planExpiresAt) : 0;
    const baseMs = Number.isFinite(currentExpMs) && currentExpMs > nowMs ? currentExpMs : nowMs;
    const nextExpMs = baseMs + durationMs;
    seller.plan = 'pro';
    seller.planExpiresAt = new Date(nextExpMs).toISOString();
    seller.graceUntil = new Date(nextExpMs + PRO_GRACE_MS).toISOString();
  } else if (invoice.kind === 'credits_topup') {
    grantCreditsBatchInStore(
      store,
      seller.id,
      invoice.amountCents,
      'topup_invoice',
      { invoiceId: invoice.id },
      nowMs
    );
  }

  const owned = findStoreByOwner(store, seller.id);
  return {
    status: 200,
    body: {
      success: true,
      alreadyPaid: false,
      invoice: {
        id: invoice.id,
        sellerId: invoice.sellerId,
        kind: invoice.kind,
        amountCents: invoice.amountCents,
        status: invoice.status,
        invoiceUrl: `/vendor?tab=payouts&billing_invoice=${encodeURIComponent(invoice.id)}`,
        createdAt: invoice.createdAt,
        paidAt: invoice.paidAt,
      },
      seller: formatSellerProfile(seller, store),
      store: owned ? formatStoreRecord(owned) : null,
    },
  };
}

export function transferEarningsToCreditsInStore(
  store: StoreState,
  userId: string,
  amountUsdOrCents: number,
  isCents = false,
  nowMs = Date.now()
): { status: number; body: Record<string, unknown> } {
  const seller = store.sellers.get(userId);
  if (!seller) {
    return { status: 403, body: { error: 'Complete vendor onboarding first' } };
  }
  const amountCents = isCents ? Math.round(amountUsdOrCents) : usdToCents(amountUsdOrCents);
  if (!Number.isFinite(amountCents) || amountCents < 100) {
    return { status: 400, body: { error: 'Minimum transfer from earnings to credits is $1.00 USD' } };
  }
  if (seller.balanceCents < amountCents) {
    return { status: 400, body: { error: 'Insufficient withdrawable earnings balance' } };
  }

  seller.balanceCents -= amountCents;
  grantCreditsBatchInStore(
    store,
    seller.id,
    amountCents,
    'transfer_from_earnings',
    { transferredFromBalanceCents: amountCents },
    nowMs
  );

  return {
    status: 200,
    body: {
      success: true,
      seller: formatSellerProfile(seller, store),
      transferredCents: amountCents,
    },
  };
}

export function buyExtraStoragePackInStore(
  store: StoreState,
  userId: string,
  packsRaw = 1,
  nowMs = Date.now()
): { status: number; body: Record<string, unknown> } {
  const seller = store.sellers.get(userId);
  if (!seller) {
    return { status: 403, body: { error: 'Complete vendor onboarding first' } };
  }
  syncSellerCreditBatches(store, seller.id, nowMs);
  const packs = Math.floor(Number(packsRaw));
  if (!Number.isFinite(packs) || packs < 1 || packs > 100) {
    return { status: 400, body: { error: 'Specify between 1 and 100 storage packs (1 GB each)' } };
  }
  const costCents = packs * EXTRA_STORAGE_PACK_CENTS;
  if (seller.creditsCents < costCents) {
    return {
      status: 402,
      body: {
        error: `Insufficient credits ($${centsToUsd(costCents).toFixed(2)} required for +${packs} GB). Top up credits first.`,
        requiredCents: costCents,
        creditsCents: seller.creditsCents,
      },
    };
  }
  consumeCreditsFifoInStore(
    store,
    seller.id,
    costCents,
    'storage_overage',
    { packs, addedGb: packs },
    nowMs
  );
  seller.extraStorageGb = (seller.extraStorageGb || 0) + packs;
  return {
    status: 200,
    body: {
      success: true,
      addedGb: packs,
      costCents,
      seller: formatSellerProfile(seller, store),
    },
  };
}

export function parseAiMarkupMultiplier(raw = process.env.AI_MARKUP_MULTIPLIER): number {
  const parsed = Number(raw);
  if (Number.isFinite(parsed) && parsed >= 1) return parsed;
  return 2.0;
}

export function calculateAiCostCents(params: {
  costUsd?: unknown;
  promptTokens?: number;
  completionTokens?: number;
  markupMultiplier?: number;
}): { costCents: number; costSource: 'openrouter_usage' | 'token_estimate_fallback' } {
  const markup = params.markupMultiplier ?? parseAiMarkupMultiplier();
  if (typeof params.costUsd === 'number' && Number.isFinite(params.costUsd) && params.costUsd > 0) {
    return {
      costCents: Math.max(1, Math.round(params.costUsd * 100 * markup)),
      costSource: 'openrouter_usage',
    };
  }
  const promptTokens = Math.max(0, Number(params.promptTokens || 0));
  const completionTokens = Math.max(0, Number(params.completionTokens || 0));
  const estUsd = promptTokens * 0.00000015 + completionTokens * 0.0000006;
  return {
    costCents: Math.max(1, Math.round(estUsd * 100 * markup)),
    costSource: 'token_estimate_fallback',
  };
}

export function authorizeBuilderAiCreditsInStore(
  store: StoreState,
  userId: string
): { ok: true; seller: SellerInternal } | { ok: false; status: number; body: Record<string, unknown> } {
  const seller = store.sellers.get(userId);
  if (!seller) {
    return {
      ok: false,
      status: 402,
      body: {
        error: 'No prepaid credits available. Complete onboarding & top up credits, or provide your own BYOK API key.',
        code: 'INSUFFICIENT_CREDITS',
      },
    };
  }
  syncSellerCreditBatches(store, seller.id);
  if (seller.creditsCents <= 0) {
    return {
      ok: false,
      status: 402,
      body: {
        error: 'Insufficient prepaid credits. Top up credits in Vendor Studio or switch to your own BYOK key.',
        code: 'INSUFFICIENT_CREDITS',
        creditsCents: seller.creditsCents,
      },
    };
  }
  return { ok: true, seller };
}

export function billBuilderAiUsageInStore(
  store: StoreState,
  sellerId: string,
  costCents: number,
  meta: Record<string, unknown>
): { chargedCents: number; remainingCreditsCents: number } {
  return consumeCreditsFifoInStore(store, sellerId, Math.max(1, costCents), 'ai_usage', meta);
}

function stableStringify(val: unknown): string {
  if (val === null || typeof val !== 'object') return JSON.stringify(val);
  if (Array.isArray(val)) return `[${val.map((v) => stableStringify(v)).join(',')}]`;
  const obj = val as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}

function timingSafeHexEqual(a: string, b: string): boolean {
  const cleanA = String(a || '').trim().toLowerCase();
  const cleanB = String(b || '').trim().toLowerCase();
  if (!cleanA || cleanA.length !== cleanB.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(cleanA, 'utf8'), Buffer.from(cleanB, 'utf8'));
  } catch {
    return false;
  }
}

export function verifyStoreWebhookSignature(
  gateway: PaymentGatewayId,
  apiKeyRaw: string,
  rawBody: string,
  headers: Record<string, string | string[] | undefined>,
  parsedBody?: Record<string, unknown>
): boolean {
  if (!apiKeyRaw) return false;
  const getHeader = (name: string): string => {
    const val = headers[name.toLowerCase()] ?? headers[name];
    return Array.isArray(val) ? String(val[0] || '') : String(val || '');
  };

  if (gateway === 'nowpayments') {
    const sig = getHeader('x-nowpayments-sig') || getHeader('x-webhook-signature');
    if (!sig) return false;
    const expectedRaw = crypto.createHmac('sha512', apiKeyRaw).update(rawBody).digest('hex');
    if (timingSafeHexEqual(sig, expectedRaw)) return true;
    if (parsedBody && Object.keys(parsedBody).length > 0) {
      const sortedJson = stableStringify(parsedBody);
      const expectedSorted = crypto.createHmac('sha512', apiKeyRaw).update(sortedJson).digest('hex');
      if (timingSafeHexEqual(sig, expectedSorted)) return true;
    }
    const expectedSha256 = crypto.createHmac('sha256', apiKeyRaw).update(rawBody).digest('hex');
    return timingSafeHexEqual(sig, expectedSha256);
  }

  const sig =
    getHeader('x-webhook-signature') ||
    getHeader('x-cryptomus-sign') ||
    getHeader('sign') ||
    getHeader('x-nowpayments-sig');
  if (!sig) return false;
  const expectedSha256 = crypto.createHmac('sha256', apiKeyRaw).update(rawBody).digest('hex');
  if (timingSafeHexEqual(sig, expectedSha256)) return true;
  const expectedSha512 = crypto.createHmac('sha512', apiKeyRaw).update(rawBody).digest('hex');
  return timingSafeHexEqual(sig, expectedSha512);
}

export function handleStoreWebhookInStore(
  store: StoreState,
  gatewayRaw: string,
  storeSlugRaw: string,
  rawBody: string,
  headers: Record<string, string | string[] | undefined>,
  parsedBody: Record<string, unknown>
): { status: number; body: Record<string, unknown> } {
  const gateway = String(gatewayRaw || '').trim().toLowerCase() as PaymentGatewayId;
  const slug = String(storeSlugRaw || '').trim().toLowerCase();
  if (gateway !== 'nowpayments' && gateway !== 'cryptomus' && gateway !== 'walletconnect') {
    return { status: 400, body: { error: 'Unsupported payment gateway' } };
  }

  const targetStore = findStoreBySlugInStore(store, slug);
  if (!targetStore) {
    return { status: 404, body: { error: 'Storefront not found' } };
  }
  if (targetStore.gateway !== gateway) {
    return { status: 400, body: { error: `Store is configured for ${targetStore.gateway}, not ${gateway}` } };
  }
  if (!targetStore.apiKeyRaw) {
    return { status: 403, body: { error: 'Custom gateway API key is not configured for this store' } };
  }

  if (!verifyStoreWebhookSignature(gateway, targetStore.apiKeyRaw, rawBody, headers, parsedBody)) {
    return { status: 401, body: { error: 'Invalid webhook signature' } };
  }

  const orderId = String(parsedBody.order_id || parsedBody.orderId || '').trim();
  if (!orderId) {
    return { status: 400, body: { error: 'order_id is required in webhook payload' } };
  }

  const tx = findTransaction(store, orderId);
  if (!tx) {
    return { status: 404, body: { error: 'Order not found' } };
  }

  const belongsToStore =
    (tx.storeId && tx.storeId === targetStore.id) || tx.sellerId === targetStore.ownerId;
  if (!belongsToStore) {
    return { status: 403, body: { error: 'Forbidden: order does not belong to this store' } };
  }

  const rawStatus = String(parsedBody.payment_status || parsedBody.status || 'finished')
    .trim()
    .toLowerCase();
  const mappedStatus =
    rawStatus === 'paid' || rawStatus === 'paid_over' || rawStatus === 'finished' || rawStatus === 'confirmed'
      ? 'finished'
      : rawStatus === 'confirming'
      ? 'confirming'
      : rawStatus === 'sending'
      ? 'sending'
      : rawStatus === 'partially_paid'
      ? 'partially_paid'
      : rawStatus === 'expired'
      ? 'expired'
      : rawStatus === 'failed' || rawStatus === 'cancel'
      ? 'failed'
      : 'confirming';

  return settleTransaction(store, tx.orderId, mappedStatus);
}



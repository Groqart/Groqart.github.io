import type {
  DigitalTemplateId,
  DigitalTemplateMode,
  StoreSectionConfig,
  StoreTemplateId,
  StoreThemeConfig,
} from '../types/marketplace';

function readRuntimeEnv(key: string): string {
  try {
    const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> })?.env;
    if (metaEnv && typeof metaEnv[key] === 'string' && metaEnv[key]!.trim()) {
      return metaEnv[key]!.trim();
    }
  } catch {
    // ignore when import.meta.env is unavailable
  }
  try {
    if (typeof process !== 'undefined' && process.env && typeof process.env[key] === 'string' && process.env[key]!.trim()) {
      return process.env[key]!.trim();
    }
  } catch {
    // ignore
  }
  return '';
}

export const MARKETPLACE_DOMAIN = (
  readRuntimeEnv('VITE_APP_DOMAIN') ||
  readRuntimeEnv('APP_DOMAIN') ||
  'nexusbyte.de5.net'
)
  .toLowerCase()
  .replace(/^https?:\/\//, '')
  .replace(/\/.*$/, '');

export const APP_BRAND_NAME = readRuntimeEnv('VITE_APP_NAME') || 'ZenxusBay';

export const RESERVED_STORE_SLUGS = new Set([
  'admin',
  'api',
  'auth',
  'builder',
  'buy',
  'cart',
  'checkout',
  'explore',
  'feed',
  'home',
  'legal',
  'login',
  'marketplace',
  'nexusbyte',
  'pricing',
  'privacy',
  'privacy-policy',
  'product',
  'products',
  'purchases',
  's',
  'search',
  'settings',
  'shop',
  'shops',
  'store',
  'stores',
  'support',
  'terms',
  'terms-of-service',
  'vendor',
  'vendors',
  'www',
  'zenxusbay',
]);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EVM_RE = /^0x[a-fA-F0-9]{40}$/;
const TON_RE = /^(EQ|UQ)[A-Za-z0-9_-]{46}$/;
const BTC_RE = /^(bc1|[13])[a-zA-HJ-NP-Z0-9]{25,62}$/;
const SOL_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])?$/;
const DOMAIN_RE = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;

export function normalizeLoginIdentifier(raw: string): {
  valid: boolean;
  email: string;
  isAdminShortcut: boolean;
} {
  const trimmed = String(raw || '').trim().toLowerCase();
  if (trimmed === 'admin') {
    return { valid: true, email: 'admin@nexusbyte.io', isAdminShortcut: true };
  }
  if (EMAIL_RE.test(trimmed)) {
    return {
      valid: true,
      email: trimmed,
      isAdminShortcut: trimmed === 'admin@nexusbyte.io',
    };
  }
  return { valid: false, email: trimmed, isAdminShortcut: false };
}

export function isValidCryptoWallet(raw: string): boolean {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return false;
  if (trimmed.toLowerCase() === '0xadmin') return true;
  return (
    EVM_RE.test(trimmed) ||
    TON_RE.test(trimmed) ||
    BTC_RE.test(trimmed) ||
    SOL_RE.test(trimmed)
  );
}

export function slugifyStoreName(name: string): string {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
}

export function isValidStoreSlug(slug: string): boolean {
  const s = String(slug || '').trim().toLowerCase();
  if (!SLUG_RE.test(s)) return false;
  if (RESERVED_STORE_SLUGS.has(s)) return false;
  return true;
}

export function isValidCustomDomain(domain: string): boolean {
  const d = String(domain || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '');
  if (!d) return false;
  if (d === MARKETPLACE_DOMAIN || d.endsWith(`.${MARKETPLACE_DOMAIN}`)) return false;
  if (d === 'localhost' || d.endsWith('.local')) return false;
  return DOMAIN_RE.test(d);
}

export function sanitizeDomainInput(domain: string): string {
  return String(domain || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '');
}

export interface StoreTemplatePreset {
  id: StoreTemplateId;
  name: string;
  tagline: string;
  accentColor: string;
  defaultTheme: 'light' | 'dark';
  sections: StoreSectionConfig[];
}

export const STORE_TEMPLATE_PRESETS: StoreTemplatePreset[] = [
  {
    id: 'minimal_grid',
    name: 'Minimal Grid',
    tagline: 'Clean product-first grid with compact header and fast checkout.',
    accentColor: '#0EA5E9',
    defaultTheme: 'dark',
    sections: [
      { id: 'hero', label: 'Hero Banner', enabled: false },
      { id: 'featured', label: 'Featured Products', enabled: true },
      { id: 'catalog', label: 'Product Catalog', enabled: true },
      { id: 'about', label: 'About / Docs / FAQ', enabled: true },
      { id: 'socials', label: 'Socials & Contacts', enabled: true },
    ],
  },
  {
    id: 'featured_hero',
    name: 'Featured Hero',
    tagline: 'Full-width hero banner with video/image backdrop and spotlight release.',
    accentColor: '#06B6D4',
    defaultTheme: 'dark',
    sections: [
      { id: 'hero', label: 'Hero Banner', enabled: true },
      { id: 'featured', label: 'Featured Products', enabled: true },
      { id: 'catalog', label: 'Product Catalog', enabled: true },
      { id: 'about', label: 'About / Docs / FAQ', enabled: true },
      { id: 'socials', label: 'Socials & Contacts', enabled: true },
    ],
  },
  {
    id: 'developer_portfolio',
    name: 'Developer Portfolio',
    tagline: 'Documentation-forward storefront ideal for SaaS kits, CLIs & scripts.',
    accentColor: '#10B981',
    defaultTheme: 'light',
    sections: [
      { id: 'hero', label: 'Hero Banner', enabled: true },
      { id: 'about', label: 'About / Docs / FAQ', enabled: true },
      { id: 'featured', label: 'Featured Products', enabled: true },
      { id: 'catalog', label: 'Product Catalog', enabled: true },
      { id: 'socials', label: 'Socials & Contacts', enabled: true },
    ],
  },
];

export interface DigitalTemplatePresetMeta {
  id: DigitalTemplateId;
  name: string;
  tagline: string;
  accentColor: string;
  defaultTheme: 'light' | 'dark';
  legacyTemplate: StoreTemplateId;
}

export const DIGITAL_TEMPLATES: DigitalTemplatePresetMeta[] = [
  {
    id: 'dev-saas',
    name: 'Dev SaaS & Scripts',
    tagline: 'Dark Tech layout built for developer boilerplates, CLI tools & APIs.',
    accentColor: '#3B82F6',
    defaultTheme: 'dark',
    legacyTemplate: 'developer_portfolio',
  },
  {
    id: 'ui-assets',
    name: 'UI Kits & Design Assets',
    tagline: 'Crisp Swiss Minimal grid highlighting component packs & Figma systems.',
    accentColor: '#18181B',
    defaultTheme: 'light',
    legacyTemplate: 'minimal_grid',
  },
  {
    id: 'ai-pack',
    name: 'AI Prompts & Workflows',
    tagline: 'High-contrast workspace theme for agent workflows, prompts & datasets.',
    accentColor: '#FF3E00',
    defaultTheme: 'dark',
    legacyTemplate: 'featured_hero',
  },
  {
    id: 'license-keys',
    name: 'License Keys & Access',
    tagline: 'Conversion-focused storefront for instant software serial keys & seats.',
    accentColor: '#2563EB',
    defaultTheme: 'light',
    legacyTemplate: 'minimal_grid',
  },
  {
    id: 'creator-flagship',
    name: 'Creator Flagship',
    tagline: 'Editorial studio storefront showcasing your signature digital releases.',
    accentColor: '#78350F',
    defaultTheme: 'dark',
    legacyTemplate: 'featured_hero',
  },
];

export function mapDigitalTemplateToLegacy(mode?: DigitalTemplateMode | string): StoreTemplateId {
  if (mode === 'blank') return 'minimal_grid';
  const match = DIGITAL_TEMPLATES.find((t) => t.id === mode);
  return match ? match.legacyTemplate : 'featured_hero';
}

export function createDefaultThemeConfig(
  storeName: string,
  templateId: StoreTemplateId = 'featured_hero',
  accentOverride?: string,
  builderTemplateId?: DigitalTemplateMode
): StoreThemeConfig {
  const preset =
    STORE_TEMPLATE_PRESETS.find((p) => p.id === templateId) || STORE_TEMPLATE_PRESETS[1];
  const cleanName = String(storeName || 'Creator Studio').trim();
  return {
    template: preset.id,
    templateId: builderTemplateId,
    logoUrl: '',
    faviconUrl: '',
    accentColor: accentOverride || preset.accentColor,
    defaultTheme: preset.defaultTheme,
    heroTitle: `${cleanName} — Digital Software & Tools`,
    heroSubtitle:
      'Production-ready codebases, scripts, and automation kits with instant crypto delivery.',
    heroCtaLabel: 'Explore Catalog',
    heroMediaType: 'gradient',
    heroMediaUrl: '',
    featuredProductIds: [],
    aboutMarkdown: `### About ${cleanName}\n\nAll releases include instant automated delivery, checksum verification, and cryptographic license keys.\n\n- Instant **USDT / BTC / ETH / TON** checkout\n- Lifetime updates for current major version\n- Direct technical support via Telegram or GitHub`,
    socials: {
      github: '',
      telegram: '',
      twitter: '',
      discord: '',
      contactEmail: '',
    },
    sections: preset.sections.map((s) => ({ ...s })),
  };
}

export type StorefrontViewContext =
  | { mode: 'marketplace' }
  | { mode: 'embedded'; slug: string }
  | { mode: 'standalone'; slugOrHost: string; isHostBased: boolean };

function parsePlatformHosts(rawHosts: string, marketplaceDomain: string): Set<string> {
  const cleanDomain = String(marketplaceDomain || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '');
  const extraHosts = String(rawHosts || '')
    .split(',')
    .map((h) => h.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, ''))
    .filter(Boolean);

  return new Set([
    'localhost',
    '127.0.0.1',
    ...(cleanDomain ? [cleanDomain, `www.${cleanDomain}`] : []),
    ...extraHosts,
  ]);
}

const EXTRA_PLATFORM_HOSTS_RAW = readRuntimeEnv('VITE_PLATFORM_HOSTS');

export function resolveStorefrontContext(
  hostnameRaw: string,
  pathnameRaw: string,
  config: { marketplaceDomain?: string; platformHostsRaw?: string } = {}
): StorefrontViewContext {
  const marketplaceDomain = (config.marketplaceDomain ?? MARKETPLACE_DOMAIN)
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '');
  const platformHosts = parsePlatformHosts(
    config.platformHostsRaw ?? EXTRA_PLATFORM_HOSTS_RAW,
    marketplaceDomain
  );

  const hostname = String(hostnameRaw || '')
    .trim()
    .toLowerCase()
    .replace(/:\d+$/, '');
  const pathname = String(pathnameRaw || '/').trim();

  // Preview standalone path (/s/:slug) always enters standalone Mode B
  const standalonePathMatch = pathname.match(/^\/s\/([a-z0-9-]+)\/?$/i);
  if (standalonePathMatch) {
    return {
      mode: 'standalone',
      slugOrHost: standalonePathMatch[1].toLowerCase(),
      isHostBased: false,
    };
  }

  // Host-based detection for subdomains (*.<marketplaceDomain>) or custom domains
  if (
    hostname &&
    !platformHosts.has(hostname) &&
    !hostname.endsWith('.run.app') &&
    !hostname.endsWith('.googleusercontent.com') &&
    !hostname.endsWith('.pages.dev') &&
    !hostname.endsWith('.web.app')
  ) {
    if (marketplaceDomain && hostname.endsWith(`.${marketplaceDomain}`)) {
      const sub = hostname.slice(0, -`.${marketplaceDomain}`.length);
      if (sub && sub !== 'www' && isValidStoreSlug(sub)) {
        return { mode: 'standalone', slugOrHost: sub, isHostBased: true };
      }
    } else if (hostname.includes('.')) {
      return { mode: 'standalone', slugOrHost: hostname, isHostBased: true };
    }
  }

  // Embedded marketplace storefront (/ @slug)
  const embeddedMatch = pathname.match(/^\/@([a-z0-9-]+)\/?$/i);
  if (embeddedMatch) {
    return { mode: 'embedded', slug: embeddedMatch[1].toLowerCase() };
  }

  return { mode: 'marketplace' };
}

export function detectStorefrontContext(
  hostnameRaw: string,
  pathnameRaw: string
): StorefrontViewContext {
  return resolveStorefrontContext(hostnameRaw, pathnameRaw);
}

export function sanitizePastedPriceText(text: string): string {
  const cleaned = String(text || '')
    .replace(/[^0-9.]/g, '')
    .replace(/^(\d*\.?\d*).*$/, '$1');
  return cleaned;
}

export function clampPriceValue(raw: string | number, min = 0, max = 1000000): number | null {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num)) return null;
  if (num < min) return min;
  if (num > max) return max;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

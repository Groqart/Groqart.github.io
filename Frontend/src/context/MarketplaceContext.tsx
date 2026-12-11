import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import type {
  AuthUser,
  CryptoCurrency,
  DigitalTemplateMode,
  Order,
  PaymentGatewayId,
  Product,
  ProductLicenseTier,
  SellerProfile,
  StorePaymentConfig,
  StoreRecord,
  StoreTemplateId,
  StoreThemeConfig,
  UserRole,
} from '../types/marketplace';
import { getPayCurrencyTicker } from '../utils/nowpaymentsLogic';
import {
  resolveTheme,
  type ResolvedTheme,
  type ThemePreference,
} from '../utils/catalogLogic';
import { MARKETPLACE_DOMAIN, normalizeLoginIdentifier } from '../utils/storefrontLogic';
import { API_BASE } from '../utils/apiBase';
import {
  privateKeyToAddress,
  signPersonalMessageWithPrivateKey,
} from '../server/authCrypto';

const AUTH_TOKEN_KEY = 'nexusbyte_auth_token';
const BUYER_EMAIL_KEY = 'nexusbyte_buyer_email';
const THEME_STORAGE_KEY = 'zenxusbay_theme';

export function normalizeStoreRecord(raw: unknown): StoreRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, any>;
  const rawTheme = r.themeConfig && typeof r.themeConfig === 'object' ? (r.themeConfig as Record<string, any>) : {};
  const rawSocials = rawTheme.socials && typeof rawTheme.socials === 'object' ? (rawTheme.socials as Record<string, any>) : {};
  const rawPayment =
    r.paymentConfig && typeof r.paymentConfig === 'object' ? (r.paymentConfig as Record<string, any>) : {};

  const hasApiKey = Boolean(rawPayment.hasApiKey ?? r.hasCustomApiKey ?? rawTheme.hasCustomApiKey ?? false);
  const rawGateway = rawPayment.gateway || r.gateway;
  const gateway: PaymentGatewayId =
    rawGateway === 'cryptomus' || rawGateway === 'walletconnect' ? rawGateway : 'nowpayments';
  const rawCurr = rawPayment.preferredCurrency || r.preferredCurrency;
  const preferredCurrency: StorePaymentConfig['preferredCurrency'] =
    rawCurr === 'BTC' || rawCurr === 'ETH' || rawCurr === 'SOL' || rawCurr === 'TON' ? rawCurr : 'USDT';

  const themeConfig: StoreThemeConfig = {
    template:
      rawTheme.template === 'featured_hero' || rawTheme.template === 'developer_portfolio'
        ? rawTheme.template
        : 'minimal_grid',
    templateId: rawTheme.templateId,
    logoUrl: typeof rawTheme.logoUrl === 'string' ? rawTheme.logoUrl : '',
    faviconUrl: typeof rawTheme.faviconUrl === 'string' ? rawTheme.faviconUrl : '',
    accentColor: typeof rawTheme.accentColor === 'string' && rawTheme.accentColor ? rawTheme.accentColor : '#0EA5E9',
    defaultTheme: rawTheme.defaultTheme === 'light' ? 'light' : 'dark',
    heroTitle: typeof rawTheme.heroTitle === 'string' ? rawTheme.heroTitle : String(r.name || ''),
    heroSubtitle: typeof rawTheme.heroSubtitle === 'string' ? rawTheme.heroSubtitle : '',
    heroCtaLabel: typeof rawTheme.heroCtaLabel === 'string' && rawTheme.heroCtaLabel ? rawTheme.heroCtaLabel : 'Browse Catalog',
    heroMediaType:
      rawTheme.heroMediaType === 'image' || rawTheme.heroMediaType === 'video' ? rawTheme.heroMediaType : 'gradient',
    heroMediaUrl: typeof rawTheme.heroMediaUrl === 'string' ? rawTheme.heroMediaUrl : '',
    featuredProductIds: Array.isArray(rawTheme.featuredProductIds) ? rawTheme.featuredProductIds : [],
    aboutMarkdown: typeof rawTheme.aboutMarkdown === 'string' ? rawTheme.aboutMarkdown : '',
    socials: {
      github: typeof rawSocials.github === 'string' ? rawSocials.github : '',
      telegram: typeof rawSocials.telegram === 'string' ? rawSocials.telegram : '',
      twitter: typeof rawSocials.twitter === 'string' ? rawSocials.twitter : '',
      discord: typeof rawSocials.discord === 'string' ? rawSocials.discord : '',
      contactEmail: typeof rawSocials.contactEmail === 'string' ? rawSocials.contactEmail : '',
    },
    sections: Array.isArray(rawTheme.sections) ? rawTheme.sections : [],
  };

  const paymentConfig: StorePaymentConfig = {
    gateway,
    walletAddress:
      typeof rawPayment.walletAddress === 'string'
        ? rawPayment.walletAddress
        : typeof r.walletAddress === 'string'
        ? r.walletAddress
        : '',
    apiKeyMasked:
      typeof rawPayment.apiKeyMasked === 'string' && rawPayment.apiKeyMasked
        ? rawPayment.apiKeyMasked
        : hasApiKey
        ? '••••••'
        : '',
    hasApiKey,
    preferredCurrency,
  };

  return {
    ...(r as unknown as StoreRecord),
    themeConfig,
    paymentConfig,
  };
}

export interface PendingCheckout {
  product: Product;
  cryptoCurrency: CryptoCurrency;
  selectedTier?: ProductLicenseTier;
  storeContext?: {
    storeName: string;
    storeSlug: string;
    gateway: PaymentGatewayId;
    isStandalone: boolean;
    hasApiKey?: boolean;
  };
}

interface MarketplaceContextType {
  products: Product[];
  isProductsLoading: boolean;
  orders: Order[];
  ordersEmailLinked: boolean;
  ordersHint: string | null;
  cart: Product[];
  isCartOpen: boolean;
  isSidebarOpen: boolean;
  themePreference: ThemePreference;
  resolvedTheme: ResolvedTheme;
  currentRole: UserRole;
  pendingCheckout: PendingCheckout | null;
  toastMessage: string | null;
  authToken: string | null;
  user: AuthUser | null;
  seller: SellerProfile | null;
  vendorStore: StoreRecord | null;
  isCreateStoreOpen: boolean;
  isAuthLoading: boolean;
  setIsCartOpen: (open: boolean) => void;
  setIsSidebarOpen: (open: boolean) => void;
  setIsCreateStoreOpen: (open: boolean) => void;
  toggleSidebar: () => void;
  setThemePreference: (pref: ThemePreference) => void;
  setCurrentRole: (role: UserRole) => void;
  setPendingCheckout: (checkout: PendingCheckout | null) => void;
  showToast: (msg: string) => void;
  addToCart: (product: Product) => void;
  removeFromCart: (id: string) => void;
  clearCart: () => void;
  initiateBuy: (
    product: Product,
    cryptoCurrency?: CryptoCurrency,
    options?: {
      selectedTier?: ProductLicenseTier;
      storeContext?: PendingCheckout['storeContext'];
    }
  ) => void;
  createPaymentCheckout: (
    buyerEmail: string,
    overrideCurrency?: CryptoCurrency,
    promoCode?: string
  ) => Promise<{ ok: boolean; error?: string; invoiceUrl?: string }>;
  requestMagicLink: (
    email: string,
    redirectPath?: string
  ) => Promise<{ ok: boolean; error?: string; devVerifyUrl?: string }>;
  verifyMagicToken: (token: string) => Promise<{ ok: boolean; error?: string }>;
  completeSessionWithToken: (token: string) => Promise<{ ok: boolean; error?: string }>;
  loginWithPassword: (
    identifier: string,
    password: string
  ) => Promise<{ ok: boolean; requires2fa?: boolean; tempToken?: string; error?: string }>;
  verify2faLogin: (tempToken: string, code: string) => Promise<{ ok: boolean; error?: string }>;
  loginWithOAuth: (
    provider: 'google' | 'github' | 'discord',
    redirectPath?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  loginWithTelegram: (
    payload: Record<string, unknown>
  ) => Promise<{ ok: boolean; error?: string }>;
  loginWithWallet: (options?: {
    useSandboxWallet?: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  setAccountPassword: (input: {
    currentPassword?: string;
    newPassword: string;
    email?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  linkAccountEmail: (email: string) => Promise<{ ok: boolean; error?: string }>;
  setupTwoFactor: () => Promise<{
    ok: boolean;
    secret?: string;
    otpauthUri?: string;
    error?: string;
  }>;
  confirmTwoFactor: (code: string) => Promise<{ ok: boolean; error?: string }>;
  disableTwoFactor: (code: string) => Promise<{ ok: boolean; error?: string }>;
  completeVendorOnboarding: (
    displayName: string,
    walletAddress: string
  ) => Promise<{ ok: boolean; error?: string }>;
  createStore: (input: {
    name: string;
    slug: string;
    template: StoreTemplateId;
    templateId?: DigitalTemplateMode;
    accentColor?: string;
    walletAddress?: string;
    gateway?: PaymentGatewayId;
    apiKey?: string;
  }) => Promise<{ ok: boolean; error?: string; store?: StoreRecord }>;
  updateVendorStore: (patch: {
    name?: string;
    isPublicInFeed?: boolean;
    customDomain?: string | null;
    themeConfig?: StoreThemeConfig;
    gateway?: PaymentGatewayId;
    walletAddress?: string;
    apiKey?: string;
    preferredCurrency?: 'USDT' | 'BTC' | 'ETH' | 'SOL' | 'TON';
  }) => Promise<{ ok: boolean; error?: string; store?: StoreRecord }>;
  verifyStoreDns: () => Promise<{ ok: boolean; error?: string; store?: StoreRecord }>;
  fetchVendorStore: () => Promise<void>;
  logout: () => void;
  addProduct: (product: Product) => void;
  removeProduct: (id: string) => void;
  fetchOrders: () => Promise<void>;
  fetchProducts: () => Promise<void>;
  refreshAuth: () => Promise<void>;
}

const MarketplaceContext = createContext<MarketplaceContextType | undefined>(undefined);

export const MarketplaceProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [isProductsLoading, setIsProductsLoading] = useState(true);
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersEmailLinked, setOrdersEmailLinked] = useState(true);
  const [ordersHint, setOrdersHint] = useState<string | null>(null);
  const [cart, setCart] = useState<Product[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [themePreference, setThemePreferenceState] = useState<ThemePreference>('system');
  const [systemPrefersDark, setSystemPrefersDark] = useState(false);
  const [currentRole, setCurrentRole] = useState<UserRole>('buyer');
  const [pendingCheckout, setPendingCheckout] = useState<PendingCheckout | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [authToken, setAuthToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [seller, setSeller] = useState<SellerProfile | null>(null);
  const [vendorStore, setVendorStore] = useState<StoreRecord | null>(null);
  const [isCreateStoreOpen, setIsCreateStoreOpen] = useState(false);
  const [isAuthLoading, setIsAuthLoading] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const storedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    if (storedTheme === 'light' || storedTheme === 'dark' || storedTheme === 'system') {
      setThemePreferenceState(storedTheme);
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    setSystemPrefersDark(mq.matches);
    const handleChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', handleChange);

    if (window.innerWidth < 1024) {
      setIsSidebarOpen(false);
    }
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  const resolvedTheme = resolveTheme(themePreference, systemPrefersDark);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('dark', resolvedTheme === 'dark');
  }, [resolvedTheme]);

  const setThemePreference = useCallback((pref: ThemePreference) => {
    setThemePreferenceState(pref);
    if (typeof window !== 'undefined') {
      localStorage.setItem(THEME_STORAGE_KEY, pref);
    }
  }, []);

  const toggleSidebar = useCallback(() => {
    setIsSidebarOpen((prev) => !prev);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  }, []);

  const fetchProducts = useCallback(async () => {
    try {
      setIsProductsLoading(true);
      const res = await fetch(`${API_BASE}/api/products`);
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        if (Array.isArray(data.products)) {
          setProducts(data.products);
        }
      }
    } catch {
      // keep existing state on transient network error
    } finally {
      setIsProductsLoading(false);
    }
  }, []);

  const fetchOrdersWithToken = useCallback(async (token: string | null) => {
    if (!token) {
      setOrders([]);
      setOrdersEmailLinked(true);
      setOrdersHint(null);
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/api/orders/my`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        setOrders([]);
        setOrdersEmailLinked(true);
        setOrdersHint(null);
        return;
      }
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        setOrders(Array.isArray(data.orders) ? data.orders : []);
        setOrdersEmailLinked(data.emailLinked !== false);
        setOrdersHint(typeof data.hint === 'string' ? data.hint : null);
      }
    } catch {
      // ignore transient error
    }
  }, []);

  const refreshAuth = useCallback(async () => {
    if (typeof window === 'undefined') return;
    const stored = localStorage.getItem(AUTH_TOKEN_KEY);
    if (!stored) {
      setAuthToken(null);
      setUser(null);
      setSeller(null);
      setVendorStore(null);
      setOrders([]);
      setOrdersEmailLinked(true);
      setOrdersHint(null);
      setIsAuthLoading(false);
      return;
    }

    try {
      setIsAuthLoading(true);
      const res = await fetch(`${API_BASE}/api/auth/me`, {
        headers: { Authorization: `Bearer ${stored}` },
      });
      if (!res.ok) {
        localStorage.removeItem(AUTH_TOKEN_KEY);
        setAuthToken(null);
        setUser(null);
        setSeller(null);
        setVendorStore(null);
        setOrders([]);
        setOrdersEmailLinked(true);
        setOrdersHint(null);
        return;
      }
      const data = await res.json();
      setAuthToken(stored);
      setUser(data.user || null);
      setSeller(data.seller || null);
      setVendorStore(normalizeStoreRecord(data.store));
      if (data.user?.role === 'admin') {
        setCurrentRole('admin');
      } else if (data.seller) {
        setCurrentRole('vendor');
      }
      await fetchOrdersWithToken(stored);
    } catch {
      // keep token if offline
    } finally {
      setIsAuthLoading(false);
    }
  }, [fetchOrdersWithToken]);

  useEffect(() => {
    fetchProducts();
    refreshAuth();
  }, [fetchProducts, refreshAuth]);

  const fetchOrders = useCallback(async () => {
    await fetchOrdersWithToken(authToken);
  }, [authToken, fetchOrdersWithToken]);

  const addToCart = (product: Product) => {
    if (!cart.some((item) => item.id === product.id)) {
      setCart((prev) => [...prev, product]);
      showToast(`Saved "${product.title}" for quick checkout`);
    } else {
      showToast('Product is already in your saved list');
    }
  };

  const removeFromCart = (id: string) => {
    setCart((prev) => prev.filter((item) => item.id !== id));
  };

  const clearCart = () => {
    setCart([]);
  };

  const initiateBuy = (
    product: Product,
    cryptoCurrency: CryptoCurrency = 'USDT',
    options?: {
      selectedTier?: ProductLicenseTier;
      storeContext?: PendingCheckout['storeContext'];
    }
  ) => {
    if (typeof window === 'undefined') return;
    setIsCartOpen(false);
    setPendingCheckout({
      product,
      cryptoCurrency,
      selectedTier: options?.selectedTier,
      storeContext: options?.storeContext,
    });
  };

  const createPaymentCheckout = async (
    buyerEmailInput: string,
    overrideCurrency?: CryptoCurrency,
    promoCode?: string
  ) => {
    if (!pendingCheckout) {
      return { ok: false, error: 'No product selected for checkout' };
    }
    const email = buyerEmailInput.trim().toLowerCase();
    if (!email || !email.includes('@')) {
      return { ok: false, error: 'Please enter a valid email address' };
    }

    if (typeof window !== 'undefined') {
      localStorage.setItem(BUYER_EMAIL_KEY, email);
    }

    const chosenCurrency = overrideCurrency || pendingCheckout.cryptoCurrency;
    const payCurrency = getPayCurrencyTicker(chosenCurrency);
    const normalizedPromo = promoCode?.trim().toUpperCase();

    try {
      const res = await fetch(`${API_BASE}/api/create-payment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_id: pendingCheckout.product.id,
          buyer_email: email,
          pay_currency: payCurrency,
          tier_id: pendingCheckout.selectedTier?.id,
          promo_code: normalizedPromo || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.invoice_url) {
        return {
          ok: false,
          error: data.error || 'Failed to initialize crypto checkout',
        };
      }

      setPendingCheckout(null);
      return { ok: true, invoiceUrl: data.invoice_url };
    } catch {
      return { ok: false, error: 'Network error contacting payment gateway' };
    }
  };

  const requestMagicLink = async (emailInput: string, redirectPath = '/purchases') => {
    const normalized = normalizeLoginIdentifier(emailInput);
    if (!normalized.valid) {
      return { ok: false, error: 'Valid email address (or "admin") is required' };
    }
    try {
      const res = await fetch(`${API_BASE}/api/auth/request-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: normalized.email, redirectPath }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error || 'Failed to send magic link' };
      }
      return { ok: true, devVerifyUrl: data.devVerifyUrl };
    } catch {
      return { ok: false, error: 'Network error sending magic link' };
    }
  };

  const applyAuthenticatedSession = useCallback(
    async (
      token: string,
      payload?: { user?: AuthUser | null; seller?: SellerProfile | null; store?: StoreRecord | null }
    ) => {
      if (typeof window !== 'undefined') {
        localStorage.setItem(AUTH_TOKEN_KEY, token);
      }
      setAuthToken(token);

      if (payload?.user) {
        setUser(payload.user);
        setSeller(payload.seller || null);
        if (payload.store !== undefined) {
          setVendorStore(normalizeStoreRecord(payload.store));
        }
        if (payload.user.role === 'admin') {
          setCurrentRole('admin');
        } else if (payload.seller) {
          setCurrentRole('vendor');
        }
      }

      try {
        const meRes = await fetch(`${API_BASE}/api/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (meRes.ok) {
          const meData = await meRes.json();
          setUser(meData.user || payload?.user || null);
          setSeller(meData.seller || payload?.seller || null);
          setVendorStore(normalizeStoreRecord(meData.store));
          if (meData.user?.role === 'admin') {
            setCurrentRole('admin');
          } else if (meData.seller) {
            setCurrentRole('vendor');
          }
        }
      } catch {
        // keep initial payload
      }
      await fetchOrdersWithToken(token);
    },
    [fetchOrdersWithToken]
  );

  const completeSessionWithToken = useCallback(
    async (token: string) => {
      const clean = String(token || '').trim();
      if (!clean) return { ok: false, error: 'Missing authentication token' };
      try {
        const meRes = await fetch(`${API_BASE}/api/auth/me`, {
          headers: { Authorization: `Bearer ${clean}` },
        });
        const meData = await meRes.json().catch(() => ({}));
        if (!meRes.ok || !meData.user) {
          return { ok: false, error: meData.error || 'Invalid or expired session token' };
        }
        await applyAuthenticatedSession(clean, meData);
        showToast(`Signed in as ${meData.user.displayName || meData.user.email || 'user'}`);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error completing sign-in' };
      }
    },
    [applyAuthenticatedSession, showToast]
  );

  const verifyMagicToken = async (token: string) => {
    try {
      const res = await fetch(`${API_BASE}/api/auth/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const data = await res.json();
      if (!res.ok || !data.token) {
        return { ok: false, error: data.error || 'Invalid or expired magic link' };
      }
      await applyAuthenticatedSession(data.token, data);
      showToast(`Signed in as ${data.user?.email || data.user?.displayName || 'user'}`);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error verifying magic link' };
    }
  };

  const loginWithPassword: MarketplaceContextType['loginWithPassword'] = async (
    identifier,
    password
  ) => {
    try {
      const res = await fetch(`${API_BASE}/api/auth/login-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error || 'Sign-in failed' };
      }
      if (data.requires2fa && data.tempToken) {
        return { ok: true, requires2fa: true, tempToken: data.tempToken };
      }
      if (!data.token) {
        return { ok: false, error: 'Missing session token in response' };
      }
      await applyAuthenticatedSession(data.token, data);
      showToast(`Welcome back, ${data.user?.displayName || data.user?.email || 'user'}`);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error during password sign-in' };
    }
  };

  const verify2faLogin: MarketplaceContextType['verify2faLogin'] = async (tempToken, code) => {
    try {
      const res = await fetch(`${API_BASE}/api/auth/verify-2fa`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tempToken, code: code.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.token) {
        return { ok: false, error: data.error || 'Invalid 2FA verification code' };
      }
      await applyAuthenticatedSession(data.token, data);
      showToast(`Signed in as ${data.user?.displayName || data.user?.email || 'user'}`);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error verifying 2FA code' };
    }
  };

  const loginWithOAuth: MarketplaceContextType['loginWithOAuth'] = async (
    provider,
    redirectPath = '/purchases'
  ) => {
    try {
      const res = await fetch(
        `${API_BASE}/api/auth/oauth/${provider}/start?redirect=${encodeURIComponent(redirectPath)}&format=json`
      );
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error || `Failed to start ${provider} sign-in` };
      }

      if (data.mode === 'sandbox' && data.sandboxCallbackUrl) {
        const cbRes = await fetch(`${API_BASE}${data.sandboxCallbackUrl}`);
        const cbData = await cbRes.json();
        if (!cbRes.ok || !cbData.token) {
          return { ok: false, error: cbData.error || 'Sandbox OAuth sign-in failed' };
        }
        await applyAuthenticatedSession(cbData.token, cbData);
        showToast(`Signed in via ${provider[0].toUpperCase()}${provider.slice(1)}`);
        return { ok: true };
      }

      if (!data.url) {
        return { ok: false, error: 'OAuth authorization URL unavailable' };
      }

      return await new Promise<{ ok: boolean; error?: string }>((resolve) => {
        const popup = window.open(data.url, 'oauth_popup', 'width=600,height=700');
        if (!popup) {
          resolve({
            ok: false,
            error: 'Popup was blocked by your browser. Please allow popups for this site.',
          });
          return;
        }

        let settled = false;
        const cleanup = () => {
          window.removeEventListener('message', onMessage);
          clearInterval(pollTimer);
        };

        const onMessage = async (event: MessageEvent) => {
          const origin = event.origin || '';
          const trustedOrigins = new Set<string>([window.location.origin]);
          if (API_BASE) {
            try {
              trustedOrigins.add(new URL(API_BASE, window.location.origin).origin);
            } catch {
              // ignore malformed API_BASE
            }
          }
          if (!trustedOrigins.has(origin)) return;

          if (event.data?.type === 'OAUTH_AUTH_SUCCESS' && event.data?.token) {
            settled = true;
            cleanup();
            const sessionRes = await completeSessionWithToken(String(event.data.token));
            resolve(sessionRes);
          } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
            settled = true;
            cleanup();
            resolve({ ok: false, error: event.data.error || 'OAuth authentication failed' });
          }
        };

        window.addEventListener('message', onMessage);
        const pollTimer = setInterval(() => {
          if (popup.closed && !settled) {
            cleanup();
            resolve({ ok: false, error: 'OAuth sign-in window was closed before completing' });
          }
        }, 400);
      });
    } catch {
      return { ok: false, error: `Network error starting ${provider} sign-in` };
    }
  };

  const loginWithTelegram: MarketplaceContextType['loginWithTelegram'] = async (payload) => {
    try {
      const res = await fetch(`${API_BASE}/api/auth/telegram`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.token) {
        return { ok: false, error: data.error || 'Telegram sign-in failed' };
      }
      await applyAuthenticatedSession(data.token, data);
      showToast(`Signed in via Telegram (${data.user?.displayName || 'User'})`);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error during Telegram sign-in' };
    }
  };

  const loginWithWallet: MarketplaceContextType['loginWithWallet'] = async (options) => {
    try {
      const ethereum = (
        window as unknown as {
          ethereum?: {
            request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
          };
        }
      ).ethereum;

      let walletAddress = '';
      let sandboxPrivKey: string | null = null;

      if (ethereum && !options?.useSandboxWallet) {
        const accounts = (await ethereum.request({ method: 'eth_requestAccounts' })) as string[];
        if (!Array.isArray(accounts) || !accounts[0]) {
          return { ok: false, error: 'No wallet account selected' };
        }
        walletAddress = accounts[0];
      } else if (options?.useSandboxWallet || !ethereum) {
        if (!options?.useSandboxWallet && !ethereum) {
          return {
            ok: false,
            error: 'No Web3 wallet extension (MetaMask / Rabby) detected in this browser.',
          };
        }
        const keyBytes = new Uint8Array(32);
        crypto.getRandomValues(keyBytes);
        sandboxPrivKey = Array.from(keyBytes)
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
        walletAddress = privateKeyToAddress(sandboxPrivKey);
      }

      const nonceRes = await fetch(`${API_BASE}/api/auth/wallet/nonce`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ walletAddress }),
      });
      const nonceData = await nonceRes.json();
      if (!nonceRes.ok || !nonceData.nonce || !nonceData.message) {
        return { ok: false, error: nonceData.error || 'Failed to generate wallet sign-in challenge' };
      }

      let signature = '';
      if (sandboxPrivKey) {
        signature = await signPersonalMessageWithPrivateKey(sandboxPrivKey, nonceData.message);
      } else if (ethereum) {
        signature = (await ethereum.request({
          method: 'personal_sign',
          params: [nonceData.message, walletAddress],
        })) as string;
      }

      const verifyRes = await fetch(`${API_BASE}/api/auth/wallet/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          walletAddress,
          nonce: nonceData.nonce,
          signature,
        }),
      });
      const verifyData = await verifyRes.json();
      if (!verifyRes.ok || !verifyData.token) {
        return { ok: false, error: verifyData.error || 'Wallet signature verification failed' };
      }

      await applyAuthenticatedSession(verifyData.token, verifyData);
      showToast(`Wallet connected (${walletAddress.slice(0, 6)}...${walletAddress.slice(-4)})`);
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Wallet connection canceled or failed';
      return { ok: false, error: msg };
    }
  };

  const setAccountPassword: MarketplaceContextType['setAccountPassword'] = async (input) => {
    if (!authToken) return { ok: false, error: 'Please sign in first' };
    try {
      const res = await fetch(`${API_BASE}/api/auth/security/set-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(input),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error || 'Failed to update password' };
      }
      if (data.user) setUser(data.user);
      showToast('Password & login settings saved');
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error saving password' };
    }
  };

  const linkAccountEmail: MarketplaceContextType['linkAccountEmail'] = async (emailInput) => {
    if (!authToken) return { ok: false, error: 'Please sign in first' };
    try {
      const res = await fetch(`${API_BASE}/api/auth/security/link-email`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ email: emailInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error || 'Failed to link email address' };
      }
      if (data.user) setUser(data.user);
      await fetchOrdersWithToken(authToken);
      showToast('Email address linked to your account');
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error linking email address' };
    }
  };

  const setupTwoFactor: MarketplaceContextType['setupTwoFactor'] = async () => {
    if (!authToken) return { ok: false, error: 'Please sign in first' };
    try {
      const res = await fetch(`${API_BASE}/api/auth/security/2fa/setup`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (!res.ok || !data.secret || !data.otpauthUri) {
        return { ok: false, error: data.error || 'Could not initialize 2FA setup' };
      }
      return { ok: true, secret: data.secret, otpauthUri: data.otpauthUri };
    } catch {
      return { ok: false, error: 'Network error initializing 2FA' };
    }
  };

  const confirmTwoFactor: MarketplaceContextType['confirmTwoFactor'] = async (code) => {
    if (!authToken) return { ok: false, error: 'Please sign in first' };
    try {
      const res = await fetch(`${API_BASE}/api/auth/security/2fa/confirm`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ code: code.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error || 'Invalid 6-digit verification code' };
      }
      if (data.user) setUser(data.user);
      showToast('Two-factor authentication (2FA) enabled');
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error confirming 2FA' };
    }
  };

  const disableTwoFactor: MarketplaceContextType['disableTwoFactor'] = async (code) => {
    if (!authToken) return { ok: false, error: 'Please sign in first' };
    try {
      const res = await fetch(`${API_BASE}/api/auth/security/2fa/disable`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ code: code.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error || 'Invalid 6-digit verification code' };
      }
      if (data.user) setUser(data.user);
      showToast('Two-factor authentication disabled');
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error disabling 2FA' };
    }
  };

  const fetchVendorStore = useCallback(async () => {
    if (!authToken) {
      setVendorStore(null);
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/api/vendor/store`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        setVendorStore(normalizeStoreRecord(data.store));
      }
    } catch {
      // ignore offline
    }
  }, [authToken]);

  const completeVendorOnboarding = async (displayName: string, walletAddress: string) => {
    if (!authToken) {
      return { ok: false, error: 'Please sign in first' };
    }
    try {
      const res = await fetch(`${API_BASE}/api/vendor/onboarding`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          display_name: displayName.trim(),
          wallet_address: walletAddress.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error || 'Vendor onboarding failed' };
      }
      setUser(data.user || user);
      setSeller(data.seller || null);
      setCurrentRole('vendor');
      showToast('Vendor profile & payout wallet saved!');
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error saving vendor profile' };
    }
  };

  const createStore: MarketplaceContextType['createStore'] = async (input) => {
    if (!authToken) {
      return { ok: false, error: 'Please sign in first' };
    }
    try {
      const res = await fetch(`${API_BASE}/api/stores`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(input),
      });
      const data = await res.json();
      const normalizedStore = normalizeStoreRecord(data.store);
      if (!res.ok || !normalizedStore) {
        return { ok: false, error: data.error || 'Failed to launch storefront' };
      }
      setVendorStore(normalizedStore);
      if (data.user) setUser(data.user);
      if (data.seller) setSeller(data.seller);
      setCurrentRole('vendor');
      showToast(`Store "${normalizedStore.name}" launched!`);
      return { ok: true, store: normalizedStore };
    } catch {
      return { ok: false, error: 'Network error creating store' };
    }
  };

  const updateVendorStore: MarketplaceContextType['updateVendorStore'] = async (patch) => {
    if (!authToken) {
      return { ok: false, error: 'Please sign in first' };
    }
    try {
      const res = await fetch(`${API_BASE}/api/vendor/store`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      const normalizedStore = normalizeStoreRecord(data.store);
      if (!res.ok || !normalizedStore) {
        return { ok: false, error: data.error || 'Failed to save store configuration' };
      }
      setVendorStore(normalizedStore);
      await fetchProducts();
      showToast('Storefront configuration saved');
      return { ok: true, store: normalizedStore };
    } catch {
      return { ok: false, error: 'Network error updating store' };
    }
  };

  const verifyStoreDns: MarketplaceContextType['verifyStoreDns'] = async () => {
    if (!authToken) {
      return { ok: false, error: 'Please sign in first' };
    }
    try {
      const res = await fetch(`${API_BASE}/api/vendor/store/verify-dns`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      const normalizedStore = normalizeStoreRecord(data.store);
      if (!res.ok || !normalizedStore) {
        return { ok: false, error: data.error || 'DNS verification failed' };
      }
      setVendorStore(normalizedStore);
      if (data.verified) {
        showToast(`DNS verified & SSL active for ${normalizedStore.customDomain}`);
      } else {
        showToast(data.message || `DNS verification pending for ${normalizedStore.customDomain}`);
      }
      return { ok: true, store: normalizedStore };
    } catch {
      return { ok: false, error: 'Network error checking DNS' };
    }
  };

  const logout = () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(AUTH_TOKEN_KEY);
    }
    setAuthToken(null);
    setUser(null);
    setSeller(null);
    setVendorStore(null);
    setOrders([]);
    setOrdersEmailLinked(true);
    setOrdersHint(null);
    setCurrentRole('buyer');
    showToast('Signed out');
  };

  const addProduct = (newProd: Product) => {
    if (newProd.status === 'published' || !newProd.status) {
      setProducts((prev) => [newProd, ...prev.filter((p) => p.id !== newProd.id)]);
      showToast(`Product "${newProd.title}" published!`);
    } else {
      showToast(`Product "${newProd.title}" submitted for moderation review`);
    }
    fetchProducts();
  };

  const removeProduct = (id: string) => {
    setProducts((prev) => prev.filter((p) => p.id !== id));
    showToast('Product removed from active catalog');
  };

  return (
    <MarketplaceContext.Provider
      value={{
        products,
        isProductsLoading,
        orders,
        ordersEmailLinked,
        ordersHint,
        cart,
        isCartOpen,
        isSidebarOpen,
        themePreference,
        resolvedTheme,
        currentRole,
        pendingCheckout,
        toastMessage,
        authToken,
        user,
        seller,
        vendorStore,
        isCreateStoreOpen,
        isAuthLoading,
        setIsCartOpen,
        setIsSidebarOpen,
        setIsCreateStoreOpen,
        toggleSidebar,
        setThemePreference,
        setCurrentRole,
        setPendingCheckout,
        showToast,
        addToCart,
        removeFromCart,
        clearCart,
        initiateBuy,
        createPaymentCheckout,
        requestMagicLink,
        verifyMagicToken,
        completeSessionWithToken,
        loginWithPassword,
        verify2faLogin,
        loginWithOAuth,
        loginWithTelegram,
        loginWithWallet,
        setAccountPassword,
        linkAccountEmail,
        setupTwoFactor,
        confirmTwoFactor,
        disableTwoFactor,
        completeVendorOnboarding,
        createStore,
        updateVendorStore,
        verifyStoreDns,
        fetchVendorStore,
        logout,
        addProduct,
        removeProduct,
        fetchOrders,
        fetchProducts,
        refreshAuth,
      }}
    >
      {children}
    </MarketplaceContext.Provider>
  );
};

export const useMarketplace = () => {
  const ctx = useContext(MarketplaceContext);
  if (!ctx) throw new Error('useMarketplace must be used within MarketplaceProvider');
  return ctx;
};

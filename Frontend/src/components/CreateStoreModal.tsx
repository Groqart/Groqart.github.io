import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Store,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Globe,
  LayoutGrid,
  Wallet,
  ArrowRight,
  ArrowLeft,
  Loader2,
  ExternalLink,
  Wand2,
  FilePlus2,
} from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import {
  DIGITAL_TEMPLATES,
  mapDigitalTemplateToLegacy,
  slugifyStoreName,
  isValidStoreSlug,
  isValidCryptoWallet,
  MARKETPLACE_DOMAIN,
} from '../utils/storefrontLogic';
import type { DigitalTemplateMode, PaymentGatewayId } from '../types/marketplace';
import { API_BASE } from '../utils/apiBase';
import { AuthCard } from './AuthCard';
import { useModalDismiss } from '../utils/useModalDismiss';

const ACCENT_SWATCHES = ['#3B82F6', '#18181B', '#FF3E00', '#2563EB', '#78350F', '#10B981'];

export const CreateStoreModal: React.FC = () => {
  const {
    user,
    seller,
    authToken,
    vendorStore,
    isCreateStoreOpen,
    setIsCreateStoreOpen,
    createStore,
  } = useMarketplace();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [slugStatus, setSlugStatus] = useState<{
    checking: boolean;
    available: boolean | null;
    reason?: string;
  }>({ checking: false, available: null });

  const [templateId, setTemplateId] = useState<DigitalTemplateMode>('dev-saas');
  const [accentColor, setAccentColor] = useState('#3B82F6');

  const [gateway, setGateway] = useState<PaymentGatewayId>('nowpayments');
  const [walletAddress, setWalletAddress] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isLaunching, setIsLaunching] = useState(false);
  const [launchedSlug, setLaunchedSlug] = useState<string | null>(null);

  const wasOpenRef = useRef(false);
  const hasEditedRef = useRef(false);

  const dismissHandlers = useModalDismiss(isCreateStoreOpen, () => setIsCreateStoreOpen(false));

  useEffect(() => {
    if (!isCreateStoreOpen) {
      wasOpenRef.current = false;
      hasEditedRef.current = false;
      return;
    }

    const justOpened = !wasOpenRef.current;
    wasOpenRef.current = true;

    if (justOpened) {
      hasEditedRef.current = false;
      setErrorMsg(null);
      setLaunchedSlug(null);
      setStep(1);
      setApiKey('');
      if (vendorStore) {
        setName(vendorStore.name);
        setSlug(vendorStore.slug);
        setSlugTouched(true);
        setTemplateId(vendorStore.themeConfig?.templateId || 'dev-saas');
        setAccentColor(vendorStore.themeConfig?.accentColor || '#3B82F6');
        setGateway(vendorStore.paymentConfig?.gateway || 'nowpayments');
        setWalletAddress(vendorStore.paymentConfig?.walletAddress || '');
      } else {
        setName('');
        setSlug('');
        setSlugTouched(false);
        setTemplateId('dev-saas');
        setAccentColor('#3B82F6');
        setGateway('nowpayments');
        setWalletAddress('');
      }
      return;
    }

    // Hydrate if vendorStore finishes loading before user starts editing
    if (vendorStore && !hasEditedRef.current && !isLaunching && !launchedSlug) {
      setName(vendorStore.name);
      setSlug(vendorStore.slug);
      setSlugTouched(true);
      setTemplateId(vendorStore.themeConfig?.templateId || 'dev-saas');
      setAccentColor(vendorStore.themeConfig?.accentColor || '#3B82F6');
      setGateway(vendorStore.paymentConfig?.gateway || 'nowpayments');
      setWalletAddress(vendorStore.paymentConfig?.walletAddress || '');
    }
  }, [isCreateStoreOpen, vendorStore, isLaunching, launchedSlug]);

  useEffect(() => {
    if (!isCreateStoreOpen) return;
    const cleaned = slug.trim().toLowerCase();
    if (!cleaned) {
      setSlugStatus({ checking: false, available: null });
      return;
    }
    if (!isValidStoreSlug(cleaned)) {
      setSlugStatus({
        checking: false,
        available: false,
        reason: 'Use 3–32 lowercase letters, numbers, or hyphens (cannot be reserved).',
      });
      return;
    }

    let cancelled = false;
    setSlugStatus({ checking: true, available: null });
    const timer = setTimeout(async () => {
      try {
        const headers: Record<string, string> = {};
        if (authToken) headers.Authorization = `Bearer ${authToken}`;
        const res = await fetch(
          `${API_BASE}/api/stores/check-slug?slug=${encodeURIComponent(cleaned)}`,
          { headers }
        );
        const data = await res.json();
        if (!cancelled) {
          setSlugStatus({
            checking: false,
            available: Boolean(data.available),
            reason: data.reason,
          });
        }
      } catch {
        if (!cancelled) {
          setSlugStatus({ checking: false, available: true });
        }
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [slug, isCreateStoreOpen, authToken]);

  if (!isCreateStoreOpen) return null;

  const handleNameChange = (val: string) => {
    hasEditedRef.current = true;
    setName(val);
    if (!slugTouched) {
      setSlug(slugifyStoreName(val));
    }
  };

  const canGoStep2 =
    name.trim().length >= 2 &&
    isValidStoreSlug(slug.trim().toLowerCase()) &&
    slugStatus.available !== false &&
    !slugStatus.checking;

  const handleLaunch = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const w = walletAddress.trim();
    const k = apiKey.trim();

    if (!w && !k) {
      setErrorMsg('Enter your crypto payout wallet (e.g. 0x... or 0xadmin) or gateway API key.');
      return;
    }
    if (w && !isValidCryptoWallet(w)) {
      setErrorMsg('Invalid crypto wallet format (supports EVM 0x..., TON, BTC, SOL, or 0xadmin).');
      return;
    }

    const cleanSlug = slug.trim().toLowerCase();
    setIsLaunching(true);
    const res = await createStore({
      name: name.trim(),
      slug: cleanSlug,
      template: mapDigitalTemplateToLegacy(templateId),
      templateId,
      accentColor,
      walletAddress: w || undefined,
      gateway,
      apiKey: k || undefined,
    });
    setIsLaunching(false);

    if (!res.ok) {
      setErrorMsg(res.error || 'Failed to launch storefront');
      return;
    }

    const finalSlug = res.store?.slug || cleanSlug;
    if (templateId === 'blank') {
      setIsCreateStoreOpen(false);
      window.location.assign(`/builder/?slug=${encodeURIComponent(finalSlug)}&autostart=1`);
      return;
    }

    setLaunchedSlug(finalSlug);
  };

  const previewSlug = slug.trim().toLowerCase() || 'cybercode';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-store-wizard-title"
      onMouseDown={dismissHandlers.onMouseDown}
      onClick={dismissHandlers.onClick}
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md overflow-y-auto"
    >
      <div
        className={`relative w-full ${
          !user ? 'max-w-md' : 'max-w-3xl'
        } rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xl dark:border-slate-800 dark:bg-[#0D1322] my-8 max-h-[92vh] overflow-y-auto`}
      >
        {!user ? (
          <AuthCard
            embedded
            icon="sparkles"
            titleId="create-store-wizard-title"
            title="Sign in to reserve your store"
            subtitle="Password, OAuth, Telegram & Web3 Wallet"
            description="Sign in with your password, connect Google / GitHub / Discord / Telegram / Wallet, or use a one-time email link."
            redirectPath="/vendor?tab=builder"
            topRightAction={
              <button
                type="button"
                onClick={() => setIsCreateStoreOpen(false)}
                aria-label="Close create store wizard"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            }
          />
        ) : launchedSlug ? (
          <div className="py-4 space-y-5 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 dark:bg-emerald-500/15 dark:border-emerald-500/30 dark:text-emerald-400">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <div className="space-y-1.5">
              <h2
                id="create-store-wizard-title"
                className="font-display text-xl font-bold text-slate-900 dark:text-white"
              >
                Storefront &ldquo;{name}&rdquo; is Live
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                Your digital storefront was initialized with Store Engine 2.0. Open the live storefront right now or customize sections and styles in the Visual Builder.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <a
                href={`/s/${encodeURIComponent(launchedSlug)}`}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800 transition"
              >
                <ExternalLink className="h-4 w-4" />
                <span>Open Storefront</span>
              </a>
              <a
                href={`/builder/?slug=${encodeURIComponent(launchedSlug)}&autostart=1`}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0EA5E9] px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#0284C7] transition"
              >
                <Wand2 className="h-4 w-4" />
                <span>Open Store Engine 2.0 Builder</span>
              </a>
            </div>
            <button
              type="button"
              onClick={() => setIsCreateStoreOpen(false)}
              className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
            >
              Stay on Dashboard
            </button>
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-200 pb-4 mb-5 dark:border-slate-800">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-50 border border-cyan-200 text-cyan-600 dark:bg-cyan-500/10 dark:border-cyan-500/30 dark:text-cyan-400">
                  <Store className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2
                    id="create-store-wizard-title"
                    className="font-display text-lg font-bold text-slate-900 dark:text-white leading-snug"
                  >
                    {vendorStore ? 'Reconfigure Storefront' : 'Create Your Storefront'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Launch an embedded{' '}
                    <span translate="no" className="notranslate font-medium">
                      ZenxusBay
                    </span>{' '}
                    shop + Store Engine 2.0 standalone site in 3 steps
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateStoreOpen(false)}
                aria-label="Close create store wizard"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {/* 3-Step Indicator */}
            <div className="grid grid-cols-3 gap-2 mb-6 text-xs">
              {[
                { num: 1 as const, label: '1. Name & Address', icon: Globe },
                { num: 2 as const, label: '2. Store Template', icon: LayoutGrid },
                { num: 3 as const, label: '3. Crypto Wallet', icon: Wallet },
              ].map((s) => {
                const Icon = s.icon;
                const active = step === s.num;
                const done = step > s.num;
                return (
                  <button
                    key={s.num}
                    type="button"
                    onClick={() => {
                      if (s.num < step || (s.num === 2 && canGoStep2)) {
                        setStep(s.num);
                      }
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 font-semibold transition cursor-pointer ${
                      active
                        ? 'border-cyan-500 bg-cyan-50 text-cyan-800 dark:bg-cyan-500/15 dark:text-cyan-300'
                        : done
                        ? 'border-emerald-500/40 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300'
                        : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{s.label}</span>
                  </button>
                );
              })}
            </div>

            {errorMsg && (
              <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Step 1: Name & Reserved Dual Addresses */}
            {step === 1 && (
              <div className="space-y-4 text-xs">
                <div>
                  <label
                    htmlFor="store-wizard-name"
                    className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Store Name *
                  </label>
                  <input
                    id="store-wizard-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => handleNameChange(e.target.value)}
                    placeholder="e.g. CyberCode"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="store-wizard-slug"
                      className="font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Store Handle / Slug *
                    </label>
                    {slugStatus.checking ? (
                      <span className="text-[11px] text-slate-400 inline-flex items-center gap-1">
                        <Loader2 className="h-3 w-3 animate-spin" /> Checking...
                      </span>
                    ) : slugStatus.available === true ? (
                      <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Available
                      </span>
                    ) : slugStatus.available === false ? (
                      <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                        {slugStatus.reason || 'Unavailable'}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 overflow-hidden focus-within:border-cyan-500 dark:border-slate-800 dark:bg-slate-950">
                    <span className="pl-3.5 pr-1 font-mono text-sm text-slate-400">@</span>
                    <input
                      id="store-wizard-slug"
                      type="text"
                      required
                      value={slug}
                      onChange={(e) => {
                        hasEditedRef.current = true;
                        setSlugTouched(true);
                        setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''));
                      }}
                      placeholder="cybercode"
                      className="w-full bg-transparent py-2.5 pr-3.5 font-mono text-sm text-slate-900 focus:outline-none dark:text-white"
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 dark:border-slate-800 dark:bg-slate-950/70">
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Reserved Storefront URLs
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-600 dark:text-slate-300">Marketplace Store:</span>
                    <code className="font-mono font-semibold text-cyan-700 dark:text-cyan-300">
                      {MARKETPLACE_DOMAIN}/@{previewSlug}
                    </code>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-600 dark:text-slate-300">Standalone Site:</span>
                    <code className="font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                      {previewSlug}.{MARKETPLACE_DOMAIN}
                    </code>
                  </div>
                </div>

                <div className="flex justify-end pt-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    disabled={!canGoStep2}
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#0EA5E9] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#0284C7] transition disabled:opacity-45 cursor-pointer"
                  >
                    <span>Next: Choose Template</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Step 2: 3 Store Engine 2.0 Digital Presets + Blank ("Start from Scratch") */}
            {step === 2 && (
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {DIGITAL_TEMPLATES.filter((preset) =>
                    ['dev-saas', 'ui-assets', 'creator-flagship'].includes(preset.id)
                  ).map((preset) => {
                    const selected = templateId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          hasEditedRef.current = true;
                          setTemplateId(preset.id);
                          setAccentColor(preset.accentColor);
                        }}
                        className={`flex flex-col text-left rounded-xl border p-4 transition cursor-pointer ${
                          selected
                            ? 'border-cyan-500 bg-cyan-50/70 ring-2 ring-cyan-500/20 dark:bg-cyan-500/10'
                            : 'border-slate-200 bg-slate-50 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950/60 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <div
                            className="h-2.5 w-10 rounded-full"
                            style={{ backgroundColor: preset.accentColor }}
                          />
                          <span className="font-mono text-[10px] text-slate-400">{preset.id}</span>
                        </div>
                        <div className="font-display text-sm font-bold text-slate-900 dark:text-white mb-1">
                          {preset.name}
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                          {preset.tagline}
                        </p>
                      </button>
                    );
                  })}

                  <button
                    key="blank"
                    type="button"
                    onClick={() => setTemplateId('blank')}
                    className={`flex flex-col text-left rounded-xl border border-dashed p-4 transition cursor-pointer ${
                      templateId === 'blank'
                        ? 'border-cyan-500 bg-cyan-50/70 ring-2 ring-cyan-500/20 dark:bg-cyan-500/10'
                        : 'border-slate-300 bg-slate-50 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-950/40 dark:hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <FilePlus2 className="h-4 w-4 text-cyan-500" />
                      <span className="font-mono text-[10px] text-slate-400">blank</span>
                    </div>
                    <div className="font-display text-sm font-bold text-slate-900 dark:text-white mb-1">
                      Start from Scratch
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                      Clean Header, live Catalog Grid &amp; Footer. Opens directly in Store Engine 2.0 visual editor.
                    </p>
                  </button>
                </div>

                <div>
                  <span className="block font-semibold text-slate-700 dark:text-slate-300 mb-2">
                    Brand Accent Color
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {ACCENT_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`Select accent color ${hex}`}
                        onClick={() => setAccentColor(hex)}
                        className={`h-8 w-8 rounded-lg border-2 transition cursor-pointer ${
                          accentColor === hex ? 'border-slate-900 dark:border-white scale-110' : 'border-transparent'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Back</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#0EA5E9] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#0284C7] transition cursor-pointer"
                  >
                    <span>Next: Connect Wallet</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Step 3: Crypto Wallet / Gateway */}
            {step === 3 && (
              <form onSubmit={handleLaunch} className="space-y-4 text-xs">
                <div>
                  <span className="block font-semibold text-slate-700 dark:text-slate-300 mb-2">
                    Direct Crypto Gateway
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {[
                      { id: 'nowpayments' as const, label: 'NOWPayments', sub: 'USDT / BTC / ETH / SOL' },
                      { id: 'cryptomus' as const, label: 'Cryptomus', sub: 'USDT / TON / TRX' },
                      { id: 'walletconnect' as const, label: 'Smart Contract', sub: 'Direct WalletConnect' },
                    ].map((gw) => (
                      <button
                        key={gw.id}
                        type="button"
                        onClick={() => setGateway(gw.id)}
                        className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                          gateway === gw.id
                            ? 'border-cyan-500 bg-cyan-50 text-cyan-900 dark:bg-cyan-500/15 dark:text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400'
                        }`}
                      >
                        <div className="font-bold">{gw.label}</div>
                        <div className="text-[10px] opacity-80">{gw.sub}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="store-wizard-wallet"
                    className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Crypto Payout Wallet (USDT / TON / BTC / ETH or &quot;0xadmin&quot;) *
                  </label>
                  <input
                    id="store-wizard-wallet"
                    type="text"
                    value={walletAddress}
                    onChange={(e) => {
                      hasEditedRef.current = true;
                      setWalletAddress(e.target.value);
                    }}
                    placeholder="0x742d35Cc6634C0532925a3b844Bc454e4438f44e or 0xadmin"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-xs text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="store-wizard-apikey"
                    className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Payment Gateway API Key {seller?.planActive || seller?.inGracePeriod ? '(Optional · 0% fee)' : '(Pro Plan Only)'}
                  </label>
                  <input
                    id="store-wizard-apikey"
                    type="password"
                    disabled={Boolean(seller && !seller.planActive && !seller.inGracePeriod)}
                    value={apiKey}
                    onChange={(e) => {
                      hasEditedRef.current = true;
                      setApiKey(e.target.value);
                    }}
                    placeholder={
                      seller && !seller.planActive && !seller.inGracePeriod
                        ? 'Upgrade to Pro ($19/mo) later to connect a custom API key'
                        : 'Leave blank to keep existing or use managed platform gateway'
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-xs text-slate-900 focus:border-cyan-500 focus:outline-none disabled:opacity-60 dark:border-slate-800 dark:bg-slate-950 dark:text-white"
                  />
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Back</span>
                  </button>
                  <button
                    type="submit"
                    disabled={isLaunching}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#0EA5E9] px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#0284C7] transition disabled:opacity-50 cursor-pointer"
                  >
                    {isLaunching ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Launching...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-4 w-4" />
                        <span>{templateId === 'blank' ? 'Launch & Open Builder' : 'Launch Store'}</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
};

import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router';
import {
  Upload,
  DollarSign,
  Package,
  TrendingUp,
  Trash2,
  Eye,
  Wallet,
  X,
  Zap,
  Settings,
  History,
  Loader2,
  Store,
  CheckCircle2,
  AlertCircle,
  Pencil,
  Receipt,
  RefreshCw,
  BadgeCheck,
  LayoutGrid,
  Globe,
  CreditCard,
  ShieldCheck,
} from 'lucide-react';
import type { Product, ProductStatus, VendorStats } from '../types/marketplace';
import { VendorUploadModal } from './VendorUploadModal';
import { VendorEditProductModal } from './VendorEditProductModal';
import { AuthCard } from './AuthCard';
import { SecuritySettingsPanel } from './SecuritySettingsPanel';
import { StoreBuilderWorkspace } from './StoreBuilderWorkspace';
import { StoreDomainsPanel, StoreGatewaySettingsPanel } from './StoreDomainsSettingsPanels';
import { useMarketplace } from '../context/MarketplaceContext';
import { API_BASE } from '../utils/apiBase';
import { isValidCryptoWallet } from '../utils/storefrontLogic';
import { getHardenedPriceHandlers } from '../utils/priceInput';
import { useModalDismiss } from '../utils/useModalDismiss';

type VendorTab = 'builder' | 'products' | 'domains' | 'payouts' | 'security';

interface VendorDashboardProps {
  products: Product[];
  onProductDeleted: (id: string) => void;
  onProductCreated: (p: Product) => void;
  onProductUpdated: () => void;
  onViewProduct: (p: Product) => void;
}

const PRODUCT_STATUS_BADGE: Record<ProductStatus, string> = {
  published:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
  pending_review:
    'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  rejected:
    'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
  draft:
    'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  archived:
    'bg-slate-100 text-slate-500 border-slate-300 dark:bg-slate-800 dark:text-slate-500 dark:border-slate-700',
};

export const VendorDashboard: React.FC<VendorDashboardProps> = ({
  products,
  onProductDeleted,
  onProductCreated,
  onProductUpdated,
  onViewProduct,
}) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    user,
    seller,
    vendorStore,
    authToken,
    isAuthLoading,
    completeVendorOnboarding,
    setIsCreateStoreOpen,
    showToast,
  } = useMarketplace();

  const tabParam = searchParams.get('tab');
  const activeTab: VendorTab =
    tabParam === 'builder' ||
    tabParam === 'domains' ||
    tabParam === 'payouts' ||
    tabParam === 'products' ||
    tabParam === 'security'
      ? tabParam
      : vendorStore
      ? 'builder'
      : 'products';

  const setActiveTab = (tab: VendorTab) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    setSearchParams(next, { replace: true });
  };

  const [showUploadModal, setShowUploadModal] = useState(false);
  const [editTarget, setEditTarget] = useState<Product | null>(null);
  const [showPayoutModal, setShowPayoutModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const payoutDismiss = useModalDismiss(showPayoutModal, () => setShowPayoutModal(false));
  const settingsDismiss = useModalDismiss(showSettingsModal, () => setShowSettingsModal(false));
  const deleteDismiss = useModalDismiss(Boolean(deleteTarget), () => setDeleteTarget(null));
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [retryingWithdrawalId, setRetryingWithdrawalId] = useState<string | null>(null);

  const [payoutAmount, setPayoutAmount] = useState<number>(10);
  const [withdrawTotpCode, setWithdrawTotpCode] = useState<string>('');
  const [payoutStatus, setPayoutStatus] = useState<string | null>(null);
  const [isWithdrawing, setIsWithdrawing] = useState(false);

  const [displayName, setDisplayName] = useState('');
  const [walletAddress, setWalletAddress] = useState('');
  const [onboardingError, setOnboardingError] = useState<string | null>(null);
  const [isSavingSeller, setIsSavingSeller] = useState(false);

  const [vendorInventory, setVendorInventory] = useState<Product[]>([]);
  const [stats, setStats] = useState<VendorStats>({
    sellerId: '',
    displayName: '',
    walletAddress: '',
    totalProducts: 0,
    totalSalesCount: 0,
    totalRevenueUSD: 0,
    netEarningsUSD: 0,
    availableBalanceUSD: 0,
    recentOrders: [],
    recentWithdrawals: [],
  });

  useEffect(() => {
    if (seller) {
      setDisplayName(seller.displayName);
      setWalletAddress(seller.walletAddress);
    } else if (user) {
      setDisplayName(
        user.displayName ||
          (user.email ? user.email.split('@')[0] : null) ||
          (user.walletAddress ? `Creator-${user.walletAddress.slice(2, 6)}` : 'Creator')
      );
      if (user.walletAddress && !walletAddress) {
        setWalletAddress(user.walletAddress);
      }
    }
  }, [seller, user]);

  const fetchVendorData = useCallback(async () => {
    if (!authToken || !seller) return;
    try {
      const [statsRes, prodsRes] = await Promise.all([
        fetch(`${API_BASE}/api/vendor/stats`, {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
        fetch(`${API_BASE}/api/vendor/products`, {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
      ]);
      if (statsRes.ok) {
        const data = await statsRes.json();
        setStats(data);
      }
      if (prodsRes.ok) {
        const pData = await prodsRes.json();
        if (Array.isArray(pData.products)) {
          setVendorInventory(pData.products);
        }
      }
    } catch {
      // ignore offline
    }
  }, [authToken, seller]);

  useEffect(() => {
    fetchVendorData();
  }, [products, seller, fetchVendorData]);

  const handleSaveSellerProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setOnboardingError(null);

    const trimmedName = displayName.trim();
    const trimmedWallet = walletAddress.trim();
    if (trimmedName.length < 2) {
      setOnboardingError('Store display name must be at least 2 characters.');
      return;
    }
    if (!isValidCryptoWallet(trimmedWallet)) {
      setOnboardingError('Enter a valid crypto wallet (0x..., TON, BTC, SOL, or 0xadmin).');
      return;
    }

    setIsSavingSeller(true);
    const res = await completeVendorOnboarding(trimmedName, trimmedWallet);
    setIsSavingSeller(false);

    if (!res.ok) {
      setOnboardingError(res.error || 'Failed to save vendor profile');
      return;
    }

    setShowSettingsModal(false);
    fetchVendorData();
  };

  const handleRequestPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    setPayoutStatus(null);
    if (!authToken) {
      setPayoutStatus('Authentication expired. Please sign in again.');
      return;
    }

    if (user?.totpEnabled && !/^\d{6}$/.test(withdrawTotpCode.trim())) {
      setPayoutStatus('Enter the 6-digit 2FA code from your authenticator app.');
      return;
    }

    setIsWithdrawing(true);
    try {
      const res = await fetch(`${API_BASE}/api/withdraw`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          amount_to_withdraw: payoutAmount,
          totp_code: user?.totpEnabled ? withdrawTotpCode.trim() : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPayoutStatus(data.error || 'Withdrawal failed');
        fetchVendorData();
        return;
      }
      setShowPayoutModal(false);
      setWithdrawTotpCode('');
      showToast(`USDC withdrawal submitted (Batch ${data.batchId})`);
      fetchVendorData();
    } catch {
      setPayoutStatus('Network error during payout request');
    } finally {
      setIsWithdrawing(false);
    }
  };

  const handleRetryVerify = async (withdrawalId: string) => {
    if (!authToken) return;
    setRetryingWithdrawalId(withdrawalId);
    try {
      const res = await fetch(
        `${API_BASE}/api/withdraw/${encodeURIComponent(withdrawalId)}/retry-verify`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        }
      );
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Retry verification failed');
      } else {
        showToast(`Withdrawal batch ${data.batchId} verified (${data.status})`);
        fetchVendorData();
      }
    } catch {
      showToast('Network error verifying withdrawal');
    } finally {
      setRetryingWithdrawalId(null);
    }
  };

  const confirmDeleteProduct = async () => {
    if (!deleteTarget || !authToken) return;
    setDeleteError(null);
    setIsDeleting(true);
    try {
      const res = await fetch(`${API_BASE}/api/products/${encodeURIComponent(deleteTarget.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDeleteError(data.error || 'Delete failed or access denied');
        return;
      }
      const deletedId = deleteTarget.id;
      setDeleteTarget(null);
      setVendorInventory((prev) => prev.filter((p) => p.id !== deletedId));
      onProductDeleted(deletedId);
      fetchVendorData();
    } catch {
      setDeleteError('Network error deleting product');
    } finally {
      setIsDeleting(false);
    }
  };

  if (isAuthLoading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-16 text-center">
        <Loader2 className="h-7 w-7 animate-spin text-cyan-400 mx-auto mb-2" />
        <p className="text-xs text-slate-400">Loading vendor session...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <div className="mb-6 text-center">
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight sm:text-3xl">
            Vendor Portal
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            Sign in with your account, trusted provider, or Web3 wallet to publish digital assets, track crypto sales, and withdraw USDC on Base.
          </p>
        </div>
        <AuthCard
          title="Vendor Portal Sign In"
          description="Use your password, Google, GitHub, Discord, Telegram, or Web3 wallet. New creators can complete store onboarding right after signing in."
          redirectPath="/vendor"
        />
      </div>
    );
  }

  if (!seller) {
    return (
      <div className="mx-auto max-w-xl px-4 py-10 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xl dark:border-slate-800 dark:bg-slate-900/75">
          <div className="flex items-center gap-3 mb-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-50 border border-cyan-200 text-cyan-600 dark:bg-cyan-500/10 dark:border-cyan-500/30 dark:text-cyan-400">
              <Store className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900 dark:text-white">Complete Vendor Onboarding</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Signed in as {user.email || user.walletAddress || user.displayName}
              </p>
            </div>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mb-5">
            Set your public creator store name and your Base network USDC payout wallet address. You retain 95% of every crypto sale.
          </p>

          {onboardingError && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{onboardingError}</span>
            </div>
          )}

          <form onSubmit={handleSaveSellerProfile} className="space-y-4 text-xs">
            <div>
              <label htmlFor="onboard-display-name" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Creator / Studio Display Name *
              </label>
              <input
                id="onboard-display-name"
                type="text"
                required
                minLength={2}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. CyberLabs Studio"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white dark:placeholder-slate-500"
              />
            </div>

            <div>
              <label htmlFor="onboard-wallet" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                USDC Payout Wallet (0x..., TON, BTC, SOL, or &quot;0xadmin&quot;) *
              </label>
              <input
                id="onboard-wallet"
                type="text"
                required
                value={walletAddress}
                onChange={(e) => setWalletAddress(e.target.value)}
                placeholder="0x742d35Cc6634C0532925a3b844Bc454e4438f44e or 0xadmin"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 font-mono text-xs text-slate-900 placeholder-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white dark:placeholder-slate-500"
              />
            </div>

            <button
              type="submit"
              disabled={isSavingSeller}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#0EA5E9] py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#0284C7] transition disabled:opacity-50 cursor-pointer"
            >
              {isSavingSeller ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              <span>Activate Vendor Studio</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  const vendorProducts =
    vendorInventory.length > 0
      ? vendorInventory
      : products.filter((p) => p.vendorId === seller.id);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight sm:text-3xl">
              Vendor Studio
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full bg-cyan-50 px-2.5 py-0.5 text-xs font-semibold text-cyan-700 border border-cyan-200 dark:bg-cyan-950 dark:text-cyan-400 dark:border-cyan-800">
              {seller.displayName}
              {seller.isTrusted && <BadgeCheck className="h-3.5 w-3.5 text-cyan-500 dark:text-cyan-300" />}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
            Payout wallet:{' '}
            <span className="font-mono text-slate-800 dark:text-slate-300">{seller.walletAddress}</span> • Base USDC
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!vendorStore && (
            <button
              type="button"
              onClick={() => setIsCreateStoreOpen(true)}
              className="flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-50 px-3.5 py-2.5 text-xs font-bold text-cyan-800 hover:bg-cyan-100 dark:bg-cyan-500/15 dark:text-cyan-300 transition cursor-pointer"
            >
              <Store className="h-4 w-4" />
              <span>+ Create Store</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setOnboardingError(null);
              setShowSettingsModal(true);
            }}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-950 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-700 dark:hover:text-white transition cursor-pointer"
          >
            <Settings className="h-4 w-4 text-slate-500 dark:text-slate-400" />
            <span>Payout Settings</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPayoutStatus(null);
              setWithdrawTotpCode('');
              setShowPayoutModal(true);
            }}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 hover:text-slate-950 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:text-white transition cursor-pointer"
          >
            <Wallet className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
            <span>Withdraw USDC</span>
          </button>
          <button
            type="button"
            onClick={() => setShowUploadModal(true)}
            className="flex items-center gap-1.5 rounded-xl bg-[#0EA5E9] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#0284C7] transition cursor-pointer"
          >
            <Upload className="h-4 w-4" />
            <span>Upload Digital Good</span>
          </button>
        </div>
      </div>

      {/* Studio Tabs */}
      <div
        role="tablist"
        aria-label="Vendor studio sections"
        className="flex items-center gap-2 overflow-x-auto border-b border-slate-200 pb-3 dark:border-slate-800 no-scrollbar"
      >
        {[
          { id: 'builder' as VendorTab, label: 'Storefront Builder', icon: LayoutGrid },
          { id: 'products' as VendorTab, label: `Products (${vendorProducts.length})`, icon: Package },
          { id: 'domains' as VendorTab, label: 'Visibility & Domains', icon: Globe },
          { id: 'payouts' as VendorTab, label: 'Crypto Checkout & Payouts', icon: CreditCard },
          { id: 'security' as VendorTab, label: 'Security & 2FA', icon: ShieldCheck },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                active
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/60">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
            <span>Gross Sales</span>
            <DollarSign className="h-4 w-4 text-emerald-500 dark:text-emerald-400" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white">${stats.totalRevenueUSD.toFixed(2)}</div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{stats.totalSalesCount} paid orders</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/60">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
            <span>Net Earnings (95%)</span>
            <TrendingUp className="h-4 w-4 text-blue-500 dark:text-blue-400" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white">${stats.netEarningsUSD.toFixed(2)}</div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">5% platform fee</p>
        </div>

        <div className="rounded-2xl border border-cyan-200 bg-gradient-to-br from-cyan-50 to-sky-50 p-5 shadow-sm dark:border-cyan-800/40 dark:from-cyan-950/30 dark:to-blue-950/30">
          <div className="flex items-center justify-between text-xs text-cyan-700 dark:text-cyan-300 mb-2">
            <span className="font-semibold">Withdrawable Balance</span>
            <Zap className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
          </div>
          <div className="text-2xl font-extrabold text-cyan-800 dark:text-cyan-300">${stats.availableBalanceUSD.toFixed(2)}</div>
          <p className="text-[11px] text-cyan-700/80 dark:text-cyan-400/80 mt-1">Min payout: $5.00 USDC</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/60">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
            <span>My Listings</span>
            <Package className="h-4 w-4 text-purple-500 dark:text-purple-400" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white">{vendorProducts.length}</div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {vendorProducts.filter((p) => (p.status || 'published') === 'published').length} published
          </p>
        </div>
      </div>

      {/* Tab 1: Storefront Builder */}
      {activeTab === 'builder' && (
        <StoreBuilderWorkspace vendorProducts={vendorProducts} />
      )}

      {/* Tab 3: Visibility & Domains */}
      {activeTab === 'domains' && <StoreDomainsPanel />}

      {/* Tab 4: Gateway Settings */}
      {activeTab === 'payouts' && <StoreGatewaySettingsPanel />}

      {/* Tab 5: Account Security & 2FA */}
      {activeTab === 'security' && <SecuritySettingsPanel />}

      {/* Vendor Inventory (Tab 2: Products) */}
      {(activeTab === 'products') && (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/60">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Package className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
            <span>My Digital Inventory ({vendorProducts.length})</span>
          </h2>
          <button
            type="button"
            onClick={() => setShowUploadModal(true)}
            className="text-xs font-semibold text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer"
          >
            + Add New
          </button>
        </div>

        {vendorProducts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
            You have not published any digital products yet. Click &ldquo;Upload Digital Good&rdquo; to publish your first product.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="pb-3 font-semibold">Product</th>
                  <th className="pb-3 font-semibold">Status</th>
                  <th className="pb-3 font-semibold">Version</th>
                  <th className="pb-3 font-semibold">Sales</th>
                  <th className="pb-3 font-semibold">Price</th>
                  <th className="pb-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/60">
                {vendorProducts.map((prod) => {
                  const st = prod.status || 'published';
                  return (
                    <tr key={prod.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition">
                      <td className="py-3.5 pr-3 font-medium text-slate-900 dark:text-white max-w-[260px]">
                        <div className="truncate font-semibold">{prod.title}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {prod.repoUrl ? prod.repoUrl : prod.fileInfo.fileName}
                        </div>
                        {st === 'rejected' && prod.rejectionReason && (
                          <div className="mt-1 text-[11px] text-rose-600 dark:text-rose-300">
                            Reason: {prod.rejectionReason}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 pr-3">
                        <span
                          className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            PRODUCT_STATUS_BADGE[st]
                          }`}
                        >
                          {st.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-3.5 pr-3 font-mono text-cyan-700 dark:text-cyan-400">{prod.version}</td>
                      <td className="py-3.5 pr-3 text-slate-700 dark:text-slate-300">{prod.salesCount}</td>
                      <td className="py-3.5 pr-3 font-bold text-slate-900 dark:text-white">${prod.priceUSD}</td>
                      <td className="py-3.5 text-right whitespace-nowrap space-x-1">
                        <button
                          type="button"
                          onClick={() => onViewProduct(prod)}
                          aria-label={`View ${prod.title}`}
                          className="rounded p-1.5 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition cursor-pointer"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditTarget(prod)}
                          aria-label={`Edit ${prod.title}`}
                          className="rounded p-1.5 text-slate-500 hover:text-cyan-600 dark:text-slate-400 dark:hover:text-cyan-300 transition cursor-pointer"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError(null);
                            setDeleteTarget(prod);
                          }}
                          aria-label={`Delete ${prod.title}`}
                          className="rounded p-1.5 text-slate-400 hover:text-rose-600 dark:text-slate-500 dark:hover:text-rose-400 transition cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      )}

      {/* Recent Sales (Products or Payouts tab) */}
      {(activeTab === 'products' || activeTab === 'payouts') && (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/60">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Receipt className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span>Recent Sales ({stats.recentOrders?.length || 0})</span>
          </h2>
        </div>

        {!stats.recentOrders || stats.recentOrders.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">No customer orders recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="pb-3 font-semibold">Date</th>
                  <th className="pb-3 font-semibold">Product</th>
                  <th className="pb-3 font-semibold">Buyer</th>
                  <th className="pb-3 font-semibold">Gross</th>
                  <th className="pb-3 font-semibold">Your Share (95%)</th>
                  <th className="pb-3 font-semibold text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/60">
                {stats.recentOrders.map((ord) => (
                  <tr key={ord.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition">
                    <td className="py-3 pr-3 text-slate-500 dark:text-slate-400">
                      {new Date(ord.createdAt).toLocaleDateString()}
                    </td>
                    <td className="py-3 pr-3 font-medium text-slate-900 dark:text-white max-w-[200px] truncate">
                      {ord.productTitle}
                    </td>
                    <td className="py-3 pr-3 font-mono text-slate-700 dark:text-slate-300">{ord.buyerEmailMasked}</td>
                    <td className="py-3 pr-3 text-slate-700 dark:text-slate-300">${ord.totalUSD.toFixed(2)}</td>
                    <td className="py-3 pr-3 font-bold text-emerald-600 dark:text-emerald-400">
                      +${ord.sellerShareUSD.toFixed(2)}
                    </td>
                    <td className="py-3 text-right">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          ord.status === 'finished'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                            : ord.status === 'partially_paid'
                            ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                            : 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {ord.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      )}

      {/* Withdrawal History (Payouts tab) */}
      {activeTab === 'payouts' && (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/60">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <History className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
            <span>Withdrawal History ({stats.recentWithdrawals?.length || 0})</span>
          </h2>
        </div>

        {!stats.recentWithdrawals || stats.recentWithdrawals.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">No USDC withdrawals requested yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="pb-3 font-semibold">Date</th>
                  <th className="pb-3 font-semibold">Amount</th>
                  <th className="pb-3 font-semibold">Wallet (Base)</th>
                  <th className="pb-3 font-semibold">Batch ID</th>
                  <th className="pb-3 font-semibold text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/60">
                {stats.recentWithdrawals.map((w) => (
                  <tr key={w.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition">
                    <td className="py-3 pr-3 text-slate-700 dark:text-slate-300">
                      {new Date(w.createdAt).toLocaleDateString()}
                    </td>
                    <td className="py-3 pr-3 font-bold text-slate-900 dark:text-white">${w.amountUSD.toFixed(2)} USDC</td>
                    <td className="py-3 pr-3 font-mono text-slate-500 dark:text-slate-400">
                      {w.walletAddress.slice(0, 8)}...{w.walletAddress.slice(-6)}
                    </td>
                    <td className="py-3 pr-3 font-mono text-cyan-700 dark:text-cyan-300">{w.batchId || '—'}</td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                            w.status === 'pending_verification' || w.status === 'creating'
                              ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                              : w.status === 'failed'
                              ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                          }`}
                        >
                          {w.status}
                        </span>
                        {w.status === 'pending_verification' && (
                          <button
                            type="button"
                            onClick={() => handleRetryVerify(w.id)}
                            disabled={retryingWithdrawalId === w.id}
                            className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-50 px-2 py-0.5 text-[10px] font-semibold text-cyan-700 hover:bg-cyan-100 dark:bg-cyan-950/40 dark:text-cyan-300 dark:hover:bg-cyan-500/20 transition cursor-pointer"
                          >
                            <RefreshCw className="h-3 w-3" />
                            <span>Retry Verify</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      )}

      {showUploadModal && (
        <VendorUploadModal
          onClose={() => setShowUploadModal(false)}
          onProductCreated={(p) => {
            onProductCreated(p);
            fetchVendorData();
          }}
        />
      )}

      {editTarget && (
        <VendorEditProductModal
          product={editTarget}
          onClose={() => setEditTarget(null)}
          onProductUpdated={() => {
            onProductUpdated();
            fetchVendorData();
          }}
        />
      )}

      {/* Withdraw USDC Modal */}
      {showPayoutModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="withdraw-modal-title"
          onMouseDown={payoutDismiss.onMouseDown}
          onClick={payoutDismiss.onClick}
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md"
        >
          <div className="relative w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
              <h3 id="withdraw-modal-title" className="text-base font-bold text-white flex items-center gap-2">
                <Wallet className="h-4 w-4 text-cyan-400" />
                <span>Withdraw USDC (Base Network)</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowPayoutModal(false)}
                aria-label="Close withdraw dialog"
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleRequestPayout} className="space-y-4 text-xs">
              {payoutStatus && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 p-2.5 text-rose-300">
                  {payoutStatus}
                </div>
              )}

              <div className="rounded-xl border border-slate-800 bg-slate-950 p-3">
                <span className="text-slate-400 block mb-1">Destination Wallet (Base USDC)</span>
                <span className="font-mono text-cyan-300 break-all">{seller.walletAddress}</span>
              </div>

              <div>
                <label htmlFor="withdraw-amount" className="text-slate-300 font-semibold block mb-1">
                  Amount (USD)
                </label>
                <input
                  id="withdraw-amount"
                  type="number"
                  min="5"
                  step="0.01"
                  inputMode="decimal"
                  required
                  value={payoutAmount}
                  {...getHardenedPriceHandlers((cleaned) => setPayoutAmount(Number(cleaned) || 0))}
                  onChange={(e) => setPayoutAmount(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-white"
                />
                <span className="text-[11px] text-slate-400 mt-1 block">
                  Available: ${stats.availableBalanceUSD.toFixed(2)} USD
                </span>
              </div>

              {user.totpEnabled && (
                <div>
                  <label htmlFor="withdraw-totp" className="text-slate-300 font-semibold flex items-center gap-1.5 mb-1">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                    <span>2FA Verification Code (6 digits)</span>
                  </label>
                  <input
                    id="withdraw-totp"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    required
                    value={withdrawTotpCode}
                    onChange={(e) => setWithdrawTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 font-mono text-center text-sm tracking-[0.35em] text-white focus:border-cyan-500 focus:outline-none"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowPayoutModal(false)}
                  className="px-3 py-1.5 text-slate-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isWithdrawing}
                  className="rounded-lg bg-cyan-500 px-4 py-2 font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 cursor-pointer"
                >
                  {isWithdrawing ? 'Processing...' : 'Confirm Payout'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Payout Settings Modal */}
      {showSettingsModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="settings-modal-title"
          onMouseDown={settingsDismiss.onMouseDown}
          onClick={settingsDismiss.onClick}
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md"
        >
          <div className="relative w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
              <h3 id="settings-modal-title" className="text-base font-bold text-white flex items-center gap-2">
                <Settings className="h-4 w-4 text-cyan-400" />
                <span>Vendor Payout Settings</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                aria-label="Close payout settings dialog"
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSellerProfile} className="space-y-4 text-xs">
              {onboardingError && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 p-2.5 text-rose-300">
                  {onboardingError}
                </div>
              )}

              <div>
                <label htmlFor="settings-display-name" className="text-slate-300 font-semibold block mb-1">
                  Store Display Name
                </label>
                <input
                  id="settings-display-name"
                  type="text"
                  required
                  minLength={2}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-white"
                />
              </div>

              <div>
                <label htmlFor="settings-wallet" className="text-slate-300 font-semibold block mb-1">
                  Base USDC Wallet Address (0x...)
                </label>
                <input
                  id="settings-wallet"
                  type="text"
                  required
                  value={walletAddress}
                  onChange={(e) => setWalletAddress(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 font-mono text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowSettingsModal(false)}
                  className="px-3 py-1.5 text-slate-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingSeller}
                  className="rounded-lg bg-cyan-500 px-4 py-2 font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 cursor-pointer"
                >
                  {isSavingSeller ? 'Saving...' : 'Save Settings'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
          onMouseDown={deleteDismiss.onMouseDown}
          onClick={deleteDismiss.onClick}
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md"
        >
          <div className="relative w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
              <h3 id="delete-modal-title" className="text-base font-bold text-white">
                Delete / Archive Listing
              </h3>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                aria-label="Close delete dialog"
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4 text-xs">
              {deleteError && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 p-2.5 text-rose-300">
                  {deleteError}
                </div>
              )}
              <p className="text-slate-300 leading-relaxed">
                Are you sure you want to remove <strong className="text-white">{deleteTarget.title}</strong> from the catalog? If buyers have already purchased this item, it will be archived safely so existing buyers keep access.
              </p>
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="px-3 py-1.5 text-slate-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmDeleteProduct}
                  disabled={isDeleting}
                  className="rounded-lg bg-rose-500 px-4 py-2 font-bold text-white hover:bg-rose-400 disabled:opacity-50 cursor-pointer"
                >
                  {isDeleting ? 'Removing...' : 'Confirm Remove'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

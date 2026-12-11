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
  Crown,
  HardDrive,
  Coins,
  ArrowRightLeft,
  Key,
  RotateCcw,
  Ban,
  Tag,
  Download,
} from 'lucide-react';
import type {
  BillingInvoiceRecord,
  CreditLedgerEntry,
  IssuedLicenseKeyItem,
  LicenseKeyPoolItem,
  Product,
  ProductStatus,
  PromoCodeRecord,
  SellerPlan,
  VendorStats,
} from '../types/marketplace';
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
    refreshAuth,
    fetchVendorStore,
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
  const [keysTarget, setKeysTarget] = useState<Product | null>(null);
  const [poolKeys, setPoolKeys] = useState<LicenseKeyPoolItem[]>([]);
  const [issuedKeys, setIssuedKeys] = useState<IssuedLicenseKeyItem[]>([]);
  const [keysImportText, setKeysImportText] = useState('');
  const [keysMaxActivations, setKeysMaxActivations] = useState(3);
  const [keysLoading, setKeysLoading] = useState(false);
  const [keysBusy, setKeysBusy] = useState(false);
  const [keysError, setKeysError] = useState<string | null>(null);
  const payoutDismiss = useModalDismiss(showPayoutModal, () => setShowPayoutModal(false));
  const settingsDismiss = useModalDismiss(showSettingsModal, () => setShowSettingsModal(false));
  const deleteDismiss = useModalDismiss(Boolean(deleteTarget), () => setDeleteTarget(null));
  const keysDismiss = useModalDismiss(Boolean(keysTarget), () => setKeysTarget(null));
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
  const [billing, setBilling] = useState<{
    plan: SellerPlan;
    planExpiresAt: number | null;
    graceUntil: number | null;
    creditsCents: number;
    creditsUSD: number;
    nextCreditExpiryAt: string | null;
    extraStorageGb: number;
    storageUsedBytes: number;
    storageQuotaBytes: number;
    ledger: CreditLedgerEntry[];
    invoices: BillingInvoiceRecord[];
  } | null>(null);
  const [billingBusy, setBillingBusy] = useState(false);
  const [billingError, setBillingError] = useState<string | null>(null);
  const [transferAmountUsd, setTransferAmountUsd] = useState<number>(5);

  const [promos, setPromos] = useState<PromoCodeRecord[]>([]);
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [promoDiscountPct, setPromoDiscountPct] = useState<number>(20);
  const [promoProductId, setPromoProductId] = useState<string>('');
  const [promoMaxUses, setPromoMaxUses] = useState<string>('');
  const [promoBusy, setPromoBusy] = useState(false);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [csvExporting, setCsvExporting] = useState(false);

  const [stats, setStats] = useState<VendorStats>({
    sellerId: '',
    displayName: '',
    walletAddress: '',
    plan: 'free',
    planExpiresAt: null,
    graceUntil: null,
    creditsCents: 0,
    creditsUSD: 0,
    extraStorageGb: 0,
    storageUsedBytes: 0,
    storageQuotaBytes: 1024 * 1024 * 1024,
    creditLedger: [],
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
      const [statsRes, prodsRes, billingRes, promosRes] = await Promise.all([
        fetch(`${API_BASE}/api/vendor/stats`, {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
        fetch(`${API_BASE}/api/vendor/products`, {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
        fetch(`${API_BASE}/api/vendor/billing`, {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
        fetch(`${API_BASE}/api/vendor/promos`, {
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
      if (billingRes.ok) {
        const bData = await billingRes.json();
        setBilling({
          plan: bData.plan || 'free',
          planExpiresAt: bData.planExpiresAt ?? null,
          graceUntil: bData.graceUntil ?? null,
          creditsCents: Number(bData.creditsCents || 0),
          creditsUSD: Number(bData.creditsUSD || 0),
          nextCreditExpiryAt: bData.nextCreditExpiryAt ?? null,
          extraStorageGb: Number(bData.extraStorageGb || 0),
          storageUsedBytes: Number(bData.storageUsedBytes || 0),
          storageQuotaBytes: Number(bData.storageQuotaBytes || 1073741824),
          ledger: Array.isArray(bData.ledger) ? bData.ledger : [],
          invoices: Array.isArray(bData.invoices) ? bData.invoices : [],
        });
      }
      if (promosRes.ok) {
        const prData = await promosRes.json();
        if (Array.isArray(prData.promos)) {
          setPromos(prData.promos);
        }
      }
    } catch {
      // ignore offline
    }
  }, [authToken, seller]);

  useEffect(() => {
    fetchVendorData();
  }, [products, seller, fetchVendorData]);

  const syncAfterBillingMutation = async () => {
    await Promise.all([fetchVendorData(), fetchVendorStore(), refreshAuth()]);
  };

  const handleCreateProInvoice = async (interval: 'monthly' | 'yearly') => {
    if (!authToken) return;
    setBillingError(null);
    setBillingBusy(true);
    try {
      const res = await fetch(`${API_BASE}/api/vendor/billing/pro-invoice`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ interval }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBillingError(data.error || 'Could not create Pro invoice');
      } else {
        const invUrl = String(data.invoice?.invoiceUrl || '');
        if (invUrl.startsWith('https://')) {
          showToast(`Created Pro ${interval} invoice (${data.invoice?.id}). Complete payment to activate.`);
          window.open(invUrl, '_blank', 'noopener,noreferrer');
        } else {
          showToast(`Created Pro ${interval} invoice (${data.invoice?.id}). Confirm below to apply.`);
        }
        await fetchVendorData();
      }
    } catch {
      setBillingError('Network error creating Pro invoice');
    } finally {
      setBillingBusy(false);
    }
  };

  const handleCreateCreditsInvoice = async (amountUSD: 5 | 10 | 25) => {
    if (!authToken) return;
    setBillingError(null);
    setBillingBusy(true);
    try {
      const res = await fetch(`${API_BASE}/api/vendor/billing/credits-invoice`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ amountUSD }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBillingError(data.error || 'Could not create credits invoice');
      } else {
        const invUrl = String(data.invoice?.invoiceUrl || '');
        if (invUrl.startsWith('https://')) {
          showToast(`Created $${amountUSD} Credits invoice (${data.invoice?.id}). Complete payment to credit wallet.`);
          window.open(invUrl, '_blank', 'noopener,noreferrer');
        } else {
          showToast(`Created $${amountUSD} Credits invoice (${data.invoice?.id}). Confirm below to apply.`);
        }
        await fetchVendorData();
      }
    } catch {
      setBillingError('Network error creating credits invoice');
    } finally {
      setBillingBusy(false);
    }
  };

  const handleConfirmBillingInvoice = async (invoiceId: string) => {
    if (!authToken) return;
    setBillingError(null);
    setBillingBusy(true);
    try {
      const res = await fetch(`${API_BASE}/api/vendor/billing/confirm-invoice`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ invoiceId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBillingError(data.error || 'Could not confirm billing invoice');
      } else {
        showToast('Billing invoice confirmed & applied!');
        await syncAfterBillingMutation();
      }
    } catch {
      setBillingError('Network error confirming billing invoice');
    } finally {
      setBillingBusy(false);
    }
  };

  const handleTransferToCredits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setBillingError(null);
    setBillingBusy(true);
    try {
      const res = await fetch(`${API_BASE}/api/vendor/billing/transfer-credits`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ amountUSD: Number(transferAmountUsd) }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBillingError(data.error || 'Transfer failed');
      } else {
        showToast(`Transferred $${Number(transferAmountUsd).toFixed(2)} to Prepaid Credits`);
        await syncAfterBillingMutation();
      }
    } catch {
      setBillingError('Network error transferring earnings to credits');
    } finally {
      setBillingBusy(false);
    }
  };

  const handleBuyStoragePack = async () => {
    if (!authToken) return;
    setBillingError(null);
    setBillingBusy(true);
    try {
      const res = await fetch(`${API_BASE}/api/vendor/billing/storage-pack`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ packs: 1 }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBillingError(data.error || 'Could not purchase storage pack');
      } else {
        showToast('Added +1 GB storage pack using $1.00 Prepaid Credits');
        await syncAfterBillingMutation();
      }
    } catch {
      setBillingError('Network error purchasing storage pack');
    } finally {
      setBillingBusy(false);
    }
  };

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

  const loadProductKeys = async (prod: Product) => {
    if (!authToken) return;
    setKeysLoading(true);
    setKeysError(null);
    try {
      const res = await fetch(
        `${API_BASE}/api/vendor/products/${encodeURIComponent(prod.id)}/keys`,
        { headers: { Authorization: `Bearer ${authToken}` } }
      );
      const data = await res.json();
      if (!res.ok) {
        setKeysError(data.error || 'Failed to load license keys');
      } else {
        setPoolKeys(Array.isArray(data.pool) ? data.pool : []);
        setIssuedKeys(Array.isArray(data.issued) ? data.issued : []);
      }
    } catch {
      setKeysError('Network error loading license keys');
    } finally {
      setKeysLoading(false);
    }
  };

  const openKeysManager = (prod: Product) => {
    setKeysTarget(prod);
    setKeysImportText('');
    setKeysError(null);
    loadProductKeys(prod);
  };

  const handleImportKeys = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keysTarget || !authToken) return;
    setKeysBusy(true);
    setKeysError(null);
    try {
      const res = await fetch(
        `${API_BASE}/api/vendor/products/${encodeURIComponent(keysTarget.id)}/keys/import`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            keys: keysImportText,
            maxActivations: Number(keysMaxActivations) || 3,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setKeysError(data.error || 'Failed to import keys');
      } else {
        setKeysImportText('');
        showToast(`Imported ${data.importedCount} key(s) into pool`);
        await loadProductKeys(keysTarget);
        fetchVendorData();
      }
    } catch {
      setKeysError('Network error importing keys');
    } finally {
      setKeysBusy(false);
    }
  };

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setPromoBusy(true);
    setPromoError(null);
    try {
      const res = await fetch(`${API_BASE}/api/vendor/promos`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          code: promoCodeInput.trim().toUpperCase(),
          discountPct: Number(promoDiscountPct),
          productId: promoProductId || null,
          maxUses: promoMaxUses.trim() ? Number(promoMaxUses) : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPromoError(data.error || 'Failed to create promo code');
        return;
      }
      setPromoCodeInput('');
      setPromoMaxUses('');
      showToast(`Promo code ${data.promo?.code || ''} created`);
      fetchVendorData();
    } catch {
      setPromoError('Network error creating promo code');
    } finally {
      setPromoBusy(false);
    }
  };

  const handleDeletePromo = async (promoId: string) => {
    if (!authToken) return;
    setPromoBusy(true);
    setPromoError(null);
    try {
      const res = await fetch(`${API_BASE}/api/vendor/promos/${encodeURIComponent(promoId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setPromoError(data.error || 'Failed to delete promo code');
        return;
      }
      setPromos((prev) => prev.filter((p) => p.id !== promoId));
      showToast('Promo code deleted');
    } catch {
      setPromoError('Network error deleting promo code');
    } finally {
      setPromoBusy(false);
    }
  };

  const handleExportOrdersCsv = async () => {
    if (!authToken) return;
    setCsvExporting(true);
    try {
      const res = await fetch(`${API_BASE}/api/vendor/export/orders.csv`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) {
        showToast('Failed to export orders CSV');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'zenxusbay-orders.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('Exported zenxusbay-orders.csv');
    } catch {
      showToast('Network error exporting orders CSV');
    } finally {
      setCsvExporting(false);
    }
  };

  const handleKeyAction = async (keyId: string, action: 'revoke' | 'reset') => {
    if (!keysTarget || !authToken) return;
    setKeysBusy(true);
    setKeysError(null);
    try {
      const res = await fetch(
        `${API_BASE}/api/vendor/keys/${encodeURIComponent(keyId)}/${action}`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setKeysError(data.error || `Failed to ${action} key`);
      } else {
        showToast(action === 'revoke' ? 'License key revoked' : 'Activations reset to 0');
        await loadProductKeys(keysTarget);
        fetchVendorData();
      }
    } catch {
      setKeysError(`Network error during key ${action}`);
    } finally {
      setKeysBusy(false);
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
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                seller.planActive
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                  : seller.inGracePeriod
                  ? 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300'
                  : 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              <Crown className="h-3 w-3" />
              <span>
                {seller.planActive ? 'Pro Plan' : seller.inGracePeriod ? 'Pro (Grace)' : 'Free Plan'}
              </span>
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
            <span>Net Earnings</span>
            <TrendingUp className="h-4 w-4 text-blue-500 dark:text-blue-400" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white">${stats.netEarningsUSD.toFixed(2)}</div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {vendorStore?.paymentConfig?.hasApiKey && (seller.planActive || seller.inGracePeriod)
              ? 'Direct gateway: 0% fee · Escrow: 5%'
              : '5% platform fee on escrow'}
          </p>
        </div>

        <div className="rounded-2xl border border-cyan-200 bg-gradient-to-br from-cyan-50 to-sky-50 p-5 shadow-sm dark:border-cyan-800/40 dark:from-cyan-950/30 dark:to-blue-950/30">
          <div className="flex items-center justify-between text-xs text-cyan-700 dark:text-cyan-300 mb-2">
            <span className="font-semibold">Withdrawable Balance</span>
            <Zap className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
          </div>
          <div className="text-2xl font-extrabold text-cyan-800 dark:text-cyan-300">${stats.availableBalanceUSD.toFixed(2)}</div>
          <p className="text-[11px] text-cyan-700/80 dark:text-cyan-400/80 mt-1">
            Credits: ${(billing?.creditsUSD ?? seller.creditsUSD ?? 0).toFixed(2)} (non-withdrawable)
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/60">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
            <span>Listings &amp; Storage</span>
            <Package className="h-4 w-4 text-purple-500 dark:text-purple-400" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white">{vendorProducts.length}</div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {((billing?.storageUsedBytes ?? seller.storageUsedBytes ?? 0) / (1024 * 1024)).toFixed(1)} MB /{' '}
            {((billing?.storageQuotaBytes ?? seller.storageQuotaBytes ?? 1073741824) / (1024 * 1024 * 1024)).toFixed(0)} GB used
          </p>
        </div>
      </div>

      {/* Tab 1: Storefront Builder */}
      {activeTab === 'builder' && (
        <StoreBuilderWorkspace vendorProducts={vendorProducts} />
      )}

      {/* Tab 3: Visibility & Domains */}
      {activeTab === 'domains' && <StoreDomainsPanel />}

      {/* Tab 4: Plan, Credits, Storage & Gateway Settings */}
      {activeTab === 'payouts' && (
        <div className="space-y-6">
          {billingError && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{billingError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Plan Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3 dark:border-slate-800 dark:bg-[#111827]">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Crown className="h-4 w-4 text-amber-500" />
                  <span>Seller Plan</span>
                </h2>
                <span className="font-mono text-xs font-bold uppercase text-cyan-700 dark:text-cyan-300">
                  {billing?.plan || seller.plan || 'free'}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                {seller.planActive && billing?.planExpiresAt
                  ? `Active until ${new Date(billing.planExpiresAt).toLocaleDateString()} · 30 GB storage, custom domains, private feed, 0% BYOG fee.`
                  : seller.inGracePeriod && billing?.graceUntil
                  ? `48h grace period ends ${new Date(billing.graceUntil).toLocaleString()}. Renew now to keep custom domains & private feed.`
                  : 'Free includes 1 GB storage & public storefront. Pro ($19/mo or $180/yr) unlocks 30 GB, custom domains, hidden feed, and 0% direct gateway fees.'}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  disabled={billingBusy}
                  onClick={() => handleCreateProInvoice('monthly')}
                  className="rounded-xl bg-[#0EA5E9] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#0284C7] disabled:opacity-50 transition cursor-pointer"
                >
                  {seller.planActive ? 'Extend Pro Monthly ($19)' : 'Upgrade Pro Monthly ($19)'}
                </button>
                <button
                  type="button"
                  disabled={billingBusy}
                  onClick={() => handleCreateProInvoice('yearly')}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 disabled:opacity-50 transition cursor-pointer"
                >
                  Pro Yearly ($180)
                </button>
              </div>
            </div>

            {/* Prepaid Infrastructure Credits Wallet */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3 dark:border-slate-800 dark:bg-[#111827]">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Coins className="h-4 w-4 text-emerald-500" />
                  <span>Prepaid Credits</span>
                </h2>
                <div className="text-right">
                  <span className="font-mono text-base font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums block">
                    ${(billing?.creditsUSD ?? seller.creditsUSD ?? 0).toFixed(2)}
                  </span>
                  {(billing?.nextCreditExpiryAt ?? seller.nextCreditExpiryAt) && (
                    <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                      Next expiry:{' '}
                      {new Date(
                        (billing?.nextCreditExpiryAt ?? seller.nextCreditExpiryAt)!
                      ).toLocaleDateString()}
                    </span>
                  )}
                </div>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                Covers Builder AI usage (when not using BYOK) and +1 GB storage packs. Non-withdrawable; batches expire 12 months FIFO.
              </p>
              <div className="flex flex-wrap gap-1.5">
                {([5, 10, 25] as const).map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    disabled={billingBusy}
                    onClick={() => handleCreateCreditsInvoice(amt)}
                    className="rounded-lg border border-emerald-500/40 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300 disabled:opacity-50 cursor-pointer"
                  >
                    + ${amt} Credits
                  </button>
                ))}
              </div>
              <form onSubmit={handleTransferToCredits} className="flex items-center gap-2 pt-1 text-xs">
                <input
                  type="number"
                  min="1"
                  step="0.5"
                  aria-label="Transfer USD from earnings to credits"
                  value={transferAmountUsd}
                  onChange={(e) => setTransferAmountUsd(Number(e.target.value) || 0)}
                  className="w-24 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={billingBusy || transferAmountUsd <= 0}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950 disabled:opacity-50 cursor-pointer"
                >
                  <ArrowRightLeft className="h-3 w-3" />
                  <span>Move Earnings → Credits</span>
                </button>
              </form>
            </div>

            {/* Storage Quota Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3 dark:border-slate-800 dark:bg-[#111827]">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <HardDrive className="h-4 w-4 text-cyan-500" />
                  <span>Storage Quota</span>
                </h2>
                <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                  {((billing?.storageUsedBytes ?? seller.storageUsedBytes ?? 0) / (1024 * 1024)).toFixed(1)} MB /{' '}
                  {((billing?.storageQuotaBytes ?? seller.storageQuotaBytes ?? 1073741824) / (1024 * 1024 * 1024)).toFixed(1)} GB
                </span>
              </div>
              {(() => {
                const used = billing?.storageUsedBytes ?? seller.storageUsedBytes ?? 0;
                const quota = Math.max(1, billing?.storageQuotaBytes ?? seller.storageQuotaBytes ?? 1073741824);
                const pct = Math.min(100, Math.round((used / quota) * 100));
                return (
                  <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-all ${pct >= 90 ? 'bg-rose-500' : 'bg-cyan-500'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                );
              })()}
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                Includes active and archived deliverables ({billing?.extraStorageGb ?? seller.extraStorageGb ?? 0} extra GB packs attached).
              </p>
              <button
                type="button"
                disabled={billingBusy || (billing?.creditsCents ?? seller.creditsCents ?? 0) < 100}
                onClick={handleBuyStoragePack}
                className="rounded-xl border border-cyan-500/40 bg-cyan-50 px-3.5 py-2 text-xs font-bold text-cyan-800 hover:bg-cyan-100 dark:bg-cyan-500/15 dark:text-cyan-300 disabled:opacity-45 cursor-pointer"
              >
                +1 GB Storage Pack ($1.00 from Credits)
              </button>
            </div>
          </div>

          {/* Pending Billing Invoices */}
          {billing && billing.invoices.some((inv) => inv.status === 'pending') && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 space-y-2.5 text-xs dark:border-amber-500/40 dark:bg-amber-950/30">
              <div className="font-bold text-amber-900 dark:text-amber-200">
                Pending Billing Invoices
              </div>
              <div className="space-y-2">
                {billing.invoices
                  .filter((inv) => inv.status === 'pending')
                  .map((inv) => {
                    const isSandboxInvoice = inv.invoiceUrl.includes('sandbox=1');
                    return (
                      <div
                        key={inv.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-white px-3.5 py-2.5 dark:border-amber-500/30 dark:bg-slate-900"
                      >
                        <div>
                          <span className="font-mono font-bold text-slate-900 dark:text-white">{inv.id}</span>
                          <span className="ml-2 text-slate-600 dark:text-slate-300">
                            {inv.kind.replace('_', ' ')} · ${(inv.amountCents / 100).toFixed(2)} USD
                          </span>
                        </div>
                        {isSandboxInvoice ? (
                          <button
                            type="button"
                            disabled={billingBusy}
                            onClick={() => handleConfirmBillingInvoice(inv.id)}
                            className="rounded-lg bg-emerald-600 px-3.5 py-1.5 font-bold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                          >
                            Confirm Sandbox Payment
                          </button>
                        ) : (
                          <a
                            href={inv.invoiceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-lg bg-[#0EA5E9] px-3.5 py-1.5 font-bold text-white hover:bg-[#0284C7]"
                          >
                            Pay Hosted Invoice
                          </a>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* Credit Ledger */}
          {billing && billing.ledger.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/60">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
                Credit Ledger ({billing.ledger.length})
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <th className="pb-2 font-semibold">Date</th>
                      <th className="pb-2 font-semibold">Type</th>
                      <th className="pb-2 font-semibold">Details</th>
                      <th className="pb-2 font-semibold text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800/60">
                    {billing.ledger.slice(0, 12).map((entry) => {
                      const detailText =
                        entry.meta && typeof entry.meta.model === 'string'
                          ? `AI (${entry.meta.model})`
                          : entry.meta && typeof entry.meta.invoiceId === 'string'
                          ? `Invoice ${entry.meta.invoiceId}`
                          : entry.meta && typeof entry.meta.addedGb === 'number'
                          ? `+${entry.meta.addedGb} GB storage`
                          : entry.type === 'transfer_from_earnings'
                          ? 'Earnings to credits transfer'
                          : entry.type === 'expiry'
                          ? '12-month credit batch expired'
                          : 'Credit transaction';
                      return (
                        <tr key={entry.id}>
                          <td className="py-2 pr-3 text-slate-500 dark:text-slate-400">
                            {new Date(entry.createdAt).toLocaleDateString()}
                          </td>
                          <td className="py-2 pr-3 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                            {entry.type}
                          </td>
                          <td className="py-2 pr-3 text-slate-600 dark:text-slate-300">{detailText}</td>
                          <td
                            className={`py-2 text-right font-mono font-bold ${
                              entry.amountCents >= 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {entry.amountCents >= 0 ? '+' : '-'}$
                            {(Math.abs(entry.amountCents) / 100).toFixed(2)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <StoreGatewaySettingsPanel />
        </div>
      )}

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
                          onClick={() => openKeysManager(prod)}
                          aria-label={`Manage keys for ${prod.title}`}
                          title="Manage license keys"
                          className="inline-flex items-center gap-1 rounded p-1.5 text-slate-500 hover:text-amber-500 dark:text-slate-400 dark:hover:text-amber-300 transition cursor-pointer"
                        >
                          <Key className="h-4 w-4" />
                          {typeof prod.licenseKeysAvailable === 'number' && prod.licenseKeysAvailable > 0 && (
                            <span className="font-mono text-[10px] font-bold">{prod.licenseKeysAvailable}</span>
                          )}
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

      {/* Vendor Promo Codes (Products tab) */}
      {activeTab === 'products' && (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/60 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Tag className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
            <span>Promo Codes ({promos.length})</span>
          </h2>
        </div>

        <form onSubmit={handleCreatePromo} className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs">
          <input
            type="text"
            required
            value={promoCodeInput}
            onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
            placeholder="Code (e.g. LAUNCH20)"
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono uppercase text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
          <input
            type="number"
            min={1}
            max={90}
            required
            value={promoDiscountPct}
            onChange={(e) => setPromoDiscountPct(Number(e.target.value))}
            placeholder="% Off"
            aria-label="Discount percentage"
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
          <select
            value={promoProductId}
            onChange={(e) => setPromoProductId(e.target.value)}
            aria-label="Target product"
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          >
            <option value="">All My Products</option>
            {vendorProducts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={1}
            value={promoMaxUses}
            onChange={(e) => setPromoMaxUses(e.target.value)}
            placeholder="Max uses (optional)"
            aria-label="Max uses"
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
          <button
            type="submit"
            disabled={promoBusy || !promoCodeInput.trim()}
            className="rounded-lg bg-[#0EA5E9] px-4 py-2 font-bold text-white hover:bg-[#0284C7] disabled:opacity-50 cursor-pointer"
          >
            {promoBusy ? 'Saving...' : 'Create Promo'}
          </button>
        </form>

        {promoError && (
          <p className="text-xs text-rose-600 dark:text-rose-400">{promoError}</p>
        )}

        {promos.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="pb-2 font-semibold">Code</th>
                  <th className="pb-2 font-semibold">Discount</th>
                  <th className="pb-2 font-semibold">Scope</th>
                  <th className="pb-2 font-semibold">Uses</th>
                  <th className="pb-2 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/60">
                {promos.map((pr) => (
                  <tr key={pr.id}>
                    <td className="py-2 pr-3 font-mono font-bold text-cyan-700 dark:text-cyan-300">
                      {pr.code}
                    </td>
                    <td className="py-2 pr-3 text-emerald-600 dark:text-emerald-400 font-semibold">
                      -{pr.discountPct}%
                    </td>
                    <td className="py-2 pr-3 text-slate-600 dark:text-slate-300">
                      {pr.productTitle || (pr.productId ? pr.productId : 'All Products')}
                    </td>
                    <td className="py-2 pr-3 text-slate-600 dark:text-slate-300">
                      {pr.usesCount} / {pr.maxUses ?? '∞'}
                    </td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        disabled={promoBusy}
                        onClick={() => handleDeletePromo(pr.id)}
                        aria-label={`Delete promo ${pr.code}`}
                        className="rounded p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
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
          <button
            type="button"
            disabled={csvExporting}
            onClick={handleExportOrdersCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{csvExporting ? 'Exporting...' : 'Export CSV'}</span>
          </button>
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
                  <th className="pb-3 font-semibold">Your Share</th>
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
                      +${ord.sellerShareUSD.toFixed(2)}{' '}
                      <span className="text-[10px] font-normal text-slate-500">
                        ({ord.paymentMode === 'merchant_direct' ? '0% direct' : '95% escrow'})
                      </span>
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

      {/* License Key Pool Manager Modal */}
      {keysTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="keys-modal-title"
          onMouseDown={keysDismiss.onMouseDown}
          onClick={keysDismiss.onClick}
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md overflow-y-auto"
        >
          <div className="relative w-full max-w-2xl rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl my-8 max-h-[90vh] overflow-y-auto text-xs">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
              <div>
                <h3 id="keys-modal-title" className="text-base font-bold text-white flex items-center gap-2">
                  <Key className="h-4 w-4 text-amber-400" />
                  <span>License Keys Manager</span>
                </h3>
                <p className="text-slate-400 mt-0.5">{keysTarget.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setKeysTarget(null)}
                aria-label="Close keys manager"
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {keysError && (
              <div className="mb-4 rounded-lg border border-rose-500/40 bg-rose-950/40 p-2.5 text-rose-300">
                {keysError}
              </div>
            )}

            <form onSubmit={handleImportKeys} className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-3 mb-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="keys-import-area" className="font-semibold text-slate-200">
                  Import Pre-Generated Keys (one per line or comma-separated)
                </label>
                <div className="flex items-center gap-2">
                  <label htmlFor="keys-max-act" className="text-slate-400">
                    Max Activations:
                  </label>
                  <input
                    id="keys-max-act"
                    type="number"
                    min={1}
                    max={100}
                    value={keysMaxActivations}
                    onChange={(e) => setKeysMaxActivations(Number(e.target.value) || 3)}
                    className="w-16 rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 font-mono text-white"
                  />
                </div>
              </div>
              <textarea
                id="keys-import-area"
                rows={3}
                value={keysImportText}
                onChange={(e) => setKeysImportText(e.target.value)}
                placeholder="PRO-XXXX-1111&#10;PRO-XXXX-2222"
                className="w-full rounded-lg border border-slate-800 bg-slate-900 p-2.5 font-mono text-cyan-200 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={keysBusy || !keysImportText.trim()}
                  className="rounded-lg bg-amber-500 px-4 py-1.5 font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50 cursor-pointer"
                >
                  Import Keys into Pool
                </button>
              </div>
            </form>

            {keysLoading ? (
              <div className="py-6 text-center text-slate-400">
                <Loader2 className="h-5 w-5 animate-spin mx-auto mb-1" />
                Loading keys...
              </div>
            ) : (
              <div className="space-y-5">
                <div>
                  <h4 className="font-semibold text-slate-200 mb-2">
                    Key Pool ({poolKeys.filter((k) => k.status === 'available').length} available / {poolKeys.length} total)
                  </h4>
                  {poolKeys.length === 0 ? (
                    <p className="text-slate-500">No pooled keys uploaded yet (orders auto-generate KEY-... fallback).</p>
                  ) : (
                    <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
                      {poolKeys.map((pk) => (
                        <div
                          key={pk.id}
                          className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2"
                        >
                          <div className="font-mono text-slate-200">{pk.licenseKey}</div>
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                                pk.status === 'available'
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : pk.status === 'assigned'
                                  ? 'bg-cyan-500/15 text-cyan-300'
                                  : 'bg-rose-500/15 text-rose-300'
                              }`}
                            >
                              {pk.status}
                            </span>
                            {pk.status !== 'revoked' && (
                              <button
                                type="button"
                                disabled={keysBusy}
                                onClick={() => handleKeyAction(pk.id, 'revoke')}
                                className="inline-flex items-center gap-1 rounded border border-rose-500/40 px-2 py-0.5 text-[10px] font-semibold text-rose-300 hover:bg-rose-950/50 cursor-pointer"
                              >
                                <Ban className="h-3 w-3" /> Revoke
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="font-semibold text-slate-200 mb-2">Issued Keys ({issuedKeys.length})</h4>
                  {issuedKeys.length === 0 ? (
                    <p className="text-slate-500">No license keys issued to buyers yet.</p>
                  ) : (
                    <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                      {issuedKeys.map((ik) => (
                        <div
                          key={ik.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2"
                        >
                          <div>
                            <div className="font-mono font-bold text-amber-300">{ik.licenseKey}</div>
                            <div className="text-[11px] text-slate-400">
                              {ik.buyerEmailMasked} • {ik.orderId} • Activations: {ik.activationsCount}/{ik.maxActivations}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={keysBusy}
                              onClick={() => handleKeyAction(ik.id, 'reset')}
                              className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1 text-[10px] font-semibold text-slate-200 hover:text-white cursor-pointer"
                            >
                              <RotateCcw className="h-3 w-3" /> Reset
                            </button>
                            {ik.status !== 'revoked' && (
                              <button
                                type="button"
                                disabled={keysBusy}
                                onClick={() => handleKeyAction(ik.id, 'revoke')}
                                className="inline-flex items-center gap-1 rounded border border-rose-500/40 px-2 py-1 text-[10px] font-semibold text-rose-300 hover:bg-rose-950/50 cursor-pointer"
                              >
                                <Ban className="h-3 w-3" /> Revoke
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

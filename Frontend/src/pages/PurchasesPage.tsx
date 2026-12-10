import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import {
  CheckCircle2,
  Clock,
  Download,
  Flag,
  Key,
  Loader2,
  Receipt,
  RefreshCw,
  ShieldCheck,
  AlertCircle,
  AlertTriangle,
  XCircle,
} from 'lucide-react';
import { PurchasesVault } from '../components/PurchasesVault';
import { AuthCard } from '../components/AuthCard';
import { ReportProductModal } from '../components/ReportProductModal';
import { SecuritySettingsPanel } from '../components/SecuritySettingsPanel';
import { useMarketplace } from '../context/MarketplaceContext';
import { API_BASE } from '../utils/apiBase';

interface OrderStatusPayload {
  status: string;
  order_id?: string;
  pay_currency?: string | null;
  product_id?: string;
  product_title?: string;
  product_version?: string;
  total_usd?: number;
  tier_name?: string | null;
  promo_code?: string | null;
  discount_usd?: number;
  payment_mode?: string;
  buyer_email_masked?: string;
  created_at?: string;
  paid_at?: string | null;
  file_name?: string;
  delivery_type?: string;
  license_key?: string | null;
  download_url?: string | null;
  error?: string;
}

function escapeReceiptHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function downloadOrderReceiptHtml(receipt: {
  orderId: string;
  productTitle: string;
  productVersion?: string;
  tierName?: string | null;
  promoCode?: string | null;
  discountUSD?: number;
  totalUSD?: number;
  status: string;
  payCurrency?: string | null;
  paymentMode?: string;
  buyerEmail?: string;
  licenseKey?: string | null;
  createdAt?: string;
  paidAt?: string | null;
}) {
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>ZenxusBay Receipt — ${escapeReceiptHtml(receipt.orderId)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; background: #f8fafc; color: #0f172a; padding: 32px; margin: 0; }
  .card { max-width: 640px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 28px; }
  .brand { font-size: 13px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #0284c7; }
  h1 { margin: 8px 0 4px; font-size: 22px; }
  .muted { color: #64748b; font-size: 13px; margin: 0 0 20px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 12px; }
  td { padding: 10px 0; border-bottom: 1px solid #f1f5f9; }
  td:first-child { color: #64748b; width: 42%; }
  td:last-child { font-weight: 600; text-align: right; font-family: ui-monospace, monospace; }
</style>
</head>
<body>
  <div class="card">
    <div class="brand">ZenxusBay Digital Receipt</div>
    <h1>${escapeReceiptHtml(receipt.productTitle)}</h1>
    <p class="muted">Order ID: ${escapeReceiptHtml(receipt.orderId)}</p>
    <table>
      <tr><td>Status</td><td>${escapeReceiptHtml(receipt.status)}</td></tr>
      <tr><td>Amount Paid</td><td>$${Number(receipt.totalUSD || 0).toFixed(2)} USD</td></tr>
      ${receipt.tierName ? `<tr><td>License Tier</td><td>${escapeReceiptHtml(receipt.tierName)}</td></tr>` : ''}
      ${receipt.promoCode ? `<tr><td>Promo Code</td><td>${escapeReceiptHtml(receipt.promoCode)} (-$${Number(receipt.discountUSD || 0).toFixed(2)})</td></tr>` : ''}
      <tr><td>Version</td><td>${escapeReceiptHtml(receipt.productVersion || 'v1.0.0')}</td></tr>
      <tr><td>Currency / Routing</td><td>${escapeReceiptHtml((receipt.payCurrency || 'CRYPTO').toUpperCase())} · ${escapeReceiptHtml(receipt.paymentMode || 'platform_escrow')}</td></tr>
      ${receipt.buyerEmail ? `<tr><td>Buyer</td><td>${escapeReceiptHtml(receipt.buyerEmail)}</td></tr>` : ''}
      ${receipt.licenseKey ? `<tr><td>License Key</td><td>${escapeReceiptHtml(receipt.licenseKey)}</td></tr>` : ''}
      ${receipt.createdAt ? `<tr><td>Created</td><td>${escapeReceiptHtml(receipt.createdAt)}</td></tr>` : ''}
      ${receipt.paidAt ? `<tr><td>Settled</td><td>${escapeReceiptHtml(receipt.paidAt)}</td></tr>` : ''}
    </table>
  </div>
</body>
</html>`;
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `zenxusbay-receipt-${receipt.orderId}.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const PurchasesPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    orders,
    ordersEmailLinked,
    ordersHint,
    fetchOrders,
    user,
    authToken,
    isAuthLoading,
    showToast,
  } = useMarketplace();

  const orderId = searchParams.get('order_id');
  const accessToken = searchParams.get('token');
  const isSandbox = searchParams.get('sandbox') === '1';

  const [orderStatus, setOrderStatus] = useState<OrderStatusPayload | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [isConfirmingSandbox, setIsConfirmingSandbox] = useState(false);
  const [isRecreatingInvoice, setIsRecreatingInvoice] = useState(false);
  const [showBannerDispute, setShowBannerDispute] = useState(false);
  const [activeSection, setActiveSection] = useState<'library' | 'security'>('library');

  const checkOrderStatus = useCallback(async () => {
    if (!orderId) return false;
    try {
      const qs = new URLSearchParams({ order_id: orderId });
      if (accessToken) qs.set('token', accessToken);

      const headers: Record<string, string> = {};
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }

      const res = await fetch(`${API_BASE}/api/order-status?${qs.toString()}`, { headers });
      const data = await res.json();
      if (!res.ok) {
        setStatusError(data.error || 'Unable to access order status');
        return true;
      }

      setStatusError(null);
      setOrderStatus(data);
      if (data.status === 'finished' || data.status === 'expired' || data.status === 'failed') {
        if (data.status === 'finished') fetchOrders();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, [orderId, accessToken, authToken, fetchOrders]);

  useEffect(() => {
    if (!orderId) return;
    let stopped = false;

    const runCheck = async () => {
      const done = await checkOrderStatus();
      return done;
    };

    runCheck();
    const timer = setInterval(async () => {
      if (stopped) return;
      const done = await runCheck();
      if (done) clearInterval(timer);
    }, 4000);

    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [orderId, checkOrderStatus]);

  const handleSandboxStatus = async (nextStatus: 'confirming' | 'partially_paid' | 'finished' = 'finished') => {
    if (!orderId || !accessToken) return;
    setIsConfirmingSandbox(true);
    setStatusError(null);
    try {
      const res = await fetch(`${API_BASE}/api/sandbox/confirm-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_id: orderId, token: accessToken, status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusError(data.error || 'Sandbox confirmation failed');
      } else {
        showToast(
          nextStatus === 'finished'
            ? 'NOWPayments settlement confirmed!'
            : `Order updated to ${nextStatus}`
        );
        await checkOrderStatus();
      }
    } catch {
      setStatusError('Network error confirming sandbox order');
    } finally {
      setIsConfirmingSandbox(false);
    }
  };

  const handleRecreateInvoice = async () => {
    if (!orderId) return;
    setIsRecreatingInvoice(true);
    setStatusError(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch(`${API_BASE}/api/orders/${encodeURIComponent(orderId)}/recreate-invoice`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ ...(accessToken ? { token: accessToken } : {}) }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusError(data.error || 'Could not recreate invoice');
        return;
      }
      showToast('Fresh payment invoice created');
      if (typeof data.invoice_url === 'string' && data.invoice_url.startsWith('/')) {
        navigate(data.invoice_url);
      } else {
        await checkOrderStatus();
      }
    } catch {
      setStatusError('Network error recreating invoice');
    } finally {
      setIsRecreatingInvoice(false);
    }
  };

  const renderOrderStatusBanner = () => {
    if (!orderId) return null;

    if (statusError) {
      return (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-950/30 p-4 flex items-center gap-3 text-xs text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{statusError}</span>
        </div>
      );
    }

    const st = orderStatus?.status || 'waiting';

    if (st === 'finished') {
      return (
        <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/30 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-emerald-300 font-bold text-sm">
              <CheckCircle2 className="h-5 w-5" />
              <span>Payment Confirmed: {orderStatus?.product_title}</span>
              {orderStatus?.tier_name && (
                <span className="rounded-md border border-cyan-500/40 bg-cyan-950/60 px-2 py-0.5 text-[11px] font-semibold text-cyan-200">
                  {orderStatus.tier_name}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-300 mt-1">
              Order <span className="font-mono text-white">{orderId}</span>
              {typeof orderStatus?.total_usd === 'number' ? ` • $${orderStatus.total_usd.toFixed(2)} USD` : ''}
              {orderStatus?.buyer_email_masked ? ` • ${orderStatus.buyer_email_masked}` : ''}
            </p>
            {orderStatus?.license_key && (
              <div className="mt-2 inline-flex items-center gap-2 rounded-lg border border-amber-500/30 bg-slate-950/80 px-3 py-1.5 text-xs font-mono text-amber-300">
                <Key className="h-3.5 w-3.5" />
                <span>License Key: {orderStatus.license_key}</span>
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                downloadOrderReceiptHtml({
                  orderId,
                  productTitle: orderStatus?.product_title || 'Digital Asset',
                  productVersion: orderStatus?.product_version,
                  tierName: orderStatus?.tier_name,
                  promoCode: orderStatus?.promo_code,
                  discountUSD: orderStatus?.discount_usd,
                  totalUSD: orderStatus?.total_usd,
                  status: 'paid',
                  payCurrency: orderStatus?.pay_currency,
                  paymentMode: orderStatus?.payment_mode,
                  buyerEmail: orderStatus?.buyer_email_masked,
                  licenseKey: orderStatus?.license_key,
                  createdAt: orderStatus?.created_at,
                  paidAt: orderStatus?.paid_at,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-slate-900/70 px-3.5 py-2 text-xs font-semibold text-emerald-200 hover:text-white cursor-pointer"
            >
              <Receipt className="h-3.5 w-3.5" />
              <span>Receipt</span>
            </button>
            {orderStatus?.product_id && (accessToken || user) && (
              <button
                type="button"
                onClick={() => setShowBannerDispute(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-slate-900/70 px-3.5 py-2 text-xs font-semibold text-rose-300 hover:text-white cursor-pointer"
              >
                <Flag className="h-3.5 w-3.5" />
                <span>Open Dispute</span>
              </button>
            )}
            {orderStatus?.download_url && orderStatus.delivery_type !== 'license_key' && (
              <a
                href={orderStatus.download_url}
                download={orderStatus.file_name || 'archive.zip'}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 transition shrink-0"
              >
                <Download className="h-4 w-4" />
                <span>Download {orderStatus.file_name || 'Archive'}</span>
              </a>
            )}
          </div>
        </div>
      );
    }

    if (st === 'expired' || st === 'failed') {
      return (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-950/30 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-3 text-rose-200">
            <XCircle className="h-5 w-5 text-rose-400 shrink-0" />
            <div>
              <p className="font-bold text-white">
                Order {orderId}: Payment {st}
              </p>
              <p className="text-rose-300/90 mt-0.5">
                This payment invoice is no longer active. Recreate an invoice for this order or open a dispute if you already sent funds.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRecreateInvoice}
              disabled={isRecreatingInvoice}
              className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 cursor-pointer"
            >
              {isRecreatingInvoice ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              <span>Recreate Invoice</span>
            </button>
            {orderStatus?.product_id && (accessToken || user) && (
              <button
                type="button"
                onClick={() => setShowBannerDispute(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/40 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-rose-200 hover:text-white cursor-pointer"
              >
                <Flag className="h-3.5 w-3.5" />
                <span>Open Dispute</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/')}
              className="rounded-xl bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700 transition cursor-pointer"
            >
              Back to Marketplace
            </button>
          </div>
        </div>
      );
    }

    const isPartial = st === 'partially_paid';
    const statusDescription =
      st === 'confirming'
        ? 'Transaction detected on blockchain — waiting for network confirmations...'
        : st === 'sending'
        ? 'Confirmations complete — finalizing settlement and delivery tokens...'
        : st === 'partially_paid'
        ? 'Partial payment received! Recreate the invoice or open a dispute with your transaction details.'
        : 'Waiting for payment gateway IPN confirmation...';

    return (
      <div
        className={`rounded-2xl border p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs ${
          isPartial
            ? 'border-amber-500/50 bg-amber-950/30'
            : 'border-cyan-500/30 bg-cyan-950/20'
        }`}
      >
        <div className={`flex items-start sm:items-center gap-3 ${isPartial ? 'text-amber-200' : 'text-cyan-200'}`}>
          {isPartial ? (
            <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
          ) : (
            <Clock className="h-4 w-4 animate-spin text-cyan-400 shrink-0 mt-0.5 sm:mt-0" />
          )}
          <div>
            <span>
              Order <strong className="text-white">{orderId}</strong> status:{' '}
              <strong className={isPartial ? 'text-amber-300 uppercase' : 'text-cyan-300 uppercase'}>
                {st.replace('_', ' ')}
              </strong>
              {orderStatus?.pay_currency ? ` (${orderStatus.pay_currency.toUpperCase()})` : ''}.
            </span>
            <p className="text-[11px] opacity-90 mt-0.5">{statusDescription}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isPartial && (
            <>
              <button
                type="button"
                onClick={handleRecreateInvoice}
                disabled={isRecreatingInvoice}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Recreate Invoice</span>
              </button>
              {orderStatus?.product_id && (accessToken || user) && (
                <button
                  type="button"
                  onClick={() => setShowBannerDispute(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/40 bg-slate-900 px-3 py-2 text-xs font-semibold text-rose-200 hover:text-white cursor-pointer"
                >
                  <Flag className="h-3.5 w-3.5" />
                  <span>Open Dispute</span>
                </button>
              )}
            </>
          )}

          {isSandbox && accessToken && (
            <>
              <button
                type="button"
                onClick={() => handleSandboxStatus('confirming')}
                disabled={isConfirmingSandbox}
                className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-[11px] font-semibold text-slate-200 hover:text-white transition disabled:opacity-50 cursor-pointer"
              >
                Simulate Confirming
              </button>
              <button
                type="button"
                onClick={() => handleSandboxStatus('partially_paid')}
                disabled={isConfirmingSandbox}
                className="rounded-xl border border-amber-500/40 bg-amber-950/40 px-3 py-2 text-[11px] font-semibold text-amber-300 hover:bg-amber-900/50 transition disabled:opacity-50 cursor-pointer"
              >
                Simulate Partial
              </button>
              <button
                type="button"
                onClick={() => handleSandboxStatus('finished')}
                disabled={isConfirmingSandbox}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 shadow hover:from-emerald-400 hover:to-cyan-400 transition disabled:opacity-50 cursor-pointer"
              >
                {isConfirmingSandbox ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5" />
                )}
                <span>Simulate NOWPayments Confirmation (Sandbox)</span>
              </button>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="pb-12">
      {orderId && (
        <div className="mx-auto max-w-5xl px-4 pt-6 sm:px-6">
          {renderOrderStatusBanner()}
        </div>
      )}
      {showBannerDispute && orderId && orderStatus?.product_id && (
        <ReportProductModal
          productId={orderStatus.product_id}
          productTitle={orderStatus.product_title || 'Digital Asset'}
          orderId={orderId}
          orderAccessToken={accessToken || undefined}
          onSubmitted={checkOrderStatus}
          onClose={() => setShowBannerDispute(false)}
        />
      )}

      {/* Library Auth Gate */}
      {isAuthLoading ? (
        <div className="mx-auto max-w-5xl px-4 py-16 text-center">
          <Loader2 className="h-7 w-7 animate-spin text-cyan-400 mx-auto mb-2" />
          <p className="text-xs text-slate-400">Loading your library session...</p>
        </div>
      ) : user ? (
        <div>
          <div className="mx-auto max-w-5xl px-4 pt-6 sm:px-6">
            <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setActiveSection('library')}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  activeSection === 'library'
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                My Library
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('security')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  activeSection === 'security'
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Account &amp; Security</span>
              </button>
            </div>
          </div>

          {activeSection === 'library' ? (
            <PurchasesVault
              orders={orders}
              userEmail={user.email || user.walletAddress || user.displayName || 'Account'}
              emailLinked={ordersEmailLinked}
              ordersHint={ordersHint}
              onGoToSecurity={() => setActiveSection('security')}
              onBrowseMarketplace={() => navigate('/')}
              onRefreshOrders={fetchOrders}
            />
          ) : (
            <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
              <SecuritySettingsPanel />
            </div>
          )}
        </div>
      ) : (
        <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
          <div className="mb-6 text-center">
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight sm:text-3xl">
              My Digital Library
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              Sign in with your account, trusted provider, or Web3 wallet to access purchases and regenerate signed download links.
            </p>
          </div>
          <AuthCard
            title="Sign In to My Library"
            description="Sign in with your password or choose a trusted provider (Google, GitHub, Discord, Telegram, or Web3 Wallet) to unlock your downloads and license keys."
            redirectPath="/purchases"
          />
        </div>
      )}
    </div>
  );
};

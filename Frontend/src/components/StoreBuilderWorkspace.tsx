import React, { useState } from 'react';
import { Store, Sparkles, Wand2, ExternalLink, Settings2, Eye, X, Loader2 } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import type { Product } from '../types/marketplace';
import { API_BASE } from '../utils/apiBase';
import { MARKETPLACE_DOMAIN } from '../utils/storefrontLogic';

interface StoreBuilderWorkspaceProps {
  vendorProducts: Product[];
}

export const StoreBuilderWorkspace: React.FC<StoreBuilderWorkspaceProps> = ({
  vendorProducts,
}) => {
  const { vendorStore, authToken, setIsCreateStoreOpen, showToast } = useMarketplace();
  const [previewLoading, setPreviewLoading] = useState(false);
  const [draftPreviewUrl, setDraftPreviewUrl] = useState<string | null>(null);

  const builderHref = vendorStore
    ? `/builder/?slug=${encodeURIComponent(vendorStore.slug)}&autostart=1`
    : '';

  const handleOpenDraftPreview = async () => {
    if (!authToken) return;
    setPreviewLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/vendor/store/draft-preview`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (!res.ok || !data.previewUrl) {
        showToast(data.error || 'Could not generate draft preview link');
        return;
      }
      setDraftPreviewUrl(`${API_BASE}${data.previewUrl}`);
    } catch {
      showToast('Network error preparing draft preview');
    } finally {
      setPreviewLoading(false);
    }
  };

  if (!vendorStore) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center space-y-4 shadow-sm dark:border-slate-800 dark:bg-[#111827]">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-50 border border-cyan-200 text-cyan-600 dark:bg-cyan-500/10 dark:border-cyan-500/30 dark:text-cyan-400">
          <Store className="h-7 w-7" />
        </div>
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          Launch Your Store Engine 2.0 Storefront
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto leading-relaxed">
          Reserve your custom handle (<code className="font-mono">/@yourstore</code>), standalone subdomain (
          <code className="font-mono">yourstore.{MARKETPLACE_DOMAIN}</code>), pick a digital template or start from scratch, and customize everything in the visual builder.
        </p>
        <button
          type="button"
          onClick={() => setIsCreateStoreOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0EA5E9] px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#0284C7] transition cursor-pointer"
        >
          <Sparkles className="h-4 w-4" />
          <span>Launch 3-Step Store Wizard</span>
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-8 sm:p-10 text-center space-y-5 shadow-sm dark:border-slate-800 dark:bg-[#111827]">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-50 border border-cyan-200 text-cyan-600 dark:bg-cyan-500/10 dark:border-cyan-500/30 dark:text-cyan-400">
        <Wand2 className="h-7 w-7" />
      </div>
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-600 dark:text-cyan-400">
          <span>Store Engine 2.0 Visual Builder Ready</span>
        </div>
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          {vendorStore.name} (@{vendorStore.slug})
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          Synced with {vendorProducts.length} digital catalog items. Open the full-screen Store Engine 2.0 workspace, inspect your live storefront, or preview unpublished draft changes.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <a
          href={builderHref}
          data-testid="open-store-engine-btn"
          className="inline-flex items-center gap-2 rounded-xl bg-[#0EA5E9] px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#0284C7] transition"
        >
          <Wand2 className="h-4 w-4" />
          <span>Open Store Engine 2.0</span>
        </a>
        <button
          type="button"
          disabled={previewLoading}
          onClick={handleOpenDraftPreview}
          className="inline-flex items-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-50 px-4 py-2.5 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 dark:bg-cyan-500/15 dark:text-cyan-300 dark:hover:bg-cyan-500/25 transition disabled:opacity-50 cursor-pointer"
        >
          {previewLoading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Eye className="h-3.5 w-3.5" />
          )}
          <span>Preview Draft</span>
        </button>
        <a
          href={`/s/${encodeURIComponent(vendorStore.slug)}`}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          <span>View Published Storefront</span>
        </a>
        <button
          type="button"
          onClick={() => setIsCreateStoreOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition cursor-pointer"
        >
          <Settings2 className="h-3.5 w-3.5" />
          <span>Reconfigure Store</span>
        </button>
      </div>

      {draftPreviewUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Storefront draft preview"
          className="fixed inset-0 z-[75] flex flex-col bg-slate-950/85 backdrop-blur-md p-4"
        >
          <div className="mx-auto flex w-full max-w-6xl items-center justify-between rounded-t-2xl border border-slate-800 bg-slate-900 px-4 py-3 text-xs text-white">
            <div className="flex items-center gap-2 font-semibold">
              <Eye className="h-4 w-4 text-cyan-400" />
              <span>Draft Storefront Preview (@{vendorStore.slug}) — valid 15m</span>
            </div>
            <div className="flex items-center gap-2">
              <a
                href={draftPreviewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-1.5 font-semibold text-slate-200 hover:bg-slate-800"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Open in New Tab</span>
              </a>
              <button
                type="button"
                onClick={() => setDraftPreviewUrl(null)}
                aria-label="Close draft preview"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="mx-auto w-full max-w-6xl flex-1 overflow-hidden rounded-b-2xl border-x border-b border-slate-800 bg-slate-950">
            <iframe
              title={`Draft preview for ${vendorStore.slug}`}
              src={draftPreviewUrl}
              className="h-full w-full border-0"
            />
          </div>
        </div>
      )}
    </div>
  );
};

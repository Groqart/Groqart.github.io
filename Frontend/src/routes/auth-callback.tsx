import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';

function sanitizeRedirect(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '/purchases';
  return raw;
}

export default function AuthCallbackRoute() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { completeSessionWithToken } = useMarketplace();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState('');

  const tokenFromQuery = searchParams.get('token') || '';
  const redirectTarget = sanitizeRedirect(searchParams.get('redirect'));

  useEffect(() => {
    let cancelled = false;
    const hashParams =
      typeof window !== 'undefined' && window.location.hash
        ? new URLSearchParams(window.location.hash.replace(/^#/, ''))
        : null;
    const token = tokenFromQuery || hashParams?.get('token') || '';

    if (!token) {
      setStatus('error');
      setErrorMsg('Missing authentication token in OAuth callback.');
      return;
    }

    completeSessionWithToken(token).then((res) => {
      if (cancelled) return;
      if (res.ok) {
        setStatus('success');
        setTimeout(() => {
          if (!cancelled) navigate(redirectTarget, { replace: true });
        }, 350);
      } else {
        setStatus('error');
        setErrorMsg(res.error || 'Could not verify OAuth session token.');
      }
    });

    return () => {
      cancelled = true;
    };
  }, [tokenFromQuery, redirectTarget, navigate, completeSessionWithToken]);

  return (
    <div className="mx-auto max-w-md px-4 py-20">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xl dark:border-slate-800 dark:bg-[#111827]">
        {status === 'loading' && (
          <div className="space-y-3">
            <Loader2 className="h-10 w-10 text-cyan-500 animate-spin mx-auto" />
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">
              Completing Sign-In...
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Syncing your verified session and digital library.
            </p>
          </div>
        )}

        {status === 'success' && (
          <div className="space-y-3">
            <CheckCircle2 className="h-10 w-10 text-emerald-500 mx-auto" />
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">
              Signed In Successfully
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Redirecting you to {redirectTarget}...
            </p>
          </div>
        )}

        {status === 'error' && (
          <div className="space-y-4">
            <AlertCircle className="h-10 w-10 text-rose-500 mx-auto" />
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">
              Authentication Failed
            </h1>
            <p className="text-xs text-rose-600 dark:text-rose-300">{errorMsg}</p>
            <div className="flex items-center justify-center gap-3 pt-2">
              <Link
                to="/purchases"
                className="rounded-xl bg-[#0EA5E9] px-4 py-2 text-xs font-bold text-white hover:bg-[#0284C7] transition"
              >
                Back to Sign In
              </Link>
              <Link
                to="/"
                className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 transition"
              >
                Marketplace
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

import React, { useState, useEffect } from 'react';
import { Link } from 'react-router';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  Wallet,
  ShieldCheck,
  Sparkles,
  KeyRound,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Send,
} from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';

interface AuthCardProps {
  title: string;
  subtitle?: string;
  description: string;
  redirectPath: string;
  embedded?: boolean;
  icon?: 'sparkles' | 'shield';
  topRightAction?: React.ReactNode;
  titleId?: string;
}

const GoogleIcon = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
    />
  </svg>
);

const GitHubIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4 shrink-0" aria-hidden="true">
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z"
    />
  </svg>
);

const DiscordIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4 shrink-0 text-[#5865F2]" aria-hidden="true">
    <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028ZM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418Zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418Z" />
  </svg>
);

export const AuthCard: React.FC<AuthCardProps> = ({
  title,
  subtitle = 'Password, OAuth, Telegram & Web3 Wallet',
  description,
  redirectPath,
  embedded = false,
  icon = 'sparkles',
  topRightAction,
  titleId,
}) => {
  const {
    loginWithPassword,
    verify2faLogin,
    loginWithOAuth,
    loginWithTelegram,
    loginWithWallet,
    requestMagicLink,
  } = useMarketplace();

  // Returning user: Identifier + Password + optional 2FA step
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [temp2faToken, setTemp2faToken] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState('');

  // Fallback magic link drawer
  const [showMagicFallback, setShowMagicFallback] = useState(false);
  const [magicEmail, setMagicEmail] = useState('');
  const [magicSentTo, setMagicSentTo] = useState<string | null>(null);
  const [devVerifyUrl, setDevVerifyUrl] = useState<string | null>(null);

  // Busy & Error states
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hasBrowserWallet, setHasBrowserWallet] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const eth = (window as unknown as { ethereum?: unknown }).ethereum;
      setHasBrowserWallet(Boolean(eth));
    }
  }, []);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusyAction('password');
    const res = await loginWithPassword(identifier, password);
    setBusyAction(null);

    if (!res.ok) {
      setErrorMsg(res.error || 'Invalid email, wallet address, or password');
      return;
    }
    if (res.requires2fa && res.tempToken) {
      setTemp2faToken(res.tempToken);
      setTotpCode('');
    }
  };

  const handle2faSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!temp2faToken) return;
    setErrorMsg(null);
    setBusyAction('2fa');
    const res = await verify2faLogin(temp2faToken, totpCode);
    setBusyAction(null);

    if (!res.ok) {
      setErrorMsg(res.error || 'Invalid 2FA verification code');
    }
  };

  const handleOAuthClick = async (provider: 'google' | 'github' | 'discord') => {
    setErrorMsg(null);
    setBusyAction(`oauth:${provider}`);
    const res = await loginWithOAuth(provider, redirectPath);
    setBusyAction(null);
    if (!res.ok) {
      setErrorMsg(res.error || `Failed to sign in with ${provider}`);
    }
  };

  const handleTelegramClick = async () => {
    setErrorMsg(null);
    setBusyAction('telegram');
    const botUsername = import.meta.env.VITE_TELEGRAM_BOT_USERNAME;
    if (botUsername && typeof window !== 'undefined') {
      const tg = (
        window as unknown as {
          Telegram?: {
            Login?: {
              auth: (
                opts: { bot_id: string; request_access?: boolean },
                cb: (data: Record<string, unknown> | false) => void
              ) => void;
            };
          };
        }
      ).Telegram;
      if (tg?.Login?.auth) {
        tg.Login.auth({ bot_id: botUsername, request_access: true }, async (user) => {
          if (!user) {
            setBusyAction(null);
            setErrorMsg('Telegram authorization was canceled');
            return;
          }
          const res = await loginWithTelegram(user);
          setBusyAction(null);
          if (!res.ok) setErrorMsg(res.error || 'Telegram verification failed');
        });
        return;
      }
    }

    const res = await loginWithTelegram({
      id: '990011223',
      first_name: 'Telegram',
      username: 'zenxus_creator',
      auth_date: Math.floor(Date.now() / 1000),
      sandbox_demo: true,
    });
    setBusyAction(null);
    if (!res.ok) {
      setErrorMsg(res.error || 'Telegram sign-in failed');
    }
  };

  const handleWalletClick = async (useSandboxWallet = false) => {
    setErrorMsg(null);
    setBusyAction('wallet');
    const res = await loginWithWallet({ useSandboxWallet });
    setBusyAction(null);
    if (!res.ok) {
      setErrorMsg(res.error || 'Wallet sign-in failed');
    }
  };

  const handleMagicSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusyAction('magic');
    const res = await requestMagicLink(magicEmail, redirectPath);
    setBusyAction(null);
    if (!res.ok) {
      setErrorMsg(res.error || 'Could not send magic link');
      return;
    }
    setMagicSentTo(magicEmail.trim().toLowerCase());
    setDevVerifyUrl(res.devVerifyUrl || null);
  };

  const HeaderIcon = icon === 'shield' ? ShieldCheck : Sparkles;

  return (
    <div
      className={
        embedded
          ? 'w-full'
          : 'mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 shadow-sm dark:border-slate-800 dark:bg-[#0D1322]'
      }
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 mb-3.5">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-cyan-50 border border-cyan-200 text-cyan-600 dark:bg-cyan-500/10 dark:border-cyan-500/35 dark:text-cyan-400">
            <HeaderIcon className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2
              id={titleId}
              className="text-lg font-bold text-slate-900 dark:text-white leading-snug break-words [text-wrap:balance]"
            >
              {title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
              {subtitle}
            </p>
          </div>
        </div>
        {topRightAction && <div className="shrink-0">{topRightAction}</div>}
      </div>

      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mb-5">
        {description}
      </p>

      {errorMsg && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* TOP SECTION: Returning Users (Password or 2FA Step) */}
      {temp2faToken ? (
        <form onSubmit={handle2faSubmit} className="space-y-4 text-xs">
          <div className="rounded-xl border border-cyan-200 bg-cyan-50/70 p-3.5 text-cyan-900 dark:border-cyan-500/30 dark:bg-cyan-950/30 dark:text-cyan-200">
            <div className="flex items-center gap-2 font-bold mb-1">
              <KeyRound className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
              <span>Two-Factor Authentication Required</span>
            </div>
            <p className="text-[11px] opacity-90">
              Enter the 6-digit verification code from your authenticator app (Google Authenticator, 1Password, or Authy).
            </p>
          </div>

          <div>
            <label
              htmlFor="auth-2fa-code"
              className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              6-Digit Authenticator Code
            </label>
            <input
              id="auth-2fa-code"
              type="text"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              autoFocus
              value={totpCode}
              onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-center font-mono text-lg tracking-[0.4em] text-slate-900 placeholder-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setTemp2faToken(null);
                setTotpCode('');
                setErrorMsg(null);
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back</span>
            </button>
            <button
              type="submit"
              disabled={busyAction !== null || totpCode.length !== 6}
              className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-[#0EA5E9] py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#0284C7] transition disabled:opacity-50 cursor-pointer"
            >
              {busyAction === '2fa' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ShieldCheck className="h-4 w-4" />
              )}
              <span>Verify &amp; Sign In</span>
            </button>
          </div>
        </form>
      ) : (
        <>
          <form onSubmit={handlePasswordSubmit} className="space-y-3.5 text-xs">
            <div>
              <label
                htmlFor="auth-identifier"
                className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                <Mail className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
                <span>Email or Wallet Address (0x...)</span>
              </label>
              <input
                id="auth-identifier"
                type="text"
                required
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="you@example.com or 0x..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-800/90 dark:bg-[#070B14] dark:text-white dark:placeholder-slate-500"
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                <Lock className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
                <span>Password</span>
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-3.5 pr-10 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-800/90 dark:bg-[#070B14] dark:text-white dark:placeholder-slate-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={busyAction !== null}
              className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-[#0EA5E9] py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#0284C7] transition disabled:opacity-50 cursor-pointer"
            >
              {busyAction === 'password' ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Signing In...</span>
                </>
              ) : (
                <>
                  <span>Sign In</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          {/* DIVIDER */}
          <div className="relative my-5">
            <div className="absolute inset-0 flex items-center" aria-hidden="true">
              <div className="w-full border-t border-slate-200 dark:border-slate-800" />
            </div>
            <div className="relative flex justify-center">
              <span className="bg-white px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:bg-[#0D1322] dark:text-slate-500 text-center">
                First-time sign up or quick sign in
              </span>
            </div>
          </div>

          {/* BOTTOM SECTION: One-Click OAuth, Telegram & Web3 Wallet */}
          <div className="space-y-2.5 text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => handleOAuthClick('google')}
                className="min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-800/90 dark:bg-[#070B14] dark:text-slate-100 dark:hover:bg-slate-900 transition disabled:opacity-50 cursor-pointer"
              >
                {busyAction === 'oauth:google' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <GoogleIcon />
                )}
                <span>Google</span>
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => handleOAuthClick('github')}
                className="min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-800/90 dark:bg-[#070B14] dark:text-slate-100 dark:hover:bg-slate-900 transition disabled:opacity-50 cursor-pointer"
              >
                {busyAction === 'oauth:github' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <GitHubIcon />
                )}
                <span>GitHub</span>
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => handleOAuthClick('discord')}
                className="min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-800/90 dark:bg-[#070B14] dark:text-slate-100 dark:hover:bg-slate-900 transition disabled:opacity-50 cursor-pointer"
              >
                {busyAction === 'oauth:discord' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <DiscordIcon />
                )}
                <span>Discord</span>
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleTelegramClick}
                className="min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-800/90 dark:bg-[#070B14] dark:text-slate-100 dark:hover:bg-slate-900 transition disabled:opacity-50 cursor-pointer"
              >
                {busyAction === 'telegram' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4 text-[#26A5E4]" />
                )}
                <span>Telegram</span>
              </button>
            </div>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => handleWalletClick(!hasBrowserWallet)}
              className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-50/70 px-4 py-2.5 font-bold text-cyan-800 hover:bg-cyan-100 dark:border-cyan-500/35 dark:bg-cyan-500/10 dark:text-cyan-300 dark:hover:bg-cyan-500/20 transition disabled:opacity-50 cursor-pointer"
            >
              {busyAction === 'wallet' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Wallet className="h-4 w-4" />
              )}
              <span>Connect Wallet (MetaMask / Rabby)</span>
            </button>
          </div>

          {/* Discreet Magic Link Fallback */}
          <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800/80 text-center">
            {!showMagicFallback ? (
              <button
                type="button"
                onClick={() => {
                  setShowMagicFallback(true);
                  setErrorMsg(null);
                }}
                className="text-xs font-medium text-slate-500 hover:text-cyan-600 dark:text-slate-400 dark:hover:text-cyan-400 hover:underline cursor-pointer"
              >
                Sign in with a one-time email magic link
              </button>
            ) : magicSentTo ? (
              <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-left space-y-2.5 text-xs dark:border-emerald-500/40 dark:bg-emerald-950/30">
                <div className="flex items-center gap-2 font-bold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>Magic link sent to {magicSentTo}</span>
                </div>
                {devVerifyUrl && (
                  <div className="rounded-lg border border-cyan-200 bg-white p-2.5 space-y-2 dark:border-cyan-500/30 dark:bg-slate-950/80">
                    <span className="text-[11px] font-semibold text-cyan-700 dark:text-cyan-300 block">
                      Local Sandbox Mode (Resend API key not set):
                    </span>
                    <Link
                      to={devVerifyUrl}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#0EA5E9] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#0284C7] transition"
                    >
                      <span>Open Magic Sign-In Link</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMagicSentTo(null);
                    setDevVerifyUrl(null);
                  }}
                  className="text-[11px] text-cyan-700 dark:text-cyan-400 hover:underline cursor-pointer"
                >
                  Use a different email
                </button>
              </div>
            ) : (
              <form onSubmit={handleMagicSubmit} className="space-y-2.5 text-left text-xs">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="magic-fallback-email"
                    className="font-semibold text-slate-700 dark:text-slate-300"
                  >
                    One-time email link (or &quot;admin&quot;)
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowMagicFallback(false)}
                    className="text-[11px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    Hide
                  </button>
                </div>
                <div className="flex gap-2">
                  <input
                    id="magic-fallback-email"
                    type="text"
                    required
                    value={magicEmail}
                    onChange={(e) => setMagicEmail(e.target.value)}
                    placeholder="you@example.com or admin"
                    className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={busyAction !== null}
                    className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    {busyAction === 'magic' ? 'Sending...' : 'Send Link'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </>
      )}
    </div>
  );
};

import React, { useState } from 'react';
import QRCode from 'qrcode';
import {
  ShieldCheck,
  Lock,
  KeyRound,
  Copy,
  Check,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Mail,
  Wallet,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';

export const SecuritySettingsPanel: React.FC = () => {
  const {
    user,
    setAccountPassword,
    linkAccountEmail,
    setupTwoFactor,
    confirmTwoFactor,
    disableTwoFactor,
    showToast,
  } = useMarketplace();

  // Standalone Email linking form state
  const [emailInput, setEmailInput] = useState(user?.email || '');
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailSavedMsg, setEmailSavedMsg] = useState<string | null>(null);

  // Password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // 2FA setup state
  const [totpSecret, setTotpSecret] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [disableCode, setDisableCode] = useState('');
  const [showDisableForm, setShowDisableForm] = useState(false);
  const [twoFaBusy, setTwoFaBusy] = useState(false);
  const [twoFaError, setTwoFaError] = useState<string | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);

  if (!user) return null;

  const loginIdentifiers = [user.email, user.walletAddress].filter(Boolean) as string[];

  const handleLinkEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailError(null);
    setEmailSavedMsg(null);
    const cleaned = emailInput.trim().toLowerCase();
    if (!cleaned || !cleaned.includes('@')) {
      setEmailError('Enter a valid email address.');
      return;
    }
    setEmailBusy(true);
    const res = await linkAccountEmail(cleaned);
    setEmailBusy(false);
    if (!res.ok) {
      setEmailError(res.error || 'Could not link email address');
      return;
    }
    setEmailSavedMsg(`Linked ${cleaned} to your account.`);
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    if (newPassword.length < 8) {
      setPasswordError('Password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }

    setPasswordBusy(true);
    const res = await setAccountPassword({
      currentPassword: user.hasPassword ? currentPassword : undefined,
      newPassword,
    });
    setPasswordBusy(false);

    if (!res.ok) {
      setPasswordError(res.error || 'Could not update password');
      return;
    }

    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
  };

  const handleInit2fa = async () => {
    setTwoFaError(null);
    setTwoFaBusy(true);
    const res = await setupTwoFactor();
    if (!res.ok || !res.secret || !res.otpauthUri) {
      setTwoFaBusy(false);
      setTwoFaError(res.error || 'Failed to initialize 2FA');
      return;
    }
    try {
      const dataUrl = await QRCode.toDataURL(res.otpauthUri, {
        width: 192,
        margin: 1,
        color: { dark: '#0B2242', light: '#FFFFFF' },
      });
      setQrDataUrl(dataUrl);
      setTotpSecret(res.secret);
      setTotpCode('');
    } catch {
      setTwoFaError('Failed to render QR code');
    } finally {
      setTwoFaBusy(false);
    }
  };

  const handleConfirm2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    setTwoFaError(null);
    setTwoFaBusy(true);
    const res = await confirmTwoFactor(totpCode);
    setTwoFaBusy(false);
    if (!res.ok) {
      setTwoFaError(res.error || 'Invalid 6-digit verification code');
      return;
    }
    setTotpSecret(null);
    setQrDataUrl(null);
    setTotpCode('');
  };

  const handleDisable2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    setTwoFaError(null);
    setTwoFaBusy(true);
    const res = await disableTwoFactor(disableCode);
    setTwoFaBusy(false);
    if (!res.ok) {
      setTwoFaError(res.error || 'Invalid 6-digit verification code');
      return;
    }
    setShowDisableForm(false);
    setDisableCode('');
  };

  const copySecret = () => {
    if (!totpSecret) return;
    navigator.clipboard.writeText(totpSecret);
    setCopiedSecret(true);
    showToast('2FA secret copied to clipboard');
    setTimeout(() => setCopiedSecret(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Connected Identity Overview */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#111827]">
        <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-3">
          <ShieldCheck className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
          <span>Account Identity &amp; Linked Providers</span>
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/70">
            <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 mb-1">
              <Mail className="h-3.5 w-3.5" />
              <span>Email Address</span>
            </div>
            <div className="font-mono font-semibold text-slate-900 dark:text-white truncate">
              {user.email || 'Not linked yet'}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/70">
            <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 mb-1">
              <Wallet className="h-3.5 w-3.5" />
              <span>Web3 Wallet</span>
            </div>
            <div className="font-mono font-semibold text-slate-900 dark:text-white truncate">
              {user.walletAddress || 'Not connected'}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/70">
            <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 mb-1">
              <Send className="h-3.5 w-3.5" />
              <span>Connected Methods</span>
            </div>
            <div className="font-semibold text-slate-900 dark:text-white capitalize truncate">
              {user.oauthProviders && user.oauthProviders.length > 0
                ? user.oauthProviders.join(', ')
                : user.telegramId
                ? `Telegram (${user.telegramId})`
                : 'Email'}
            </div>
          </div>
        </div>
      </div>

      {/* Standalone Email Linking Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex items-center justify-between gap-2 mb-2">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Mail className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
            <span>Link Email Address</span>
          </h3>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${
              user.email
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                : 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300'
            }`}
          >
            {user.email ? 'Linked' : 'Unlinked'}
          </span>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mb-4">
          {user.email
            ? 'Update or confirm your recovery email to sync guest checkout orders and magic link login without changing your password.'
            : 'Signed in with Telegram or Web3 Wallet? Link an email address below (no password required) to sync your purchases and enable email login.'}
        </p>
        {emailError && (
          <div className="mb-3 flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{emailError}</span>
          </div>
        )}
        {emailSavedMsg && (
          <div className="mb-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/30 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{emailSavedMsg}</span>
          </div>
        )}
        <form onSubmit={handleLinkEmail} className="flex flex-col sm:flex-row gap-2.5 text-xs">
          <input
            id="sec-bind-email"
            type="email"
            required
            aria-label="Account email address"
            value={emailInput}
            onChange={(e) => setEmailInput(e.target.value)}
            placeholder="you@example.com"
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
          />
          <button
            type="submit"
            disabled={emailBusy}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 font-bold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950 disabled:opacity-50 transition cursor-pointer"
          >
            {emailBusy && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{user.email ? 'Update Email' : 'Link Email'}</span>
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Password Sign-In Setup */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Lock className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
              <span>Password Sign-In</span>
            </h3>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                user.hasPassword
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                  : 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300'
              }`}
            >
              {user.hasPassword ? 'Configured' : 'Not Set'}
            </span>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mb-4">
            Set a password so you can sign in directly on future visits using{' '}
            {loginIdentifiers.length > 0 ? (
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-200">
                {loginIdentifiers.join(' or ')}
              </span>
            ) : (
              'an email address linked above'
            )}
            .
          </p>

          {passwordError && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{passwordError}</span>
            </div>
          )}

          <form onSubmit={handleSavePassword} className="space-y-3.5 text-xs">

            {user.hasPassword && (
              <div>
                <label
                  htmlFor="sec-current-pw"
                  className="block font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Current Password
                </label>
                <input
                  id="sec-current-pw"
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="sec-new-pw"
                className="block font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                {user.hasPassword ? 'New Password (min 8 characters)' : 'Create Password (min 8 characters)'}
              </label>
              <input
                id="sec-new-pw"
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="sec-confirm-pw"
                className="block font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Confirm Password
              </label>
              <input
                id="sec-confirm-pw"
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <button
              type="submit"
              disabled={passwordBusy}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0EA5E9] px-5 py-2.5 font-bold text-white hover:bg-[#0284C7] disabled:opacity-50 transition cursor-pointer"
            >
              {passwordBusy && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{user.hasPassword ? 'Update Password' : 'Set Password'}</span>
            </button>
          </form>
        </div>

        {/* Two-Factor Authentication (2FA) */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
              <span>Two-Factor Authentication (2FA)</span>
            </h3>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                user.totpEnabled
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                  : 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {user.totpEnabled ? '2FA Active' : 'Disabled'}
            </span>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mb-4">
            Protect password sign-ins and USDC vendor withdrawals with a 6-digit TOTP authenticator app.
          </p>

          {twoFaError && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{twoFaError}</span>
            </div>
          )}

          {user.totpEnabled ? (
            <div className="space-y-4 text-xs">
              <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/30 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">2FA is protecting your account</p>
                  <p className="text-[11px] opacity-90 mt-0.5">
                    Every password sign-in and Base USDC payout request requires a live 6-digit code.
                  </p>
                </div>
              </div>

              {!showDisableForm ? (
                <button
                  type="button"
                  onClick={() => {
                    setShowDisableForm(true);
                    setTwoFaError(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-300 transition cursor-pointer"
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  <span>Disable 2FA</span>
                </button>
              ) : (
                <form onSubmit={handleDisable2fa} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/70">
                  <label htmlFor="disable-2fa-code" className="block font-semibold text-slate-700 dark:text-slate-300">
                    Enter current 6-digit code to disable 2FA
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="disable-2fa-code"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={disableCode}
                      onChange={(e) => setDisableCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="000000"
                      className="w-36 rounded-xl border border-slate-200 bg-white px-3 py-2 text-center font-mono text-sm tracking-widest text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    <button
                      type="submit"
                      disabled={twoFaBusy || disableCode.length !== 6}
                      className="rounded-xl bg-rose-600 px-4 py-2 font-bold text-white hover:bg-rose-500 disabled:opacity-50 cursor-pointer"
                    >
                      {twoFaBusy ? 'Verifying...' : 'Confirm Disable'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowDisableForm(false)}
                      className="px-2 py-2 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : totpSecret && qrDataUrl ? (
            <div className="space-y-4 text-xs">
              <div className="flex flex-col sm:flex-row items-center gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/70">
                <img
                  src={qrDataUrl}
                  alt="2FA Authenticator QR Code"
                  className="h-36 w-36 rounded-lg border border-slate-200 bg-white p-1.5 shrink-0"
                />
                <div className="space-y-2 min-w-0 w-full">
                  <p className="font-semibold text-slate-900 dark:text-white">
                    1. Scan QR code with Google Authenticator or Authy
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Or enter this setup key manually:
                  </p>
                  <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-900">
                    <code className="font-mono text-[11px] text-cyan-700 dark:text-cyan-300 break-all flex-1">
                      {totpSecret}
                    </code>
                    <button
                      type="button"
                      onClick={copySecret}
                      aria-label="Copy 2FA secret"
                      className="text-slate-400 hover:text-cyan-600 dark:hover:text-cyan-400 cursor-pointer shrink-0"
                    >
                      {copiedSecret ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <form onSubmit={handleConfirm2fa} className="space-y-2.5">
                <label
                  htmlFor="confirm-2fa-code"
                  className="block font-semibold text-slate-700 dark:text-slate-300"
                >
                  2. Enter the 6-digit code from your app to activate 2FA
                </label>
                <div className="flex gap-2">
                  <input
                    id="confirm-2fa-code"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="w-40 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-center font-mono text-base tracking-[0.3em] text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={twoFaBusy || totpCode.length !== 6}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0EA5E9] px-4 py-2 font-bold text-white hover:bg-[#0284C7] disabled:opacity-50 cursor-pointer"
                  >
                    {twoFaBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>Activate 2FA</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTotpSecret(null);
                      setQrDataUrl(null);
                    }}
                    className="px-3 py-2 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <button
              type="button"
              disabled={twoFaBusy}
              onClick={handleInit2fa}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200 disabled:opacity-50 transition cursor-pointer"
            >
              {twoFaBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
              <span>Enable 2FA</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

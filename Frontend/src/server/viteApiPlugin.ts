import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import {
  checkStoreSlugInStore,
  confirm2faInStore,
  createMarketplaceStore,
  createPaymentInStore,
  createProductInStore,
  createReportInStore,
  createReviewInStore,
  createStoreInStore,
  createWalletNonceInStore,
  deleteProductInStore,
  disable2faInStore,
  findOrCreateOAuthUserInStore,
  findStoreByOwner,
  findTransaction,
  formatAuthUser,
  formatSellerProfile,
  formatStoreRecord,
  getAdminOverviewFromStore,
  getProductDetailFromStore,
  getPublishedProductsFromStore,
  getStoreBySlugOrHostInStore,
  getVendorProductsFromStore,
  getVendorStatsFromStore,
  loginWithPasswordInStore,
  loginWithTelegramInStore,
  moderateProductInStore,
  onboardSellerInStore,
  requestMagicLinkInStore,
  resolveReportInStore,
  retryWithdrawVerifyInStore,
  setPasswordInStore,
  setSellerTrustInStore,
  settleTransaction,
  setup2faInStore,
  signJwt,
  toClientOrder,
  updateProductInStore,
  updateVendorStoreInStore,
  verify2faLoginInStore,
  verifyJwt,
  verifyLicenseKeyInStore,
  verifyMagicTokenInStore,
  verifyVendorStoreDnsInStore,
  verifyWalletSignatureInStore,
  withdrawWith2faInStore,
} from './marketplaceStore';
import { MARKETPLACE_DOMAIN } from '../utils/storefrontLogic';

const store = createMarketplaceStore();
const DEV_JWT_SECRET = process.env.JWT_SECRET || 'nexusbyte-local-dev-jwt-secret-change-in-prod';

async function readRawBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const raw = (await readRawBody(req)).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw) as Record<string, unknown>;
}

function sendJson(res: ServerResponse, status: number, data: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(data));
}

function authenticateRequest(req: IncomingMessage) {
  const header = String(req.headers.authorization || '');
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  if (!token) return null;
  const payload = verifyJwt(token, DEV_JWT_SECRET);
  if (!payload || typeof payload.sub !== 'string' || payload.purpose === '2fa_pending') return null;
  const user = store.users.get(payload.sub);
  if (!user) return null;
  const seller = store.sellers.get(user.id) || null;
  return { user, seller };
}

function getAppBaseUrl(req: IncomingMessage): string {
  const envUrl = (process.env.APP_URL || process.env.ALLOWED_ORIGIN || '').trim().replace(/\/+$/, '');
  if (envUrl) return envUrl;
  const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000')
    .split(',')[0]
    .trim();
  return `${proto}://${host}`;
}

function sanitizeRedirectPath(raw: string | null | undefined): string {
  if (typeof raw !== 'string') return '/purchases';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/purchases';
  return trimmed;
}

function sendHtml(res: ServerResponse, status: number, html: string): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.end(html);
}

function renderOAuthPopupCallbackHtml(payload: {
  ok: boolean;
  token?: string;
  redirectPath?: string;
  error?: string;
}): string {
  const jsonPayload = JSON.stringify(
    payload.ok
      ? {
          type: 'OAUTH_AUTH_SUCCESS',
          token: payload.token,
          redirectPath: payload.redirectPath || '/purchases',
        }
      : {
          type: 'OAUTH_AUTH_ERROR',
          error: payload.error || 'OAuth authentication failed',
        }
  );
  const fallbackHref = payload.ok
    ? `/auth/callback?token=${encodeURIComponent(payload.token || '')}&redirect=${encodeURIComponent(payload.redirectPath || '/purchases')}`
    : `/purchases`;

  return `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8" /><title>ZenxusBay Sign In</title></head>
  <body style="font-family:system-ui,sans-serif;background:#090D16;color:#e2e8f0;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;">
    <div style="text-align:center;padding:24px;">
      <p style="font-size:14px;">${payload.ok ? 'Authentication successful. Returning to ZenxusBay...' : 'Authentication could not be completed.'}</p>
      <script>
        (function(){
          var data = ${jsonPayload};
          if (window.opener) {
            try { window.opener.postMessage(data, '*'); } catch (e) {}
            window.close();
          } else {
            window.location.replace(${JSON.stringify(fallbackHref)});
          }
        })();
      </script>
    </div>
  </body>
</html>`;
}

export async function handleApiRequest(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  const rawUrl = req.url || '/';
  const parsedUrl = new URL(rawUrl, 'http://localhost');
  const pathname = parsedUrl.pathname;
  const method = (req.method || 'GET').toUpperCase();

  if (!pathname.startsWith('/api/') && pathname !== '/sitemap.xml') {
    return false;
  }

  try {
    // 0. Dynamic Sitemap
    if ((pathname === '/api/sitemap.xml' || pathname === '/sitemap.xml') && method === 'GET') {
      const origin = `http://${req.headers.host || 'localhost:3000'}`;
      const published = getPublishedProductsFromStore(store);
      const urls = [
        `<url><loc>${origin}/</loc><changefreq>daily</changefreq></url>`,
        `<url><loc>${origin}/purchases</loc><changefreq>daily</changefreq></url>`,
        `<url><loc>${origin}/vendor</loc><changefreq>daily</changefreq></url>`,
        `<url><loc>${origin}/privacy-policy</loc><changefreq>monthly</changefreq></url>`,
        `<url><loc>${origin}/terms-of-service</loc><changefreq>monthly</changefreq></url>`,
        ...published.map(
          (p) => `<url><loc>${origin}/product/${encodeURIComponent(p.id)}</loc><changefreq>weekly</changefreq></url>`
        ),
      ];
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.end(
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`
      );
      return true;
    }

    // 1. Magic Link Request
    if (pathname === '/api/auth/request-link' && method === 'POST') {
      const body = await readJsonBody(req);
      const result = requestMagicLinkInStore(
        store,
        String(body.email || ''),
        typeof body.redirectPath === 'string' ? body.redirectPath : undefined
      );
      if (result.status === 200 && result.rawToken) {
        const devVerifyUrl = `/auth/verify?token=${encodeURIComponent(result.rawToken)}&redirect=${encodeURIComponent(result.redirectPath || '/purchases')}`;
        console.log(`[NexusByte Dev Magic Link] ${body.email} -> ${devVerifyUrl}`);
        sendJson(res, 200, { ...result.body, devVerifyUrl });
        return true;
      }
      sendJson(res, result.status, result.body);
      return true;
    }

    // 2. Magic Link Verify
    if (pathname === '/api/auth/verify' && method === 'POST') {
      const body = await readJsonBody(req);
      const result = verifyMagicTokenInStore(store, String(body.token || ''), DEV_JWT_SECRET);
      sendJson(res, result.status, result.body);
      return true;
    }

    // 3. Auth Me
    if (pathname === '/api/auth/me' && method === 'GET') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      const ownedStore = findStoreByOwner(store, auth.user.id);
      sendJson(res, 200, {
        user: formatAuthUser(auth.user),
        seller: auth.seller ? formatSellerProfile(auth.seller) : null,
        store: ownedStore ? formatStoreRecord(ownedStore) : null,
      });
      return true;
    }

    // 3a. OAuth (Google, GitHub, Discord), Telegram, Web3 Wallet, Password & TOTP 2FA
    if (pathname.startsWith('/api/auth/oauth/') && pathname.endsWith('/start') && method === 'GET') {
      const provider = pathname.slice('/api/auth/oauth/'.length, -'/start'.length).toLowerCase();
      if (provider !== 'google' && provider !== 'github' && provider !== 'discord') {
        sendJson(res, 400, { error: 'Unsupported OAuth provider' });
        return true;
      }
      const redirectPath = sanitizeRedirectPath(parsedUrl.searchParams.get('redirect'));
      const wantsJson = parsedUrl.searchParams.get('format') === 'json';
      const baseUrl = getAppBaseUrl(req);
      const callbackUri = `${baseUrl}/api/auth/oauth/${provider}/callback`;

      const clientId =
        provider === 'google'
          ? process.env.GOOGLE_CLIENT_ID
          : provider === 'github'
          ? process.env.GITHUB_CLIENT_ID
          : process.env.DISCORD_CLIENT_ID;

      const state = signJwt({ provider, redirectPath, sandbox: !clientId }, DEV_JWT_SECRET, 600);

      if (!clientId) {
        const sandboxPath = `/api/auth/oauth/${provider}/callback?code=${encodeURIComponent(`sandbox_${provider}`)}&state=${encodeURIComponent(state)}`;
        if (wantsJson) {
          sendJson(res, 200, { mode: 'sandbox', sandboxCallbackUrl: `${sandboxPath}&format=json` });
          return true;
        }
        res.statusCode = 302;
        res.setHeader('Location', sandboxPath);
        res.end();
        return true;
      }

      let authUrl = '';
      if (provider === 'google') {
        const params = new URLSearchParams({
          client_id: clientId,
          redirect_uri: callbackUri,
          response_type: 'code',
          scope: 'openid email profile',
          state,
          prompt: 'select_account',
        });
        authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
      } else if (provider === 'github') {
        const params = new URLSearchParams({
          client_id: clientId,
          redirect_uri: callbackUri,
          scope: 'read:user user:email',
          state,
        });
        authUrl = `https://github.com/login/oauth/authorize?${params.toString()}`;
      } else {
        const params = new URLSearchParams({
          client_id: clientId,
          redirect_uri: callbackUri,
          response_type: 'code',
          scope: 'identify email',
          state,
        });
        authUrl = `https://discord.com/api/oauth2/authorize?${params.toString()}`;
      }

      if (wantsJson) {
        sendJson(res, 200, { mode: 'oauth', url: authUrl });
        return true;
      }
      res.statusCode = 302;
      res.setHeader('Location', authUrl);
      res.end();
      return true;
    }

    if (
      pathname.startsWith('/api/auth/oauth/') &&
      (pathname.endsWith('/callback') || pathname.endsWith('/callback/')) &&
      method === 'GET'
    ) {
      const cleanPath = pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
      const provider = cleanPath.slice('/api/auth/oauth/'.length, -'/callback'.length).toLowerCase();
      if (provider !== 'google' && provider !== 'github' && provider !== 'discord') {
        sendJson(res, 400, { error: 'Unsupported OAuth provider' });
        return true;
      }
      const wantsJson = parsedUrl.searchParams.get('format') === 'json';
      const code = parsedUrl.searchParams.get('code') || '';
      const stateRaw = parsedUrl.searchParams.get('state') || '';
      const statePayload = verifyJwt(stateRaw, DEV_JWT_SECRET);

      if (!statePayload || statePayload.provider !== provider) {
        if (wantsJson) {
          sendJson(res, 400, { error: 'Invalid or expired OAuth state' });
          return true;
        }
        sendHtml(res, 400, renderOAuthPopupCallbackHtml({ ok: false, error: 'Invalid or expired OAuth state' }));
        return true;
      }

      const redirectPath = sanitizeRedirectPath(
        typeof statePayload.redirectPath === 'string' ? statePayload.redirectPath : '/purchases'
      );

      let email = '';
      let displayName = '';

      if (statePayload.sandbox === true && code.startsWith('sandbox_')) {
        email = `${provider}.creator@zenxusbay.dev`;
        displayName = `${provider[0].toUpperCase()}${provider.slice(1)} Creator`;
      } else {
        const baseUrl = getAppBaseUrl(req);
        const callbackUri = `${baseUrl}/api/auth/oauth/${provider}/callback`;
        try {
          if (provider === 'google') {
            const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
              method: 'POST',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body: new URLSearchParams({
                code,
                client_id: process.env.GOOGLE_CLIENT_ID || '',
                client_secret: process.env.GOOGLE_CLIENT_SECRET || '',
                redirect_uri: callbackUri,
                grant_type: 'authorization_code',
              }),
            });
            const tokenData = (await tokenRes.json()) as { access_token?: string };
            if (!tokenData.access_token) throw new Error('Google token exchange failed');
            const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
              headers: { Authorization: `Bearer ${tokenData.access_token}` },
            });
            const profile = (await userRes.json()) as { email?: string; email_verified?: boolean; name?: string };
            if (!profile.email || profile.email_verified === false) {
              throw new Error('Verified Google email required');
            }
            email = profile.email;
            displayName = profile.name || '';
          } else if (provider === 'github') {
            const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
              method: 'POST',
              headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
              body: JSON.stringify({
                client_id: process.env.GITHUB_CLIENT_ID || '',
                client_secret: process.env.GITHUB_CLIENT_SECRET || '',
                code,
                redirect_uri: callbackUri,
              }),
            });
            const tokenData = (await tokenRes.json()) as { access_token?: string };
            if (!tokenData.access_token) throw new Error('GitHub token exchange failed');
            const [userRes, emailsRes] = await Promise.all([
              fetch('https://api.github.com/user', {
                headers: {
                  Authorization: `Bearer ${tokenData.access_token}`,
                  'User-Agent': 'ZenxusBay-Auth',
                },
              }),
              fetch('https://api.github.com/user/emails', {
                headers: {
                  Authorization: `Bearer ${tokenData.access_token}`,
                  'User-Agent': 'ZenxusBay-Auth',
                },
              }),
            ]);
            const profile = (await userRes.json()) as { name?: string; login?: string; email?: string };
            const emails = (await emailsRes.json()) as Array<{ email: string; primary?: boolean; verified?: boolean }>;
            const primaryVerified =
              (Array.isArray(emails) &&
                (emails.find((e) => e.primary && e.verified) || emails.find((e) => e.verified))) ||
              null;
            email = primaryVerified?.email || profile.email || '';
            displayName = profile.name || profile.login || '';
          } else {
            const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
              method: 'POST',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body: new URLSearchParams({
                client_id: process.env.DISCORD_CLIENT_ID || '',
                client_secret: process.env.DISCORD_CLIENT_SECRET || '',
                grant_type: 'authorization_code',
                code,
                redirect_uri: callbackUri,
              }),
            });
            const tokenData = (await tokenRes.json()) as { access_token?: string };
            if (!tokenData.access_token) throw new Error('Discord token exchange failed');
            const userRes = await fetch('https://discord.com/api/users/@me', {
              headers: { Authorization: `Bearer ${tokenData.access_token}` },
            });
            const profile = (await userRes.json()) as { email?: string; verified?: boolean; global_name?: string; username?: string };
            if (!profile.email || profile.verified === false) {
              throw new Error('Verified Discord email required');
            }
            email = profile.email;
            displayName = profile.global_name || profile.username || '';
          }
        } catch (oauthErr) {
          const msg = oauthErr instanceof Error ? oauthErr.message : 'OAuth verification failed';
          if (wantsJson) {
            sendJson(res, 401, { error: msg });
            return true;
          }
          sendHtml(res, 401, renderOAuthPopupCallbackHtml({ ok: false, error: msg }));
          return true;
        }
      }

      const result = findOrCreateOAuthUserInStore(
        store,
        { provider, email, displayName },
        DEV_JWT_SECRET
      );
      if (result.status !== 200) {
        if (wantsJson) {
          sendJson(res, result.status, result.body);
          return true;
        }
        sendHtml(
          res,
          result.status,
          renderOAuthPopupCallbackHtml({ ok: false, error: String(result.body.error || 'Auth failed') })
        );
        return true;
      }

      if (wantsJson) {
        sendJson(res, 200, { ...result.body, redirectPath });
        return true;
      }
      sendHtml(
        res,
        200,
        renderOAuthPopupCallbackHtml({
          ok: true,
          token: String(result.body.token || ''),
          redirectPath,
        })
      );
      return true;
    }

    if (pathname === '/api/auth/telegram' && method === 'POST') {
      const body = await readJsonBody(req);
      const botToken = process.env.TELEGRAM_BOT_TOKEN || '';
      const result = await loginWithTelegramInStore(store, body, botToken, DEV_JWT_SECRET, {
        allowSandbox: !botToken,
      });
      sendJson(res, result.status, result.body);
      return true;
    }

    if (pathname === '/api/auth/wallet/nonce' && method === 'POST') {
      const body = await readJsonBody(req);
      const domain = String(req.headers['x-forwarded-host'] || req.headers.host || MARKETPLACE_DOMAIN);
      const result = createWalletNonceInStore(store, String(body.walletAddress || body.address || ''), domain);
      sendJson(res, result.status, result.body);
      return true;
    }

    if (pathname === '/api/auth/wallet/verify' && method === 'POST') {
      const body = await readJsonBody(req);
      const result = verifyWalletSignatureInStore(
        store,
        {
          walletAddress: String(body.walletAddress || body.address || ''),
          nonce: String(body.nonce || ''),
          signature: String(body.signature || ''),
        },
        DEV_JWT_SECRET
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    if (pathname === '/api/auth/login-password' && method === 'POST') {
      const body = await readJsonBody(req);
      const result = await loginWithPasswordInStore(
        store,
        {
          identifier: String(body.identifier || ''),
          password: String(body.password || ''),
        },
        DEV_JWT_SECRET
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    if (pathname === '/api/auth/verify-2fa' && method === 'POST') {
      const body = await readJsonBody(req);
      const result = await verify2faLoginInStore(
        store,
        {
          tempToken: String(body.tempToken || ''),
          code: String(body.code || ''),
        },
        DEV_JWT_SECRET
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    if (pathname === '/api/auth/security/set-password' && method === 'POST') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      const body = await readJsonBody(req);
      const result = await setPasswordInStore(store, auth.user.id, {
        currentPassword: typeof body.currentPassword === 'string' ? body.currentPassword : undefined,
        newPassword: typeof body.newPassword === 'string' ? body.newPassword : '',
        email: typeof body.email === 'string' ? body.email : undefined,
      });
      sendJson(res, result.status, result.body);
      return true;
    }

    if (pathname === '/api/auth/security/2fa/setup' && method === 'POST') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      const result = setup2faInStore(store, auth.user.id);
      sendJson(res, result.status, result.body);
      return true;
    }

    if (pathname === '/api/auth/security/2fa/confirm' && method === 'POST') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      const body = await readJsonBody(req);
      const result = await confirm2faInStore(store, auth.user.id, String(body.code || ''));
      sendJson(res, result.status, result.body);
      return true;
    }

    if (pathname === '/api/auth/security/2fa/disable' && method === 'POST') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      const body = await readJsonBody(req);
      const result = await disable2faInStore(store, auth.user.id, String(body.code || ''));
      sendJson(res, result.status, result.body);
      return true;
    }

    // 3b. Store Builder Public & Authenticated APIs
    if (pathname === '/api/stores/check-slug' && method === 'GET') {
      const slug = parsedUrl.searchParams.get('slug') || '';
      const auth = authenticateRequest(req);
      sendJson(res, 200, checkStoreSlugInStore(store, slug, auth?.user.id));
      return true;
    }

    if (pathname === '/api/stores' && method === 'POST') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized: sign in first' });
        return true;
      }
      const body = await readJsonBody(req);
      const result = createStoreInStore(
        store,
        auth.user.id,
        body as Parameters<typeof createStoreInStore>[2]
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    if (pathname.startsWith('/api/stores/') && method === 'GET') {
      const slugOrHost = decodeURIComponent(pathname.replace('/api/stores/', ''));
      const auth = authenticateRequest(req);
      const result = getStoreBySlugOrHostInStore(store, slugOrHost, auth?.user.id);
      sendJson(res, result.status, result.body);
      return true;
    }

    // 4. Products list (published only) & product detail
    if (pathname === '/api/products' && method === 'GET') {
      sendJson(res, 200, { products: getPublishedProductsFromStore(store) });
      return true;
    }

    if (pathname.startsWith('/api/products/') && method === 'GET') {
      const id = decodeURIComponent(pathname.replace('/api/products/', ''));
      const auth = authenticateRequest(req);
      const detail = getProductDetailFromStore(store, id, auth);
      sendJson(res, detail.status, detail.body);
      return true;
    }

    // 5. Create product (Seller JWT required)
    if (pathname === '/api/products' && method === 'POST') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized: sign in first' });
        return true;
      }
      if (!auth.seller) {
        sendJson(res, 403, { error: 'Forbidden: complete vendor onboarding first' });
        return true;
      }
      const body = await readJsonBody(req);
      const result = createProductInStore(
        store,
        auth.seller,
        body as Parameters<typeof createProductInStore>[2]
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    // 5b. Update product / Release new version (Seller JWT + ownership required)
    if (pathname.startsWith('/api/products/') && method === 'PATCH') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      if (!auth.seller) {
        sendJson(res, 403, { error: 'Forbidden: vendor access required' });
        return true;
      }
      const id = decodeURIComponent(pathname.replace('/api/products/', ''));
      const body = await readJsonBody(req);
      const result = updateProductInStore(
        store,
        id,
        auth.seller,
        body as Parameters<typeof updateProductInStore>[3]
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    // 6. Delete / Soft-delete product (Seller JWT + ownership required)
    if (pathname.startsWith('/api/products/') && method === 'DELETE') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      if (!auth.seller) {
        sendJson(res, 403, { error: 'Forbidden: vendor access required' });
        return true;
      }
      const id = decodeURIComponent(pathname.replace('/api/products/', ''));
      const result = deleteProductInStore(store, id, auth.seller.id);
      if (!result.ok) {
        sendJson(res, 404, { error: 'Product not found or access denied' });
        return true;
      }
      sendJson(res, 200, { success: true, archived: result.archived, deleted: result.deleted });
      return true;
    }

    // 7. Upload URL (Seller JWT required)
    if (pathname === '/api/upload-url' && method === 'POST') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      if (!auth.seller) {
        sendJson(res, 403, { error: 'Forbidden: complete vendor onboarding first' });
        return true;
      }
      const body = await readJsonBody(req);
      const fileName = String(body.fileName || 'package.zip');
      const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
      const fileKey = `products/${auth.seller.id}/${Date.now()}_${safeName}`;
      sendJson(res, 200, {
        uploadUrl: `/api/mock-b2-upload/${encodeURIComponent(fileKey)}`,
        fileKey,
      });
      return true;
    }

    // 7b. Mock B2 PUT upload receiver
    if (pathname.startsWith('/api/mock-b2-upload/') && method === 'PUT') {
      const fileKey = decodeURIComponent(pathname.replace('/api/mock-b2-upload/', ''));
      const buf = await readRawBody(req);
      const fileName = fileKey.split('/').pop() || 'package.zip';
      store.uploadedFiles.set(fileKey, { fileName, content: buf });
      res.statusCode = 200;
      res.end('OK');
      return true;
    }

    // 8. Create payment
    if (pathname === '/api/create-payment' && method === 'POST') {
      const body = await readJsonBody(req);
      const result = createPaymentInStore(
        store,
        body as Parameters<typeof createPaymentInStore>[1]
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    // 9. Sandbox confirmation helper (Dev only: simulates NOWPayments IPN statuses)
    if (pathname === '/api/sandbox/confirm-order' && method === 'POST') {
      const body = await readJsonBody(req);
      const orderId = String(body.order_id || '');
      const accessToken = String(body.token || '');
      const nextStatus = String(body.status || 'finished') as Parameters<typeof settleTransaction>[2];
      const tx = findTransaction(store, orderId);
      if (!tx || tx.accessToken !== accessToken) {
        sendJson(res, 403, { error: 'Invalid order or access token' });
        return true;
      }
      const settled = settleTransaction(store, orderId, nextStatus);
      sendJson(res, settled.status, settled.body);
      return true;
    }

    // 10. Order status
    if (pathname === '/api/order-status' && method === 'GET') {
      const orderId = parsedUrl.searchParams.get('order_id') || '';
      const accessToken = parsedUrl.searchParams.get('token') || '';
      if (!orderId) {
        sendJson(res, 400, { error: 'order_id is required' });
        return true;
      }
      const tx = findTransaction(store, orderId);
      if (!tx) {
        sendJson(res, 404, { error: 'Order not found' });
        return true;
      }

      const hasToken = Boolean(accessToken && accessToken === tx.accessToken);
      const auth = hasToken ? null : authenticateRequest(req);
      const hasJwtMatch = Boolean(
        auth && auth.user.email && auth.user.email.toLowerCase() === tx.buyerEmail.toLowerCase()
      );
      if (!hasToken && !hasJwtMatch) {
        sendJson(res, 403, { error: 'Forbidden: valid access token or buyer authentication required' });
        return true;
      }

      const product = store.products.find((p) => p.id === tx.productId);
      if (tx.status === 'finished') {
        sendJson(res, 200, {
          status: 'finished',
          order_id: tx.orderId,
          pay_currency: tx.payCurrency || null,
          product_id: tx.productId,
          product_title: product?.title || 'Digital Asset',
          file_name: product?.fileInfo.fileName || 'archive.zip',
          delivery_type: product?.deliveryType || 'both',
          license_key: tx.licenseKey || null,
          download_url: tx.downloadToken ? `/api/downloads/${tx.downloadToken}` : null,
        });
        return true;
      }
      sendJson(res, 200, {
        status: tx.status,
        order_id: tx.orderId,
        pay_currency: tx.payCurrency || null,
      });
      return true;
    }

    // 11. Authenticated Buyer Orders
    if (pathname === '/api/orders/my' && method === 'GET') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized: sign in to view your purchases' });
        return true;
      }
      const orders: ReturnType<typeof toClientOrder>[] = [];
      const userEmail = auth.user.email ? auth.user.email.toLowerCase() : null;
      if (userEmail) {
        for (const tx of store.transactions.values()) {
          if (tx.buyerEmail === userEmail && tx.status === 'finished') {
            const product = store.products.find((p) => p.id === tx.productId);
            orders.push(toClientOrder(store, tx, product));
          }
        }
      }
      orders.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      sendJson(res, 200, { orders });
      return true;
    }

    // 12. Download asset
    if (pathname.startsWith('/api/downloads/') && method === 'GET') {
      const token = decodeURIComponent(pathname.replace('/api/downloads/', ''));
      const tx = findTransaction(store, token);
      if (!tx || tx.status !== 'finished') {
        sendJson(res, 403, { error: 'Download token invalid or order unpaid' });
        return true;
      }
      const product = store.products.find((p) => p.id === tx.productId);
      const fileName = product?.fileInfo.fileName || 'nexusbyte-package.txt';
      const uploaded = product?.b2FileKey ? store.uploadedFiles.get(product.b2FileKey) : undefined;
      const content =
        uploaded?.content ||
        product?.downloadContentSample ||
        `NexusByte Verified Digital Delivery\nOrder: ${tx.orderId}\nVersion: ${product?.version || 'v1.0.0'}\nLicense Key: ${tx.licenseKey || 'N/A'}\n`;

      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      res.end(content);
      return true;
    }

    // 12b. Trust Layer: Verify License Key
    if (pathname === '/api/licenses/verify' && method === 'POST') {
      const body = await readJsonBody(req);
      const result = verifyLicenseKeyInStore(
        store,
        body as Parameters<typeof verifyLicenseKeyInStore>[1]
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    // 12c. Trust Layer: Create Review (JWT required)
    if (pathname === '/api/reviews' && method === 'POST') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized: sign in to leave a verified review' });
        return true;
      }
      if (!auth.user.email) {
        sendJson(res, 400, { error: 'Link an email address in Security settings to review orders' });
        return true;
      }
      const body = await readJsonBody(req);
      const result = createReviewInStore(
        store,
        auth.user.email,
        body as Parameters<typeof createReviewInStore>[2]
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    // 12d. Trust Layer: Report Product
    if (pathname === '/api/reports' && method === 'POST') {
      const auth = authenticateRequest(req);
      const body = await readJsonBody(req);
      const result = createReportInStore(store, {
        ...(body as Parameters<typeof createReportInStore>[1]),
        reporter_email: auth?.user.email ? auth.user.email : String(body.reporter_email || ''),
      });
      sendJson(res, result.status, result.body);
      return true;
    }

    // 13. Vendor onboarding
    if (pathname === '/api/vendor/onboarding' && method === 'POST') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      const body = await readJsonBody(req);
      const result = onboardSellerInStore(
        store,
        auth.user.id,
        String(body.display_name || ''),
        String(body.wallet_address || '')
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    // 13b. Vendor products (including pending_review / rejected / draft)
    if (pathname === '/api/vendor/products' && method === 'GET') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      if (!auth.seller) {
        sendJson(res, 403, { error: 'Complete vendor onboarding first' });
        return true;
      }
      sendJson(res, 200, { products: getVendorProductsFromStore(store, auth.seller.id) });
      return true;
    }

    // 13c. Vendor Storefront Builder & Visibility/Domain Controls
    if (pathname === '/api/vendor/store' && method === 'GET') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      const ownedStore = findStoreByOwner(store, auth.user.id);
      sendJson(res, 200, { store: ownedStore ? formatStoreRecord(ownedStore) : null });
      return true;
    }

    if (pathname === '/api/vendor/store' && method === 'PATCH') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      const body = await readJsonBody(req);
      const result = updateVendorStoreInStore(
        store,
        auth.user.id,
        body as Parameters<typeof updateVendorStoreInStore>[2]
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    if (pathname === '/api/vendor/store/verify-dns' && method === 'POST') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      const result = verifyVendorStoreDnsInStore(store, auth.user.id);
      sendJson(res, result.status, result.body);
      return true;
    }

    // 14. Vendor stats (JWT + Seller required)
    if (pathname === '/api/vendor/stats' && method === 'GET') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      if (!auth.seller) {
        sendJson(res, 403, { error: 'Complete vendor onboarding first' });
        return true;
      }
      sendJson(res, 200, getVendorStatsFromStore(store, auth.seller));
      return true;
    }

    // 15. Withdraw & Retry Verify
    if (pathname === '/api/withdraw' && method === 'POST') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      if (!auth.seller) {
        sendJson(res, 403, { error: 'Complete vendor onboarding first' });
        return true;
      }
      const body = await readJsonBody(req);
      const result = await withdrawWith2faInStore(
        store,
        auth.seller,
        Number(body.amount_to_withdraw),
        typeof body.totp_code === 'string' ? body.totp_code : undefined
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    if (
      pathname.startsWith('/api/withdraw/') &&
      pathname.endsWith('/retry-verify') &&
      method === 'POST'
    ) {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      const id = decodeURIComponent(
        pathname.slice('/api/withdraw/'.length, -'/retry-verify'.length)
      );
      const result = retryWithdrawVerifyInStore(store, id, {
        sellerId: auth.seller?.id,
        isAdmin: auth.user.role === 'admin',
      });
      sendJson(res, result.status, result.body);
      return true;
    }

    // 16. Admin Moderation Endpoints
    if (pathname === '/api/admin/overview' && method === 'GET') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      if (auth.user.role !== 'admin') {
        sendJson(res, 403, { error: 'Forbidden: admin access required' });
        return true;
      }
      sendJson(res, 200, getAdminOverviewFromStore(store));
      return true;
    }

    if (
      pathname.startsWith('/api/admin/products/') &&
      pathname.endsWith('/moderate') &&
      method === 'POST'
    ) {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      if (auth.user.role !== 'admin') {
        sendJson(res, 403, { error: 'Forbidden: admin access required' });
        return true;
      }
      const id = decodeURIComponent(
        pathname.slice('/api/admin/products/'.length, -'/moderate'.length)
      );
      const body = await readJsonBody(req);
      const result = moderateProductInStore(
        store,
        id,
        String(body.action || ''),
        typeof body.reason === 'string' ? body.reason : undefined
      );
      sendJson(res, result.status, result.body);
      return true;
    }

    if (
      pathname.startsWith('/api/admin/sellers/') &&
      pathname.endsWith('/trust') &&
      method === 'POST'
    ) {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      if (auth.user.role !== 'admin') {
        sendJson(res, 403, { error: 'Forbidden: admin access required' });
        return true;
      }
      const id = decodeURIComponent(
        pathname.slice('/api/admin/sellers/'.length, -'/trust'.length)
      );
      const body = await readJsonBody(req);
      const result = setSellerTrustInStore(store, id, Boolean(body.is_trusted));
      sendJson(res, result.status, result.body);
      return true;
    }

    if (
      pathname.startsWith('/api/admin/reports/') &&
      pathname.endsWith('/resolve') &&
      method === 'POST'
    ) {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return true;
      }
      if (auth.user.role !== 'admin') {
        sendJson(res, 403, { error: 'Forbidden: admin access required' });
        return true;
      }
      const id = decodeURIComponent(
        pathname.slice('/api/admin/reports/'.length, -'/resolve'.length)
      );
      const body = await readJsonBody(req);
      const result = resolveReportInStore(store, id, String(body.status || ''));
      sendJson(res, result.status, result.body);
      return true;
    }

    sendJson(res, 404, { error: 'Endpoint Not Found' });
    return true;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    sendJson(res, 500, { error: 'Internal Server Error', details: message });
    return true;
  }
}

export function nexusbyteApiPlugin(): Plugin {
  return {
    name: 'nexusbyte-api-middleware',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith('/api/') && req.url !== '/sitemap.xml') {
          next();
          return;
        }
        handleApiRequest(req, res).catch((err) => {
          sendJson(res, 500, {
            error: 'Internal Server Error',
            details: err instanceof Error ? err.message : String(err),
          });
        });
      });
    },
  };
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  authorizeBuilderAiCreditsInStore,
  billBuilderAiUsageInStore,
  builderApplyTemplateInStore,
  builderBootstrapInStore,
  builderPublishInStore,
  buyExtraStoragePackInStore,
  calculateAiCostCents,
  checkSellerStorageQuotaInStore,
  checkStoreSlugInStore,
  confirm2faInStore,
  confirmBillingInvoiceInStore,
  createCreditsTopupInvoiceInStore,
  createMarketplaceStore,
  createPaymentInStore,
  createProductInStore,
  createProPlanInvoiceInStore,
  createReportInStore,
  createReviewInStore,
  createStoreInStore,
  createWalletNonceInStore,
  deleteProductInStore,
  disable2faInStore,
  enforceSellerPlanLifecycle,
  findOrCreateOAuthUserInStore,
  findStoreByOwner,
  FREE_STORAGE_QUOTA_BYTES,
  getAdminOverviewFromStore,
  getProductDetailFromStore,
  getPublishedProductsFromStore,
  getPublishedStorefrontHtmlInStore,
  getSellerStorageUsageBytes,
  getStoreBySlugOrHostInStore,
  getVendorBillingSummaryInStore,
  getVendorProductsFromStore,
  getVendorStatsFromStore,
  handleStoreWebhookInStore,
  linkEmailInStore,
  listPublicStoresInStore,
  loginWithPasswordInStore,
  loginWithTelegramInStore,
  maskEmail,
  moderateProductInStore,
  onboardSellerInStore,
  PRO_STORAGE_QUOTA_BYTES,
  requestMagicLinkInStore,
  resolveReportInStore,
  retryWithdrawVerifyInStore,
  setPasswordInStore,
  setSellerTrustInStore,
  settleTransaction,
  setup2faInStore,
  signJwt,
  syncSellerCreditBatches,
  toClientOrder,
  transferEarningsToCreditsInStore,
  updateProductInStore,
  updateVendorStoreInStore,
  verify2faLoginInStore,
  verifyJwt,
  verifyLicenseKeyInStore,
  verifyMagicTokenInStore,
  verifyVendorStoreDnsInStore,
  verifyWalletSignatureInStore,
  withdrawFromStore,
  withdrawWith2faInStore,
} from './marketplaceStore';
import {
  bytesToHex,
  generateTotpCode,
  hashPassword,
  privateKeyToAddress,
  signPersonalMessageWithPrivateKey,
  verifyPassword,
  verifyTotpCode,
} from './authCrypto';

const TEST_SECRET = 'unit-test-jwt-secret-32-chars-minimum';

function setupVendor(store: ReturnType<typeof createMarketplaceStore>, email: string, name: string, trusted = false) {
  const authReq = requestMagicLinkInStore(store, email, '/vendor');
  const verified = verifyMagicTokenInStore(store, authReq.rawToken!, TEST_SECRET);
  const userId = (verified.body.user as { id: string }).id;
  onboardSellerInStore(store, userId, name, '0xAbCdEf1234567890AbCdEf1234567890AbCdEf12');
  const seller = store.sellers.get(userId)!;
  if (trusted) seller.isTrusted = true;
  return seller;
}

function uploadFakeFile(
  store: ReturnType<typeof createMarketplaceStore>,
  sellerId: string,
  fileName: string,
  sizeBytes = 2048
): string {
  const key = `products/${sellerId}/${Date.now()}_${fileName}`;
  store.uploadedFiles.set(key, { fileName, content: Buffer.alloc(sizeBytes, 65) });
  return key;
}

test('stateless JWT sign and verify round-trip and reject tampering', () => {
  const token = signJwt({ sub: 'usr_123', email: 'buyer@example.com', role: 'buyer' }, TEST_SECRET, 3600);
  const decoded = verifyJwt(token, TEST_SECRET);
  assert.ok(decoded);
  assert.equal(decoded.sub, 'usr_123');
  assert.equal(decoded.email, 'buyer@example.com');

  const tampered = `${token.slice(0, -4)}aaaa`;
  assert.equal(verifyJwt(tampered, TEST_SECRET), null);
  assert.equal(verifyJwt(token, 'wrong-secret'), null);
});

test('magic link token is single-use and enforces rate limit (max 3 per 10m)', () => {
  const store = createMarketplaceStore();
  const r1 = requestMagicLinkInStore(store, 'Alice@Example.com', '/purchases');
  const r2 = requestMagicLinkInStore(store, 'Alice@Example.com', '/purchases');
  const r3 = requestMagicLinkInStore(store, 'Alice@Example.com', '/purchases');
  const r4 = requestMagicLinkInStore(store, 'Alice@Example.com', '/purchases');

  assert.equal(r1.status, 200);
  assert.equal(r2.status, 200);
  assert.equal(r3.status, 200);
  assert.equal(r4.status, 429);

  const firstVerify = verifyMagicTokenInStore(store, r1.rawToken!, TEST_SECRET);
  assert.equal(firstVerify.status, 200);
  assert.ok(typeof firstVerify.body.token === 'string');

  const replayVerify = verifyMagicTokenInStore(store, r1.rawToken!, TEST_SECRET);
  assert.equal(replayVerify.status, 401);
});

test('b2_file_key spoofing & missing upload protection on create and update', () => {
  const store = createMarketplaceStore();
  const sellerA = setupVendor(store, 'sellera@studio.dev', 'Studio A', true);
  const sellerB = setupVendor(store, 'sellerb@studio.dev', 'Studio B', true);

  const keyB = uploadFakeFile(store, sellerB.id, 'secret-b.zip');

  // Seller A cannot reference Seller B's b2_file_key or path traversal
  const spoofRes = createProductInStore(store, sellerA, {
    title: 'Spoofed Asset',
    priceUSD: 50,
    b2_file_key: keyB,
  });
  assert.equal(spoofRes.status, 403);

  const traversalRes = createProductInStore(store, sellerA, {
    title: 'Traversal Asset',
    priceUSD: 50,
    b2_file_key: `products/${sellerA.id}/../${sellerB.id}/secret.zip`,
  });
  assert.equal(traversalRes.status, 403);

  // Missing file in B2 must fail
  const missingFileRes = createProductInStore(store, sellerA, {
    title: 'Ghost Asset',
    priceUSD: 50,
    b2_file_key: `products/${sellerA.id}/never-uploaded.zip`,
  });
  assert.equal(missingFileRes.status, 400);

  // Valid upload succeeds with real computed size
  const keyA = uploadFakeFile(store, sellerA.id, 'cli.zip', 4096);
  const okRes = createProductInStore(store, sellerA, {
    title: 'Pro CLI Toolkit',
    priceUSD: 49,
    b2_file_key: keyA,
    fileName: 'cli.zip',
  });
  assert.equal(okRes.status, 201);
  assert.equal(okRes.body.fileSize, '4.0 KB');
});

test('soft delete archives purchased products while hard-deleting unpurchased products', () => {
  const store = createMarketplaceStore();
  const seller = setupVendor(store, 'lifecycle@studio.dev', 'Lifecycle Studio', true);

  const key1 = uploadFakeFile(store, seller.id, 'unpurchased.zip');
  const p1 = createProductInStore(store, seller, {
    title: 'Unpurchased Kit',
    priceUSD: 25,
    b2_file_key: key1,
    fileName: 'unpurchased.zip',
  });
  const p1Id = String(p1.body.id);

  // Other seller cannot delete
  assert.equal(deleteProductInStore(store, p1Id, 'vendor_alex_dev').ok, false);

  // Owner hard-deletes unpurchased product & B2 file is removed
  const del1 = deleteProductInStore(store, p1Id, seller.id);
  assert.equal(del1.ok, true);
  assert.equal(del1.deleted, true);
  assert.equal(store.uploadedFiles.has(key1), false);

  // Purchased product must soft-delete (archive) so transaction integrity holds
  const key2 = uploadFakeFile(store, seller.id, 'purchased.zip');
  const p2 = createProductInStore(store, seller, {
    title: 'Purchased Kit',
    priceUSD: 60,
    b2_file_key: key2,
    fileName: 'purchased.zip',
  });
  const p2Id = String(p2.body.id);

  const pay = createPaymentInStore(store, { product_id: p2Id, buyer_email: 'buyer@test.dev' });
  settleTransaction(store, String(pay.body.order_id), 'finished');

  const del2 = deleteProductInStore(store, p2Id, seller.id);
  assert.equal(del2.ok, true);
  assert.equal(del2.archived, true);

  // Excluded from public catalog & vendor active list, but transaction still resolves
  assert.equal(getPublishedProductsFromStore(store).some((p) => p.id === p2Id), false);
  assert.equal(getVendorProductsFromStore(store, seller.id).some((p) => p.id === p2Id), false);
  assert.ok(store.products.find((p) => p.id === p2Id && p.status === 'archived'));
});

test('product update releases new version with changelog and updates buyer downloads', () => {
  const store = createMarketplaceStore();
  const seller = setupVendor(store, 'updater@studio.dev', 'Updater Studio', true);
  const keyV1 = uploadFakeFile(store, seller.id, 'app-v1.zip', 2048);

  const created = createProductInStore(store, seller, {
    title: 'SaaS Engine',
    priceUSD: 79,
    b2_file_key: keyV1,
    fileName: 'app-v1.zip',
    version: 'v1.0.0',
  });
  const prodId = String(created.body.id);

  const pay = createPaymentInStore(store, { product_id: prodId, buyer_email: 'owner@client.io' });
  settleTransaction(store, String(pay.body.order_id), 'finished');

  const keyV2 = uploadFakeFile(store, seller.id, 'app-v1.1.0.zip', 8192);
  const updated = updateProductInStore(store, prodId, seller, {
    version: 'v1.1.0',
    b2_file_key: keyV2,
    fileName: 'app-v1.1.0.zip',
    changelogNote: 'Added multi-tenant RBAC support',
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.version, 'v1.1.0');
  assert.equal(updated.body.fileSize, '8.0 KB');

  const detail = getProductDetailFromStore(store, prodId);
  const changelog = detail.body.changelog as Array<{ version: string; changes: string[] }>;
  assert.equal(changelog[0].version, 'v1.1.0');
  assert.equal(changelog[0].changes[0], 'Added multi-tenant RBAC support');

  // Existing buyer automatically receives updated version & filename
  const tx = store.transactions.get(String(pay.body.order_id))!;
  const prod = store.products.find((p) => p.id === prodId)!;
  const clientOrder = toClientOrder(store, tx, prod);
  assert.equal(clientOrder.productVersion, 'v1.1.0');
  assert.equal(clientOrder.secureDelivery?.fileName, 'app-v1.1.0.zip');
});

test('smart license generation & public license verification endpoint', () => {
  const store = createMarketplaceStore();
  const seller = setupVendor(store, 'lic@studio.dev', 'License Studio', true);

  const keyFileOnly = uploadFakeFile(store, seller.id, 'textures.zip');
  const pFile = createProductInStore(store, seller, {
    title: 'Textures Pack',
    priceUSD: 30,
    deliveryType: 'file',
    b2_file_key: keyFileOnly,
    fileName: 'textures.zip',
  });
  const payFile = createPaymentInStore(store, { product_id: String(pFile.body.id), buyer_email: 'art@buy.io' });
  const settledFile = settleTransaction(store, String(payFile.body.order_id), 'finished');
  assert.equal(settledFile.body.license_key, null);

  const keyLicensed = uploadFakeFile(store, seller.id, 'bot.zip');
  const pLic = createProductInStore(store, seller, {
    title: 'Trading Bot',
    priceUSD: 99,
    deliveryType: 'both',
    b2_file_key: keyLicensed,
    fileName: 'bot.zip',
  });
  const licProdId = String(pLic.body.id);
  const payLic = createPaymentInStore(store, { product_id: licProdId, buyer_email: 'trader@buy.io' });
  const settledLic = settleTransaction(store, String(payLic.body.order_id), 'finished');
  const licenseKey = String(settledLic.body.license_key);
  assert.ok(licenseKey.startsWith('KEY-'));

  // Public verification & activation tracking (max 3)
  const v1 = verifyLicenseKeyInStore(store, { product_id: licProdId, license_key: licenseKey, increment_activation: true });
  assert.equal(v1.body.valid, true);
  assert.equal(v1.body.activationsCount, 1);

  verifyLicenseKeyInStore(store, { product_id: licProdId, license_key: licenseKey, increment_activation: true });
  verifyLicenseKeyInStore(store, { product_id: licProdId, license_key: licenseKey, increment_activation: true });
  const v4 = verifyLicenseKeyInStore(store, { product_id: licProdId, license_key: licenseKey, increment_activation: true });
  assert.equal(v4.body.valid, false);
});

test('verified buyer reviews require finished purchase and compute real product rating', () => {
  const store = createMarketplaceStore();
  const seller = setupVendor(store, 'rev@studio.dev', 'Review Studio', true);
  const key = uploadFakeFile(store, seller.id, 'kit.zip');
  const created = createProductInStore(store, seller, {
    title: 'Reviewable Kit',
    priceUSD: 40,
    b2_file_key: key,
    fileName: 'kit.zip',
  });
  const prodId = String(created.body.id);

  // Non-buyer cannot review
  const denied = createReviewInStore(store, 'stranger@nowhere.dev', {
    product_id: prodId,
    rating: 5,
    comment: 'Fake review attempt',
  });
  assert.equal(denied.status, 403);

  // Buyer with waiting order cannot review yet
  const pay = createPaymentInStore(store, { product_id: prodId, buyer_email: 'realbuyer@gmail.com' });
  const pendingReview = createReviewInStore(store, 'realbuyer@gmail.com', {
    product_id: prodId,
    rating: 5,
    comment: 'Trying before paying',
  });
  assert.equal(pendingReview.status, 403);

  // After settlement, buyer can review once
  settleTransaction(store, String(pay.body.order_id), 'finished');
  const okReview = createReviewInStore(store, 'realbuyer@gmail.com', {
    product_id: prodId,
    rating: 4,
    comment: 'Very clean TypeScript codebase and great docs!',
  });
  assert.equal(okReview.status, 201);

  // Second review for same purchase is rejected
  const dupReview = createReviewInStore(store, 'realbuyer@gmail.com', {
    product_id: prodId,
    rating: 5,
    comment: 'Trying to double review',
  });
  assert.equal(dupReview.status, 403);

  const detail = getProductDetailFromStore(store, prodId);
  const hydrated = detail.body.product as { rating: number; reviewsCount: number; salesCount: number };
  assert.equal(hydrated.rating, 4);
  assert.equal(hydrated.reviewsCount, 1);
  assert.equal(hydrated.salesCount, 1);
});

test('untrusted vendor products enter pending_review until admin approves, and reports reach admin overview', () => {
  const store = createMarketplaceStore();
  const newSeller = setupVendor(store, 'newbie@dev.io', 'Newbie Dev', false);
  const key = uploadFakeFile(store, newSeller.id, 'newbie.zip');

  const created = createProductInStore(store, newSeller, {
    title: 'Pending Widget',
    priceUSD: 19,
    b2_file_key: key,
    fileName: 'newbie.zip',
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.status, 'pending_review');
  const prodId = String(created.body.id);

  // Not visible in public catalog yet
  assert.equal(getPublishedProductsFromStore(store).some((p) => p.id === prodId), false);
  // Visible in vendor inventory
  assert.equal(getVendorProductsFromStore(store, newSeller.id).some((p) => p.id === prodId), true);

  // Admin approves
  const mod = moderateProductInStore(store, prodId, 'approve');
  assert.equal(mod.status, 200);
  assert.equal(getPublishedProductsFromStore(store).some((p) => p.id === prodId), true);

  // Admin promotes seller to trusted
  const trust = setSellerTrustInStore(store, newSeller.id, true);
  assert.equal(trust.status, 200);
  assert.equal(store.sellers.get(newSeller.id)?.isTrusted, true);

  // Report product & resolve in admin
  const rep = createReportInStore(store, {
    product_id: prodId,
    reason: 'Broken archive',
    details: 'Missing build script',
    reporter_email: 'user@check.io',
  });
  assert.equal(rep.status, 201);

  const overview = getAdminOverviewFromStore(store);
  assert.equal(overview.stats.openReportsCount, 1);
  const resRep = resolveReportInStore(store, String(rep.body.id), 'resolved');
  assert.equal(resRep.status, 200);
  assert.equal(getAdminOverviewFromStore(store).stats.openReportsCount, 0);
});

test('intermediate IPN statuses, idempotent withdrawals with retry-verify, and masked vendor recentOrders', () => {
  const store = createMarketplaceStore();
  const seller = setupVendor(store, 'ipn@studio.dev', 'IPN Studio', true);
  const key = uploadFakeFile(store, seller.id, 'engine.zip');
  const created = createProductInStore(store, seller, {
    title: 'IPN Engine',
    priceUSD: 100,
    b2_file_key: key,
    fileName: 'engine.zip',
  });
  const prodId = String(created.body.id);

  const payRes = createPaymentInStore(store, {
    product_id: prodId,
    buyer_email: 'alex.morgan@gmail.com',
    pay_currency: 'usdttrc20',
  });
  const orderId = String(payRes.body.order_id);

  // Intermediate statuses
  const confirming = settleTransaction(store, orderId, 'confirming');
  assert.equal(confirming.body.status, 'confirming');
  const partiallyPaid = settleTransaction(store, orderId, 'partially_paid');
  assert.equal(partiallyPaid.body.status, 'partially_paid');

  // Settle twice — second call must NOT double-credit seller
  const s1 = settleTransaction(store, orderId, 'finished');
  assert.equal(s1.status, 200);
  const s2 = settleTransaction(store, orderId, 'finished');
  assert.equal(s2.status, 200);

  const stats = getVendorStatsFromStore(store, seller);
  assert.equal(stats.totalSalesCount, 1);
  assert.equal(stats.availableBalanceUSD, 95);
  assert.equal(stats.recentOrders.length, 1);
  assert.equal(stats.recentOrders[0].buyerEmailMasked, maskEmail('alex.morgan@gmail.com'));

  // Withdrawal verify failure MUST NOT refund balance because batch_id exists!
  const verifyFail = withdrawFromStore(store, seller, 50, { simulateVerifyFailure: true });
  assert.equal(verifyFail.status, 502);
  assert.equal(verifyFail.body.status, 'pending_verification');
  assert.equal(getVendorStatsFromStore(store, seller).availableBalanceUSD, 45);

  // Retry verify transitions to processing without deducting again
  const retry = retryWithdrawVerifyInStore(store, String(verifyFail.body.id), { sellerId: seller.id });
  assert.equal(retry.status, 200);
  assert.equal(retry.body.status, 'processing');
  assert.equal(getVendorStatsFromStore(store, seller).availableBalanceUSD, 45);

  // Creation failure before batch_id DOES restore balance
  const createFail = withdrawFromStore(store, seller, 20, { simulateCreateFailure: true });
  assert.equal(createFail.status, 502);
  assert.equal(getVendorStatsFromStore(store, seller).availableBalanceUSD, 45);
});

test('admin login shortcut, 0xadmin wallet, store builder wizard, visibility isolation, DNS verification, and tiered checkout', () => {
  const store = createMarketplaceStore();

  // Admin test login shortcut ("admin" -> admin@nexusbyte.io)
  const adminReq = requestMagicLinkInStore(store, 'admin', '/vendor?tab=builder');
  assert.equal(adminReq.status, 200);
  const adminVerify = verifyMagicTokenInStore(store, adminReq.rawToken!, TEST_SECRET);
  assert.equal(adminVerify.status, 200);
  const adminUser = adminVerify.body.user as { id: string; role: string };
  assert.equal(adminUser.role, 'admin');

  // Slug availability check
  assert.equal(checkStoreSlugInStore(store, 'cybercode').available, true);
  assert.equal(checkStoreSlugInStore(store, 'admin').available, false);

  // Create store with 0xadmin wallet shortcut
  const createdStore = createStoreInStore(store, adminUser.id, {
    name: 'CyberCode',
    slug: 'cybercode',
    template: 'featured_hero',
    walletAddress: '0xadmin',
    gateway: 'cryptomus',
  });
  assert.equal(createdStore.status, 201);

  const seller = store.sellers.get(adminUser.id)!;
  const repoProd = createProductInStore(store, seller, {
    title: 'Private Repo Agent',
    priceUSD: 29,
    repoUrl: 'https://github.com/cybercode/agent-private',
    demoUrl: 'https://demo.cybercode.dev',
    licenseTiers: [
      { id: 'personal', name: 'Personal License', priceUSD: 29 },
      { id: 'commercial', name: 'Commercial License', priceUSD: 99 },
    ],
  });
  assert.equal(repoProd.status, 201);
  const prodId = String(repoProd.body.id);

  // Initially visible in ZenxusBay global catalog
  assert.equal(getPublishedProductsFromStore(store).some((p) => p.id === prodId), true);

  // On Free plan, hiding from public feed or attaching custom domain / API key returns 403
  assert.equal(updateVendorStoreInStore(store, adminUser.id, { isPublicInFeed: false }).status, 403);
  assert.equal(updateVendorStoreInStore(store, adminUser.id, { customDomain: 'cybercode.dev' }).status, 403);
  assert.equal(updateVendorStoreInStore(store, adminUser.id, { apiKey: 'np_live_secret_123456' }).status, 403);

  // Upgrade to Pro via invoice + sandbox confirm
  const proInv = createProPlanInvoiceInStore(store, adminUser.id, 'monthly');
  assert.equal(proInv.status, 200);
  const proInvId = String((proInv.body.invoice as { id: string }).id);
  assert.equal(confirmBillingInvoiceInStore(store, proInvId, adminUser.id).status, 200);

  // Turning isPublicInFeed Off hides product from global catalog while keeping store route live
  const hideRes = updateVendorStoreInStore(store, adminUser.id, { isPublicInFeed: false });
  assert.equal(hideRes.status, 200);
  assert.equal(getPublishedProductsFromStore(store).some((p) => p.id === prodId), false);

  const storeView = getStoreBySlugOrHostInStore(store, 'cybercode');
  assert.equal(storeView.status, 200);
  assert.equal((storeView.body.products as Array<{ id: string }>).some((p) => p.id === prodId), true);

  // Custom domain DNS verification + host resolution
  const domRes = updateVendorStoreInStore(store, adminUser.id, { customDomain: 'cybercode.dev' });
  assert.equal(domRes.status, 200);
  const dnsRes = verifyVendorStoreDnsInStore(store, adminUser.id);
  assert.equal(dnsRes.status, 200);
  assert.equal(dnsRes.body.dnsVerified, true);
  assert.equal(dnsRes.body.sslStatus, 'active');

  const hostView = getStoreBySlugOrHostInStore(store, 'cybercode.dev');
  assert.equal(hostView.status, 200);

  // Tiered license checkout computes exact tier price on backend
  const payTier = createPaymentInStore(store, {
    product_id: prodId,
    buyer_email: 'guest@cybercode.dev',
    tier_id: 'commercial',
  });
  assert.equal(payTier.status, 200);
  assert.equal(payTier.body.amount, 99);
});

test('PBKDF2 password setup, login by email & wallet, TOTP 2FA flow, and withdrawal 2FA enforcement', async () => {
  const hash = await hashPassword('StrongPass#2026');
  assert.ok(hash.includes(':'));
  assert.equal(await verifyPassword('StrongPass#2026', hash), true);
  assert.equal(await verifyPassword('WrongPass#2026', hash), false);

  const store = createMarketplaceStore();
  // OAuth sign-up creates user and attaches provider
  const oauthRes = findOrCreateOAuthUserInStore(
    store,
    { provider: 'google', email: 'creator@zenxus.dev', displayName: 'Creator One' },
    TEST_SECRET
  );
  assert.equal(oauthRes.status, 200);
  const userId = (oauthRes.body.user as { id: string }).id;

  // Merging second OAuth provider keeps the same user ID
  const githubMerge = findOrCreateOAuthUserInStore(
    store,
    { provider: 'github', email: 'creator@zenxus.dev', displayName: 'Creator One' },
    TEST_SECRET
  );
  assert.equal(githubMerge.status, 200);
  assert.equal((githubMerge.body.user as { id: string }).id, userId);
  assert.deepEqual((githubMerge.body.user as { oauthProviders: string[] }).oauthProviders, ['google', 'github']);

  // Set password for subsequent direct visits
  const setPassRes = await setPasswordInStore(store, userId, { newPassword: 'MySecretPassword99!' });
  assert.equal(setPassRes.status, 200);
  assert.equal((setPassRes.body.user as { hasPassword: boolean }).hasPassword, true);

  // Login with email + password succeeds directly when 2FA is off
  const loginRes = await loginWithPasswordInStore(
    store,
    { identifier: 'creator@zenxus.dev', password: 'MySecretPassword99!' },
    TEST_SECRET
  );
  assert.equal(loginRes.status, 200);
  assert.ok(typeof loginRes.body.token === 'string');

  // Wrong password rejected
  const badLogin = await loginWithPasswordInStore(
    store,
    { identifier: 'creator@zenxus.dev', password: 'WrongPassword!' },
    TEST_SECRET
  );
  assert.equal(badLogin.status, 401);

  // Setup and confirm TOTP 2FA
  const setup2fa = setup2faInStore(store, userId);
  assert.equal(setup2fa.status, 200);
  const secret = String(setup2fa.body.secret);
  const otpUri = String(setup2fa.body.otpauthUri);
  assert.ok(otpUri.startsWith('otpauth://totp/'));

  const validCode = await generateTotpCode(secret);
  assert.equal(await verifyTotpCode(secret, validCode), true);
  assert.equal(await verifyTotpCode(secret, '000000'), false);

  const confirmRes = await confirm2faInStore(store, userId, validCode);
  assert.equal(confirmRes.status, 200);
  assert.equal((confirmRes.body.user as { totpEnabled: boolean }).totpEnabled, true);

  // Password login now returns requires2fa + tempToken (purpose: 2fa_pending)
  const step1 = await loginWithPasswordInStore(
    store,
    { identifier: 'creator@zenxus.dev', password: 'MySecretPassword99!' },
    TEST_SECRET
  );
  assert.equal(step1.status, 200);
  assert.equal(step1.body.requires2fa, true);
  const tempToken = String(step1.body.tempToken);
  const decodedTemp = verifyJwt(tempToken, TEST_SECRET);
  assert.equal(decodedTemp?.purpose, '2fa_pending');

  // Verify 2FA exchanges tempToken for full JWT
  const step2Bad = await verify2faLoginInStore(store, { tempToken, code: '999999' }, TEST_SECRET);
  assert.equal(step2Bad.status, 401);

  const step2Ok = await verify2faLoginInStore(store, { tempToken, code: validCode }, TEST_SECRET);
  assert.equal(step2Ok.status, 200);
  assert.ok(typeof step2Ok.body.token === 'string');

  // Withdrawal protection when 2FA is active
  onboardSellerInStore(store, userId, 'Creator Studio', '0x1111111111111111111111111111111111111111');
  const seller = store.sellers.get(userId)!;
  seller.balanceCents = 10_000; // $100.00

  const wdNoCode = await withdrawWith2faInStore(store, seller, 25, '');
  assert.equal(wdNoCode.status, 403);

  const wdBadCode = await withdrawWith2faInStore(store, seller, 25, '123456');
  assert.equal(wdBadCode.status, 403);

  const wdOk = await withdrawWith2faInStore(store, seller, 25, validCode);
  assert.equal(wdOk.status, 200);
  assert.equal(seller.balanceCents, 7_500);

  // Disable 2FA
  const disableRes = await disable2faInStore(store, userId, validCode);
  assert.equal(disableRes.status, 200);
  assert.equal((disableRes.body.user as { totpEnabled: boolean }).totpEnabled, false);
});

test('Web3 EVM personal_sign challenge verification, replay rejection, and wallet+password login', async () => {
  const store = createMarketplaceStore();
  const privKey = '0x' + '11'.repeat(32);
  const walletAddr = privateKeyToAddress(privKey);

  const nonceRes = createWalletNonceInStore(store, walletAddr, 'nexusbyte.de5.net');
  assert.equal(nonceRes.status, 200);
  const nonce = String(nonceRes.body.nonce);
  const message = String(nonceRes.body.message);

  const signature = await signPersonalMessageWithPrivateKey(privKey, message);

  const verifyOk = verifyWalletSignatureInStore(
    store,
    { walletAddress: walletAddr, nonce, signature },
    TEST_SECRET
  );
  assert.equal(verifyOk.status, 200);
  const walletUser = verifyOk.body.user as { id: string; email: string | null; walletAddress: string };
  assert.equal(walletUser.email, null);
  assert.equal(walletUser.walletAddress.toLowerCase(), walletAddr.toLowerCase());

  // Replay attack with same nonce must fail
  const replay = verifyWalletSignatureInStore(
    store,
    { walletAddress: walletAddr, nonce, signature },
    TEST_SECRET
  );
  assert.equal(replay.status, 401);

  // Set password + bind email, then log in using wallet address + password
  await setPasswordInStore(store, walletUser.id, {
    newPassword: 'WalletUserPass#123',
    email: 'walletuser@zenxusbay.io',
  });
  const walletPassLogin = await loginWithPasswordInStore(
    store,
    { identifier: walletAddr, password: 'WalletUserPass#123' },
    TEST_SECRET
  );
  assert.equal(walletPassLogin.status, 200);
  assert.equal((walletPassLogin.body.user as { id: string }).id, walletUser.id);
});

test('Telegram Login Widget HMAC-SHA256 verification and expired auth_date rejection', async () => {
  const store = createMarketplaceStore();
  const botToken = '123456:ABCDEF-test-telegram-bot-token';
  const nowSec = Math.floor(Date.now() / 1000);

  const payload = {
    id: '987654321',
    first_name: 'Alex',
    username: 'alexdev',
    auth_date: nowSec,
  };

  const dataCheckString = Object.entries(payload)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');
  const secretBuf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(botToken));
  const hmacKey = await crypto.subtle.importKey('raw', secretBuf, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sigBytes = new Uint8Array(await crypto.subtle.sign('HMAC', hmacKey, new TextEncoder().encode(dataCheckString)));
  const hash = bytesToHex(sigBytes);

  const okRes = await loginWithTelegramInStore(store, { ...payload, hash }, botToken, TEST_SECRET);
  assert.equal(okRes.status, 200);
  const tgUser = okRes.body.user as { telegramId: string; email: string | null; displayName: string };
  assert.equal(tgUser.telegramId, '987654321');
  assert.equal(tgUser.email, null);
  assert.equal(tgUser.displayName, 'Alex');

  // Expired auth_date (>5 min old) rejected even with valid signature
  const expiredPayload = { ...payload, auth_date: nowSec - 600 };
  const expCheckString = Object.entries(expiredPayload)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');
  const expSig = new Uint8Array(await crypto.subtle.sign('HMAC', hmacKey, new TextEncoder().encode(expCheckString)));
  const expRes = await loginWithTelegramInStore(
    store,
    { ...expiredPayload, hash: bytesToHex(expSig) },
    botToken,
    TEST_SECRET
  );
  assert.equal(expRes.status, 401);
});

test('Store Engine 2.0 integration: bootstrap auth, template switching, blank mode, XSS sanitization, and DNS domain bind', () => {
  const store = createMarketplaceStore();
  const ownerSeller = setupVendor(store, 'builder-owner@zenxus.dev', 'BuilderOwner', true);
  const outsiderSeller = setupVendor(store, 'other-vendor@zenxus.dev', 'OtherVendor', true);

  // Create a live digital product first
  const fileKey = uploadFakeFile(store, ownerSeller.id, 'worker-kit.zip');
  const createdProd = createProductInStore(store, ownerSeller, {
    title: 'Cloudflare Worker Auth Kit',
    priceUSD: 49,
    category: 'Scripts & Code',
    b2_file_key: fileKey,
    fileName: 'worker-kit.zip',
    fileSize: '4.2 MB',
    deliveryType: 'file',
    version: '2.1.0',
  });
  assert.equal(createdProd.status, 201);
  const liveProdId = String(createdProd.body.id);

  // Create store with dev-saas template
  const createdStore = createStoreInStore(store, ownerSeller.id, {
    name: 'EdgeForge Labs',
    slug: 'edgeforge',
    templateId: 'dev-saas',
    walletAddress: '0x1111111111111111111111111111111111111111',
  });
  assert.equal(createdStore.status, 201);

  // Unauthorized & non-owner bootstrap rejected (401 / 403)
  assert.equal(builderBootstrapInStore(store, 'edgeforge', undefined, 'vendor').status, 401);
  assert.equal(builderBootstrapInStore(store, 'edgeforge', outsiderSeller.id, 'vendor').status, 403);

  // Owner bootstrap loads live product SKU mapped with License + stock 999
  const boot = builderBootstrapInStore(store, 'edgeforge', ownerSeller.id, 'vendor');
  assert.equal(boot.status, 200);
  const bootCatalog = boot.body.catalog as Array<{ id: string; sku: string; sizes: string[]; stock: number }>;
  const liveSku = bootCatalog.find((item) => item.id === liveProdId);
  assert.ok(liveSku);
  assert.equal(liveSku.sku, liveProdId.toUpperCase());
  assert.deepEqual(liveSku.sizes, ['License']);
  assert.equal(liveSku.stock, 999);

  // Switching template to blank hides Hero/Trust/Featured and keeps Header/Catalog/Footer visible + live catalog intact
  const blankApplied = builderApplyTemplateInStore(
    store,
    { slug: 'edgeforge', templateId: 'blank', publishNow: true },
    ownerSeller.id,
    'vendor'
  );
  assert.equal(blankApplied.status, 200);
  const blankDoc = blankApplied.body.doc as {
    pageOrder: string[];
    pages: { home: { pageOrder: string[] } };
    nodes: Record<string, { visible: boolean }>;
  };
  assert.deepEqual(blankDoc.pageOrder, blankDoc.pages.home.pageOrder);
  assert.equal(blankDoc.nodes['global-header'].visible, true);
  assert.equal(blankDoc.nodes['page-catalog'].visible, true);
  assert.equal(blankDoc.nodes['global-footer'].visible, true);
  assert.equal(blankDoc.nodes['page-hero'].visible, false);
  assert.equal(blankDoc.nodes['page-trust-badges'].visible, false);
  assert.equal(blankDoc.nodes['page-featured-collection'].visible, false);
  assert.equal((blankApplied.body.catalog as Array<{ id: string }>).some((item) => item.id === liveProdId), true);

  // Publish strips XSS scripts & inline handlers while retaining direct ZenxusBay checkout links
  const pubRes = builderPublishInStore(
    store,
    {
      slug: 'edgeforge',
      templateId: 'dev-saas',
      doc: blankApplied.body.doc as Parameters<typeof builderPublishInStore>[1]['doc'],
      publishedHtml: `<!doctype html><html><body><h1>EdgeForge</h1><script>alert('xss')</script><a href="/product/${liveProdId}?buy=1" onclick="evil()">Buy Now</a></body></html>`,
    },
    ownerSeller.id,
    'vendor'
  );
  assert.equal(pubRes.status, 200);

  const htmlRes = getPublishedStorefrontHtmlInStore(store, 'edgeforge');
  assert.equal(htmlRes.found, true);
  assert.ok(htmlRes.html?.includes(`/product/${liveProdId}?buy=1`));
  assert.equal(htmlRes.html?.includes('<script>alert'), false);
  assert.equal(htmlRes.html?.includes('onclick='), false);

  // Free tier blocks PublishModal DNS verify, Pro upgrade unlocks it
  assert.equal(verifyVendorStoreDnsInStore(store, ownerSeller.id, 'shop.edgeforge.io').status, 403);
  const ownerProInv = createProPlanInvoiceInStore(store, ownerSeller.id, 'monthly');
  assert.equal(
    confirmBillingInvoiceInStore(store, String((ownerProInv.body.invoice as { id: string }).id), ownerSeller.id).status,
    200
  );

  // PublishModal DNS verify accepts domain override and returns verified + domain
  const dnsCheck = verifyVendorStoreDnsInStore(store, ownerSeller.id, 'shop.edgeforge.io');
  assert.equal(dnsCheck.status, 200);
  assert.equal(dnsCheck.body.verified, true);
  assert.equal(dnsCheck.body.domain, 'shop.edgeforge.io');
  assert.equal(getPublishedStorefrontHtmlInStore(store, 'shop.edgeforge.io').found, true);
});

test('Milestone 1: Standalone linkEmailInStore without password & conflict handling', async () => {
  const store = createMarketplaceStore();
  const privKey = '0x' + '22'.repeat(32);
  const walletAddr = privateKeyToAddress(privKey);
  const nonceRes = createWalletNonceInStore(store, walletAddr);
  const sig = await signPersonalMessageWithPrivateKey(privKey, String(nonceRes.body.message));
  const verified = verifyWalletSignatureInStore(
    store,
    { walletAddress: walletAddr, nonce: String(nonceRes.body.nonce), signature: sig },
    TEST_SECRET
  );
  const userId = (verified.body.user as { id: string }).id;

  // Wallet user has no email initially
  assert.equal((verified.body.user as { email: string | null }).email, null);

  // Create a paid order with buyer@wallet-linked.dev before linking
  const payRes = createPaymentInStore(store, { product_id: 'prod-1', buyer_email: 'linked@zenxusbay.dev' });
  settleTransaction(store, String(payRes.body.order_id), 'finished');

  // Link email without setting password
  const linkRes = linkEmailInStore(store, userId, 'linked@zenxusbay.dev');
  assert.equal(linkRes.status, 200);
  assert.equal((linkRes.body.user as { email: string }).email, 'linked@zenxusbay.dev');
  assert.equal((linkRes.body.user as { hasPassword: boolean }).hasPassword, false);

  // Duplicate email owned by another user returns 409
  const other = setupVendor(store, 'taken@zenxusbay.dev', 'Taken');
  const dupRes = linkEmailInStore(store, userId, 'taken@zenxusbay.dev');
  assert.equal(dupRes.status, 409);
  assert.ok(other.id);
});

test('Milestone 2: Pro grace period & automatic reversion to free feed visibility after grace expires', () => {
  const store = createMarketplaceStore();
  const seller = setupVendor(store, 'grace-test@zenxus.dev', 'GraceStudio', true);
  createStoreInStore(store, seller.id, {
    name: 'GraceStore',
    slug: 'gracestore',
    walletAddress: '0x1111111111111111111111111111111111111111',
  });
  const activeSeller = store.sellers.get(seller.id)!;

  // Upgrade to Pro yearly
  const inv = createProPlanInvoiceInStore(store, activeSeller.id, 'yearly');
  confirmBillingInvoiceInStore(store, String((inv.body.invoice as { id: string }).id), activeSeller.id);
  updateVendorStoreInStore(store, activeSeller.id, {
    isPublicInFeed: false,
    customDomain: 'grace.dev',
  });
  verifyVendorStoreDnsInStore(store, activeSeller.id);

  // Simulate plan expired 1 hour ago, still inside 48h graceUntil
  const now = Date.now();
  activeSeller.planExpiresAt = new Date(now - 60 * 60 * 1000).toISOString();
  activeSeller.graceUntil = new Date(now + 47 * 60 * 60 * 1000).toISOString();
  enforceSellerPlanLifecycle(store, activeSeller.id, now);
  assert.equal(updateVendorStoreInStore(store, activeSeller.id, { customDomain: 'grace2.dev' }).status, 200);

  // Simulate grace expired 1 second ago: plan reverts to free, feed becomes public, domain disabled, store intact
  const afterGrace = now + 48 * 60 * 60 * 1000;
  enforceSellerPlanLifecycle(store, activeSeller.id, afterGrace);
  assert.equal(activeSeller.plan, 'free');
  const sRec = findStoreByOwner(store, activeSeller.id)!;
  assert.equal(sRec.isPublicInFeed, true);
  assert.equal(sRec.dnsVerified, false);
  assert.equal(sRec.sslStatus, 'none');
  assert.equal(getStoreBySlugOrHostInStore(store, 'gracestore').status, 200);
  assert.equal(getStoreBySlugOrHostInStore(store, 'grace2.dev').status, 404);
});

test('Milestone 3: Prepaid credits wallet, idempotent confirm, earnings transfer, and 12-month FIFO expiry', () => {
  const store = createMarketplaceStore();
  const seller = setupVendor(store, 'credits@zenxus.dev', 'CreditVendor', true);
  seller.balanceCents = 2500; // $25.00 withdrawable earnings

  // Fixed package validation ($5 / $10 / $25 only)
  assert.equal(createCreditsTopupInvoiceInStore(store, seller.id, 7, false).status, 400);
  const topupInv = createCreditsTopupInvoiceInStore(store, seller.id, 10, false);
  assert.equal(topupInv.status, 200);
  const invId = String((topupInv.body.invoice as { id: string }).id);

  const confirm1 = confirmBillingInvoiceInStore(store, invId, seller.id);
  assert.equal(confirm1.status, 200);
  assert.equal(seller.creditsCents, 1000);

  // Idempotent confirmation does not double credit
  const confirm2 = confirmBillingInvoiceInStore(store, invId, seller.id);
  assert.equal(confirm2.status, 200);
  assert.equal(confirm2.body.alreadyPaid, true);
  assert.equal(seller.creditsCents, 1000);

  // Transfer from earnings -> credits
  assert.equal(transferEarningsToCreditsInStore(store, seller.id, 999, false).status, 400);
  const transferOk = transferEarningsToCreditsInStore(store, seller.id, 5, false);
  assert.equal(transferOk.status, 200);
  assert.equal(seller.balanceCents, 2000);
  assert.equal(seller.creditsCents, 1500);

  // Expire first $10 batch after 12 months while leaving newer $5 batch valid
  const sellerBatches = store.creditBatches.filter((b) => b.sellerId === seller.id);
  sellerBatches[0].expiresAt = new Date(Date.now() - 1000).toISOString();
  syncSellerCreditBatches(store, seller.id);
  assert.equal(seller.creditsCents, 500);
  assert.equal(
    store.creditLedger.some((e) => e.sellerId === seller.id && e.type === 'expiry' && e.amountCents === -1000),
    true
  );
});

test('Milestone 4: AI credits authorization (402 at 0 credits), cost markup calculation & FIFO debit', () => {
  const store = createMarketplaceStore();
  const seller = setupVendor(store, 'ai-billing@zenxus.dev', 'AiSeller', true);

  // 0 credits returns 402 for platform_credits mode
  const authZero = authorizeBuilderAiCreditsInStore(store, seller.id);
  assert.equal(authZero.ok, false);
  if (!authZero.ok) {
    assert.equal(authZero.status, 402);
  }

  // Top up $5 credits
  const inv = createCreditsTopupInvoiceInStore(store, seller.id, 5, false);
  confirmBillingInvoiceInStore(store, String((inv.body.invoice as { id: string }).id), seller.id);
  assert.equal(authorizeBuilderAiCreditsInStore(store, seller.id).ok, true);

  // OpenRouter cost 0.02 USD * 2.0 markup = 4 cents
  const calc = calculateAiCostCents({ costUsd: 0.02, markupMultiplier: 2.0 });
  assert.equal(calc.costCents, 4);
  assert.equal(calc.costSource, 'openrouter_usage');

  // Token fallback when provider cost omitted (always >= 1c)
  const fallbackCalc = calculateAiCostCents({ promptTokens: 1200, completionTokens: 800, markupMultiplier: 2.0 });
  assert.equal(fallbackCalc.costSource, 'token_estimate_fallback');
  assert.ok(fallbackCalc.costCents >= 1);

  const billed = billBuilderAiUsageInStore(store, seller.id, calc.costCents, {
    model: 'anthropic/claude-sonnet-4',
    costSource: calc.costSource,
    promptTokens: 500,
    completionTokens: 300,
    markupMultiplier: 2.0,
  });
  assert.equal(billed.chargedCents, 4);
  assert.equal(billed.remainingCreditsCents, 496);
  const summary = getVendorBillingSummaryInStore(store, seller.id);
  assert.equal(summary.body.creditsCents, 496);
});

test('Milestone 5: Storage quota enforcement (1 GB free, 30 GB pro, archived counted, replacement cleanup, +1 GB pack)', () => {
  const store = createMarketplaceStore();
  const seller = setupVendor(store, 'storage@zenxus.dev', 'StorageVendor', true);

  // Free plan quota = 1 GB; single file upload cap = 500 MB
  assert.equal(checkSellerStorageQuotaInStore(store, seller, 450 * 1024 * 1024).ok, true);
  const k1 = uploadFakeFile(store, seller.id, 'asset-large.zip', 1024 * 1024);
  const p1 = createProductInStore(store, seller, {
    title: 'Large Kit',
    priceUSD: 39,
    b2_file_key: k1,
    fileName: 'asset-large.zip',
  });
  assert.equal(p1.status, 201);
  const p1Id = String(p1.body.id);
  const p1Record = store.products.find((p) => p.id === p1Id)!;
  // Simulate 900 MB stored file footprint on first product
  p1Record.fileSizeBytes = 900 * 1024 * 1024;

  // Uploading another 200 MB exceeds 1 GB free quota -> 413
  const overQuota = checkSellerStorageQuotaInStore(store, seller, 200 * 1024 * 1024);
  assert.equal(overQuota.ok, false);
  if (!overQuota.ok) {
    assert.equal(overQuota.status, 413);
  }
  const k2 = uploadFakeFile(store, seller.id, 'asset-200mb.zip', 150 * 1024 * 1024);
  assert.equal(
    createProductInStore(store, seller, {
      title: 'Over Quota',
      priceUSD: 29,
      b2_file_key: k2,
      fileName: 'asset-200mb.zip',
    }).status,
    413
  );

  // Archiving a purchased product still counts against storage quota
  const order = createPaymentInStore(store, { product_id: p1Id, buyer_email: 'buyer@zenxus.dev' });
  settleTransaction(store, String(order.body.order_id), 'finished');
  deleteProductInStore(store, p1Id, seller.id); // archives because sales exist
  assert.equal(p1Record.status, 'archived');
  assert.equal(getSellerStorageUsageBytes(store, seller.id), 900 * 1024 * 1024);

  // Unarchivable active product replacement recalculates diff and cleans old key
  const k2Ok = uploadFakeFile(store, seller.id, 'asset-small-base.zip', 4096);
  const p2 = createProductInStore(store, seller, {
    title: 'Replaceable Kit',
    priceUSD: 19,
    b2_file_key: k2Ok,
    fileName: 'asset-small-base.zip',
  });
  assert.equal(p2.status, 201);
  const p2Id = String(p2.body.id);

  const kReplace = uploadFakeFile(store, seller.id, 'asset-2048.zip', 2048);
  const updRes = updateProductInStore(store, p2Id, seller, {
    b2_file_key: kReplace,
    fileName: 'asset-2048.zip',
  });
  assert.equal(updRes.status, 200);
  assert.equal(store.uploadedFiles.has(k2Ok), false);
  assert.equal(getSellerStorageUsageBytes(store, seller.id), 900 * 1024 * 1024 + 2048);

  // +1 GB extra storage pack costs $1.00 from credits
  const invC = createCreditsTopupInvoiceInStore(store, seller.id, 5, false);
  confirmBillingInvoiceInStore(store, String((invC.body.invoice as { id: string }).id), seller.id);
  const packRes = buyExtraStoragePackInStore(store, seller.id, 1);
  assert.equal(packRes.status, 200);
  const summaryAfterPack = getVendorBillingSummaryInStore(store, seller.id);
  assert.equal(summaryAfterPack.body.storageQuotaBytes, FREE_STORAGE_QUOTA_BYTES + 1024 * 1024 * 1024);

  // Pro upgrade raises base quota to 30 GB (+1 GB pack)
  const invP = createProPlanInvoiceInStore(store, seller.id, 'monthly');
  confirmBillingInvoiceInStore(store, String((invP.body.invoice as { id: string }).id), seller.id);
  const billSummary = getVendorBillingSummaryInStore(store, seller.id);
  assert.equal(billSummary.body.storageQuotaBytes, PRO_STORAGE_QUOTA_BYTES + 1024 * 1024 * 1024);
});

test('Milestone 6: BYOG merchant_direct 0% fee routing & HMAC webhook verification', async () => {
  const store = createMarketplaceStore();
  const seller = setupVendor(store, 'byog@zenxus.dev', 'DirectMerchant', true);
  const invP = createProPlanInvoiceInStore(store, seller.id, 'monthly');
  confirmBillingInvoiceInStore(store, String((invP.body.invoice as { id: string }).id), seller.id);

  createStoreInStore(store, seller.id, {
    name: 'DirectShop',
    slug: 'directshop',
    walletAddress: '0x1111111111111111111111111111111111111111',
    gateway: 'nowpayments',
    apiKey: 'merchant_live_secret_hmac_key_999',
  });

  const k = uploadFakeFile(store, seller.id, 'direct-kit.zip');
  const prod = createProductInStore(store, seller, {
    title: 'Direct Kit',
    priceUSD: 100,
    b2_file_key: k,
    fileName: 'direct-kit.zip',
  });
  const prodId = String(prod.body.id);

  // Create payment routes as merchant_direct with 0% fee
  const pay = createPaymentInStore(store, { product_id: prodId, buyer_email: 'directbuyer@zenxus.dev' });
  assert.equal(pay.status, 200);
  assert.equal(pay.body.payment_mode, 'merchant_direct');
  assert.equal(pay.body.platform_fee_pct, 0);
  const orderId = String(pay.body.order_id);

  // Build valid HMAC-SHA512 signature for webhook body
  const rawPayloadObj = { order_id: orderId, payment_status: 'finished' };
  const rawBody = JSON.stringify(rawPayloadObj);
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode('merchant_live_secret_hmac_key_999'),
    { name: 'HMAC', hash: 'SHA-512' },
    false,
    ['sign']
  );
  const sigHex = bytesToHex(new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(rawBody))));

  // Invalid signature rejected (401)
  const badSig = handleStoreWebhookInStore(
    store,
    'nowpayments',
    'directshop',
    rawBody,
    { 'x-nowpayments-sig': 'deadbeef' },
    rawPayloadObj
  );
  assert.equal(badSig.status, 401);

  // Wrong store slug rejected (403)
  const seller2 = setupVendor(store, 'other-byog@zenxus.dev', 'OtherMerchant', true);
  const invP2 = createProPlanInvoiceInStore(store, seller2.id, 'monthly');
  confirmBillingInvoiceInStore(store, String((invP2.body.invoice as { id: string }).id), seller2.id);
  createStoreInStore(store, seller2.id, {
    name: 'OtherShop',
    slug: 'othershop',
    walletAddress: '0x2222222222222222222222222222222222222222',
    gateway: 'nowpayments',
    apiKey: 'merchant_live_secret_hmac_key_999',
  });
  const wrongStore = handleStoreWebhookInStore(
    store,
    'nowpayments',
    'othershop',
    rawBody,
    { 'x-nowpayments-sig': sigHex },
    rawPayloadObj
  );
  assert.equal(wrongStore.status, 403);

  // Valid signature settles order WITHOUT adding to platform balanceCents (0% direct payout)
  const initialBalance = store.sellers.get(seller.id)!.balanceCents;
  const okHook = handleStoreWebhookInStore(
    store,
    'nowpayments',
    'directshop',
    rawBody,
    { 'x-nowpayments-sig': sigHex },
    rawPayloadObj
  );
  assert.equal(okHook.status, 200);
  assert.equal(okHook.body.payment_mode, 'merchant_direct');
  assert.equal(store.sellers.get(seller.id)!.balanceCents, initialBalance);
  const tx = store.transactions.get(orderId)!;
  assert.equal(tx.status, 'finished');
  assert.equal(tx.platformShareCents, 0);
  assert.ok(tx.licenseKey);

  // Repeat webhook is idempotent and preserves license key
  const repeatHook = handleStoreWebhookInStore(
    store,
    'nowpayments',
    'directshop',
    rawBody,
    { 'x-nowpayments-sig': sigHex },
    rawPayloadObj
  );
  assert.equal(repeatHook.status, 200);
  assert.equal(store.transactions.get(orderId)!.licenseKey, tx.licenseKey);
});

test('Vecha 1 coverage: replacingProductId at 95% quota, nextCreditExpiryAt billing field, and featured stores list', () => {
  const store = createMarketplaceStore();
  const seller = setupVendor(store, 'quota95@zenxus.dev', 'QuotaStudio', true);

  // Use ~95% of 1 GB Free quota (975 MB)
  const k = uploadFakeFile(store, seller.id, 'big-v1.zip', 1024);
  const created = createProductInStore(store, seller, {
    title: 'Heavy Package',
    priceUSD: 49,
    b2_file_key: k,
    fileName: 'big-v1.zip',
  });
  assert.equal(created.status, 201);
  const prodId = String(created.body.id);
  const prod = store.products.find((p) => p.id === prodId)!;
  prod.fileSizeBytes = 975 * 1024 * 1024;

  // Uploading a 200 MB replacement WITHOUT replacingProductId fails with 413
  const noReplace = checkSellerStorageQuotaInStore(store, seller, 200 * 1024 * 1024);
  assert.equal(noReplace.ok, false);
  if (!noReplace.ok) assert.equal(noReplace.status, 413);

  // Uploading a 200 MB replacement WITH replacingProductId succeeds
  const withReplace = checkSellerStorageQuotaInStore(store, seller, 200 * 1024 * 1024, prodId);
  assert.equal(withReplace.ok, true);

  // Topup credits -> billing summary includes earliest active batch expiresAt
  const inv = createCreditsTopupInvoiceInStore(store, seller.id, 10, false);
  confirmBillingInvoiceInStore(store, String((inv.body.invoice as { id: string }).id), seller.id);
  const billing = getVendorBillingSummaryInStore(store, seller.id);
  assert.ok(typeof billing.body.nextCreditExpiryAt === 'string');

  // Public stores showcase skips hidden stores and lists public ones
  const stores = listPublicStoresInStore(store);
  assert.ok(stores.length >= 1);
  assert.ok(stores.every((s) => s.slug && s.name));

  // Renaming store slug migrates and preserves storefront_builds draft and published HTML
  createStoreInStore(store, seller.id, {
    name: 'Quota Studio',
    slug: 'quotastudio',
    walletAddress: '0x742d35Cc6634C0532925a3b844Bc454e4438f44e',
  });
  const initialBuild = store.storeBuilds.get('quotastudio')!;
  initialBuild.docJson = JSON.stringify({ ...JSON.parse(initialBuild.docJson), customMarker: 'keep-me' });
  initialBuild.publishedHtml = '<html><body>Custom Published Html</body></html>';

  const renamed = createStoreInStore(store, seller.id, {
    name: 'Quota Studio V2',
    slug: 'quotav2',
    walletAddress: '0x742d35Cc6634C0532925a3b844Bc454e4438f44e',
  });
  assert.equal(renamed.status, 200);
  assert.equal(store.storeBuilds.has('quotastudio'), false);
  const migratedBuild = store.storeBuilds.get('quotav2')!;
  assert.ok(migratedBuild.docJson.includes('keep-me'));
  assert.equal(migratedBuild.publishedHtml, '<html><body>Custom Published Html</body></html>');
});

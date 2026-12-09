                const customSecNode = targetDoc.nodes[sectionId];
                if (customSecNode?.kind === 'freeform-section' && customSecNode.visible) {
                  const ffConfig = targetDoc.freeformSections?.[sectionId];
                  if (!ffConfig) return null;
                  return (
                    <section
                      key={sectionId}
                      id={sectionId}
                      data-testid={`canvas-section-${sectionId}`}
                      onClick={(e) => handleSelectableClick(sectionId, e, targetDoc)}
                      className={`relative mx-5 my-3 rounded-xl ${motionCls}`}
                    >
                      {renderSectionToolbar(sectionId, orderIdx)}
                      <FreeformSectionEditor
                        sectionId={sectionId}
                        section={ffConfig}
                        catalog={catalog}
                        locale={locale}
                        isSelected={!isPreview && selectedId === sectionId}
                        isPreview={isPreview}
                        showGuides={showGuides}
                        selectedElementId={selectedId === sectionId ? selectedFreeformElementId : null}
                        onSelectSection={() => {
                          if (!isPreview) onSelect(sectionId);
                        }}
                        onSelectElement={(elId) => {
                          onSelectFreeformElement?.(elId);
                        }}
                        onUpdateSection={(updater) => {
                          onUpdateDoc((prev) => {
                            const cur = prev.freeformSections?.[sectionId];
                            if (!cur) return prev;
                            return {
                              ...prev,
                              freeformSections: {
                                ...(prev.freeformSections ?? {}),
                                [sectionId]: updater(cur),
                              },
                            };
                          });
                        }}
                        onAddToCart={onAddToCart}
                        onNavigateLink={(href) => {
                          if (href.startsWith('#')) {
                            const targetEl = document.getElementById(href.slice(1));
                            if (targetEl) {
                              targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
                              return;
                            }
                          }
                          const normalized = href.replace(/^\//, '').toLowerCase();
                          const matchedPage = Object.values(targetDoc.pages ?? {}).find(
                            (p) =>
                              p.slug.toLowerCase() === normalized ||
                              p.id.toLowerCase() === normalized,
                          );
                          if (matchedPage) {
                            onPageChange(matchedPage.id);
                          }
                        }}
                      />
                    </section>
                  );
                }

                if (customSecNode?.kind === 'custom-plugin' && customSecNode.visible) {
                  const customPlugin = customSecNode.pluginId
                    ? pluginRegistry[customSecNode.pluginId]
                    : undefined;
                  return (
                    <section
                      key={sectionId}
                      id={sectionId}
                      data-testid={`canvas-section-${sectionId}`}
                      draggable={!isPreview && allowInlineAndHandles && !customSecNode.locked}
                      onDragStart={(e) => {
                        if (isPreview || !allowInlineAndHandles) return;
                        setDraggedSectionId(sectionId);
                        e.dataTransfer.setData('application/x-store-section', sectionId);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragEnd={() => {
                        setDraggedSectionId(null);
                        setDragOverSectionSlot(null);
                      }}
                      onClick={(e) => handleSelectableClick(sectionId, e, targetDoc)}
                      className={`relative mx-5 my-2 rounded-lg ${motionCls} ${
                        isPreview && highlightedSectionIds.includes(sectionId)
                          ? 'ring-2 ring-amber-400'
                          : !isPreview && selectedId === sectionId
                            ? 'ring-2 ring-blue-500'
                            : !isPreview
                              ? 'hover:ring-1 hover:ring-blue-400/50 cursor-pointer'
                              : ''
                      }`}
                    >
                      {renderSectionToolbar(sectionId, orderIdx)}
                      {customPlugin ? (
                        <PluginSandboxRenderer
                          plugin={customPlugin}
                          props={getEffectiveNodePluginProps(targetDoc, sectionId, customPlugin)}
                          onOpenIde={() => onOpenPluginIde(customPlugin.id, sectionId)}
                          onSelectNode={() => !isPreview && onSelect(sectionId)}
                        />
                      ) : (
                        <div className="p-4 rounded-lg border border-amber-400/40 bg-amber-50 text-xs text-amber-900">
                          Plugin "{customSecNode.pluginId}" not installed.
                        </div>
                      )}
                    </section>
                  );
                }

                return null;
              };

              return (
                <>
                  {activePageOrder.length === 0 && activePage !== 'home' && (
                    <div
                      data-testid="empty-custom-page-hint"
                      className="m-5 p-8 rounded-xl border-2 border-dashed border-zinc-300/70 text-center text-xs text-zinc-500 space-y-1"
                    >
                      <div className="font-semibold text-zinc-700">
                        {locale === 'ru'
                          ? 'Пустая страница — перетащите или добавьте любой блок слева'
                          : 'Blank page — click or drag any block from the Assets panel'}
                      </div>
                    </div>
                  )}
                  {activePageOrder.map((secId, idx) => {
                    const secEl = renderPageSection(secId, idx);
                    if (!secEl) return null;
                    return (
                      <React.Fragment key={secId}>
                        {renderSectionDropZone(idx)}
                        {secEl}
                      </React.Fragment>
                    );
                  })}
                  {renderSectionDropZone(activePageOrder.length)}
                </>
              );
            })()}
          </div>
        )}

        {/* 4. GLOBAL FOOTER */}
        {footerNode?.visible && (
          <footer
            onClick={(e) => handleSelectableClick('global-footer', e, targetDoc)}
            style={{ backgroundColor: surfaceBg, borderColor: borderCol, color: textMuted }}
            className={`border-t px-5 py-5 text-xs flex flex-wrap items-center justify-between gap-4 ${
              !isPreview && selectedId === 'global-footer'
                ? 'ring-2 ring-inset ring-violet-500'
                : !isPreview
                  ? 'hover:ring-1 hover:ring-inset hover:ring-violet-400/50 cursor-pointer'
                  : ''
            }`}
          >
            <div>
              <div style={{ color: textPrimary }} className="font-display font-bold text-sm">
                {targetDoc.header.brandName}
              </div>
              {editingInlineId === 'footer.copyright' && allowInlineAndHandles ? (
                <input
                  type="text"
                  autoFocus
                  value={inlineDraft}
                  onChange={(e) => setInlineDraft(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  onBlur={() => commitInlineEdit('footer.copyright', inlineDraft)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitInlineEdit('footer.copyright', inlineDraft);
                    if (e.key === 'Escape') setEditingInlineId(null);
                  }}
                  className="mt-1 bg-white text-zinc-950 border border-blue-500 rounded px-2 py-0.5 text-xs w-64 focus:outline-none"
                />
              ) : (
                <p
                  data-testid="footer-copyright-text"
                  onDoubleClick={(e) =>
                    allowInlineAndHandles && startInlineEdit('footer.copyright', targetDoc.footer.copyright, e)
                  }
                  title={!isPreview ? tr(locale, 'inlineEditHint') : undefined}
                  style={{ color: textMuted }}
                  className="mt-1"
                >
                  {targetDoc.footer.copyright}
                </p>
              )}
            </div>
            {targetDoc.footer.showNewsletter && (
              <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                <input
                  type="email"
                  placeholder={locale === 'ru' ? 'Email для релизов...' : 'Release alerts email...'}
                  aria-label="Newsletter email"
                  style={{ backgroundColor: canvasBg, borderColor: borderCol, color: textPrimary }}
                  className="px-3 py-1.5 rounded-md border text-xs w-40"
                />
                <button
                  type="button"
                  style={{
                    backgroundColor: targetDoc.themeTokens.primaryAction,
                    color: targetDoc.themeTokens.primaryActionText || '#FFFFFF',
                  }}
                  className="px-3 py-1.5 rounded-md font-medium text-xs"
                >
                  {locale === 'ru' ? 'Подписка' : 'Join'}
                </button>
              </div>
            )}
          </footer>
        )}

        {/* 5. SLIDE-OUT CART DRAWER (Global Component) */}
        {showCartDrawerOverlay && (
          <div
            role="dialog"
            aria-label="Shopping Bag Drawer"
            onClick={(e) => e.stopPropagation()}
            className="absolute top-0 right-0 w-80 max-w-full h-[580px] max-h-full bg-white border-l border-b border-zinc-200 rounded-bl-xl shadow-2xl z-40 flex flex-col"
          >
            <div className="px-4 py-3 border-b border-zinc-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-zinc-900" />
                <span className="font-semibold text-sm text-zinc-950">
                  {targetDoc.cartDrawer.title} ({cartSummary.itemCount})
                </span>
              </div>
              <button
                type="button"
                aria-label="Close bag drawer"
                onClick={() => {
                  onSetCartOpen(false);
                  if (!isPreview && selectedId === 'global-cart-drawer') {
                    onSelect('page-grid');
                  }
                }}
                className="p-1 rounded hover:bg-zinc-100 text-zinc-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-4 py-2 bg-emerald-50 border-b border-emerald-100 text-xs flex items-center justify-between text-emerald-800">
              <span className="flex items-center gap-1.5 font-medium">
                <Zap className="w-3.5 h-3.5 text-emerald-600" />
                <span>{locale === 'ru' ? 'Мгновенная цифровая выдача' : 'Instant Digital Delivery'}</span>
              </span>
              <span className="font-mono text-[11px] font-semibold">$0.00</span>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {checkoutDone ? (
                <div className="py-10 text-center space-y-2">
                  <CheckCircle2 className="w-9 h-9 text-emerald-600 mx-auto" />
                  <div className="text-sm font-semibold text-zinc-900">
                    {locale === 'ru' ? 'Заказ #1048 подтверждён' : 'Order #1048 Confirmed'}
                  </div>
                  <p className="text-xs text-zinc-500">
                    {locale === 'ru'
                      ? 'Тестовое оформление заказа в режиме Превью прошло успешно.'
                      : 'Simulated checkout flow succeeded inside Store Engine Preview.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setCheckoutDone(false)}
                    className="mt-2 px-3 py-1.5 text-xs font-medium bg-zinc-900 text-white rounded-md"
                  >
                    {locale === 'ru' ? 'Продолжить тест' : 'Continue Testing'}
                  </button>
                </div>
              ) : cart.length === 0 ? (
                <div className="py-8 text-center text-xs text-zinc-500">
                  {locale === 'ru'
                    ? 'Корзина пуста. Нажмите кнопку покупки на любой карточке в режиме Превью.'
                    : 'Your cart is empty. Click a product action button in Preview mode.'}
                </div>
              ) : (
                cart.map((item) => {
                  const sku = getSkuById(item.skuId, catalog);
                  const variant = sku.variants?.find((v) => v.id === item.variantId);
                  const unitPrice = sku.price + (variant?.priceDelta ?? 0);
                  return (
                    <div
                      key={`${item.skuId}-${item.size}-${item.variantId ?? 'base'}`}
                      className="flex gap-3 pb-3 border-b border-zinc-100"
                    >
                      <div className="w-14 h-14 rounded bg-zinc-100 flex items-center justify-center p-1 shrink-0">
                        <ProductIllustration artworkId={variant?.artworkId ?? sku.artworkId} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-semibold text-zinc-900 truncate">
                          {sku.title}
                        </div>
                        <div className="text-[11px] text-zinc-500 font-mono">
                          {variant ? `${variant.name} · ` : ''}{item.size} · ${unitPrice.toFixed(2)}
                        </div>
                        <div className="mt-1.5 flex items-center justify-between">
                          <div className="inline-flex items-center border border-zinc-200 rounded">
                            <button
                              type="button"
                              aria-label={`Decrease quantity for ${sku.title}`}
                              onClick={() =>
                                onUpdateCartQty(item.skuId, item.size, -1, item.variantId)
                              }
                              className="p-1 text-zinc-600 hover:bg-zinc-100"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="px-2 text-xs font-mono tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label={`Increase quantity for ${sku.title}`}
                              onClick={() =>
                                onUpdateCartQty(item.skuId, item.size, 1, item.variantId)
                              }
                              className="p-1 text-zinc-600 hover:bg-zinc-100"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              onRemoveCartItem(item.skuId, item.size, item.variantId)
                            }
                            className="text-[11px] text-zinc-400 hover:text-rose-600"
                          >
                            {locale === 'ru' ? 'Удалить' : 'Remove'}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}

              {targetDoc.cartDrawer.showCrossSell && !checkoutDone && crossSells.length > 0 && (
                <div className="pt-2 border-t border-zinc-100">
                  <div className="text-[11px] font-semibold text-zinc-800 mb-2 flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-blue-600" />
                    <span>{locale === 'ru' ? 'Рекомендуемые дополнения' : 'Recommended Add-Ons'}</span>
                  </div>
                  <div className="space-y-1.5">
                    {crossSells.map((cs) => (
                      <div
                        key={cs.id}
                        className="flex items-center justify-between gap-2 p-1.5 rounded bg-zinc-50 border border-zinc-200/70"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-9 h-9 rounded bg-white border border-zinc-200 flex items-center justify-center p-0.5 shrink-0">
                            <ProductIllustration artworkId={cs.artworkId} />
                          </div>
                          <div className="min-w-0">
                            <div className="text-[11px] font-medium text-zinc-900 truncate">
                              {cs.title}
                            </div>
                            <div className="text-[10px] font-mono text-zinc-500">
                              ${cs.price.toFixed(2)}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onAddToCart(cs, cs.sizes[0])}
                          className="px-2 py-1 rounded bg-zinc-900 hover:bg-zinc-800 text-white text-[10px] font-semibold shrink-0"
                        >
                          {locale === 'ru' ? '+ Добавить' : '+ Add'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {cart.length > 0 && !checkoutDone && (
              <div className="p-3.5 border-t border-zinc-200 bg-zinc-50 space-y-2.5">
                {targetDoc.cartDrawer.enablePromoCode && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      applyPromoCode(promoCodeInput);
                    }}
                    className="flex gap-1.5"
                  >
                    <input
                      type="text"
                      value={promoCodeInput}
                      onChange={(e) => setPromoCodeInput(e.target.value)}
                      placeholder={locale === 'ru' ? 'Промокод (DIGITAL15)' : 'Promo (DIGITAL15)'}
                      aria-label="Promo code"
                      className="flex-1 px-2.5 py-1 rounded border border-zinc-300 bg-white text-xs text-zinc-900 placeholder:text-zinc-400"
                    />
                    <button
                      type="submit"
                      className="px-2.5 py-1 rounded bg-zinc-200 hover:bg-zinc-300 text-zinc-900 text-xs font-medium"
                    >
                      {locale === 'ru' ? 'Применить' : 'Apply'}
                    </button>
                  </form>
                )}

                {cartSummary.appliedPromoLabel && (
                  <div className="flex items-center justify-between text-[11px] text-emerald-700 font-medium">
                    <span>{cartSummary.appliedPromoLabel}</span>
                    <span className="font-mono tabular-nums">
                      -${cartSummary.discountAmount.toFixed(2)}
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between text-sm">
                  <span className="text-zinc-600">{locale === 'ru' ? 'Итого' : 'Total'}</span>
                  <span className="font-bold font-mono tabular-nums text-zinc-950">
                    ${cartSummary.finalTotal.toFixed(2)}
                  </span>
                </div>
                <button
                  type="button"
                  style={{ backgroundColor: targetDoc.cartDrawer.accentColor }}
                  onClick={() => {
                    onSetCartOpen(false);
                    onPageChange('checkout');
                  }}
                  className="w-full py-2 rounded-md text-xs font-semibold text-white hover:opacity-95"
                >
                  {targetDoc.cartDrawer.checkoutLabel}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
      </StoreSdkProvider>
    );
  };

  const snapA = snapshots.find((s) => s.id === abSnapshotAId) ?? snapshots[0];
  const snapB = snapshots.find((s) => s.id === abSnapshotBId) ?? snapshots[1] ?? snapshots[0];

  const docA = snapA?.doc ?? doc;
  const docB = snapB?.doc ?? doc;
  const estAtcLive = computeEstimatedStorefrontAtc(doc, catalog);
  const estAtcA = computeEstimatedStorefrontAtc(docA, catalog);
  const estAtcB = computeEstimatedStorefrontAtc(docB, catalog);
  const estAtcDelta = Number((estAtcB - estAtcA).toFixed(1));

  const frameWidthLabel = splitView
    ? splitMode === 'ab'
      ? 'A/B Split'
      : 'Split · Desktop + 390px'
    : breakpoint === 'desktop'
      ? 'Fluid · 100%'
      : breakpoint === 'tablet'
        ? '768px'
        : '390px';

  return (
    <main className="flex-1 flex flex-col min-w-0 bg-[#0D0F13] relative overflow-hidden">
      <div className="h-9 bg-[#14171D] border-b border-white/[0.08] px-3 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          {(
            [
              { id: 'home', label: tr(locale, 'pageHome'), icon: Home, nodeTarget: 'page-grid' },
              { id: 'pdp', label: tr(locale, 'pagePdp'), icon: FileText, nodeTarget: 'pdp-template' },
              { id: 'checkout', label: tr(locale, 'pageCheckout'), icon: CreditCard, nodeTarget: 'checkout-template' },
            ] as const
          ).map(({ id, label, icon: Icon, nodeTarget }) => {
            const active = activePage === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  onPageChange(id);
                  if (id === 'checkout') onSetCartOpen(false);
                  if (!isPreview) onSelect(nodeTarget);
                }}
                className={`px-2.5 py-1.5 rounded-t text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#0D0F13] border-t-2 border-t-blue-500 border-x border-white/[0.08] text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Icon className="w-3 h-3" />
                <span>{label}</span>
              </button>
            );
          })}

          <span className="font-mono text-[10px] text-zinc-500 tabular-nums px-1.5 hidden md:inline">
            {frameWidthLabel}
          </span>

          {activeSpacingBadge && (
            <span className="px-2 py-0.5 rounded bg-blue-600 text-white font-mono text-[10px]">
              {activeSpacingBadge}
            </span>
          )}

          {isHeatmap && (
            <div className="flex items-center gap-2 px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/25 text-[10px] text-amber-200 whitespace-nowrap">
              <Flame className="w-3 h-3 text-amber-400" />
              <span>High ≥14% · Warm 9–13% · Low &lt;9%</span>
            </div>
          )}
          {isPreview && (
            <div className="px-2 py-0.5 rounded bg-blue-500/15 border border-blue-500/30 text-[10px] text-blue-300 font-medium whitespace-nowrap hidden lg:block">
              {tr(locale, 'previewHintBanner')}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[10px] font-mono text-emerald-400 tabular-nums hidden sm:inline">
            {tr(locale, 'estAtc')}: {estAtcLive}%
          </span>
          <span className="text-[11px] text-zinc-500 font-mono tabular-nums hidden sm:inline">
            {Math.round(zoom * 100)}%
          </span>
        </div>
      </div>

      <div
        className="flex-1 overflow-auto ide-canvas-bg p-5 pb-24"
        onClick={() => {
          if (!isPreview && activePage === 'home') onSelect('page-grid');
        }}
      >
        {splitView ? (
          splitMode === 'ab' ? (
            <div className="space-y-3 mx-auto">
              <div className="flex items-center justify-center gap-3 text-xs">
                <span className="font-mono text-zinc-400">
                  {tr(locale, 'abCompareLabel')} ({tr(locale, 'estAtc')}):
                </span>
                <span
                  className={`font-mono font-semibold tabular-nums px-2 py-0.5 rounded ${
                    estAtcDelta >= 0
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                  }`}
                >
                  {estAtcDelta >= 0 ? `+${estAtcDelta}%` : `${estAtcDelta}%`} vs {snapA?.name}
                </span>
              </div>

              <div className="flex items-start justify-center gap-4 mx-auto">
                <div className="space-y-2 w-[426px] shrink-0 overflow-hidden">
                  <div className="flex items-center justify-between gap-2 bg-[#14171D] border border-white/[0.08] rounded px-2.5 py-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[10px] font-mono text-zinc-400">{tr(locale, 'snapshotA')}:</span>
                      <select
                        value={abSnapshotAId}
                        onChange={(e) => onAbSnapshotAChange(e.target.value)}
                        aria-label="Select Snapshot A"
                        className="bg-[#0D0F13] border border-white/10 rounded px-1.5 py-0.5 text-xs text-zinc-100 max-w-[160px]"
                      >
                        {snapshots.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <span className="text-[11px] font-mono font-semibold text-zinc-200 tabular-nums">
                      {tr(locale, 'estAtc')}: {estAtcA}%
                    </span>
                  </div>
                  {renderStorefrontFrame(docA, 'desktop', false, false)}
                </div>

                <div className="space-y-2 w-[426px] shrink-0 overflow-hidden">
                  <div className="flex items-center justify-between gap-2 bg-[#14171D] border border-blue-500/30 rounded px-2.5 py-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[10px] font-mono text-blue-300">{tr(locale, 'snapshotB')}:</span>
                      <select
                        value={abSnapshotBId}
                        onChange={(e) => onAbSnapshotBChange(e.target.value)}
                        aria-label="Select Snapshot B"
                        className="bg-[#0D0F13] border border-white/10 rounded px-1.5 py-0.5 text-xs text-zinc-100 max-w-[160px]"
                      >
                        {snapshots.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <span className="text-[11px] font-mono font-semibold text-emerald-300 tabular-nums">
                      {tr(locale, 'estAtc')}: {estAtcB}%
                    </span>
                  </div>
                  {renderStorefrontFrame(docB, 'desktop', true, false)}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-start justify-center gap-4 mx-auto">
              <div className="space-y-1.5 flex-1 min-w-0 max-w-[520px]">
                <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
                  <span>Desktop Frame (Fluid)</span>
                  <span className="text-emerald-400 tabular-nums">
                    {tr(locale, 'estAtc')}: {estAtcLive}%
                  </span>
                </div>
                {renderStorefrontFrame(doc, 'desktop', false, true)}
              </div>
              <div className="space-y-1.5 w-[312px] shrink-0 overflow-hidden">
                <div className="flex items-center justify-between text-[11px] font-mono text-blue-400">
                  <span>Mobile Frame (390px)</span>
                  <span className="text-emerald-400 tabular-nums">
                    {tr(locale, 'estAtc')}: {estAtcLive}%
                  </span>
                </div>
                {renderStorefrontFrame(doc, 'mobile', true, false)}
              </div>
            </div>
          )
        ) : (
          renderStorefrontFrame(doc, breakpoint, false, true)
        )}
      </div>

      <div
        role="toolbar"
        aria-label="Canvas controls"
        className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-[#161A22]/95 border border-white/12 rounded-full px-3 py-1.5 shadow-2xl flex items-center gap-1.5 z-30"
      >
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          title="Undo (Cmd+Z)"
          aria-label="Undo"
          className="p-1.5 rounded-full text-zinc-300 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          title="Redo (Cmd+Shift+Z)"
          aria-label="Redo"
          className="p-1.5 rounded-full text-zinc-300 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>

        <span className="w-px h-4 bg-white/12 mx-1" />

        <button
          type="button"
          onClick={() => onZoomChange(Math.max(0.6, Number((zoom - 0.1).toFixed(2))))}
          aria-label="Zoom out"
          className="p-1.5 rounded-full text-zinc-300 hover:text-white hover:bg-white/10"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onZoomChange(1)}
          title="Reset zoom to 100%"
          className="px-2 py-0.5 rounded text-[11px] font-mono tabular-nums text-zinc-200 hover:bg-white/10"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          onClick={() => onZoomChange(Math.min(1.4, Number((zoom + 0.1).toFixed(2))))}
          aria-label="Zoom in"
          className="p-1.5 rounded-full text-zinc-300 hover:text-white hover:bg-white/10"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>

        <span className="w-px h-4 bg-white/12 mx-1" />

        <button
          type="button"
          onClick={onToggleGuides}
          aria-pressed={showGuides}
          title="Toggle spacing rulers & guides"
          aria-label="Toggle spacing guides"
          className={`px-2 py-1 rounded-full text-[11px] font-medium flex items-center gap-1 transition-colors ${
            showGuides
              ? 'bg-blue-600/30 text-blue-300 border border-blue-500/40'
              : 'text-zinc-400 hover:text-white hover:bg-white/10'
          }`}
        >
          <Ruler className="w-3 h-3" />
          <span>{tr(locale, 'guides')}</span>
        </button>
      </div>
    </main>
  );
};

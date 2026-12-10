import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Palette, Rocket, Sparkles, Type, X } from 'lucide-react';
import { Locale } from '../engine/types';
import { tr } from '../i18n/translations';

interface OnboardingTourProps {
  open: boolean;
  locale: Locale;
  onFinish: () => void;
}

export const OnboardingTour: React.FC<OnboardingTourProps> = ({ open, locale, onFinish }) => {
  const [stepIndex, setStepIndex] = useState(0);

  if (!open) return null;

  const steps =
    locale === 'ru'
      ? [
          {
            title: '1. Редактируйте текст прямо на холсте',
            body: 'Сделайте двойной клик по любому заголовку Hero или тексту в Zero Block, чтобы изменить его на месте — и примените кнопку «Типограф (¶)» для аккуратных неразрывных пробелов.',
            icon: Type,
            position: 'bottom-16 inset-x-3 mx-auto lg:bottom-auto lg:inset-x-auto lg:mx-0 lg:top-28 lg:left-1/2 lg:-translate-x-1/2',
          },
          {
            title: '2. Переключайте дизайн карточки в 1 клик',
            body: 'Выделите любую карточку товара, чтобы в правой панели выбрать один из 4 готовых пресетов (Minimal, Market, Quick Buy, Editorial) или привязать другой цифровой товар.',
            icon: Sparkles,
            position: 'bottom-16 inset-x-3 mx-auto lg:bottom-auto lg:inset-x-auto lg:mx-0 lg:top-36 lg:right-[310px]',
          },
          {
            title: '3. Глобальные цвета и дизайн-системы',
            body: 'Во вкладке «Стили» слева можно мгновенно сменить палитру, скругление углов и анимацию для всех секций, кнопок и карточек сразу.',
            icon: Palette,
            position: 'bottom-16 inset-x-3 mx-auto lg:bottom-auto lg:inset-x-auto lg:mx-0 lg:top-44 lg:left-[272px]',
          },
          {
            title: '4. Опубликуйте витрину на ZenxusBay',
            body: 'Нажмите «Опубликовать» в верхнем правом углу, чтобы обновить живую витрину (/s/ваш-slug), подключить домен и принимать криптоплатежи NOWPayments.',
            icon: Rocket,
            position: 'bottom-16 inset-x-3 mx-auto lg:bottom-auto lg:inset-x-auto lg:mx-0 lg:top-16 lg:right-4',
          },
        ]
      : [
          {
            title: '1. Edit Any Headline Inline on Canvas',
            body: 'Double-click any Hero headline, announcement strip, or Zero Block text directly on the canvas to rewrite it—and click Typograf (¶) for instant non-breaking spacing.',
            icon: Type,
            position: 'bottom-16 inset-x-3 mx-auto lg:bottom-auto lg:inset-x-auto lg:mx-0 lg:top-28 lg:left-1/2 lg:-translate-x-1/2',
          },
          {
            title: '2. Switch Card Design in One Click',
            body: 'Select any product card to switch between 4 ready-made Card Designs (Minimal, Market, Quick Buy, Editorial) or rebind a live digital SKU.',
            icon: Sparkles,
            position: 'bottom-16 inset-x-3 mx-auto lg:bottom-auto lg:inset-x-auto lg:mx-0 lg:top-36 lg:right-[310px]',
          },
          {
            title: '3. Global Design Tokens & Presets',
            body: 'Open the Styles tab on the left to swap the entire color system, corner radius, and motion preset across every section at once.',
            icon: Palette,
            position: 'bottom-16 inset-x-3 mx-auto lg:bottom-auto lg:inset-x-auto lg:mx-0 lg:top-44 lg:left-[272px]',
          },
          {
            title: '4. Publish to Live Storefront',
            body: 'Click Publish in the top-right to deploy your storefront HTML (/s/your-slug), connect a custom domain, and accept NOWPayments crypto checkouts.',
            icon: Rocket,
            position: 'bottom-16 inset-x-3 mx-auto lg:bottom-auto lg:inset-x-auto lg:mx-0 lg:top-16 lg:right-4',
          },
        ];

  const current = steps[stepIndex] ?? steps[0];
  const Icon = current.icon;

  return (
    <div
      data-testid="onboarding-tour-coachmark"
      role="dialog"
      aria-label="Quick Start Tour"
      className={`fixed z-50 w-auto max-w-sm lg:w-80 bg-[#161920]/95 backdrop-blur-md border border-blue-500/40 rounded-xl shadow-[0_20px_60px_rgba(0,0,0,0.6)] p-4 text-zinc-100 ${current.position}`}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-blue-600/20 border border-blue-500/35 flex items-center justify-center text-blue-300 shrink-0">
            <Icon className="w-4 h-4" />
          </div>
          <h3 className="text-xs font-semibold text-white leading-snug">{current.title}</h3>
        </div>
        <button
          type="button"
          onClick={onFinish}
          aria-label="Skip tour"
          className="p-1 rounded text-zinc-400 hover:text-white hover:bg-white/10"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <p className="text-[11px] text-zinc-300 leading-relaxed mb-3">{current.body}</p>

      <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.08]">
        <div className="flex items-center gap-1">
          {steps.map((_, idx) => (
            <span
              key={idx}
              className={`h-1.5 rounded-full transition-all ${
                idx === stepIndex ? 'w-4 bg-blue-500' : 'w-1.5 bg-zinc-700'
              }`}
            />
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          {stepIndex > 0 ? (
            <button
              type="button"
              onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              className="px-2 py-1 rounded border border-white/10 text-[11px] text-zinc-300 hover:bg-white/5 flex items-center gap-1"
            >
              <ArrowLeft className="w-3 h-3" />
              <span>{tr(locale, 'onboardingBack')}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onFinish}
              className="px-2 py-1 rounded text-[11px] text-zinc-400 hover:text-zinc-200"
            >
              {tr(locale, 'onboardingSkip')}
            </button>
          )}

          {stepIndex < steps.length - 1 ? (
            <button
              type="button"
              data-testid="onboarding-next-btn"
              onClick={() => setStepIndex((i) => Math.min(steps.length - 1, i + 1))}
              className="px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold flex items-center gap-1"
            >
              <span>{tr(locale, 'onboardingNext')}</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          ) : (
            <button
              type="button"
              data-testid="onboarding-done-btn"
              onClick={onFinish}
              className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold flex items-center gap-1"
            >
              <Check className="w-3 h-3" />
              <span>{tr(locale, 'onboardingDone')}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

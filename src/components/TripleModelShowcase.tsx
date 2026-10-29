import React, { useState } from 'react';
import { Zap, Compass, Layers, ArrowLeft, ArrowRight, CheckCircle2, ChevronDown, ChevronUp } from 'lucide-react';
import { PromptModeId } from '../utils/promptEngine';

interface TripleModelShowcaseProps {
  uiLang: 'fa' | 'en';
  selectedMode: PromptModeId;
  onSelectModeAndExample: (mode: PromptModeId, sampleInput: string) => void;
}

export const TripleModelShowcase: React.FC<TripleModelShowcaseProps> = ({
  uiLang,
  selectedMode,
  onSelectModeAndExample,
}) => {
  const isFa = uiLang === 'fa';
  const [expanded, setExpanded] = useState(true);

  const sampleRawFa = 'محاسبه سود و زیان ماهانه فروشگاه';
  const sampleRawEn = 'Calculate monthly store profit and loss';

  const tiers: {
    id: PromptModeId;
    badgeFa: string;
    badgeEn: string;
    titleFa: string;
    titleEn: string;
    descFa: string;
    descEn: string;
    transformedFa: string;
    transformedEn: string;
    icon: React.ReactNode;
    accentBg: string;
    accentText: string;
  }[] = [
    {
      id: 'fast',
      badgeFa: '۱ توکن • فوق‌سریع',
      badgeEn: '1 Token • Instant',
      titleFa: 'مدل ۱: سریع (Fast)',
      titleEn: 'Model 1: Fast',
      descFa: 'حذف حاشیه‌ها و تبدیل فوری به دستور مستقیم و آماده کپی با حداقل مصرف توکن.',
      descEn: 'Zero filler. Converts raw input into a direct, high-signal prompt immediately.',
      transformedFa:
        'Act as a Senior Excel Specialist. Provide exact copy-ready formulas (SUMIFS, Net Margin %) and a 4-column table to calculate monthly store revenue, expenses, and net profit.',
      transformedEn:
        'Act as a Senior Excel Specialist. Provide exact copy-ready formulas (SUMIFS, Net Margin %) and a 4-column table to calculate monthly store revenue, expenses, and net profit.',
      icon: <Zap className="w-4 h-4" />,
      accentBg: 'bg-[#E8F0FE] dark:bg-blue-950/60',
      accentText: 'text-[#1A73E8] dark:text-blue-400',
    },
    {
      id: 'interactive',
      badgeFa: '۳ توکن • شخصی‌سازی هوشمند',
      badgeEn: '3 Tokens • Tailored Q&A',
      titleFa: 'مدل ۲: تعاملی (Interactive)',
      titleEn: 'Model 2: Interactive',
      descFa: 'ابتدا ۲ سوال هدفمند درباره ابزار و جزئیات می‌پرسد و سپس پرامپت دقیق می‌سازد.',
      descEn: 'Asks 2 clarifying questions first (tool & depth) to tailor the exact prompt.',
      transformedFa:
        'پرسش ۱: اکسل یا گوگل شیت؟ [اکسل] | پرسش ۲: نوع خروجی؟ [داشبورد + نمودار]\n← خروجی: پرامپت ساختاریافته ویژه Microsoft Excel به همراه فرمول XLOOKUP و راهنمای ساخت نمودار ستونی خودکار.',
      transformedEn:
        'Q1: Excel or Sheets? [Excel] | Q2: Output depth? [Dashboard + Chart]\n→ Output: Structured Microsoft Excel prompt with dynamic XLOOKUP formulas and automated KPI chart setup.',
      icon: <Compass className="w-4 h-4" />,
      accentBg: 'bg-[#FEF7E0] dark:bg-amber-950/60',
      accentText: 'text-[#B06000] dark:text-amber-400',
    },
    {
      id: 'advanced',
      badgeFa: '۸ توکن • معماری ایجنت',
      badgeEn: '8 Tokens • Agentic',
      titleFa: 'مدل ۳: ایجنت (Agentic)',
      titleEn: 'Model 3: Agentic',
      descFa: 'ساخت سیستم‌پرامپت چندمرحله‌ای شامل نقش ارشد، قوانین اعتبارسنجی و قالب خروجی استاندارد.',
      descEn: 'Multi-step autonomous agent prompt with persona, validation rules, and output schema.',
      transformedFa:
        '[Role: CFO & Financial Modeler] → [Step 1: Data Schema & COGS Breakdown] → [Step 2: Automated Formulas & Error Guards (IFERROR)] → [Step 3: Executive P&L Dashboard & Sensitivity Analysis].',
      transformedEn:
        '[Role: CFO & Financial Modeler] → [Step 1: Data Schema & COGS Breakdown] → [Step 2: Automated Formulas & Error Guards (IFERROR)] → [Step 3: Executive P&L Dashboard & Sensitivity Analysis].',
      icon: <Layers className="w-4 h-4" />,
      accentBg: 'bg-[#E6F4EA] dark:bg-emerald-950/60',
      accentText: 'text-[#1E8E3E] dark:text-emerald-400',
    },
  ];

  return (
    <section
      aria-label={
        isFa
          ? 'مقایسه نحوه عملکرد ۳ مدل مهندسی پرامپت'
          : 'Triple Model Transformation Showcase'
      }
      className="mt-6 bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-5 sm:p-6 transition-all"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-sm sm:text-base font-bold text-[#1F1F1F] dark:text-white">
              {isFa
                ? 'مقایسه خروجی ۳ مدل پلتفرم بر روی یک درخواست ساده'
                : 'How the 3 Models Transform a Simple Request'}
            </h2>
            <span className="px-2.5 py-0.5 rounded-full bg-[#F1F3F4] dark:bg-gray-800 text-[11px] font-semibold text-[#5F6368] dark:text-gray-300">
              {isFa
                ? `ورودی نمونه: «${sampleRawFa}»`
                : `Sample Input: "${sampleRawEn}"`}
            </span>
          </div>
          <p className="text-xs text-[#5F6368] dark:text-gray-400 mt-1">
            {isFa
              ? 'ببینید یک خواسته کوتاه چگونه در هر یک از ۳ سطح «سریع»، «تعاملی» و «ایجنت» بهینه‌سازی می‌شود:'
              : 'See how a single raw idea transforms across Fast, Interactive, and Agentic tiers:'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs font-semibold text-[#5F6368] dark:text-gray-300 hover:text-[#1F1F1F] dark:hover:text-white cursor-pointer"
        >
          <span>
            {expanded
              ? isFa
                ? 'جمع کردن راهنما'
                : 'Hide Comparison'
              : isFa
              ? 'مشاهده مقایسه ۳ مدل'
              : 'Show 3-Model Showcase'}
          </span>
          {expanded ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {expanded && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4 pt-4 border-t border-[#F1F3F4] dark:border-gray-800">
          {tiers.map((tier) => {
            const isActive = selectedMode === tier.id;
            return (
              <div
                key={tier.id}
                className={`rounded-2xl p-4 flex flex-col justify-between border transition-all ${
                  isActive
                    ? 'bg-[#F8FAFD] dark:bg-gray-800/90 border-[#1A73E8] dark:border-blue-500 ring-1 ring-[#1A73E8]/30'
                    : 'bg-[#F8FAFD]/70 dark:bg-gray-800/50 border-[#E2E8F0] dark:border-gray-700'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${tier.accentBg} ${tier.accentText}`}
                    >
                      {tier.icon}
                      <span>{isFa ? tier.badgeFa : tier.badgeEn}</span>
                    </span>
                    {isActive && (
                      <CheckCircle2 className="w-4 h-4 text-[#1A73E8] dark:text-blue-400 shrink-0" />
                    )}
                  </div>

                  <h3 className="font-display text-sm font-bold text-[#1F1F1F] dark:text-white">
                    {isFa ? tier.titleFa : tier.titleEn}
                  </h3>
                  <p className="text-[11px] text-[#5F6368] dark:text-gray-400 mt-1 leading-relaxed">
                    {isFa ? tier.descFa : tier.descEn}
                  </p>

                  <div
                    dir={tier.id === 'interactive' && isFa ? 'rtl' : 'ltr'}
                    className={`mt-3 p-3 rounded-xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-[11px] font-mono text-[#1F1F1F] dark:text-gray-200 leading-relaxed whitespace-pre-wrap ${
                      tier.id === 'interactive' && isFa
                        ? 'text-right font-[Vazirmatn]'
                        : 'text-left'
                    }`}
                  >
                    {isFa ? tier.transformedFa : tier.transformedEn}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onSelectModeAndExample(
                      tier.id,
                      isFa ? sampleRawFa : sampleRawEn
                    )
                  }
                  className={`mt-3.5 w-full py-2 px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#1A73E8] text-white'
                      : 'bg-white dark:bg-gray-900 hover:bg-[#E8F0FE] dark:hover:bg-gray-700 border border-[#E2E8F0] dark:border-gray-700 text-[#1A73E8] dark:text-blue-400'
                  }`}
                >
                  <span>
                    {isActive
                      ? isFa
                        ? 'مدل انتخاب‌شده فعلی'
                        : 'Currently Selected'
                      : isFa
                      ? 'انتخاب و تست این مدل'
                      : 'Select & Try This Model'}
                  </span>
                  {!isActive &&
                    (isFa ? (
                      <ArrowLeft className="w-3.5 h-3.5" />
                    ) : (
                      <ArrowRight className="w-3.5 h-3.5" />
                    ))}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};

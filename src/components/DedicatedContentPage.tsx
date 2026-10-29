import React, { useState } from 'react';
import {
  BookOpen,
  Scale,
  ShieldCheck,
  HelpCircle,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  CheckCircle2,
  ChevronDown,
  Lock,
  Layers,
  Zap,
  Compass,
  MessageSquare,
} from 'lucide-react';

export type DedicatedPageId = 'guide' | 'terms' | 'privacy' | 'faq';

interface DedicatedContentPageProps {
  pageId: DedicatedPageId;
  uiLang: 'fa' | 'en';
  adminEmail: string;
  onBackToStudio: () => void;
  onNavigatePage: (page: DedicatedPageId) => void;
  onGoToPricing: () => void;
}

export const DedicatedContentPage: React.FC<DedicatedContentPageProps> = ({
  pageId,
  uiLang,
  adminEmail,
  onBackToStudio,
  onNavigatePage,
  onGoToPricing,
}) => {
  const isFa = uiLang === 'fa';
  const [openFaqIndex, setOpenFaqIndex] = useState<number>(0);

  const pageTabs: {
    id: DedicatedPageId;
    path: string;
    labelFa: string;
    labelEn: string;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'guide',
      path: '/guide',
      labelFa: 'راهنمای مهندسی پرامپت',
      labelEn: 'Prompt Engineering Guide',
      icon: <BookOpen className="w-4 h-4" />,
    },
    {
      id: 'faq',
      path: '/faq',
      labelFa: 'سوالات متداول',
      labelEn: 'Frequently Asked Questions',
      icon: <HelpCircle className="w-4 h-4" />,
    },
    {
      id: 'terms',
      path: '/terms',
      labelFa: 'قوانین و شرایط استفاده',
      labelEn: 'Terms of Service',
      icon: <Scale className="w-4 h-4" />,
    },
    {
      id: 'privacy',
      path: '/privacy',
      labelFa: 'حریم خصوصی',
      labelEn: 'Privacy Policy',
      icon: <ShieldCheck className="w-4 h-4" />,
    },
  ];

  const heroMeta: Record<
    DedicatedPageId,
    {
      badgeFa: string;
      badgeEn: string;
      titleFa: string;
      titleEn: string;
      subtitleFa: string;
      subtitleEn: string;
      gradientClass: string;
      accentColor: string;
    }
  > = {
    guide: {
      badgeFa: 'مستندات آموزشی • نسخه ۲۰۲۶',
      badgeEn: 'Educational Documentation • 2026 Edition',
      titleFa: 'راهنمای جامع مهندسی پرامپت در Promptron',
      titleEn: 'Complete Guide to Prompt Engineering in Promptron',
      subtitleFa:
        'چگونه ایده‌های کوتاه و روزمره خود را با کمترین مصرف توکن به دستورات ساختارمند و دقیق برای ChatGPT، Gemini و Claude تبدیل کنید.',
      subtitleEn:
        'Learn how to transform brief everyday ideas into structured, high-precision instructions for ChatGPT, Gemini, and Claude.',
      gradientClass: 'from-[#E8F0FE] via-[#F8FAFD] to-white',
      accentColor: 'text-[#1A73E8]',
    },
    terms: {
      badgeFa: 'چارچوب حقوقی و توافق‌نامه کاربری',
      badgeEn: 'Legal Framework & User Agreement',
      titleFa: 'قوانین و شرایط استفاده از پلتفرم Promptron',
      titleEn: 'Terms of Service & Subscription Policy',
      subtitleFa:
        'ضوابط شفاف عضویت، نحوه محاسبه توکن‌ها، فرآیند تایید فیش‌های واریزی و حقوق کاربران در استفاده از خدمات پلتفرم.',
      subtitleEn:
        'Transparent guidelines governing account registration, token allocation, receipt verification, and user rights.',
      gradientClass: 'from-[#FEF7E0] via-[#F8FAFD] to-white',
      accentColor: 'text-[#B06000]',
    },
    privacy: {
      badgeFa: 'حفاظت از داده‌ها و امنیت اطلاعات',
      badgeEn: 'Data Protection & Security Architecture',
      titleFa: 'سیاست حفظ حریم خصوصی و امنیت داده‌ها',
      titleEn: 'Privacy Policy & Data Protection Standards',
      subtitleFa:
        'تعهد ما به محرمانگی پرامپت‌های شخصی، کلیدهای API اختصاصی، تصاویر فیش‌های بانکی و مکاتبات پشتیبانی شما.',
      subtitleEn:
        'Our commitment to safeguarding your personal prompts, custom API keys, bank receipts, and support conversations.',
      gradientClass: 'from-[#E6F4EA] via-[#F8FAFD] to-white',
      accentColor: 'text-[#1E8E3E]',
    },
    faq: {
      badgeFa: 'مرکز راهنمایی و پاسخ به پرسش‌ها',
      badgeEn: 'Help Center & Knowledge Base',
      titleFa: 'سوالات متداول کاربران (FAQ)',
      titleEn: 'Frequently Asked Questions (FAQ)',
      subtitleFa:
        'پاسخ‌های روشن، دقیق و کاربردی به رایج‌ترین پرسش‌ها درباره ساخت پرامپت، خرید بسته، تایید فیش واریزی و اتصال API.',
      subtitleEn:
        'Clear, concise answers to common questions about prompt generation, token packages, receipt approval, and API setup.',
      gradientClass: 'from-[#E8F0FE] via-[#F8FAFD] to-white',
      accentColor: 'text-[#1A73E8]',
    },
  };

  const activeHero = heroMeta[pageId];

  const faqItems = [
    {
      qFa: 'چگونه بسته توکن بخرم و چه زمانی حسابم شارژ می‌شود؟',
      qEn: 'How do I purchase a token package and when is it activated?',
      aFa: 'از بخش «تعرفه‌ها» در نوار بالای سایت، بسته مورد نظر (پایه، حرفه‌ای یا سازمانی) را انتخاب کنید. پس از واریز وجه به شماره کارت یا شبای درج‌شده، تصویر فیش واریزی و کد پیگیری را بارگذاری نمایید. بلافاصله پس از تایید فیش توسط مدیریت، توکن‌ها و روزهای اعتبار به حساب شما اضافه می‌شوند.',
      aEn: 'Select your desired tier on the Pricing page, transfer the amount to the displayed bank card or IBAN, and upload your receipt image. Once verified by the admin in the management console, tokens and validity days are automatically credited to your account.',
    },
    {
      qFa: 'تفاوت سه حالت «سریع»، «تعاملی» و «پیشرفته» در چیست؟',
      qEn: 'What is the difference between Fast, Interactive, and Advanced modes?',
      aFa: 'حالت سریع (۱ توکن) برای کارهای روزمره و دریافت فوری پرامپت بهینه طراحی شده است. حالت تعاملی (۳ توکن) ابتدا ۲ سوال کلیدی از شما می‌پرسد تا ابهامات برطرف شود. حالت پیشرفته (۸ توکن) یک پرامپت مهندسی‌شده چندمرحله‌ای با نقش تخصصی، محدودیت‌ها و فرمت خروجی دقیق تولید می‌کند.',
      aEn: 'Fast Mode (1 token) converts everyday requests into clean prompts immediately. Interactive Mode (3 tokens) asks 2 targeted clarifying questions first. Advanced Mode (8 tokens) builds a deep multi-step prompt with expert persona, constraints, and output formatting.',
    },
    {
      qFa: 'چرا زبان خروجی انگلیسی برای پرامپت‌ها توصیه می‌شود؟',
      qEn: 'Why is English recommended as the prompt output language?',
      aFa: 'مدل‌های زبانی بزرگ مانند ChatGPT و Claude دستورات ساختاری به زبان انگلیسی را با دقت بالاتر و مصرف توکن کمتر پردازش می‌کنند. در عین حال، پرامپت تولیدشده می‌تواند از هوش مصنوعی بخواهد پاسخ نهایی را به زبان فارسی روان به شما تحویل دهد.',
      aEn: 'Large Language Models follow structural constraints in English with higher accuracy and lower token overhead, while still delivering the final response in fluent Persian when requested.',
    },
    {
      qFa: 'آیا می‌توانم کلید API شخصی خودم را به برنامه متصل کنم؟',
      qEn: 'Can I connect my own personal API key for live testing?',
      aFa: 'بله. با کلیک روی منوی پروفایل در بالا سمت چپ و انتخاب «تنظیمات اتصال API»، می‌توانید کلید Gemini API یا آدرس سرور اختصاصی خود را وارد و تست زنده انجام دهید.',
      aEn: 'Yes. Open your Profile dropdown in the top header and select "API Connection Settings" to configure and test your own Gemini API key.',
    },
    {
      qFa: 'در صورت نیاز به راهنمایی یا پیگیری فیش واریزی چطور با پشتیبانی ارتباط بگیرم؟',
      qEn: 'How can I contact support regarding my receipt or technical questions?',
      aFa: 'از طریق «داشبورد کاربری -> پشتیبانی و تیکت‌ها» می‌توانید تیکت جدید به همراه تصویر پیوست ثبت کنید و پاسخ مدیریت را در همان صفحه مشاهده نمایید.',
      aEn: 'Navigate to User Dashboard -> Support Tickets to open a ticket with optional image attachments and receive direct replies from the support team.',
    },
  ];

  return (
    <article className="pb-20">
      {/* Modern Subtle Gradient Hero Section */}
      <header
        className={`bg-gradient-to-b ${activeHero.gradientClass} border-b border-[#E2E8F0] pt-10 pb-12 px-4 sm:px-6`}
      >
        <div className="max-w-4xl mx-auto">
          {/* Top Breadcrumb & Back Action */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <button
              type="button"
              onClick={onBackToStudio}
              className="inline-flex items-center gap-2 text-xs font-bold text-[#1A73E8] hover:text-[#1557B0] transition-colors cursor-pointer"
            >
              {isFa ? (
                <ArrowRight className="w-4 h-4" />
              ) : (
                <ArrowLeft className="w-4 h-4" />
              )}
              <span>
                {isFa ? 'بازگشت به استودیو پرامپت' : 'Back to Prompt Studio'}
              </span>
            </button>

            <span className={`text-xs font-semibold ${activeHero.accentColor}`}>
              {isFa ? activeHero.badgeFa : activeHero.badgeEn}
            </span>
          </div>

          <h1
            className="font-display text-2xl sm:text-4xl font-bold text-[#1F1F1F] tracking-tight leading-tight"
            style={{ textWrap: 'balance' }}
          >
            {isFa ? activeHero.titleFa : activeHero.titleEn}
          </h1>

          <p className="mt-3 text-sm sm:text-base text-[#5F6368] leading-relaxed max-w-3xl">
            {isFa ? activeHero.subtitleFa : activeHero.subtitleEn}
          </p>

          {/* Sub-navigation bar between the 4 dedicated pages */}
          <nav
            aria-label={isFa ? 'صفحات راهنما و قوانین' : 'Guide and Legal Pages'}
            className="mt-8 flex flex-wrap items-center gap-2 pt-5 border-t border-[#E2E8F0]/80"
          >
            {pageTabs.map((item) => {
              const active = item.id === pageId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigatePage(item.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#1A73E8] text-white shadow-2xs'
                      : 'bg-white text-[#5F6368] hover:text-[#1F1F1F] border border-[#E2E8F0]'
                  }`}
                >
                  {item.icon}
                  <span>{isFa ? item.labelFa : item.labelEn}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Readable SEO Content Container (max-w-4xl) */}
      <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-10">
        {/* ================================================================= */}
        {/* PAGE 1: /guide (راهنمای مهندسی پرامپت)                             */}
        {/* ================================================================= */}
        {pageId === 'guide' && (
          <div className="space-y-10 leading-relaxed text-[#1F1F1F]">
            <section className="bg-white rounded-3xl border border-[#E2E8F0] p-6 sm:p-8">
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#1F1F1F] mb-3">
                {isFa
                  ? '۱. چرا مهندسی پرامپت اهمیت دارد؟'
                  : '1. Why Structured Prompt Engineering Matters'}
              </h2>
              <p className="text-sm sm:text-base text-[#5F6368] leading-7">
                {isFa
                  ? 'مدل‌های هوش مصنوعی زمانی بهترین پاسخ را تولید می‌کنند که نقش تخصصی، هدف دقیق، محدودیت‌ها و قالب خروجی به صورت شفاف مشخص شده باشند. استودیو Promptron درخواست کوتاه شما را دریافت کرده و بدون نیاز به دانش فنی، آن را در دو قالب استاندارد «فشرده و کم‌مصرف» و «جامع و حرفه‌ای» بازنویسی می‌کند.'
                  : 'AI models deliver exponentially better answers when given a clear expert persona, explicit objective, boundary constraints, and output format. Promptron converts your short request into both a token-saving Concise Prompt and a structured Comprehensive Prompt.'}
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6">
                <div className="p-5 rounded-2xl bg-[#F8FAFD] border border-[#E2E8F0]">
                  <div className="w-9 h-9 rounded-xl bg-[#E8F0FE] text-[#1A73E8] flex items-center justify-center mb-3">
                    <Zap className="w-5 h-5" />
                  </div>
                  <h3 className="font-display text-sm sm:text-base font-bold text-[#1F1F1F]">
                    {isFa ? 'حالت سریع (۱ توکن)' : 'Fast Mode (1 Token)'}
                  </h3>
                  <p className="text-xs text-[#5F6368] mt-1.5 leading-6">
                    {isFa
                      ? 'تبدیل فوری درخواست‌های روزمره، ایمیل‌های کاری و فرمول‌های اکسل با بیش از ۶۰٪ صرفه‌جویی در مصرف توکن.'
                      : 'Instant conversion for everyday tasks, work emails, and spreadsheet formulas with 60%+ token savings.'}
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-[#F8FAFD] border border-[#E2E8F0]">
                  <div className="w-9 h-9 rounded-xl bg-[#FEF7E0] text-[#B06000] flex items-center justify-center mb-3">
                    <Compass className="w-5 h-5" />
                  </div>
                  <h3 className="font-display text-sm sm:text-base font-bold text-[#1F1F1F]">
                    {isFa ? 'حالت تعاملی (۳ توکن)' : 'Interactive Mode (3 Tokens)'}
                  </h3>
                  <p className="text-xs text-[#5F6368] mt-1.5 leading-6">
                    {isFa
                      ? 'طرح ۲ پرسش هوشمند پیش از تولید پرامپت برای شفاف‌سازی لحن، مخاطب هدف و سطح جزئیات.'
                      : 'Asks 2 targeted clarifying questions prior to generation to lock in tone, audience, and depth.'}
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-[#F8FAFD] border border-[#E2E8F0]">
                  <div className="w-9 h-9 rounded-xl bg-[#E6F4EA] text-[#1E8E3E] flex items-center justify-center mb-3">
                    <Layers className="w-5 h-5" />
                  </div>
                  <h3 className="font-display text-sm sm:text-base font-bold text-[#1F1F1F]">
                    {isFa ? 'حالت پیشرفته (۸ توکن)' : 'Advanced Mode (8 Tokens)'}
                  </h3>
                  <p className="text-xs text-[#5F6368] mt-1.5 leading-6">
                    {isFa
                      ? 'معماری کامل پرامپت شامل نقش متخصص، گام‌های استدلال مرحله‌به‌مرحله و ساختار خروجی استاندارد.'
                      : 'Full prompt architecture including expert role, step-by-step reasoning chains, and strict output schemas.'}
                  </p>
                </div>
              </div>
            </section>

            <section className="bg-white rounded-3xl border border-[#E2E8F0] p-6 sm:p-8">
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#1F1F1F] mb-4">
                {isFa
                  ? '۲. چهار اصل طلایی برای نوشتن ورودی بهتر'
                  : '2. Four Golden Rules for Better Prompt Inputs'}
              </h2>
              <ul className="space-y-4 text-sm text-[#5F6368]">
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#1E8E3E] shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-bold text-[#1F1F1F] inline">
                      {isFa ? 'هدف نهایی را مشخص کنید: ' : 'State the end goal clearly: '}
                    </h3>
                    <span>
                      {isFa
                        ? 'به‌جای نوشتن «یک متن تبلیغاتی»، بنویسید «متن معرفی دوره آموزشی اکسل برای انتشار در لینکدین».'
                        : 'Instead of "write an ad", specify "write a LinkedIn launch post for an advanced Excel course".'}
                    </span>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#1E8E3E] shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-bold text-[#1F1F1F] inline">
                      {isFa ? 'مخاطب هدف را نام ببرید: ' : 'Identify your target audience: '}
                    </h3>
                    <span>
                      {isFa
                        ? 'مشخص کردن اینکه خروجی برای دانشجویان، مدیران مالی یا کودکان است، سطح واژگان پرامپت را دقیق‌تر می‌کند.'
                        : 'Specifying whether the output is for executives, students, or beginners calibrates vocabulary and depth.'}
                    </span>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#1E8E3E] shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-bold text-[#1F1F1F] inline">
                      {isFa ? 'قالب خروجی دلخواه را تعیین کنید: ' : 'Specify the desired output format: '}
                    </h3>
                    <span>
                      {isFa
                        ? 'جدول مقایسه‌ای، چک‌لیست اجرایی، فرمول گام‌به‌گام یا کد قابل اجرا.'
                        : 'Request a comparison table, actionable checklist, step-by-step formula, or runnable code block.'}
                    </span>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#1E8E3E] shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-bold text-[#1F1F1F] inline">
                      {isFa ? 'انتخاب هوشمند زبان پرامپت: ' : 'Smart prompt language selection: '}
                    </h3>
                    <span>
                      {isFa
                        ? 'پرامپت‌های انگلیسی دقت استدلال مدل‌های هوش مصنوعی را افزایش می‌دهند و در عین حال می‌توانند خروجی فارسی تولید کنند.'
                        : 'English prompt structures maximize model reasoning accuracy while still outputting the response in your chosen language.'}
                    </span>
                  </div>
                </li>
              </ul>
            </section>
          </div>
        )}

        {/* ================================================================= */}
        {/* PAGE 2: /terms (قوانین و شرایط استفاده)                            */}
        {/* ================================================================= */}
        {pageId === 'terms' && (
          <div className="space-y-8 leading-relaxed text-[#1F1F1F]">
            <section className="bg-white rounded-3xl border border-[#E2E8F0] p-6 sm:p-8 space-y-6">
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-[#1F1F1F] mb-2">
                  {isFa
                    ? '۱. عضویت و اعتبار هدیه خوش‌آمدگویی'
                    : '1. Account Registration & Welcome Trial Credit'}
                </h2>
                <p className="text-sm text-[#5F6368] leading-7">
                  {isFa
                    ? 'هر کاربر جدید پس از تکمیل ثبت‌نام با اطلاعات معتبر (نام کاربری، ایمیل و شماره موبایل)، به صورت یکتا ۱۰ توکن هدیه و ۷ روز اعتبار آزمایشی دریافت می‌کند. ایجاد حساب‌های متعدد جهت دریافت مکرر اعتبار آزمایشی مجاز نمی‌باشد.'
                    : 'Every newly registered user receives a one-time welcome allocation of 10 Free Starter Tokens and 7 trial validity days. Creating duplicate accounts to claim multiple trial allocations is prohibited.'}
                </p>
              </div>

              <div className="pt-5 border-t border-[#F1F3F4]">
                <h2 className="font-display text-lg sm:text-xl font-bold text-[#1F1F1F] mb-2">
                  {isFa
                    ? '۲. خرید بسته‌ها و فرآیند تایید فیش واریزی'
                    : '2. Package Purchases & Receipt Verification Workflow'}
                </h2>
                <ul className="list-disc ps-5 space-y-2 text-sm text-[#5F6368] leading-7">
                  <li>
                    {isFa
                      ? 'فعال‌سازی بسته‌های اعتباری (پایه، حرفه‌ای و سازمانی) از طریق واریز بانکی و بارگذاری تصویر فیش در بخش «تعرفه‌ها» انجام می‌شود.'
                      : 'Token packages (Basic, Pro, Enterprise) are purchased via bank transfer followed by uploading the payment receipt image.'}
                  </li>
                  <li>
                    {isFa
                      ? 'ثبت سفارش اولیه به منزله وضعیت «در انتظار بررسی» است و توکن‌ها و روزهای اعتبار پس از تایید فیش توسط مدیریت به حساب کاربری اضافه می‌گردند.'
                      : 'Submitted orders enter a "Pending Verification" state; tokens and validity days are credited immediately upon administrator approval.'}
                  </li>
                  <li>
                    {isFa
                      ? 'در صورت مغایرت اطلاعات فیش یا ناخوانا بودن تصویر، دلیل رد شدن سفارش در پنل کاربری نمایش داده می‌شود تا کاربر بتواند مجدداً فیش صحیح را ارسال کند.'
                      : 'If a receipt image is illegible or mismatched, the admin rejection reason is displayed in your User Dashboard so you can resubmit.'}
                  </li>
                </ul>
              </div>

              <div className="pt-5 border-t border-[#F1F3F4]">
                <h2 className="font-display text-lg sm:text-xl font-bold text-[#1F1F1F] mb-2">
                  {isFa
                    ? '۳. نحوه محاسبه توکن‌ها و روزهای اعتبار'
                    : '3. Token Consumption & Subscription Validity Days'}
                </h2>
                <p className="text-sm text-[#5F6368] leading-7">
                  {isFa
                    ? 'هزینه ساخت پرامپت در حالت سریع ۱ توکن، در حالت تعاملی ۳ توکن و در حالت پیشرفته ۸ توکن است. با خرید هر بسته جدید، توکن‌ها و روزهای اعتبار بسته جدید به موجودی فعلی حساب شما اضافه می‌شوند.'
                    : 'Prompt generation costs 1 token in Fast Mode, 3 tokens in Interactive Mode, and 8 tokens in Advanced Mode. Purchasing a new package adds both its tokens and validity days to your existing balance.'}
                </p>
              </div>
            </section>
          </div>
        )}

        {/* ================================================================= */}
        {/* PAGE 3: /privacy (حریم خصوصی)                                      */}
        {/* ================================================================= */}
        {pageId === 'privacy' && (
          <div className="space-y-8 leading-relaxed text-[#1F1F1F]">
            <section className="bg-white rounded-3xl border border-[#E2E8F0] p-6 sm:p-8 space-y-6">
              <div className="flex items-start gap-4">
                <div className="w-11 h-11 rounded-2xl bg-[#E6F4EA] text-[#1E8E3E] flex items-center justify-center shrink-0">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display text-lg sm:text-xl font-bold text-[#1F1F1F] mb-2">
                    {isFa
                      ? '۱. محرمانگی پرامپت‌ها و آرشیو شخصی'
                      : '1. Confidentiality of Prompts & Personal Library'}
                  </h2>
                  <p className="text-sm text-[#5F6368] leading-7">
                    {isFa
                      ? 'تمامی متن‌های ورودی، پاسخ‌های سوالات تعاملی و پرامپت‌های ذخیره‌شده در حساب کاربری شما خصوصی تلقی می‌شوند و به هیچ عنوان به اشخاص ثالث فروخته یا واگذار نمی‌گردند.'
                      : 'All input descriptions, interactive clarifications, and saved prompts in your account remain private and are never sold or shared with third parties.'}
                  </p>
                </div>
              </div>

              <div className="pt-5 border-t border-[#F1F3F4]">
                <h2 className="font-display text-lg sm:text-xl font-bold text-[#1F1F1F] mb-2">
                  {isFa
                    ? '۲. امنیت کلیدهای API اختصاصی'
                    : '2. Security of Custom API Keys'}
                </h2>
                <p className="text-sm text-[#5F6368] leading-7">
                  {isFa
                    ? 'چنانچه در بخش «تنظیمات اتصال API» کلید اختصاصی خود را وارد نمایید، این کلید صرفاً در نشست مرورگر شما برای ارسال مستقیم درخواست به سرویس هوش مصنوعی استفاده شده و در پایگاه داده عمومی ذخیره نمی‌شود.'
                    : 'When you provide a custom API key in the API Connection modal, it is used strictly for executing your live prompt requests and is never exposed publicly.'}
                </p>
              </div>

              <div className="pt-5 border-t border-[#F1F3F4]">
                <h2 className="font-display text-lg sm:text-xl font-bold text-[#1F1F1F] mb-2">
                  {isFa
                    ? '۳. حفاظت از تصاویر فیش‌های بانکی و پیوست‌های تیکت'
                    : '3. Protection of Payment Receipts & Ticket Attachments'}
                </h2>
                <p className="text-sm text-[#5F6368] leading-7">
                  {isFa
                    ? 'تصاویر فیش‌های واریزی و اسکرین‌شات‌های ارسالی در بخش پشتیبانی تنها برای بررسی و تایید تراکنش توسط مدیر سیستم قابل مشاهده بوده و کاملاً محرمانه نگهداری می‌شوند.'
                    : 'Uploaded bank transfer receipts and support ticket screenshots are accessible strictly to authorized platform administrators for order verification and support resolution.'}
                </p>
              </div>
            </section>
          </div>
        )}

        {/* ================================================================= */}
        {/* PAGE 4: /faq (سوالات متداول)                                       */}
        {/* ================================================================= */}
        {pageId === 'faq' && (
          <div className="space-y-4">
            {faqItems.map((item, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div
                  key={idx}
                  className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden transition-all"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaqIndex(isOpen ? -1 : idx)}
                    aria-expanded={isOpen}
                    className="w-full px-6 py-4 text-start flex items-center justify-between gap-4 hover:bg-[#F8FAFD] transition-colors cursor-pointer"
                  >
                    <h2 className="font-display text-sm sm:text-base font-bold text-[#1F1F1F]">
                      {isFa ? item.qFa : item.qEn}
                    </h2>
                    <ChevronDown
                      className={`w-4 h-4 text-[#5F6368] shrink-0 transition-transform ${
                        isOpen ? 'rotate-180 text-[#1A73E8]' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-6 pb-5 pt-1 text-xs sm:text-sm text-[#5F6368] leading-7 border-t border-[#F1F3F4]">
                      {isFa ? item.aFa : item.aEn}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Bottom CTA Box on all dedicated pages */}
        <div className="mt-10 bg-white rounded-3xl border border-[#E2E8F0] p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base sm:text-lg font-bold text-[#1F1F1F]">
              {isFa
                ? 'آماده ساخت پرامپت‌های حرفه‌ای هستید؟'
                : 'Ready to craft high-precision prompts?'}
            </h3>
            <p className="text-xs sm:text-sm text-[#5F6368] mt-1">
              {isFa
                ? `پشتیبانی مستقیم مدیریت: ${adminEmail}`
                : `Direct Support & Inquiries: ${adminEmail}`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onGoToPricing}
              className="px-4 py-2.5 rounded-full bg-[#F8FAFD] hover:bg-[#E8F0FE] border border-[#E2E8F0] text-xs font-bold text-[#1A73E8] transition-colors cursor-pointer"
            >
              {isFa ? 'مشاهده تعرفه‌ها' : 'View Pricing'}
            </button>
            <button
              type="button"
              onClick={onBackToStudio}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs font-bold transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {isFa ? 'ورود به استودیو پرامپت' : 'Launch Prompt Studio'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
};

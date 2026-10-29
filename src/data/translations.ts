import {
  CategoryId,
  PromptModeId,
  TargetAIId,
  OutputLanguageId,
} from '../utils/promptEngine';

export interface CategoryMeta {
  id: CategoryId;
  labelFa: string;
  labelEn: string;
  placeholderFa: string;
  placeholderEn: string;
  examplesFa: string[];
  examplesEn: string[];
}

export const CATEGORIES: CategoryMeta[] = [
  {
    id: 'general',
    labelFa: 'همه موضوعات',
    labelEn: 'General',
    placeholderFa:
      'مثلاً: یک برنامه غذایی و ورزشی هفتگی برای کاهش وزن در خانه برایم بنویس...',
    placeholderEn:
      'e.g., Create a balanced weekly meal prep and home workout schedule...',
    examplesFa: [
      'برنامه غذایی و ورزشی هفتگی برای تناسب اندام در خانه',
      'برنامه‌ریزی سفر ۵ روزه به شیراز با بودجه اقتصادی',
      'روش‌های علمی برای افزایش تمرکز و مدیریت زمان روزانه',
    ],
    examplesEn: [
      'Weekly healthy meal plan and 30-minute home workout routine',
      '5-day budget-friendly travel itinerary with daily highlights',
      'Practical daily study and focus routine to avoid procrastination',
    ],
  },
  {
    id: 'excel',
    labelFa: 'اکسل و مالی',
    labelEn: 'Excel & Data',
    placeholderFa:
      'مثلاً: فرمول اکسل برای محاسبه سود و زیان ماهانه فروشگاه به همراه نمودار خودکار...',
    placeholderEn:
      'e.g., Excel table and formulas to track monthly store income, expenses, and net profit...',
    examplesFa: [
      'فرمول اکسل محاسبه سود و زیان ماهانه به همراه نمودار',
      'جدول مدیریت هزینه‌های شخصی و پس‌انداز ماهانه در اکسل',
      'فرمول جستجوی خودکار قیمت کالا از لیست انبار با XLOOKUP',
    ],
    examplesEn: [
      'Monthly business profit & loss Excel table with automated chart formulas',
      'Personal monthly budget and savings tracker sheet with category totals',
      'Inventory lookup and low-stock alert formula for Google Sheets & Excel',
    ],
  },
  {
    id: 'image',
    labelFa: 'تصویرسازی',
    labelEn: 'Image & Art',
    placeholderFa:
      'مثلاً: طراحی لوگو و پوستر تبلیغاتی برای یک کافه دنج با نورپردازی گرم...',
    placeholderEn:
      'e.g., Minimalist logo and product poster for an artisanal coffee brand with warm lighting...',
    examplesFa: [
      'طراحی لوگو و پوستر تبلیغاتی مدرن برای یک برند قهوه',
      'عکاسی تبلیغاتی از شیشه عطر روی سنگ مرمر با نور طبیعی',
      'تصویرسازی سه‌بعدی و فانتزی از یک اتاق کار مدرن و روشن',
    ],
    examplesEn: [
      'Minimalist brand logo and promotional poster for a specialty coffee shop',
      'Studio product photo of a glass perfume bottle on white marble in morning light',
      'Cozy modern home office illustration in soft daylight pastel tones',
    ],
  },
  {
    id: 'academic',
    labelFa: 'دانشگاهی و ارائه',
    labelEn: 'Academic & Slides',
    placeholderFa:
      'مثلاً: ساخت اسلاید دفاع پایان‌نامه در ۱۰ صفحه به همراه نکات کلیدی سخنرانی...',
    placeholderEn:
      'e.g., 10-slide thesis defense presentation outline with clear speaker notes...',
    examplesFa: [
      'ساخت اسلاید دفاع پایان‌نامه در ۱۰ بخش همراه با متن ارائه',
      'نگارش ایمیل رسمی و حرفه‌ای به استاد برای پذیرش تحصیلی',
      'خلاصه‌سازی و دسته‌بندی نکات کلیدی یک مقاله علمی',
    ],
    examplesEn: [
      '10-slide thesis defense presentation structure with speaker talking points',
      'Polite and professional academic email to a university professor',
      'Clear summary and study guide for a complex research article',
    ],
  },
  {
    id: 'coding',
    labelFa: 'برنامه‌نویسی',
    labelEn: 'Coding',
    placeholderFa:
      'مثلاً: طراحی یک صفحه فرود مدرن و واکنش‌گرا برای معرفی اپلیکیشن موبایل...',
    placeholderEn:
      'e.g., Build a responsive product landing page component in React and Tailwind CSS...',
    examplesFa: [
      'ساخت صفحه معرفی محصول مدرن و واکنش‌گرا با React و Tailwind',
      'نوشتن اسکریپت پایتون برای مرتب‌سازی خودکار فایل‌های پوشه دانلود',
      'رفع خطای کندی بارگذاری صفحه وب و بهینه‌سازی سرعت سایت',
    ],
    examplesEn: [
      'Build a clean responsive pricing card component in React and Tailwind CSS',
      'Write a Python script to automatically organize downloaded files by type',
      'Debug and optimize a slow-loading web page for mobile devices',
    ],
  },
  {
    id: 'psychology',
    labelFa: 'روانشناسی',
    labelEn: 'Psychology',
    placeholderFa:
      'مثلاً: تمرین‌های عملی برای کاهش استرس شغلی و گفتگو درباره حل اختلاف در خانواده...',
    placeholderEn:
      'e.g., Practical daily exercises for reducing workplace stress and improving communication...',
    examplesFa: [
      'تمرین‌های کاربردی برای کنترل استرس و اهمال‌کاری روزانه',
      'راهنمای گفتگوی محترمانه و موثر برای حل اختلافات خانوادگی',
      'روش‌های علمی برای تقویت اعتمادبه‌نفس در جلسات کاری و سخنرانی',
    ],
    examplesEn: [
      'Practical daily exercises for managing workplace stress and overthinking',
      'Constructive conversation guide for resolving family disagreements calmly',
      'Confidence-building preparation techniques before an important presentation',
    ],
  },
  {
    id: 'content',
    labelFa: 'تولید محتوا',
    labelEn: 'Content & Marketing',
    placeholderFa:
      'مثلاً: تقویم محتوایی ۳۰ روزه اینستاگرام برای یک فروشگاه آنلاین لباس...',
    placeholderEn:
      'e.g., 30-day Instagram content calendar and post ideas for an online boutique...',
    examplesFa: [
      'تقویم محتوایی ۳۰ روزه اینستاگرام برای افزایش تعامل و فروش',
      'نوشتن سناریوی ویدیوی کوتاه ۶۰ ثانیه‌ای برای معرفی محصول',
      'نگارش متن معرفی محصول جذاب برای سایت فروشگاهی',
    ],
    examplesEn: [
      '30-day social media content calendar for a growing online store',
      'Engaging 60-second short video script to showcase a new product',
      'Persuasive product description copy that highlights customer benefits',
    ],
  },
];

export interface ModeMeta {
  id: PromptModeId;
  labelFa: string;
  labelEn: string;
  tooltipFa: string;
  tooltipEn: string;
  tokens: number;
}

export const PROMPT_MODES: ModeMeta[] = [
  {
    id: 'fast',
    labelFa: 'سریع (۱ توکن)',
    labelEn: 'Fast (1 Token)',
    tooltipFa: 'پرامپت کوتاه، دقیق و فوری برای کارهای روزمره',
    tooltipEn: 'Quick, sharp, ready-to-use prompt for everyday tasks',
    tokens: 1,
  },
  {
    id: 'interactive',
    labelFa: 'تعاملی (۳ توکن)',
    labelEn: 'Interactive (3 Tokens)',
    tooltipFa: 'طرح ۲ سوال هوشمند برای شخصی‌سازی دقیق پرامپت',
    tooltipEn: 'Asks 2 smart questions first to tailor your prompt',
    tokens: 3,
  },
  {
    id: 'advanced',
    labelFa: 'پیشرفته (۸ توکن)',
    labelEn: 'Advanced (8 Tokens)',
    tooltipFa: 'پرامپت جامع و چندمرحله‌ای برای پروژه‌های تخصصی',
    tooltipEn: 'Comprehensive, multi-step prompt for complex projects',
    tokens: 8,
  },
];

export const OUTPUT_LANGUAGE_OPTIONS: {
  id: OutputLanguageId;
  labelFa: string;
  labelEn: string;
  shortFa: string;
  shortEn: string;
}[] = [
  {
    id: 'English',
    labelFa: 'خروجی: انگلیسی (پیشنهادی)',
    labelEn: 'Output: English (Best)',
    shortFa: 'انگلیسی',
    shortEn: 'English',
  },
  {
    id: 'Persian',
    labelFa: 'خروجی: فارسی',
    labelEn: 'Output: Persian (فارسی)',
    shortFa: 'فارسی',
    shortEn: 'Persian',
  },
  {
    id: 'Arabic',
    labelFa: 'خروجی: عربی',
    labelEn: 'Output: Arabic (العربية)',
    shortFa: 'عربی',
    shortEn: 'Arabic',
  },
  {
    id: 'French',
    labelFa: 'خروجی: فرانسوی',
    labelEn: 'Output: French',
    shortFa: 'فرانسوی',
    shortEn: 'French',
  },
  {
    id: 'German',
    labelFa: 'خروجی: آلمانی',
    labelEn: 'Output: German',
    shortFa: 'آلمانی',
    shortEn: 'German',
  },
  {
    id: 'Turkish',
    labelFa: 'خروجی: ترکی',
    labelEn: 'Output: Turkish',
    shortFa: 'ترکی',
    shortEn: 'Turkish',
  },
  {
    id: 'Spanish',
    labelFa: 'خروجی: اسپانیایی',
    labelEn: 'Output: Spanish',
    shortFa: 'اسپانیایی',
    shortEn: 'Spanish',
  },
];

export const TARGET_AI_OPTIONS: {
  id: TargetAIId;
  labelFa: string;
  labelEn: string;
  shortName: string;
  badgeText: string;
}[] = [
  {
    id: 'chatgpt',
    labelFa: 'مقصد: ChatGPT',
    labelEn: 'Target: ChatGPT',
    shortName: 'ChatGPT',
    badgeText: 'OpenAI',
  },
  {
    id: 'claude',
    labelFa: 'مقصد: Claude',
    labelEn: 'Target: Claude',
    shortName: 'Claude',
    badgeText: 'Anthropic',
  },
  {
    id: 'claude-code',
    labelFa: 'مقصد: Claude Code',
    labelEn: 'Target: Claude Code',
    shortName: 'Claude Code',
    badgeText: 'Anthropic',
  },
  {
    id: 'gemini',
    labelFa: 'مقصد: Gemini',
    labelEn: 'Target: Gemini',
    shortName: 'Gemini',
    badgeText: 'Google',
  },
  {
    id: 'deepseek',
    labelFa: 'مقصد: DeepSeek',
    labelEn: 'Target: DeepSeek',
    shortName: 'DeepSeek',
    badgeText: 'DeepSeek',
  },
  {
    id: 'codex',
    labelFa: 'مقصد: Codex',
    labelEn: 'Target: Codex',
    shortName: 'Codex',
    badgeText: '',
  },
  {
    id: 'grok',
    labelFa: 'مقصد: Grok',
    labelEn: 'Target: Grok',
    shortName: 'Grok',
    badgeText: 'xAI',
  },
  {
    id: 'antigravity',
    labelFa: 'مقصد: AntiGravity',
    labelEn: 'Target: AntiGravity',
    shortName: 'AntiGravity',
    badgeText: '',
  },
];

export const COPY = {
  fa: {
    navStudio: 'ساخت پرامپت',
    navLibrary: 'کتابخانه من',
    navAccounts: 'اتصال اکانت‌ها',
    navPricing: 'تعرفه‌ها و کیف پول',
    tokensLabel: 'توکن',
    signInBtn: 'ورود / ثبت‌نام',
    signOutBtn: 'خروج از حساب',
    heroTitle: 'چه کاری می‌خواهید با هوش مصنوعی انجام دهید؟',
    heroSubtitle:
      'خواسته خود را به زبان ساده بنویسید تا به یک پرامپت دقیق، کوتاه و استاندارد تبدیل شود.',
    quickExamplesLabel: 'نمونه‌های پیشنهادی:',
    generateBtn: 'ساخت پرامپت',
    generatingBtn: 'در حال ساخت...',
    clarifyTitle: 'چند سوال کوتاه برای دقیق‌تر شدن پرامپت شما',
    clarifySubtitle:
      'گزینه دلخواه خود را انتخاب کنید تا پرامپت دقیقاً مطابق نیاز شما نوشته شود:',
    generateFinalBtn: 'تولید نهایی پرامپت',
    backBtn: 'بازگشت',
    tokenSavedBadge: (pct: number) => `${pct}% Optimized`,
    conciseLabel: 'کوتاه و کاربردی',
    comprehensiveLabel: 'کامل و جامع',
    copyPromptBtn: 'کپی کردن پرامپت',
    copiedPromptBtn: 'در کلیپ‌بورد کپی شد!',
    saveToLibraryBtn: 'ذخیره در کتابخانه',
    savedInLibraryBtn: 'ذخیره شد',
    openInChatGPT: 'باز کردن در ChatGPT',
    openInGemini: 'باز کردن در Gemini',
    openInClaude: 'باز کردن در Claude',
    openInPerplexity: 'باز کردن در Perplexity',
    openInMidjourney: 'باز کردن در Midjourney',
    openInDeepSeek: 'باز کردن در DeepSeek',
    openInGrok: 'باز کردن در Grok',
    liveTestBtn: 'تست زنده خروجی پرامپت (اجرا با API)',
    hideLiveTestBtn: 'بستن خروجی تست زنده',
    runningLiveTest: 'در حال دریافت پاسخ هوش مصنوعی...',
    liveTestHeader: 'پاسخ مستقیم هوش مصنوعی به پرامپت شما:',
    rerunTestBtn: 'اجرای مجدد',
    welcomeToast: 'خوش آمدید! ۱۰ توکن رایگان به کیف پول شما اضافه شد.',
    returnedUserToast: 'خوش آمدید! با موفقیت وارد حساب خود شدید.',
  },
  en: {
    navStudio: 'Studio',
    navLibrary: 'Saved Prompts',
    navAccounts: 'AI Accounts',
    navPricing: 'Pricing & Wallet',
    tokensLabel: 'Tokens',
    signInBtn: 'Sign In / Sign Up',
    signOutBtn: 'Sign Out',
    heroTitle: 'What would you like to create with AI today?',
    heroSubtitle:
      'Describe your goal in plain words and get a clear, concise, and ready-to-use prompt in seconds.',
    quickExamplesLabel: 'Quick examples:',
    generateBtn: 'Build Prompt',
    generatingBtn: 'Building...',
    clarifyTitle: 'Quick questions to tailor your prompt',
    clarifySubtitle:
      'Select your preferences below so we can craft the exact prompt you need:',
    generateFinalBtn: 'Generate Final Prompt',
    backBtn: 'Back',
    tokenSavedBadge: (pct: number) => `${pct}% Optimized`,
    conciseLabel: 'Concise & Practical',
    comprehensiveLabel: 'Comprehensive',
    copyPromptBtn: 'Copy Prompt',
    copiedPromptBtn: 'Copied to clipboard!',
    saveToLibraryBtn: 'Save to Library',
    savedInLibraryBtn: 'Saved',
    openInChatGPT: 'Open in ChatGPT',
    openInGemini: 'Open in Gemini',
    openInClaude: 'Open in Claude',
    openInPerplexity: 'Open in Perplexity',
    openInMidjourney: 'Open in Midjourney',
    openInDeepSeek: 'Open in DeepSeek',
    openInGrok: 'Open in Grok',
    liveTestBtn: 'Test Prompt Output Live (Run via API)',
    hideLiveTestBtn: 'Hide Live Output',
    runningLiveTest: 'Generating live AI response...',
    liveTestHeader: 'Live AI Response to Your Prompt:',
    rerunTestBtn: 'Run Again',
    welcomeToast: 'Welcome! 10 Free Tokens have been added to your wallet.',
    returnedUserToast: 'Welcome back! You are now signed in.',
  },
};

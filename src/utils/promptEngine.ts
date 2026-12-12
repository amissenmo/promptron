import {
  AGENT_LAUNCH_REGISTRY,
  AgentBanRiskTier,
  AgentLaunchMode,
  AgentPlatformId,
  resolveAgentLaunchPlan,
} from './agentLauncher';

export type CategoryId =
  | 'general'
  | 'coding'
  | 'image'
  | 'excel'
  | 'academic'
  | 'psychology'
  | 'content';

export type PromptModeId = 'fast' | 'interactive' | 'advanced';

export type TargetAIId =
  | 'chatgpt'
  | 'claude'
  | 'claude-code'
  | 'gemini'
  | 'deepseek'
  | 'codex'
  | 'grok'
  | 'antigravity'
  | 'midjourney';

export type OutputLanguageId =
  | 'English'
  | 'Persian'
  | 'Arabic'
  | 'French'
  | 'German'
  | 'Turkish'
  | 'Spanish';

export interface ClarifyingQuestion {
  id: string;
  question: string;
  options: string[];
  groupFa?: string;
  groupEn?: string;
  dimension?: string;
  allowCustom?: boolean;
}

export type RequestComplexityLevel = 'focused' | 'moderate' | 'broad';

export interface RequestScopeAssessment {
  complexity: RequestComplexityLevel;
  minQuestions: number;
  maxQuestions: number;
  recommendedQuestions: number;
  signals: string[];
  labelFa: string;
  labelEn: string;
}

export interface InteractiveQAPair {
  question: string;
  answer: string;
}

export interface PromptSuggestionItem {
  id: string;
  labelFa: string;
  labelEn: string;
  promptTextFa: string;
  promptTextEn: string;
  categoryTag?: string;
  kind: 'starter' | 'followup';
}

export interface PromptThreadStep {
  id: string;
  stepNumber?: number;
  title?: string;
  userInput: string;
  concisePrompt: string;
  previousPrompt?: string;
  previousOutput?: string;
  refinementNotes?: string;
  nextObjective?: string;
  outputLanguage?: OutputLanguageId;
  createdAt?: string;
}

export interface PromptProjectThread {
  id: string;
  title: string;
  category: CategoryId;
  createdAt: string;
  updatedAt: string;
}

export interface GeneratedPromptItem {
  id: string;
  createdAt: string;
  category: CategoryId;
  mode: PromptModeId;
  targetAI: TargetAIId;
  outputLanguage: OutputLanguageId;
  userInput: string;
  customDomain?: string;
  title?: string;
  concisePrompt: string;
  comprehensivePrompt: string;
  tokenSavingsPercent: number;
  tokenCost: number;
  saved?: boolean;
  projectId?: string;
  projectTitle?: string;
  parentPromptId?: string;
  stepNumber?: number;
  previousPrompt?: string;
  previousOutput?: string;
  refinementNotes?: string;
  nextObjective?: string;
  threadHistory?: PromptThreadStep[];
  suggestedFollowUps?: PromptSuggestionItem[];
  interactiveQA?: InteractiveQAPair[];
  concatenatedInteractivePayload?: string;
  routedModel?: string;
  tierNumber?: 1 | 2 | 3 | number;
  destinationAgent?: string;
  pipelineStages?: number;
  errorNotice?: {
    statusCode: number;
    messageFa: string;
    messageEn: string;
  };
}

export const JALALI_MONTHS_FA = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
];

export const JALALI_MONTHS_EN = [
  'Farvardin',
  'Ordibehesht',
  'Khordad',
  'Tir',
  'Mordad',
  'Shahrivar',
  'Mehr',
  'Aban',
  'Azar',
  'Dey',
  'Bahman',
  'Esfand',
];

export function isJalaliLeapYear(jy: number): boolean {
  const rem = ((jy % 33) + 33) % 33;
  return [1, 5, 9, 13, 17, 22, 26, 30].includes(rem);
}

export function getJalaliMonthLength(jy: number, jm: number): number {
  if (jm >= 1 && jm <= 6) return 31;
  if (jm >= 7 && jm <= 11) return 30;
  return isJalaliLeapYear(jy) ? 30 : 29;
}

export function formatJalaliDateTime(params: {
  jy: number;
  jm: number;
  jd: number;
  hour: number;
  minute: number;
  usePersianDigits?: boolean;
}): string {
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const raw = `${params.jy}/${pad2(params.jm)}/${pad2(params.jd)} - ${pad2(params.hour)}:${pad2(params.minute)}`;
  if (!params.usePersianDigits) return raw;
  const faDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  return raw.replace(/\d/g, (d) => faDigits[Number(d)]);
}

export const MODE_TOKEN_COSTS: Record<PromptModeId, number> = {
  fast: 1,
  interactive: 3,
  advanced: 8,
};

/**
 * Determines the exact text direction ('ltr' or 'rtl') for the generated prompt container
 * based on the selected PROMPT OUTPUT LANGUAGE — independent of the website UI language.
 * This prevents English prompts from being right-aligned when the website is in Persian (RTL).
 */
export function getPromptTextDirection(outputLanguage: OutputLanguageId): 'ltr' | 'rtl' {
  if (outputLanguage === 'Persian' || outputLanguage === 'Arabic') {
    return 'rtl';
  }
  return 'ltr';
}

/**
 * Silent background normalization for email or phone during Sign Up / Sign In
 * so each unique user receives the 10 free welcome tokens once without technical jargon.
 */
export function normalizeUserIdentifier(rawInput: string): {
  normalizedId: string;
  isValid: boolean;
  type: 'email' | 'phone' | 'invalid';
  displayName: string;
} {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { normalizedId: '', isValid: false, type: 'invalid', displayName: '' };
  }

  // Check if email
  if (trimmed.includes('@')) {
    const lower = trimmed.toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(lower)) {
      return { normalizedId: lower, isValid: false, type: 'invalid', displayName: trimmed };
    }
    const [localRaw, domainRaw] = lower.split('@');
    const domain = domainRaw === 'googlemail.com' ? 'gmail.com' : domainRaw;
    let cleanLocal = localRaw.split('+')[0];
    if (domain === 'gmail.com') {
      cleanLocal = cleanLocal.replace(/\./g, '');
    }
    return {
      normalizedId: `${cleanLocal}@${domain}`,
      isValid: cleanLocal.length > 0,
      type: 'email',
      displayName: localRaw.split('+')[0],
    };
  }

  // Otherwise check phone number
  const digits = trimmed.replace(/[\s\-()]/g, '');
  let normalizedPhone = digits;
  if (normalizedPhone.startsWith('09') && normalizedPhone.length === 11) {
    normalizedPhone = '+98' + normalizedPhone.slice(1);
  } else if (normalizedPhone.startsWith('00')) {
    normalizedPhone = '+' + normalizedPhone.slice(2);
  } else if (!normalizedPhone.startsWith('+') && /^\d{10,15}$/.test(normalizedPhone)) {
    normalizedPhone = '+' + normalizedPhone;
  }

  const isValidPhone = /^\+?\d{10,15}$/.test(normalizedPhone);
  return {
    normalizedId: normalizedPhone,
    isValid: isValidPhone,
    type: isValidPhone ? 'phone' : 'invalid',
    displayName: trimmed,
  };
}

export function canAffordMode(balance: number, mode: PromptModeId): boolean {
  return balance >= MODE_TOKEN_COSTS[mode];
}

export function deductModeTokens(
  balance: number,
  mode: PromptModeId
): { newBalance: number; cost: number; success: boolean } {
  const cost = MODE_TOKEN_COSTS[mode];
  if (balance < cost) {
    return { newBalance: balance, cost, success: false };
  }
  return { newBalance: balance - cost, cost, success: true };
}

/**
 * Evaluates the breadth, ambiguity, and technical stakes of a request to determine
 * how many domain-specific clarifying questions the Interactive Interviewer should ask:
 * - focused: 2–4 sharp, high-signal questions
 * - moderate: 4–6 questions
 * - broad: 5–8+ deep multi-dimension questions
 */
export function assessRequestScope(
  userInput = '',
  customDomain = '',
  _category: CategoryId = 'general',
  hasThreadHistory = false
): RequestScopeAssessment {
  const cleanInput = userInput.trim();
  const cleanDomain = customDomain.trim();
  const combined = `${cleanInput} ${cleanDomain}`.toLowerCase();
  const words = cleanInput ? cleanInput.split(/\s+/).filter(Boolean) : [];
  const signals: string[] = [];
  let score = 0;

  if (cleanInput.length >= 200 || words.length >= 34) {
    score += 3;
    signals.push('multi-clause-brief');
  } else if (cleanInput.length >= 95 || words.length >= 16) {
    score += 1;
    signals.push('moderate-detail');
  }

  const clauseSeparators = (
    cleanInput.match(/(?:,|;|،|\n|•|\band\b|\bwith\b|\bplus\b|\bincluding\b|\bهمراه با\b|\bهمچنین\b|\bشامل\b)/gi) ||
    []
  ).length;
  if (clauseSeparators >= 3) {
    score += 2;
    signals.push('multi-part-deliverables');
  } else if (clauseSeparators >= 1) {
    score += 1;
    signals.push('compound-requirements');
  }

  const highStakesMatches = (
    combined.match(
      /(?:architecture|full[- ]?stack|end[- ]?to[- ]?end|production|enterprise|distributed|microservice|security|compliance|audit|migration|strategy|roadmap|platform|pipeline|multi[- ]?tenant|schema|dashboard|tax|legal|clinical|protocol|معماری|سازمانی|یکپارچه|جامع|زیرساخت|امنیت|مقیاس|استراتژی|نقشه راه|داشبورد|پایگاه داده|تحلیل کامل|قوانین|مالیات|پروتکل|چندمرحله)/gi
    ) || []
  ).length;
  if (highStakesMatches >= 2) {
    score += 2;
    signals.push('high-stakes-architecture');
  } else if (highStakesMatches === 1) {
    score += 1;
    signals.push('domain-rigor');
  }

  if (cleanDomain.length > 0) {
    score += 1;
    signals.push('custom-specialty');
  }

  if (hasThreadHistory) {
    score += 1;
    signals.push('chained-iteration');
  }

  if (score >= 4) {
    return {
      complexity: 'broad',
      minQuestions: 5,
      maxQuestions: 8,
      recommendedQuestions: score >= 6 ? 7 : 6,
      signals,
      labelFa: 'پروژه گسترده / تخصصی (مصاحبه عمیق چندبعدی)',
      labelEn: 'Broad / High-Stakes Scope (Deep Multi-Dimension Interview)',
    };
  }

  if (score >= 2) {
    return {
      complexity: 'moderate',
      minQuestions: 4,
      maxQuestions: 6,
      recommendedQuestions: 5,
      signals,
      labelFa: 'نیاز با جزئیات متوسط (مصاحبه هدفمند)',
      labelEn: 'Moderate Scope (Targeted Technical Interview)',
    };
  }

  return {
    complexity: 'focused',
    minQuestions: 2,
    maxQuestions: 4,
    recommendedQuestions: words.length > 0 && words.length <= 6 ? 2 : 3,
    signals,
    labelFa: 'درخواست متمرکز (سوالات سریع و دقیق)',
    labelEn: 'Focused Request (Sharp High-Signal Questions)',
  };
}

/**
 * Generates a scope-adaptive set of domain-specific, technical clarifying questions
 * acting as a "Senior Domain Specialist & Interviewer" tailored to `userInput` and `customDomain`.
 * Narrow requests produce 2–4 sharp questions; broad/high-stakes requests produce 5–8 grouped questions.
 */
export function getDefaultClarifyingQuestions(
  category: CategoryId,
  uiLang: 'fa' | 'en',
  userInput = '',
  customDomain = '',
  options?: { hasThreadHistory?: boolean }
): ClarifyingQuestion[] {
  const cleanedInput = userInput.trim();
  const cleanedDomain = customDomain.trim();
  const scope = assessRequestScope(
    cleanedInput,
    cleanedDomain,
    category,
    Boolean(options?.hasThreadHistory)
  );
  const topicSnippetFa =
    cleanedDomain && cleanedInput.length > 3
      ? `«${cleanedInput.slice(0, 40)}${cleanedInput.length > 40 ? '...' : ''}» (حوزه تخصصی: ${cleanedDomain})`
      : cleanedInput.length > 3
      ? `«${cleanedInput.slice(0, 48)}${cleanedInput.length > 48 ? '...' : ''}»`
      : cleanedDomain || 'این پروژه تخصصی';
  const topicSnippetEn =
    cleanedDomain && cleanedInput.length > 3
      ? `"${cleanedInput.slice(0, 40)}${cleanedInput.length > 40 ? '...' : ''}" (Specialty: ${cleanedDomain})`
      : cleanedInput.length > 3
      ? `"${cleanedInput.slice(0, 48)}${cleanedInput.length > 48 ? '...' : ''}"`
      : cleanedDomain || 'this specialized task';

  const makeCustomDomainQuestionFa = (): ClarifyingQuestion | null =>
    cleanedDomain
      ? {
          id: 'q_domain',
          groupFa: 'استانداردهای حوزه تخصصی',
          groupEn: 'Domain Standards',
          question: `در تخصص «${cleanedDomain}»، کدام استاندارد، چارچوب قانونی یا مرجع فنی باید به عنوان معیار اصلی اعمال شود؟`,
          options: [
            `انطباق کامل با استانداردها و مقررات به‌روز در «${cleanedDomain}»`,
            `تحلیل تطبیقی و هشدار صریح درباره نقاط پرریسک در «${cleanedDomain}»`,
            `پیاده‌سازی عملیاتی آماده اجرا با مثال‌های بومی «${cleanedDomain}»`,
          ],
          allowCustom: true,
        }
      : null;

  const makeCustomDomainQuestionEn = (): ClarifyingQuestion | null =>
    cleanedDomain
      ? {
          id: 'q_domain',
          groupFa: 'استانداردهای حوزه تخصصی',
          groupEn: 'Domain Standards',
          question: `Within ${cleanedDomain}, which regulatory standard, technical convention, or failure threshold must govern every decision?`,
          options: [
            `Strict adherence to current production standards & compliance in ${cleanedDomain}`,
            `Explicit trade-off and risk audit highlighting common pitfalls in ${cleanedDomain}`,
            `Applied field-ready implementation with concrete ${cleanedDomain} examples`,
          ],
          allowCustom: true,
        }
      : null;

  let pool: ClarifyingQuestion[] = [];

  if (uiLang === 'fa') {
    switch (category) {
      case 'excel':
        pool = [
          {
            id: 'q1',
            groupFa: 'معماری و موتور محاسباتی',
            groupEn: 'Engine & Architecture',
            question: `برای پیاده‌سازی ${topicSnippetFa}، محیط اجرایی و موتور محاسباتی هدف شما کدام است؟`,
            options: [
              'Excel 365 (توابع داینامیک XLOOKUP، LET، LAMBDA)',
              'Google Sheets (توابع ARRAYFORMULA و QUERY)',
              'اکسل کلاسیک + ماکرونویسی VBA / Power Query',
            ],
            allowCustom: true,
          },
          {
            id: 'q2',
            groupFa: 'مدل داده و شیت‌ها',
            groupEn: 'Data Schema',
            question: 'ساختار ورودی داده‌ها و نحوه ارتباط شیت‌ها چگونه طراحی شود؟',
            options: [
              'جدول تراکنش‌های خام + شیت داشبورد مدیریتی مجزا',
              'مدل یکپارچه تک‌شیتی با ستون‌های محاسباتی خودکار',
              'ارتباط چندجدولی (Relational) با کلیدهای یکتا و اعتبارسنجی',
            ],
            allowCustom: true,
          },
          {
            id: 'q3',
            groupFa: 'کنترل خطا و موارد مرزی',
            groupEn: 'Edge Cases & Guardrails',
            question: 'مدیریت خطاها، مقادیر خالی و موارد مرزی (Edge Cases) چگونه کنترل شود؟',
            options: [
              'پوشش کامل با IFERROR + قوانین Data Validation سخت‌گیرانه',
              'هشدار بصری با Conditional Formatting برای داده‌های نامعتبر',
              'محاسبه خالص همراه با گزارش مغایرت‌گیری خودکار',
            ],
            allowCustom: true,
          },
          {
            id: 'q4',
            groupFa: 'خروجی و مستندسازی',
            groupEn: 'Deliverable Contract',
            question: 'خروجی نهایی علاوه بر فرمول‌های دقیق شامل چه مستندات فنی باشد؟',
            options: [
              'فرمول‌های آماده کپی + اسکیمای ستون‌ها + داده نمونه تست‌شده',
              'راهنمای گام‌به‌گام پیاده‌سازی Pivot Table و نمودارهای تعاملی',
              'اسکریپت خودکارسازی + چک‌لیست ممیزی و کنترل صحت فرمول‌ها',
            ],
            allowCustom: true,
          },
          {
            id: 'q5',
            groupFa: 'مقیاس و کارایی فایل',
            groupEn: 'Scale & Performance',
            question: 'حجم ردیف‌های داده و حساسیت سرعت محاسبه (Recalculation) چقدر است؟',
            options: [
              'داده حجیم (+۵۰ هزار ردیف)؛ پرهیز از توابع پرمصرف مثل OFFSET/INDIRECT',
              'داده ماهانه متوسط با نیاز به به‌روزرسانی خودکار از فایل‌های CSV',
              'مدل گزارش‌گیری سریع مدیریتی بدون محدودیت حجمی خاص',
            ],
            allowCustom: true,
          },
          {
            id: 'q6',
            groupFa: 'شاخص‌های کلیدی و تحلیل',
            groupEn: 'KPI & Success Criteria',
            question: 'کدام شاخص‌های تصمیم‌سازی یا نسبت‌های تحلیلی باید در لایه گزارش برجسته شوند؟',
            options: [
              'مقایسه دوره‌ای (MoM / YoY) و انحراف از بودجه (Variance)',
              'تحلیل حاشیه سود، نقطه سر‌به‌سر و جریان نقدینگی',
              'کنترل موجودی، نقطه سفارش و رتبه‌بندی اقلام پرفروش',
            ],
            allowCustom: true,
          },
          {
            id: 'q7',
            groupFa: 'امنیت و سطح دسترسی کاربران',
            groupEn: 'Governance & Safety',
            question: 'چه محدودیت‌هایی برای جلوگیری از خراب شدن فرمول‌ها توسط اپراتورها لازم است؟',
            options: [
              'قفل‌گذاری سلول‌های فرمول (Sheet Protection) و تفکیک ستون ورودی/خروجی',
              'ثبت تاریخچه تغییرات و ستون Audit Check برای تطبیق جمع کل‌ها',
              'استفاده یکپارچه بدون نیاز به محدودیت دسترسی خاص',
            ],
            allowCustom: true,
          },
        ];
        break;
      case 'coding':
        pool = [
          {
            id: 'q1',
            groupFa: 'معماری و استک فنی',
            groupEn: 'Stack & Runtime',
            question: `برای معماری و توسعه ${topicSnippetFa}، پشته فناوری (Tech Stack) و استاندارد کدنویسی مدنظر چیست؟`,
            options: [
              'TypeScript / React / Next.js با تایپ‌سیفتی سخت‌گیرانه',
              'Python (FastAPI / Django / Data Pipeline) با معماری ماژولار',
              'Node.js / Go / PostgreSQL با تمرکز بر مقیاس‌پذیری و کارایی بالا',
            ],
            allowCustom: true,
          },
          {
            id: 'q2',
            groupFa: 'الگوی طراحی و لایه داده',
            groupEn: 'Architecture & Data',
            question: 'الگوی معماری، مدیریت وضعیت (State) و لایه ذخیره‌سازی چگونه لحاظ شود؟',
            options: [
              'معماری Clean / Layered با جداسازی کامل منطق تجاری و API',
              'کامپوننت/سرویس مستقل (Self-Contained) بدون وابستگی خارجی اضافه',
              'معماری Event-Driven همراه با کشینگ، صف و تراکنش اتمیک دیتابیس',
            ],
            allowCustom: true,
          },
          {
            id: 'q3',
            groupFa: 'امنیت و تاب‌آوری',
            groupEn: 'Security & Resilience',
            question: 'چه سطحی از امنیت، مدیریت خطا (Error Handling) و بهینه‌سازی عملکرد نیاز است؟',
            options: [
              'اعتبارسنجی ورودی (Zod/Schema)، مدیریت استثنائات و لاگینگ کامل',
              'بهینه‌سازی پیچیدگی زمانی/حافظه (Big-O) و جلوگیری از Race Condition',
              'پوشش امنیتی OWASP، احراز هویت و محدودسازی نرخ درخواست (Rate Limit)',
            ],
            allowCustom: true,
          },
          {
            id: 'q4',
            groupFa: 'تحویل و تست خودکار',
            groupEn: 'Deliverables & Testing',
            question: 'ساختار تحویل کد و تست‌های تایید کیفیت (Verification) چگونه باشد؟',
            options: [
              'کد کامل Production-Ready + تست‌های واحد (Unit Tests) و موارد مرزی',
              'پیاده‌سازی ماژولار فایل‌به‌فایل همراه با مستندات معماری و API',
              'کد اجرایی بهینه و تمیز بدون توضیحات حاشیه‌ای اضافه',
            ],
            allowCustom: true,
          },
          {
            id: 'q5',
            groupFa: 'قراردادها و ورودی/خروجی',
            groupEn: 'Inputs & Contracts',
            question: 'فرمت دقیق ورودی‌ها، خروجی‌ها و قراردادهای API/تایپ‌ها چگونه تعریف شود؟',
            options: [
              'تعریف کامل Interface / Schema به همراه کدهای وضعیت HTTP و Payload نمونه',
              'مدیریت سازگاری با نسخه‌های قبلی (Backwards Compatibility) و Migration ایمن',
              'ساختار سبک و مستقیم با کمترین لایه انتزاع',
            ],
            allowCustom: true,
          },
          {
            id: 'q6',
            groupFa: 'محدودیت‌های استقرار و محیط اجرا',
            groupEn: 'Deployment & Constraints',
            question: 'محیط استقرار و محدودیت‌های زیرساختی هدف کدام است؟',
            options: [
              'کانتینر Docker / سرویس‌های ابری با Observability و Health Check',
              'اجرای سمت کلاینت / مرورگر با تمرکز بر حجم باندل و رندر سریع',
              'اجرای CLI یا اسکریپت محلی بدون نیاز به سرویس جانبی',
            ],
            allowCustom: true,
          },
          {
            id: 'q7',
            groupFa: 'موارد مرزی و شکست‌های احتمالی',
            groupEn: 'Failure Modes',
            question: 'مهم‌ترین سناریوی شکست یا گلوگاه فنی که کد حتماً باید خنثی کند چیست؟',
            options: [
              'تایم‌اوت شبکه، تکرار درخواست (Idempotency) و بازیابی خودکار',
              'ورودی‌های ناقص/مخرب، سرریز حافظه و قفل‌شدگی همزمانی',
              'مغایرت داده در بارگذاری مجدد و از دست رفتن وضعیت کاربر',
            ],
            allowCustom: true,
          },
        ];
        break;
      case 'image':
        pool = [
          {
            id: 'q1',
            groupFa: 'سبک و رسانه بصری',
            groupEn: 'Visual Style & Medium',
            question: `برای کارگردانی هنری ${topicSnippetFa}، سبک بصری و زیبایی‌شناسی (Aesthetic) دقیق چیست؟`,
            options: [
              'عکاسی سینمایی فوق‌واقع‌گرایانه (Photorealistic 8K Editorial)',
              'طراحی کانسپت آرت، سایبرپانک یا رندر سه‌بعدی (Octane / Unreal 5)',
              'تصویرسازی مینیمال، وکتور مدرن و هویت بصری تجاری (Brand Identity)',
            ],
            allowCustom: true,
          },
          {
            id: 'q2',
            groupFa: 'دوربین و نورپردازی',
            groupEn: 'Camera & Lighting',
            question: 'تنظیمات اپتیک دوربین، زاویه دید و نورپردازی صحنه چگونه مهندسی شود؟',
            options: [
              'لنز 85mm f/1.4، عمق میدان سینمایی (Bokeh) و نورپردازی حجمی طلایی',
              'لنز واید 24mm، زاویه دید حماسی و نورپردازی استودیویی Rim Light',
              'نمای ماکرو/ایزومتریک دقیق با نورپردازی سافت‌باکس بدون سایه تند',
            ],
            allowCustom: true,
          },
          {
            id: 'q3',
            groupFa: 'رنگ، بافت و اتمسفر',
            groupEn: 'Texture & Palette',
            question: 'پالت رنگی، بافت متریال‌ها (Textures) و اتمسفر محیط چگونه تنظیم شود؟',
            options: [
              'کنتراست بالا (Teal & Orange) با جزئیات میکروسکوپی بافت و پوست',
              'پالت رنگی پاستلی/خنثی، سطوح مات و فضای مینیمال استودیویی',
              'رنگ‌های نئونی اشباع، بازتاب‌های آینه‌ای (Ray-Traced) و فضای اتمسفریک',
            ],
            allowCustom: true,
          },
          {
            id: 'q4',
            groupFa: 'پارامترهای فنی و خروجی',
            groupEn: 'Render Parameters',
            question: 'نسبت تصویر (Aspect Ratio) و پارامترهای فنی موتور رندر چیست؟',
            options: [
              'افقی سینمایی 16:9 (--ar 16:9 --v 6.1 --stylize 250 --q 2)',
              'عمودی استوری/پوستر 9:16 (--ar 9:16 --v 6.1 --style raw)',
              'مربعی ۱:۱ همراه با Negative Prompt برای حذف نقایص بصری',
            ],
            allowCustom: true,
          },
          {
            id: 'q5',
            groupFa: 'ترکیب‌بندی و فضای منفی',
            groupEn: 'Composition & Framing',
            question: 'چیدمان سوژه در کادر و نیاز به فضای خالی برای تایپوگرافی چگونه باشد؟',
            options: [
              'قانون یک‌سوم با فضای منفی سمت چپ/بالا برای درج تیتر تبلیغاتی',
              'تقارن مرکزی مقتدرانه با تمرکز کامل روی سوژه اصلی',
              'صحنه شلوغ و داستانی با عمق چندلایه (Foreground / Midground / Background)',
            ],
            allowCustom: true,
          },
          {
            id: 'q6',
            groupFa: 'محدودیت‌ها و Negative Prompt',
            groupEn: 'Artifacts & Exclusions',
            question: 'چه عناصر بصری باید اکیداً از خروجی حذف شوند؟',
            options: [
              'حذف متن‌های به‌هم‌ریخته، انگشتان اضافه، اعوجاج چهره و واترمارک',
              'حذف شلوغی پس‌زمینه و سایه‌های مزاحم جهت استفاده در فروشگاه اینترنتی',
              'حذف فیلترهای مصنوعی و حفظ بافت کاملاً طبیعی و مستند',
            ],
            allowCustom: true,
          },
        ];
        break;
      case 'academic':
        pool = [
          {
            id: 'q1',
            groupFa: 'نوع پژوهش و سطح علمی',
            groupEn: 'Scholarly Tier',
            question: `در نگارش یا تحلیل علمی ${topicSnippetFa}، نوع خروجی و مقطع پژوهش کدام است؟`,
            options: [
              'مقاله پژوهشی/مروری (ISI / Scopus) در سطح تحصیلات تکمیلی',
              'پروپوزال، پایان‌نامه یا ساختار دفاع علمی همراه با بیان مسئله',
              'نقد روش‌شناختی، پیشینه پژوهش (Literature Review) و سنتز تئوریک',
            ],
            allowCustom: true,
          },
          {
            id: 'q2',
            groupFa: 'روش‌شناسی و تحلیل',
            groupEn: 'Methodology',
            question: 'چارچوب روش‌شناسی (Methodology) و رویکرد تحلیلی پژوهش چیست؟',
            options: [
              'کمی و آماری (فرضیه، متغیرهای مستقل/وابسته، آزمون‌های استنباطی)',
              'کیفی یا ترکیبی (تحلیل مضمون، نظریه داده‌بنیاد، مطالعه موردی)',
              'مبتنی بر شبیه‌سازی، الگوریتم، مدل‌سازی ریاضی و مقایسه بنچمارک',
            ],
            allowCustom: true,
          },
          {
            id: 'q3',
            groupFa: 'ساختار و استناددهی',
            groupEn: 'Format & Citations',
            question: 'استاندارد استناددهی، ساختار بخش‌بندی و لحن آکادمیک چگونه رعایت شود؟',
            options: [
              'ساختار استاندارد IMRaD با لحن رسمی آکادمیک و فرمت استناد APA 7th',
              'فرمت مهندسی IEEE با تمرکز بر فرمول‌بندی، جداول مقایسه‌ای و معماری',
              'ساختار تحلیلی-استدلالی همراه با شناسایی شکاف پژوهشی (Research Gap)',
            ],
            allowCustom: true,
          },
          {
            id: 'q4',
            groupFa: 'دقت علمی و محدودیت‌ها',
            groupEn: 'Epistemic Guardrails',
            question: 'چه محدودیت‌های علمی و معیارهای اعتبارسنجی در خروجی اعمال شود؟',
            options: [
              'پرهیز کامل از کلی‌گویی یا منبع‌سازی جعلی، تفکیک یافته‌ها از تفاسیر',
              'ارائه جداول مقایسه تطبیقی ادبیات پژوهش + پیشنهادهای پژوهشی آینده',
              'تدوین متن دوزبانه (فارسی تخصصی + معادل دقیق اصطلاحات انگلیسی)',
            ],
            allowCustom: true,
          },
          {
            id: 'q5',
            groupFa: 'جامعه آماری و ابزار سنجش',
            groupEn: 'Data & Variables',
            question: 'متغیرهای کلیدی، ابزار گردآوری داده یا مجموعه داده معیار (Benchmark) چیست؟',
            options: [
              'تعریف عملیاتی متغیرها همراه با شاخص‌های روایی و پایایی (Validity/Reliability)',
              'استفاده از دیتاست‌های استاندارد بین‌المللی و متریک‌های کمی (F1, RMSE, p-value)',
              'چارچوب تحلیلی مفهومی بدون نیاز به محاسبات آماری خام',
            ],
            allowCustom: true,
          },
          {
            id: 'q6',
            groupFa: 'دفاع در برابر داوران',
            groupEn: 'Reviewer Critique',
            question: 'آیا خروجی باید انتقادات احتمالی داوران (Peer Reviewers) را پیش‌بینی و پاسخ دهد؟',
            options: [
              'بله، درج بخش Threats to Validity و پاسخ به نقدهای روش‌شناختی رایج',
              'تمرکز بر شفافیت گام‌های آزمایش برای تکرارپذیری (Reproducibility)',
              'فقط ارائه متن اصلی منسجم بدون بخش دفاع داوری',
            ],
            allowCustom: true,
          },
        ];
        break;
      case 'psychology':
        pool = [
          {
            id: 'q1',
            groupFa: 'رویکرد بالینی و نظری',
            groupEn: 'Therapeutic Paradigm',
            question: `برای تحلیل یا مداخله در موضوع ${topicSnippetFa}، رویکرد نظری و درمانی مبنا کدام است؟`,
            options: [
              'درمان شناختی-رفتاری (CBT) و بازسازی خطاهای شناختی',
              'رویکرد پذیرش و تعهد (ACT) و طرحواره‌درمانی (Schema Therapy)',
              'روانشناسی سازمانی، کوچینگ عملکرد و علوم اعصاب رفتاری',
            ],
            allowCustom: true,
          },
          {
            id: 'q2',
            groupFa: 'مخاطب و کاربرد',
            groupEn: 'Audience & Context',
            question: 'مخاطب هدف و کاربری این پروتکل روانشناختی چیست؟',
            options: [
              'پروتکل خودیاری ساختاریافته و تمرین‌های عملی روزانه برای فرد',
              'طرح جلسه و کیس‌فرمولاسیون تخصصی ویژه درمانگر / مشاور',
              'محتوای آموزشی-تحلیلی مبتنی بر شواهد علمی (Evidence-Based)',
            ],
            allowCustom: true,
          },
          {
            id: 'q3',
            groupFa: 'ابزارها و تکنیک‌های مداخله',
            groupEn: 'Tools & Exercises',
            question: 'چه ابزارهای سنجش، تمرین‌های رفتاری یا تکنیک‌های عملی در خروجی گنجانده شود؟',
            options: [
              'جدول ثبت افکار ناکارآمد + تکنیک‌های مواجهه و تنظیم هیجان گام‌به‌گام',
              'سوالات سقراطی عمیق + تمرین‌های ذهن‌آگاهی و اقدام متعهدانه',
              'چک‌لیست ارزیابی شاخص‌های رفتاری + برنامه پیگیری هفتگی قابل اندازه‌گیری',
            ],
            allowCustom: true,
          },
          {
            id: 'q4',
            groupFa: 'اخلاق حرفه‌ای و مرزبندی',
            groupEn: 'Ethics & Tone',
            question: 'لحن بیان و ملاحظات اخلاقی/حرفه‌ای چگونه تنظیم شود؟',
            options: [
              'همدلانه، غیرقضاوتی، علمی و همراه با مرزبندی اخلاقی دقیق (عدم تشخیص قطعی)',
              'تحلیلی، ساختاریافته و بالینی بر اساس ملاک‌های استاندارد تشخیصی',
              'انگیزشی-عملی با تمرکز بر تغییر عادت‌های خرد و پایداری رفتاری',
            ],
            allowCustom: true,
          },
          {
            id: 'q5',
            groupFa: 'موارد احتیاط و ارجاع',
            groupEn: 'Risk Boundaries',
            question: 'در مواجهه با علائم شدید یا بحران چه پروتکل ایمنی لحاظ شود؟',
            options: [
              'درج علائم هشداردهنده (Red Flags) و توصیه صریح به ارجاع تخصصی',
              'ارائه تکنیک‌های آرام‌سازی فوری (Grounding) پیش از تمرین‌های عمیق',
              'موضوع غیربالینی و متمرکز بر بهره‌وری و مهارت‌های ارتباطی روزمره است',
            ],
            allowCustom: true,
          },
        ];
        break;
      case 'content':
        pool = [
          {
            id: 'q1',
            groupFa: 'کانال و قیف بازاریابی',
            groupEn: 'Channel & Funnel',
            question: `برای تولید و مهندسی محتوای ${topicSnippetFa}، کانال انتشار و هدف قیف بازاریابی چیست؟`,
            options: [
              'مقاله سئو محور عمیق (Pillar Content) برای رتبه یک گوگل و جذب ارگانیک',
              'لندینگ‌پیج فروش و کپی‌رایتینگ مستقیم (Direct-Response) با نرخ تبدیل بالا',
              'سناریوی ویدیویی، رشته‌محتوای لینکدین/اینستاگرام و وایرال مارکتینگ',
            ],
            allowCustom: true,
          },
          {
            id: 'q2',
            groupFa: 'پرسونای مخاطب',
            groupEn: 'Target Persona',
            question: 'پرسونای مخاطب هدف و سطح آگاهی او (Customer Awareness) در چه مرحله‌ای است؟',
            options: [
              'مخاطب متخصص و تصمیم‌گیرنده (B2B / فنی) نیازمند داده و استدلال دقیق',
              'کاربر آگاه به مسئله (Problem-Aware) که به دنبال مقایسه و راه‌حل عملی است',
              'مخاطب عمومی که با قلاب احساسی/داستانی (Storytelling Hook) جذب می‌شود',
            ],
            allowCustom: true,
          },
          {
            id: 'q3',
            groupFa: 'چارچوب متقاعدسازی',
            groupEn: 'Copywriting Framework',
            question: 'کدام چارچوب کپی‌رایتینگ و ساختار متقاعدسازی در نگارش اعمال شود؟',
            options: [
              'چارچوب AIDA / PAS (مسئله، تشدید دغدغه، راه‌حل، دعوت به اقدام قدرتمند)',
              'ساختار سئو معنایی (Semantic SEO) با تگ‌های H1-H3، اسکیما و کلمات کلیدی LSI',
              'چارچوب داستان‌سرایی قهرمان (Hero’s Journey) + اثبات اجتماعی (Social Proof)',
            ],
            allowCustom: true,
          },
          {
            id: 'q4',
            groupFa: 'محدودیت‌ها و فرمت تحویل',
            groupEn: 'Voice & Format',
            question: 'محدودیت‌های نگارشی، لحن برند (Tone of Voice) و فرمت تحویل چگونه باشد؟',
            options: [
              'لحن مقتدر، تخصصی و بدون کلیشه‌های تبلیغاتی به همراه CTAهای متنوع',
              'تقویم محتوایی جدول‌بندی‌شده (عنوان، قلاب، بدنه، CTA و کلمات کلیدی)',
              'متن نهایی آماده انتشار با پاراگراف‌های کوتاه، بولت‌پوینت و خوانایی بالا',
            ],
            allowCustom: true,
          },
          {
            id: 'q5',
            groupFa: 'سئو و تمایز رقابتی',
            groupEn: 'SEO & Differentiation',
            question: 'چگونه این محتوا از رقبای مشابه متمایز شود و ارزش منحصربه‌فرد ارائه دهد؟',
            options: [
              'درج مثال‌های واقعی، داده‌های عددی و پاسخ مستقیم به سوالات متداول (FAQ)',
              'غلبه بر مهم‌ترین اعتراض خریدار (Objection Handling) در میانه متن',
              'بهینه‌سازی کامل تیترها برای نرخ کلیک (CTR) و قلاب ۳ ثانیه اول',
            ],
            allowCustom: true,
          },
          {
            id: 'q6',
            groupFa: 'شاخص موفقیت محتوا',
            groupEn: 'Success Metric',
            question: 'مهم‌ترین اقدام نهایی که مخاطب پس از مطالعه باید انجام دهد چیست؟',
            options: [
              'ثبت‌نام، رزرو دمو یا خرید مستقیم محصول',
              'ذخیره و اشتراک‌گذاری محتوا (Save & Share) در شبکه‌های اجتماعی',
              'افزایش ماندگاری در صفحه و کلیک روی لینک‌های داخلی هدف',
            ],
            allowCustom: true,
          },
        ];
        break;
      default:
        pool = [
          {
            id: 'q1',
            groupFa: 'هدف و خروجی ملموس',
            groupEn: 'Objective & Deliverable',
            question: `برای اجرای دقیق ${topicSnippetFa}، هدف اصلی و خروجی ملموس مدنظر شما چیست؟`,
            options: [
              'طراحی استراتژی، نقشه راه عملیاتی و برنامه اجرایی گام‌به‌گام',
              'حل مسئله تخصصی، عیب‌یابی دقیق و ارائه راه‌حل مهندسی‌شده',
              'تدوین مستندات کامل، چارچوب تصمیم‌گیری و جدول ارزیابی شاخص‌ها',
            ],
            allowCustom: true,
          },
          {
            id: 'q2',
            groupFa: 'مخاطب و عمق تخصصی',
            groupEn: 'Audience & Depth',
            question: 'مخاطب نهایی این خروجی کیست و چه سطحی از عمق فنی مورد نیاز است؟',
            options: [
              'سطح ارشد و تخصصی (Enterprise / Senior Level) با حداکثر جزئیات فنی',
              'سطح اجرایی و مدیریتی با تمرکز بر بهره‌وری، شاخص‌های کلیدی (KPI) و نتیجه',
              'سطح آموزشی و کاربردی با توضیحات شفاف و مثال‌های واقعی مرحله‌به‌مرحله',
            ],
            allowCustom: true,
          },
          {
            id: 'q3',
            groupFa: 'محدودیت‌ها و استانداردها',
            groupEn: 'Constraints & Standards',
            question: 'چه محدودیت‌ها، مفروضات یا استانداردهایی باید به صورت سخت‌گیرانه رعایت شوند؟',
            options: [
              'حذف کامل کلی‌گویی، ارائه راه‌حل ۱۰۰٪ قابل اجرا و پوشش ریسک‌ها',
              'بهینه‌سازی برای کمترین هزینه/زمان اجرا با منابع محدود',
              'رعایت استانداردهای بین‌المللی صنعت به همراه معیارهای کنترل کیفیت',
            ],
            allowCustom: true,
          },
          {
            id: 'q4',
            groupFa: 'ساختار و فرمت تحویل',
            groupEn: 'Output Schema',
            question: 'ساختار و فرمت نهایی خروجی چگونه سازماندهی شود؟',
            options: [
              'ساختار ماژولار شامل: تحلیل، گام‌های اجرایی، جدول عملیاتی و چک‌لیست',
              'خروجی مستقیم، فشرده و آماده بهره‌برداری فوری بدون مقدمه‌چینی',
              'گزارش جامع تحلیلی به همراه مقایسه سناریوها و پیشنهاد بهینه‌سازی',
            ],
            allowCustom: true,
          },
          {
            id: 'q5',
            groupFa: 'موارد مرزی و ریسک‌ها',
            groupEn: 'Edge Cases & Risks',
            question: 'کدام ریسک، سناریوی استثنایی یا خطای رایج باید در خروجی پیشگیری شود؟',
            options: [
              'ارائه ماتریس ریسک + برنامه جایگزین (Fallback Plan) برای شرایط بحرانی',
              'شناسایی پیش‌فرض‌های پنهان و تنگناهای اجرایی پیش از شروع کار',
              'فقط تمرکز بر مسیر اصلی اجرا بدون شاخه‌برگ اضافی',
            ],
            allowCustom: true,
          },
          {
            id: 'q6',
            groupFa: 'معیار موفقیت و راستی‌آزمایی',
            groupEn: 'Success Criteria',
            question: 'چگونه کیفیت و موفقیت خروجی تولیدشده در عمل سنجیده می‌شود؟',
            options: [
              'چک‌لیست خودارزیابی کمی با معیارهای پذیرش قابل اندازه‌گیری',
              'مثال کاربردی کامل و سناریوی تست واقعی منطبق با مسئله',
              'مقایسه قبل و بعد و شاخص‌های کلیدی عملکرد (KPI)',
            ],
            allowCustom: true,
          },
        ];
        break;
    }

    const customQ = makeCustomDomainQuestionFa();
    if (customQ) {
      pool = [pool[0], customQ, ...pool.slice(1)];
    }
  } else {
    switch (category) {
      case 'excel':
        pool = [
          {
            id: 'q1',
            groupFa: 'معماری و موتور محاسباتی',
            groupEn: 'Engine & Architecture',
            question: `For ${topicSnippetEn}, which spreadsheet engine and formula standard should we target?`,
            options: [
              'Excel 365 Dynamic Arrays (XLOOKUP, LET, LAMBDA, FILTER)',
              'Google Sheets (ARRAYFORMULA, QUERY, Apps Script)',
              'Cross-compatible Excel + Power Query / VBA automation',
            ],
            allowCustom: true,
          },
          {
            id: 'q2',
            groupFa: 'مدل داده و شیت‌ها',
            groupEn: 'Data Schema',
            question: 'How is your underlying data schema structured across sheets?',
            options: [
              'Normalized raw transactions table + separate executive dashboard',
              'Single-sheet model with automated helper columns & KPI summary',
              'Multi-table relational workbook with lookup keys & validation tables',
            ],
            allowCustom: true,
          },
          {
            id: 'q3',
            groupFa: 'کنترل خطا و موارد مرزی',
            groupEn: 'Edge Cases & Guardrails',
            question: 'What level of error handling, edge-case protection, and validation is required?',
            options: [
              'Strict IFERROR fallbacks + Data Validation rules for dirty inputs',
              'Automated Conditional Formatting alerts for anomalies & missing rows',
              'Audit-ready reconciliation checks and circular-reference guards',
            ],
            allowCustom: true,
          },
          {
            id: 'q4',
            groupFa: 'خروجی و مستندسازی',
            groupEn: 'Deliverable Contract',
            question: 'What exact deliverables should the final prompt demand?',
            options: [
              'Copy-ready formulas + column schema + realistic sample dataset',
              'Full dashboard architecture + PivotTable & dynamic chart setup steps',
              'VBA/Office Script macro code + formula verification checklist',
            ],
            allowCustom: true,
          },
          {
            id: 'q5',
            groupFa: 'مقیاس و کارایی فایل',
            groupEn: 'Scale & Performance',
            question: 'What row volume and recalculation performance constraints apply?',
            options: [
              'Large dataset (50k+ rows); avoid volatile functions like OFFSET/INDIRECT',
              'Monthly recurring import pipeline with automated CSV/Power Query refresh',
              'Compact management workbook with zero strict performance limits',
            ],
            allowCustom: true,
          },
          {
            id: 'q6',
            groupFa: 'شاخص‌های کلیدی و تحلیل',
            groupEn: 'KPI & Success Criteria',
            question: 'Which analytical KPIs or variance metrics must headline the report?',
            options: [
              'MoM / YoY growth trends and budget-vs-actual variance alerts',
              'Gross/net margin, break-even analysis, and cashflow forecasting',
              'Stock turnover, reorder thresholds, and SKU profitability ranking',
            ],
            allowCustom: true,
          },
          {
            id: 'q7',
            groupFa: 'امنیت و سطح دسترسی کاربران',
            groupEn: 'Governance & Safety',
            question: 'What workbook protection or audit trail rules prevent accidental formula breakage?',
            options: [
              'Locked formula cells with isolated input columns and reconciliation checksums',
              'Dedicated audit-check banner flagging imbalanced totals immediately',
              'Open editable template without locked ranges',
            ],
            allowCustom: true,
          },
        ];
        break;
      case 'coding':
        pool = [
          {
            id: 'q1',
            groupFa: 'معماری و استک فنی',
            groupEn: 'Stack & Runtime',
            question: `For architecting ${topicSnippetEn}, what is the target tech stack and runtime environment?`,
            options: [
              'TypeScript / React / Next.js with strict type safety',
              'Python (FastAPI / AsyncIO / Data Pipeline) with modular typing',
              'Node.js / Go / PostgreSQL optimized for high throughput',
            ],
            allowCustom: true,
          },
          {
            id: 'q2',
            groupFa: 'الگوی طراحی و لایه داده',
            groupEn: 'Architecture & Data',
            question: 'Which architectural pattern, state management, and data layer constraints apply?',
            options: [
              'Clean / Hexagonal architecture with decoupled domain & API layers',
              'Self-contained, zero-dependency modular implementation',
              'Event-driven / transactional design with concurrency & caching guards',
            ],
            allowCustom: true,
          },
          {
            id: 'q3',
            groupFa: 'امنیت و تاب‌آوری',
            groupEn: 'Security & Resilience',
            question: 'What non-functional requirements (security, error handling, performance) are critical?',
            options: [
              'Strict schema validation (Zod), typed error recovery & structured logging',
              'Optimal algorithmic complexity (Big-O) & memory-safe streaming',
              'OWASP security hardening, auth guards & idempotency enforcement',
            ],
            allowCustom: true,
          },
          {
            id: 'q4',
            groupFa: 'تحویل و تست خودکار',
            groupEn: 'Deliverables & Testing',
            question: 'How should the code deliverables and verification suite be structured?',
            options: [
              'Production-ready code (zero placeholders) + unit & edge-case tests',
              'File-by-file modular implementation + API contract documentation',
              'Pure executable code blocks with concise inline architectural notes',
            ],
            allowCustom: true,
          },
          {
            id: 'q5',
            groupFa: 'قراردادها و ورودی/خروجی',
            groupEn: 'Inputs & Contracts',
            question: 'How strictly should interfaces, API payloads, and schema migrations be specified?',
            options: [
              'Full typed contracts, HTTP status mapping & backwards-compatible migrations',
              'Strict input sanitization + deterministic JSON response envelopes',
              'Lightweight internal functions without public API contracts',
            ],
            allowCustom: true,
          },
          {
            id: 'q6',
            groupFa: 'محدودیت‌های استقرار و محیط اجرا',
            groupEn: 'Deployment & Constraints',
            question: 'What runtime deployment constraints and observability hooks are expected?',
            options: [
              'Dockerized microservice with health checks, structured logs & graceful shutdown',
              'Browser/edge runtime prioritizing minimal bundle size and fast cold start',
              'Local CLI / background script with zero external infrastructure dependencies',
            ],
            allowCustom: true,
          },
          {
            id: 'q7',
            groupFa: 'موارد مرزی و شکست‌های احتمالی',
            groupEn: 'Failure Modes',
            question: 'Which specific failure mode or concurrency bottleneck must the implementation prevent?',
            options: [
              'Network timeouts, duplicate webhook/retry storms, and partial state corruption',
              'Memory leaks, unbounded queues, and race conditions under concurrent load',
              'Invalid user payloads and silent failures across async boundaries',
            ],
            allowCustom: true,
          },
        ];
        break;
      case 'image':
        pool = [
          {
            id: 'q1',
            groupFa: 'سبک و رسانه بصری',
            groupEn: 'Visual Style & Medium',
            question: `For art-directing ${topicSnippetEn}, what visual medium and aesthetic paradigm should dominate?`,
            options: [
              'Hyper-realistic 8K editorial photography & cinematic color grading',
              '3D Octane / Unreal Engine 5 render with physically based materials',
              'Minimalist vector identity, architectural visualization, or fine art',
            ],
            allowCustom: true,
          },
          {
            id: 'q2',
            groupFa: 'دوربین و نورپردازی',
            groupEn: 'Camera & Lighting',
            question: 'Which camera optics, focal length, composition, and lighting rig should be specified?',
            options: [
              '85mm f/1.4 prime lens, shallow depth of field, volumetric golden-hour rim light',
              '24mm wide-angle lens, dynamic low-angle framing, dramatic studio chiaroscuro',
              'Macro / isometric orthographic lens with diffused softbox three-point lighting',
            ],
            allowCustom: true,
          },
          {
            id: 'q3',
            groupFa: 'رنگ، بافت و اتمسفر',
            groupEn: 'Texture & Palette',
            question: 'How should surface textures, color palette, and atmospheric mood be engineered?',
            options: [
              'Micro-skin/fabric imperfections, high-contrast teal & amber cinema palette',
              'Matte minimalist surfaces, muted neutral tones, clean studio backdrop',
              'Ray-traced reflections, subsurface scattering, atmospheric fog & neon accents',
            ],
            allowCustom: true,
          },
          {
            id: 'q4',
            groupFa: 'پارامترهای فنی و خروجی',
            groupEn: 'Render Parameters',
            question: 'Which aspect ratio and engine parameters should conclude the prompt?',
            options: [
              '16:9 Widescreen (--ar 16:9 --v 6.1 --stylize 250 --q 2)',
              '9:16 Vertical Editorial (--ar 9:16 --v 6.1 --style raw)',
              '1:1 Square with explicit negative prompt constraints for artifact removal',
            ],
            allowCustom: true,
          },
          {
            id: 'q5',
            groupFa: 'ترکیب‌بندی و فضای منفی',
            groupEn: 'Composition & Framing',
            question: 'How should subject placement and negative space accommodate typography or branding?',
            options: [
              'Rule-of-thirds layout leaving clean negative space for headline overlays',
              'Commanding centered symmetry spotlighting the hero product or subject',
              'Layered environmental storytelling (foreground, midground, depth background)',
            ],
            allowCustom: true,
          },
          {
            id: 'q6',
            groupFa: 'محدودیت‌ها و Negative Prompt',
            groupEn: 'Artifacts & Exclusions',
            question: 'Which visual artifacts or unwanted elements must the negative prompt block?',
            options: [
              'Garbled text, anatomical distortions, extra limbs, watermarks, over-smoothing',
              'Cluttered backgrounds, harsh specular glare, and lens distortion',
              'Plastic AI sheen; preserve authentic organic film grain and texture',
            ],
            allowCustom: true,
          },
        ];
        break;
      case 'academic':
        pool = [
          {
            id: 'q1',
            groupFa: 'نوع پژوهش و سطح علمی',
            groupEn: 'Scholarly Tier',
            question: `For ${topicSnippetEn}, what is the target academic deliverable and scholarly tier?`,
            options: [
              'Peer-reviewed journal manuscript (Q1 ISI / Scopus / IEEE standard)',
              'Thesis proposal, dissertation chapter, or defense presentation framework',
              'Systematic literature review, meta-analysis, or theoretical synthesis',
            ],
            allowCustom: true,
          },
          {
            id: 'q2',
            groupFa: 'روش‌شناسی و تحلیل',
            groupEn: 'Methodology',
            question: 'Which research methodology and analytical paradigm underpins this work?',
            options: [
              'Quantitative empirical design (hypotheses, statistical modeling, p-values)',
              'Qualitative or mixed-methods (thematic coding, grounded theory, case study)',
              'Computational / algorithmic modeling with formal proofs & benchmark evaluation',
            ],
            allowCustom: true,
          },
          {
            id: 'q3',
            groupFa: 'ساختار و استناددهی',
            groupEn: 'Format & Citations',
            question: 'Which structural convention and citation standard must be enforced?',
            options: [
              'Strict IMRaD structure with APA 7th edition academic prose',
              'IEEE / ACM technical format with formal equations & comparative tables',
              'Critical synthesis highlighting research gaps, limitations & future directions',
            ],
            allowCustom: true,
          },
          {
            id: 'q4',
            groupFa: 'دقت علمی و محدودیت‌ها',
            groupEn: 'Epistemic Guardrails',
            question: 'What epistemic constraints and verification guardrails should be applied?',
            options: [
              'Zero fabricated citations, explicit assumption bounds & methodological rigor',
              'Include comparative literature synthesis matrix & construct validity checks',
              'High-density scholarly argumentation with operationalized variables',
            ],
            allowCustom: true,
          },
          {
            id: 'q5',
            groupFa: 'جامعه آماری و ابزار سنجش',
            groupEn: 'Data & Variables',
            question: 'How should variables, datasets, or evaluation metrics be operationalized?',
            options: [
              'Explicit independent/dependent/control variables with reliability thresholds',
              'Standard public benchmarks with quantitative metrics (F1, AUC, RMSE)',
              'Conceptual taxonomy and comparative qualitative coding rubric',
            ],
            allowCustom: true,
          },
          {
            id: 'q6',
            groupFa: 'دفاع در برابر داوران',
            groupEn: 'Reviewer Critique',
            question: 'Should the prompt enforce proactive defense against peer-reviewer objections?',
            options: [
              'Yes — include Threats to Validity and explicit methodological trade-offs',
              'Prioritize experimental reproducibility details and ablation guidelines',
              'Focus purely on clear narrative synthesis without reviewer-rebuttal blocks',
            ],
            allowCustom: true,
          },
        ];
        break;
      default:
        pool = [
          {
            id: 'q1',
            groupFa: 'هدف و خروجی ملموس',
            groupEn: 'Objective & Deliverable',
            question: `To engineer a precision prompt for ${topicSnippetEn}, what is the primary operational objective?`,
            options: [
              'End-to-end strategic execution blueprint with measurable KPIs',
              'Deep technical problem-solving, root-cause analysis & architecture',
              'Production-ready copy, framework synthesis, or decision matrix',
            ],
            allowCustom: true,
          },
          {
            id: 'q2',
            groupFa: 'مخاطب و عمق تخصصی',
            groupEn: 'Audience & Depth',
            question: 'What is the target audience profile and required domain depth?',
            options: [
              'Principal / Senior practitioner level (rigorous technical depth)',
              'Executive / Stakeholder level (ROI, trade-offs, actionable roadmap)',
              'Operational team level (step-by-step SOPs, templates & checklists)',
            ],
            allowCustom: true,
          },
          {
            id: 'q3',
            groupFa: 'محدودیت‌ها و استانداردها',
            groupEn: 'Constraints & Standards',
            question: 'Which constraints, guardrails, and edge-case rules must be enforced?',
            options: [
              'Zero generic filler, 100% concrete outputs & explicit risk mitigation',
              'Strict resource/time optimization with prioritized trade-off analysis',
              'Industry-standard compliance with self-verification quality rubric',
            ],
            allowCustom: true,
          },
          {
            id: 'q4',
            groupFa: 'ساختار و فرمت تحویل',
            groupEn: 'Output Schema',
            question: 'How should the final output schema be formatted and verified?',
            options: [
              'Structured Markdown: Role Context, Execution Plan, Table & Verification Checklist',
              'Direct, immediately usable deliverable with zero conversational preamble',
              'Multi-scenario comparative breakdown with concrete implementation examples',
            ],
            allowCustom: true,
          },
          {
            id: 'q5',
            groupFa: 'موارد مرزی و ریسک‌ها',
            groupEn: 'Edge Cases & Risks',
            question: 'Which hidden assumptions, failure modes, or boundary conditions need explicit guards?',
            options: [
              'Explicit risk register with fallback contingency paths for critical failures',
              'Surface implicit constraints and conflicting stakeholder trade-offs upfront',
              'Keep focus on the happy-path execution without extensive risk matrices',
            ],
            allowCustom: true,
          },
          {
            id: 'q6',
            groupFa: 'معیار موفقیت و راستی‌آزمایی',
            groupEn: 'Success Criteria',
            question: 'How should final output quality be verified before acceptance?',
            options: [
              'Self-verification rubric scored against measurable acceptance criteria',
              'Concrete worked example or stress-test scenario validating every step',
              'Executive summary checklist comparing before/after metrics',
            ],
            allowCustom: true,
          },
        ];
        break;
    }

    const customQ = makeCustomDomainQuestionEn();
    if (customQ) {
      pool = [pool[0], customQ, ...pool.slice(1)];
    }
  }

  const targetCount = Math.max(
    scope.minQuestions,
    Math.min(pool.length, scope.recommendedQuestions)
  );
  return pool.slice(0, targetCount);
}

/**
 * Generates domain-adapted starter/refinement suggestion chips for the Studio composer
 * (Google AI Studio style), dynamically anchored to active `category` and `customDomain`.
 */
export function buildContextAwareStarterSuggestions(params: {
  category: CategoryId;
  customDomain?: string;
  uiLang: 'fa' | 'en';
  userInput?: string;
}): PromptSuggestionItem[] {
  const domain = (params.customDomain || '').trim();
  const cat = params.category;

  if (domain) {
    return [
      {
        id: 'starter-domain-audit',
        kind: 'starter',
        categoryTag: domain,
        labelFa: `ممیزی ریسک و خطاهای رایج در ${domain.slice(0, 26)}`,
        labelEn: `Risk & Edge-Case Audit for ${domain.slice(0, 26)}`,
        promptTextFa: `طراحی چارچوب تخصصی ممیزی، شناسایی نقاط شکست پنهان و کنترل کیفیت در حوزه «${domain}» به همراه چک‌لیست اجرایی`,
        promptTextEn: `Design a specialist risk audit, edge-case failure prevention matrix, and verification checklist tailored to ${domain}`,
      },
      {
        id: 'starter-domain-blueprint',
        kind: 'starter',
        categoryTag: domain,
        labelFa: `معماری گام‌به‌گام استاندارد در ${domain.slice(0, 24)}`,
        labelEn: `End-to-End Blueprint in ${domain.slice(0, 26)}`,
        promptTextFa: `تدوین نقشه راه و معماری کامل پیاده‌سازی استاندارد در «${domain}» با فرض محدودیت‌های واقعی محیط تولید`,
        promptTextEn: `Architect a production-grade end-to-end implementation blueprint in ${domain} with explicit operational constraints`,
      },
      {
        id: 'starter-domain-sop',
        kind: 'starter',
        categoryTag: domain,
        labelFa: `دستورالعمل عملیاتی و مثال واقعی (${domain.slice(0, 20)})`,
        labelEn: `Applied Playbook & Worked Example (${domain.slice(0, 22)})`,
        promptTextFa: `ارائه دستورالعمل گام‌به‌گام، معیارهای تصمیم‌گیری و یک سناریوی کاربردی کامل در تخصص «${domain}»`,
        promptTextEn: `Create a step-by-step practitioner playbook, decision matrix, and worked real-world scenario for ${domain}`,
      },
      {
        id: 'starter-domain-critique',
        kind: 'starter',
        categoryTag: domain,
        labelFa: `تحلیل مقایسه‌ای گزینه‌ها در ${domain.slice(0, 24)}`,
        labelEn: `Trade-Off Comparison in ${domain.slice(0, 24)}`,
        promptTextFa: `مقایسه تخصصی رویکردهای مختلف در «${domain}» بر اساس هزینه، دقت، ریسک و مقیاس‌پذیری در قالب جدول تصمیم`,
        promptTextEn: `Compare competing approaches in ${domain} across cost, reliability, risk, and scalability in an engineering decision table`,
      },
    ];
  }

  switch (cat) {
    case 'coding':
      return [
        {
          id: 'starter-code-arch',
          kind: 'starter',
          categoryTag: 'Architecture',
          labelFa: 'معماری بک‌اند مقیاس‌پذیر + تست واحد',
          labelEn: 'Scalable Backend Architecture + Unit Tests',
          promptTextFa:
            'طراحی معماری سرویس مقیاس‌پذیر با TypeScript/Node، اعتبارسنجی ورودی Zod، مدیریت خطا و تست‌های واحد جامع',
          promptTextEn:
            'Architect a resilient TypeScript/Node service with Zod input validation, typed error recovery, idempotency, and unit tests',
        },
        {
          id: 'starter-code-security',
          kind: 'starter',
          categoryTag: 'Security',
          labelFa: 'ممیزی امنیتی OWASP و رفع باگ همزمانی',
          labelEn: 'OWASP Security Audit & Concurrency Fix',
          promptTextFa:
            'بررسی عمیق امنیت کد بر اساس استاندارد OWASP، شناسایی Race Condition و ارائه نسخه اصلاح‌شده آماده تولید',
          promptTextEn:
            'Perform an OWASP security audit, detect race conditions and injection risks, and output hardened production code',
        },
        {
          id: 'starter-code-perf',
          kind: 'starter',
          categoryTag: 'Performance',
          labelFa: 'بهینه‌سازی کوئری SQL و ایندکس‌گذاری',
          labelEn: 'PostgreSQL Query & Index Tuning',
          promptTextFa:
            'بازنویسی کوئری‌های کند PostgreSQL، طراحی ایندکس‌های ترکیبی بهینه و تحلیل Execution Plan بدون قفل کردن جداول',
          promptTextEn:
            'Optimize slow PostgreSQL queries, design covering indexes, and eliminate table locks with zero-downtime migration steps',
        },
        {
          id: 'starter-code-ui',
          kind: 'starter',
          categoryTag: 'Frontend',
          labelFa: 'کامپوننت React واکنش‌گرا + دسترسی‌پذیری',
          labelEn: 'Accessible Responsive React Component',
          promptTextFa:
            'ساخت کامپوننت حرفه‌ای React + Tailwind کاملاً واکنش‌گرا با پشتیبانی کیبورد، ARIA و تست موارد مرزی',
          promptTextEn:
            'Build an accessible, mobile-first React + Tailwind component with full keyboard navigation, ARIA states, and edge-case guards',
        },
      ];
    case 'excel':
      return [
        {
          id: 'starter-excel-dashboard',
          kind: 'starter',
          categoryTag: 'BI & KPI',
          labelFa: 'داشبورد KPI با XLOOKUP و LET',
          labelEn: 'Dynamic KPI Dashboard (XLOOKUP + LET)',
          promptTextFa:
            'طراحی مدل اکسل داشبورد فروش و سود خالص با توابع داینامیک XLOOKUP، LET، فیلتر ماهانه و هشدار مغایرت IFERROR',
          promptTextEn:
            'Design a dynamic sales & net-profit Excel 365 dashboard using XLOOKUP, LET, monthly variance KPIs, and IFERROR validation guards',
        },
        {
          id: 'starter-excel-cashflow',
          kind: 'starter',
          categoryTag: 'Finance',
          labelFa: 'پیش‌بینی جریان نقدینگی ۱۳ هفته‌ای',
          labelEn: '13-Week Cashflow Forecast Model',
          promptTextFa:
            'مدل پیش‌بینی جریان نقدینگی (Cash Flow) با تفکیک دریافتنی‌ها، پرداختنی‌ها، نقطه بحران نقدینگی و تحلیل حساسیت',
          promptTextEn:
            'Build a 13-week rolling cashflow forecast workbook with AR/AP aging, minimum cash alerts, and scenario sensitivity toggles',
        },
        {
          id: 'starter-excel-pq',
          kind: 'starter',
          categoryTag: 'Automation',
          labelFa: 'پاکسازی خودکار داده با Power Query',
          labelEn: 'Power Query Data Cleaning Pipeline',
          promptTextFa:
            'طراحی گام‌های Power Query (زبان M) برای تجمیع خودکار فایل‌های CSV ماهانه، حذف ردیف تکراری و استانداردسازی تاریخ',
          promptTextEn:
            'Create a Power Query (M) pipeline to merge monthly CSV exports, deduplicate keys, normalize dates, and flag dirty records',
        },
        {
          id: 'starter-excel-audit',
          kind: 'starter',
          categoryTag: 'Inventory',
          labelFa: 'کنترل انبار و نقطه سفارش خودکار',
          labelEn: 'Inventory & Reorder Alert Matrix',
          promptTextFa:
            'ساخت جدول کنترل موجودی انبار با محاسبه خودکار نقطه سفارش (Reorder Point)، موجودی اطمینان و هشدار رنگی کسری کالا',
          promptTextEn:
            'Build an inventory control sheet computing dynamic reorder points, safety stock, lead-time alerts, and conditional formatting',
        },
      ];
    case 'image':
      return [
        {
          id: 'starter-img-product',
          kind: 'starter',
          categoryTag: 'Commercial',
          labelFa: 'عکاسی محصول لوکس استودیویی 8K',
          labelEn: '8K Luxury Studio Product Shoot',
          promptTextFa:
            'عکاسی تبلیغاتی لوکس محصول روی سنگ بازالت تیره با نورپردازی ریم‌لایت گرم، لنز ماکرو 100mm و بازتاب طبیعی',
          promptTextEn:
            'Hyper-realistic 8K commercial product photography on dark basalt stone, warm rim lighting, 100mm macro optics, realistic caustics',
        },
        {
          id: 'starter-img-ui',
          kind: 'starter',
          categoryTag: '3D Isometric',
          labelFa: 'آیکون و صحنه ایزومتریک سه‌بعدی مدرن',
          labelEn: '3D Isometric Glassmorphism Scene',
          promptTextFa:
            'رندر سه‌بعدی ایزومتریک مینیمال با متریال شیشه‌ای مات، نورپردازی نرم استودیویی و پالت آبی-فیروزه‌ای مدرن',
          promptTextEn:
            'Clean 3D isometric Octane render featuring frosted glass materials, soft three-point studio lighting, and refined slate-blue palette',
        },
        {
          id: 'starter-img-editorial',
          kind: 'starter',
          categoryTag: 'Editorial',
          labelFa: 'پرتره ادیتوریال سینمایی 85mm',
          labelEn: 'Cinematic 85mm Editorial Portrait',
          promptTextFa:
            'پرتره ادیتوریال فوق‌واقع‌گرایانه با لنز 85mm f/1.4، بافت طبیعی پوست، نور ساعت طلایی و عمق میدان سینمایی',
          promptTextEn:
            'Editorial portrait shot on 85mm f/1.4 prime lens, authentic skin texture, golden-hour backlight, shallow depth of field, Kodak Portra feel',
        },
        {
          id: 'starter-img-arch',
          kind: 'starter',
          categoryTag: 'Architecture',
          labelFa: 'رندر معماری داخلی مینیمال گرم',
          labelEn: 'Warm Minimalist Interior Render',
          promptTextFa:
            'طراحی داخلی مینیمال با متریال چوب بلوط، بتن اکسپوز، نور طبیعی پنجره قدی و جزئیات واقعی سایه‌ها',
          promptTextEn:
            'Architectural interior visualization with warm oak wood, raw architectural concrete, floor-to-ceiling daylight, photorealistic global illumination',
        },
      ];
    case 'academic':
      return [
        {
          id: 'starter-acad-lit',
          kind: 'starter',
          categoryTag: 'Synthesis',
          labelFa: 'ماتریس مرور نظام‌مند ادبیات پژوهش',
          labelEn: 'Systematic Literature Matrix',
          promptTextFa:
            'ساخت جدول و تحلیل سنتز پیشینه پژوهش با تفکیک روش‌شناسی، یافته‌ها، محدودیت‌ها و شکاف علمی (Research Gap)',
          promptTextEn:
            'Synthesize a systematic literature review matrix comparing methodology, dataset, key findings, limitations, and explicit research gaps',
        },
        {
          id: 'starter-acad-method',
          kind: 'starter',
          categoryTag: 'Methodology',
          labelFa: 'طراحی بخش روش‌شناسی IMRaD + تهدیدهای روایی',
          labelEn: 'IMRaD Methodology & Validity Guards',
          promptTextFa:
            'نگارش بخش روش تحقیق دقیق (Methodology) شامل تعریف عملیاتی متغیرها، آزمون آماری و کنترل تهدیدهای روایی',
          promptTextEn:
            'Draft a rigorous IMRaD Methodology section operationalizing all variables, statistical tests, and internal/external validity threats',
        },
        {
          id: 'starter-acad-reviewer',
          kind: 'starter',
          categoryTag: 'Peer Review',
          labelFa: 'نقد داوری مجله Q1 و پاسخ به داوران',
          labelEn: 'Q1 Peer-Reviewer Critique & Rebuttal',
          promptTextFa:
            'شبیه‌سازی داور سخت‌گیر مجله Q1 برای کشف ضعف‌های استدلالی و روش‌شناختی مقاله به همراه پیشنهاد اصلاح دقیق',
          promptTextEn:
            'Act as a strict Q1 peer reviewer to audit methodological flaws, overclaimed conclusions, and draft constructive revision points',
        },
        {
          id: 'starter-acad-defense',
          kind: 'starter',
          categoryTag: 'Defense',
          labelFa: 'ساختار دفاع پایان‌نامه + سوالات احتمالی هیات داوران',
          labelEn: 'Thesis Defense Deck & Q&A Prep',
          promptTextFa:
            'طراحی اسلایدهای کلیدی جلسه دفاع پایان‌نامه همراه با سخت‌ترین سوالات احتمالی داوران و پاسخ‌های علمی مستدل',
          promptTextEn:
            'Structure a concise thesis defense narrative paired with high-probability committee questions and evidence-backed responses',
        },
      ];
    default:
      return [
        {
          id: 'starter-gen-blueprint',
          kind: 'starter',
          categoryTag: 'Strategy',
          labelFa: 'نقشه راه اجرایی با شاخص‌های KPI',
          labelEn: 'Actionable Roadmap with KPIs',
          promptTextFa:
            'تدوین نقشه راه اجرایی ۹۰ روزه همراه با اولویت‌بندی کارها، تخصیص منابع، ریسک‌های کلیدی و شاخص‌های سنجش موفقیت',
          promptTextEn:
            'Build a prioritized 90-day execution roadmap with milestones, resource trade-offs, risk mitigations, and measurable KPIs',
        },
        {
          id: 'starter-gen-audit',
          kind: 'starter',
          categoryTag: 'Critique',
          labelFa: 'تحلیل ریشه مسئله و سناریوی شکست',
          labelEn: 'Root-Cause & Failure-Mode Audit',
          promptTextFa:
            'تحلیل ریشه‌ای (Root-Cause Analysis) برای یافتن گلوگاه‌های اصلی، فروض پنهان و ارائه راهکار اصلاحی عملی',
          promptTextEn:
            'Conduct a first-principles root-cause analysis surfacing hidden assumptions, critical bottlenecks, and concrete corrective actions',
        },
        {
          id: 'starter-gen-decision',
          kind: 'starter',
          categoryTag: 'Decision',
          labelFa: 'ماتریس تصمیم چندمعیاره و مقایسه سناریوها',
          labelEn: 'Multi-Criteria Decision Matrix',
          promptTextFa:
            'ساخت ماتریس تصمیم‌گیری وزن‌دار برای مقایسه ۳ سناریوی جایگزین از نظر هزینه، سرعت اجرا، ریسک و بازگشت سرمایه',
          promptTextEn:
            'Create a weighted multi-criteria decision matrix evaluating 3 strategic options across cost, speed, risk, and ROI',
        },
        {
          id: 'starter-gen-sop',
          kind: 'starter',
          categoryTag: 'Execution',
          labelFa: 'دستورالعمل استاندارد عملیاتی (SOP) و چک‌لیست',
          labelEn: 'Ready-to-Use SOP & QA Checklist',
          promptTextFa:
            'تدوین دستورالعمل استاندارد گام‌به‌گام (SOP) قابل اجرا توسط تیم به همراه چک‌لیست کنترل کیفیت نهایی',
          promptTextEn:
            'Draft a clear team-ready Standard Operating Procedure (SOP) with exact steps, owner roles, and a final QA checklist',
        },
      ];
  }
}

/**
 * Generates contextual post-generation "Suggested Next Steps" chips
 * tailored to the newly generated prompt and any pasted AI output (`previousOutput`).
 */
export function buildFollowUpPromptSuggestions(params: {
  category: CategoryId;
  customDomain?: string;
  userInput: string;
  concisePrompt: string;
  previousOutput?: string;
  targetAI?: TargetAIId;
  uiLang?: 'fa' | 'en';
}): PromptSuggestionItem[] {
  const domainTag = params.customDomain?.trim()
    ? ` (${params.customDomain.trim().slice(0, 28)})`
    : '';
  const hasOutput = Boolean(params.previousOutput && params.previousOutput.trim().length > 15);
  const topicShortFa = params.userInput.trim().slice(0, 42) || 'این پرامپت';
  const topicShortEn = params.userInput.trim().slice(0, 42) || 'this prompt';

  const items: PromptSuggestionItem[] = [];

  if (hasOutput) {
    items.push({
      id: 'followup-fix-output',
      kind: 'followup',
      categoryTag: 'Output Refinement',
      labelFa: 'رفع نقص‌ها و بهبود خروجی دریافتی AI',
      labelEn: 'Fix Gaps in Received AI Output',
      promptTextFa: `خروجی دریافتی مرحله قبل را با دقت نقد کن، بخش‌های ناقص یا سطحی را برطرف کن و نسخه کامل‌تر و دقیق‌تری برای «${topicShortFa}»${domainTag} ارائه بده`,
      promptTextEn: `Audit the AI output received in the previous step, close all technical gaps or omissions, and regenerate a hardened deliverable for "${topicShortEn}"${domainTag}`,
    });
  }

  items.push(
    {
      id: 'followup-edge-cases',
      kind: 'followup',
      categoryTag: 'Stress Test',
      labelFa: 'تست موارد مرزی و سناریوهای شکست',
      labelEn: 'Stress-Test Edge Cases & Failure Modes',
      promptTextFa: `در ادامه خروجی قبلی برای «${topicShortFa}»${domainTag}، سخت‌ترین موارد مرزی (Edge Cases)، شرایط استثنا و سناریوهای شکست را شناسایی و راه‌حل دقیق هر کدام را اضافه کن`,
      promptTextEn: `Extending the previous prompt for "${topicShortEn}"${domainTag}, stress-test the toughest edge cases, boundary inputs, and failure modes with explicit handling rules`,
    },
    {
      id: 'followup-implementation',
      kind: 'followup',
      categoryTag: 'Execution',
      labelFa: 'تبدیل به برنامه گام‌به‌گام و مثال واقعی',
      labelEn: 'Break Into Execution Steps & Example',
      promptTextFa: `بر اساس ساختار قبلی${domainTag}، اکنون مراحل پیاده‌سازی دقیق، داده‌ها یا کدهای آماده اجرا و یک سناریوی نمونه کامل و تست‌شده ارائه بده`,
      promptTextEn: `Building on the prior deliverable${domainTag}, break this down into concrete step-by-step execution instructions with a realistic end-to-end worked example`,
    },
    {
      id: 'followup-critique',
      kind: 'followup',
      categoryTag: 'Optimization',
      labelFa: 'نقد سخت‌گیرانه و بهینه‌سازی کیفیت و سرعت',
      labelEn: 'Critique & Tighten Constraints',
      promptTextFa: `به عنوان داور ارشد${domainTag}، پرامپت و خروجی قبلی را بازبینی کن، هرگونه ابهام یا حشو را حذف کن و یک چک‌لیست سخت‌گیرانه راستی‌آزمایی اضافه کن`,
      promptTextEn: `Act as a principal reviewer${domainTag}: critique the prior output, eliminate ambiguity or bloat, tighten non-negotiable constraints, and append a verification rubric`,
    },
    {
      id: 'followup-format',
      kind: 'followup',
      categoryTag: 'Format Shift',
      labelFa: 'تبدیل خروجی به جدول/چک‌لیست یا اسکیمای ساخت‌یافته',
      labelEn: 'Convert Output to Structured Table / Checklist',
      promptTextFa: `محتوای مرحله قبل${domainTag} را به یک خروجی کاملاً ساخت‌یافته شامل جدول مقایسه‌ای، قرارداد ورودی/خروجی و چک‌لیست نهایی آماده تحویل تبدیل کن`,
      promptTextEn: `Transform the previous output${domainTag} into a crisp structured deliverable with a comparison table, explicit schema, and copy-ready verification checklist`,
    }
  );

  return items.slice(0, 4);
}

/**
 * Cleanly concatenates: User's Original Request + System's Questions + User's Specific Answers
 * for Model 2 (Interactive) and includes full stateful Thread Chain Memory (`previousPrompt`,
 * `previousOutput`, `refinementNotes`, `nextObjective`) for multi-step iteration.
 */
export function buildInteractiveConcatenatedContext(params: {
  userInput: string;
  customDomain?: string;
  clarifications?: Record<string, string>;
  interactiveQA?: InteractiveQAPair[];
  threadHistory?: PromptThreadStep[];
  previousPrompt?: string;
  previousOutput?: string;
  refinementNotes?: string;
  nextObjective?: string;
}): {
  qaList: InteractiveQAPair[];
  concatenatedString: string;
} {
  const qaList: InteractiveQAPair[] =
    params.interactiveQA && params.interactiveQA.length > 0
      ? params.interactiveQA.filter(
          (item) => item.question.trim() && item.answer.trim()
        )
      : Object.entries(params.clarifications || {})
          .filter(([, v]) => Boolean(v && v.trim()))
          .map(([question, answer]) => ({
            question: question.trim(),
            answer: answer.trim(),
          }));

  const parts: string[] = [];

  if (params.threadHistory && params.threadHistory.length > 0) {
    const chainBlock = params.threadHistory
      .map((step, idx) => {
        const promptUsed = (step.previousPrompt || step.concisePrompt || '')
          .replace(/\s+/g, ' ')
          .slice(0, 220);
        const outputNote = step.previousOutput?.trim()
          ? ` | AI Output: ${step.previousOutput.trim().replace(/\s+/g, ' ').slice(0, 220)}`
          : '';
        const refineNote = step.refinementNotes?.trim()
          ? ` | Refinement: ${step.refinementNotes.trim().replace(/\s+/g, ' ').slice(0, 160)}`
          : '';
        return `[Step ${idx + 1}: ${step.title || step.userInput}] -> Prompt: ${promptUsed}${outputNote}${refineNote}`;
      })
      .join(' | ');
    parts.push(`Thread Context: ${chainBlock}`);
  }

  if (params.previousPrompt?.trim()) {
    parts.push(
      `Previous Prompt: ${params.previousPrompt.trim().replace(/\s+/g, ' ').slice(0, 320)}`
    );
  }
  if (params.previousOutput?.trim()) {
    parts.push(
      `Previous AI Output: ${params.previousOutput.trim().replace(/\s+/g, ' ').slice(0, 500)}`
    );
  }
  if (params.refinementNotes?.trim()) {
    parts.push(`Refinement Notes: ${params.refinementNotes.trim()}`);
  }

  if (params.customDomain && params.customDomain.trim()) {
    parts.push(`Custom Specialty: ${params.customDomain.trim()}`);
  }

  parts.push(`User Request: ${(params.nextObjective || params.userInput).trim()}`);

  if (qaList.length > 0) {
    const qaFormatted = qaList
      .map(
        (item, idx) =>
          `System Q${idx + 1}: "${item.question}" -> User Answer: "${item.answer}"`
      )
      .join(' ; ');
    parts.push(`Clarifying Q&A: ${qaFormatted}`);
  }

  return {
    qaList,
    concatenatedString: parts.join('\n'),
  };
}

/**
 * Dynamically analyzes the user's custom input, custom specialty domain, category, and target AI
 * to synthesize specialized practitioner personas, domain failure-mode guardrails,
 * and concrete deliverable specifications without generic boilerplate templates.
 */
export function analyzeCustomRequestContext(
  category: CategoryId,
  userInput: string,
  targetAI: TargetAIId,
  outputLanguage: OutputLanguageId,
  customDomain = ''
): {
  roleFa: string;
  roleEn: string;
  contextFa: string;
  contextEn: string;
  constraintsFa: string[];
  constraintsEn: string[];
  outputSchemaFa: string;
  outputSchemaEn: string;
} {
  const raw = userInput.trim();
  const domain = customDomain.trim();
  const combinedLower = `${domain} ${raw}`.toLowerCase();

  const isDataOrSql =
    /sql|database|postgres|redis|query|دیتابیس|پایگاه داده|کوئری|جداول/.test(
      combinedLower
    );
  const isFrontendOrUi =
    /react|next|tailwind|ui|ux|css|component|فرانت|ری‌اکت|رابط کاربری|کامپوننت|وب/.test(
      combinedLower
    );
  const isBackendOrApi =
    /api|backend|server|node|python|fastapi|microservice|بک‌اند|سرور|وب‌سرویس|معماری/.test(
      combinedLower
    );
  const isEmbeddedOrHardware =
    /stm32|embedded|firmware|c\+\+|rtos|spi|i2c|uart|میکروکنترلر|امبدد/.test(
      combinedLower
    );
  const isLegalOrTax =
    /tax|law|legal|contract|compliance|مالیات|حقوقی|قرارداد|قانون|ماده/.test(
      combinedLower
    );
  const isFinancialOrAccounting =
    /profit|loss|p&l|cash|budget|finance|accounting|سود|زیان|مالی|حسابداری|بودجه|فروش|حقوق|انبار/.test(
      combinedLower
    );

  const customPersonaFa = domain
    ? `متخصص ارشد و معمار راهکارهای اجرایی در حوزه «${domain}» با تسلط کامل بر استانداردها، قوانین و چالش‌های عملی این رشته`
    : '';
  const customPersonaEn = domain
    ? `a Principal Specialist and Senior Practitioner in **${domain}**, deeply fluent in domain standards, edge-case failure modes, and production-grade execution`
    : '';

  const roleMapFa: Record<CategoryId, string> = {
    general: customPersonaFa
      ? customPersonaFa
      : isLegalOrTax
      ? 'مشاور ارشد حقوقی و مالیاتی مسلط به استنباط دقیق مقررات، تبصره‌ها و ریسک‌های انطباق'
      : isFinancialOrAccounting
      ? 'معمار ارشد سیستم‌های کسب‌وکار و استراتژیست مالی و عملیاتی'
      : 'مشاور ارشد استراتژیک و مهندس سیستم‌های اجرایی در حوزه موضوع درخواست',
    coding: customPersonaFa
      ? customPersonaFa
      : isEmbeddedOrHardware
      ? 'مهندس ارشد سیستم‌های نهفته (Principal Embedded C/C++ Architect) مسلط به رجیسترها، مدیریت حافظه قطعی و بلادرنگ (RTOS)'
      : isFrontendOrUi
      ? 'مهندس ارشد فرانت‌اند مسلط به React، TypeScript، معماری کامپوننت‌های مقیاس‌پذیر و کارایی رابط کاربری'
      : isDataOrSql
      ? 'معمار ارشد پایگاه داده و مهندس داده مسلط به طراحی اسکیما، ایندکس‌گذاری و تراکنش‌های اتمیک'
      : isBackendOrApi
      ? 'معمار ارشد نرم‌افزار و سیستم‌های توزیع‌شده مسلط به APIهای مقاوم، همزمانی و مقیاس‌پذیری'
      : 'مهندس ارشد نرم‌افزار مسلط به معماری تمیز، کدنویسی آماده تولید و تست‌نویسی جامع',
    image:
      customPersonaFa ||
      'کارگردان هنری ارشد و متخصص طراحی صحنه، اپتیک دوربین، نورپردازی سینمایی و متریال‌سازی سه‌بعدی',
    excel:
      customPersonaFa ||
      (isFinancialOrAccounting
        ? 'متخصص ارشد مدل‌سازی مالی و معمار داشبوردهای پویای Excel 365، Google Sheets و Power Query'
        : 'معمار ارشد راهکارهای تحلیلی اکسل و گوگل شیت، مسلط به فرمول‌های آرایه‌ای داینامیک و اعتبارسنجی داده'),
    academic:
      customPersonaFa ||
      'استاد تمام، داور ارشد مجلات Q1 و متخصص روش‌شناسی پژوهش و نگارش علمی استاندارد',
    psychology:
      customPersonaFa ||
      'متخصص ارشد روانشناسی بالینی و علوم رفتاری با رویکرد مبتنی بر شواهد علمی (Evidence-Based)',
    content:
      customPersonaFa ||
      'استراتژیست ارشد محتوا، متخصص سئو معنایی و کپی‌رایتر تبدیل‌محور',
  };

  const roleMapEn: Record<CategoryId, string> = {
    general: customPersonaEn
      ? customPersonaEn
      : isLegalOrTax
      ? 'a Principal Regulatory, Tax & Compliance Strategist fluent in statutory interpretation, audit defense, and risk mitigation'
      : isFinancialOrAccounting
      ? 'a Principal Business Operations & Financial Strategy Architect'
      : 'a Principal Domain Strategist and Senior Execution Advisor tailored to the exact subject matter',
    coding: customPersonaEn
      ? customPersonaEn
      : isEmbeddedOrHardware
      ? 'a Principal Embedded Systems & Firmware Architect specializing in deterministic real-time C/C++, DMA/ISR safety, and hardware registers'
      : isFrontendOrUi
      ? 'a Principal Frontend Engineer & UI Systems Architect specializing in TypeScript, React, accessibility, and runtime performance'
      : isDataOrSql
      ? 'a Principal Database Architect specializing in relational schema normalization, query plans, indexing, and ACID transactions'
      : isBackendOrApi
      ? 'a Principal Backend & Distributed Systems Architect specializing in resilient APIs, concurrency safety, and observability'
      : 'a Principal Software Architect specializing in clean modular design, edge-case resilience, and automated verification',
    image:
      customPersonaEn ||
      'a Principal Creative Director and Visual Prompt Architect mastering lens optics, lighting physics, composition, and material shaders',
    excel:
      customPersonaEn ||
      (isFinancialOrAccounting
        ? 'a Senior Financial Modeler & Principal Spreadsheet Architect mastering Excel 365 dynamic arrays, financial statements, and audit-safe formulas'
        : 'a Principal Spreadsheet & BI Architect specializing in dynamic array formulas (XLOOKUP, LET, LAMBDA, QUERY) and data validation'),
    academic:
      customPersonaEn ||
      'a Distinguished Research Professor, Peer-Review Editor, and Academic Methodology Architect',
    psychology:
      customPersonaEn ||
      'a Senior Clinical & Behavioral Psychologist specializing in evidence-based interventions (CBT, ACT) and structured behavioral protocols',
    content:
      customPersonaEn ||
      'a Principal Content Strategist, Semantic SEO Architect, and High-Conversion Direct-Response Copywriter',
  };

  const domainTagFa = domain ? ` در تخصص «${domain}»` : '';
  const domainTagEn = domain ? ` within **${domain}**` : '';

  const contextFa = `تمرکز این ماموریت${domainTagFa} بر پیاده‌سازی دقیق «${raw || 'خواسته تخصصی'}» با بهینه‌سازی اختصاصی برای موتور **${targetAI}** است. خروجی باید متغیرهای واقعی این مسئله، اصطلاحات فنی بومی حوزه و نقاط شکست محتمل را مستقیماً پوشش دهد.`;

  const contextEn = `Target environment${domainTagEn}: solve "${raw || 'the custom objective'}" natively in ${outputLanguage} for **${targetAI}**, incorporating authentic domain terminology, operational constraints, and failure-mode prevention.`;

  const constraintsFa: string[] = [
    'پرهیز کامل از مقدمه‌های کلیشه‌ای، تکرار صورت‌مسئله یا توضیحات بدیهی؛ مستقیماً با عمق تخصصی وارد حل مسئله شو.',
    'تحویل خروجی ۱۰۰٪ کامل بدون هیچ‌گونه عبارت ناقص، جای‌خالی یا شبه‌کد ناتمام.',
    domain
      ? `رعایت دقیق استانداردها، اصطلاحات و محدودیت‌های عملی رایج در حوزه «${domain}» و بررسی موارد مرزی (Edge Cases).`
      : 'پیش‌بینی و کنترل دقیق موارد مرزی (Edge Cases)، خطاهای رایج و ابهامات احتمالی پیش از نهایی‌سازی پاسخ.',
  ];

  const constraintsEn: string[] = [
    'Eliminate conversational preamble and surface-level restatements; deliver dense, high-signal practitioner output immediately.',
    'Zero placeholders, zero truncated code blocks, and zero incomplete stubs; every formula, clause, or module must be runnable or directly usable.',
    domain
      ? `Adhere strictly to ${domain} conventions, verify domain-specific edge cases, and flag critical failure modes or trade-offs.`
      : 'Proactively resolve domain-specific edge cases, boundary conditions, and operational failure modes before finalizing.',
  ];

  const outputSchemaFa =
    category === 'coding'
      ? '۱) تصمیمات معماری و قراردادهای فنی، ۲) پیاده‌سازی کامل و تایپ‌شده، ۳) مدیریت خطا و شرایط مرزی، ۴) چک‌لیست تست و راستی‌آزمایی.'
      : category === 'excel'
      ? '۱) جدول ساختار شیت و ستون‌ها، ۲) فرمول‌های دقیق و آماده کپی به تفکیک سلول، ۳) مدیریت خطا و اعتبارسنجی داده، ۴) سناریوی تست با داده نمونه.'
      : category === 'image'
      ? '۱) پرامپت اصلی توصیف صحنه، سوژه، نور، لنز و متریال، ۲) Negative Prompt دقیق، ۳) پارامترهای فنی رندر.'
      : '۱) تحلیل تخصصی مسئله، ۲) راهکار یا خروجی کامل ساختاریافته، ۳) مثال واقعی متناسب با موضوع، ۴) معیارهای کنترل کیفیت.';

  const outputSchemaEn =
    category === 'coding'
      ? '1) Architectural Design & Contracts, 2) Complete Production-Ready Implementation, 3) Edge-Case & Failure Handling, 4) Verification & Test Checklist.'
      : category === 'excel'
      ? '1) Workbook Column Schema, 2) Exact Copy-Ready Formulas per cell/range, 3) IFERROR & Data Validation Rules, 4) Sample Audit Check.'
      : category === 'image'
      ? '1) Master Visual Prompt (Subject, Lighting, Camera Optics, Materiality), 2) Explicit Negative Prompt, 3) Render Parameters (--v 6.1 --ar ...).'
      : '1) Domain Breakdown, 2) Structured Actionable Deliverable, 3) Concrete Applied Scenario, 4) Self-Verification Rubric.';

  return {
    roleFa: roleMapFa[category],
    roleEn: roleMapEn[category],
    contextFa,
    contextEn,
    constraintsFa,
    constraintsEn,
    outputSchemaFa,
    outputSchemaEn,
  };
}

/**
 * Dynamically synthesizes bespoke fallback prompts (Concise + Comprehensive)
 * calibrated to the tier depth (1 = Fast, 2 = Pro, 3 = Master/Two-Stage) and customDomain.
 */
export function buildCleanPromptPair(params: {
  category: CategoryId;
  mode: PromptModeId;
  targetAI: TargetAIId;
  outputLanguage: OutputLanguageId;
  userInput: string;
  customDomain?: string;
  clarifications?: Record<string, string>;
  interactiveQA?: InteractiveQAPair[];
  threadHistory?: PromptThreadStep[];
  previousPrompt?: string;
  previousOutput?: string;
  refinementNotes?: string;
  nextObjective?: string;
  projectId?: string;
  projectTitle?: string;
  parentPromptId?: string;
  stepNumber?: number;
}): Omit<GeneratedPromptItem, 'id' | 'createdAt'> {
  const {
    category,
    mode,
    targetAI,
    outputLanguage,
    userInput,
    customDomain = '',
    clarifications = {},
    interactiveQA,
    threadHistory = [],
    previousPrompt = '',
    previousOutput = '',
    refinementNotes = '',
    nextObjective = '',
    projectId,
    projectTitle,
    parentPromptId,
    stepNumber,
  } = params;

  const cleanedRequest = (nextObjective || userInput).trim();
  const cleanedDomain = customDomain.trim();
  const lastStep =
    threadHistory.length > 0 ? threadHistory[threadHistory.length - 1] : undefined;
  const resolvedPrevPrompt =
    previousPrompt.trim() ||
    (lastStep ? (lastStep.previousPrompt || lastStep.concisePrompt || '').trim() : '');
  const resolvedPrevOutput =
    previousOutput.trim() || (lastStep?.previousOutput || '').trim();
  const resolvedRefinement =
    refinementNotes.trim() || (lastStep?.refinementNotes || '').trim();

  const { qaList, concatenatedString } = buildInteractiveConcatenatedContext({
    userInput: cleanedRequest,
    customDomain: cleanedDomain,
    clarifications,
    interactiveQA,
    threadHistory,
    previousPrompt: resolvedPrevPrompt,
    previousOutput: resolvedPrevOutput,
    refinementNotes: resolvedRefinement,
    nextObjective: cleanedRequest,
  });

  const domainSpec = analyzeCustomRequestContext(
    category,
    cleanedRequest,
    targetAI,
    outputLanguage,
    cleanedDomain
  );

  const qaBlockEn =
    qaList.length > 0
      ? `\n\nTechnical Decisions & Specifications:\n${qaList
          .map((item) => `- ${item.question}: ${item.answer}`)
          .join('\n')}`
      : '';

  const qaBlockFa =
    qaList.length > 0
      ? `\n\nمشخصات و تصمیمات فنی انتخاب‌شده:\n${qaList
          .map((item) => `- ${item.question}: ${item.answer}`)
          .join('\n')}`
      : '';

  const hasChainMemory =
    threadHistory.length > 0 ||
    Boolean(resolvedPrevPrompt) ||
    Boolean(resolvedPrevOutput) ||
    Boolean(resolvedRefinement);

  const threadLinesEn: string[] = [];
  if (threadHistory.length > 0) {
    threadHistory.forEach((step, idx) => {
      const promptSnippet = (step.previousPrompt || step.concisePrompt || '')
        .replace(/\s+/g, ' ')
        .slice(0, 220);
      let line = `- Step ${idx + 1} (${step.title || step.userInput}): ${promptSnippet}`;
      if (step.previousOutput?.trim()) {
        line += `\n  Received AI Output: ${step.previousOutput.trim().replace(/\s+/g, ' ').slice(0, 280)}`;
      }
      if (step.refinementNotes?.trim()) {
        line += `\n  Refinement Focus: ${step.refinementNotes.trim()}`;
      }
      threadLinesEn.push(line);
    });
  }
  if (resolvedPrevPrompt && threadHistory.length === 0) {
    threadLinesEn.push(`- Prior Prompt Used: ${resolvedPrevPrompt.slice(0, 320)}`);
  }
  if (
    resolvedPrevOutput &&
    !threadHistory.some((s) => s.previousOutput?.trim() === resolvedPrevOutput)
  ) {
    threadLinesEn.push(
      `- Observed AI Output to Build Upon / Fix: ${resolvedPrevOutput.slice(0, 480)}`
    );
  }
  if (
    resolvedRefinement &&
    !threadHistory.some((s) => s.refinementNotes?.trim() === resolvedRefinement)
  ) {
    threadLinesEn.push(`- Specific Refinement Directive: ${resolvedRefinement}`);
  }

  const threadBlockEn = hasChainMemory
    ? `\n\nStateful Chain Memory (${projectTitle || 'Active Thread'}):\n${threadLinesEn.join(
        '\n'
      )}\nIterate coherently from these prior deliverables and observed AI output—addressing any stated flaws or refinement notes without resetting context.`
    : '';

  const threadLinesFa: string[] = [];
  if (threadHistory.length > 0) {
    threadHistory.forEach((step, idx) => {
      let line = `- گام ${idx + 1} (${step.title || step.userInput}): ${(
        step.previousPrompt || step.concisePrompt || ''
      )
        .replace(/\s+/g, ' ')
        .slice(0, 180)}`;
      if (step.previousOutput?.trim()) {
        line += `\n  خروجی دریافت‌شده از هوش مصنوعی: ${step.previousOutput.trim().replace(/\s+/g, ' ').slice(0, 260)}`;
      }
      if (step.refinementNotes?.trim()) {
        line += `\n  نکات اصلاحی: ${step.refinementNotes.trim()}`;
      }
      threadLinesFa.push(line);
    });
  }
  if (resolvedPrevPrompt && threadHistory.length === 0) {
    threadLinesFa.push(`- پرامپت مرحله قبل: ${resolvedPrevPrompt.slice(0, 260)}`);
  }
  if (
    resolvedPrevOutput &&
    !threadHistory.some((s) => s.previousOutput?.trim() === resolvedPrevOutput)
  ) {
    threadLinesFa.push(
      `- نتیجه و خروجی دریافتی از هوش مصنوعی: ${resolvedPrevOutput.slice(0, 420)}`
    );
  }
  if (
    resolvedRefinement &&
    !threadHistory.some((s) => s.refinementNotes?.trim() === resolvedRefinement)
  ) {
    threadLinesFa.push(`- نکات اصلاحی و بهبود مورد نظر: ${resolvedRefinement}`);
  }

  const threadBlockFa = hasChainMemory
    ? `\n\nحافظه زنجیره پروژه (${projectTitle || 'نشست فعال'}):\n${threadLinesFa.join(
        '\n'
      )}\nادامه راهکار را دقیقاً بر پایه خروجی مرحله قبل تدوین کن، خطاها یا کمبودهای ذکرشده را برطرف ساز و بدون تکرار مراحل قبلی تکامل بده.`
    : '';

  const savingsMap: Record<PromptModeId, number> = {
    fast: 64,
    interactive: 74,
    advanced: 82,
  };

  const tierNumber: 1 | 2 | 3 =
    mode === 'fast' ? 1 : mode === 'interactive' ? 2 : 3;

  if (outputLanguage === 'Persian') {
    const specialtyNoteFa = cleanedDomain
      ? ` با تمرکز ویژه بر حوزه «${cleanedDomain}»`
      : '';

    const conciseFa =
      mode === 'fast'
        ? `به عنوان ${domainSpec.roleFa}، مستقیماً موارد زیر را برای «${cleanedRequest}»${specialtyNoteFa} پیاده‌سازی کن:${qaBlockFa}${threadBlockFa}

الزامات اجرایی:
- ${domainSpec.constraintsFa[0]}
- ${domainSpec.constraintsFa[1]}
- فرمت خروجی مورد انتظار: ${domainSpec.outputSchemaFa}
- خروجی باید یکپارچه، بدون حاشیه و مستقیماً آماده استفاده در ${targetAI} باشد.`
        : `در جایگاه ${domainSpec.roleFa} عمل کن و هدف زیر را${specialtyNoteFa} با دقت مهندسی پیاده‌سازی کن:

هدف اصلی: ${cleanedRequest}${qaBlockFa}${threadBlockFa}

محدودیت‌ها و ساختار تحویل:
${domainSpec.constraintsFa.map((c) => `- ${c}`).join('\n')}
- ساختار خروجی: ${domainSpec.outputSchemaFa}`;

    const comprehensiveFa =
      mode === 'advanced'
        ? `نقش و مرجعیت تخصصی:
در جایگاه ${domainSpec.roleFa} عمل کن.

تشخیص مهندسی و بستر مسئله:
${domainSpec.contextFa}${threadBlockFa}

ماموریت اصلی:
مسئله «${cleanedRequest}»${specialtyNoteFa} را از اصول اولیه تحلیل کرده و خروجی آماده تولید تحویل بده.${qaBlockFa}

چارچوب اجرایی چندمرحله‌ای (Execution Framework):
۱. **تحلیل عمیق و نگاشت ریسک‌ها:** پیش از تولید خروجی نهایی، فرضیات پنهان، تنگناهای فنی و نقاط شکست محتمل${cleanedDomain ? ` در حوزه «${cleanedDomain}»` : ''} را مشخص و برطرف کن.
۲. **طراحی و پیاده‌سازی کامل:** تمام اجزای راهکار (کدها، فرمول‌ها، بندهای قراردادی یا ساختار تحلیلی) را بدون هیچ حذفیاتی تولید کن.
۳. **سناریوی کاربردی و خودارزیابی کیفیت:** خروجی را در برابر شرایط مرزی (Edge Cases) بسنج، معیارهای پذیرش را چک کن و نسخه نهایی پالایش‌شده را ارائه بده.

قوانین اکید و جلوگیری از خطا:
${domainSpec.constraintsFa.map((c) => `- ${c}`).join('\n')}

ساختار خروجی نهایی:
${domainSpec.outputSchemaFa}
- زبان پاسخ: فارسی روان، دقیق و کاملاً تخصصی.`
        : `نقش تخصصی:
در جایگاه ${domainSpec.roleFa} عمل کن.

بستر مسئله:
${domainSpec.contextFa}${threadBlockFa}

ماموریت و خروجی مطلوب:
«${cleanedRequest}»${specialtyNoteFa}${qaBlockFa}

چارچوب اجرایی (Execution Framework):
۱. نیازمندی‌های صریح و ضمنی خواسته بالا را استخراج و ساختاردهی کن.
۲. راهکار کامل و قابل اتکا را بدون جای‌خالی یا اختصار تولید کن.
۳. موارد مرزی و نکات کلیدی کنترل کیفیت را به صورت صریح لحاظ کن.

محدودیت‌ها:
${domainSpec.constraintsFa.map((c) => `- ${c}`).join('\n')}

فرمت تحویل:
${domainSpec.outputSchemaFa}
- زبان خروجی: فارسی دقیق و تخصصی.`;

    return {
      category,
      mode,
      targetAI,
      outputLanguage,
      userInput: cleanedRequest,
      customDomain: cleanedDomain || undefined,
      concisePrompt: conciseFa,
      comprehensivePrompt: comprehensiveFa,
      tokenSavingsPercent: savingsMap[mode],
      tokenCost: MODE_TOKEN_COSTS[mode],
      projectId,
      projectTitle,
      parentPromptId,
      stepNumber,
      previousPrompt: resolvedPrevPrompt || undefined,
      previousOutput: resolvedPrevOutput || undefined,
      refinementNotes: resolvedRefinement || undefined,
      nextObjective: nextObjective.trim() || undefined,
      threadHistory: threadHistory.length > 0 ? threadHistory : undefined,
      suggestedFollowUps: buildFollowUpPromptSuggestions({
        category,
        customDomain: cleanedDomain,
        userInput: cleanedRequest,
        concisePrompt: conciseFa,
        previousOutput: resolvedPrevOutput,
        targetAI,
        uiLang: 'fa',
      }),
      interactiveQA: qaList.length > 0 ? qaList : undefined,
      concatenatedInteractivePayload: concatenatedString,
      tierNumber,
    };
  }

  const langNote =
    outputLanguage === 'English'
      ? 'Write the entire deliverable in precise, authoritative English.'
      : `Write the entire deliverable fluently in natural ${outputLanguage}.`;

  const specialtyNoteEn = cleanedDomain
    ? ` within the specialized domain of **${cleanedDomain}**`
    : '';

  const destinationCalib =
    targetAI === 'midjourney' || category === 'image'
      ? '\nRender Calibration: Specify lighting physics, lens focal length, material textures, composition framing, and end with `--v 6.1 --ar 16:9 --stylize 200`.'
      : targetAI === 'claude' || targetAI === 'claude-code'
      ? '\nTarget Calibration: Leverage explicit section boundaries and rigorous self-verification criteria suited for Claude.'
      : targetAI === 'deepseek'
      ? '\nTarget Calibration: Enforce first-principles logical verification and explicit input/output invariants for DeepSeek.'
      : targetAI === 'codex' || targetAI === 'antigravity'
      ? '\nTarget Calibration: Deliver modular, deterministic engineering artifacts ready for automated execution.'
      : '';

  const conciseEn =
    mode === 'fast'
      ? `Act as ${domainSpec.roleEn}. Directly deliver the complete solution for: ${cleanedRequest}${specialtyNoteEn}.${qaBlockEn}${threadBlockEn}

Key Rules:
- ${domainSpec.constraintsEn[0]}
- ${domainSpec.constraintsEn[1]}
- Output Format: ${domainSpec.outputSchemaEn}
- ${langNote}${destinationCalib}`
      : `Act as ${domainSpec.roleEn}. Engineer a thorough, domain-accurate solution for: ${cleanedRequest}${specialtyNoteEn}.${qaBlockEn}${threadBlockEn}

Constraints & Output Schema:
${domainSpec.constraintsEn.map((c) => `- ${c}`).join('\n')}
- Deliverable Structure: ${domainSpec.outputSchemaEn}
- ${langNote}${destinationCalib}`;

  const comprehensiveEn =
    mode === 'advanced'
      ? `Expert Persona:
Act as ${domainSpec.roleEn}.

Diagnostic Context:
${domainSpec.contextEn}${threadBlockEn}

Core Objective:
Architect and deliver a production-grade solution for "${cleanedRequest}"${specialtyNoteEn} tailored specifically to its technical constraints.${qaBlockEn}

Execution Framework:
1. **Hidden Assumption & Failure-Mode Audit:** Before drafting the final output, identify subtle domain constraints, regulatory or mathematical invariants, and edge cases likely to break naive implementations${cleanedDomain ? ` in ${cleanedDomain}` : ''}.
2. **Full Solution Synthesis:** Produce every formula, code module, architectural decision, or analytical section completely—with zero omissions or placeholders.
3. **Self-Verification Quality Rubric:** Validate your deliverable against the edge cases identified in Step 1 and include concrete validation criteria or test cases.

Non-Negotiable Guardrails:
${domainSpec.constraintsEn.map((c) => `- ${c}`).join('\n')}

Deliverable Schema:
${domainSpec.outputSchemaEn}
- ${langNote}${destinationCalib}`
      : `Persona:
Act as ${domainSpec.roleEn}.

Domain Context:
${domainSpec.contextEn}${threadBlockEn}

Objective:
${cleanedRequest}${specialtyNoteEn}${qaBlockEn}

Execution Framework:
1. **Analyze Requirements:** Deconstruct explicit requirements and implicit domain constraints.
2. **Synthesize Complete Deliverable:** Build the full solution tailored directly to this task without boilerplate filler.
3. **Verify Edge Cases:** Address critical error modes and provide an applied example.

Constraints:
${domainSpec.constraintsEn.map((c) => `- ${c}`).join('\n')}

Output Format:
${domainSpec.outputSchemaEn}
- ${langNote}${destinationCalib}`;

  return {
    category,
    mode,
    targetAI,
    outputLanguage,
    userInput: cleanedRequest,
    customDomain: cleanedDomain || undefined,
    concisePrompt: conciseEn,
    comprehensivePrompt: comprehensiveEn,
    tokenSavingsPercent: savingsMap[mode],
    tokenCost: MODE_TOKEN_COSTS[mode],
    projectId,
    projectTitle,
    parentPromptId,
    stepNumber,
    previousPrompt: resolvedPrevPrompt || undefined,
    previousOutput: resolvedPrevOutput || undefined,
    refinementNotes: resolvedRefinement || undefined,
    nextObjective: nextObjective.trim() || undefined,
    threadHistory: threadHistory.length > 0 ? threadHistory : undefined,
    suggestedFollowUps: buildFollowUpPromptSuggestions({
      category,
      customDomain: cleanedDomain,
      userInput: cleanedRequest,
      concisePrompt: conciseEn,
      previousOutput: resolvedPrevOutput,
      targetAI,
      uiLang: 'en',
    }),
    interactiveQA: qaList.length > 0 ? qaList : undefined,
    concatenatedInteractivePayload: concatenatedString,
    tierNumber,
  };
}

export interface SinglePlatformActionMeta {
  id: TargetAIId;
  platformName: string;
  label: string;
  href: string;
  domain: string;
  mode: AgentLaunchMode;
  banRiskTier: AgentBanRiskTier;
  supportsQueryPrefill: boolean;
}

/**
 * Deep-link URL builder delegated to the centralized Zero-Leak Agent Launcher registry.
 * Gemini always returns its clean base URL (`https://gemini.google.com/app`) without broken `?q=` params,
 * and prompts > 1500 chars fall back to the clean base URL for clipboard-first paste.
 */
export function buildPlatformLaunchUrl(
  platform: AgentPlatformId,
  promptText: string,
  customWebhookUrl?: string
): string {
  return resolveAgentLaunchPlan(platform, promptText, customWebhookUrl)
    .targetUrl;
}

/**
 * Strict 1-to-1 destination resolver for the Prompt Result bottom action bar.
 * Maps the selected destination exclusively to its single "Open in [Platform]" action
 * via the centralized Zero-Leak Agent Launcher registry.
 */
export function resolveSinglePlatformAction(
  targetAI: TargetAIId | undefined,
  promptText: string,
  uiLang: 'fa' | 'en' = 'fa',
  customWebhookUrl?: string
): SinglePlatformActionMeta {
  const normalizedTarget: TargetAIId =
    targetAI && targetAI in AGENT_LAUNCH_REGISTRY ? targetAI : 'chatgpt';
  const plan = resolveAgentLaunchPlan(
    normalizedTarget,
    promptText,
    customWebhookUrl
  );
  const isFa = uiLang === 'fa';

  return {
    id: normalizedTarget,
    platformName: plan.agent.name,
    label: isFa ? plan.agent.labelFa : plan.agent.labelEn,
    href: plan.targetUrl,
    domain: plan.agent.domain,
    mode: plan.mode,
    banRiskTier: plan.agent.banRiskTier,
    supportsQueryPrefill: plan.agent.supportsQueryPrefill,
  };
}

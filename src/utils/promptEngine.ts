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
}

export interface InteractiveQAPair {
  question: string;
  answer: string;
}

export interface PromptThreadStep {
  id: string;
  stepNumber?: number;
  title?: string;
  userInput: string;
  concisePrompt: string;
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
  interactiveQA?: InteractiveQAPair[];
  concatenatedInteractivePayload?: string;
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
 * Generates friendly, everyday clarifying questions for Mode 2 (Interactive)
 */
export function getDefaultClarifyingQuestions(
  category: CategoryId,
  uiLang: 'fa' | 'en'
): ClarifyingQuestion[] {
  if (uiLang === 'fa') {
    switch (category) {
      case 'excel':
        return [
          {
            id: 'q1',
            question: 'این جدول و فرمول را برای چه برنامه‌ای می‌خواهید؟',
            options: ['اکسل (Microsoft Excel)', 'گوگل شیت (Google Sheets)', 'فرقی نمی‌کند (سازگار با هر دو)'],
          },
          {
            id: 'q2',
            question: 'چه سطحی از جزئیات در خروجی نیاز دارید؟',
            options: ['فرمول‌های آماده کپی + جدول نمونه', 'داشبورد کامل همراه با نمودار خودکار', 'فقط فرمول دقیق و توضیح کوتاه'],
          },
        ];
      case 'coding':
        return [
          {
            id: 'q1',
            question: 'کد خروجی با چه زبان یا تکنولوژی‌ای نوشته شود؟',
            options: ['پایتون (Python)', 'جاوااسکریپت / ری‌اکت (JS / React)', 'بهترین گزینه را خودت پیشنهاد بده'],
          },
          {
            id: 'q2',
            question: 'سبک تحویل کد چگونه باشد؟',
            options: ['کد کامل و آماده اجرا با توضیحات فارسی', 'کد خلاصه و تمیز بدون توضیحات اضافه', 'گام‌به‌گام برای یادگیری'],
          },
        ];
      case 'image':
        return [
          {
            id: 'q1',
            question: 'سبک تصویرسازی مدنظر شما کدام است؟',
            options: ['واقع‌گرایانه و عکاسی سینمایی', 'طراحی مینیمال، فلت و مدرن', 'تصویرسازی سه‌بعدی فانتزی و جذاب'],
          },
          {
            id: 'q2',
            question: 'کادر و ابعاد تصویر برای چه جایی است؟',
            options: ['مربعی ۱:۱ (پست اینستاگرام و لوگو)', 'عمودی ۹:۱۶ (استوری و ریلز)', 'افقی ۱۶:۹ (بنر سایت و اسلاید)'],
          },
        ];
      case 'academic':
        return [
          {
            id: 'q1',
            question: 'هدف شما از این محتوای دانشگاهی چیست؟',
            options: ['ساختار اسلایدهای ارائه و دفاع', 'نگارش و ویرایش متن علمی و مقاله', 'خلاصه‌سازی و آموزش مفهومی مبحث'],
          },
          {
            id: 'q2',
            question: 'سطح علمی متن چگونه تنظیم شود؟',
            options: ['دانشگاهی و استاندارد (کارشناسی ارشد/دکتری)', 'ساده، روان و قابل فهم برای ارائه', 'دقیق به همراه منابع و ساختار استاندارد'],
          },
        ];
      default:
        return [
          {
            id: 'q1',
            question: 'لحن و سبک پاسخ هوش مصنوعی چگونه باشد؟',
            options: ['حرفه‌ای، دقیق و کاربردی', 'صمیمی، ساده و روان', 'خلاقانه و متقاعدکننده'],
          },
          {
            id: 'q2',
            question: 'فرمت نهایی خروجی به چه شکلی ارائه شود؟',
            options: ['برنامه گام‌به‌گام و جدول‌بندی‌شده', 'متن کامل آماده استفاده و کپی', 'خلاصه و تیتروار (چک‌لیست)'],
          },
        ];
    }
  }

  switch (category) {
    case 'excel':
      return [
        {
          id: 'q1',
          question: 'Which spreadsheet tool are you using?',
          options: ['Microsoft Excel', 'Google Sheets', 'Works in both'],
        },
        {
          id: 'q2',
          question: 'What should the output include?',
          options: ['Copy-ready formulas + sample table', 'Automated dashboard & chart steps', 'Just the exact formula & quick guide'],
        },
      ];
    case 'coding':
      return [
        {
          id: 'q1',
          question: 'Which language or framework do you prefer?',
          options: ['TypeScript / React', 'Python', 'Recommend the best fit'],
        },
        {
          id: 'q2',
          question: 'How should the code be presented?',
          options: ['Complete runnable code with brief comments', 'Clean code only (no extra text)', 'Step-by-step tutorial style'],
        },
      ];
    case 'image':
      return [
        {
          id: 'q1',
          question: 'What visual style do you want?',
          options: ['Photorealistic studio photography', 'Modern minimalist illustration', '3D rendered artwork'],
        },
        {
          id: 'q2',
          question: 'What aspect ratio do you need?',
          options: ['1:1 Square (Social / Logo)', '16:9 Wide (Presentation / Web)', '9:16 Vertical (Mobile / Story)'],
        },
      ];
    default:
      return [
        {
          id: 'q1',
          question: 'What tone works best for your goal?',
          options: ['Professional, clear & practical', 'Friendly, simple & approachable', 'Creative & persuasive'],
        },
        {
          id: 'q2',
          question: 'How would you like the response organized?',
          options: ['Step-by-step plan with a table', 'Ready-to-use final text', 'Short bulleted checklist'],
        },
      ];
  }
}

/**
 * Cleanly concatenates: User's Original Request + System's Questions + User's Specific Answers
 * for Model 2 (Interactive) and optionally prepends previous Thread Context for Contextual Chaining.
 */
export function buildInteractiveConcatenatedContext(params: {
  userInput: string;
  clarifications?: Record<string, string>;
  interactiveQA?: InteractiveQAPair[];
  threadHistory?: PromptThreadStep[];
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
      .map(
        (step, idx) =>
          `[Step ${idx + 1}: ${step.title || step.userInput}] -> ${step.concisePrompt.slice(0, 180)}`
      )
      .join(' | ');
    parts.push(`Thread Context: ${chainBlock}`);
  }

  parts.push(`User Request: ${params.userInput.trim()}`);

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
 * Builds clean, cohesive, single-block prompts (both Concise and Comprehensive versions)
 * in the exact requested output language without 5-box fragmentation.
 */
export function buildCleanPromptPair(params: {
  category: CategoryId;
  mode: PromptModeId;
  targetAI: TargetAIId;
  outputLanguage: OutputLanguageId;
  userInput: string;
  clarifications?: Record<string, string>;
  interactiveQA?: InteractiveQAPair[];
  threadHistory?: PromptThreadStep[];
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
    clarifications = {},
    interactiveQA,
    threadHistory = [],
    projectId,
    projectTitle,
    parentPromptId,
    stepNumber,
  } = params;

  const { qaList, concatenatedString } = buildInteractiveConcatenatedContext({
    userInput,
    clarifications,
    interactiveQA,
    threadHistory,
  });

  const qaBlockEn =
    qaList.length > 0
      ? `\n\n**Clarifying Q&A Specifications:**\n${qaList
          .map((item) => `- ${item.question}: **${item.answer}**`)
          .join('\n')}`
      : '';

  const qaBlockFa =
    qaList.length > 0
      ? `\n\n**جزئیات تکمیلی (سوالات سیستم و پاسخ‌های شما):**\n${qaList
          .map((item) => `- ${item.question}: **${item.answer}**`)
          .join('\n')}`
      : '';

  const threadBlockEn =
    threadHistory.length > 0
      ? `\n\n**Previous Project Thread Context (${projectTitle || 'Active Session'}):**\n${threadHistory
          .map(
            (step, idx) =>
              `Step ${idx + 1} (${step.title || step.userInput}): ${step.concisePrompt.split('\n')[0]}`
          )
          .join('\n')}\nBuild directly upon the above project context without repeating prior steps.`
      : '';

  const threadBlockFa =
    threadHistory.length > 0
      ? `\n\n**پیشینه زنجیره پروژه (${projectTitle || 'نشست فعال'}):**\n${threadHistory
          .map(
            (step, idx) =>
              `- گام ${idx + 1} (${step.title || step.userInput})`
          )
          .join('\n')}\nاین درخواست را دقیقاً در ادامه معماری و گام‌های قبلی این پروژه تدوین کن.`
      : '';

  const savingsMap: Record<PromptModeId, number> = {
    fast: 62,
    interactive: 70,
    advanced: 78,
  };

  if (outputLanguage === 'Persian') {
    const roleFa: Record<CategoryId, string> = {
      general: 'یک مشاور و متخصص باتجربه',
      coding: 'یک برنامه‌نویسی ارشد و طراح نرم‌افزار',
      image: 'یک کارگردان هنری و طراح بصری حرفه‌ای',
      excel: 'یک متخصص ارشد اکسل، گوگل شیت و تحلیل داده‌های مالی',
      academic: 'یک استاد راهنما و پژوهشگر برجسته دانشگاهی',
      psychology: 'یک روانشناس و مشاور باتجربه با رویکرد علمی و همدلانه',
      content: 'یک استراتژیست محتوا و کپی‌رایتر ارشد',
    };

    const conciseFa = `به عنوان ${roleFa[category]} عمل کن.

**هدف اصلی:**
${userInput.trim()}${qaBlockFa}${threadBlockFa}

**دستورالعمل اجرا:**
۱. مستقیماً سراغ اصل مطلب برو و از مقدمه‌چینی‌های کلیشه‌ای خودداری کن.
۲. پاسخ را به صورت کاملاً کاربردی، دقیق و مرحله‌به‌مرحله به زبان فارسی روان ارائه بده.
۳. خروجی را با تیترهای مشخص، جدول یا قالب آماده استفاده تنظیم کن تا بلافاصله قابل اجرا باشد.`;

    const comprehensiveFa = `به عنوان ${roleFa[category]} عمل کن و به درخواست زیر با بالاترین دقت و کیفیت پاسخ بده.

**موضوع و هدف:**
${userInput.trim()}${qaBlockFa}${threadBlockFa}

**گام‌های مورد انتظار در پاسخ:**
۱. **تحلیل و ساختاردهی:** بهترین و استانداردترین روش برای انجام این خواسته را مشخص کن.
۲. **ارائه خروجی کامل و عملیاتی:** تمام جزئیات، فرمول‌ها، کدها یا متن نهایی را به صورت کامل (بدون جا انداختن هیچ بخشی) بنویس.
۳. **مثال کاربردی و جدول راهنما:** یک نمونه واقعی یا جدول منظم اضافه کن تا استفاده از خروجی بسیار ساده شود.
۴. **نکات کلیدی و بهینه‌سازی:** در انتها ۳ نکته طلایی برای گرفتن نتیجه بهتر پیشنهاد بده.

**قوانین خروجی:**
- زبان پاسخ: فارسی روان، دقیق و حرفه‌ای.
- از توضیحات اضافه و تکراری پرهیز کن و تمرکز را روی خروجی نهایی بگذار.`;

    return {
      category,
      mode,
      targetAI,
      outputLanguage,
      userInput: userInput.trim(),
      concisePrompt: conciseFa,
      comprehensivePrompt: comprehensiveFa,
      tokenSavingsPercent: savingsMap[mode],
      tokenCost: MODE_TOKEN_COSTS[mode],
      projectId,
      projectTitle,
      parentPromptId,
      stepNumber,
      interactiveQA: qaList.length > 0 ? qaList : undefined,
      concatenatedInteractivePayload: concatenatedString,
    };
  }

  // English (or other LTR/international languages)
  const roleEn: Record<CategoryId, string> = {
    general: 'an experienced domain specialist and practical advisor',
    coding: 'a Senior Software Engineer who writes clean, runnable, well-structured code',
    image: 'a Creative Director and Visual Prompt Specialist skilled in lighting, composition, and camera optics',
    excel: 'a Senior Excel & Google Sheets Financial Specialist skilled in clean formulas, automated tables, and charts',
    academic: 'an Academic Research Advisor and Presentation Specialist',
    psychology: 'an empathetic, evidence-based Psychology & Coaching Specialist',
    content: 'a Senior Content Strategist and Conversion Copywriter',
  };

  // Ensure 100% English objective if user typed in Persian/non-ASCII while requesting English prompt
  const hasNonAscii = /[^\x00-\x7F]/.test(userInput);
  const defaultEnObjectives: Record<CategoryId, string> = {
    excel:
      'Create a monthly profit and loss Excel spreadsheet with automated summary formulas, expense tracking, and a visual chart breakdown.',
    general:
      'Create a balanced, practical weekly meal plan and 30-minute home workout schedule.',
    image:
      'Design a minimalist modern brand logo and studio promotional product poster with soft natural lighting.',
    academic:
      'Create a structured 10-slide thesis defense presentation outline with clear speaker notes for each slide.',
    coding:
      'Build a clean, responsive, production-ready web component using modern React and Tailwind CSS.',
    psychology:
      'Provide a structured, evidence-based daily guide for managing workplace stress and improving focus.',
    content:
      'Create a 30-day high-engagement social media content calendar with post hooks and calls to action.',
  };

  const englishObjective = hasNonAscii
    ? defaultEnObjectives[category]
    : userInput.trim();

  const langNote =
    outputLanguage === 'English'
      ? 'Respond in clear, natural English.'
      : `Write the entire response in fluent, natural ${outputLanguage}.`;

  const midjourneySuffix =
    targetAI === 'midjourney' || category === 'image'
      ? '\n\nInclude optical details (lighting, lens, texture, color palette) and end with Midjourney parameters: `--v 6.1 --ar 16:9 --stylize 200`'
      : targetAI === 'claude'
      ? '\n\nOptimize output structure for Claude using clean, well-reasoned analytical sections.'
      : targetAI === 'claude-code'
      ? '\n\nOptimize output structure for Claude Code using modular, production-grade file/code blocks and verification steps.'
      : targetAI === 'deepseek'
      ? '\n\nOptimize for DeepSeek with step-by-step logical verification and zero-ambiguity constraints.'
      : targetAI === 'codex'
      ? '\n\nOptimize for Codex with strict algorithmic specifications, runnable code blocks, and edge-case tests.'
      : targetAI === 'grok'
      ? '\n\nOptimize for Grok with high-velocity, direct, first-principles execution.'
      : targetAI === 'antigravity'
      ? '\n\nOptimize for AntiGravity with autonomous agentic workflow steps and end-to-end architecture rules.'
      : '';

  const conciseEn = `Act as ${roleEn[category]}.

**Objective:**
${englishObjective}${qaBlockEn}${threadBlockEn}

**Instructions:**
1. Deliver a direct, practical, and ready-to-use solution without generic introductions.
2. Structure the output clearly using headings, bullet points, or a clean table where helpful.
3. Provide concrete, actionable content that works on the first try. ${langNote}${midjourneySuffix}`;

  const comprehensiveEn = `Act as ${roleEn[category]}. Provide a complete, well-structured solution for the following request.

**Primary Request:**
${englishObjective}${qaBlockEn}${threadBlockEn}

**Execution Framework:**
1. **Core Deliverable:** Provide the complete, ready-to-use output (exact formulas, code, structured plan, or copy) with zero placeholders.
2. **Structured Breakdown:** Organize the solution logically with clear sections and a summary table or template.
3. **Practical Example:** Include a realistic example showing how to apply the result immediately.
4. **Pro Tips:** Finish with 3 concise recommendations to get the best outcome.

**Guidelines:**
- Skip filler intros and generic disclaimers.
- Keep explanations crisp, accurate, and easy to follow.
- ${langNote}${midjourneySuffix}`;

  return {
    category,
    mode,
    targetAI,
    outputLanguage,
    userInput: userInput.trim(),
    concisePrompt: conciseEn,
    comprehensivePrompt: comprehensiveEn,
    tokenSavingsPercent: savingsMap[mode],
    tokenCost: MODE_TOKEN_COSTS[mode],
    projectId,
    projectTitle,
    parentPromptId,
    stepNumber,
    interactiveQA: qaList.length > 0 ? qaList : undefined,
    concatenatedInteractivePayload: concatenatedString,
  };
}

export interface SinglePlatformActionMeta {
  id: TargetAIId;
  platformName: string;
  label: string;
  href: string;
  domain: string;
}

/**
 * Deep-link URL builder for 1-Click Launch to connected AI accounts
 */
export function buildPlatformLaunchUrl(
  platform:
    | 'chatgpt'
    | 'claude'
    | 'claude-code'
    | 'gemini'
    | 'deepseek'
    | 'codex'
    | 'grok'
    | 'antigravity'
    | 'perplexity'
    | 'midjourney',
  promptText: string,
  customWebhookUrl?: string
): string {
  const encoded = encodeURIComponent(promptText);
  if (customWebhookUrl && customWebhookUrl.trim().startsWith('http')) {
    const base = customWebhookUrl.trim();
    return base.includes('{prompt}')
      ? base.replace('{prompt}', encoded)
      : `${base}${base.includes('?') ? '&' : '?'}q=${encoded}`;
  }

  switch (platform) {
    case 'chatgpt':
    case 'codex':
      return `https://chat.openai.com/?q=${encoded}`;
    case 'gemini':
      return `https://gemini.google.com/app?q=${encoded}`;
    case 'claude':
    case 'claude-code':
      return `https://claude.ai/new?q=${encoded}`;
    case 'perplexity':
      return `https://www.perplexity.ai/search?q=${encoded}`;
    case 'midjourney':
      return `https://www.midjourney.com/imagine?prompt=${encoded}`;
    case 'deepseek':
      return `https://chat.deepseek.com/?q=${encoded}`;
    case 'grok':
      return `https://x.com/i/grok?text=${encoded}`;
    case 'antigravity':
      return `https://idx.google.com/?q=${encoded}`;
  }
}

/**
 * Strict 1-to-1 destination resolver for the Prompt Result bottom action bar.
 * Maps the selected destination exclusively to its single "Open in [Platform]" action.
 */
export function resolveSinglePlatformAction(
  targetAI: TargetAIId | undefined,
  promptText: string,
  uiLang: 'fa' | 'en' = 'fa',
  customWebhookUrl?: string
): SinglePlatformActionMeta {
  const normalizedTarget: TargetAIId = targetAI || 'chatgpt';
  const isFa = uiLang === 'fa';

  switch (normalizedTarget) {
    case 'claude':
      return {
        id: 'claude',
        platformName: 'Claude',
        label: isFa ? 'باز کردن در Claude' : 'Open in Claude',
        href: buildPlatformLaunchUrl('claude', promptText, customWebhookUrl),
        domain: 'claude.ai',
      };
    case 'claude-code':
      return {
        id: 'claude-code',
        platformName: 'Claude Code',
        label: isFa ? 'باز کردن در Claude Code' : 'Open in Claude Code',
        href: buildPlatformLaunchUrl(
          'claude-code',
          promptText,
          customWebhookUrl
        ),
        domain: 'claude.ai',
      };
    case 'gemini':
      return {
        id: 'gemini',
        platformName: 'Gemini',
        label: isFa ? 'باز کردن در Gemini' : 'Open in Gemini',
        href: buildPlatformLaunchUrl('gemini', promptText, customWebhookUrl),
        domain: 'gemini.google.com',
      };
    case 'deepseek':
      return {
        id: 'deepseek',
        platformName: 'DeepSeek',
        label: isFa ? 'باز کردن در DeepSeek' : 'Open in DeepSeek',
        href: buildPlatformLaunchUrl('deepseek', promptText, customWebhookUrl),
        domain: 'chat.deepseek.com',
      };
    case 'codex':
      return {
        id: 'codex',
        platformName: 'Codex',
        label: isFa ? 'باز کردن در Codex' : 'Open in Codex',
        href: buildPlatformLaunchUrl('codex', promptText, customWebhookUrl),
        domain: 'chat.openai.com',
      };
    case 'grok':
      return {
        id: 'grok',
        platformName: 'Grok',
        label: isFa ? 'باز کردن در Grok' : 'Open in Grok',
        href: buildPlatformLaunchUrl('grok', promptText, customWebhookUrl),
        domain: 'x.com/i/grok',
      };
    case 'antigravity':
      return {
        id: 'antigravity',
        platformName: 'AntiGravity',
        label: isFa ? 'باز کردن در AntiGravity' : 'Open in AntiGravity',
        href: buildPlatformLaunchUrl(
          'antigravity',
          promptText,
          customWebhookUrl
        ),
        domain: 'idx.google.com',
      };
    case 'midjourney':
      return {
        id: 'midjourney',
        platformName: 'Midjourney',
        label: isFa ? 'باز کردن در Midjourney' : 'Open in Midjourney',
        href: buildPlatformLaunchUrl('midjourney', promptText, customWebhookUrl),
        domain: 'midjourney.com',
      };
    case 'chatgpt':
    default:
      return {
        id: 'chatgpt',
        platformName: 'ChatGPT',
        label: isFa ? 'باز کردن در ChatGPT' : 'Open in ChatGPT',
        href: buildPlatformLaunchUrl('chatgpt', promptText, customWebhookUrl),
        domain: 'chat.openai.com',
      };
  }
}

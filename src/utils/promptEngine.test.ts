import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getPromptTextDirection,
  normalizeUserIdentifier,
  canAffordMode,
  deductModeTokens,
  buildCleanPromptPair,
  getDefaultClarifyingQuestions,
  buildPlatformLaunchUrl,
} from './promptEngine';
import {
  createInitialSaasDatabase,
  authenticateSaasAccount,
  registerCustomerAccount,
  submitReceiptOrder,
  approveOrderByAdmin,
  rejectOrderByAdmin,
} from './saasStore';

test('getPromptTextDirection enforces LTR for English/French/German/Spanish even when UI is RTL', () => {
  assert.equal(getPromptTextDirection('English'), 'ltr');
  assert.equal(getPromptTextDirection('French'), 'ltr');
  assert.equal(getPromptTextDirection('German'), 'ltr');
  assert.equal(getPromptTextDirection('Spanish'), 'ltr');
  assert.equal(getPromptTextDirection('Turkish'), 'ltr');
  assert.equal(getPromptTextDirection('Persian'), 'rtl');
  assert.equal(getPromptTextDirection('Arabic'), 'rtl');
});

test('normalizeUserIdentifier silently normalizes Gmail aliases and phone numbers', () => {
  const emailRes = normalizeUserIdentifier('Amir.Test+promo@googlemail.com');
  assert.equal(emailRes.isValid, true);
  assert.equal(emailRes.normalizedId, 'amirtest@gmail.com');

  const phoneRes = normalizeUserIdentifier('0912 345 6789');
  assert.equal(phoneRes.isValid, true);
  assert.equal(phoneRes.normalizedId, '+989123456789');
});

test('token deduction accurately handles fast (1), interactive (3), and advanced (8) modes', () => {
  assert.equal(canAffordMode(10, 'fast'), true);
  assert.equal(canAffordMode(2, 'interactive'), false);

  const d1 = deductModeTokens(10, 'fast');
  assert.equal(d1.success, true);
  assert.equal(d1.newBalance, 9);

  const d2 = deductModeTokens(9, 'advanced');
  assert.equal(d2.success, true);
  assert.equal(d2.newBalance, 1);
});

test('buildCleanPromptPair creates both concise and comprehensive prompts in the target language', () => {
  const enResult = buildCleanPromptPair({
    category: 'excel',
    mode: 'fast',
    targetAI: 'chatgpt',
    outputLanguage: 'English',
    userInput: 'Monthly profit and loss formula',
  });
  assert.ok(enResult.concisePrompt.includes('Monthly profit and loss formula'));
  assert.ok(enResult.comprehensivePrompt.includes('Execution Framework'));

  const faResult = buildCleanPromptPair({
    category: 'general',
    mode: 'interactive',
    targetAI: 'gemini',
    outputLanguage: 'Persian',
    userInput: 'برنامه غذایی هفتگی',
    clarifications: { لحن: 'حرفه‌ای' },
  });
  assert.ok(faResult.concisePrompt.includes('برنامه غذایی هفتگی'));
  assert.ok(faResult.concisePrompt.includes('حرفه‌ای'));
});

test('getDefaultClarifyingQuestions returns friendly everyday questions in Persian and English', () => {
  const faQs = getDefaultClarifyingQuestions('excel', 'fa');
  assert.equal(faQs.length, 2);
  assert.ok(faQs[0].options.length >= 2);

  const enQs = getDefaultClarifyingQuestions('coding', 'en');
  assert.equal(enQs.length, 2);
});

test('buildPlatformLaunchUrl builds direct launch links for ChatGPT, Claude, Gemini, DeepSeek, and Grok', () => {
  const url = buildPlatformLaunchUrl('chatgpt', 'Hello World');
  assert.equal(url, 'https://chat.openai.com/?q=Hello%20World');
  assert.equal(
    buildPlatformLaunchUrl('claude', 'Hello World'),
    'https://claude.ai/new?q=Hello%20World'
  );
  assert.equal(
    buildPlatformLaunchUrl('gemini', 'Hello World'),
    'https://gemini.google.com/app?q=Hello%20World'
  );
  assert.equal(
    buildPlatformLaunchUrl('deepseek', 'Hello World'),
    'https://chat.deepseek.com/?q=Hello%20World'
  );
  assert.equal(
    buildPlatformLaunchUrl('grok', 'Hello World'),
    'https://x.com/i/grok?text=Hello%20World'
  );
});

test('SaaS Admin authentication works for amir / 1234 and rejects wrong password', () => {
  const db = createInitialSaasDatabase();
  const adminRes = authenticateSaasAccount(db, 'amir', '1234');
  assert.equal(adminRes.success, true);
  assert.equal(adminRes.role, 'admin');
  assert.equal(adminRes.user?.email, 'nextron.team@gmail.com');

  const wrongRes = authenticateSaasAccount(db, 'amir', 'wrong');
  assert.equal(wrongRes.success, false);
});

test('SaaS Customer registration grants 10 tokens and 7 validity days and logs notification to nextron.team@gmail.com', () => {
  const db = createInitialSaasDatabase();
  const regRes = registerCustomerAccount(db, {
    fullName: 'مهدی حسینی',
    username: 'mehdi_h',
    email: 'mehdi@example.com',
    mobile: '09121112233',
    nationalId: '0012345678',
    password: 'secret1234',
    confirmPassword: 'secret1234',
  });
  assert.equal(regRes.success, true);
  assert.equal(regRes.newUser?.tokens, 10);
  assert.equal(regRes.newUser?.remainingDays, 7);
  assert.equal(regRes.newUser?.nationalId, '0012345678');
  assert.equal(regRes.updatedDb?.notifications[0].targetEmail, 'nextron.team@gmail.com');
});

test('Receipt order workflow keeps tokens unchanged on Pending and adds tokens + days only upon Admin Approval', () => {
  let db = createInitialSaasDatabase();
  const customer = db.users[0]; // Sara with 45 tokens & 24 days
  const proPackage = db.packages[1]; // 200 tokens & 60 days

  const orderRes = submitReceiptOrder(db, {
    user: customer,
    pkg: proPackage,
    depositorName: 'سارا محمدی',
    cardLast4: '1234',
    trackingCode: '9988776655',
    paymentDateTime: '۱۴۰۵/۰۷/۲۹ - ۱۰:۰۰',
    receiptImageDataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  });

  assert.equal(orderRes.success, true);
  db = orderRes.updatedDb!;
  // Tokens must NOT increase before admin approval
  assert.equal(db.users.find((u) => u.id === customer.id)?.tokens, 45);
  assert.equal(orderRes.order?.status, 'pending');

  // Now Admin approves the receipt order
  db = approveOrderByAdmin(db, orderRes.order!.id);
  const updatedCustomer = db.users.find((u) => u.id === customer.id)!;
  assert.equal(updatedCustomer.tokens, 45 + 200);
  assert.equal(updatedCustomer.remainingDays, 24 + 60);
  assert.equal(db.orders.find((o) => o.id === orderRes.order!.id)?.status, 'approved');

  // Test rejection on another order
  db = rejectOrderByAdmin(db, 'ORD-2409', 'تصویر فیش ناخوانا است');
  assert.equal(db.orders.find((o) => o.id === 'ORD-2409')?.status, 'rejected');
  assert.equal(db.orders.find((o) => o.id === 'ORD-2409')?.rejectionReason, 'تصویر فیش ناخوانا است');
});

test('SaaS PlatformSettings uses Saman Bank details (6219861973074643 / امیرحسین مرادی) and no IBAN', () => {
  const db = createInitialSaasDatabase();
  assert.equal(db.settings.bankCardNumber.replace(/\s+/g, ''), '6219861973074643');
  assert.equal(db.settings.bankAccountHolderFa, 'امیرحسین مرادی');
  assert.equal(db.settings.bankNameFa, 'بانک سامان');
  assert.equal('bankShebaNumber' in db.settings, false);
});

test('Jalali Date and Time formatting produces clean Persian/English calendar strings and leap year month lengths', async () => {
  const { getJalaliMonthLength, formatJalaliDateTime } = await import('./promptEngine');
  assert.equal(getJalaliMonthLength(1405, 1), 31); // Farvardin
  assert.equal(getJalaliMonthLength(1405, 7), 30); // Mehr
  assert.equal(getJalaliMonthLength(1403, 12), 30); // 1403 is leap year
  assert.equal(getJalaliMonthLength(1405, 12), 29); // 1405 is normal year

  const faFormatted = formatJalaliDateTime({
    jy: 1405,
    jm: 7,
    jd: 29,
    hour: 14,
    minute: 30,
    usePersianDigits: true,
  });
  assert.equal(faFormatted, '۱۴۰۵/۰۷/۲۹ - ۱۴:۳۰');

  const enFormatted = formatJalaliDateTime({
    jy: 1405,
    jm: 7,
    jd: 29,
    hour: 14,
    minute: 30,
    usePersianDigits: false,
  });
  assert.equal(enFormatted, '1405/07/29 - 14:30');
});

test('PromptGeneratorService strips conversational filler and enforces tier token limits', async () => {
  const {
    stripConversationalFiller,
    buildCompressedGenerationPayload,
    DEFAULT_TIER_CONFIGS,
  } = await import('../services/PromptGeneratorService');

  const rawText = 'Here is your prompt:\n```markdown\nAct as a senior financial analyst.\n```';
  assert.equal(stripConversationalFiller(rawText), 'Act as a senior financial analyst.');

  const fastPayload = buildCompressedGenerationPayload({
    category: 'excel',
    mode: 'fast',
    targetAI: 'chatgpt',
    outputLanguage: 'English',
    userInput: 'Calculate monthly store profit and loss',
  });
  assert.equal(fastPayload.config.maxOutputTokens, DEFAULT_TIER_CONFIGS.fast.maxOutputTokens);
  assert.ok(fastPayload.systemInstruction.includes('NO filler'));

  const agenticPayload = buildCompressedGenerationPayload({
    category: 'excel',
    mode: 'advanced',
    targetAI: 'claude',
    outputLanguage: 'Persian',
    userInput: 'محاسبه سود و زیان ماهانه فروشگاه',
  });
  assert.equal(agenticPayload.config.maxOutputTokens, DEFAULT_TIER_CONFIGS.advanced.maxOutputTokens);
  assert.ok(agenticPayload.config.maxOutputTokens > fastPayload.config.maxOutputTokens);
});

test('Contextual Prompt Chaining embeds previous thread steps in API payload and generated output', async () => {
  const { buildCompressedGenerationPayload } = await import('../services/PromptGeneratorService');

  const chainedPayload = buildCompressedGenerationPayload({
    category: 'excel',
    mode: 'interactive',
    targetAI: 'chatgpt',
    outputLanguage: 'Persian',
    userInput: 'افزودن نمودار جریان نقدینگی به داشبورد قبلی',
    projectTitle: 'سیستم حسابداری فروشگاهی',
    threadHistory: [
      {
        id: 'p-1',
        title: 'گام اول: جدول سود و زیان',
        userInput: 'فرمول سود و زیان ماهانه',
        concisePrompt: 'Act as a Senior Excel Specialist and build a P&L table.',
      },
    ],
    interactiveQA: [
      {
        question: 'این جدول و فرمول را برای چه برنامه‌ای می‌خواهید؟',
        answer: 'اکسل (Microsoft Excel)',
      },
    ],
  });

  assert.ok(chainedPayload.userPrompt.includes('THREAD[سیستم حسابداری فروشگاهی]:Step1(گام اول: جدول سود و زیان)'));
  assert.ok(chainedPayload.userPrompt.includes('ORIGINAL_REQUEST:افزودن نمودار جریان نقدینگی به داشبورد قبلی'));
  assert.ok(
    chainedPayload.userPrompt.includes(
      'CLARIFYING_QA:Q1:این جدول و فرمول را برای چه برنامه‌ای می‌خواهید؟=>A1:اکسل (Microsoft Excel)'
    )
  );
  assert.ok(chainedPayload.concatenatedInteractivePayload.includes('Thread Context:'));
  assert.ok(chainedPayload.concatenatedInteractivePayload.includes('System Q1:'));
});

test('Admin Reporting filters by Jalali date range and exports UTF-8 CSV and PDF', async () => {
  const {
    normalizeJalaliComparableDate,
    filterAdminReportData,
    buildReportCsvContent,
    buildReportPdfContent,
    purgeDatabaseRecords,
    setUserBanStatusByAdmin,
  } = await import('./saasStore');

  assert.equal(normalizeJalaliComparableDate('۱۴۰۵/۰۷/۲۸ - ۱۴:۳۵'), '1405/07/28');

  const db = createInitialSaasDatabase();
  const filtered = filterAdminReportData(db, {
    reportCategory: 'orders',
    fromDate: '۱۴۰۵/۰۷/۲۰',
    toDate: '۱۴۰۵/۰۷/۳۰',
    statusFilter: 'pending',
  });
  assert.equal(filtered.orders.length, 1);
  assert.equal(filtered.orders[0].id, 'ORD-2409');

  const csv = buildReportCsvContent({
    reportCategory: 'orders',
    orders: filtered.orders,
    users: [],
    tickets: [],
  });
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('ORD-2409'));

  const pdf = buildReportPdfContent({
    reportCategory: 'orders',
    fromDate: '1405/07/01',
    toDate: '1405/07/30',
    statusFilter: 'all',
    orders: filtered.orders,
    users: [],
    tickets: [],
  });
  assert.ok(pdf.startsWith('%PDF-1.4'));
  assert.ok(pdf.includes('#ORD-2409'));

  // Test Data Purging
  const purged = purgeDatabaseRecords(db, {
    purgeClosedTickets: true,
    purgeOldLogs: false,
    purgeRejectedOrders: true,
  });
  assert.equal(purged.removedTicketsCount, 1); // TCK-498 (admin_replied) removed

  // Test Ban User Moderation & Login Rejection
  const bannedDb = setUserBanStatusByAdmin(db, 'usr-102', 'banned');
  const loginAttempt = authenticateSaasAccount(bannedDb, 'ali_dev', '1234');
  assert.equal(loginAttempt.success, false);
  assert.ok(loginAttempt.errorFa?.includes('مسدود'));
});

test('Smart 3-Tier Model Routing maps Fast -> gemini-2.0-flash, Interactive -> deepseek-chat, Advanced -> gpt-4o with retry & timeout resilience', async () => {
  const {
    resolveSmartTierModel,
    getGapGptConfig,
    executeWithRetryAndTimeout,
  } = await import('../services/PromptGeneratorService');

  const fastRoute = resolveSmartTierModel('fast');
  assert.equal(fastRoute.primaryModel, 'gemini-2.0-flash');
  assert.equal(fastRoute.backupModel, 'gemini-1.5-flash');

  const interactiveRoute = resolveSmartTierModel('interactive');
  assert.equal(interactiveRoute.primaryModel, 'deepseek-chat');

  const advancedRoute = resolveSmartTierModel('advanced');
  assert.equal(advancedRoute.primaryModel, 'gpt-4o');
  assert.equal(advancedRoute.backupModel, 'claude-3-5-sonnet');

  const gapCfg = getGapGptConfig();
  assert.equal(gapCfg.baseUrl, 'https://api.gapgpt.app/v1');
  assert.ok(gapCfg.apiKey.startsWith('sk-'));

  // Verify automatic retry succeeds on attempt #2
  let attempts = 0;
  const recoveredValue = await executeWithRetryAndTimeout(
    async () => {
      attempts += 1;
      if (attempts < 2) {
        throw new Error('Transient network failure');
      }
      return 'OK_RECOVERED';
    },
    { timeoutMs: 2000, maxRetries: 2, retryDelayMs: 10 }
  );
  assert.equal(recoveredValue, 'OK_RECOVERED');
  assert.equal(attempts, 2);
});

test('Target AI selector includes DeepSeek and builds direct DeepSeek launch URLs', async () => {
  const { TARGET_AI_OPTIONS } = await import('../data/translations');
  const deepseekOption = TARGET_AI_OPTIONS.find((item) => item.id === 'deepseek');
  assert.ok(deepseekOption);
  assert.equal(deepseekOption?.labelFa, 'مقصد: DeepSeek');

  const launchUrl = buildPlatformLaunchUrl('deepseek', 'Build an algorithm');
  assert.equal(launchUrl, 'https://chat.deepseek.com/?q=Build%20an%20algorithm');
});

test('Strict Authentication enforces case-insensitive uniqueness on username and email', async () => {
  const { validateStrictAccountUniqueness } = await import('./saasStore');
  const db = createInitialSaasDatabase();

  // Duplicate username (case-insensitive against sara_m and admin amir)
  const dupUserCheck = validateStrictAccountUniqueness(db, {
    username: 'SARA_M',
    email: 'unique_new@example.com',
  });
  assert.equal(dupUserCheck.isUnique, false);
  assert.equal(dupUserCheck.conflictField, 'username');

  const dupAdminUserCheck = validateStrictAccountUniqueness(db, {
    username: 'AmIr',
    email: 'unique_new2@example.com',
  });
  assert.equal(dupAdminUserCheck.isUnique, false);
  assert.equal(dupAdminUserCheck.conflictField, 'username');

  // Duplicate email (case-insensitive against sara.mohammadi@gmail.com)
  const dupEmailCheck = validateStrictAccountUniqueness(db, {
    username: 'brand_new_user',
    email: 'Sara.Mohammadi@Gmail.com',
  });
  assert.equal(dupEmailCheck.isUnique, false);
  assert.equal(dupEmailCheck.conflictField, 'email');

  // Registering with duplicate email must fail with clear Persian message
  const regDupEmail = registerCustomerAccount(db, {
    fullName: 'کاربر تکراری',
    username: 'new_unique_id',
    email: 'ALI.REZAEI.DEV@gmail.com',
    mobile: '09129998877',
    nationalId: '0012345678',
    password: '12345678',
    confirmPassword: '12345678',
  });
  assert.equal(regDupEmail.success, false);
  assert.ok(regDupEmail.errorFa?.includes('ایمیل'));
});

test('SEO Blog & CMS supports creating articles with unique slugs, SEO metadata, and authenticated user comments', async () => {
  const {
    saveOrUpdateBlogArticle,
    addBlogComment,
    buildArticleSeoMetadata,
    normalizeArticleSlug,
  } = await import('./saasStore');

  let db = createInitialSaasDatabase();
  assert.ok(db.articles.length >= 3);

  assert.equal(normalizeArticleSlug('DeepSeek Prompting Guide 2026!'), 'deepseek-prompting-guide-2026');

  // Create new article in CMS
  const saveRes = saveOrUpdateBlogArticle(db, {
    titleFa: 'راهنمای جامع پرامپت‌نویسی برای DeepSeek',
    slug: 'deepseek-complete-guide',
    excerptFa: 'چگونه از مدل استدلال‌گر DeepSeek بهترین خروجی را بگیریم؟',
    contentHtmlFa: '<h2>مقدمه</h2><p>محتوای کامل مقاله تخصصی سئو شده.</p>',
    coverImageUrl: 'https://images.unsplash.com/photo-1620712943543-bcc4688e7485',
    categoryFa: 'هوش مصنوعی',
    metaDescription: 'آموزش تخصصی مهندسی پرامپت برای مدل DeepSeek با فرمول‌های کاربردی.',
    metaKeywords: ['DeepSeek', 'مهندسی پرامپت', 'هوش مصنوعی'],
  });
  assert.equal(saveRes.success, true);
  db = saveRes.updatedDb!;

  // Reject duplicate slug on another new article
  const dupSlugRes = saveOrUpdateBlogArticle(db, {
    titleFa: 'مقاله تکراری',
    slug: 'deepseek-complete-guide',
    excerptFa: 'خلاصه',
    contentHtmlFa: '<p>متن</p>',
    coverImageUrl: '',
    categoryFa: 'سئو',
    metaDescription: 'توضیحات متا',
    metaKeywords: ['تست'],
  });
  assert.equal(dupSlugRes.success, false);

  // Guest comment (no user) must be rejected
  const guestCommentRes = addBlogComment(db, {
    articleIdOrSlug: saveRes.article!.id,
    user: null,
    content: 'نظر تستی بدون لاگین',
  });
  assert.equal(guestCommentRes.success, false);

  // Authenticated user comment succeeds
  const authCommentRes = addBlogComment(db, {
    articleIdOrSlug: saveRes.article!.id,
    user: db.users[0],
    content: 'مقاله فوق‌العاده کاربردی و دقیقی بود، ممنون از تیم پرامپترون!',
  });
  assert.equal(authCommentRes.success, true);
  db = authCommentRes.updatedDb!;

  const updatedArticle = db.articles.find((a) => a.id === saveRes.article!.id)!;
  assert.equal(updatedArticle.comments.length, 1);

  const seoMeta = buildArticleSeoMetadata(updatedArticle, 'fa', 'https://promptron.ir');
  assert.ok(seoMeta.title.includes('راهنمای جامع پرامپت‌نویسی برای DeepSeek'));
  assert.ok(seoMeta.title.includes('Promptron'));
  assert.equal(seoMeta.canonicalUrl, 'https://promptron.ir/blog/deepseek-complete-guide');
  assert.equal(seoMeta.jsonLd['@type'], 'Article');
});

test('computeHoveredGridCell maps physical clientX/clientY to exact LTR grid coordinates without RTL inversion and exports full-page fade-out mask + 6 floating AI logos', async () => {
  const {
    computeHoveredGridCell,
    HERO_GRID_COLS,
    HERO_GRID_ROWS,
    FULL_PAGE_GRID_MASK_IMAGE,
    FLOATING_AI_LOGOS_META,
  } = await import('../components/InteractiveHeroBackground');

  assert.equal(
    FULL_PAGE_GRID_MASK_IMAGE,
    'linear-gradient(to bottom, black 85%, transparent 100%)'
  );

  // Verify 6 floating AI brand logos (ChatGPT, Claude, Grok, Gemini, Copilot, DeepSeek): 3 left + 3 right, all with unique durations and delays
  assert.equal(FLOATING_AI_LOGOS_META.length, 6);
  const leftLogos = FLOATING_AI_LOGOS_META.filter((l) => l.side === 'left');
  const rightLogos = FLOATING_AI_LOGOS_META.filter((l) => l.side === 'right');
  assert.equal(leftLogos.length, 3);
  assert.equal(rightLogos.length, 3);
  const uniqueDurations = new Set(FLOATING_AI_LOGOS_META.map((l) => l.animationDuration));
  const uniqueDelays = new Set(FLOATING_AI_LOGOS_META.map((l) => l.animationDelay));
  assert.equal(uniqueDurations.size, 6);
  assert.equal(uniqueDelays.size, 6);

  // Far-left hover (clientX = 20 on a 1600px wide grid starting at left = 0) -> col 0
  const leftHit = computeHoveredGridCell({
    clientX: 20,
    clientY: 30,
    rectLeft: 0,
    rectTop: 0,
    rectWidth: 1600,
    rectHeight: 540,
  });
  assert.ok(leftHit);
  assert.equal(leftHit?.col, 0);
  assert.equal(leftHit?.row, 0);
  assert.equal(leftHit?.cellIndex, 0);

  // Far-right hover (clientX = 1580 on a 1600px wide grid) -> col 15 (HERO_GRID_COLS - 1)
  const rightHit = computeHoveredGridCell({
    clientX: 1580,
    clientY: 520,
    rectLeft: 0,
    rectTop: 0,
    rectWidth: 1600,
    rectHeight: 540,
  });
  assert.ok(rightHit);
  assert.equal(rightHit?.col, HERO_GRID_COLS - 1);
  assert.equal(rightHit?.row, HERO_GRID_ROWS - 1);
  assert.equal(rightHit?.cellIndex, HERO_GRID_COLS * HERO_GRID_ROWS - 1);
});

test('Production Backend Engine: Per-Customer Rate Limiter, 5xx Auto-Retry, Error Logger, and CMS Auto-SEO', async () => {
  const {
    CustomerRateLimiter,
    ApiHttpError,
    isRetryableServerError,
    recordBackendApiError,
    getBackendApiErrorLogs,
    clearBackendApiErrorLogs,
    resolveSmartTierModel,
    buildStructuredSeoHtmlFromDraft,
    DEFAULT_BACKEND_TIMEOUT_MS,
  } = await import('../services/PromptGeneratorService');

  assert.ok(DEFAULT_BACKEND_TIMEOUT_MS >= 45000 && DEFAULT_BACKEND_TIMEOUT_MS <= 60000);

  // Numeric Tier routing: 1 -> gemini-2.0-flash, 2 -> deepseek-chat, 3 -> gpt-4o
  assert.equal(resolveSmartTierModel(1).primaryModel, 'gemini-2.0-flash');
  assert.equal(resolveSmartTierModel(2).primaryModel, 'deepseek-chat');
  assert.equal(resolveSmartTierModel(3).primaryModel, 'gpt-4o');

  // Per-Customer Rate Limiter (max 2 requests per window for test)
  const limiter = new CustomerRateLimiter(2, 60000);
  const r1 = limiter.checkAndRecord('cust-42', 1000);
  const r2 = limiter.checkAndRecord('cust-42', 1100);
  const r3 = limiter.checkAndRecord('cust-42', 1200);
  assert.equal(r1.allowed, true);
  assert.equal(r2.allowed, true);
  assert.equal(r3.allowed, false);
  assert.ok(r3.retryAfterSeconds > 0);

  // 5xx retry check vs 4xx non-retry check
  assert.equal(isRetryableServerError(new ApiHttpError('Server Error', 503)), true);
  assert.equal(isRetryableServerError(new ApiHttpError('Bad Request', 400)), false);

  // Backend API Error Logger
  clearBackendApiErrorLogs();
  recordBackendApiError({
    endpoint: 'https://api.gapgpt.app/v1/chat/completions',
    tier: 'Tier 3 (advanced)',
    routedModel: 'gpt-4o',
    customerId: 'usr-101',
    statusCode: 503,
    errorMessage: 'GapGPT HTTP 503',
    retryAttempts: 2,
  });
  const logs = getBackendApiErrorLogs();
  assert.equal(logs.length, 1);
  assert.equal(logs[0].routedModel, 'gpt-4o');
  assert.equal(logs[0].retryAttempts, 2);

  // CMS Auto-Design & SEO Optimize Engine
  const seoResult = buildStructuredSeoHtmlFromDraft({
    title: 'آموزش مهندسی پرامپت در DeepSeek',
    rawContent: 'چگونه از مدل هوش مصنوعی DeepSeek برای کدنویسی و سئو استفاده کنیم؟\nافزایش سرعت کدنویسی\nکاهش مصرف توکن',
    category: 'هوش مصنوعی',
  });
  assert.ok(seoResult.optimizedHtml.includes('<h2>'));
  assert.ok(seoResult.optimizedHtml.includes('<h3>'));
  assert.ok(seoResult.optimizedHtml.includes('<ul>'));
  assert.ok(seoResult.optimizedHtml.includes('<strong>'));
  assert.ok(seoResult.metaDescription.length > 20);
  assert.ok(seoResult.metaKeywords.length >= 3);
});

test('Integration Test: Mocked External LLM API (GapGPT) handles 503 retry recovery and structured JSON response', async () => {
  const { callGapGptChatCompletion } = await import('../services/PromptGeneratorService');

  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;

  try {
    globalThis.fetch = (async () => {
      fetchCalls += 1;
      if (fetchCalls === 1) {
        return new Response('Service Unavailable', { status: 503 });
      }
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: '{"concisePrompt":"Mocked Concise Prompt","comprehensivePrompt":"Mocked Comprehensive Prompt"}',
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const output = await callGapGptChatCompletion({
      model: 'gpt-4o',
      systemInstruction: 'Output JSON only.',
      userPrompt: 'Build a SaaS architecture prompt',
      maxOutputTokens: 256,
      temperature: 0.2,
      timeoutMs: 2000,
      maxRetries: 2,
      customerId: 'test-customer-integration',
      tierLabel: 'Tier 3 (gpt-4o)',
    });

    assert.equal(fetchCalls, 2);
    assert.ok(output.includes('Mocked Concise Prompt'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Async Job Queue Engine (PromptQueueService) enqueues, processes, and streams job completion for Tier 3 Agentic requests', async () => {
  const { PromptQueueService } = await import('../services/PromptQueueService');

  const queue = new PromptQueueService({
    concurrency: 2,
    workerFn: async (payload) => {
      const pair = buildCleanPromptPair({
        category: payload.category,
        mode: payload.mode,
        targetAI: payload.targetAI,
        outputLanguage: payload.outputLanguage,
        userInput: payload.userInput,
      });
      return {
        ...pair,
        id: 'job-result-1',
        title: payload.userInput.slice(0, 30),
        createdAt: '۱۴۰۵/۰۷/۲۹',
        saved: false,
      };
    },
  });

  const observedStatuses: string[] = [];
  const enqueued = queue.enqueueJob({
    category: 'coding',
    mode: 'advanced',
    tier: 3,
    targetAI: 'claude',
    outputLanguage: 'English',
    userInput: 'Design a microservices event-driven architecture',
    customerId: 'usr-101',
  });

  assert.ok(enqueued.jobId.startsWith('job_'));
  assert.equal(enqueued.tier, 3);
  assert.equal(enqueued.routedModel, 'gpt-4o');

  await new Promise<void>((resolve) => {
    const unsub = queue.subscribe(enqueued.jobId, (job) => {
      observedStatuses.push(job.status);
      if (job.status === 'completed' || job.status === 'failed') {
        unsub();
        resolve();
      }
    });
  });

  const finalJob = queue.getJob(enqueued.jobId);
  assert.ok(finalJob);
  assert.equal(finalJob?.status, 'completed');
  assert.equal(finalJob?.progress, 100);
  assert.ok(finalJob?.result?.concisePrompt.includes('microservices'));
  assert.ok(observedStatuses.includes('completed'));

  const stats = queue.getStats();
  assert.equal(stats.completed, 1);
  assert.equal(stats.failed, 0);
});

test('Production Readiness: Strategic Pricing (145k, 380k, 890k Toman), 5 Destination Agents, Outgoing Jitter Rate Limiter, 1-Token Health Check, and Emoji-Free Dual-Tier Error Diagnostics', async () => {
  const db = createInitialSaasDatabase();
  const basicPkg = db.packages.find((p) => p.id === 'pkg-basic')!;
  const proPkg = db.packages.find((p) => p.id === 'pkg-pro')!;
  const enterprisePkg = db.packages.find((p) => p.id === 'pkg-enterprise')!;

  // 1. Verify Strategic Pricing Strategy
  assert.equal(basicPkg.priceToman, 145000);
  assert.equal(basicPkg.tokens, 50);
  assert.equal(basicPkg.durationDays, 30);

  assert.equal(proPkg.priceToman, 380000);
  assert.equal(proPkg.tokens, 200);
  assert.equal(proPkg.durationDays, 60);

  assert.equal(enterprisePkg.priceToman, 890000);
  assert.equal(enterprisePkg.tokens, 500);
  assert.equal(enterprisePkg.durationDays, 90);

  // 2. Verify 8 Distinct Destination Agents in TARGET_AI_OPTIONS & Dynamic Routing (no parenthetical merges)
  const { TARGET_AI_OPTIONS } = await import('../data/translations');
  const shortNames = TARGET_AI_OPTIONS.map((o) => o.shortName);
  assert.deepEqual(shortNames, [
    'ChatGPT',
    'Claude',
    'Claude Code',
    'Gemini',
    'DeepSeek',
    'Codex',
    'Grok',
    'AntiGravity',
  ]);
  // Ensure no option shortName contains parentheses
  for (const name of shortNames) {
    assert.equal(name.includes('(') || name.includes(')'), false);
  }

  const {
    resolveSmartTierModel,
    OutgoingProviderRateLimiter,
    pingExternalLlmWithOneToken,
    sanitizeNoEmojiText,
    getUserFacingErrorToastMessage,
    resolveAdminErrorDiagnostics,
  } = await import('../services/PromptGeneratorService');

  const claudeRoute = resolveSmartTierModel(1, 'claude');
  assert.equal(claudeRoute.destinationAgent, 'Claude');

  const claudeCodeRoute = resolveSmartTierModel(1, 'claude-code');
  assert.equal(claudeCodeRoute.destinationAgent, 'Claude Code');
  assert.ok(claudeCodeRoute.architectureDirective.includes('Claude Code'));

  const deepseekRoute = resolveSmartTierModel(1, 'deepseek');
  assert.equal(deepseekRoute.destinationAgent, 'DeepSeek');
  assert.equal(deepseekRoute.primaryModel, 'gemini-2.0-flash');

  const codexRoute = resolveSmartTierModel(2, 'codex');
  assert.equal(codexRoute.destinationAgent, 'Codex');

  const grokRoute = resolveSmartTierModel(3, 'grok');
  assert.equal(grokRoute.destinationAgent, 'Grok');

  const antiGravityRoute = resolveSmartTierModel(3, 'antigravity');
  assert.equal(antiGravityRoute.destinationAgent, 'AntiGravity');
  assert.ok(antiGravityRoute.architectureDirective.includes('AntiGravity'));

  // 3. Verify OutgoingProviderRateLimiter applies jitter spacing
  const outLimiter = new OutgoingProviderRateLimiter({
    minJitterMs: 15,
    maxJitterMs: 25,
  });
  const firstSlot = await outLimiter.acquireSlot();
  const secondSlot = await outLimiter.acquireSlot();
  assert.equal(firstSlot.delayedMs, 0);
  assert.ok(secondSlot.delayedMs >= 15);

  // 4. Verify 1-Token Health Check uses max_tokens: 1
  const originalFetch = globalThis.fetch;
  let capturedBody: Record<string, unknown> | null = null;
  try {
    globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
      if (init?.body) {
        capturedBody = JSON.parse(String(init.body));
      }
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: '1' } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const health = await pingExternalLlmWithOneToken({
      model: 'gemini-2.0-flash',
    });
    assert.equal(health.ok, true);
    assert.equal(health.tokensUsed, 1);
    assert.equal(capturedBody?.['max_tokens'], 1);
  } finally {
    globalThis.fetch = originalFetch;
  }

  // 5. Verify Strictly Emoji-Free Dual-Tier Error Messages & Diagnostics
  const userToastFa = getUserFacingErrorToastMessage('fa');
  assert.equal(
    userToastFa,
    'خطا در ارتباط با سرور. لطفا چند لحظه دیگر مجددا تلاش کنید.'
  );
  assert.equal(sanitizeNoEmojiText('⚠️ خطا در سرور ❌'), 'خطا در سرور');

  const diag429 = resolveAdminErrorDiagnostics(
    429,
    'https://api.gapgpt.app/v1/chat/completions',
    'Rate limit reached'
  );
  assert.equal(diag429.statusText, '429 Too Many Requests');
  assert.ok(diag429.resolutionStepsEn.includes('Check API Key balance'));

  const diagRedis = resolveAdminErrorDiagnostics(
    500,
    '/api/jobs/generate-prompt',
    'Redis connection failed ECONNREFUSED'
  );
  assert.equal(diagRedis.statusText, '500 Service Dependency Error');
  assert.ok(
    diagRedis.resolutionStepsEn.includes(
      'Redis connection failed, restart service'
    )
  );
});

test('resolveSinglePlatformAction strictly maps each of the 8 destinations 1-to-1 to its exact label and target domain', async () => {
  const { resolveSinglePlatformAction } = await import('./promptEngine');

  const chatgptAction = resolveSinglePlatformAction('chatgpt', 'Test prompt', 'fa');
  assert.equal(chatgptAction.label, 'باز کردن در ChatGPT');
  assert.equal(chatgptAction.domain, 'chat.openai.com');
  assert.ok(chatgptAction.href.startsWith('https://chat.openai.com/'));

  const claudeAction = resolveSinglePlatformAction('claude', 'Test prompt', 'fa');
  assert.equal(claudeAction.label, 'باز کردن در Claude');
  assert.equal(claudeAction.domain, 'claude.ai');
  assert.ok(claudeAction.href.startsWith('https://claude.ai/'));

  const claudeCodeAction = resolveSinglePlatformAction('claude-code', 'Test prompt', 'fa');
  assert.equal(claudeCodeAction.label, 'باز کردن در Claude Code');
  assert.equal(claudeCodeAction.domain, 'claude.ai');
  assert.ok(claudeCodeAction.href.startsWith('https://claude.ai/'));

  const geminiAction = resolveSinglePlatformAction('gemini', 'Test prompt', 'fa');
  assert.equal(geminiAction.label, 'باز کردن در Gemini');
  assert.equal(geminiAction.domain, 'gemini.google.com');
  assert.ok(geminiAction.href.startsWith('https://gemini.google.com/'));

  const deepseekAction = resolveSinglePlatformAction('deepseek', 'Test prompt', 'fa');
  assert.equal(deepseekAction.label, 'باز کردن در DeepSeek');
  assert.equal(deepseekAction.domain, 'chat.deepseek.com');
  assert.ok(deepseekAction.href.startsWith('https://chat.deepseek.com/'));

  const codexAction = resolveSinglePlatformAction('codex', 'Test prompt', 'fa');
  assert.equal(codexAction.label, 'باز کردن در Codex');
  assert.equal(codexAction.domain, 'chat.openai.com');
  assert.ok(codexAction.href.startsWith('https://chat.openai.com/'));

  const grokAction = resolveSinglePlatformAction('grok', 'Test prompt', 'fa');
  assert.equal(grokAction.label, 'باز کردن در Grok');
  assert.equal(grokAction.domain, 'x.com/i/grok');
  assert.ok(grokAction.href.startsWith('https://x.com/i/grok'));

  const antiGravityAction = resolveSinglePlatformAction('antigravity', 'Test prompt', 'fa');
  assert.equal(antiGravityAction.label, 'باز کردن در AntiGravity');
  assert.equal(antiGravityAction.domain, 'idx.google.com');
  assert.ok(antiGravityAction.href.startsWith('https://idx.google.com/'));
});

test('Production database has zero mock users/orders/tickets, provisions Google OAuth users cleanly, and enforces non-resettable 10-token guest quota & live Admin CRUD', async () => {
  const { createProductionSaasDatabase, provisionOrFetchGoogleUser } =
    await import('./saasStore');
  const { PersistentDatabaseService } = await import(
    '../services/DatabaseService'
  );

  // 1. Verify production database contains zero mock users ("سارا محمدی" is completely absent)
  const prodDb = createProductionSaasDatabase();
  assert.equal(prodDb.users.length, 0);
  assert.equal(prodDb.orders.length, 0);
  assert.equal(prodDb.tickets.length, 0);

  // 2. Verify Google OAuth provisioning creates a real user with 10 starter tokens & 7 days
  const googleRes1 = provisionOrFetchGoogleUser(prodDb, {
    uid: 'google-uid-999',
    email: 'real.developer@gmail.com',
    fullName: 'کیوان صادقی',
    photoUrl: 'https://lh3.googleusercontent.com/a/default-user',
  });
  assert.equal(googleRes1.success, true);
  assert.equal(googleRes1.isNewUser, true);
  assert.equal(googleRes1.user?.email, 'real.developer@gmail.com');
  assert.equal(googleRes1.user?.tokens, 10);
  assert.equal(googleRes1.user?.remainingDays, 7);
  assert.equal(googleRes1.user?.authProvider, 'google');
  assert.equal(googleRes1.updatedDb?.users.length, 1);

  // Re-authenticating the same Google user fetches existing account without duplicating
  const googleRes2 = provisionOrFetchGoogleUser(googleRes1.updatedDb!, {
    uid: 'google-uid-999',
    email: 'real.developer@gmail.com',
    fullName: 'کیوان صادقی',
  });
  assert.equal(googleRes2.success, true);
  assert.equal(googleRes2.isNewUser, false);
  assert.equal(googleRes2.updatedDb?.users.length, 1);

  // 3. Verify PersistentDatabaseService enforces 10-token lifetime guest quota across IP & Cookie
  const liveDb = new PersistentDatabaseService({ persistToDisk: false });
  const initialGuest = liveDb.getGuestQuota({
    ip: '203.0.113.45',
    cookieGuestId: 'guest-cookie-abc',
    headerGuestId: 'fp-111',
  });
  assert.equal(initialGuest.remainingTokens, 10);

  // Deduct 8 tokens (Advanced mode) = 8 tokens used, 2 remaining
  const deductAdv = liveDb.deductTokensForGeneration({
    userId: null,
    isAdmin: false,
    mode: 'advanced',
    ip: '203.0.113.45',
    cookieGuestId: 'guest-cookie-abc',
    headerGuestId: 'fp-111',
  });
  assert.equal(deductAdv.allowed, true);
  assert.equal(deductAdv.remainingTokens, 2);

  // Even if guest clears localStorage (new headerGuestId) and cookies (new cookieGuestId), IP match keeps balance at 2!
  const afterClearStorage = liveDb.getGuestQuota({
    ip: '203.0.113.45',
    cookieGuestId: 'brand-new-cookie',
    headerGuestId: 'brand-new-fp',
  });
  assert.equal(afterClearStorage.remainingTokens, 2);

  // Attempting Interactive mode (costs 3 tokens) when only 2 remain fails with GUEST_TOKENS_EXHAUSTED
  const exhaustedAttempt = liveDb.deductTokensForGeneration({
    userId: null,
    isAdmin: false,
    mode: 'interactive',
    ip: '203.0.113.45',
    cookieGuestId: 'brand-new-cookie',
    headerGuestId: 'brand-new-fp',
  });
  assert.equal(exhaustedAttempt.allowed, false);
  assert.equal(exhaustedAttempt.errorCode, 'GUEST_TOKENS_EXHAUSTED');

  // 4. Verify live Admin CRUD mutations (OAuth user, ticket creation/resolution, user token edit, article deletion)
  const oauthProvisioned = liveDb.loginOrProvisionGoogleUser({
    uid: 'g-live-1',
    email: 'nima.architect@gmail.com',
    fullName: 'نیما معمار',
  });
  assert.equal(oauthProvisioned.success, true);
  const createdUser = oauthProvisioned.user!;
  assert.equal(liveDb.getState().users.length, 1);

  // User creates a support ticket -> appears immediately in Admin metrics & state
  const ticketRes = liveDb.createSupportTicket({
    userId: createdUser.id,
    title: 'سوال درباره اتصال وب‌هوک',
    department: 'technical',
    priority: 'urgent',
    messageText: 'چگونه وب‌هوک اختصاصی تعریف کنم؟',
  });
  assert.equal(ticketRes.success, true);
  assert.equal(liveDb.getSystemMetrics().openTicketsCount, 1);

  // Admin resolves the ticket -> status updates to closed
  const replyRes = liveDb.replySupportTicket(ticketRes.ticket!.id, {
    senderRole: 'admin',
    senderName: 'امیر (مدیریت پلتفرم)',
    messageText: 'از بخش حساب‌های متصل اقدام کنید.',
    nextStatus: 'closed',
  });
  assert.equal(replyRes.success, true);
  assert.equal(liveDb.getSystemMetrics().openTicketsCount, 0);

  // Admin edits user tokens -> updates user balance in database
  liveDb.updateUserByAdmin(createdUser.id, {
    tokens: 250,
  });
  const updatedUserInDb = liveDb
    .getState()
    .users.find((u) => u.id === createdUser.id);
  assert.equal(updatedUserInDb?.tokens, 250);

  // Admin deletes a blog article -> article count decreases by 1
  const initialArticlesCount = liveDb.getState().articles.length;
  const firstArticleId = liveDb.getState().articles[0].id;
  liveDb.deleteArticle(firstArticleId);
  assert.equal(liveDb.getState().articles.length, initialArticlesCount - 1);
});

test('Strict Zod Validation (Phone 11 digits ^09\\d{9}$, National ID 10 digits ^\\d{10}$, Email, Password >= 8 chars) & Technical SEO Keywords', async () => {
  const {
    validateRegistrationPayload,
    validateSupportTicketPayload,
    PHONE_REGEX,
    NATIONAL_ID_REGEX,
  } = await import('./validationSchemas');
  const {
    resolveRouteSeoMetadata,
    PROMPTRON_CORE_SEO_KEYWORDS,
    PROMPTRON_LOGO_PATH,
  } = await import('../components/SeoHead');

  // 1. Phone & National ID Regex checks
  assert.equal(PHONE_REGEX.test('09123456789'), true);
  assert.equal(PHONE_REGEX.test('0912345678'), false); // 10 digits
  assert.equal(PHONE_REGEX.test('91234567890'), false); // doesn't start with 09
  assert.equal(NATIONAL_ID_REGEX.test('0012345678'), true);
  assert.equal(NATIONAL_ID_REGEX.test('12345'), false); // 5 digits
  assert.equal(NATIONAL_ID_REGEX.test('001234567A'), false); // non-numeric

  // 2. Registration Validation (valid vs invalid)
  const validReg = validateRegistrationPayload({
    fullName: 'امیرحسین مرادی',
    username: 'amir_architect',
    email: 'amir.architect@gmail.com',
    mobile: '09123456789',
    nationalId: '0012345678',
    password: 'password1234',
    confirmPassword: 'password1234',
  });
  assert.equal(validReg.success, true);

  const invalidShortPass = validateRegistrationPayload({
    fullName: 'امیرحسین مرادی',
    username: 'amir_architect',
    email: 'amir.architect@gmail.com',
    mobile: '09123456789',
    nationalId: '0012345678',
    password: 'short',
    confirmPassword: 'short',
  });
  assert.equal(invalidShortPass.success, false);
  assert.ok(invalidShortPass.fieldErrors?.password);

  const invalidNationalId = validateRegistrationPayload({
    fullName: 'امیرحسین مرادی',
    username: 'amir_architect',
    email: 'amir.architect@gmail.com',
    mobile: '09123456789',
    nationalId: '123',
    password: 'password1234',
    confirmPassword: 'password1234',
  });
  assert.equal(invalidNationalId.success, false);
  assert.ok(invalidNationalId.fieldErrors?.nationalId);

  // 3. Support Ticket Validation
  const validTicket = validateSupportTicketPayload({
    title: 'سوال درباره فعال‌سازی اشتراک',
    department: 'billing',
    priority: 'normal',
    mobile: '09123456789',
    nationalId: '0012345678',
    email: 'customer@gmail.com',
    messageText: 'سلام، فیش واریزی خود را ارسال کردم، لطفا بررسی بفرمایید.',
  });
  assert.equal(validTicket.success, true);

  const invalidTicketPhone = validateSupportTicketPayload({
    title: 'سوال درباره فعال‌سازی اشتراک',
    department: 'billing',
    priority: 'normal',
    mobile: '12345',
    nationalId: '999',
    email: 'not-an-email',
    messageText: 'تست',
  });
  assert.equal(invalidTicketPhone.success, false);
  assert.ok(invalidTicketPhone.fieldErrors?.mobile);
  assert.ok(invalidTicketPhone.fieldErrors?.nationalId);
  assert.ok(invalidTicketPhone.fieldErrors?.email);

  // 4. Technical SEO & Brand Logo verification
  assert.equal(PROMPTRON_LOGO_PATH, '/assets/aistudio/logo_6bea8b2b.jpg');
  for (const kw of [
    'promptron',
    'پرامت',
    'پرامت نویسی',
    'ساخت پرامت',
    'مهندسی پرامت',
    'هوش مصنوعی',
    'ایجنت',
    'ai',
  ]) {
    assert.ok(
      PROMPTRON_CORE_SEO_KEYWORDS.includes(kw),
      `Missing target keyword: ${kw}`
    );
  }

  const studioSeo = resolveRouteSeoMetadata({
    activeView: 'studio',
    uiLang: 'fa',
  });
  assert.ok(studioSeo.title.includes('Promptron'));
  assert.ok(studioSeo.keywords.includes('پرامت نویسی'));
  assert.ok(studioSeo.keywords.includes('ساخت پرامت'));
  assert.ok(studioSeo.keywords.includes('مهندسی پرامت'));
  assert.equal(studioSeo.canonicalUrl, 'https://promptron.ir/');
});

test('Zero-Data-Loss Deployment & Google OAuth Error Resilience: Safe Migrations, Persistent Volume Survival, Backup Recovery, and OAuth Popup/Redirect Guards', async () => {
  const fs = await import('fs');
  const os = await import('os');
  const path = await import('path');
  const {
    assertSafeDatabaseMigration,
    SAFE_PRODUCTION_MIGRATIONS,
    PersistentDatabaseService,
  } = await import('../services/DatabaseService');
  const {
    isUserCancelledAuthError,
    isUnauthorizedDomainAuthError,
    getFriendlyAuthMaintenanceToast,
    shouldFallbackToRedirect,
    isRestrictedInAppBrowser,
    extractFirebaseAuthError,
  } = await import('../lib/firebase');

  // 1. Verify all startup migrations are strictly non-destructive
  for (const m of SAFE_PRODUCTION_MIGRATIONS) {
    const check = assertSafeDatabaseMigration(m.sql, 'production');
    assert.equal(check.safe, true);
  }

  // Verify destructive commands throw in production
  assert.throws(() => {
    assertSafeDatabaseMigration('DROP TABLE users;', 'production');
  }, /Blocked destructive database operation/);

  assert.throws(() => {
    assertSafeDatabaseMigration('sequelize.sync({ force: true })', 'production');
  }, /Blocked destructive database operation/);

  assert.throws(() => {
    assertSafeDatabaseMigration('prisma db:push --force-reset', 'production');
  }, /Blocked destructive database operation/);

  // 2. Verify data persists across service restarts & recovers from .bak if primary is corrupted
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'promptron-db-test-'));
  try {
    const dbInstance1 = new PersistentDatabaseService({
      persistToDisk: true,
      dataDir: tempDir,
    });
    const provisioned = dbInstance1.loginOrProvisionGoogleUser({
      uid: 'prod-uid-777',
      email: 'persistent.user@gmail.com',
      fullName: 'کاربر ماندگار پروداکشن',
    });
    assert.equal(provisioned.success, true);
    dbInstance1.updateUserByAdmin(provisioned.user!.id, { tokens: 500 });

    // Simulate container rebuild / restart pointing to the same mounted volume directory
    const dbInstance2 = new PersistentDatabaseService({
      persistToDisk: true,
      dataDir: tempDir,
    });
    const reloadedUser = dbInstance2
      .getState()
      .users.find((u) => u.email === 'persistent.user@gmail.com');
    assert.ok(reloadedUser, 'User must survive restart without database wipe');
    assert.equal(reloadedUser?.tokens, 500);
    assert.ok(dbInstance2.getAppliedMigrations().length >= 2);

    // Simulate interrupted write corrupting primary file -> must recover from .bak automatically
    const primaryPath = path.join(tempDir, 'promptron-live-db.json');
    fs.writeFileSync(primaryPath, '{corrupted_json', 'utf-8');

    const dbInstance3 = new PersistentDatabaseService({
      persistToDisk: true,
      dataDir: tempDir,
    });
    const recoveredUser = dbInstance3
      .getState()
      .users.find((u) => u.email === 'persistent.user@gmail.com');
    assert.ok(recoveredUser, 'User must be recovered from atomic .bak snapshot');
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }

  // 3. Verify Google OAuth error classification, friendly unauthorized-domain toast, & redirect fallback rules
  assert.equal(isUserCancelledAuthError('auth/popup-closed-by-user'), true);
  assert.equal(isUserCancelledAuthError('auth/cancelled-popup-request'), true);
  assert.equal(isUserCancelledAuthError('auth/unauthorized-domain'), false);

  assert.equal(isUnauthorizedDomainAuthError('auth/unauthorized-domain'), true);
  assert.equal(isUnauthorizedDomainAuthError('auth/popup-blocked'), false);
  assert.equal(
    getFriendlyAuthMaintenanceToast('en'),
    'Login system is currently undergoing maintenance. Please try again in a few minutes.'
  );
  assert.ok(
    getFriendlyAuthMaintenanceToast('fa').includes('در حال بروزرسانی')
  );

  assert.equal(shouldFallbackToRedirect('auth/popup-blocked'), true);
  assert.equal(
    shouldFallbackToRedirect('auth/operation-not-supported-in-this-environment'),
    true
  );
  assert.equal(shouldFallbackToRedirect('auth/cross-origin-cookies'), true);
  assert.equal(shouldFallbackToRedirect('auth/popup-closed-by-user'), false);

  assert.equal(
    isRestrictedInAppBrowser(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Instagram 312.0'
    ),
    true
  );
  assert.equal(
    isRestrictedInAppBrowser(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/128.0.0.0 Safari/537.36'
    ),
    false
  );

  const extracted = extractFirebaseAuthError({
    code: 'auth/unauthorized-domain',
    message: 'This domain is not authorized',
  });
  assert.equal(extracted.code, 'auth/unauthorized-domain');
  assert.equal(extracted.message, 'This domain is not authorized');
});


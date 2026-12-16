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

test('getDefaultClarifyingQuestions acts as a Scope-Adaptive Domain-Expert Interviewer (2-4 focused vs 5-8 broad)', () => {
  const faFocused = getDefaultClarifyingQuestions(
    'excel',
    'fa',
    'مدل مالی سود و زیان فروشگاهی'
  );
  assert.ok(faFocused.length >= 2 && faFocused.length <= 4);
  assert.ok(faFocused[0].question.includes('مدل مالی سود و زیان فروشگاهی'));
  assert.ok(faFocused[0].options.length >= 3);

  const enFocused = getDefaultClarifyingQuestions(
    'coding',
    'en',
    'Distributed Redis rate limiter'
  );
  assert.ok(enFocused.length >= 2 && enFocused.length <= 4);
  assert.ok(enFocused[0].question.includes('Distributed Redis rate limiter'));

  const broadAudit = getDefaultClarifyingQuestions(
    'coding',
    'en',
    'Design an end-to-end multi-tenant SaaS billing architecture with GDPR compliance, automated retry webhooks, audit logs, security isolation, and edge-case failure recovery for fintech production',
    'EU Fintech Compliance'
  );
  assert.ok(broadAudit.length >= 5 && broadAudit.length <= 8);
  assert.ok(broadAudit.some((q) => q.question.includes('EU Fintech Compliance')));
  assert.ok(broadAudit.some((q) => Boolean(q.groupEn)));
});

test('buildPlatformLaunchUrl builds zero-leak launch links for ChatGPT, Claude, Gemini (clipboard-first), DeepSeek, and Grok', () => {
  const url = buildPlatformLaunchUrl('chatgpt', 'Hello World');
  assert.equal(url, 'https://chatgpt.com/?q=Hello%20World');
  assert.equal(
    buildPlatformLaunchUrl('claude', 'Hello World'),
    'https://claude.ai/new?q=Hello%20World'
  );
  // Gemini MUST use clipboard-first clean base URL (never broken ?q= query params)
  assert.equal(
    buildPlatformLaunchUrl('gemini', 'Hello World'),
    'https://gemini.google.com/app'
  );
  assert.equal(
    buildPlatformLaunchUrl('deepseek', 'Hello World'),
    'https://chat.deepseek.com/?q=Hello%20World'
  );
  assert.equal(
    buildPlatformLaunchUrl('grok', 'Hello World'),
    'https://grok.com/?q=Hello%20World'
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
  assert.ok(fastPayload.systemInstruction.toLowerCase().includes('no filler'));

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

test('Smart 3-Tier Model Routing maps Tier 1 -> gpt-4o-mini, Tier 2 -> claude-sonnet-4-6, Tier 3 -> claude-opus-4-7 with retry & timeout resilience', async () => {
  const {
    resolveSmartTierModel,
    getGapGptConfig,
    executeWithRetryAndTimeout,
  } = await import('../services/PromptGeneratorService');

  const fastRoute = resolveSmartTierModel('fast');
  assert.equal(fastRoute.primaryModel, 'gpt-4o-mini');
  assert.equal(fastRoute.backupModel, 'gpt-5-mini');

  const interactiveRoute = resolveSmartTierModel('interactive');
  assert.equal(interactiveRoute.primaryModel, 'claude-sonnet-4-6');
  assert.equal(interactiveRoute.backupModel, 'gpt-4o');

  const advancedRoute = resolveSmartTierModel('advanced');
  assert.equal(advancedRoute.primaryModel, 'claude-opus-4-7');
  assert.equal(advancedRoute.backupModel, 'gemini-2.5-pro');

  const gapCfg = getGapGptConfig();
  assert.equal(gapCfg.baseUrl, 'https://api.gapgpt.ir/v1');
  assert.equal(gapCfg.completionsUrl, 'https://api.gapgpt.ir/v1/chat/completions');
  // Explicit runtime key override is respected without hardcoding defaults
  const overriddenCfg = getGapGptConfig('sk-dummy-test-override-9999');
  assert.equal(overriddenCfg.apiKey, 'sk-dummy-test-override-9999');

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

  assert.ok(DEFAULT_BACKEND_TIMEOUT_MS >= 30000 && DEFAULT_BACKEND_TIMEOUT_MS <= 60000);

  // Numeric Tier routing: 1 -> gpt-4o-mini, 2 -> claude-sonnet-4-6, 3 -> claude-opus-4-7
  assert.equal(resolveSmartTierModel(1).primaryModel, 'gpt-4o-mini');
  assert.equal(resolveSmartTierModel(2).primaryModel, 'claude-sonnet-4-6');
  assert.equal(resolveSmartTierModel(3).primaryModel, 'claude-opus-4-7');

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
    endpoint: 'https://api.gapgpt.ir/v1/chat/completions',
    tier: 'Tier 3 (advanced)',
    routedModel: 'claude-opus-4-7',
    customerId: 'usr-101',
    statusCode: 503,
    errorMessage: 'GapGPT HTTP 503',
    retryAttempts: 2,
  });
  const logs = getBackendApiErrorLogs();
  assert.equal(logs.length, 1);
  assert.equal(logs[0].routedModel, 'claude-opus-4-7');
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
      model: 'claude-sonnet-4-6',
      systemInstruction: 'Output JSON only.',
      userPrompt: 'Build a SaaS architecture prompt',
      maxOutputTokens: 256,
      temperature: 0.2,
      timeoutMs: 2000,
      maxRetries: 2,
      customApiKey: 'sk-dummy-integration-test-0001',
      customerId: 'test-customer-integration',
      tierLabel: 'Tier 2 (claude-sonnet-4-6)',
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
  assert.equal(enqueued.routedModel, 'claude-opus-4-7');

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
  assert.equal(deepseekRoute.primaryModel, 'gpt-4o-mini');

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
      customApiKey: 'sk-dummy-health-check-0001',
      model: 'gpt-4o-mini',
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
    'https://api.gapgpt.ir/v1/chat/completions',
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
  assert.equal(chatgptAction.domain, 'chatgpt.com');
  assert.ok(chatgptAction.href.startsWith('https://chatgpt.com/'));

  const claudeAction = resolveSinglePlatformAction('claude', 'Test prompt', 'fa');
  assert.equal(claudeAction.label, 'باز کردن در Claude');
  assert.equal(claudeAction.domain, 'claude.ai/new');
  assert.ok(claudeAction.href.startsWith('https://claude.ai/new'));

  const claudeCodeAction = resolveSinglePlatformAction('claude-code', 'Test prompt', 'fa');
  assert.equal(claudeCodeAction.label, 'باز کردن در Claude Code');
  assert.equal(claudeCodeAction.domain, 'claude.ai/new');
  assert.ok(claudeCodeAction.href.startsWith('https://claude.ai/new'));

  const geminiAction = resolveSinglePlatformAction('gemini', 'Test prompt', 'fa');
  assert.equal(geminiAction.label, 'باز کردن در Gemini');
  assert.equal(geminiAction.domain, 'gemini.google.com/app');
  assert.equal(geminiAction.href, 'https://gemini.google.com/app');
  assert.equal(geminiAction.mode, 'clipboard-first');

  const deepseekAction = resolveSinglePlatformAction('deepseek', 'Test prompt', 'fa');
  assert.equal(deepseekAction.label, 'باز کردن در DeepSeek');
  assert.equal(deepseekAction.domain, 'chat.deepseek.com');
  assert.ok(deepseekAction.href.startsWith('https://chat.deepseek.com/'));

  const codexAction = resolveSinglePlatformAction('codex', 'Test prompt', 'fa');
  assert.equal(codexAction.label, 'باز کردن در Codex');
  assert.equal(codexAction.domain, 'chatgpt.com');
  assert.ok(codexAction.href.startsWith('https://chatgpt.com/'));

  const grokAction = resolveSinglePlatformAction('grok', 'Test prompt', 'fa');
  assert.equal(grokAction.label, 'باز کردن در Grok');
  assert.equal(grokAction.domain, 'grok.com');
  assert.ok(grokAction.href.startsWith('https://grok.com/'));

  const antiGravityAction = resolveSinglePlatformAction('antigravity', 'Test prompt', 'fa');
  assert.equal(antiGravityAction.label, 'باز کردن در AntiGravity');
  assert.equal(antiGravityAction.domain, 'idx.google.com');
  assert.equal(antiGravityAction.href, 'https://idx.google.com/');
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
  assert.equal(isUserCancelledAuthError('auth/cancelled-popup-request'), false);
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
  assert.equal(shouldFallbackToRedirect('auth/cancelled-popup-request'), true);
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

test('Admin Token Update (Direct & Delta) and Payment Receipt Order Approval atomically credit user tokens and return updated user object', async () => {
  const { PersistentDatabaseService } = await import(
    '../services/DatabaseService'
  );
  const {
    DIRECT_MASTER_PROMPT_ENGINEER_SYSTEM_PROMPT,
    INTERACTIVE_DOMAIN_EXPERT_INTERVIEWER_SYSTEM_PROMPT,
  } = await import('../services/PromptGeneratorService');

  const liveDb = new PersistentDatabaseService({ persistToDisk: false });

  // 1. Provision a customer account (starts with 10 tokens, 7 days)
  const provisioned = liveDb.loginOrProvisionGoogleUser({
    uid: 'token-test-uid-1',
    email: 'customer.tokens@gmail.com',
    fullName: 'کاربر تست شارژ توکن',
  });
  assert.equal(provisioned.success, true);
  const userId = provisioned.user!.id;
  assert.equal(provisioned.user?.tokens, 10);

  // 2. Admin manually updates user tokens via Edit User modal (direct total tokens)
  const directUpdate = liveDb.updateUserByAdmin(userId, {
    tokens: 160,
    remainingDays: 37,
  });
  assert.equal(directUpdate.success, true);
  assert.equal(directUpdate.user?.tokens, 160);
  assert.equal(directUpdate.user?.remainingDays, 37);

  // 3. Admin atomically increments tokens via tokenDelta (+40 tokens -> 200 tokens)
  const deltaUpdate = liveDb.updateUserByAdmin(userId, {
    tokenDelta: 40,
    daysDelta: 10,
  });
  assert.equal(deltaUpdate.success, true);
  assert.equal(deltaUpdate.user?.tokens, 200);
  assert.equal(deltaUpdate.user?.remainingDays, 47);

  // 4. Customer submits a Pro Package payment receipt (200 tokens, 60 days)
  const orderCreated = liveDb.createPaymentOrder({
    userId,
    packageId: 'pkg-pro',
    depositorName: 'کاربر تست شارژ توکن',
    cardLast4: '6789',
    trackingCode: '1122334455',
    paymentDateTime: '۱۴۰۵/۰۸/۰۱ - ۱۲:۳۰',
    receiptImageDataUrl:
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  });
  assert.equal(orderCreated.success, true);
  const orderId = orderCreated.order!.id;

  // Before approval, balance remains 200
  assert.equal(
    liveDb.getState().users.find((u) => u.id === userId)?.tokens,
    200
  );

  // 5. Admin approves the receipt -> atomically credits +200 tokens (200 -> 400) & +60 days (47 -> 107) and returns updated user
  const approvedRes = liveDb.approveOrder(orderId);
  assert.equal(approvedRes.success, true);
  assert.equal(approvedRes.order?.status, 'approved');
  assert.equal(approvedRes.user?.tokens, 400);
  assert.equal(approvedRes.user?.remainingDays, 107);

  // Calling approveOrder a second time is idempotent and does not double-credit
  const duplicateApprove = liveDb.approveOrder(orderId);
  assert.equal(duplicateApprove.success, true);
  assert.equal(duplicateApprove.alreadyApproved, true);
  assert.equal(duplicateApprove.user?.tokens, 400);

  // 6. Verify Master Prompt Engineer & Domain-Expert Interviewer system prompts and dynamic synthesis
  assert.ok(
    DIRECT_MASTER_PROMPT_ENGINEER_SYSTEM_PROMPT.includes(
      'Master Prompt Engineer'
    )
  );
  assert.ok(
    DIRECT_MASTER_PROMPT_ENGINEER_SYSTEM_PROMPT.includes('Role & Domain Persona')
  );
  assert.ok(
    INTERACTIVE_DOMAIN_EXPERT_INTERVIEWER_SYSTEM_PROMPT.includes(
      'Domain-Expert Interviewer'
    )
  );

  // Verify Persian input with English output preserves the user's exact request rather than using a static canned template
  const customSynthesis = buildCleanPromptPair({
    category: 'coding',
    mode: 'fast',
    targetAI: 'claude-code',
    outputLanguage: 'English',
    userInput: 'طراحی سیستم احراز هویت میکروسرویس با PostgreSQL و Redis',
  });
  assert.ok(
    customSynthesis.concisePrompt.includes(
      'طراحی سیستم احراز هویت میکروسرویس با PostgreSQL و Redis'
    )
  );
  assert.ok(
    customSynthesis.comprehensivePrompt.includes('Persona:')
  );
  assert.ok(
    customSynthesis.comprehensivePrompt.includes('Domain Context:')
  );
  assert.ok(
    customSynthesis.comprehensivePrompt.includes('Execution Framework:')
  );
  assert.ok(
    customSynthesis.comprehensivePrompt.includes('Constraints:')
  );
  assert.ok(
    customSynthesis.comprehensivePrompt.includes('Output Format:')
  );
  assert.equal(
    customSynthesis.concisePrompt.includes('Analyze, translate the core intent of'),
    false
  );
});

test('Phase 1: Google OAuth upsert preserves tokens/role/days while updating profile & lastLoginAt, plus bilingual Zod & i18n helpers', async () => {
  const { PersistentDatabaseService } = await import(
    '../services/DatabaseService.ts'
  );
  const { getLocalizedAuthErrorMessage } = await import('../lib/firebase.ts');
  const {
    getRegistrationSchema,
    getSupportTicketSchema,
  } = await import('./validationSchemas.ts');
  const { createTranslator } = await import('../data/translations.ts');

  const liveDb = new PersistentDatabaseService({ persistToDisk: false });

  // 1. First Google sign-in provisions new user with starter quota (10 tokens, 7 days) + avatar + lastLoginAt
  const firstSignIn = liveDb.loginOrProvisionGoogleUser({
    uid: 'google-uid-phase1',
    email: 'phase1.architect@gmail.com',
    displayName: 'Alex Mercer',
    photoURL: 'https://lh3.googleusercontent.com/a/initial-avatar',
  });
  assert.equal(firstSignIn.success, true);
  assert.equal(firstSignIn.isNewUser, true);
  assert.equal(firstSignIn.user?.tokens, 10);
  assert.equal(firstSignIn.user?.remainingDays, 7);
  assert.equal(firstSignIn.user?.fullName, 'Alex Mercer');
  assert.equal(
    firstSignIn.user?.photoUrl,
    'https://lh3.googleusercontent.com/a/initial-avatar'
  );
  assert.ok(firstSignIn.user?.lastLoginAt);

  // Admin upgrades user balance & days
  const upgraded = liveDb.updateUserByAdmin(firstSignIn.user!.id, {
    tokens: 350,
    remainingDays: 90,
  });
  assert.equal(upgraded.success, true);
  assert.equal(upgraded.user?.tokens, 350);

  // 2. Subsequent Google sign-in updates displayName, photoURL, lastLoginAt WITHOUT resetting tokens/role/days
  const secondSignIn = liveDb.loginOrProvisionGoogleUser({
    uid: 'google-uid-phase1',
    email: 'phase1.architect@gmail.com',
    displayName: 'Alex Mercer (Updated)',
    photoURL: 'https://lh3.googleusercontent.com/a/updated-avatar',
  });
  assert.equal(secondSignIn.success, true);
  assert.equal(secondSignIn.isNewUser, false);
  assert.equal(secondSignIn.user?.fullName, 'Alex Mercer (Updated)');
  assert.equal(
    secondSignIn.user?.photoUrl,
    'https://lh3.googleusercontent.com/a/updated-avatar'
  );
  assert.equal(secondSignIn.user?.tokens, 350);
  assert.equal(secondSignIn.user?.remainingDays, 90);
  assert.equal(secondSignIn.user?.role, 'customer');
  assert.ok(secondSignIn.user?.lastLoginAt);

  // 3. Localized Firebase error messages cover FA and EN cleanly
  const netErrEn = getLocalizedAuthErrorMessage(
    'auth/network-request-failed',
    'en'
  );
  assert.equal(netErrEn.isToast, false);
  assert.ok(netErrEn.message.includes('Network connection'));
  const closedErrFa = getLocalizedAuthErrorMessage(
    'auth/popup-closed-by-user',
    'fa'
  );
  assert.equal(closedErrFa.isToast, true);
  assert.ok(closedErrFa.message.includes('پنجره ورود گوگل'));

  // 4. Bilingual Zod schemas emit pure English errors when lang='en' and Persian when lang='fa'
  const badPayload = {
    fullName: 'A',
    username: 'x',
    email: 'invalid-email',
    mobile: '123',
    nationalId: '12',
    password: '123',
    confirmPassword: '456',
  };
  const enReg = getRegistrationSchema('en').safeParse(badPayload);
  assert.equal(enReg.success, false);
  if (!enReg.success) {
    for (const issue of enReg.error.issues) {
      assert.equal(
        /[\u0600-\u06FF]/.test(issue.message),
        false,
        `English Zod registration error leaked Persian: ${issue.message}`
      );
    }
  }
  const enTicket = getSupportTicketSchema('en').safeParse({
    title: 'x',
    department: 'billing',
    priority: 'normal',
    mobile: '123',
    nationalId: '12',
    email: 'bad',
    messageText: 'hi',
  });
  assert.equal(enTicket.success, false);
  if (!enTicket.success) {
    for (const issue of enTicket.error.issues) {
      assert.equal(
        /[\u0600-\u06FF]/.test(issue.message),
        false,
        `English Zod ticket error leaked Persian: ${issue.message}`
      );
    }
  }

  // 5. Shared i18n translator dictionary works for both FA and EN
  const tEn = createTranslator('en');
  const tFa = createTranslator('fa');
  assert.equal(tEn('theme.dark'), 'Dark Mode');
  assert.equal(tFa('theme.dark'), 'حالت شب');
  assert.equal(tEn('dashboard.stepLabel'), 'Step');
  assert.equal(tFa('dashboard.stepLabel'), 'گام');
});

test('Phase 2: Pure touch detection strictly activates on phones/tablets and excludes desktops & touchscreen laptops', async () => {
  const {
    isPureTouchDevice,
    prefersReducedMotion,
    subscribePureTouchDevice,
    TOUCH_COARSE_NO_HOVER_QUERY,
    ANY_FINE_POINTER_QUERY,
    REDUCED_MOTION_QUERY,
  } = await import('./touchDevice');

  // Case 1: Smartphone / Tablet (hover: none & pointer: coarse, NO fine pointer) -> TRUE
  const phoneMatchMedia = (q: string) => ({
    matches: q === TOUCH_COARSE_NO_HOVER_QUERY,
  });
  assert.equal(isPureTouchDevice(phoneMatchMedia), true);

  // Case 2: Touchscreen Laptop (coarse touch screen present, ALSO has fine trackpad/mouse -> any-pointer: fine = true) -> FALSE
  const touchscreenLaptopMatchMedia = (q: string) => ({
    matches: q === TOUCH_COARSE_NO_HOVER_QUERY || q === ANY_FINE_POINTER_QUERY,
  });
  assert.equal(isPureTouchDevice(touchscreenLaptopMatchMedia), false);

  // Case 3: Standard Desktop / Laptop with mouse/trackpad -> FALSE
  const desktopMatchMedia = (q: string) => ({
    matches: q === ANY_FINE_POINTER_QUERY,
  });
  assert.equal(isPureTouchDevice(desktopMatchMedia), false);

  // Case 4: Reduced-motion query detection
  assert.equal(
    prefersReducedMotion((q) => ({ matches: q === REDUCED_MOTION_QUERY })),
    true
  );
  assert.equal(
    prefersReducedMotion(() => ({ matches: false })),
    false
  );

  // Case 5: Dynamic subscription updates & clean unsubscription (e.g., attaching Bluetooth mouse to iPad)
  const listeners = new Map<string, Set<() => void>>();
  const stateMap = new Map<string, boolean>([
    [TOUCH_COARSE_NO_HOVER_QUERY, true],
    [ANY_FINE_POINTER_QUERY, false],
  ]);
  const dynamicMatchMedia = (q: string) => ({
    get matches() {
      return Boolean(stateMap.get(q));
    },
    addEventListener: (_type: 'change', fn: () => void) => {
      if (!listeners.has(q)) listeners.set(q, new Set());
      listeners.get(q)!.add(fn);
    },
    removeEventListener: (_type: 'change', fn: () => void) => {
      listeners.get(q)?.delete(fn);
    },
  });

  const observed: boolean[] = [];
  const unsubscribe = subscribePureTouchDevice(
    (val) => observed.push(val),
    dynamicMatchMedia
  );

  // Attach fine mouse -> should flip to false
  stateMap.set(ANY_FINE_POINTER_QUERY, true);
  listeners.get(ANY_FINE_POINTER_QUERY)?.forEach((fn) => fn());
  assert.deepEqual(observed, [false]);

  // Detach mouse -> should flip back to true
  stateMap.set(ANY_FINE_POINTER_QUERY, false);
  listeners.get(ANY_FINE_POINTER_QUERY)?.forEach((fn) => fn());
  assert.deepEqual(observed, [false, true]);

  // Unsubscribe cleanly removes all listeners
  unsubscribe();
  assert.equal(listeners.get(TOUCH_COARSE_NO_HOVER_QUERY)?.size ?? 0, 0);
  assert.equal(listeners.get(ANY_FINE_POINTER_QUERY)?.size ?? 0, 0);
});

test('Phase 2: Autonomous generative pixel field engine evolves organically without NaN or bounds violations across Light/Dark palettes', async () => {
  const {
    createPixelFieldState,
    stepPixelFieldState,
    computePixelFieldFrame,
    getPixelPalette,
    formatRgba,
    PIXEL_ENGINE_TARGET_FPS,
    PIXEL_ENGINE_MAX_ATTRACTORS,
    PIXEL_ENGINE_MAX_CLUSTERS,
  } = await import('./pixelFieldEngine');

  assert.equal(PIXEL_ENGINE_TARGET_FPS, 30);

  // Deterministic LCG PRNG for reproducible test
  let seed = 42;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const state = createPixelFieldState(8, 14, rng);
  assert.equal(state.attractors.length, PIXEL_ENGINE_MAX_ATTRACTORS);
  assert.equal(state.clusters.length, PIXEL_ENGINE_MAX_CLUSTERS);

  const initialPos = state.attractors.map((a) => [a.x, a.y]);

  // Simulate 180 frames (~6 seconds at 30fps)
  for (let i = 0; i < 180; i++) {
    stepPixelFieldState(state, 1 / 30, rng);
  }

  // Attractors must have moved smoothly within grid bounds
  let movedCount = 0;
  state.attractors.forEach((a, idx) => {
    assert.ok(Number.isFinite(a.x) && a.x >= 0 && a.x <= 8);
    assert.ok(Number.isFinite(a.y) && a.y >= 0 && a.y <= 14);
    if (Math.hypot(a.x - initialPos[idx][0], a.y - initialPos[idx][1]) > 0.1) {
      movedCount++;
    }
  });
  assert.ok(movedCount >= 2, 'Attractors should organically drift across the grid');

  // Frame computation yields valid in-bounds lit cells and constellation links
  const frame = computePixelFieldFrame(state);
  assert.ok(frame.cells.length > 0, 'Active frame should illuminate pixel cells');
  for (const cell of frame.cells) {
    assert.ok(cell.col >= 0 && cell.col < 8);
    assert.ok(cell.row >= 0 && cell.row < 14);
    assert.ok(cell.intensity > 0 && cell.intensity <= 1);
  }

  // Light and Dark palettes are distinct and format valid rgba strings
  const lightPalette = getPixelPalette(false);
  const darkPalette = getPixelPalette(true);
  assert.ok(lightPalette.length >= 4);
  assert.ok(darkPalette.length >= 4);
  assert.notDeepEqual(lightPalette[0].rgb, darkPalette[0].rgb);
  assert.equal(formatRgba(darkPalette[0].rgb, 0.25), 'rgba(59, 130, 246, 0.250)');
});

test('Phase 3: Zero-Leak Agent Launcher fixes Gemini (clipboard-first base URL), handles >1500 char fallback, blocks unsafe URL schemes, and enforces Zero-Referer synchronous anchor launch', async () => {
  const {
    AGENT_LAUNCH_REGISTRY,
    MAX_QUERY_PREFILL_LENGTH,
    resolveAgentLaunchPlan,
    sanitizeSafeExternalUrl,
    createZeroLeakAnchorElement,
    launchAgentSynchronously,
  } = await import('./agentLauncher');

  assert.equal(MAX_QUERY_PREFILL_LENGTH, 1500);

  // 1. Gemini MUST use clipboard-first clean base URL (never ?q=) and strict ban-risk tier
  const geminiCfg = AGENT_LAUNCH_REGISTRY.gemini;
  assert.equal(geminiCfg.baseUrl, 'https://gemini.google.com/app');
  assert.equal(geminiCfg.supportsQueryPrefill, false);
  assert.equal(geminiCfg.banRiskTier, 'strict');

  const geminiPlan = resolveAgentLaunchPlan('gemini', 'Design a React dashboard');
  assert.equal(geminiPlan.targetUrl, 'https://gemini.google.com/app');
  assert.equal(geminiPlan.mode, 'clipboard-first');
  assert.equal(geminiPlan.usedLongPromptFallback, false);
  assert.equal(geminiPlan.target, '_blank');
  assert.equal(geminiPlan.rel, 'noopener noreferrer');
  assert.equal(geminiPlan.referrerPolicy, 'no-referrer');
  assert.equal(geminiPlan.targetUrl.includes('?'), false);
  assert.equal(geminiPlan.targetUrl.includes('utm_'), false);

  // 2. Ban-risk tiers for all key providers
  assert.equal(AGENT_LAUNCH_REGISTRY.chatgpt.banRiskTier, 'strict');
  assert.equal(AGENT_LAUNCH_REGISTRY.claude.banRiskTier, 'strict');
  assert.equal(AGENT_LAUNCH_REGISTRY.grok.banRiskTier, 'strict');
  assert.equal(AGENT_LAUNCH_REGISTRY.deepseek.banRiskTier, 'moderate');
  assert.equal(AGENT_LAUNCH_REGISTRY.perplexity.banRiskTier, 'moderate');

  // 3. Long prompt (>1500 chars) switches query-prefill agents to clean base URL clipboard-first fallback
  const shortPrompt = 'Write a clean SQL query';
  const longPrompt = 'A'.repeat(1501);

  const chatgptShort = resolveAgentLaunchPlan('chatgpt', shortPrompt);
  assert.equal(chatgptShort.mode, 'query-prefill');
  assert.equal(chatgptShort.usedLongPromptFallback, false);
  assert.equal(
    chatgptShort.targetUrl,
    'https://chatgpt.com/?q=Write%20a%20clean%20SQL%20query'
  );

  const chatgptLong = resolveAgentLaunchPlan('chatgpt', longPrompt);
  assert.equal(chatgptLong.mode, 'clipboard-first');
  assert.equal(chatgptLong.usedLongPromptFallback, true);
  assert.equal(chatgptLong.targetUrl, 'https://chatgpt.com/');

  const grokLong = resolveAgentLaunchPlan('grok', longPrompt);
  assert.equal(grokLong.mode, 'clipboard-first');
  assert.equal(grokLong.usedLongPromptFallback, true);
  assert.equal(grokLong.targetUrl, 'https://grok.com/');

  const deepseekLong = resolveAgentLaunchPlan('deepseek', longPrompt);
  assert.equal(deepseekLong.mode, 'clipboard-first');
  assert.equal(deepseekLong.usedLongPromptFallback, true);
  assert.equal(deepseekLong.targetUrl, 'https://chat.deepseek.com/');

  // 4. Custom webhook URL sanitization blocks javascript:/data: schemes
  assert.equal(sanitizeSafeExternalUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeSafeExternalUrl('data:text/html,<script>1</script>'), null);
  assert.equal(
    sanitizeSafeExternalUrl('https://custom.ai/chat'),
    'https://custom.ai/chat'
  );
  const blockedCustom = resolveAgentLaunchPlan(
    'chatgpt',
    shortPrompt,
    'javascript:alert(1)'
  );
  assert.ok(blockedCustom.targetUrl.startsWith('https://chatgpt.com/'));

  // 5. Synchronous Zero-Referer synthetic <a> element attributes & immediate click + clipboard copy
  const events: string[] = [];
  let copiedValue = '';
  const createdAttrs: Record<string, string> = {};
  let clickedAnchorHref = '';
  let clickedAnchorTarget = '';
  let clickedAnchorRel = '';
  let clickedAnchorReferrerPolicy = '';
  let removedFromBody = false;

  const mockAnchor = {
    href: '',
    target: '',
    rel: '',
    referrerPolicy: '',
    style: {} as Record<string, string>,
    parentNode: null as unknown,
    setAttribute(k: string, v: string) {
      createdAttrs[k] = v;
    },
    click() {
      events.push('anchor.click');
      clickedAnchorHref = this.href;
      clickedAnchorTarget = this.target;
      clickedAnchorRel = this.rel;
      clickedAnchorReferrerPolicy = this.referrerPolicy;
    },
  };

  const mockBody = {
    appendChild(node: typeof mockAnchor) {
      events.push('body.appendChild');
      node.parentNode = mockBody;
      return node;
    },
    removeChild(node: typeof mockAnchor) {
      events.push('body.removeChild');
      node.parentNode = null;
      removedFromBody = true;
      return node;
    },
  };

  const mockDoc = {
    body: mockBody,
    createElement(tag: string) {
      if (tag === 'a') return mockAnchor;
      throw new Error(`Unexpected tag: ${tag}`);
    },
  } as unknown as Document;

  const mockNav = {
    clipboard: {
      writeText(text: string) {
        events.push('clipboard.writeText');
        copiedValue = text;
        return Promise.resolve();
      },
    },
  } as unknown as Pick<Navigator, 'clipboard'>;

  const standaloneAnchor = createZeroLeakAnchorElement(geminiPlan, mockDoc);
  assert.ok(standaloneAnchor);
  assert.equal(standaloneAnchor?.target, '_blank');
  assert.equal(standaloneAnchor?.rel, 'noopener noreferrer');
  assert.equal(standaloneAnchor?.referrerPolicy, 'no-referrer');
  assert.equal(createdAttrs['rel'], 'noopener noreferrer');
  assert.equal(createdAttrs['referrerpolicy'], 'no-referrer');

  const launchRes = launchAgentSynchronously('gemini', 'Test Gemini prompt', {
    doc: mockDoc,
    nav: mockNav,
  });

  // Verify completely synchronous execution sequence (no awaiting before click!)
  assert.deepEqual(events, [
    'clipboard.writeText',
    'body.appendChild',
    'anchor.click',
    'body.removeChild',
  ]);
  assert.equal(launchRes.clipboardTriggered, true);
  assert.equal(launchRes.navigationTriggered, true);
  assert.equal(copiedValue, 'Test Gemini prompt');
  assert.equal(clickedAnchorHref, 'https://gemini.google.com/app');
  assert.equal(clickedAnchorTarget, '_blank');
  assert.equal(clickedAnchorRel, 'noopener noreferrer');
  assert.equal(clickedAnchorReferrerPolicy, 'no-referrer');
  assert.equal(removedFromBody, true);
  assert.ok(launchRes.toastMessageEn.includes('Ctrl+V'));
  assert.ok(launchRes.toastMessageFa.includes('Ctrl+V'));
});

test('Phase 3: VPN Guard detects Cloudflare/proxy restricted regions, classifies 3 gate states, bounds fetch timeout, and isolates session bypass to sessionStorage', async () => {
  const {
    RESTRICTED_REGION_CODES,
    VPN_SHIELD_SESSION_BYPASS_KEY,
    detectRegionFromHeaders,
    classifyVpnGateState,
    fetchNetworkRegionStatus,
    isVpnShieldSessionBypassEnabled,
    setVpnShieldSessionBypass,
  } = await import('./vpnGuard');

  assert.deepEqual([...RESTRICTED_REGION_CODES], ['IR', 'CU', 'KP', 'SY']);

  // 1. Cloudflare header: restricted region (IR, CU, KP, SY)
  for (const code of ['IR', 'CU', 'KP', 'SY']) {
    const res = detectRegionFromHeaders({ 'cf-ipcountry': code.toLowerCase() });
    assert.equal(res.countryCode, code);
    assert.equal(res.isRestrictedRegion, true);
    assert.equal(res.detectionSource, 'cloudflare');
    assert.equal(classifyVpnGateState(res), 'restricted');
  }

  // 2. Cloudflare header: safe non-restricted region (DE, NL, US)
  const cfSafe = detectRegionFromHeaders({ 'CF-IPCountry': 'de' });
  assert.deepEqual(cfSafe, {
    countryCode: 'DE',
    isRestrictedRegion: false,
    detectionSource: 'cloudflare',
  });
  assert.equal(classifyVpnGateState(cfSafe), 'safe');

  // 3. Fallback proxy headers (x-vercel-ip-country & x-country-code)
  const vercelRestricted = detectRegionFromHeaders({
    'x-vercel-ip-country': 'IR',
  });
  assert.deepEqual(vercelRestricted, {
    countryCode: 'IR',
    isRestrictedRegion: true,
    detectionSource: 'header',
  });
  const genericSafe = detectRegionFromHeaders({ 'x-country-code': 'NL' });
  assert.deepEqual(genericSafe, {
    countryCode: 'NL',
    isRestrictedRegion: false,
    detectionSource: 'header',
  });
  assert.equal(classifyVpnGateState(genericSafe), 'safe');

  // 4. Absent headers & Cloudflare pseudo-codes (XX, T1) -> unknown / unverified
  const emptyHeaders = detectRegionFromHeaders({});
  assert.deepEqual(emptyHeaders, {
    countryCode: null,
    isRestrictedRegion: false,
    detectionSource: 'unknown',
  });
  assert.equal(classifyVpnGateState(emptyHeaders), 'unverified');

  assert.equal(detectRegionFromHeaders({ 'cf-ipcountry': 'XX' }).detectionSource, 'unknown');
  assert.equal(detectRegionFromHeaders({ 'cf-ipcountry': 'T1' }).detectionSource, 'unknown');
  assert.equal(
    detectRegionFromHeaders({ 'cf-ipcountry': 'INVALID-HEADER' }).detectionSource,
    'unknown'
  );

  // 5. Client fetch helper handles live response & graceful network failure without throwing
  const mockedOk = await fetchNetworkRegionStatus({
    fetchImpl: (async () =>
      new Response(
        JSON.stringify({
          countryCode: 'DE',
          isRestrictedRegion: false,
          detectionSource: 'cloudflare',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )) as typeof fetch,
  });
  assert.equal(mockedOk.countryCode, 'DE');
  assert.equal(mockedOk.isRestrictedRegion, false);
  assert.equal(mockedOk.detectionSource, 'cloudflare');

  const mockedFailure = await fetchNetworkRegionStatus({
    fetchImpl: (async () => {
      throw new Error('Network unreachable');
    }) as typeof fetch,
  });
  assert.deepEqual(mockedFailure, {
    countryCode: null,
    isRestrictedRegion: false,
    detectionSource: 'unknown',
  });

  // 6. Session bypass storage helper uses injected sessionStorage cleanly
  const backing = new Map<string, string>();
  const mockSessionStorage = {
    getItem: (k: string) => backing.get(k) ?? null,
    setItem: (k: string, v: string) => {
      backing.set(k, v);
    },
    removeItem: (k: string) => {
      backing.delete(k);
    },
  };
  assert.equal(isVpnShieldSessionBypassEnabled(mockSessionStorage), false);
  setVpnShieldSessionBypass(true, mockSessionStorage);
  assert.equal(backing.get(VPN_SHIELD_SESSION_BYPASS_KEY), '1');
  assert.equal(isVpnShieldSessionBypassEnabled(mockSessionStorage), true);
  setVpnShieldSessionBypass(false, mockSessionStorage);
  assert.equal(isVpnShieldSessionBypassEnabled(mockSessionStorage), false);
});

test('Phase 4: Zero hardcoded API keys, DB > Env > Default config precedence, SSRF guard, and reasoning-model temperature omission', async () => {
  const fs = await import('fs');
  const path = await import('path');
  const {
    DEFAULT_GAPGPT_BASE_URL,
    DEFAULT_TIER_MODELS,
    maskApiKey,
    redactSecretsFromText,
    isReasoningModel,
    validateGapGptBaseUrl,
    buildGapGptRequestBody,
    resolveEffectiveAiConfig,
    mapGapGptErrorToLocalizedMessage,
  } = await import('../services/aiProvider');

  // 1. Verify no hardcoded real sk- API key exists in server/service source files
  const rootDir = process.cwd();
  const keyLiteralRegex = /sk-[a-zA-Z0-9]{16,}/;
  for (const relFile of [
    'src/services/aiProvider.ts',
    'src/services/PromptGeneratorService.ts',
    'src/services/DatabaseService.ts',
    'server.ts',
    '.env.example',
  ]) {
    const content = fs.readFileSync(path.join(rootDir, relFile), 'utf8');
    assert.equal(
      keyLiteralRegex.test(content),
      false,
      `Found unexpected hardcoded sk- secret in ${relFile}`
    );
  }

  // 2. Verify masked key formatting & secret redaction
  assert.equal(maskApiKey('sk-abc123456789Pcqo'), 'sk-••••Pcqo');
  assert.equal(maskApiKey(''), null);
  assert.ok(
    redactSecretsFromText('Auth failed Bearer sk-secretToken99999999').includes('[REDACTED_KEY]')
  );

  // 3. Verify SSRF guard blocks private/metadata hosts and normalizes GapGPT URL
  assert.equal(validateGapGptBaseUrl('https://api.gapgpt.ir/v1/chat/completions').normalizedUrl, DEFAULT_GAPGPT_BASE_URL);
  assert.equal(validateGapGptBaseUrl('http://127.0.0.1:8080/v1').valid, false);
  assert.equal(validateGapGptBaseUrl('http://169.254.169.254/latest').valid, false);

  // 4. Verify precedence: DB > Env > Defaults
  const resolved = resolveEffectiveAiConfig({
    dbConfig: {
      baseUrl: 'https://api.gapgpt.ir/v1',
      apiKey: 'sk-db-dummy-key-1111',
      tier1Model: 'gpt-5-mini',
      tier2Model: '',
      tier3Model: 'o3',
    },
    env: {
      GAPGPT_BASE_URL: 'https://env.example.ir/v1',
      GAPGPT_API_KEY: 'sk-env-dummy-key-2222',
      GAPGPT_MODEL_TIER_1: 'gemini-2.5-flash',
      GAPGPT_MODEL_TIER_2: 'gpt-4o',
      GAPGPT_MODEL_TIER_3: 'gemini-2.5-pro',
    },
  });
  assert.equal(resolved.baseUrl, 'https://api.gapgpt.ir/v1');
  assert.equal(resolved.apiKey, 'sk-db-dummy-key-1111');
  assert.equal(resolved.apiKeyMasked, 'sk-••••1111');
  assert.equal(resolved.tierModels[1], 'gpt-5-mini'); // DB overrides Env
  assert.equal(resolved.tierModels[2], 'gpt-4o'); // Env overrides Default when DB blank
  assert.equal(resolved.tierModels[3], 'o3'); // DB overrides Env

  const defaultOnly = resolveEffectiveAiConfig({ dbConfig: {}, env: {} });
  assert.equal(defaultOnly.tierModels[1], DEFAULT_TIER_MODELS[1]);
  assert.equal(defaultOnly.tierModels[2], DEFAULT_TIER_MODELS[2]);
  assert.equal(defaultOnly.tierModels[3], DEFAULT_TIER_MODELS[3]);

  // 5. Verify reasoning models (o1/o3/o4) omit temperature while standard models keep it
  assert.equal(isReasoningModel('o3'), true);
  assert.equal(isReasoningModel('o4-mini'), true);
  assert.equal(isReasoningModel('claude-opus-4-7'), false);

  const o3Body = buildGapGptRequestBody({
    model: 'o3',
    messages: [{ role: 'user', content: 'Test' }],
    maxTokens: 1000,
    temperature: 0.4,
  });
  assert.equal('temperature' in o3Body, false);

  const claudeBody = buildGapGptRequestBody({
    model: 'claude-opus-4-7',
    messages: [{ role: 'user', content: 'Test' }],
    maxTokens: 1000,
    temperature: 0.4,
  });
  assert.equal(claudeBody.temperature, 0.4);

  // 6. Verify localized FA/EN GapGPT error mapping
  const err401 = mapGapGptErrorToLocalizedMessage(401, 'Invalid sk-1234567890abcdef');
  assert.ok(err401.messageEn.toLowerCase().includes('api key'));
  assert.ok(err401.messageFa.includes('کلید'));
  const err402 = mapGapGptErrorToLocalizedMessage(402, 'Insufficient balance');
  assert.ok(err402.messageEn.toLowerCase().includes('credit'));
});

test('Phase 4: DatabaseService persists server-only AI config without exposing plaintext apiKey in public state', async () => {
  const fs = await import('fs');
  const os = await import('os');
  const path = await import('path');
  const { PersistentDatabaseService } = await import('../services/DatabaseService');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'promptron-ai-cfg-'));
  try {
    const db1 = new PersistentDatabaseService({ persistToDisk: true, dataDir: tmpDir });
    const saved = db1.updateServerAiConfig({
      baseUrl: 'https://api.gapgpt.ir/v1',
      apiKey: 'sk-dummy-persisted-key-9876',
      tier1Model: 'gpt-5-mini',
      tier2Model: 'claude-sonnet-4-6',
      tier3Model: 'o3',
    });

    assert.equal(saved.success, true);
    assert.equal(saved.config?.hasApiKey, true);
    assert.equal(saved.config?.apiKeyMasked, 'sk-••••9876');
    assert.equal('apiKey' in (saved.config || {}), false);

    // Public state returned by /api/db/state must NEVER contain aiConfig or plaintext apiKey
    const serializedState = JSON.stringify(db1.getState());
    assert.equal(serializedState.includes('sk-dummy-persisted-key-9876'), false);
    assert.equal(serializedState.includes('aiConfig'), false);

    // Saving model changes with blank apiKey preserves existing stored key
    const updatedModelsOnly = db1.updateServerAiConfig({
      apiKey: '',
      tier3Model: 'claude-opus-4-7',
    });
    assert.equal(updatedModelsOnly.success, true);
    assert.equal(updatedModelsOnly.config?.hasApiKey, true);
    assert.equal(updatedModelsOnly.config?.apiKeyMasked, 'sk-••••9876');
    assert.equal(updatedModelsOnly.config?.tier3Model, 'claude-opus-4-7');

    // Restart from disk retains server AI config
    const db2 = new PersistentDatabaseService({ persistToDisk: true, dataDir: tmpDir });
    const reloaded = db2.getPublicSanitizedAiConfig();
    assert.equal(reloaded.hasApiKey, true);
    assert.equal(reloaded.apiKeyMasked, 'sk-••••9876');
    assert.equal(reloaded.tier1Model, 'gpt-5-mini');
    assert.equal(reloaded.tier3Model, 'claude-opus-4-7');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Phase 4: Dynamic Prompt Engine & Tier 3 Two-Stage Agentic Pipeline synthesize bespoke domain prompts without boilerplate wrappers', async () => {
  const { buildCleanPromptPair } = await import('./promptEngine');
  const { generateOptimizedPromptViaApi } = await import('../services/PromptGeneratorService');

  // 1. Verify customDomain flows cleanly into offline prompt synthesis without "Analyze, translate the core intent of" boilerplate
  const synthesized = buildCleanPromptPair({
    category: 'general',
    customDomain: 'Tax Law in Iran',
    mode: 'advanced',
    targetAI: 'claude',
    outputLanguage: 'English',
    userInput: 'Draft a VAT compliance audit checklist for SaaS companies',
  });
  assert.equal(synthesized.customDomain, 'Tax Law in Iran');
  assert.ok(synthesized.concisePrompt.includes('Tax Law in Iran'));
  assert.ok(synthesized.comprehensivePrompt.includes('Tax Law in Iran'));
  assert.equal(
    synthesized.concisePrompt.includes('Analyze, translate the core intent of'),
    false
  );

  // 2. Verify Tier 3 executes 2 sequential GapGPT calls (Stage A Diagnosis -> Stage B Master Prompt) with customDomain injected
  const originalFetch = globalThis.fetch;
  const capturedBodies: Array<Record<string, unknown>> = [];
  try {
    globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
      capturedBodies.push(body);
      if (capturedBodies.length === 1) {
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content:
                    '1) Domain Rubric: Iran Value Added Tax Act compliance\n2) Failure Modes: Missing invoice serialization\n3) Evaluation Metrics: 100% clause traceability',
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  concisePrompt:
                    'You are a Senior Iranian Tax Law Auditor. Produce a concise VAT audit checklist.',
                  comprehensivePrompt:
                    '## Domain Specialist Architecture\nYou are a Principal Iranian Tax Law & SaaS Compliance Counsel...\n## Execution Framework\nVerify e-invoice compliance step-by-step.',
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const result = await generateOptimizedPromptViaApi(null, {
      category: 'general',
      customDomain: 'Tax Law in Iran',
      mode: 'advanced',
      tier: 3,
      targetAI: 'claude',
      outputLanguage: 'English',
      userInput: 'Create a VAT audit workflow for B2B software firms',
      customApiKey: 'sk-dummy-tier3-pipeline-0001',
      customerId: 'tier3-test-user',
    });

    assert.equal(capturedBodies.length, 2);
    assert.equal(capturedBodies[0].model, 'claude-opus-4-7');
    assert.equal(capturedBodies[1].model, 'claude-opus-4-7');
    assert.equal(result.pipelineStages, 2);
    assert.equal(result.routedModel, 'claude-opus-4-7');
    assert.ok(result.concisePrompt.includes('Tax Law Auditor'));
    assert.ok(result.comprehensivePrompt.includes('Execution Framework'));
    assert.ok(
      JSON.stringify(capturedBodies[0]).includes('Tax Law in Iran') &&
        JSON.stringify(capturedBodies[1]).includes('Tax Law in Iran')
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Phase 5: Scope-Adaptive Interviewing scales question depth from focused (2-4) to broad (5-8+) with domain grouping', async () => {
  const { assessRequestScope, getDefaultClarifyingQuestions } = await import(
    './promptEngine'
  );
  const { generateClarifyingInterviewViaService } = await import(
    '../services/PromptGeneratorService'
  );

  const focusedScope = assessRequestScope(
    'Write a clean regex for Iranian mobile numbers',
    '',
    'coding',
    false
  );
  assert.equal(focusedScope.complexity, 'focused');
  assert.equal(focusedScope.minQuestions, 2);
  assert.ok(focusedScope.recommendedQuestions <= 4);

  const broadScope = assessRequestScope(
    'Design a multi-region microservices architecture and CI/CD compliance roadmap with high availability, disaster recovery, database sharding, and security audit controls for a banking platform',
    'Banking Core Security',
    'coding',
    true
  );
  assert.equal(broadScope.complexity, 'broad');
  assert.ok(broadScope.minQuestions >= 5);
  assert.ok(broadScope.recommendedQuestions >= 6);

  const broadQs = getDefaultClarifyingQuestions(
    'coding',
    'en',
    'Design a multi-region microservices architecture and CI/CD compliance roadmap with high availability, disaster recovery, database sharding, and security audit controls for a banking platform',
    'Banking Core Security',
    { hasThreadHistory: true }
  );
  assert.ok(broadQs.length >= 6 && broadQs.length <= 8);
  assert.ok(broadQs.every((q) => Boolean(q.groupEn && q.groupFa)));

  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  questions: [
                    {
                      id: 'q1',
                      groupEn: 'Architecture & Scale',
                      groupFa: 'معماری و مقیاس',
                      question: 'What peak RPS and SLA uptime target must the banking core guarantee?',
                      options: ['10k RPS / 99.99%', '100k RPS / 99.999%', 'Batch only'],
                    },
                    {
                      id: 'q2',
                      groupEn: 'Architecture & Scale',
                      groupFa: 'معماری و مقیاس',
                      question: 'Which consistency model is required across regions?',
                      options: ['Strong Raft/Consensus', 'Bounded staleness', 'Saga eventual'],
                    },
                    {
                      id: 'q3',
                      groupEn: 'Security & Audit',
                      groupFa: 'امنیت و ممیزی',
                      question: 'Which compliance standard governs transaction ledgers?',
                      options: ['PCI-DSS + ISO 27001', 'Central Bank CBI', 'SOC2 Type II'],
                    },
                    {
                      id: 'q4',
                      groupEn: 'Security & Audit',
                      groupFa: 'امنیت و ممیزی',
                      question: 'How should secrets and mTLS certificates rotate?',
                      options: ['Automated Vault CSI', 'Cloud KMS', 'Manual annual'],
                    },
                    {
                      id: 'q5',
                      groupEn: 'Failure Recovery',
                      groupFa: 'بازیابی خطا',
                      question: 'What RPO and RTO thresholds apply to regional failover?',
                      options: ['RPO 0 / RTO < 60s', 'RPO < 5m / RTO < 15m', 'Best effort'],
                    },
                    {
                      id: 'q6',
                      groupEn: 'Deliverable Format',
                      groupFa: 'ساختار خروجی',
                      question: 'What deliverables should the prompt demand?',
                      options: ['RFC + Terraform + Runbook', 'C4 Diagrams + Checklist', 'Code skeleton'],
                    },
                  ],
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )) as typeof fetch;

    const interview = await generateClarifyingInterviewViaService(null, {
      category: 'coding',
      userInput:
        'Design a multi-region microservices architecture and CI/CD compliance roadmap with high availability, disaster recovery, database sharding, and security audit controls for a banking platform',
      customDomain: 'Banking Core Security',
      uiLang: 'en',
      customApiKey: 'sk-dummy-interview-1111',
      customerId: 'phase5-test-user',
    });

    assert.equal(interview.scope.complexity, 'broad');
    assert.equal(interview.questions.length, 6);
    assert.equal(interview.questions[2].groupEn, 'Security & Audit');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Phase 5: Stateful Prompt Chaining propagates previousPrompt, previousOutput, refinementNotes, and persists threadsByUser', async () => {
  const fs = await import('fs');
  const os = await import('os');
  const path = await import('path');
  const {
    buildInteractiveConcatenatedContext,
    buildCleanPromptPair,
  } = await import('./promptEngine');
  const {
    buildCompressedGenerationPayload,
    generateOptimizedPromptViaApi,
  } = await import('../services/PromptGeneratorService');
  const { PersistentDatabaseService } = await import('../services/DatabaseService');

  const concat = buildInteractiveConcatenatedContext({
    userInput: 'Tighten error handling and remove vague prose',
    customDomain: 'Node.js Payments',
    previousPrompt: 'Write a Stripe webhook handler in TypeScript.',
    previousOutput: 'app.post("/webhook", (req, res) => { res.sendStatus(200); });',
    refinementNotes: 'Signature verification and idempotency key deduplication were missing.',
    nextObjective: 'Enforce raw-body signature verification and idempotent Redis lock',
  });
  assert.ok(concat.concatenatedString.includes('Previous Prompt:'));
  assert.ok(concat.concatenatedString.includes('Previous AI Output:'));
  assert.ok(concat.concatenatedString.includes('Refinement Notes:'));

  const payload = buildCompressedGenerationPayload({
    category: 'coding',
    mode: 'interactive',
    targetAI: 'claude-code',
    outputLanguage: 'English',
    userInput: 'Enforce raw-body signature verification and idempotent Redis lock',
    previousPrompt: 'Write a Stripe webhook handler in TypeScript.',
    previousOutput: 'app.post("/webhook", (req, res) => { res.sendStatus(200); });',
    refinementNotes: 'Missing stripe-signature verification and idempotency lock.',
    threadHistory: [
      {
        id: 'step-1',
        stepNumber: 1,
        title: 'Initial Webhook Handler',
        userInput: 'Write a Stripe webhook handler',
        concisePrompt: 'Draft a Stripe webhook endpoint.',
        previousOutput: 'app.post("/webhook", ...)',
      },
    ],
  });
  assert.ok(payload.userPrompt.includes('CHAIN_MEMORY:'));
  assert.ok(payload.userPrompt.includes('PREV_OUTPUT='));
  assert.ok(payload.userPrompt.includes('REFINEMENT_NOTES='));

  const offlineChain = buildCleanPromptPair({
    category: 'coding',
    mode: 'fast',
    targetAI: 'claude-code',
    outputLanguage: 'English',
    userInput: 'Enforce raw-body signature verification',
    previousPrompt: 'Write a Stripe webhook handler in TypeScript.',
    previousOutput: 'app.post("/webhook", (req, res) => { res.sendStatus(200); });',
    refinementNotes: 'Missing stripe-signature check.',
    projectId: 'proj-stripe-1',
    projectTitle: 'Stripe Reliability',
    stepNumber: 2,
  });
  assert.ok(offlineChain.comprehensivePrompt.includes('Observed AI Output'));
  assert.ok(offlineChain.comprehensivePrompt.includes('Missing stripe-signature check.'));
  assert.ok(Array.isArray(offlineChain.suggestedFollowUps) && offlineChain.suggestedFollowUps.length >= 3);

  // Verify Tier 3 Stage A & B receive chain memory
  const originalFetch = globalThis.fetch;
  const captured: string[] = [];
  try {
    globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
      captured.push(String(init?.body || ''));
      if (captured.length === 1) {
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: 'Diagnosis: prior output skipped HMAC check.' } }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  concisePrompt: 'Refactor the webhook handler to verify Stripe HMAC signatures on raw buffers.',
                  comprehensivePrompt: '## Chain Memory Upgrade\nFix the observed missing HMAC check with Redis idempotency.',
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const tier3Res = await generateOptimizedPromptViaApi(null, {
      category: 'coding',
      mode: 'advanced',
      tier: 3,
      targetAI: 'claude-code',
      outputLanguage: 'English',
      userInput: 'Fix webhook security',
      previousPrompt: 'Write a Stripe webhook handler.',
      previousOutput: 'app.post("/webhook", (req, res) => { res.sendStatus(200); });',
      refinementNotes: 'Add HMAC verification and Redis idempotency.',
      customApiKey: 'sk-dummy-chain-tier3-0001',
      customerId: 'phase5-chain-user',
    });

    assert.equal(captured.length, 2);
    assert.ok(captured[0].includes('Observed Prior AI Output'));
    assert.ok(captured[1].includes('CHAIN_MEMORY:'));
    assert.ok(tier3Res.concisePrompt.includes('HMAC'));
  } finally {
    globalThis.fetch = originalFetch;
  }

  // Verify threadsByUser persistence across restarts
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'promptron-threads-'));
  try {
    const db1 = new PersistentDatabaseService({ persistToDisk: true, dataDir: tmpDir });
    db1.saveGeneratedPromptForUser('usr-phase5', {
      ...offlineChain,
      id: 'prompt-chain-step-2',
      createdAt: '2026-12-03',
      title: 'Step 2 Security Hardening',
    });
    const db2 = new PersistentDatabaseService({ persistToDisk: true, dataDir: tmpDir });
    const savedThreads = db2.getState().threadsByUser?.['usr-phase5'] || [];
    assert.equal(savedThreads.length, 1);
    assert.equal(savedThreads[0].id, 'proj-stripe-1');
    assert.equal(savedThreads[0].steps[0].refinementNotes, 'Missing stripe-signature check.');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Phase 5: AI Studio Smart Starter & Follow-Up Suggestion Chips adapt to customDomain, previousOutput, and FA/EN UI', async () => {
  const {
    buildContextAwareStarterSuggestions,
    buildFollowUpPromptSuggestions,
  } = await import('./promptEngine');
  const { generateSmartSuggestionsViaService } = await import(
    '../services/PromptGeneratorService'
  );

  const starterFa = buildContextAwareStarterSuggestions({
    category: 'coding',
    customDomain: 'معماری میکروسرویس بانکی',
    uiLang: 'fa',
  });
  assert.ok(starterFa.length >= 3);
  assert.ok(starterFa.every((s) => s.promptTextFa.includes('معماری میکروسرویس بانکی')));

  const followUpWithOutputEn = buildFollowUpPromptSuggestions({
    category: 'excel',
    customDomain: 'SaaS Unit Economics',
    userInput: 'Build cohort retention model',
    concisePrompt: 'Create a 12-month SaaS cohort sheet.',
    previousOutput: 'Month 1: 100%, Month 2: 85%',
    targetAI: 'chatgpt',
    uiLang: 'en',
  });
  assert.ok(followUpWithOutputEn.length >= 3);
  assert.ok(
    followUpWithOutputEn.some(
      (s) =>
        s.labelEn.toLowerCase().includes('critique') ||
        s.promptTextEn.toLowerCase().includes('output')
    )
  );

  const deterministicFallback = await generateSmartSuggestionsViaService(null, {
    mode: 'followup',
    category: 'coding',
    customDomain: 'Rust Async Runtime',
    userInput: 'Build actor supervisor',
    concisePrompt: 'Design a Tokio actor supervisor with bounded channels.',
    targetAI: 'claude',
    uiLang: 'en',
  });
  assert.ok(deterministicFallback.suggestions.length >= 3);
  assert.equal(deterministicFallback.source, 'deterministic');
});

test('Phase 9: Auto-migrates legacy api.gapgpt.app URLs to https://api.gapgpt.ir/v1 across validation, env, and DatabaseService load/save', async () => {
  const fs = await import('fs');
  const os = await import('os');
  const path = await import('path');
  const {
    DEFAULT_GAPGPT_BASE_URL,
    validateGapGptBaseUrl,
    normalizeGapGptBaseUrl,
    resolveEffectiveAiConfig,
  } = await import('../services/aiProvider');
  const { PersistentDatabaseService } = await import('../services/DatabaseService');

  // 1. Direct URL validation & normalization auto-migrates any api.gapgpt.app URL
  const legacyV1 = validateGapGptBaseUrl('https://api.gapgpt.app/v1');
  assert.equal(legacyV1.valid, true);
  assert.equal(legacyV1.normalizedUrl, DEFAULT_GAPGPT_BASE_URL);
  assert.equal(legacyV1.migratedFromLegacy, true);

  assert.equal(
    normalizeGapGptBaseUrl('https://api.gapgpt.app/v1/chat/completions'),
    'https://api.gapgpt.ir/v1'
  );
  assert.equal(
    normalizeGapGptBaseUrl('https://gapgpt.app'),
    'https://api.gapgpt.ir/v1'
  );

  // Preserves valid custom OpenAI-compatible external URLs while keeping SSRF guard active
  assert.equal(
    normalizeGapGptBaseUrl('https://custom-gateway.example.com/v1/'),
    'https://custom-gateway.example.com/v1'
  );
  assert.equal(validateGapGptBaseUrl('http://127.0.0.1:11434/v1').valid, false);

  // 2. Environment variable & DB config resolution auto-migrate legacy .app
  const resolvedFromLegacyEnv = resolveEffectiveAiConfig({
    dbConfig: {},
    env: { GAPGPT_BASE_URL: 'https://api.gapgpt.app/v1' },
  });
  assert.equal(resolvedFromLegacyEnv.baseUrl, 'https://api.gapgpt.ir/v1');
  assert.equal(
    resolvedFromLegacyEnv.completionsUrl,
    'https://api.gapgpt.ir/v1/chat/completions'
  );

  // 3. DatabaseService load/migration & save normalize legacy .app to .ir
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'promptron-phase9-'));
  try {
    const db1 = new PersistentDatabaseService({ persistToDisk: true, dataDir: tmpDir });
    const saveLegacy = db1.updateServerAiConfig({
      baseUrl: 'https://api.gapgpt.app/v1',
      apiKey: 'sk-dummy-phase9-key-1234',
    });
    assert.equal(saveLegacy.success, true);
    assert.equal(saveLegacy.config?.baseUrl, 'https://api.gapgpt.ir/v1');

    // Simulate legacy JSON file on disk containing https://api.gapgpt.app/v1
    const dbFilePath = path.join(tmpDir, 'promptron-live-db.json');
    const rawJson = JSON.parse(fs.readFileSync(dbFilePath, 'utf-8'));
    rawJson.aiConfig.baseUrl = 'https://api.gapgpt.app/v1';
    fs.writeFileSync(dbFilePath, JSON.stringify(rawJson, null, 2), 'utf-8');

    const dbReloaded = new PersistentDatabaseService({
      persistToDisk: true,
      dataDir: tmpDir,
    });
    assert.equal(
      dbReloaded.getPublicSanitizedAiConfig().baseUrl,
      'https://api.gapgpt.ir/v1'
    );
    assert.equal(
      dbReloaded.getStoredAiConfig()?.baseUrl,
      'https://api.gapgpt.ir/v1'
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Phase 9: Transparent per-tier (mode: single) and concurrent all-3-tiers (mode: all) GapGPT connection testing with max_completion_tokens fallback', async () => {
  const {
    resolveEffectiveAiConfig,
    testGapGptTierModels,
  } = await import('../services/aiProvider');

  const config = resolveEffectiveAiConfig({
    dbConfig: {
      baseUrl: 'https://api.gapgpt.app/v1', // verifies auto-migration inside test helper too
      apiKey: 'sk-dummy-phase9-tester-9999',
      tier1Model: 'gpt-4o-mini',
      tier2Model: 'claude-sonnet-4-6',
      tier3Model: 'o3',
    },
  });

  // 1. Single-tier test (Tier 3 reasoning model with max_completion_tokens retry)
  const singleCalls: Array<Record<string, unknown>> = [];
  const singleMockFetch = (async (_url: unknown, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
    singleCalls.push(body);
    if (singleCalls.length === 1 && 'max_tokens' in body) {
      return new Response(
        JSON.stringify({
          error: {
            message: "Unsupported parameter: 'max_tokens'. Use 'max_completion_tokens' instead.",
          },
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(
      JSON.stringify({
        model: body.model,
        choices: [{ message: { content: 'OK' } }],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  const singleRes = await testGapGptTierModels(config, {
    mode: 'single',
    tier: 3,
    model: 'o3',
    fetchImpl: singleMockFetch,
  });

  assert.equal(singleRes.mode, 'single');
  assert.equal(singleRes.success, true);
  assert.equal(singleRes.baseUrl, 'https://api.gapgpt.ir/v1');
  assert.equal(singleRes.results.length, 1);
  assert.equal(singleRes.results[0].tier, 3);
  assert.equal(singleRes.results[0].model, 'o3');
  assert.equal(singleRes.results[0].ok, true);
  assert.equal(singleRes.results[0].status, 200);
  assert.equal(singleCalls.length, 2);
  assert.equal('temperature' in singleCalls[0], false);
  assert.equal(singleCalls[1].max_completion_tokens, 16);

  // 2. Concurrent all-3-tiers test with partial failure (2 pass, 1 invalid model 404)
  const allMockFetch = (async (_url: unknown, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
    if (body.model === 'invalid-model-xyz') {
      return new Response(
        JSON.stringify({ error: { message: 'The model invalid-model-xyz does not exist' } }),
        { status: 404, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(
      JSON.stringify({
        model: body.model,
        choices: [{ message: { content: 'OK' } }],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  const partialAllRes = await testGapGptTierModels(config, {
    mode: 'all',
    models: {
      tier1: 'gpt-4o-mini',
      tier2: 'invalid-model-xyz',
      tier3: 'claude-opus-4-7',
    },
    fetchImpl: allMockFetch,
  });

  assert.equal(partialAllRes.mode, 'all');
  assert.equal(partialAllRes.success, false);
  assert.equal(partialAllRes.partialSuccess, true);
  assert.equal(partialAllRes.results.length, 3);
  assert.equal(partialAllRes.results[0].ok, true);
  assert.equal(partialAllRes.results[0].model, 'gpt-4o-mini');
  assert.equal(partialAllRes.results[1].ok, false);
  assert.equal(partialAllRes.results[1].status, 404);
  assert.ok(partialAllRes.results[1].errorEn?.toLowerCase().includes('model'));
  assert.equal(partialAllRes.results[2].ok, true);
  assert.equal(partialAllRes.results[2].model, 'claude-opus-4-7');
  assert.ok(partialAllRes.messageEn.includes('2/3 passed'));
  assert.ok(partialAllRes.messageFa.includes('۲ از ۳') || partialAllRes.messageFa.includes('2 از 3'));
});

test('ParsPack S2I Deployment: resolvePersistentDataDir follows strict priority (PROMPTRON_DATA_DIR > DATA_DIR > writable /app/data > ./.data)', async () => {
  const fs = await import('fs');
  const os = await import('os');
  const path = await import('path');
  const { resolvePersistentDataDir, isDirectoryWritable } = await import(
    '../services/DatabaseService'
  );

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'promptron-pvc-test-'));
  const fakePvc = path.join(tmpRoot, 'app-data-pvc');
  fs.mkdirSync(fakePvc, { recursive: true });

  try {
    // 1. PROMPTRON_DATA_DIR overrides DATA_DIR and writable PVC
    assert.equal(
      resolvePersistentDataDir({
        env: { PROMPTRON_DATA_DIR: '/custom/promptron-dir', DATA_DIR: '/custom/data-dir' },
        pvcDir: fakePvc,
        cwd: tmpRoot,
      }),
      path.resolve('/custom/promptron-dir')
    );

    // 2. DATA_DIR overrides writable PVC when PROMPTRON_DATA_DIR is absent
    assert.equal(
      resolvePersistentDataDir({
        env: { DATA_DIR: '/custom/data-dir' },
        pvcDir: fakePvc,
        cwd: tmpRoot,
      }),
      path.resolve('/custom/data-dir')
    );

    // 3. Auto-detects writable /app/data PVC when env vars are unset
    assert.equal(isDirectoryWritable(fakePvc), true);
    assert.equal(
      resolvePersistentDataDir({
        env: {},
        pvcDir: fakePvc,
        cwd: tmpRoot,
      }),
      path.resolve(fakePvc)
    );

    // 4. Falls back to path.join(cwd, '.data') when PVC does not exist or is not writable
    const missingPvc = path.join(tmpRoot, 'nonexistent-pvc');
    assert.equal(isDirectoryWritable(missingPvc), false);
    assert.equal(
      resolvePersistentDataDir({
        env: {},
        pvcDir: missingPvc,
        cwd: tmpRoot,
      }),
      path.join(tmpRoot, '.data')
    );
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('Free-tier 24h token replenishment: enforces cap=10, no daily stacking, anchor preservation, and zero free refills for paid users', async () => {
  const fs = await import('fs');
  const os = await import('os');
  const path = await import('path');
  const { PersistentDatabaseService } = await import(
    '../services/DatabaseService.ts'
  );
  const {
    FREE_TIER_TOKEN_CAP,
    FREE_TIER_REFILL_WINDOW_MS,
    formatFreeRefillCountdown,
  } = await import('./saasStore.ts');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'promptron-refill-test-'));
  const validReceipt =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

  try {
    const db = new PersistentDatabaseService({ persistToDisk: true, dataDir: tmpDir });
    const t0 = Date.parse('2026-10-01T10:00:00.000Z');
    const HOUR = 60 * 60 * 1000;
    const MINUTE = 60 * 1000;

    // Helper to register a fresh free customer
    const registerUser = (suffix: string) => {
      const res = db.registerCustomer({
        fullName: `Free Tester ${suffix}`,
        username: `freetester_${suffix}`,
        email: `freetester_${suffix}@example.com`,
        mobile: `091200000${suffix.padStart(2, '0')}`,
        password: 'password123',
        confirmPassword: 'password123',
      });
      assert.equal(res.success, true);
      assert.ok(res.newUser);
      assert.equal(res.newUser!.tokens, FREE_TIER_TOKEN_CAP);
      assert.equal(res.newUser!.hasPurchasedSubscription, false);
      assert.equal(res.newUser!.freeTokenRefillAt, null);
      return res.newUser!;
    };

    // -------------------------------------------------------------------------
    // Scenario 1: Free user with 10 tokens after 24h+ stays at 10 (never 20)
    // -------------------------------------------------------------------------
    const u1 = registerUser('01');
    const s1 = db.syncFreeTokenRefill(u1.id, t0 + 48 * HOUR);
    assert.equal(s1.refilled, false);
    assert.equal(s1.deltaAdded, 0);
    assert.equal(s1.user?.tokens, 10);
    assert.equal(s1.freeTokenRefillAt, null);
    assert.equal(s1.isFreeRefillEligible, true);

    // -------------------------------------------------------------------------
    // Scenario 2: Free user spends 1 token (9 left) -> stays 9 at T+23h59m -> becomes exactly 10 at T+24h, timer clears
    // -------------------------------------------------------------------------
    const u2 = registerUser('02');
    const d2 = db.deductTokensForGeneration({
      userId: u2.id,
      mode: 'fast', // 1 token
      now: t0,
    });
    assert.equal(d2.allowed, true);
    assert.equal(d2.remainingTokens, 9);
    assert.equal(d2.isFreeRefillEligible, true);
    assert.equal(
      d2.freeTokenRefillAt,
      new Date(t0 + FREE_TIER_REFILL_WINDOW_MS).toISOString()
    );

    const s2Before = db.syncFreeTokenRefill(u2.id, t0 + 23 * HOUR + 59 * MINUTE);
    assert.equal(s2Before.refilled, false);
    assert.equal(s2Before.user?.tokens, 9);
    assert.equal(s2Before.freeTokenRefillAt, d2.freeTokenRefillAt);

    const s2At24h = db.syncFreeTokenRefill(u2.id, t0 + 24 * HOUR);
    assert.equal(s2At24h.refilled, true);
    assert.equal(s2At24h.deltaAdded, 1);
    assert.equal(s2At24h.user?.tokens, 10);
    assert.equal(s2At24h.freeTokenRefillAt, null);

    // Idempotent: calling sync again at T+72h must NOT stack above 10
    const s2After = db.syncFreeTokenRefill(u2.id, t0 + 72 * HOUR);
    assert.equal(s2After.refilled, false);
    assert.equal(s2After.user?.tokens, 10);
    assert.equal(s2After.freeTokenRefillAt, null);

    const u2Ledger = db.getState().tokenLedgerByUser?.[u2.id] || [];
    assert.equal(u2Ledger.length, 1);
    assert.equal(u2Ledger[0].type, 'free_refill');
    assert.equal(u2Ledger[0].delta, 1);
    assert.equal(u2Ledger[0].balanceAfter, 10);

    // -------------------------------------------------------------------------
    // Scenario 3: Free user spends all 10 tokens (0 left) -> refills to exactly 10 at T+24h
    // AND attempting generation right at T+24h refills to 10 first & succeeds!
    // -------------------------------------------------------------------------
    const u3 = registerUser('03');
    assert.equal(
      db.deductTokensForGeneration({ userId: u3.id, mode: 'advanced', now: t0 }).remainingTokens,
      2
    );
    assert.equal(
      db.deductTokensForGeneration({ userId: u3.id, mode: 'fast', now: t0 + HOUR }).remainingTokens,
      1
    );
    const d3Zero = db.deductTokensForGeneration({
      userId: u3.id,
      mode: 'fast',
      now: t0 + 2 * HOUR,
    });
    assert.equal(d3Zero.allowed, true);
    assert.equal(d3Zero.remainingTokens, 0);

    // Blocked at T+10h (0 tokens)
    const d3Blocked = db.deductTokensForGeneration({
      userId: u3.id,
      mode: 'fast',
      now: t0 + 10 * HOUR,
    });
    assert.equal(d3Blocked.allowed, false);
    assert.equal(d3Blocked.errorCode, 'INSUFFICIENT_USER_TOKENS');
    assert.equal(d3Blocked.remainingTokens, 0);

    // At T+24h, generation automatically refills 0 -> 10 first, then deducts 1 -> 9
    const d3At24h = db.deductTokensForGeneration({
      userId: u3.id,
      mode: 'fast',
      now: t0 + 24 * HOUR,
    });
    assert.equal(d3At24h.allowed, true);
    assert.equal(d3At24h.refilledBeforeDeduction, true);
    assert.equal(d3At24h.remainingTokens, 9);
    assert.equal(
      d3At24h.freeTokenRefillAt,
      new Date(t0 + 48 * HOUR).toISOString()
    );
    const u3Ledger = db.getState().tokenLedgerByUser?.[u3.id] || [];
    assert.equal(u3Ledger[0].type, 'free_refill');
    assert.equal(u3Ledger[0].delta, 10);
    assert.equal(u3Ledger[0].balanceAfter, 10);

    // -------------------------------------------------------------------------
    // Scenario 4: Subsequent usage during active 24h window MUST NOT reset/delay timer
    // -------------------------------------------------------------------------
    const u4 = registerUser('04');
    // Spend 2 tokens at T=0 (1 + 1) -> timer anchored to T+24h
    const d4a = db.deductTokensForGeneration({ userId: u4.id, mode: 'fast', now: t0 });
    const anchorT24 = new Date(t0 + 24 * HOUR).toISOString();
    assert.equal(d4a.freeTokenRefillAt, anchorT24);
    db.deductTokensForGeneration({ userId: u4.id, mode: 'fast', now: t0 + 5 * MINUTE });

    // Spend 3 more tokens at T+5h (interactive=3) -> 5 left, timer MUST STAY anchored to T+24h (NOT T+29h)
    const d4b = db.deductTokensForGeneration({
      userId: u4.id,
      mode: 'interactive',
      now: t0 + 5 * HOUR,
    });
    assert.equal(d4b.remainingTokens, 5);
    assert.equal(d4b.freeTokenRefillAt, anchorT24);

    // At T+24h refills back to 10 (delta = 5)
    const s4 = db.syncFreeTokenRefill(u4.id, t0 + 24 * HOUR);
    assert.equal(s4.refilled, true);
    assert.equal(s4.deltaAdded, 5);
    assert.equal(s4.user?.tokens, 10);
    assert.equal(s4.freeTokenRefillAt, null);

    // -------------------------------------------------------------------------
    // Scenarios 5 & 6: Paid/subscribed user spends from 50 -> 30 -> 4 -> 0 -> NEVER auto-refills
    // -------------------------------------------------------------------------
    const u5 = registerUser('05');
    const pkgStarter = db.getState().packages[0]; // 50 tokens
    assert.ok(pkgStarter);
    const order5 = db.createPaymentOrder({
      userId: u5.id,
      packageId: pkgStarter.id,
      depositorName: u5.fullName,
      cardLast4: '4321',
      trackingCode: 'TRK-PAID-005',
      paymentDateTime: '1405/07/28 12:00',
      receiptImageDataUrl: validReceipt,
      paidAmountToman: pkgStarter.priceToman,
    });
    assert.equal(order5.success, true);
    const approved5 = db.approveOrder(order5.order!.id, 'Admin');
    assert.equal(approved5.success, true);
    assert.equal(approved5.user?.hasPurchasedSubscription, true);
    assert.equal(approved5.user?.freeTokenRefillAt, null);
    const balanceAfterBuy = approved5.user!.tokens; // 10 + 50 = 60

    // Set to 50 and spend 20 (30 left) -> remains 30 after 48h
    db.updateUserByAdmin(u5.id, { tokens: 50 }, 'Admin');
    db.deductTokensForGeneration({ userId: u5.id, mode: 'advanced', now: t0 }); // 42
    db.deductTokensForGeneration({ userId: u5.id, mode: 'advanced', now: t0 + HOUR }); // 34
    db.deductTokensForGeneration({ userId: u5.id, mode: 'interactive', now: t0 + 2 * HOUR }); // 31
    const d5To30 = db.deductTokensForGeneration({ userId: u5.id, mode: 'fast', now: t0 + 3 * HOUR }); // 30
    assert.equal(d5To30.remainingTokens, 30);
    assert.equal(d5To30.isFreeRefillEligible, false);
    assert.equal(d5To30.freeTokenRefillAt, null);
    assert.ok(balanceAfterBuy > 50);

    const s5At30 = db.syncFreeTokenRefill(u5.id, t0 + 48 * HOUR);
    assert.equal(s5At30.refilled, false);
    assert.equal(s5At30.user?.tokens, 30);
    assert.equal(s5At30.freeTokenRefillAt, null);

    // Scenario 6: Paid user drops below 10 (4 left, then 0 left) -> NEVER refills after 24h+
    db.updateUserByAdmin(u5.id, { tokens: 5 }, 'Admin');
    const d5To4 = db.deductTokensForGeneration({ userId: u5.id, mode: 'fast', now: t0 });
    assert.equal(d5To4.remainingTokens, 4);
    assert.equal(d5To4.freeTokenRefillAt, null);
    assert.equal(d5To4.isFreeRefillEligible, false);

    const s5At4 = db.syncFreeTokenRefill(u5.id, t0 + 36 * HOUR);
    assert.equal(s5At4.refilled, false);
    assert.equal(s5At4.user?.tokens, 4);
    assert.equal(s5At4.freeTokenRefillAt, null);

    // Spend remaining 4 -> 0 tokens
    db.deductTokensForGeneration({ userId: u5.id, mode: 'interactive', now: t0 + 37 * HOUR });
    const d5To0 = db.deductTokensForGeneration({ userId: u5.id, mode: 'fast', now: t0 + 38 * HOUR });
    assert.equal(d5To0.remainingTokens, 0);
    assert.equal(d5To0.freeTokenRefillAt, null);

    const s5At0 = db.syncFreeTokenRefill(u5.id, t0 + 72 * HOUR);
    assert.equal(s5At0.refilled, false);
    assert.equal(s5At0.user?.tokens, 0);
    assert.equal(s5At0.freeTokenRefillAt, null);

    // -------------------------------------------------------------------------
    // Scenario 7: Free user with active refill timer purchases subscription -> timer cleared immediately & permanently disabled
    // -------------------------------------------------------------------------
    const u7 = registerUser('07');
    const d7 = db.deductTokensForGeneration({ userId: u7.id, mode: 'interactive', now: t0 }); // 7 left, timer active
    assert.equal(d7.remainingTokens, 7);
    assert.ok(d7.freeTokenRefillAt);

    const order7 = db.createPaymentOrder({
      userId: u7.id,
      packageId: pkgStarter.id,
      depositorName: u7.fullName,
      cardLast4: '9876',
      trackingCode: 'TRK-UPGRADE-007',
      paymentDateTime: '1405/07/28 13:00',
      receiptImageDataUrl: validReceipt,
      paidAmountToman: pkgStarter.priceToman,
    });
    assert.equal(order7.success, true);
    const approved7 = db.approveOrder(order7.order!.id, 'Admin');
    assert.equal(approved7.success, true);
    assert.equal(approved7.user?.hasPurchasedSubscription, true);
    assert.equal(approved7.user?.freeTokenRefillAt, null);

    // Even if user later drops to 2 tokens and 48h pass, NEVER refills
    db.updateUserByAdmin(u7.id, { tokens: 3 }, 'Admin');
    const d7Low = db.deductTokensForGeneration({ userId: u7.id, mode: 'fast', now: t0 + HOUR });
    assert.equal(d7Low.remainingTokens, 2);
    assert.equal(d7Low.freeTokenRefillAt, null);
    assert.equal(d7Low.isFreeRefillEligible, false);

    const s7After = db.syncFreeTokenRefill(u7.id, t0 + 48 * HOUR);
    assert.equal(s7After.refilled, false);
    assert.equal(s7After.user?.tokens, 2);
    assert.equal(s7After.freeTokenRefillAt, null);

    // -------------------------------------------------------------------------
    // Bilingual countdown formatting verification
    // -------------------------------------------------------------------------
    const targetRefill = new Date(t0 + 18 * HOUR + 42 * MINUTE).toISOString();
    const faFmt = formatFreeRefillCountdown(targetRefill, 'fa', t0);
    const enFmt = formatFreeRefillCountdown(targetRefill, 'en', t0);
    assert.ok(faFmt && faFmt.text.includes('شارژ مجدد تا ۱۰ توکن'));
    assert.equal(enFmt?.text, 'Refills to 10 tokens in 18h 42m');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Zero-data-loss migration: preserves existing users, balances, and orders while inferring paid subscription status safely', async () => {
  const fs = await import('fs');
  const os = await import('os');
  const path = await import('path');
  const { PersistentDatabaseService } = await import(
    '../services/DatabaseService.ts'
  );

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'promptron-migration-test-'));
  const dbPath = path.join(tmpDir, 'promptron-live-db.json');

  try {
    // Write a legacy v4 database file WITHOUT hasPurchasedSubscription or freeTokenRefillAt fields
    const legacySnapshot = {
      schemaVersion: 4,
      db: {
        users: [
          {
            id: 'usr-legacy-free',
            role: 'customer',
            fullName: 'Legacy Free User',
            username: 'legacyfree',
            email: 'legacyfree@example.com',
            mobile: '09121112233',
            password: 'secret',
            tokens: 7,
            activePackageTitleFa: 'هدیه عضویت رایگان (آزمایشی)',
            activePackageTitleEn: 'Free Welcome Starter Trial',
            remainingDays: 5,
            totalValidityDays: 7,
            status: 'active',
            createdAt: '۱۴۰۵/۰۷/۰۱',
          },
          {
            id: 'usr-legacy-paid',
            role: 'customer',
            fullName: 'Legacy Paid User',
            username: 'legacypaid',
            email: 'legacypaid@example.com',
            mobile: '09124445566',
            password: 'secret',
            tokens: 4,
            activePackageTitleFa: 'بسته حرفه‌ای پرامپت',
            activePackageTitleEn: 'Pro Prompt Pack',
            remainingDays: 20,
            totalValidityDays: 30,
            status: 'active',
            createdAt: '۱۴۰۵/۰۷/۰۱',
          },
        ],
        orders: [
          {
            id: 'ORD-LEGACY-99',
            userId: 'usr-legacy-paid',
            userFullName: 'Legacy Paid User',
            userEmail: 'legacypaid@example.com',
            userMobile: '09124445566',
            packageId: 'pkg-pro',
            packageTitleFa: 'بسته حرفه‌ای پرامپت',
            packageTitleEn: 'Pro Prompt Pack',
            tokens: 150,
            durationDays: 30,
            amountToman: 590000,
            depositorName: 'Legacy Paid User',
            cardLast4: '1111',
            trackingCode: 'LEG-99',
            paymentDateTime: '1405/07/01 10:00',
            receiptImageDataUrl: '',
            status: 'approved',
            createdAt: '۱۴۰۵/۰۷/۰۱',
          },
        ],
        tickets: [],
        notifications: [],
        promptsByUser: {},
        threadsByUser: {},
        articles: [],
        auditLogs: [],
      },
      guestQuotas: {},
      totalPromptsGenerated: 12,
      totalTokensConsumed: 35,
      appliedMigrations: ['001_init_core_tables_if_not_exists'],
      updatedAt: '2026-09-01T00:00:00.000Z',
    };

    fs.writeFileSync(dbPath, JSON.stringify(legacySnapshot, null, 2), 'utf-8');

    const migratedDb = new PersistentDatabaseService({
      persistToDisk: true,
      dataDir: tmpDir,
    });

    const state = migratedDb.getState();
    assert.equal(state.users.length, 2);
    assert.equal(state.orders.length, 1);

    const legacyFree = state.users.find((u) => u.id === 'usr-legacy-free')!;
    const legacyPaid = state.users.find((u) => u.id === 'usr-legacy-paid')!;

    // Exact balances untouched!
    assert.equal(legacyFree.tokens, 7);
    assert.equal(legacyFree.hasPurchasedSubscription, false);

    assert.equal(legacyPaid.tokens, 4);
    assert.equal(legacyPaid.hasPurchasedSubscription, true);
    assert.equal(legacyPaid.freeTokenRefillAt, null);

    // Paid legacy user does NOT auto-refill even after 48h
    const paidSync = migratedDb.syncFreeTokenRefill(
      legacyPaid.id,
      Date.now() + 48 * 60 * 60 * 1000
    );
    assert.equal(paidSync.refilled, false);
    assert.equal(paidSync.user?.tokens, 4);
    assert.equal(paidSync.isFreeRefillEligible, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

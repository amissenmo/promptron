import {
  CategoryId,
  GeneratedPromptItem,
  PromptThreadStep,
  buildCleanPromptPair,
} from './promptEngine';

export type UserRole = 'customer' | 'admin';

export interface SaasUser {
  id: string;
  role: UserRole;
  fullName: string;
  username: string;
  email: string;
  mobile: string;
  nationalId?: string;
  password: string;
  bio?: string;
  photoUrl?: string;
  authProvider?: 'google' | 'local';
  googleUid?: string;
  tokens: number;
  activePackageTitleFa: string;
  activePackageTitleEn: string;
  remainingDays: number;
  totalValidityDays: number;
  status: 'active' | 'banned';
  createdAt: string;
  lastLoginAt?: string;
  /** True once user has purchased/activated any paid subscription or token package; permanently disables free-tier 24h refill. */
  hasPurchasedSubscription?: boolean;
  /** Nullable ISO timestamp when an eligible free-tier user (< 10 tokens) will auto-refill back to 10 tokens. */
  freeTokenRefillAt?: string | null;
}

export const FREE_TIER_TOKEN_CAP = 10;
export const FREE_TIER_REFILL_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Determines whether a user's active package title represents a paid/upgraded plan
 * rather than the default free starter trial.
 */
export function isPaidPackageTitle(
  titleFa?: string | null,
  titleEn?: string | null
): boolean {
  const combined = `${titleFa || ''} ${titleEn || ''}`.trim().toLowerCase();
  if (!combined) return false;
  if (
    combined.includes('رایگان') ||
    combined.includes('آزمایشی') ||
    combined.includes('free') ||
    combined.includes('trial') ||
    combined.includes('starter')
  ) {
    return false;
  }
  return true;
}

/**
 * Pure check for whether a user qualifies for the free-tier 24h top-up to 10 tokens.
 * Admins, users with hasPurchasedSubscription=true, users with approved orders,
 * or users on a paid package title are NEVER eligible.
 */
export function isFreeRefillEligibleUser(
  user:
    | Pick<
        SaasUser,
        | 'id'
        | 'email'
        | 'role'
        | 'hasPurchasedSubscription'
        | 'activePackageTitleFa'
        | 'activePackageTitleEn'
      >
    | null
    | undefined,
  approvedOrders?: ReadonlyArray<Pick<PaymentOrder, 'userId' | 'userEmail' | 'status'>>
): boolean {
  if (!user) return false;
  if (user.role === 'admin' || user.id === 'admin-master') return false;
  if (user.hasPurchasedSubscription === true) return false;
  if (isPaidPackageTitle(user.activePackageTitleFa, user.activePackageTitleEn)) {
    return false;
  }
  if (Array.isArray(approvedOrders) && approvedOrders.length > 0) {
    const normalizedEmail = (user.email || '').trim().toLowerCase();
    const hasApproved = approvedOrders.some(
      (o) =>
        o.status === 'approved' &&
        (o.userId === user.id ||
          (Boolean(normalizedEmail) &&
            (o.userEmail || '').trim().toLowerCase() === normalizedEmail))
    );
    if (hasApproved) return false;
  }
  return true;
}

/**
 * Formats a concise bilingual countdown for the free-tier 24h refill timer.
 */
export function formatFreeRefillCountdown(
  freeTokenRefillAt: string | null | undefined,
  uiLang: 'fa' | 'en',
  nowMs: number = Date.now()
): {
  remainingMs: number;
  hours: number;
  minutes: number;
  text: string;
} | null {
  if (!freeTokenRefillAt) return null;
  const targetMs = Date.parse(freeTokenRefillAt);
  if (!Number.isFinite(targetMs)) return null;

  const remainingMs = Math.max(0, targetMs - nowMs);
  if (remainingMs <= 0) {
    return {
      remainingMs: 0,
      hours: 0,
      minutes: 0,
      text:
        uiLang === 'fa'
          ? 'در حال شارژ مجدد تا ۱۰ توکن...'
          : 'Refilling to 10 tokens...',
    };
  }

  const totalMinutes = Math.max(1, Math.ceil(remainingMs / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (uiLang === 'fa') {
    const hFa = hours.toLocaleString('fa-IR');
    const mFa = minutes.toLocaleString('fa-IR');
    const text =
      hours > 0 && minutes > 0
        ? `شارژ مجدد تا ۱۰ توکن تا ${hFa} ساعت و ${mFa} دقیقه دیگر`
        : hours > 0
        ? `شارژ مجدد تا ۱۰ توکن تا ${hFa} ساعت دیگر`
        : `شارژ مجدد تا ۱۰ توکن تا ${mFa} دقیقه دیگر`;
    return { remainingMs, hours, minutes, text };
  }

  const text =
    hours > 0 && minutes > 0
      ? `Refills to 10 tokens in ${hours}h ${minutes}m`
      : hours > 0
      ? `Refills to 10 tokens in ${hours}h`
      : `Refills to 10 tokens in ${minutes}m`;
  return { remainingMs, hours, minutes, text };
}

export interface TokenLedgerEntry {
  id: string;
  userId: string;
  type: 'free_refill' | 'usage' | 'purchase' | 'admin_adjustment';
  titleFa: string;
  titleEn: string;
  delta: number;
  balanceAfter: number;
  createdAt: string;
  createdAtIso: string;
}

export interface PackagePlan {
  id: string;
  badgeFa: string;
  badgeEn: string;
  titleFa: string;
  titleEn: string;
  tokens: number;
  durationDays: number;
  priceToman: number;
  priceFormattedFa: string;
  priceFormattedEn: string;
  featuresFa: string[];
  featuresEn: string[];
  popular?: boolean;
}

export type OrderStatus = 'pending' | 'approved' | 'rejected';

export interface PaymentOrder {
  id: string;
  userId: string;
  userFullName: string;
  userEmail: string;
  userMobile: string;
  packageId: string;
  packageTitleFa: string;
  packageTitleEn: string;
  tokens: number;
  durationDays: number;
  amountToman: number;
  paidAmountToman?: number;
  depositorName: string;
  cardLast4: string;
  trackingCode: string;
  paymentDateTime: string;
  receiptImageDataUrl: string;
  notes?: string;
  status: OrderStatus;
  rejectionReason?: string;
  createdAt: string;
  createdAtIso?: string;
  reviewedAt?: string;
  reviewedAtIso?: string;
  reviewedBy?: string;
}

export interface AdminAuditLogEntry {
  id: string;
  action:
    | 'user_updated'
    | 'tokens_adjusted'
    | 'order_approved'
    | 'order_rejected'
    | 'user_ban_toggled'
    | 'user_deleted'
    | 'settings_updated'
    | 'ai_config_updated'
    | 'data_purged';
  actorName: string;
  targetType: 'user' | 'order' | 'ticket' | 'system' | 'settings';
  targetId: string;
  summaryFa: string;
  summaryEn: string;
  createdAt: string;
  createdAtIso: string;
  metadata?: Record<string, string | number | boolean>;
}

export type TicketDepartment =
  | 'billing'
  | 'technical'
  | 'prompt_consulting'
  | 'management';

export type TicketPriority = 'normal' | 'important' | 'urgent';

export type TicketStatus = 'open' | 'admin_replied' | 'in_progress' | 'closed';

export interface TicketMessage {
  id: string;
  senderRole: 'customer' | 'admin';
  senderName: string;
  text: string;
  attachmentDataUrl?: string;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  userId: string;
  userFullName: string;
  userEmail: string;
  userMobile: string;
  userNationalId?: string;
  title: string;
  department: TicketDepartment;
  priority: TicketPriority;
  status: TicketStatus;
  createdAt: string;
  updatedAt: string;
  messages: TicketMessage[];
}

export interface AdminNotificationItem {
  id: string;
  type: 'registration' | 'payment_receipt' | 'support_ticket' | 'order_approved' | 'test_email';
  titleFa: string;
  titleEn: string;
  detailFa: string;
  detailEn: string;
  targetEmail: string;
  createdAt: string;
  read?: boolean;
  targetModule?: 'users' | 'orders' | 'tickets' | 'overview';
  targetEntityId?: string;
}

export interface PlatformSettings {
  adminUsername: string;
  adminPassword: string;
  adminDisplayName: string;
  adminNotificationEmail: string;
  notifyOnRegistration: boolean;
  notifyOnPaymentReceipt: boolean;
  notifyOnSupportTicket: boolean;
  bankCardNumber: string;
  bankAccountHolderFa: string;
  bankAccountHolderEn: string;
  bankNameFa: string;
  bankNameEn: string;
}

export interface BlogComment {
  id: string;
  articleId: string;
  userId: string;
  userFullName: string;
  userRole: UserRole;
  content: string;
  createdAt: string;
}

export interface BlogArticle {
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string;
  excerptFa: string;
  excerptEn: string;
  contentHtmlFa: string;
  contentHtmlEn: string;
  coverImageUrl: string;
  categoryFa: string;
  categoryEn: string;
  authorName: string;
  publishedAt: string;
  readTimeMinutes: number;
  metaDescription: string;
  metaKeywords: string[];
  comments: BlogComment[];
}

export interface PromptProjectThreadRecord {
  id: string;
  title: string;
  category: CategoryId;
  customDomain?: string;
  updatedAt: string;
  steps: PromptThreadStep[];
}

export interface SaasDatabaseState {
  settings: PlatformSettings;
  packages: PackagePlan[];
  users: SaasUser[];
  orders: PaymentOrder[];
  tickets: SupportTicket[];
  notifications: AdminNotificationItem[];
  promptsByUser: Record<string, GeneratedPromptItem[]>;
  threadsByUser?: Record<string, PromptProjectThreadRecord[]>;
  tokenLedgerByUser?: Record<string, TokenLedgerEntry[]>;
  articles: BlogArticle[];
  auditLogs?: AdminAuditLogEntry[];
}

const STORAGE_KEY = 'promptron_saas_db_v10_live';

/**
 * Generates a realistic SVG DataURL for sample payment receipts or ticket screenshots
 */
export function createSampleSvgDataUrl(params: {
  title: string;
  subtitle: string;
  amount: string;
  tracking: string;
  date: string;
  accentColor?: string;
}): string {
  const accent = params.accentColor || '#1A73E8';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="340" viewBox="0 0 520 340">
    <rect width="520" height="340" rx="24" fill="#F8FAFD" stroke="#E2E8F0" stroke-width="2"/>
    <rect x="24" y="24" width="472" height="58" rx="14" fill="${accent}"/>
    <text x="260" y="59" font-family="DejaVu Sans, Arial, sans-serif" font-size="17" font-weight="bold" fill="#FFFFFF" text-anchor="middle">${params.title}</text>
    <rect x="24" y="100" width="472" height="216" rx="16" fill="#FFFFFF" stroke="#E2E8F0"/>
    <text x="260" y="136" font-family="DejaVu Sans, Arial, sans-serif" font-size="14" font-weight="bold" fill="#1E8E3E" text-anchor="middle">${params.subtitle}</text>
    <line x1="52" y1="156" x2="468" y2="156" stroke="#F1F3F4" stroke-width="2"/>
    <text x="260" y="192" font-family="DejaVu Sans, Arial, sans-serif" font-size="18" font-weight="bold" fill="#1F1F1F" text-anchor="middle">${params.amount}</text>
    <text x="260" y="232" font-family="DejaVu Sans Mono, monospace" font-size="14" fill="#5F6368" text-anchor="middle">Tracking Ref: ${params.tracking}</text>
    <text x="260" y="268" font-family="DejaVu Sans, Arial, sans-serif" font-size="13" fill="#5F6368" text-anchor="middle">Date: ${params.date}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function createInitialSaasDatabase(): SaasDatabaseState {
  const settings: PlatformSettings = {
    adminUsername: 'amir',
    adminPassword: '1234',
    adminDisplayName: 'امیرحسین مرادی (مدیر کل سیستم)',
    adminNotificationEmail: 'nextron.team@gmail.com',
    notifyOnRegistration: true,
    notifyOnPaymentReceipt: true,
    notifyOnSupportTicket: true,
    bankCardNumber: '6219861973074643',
    bankAccountHolderFa: 'امیرحسین مرادی',
    bankAccountHolderEn: 'امیرحسین مرادی (Amirhossein Moradi)',
    bankNameFa: 'بانک سامان',
    bankNameEn: 'بانک سامان (Saman Bank)',
  };

  const packages: PackagePlan[] = [
    {
      id: 'pkg-basic',
      badgeFa: 'اعتبار ۳۰ روزه',
      badgeEn: '30 Days Validity',
      titleFa: 'بسته پایه (۵۰ توکن)',
      titleEn: 'Basic Pack (50 Tokens)',
      tokens: 50,
      durationDays: 30,
      priceToman: 145000,
      priceFormattedFa: '۱۴۵,۰۰۰ تومان',
      priceFormattedEn: '145,000 Toman',
      featuresFa: [
        '۵۰ توکن مصرفی با اعتبار ۳۰ روزه',
        'مناسب برای ۵۰ پرامپت سریع روزانه',
        'دسترسی به تست زنده پرامپت با API',
      ],
      featuresEn: [
        '50 Tokens with 30 days validity',
        'Great for 50 fast everyday prompts',
        'Access to live API prompt testing',
      ],
    },
    {
      id: 'pkg-pro',
      badgeFa: 'محبوب‌ترین • اعتبار ۶۰ روزه',
      badgeEn: 'Most Popular • 60 Days Validity',
      titleFa: 'بسته حرفه‌ای (۲۰۰ توکن)',
      titleEn: 'Pro Pack (200 Tokens)',
      tokens: 200,
      durationDays: 60,
      priceToman: 380000,
      priceFormattedFa: '۳۸۰,۰۰۰ تومان',
      priceFormattedEn: '380,000 Toman',
      popular: true,
      featuresFa: [
        '۲۰۰ توکن با اعتبار ۶۰ روزه و ۲۰٪ صرفه‌جویی',
        'دسترسی کامل به هر ۳ حالت سریع، تعاملی و پیشرفته',
        'پشتیبانی اولویت‌دار از طریق سیستم تیکتینگ',
      ],
      featuresEn: [
        '200 Tokens with 60 days validity (Save 20%)',
        'Full access to Fast, Interactive & Advanced modes',
        'Priority support via ticketing system',
      ],
    },
    {
      id: 'pkg-enterprise',
      badgeFa: 'ویژه تیم‌ها • اعتبار ۹۰ روزه',
      badgeEn: 'For Teams • 90 Days Validity',
      titleFa: 'اشتراک ویژه و سازمانی (۵۰۰ توکن)',
      titleEn: 'Enterprise Pack (500 Tokens)',
      tokens: 500,
      durationDays: 90,
      priceToman: 890000,
      priceFormattedFa: '۸۹۰,۰۰۰ تومان',
      priceFormattedEn: '890,000 Toman',
      featuresFa: [
        '۵۰۰ توکن با اعتبار ۹۰ روزه برای استفاده حرفه‌ای',
        'پشتیبانی اختصاصی و مشاوره مهندسی پرامپت',
        'ذخیره‌سازی نامحدود در کتابخانه شخصی',
      ],
      featuresEn: [
        '500 Tokens with 90 days validity for heavy use',
        'Dedicated support & prompt consulting',
        'Unlimited personal prompt library storage',
      ],
    },
  ];

  const users: SaasUser[] = [
    {
      id: 'usr-101',
      role: 'customer',
      fullName: 'سارا محمدی',
      username: 'sara_m',
      email: 'sara.mohammadi@gmail.com',
      mobile: '09123456789',
      password: '1234',
      bio: 'تحلیلگر مالی و متخصص اکسل در شرکت بازرگانی',
      tokens: 45,
      activePackageTitleFa: 'بسته پایه (۵۰ توکن)',
      activePackageTitleEn: 'Basic Pack (50 Tokens)',
      remainingDays: 24,
      totalValidityDays: 30,
      status: 'active',
      createdAt: '۱۴۰۵/۰۷/۱۸',
    },
    {
      id: 'usr-102',
      role: 'customer',
      fullName: 'علی رضایی',
      username: 'ali_dev',
      email: 'ali.rezaei.dev@gmail.com',
      mobile: '09129876543',
      password: '1234',
      bio: 'توسعه‌دهنده وب و طراح محصول',
      tokens: 8,
      activePackageTitleFa: 'بسته آزمایشی رایگان',
      activePackageTitleEn: 'Free Starter Trial',
      remainingDays: 6,
      totalValidityDays: 7,
      status: 'active',
      createdAt: '۱۴۰۵/۰۷/۲۵',
    },
    {
      id: 'usr-103',
      role: 'customer',
      fullName: 'نگار کریمی',
      username: 'negar_art',
      email: 'negar.karimi@yahoo.com',
      mobile: '09351122334',
      password: '1234',
      bio: 'طراح گرافیک و تولیدکننده محتوای تبلیغاتی',
      tokens: 182,
      activePackageTitleFa: 'بسته حرفه‌ای (۲۰۰ توکن)',
      activePackageTitleEn: 'Pro Pack (200 Tokens)',
      remainingDays: 54,
      totalValidityDays: 60,
      status: 'active',
      createdAt: '۱۴۰۵/۰۷/۱۰',
    },
  ];

  const pendingReceiptImg = createSampleSvgDataUrl({
    title: 'BANK CARD-TO-CARD TRANSFER RECEIPT',
    subtitle: 'Status: Successful Transfer • Verified by Bank',
    amount: 'Amount: 380,000 Toman (Pro Pack - 200 Tokens)',
    tracking: '884920174921',
    date: '1405/07/28 - 14:32',
    accentColor: '#1A73E8',
  });

  const approvedReceiptImg = createSampleSvgDataUrl({
    title: 'ONLINE BANK PAYMENT RECEIPT (PAYA / CARD)',
    subtitle: 'Status: Approved & Activated by Admin',
    amount: 'Amount: 145,000 Toman (Basic Pack - 50 Tokens)',
    tracking: '773190445102',
    date: '1405/07/18 - 11:15',
    accentColor: '#1E8E3E',
  });

  const orders: PaymentOrder[] = [
    {
      id: 'ORD-2409',
      userId: 'usr-102',
      userFullName: 'علی رضایی',
      userEmail: 'ali.rezaei.dev@gmail.com',
      userMobile: '09129876543',
      packageId: 'pkg-pro',
      packageTitleFa: 'بسته حرفه‌ای (۲۰۰ توکن)',
      packageTitleEn: 'Pro Pack (200 Tokens)',
      tokens: 200,
      durationDays: 60,
      amountToman: 380000,
      depositorName: 'علی رضایی',
      cardLast4: '4829',
      trackingCode: '884920174921',
      paymentDateTime: '۱۴۰۵/۰۷/۲۸ - ساعت ۱۴:۳۲',
      receiptImageDataUrl: pendingReceiptImg,
      notes: 'واریز از طریق همراه بانک ملت انجام شد. لطفاً بسته حرفه‌ای را فعال فرمایید.',
      status: 'pending',
      createdAt: '۱۴۰۵/۰۷/۲۸ - ۱۴:۳۵',
    },
    {
      id: 'ORD-2385',
      userId: 'usr-101',
      userFullName: 'سارا محمدی',
      userEmail: 'sara.mohammadi@gmail.com',
      userMobile: '09123456789',
      packageId: 'pkg-basic',
      packageTitleFa: 'بسته پایه (۵۰ توکن)',
      packageTitleEn: 'Basic Pack (50 Tokens)',
      tokens: 50,
      durationDays: 30,
      amountToman: 145000,
      depositorName: 'سارا محمدی',
      cardLast4: '6104',
      trackingCode: '773190445102',
      paymentDateTime: '۱۴۰۵/۰۷/۱۸ - ساعت ۱۱:۱۵',
      receiptImageDataUrl: approvedReceiptImg,
      notes: 'فیش واریز بسته پایه ۳۰ روزه',
      status: 'approved',
      createdAt: '۱۴۰۵/۰۷/۱۸ - ۱۱:۲۰',
      reviewedAt: '۱۴۰۵/۰۷/۱۸ - ۱۱:۴۰',
    },
  ];

  const tickets: SupportTicket[] = [
    {
      id: 'TCK-502',
      userId: 'usr-102',
      userFullName: 'علی رضایی',
      userEmail: 'ali.rezaei.dev@gmail.com',
      userMobile: '09129876543',
      title: 'پیگیری فعال‌سازی بسته حرفه‌ای ۲۰۰ توکن (فیش شماره 884920174921)',
      department: 'billing',
      priority: 'urgent',
      status: 'open',
      createdAt: '۱۴۰۵/۰۷/۲۸ - ۱۴:۴۰',
      updatedAt: '۱۴۰۵/۰۷/۲۸ - ۱۴:۴۰',
      messages: [
        {
          id: 'msg-1',
          senderRole: 'customer',
          senderName: 'علی رضایی',
          text: 'سلام وقت بخیر. مبلغ ۲۹۰,۰۰۰ تومان بابت بسته حرفه‌ای ۲۰۰ توکن واریز کردم و تصویر فیش را هم در بخش خریدها و هم پیوست این تیکت قرار دادم. ممنون می‌شوم بررسی و فعال کنید.',
          attachmentDataUrl: pendingReceiptImg,
          createdAt: '۱۴۰۵/۰۷/۲۸ - ۱۴:۴۰',
        },
      ],
    },
    {
      id: 'TCK-498',
      userId: 'usr-101',
      userFullName: 'سارا محمدی',
      userEmail: 'sara.mohammadi@gmail.com',
      userMobile: '09123456789',
      title: 'راهنمایی برای ساخت پرامپت داشبورد مالی در اکسل',
      department: 'prompt_consulting',
      priority: 'normal',
      status: 'admin_replied',
      createdAt: '۱۴۰۵/۰۷/۲۲ - ۱۰:۱۵',
      updatedAt: '۱۴۰۵/۰۷/۲۲ - ۱۱:۰۵',
      messages: [
        {
          id: 'msg-201',
          senderRole: 'customer',
          senderName: 'سارا محمدی',
          text: 'سلام، برای ساخت فرمول‌های ترکیبی XLOOKUP و نمودار ماهانه در اکسل بهتر است از حالت سریع استفاده کنم یا حالت تعاملی؟',
          createdAt: '۱۴۰۵/۰۷/۲۲ - ۱۰:۱۵',
        },
        {
          id: 'msg-202',
          senderRole: 'admin',
          senderName: 'امیر (مدیریت و پشتیبانی)',
          text: 'سلام خانم محمدی عزیز. برای جداول مالی چندبخشی پیشنهاد می‌کنیم حالت «تعاملی (۳ توکن)» را انتخاب کنید تا سیستم ۲ سوال دقیق درباره نسخه اکسل و نوع نمودار از شما بپرسد و فرمول آماده کپی تحویل دهد.',
          createdAt: '۱۴۰۵/۰۷/۲۲ - ۱۱:۰۵',
        },
      ],
    },
  ];

  const notifications: AdminNotificationItem[] = [
    {
      id: 'notif-1',
      type: 'payment_receipt',
      titleFa: 'ثبت فیش واریزی جدید (۲۹۰,۰۰۰ تومان) توسط علی رضایی',
      titleEn: 'New Payment Receipt (290,000 Toman) uploaded by Ali Rezaei',
      detailFa: 'کد پیگیری: 884920174921 — در انتظار بررسی و تایید در پنل ادمین',
      detailEn: 'Tracking Ref: 884920174921 — Awaiting admin approval',
      targetEmail: 'nextron.team@gmail.com',
      createdAt: '۱۴۰۵/۰۷/۲۸ - ۱۴:۳۵',
      read: false,
      targetModule: 'orders',
      targetEntityId: 'ORD-2409',
    },
    {
      id: 'notif-2',
      type: 'support_ticket',
      titleFa: 'تیکت فوری جدید در دپارتمان مالی (#TCK-502)',
      titleEn: 'New Urgent Support Ticket in Billing (#TCK-502)',
      detailFa: 'ارسال‌شده توسط علی رضایی همراه با تصویر پیوست فیش بانکی',
      detailEn: 'Submitted by Ali Rezaei with attached receipt image',
      targetEmail: 'nextron.team@gmail.com',
      createdAt: '۱۴۰۵/۰۷/۲۸ - ۱۴:۴۰',
      read: false,
      targetModule: 'tickets',
      targetEntityId: 'TCK-502',
    },
    {
      id: 'notif-3',
      type: 'registration',
      titleFa: 'ثبت‌نام کاربر جدید: علی رضایی (ali.rezaei.dev@gmail.com)',
      titleEn: 'New User Registered: Ali Rezaei (ali.rezaei.dev@gmail.com)',
      detailFa: '۱۰ توکن هدیه آزمایشی و ۷ روز اعتبار اولیه فعال شد.',
      detailEn: '10 starter tokens and 7 trial days granted.',
      targetEmail: 'nextron.team@gmail.com',
      createdAt: '۱۴۰۵/۰۷/۲۵ - ۰۹:۱۲',
      read: false,
      targetModule: 'users',
      targetEntityId: 'usr-102',
    },
  ];

  const samplePrompt1: GeneratedPromptItem = {
    ...buildCleanPromptPair({
      category: 'excel',
      mode: 'fast',
      targetAI: 'chatgpt',
      outputLanguage: 'English',
      userInput: 'فرمول اکسل محاسبه سود و زیان ماهانه به همراه نمودار',
      projectId: 'proj-excel-1',
      projectTitle: 'سیستم جامع حسابداری و داشبورد مالی اکسل',
      stepNumber: 1,
    }),
    id: 'prompt-seed-1',
    title: 'گام ۱: ساختار جدول سود و زیان ماهانه اکسل',
    createdAt: '۱۴۰۵/۰۷/۲۶',
    saved: true,
    projectId: 'proj-excel-1',
    projectTitle: 'سیستم جامع حسابداری و داشبورد مالی اکسل',
    stepNumber: 1,
  };

  const samplePrompt1ChainStep2: GeneratedPromptItem = {
    ...buildCleanPromptPair({
      category: 'excel',
      mode: 'interactive',
      targetAI: 'chatgpt',
      outputLanguage: 'Persian',
      userInput: 'افزودن داشبورد نمودار روند جریان نقدینگی و پیش‌بینی ۳ ماه آینده به جدول قبلی',
      projectId: 'proj-excel-1',
      projectTitle: 'سیستم جامع حسابداری و داشبورد مالی اکسل',
      parentPromptId: 'prompt-seed-1',
      stepNumber: 2,
      threadHistory: [
        {
          id: 'prompt-seed-1',
          title: 'گام ۱: ساختار جدول سود و زیان ماهانه اکسل',
          userInput: 'فرمول اکسل محاسبه سود و زیان ماهانه به همراه نمودار',
          concisePrompt: samplePrompt1.concisePrompt,
        },
      ],
    }),
    id: 'prompt-seed-1-step2',
    title: 'گام ۲: داشبورد نمودار جریان نقدینگی (در ادامه گام ۱)',
    createdAt: '۱۴۰۵/۰۷/۲۷',
    saved: true,
    projectId: 'proj-excel-1',
    projectTitle: 'سیستم جامع حسابداری و داشبورد مالی اکسل',
    parentPromptId: 'prompt-seed-1',
    stepNumber: 2,
  };

  const samplePrompt2: GeneratedPromptItem = {
    ...buildCleanPromptPair({
      category: 'general',
      mode: 'fast',
      targetAI: 'gemini',
      outputLanguage: 'Persian',
      userInput: 'برنامه غذایی و ورزشی هفتگی برای تناسب اندام در خانه',
      projectId: 'proj-wellness-1',
      projectTitle: 'برنامه جامع سلامت و تناسب اندام',
      stepNumber: 1,
    }),
    id: 'prompt-seed-2',
    title: 'برنامه غذایی و ورزشی هفتگی خانگی',
    createdAt: '۱۴۰۵/۰۷/۲۷',
    saved: true,
    projectId: 'proj-wellness-1',
    projectTitle: 'برنامه جامع سلامت و تناسب اندام',
    stepNumber: 1,
  };

  const articles = createSeededBlogArticles();

  return {
    settings,
    packages,
    users,
    orders,
    tickets,
    notifications,
    promptsByUser: {
      'usr-101': [samplePrompt1ChainStep2, samplePrompt1, samplePrompt2],
      'usr-102': [samplePrompt2, samplePrompt1],
      'usr-103': [samplePrompt1],
    },
    threadsByUser: {},
    articles,
    auditLogs: [],
  };
}

/**
 * Clean production database state with zero hardcoded mock users, orders, or tickets.
 * All users, tickets, and orders come strictly from live backend / PostgreSQL / Firestore persistence.
 */
export function createProductionSaasDatabase(): SaasDatabaseState {
  const base = createInitialSaasDatabase();
  return {
    settings: base.settings,
    packages: base.packages,
    users: [],
    orders: [],
    tickets: [],
    notifications: [],
    promptsByUser: {},
    threadsByUser: {},
    articles: base.articles.map((art) => ({ ...art, comments: [] })),
    auditLogs: [],
  };
}

export function loadSaasDatabase(): SaasDatabaseState {
  if (typeof window === 'undefined') {
    return createProductionSaasDatabase();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const cleanDb = createProductionSaasDatabase();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cleanDb));
      return cleanDb;
    }
    const parsed = JSON.parse(raw) as SaasDatabaseState;
    if (!parsed || !Array.isArray(parsed.users) || !parsed.settings) {
      const cleanDb = createProductionSaasDatabase();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cleanDb));
      return cleanDb;
    }
    if (!Array.isArray(parsed.articles)) {
      parsed.articles = createSeededBlogArticles();
    }
    return parsed;
  } catch {
    return createProductionSaasDatabase();
  }
}

export function saveSaasDatabase(db: SaasDatabaseState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Pure authentication check supporting Admin login (amir / 1234) and Customer login
 * by Username, Email, or Mobile Phone + Password.
 */
export function authenticateSaasAccount(
  db: SaasDatabaseState,
  identifierRaw: string,
  passwordRaw: string
): {
  success: boolean;
  role?: UserRole;
  user?: SaasUser;
  errorFa?: string;
  errorEn?: string;
} {
  const idClean = identifierRaw.trim().toLowerCase();
  const pass = passwordRaw.trim();

  if (!idClean || !pass) {
    return {
      success: false,
      errorFa: 'لطفاً نام کاربری/ایمیل و رمز عبور خود را وارد کنید.',
      errorEn: 'Please enter both your username/email and password.',
    };
  }

  // 1. Check Admin Master Account
  const adminUser = db.settings.adminUsername.trim().toLowerCase();
  const adminEmail = db.settings.adminNotificationEmail.trim().toLowerCase();
  if (
    (idClean === adminUser || idClean === adminEmail) &&
    pass === db.settings.adminPassword
  ) {
    const adminAccount: SaasUser = {
      id: 'admin-master',
      role: 'admin',
      fullName: db.settings.adminDisplayName,
      username: db.settings.adminUsername,
      email: db.settings.adminNotificationEmail,
      mobile: '09120000000',
      password: db.settings.adminPassword,
      tokens: 9999,
      activePackageTitleFa: 'دسترسی مدیریت کل پلتفرم',
      activePackageTitleEn: 'Master Admin Access',
      remainingDays: 365,
      totalValidityDays: 365,
      status: 'active',
      createdAt: '۱۴۰۵/۰۱/۰۱',
    };
    return {
      success: true,
      role: 'admin',
      user: adminAccount,
    };
  }

  // 2. Check Customer Accounts by username, email, or phone
  const matchedUser = db.users.find(
    (u) =>
      u.username.trim().toLowerCase() === idClean ||
      u.email.trim().toLowerCase() === idClean ||
      u.mobile.trim() === idClean
  );

  if (!matchedUser || matchedUser.password !== pass) {
    return {
      success: false,
      errorFa: 'نام کاربری یا رمز عبور اشتباه است. (برای ورود ادمین از amir و 1234 استفاده کنید)',
      errorEn: 'Invalid username or password. (For Admin demo use amir / 1234)',
    };
  }

  if (matchedUser.status === 'banned') {
    return {
      success: false,
      errorFa: 'حساب کاربری شما توسط مدیریت مسدود شده است. لطفاً با پشتیبانی تماس بگیرید.',
      errorEn: 'Your account has been suspended by the administrator.',
    };
  }

  return {
    success: true,
    role: 'customer',
    user: matchedUser,
  };
}

/**
 * Pure customer registration with uniqueness validation, 10 free starter tokens,
 * 7 days trial validity, and notification logging to nextron.team@gmail.com
 */
export function registerCustomerAccount(
  db: SaasDatabaseState,
  input: {
    fullName: string;
    username: string;
    email: string;
    mobile: string;
    nationalId?: string;
    password: string;
    confirmPassword: string;
  }
): {
  success: boolean;
  updatedDb?: SaasDatabaseState;
  newUser?: SaasUser;
  errorFa?: string;
  errorEn?: string;
} {
  const fullName = input.fullName.trim();
  const username = input.username.trim().toLowerCase();
  const email = input.email.trim().toLowerCase();
  const mobile = input.mobile.trim();
  const nationalId = (input.nationalId || '').trim();
  const password = input.password;

  if (!fullName || !username || !email || !mobile || !password) {
    return {
      success: false,
      errorFa: 'لطفاً تمام فیلدهای ستاره‌دار را به صورت کامل تکمیل نمایید.',
      errorEn: 'Please fill in all required registration fields.',
    };
  }

  if (!/^[a-z0-9_.-]{3,28}$/i.test(username)) {
    return {
      success: false,
      errorFa: 'نام کاربری باید حداقل ۳ کاراکتر انگلیسی یا عدد باشد.',
      errorEn: 'Username must be at least 3 alphanumeric characters.',
    };
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return {
      success: false,
      errorFa: 'لطفاً یک آدرس ایمیل معتبر وارد کنید.',
      errorEn: 'Please enter a valid email address.',
    };
  }

  if (!/^09\d{9}$/.test(mobile)) {
    return {
      success: false,
      errorFa: 'شماره موبایل الزامی است و باید ۱۱ رقم عددی با پیش‌شماره 09 باشد.',
      errorEn: 'Mobile number must be 11 numeric digits starting with 09.',
    };
  }

  if (nationalId && !/^\d{10}$/.test(nationalId)) {
    return {
      success: false,
      errorFa: 'کد ملی باید دقیقاً ۱۰ رقم عددی باشد.',
      errorEn: 'National ID must be exactly 10 numeric digits.',
    };
  }

  if (password.length < 8) {
    return {
      success: false,
      errorFa: 'رمز عبور باید حداقل ۸ کاراکتر باشد.',
      errorEn: 'Password must be at least 8 characters long.',
    };
  }

  if (password !== input.confirmPassword) {
    return {
      success: false,
      errorFa: 'رمز عبور و تکرار آن با یکدیگر مطابقت ندارند.',
      errorEn: 'Password and confirm password do not match.',
    };
  }

  const uniqueCheck = validateStrictAccountUniqueness(db, {
    username,
    email,
    mobile,
  });

  if (!uniqueCheck.isUnique) {
    return {
      success: false,
      errorFa: uniqueCheck.errorFa,
      errorEn: uniqueCheck.errorEn,
    };
  }

  const nowStr = new Date().toLocaleDateString('fa-IR');
  const newUser: SaasUser = {
    id: `usr-${Date.now()}`,
    role: 'customer',
    fullName,
    username,
    email,
    mobile,
    nationalId: nationalId || undefined,
    password,
    bio: '',
    tokens: 10,
    activePackageTitleFa: 'بسته آزمایشی رایگان (۱۰ توکن)',
    activePackageTitleEn: 'Free Starter Trial (10 Tokens)',
    remainingDays: 7,
    totalValidityDays: 7,
    status: 'active',
    createdAt: nowStr,
    hasPurchasedSubscription: false,
    freeTokenRefillAt: null,
  };

  const newNotif: AdminNotificationItem = {
    id: `notif-${Date.now()}`,
    type: 'registration',
    titleFa: `ثبت‌نام کاربر جدید: ${fullName} (${email})`,
    titleEn: `New User Registered: ${fullName} (${email})`,
    detailFa: `نام کاربری: ${username} | موبایل: ${mobile} | ۱۰ توکن هدیه و ۷ روز اعتبار فعال شد.`,
    detailEn: `Username: ${username} | Mobile: ${mobile} | 10 free tokens & 7 trial days activated.`,
    targetEmail: db.settings.adminNotificationEmail,
    createdAt: nowStr,
    read: false,
    targetModule: 'users',
    targetEntityId: newUser.id,
  };

  const updatedDb: SaasDatabaseState = {
    ...db,
    users: [newUser, ...db.users],
    notifications: db.settings.notifyOnRegistration
      ? [newNotif, ...db.notifications]
      : db.notifications,
    promptsByUser: {
      ...db.promptsByUser,
      [newUser.id]: [],
    },
  };

  return {
    success: true,
    updatedDb,
    newUser,
  };
}

/**
 * Provisions a new user or fetches an existing user upon real Google OAuth authentication.
 * Strictly prohibits mock user fallbacks.
 */
export function provisionOrFetchGoogleUser(
  db: SaasDatabaseState,
  input: {
    uid: string;
    email: string;
    fullName?: string;
    displayName?: string;
    photoUrl?: string;
    photoURL?: string;
  }
): {
  success: boolean;
  isNewUser: boolean;
  user?: SaasUser;
  updatedDb?: SaasDatabaseState;
  errorFa?: string;
  errorEn?: string;
} {
  const email = (input.email || '').trim().toLowerCase();
  const uid = (input.uid || '').trim();
  const incomingName = (input.displayName || input.fullName || '').trim();
  const incomingPhoto = (input.photoURL || input.photoUrl || '').trim() || undefined;
  const nowIso = new Date().toISOString();

  if (!email || !email.includes('@')) {
    return {
      success: false,
      isNewUser: false,
      errorFa: 'ایمیل معتبر از حساب گوگل دریافت نشد.',
      errorEn: 'Valid email was not returned from Google OAuth.',
    };
  }

  const isAdminEmail =
    email === db.settings.adminNotificationEmail.trim().toLowerCase() ||
    email === 'amissenmo@gmail.com' ||
    email === 'nextron.team@gmail.com';

  // Check if user already exists in database by Google UID or Email
  const existingUser = db.users.find(
    (u) =>
      (uid && (u.id === uid || u.googleUid === uid)) ||
      u.email.trim().toLowerCase() === email
  );

  if (existingUser) {
    if (existingUser.status === 'banned') {
      return {
        success: false,
        isNewUser: false,
        errorFa:
          'حساب کاربری شما توسط مدیریت مسدود شده است. لطفاً با پشتیبانی تماس بگیرید.',
        errorEn: 'Your account has been suspended by the administrator.',
      };
    }

    // Strictly preserve tokens, role, activePackageTitle*, remainingDays, totalValidityDays, and prompt history
    const refreshedUser: SaasUser = {
      ...existingUser,
      fullName: incomingName || existingUser.fullName,
      photoUrl: incomingPhoto || existingUser.photoUrl,
      googleUid: uid || existingUser.googleUid,
      authProvider: 'google',
      role: isAdminEmail ? 'admin' : existingUser.role,
      lastLoginAt: nowIso,
    };

    const updatedDb: SaasDatabaseState = {
      ...db,
      users: db.users.map((u) =>
        u.id === existingUser.id ? refreshedUser : u
      ),
    };

    return {
      success: true,
      isNewUser: false,
      user: refreshedUser,
      updatedDb,
    };
  }

  // Provision brand-new user in database
  const baseUsername = email
    .split('@')[0]
    .replace(/[^a-z0-9_.-]/gi, '_')
    .slice(0, 20);
  let candidateUsername = baseUsername || `user_${Date.now().toString().slice(-4)}`;
  if (
    db.users.some(
      (u) => u.username.toLowerCase() === candidateUsername.toLowerCase()
    )
  ) {
    candidateUsername = `${candidateUsername}_${Math.floor(100 + Math.random() * 900)}`;
  }

  const nowStr = new Date().toLocaleDateString('fa-IR');
  const newUserId = uid || `usr-google-${Date.now()}`;
  const newUser: SaasUser = {
    id: newUserId,
    role: isAdminEmail ? 'admin' : 'customer',
    fullName: incomingName || candidateUsername,
    username: candidateUsername,
    email,
    mobile: '',
    password: `oauth_${uid || Date.now()}`,
    bio: '',
    photoUrl: incomingPhoto,
    authProvider: 'google',
    googleUid: uid,
    tokens: isAdminEmail ? 9999 : 10,
    activePackageTitleFa: isAdminEmail
      ? 'دسترسی مدیریت کل پلتفرم'
      : 'بسته آزمایشی رایگان (۱۰ توکن)',
    activePackageTitleEn: isAdminEmail
      ? 'Master Admin Access'
      : 'Free Starter Trial (10 Tokens)',
    remainingDays: isAdminEmail ? 365 : 7,
    totalValidityDays: isAdminEmail ? 365 : 7,
    status: 'active',
    createdAt: nowStr,
    lastLoginAt: nowIso,
    hasPurchasedSubscription: false,
    freeTokenRefillAt: null,
  };

  const newNotif: AdminNotificationItem = {
    id: `notif-${Date.now()}`,
    type: 'registration',
    titleFa: `ورود و ثبت‌نام با گوگل (Google OAuth): ${newUser.fullName} (${email})`,
    titleEn: `New Google OAuth Registration: ${newUser.fullName} (${email})`,
    detailFa: `شناسه کاربری: @${newUser.username} | ۱۰ توکن هدیه و ۷ روز اعتبار اولیه فعال شد.`,
    detailEn: `Username: @${newUser.username} | 10 starter tokens & 7 trial days provisioned.`,
    targetEmail: db.settings.adminNotificationEmail,
    createdAt: nowStr,
    read: false,
    targetModule: 'users',
    targetEntityId: newUser.id,
  };

  const updatedDb: SaasDatabaseState = {
    ...db,
    users: [newUser, ...db.users],
    notifications: db.settings.notifyOnRegistration
      ? [newNotif, ...db.notifications]
      : db.notifications,
    promptsByUser: {
      ...db.promptsByUser,
      [newUser.id]: [],
    },
  };

  return {
    success: true,
    isNewUser: true,
    user: newUser,
    updatedDb,
  };
}

export const MAX_RECEIPT_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB

export function validateReceiptImageDataUrl(dataUrl: string): {
  valid: boolean;
  errorFa?: string;
  errorEn?: string;
} {
  const trimmed = (dataUrl || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      errorFa: 'لطفاً تصویر فیش واریزی یا اسکرین‌شات پرداخت را بارگذاری نمایید.',
      errorEn: 'Please upload the payment receipt image.',
    };
  }
  const match = trimmed.match(
    /^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml)(;charset=[^;,]+)?(;base64|,)/i
  );
  if (!match) {
    return {
      valid: false,
      errorFa:
        'فرمت فایل تصویر معتبر نیست. لطفاً فایل PNG، JPG یا WEBP انتخاب کنید.',
      errorEn:
        'Unsupported receipt image format. Please upload a PNG, JPG, or WEBP image.',
    };
  }
  const isBase64 = trimmed.includes(';base64,');
  const commaIdx = trimmed.indexOf(',');
  const payload = commaIdx >= 0 ? trimmed.slice(commaIdx + 1) : '';
  const estimatedBytes = isBase64
    ? Math.floor((payload.length * 3) / 4)
    : payload.length;
  if (estimatedBytes > MAX_RECEIPT_IMAGE_BYTES) {
    return {
      valid: false,
      errorFa:
        'حجم تصویر فیش نباید بیشتر از ۴ مگابایت باشد. لطفاً تصویر کم‌حجم‌تری بارگذاری کنید.',
      errorEn: 'Receipt image exceeds the 4 MB size limit. Please upload a smaller image.',
    };
  }
  return { valid: true };
}

/**
 * Submits a payment receipt order in 'pending' status WITHOUT adding tokens yet.
 * Tokens & validity days are only added when the Admin approves the order.
 */
export function submitReceiptOrder(
  db: SaasDatabaseState,
  params: {
    user: SaasUser;
    pkg: PackagePlan;
    depositorName: string;
    cardLast4: string;
    trackingCode: string;
    paymentDateTime: string;
    receiptImageDataUrl: string;
    paidAmountToman?: number;
    notes?: string;
  }
): {
  success: boolean;
  updatedDb?: SaasDatabaseState;
  order?: PaymentOrder;
  errorFa?: string;
  errorEn?: string;
} {
  if (
    !params.depositorName.trim() ||
    !params.cardLast4.trim() ||
    !params.trackingCode.trim() ||
    !params.paymentDateTime.trim()
  ) {
    return {
      success: false,
      errorFa:
        'لطفاً تمام مشخصات واریز (نام واریزکننده، ۴ رقم آخر کارت، شماره پیگیری و زمان واریز) را وارد کنید.',
      errorEn: 'Please fill in all payment receipt details.',
    };
  }

  const imageCheck = validateReceiptImageDataUrl(params.receiptImageDataUrl);
  if (!imageCheck.valid) {
    return {
      success: false,
      errorFa: imageCheck.errorFa,
      errorEn: imageCheck.errorEn,
    };
  }

  const nowDate = new Date();
  const nowStr = nowDate.toLocaleDateString('fa-IR');
  const nowIso = nowDate.toISOString();
  const resolvedAmount =
    params.paidAmountToman !== undefined &&
    Number(params.paidAmountToman) > 0
      ? Math.round(Number(params.paidAmountToman))
      : params.pkg.priceToman;

  const order: PaymentOrder = {
    id: `ORD-${Date.now().toString().slice(-4)}${Math.floor(10 + Math.random() * 89)}`,
    userId: params.user.id,
    userFullName: params.user.fullName,
    userEmail: params.user.email,
    userMobile: params.user.mobile,
    packageId: params.pkg.id,
    packageTitleFa: params.pkg.titleFa,
    packageTitleEn: params.pkg.titleEn,
    tokens: params.pkg.tokens,
    durationDays: params.pkg.durationDays,
    amountToman: resolvedAmount,
    paidAmountToman: resolvedAmount,
    depositorName: params.depositorName.trim(),
    cardLast4: params.cardLast4.trim(),
    trackingCode: params.trackingCode.trim(),
    paymentDateTime: params.paymentDateTime.trim(),
    receiptImageDataUrl: params.receiptImageDataUrl,
    notes: params.notes?.trim() || '',
    status: 'pending',
    createdAt: nowStr,
    createdAtIso: nowIso,
  };

  const notif: AdminNotificationItem = {
    id: `notif-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`,
    type: 'payment_receipt',
    titleFa: `فیش واریزی جدید (${resolvedAmount.toLocaleString('fa-IR')} تومان) توسط ${params.user.fullName}`,
    titleEn: `New Payment Receipt (${resolvedAmount.toLocaleString('en-US')} Toman) from ${params.user.fullName}`,
    detailFa: `بسته: ${params.pkg.titleFa} | کد پیگیری: ${order.trackingCode} | در انتظار تایید مدیریت`,
    detailEn: `Package: ${params.pkg.titleEn} | Ref: ${order.trackingCode} | Pending Admin Approval`,
    targetEmail: db.settings.adminNotificationEmail,
    createdAt: nowStr,
    read: false,
    targetModule: 'orders',
    targetEntityId: order.id,
  };

  const updatedDb: SaasDatabaseState = {
    ...db,
    orders: [order, ...db.orders],
    notifications: db.settings.notifyOnPaymentReceipt
      ? [notif, ...db.notifications]
      : db.notifications,
  };

  return {
    success: true,
    updatedDb,
    order,
  };
}

/**
 * Admin approves a pending receipt order (strictly idempotent — only pending orders transition):
 * 1. Verifies order.status === 'pending' (prevents double-crediting & blocks approving rejected orders)
 * 2. Marks order as 'approved' with reviewedAt/reviewedBy
 * 3. Atomically adds the package's tokens and durationDays and activates the purchased plan
 * 4. Marks the corresponding payment_receipt notification as read and logs an audit entry
 */
export function approveOrderByAdmin(
  db: SaasDatabaseState,
  orderId: string,
  reviewedBy: string = 'Admin'
): SaasDatabaseState {
  const targetOrder = db.orders.find((o) => o.id === orderId);
  if (!targetOrder || targetOrder.status !== 'pending') {
    return db;
  }

  const nowDate = new Date();
  const nowStr = nowDate.toLocaleDateString('fa-IR');
  const nowIso = nowDate.toISOString();
  const matchedPkg = db.packages.find((p) => p.id === targetOrder.packageId);
  const tokensToCredit = Math.max(
    0,
    Math.round(Number(targetOrder.tokens ?? matchedPkg?.tokens ?? 0) || 0)
  );
  const daysToCredit = Math.max(
    0,
    Math.round(
      Number(targetOrder.durationDays ?? matchedPkg?.durationDays ?? 0) || 0
    )
  );

  const updatedOrders: PaymentOrder[] = db.orders.map((o) =>
    o.id === orderId
      ? {
          ...o,
          tokens: tokensToCredit,
          durationDays: daysToCredit,
          status: 'approved',
          rejectionReason: undefined,
          reviewedAt: nowStr,
          reviewedAtIso: nowIso,
          reviewedBy,
        }
      : o
  );

  const hasExactIdMatch = db.users.some((u) => u.id === targetOrder.userId);
  const normalizedOrderEmail = (targetOrder.userEmail || '')
    .trim()
    .toLowerCase();

  let creditedUserAfter: SaasUser | undefined;
  const updatedUsers: SaasUser[] = db.users.map((u) => {
    const isTargetUser = hasExactIdMatch
      ? u.id === targetOrder.userId
      : Boolean(
          normalizedOrderEmail &&
            u.email.trim().toLowerCase() === normalizedOrderEmail
        );
    if (!isTargetUser) return u;

    const currentTokens = Math.max(0, Math.round(Number(u.tokens) || 0));
    const currentDays = Math.max(0, Math.round(Number(u.remainingDays) || 0));
    const nextTokens = currentTokens + tokensToCredit;
    const nextDays = currentDays + daysToCredit;
    creditedUserAfter = {
      ...u,
      tokens: nextTokens,
      remainingDays: nextDays,
      totalValidityDays: Math.max(
        Number(u.totalValidityDays) || 0,
        nextDays,
        daysToCredit
      ),
      activePackageTitleFa:
        targetOrder.packageTitleFa ||
        matchedPkg?.titleFa ||
        u.activePackageTitleFa,
      activePackageTitleEn:
        targetOrder.packageTitleEn ||
        matchedPkg?.titleEn ||
        u.activePackageTitleEn,
      hasPurchasedSubscription: true,
      freeTokenRefillAt: null,
    };
    return creditedUserAfter;
  });

  const approvalNotif: AdminNotificationItem = {
    id: `notif-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`,
    type: 'order_approved',
    titleFa: `تایید فیش #${targetOrder.id} و شارژ +${tokensToCredit} توکن برای ${targetOrder.userFullName}`,
    titleEn: `Approved Order #${targetOrder.id} (+${tokensToCredit} tokens for ${targetOrder.userFullName})`,
    detailFa: `${daysToCredit} روز اعتبار و ${tokensToCredit} توکن به حساب مشتری اضافه شد.`,
    detailEn: `Added ${daysToCredit} validity days and ${tokensToCredit} tokens to customer.`,
    targetEmail: db.settings.adminNotificationEmail,
    createdAt: nowStr,
    read: true,
    targetModule: 'orders',
    targetEntityId: targetOrder.id,
  };

  // Mark matching pending receipt notification as read so unread count drops immediately
  const updatedNotifications = db.notifications.map((n) =>
    n.targetEntityId === orderId && n.type === 'payment_receipt'
      ? { ...n, read: true }
      : n
  );

  const auditEntry: AdminAuditLogEntry = {
    id: `aud-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`,
    action: 'order_approved',
    actorName: reviewedBy,
    targetType: 'order',
    targetId: targetOrder.id,
    summaryFa: `تایید فیش #${targetOrder.id} (${targetOrder.userFullName}) — شارژ +${tokensToCredit} توکن و +${daysToCredit} روز (${targetOrder.amountToman.toLocaleString('fa-IR')} تومان)`,
    summaryEn: `Approved receipt #${targetOrder.id} (${targetOrder.userFullName}) — credited +${tokensToCredit} tokens & +${daysToCredit} days (${targetOrder.amountToman.toLocaleString('en-US')} Toman)`,
    createdAt: nowStr,
    createdAtIso: nowIso,
    metadata: {
      userId: targetOrder.userId,
      tokensCredited: tokensToCredit,
      daysCredited: daysToCredit,
      amountToman: targetOrder.amountToman,
      newTokenBalance: creditedUserAfter?.tokens ?? tokensToCredit,
    },
  };

  const prevLedgerMap = db.tokenLedgerByUser || {};
  const nextLedgerMap = creditedUserAfter
    ? {
        ...prevLedgerMap,
        [creditedUserAfter.id]: [
          {
            id: `ldg-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`,
            userId: creditedUserAfter.id,
            type: 'purchase' as const,
            titleFa: `شارژ بسته ${targetOrder.packageTitleFa || matchedPkg?.titleFa || 'اشتراک'} (فیش #${targetOrder.id})`,
            titleEn: `Package top-up: ${targetOrder.packageTitleEn || matchedPkg?.titleEn || 'Subscription'} (Order #${targetOrder.id})`,
            delta: tokensToCredit,
            balanceAfter: creditedUserAfter.tokens,
            createdAt: nowStr,
            createdAtIso: nowIso,
          },
          ...(prevLedgerMap[creditedUserAfter.id] || []),
        ].slice(0, 100),
      }
    : prevLedgerMap;

  return {
    ...db,
    orders: updatedOrders,
    users: updatedUsers,
    tokenLedgerByUser: nextLedgerMap,
    notifications: [approvalNotif, ...updatedNotifications],
    auditLogs: [auditEntry, ...(db.auditLogs || [])].slice(0, 500),
  };
}

/**
 * Admin rejects a pending payment receipt with a specific reason visible to the customer
 */
export function rejectOrderByAdmin(
  db: SaasDatabaseState,
  orderId: string,
  reason: string,
  reviewedBy: string = 'Admin'
): SaasDatabaseState {
  const targetOrder = db.orders.find((o) => o.id === orderId);
  if (!targetOrder || targetOrder.status !== 'pending') {
    return db;
  }

  const nowDate = new Date();
  const nowStr = nowDate.toLocaleDateString('fa-IR');
  const nowIso = nowDate.toISOString();
  const cleanReason =
    reason.trim() ||
    'شماره پیگیری یا تصویر فیش واریزی قابل تایید نبود. لطفاً مجدداً بررسی کنید.';

  const updatedNotifications = db.notifications.map((n) =>
    n.targetEntityId === orderId && n.type === 'payment_receipt'
      ? { ...n, read: true }
      : n
  );

  const auditEntry: AdminAuditLogEntry = {
    id: `aud-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`,
    action: 'order_rejected',
    actorName: reviewedBy,
    targetType: 'order',
    targetId: targetOrder.id,
    summaryFa: `رد فیش #${targetOrder.id} (${targetOrder.userFullName}) — علت: ${cleanReason}`,
    summaryEn: `Rejected receipt #${targetOrder.id} (${targetOrder.userFullName}) — reason: ${cleanReason}`,
    createdAt: nowStr,
    createdAtIso: nowIso,
    metadata: {
      userId: targetOrder.userId,
      amountToman: targetOrder.amountToman,
    },
  };

  return {
    ...db,
    orders: db.orders.map((o) =>
      o.id === orderId
        ? {
            ...o,
            status: 'rejected',
            rejectionReason: cleanReason,
            reviewedAt: nowStr,
            reviewedAtIso: nowIso,
            reviewedBy,
          }
        : o
    ),
    notifications: updatedNotifications,
    auditLogs: [auditEntry, ...(db.auditLogs || [])].slice(0, 500),
  };
}

/**
 * Converts Persian/Arabic digits in a Jalali date string to normalized comparable YYYY/MM/DD
 * e.g. "۱۴۰۵/۰۷/۲۸ - ۱۴:۳۵" -> "1405/07/28"
 */
export function normalizeJalaliComparableDate(raw: string): string {
  if (!raw) return '1405/01/01';
  const faMap: Record<string, string> = {
    '۰': '0',
    '۱': '1',
    '۲': '2',
    '۳': '3',
    '۴': '4',
    '۵': '5',
    '۶': '6',
    '۷': '7',
    '۸': '8',
    '۹': '9',
  };
  const ascii = raw.replace(/[۰-۹]/g, (ch) => faMap[ch] || ch);
  const match = ascii.match(/(\d{4})\/(\d{1,2})\/(\d{1,2})/);
  if (!match) return '1405/01/01';
  const [, y, m, d] = match;
  return `${y}/${m.padStart(2, '0')}/${d.padStart(2, '0')}`;
}

export type AdminReportCategory = 'orders' | 'users' | 'tickets';

/**
 * Filters Admin Report data by Jalali Date Range (fromDate..toDate) and Status
 */
export function filterAdminReportData(
  db: SaasDatabaseState,
  params: {
    reportCategory: AdminReportCategory;
    fromDate: string;
    toDate: string;
    statusFilter: string;
  }
): {
  orders: PaymentOrder[];
  users: SaasUser[];
  tickets: SupportTicket[];
} {
  const start = normalizeJalaliComparableDate(params.fromDate || '1404/01/01');
  const end = normalizeJalaliComparableDate(params.toDate || '1406/12/30');

  const inRange = (dateStr: string) => {
    const norm = normalizeJalaliComparableDate(dateStr);
    return norm >= start && norm <= end;
  };

  const orders = db.orders.filter((o) => {
    if (!inRange(o.paymentDateTime || o.createdAt)) return false;
    if (params.statusFilter !== 'all' && o.status !== params.statusFilter) {
      return false;
    }
    return true;
  });

  const users = db.users.filter((u) => {
    if (!inRange(u.createdAt)) return false;
    if (params.statusFilter !== 'all' && u.status !== params.statusFilter) {
      return false;
    }
    return true;
  });

  const tickets = db.tickets.filter((t) => {
    if (!inRange(t.createdAt)) return false;
    if (params.statusFilter !== 'all' && t.status !== params.statusFilter) {
      return false;
    }
    return true;
  });

  return { orders, users, tickets };
}

/**
 * Generates UTF-8 BOM CSV content (Excel-ready with full Persian RTL support)
 */
export function buildReportCsvContent(params: {
  reportCategory: AdminReportCategory;
  orders: PaymentOrder[];
  users: SaasUser[];
  tickets: SupportTicket[];
}): string {
  const escapeCsv = (val: string | number | undefined) => {
    const str = String(val ?? '').replace(/"/g, '""');
    return `"${str}"`;
  };

  const rows: string[][] = [];

  if (params.reportCategory === 'orders') {
    rows.push([
      'شناسه سفارش (Order ID)',
      'نام مشتری (Customer)',
      'موبایل (Mobile)',
      'بسته (Package)',
      'مبلغ تومان (Amount Toman)',
      'کد پیگیری (Tracking Code)',
      'تاریخ واریز (Date)',
      'وضعیت (Status)',
    ]);
    params.orders.forEach((o) => {
      rows.push([
        o.id,
        o.userFullName,
        o.userMobile,
        o.packageTitleFa,
        String(o.amountToman),
        o.trackingCode,
        o.paymentDateTime,
        o.status,
      ]);
    });
  } else if (params.reportCategory === 'users') {
    rows.push([
      'شناسه کاربر (User ID)',
      'نام کامل (Full Name)',
      'نام کاربری (Username)',
      'ایمیل (Email)',
      'موبایل (Mobile)',
      'موجودی توکن (Tokens)',
      'روزهای اعتبار (Remaining Days)',
      'وضعیت حساب (Status)',
      'تاریخ عضویت (Created At)',
    ]);
    params.users.forEach((u) => {
      rows.push([
        u.id,
        u.fullName,
        u.username,
        u.email,
        u.mobile,
        String(u.tokens),
        String(u.remainingDays),
        u.status,
        u.createdAt,
      ]);
    });
  } else {
    rows.push([
      'شناسه تیکت (Ticket ID)',
      'عنوان (Title)',
      'کاربر (User)',
      'دپارتمان (Department)',
      'اولویت (Priority)',
      'وضعیت (Status)',
      'تاریخ ثبت (Created At)',
    ]);
    params.tickets.forEach((t) => {
      rows.push([
        t.id,
        t.title,
        t.userFullName,
        t.department,
        t.priority,
        t.status,
        t.createdAt,
      ]);
    });
  }

  return '\uFEFF' + rows.map((r) => r.map(escapeCsv).join(',')).join('\r\n');
}

/**
 * Generates a valid downloadable PDF binary string summarizing the filtered report
 */
export function buildReportPdfContent(params: {
  reportCategory: AdminReportCategory;
  fromDate: string;
  toDate: string;
  statusFilter: string;
  orders: PaymentOrder[];
  users: SaasUser[];
  tickets: SupportTicket[];
}): string {
  const safeAscii = (s: string) =>
    normalizeJalaliComparableDate(s) ||
    s.replace(/[^\x20-\x7E]/g, '').trim() ||
    'N/A';

  const lines: string[] = [
    'Promptron Enterprise SaaS - Official Admin Report',
    `Report Type: ${params.reportCategory.toUpperCase()} | Status Filter: ${params.statusFilter.toUpperCase()}`,
    `Jalali Date Range: ${safeAscii(params.fromDate)} to ${safeAscii(params.toDate)}`,
    '------------------------------------------------------------------------',
  ];

  if (params.reportCategory === 'orders') {
    lines.push(`Total Filtered Financial Orders: ${params.orders.length}`);
    params.orders.forEach((o, i) => {
      lines.push(
        `${i + 1}. #${o.id} | Package: ${o.packageTitleEn} | Amount: ${o.amountToman} Toman | Ref: ${o.trackingCode} | Status: ${o.status.toUpperCase()}`
      );
    });
  } else if (params.reportCategory === 'users') {
    lines.push(`Total Filtered Users: ${params.users.length}`);
    params.users.forEach((u, i) => {
      lines.push(
        `${i + 1}. @${u.username} (${u.email}) | Tokens: ${u.tokens} | Days: ${u.remainingDays} | Status: ${u.status.toUpperCase()}`
      );
    });
  } else {
    lines.push(`Total Filtered Support Tickets: ${params.tickets.length}`);
    params.tickets.forEach((t, i) => {
      lines.push(
        `${i + 1}. #${t.id} | Dept: ${t.department} | Priority: ${t.priority} | Status: ${t.status.toUpperCase()} | User: ${t.userEmail}`
      );
    });
  }

  const streamText = lines
    .slice(0, 28)
    .map((line, idx) => {
      const escaped = line.replace(/([()\\])/g, '\\$1');
      return `1 0 0 1 40 ${760 - idx * 22} Tm (${escaped}) Tj`;
    })
    .join('\n');

  const contentStream = `BT\n/F1 10 Tf\n${streamText}\nET`;
  const pdf = `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /MediaBox [0 0 612 792] /Contents 5 0 R >> endobj
4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj
5 0 obj << /Length ${contentStream.length} >>
stream
${contentStream}
endstream
endobj
xref
0 6
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
0000000229 00000 n 
0000000297 00000 n 
trailer << /Size 6 /Root 1 0 R >>
startxref
${350 + contentStream.length}
%%EOF`;

  return pdf;
}

/**
 * Purges old resolved tickets, obsolete logs, or rejected temporary orders
 */
export function purgeDatabaseRecords(
  db: SaasDatabaseState,
  options: {
    purgeClosedTickets: boolean;
    purgeOldLogs: boolean;
    purgeRejectedOrders: boolean;
  }
): {
  updatedDb: SaasDatabaseState;
  removedTicketsCount: number;
  removedLogsCount: number;
  removedOrdersCount: number;
} {
  const nextTickets = options.purgeClosedTickets
    ? db.tickets.filter(
        (t) => t.status !== 'closed' && t.status !== 'admin_replied'
      )
    : db.tickets;

  // Keep unread notifications if purging old logs, or clear all read/old notifications
  const nextNotifications = options.purgeOldLogs
    ? db.notifications.filter((n) => n.read === false).slice(0, 1)
    : db.notifications;

  const nextOrders = options.purgeRejectedOrders
    ? db.orders.filter((o) => o.status !== 'rejected')
    : db.orders;

  return {
    updatedDb: {
      ...db,
      tickets: nextTickets,
      notifications: nextNotifications,
      orders: nextOrders,
    },
    removedTicketsCount: db.tickets.length - nextTickets.length,
    removedLogsCount: db.notifications.length - nextNotifications.length,
    removedOrdersCount: db.orders.length - nextOrders.length,
  };
}

/**
 * Toggles or sets a user's status ('active' | 'banned') for Admin Moderation
 */
export function setUserBanStatusByAdmin(
  db: SaasDatabaseState,
  userId: string,
  nextStatus: 'active' | 'banned'
): SaasDatabaseState {
  return {
    ...db,
    users: db.users.map((u) =>
      u.id === userId ? { ...u, status: nextStatus } : u
    ),
  };
}

/**
 * Enforces strict case-insensitive uniqueness on `username` and `email` (plus mobile)
 * across all customer accounts and the master admin account.
 */
export function validateStrictAccountUniqueness(
  db: SaasDatabaseState,
  params: {
    username: string;
    email: string;
    mobile?: string;
    excludeUserId?: string;
  }
): {
  isUnique: boolean;
  conflictField?: 'username' | 'email' | 'mobile';
  errorFa?: string;
  errorEn?: string;
} {
  const cleanUser = params.username.trim().toLowerCase();
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanMobile = (params.mobile || '').trim();

  const usersToCheck = params.excludeUserId
    ? db.users.filter((u) => u.id !== params.excludeUserId)
    : db.users;

  if (
    cleanUser &&
    (cleanUser === db.settings.adminUsername.trim().toLowerCase() ||
      usersToCheck.some((u) => u.username.trim().toLowerCase() === cleanUser))
  ) {
    return {
      isUnique: false,
      conflictField: 'username',
      errorFa:
        'این نام کاربری قبلاً در سیستم ثبت شده است. لطفاً نام کاربری دیگری انتخاب کنید.',
      errorEn: 'This username is already taken. Please choose another username.',
    };
  }

  if (
    cleanEmail &&
    (cleanEmail === db.settings.adminNotificationEmail.trim().toLowerCase() ||
      usersToCheck.some((u) => u.email.trim().toLowerCase() === cleanEmail))
  ) {
    return {
      isUnique: false,
      conflictField: 'email',
      errorFa:
        'این آدرس ایمیل قبلاً در سیستم ثبت‌نام کرده است. لطفاً از ایمیل دیگری استفاده کنید یا وارد شوید.',
      errorEn: 'This email address is already registered.',
    };
  }

  if (
    cleanMobile &&
    usersToCheck.some((u) => u.mobile.trim() === cleanMobile)
  ) {
    return {
      isUnique: false,
      conflictField: 'mobile',
      errorFa: 'این شماره موبایل قبلاً در سیستم ثبت شده است.',
      errorEn: 'This mobile number is already registered.',
    };
  }

  return { isUnique: true };
}

/**
 * Creates a clean, URL-safe SEO slug (supporting English & Persian hyphens)
 */
export function normalizeArticleSlug(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/[^\w\u0600-\u06FF-]+/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || `article-${Date.now()}`;
}

/**
 * Generates an editorial SVG cover illustration DataURL for blog articles
 */
export function createBlogCoverSvgDataUrl(params: {
  kicker: string;
  title: string;
  primaryColor: string;
  secondaryColor: string;
}): string {
  const esc = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  const safeKicker = esc(params.kicker);
  const safeTitle = esc(params.title);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" viewBox="0 0 800 450">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#0F172A"/>
        <stop offset="55%" stop-color="#1E293B"/>
        <stop offset="100%" stop-color="${params.primaryColor}"/>
      </linearGradient>
      <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
        <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>
      </pattern>
    </defs>
    <rect width="800" height="450" rx="24" fill="url(#bg)"/>
    <rect width="800" height="450" rx="24" fill="url(#grid)"/>
    <circle cx="680" cy="110" r="140" fill="${params.secondaryColor}" opacity="0.18"/>
    <circle cx="140" cy="360" r="160" fill="${params.primaryColor}" opacity="0.22"/>
    <rect x="64" y="64" width="236" height="34" rx="17" fill="rgba(255,255,255,0.12)"/>
    <text x="182" y="86" font-family="Plus Jakarta Sans, DejaVu Sans, sans-serif" font-size="12" font-weight="bold" fill="#93C5FD" text-anchor="middle">${safeKicker}</text>
    <text x="64" y="175" font-family="Plus Jakarta Sans, DejaVu Sans, sans-serif" font-size="25" font-weight="bold" fill="#FFFFFF">${safeTitle}</text>
    <rect x="64" y="218" width="120" height="4" rx="2" fill="#60A5FA"/>
    <text x="64" y="385" font-family="JetBrains Mono, DejaVu Sans Mono, monospace" font-size="12" fill="#CBD5E1">Promptron Editorial • AI Architecture &amp; Prompt Engineering</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function createSeededBlogArticles(): BlogArticle[] {
  const cover1 = createBlogCoverSvgDataUrl({
    kicker: 'PROMPT ARCHITECTURE',
    title: 'Smart Model Routing & Token Optimization',
    primaryColor: '#1D4ED8',
    secondaryColor: '#3B82F6',
  });

  const cover2 = createBlogCoverSvgDataUrl({
    kicker: 'DEEPSEEK & REASONING',
    title: 'Mastering DeepSeek, Claude & GPT-4o Chains',
    primaryColor: '#047857',
    secondaryColor: '#10B981',
  });

  const cover3 = createBlogCoverSvgDataUrl({
    kicker: 'EXCEL & FINANCIAL AI',
    title: 'Automated Financial Dashboards in Excel',
    primaryColor: '#6D28D9',
    secondaryColor: '#8B5CF6',
  });

  return [
    {
      id: 'art-101',
      slug: 'smart-model-routing-token-optimization-guide',
      titleFa:
        'راهنمای جامع مسیریابی هوشمند مدل‌ها و کاهش ۷۰٪ مصرف توکن در مهندسی پرامپت',
      titleEn:
        'Complete Guide to Smart Model Routing & 70% Token Optimization in Prompt Engineering',
      excerptFa:
        'چگونه با تفکیک درخواست‌ها بین Gemini 2.0 Flash، DeepSeek و GPT-4o هم سرعت پاسخ‌دهی را ۳ برابر کنیم و هم هزینه API را به حداقل برسانیم؟',
      excerptEn:
        'Learn how routing requests across Gemini 2.0 Flash, DeepSeek-Chat, and GPT-4o triples response speed while cutting token consumption by up to 70%.',
      categoryFa: 'مهندسی پرامپت و معماری LLM',
      categoryEn: 'Prompt Engineering & LLM Architecture',
      authorName: 'امیرحسین مرادی',
      publishedAt: '۱۴۰۵/۰۷/۲۸',
      readTimeMinutes: 6,
      coverImageUrl: cover1,
      metaDescription:
        'آموزش تخصصی مسیریابی هوشمند مدل‌های هوش مصنوعی (Gemini 2.0 Flash، DeepSeek و GPT-4o) و تکنیک‌های فشرده‌سازی پرامپت برای کاهش هزینه توکن.',
      metaKeywords: [
        'مهندسی پرامپت',
        'بهینه‌سازی توکن',
        'GapGPT',
        'DeepSeek',
        'GPT-4o',
        'Gemini 2.0 Flash',
      ],
      contentHtmlFa: `<h2>چرا انتخاب هوشمندانه مدل (Smart Model Routing) کلید موفقیت در پرامپت‌نویسی است؟</h2>
<p>بسیاری از کاربران برای تمام درخواست‌های روزمره خود از سنگین‌ترین مدل‌ها استفاده می‌کنند؛ در حالی که با معماری سه لایه در <strong>Promptron</strong> می‌توانید هر تسک را به دقیق‌ترین موتور اختصاصی خود بسپارید.</p>
<h2>مقایسه ۳ لایه پردازشی در استودیو پرامپت</h2>
<ul>
  <li><strong>لایه اول (سریع / Fast — Gemini 2.0 Flash):</strong> ایده‌آل برای فرمول‌های فوری اکسل، ایمیل‌های اداری و خلاصه‌سازی سریع بدون جملات اضافه.</li>
  <li><strong>لایه دوم (تعاملی / Interactive — DeepSeek-Chat):</strong> طرح سوالات هوشمند پیش از تولید پرامپت نهایی و ترکیب دقیق خواسته کاربر با پاسخ‌های تکمیلی.</li>
  <li><strong>لایه سوم (ایجنت پیشرفته / Agentic — GPT-4o &amp; Claude 3.5 Sonnet):</strong> طراحی زنجیره پرامپت‌های چندمرحله‌ای (Contextual Prompt Chaining) برای پروژه‌های نرم‌افزاری و سازمانی.</li>
</ul>
<h2>تکنیک حذف مقدمه‌های اضافی (Zero-Filler Compression)</h2>
<p>با قرار دادن دستور صریح <code>Output ONLY final prompt text. NO intro, NO filler</code> در دستورالعمل سیستم، تا ۶۵ درصد از توکن‌های خروجی صرفه‌جویی می‌شود و پرامپت نهایی مستقیماً آماده کپی خواهد بود.</p>
<p>برای مطالعه مستندات بیشتر می‌توانید به <a href="https://promptron.ir" target="_blank" rel="noopener noreferrer">وب‌سایت رسمی Promptron</a> مراجعه کنید.</p>`,
      contentHtmlEn: `<h2>Why Smart Model Routing Matters in Production Prompt Engineering</h2>
<p>Routing every query to a single frontier model wastes both latency and token budget. Promptron solves this with a 3-Tier architecture powered by Gemini 2.0 Flash, DeepSeek-Chat, and GPT-4o.</p>
<h2>The 3-Tier Routing Architecture</h2>
<ul>
  <li><strong>Tier 1 (Fast — Gemini 2.0 Flash):</strong> Sub-second compilation with strict token caps and zero conversational filler.</li>
  <li><strong>Tier 2 (Interactive — DeepSeek-Chat):</strong> Dynamic clarifying Q&amp;A concatenation for precision domain tuning.</li>
  <li><strong>Tier 3 (Agentic — GPT-4o / Claude 3.5 Sonnet):</strong> Multi-step project thread chaining with persistent context memory.</li>
</ul>`,
      comments: [
        {
          id: 'cmt-1',
          articleId: 'art-101',
          userId: 'usr-101',
          userFullName: 'سارا محمدی',
          userRole: 'customer',
          content:
            'مقاله فوق‌العاده‌ای بود! استفاده از حالت زنجیره پروژه برای فایل‌های مالی من واقعاً زمان کارم را نصف کرد.',
          createdAt: '۱۴۰۵/۰۷/۲۸ - ۱۶:۲۰',
        },
      ],
    },
    {
      id: 'art-102',
      slug: 'deepseek-vs-chatgpt-claude-prompt-strategies',
      titleFa:
        'تفاوت پرامپت‌نویسی برای DeepSeek، Claude 3.5 و ChatGPT در پروژه‌های برنامه‌نویسی',
      titleEn:
        'Prompting Strategies for DeepSeek vs. Claude 3.5 & ChatGPT in Software Engineering',
      excerptFa:
        'بررسی ساختار دستورالعمل‌های بهینه برای مدل استدلالی DeepSeek در مقایسه با Claude و ChatGPT به همراه الگوهای آماده کدنویسی.',
      excerptEn:
        'Discover how to structure prompts specifically for DeepSeek reasoning models compared to Claude 3.5 Sonnet and ChatGPT.',
      categoryFa: 'هوش مصنوعی و کدنویسی',
      categoryEn: 'AI & Software Engineering',
      authorName: 'امیرحسین مرادی',
      publishedAt: '۱۴۰۵/۰۷/۲۶',
      readTimeMinutes: 5,
      coverImageUrl: cover2,
      metaDescription:
        'مقایسه کاربردی پرامپت‌نویسی برای مدل DeepSeek، Claude و ChatGPT در برنامه‌نویسی و تحلیل سیستم‌های نرم‌افزاری.',
      metaKeywords: [
        'DeepSeek',
        'پرامپت برنامه‌نویسی',
        'Claude 3.5',
        'ChatGPT',
        'زنجیره پرامپت',
      ],
      contentHtmlFa: `<h2>ویژگی منحصربه‌فرد مدل DeepSeek در تحلیل منطقی</h2>
<p>مدل <strong>DeepSeek</strong> زمانی بهترین خروجی را ارائه می‌دهد که هدف نهایی، محدودیت‌های معماری و فرمت خروجی به صورت ساختاریافته و بدون ابهام بیان شوند.</p>
<h2>چگونه مقصد (Target AI) را در استودیو پرامپت انتخاب کنیم؟</h2>
<p>در نوار ابزار پایین استودیو پرامپت، کافی است گزینه <strong>مقصد: DeepSeek</strong> را انتخاب کنید تا ساختار پرامپت بر اساس الگوهای استدلالی گام‌به‌گام تنظیم گردد.</p>
<ul>
  <li>تعریف دقیق ورودی و خروجی تابع یا ماژول</li>
  <li>استفاده از قابلیت زنجیره پروژه (Project Threads) برای توسعه مرحله‌به‌مرحله بک‌اند و فرانت‌اند</li>
</ul>`,
      contentHtmlEn: `<h2>Optimizing Prompts for DeepSeek Reasoning</h2>
<p>DeepSeek excels when given crisp architectural constraints and clear input/output contracts rather than verbose roleplay preambles.</p>
<h2>Selecting DeepSeek as Your Target AI</h2>
<p>Select <strong>Target: DeepSeek</strong> in the Promptron composer toolbar to automatically format constraints for reasoning-first execution.</p>`,
      comments: [],
    },
    {
      id: 'art-103',
      slug: 'automated-excel-financial-dashboards-with-ai',
      titleFa:
        'ساخت داشبوردهای مالی خودکار در اکسل و گوگل شیت با پرامپت‌های تعاملی (مدل ۲)',
      titleEn:
        'Building Automated Excel & Google Sheets Financial Dashboards with Interactive Prompts',
      excerptFa:
        'آموزش گام‌به‌گام استفاده از مدل تعاملی برای تولید فرمول‌های ترکیبی XLOOKUP، محاسبه سود و زیان ماهانه و نمودارهای مدیریتی.',
      excerptEn:
        'Step-by-step guide to generating copy-ready XLOOKUP formulas, P&L tables, and executive charts using Model 2 Interactive prompts.',
      categoryFa: 'اکسل و هوش مصنوعی مالی',
      categoryEn: 'Excel & Financial AI',
      authorName: 'سارا محمدی',
      publishedAt: '۱۴۰۵/۰۷/۲۴',
      readTimeMinutes: 4,
      coverImageUrl: cover3,
      metaDescription:
        'آموزش ساخت فرمول‌های پیشرفته اکسل و گوگل شیت و داشبورد سود و زیان ماهانه با استفاده از مدل تعاملی پرامپترون.',
      metaKeywords: [
        'فرمول‌نویسی اکسل با هوش مصنوعی',
        'داشبورد مالی اکسل',
        'پرامپت اکسل',
        'XLOOKUP',
      ],
      contentHtmlFa: `<h2>تبدیل نیازهای حسابداری به فرمول‌های آماده کپی</h2>
<p>با استفاده از <strong>مدل ۲ (تعاملی)</strong> در پرامپترون، سیستم پیش از تولید پرامپت نهایی از شما می‌پرسد که خروجی را برای Microsoft Excel می‌خواهید یا Google Sheets و چه سطحی از نمودار مدنظر شماست.</p>
<h2>مزایای ادغام پاسخ‌های کاربر در پرامپت نهایی</h2>
<p>ترکیب خواسته اولیه شما با پاسخ‌های دقیق به سوالات سیستم باعث می‌شود فرمول خروجی بدون خطای سینتکس و دقیقاً منطبق بر ستون‌های جدول شما تولید شود.</p>`,
      contentHtmlEn: `<h2>Turning Financial Goals into Copy-Ready Formulas</h2>
<p>Using Model 2 (Interactive), Promptron asks targeted questions about your spreadsheet platform and chart requirements before synthesizing the final prompt.</p>`,
      comments: [],
    },
  ];
}

/**
 * Creates or updates a Blog Article from the Admin CMS Editor
 */
export function saveOrUpdateBlogArticle(
  db: SaasDatabaseState,
  input: {
    id?: string;
    slug: string;
    titleFa: string;
    titleEn?: string;
    excerptFa: string;
    excerptEn?: string;
    contentHtmlFa: string;
    contentHtmlEn?: string;
    coverImageUrl?: string;
    categoryFa?: string;
    categoryEn?: string;
    authorName?: string;
    metaDescription: string;
    metaKeywords: string[] | string;
  }
): {
  success: boolean;
  updatedDb?: SaasDatabaseState;
  article?: BlogArticle;
  errorFa?: string;
  errorEn?: string;
} {
  const titleFa = input.titleFa.trim();
  const contentHtmlFa = input.contentHtmlFa.trim();
  const slug = normalizeArticleSlug(input.slug || titleFa);

  if (!titleFa || !contentHtmlFa) {
    return {
      success: false,
      errorFa: 'لطفاً عنوان مقاله و محتوای اصلی مقاله را وارد نمایید.',
      errorEn: 'Please provide both the article title and body content.',
    };
  }

  const duplicateSlug = (db.articles || []).find(
    (a) => a.slug.toLowerCase() === slug.toLowerCase() && a.id !== input.id
  );
  if (duplicateSlug) {
    return {
      success: false,
      errorFa: `نامک (Slug) «${slug}» قبلاً برای مقاله دیگری استفاده شده است. لطفاً نامک یکتا انتخاب کنید.`,
      errorEn: `The slug "${slug}" is already in use by another article.`,
    };
  }

  const keywordsArray = Array.isArray(input.metaKeywords)
    ? input.metaKeywords.map((k) => k.trim()).filter(Boolean)
    : String(input.metaKeywords || '')
        .split(/[,،]+/)
        .map((k) => k.trim())
        .filter(Boolean);

  const excerptFa =
    input.excerptFa.trim() ||
    contentHtmlFa
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 160);

  const metaDescription =
    input.metaDescription.trim() || excerptFa.slice(0, 155);

  const defaultCover = createBlogCoverSvgDataUrl({
    kicker: (input.categoryEn || 'PROMPTRON BLOG').toUpperCase(),
    title: (input.titleEn || titleFa).slice(0, 34),
    primaryColor: '#1A73E8',
    secondaryColor: '#34A853',
  });

  const existing = input.id
    ? (db.articles || []).find((a) => a.id === input.id)
    : undefined;

  const nowStr = new Date().toLocaleDateString('fa-IR');
  const wordCount = contentHtmlFa.replace(/<[^>]+>/g, ' ').split(/\s+/).length;
  const readTimeMinutes = Math.max(2, Math.ceil(wordCount / 120));

  const savedArticle: BlogArticle = {
    id: existing ? existing.id : `art-${Date.now()}`,
    slug,
    titleFa,
    titleEn: (input.titleEn || '').trim() || titleFa,
    excerptFa,
    excerptEn: (input.excerptEn || '').trim() || excerptFa,
    contentHtmlFa,
    contentHtmlEn: (input.contentHtmlEn || '').trim() || contentHtmlFa,
    coverImageUrl: (input.coverImageUrl || '').trim() || existing?.coverImageUrl || defaultCover,
    categoryFa: (input.categoryFa || '').trim() || 'آموزش مهندسی پرامپت',
    categoryEn: (input.categoryEn || '').trim() || 'Prompt Engineering',
    authorName:
      (input.authorName || '').trim() ||
      existing?.authorName ||
      db.settings.bankAccountHolderFa ||
      'امیرحسین مرادی',
    publishedAt: existing ? existing.publishedAt : nowStr,
    readTimeMinutes,
    metaDescription,
    metaKeywords:
      keywordsArray.length > 0
        ? keywordsArray
        : ['مهندسی پرامپت', 'هوش مصنوعی', 'Promptron'],
    comments: existing ? existing.comments : [],
  };

  const nextArticles = existing
    ? (db.articles || []).map((a) =>
        a.id === existing.id ? savedArticle : a
      )
    : [savedArticle, ...(db.articles || [])];

  return {
    success: true,
    updatedDb: {
      ...db,
      articles: nextArticles,
    },
    article: savedArticle,
  };
}

export function deleteBlogArticleByAdmin(
  db: SaasDatabaseState,
  articleId: string
): SaasDatabaseState {
  return {
    ...db,
    articles: (db.articles || []).filter((a) => a.id !== articleId),
  };
}

/**
 * Adds a comment from an authenticated user to a blog article
 */
export function addBlogComment(
  db: SaasDatabaseState,
  params: {
    articleIdOrSlug: string;
    user: SaasUser | null;
    content: string;
  }
): {
  success: boolean;
  updatedDb?: SaasDatabaseState;
  comment?: BlogComment;
  errorFa?: string;
  errorEn?: string;
} {
  if (!params.user) {
    return {
      success: false,
      errorFa: 'برای ثبت نظر در مقالات، لطفاً ابتدا وارد حساب کاربری خود شوید.',
      errorEn: 'Please sign in to post a comment.',
    };
  }

  const text = params.content.trim();
  if (!text || text.length < 3) {
    return {
      success: false,
      errorFa: 'متن نظر باید حداقل ۳ کاراکتر باشد.',
      errorEn: 'Comment must be at least 3 characters long.',
    };
  }

  const targetArticle = (db.articles || []).find(
    (a) =>
      a.id === params.articleIdOrSlug ||
      a.slug.toLowerCase() === params.articleIdOrSlug.toLowerCase()
  );

  if (!targetArticle) {
    return {
      success: false,
      errorFa: 'مقاله موردنظر یافت نشد.',
      errorEn: 'Article not found.',
    };
  }

  const nowStr = new Date().toLocaleDateString('fa-IR');
  const newComment: BlogComment = {
    id: `cmt-${Date.now()}`,
    articleId: targetArticle.id,
    userId: params.user.id,
    userFullName: params.user.fullName,
    userRole: params.user.role,
    content: text,
    createdAt: nowStr,
  };

  const nextArticles = (db.articles || []).map((a) =>
    a.id === targetArticle.id
      ? { ...a, comments: [...a.comments, newComment] }
      : a
  );

  return {
    success: true,
    updatedDb: {
      ...db,
      articles: nextArticles,
    },
    comment: newComment,
  };
}

/**
 * Builds dynamic SEO metadata & Schema.org Article JSON-LD for `/blog` and `/blog/[slug]`
 */
export function buildArticleSeoMetadata(
  article: BlogArticle,
  uiLang: 'fa' | 'en',
  origin = 'https://promptron.ir'
): {
  title: string;
  description: string;
  keywords: string;
  canonicalUrl: string;
  jsonLd: Record<string, unknown>;
} {
  const isFa = uiLang === 'fa';
  const rawTitle = isFa ? article.titleFa : article.titleEn || article.titleFa;
  const title = `${rawTitle} | وبلاگ Promptron`;
  const description =
    article.metaDescription ||
    (isFa ? article.excerptFa : article.excerptEn || article.excerptFa);
  const keywords = (article.metaKeywords || []).join(', ');
  const cleanOrigin = origin.replace(/\/+$/, '');
  const canonicalUrl = `${cleanOrigin}/blog/${article.slug}`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: rawTitle,
    description,
    keywords,
    author: {
      '@type': 'Person',
      name: article.authorName,
    },
    publisher: {
      '@type': 'Organization',
      name: 'Promptron',
      url: 'https://promptron.ir',
    },
    datePublished: article.publishedAt,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': canonicalUrl,
    },
  };

  return {
    title,
    description,
    keywords,
    canonicalUrl,
    jsonLd,
  };
}


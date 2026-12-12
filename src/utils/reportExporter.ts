import ExcelJS from 'exceljs';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx';
import {
  AdminAuditLogEntry,
  PaymentOrder,
  SaasDatabaseState,
  SaasUser,
  SupportTicket,
} from './saasStore';
import { GeneratedPromptItem } from './promptEngine';
import { ApiErrorLogEntry } from '../services/PromptGeneratorService';

// ============================================================================
// 1. EXACT GREGORIAN <-> JALALI CALENDAR & DATE/TIME SNAPSHOT UTILITIES
// ============================================================================

export const JALALI_MONTH_NAMES_FA = [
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
] as const;

export const JALALI_MONTH_NAMES_EN = [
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
] as const;

export const GREGORIAN_MONTH_NAMES_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export const WEEKDAY_NAMES_FA = [
  'یکشنبه',
  'دوشنبه',
  'سه‌شنبه',
  'چهارشنبه',
  'پنجشنبه',
  'جمعه',
  'شنبه',
] as const;

export const WEEKDAY_NAMES_EN = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export function toPersianDigits(input: string | number): string {
  const digits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  return String(input).replace(/\d/g, (d) => digits[Number(d)]);
}

export function toAsciiDigits(input: string): string {
  const map: Record<string, string> = {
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
    '٠': '0',
    '١': '1',
    '٢': '2',
    '٣': '3',
    '٤': '4',
    '٥': '5',
    '٦': '6',
    '٧': '7',
    '٨': '8',
    '٩': '9',
  };
  return String(input || '').replace(/[۰-۹٠-٩]/g, (ch) => map[ch] || ch);
}

/**
 * Exact Gregorian -> Jalali conversion (Borkowski / Jalaali standard algorithm)
 */
export function gregorianToJalali(
  gyInput: number,
  gmInput: number,
  gdInput: number
): { jy: number; jm: number; jd: number } {
  let gy = gyInput;
  const gm = gmInput;
  const gd = gdInput;
  const gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  let jy: number;
  if (gy > 1600) {
    jy = 979;
    gy -= 1600;
  } else {
    jy = 0;
    gy -= 621;
  }
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days =
    365 * gy +
    Math.floor((gy2 + 3) / 4) -
    Math.floor((gy2 + 99) / 100) +
    Math.floor((gy2 + 399) / 400) -
    80 +
    gd +
    gdm[gm - 1];
  jy += 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    jy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  const jm =
    days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
  const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
  return { jy, jm, jd };
}

/**
 * Exact Jalali -> Gregorian conversion
 */
export function jalaliToGregorian(
  jyInput: number,
  jmInput: number,
  jdInput: number
): { gy: number; gm: number; gd: number } {
  let jy = jyInput;
  const jm = jmInput;
  const jd = jdInput;
  let gy: number;
  if (jy > 979) {
    gy = 1600;
    jy -= 979;
  } else {
    gy = 621;
  }
  let days =
    365 * jy +
    Math.floor(jy / 33) * 8 +
    Math.floor(((jy % 33) + 3) / 4) +
    78 +
    jd +
    (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
  gy += 400 * Math.floor(days / 146097);
  days %= 146097;
  if (days > 36524) {
    gy += 100 * Math.floor(--days / 36524);
    days %= 36524;
    if (days >= 365) days++;
  }
  gy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    gy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  let gd = days + 1;
  const salA = [
    0,
    31,
    (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0 ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];
  let gm = 1;
  while (gm <= 12 && gd > salA[gm]) {
    gd -= salA[gm];
    gm++;
  }
  return { gy, gm, gd };
}

export function isJalaliLeapYear(jy: number): boolean {
  const g1 = jalaliToGregorian(jy, 12, 30);
  const back = gregorianToJalali(g1.gy, g1.gm, g1.gd);
  return back.jy === jy && back.jm === 12 && back.jd === 30;
}

export function getExactJalaliMonthLength(jy: number, jm: number): number {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isJalaliLeapYear(jy) ? 30 : 29;
}

export function getExactGregorianMonthLength(gy: number, gm: number): number {
  return new Date(gy, gm, 0).getDate();
}

/**
 * Weekday offset for Persian calendar grid (Saturday = 0 .. Friday = 6)
 */
export function getJalaliMonthStartOffset(jy: number, jm: number): number {
  const { gy, gm, gd } = jalaliToGregorian(jy, jm, 1);
  const jsDay = new Date(gy, gm - 1, gd).getDay(); // 0=Sun..6=Sat
  return (jsDay + 1) % 7; // 0=Sat, 1=Sun, ..., 6=Fri
}

/**
 * Weekday offset for Gregorian calendar grid (Sunday = 0 .. Saturday = 6)
 */
export function getGregorianMonthStartOffset(gy: number, gm: number): number {
  return new Date(gy, gm - 1, 1).getDay();
}

export interface DateTimeSnapshot {
  date: Date;
  iso: string;
  formatted: string;
  formattedWithWeekday: string;
  weekdayName: string;
  jy: number;
  jm: number;
  jd: number;
  gy: number;
  gm: number;
  gd: number;
  hour: number;
  minute: number;
}

export function formatDateTimeDisplay(
  date: Date,
  uiLang: 'fa' | 'en',
  includeWeekday: boolean = true
): string {
  const isFa = uiLang === 'fa';
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const weekday = isFa
    ? WEEKDAY_NAMES_FA[date.getDay()]
    : WEEKDAY_NAMES_EN[date.getDay()];

  if (isFa) {
    const { jy, jm, jd } = gregorianToJalali(
      date.getFullYear(),
      date.getMonth() + 1,
      date.getDate()
    );
    const datePart = `${jy}/${String(jm).padStart(2, '0')}/${String(jd).padStart(2, '0')}`;
    const raw = includeWeekday
      ? `${weekday} ${datePart} - ${hh}:${mm}`
      : `${datePart} - ${hh}:${mm}`;
    return toPersianDigits(raw);
  }

  const gy = date.getFullYear();
  const gm = String(date.getMonth() + 1).padStart(2, '0');
  const gd = String(date.getDate()).padStart(2, '0');
  return includeWeekday
    ? `${weekday}, ${gy}-${gm}-${gd} ${hh}:${mm}`
    : `${gy}-${gm}-${gd} ${hh}:${mm}`;
}

export function getCurrentDateTimeSnapshot(
  uiLang: 'fa' | 'en',
  now: Date = new Date()
): DateTimeSnapshot {
  const gy = now.getFullYear();
  const gm = now.getMonth() + 1;
  const gd = now.getDate();
  const { jy, jm, jd } = gregorianToJalali(gy, gm, gd);
  const weekdayName =
    uiLang === 'fa'
      ? WEEKDAY_NAMES_FA[now.getDay()]
      : WEEKDAY_NAMES_EN[now.getDay()];

  return {
    date: now,
    iso: now.toISOString(),
    formatted: formatDateTimeDisplay(now, uiLang, false),
    formattedWithWeekday: formatDateTimeDisplay(now, uiLang, true),
    weekdayName,
    jy,
    jm,
    jd,
    gy,
    gm,
    gd,
    hour: now.getHours(),
    minute: now.getMinutes(),
  };
}

/**
 * Parses ISO timestamps, Gregorian YYYY-MM-DD / YYYY/MM/DD (with optional HH:mm),
 * or Jalali 13xx/14xx YYYY/MM/DD (Persian or ASCII digits, optional HH:mm) into ms epoch.
 */
export function parseAnyDateToTimestamp(raw?: string | null): number | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = toAsciiDigits(raw).trim();
  if (!trimmed) return null;

  // ISO 8601 full timestamp (e.g. 2026-12-10T05:45:00.000Z)
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) {
    const ts = Date.parse(trimmed);
    return Number.isNaN(ts) ? null : ts;
  }

  // Extract YYYY/MM/DD or YYYY-MM-DD and optional HH:mm
  const dateMatch = trimmed.match(/(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
  if (dateMatch) {
    const y = Number(dateMatch[1]);
    const m = Number(dateMatch[2]);
    const d = Number(dateMatch[3]);
    const timeMatch = trimmed.match(/(\d{1,2}):(\d{2})/);
    const hh = timeMatch ? Math.min(23, Math.max(0, Number(timeMatch[1]))) : 12;
    const mm = timeMatch ? Math.min(59, Math.max(0, Number(timeMatch[2]))) : 0;

    if (y >= 1300 && y <= 1550) {
      const g = jalaliToGregorian(y, m, d);
      return new Date(g.gy, g.gm - 1, g.gd, hh, mm, 0, 0).getTime();
    }
    if (y >= 1970 && y <= 2150) {
      return new Date(y, m - 1, d, hh, mm, 0, 0).getTime();
    }
  }

  const parsed = Date.parse(trimmed);
  return Number.isNaN(parsed) ? null : parsed;
}

export type ReportDatePreset =
  | 'today'
  | 'last7'
  | 'last30'
  | 'thisMonth'
  | 'all';

export function computeDatePresetRange(
  preset: ReportDatePreset,
  now: Date = new Date(),
  uiLang: 'fa' | 'en' = 'fa'
): {
  fromIso: string;
  toIso: string;
  fromLabel: string;
  toLabel: string;
} {
  const end = new Date(now.getTime());
  const toLabel = formatDateTimeDisplay(end, uiLang, true);
  const toIso = end.toISOString();

  if (preset === 'all') {
    return {
      fromIso: '',
      toIso,
      fromLabel: uiLang === 'fa' ? 'ابتدای فعالیت سامانه' : 'All Time Start',
      toLabel,
    };
  }

  let start = new Date(end.getTime());
  if (preset === 'today') {
    start.setHours(0, 0, 0, 0);
  } else if (preset === 'last7') {
    start = new Date(end.getTime() - 6 * 24 * 60 * 60 * 1000);
    start.setHours(0, 0, 0, 0);
  } else if (preset === 'last30') {
    start = new Date(end.getTime() - 29 * 24 * 60 * 60 * 1000);
    start.setHours(0, 0, 0, 0);
  } else if (preset === 'thisMonth') {
    if (uiLang === 'fa') {
      const jNow = gregorianToJalali(
        end.getFullYear(),
        end.getMonth() + 1,
        end.getDate()
      );
      const gStart = jalaliToGregorian(jNow.jy, jNow.jm, 1);
      start = new Date(gStart.gy, gStart.gm - 1, gStart.gd, 0, 0, 0, 0);
    } else {
      start = new Date(end.getFullYear(), end.getMonth(), 1, 0, 0, 0, 0);
    }
  }

  return {
    fromIso: start.toISOString(),
    toIso,
    fromLabel: formatDateTimeDisplay(start, uiLang, true),
    toLabel,
  };
}

// ============================================================================
// 2. MULTI-DOMAIN ENTERPRISE REPORT DATASET BUILDER (6 DOMAINS)
// ============================================================================

export type ReportDomainId =
  | 'overview'
  | 'users'
  | 'orders'
  | 'prompts'
  | 'tickets'
  | 'logs';

export interface ReportFilterConfig {
  domain: ReportDomainId;
  fromIso?: string;
  toIso?: string;
  fromLabel?: string;
  toLabel?: string;
  preset?: ReportDatePreset;
  statusFilter: string;
  packageOrTierFilter: string;
  searchKeyword: string;
  customTitle?: string;
  teamSubtitle?: string;
  executiveNote?: string;
  uiLang: 'fa' | 'en';
  generatedAt?: Date;
  generatedBy?: string;
}

export interface ReportKpiItem {
  id: string;
  label: string;
  value: string;
  subtext?: string;
  tone: 'blue' | 'emerald' | 'amber' | 'rose' | 'slate';
}

export interface ReportTableColumn {
  key: string;
  header: string;
  align?: 'start' | 'center' | 'end';
  numeric?: boolean;
  widthWeight?: number;
}

export interface ReportTableSection {
  id: string;
  title: string;
  sheetName: string;
  columns: ReportTableColumn[];
  rows: Record<string, string | number>[];
}

export interface EnterpriseReportDataset {
  domain: ReportDomainId;
  uiLang: 'fa' | 'en';
  isRtl: boolean;
  brandTitle: string;
  teamSubtitle: string;
  reportTitle: string;
  generatedAtIso: string;
  generatedAtDisplay: string;
  generatedBy: string;
  dateRangeSummary: string;
  activeFiltersSummary: string;
  executiveSummaryText: string;
  kpis: ReportKpiItem[];
  sections: ReportTableSection[];
  totalMatchedRecords: number;
}

const DOMAIN_TITLES: Record<ReportDomainId, { fa: string; en: string }> = {
  overview: {
    fa: 'گزارش جامع مدیریتی و خلاصه عملکرد پلتفرم',
    en: 'Executive Overview & Platform Summary Report',
  },
  users: {
    fa: 'گزارش کاربران، اعتبار توکن و اشتراک‌های فعال',
    en: 'Users, Token Balances & Active Plans Report',
  },
  orders: {
    fa: 'گزارش مالی، فیش‌های واریزی و درآمد تاییدشده',
    en: 'Payments, Receipts & Revenue Report',
  },
  prompts: {
    fa: 'گزارش مصرف پرامپت‌ها و فعالیت موتور هوش مصنوعی',
    en: 'Prompt Usage & AI Engine Activity Report',
  },
  tickets: {
    fa: 'گزارش تیکت‌های پشتیبانی و وضعیت پاسخگویی',
    en: 'Support Tickets & Operations Report',
  },
  logs: {
    fa: 'گزارش رویدادهای ممیزی، امنیت و لاگ سیستم',
    en: 'System Logs, Audit Trail & Security Events Report',
  },
};

export function getDomainLabel(
  domain: ReportDomainId,
  uiLang: 'fa' | 'en'
): string {
  return uiLang === 'fa' ? DOMAIN_TITLES[domain].fa : DOMAIN_TITLES[domain].en;
}

function fmtNum(n: number, uiLang: 'fa' | 'en'): string {
  return uiLang === 'fa'
    ? Math.round(n).toLocaleString('fa-IR')
    : Math.round(n).toLocaleString('en-US');
}

function translateOrderStatus(status: PaymentOrder['status'], isFa: boolean) {
  if (status === 'approved') return isFa ? 'تایید شده' : 'Approved';
  if (status === 'rejected') return isFa ? 'رد شده' : 'Rejected';
  return isFa ? 'در انتظار تایید' : 'Pending';
}

function translateTicketStatus(status: SupportTicket['status'], isFa: boolean) {
  if (status === 'open') return isFa ? 'باز / جدید' : 'Open';
  if (status === 'admin_replied')
    return isFa ? 'پاسخ ادمین' : 'Admin Replied';
  if (status === 'in_progress') return isFa ? 'در حال بررسی' : 'In Progress';
  return isFa ? 'بسته شده' : 'Closed';
}

function translatePromptMode(mode: GeneratedPromptItem['mode'], isFa: boolean) {
  if (mode === 'fast') return isFa ? 'سریع (۱ توکن)' : 'Fast (1 Token)';
  if (mode === 'interactive')
    return isFa ? 'تعاملی (۳ توکن)' : 'Interactive (3 Tokens)';
  return isFa ? 'پیشرفته / ایجنت (۸ توکن)' : 'Advanced / Agentic (8 Tokens)';
}

export function buildEnterpriseReportDataset(params: {
  db: SaasDatabaseState;
  allPrompts: { user: SaasUser | null; prompt: GeneratedPromptItem }[];
  apiErrorLogs?: ApiErrorLogEntry[];
  auditLogs?: AdminAuditLogEntry[];
  filter: ReportFilterConfig;
}): EnterpriseReportDataset {
  const { db, allPrompts, filter } = params;
  const isFa = filter.uiLang === 'fa';
  const generatedAt = filter.generatedAt || new Date();
  const generatedAtDisplay = formatDateTimeDisplay(
    generatedAt,
    filter.uiLang,
    true
  );

  const fromTs = filter.fromIso ? parseAnyDateToTimestamp(filter.fromIso) : null;
  const toTs = filter.toIso ? parseAnyDateToTimestamp(filter.toIso) : null;
  const kw = (filter.searchKeyword || '').trim().toLowerCase();
  const pkgOrTier = (filter.packageOrTierFilter || 'all').trim().toLowerCase();
  const statusFilter = (filter.statusFilter || 'all').trim().toLowerCase();

  const matchesTime = (primary?: string, fallback?: string): boolean => {
    if (fromTs === null && toTs === null) return true;
    const ts =
      parseAnyDateToTimestamp(primary) ?? parseAnyDateToTimestamp(fallback);
    if (ts === null) return true; // Keep legacy records lacking parseable dates when unbounded or lenient
    if (fromTs !== null && ts < fromTs) return false;
    if (toTs !== null && ts > toTs) return false;
    return true;
  };

  const matchesSearch = (fields: Array<string | number | undefined>): boolean => {
    if (!kw) return true;
    return fields.some((f) => String(f ?? '').toLowerCase().includes(kw));
  };

  // Filter Users
  const filteredUsers = db.users.filter((u) => {
    if (!matchesTime(u.lastLoginAt, u.createdAt)) return false;
    if (
      (filter.domain === 'users' || filter.domain === 'overview') &&
      statusFilter !== 'all' &&
      (statusFilter === 'active' || statusFilter === 'banned') &&
      u.status !== statusFilter
    ) {
      return false;
    }
    if (
      filter.domain === 'users' &&
      pkgOrTier !== 'all' &&
      !u.activePackageTitleFa.toLowerCase().includes(pkgOrTier) &&
      !u.activePackageTitleEn.toLowerCase().includes(pkgOrTier)
    ) {
      return false;
    }
    return matchesSearch([
      u.id,
      u.fullName,
      u.username,
      u.email,
      u.mobile,
      u.activePackageTitleFa,
      u.activePackageTitleEn,
      u.authProvider,
    ]);
  });

  // Filter Orders
  const filteredOrders = db.orders.filter((o) => {
    if (!matchesTime(o.createdAtIso || o.paymentDateTime, o.createdAt)) {
      return false;
    }
    if (
      (filter.domain === 'orders' || filter.domain === 'overview') &&
      statusFilter !== 'all' &&
      (statusFilter === 'pending' ||
        statusFilter === 'approved' ||
        statusFilter === 'rejected') &&
      o.status !== statusFilter
    ) {
      return false;
    }
    if (
      (filter.domain === 'orders' || filter.domain === 'overview') &&
      pkgOrTier !== 'all' &&
      o.packageId.toLowerCase() !== pkgOrTier &&
      !o.packageTitleFa.toLowerCase().includes(pkgOrTier) &&
      !o.packageTitleEn.toLowerCase().includes(pkgOrTier)
    ) {
      return false;
    }
    return matchesSearch([
      o.id,
      o.userFullName,
      o.userEmail,
      o.userMobile,
      o.depositorName,
      o.trackingCode,
      o.packageTitleFa,
      o.packageTitleEn,
      o.reviewedBy,
    ]);
  });

  // Filter Prompts
  const filteredPrompts = allPrompts.filter(({ user, prompt }) => {
    if (!matchesTime(prompt.createdAt)) return false;
    if (
      filter.domain === 'prompts' &&
      statusFilter !== 'all' &&
      statusFilter !== prompt.outputLanguage.toLowerCase() &&
      statusFilter !== (prompt.parentPromptId ? 'chained' : 'standalone')
    ) {
      return false;
    }
    if (
      (filter.domain === 'prompts' || filter.domain === 'overview') &&
      pkgOrTier !== 'all' &&
      (pkgOrTier === 'fast' ||
        pkgOrTier === 'interactive' ||
        pkgOrTier === 'advanced') &&
      prompt.mode !== pkgOrTier
    ) {
      return false;
    }
    return matchesSearch([
      prompt.id,
      prompt.title,
      prompt.userInput,
      prompt.category,
      prompt.customDomain,
      prompt.targetAI,
      prompt.mode,
      user?.fullName,
      user?.username,
    ]);
  });

  // Filter Tickets
  const filteredTickets = db.tickets.filter((t) => {
    if (!matchesTime(t.updatedAt, t.createdAt)) return false;
    if (
      (filter.domain === 'tickets' || filter.domain === 'overview') &&
      statusFilter !== 'all' &&
      ['open', 'admin_replied', 'in_progress', 'closed'].includes(statusFilter) &&
      t.status !== statusFilter
    ) {
      return false;
    }
    return matchesSearch([
      t.id,
      t.title,
      t.userFullName,
      t.userEmail,
      t.department,
      t.priority,
      t.status,
    ]);
  });

  // Combine Audit Logs + API Error Logs
  const combinedAuditLogs: AdminAuditLogEntry[] =
    params.auditLogs ?? db.auditLogs ?? [];
  const combinedApiErrorLogs: ApiErrorLogEntry[] = params.apiErrorLogs ?? [];

  interface UnifiedLogRow {
    id: string;
    source: 'audit' | 'api_error';
    severity: string;
    actor: string;
    event: string;
    details: string;
    timestamp: string;
    timestampIso?: string;
  }

  const unifiedLogs: UnifiedLogRow[] = [
    ...combinedAuditLogs.map((a) => ({
      id: a.id,
      source: 'audit' as const,
      severity: isFa ? 'ممیزی مدیریت' : 'Admin Audit',
      actor: a.actorName,
      event: a.action,
      details: isFa ? a.summaryFa : a.summaryEn,
      timestamp: a.createdAtIso
        ? formatDateTimeDisplay(new Date(a.createdAtIso), filter.uiLang, false)
        : a.createdAt,
      timestampIso: a.createdAtIso,
    })),
    ...combinedApiErrorLogs.map((e) => ({
      id: e.id,
      source: 'api_error' as const,
      severity: `${e.statusCode} Error`,
      actor: e.customerId || 'system',
      event: `${e.endpoint} (${e.routedModel})`,
      details: e.errorMessage,
      timestamp: e.timestamp,
      timestampIso: e.timestamp,
    })),
  ].filter((row) => {
    if (!matchesTime(row.timestampIso, row.timestamp)) return false;
    if (
      filter.domain === 'logs' &&
      statusFilter !== 'all' &&
      statusFilter !== row.source
    ) {
      return false;
    }
    return matchesSearch([
      row.id,
      row.severity,
      row.actor,
      row.event,
      row.details,
    ]);
  });

  // Aggregate key metrics
  const approvedOrders = filteredOrders.filter((o) => o.status === 'approved');
  const pendingOrders = filteredOrders.filter((o) => o.status === 'pending');
  const rejectedOrders = filteredOrders.filter((o) => o.status === 'rejected');
  const approvedRevenue = approvedOrders.reduce(
    (sum, o) => sum + (Number(o.amountToman) || 0),
    0
  );
  const totalUserTokens = filteredUsers.reduce(
    (sum, u) => sum + (Number(u.tokens) || 0),
    0
  );
  const activeUsersCount = filteredUsers.filter(
    (u) => u.status === 'active'
  ).length;
  const openTicketsCount = filteredTickets.filter(
    (t) => t.status === 'open' || t.status === 'in_progress'
  ).length;
  const estimatedPromptTokens = filteredPrompts.reduce((sum, { prompt }) => {
    const cost =
      prompt.mode === 'advanced' ? 8 : prompt.mode === 'interactive' ? 3 : 1;
    return sum + cost;
  }, 0);

  // Build Table Sections
  const ordersSection: ReportTableSection = {
    id: 'orders',
    title: isFa
      ? 'تراکنش‌های مالی و فیش‌های واریزی'
      : 'Payments, Receipts & Revenue',
    sheetName: isFa ? 'تراکنش‌ها و درآمد' : 'Payments & Revenue',
    columns: [
      { key: 'id', header: isFa ? 'شناسه سفارش' : 'Order ID', widthWeight: 1.1 },
      { key: 'customer', header: isFa ? 'مشتری' : 'Customer', widthWeight: 1.5 },
      { key: 'package', header: isFa ? 'بسته اعتباری' : 'Package', widthWeight: 1.8 },
      {
        key: 'tokens',
        header: isFa ? 'توکن' : 'Tokens',
        align: 'center',
        numeric: true,
        widthWeight: 0.8,
      },
      {
        key: 'amountToman',
        header: isFa ? 'مبلغ (تومان)' : 'Amount (Toman)',
        align: 'end',
        numeric: true,
        widthWeight: 1.3,
      },
      {
        key: 'trackingCode',
        header: isFa ? 'کد پیگیری' : 'Tracking Ref',
        widthWeight: 1.3,
      },
      { key: 'status', header: isFa ? 'وضعیت' : 'Status', widthWeight: 1.1 },
      {
        key: 'reviewedBy',
        header: isFa ? 'بررسی‌کننده' : 'Reviewed By',
        widthWeight: 1.1,
      },
      { key: 'date', header: isFa ? 'تاریخ ثبت' : 'Date', widthWeight: 1.4 },
    ],
    rows: filteredOrders.map((o) => ({
      id: o.id,
      customer: `${o.userFullName} (${o.userMobile || o.userEmail})`,
      package: isFa ? o.packageTitleFa : o.packageTitleEn,
      tokens: o.tokens,
      amountToman: o.amountToman,
      trackingCode: o.trackingCode,
      status: translateOrderStatus(o.status, isFa),
      reviewedBy: o.reviewedBy || (isFa ? 'در انتظار' : 'Pending'),
      date: o.paymentDateTime || o.createdAt,
    })),
  };

  const usersSection: ReportTableSection = {
    id: 'users',
    title: isFa ? 'کاربران و موجودی توکن‌ها' : 'Users & Token Balances',
    sheetName: isFa ? 'کاربران و توکن‌ها' : 'Users & Tokens',
    columns: [
      { key: 'fullName', header: isFa ? 'نام کامل' : 'Full Name', widthWeight: 1.5 },
      { key: 'username', header: isFa ? 'نام کاربری' : 'Username', widthWeight: 1.2 },
      { key: 'email', header: isFa ? 'ایمیل' : 'Email', widthWeight: 1.8 },
      { key: 'provider', header: isFa ? 'ورود' : 'Auth', widthWeight: 0.9 },
      { key: 'plan', header: isFa ? 'بسته فعال' : 'Active Plan', widthWeight: 1.8 },
      {
        key: 'tokens',
        header: isFa ? 'موجودی توکن' : 'Tokens',
        align: 'center',
        numeric: true,
        widthWeight: 0.9,
      },
      {
        key: 'remainingDays',
        header: isFa ? 'روز اعتبار' : 'Days Left',
        align: 'center',
        numeric: true,
        widthWeight: 0.9,
      },
      { key: 'status', header: isFa ? 'وضعیت' : 'Status', widthWeight: 0.9 },
      { key: 'createdAt', header: isFa ? 'عضویت' : 'Joined', widthWeight: 1.1 },
    ],
    rows: filteredUsers.map((u) => ({
      fullName: u.fullName,
      username: `@${u.username}`,
      email: u.email,
      provider: u.authProvider === 'google' ? 'Google' : isFa ? 'محلی' : 'Local',
      plan: isFa ? u.activePackageTitleFa : u.activePackageTitleEn,
      tokens: u.tokens,
      remainingDays: u.remainingDays,
      status:
        u.status === 'active'
          ? isFa
            ? 'فعال'
            : 'Active'
          : isFa
          ? 'مسدود'
          : 'Banned',
      createdAt: u.createdAt,
    })),
  };

  const promptsSection: ReportTableSection = {
    id: 'prompts',
    title: isFa
      ? 'مصرف پرامپت‌ها و فعالیت موتور هوش مصنوعی'
      : 'Prompt Usage & AI Engine Activity',
    sheetName: isFa ? 'مصرف پرامپت و AI' : 'Prompt Usage',
    columns: [
      { key: 'title', header: isFa ? 'عنوان / درخواست' : 'Prompt Title', widthWeight: 2.2 },
      { key: 'user', header: isFa ? 'کاربر' : 'User', widthWeight: 1.3 },
      { key: 'tier', header: isFa ? 'سطح (Tier)' : 'Tier / Mode', widthWeight: 1.4 },
      { key: 'category', header: isFa ? 'دسته‌بندی' : 'Domain', widthWeight: 1.2 },
      { key: 'targetAI', header: isFa ? 'هوش مصنوعی مقصد' : 'Target AI', widthWeight: 1.0 },
      { key: 'lang', header: isFa ? 'زبان خروجی' : 'Language', widthWeight: 0.9 },
      {
        key: 'tokensUsed',
        header: isFa ? 'مصرف توکن' : 'Tokens',
        align: 'center',
        numeric: true,
        widthWeight: 0.8,
      },
      { key: 'createdAt', header: isFa ? 'تاریخ' : 'Date', widthWeight: 1.1 },
    ],
    rows: filteredPrompts.map(({ user, prompt }) => ({
      title: (prompt.title || prompt.userInput || '').slice(0, 72),
      user: user ? `${user.fullName} (@${user.username})` : isFa ? 'مهمان' : 'Guest',
      tier: translatePromptMode(prompt.mode, isFa),
      category: prompt.customDomain || prompt.category,
      targetAI: prompt.targetAI.toUpperCase(),
      lang: prompt.outputLanguage,
      tokensUsed:
        prompt.mode === 'advanced' ? 8 : prompt.mode === 'interactive' ? 3 : 1,
      createdAt: prompt.createdAt,
    })),
  };

  const ticketsSection: ReportTableSection = {
    id: 'tickets',
    title: isFa
      ? 'تیکت‌های پشتیبانی و عملیات'
      : 'Support Tickets & Operations',
    sheetName: isFa ? 'تیکت‌های پشتیبانی' : 'Support Tickets',
    columns: [
      { key: 'id', header: isFa ? 'شناسه' : 'Ticket ID', widthWeight: 1.0 },
      { key: 'title', header: isFa ? 'موضوع تیکت' : 'Subject', widthWeight: 2.2 },
      { key: 'customer', header: isFa ? 'کاربر' : 'Customer', widthWeight: 1.4 },
      { key: 'department', header: isFa ? 'دپارتمان' : 'Department', widthWeight: 1.1 },
      { key: 'priority', header: isFa ? 'اولویت' : 'Priority', widthWeight: 0.9 },
      { key: 'status', header: isFa ? 'وضعیت' : 'Status', widthWeight: 1.1 },
      {
        key: 'messagesCount',
        header: isFa ? 'پیام‌ها' : 'Messages',
        align: 'center',
        numeric: true,
        widthWeight: 0.8,
      },
      { key: 'updatedAt', header: isFa ? 'آخرین بروزرسانی' : 'Updated', widthWeight: 1.1 },
    ],
    rows: filteredTickets.map((t) => ({
      id: t.id,
      title: t.title.slice(0, 72),
      customer: t.userFullName,
      department: t.department,
      priority: t.priority,
      status: translateTicketStatus(t.status, isFa),
      messagesCount: t.messages.length,
      updatedAt: t.updatedAt || t.createdAt,
    })),
  };

  const logsSection: ReportTableSection = {
    id: 'logs',
    title: isFa
      ? 'لاگ‌های ممیزی مدیریت و رویدادهای سیستم'
      : 'Audit Trail & System Error Logs',
    sheetName: isFa ? 'لاگ‌ها و ممیزی' : 'Audit & System Logs',
    columns: [
      { key: 'severity', header: isFa ? 'نوع رویداد' : 'Category', widthWeight: 1.1 },
      { key: 'actor', header: isFa ? 'عامل / کاربر' : 'Actor', widthWeight: 1.2 },
      { key: 'event', header: isFa ? 'عملیات' : 'Action / Endpoint', widthWeight: 1.4 },
      { key: 'details', header: isFa ? 'جزئیات رویداد' : 'Details', widthWeight: 2.6 },
      { key: 'timestamp', header: isFa ? 'زمان ثبت' : 'Timestamp', widthWeight: 1.4 },
    ],
    rows: unifiedLogs.map((l) => ({
      severity: l.severity,
      actor: l.actor,
      event: l.event,
      details: l.details.slice(0, 120),
      timestamp: l.timestamp,
    })),
  };

  // Assemble KPIs & Sections based on selected domain
  let kpis: ReportKpiItem[] = [];
  let sections: ReportTableSection[] = [];

  if (filter.domain === 'overview') {
    kpis = [
      {
        id: 'revenue',
        label: isFa ? 'درآمد تاییدشده' : 'Approved Revenue',
        value: `${fmtNum(approvedRevenue, filter.uiLang)} ${isFa ? 'تومان' : 'Toman'}`,
        subtext: isFa
          ? `${fmtNum(approvedOrders.length, 'fa')} فیش تایید • ${fmtNum(pendingOrders.length, 'fa')} در انتظار`
          : `${approvedOrders.length} approved · ${pendingOrders.length} pending`,
        tone: 'emerald',
      },
      {
        id: 'users',
        label: isFa ? 'کاربران و اعتبار توکن' : 'Users & Token Pool',
        value: fmtNum(filteredUsers.length, filter.uiLang),
        subtext: isFa
          ? `${fmtNum(activeUsersCount, 'fa')} فعال • مجموع ${fmtNum(totalUserTokens, 'fa')} توکن`
          : `${activeUsersCount} active · ${fmtNum(totalUserTokens, 'en')} total tokens`,
        tone: 'blue',
      },
      {
        id: 'prompts',
        label: isFa ? 'پرامپت‌های ساخته‌شده' : 'Prompts Generated',
        value: fmtNum(filteredPrompts.length, filter.uiLang),
        subtext: isFa
          ? `مصرف برآوردی: ${fmtNum(estimatedPromptTokens, 'fa')} توکن`
          : `Est. ${fmtNum(estimatedPromptTokens, 'en')} tokens consumed`,
        tone: 'amber',
      },
      {
        id: 'ops',
        label: isFa ? 'تیکت‌های باز و لاگ‌ها' : 'Open Tickets & Logs',
        value: fmtNum(openTicketsCount, filter.uiLang),
        subtext: isFa
          ? `${fmtNum(filteredTickets.length, 'fa')} کل تیکت • ${fmtNum(unifiedLogs.length, 'fa')} رویداد ثبت‌شده`
          : `${filteredTickets.length} total tickets · ${unifiedLogs.length} events logged`,
        tone: openTicketsCount > 0 ? 'rose' : 'slate',
      },
    ];
    sections = [
      ordersSection,
      usersSection,
      promptsSection,
      ticketsSection,
      logsSection,
    ];
  } else if (filter.domain === 'users') {
    const googleCount = filteredUsers.filter(
      (u) => u.authProvider === 'google'
    ).length;
    kpis = [
      {
        id: 'total-users',
        label: isFa ? 'تعداد کاربران فیلترشده' : 'Filtered Users',
        value: fmtNum(filteredUsers.length, filter.uiLang),
        subtext: isFa
          ? `${fmtNum(googleCount, 'fa')} کاربر Google OAuth`
          : `${googleCount} Google OAuth users`,
        tone: 'blue',
      },
      {
        id: 'active-users',
        label: isFa ? 'حساب‌های فعال' : 'Active Accounts',
        value: fmtNum(activeUsersCount, filter.uiLang),
        subtext: isFa
          ? `${fmtNum(filteredUsers.length - activeUsersCount, 'fa')} حساب مسدود`
          : `${filteredUsers.length - activeUsersCount} suspended`,
        tone: 'emerald',
      },
      {
        id: 'tokens-sum',
        label: isFa ? 'مجموع توکن‌های کاربران' : 'Total User Tokens',
        value: fmtNum(totalUserTokens, filter.uiLang),
        subtext: isFa ? 'موجودی فعال کیف‌پول‌ها' : 'Combined wallet balance',
        tone: 'amber',
      },
      {
        id: 'avg-tokens',
        label: isFa ? 'میانگین توکن هر کاربر' : 'Avg Tokens / User',
        value: fmtNum(
          filteredUsers.length > 0 ? totalUserTokens / filteredUsers.length : 0,
          filter.uiLang
        ),
        tone: 'slate',
      },
    ];
    sections = [usersSection];
  } else if (filter.domain === 'orders') {
    const pendingSum = pendingOrders.reduce(
      (sum, o) => sum + (Number(o.amountToman) || 0),
      0
    );
    kpis = [
      {
        id: 'approved-rev',
        label: isFa ? 'درآمد تاییدشده' : 'Confirmed Revenue',
        value: `${fmtNum(approvedRevenue, filter.uiLang)} ${isFa ? 'تومان' : 'Toman'}`,
        subtext: isFa
          ? `${fmtNum(approvedOrders.length, 'fa')} سفارش تاییدشده`
          : `${approvedOrders.length} approved orders`,
        tone: 'emerald',
      },
      {
        id: 'pending-orders',
        label: isFa ? 'فیش‌های در انتظار بررسی' : 'Pending Receipts',
        value: fmtNum(pendingOrders.length, filter.uiLang),
        subtext: `${fmtNum(pendingSum, filter.uiLang)} ${isFa ? 'تومان' : 'Toman'}`,
        tone: 'amber',
      },
      {
        id: 'rejected-orders',
        label: isFa ? 'فیش‌های ردشده' : 'Rejected Receipts',
        value: fmtNum(rejectedOrders.length, filter.uiLang),
        tone: 'rose',
      },
      {
        id: 'total-orders',
        label: isFa ? 'کل سفارش‌های بازه' : 'Total Filtered Orders',
        value: fmtNum(filteredOrders.length, filter.uiLang),
        tone: 'blue',
      },
    ];
    sections = [ordersSection];
  } else if (filter.domain === 'prompts') {
    const fastCount = filteredPrompts.filter((p) => p.prompt.mode === 'fast').length;
    const interCount = filteredPrompts.filter(
      (p) => p.prompt.mode === 'interactive'
    ).length;
    const advCount = filteredPrompts.filter(
      (p) => p.prompt.mode === 'advanced'
    ).length;
    kpis = [
      {
        id: 'prompts-total',
        label: isFa ? 'کل پرامپت‌های ثبت‌شده' : 'Total Prompts',
        value: fmtNum(filteredPrompts.length, filter.uiLang),
        tone: 'blue',
      },
      {
        id: 'tokens-used',
        label: isFa ? 'توکن مصرف‌شده' : 'Tokens Consumed',
        value: fmtNum(estimatedPromptTokens, filter.uiLang),
        tone: 'amber',
      },
      {
        id: 'tier-split',
        label: isFa ? 'توزیع سطح‌ها (سریع/تعاملی/ایجنت)' : 'Tier Split (T1/T2/T3)',
        value: `${fmtNum(fastCount, filter.uiLang)} / ${fmtNum(interCount, filter.uiLang)} / ${fmtNum(advCount, filter.uiLang)}`,
        tone: 'emerald',
      },
      {
        id: 'chained',
        label: isFa ? 'پرامپت‌های زنجیره‌ای' : 'Chained Follow-ups',
        value: fmtNum(
          filteredPrompts.filter((p) => Boolean(p.prompt.parentPromptId)).length,
          filter.uiLang
        ),
        tone: 'slate',
      },
    ];
    sections = [promptsSection];
  } else if (filter.domain === 'tickets') {
    const repliedCount = filteredTickets.filter(
      (t) => t.status === 'admin_replied'
    ).length;
    const closedCount = filteredTickets.filter(
      (t) => t.status === 'closed'
    ).length;
    kpis = [
      {
        id: 'tickets-total',
        label: isFa ? 'کل تیکت‌ها' : 'Total Tickets',
        value: fmtNum(filteredTickets.length, filter.uiLang),
        tone: 'blue',
      },
      {
        id: 'tickets-open',
        label: isFa ? 'تیکت‌های باز' : 'Open / In Progress',
        value: fmtNum(openTicketsCount, filter.uiLang),
        tone: 'rose',
      },
      {
        id: 'tickets-replied',
        label: isFa ? 'پاسخ داده‌شده' : 'Admin Replied',
        value: fmtNum(repliedCount, filter.uiLang),
        tone: 'amber',
      },
      {
        id: 'tickets-closed',
        label: isFa ? 'بسته‌شده / حل‌شده' : 'Closed / Resolved',
        value: fmtNum(closedCount, filter.uiLang),
        tone: 'emerald',
      },
    ];
    sections = [ticketsSection];
  } else {
    const auditCount = unifiedLogs.filter((l) => l.source === 'audit').length;
    const apiErrCount = unifiedLogs.filter(
      (l) => l.source === 'api_error'
    ).length;
    kpis = [
      {
        id: 'logs-total',
        label: isFa ? 'کل رویدادهای ثبت‌شده' : 'Total Logged Events',
        value: fmtNum(unifiedLogs.length, filter.uiLang),
        tone: 'blue',
      },
      {
        id: 'logs-audit',
        label: isFa ? 'رویدادهای ممیزی مدیریت' : 'Admin Audit Events',
        value: fmtNum(auditCount, filter.uiLang),
        tone: 'emerald',
      },
      {
        id: 'logs-errors',
        label: isFa ? 'خطاهای سرویس AI / API' : 'API / Gateway Errors',
        value: fmtNum(apiErrCount, filter.uiLang),
        tone: apiErrCount > 0 ? 'rose' : 'slate',
      },
      {
        id: 'logs-notifs',
        label: isFa ? 'اعلان‌های خوانده‌نشده' : 'Unread Alerts',
        value: fmtNum(
          db.notifications.filter((n) => !n.read).length,
          filter.uiLang
        ),
        tone: 'amber',
      },
    ];
    sections = [logsSection];
  }

  const dateRangeSummary =
    filter.fromLabel || filter.toLabel
      ? isFa
        ? `از ${filter.fromLabel || 'ابتدا'} تا ${filter.toLabel || generatedAtDisplay}`
        : `From ${filter.fromLabel || 'Beginning'} to ${filter.toLabel || generatedAtDisplay}`
      : isFa
      ? `تمامی بازه‌های زمانی تا ${generatedAtDisplay}`
      : `All time through ${generatedAtDisplay}`;

  const activeFilterParts: string[] = [
    `${isFa ? 'بخش' : 'Domain'}: ${getDomainLabel(filter.domain, filter.uiLang)}`,
  ];
  if (filter.statusFilter && filter.statusFilter !== 'all') {
    activeFilterParts.push(
      `${isFa ? 'وضعیت' : 'Status'}: ${filter.statusFilter}`
    );
  }
  if (filter.packageOrTierFilter && filter.packageOrTierFilter !== 'all') {
    activeFilterParts.push(
      `${isFa ? 'بسته/سطح' : 'Package/Tier'}: ${filter.packageOrTierFilter}`
    );
  }
  if (filter.searchKeyword?.trim()) {
    activeFilterParts.push(
      `${isFa ? 'جستجو' : 'Search'}: "${filter.searchKeyword.trim()}"`
    );
  }
  const activeFiltersSummary = activeFilterParts.join('  |  ');

  const totalMatchedRecords = sections.reduce((sum, s) => sum + s.rows.length, 0);

  const autoSummary = isFa
    ? `این گزارش رسمی توسط سامانه مدیریت Promptron در تاریخ ${generatedAtDisplay} برای بازه «${dateRangeSummary}» تولید شده است. در مجموع ${fmtNum(totalMatchedRecords, 'fa')} رکورد منطبق با فیلترهای فعال، ${fmtNum(approvedOrders.length, 'fa')} تراکنش تاییدشده به ارزش ${fmtNum(approvedRevenue, 'fa')} تومان، ${fmtNum(filteredUsers.length, 'fa')} کاربر و ${fmtNum(filteredPrompts.length, 'fa')} پرامپت بررسی گردید.`
    : `This official Promptron management report was generated on ${generatedAtDisplay} covering "${dateRangeSummary}". Across active filters, it summarizes ${fmtNum(totalMatchedRecords, 'en')} matching records, ${approvedOrders.length} approved orders totaling ${fmtNum(approvedRevenue, 'en')} Toman, ${filteredUsers.length} users, and ${filteredPrompts.length} generated prompts.`;

  const executiveSummaryText = filter.executiveNote?.trim()
    ? `${autoSummary}\n${isFa ? 'یادداشت مدیریت: ' : 'Executive Note: '}${filter.executiveNote.trim()}`
    : autoSummary;

  const reportTitle =
    filter.customTitle?.trim() || getDomainLabel(filter.domain, filter.uiLang);
  const teamSubtitle =
    filter.teamSubtitle?.trim() ||
    (isFa
      ? 'واحد مهندسی، مالی و عملیات پلتفرم Promptron (Nextron)'
      : 'Promptron Engineering, Finance & Operations Team (Nextron)');

  return {
    domain: filter.domain,
    uiLang: filter.uiLang,
    isRtl: isFa,
    brandTitle: 'Promptron',
    teamSubtitle,
    reportTitle,
    generatedAtIso: generatedAt.toISOString(),
    generatedAtDisplay,
    generatedBy: filter.generatedBy || db.settings.adminDisplayName || 'Admin',
    dateRangeSummary,
    activeFiltersSummary,
    executiveSummaryText,
    kpis,
    sections,
    totalMatchedRecords,
  };
}

// ============================================================================
// 3. FORMAT 1: STYLED MULTI-SHEET EXCEL WORKBOOK (.xlsx via exceljs — Pure JS)
// ============================================================================

function sanitizeSheetName(name: string, fallback: string, used: Set<string>): string {
  const cleaned = (name || fallback)
    .replace(/[\\/*?:[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 28);
  let candidate = cleaned || fallback;
  let idx = 2;
  while (used.has(candidate)) {
    candidate = `${cleaned.slice(0, 25)} ${idx++}`;
  }
  used.add(candidate);
  return candidate;
}

export async function generateExcelReportBuffer(
  dataset: EnterpriseReportDataset
): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Promptron Platform';
  wb.created = new Date(dataset.generatedAtIso);
  wb.modified = new Date(dataset.generatedAtIso);

  const usedNames = new Set<string>();
  const isRtl = dataset.isRtl;

  // Sheet 1: Executive Summary
  const summarySheetName = sanitizeSheetName(
    isRtl ? 'خلاصه مدیریتی' : 'Executive Summary',
    'Summary',
    usedNames
  );
  const summarySheet = wb.addWorksheet(summarySheetName, {
    views: [{ rightToLeft: isRtl }],
  });

  summarySheet.columns = [
    { width: 28 },
    { width: 32 },
    { width: 28 },
    { width: 36 },
  ];

  // Brand Banner Row
  summarySheet.mergeCells('A1:D1');
  const titleCell = summarySheet.getCell('A1');
  titleCell.value = `${dataset.brandTitle} — ${dataset.reportTitle}`;
  titleCell.font = { name: 'Calibri', size: 15, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF0F172A' },
  };
  titleCell.alignment = {
    vertical: 'middle',
    horizontal: isRtl ? 'right' : 'left',
  };
  summarySheet.getRow(1).height = 32;

  // Team Subtitle Row
  summarySheet.mergeCells('A2:D2');
  const subCell = summarySheet.getCell('A2');
  subCell.value = dataset.teamSubtitle;
  subCell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF93C5FD' } };
  subCell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF1E293B' },
  };
  subCell.alignment = {
    vertical: 'middle',
    horizontal: isRtl ? 'right' : 'left',
  };
  summarySheet.getRow(2).height = 24;

  // Metadata Block
  const metaRows: [string, string][] = [
    [
      isRtl ? 'تاریخ، روز و ساعت تولید گزارش' : 'Generated Date, Day & Time',
      dataset.generatedAtDisplay,
    ],
    [isRtl ? 'بازه زمانی گزارش' : 'Report Time Window', dataset.dateRangeSummary],
    [isRtl ? 'فیلترهای فعال' : 'Active Filters', dataset.activeFiltersSummary],
    [isRtl ? 'تهیه‌کننده گزارش' : 'Prepared By', dataset.generatedBy],
  ];

  let cursorRow = 4;
  for (const [label, val] of metaRows) {
    summarySheet.getCell(`A${cursorRow}`).value = label;
    summarySheet.getCell(`A${cursorRow}`).font = {
      bold: true,
      size: 10,
      color: { argb: 'FF334155' },
    };
    summarySheet.getCell(`A${cursorRow}`).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFF1F5F9' },
    };
    summarySheet.mergeCells(`B${cursorRow}:D${cursorRow}`);
    summarySheet.getCell(`B${cursorRow}`).value = val;
    summarySheet.getCell(`B${cursorRow}`).font = {
      size: 10,
      color: { argb: 'FF0F172A' },
    };
    summarySheet.getRow(cursorRow).height = 21;
    cursorRow++;
  }

  // Executive Narrative
  cursorRow += 1;
  summarySheet.mergeCells(`A${cursorRow}:D${cursorRow}`);
  const narrativeCell = summarySheet.getCell(`A${cursorRow}`);
  narrativeCell.value = dataset.executiveSummaryText;
  narrativeCell.font = { size: 10, color: { argb: 'FF1E293B' } };
  narrativeCell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFF8FAFD' },
  };
  narrativeCell.alignment = {
    wrapText: true,
    vertical: 'middle',
    horizontal: isRtl ? 'right' : 'left',
  };
  summarySheet.getRow(cursorRow).height = 48;

  // KPI Summary Table
  cursorRow += 2;
  const kpiHeaderRow = summarySheet.getRow(cursorRow);
  kpiHeaderRow.values = [
    isRtl ? 'شاخص کلیدی عملکرد (KPI)' : 'Key Performance Indicator',
    isRtl ? 'مقدار' : 'Value',
    isRtl ? 'توضیحات تکمیلی' : 'Details',
    isRtl ? 'وضعیت' : 'Domain',
  ];
  kpiHeaderRow.height = 24;
  kpiHeaderRow.eachCell((cell) => {
    cell.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1A73E8' },
    };
    cell.alignment = {
      vertical: 'middle',
      horizontal: isRtl ? 'right' : 'left',
    };
  });
  cursorRow++;

  dataset.kpis.forEach((kpi, i) => {
    const r = summarySheet.getRow(cursorRow++);
    r.values = [
      kpi.label,
      kpi.value,
      kpi.subtext || '—',
      getDomainLabel(dataset.domain, dataset.uiLang),
    ];
    r.height = 22;
    r.eachCell((cell, colIdx) => {
      cell.font = {
        bold: colIdx === 2,
        size: 10,
        color: { argb: colIdx === 2 ? 'FF0F172A' : 'FF334155' },
      };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: i % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFD' },
      };
      cell.border = {
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
      cell.alignment = {
        vertical: 'middle',
        horizontal: isRtl ? 'right' : 'left',
      };
    });
  });

  // Data Sheets (1 per section)
  for (const section of dataset.sections) {
    const wsName = sanitizeSheetName(section.sheetName, section.id, usedNames);
    const ws = wb.addWorksheet(wsName, {
      views: [{ rightToLeft: isRtl, state: 'frozen', ySplit: 3 }],
    });

    const colCount = Math.max(1, section.columns.length);
    const lastColLetter = ws.getColumn(colCount).letter;

    // Section Banner
    ws.mergeCells(`A1:${lastColLetter}1`);
    const secTitle = ws.getCell('A1');
    secTitle.value = `${dataset.brandTitle} — ${section.title}`;
    secTitle.font = { bold: true, size: 13, color: { argb: 'FFFFFFFF' } };
    secTitle.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF0F172A' },
    };
    secTitle.alignment = {
      vertical: 'middle',
      horizontal: isRtl ? 'right' : 'left',
    };
    ws.getRow(1).height = 28;

    ws.mergeCells(`A2:${lastColLetter}2`);
    const secMeta = ws.getCell('A2');
    secMeta.value = `${dataset.dateRangeSummary}  |  ${dataset.generatedAtDisplay}`;
    secMeta.font = { size: 9, color: { argb: 'FF475569' } };
    secMeta.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFF1F5F9' },
    };
    secMeta.alignment = {
      vertical: 'middle',
      horizontal: isRtl ? 'right' : 'left',
    };
    ws.getRow(2).height = 20;

    // Header Row (Row 3)
    const headerRow = ws.getRow(3);
    headerRow.values = section.columns.map((c) => c.header);
    headerRow.height = 24;
    headerRow.eachCell((cell) => {
      cell.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF1E293B' },
      };
      cell.alignment = {
        vertical: 'middle',
        horizontal: isRtl ? 'right' : 'left',
        wrapText: true,
      };
      cell.border = {
        bottom: { style: 'medium', color: { argb: 'FF1A73E8' } },
      };
    });

    // Data Rows
    if (section.rows.length === 0) {
      ws.mergeCells(`A4:${lastColLetter}4`);
      const emptyCell = ws.getCell('A4');
      emptyCell.value = isRtl
        ? 'هیچ رکوردی مطابق با فیلترهای انتخابی در این بازه ثبت نشده است.'
        : 'No matching records found for the selected filters and date range.';
      emptyCell.font = { italic: true, size: 10, color: { argb: 'FF64748B' } };
      emptyCell.alignment = { horizontal: 'center', vertical: 'middle' };
      ws.getRow(4).height = 24;
    } else {
      section.rows.forEach((rowObj, idx) => {
        const r = ws.getRow(4 + idx);
        r.values = section.columns.map((col) => {
          const val = rowObj[col.key];
          if (col.numeric && typeof val === 'number') return val;
          return val ?? '';
        });
        r.height = 21;
        r.eachCell((cell, colNumber) => {
          const colDef = section.columns[colNumber - 1];
          cell.font = { size: 10, color: { argb: 'FF0F172A' } };
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: idx % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFD' },
          };
          cell.border = {
            bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            left: { style: 'thin', color: { argb: 'FFF1F5F9' } },
            right: { style: 'thin', color: { argb: 'FFF1F5F9' } },
          };
          if (colDef?.numeric) {
            cell.numFmt = '#,##0';
          }
          cell.alignment = {
            vertical: 'middle',
            horizontal:
              colDef?.align === 'center'
                ? 'center'
                : colDef?.align === 'end'
                ? isRtl
                  ? 'left'
                  : 'right'
                : isRtl
                ? 'right'
                : 'left',
            wrapText: true,
          };
        });
      });
    }

    // Auto-fit column widths cleanly
    section.columns.forEach((col, idx) => {
      let maxLen = col.header.length + 4;
      for (const rowObj of section.rows.slice(0, 100)) {
        const s = String(rowObj[col.key] ?? '');
        if (s.length + 3 > maxLen) maxLen = s.length + 3;
      }
      ws.getColumn(idx + 1).width = Math.min(44, Math.max(13, maxLen));
    });
  }

  const rawBuffer = await wb.xlsx.writeBuffer();
  return new Uint8Array(rawBuffer as ArrayBuffer);
}

// ============================================================================
// 4. FORMAT 2: CRISP BRANDED A4 PDF (.pdf) — PURE JS MULTI-PAGE BUILDER
//    Uses Browser Canvas HarfBuzz/DirectWrite text shaper for 100% authentic
//    Persian Vazirmatn RTL + English LTR typography, packed into %PDF-1.4!
// ============================================================================

function concatUint8Arrays(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

function encodeAscii(str: string): Uint8Array {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    out[i] = str.charCodeAt(i) & 0xff;
  }
  return out;
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

/**
 * Packs one or more JPEG page images into a valid multi-page A4 (595.28 x 841.89 pt) %PDF-1.4 file.
 */
function packJpegPagesIntoA4Pdf(
  pages: { jpegBytes: Uint8Array; widthPx: number; heightPx: number }[]
): Uint8Array {
  const A4_W = 595.28;
  const A4_H = 841.89;
  const objects: Uint8Array[] = [];
  const addObj = (body: Uint8Array | string): number => {
    const id = objects.length + 1;
    const content = typeof body === 'string' ? encodeAscii(body) : body;
    objects.push(content);
    return id;
  };

  // Reserve 1=Catalog, 2=Pages
  addObj(''); // 1
  addObj(''); // 2

  const pageIds: number[] = [];

  for (const pg of pages) {
    const imgObjId = addObj(
      concatUint8Arrays([
        encodeAscii(
          `<< /Type /XObject /Subtype /Image /Width ${pg.widthPx} /Height ${pg.heightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${pg.jpegBytes.length} >>\nstream\n`
        ),
        pg.jpegBytes,
        encodeAscii('\nendstream'),
      ])
    );

    const contentStream = `q\n${A4_W.toFixed(2)} 0 0 ${A4_H.toFixed(2)} 0 0 cm\n/Im0 Do\nQ\n`;
    const contentObjId = addObj(
      `<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream`
    );

    const pageObjId = addObj(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_W.toFixed(2)} ${A4_H.toFixed(2)}] /Resources << /XObject << /Im0 ${imgObjId} 0 R >> >> /Contents ${contentObjId} 0 R >>`
    );
    pageIds.push(pageObjId);
  }

  objects[0] = encodeAscii('<< /Type /Catalog /Pages 2 0 R >>');
  objects[1] = encodeAscii(
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`
  );

  const chunks: Uint8Array[] = [encodeAscii('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n')];
  const offsets: number[] = [0];
  let bytePos = chunks[0].length;

  for (let i = 0; i < objects.length; i++) {
    offsets.push(bytePos);
    const header = encodeAscii(`${i + 1} 0 obj\n`);
    const footer = encodeAscii('\nendobj\n');
    chunks.push(header, objects[i], footer);
    bytePos += header.length + objects[i].length + footer.length;
  }

  const xrefOffset = bytePos;
  const xrefLines = [`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`];
  for (let i = 1; i <= objects.length; i++) {
    xrefLines.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  chunks.push(encodeAscii(xrefLines.join('') + trailer));

  return concatUint8Arrays(chunks);
}

/**
 * Node / headless fallback pure-JS A4 %PDF-1.4 generator (used in Node unit tests when Canvas is unavailable)
 */
function buildFallbackAsciiPdfBytes(dataset: EnterpriseReportDataset): Uint8Array {
  const esc = (s: string) =>
    toAsciiDigits(s)
      .replace(/[^\x20-\x7E]/g, ' ')
      .replace(/\\/g, '\\\\')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 96);

  const lines: string[] = [
    `PROMPTRON OFFICIAL EXECUTIVE REPORT (${dataset.domain.toUpperCase()})`,
    `Title: ${esc(dataset.reportTitle)}`,
    `Team: ${esc(dataset.teamSubtitle)}`,
    `Generated: ${esc(dataset.generatedAtDisplay)} (${dataset.generatedAtIso})`,
    `Date Range: ${esc(dataset.dateRangeSummary)}`,
    `Filters: ${esc(dataset.activeFiltersSummary)}`,
    `Matched Records: ${dataset.totalMatchedRecords}`,
    '--------------------------------------------------------------------------',
    ...dataset.kpis.map((k) => `KPI: ${esc(k.label)} => ${esc(k.value)}`),
    '--------------------------------------------------------------------------',
  ];

  for (const sec of dataset.sections) {
    lines.push(`SECTION: ${esc(sec.title)} (${sec.rows.length} rows)`);
    lines.push(sec.columns.map((c) => esc(c.header)).join(' | '));
    for (const r of sec.rows.slice(0, 20)) {
      lines.push(
        sec.columns.map((c) => esc(String(r[c.key] ?? ''))).join(' | ')
      );
    }
    lines.push('');
  }

  let y = 790;
  const ops: string[] = ['BT', '/F1 10 Tf'];
  for (const line of lines.slice(0, 48)) {
    ops.push(`1 0 0 1 42 ${y} Tm (${line}) Tj`);
    y -= 15;
    if (y < 48) break;
  }
  ops.push('ET');
  const stream = ops.join('\n');

  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];

  const chunks: Uint8Array[] = [encodeAscii('%PDF-1.4\n')];
  const offsets: number[] = [0];
  let bytePos = chunks[0].length;
  for (let i = 0; i < objects.length; i++) {
    offsets.push(bytePos);
    const objChunk = encodeAscii(`${i + 1} 0 obj\n${objects[i]}\nendobj\n`);
    chunks.push(objChunk);
    bytePos += objChunk.length;
  }
  const xrefPos = bytePos;
  const xref = [
    `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`,
    ...offsets.slice(1).map((o) => `${String(o).padStart(10, '0')} 00000 n \n`),
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`,
  ].join('');
  chunks.push(encodeAscii(xref));
  return concatUint8Arrays(chunks);
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = String(text || '').split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

function truncateCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (ctx.measureText(s).width <= maxWidth) return s;
  let end = s.length;
  while (end > 1 && ctx.measureText(`${s.slice(0, end)}…`).width > maxWidth) {
    end -= 1;
  }
  return `${s.slice(0, Math.max(1, end))}…`;
}

async function loadBrowserImage(url: string): Promise<HTMLImageElement | null> {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export async function generateBrandedPdfBytes(
  dataset: EnterpriseReportDataset,
  options?: { logoUrl?: string }
): Promise<Uint8Array> {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return buildFallbackAsciiPdfBytes(dataset);
  }

  try {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
  } catch {
    // ignore font ready failures
  }

  const logoImg = await loadBrowserImage(
    options?.logoUrl || '/assets/aistudio/logo_6bea8b2b.jpg'
  );

  const PAGE_W = 1240;
  const PAGE_H = 1754;
  const MARGIN_X = 64;
  const CONTENT_W = PAGE_W - MARGIN_X * 2;
  const FOOTER_Y = PAGE_H - 58;
  const MAX_BODY_Y = PAGE_H - 96;
  const isRtl = dataset.isRtl;
  const fontFamily = isRtl
    ? '"Vazirmatn", "Segoe UI", Tahoma, sans-serif'
    : '"Plus Jakarta Sans", "Inter", "Segoe UI", sans-serif';

  const renderedPages: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }[] = [];

  const createPage = (isFirstPage: boolean): {
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    cursorY: number;
  } => {
    const canvas = document.createElement('canvas');
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable');
    }

    // Crisp white paper background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);
    ctx.direction = isRtl ? 'rtl' : 'ltr';
    ctx.textBaseline = 'middle';

    if (isFirstPage) {
      // Official Deep-Slate Letterhead Header Bar
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, 0, PAGE_W, 146);
      ctx.fillStyle = '#1A73E8';
      ctx.fillRect(0, 146, PAGE_W, 6);

      // Logo container
      const logoSize = 66;
      const logoX = isRtl ? PAGE_W - MARGIN_X - logoSize : MARGIN_X;
      const logoY = 40;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect(logoX, logoY, logoSize, logoSize, 14);
      ctx.fill();
      if (logoImg) {
        ctx.drawImage(logoImg, logoX + 7, logoY + 7, logoSize - 14, logoSize - 14);
      } else {
        ctx.fillStyle = '#0F172A';
        ctx.font = `700 28px ${fontFamily}`;
        ctx.textAlign = 'center';
        ctx.fillText('P', logoX + logoSize / 2, logoY + logoSize / 2);
      }

      // Brand Name & Team Subtitle
      const textAnchorX = isRtl
        ? PAGE_W - MARGIN_X - logoSize - 20
        : MARGIN_X + logoSize + 20;
      ctx.textAlign = isRtl ? 'right' : 'left';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `800 32px ${fontFamily}`;
      ctx.fillText(dataset.brandTitle, textAnchorX, 56);

      ctx.fillStyle = '#93C5FD';
      ctx.font = `600 17px ${fontFamily}`;
      ctx.fillText(
        truncateCanvasText(ctx, dataset.teamSubtitle, 620),
        textAnchorX,
        96
      );

      // Right/Left Timestamp & Official Stamp
      const stampX = isRtl ? MARGIN_X : PAGE_W - MARGIN_X;
      ctx.textAlign = isRtl ? 'left' : 'right';
      ctx.fillStyle = '#CBD5E1';
      ctx.font = `600 14px ${fontFamily}`;
      ctx.fillText(
        isRtl ? 'گزارش رسمی سامانه مدیریت' : 'OFFICIAL MANAGEMENT REPORT',
        stampX,
        54
      );
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 16px ${fontFamily}`;
      ctx.fillText(dataset.generatedAtDisplay, stampX, 88);

      renderedPages.push({ canvas, ctx });
      return { canvas, ctx, cursorY: 186 };
    }

    // Continuation page sleek mini-header
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, PAGE_W, 64);
    ctx.fillStyle = '#1A73E8';
    ctx.fillRect(0, 64, PAGE_W, 3);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 17px ${fontFamily}`;
    ctx.textAlign = isRtl ? 'right' : 'left';
    ctx.fillText(
      `${dataset.brandTitle} — ${truncateCanvasText(ctx, dataset.reportTitle, 700)}`,
      isRtl ? PAGE_W - MARGIN_X : MARGIN_X,
      33
    );
    ctx.fillStyle = '#93C5FD';
    ctx.font = `500 13px ${fontFamily}`;
    ctx.textAlign = isRtl ? 'left' : 'right';
    ctx.fillText(
      dataset.generatedAtDisplay,
      isRtl ? MARGIN_X : PAGE_W - MARGIN_X,
      33
    );

    renderedPages.push({ canvas, ctx });
    return { canvas, ctx, cursorY: 96 };
  };

  let current = createPage(true);
  let y = current.cursorY;

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > MAX_BODY_Y) {
      current = createPage(false);
      y = current.cursorY;
    }
  };

  // Report Title & Metadata Panel (Page 1)
  {
    const { ctx } = current;
    ctx.textAlign = isRtl ? 'right' : 'left';
    const anchorX = isRtl ? PAGE_W - MARGIN_X : MARGIN_X;
    ctx.fillStyle = '#0F172A';
    ctx.font = `800 26px ${fontFamily}`;
    ctx.fillText(truncateCanvasText(ctx, dataset.reportTitle, CONTENT_W), anchorX, y);
    y += 34;

    // Metadata box
    const boxH = 92;
    ctx.fillStyle = '#F8FAFD';
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(MARGIN_X, y, CONTENT_W, boxH, 14);
    ctx.fill();
    ctx.stroke();

    const padX = isRtl ? PAGE_W - MARGIN_X - 20 : MARGIN_X + 20;
    ctx.fillStyle = '#334155';
    ctx.font = `600 15px ${fontFamily}`;
    ctx.fillText(
      `${isRtl ? 'بازه گزارش: ' : 'Date Range: '}${truncateCanvasText(ctx, dataset.dateRangeSummary, CONTENT_W - 140)}`,
      padX,
      y + 24
    );
    ctx.fillStyle = '#475569';
    ctx.font = `500 14px ${fontFamily}`;
    ctx.fillText(
      `${isRtl ? 'فیلترها: ' : 'Filters: '}${truncateCanvasText(ctx, dataset.activeFiltersSummary, CONTENT_W - 140)}`,
      padX,
      y + 52
    );
    ctx.fillText(
      `${isRtl ? 'تهیه‌کننده: ' : 'Prepared By: '}${dataset.generatedBy}  •  ${isRtl ? 'تعداد کل رکوردها: ' : 'Total Records: '}${fmtNum(dataset.totalMatchedRecords, dataset.uiLang)}`,
      padX,
      y + 76
    );
    y += boxH + 18;

    // Executive Narrative Card
    ctx.font = `500 15px ${fontFamily}`;
    const narrativeLines = wrapCanvasText(
      ctx,
      dataset.executiveSummaryText,
      CONTENT_W - 44
    ).slice(0, 5);
    const narH = Math.max(66, narrativeLines.length * 24 + 26);
    ctx.fillStyle = '#EFF6FF';
    ctx.strokeStyle = '#BFDBFE';
    ctx.beginPath();
    ctx.roundRect(MARGIN_X, y, CONTENT_W, narH, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1E3A8A';
    narrativeLines.forEach((line, idx) => {
      ctx.fillText(line, padX, y + 24 + idx * 24);
    });
    y += narH + 22;

    // KPI Cards Grid (up to 4 cards in 2x2 or 4-col)
    if (dataset.kpis.length > 0) {
      const cols = Math.min(4, dataset.kpis.length);
      const gap = 16;
      const cardW = (CONTENT_W - gap * (cols - 1)) / cols;
      const cardH = 98;
      const toneColors: Record<ReportKpiItem['tone'], string> = {
        blue: '#1A73E8',
        emerald: '#1E8E3E',
        amber: '#D97706',
        rose: '#D93025',
        slate: '#475569',
      };

      dataset.kpis.slice(0, 4).forEach((kpi, idx) => {
        const colIdx = isRtl ? cols - 1 - idx : idx;
        const cx = MARGIN_X + colIdx * (cardW + gap);
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#CBD5E1';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(cx, y, cardW, cardH, 14);
        ctx.fill();
        ctx.stroke();

        // Top accent bar
        ctx.fillStyle = toneColors[kpi.tone] || '#1A73E8';
        ctx.beginPath();
        ctx.roundRect(cx, y, cardW, 6, [14, 14, 0, 0]);
        ctx.fill();

        const tx = isRtl ? cx + cardW - 16 : cx + 16;
        ctx.textAlign = isRtl ? 'right' : 'left';
        ctx.fillStyle = '#64748B';
        ctx.font = `600 13px ${fontFamily}`;
        ctx.fillText(truncateCanvasText(ctx, kpi.label, cardW - 32), tx, y + 28);

        ctx.fillStyle = '#0F172A';
        ctx.font = `800 21px ${fontFamily}`;
        ctx.fillText(truncateCanvasText(ctx, kpi.value, cardW - 32), tx, y + 58);

        if (kpi.subtext) {
          ctx.fillStyle = '#475569';
          ctx.font = `500 12px ${fontFamily}`;
          ctx.fillText(
            truncateCanvasText(ctx, kpi.subtext, cardW - 32),
            tx,
            y + 82
          );
        }
      });
      y += cardH + 26;
    }
  }

  // Draw Data Tables with clean pagination & repeating headers
  const drawTableHeader = (section: ReportTableSection, colWidths: number[]) => {
    const { ctx } = current;
    const hdrH = 40;
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.roundRect(MARGIN_X, y, CONTENT_W, hdrH, [10, 10, 0, 0]);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 13px ${fontFamily}`;
    let x = isRtl ? PAGE_W - MARGIN_X : MARGIN_X;
    section.columns.forEach((col, i) => {
      const w = colWidths[i];
      if (isRtl) {
        x -= w;
        ctx.textAlign = 'right';
        ctx.fillText(truncateCanvasText(ctx, col.header, w - 16), x + w - 8, y + hdrH / 2);
      } else {
        ctx.textAlign = 'left';
        ctx.fillText(truncateCanvasText(ctx, col.header, w - 16), x + 8, y + hdrH / 2);
        x += w;
      }
    });
    y += hdrH;
  };

  for (const section of dataset.sections) {
    ensureSpace(120);

    // Section Title
    {
      const { ctx } = current;
      ctx.textAlign = isRtl ? 'right' : 'left';
      ctx.fillStyle = '#0F172A';
      ctx.font = `700 18px ${fontFamily}`;
      ctx.fillText(
        `${section.title} (${fmtNum(section.rows.length, dataset.uiLang)})`,
        isRtl ? PAGE_W - MARGIN_X : MARGIN_X,
        y + 12
      );
      y += 32;
    }

    const totalWeight = section.columns.reduce(
      (s, c) => s + (c.widthWeight || 1),
      0
    );
    const colWidths = section.columns.map(
      (c) => (CONTENT_W * (c.widthWeight || 1)) / totalWeight
    );

    drawTableHeader(section, colWidths);

    if (section.rows.length === 0) {
      const { ctx } = current;
      ctx.fillStyle = '#F8FAFD';
      ctx.strokeStyle = '#E2E8F0';
      ctx.fillRect(MARGIN_X, y, CONTENT_W, 42);
      ctx.strokeRect(MARGIN_X, y, CONTENT_W, 42);
      ctx.fillStyle = '#64748B';
      ctx.font = `500 13px ${fontFamily}`;
      ctx.textAlign = 'center';
      ctx.fillText(
        isRtl
          ? 'هیچ رکوردی در این بخش یافت نشد.'
          : 'No matching records found in this section.',
        PAGE_W / 2,
        y + 21
      );
      y += 58;
      continue;
    }

    const rowH = 36;
    section.rows.forEach((rowObj, rIdx) => {
      if (y + rowH > MAX_BODY_Y) {
        current = createPage(false);
        y = current.cursorY;
        drawTableHeader(section, colWidths);
      }
      const { ctx } = current;
      ctx.fillStyle = rIdx % 2 === 0 ? '#FFFFFF' : '#F8FAFD';
      ctx.fillRect(MARGIN_X, y, CONTENT_W, rowH);
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(MARGIN_X, y + rowH);
      ctx.lineTo(MARGIN_X + CONTENT_W, y + rowH);
      ctx.stroke();

      ctx.fillStyle = '#1E293B';
      ctx.font = `500 12.5px ${fontFamily}`;
      let x = isRtl ? PAGE_W - MARGIN_X : MARGIN_X;
      section.columns.forEach((col, i) => {
        const w = colWidths[i];
        const rawVal = rowObj[col.key];
        const displayStr =
          col.numeric && typeof rawVal === 'number'
            ? fmtNum(rawVal, dataset.uiLang)
            : String(rawVal ?? '');
        if (isRtl) {
          x -= w;
          ctx.textAlign = 'right';
          ctx.fillText(
            truncateCanvasText(ctx, displayStr, w - 16),
            x + w - 8,
            y + rowH / 2
          );
        } else {
          ctx.textAlign = 'left';
          ctx.fillText(
            truncateCanvasText(ctx, displayStr, w - 16),
            x + 8,
            y + rowH / 2
          );
          x += w;
        }
      });
      y += rowH;
    });

    y += 26;
  }

  // Stamp page numbers & branded footers on all pages
  const totalPages = renderedPages.length;
  renderedPages.forEach(({ ctx }, idx) => {
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(MARGIN_X, FOOTER_Y - 18);
    ctx.lineTo(PAGE_W - MARGIN_X, FOOTER_Y - 18);
    ctx.stroke();

    ctx.fillStyle = '#64748B';
    ctx.font = `600 12.5px ${fontFamily}`;
    ctx.textAlign = isRtl ? 'right' : 'left';
    ctx.fillText(
      `${dataset.brandTitle} • ${truncateCanvasText(ctx, dataset.teamSubtitle, 580)}`,
      isRtl ? PAGE_W - MARGIN_X : MARGIN_X,
      FOOTER_Y + 4
    );

    const pageNumStr = isRtl
      ? `صفحه ${toPersianDigits(idx + 1)} از ${toPersianDigits(totalPages)}`
      : `Page ${idx + 1} of ${totalPages}`;
    ctx.textAlign = isRtl ? 'left' : 'right';
    ctx.fillText(
      pageNumStr,
      isRtl ? MARGIN_X : PAGE_W - MARGIN_X,
      FOOTER_Y + 4
    );
  });

  const jpegPages = renderedPages.map(({ canvas }) => ({
    jpegBytes: dataUrlToBytes(canvas.toDataURL('image/jpeg', 0.92)),
    widthPx: PAGE_W,
    heightPx: PAGE_H,
  }));

  return packJpegPagesIntoA4Pdf(jpegPages);
}

// ============================================================================
// 5. FORMAT 3: BRANDED WORD DOCUMENT (.docx via docx — Pure JS)
// ============================================================================

async function fetchLogoBytesInBrowser(
  url: string = '/assets/aistudio/logo_6bea8b2b.jpg'
): Promise<Uint8Array | null> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const buf = await res.arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

export async function generateBrandedWordBuffer(
  dataset: EnterpriseReportDataset,
  providedLogoBytes?: Uint8Array | null
): Promise<Uint8Array> {
  const isRtl = dataset.isRtl;
  const align = isRtl ? AlignmentType.RIGHT : AlignmentType.LEFT;
  const font = isRtl ? 'Tahoma' : 'Calibri';

  const logoBytes =
    providedLogoBytes !== undefined
      ? providedLogoBytes
      : await fetchLogoBytesInBrowser();

  const headerChildren: Paragraph[] = [
    new Paragraph({
      bidirectional: isRtl,
      alignment: align,
      spacing: { after: 80 },
      border: {
        bottom: {
          color: '1A73E8',
          space: 6,
          style: BorderStyle.SINGLE,
          size: 12,
        },
      },
      children: [
        ...(logoBytes && logoBytes.length > 0
          ? [
              new ImageRun({
                data: logoBytes,
                type: 'jpg',
                transformation: { width: 32, height: 32 },
              }),
              new TextRun({ text: '  ', font }),
            ]
          : []),
        new TextRun({
          text: `${dataset.brandTitle}  |  `,
          bold: true,
          size: 24,
          color: '0F172A',
          font,
          rightToLeft: isRtl,
        }),
        new TextRun({
          text: dataset.teamSubtitle,
          size: 18,
          color: '475569',
          font,
          rightToLeft: isRtl,
        }),
      ],
    }),
  ];

  const footerChildren: Paragraph[] = [
    new Paragraph({
      bidirectional: isRtl,
      alignment: AlignmentType.CENTER,
      border: {
        top: {
          color: 'CBD5E1',
          space: 4,
          style: BorderStyle.SINGLE,
          size: 6,
        },
      },
      children: [
        new TextRun({
          text: `${dataset.brandTitle} — ${dataset.generatedAtDisplay}   |   ${isRtl ? 'صفحه ' : 'Page '}`,
          size: 16,
          color: '64748B',
          font,
          rightToLeft: isRtl,
        }),
        new TextRun({
          children: [PageNumber.CURRENT],
          size: 16,
          color: '0F172A',
          bold: true,
          font,
        }),
        new TextRun({
          text: isRtl ? ' از ' : ' of ',
          size: 16,
          color: '64748B',
          font,
          rightToLeft: isRtl,
        }),
        new TextRun({
          children: [PageNumber.TOTAL_PAGES],
          size: 16,
          color: '0F172A',
          bold: true,
          font,
        }),
      ],
    }),
  ];

  const docChildren: (Paragraph | Table)[] = [
    new Paragraph({
      bidirectional: isRtl,
      alignment: align,
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 120, after: 100 },
      children: [
        new TextRun({
          text: dataset.reportTitle,
          bold: true,
          size: 32,
          color: '0F172A',
          font,
          rightToLeft: isRtl,
        }),
      ],
    }),
    // Metadata Summary Table
    new Table({
      visuallyRightToLeft: isRtl,
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        [
          isRtl ? 'تاریخ، روز هفته و ساعت تولید' : 'Generated Date, Day & Time',
          dataset.generatedAtDisplay,
        ],
        [isRtl ? 'بازه زمانی فیلتر' : 'Date Range', dataset.dateRangeSummary],
        [isRtl ? 'فیلترهای فعال' : 'Active Filters', dataset.activeFiltersSummary],
        [
          isRtl ? 'تهیه‌کننده / تعداد رکورد' : 'Prepared By / Records',
          `${dataset.generatedBy}  •  ${fmtNum(dataset.totalMatchedRecords, dataset.uiLang)}`,
        ],
      ].map(
        ([k, v]) =>
          new TableRow({
            children: [
              new TableCell({
                width: { size: 32, type: WidthType.PERCENTAGE },
                shading: {
                  type: ShadingType.CLEAR,
                  color: 'auto',
                  fill: 'F1F5F9',
                },
                verticalAlign: VerticalAlign.CENTER,
                children: [
                  new Paragraph({
                    bidirectional: isRtl,
                    alignment: align,
                    spacing: { before: 60, after: 60 },
                    children: [
                      new TextRun({
                        text: k,
                        bold: true,
                        size: 19,
                        color: '334155',
                        font,
                        rightToLeft: isRtl,
                      }),
                    ],
                  }),
                ],
              }),
              new TableCell({
                width: { size: 68, type: WidthType.PERCENTAGE },
                shading: {
                  type: ShadingType.CLEAR,
                  color: 'auto',
                  fill: 'FFFFFF',
                },
                verticalAlign: VerticalAlign.CENTER,
                children: [
                  new Paragraph({
                    bidirectional: isRtl,
                    alignment: align,
                    spacing: { before: 60, after: 60 },
                    children: [
                      new TextRun({
                        text: v,
                        size: 19,
                        color: '0F172A',
                        font,
                        rightToLeft: isRtl,
                      }),
                    ],
                  }),
                ],
              }),
            ],
          })
      ),
    }),

    // Executive Summary Narrative
    new Paragraph({
      bidirectional: isRtl,
      alignment: align,
      spacing: { before: 220, after: 80 },
      children: [
        new TextRun({
          text: isRtl ? 'خلاصه اجرایی و توضیحات گزارش' : 'Executive Summary',
          bold: true,
          size: 24,
          color: '1A73E8',
          font,
          rightToLeft: isRtl,
        }),
      ],
    }),
    new Paragraph({
      bidirectional: isRtl,
      alignment: align,
      spacing: { after: 200 },
      shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'EFF6FF' },
      children: [
        new TextRun({
          text: dataset.executiveSummaryText,
          size: 20,
          color: '1E293B',
          font,
          rightToLeft: isRtl,
        }),
      ],
    }),
  ];

  // KPI Summary Grid Table
  if (dataset.kpis.length > 0) {
    docChildren.push(
      new Paragraph({
        bidirectional: isRtl,
        alignment: align,
        spacing: { before: 120, after: 80 },
        children: [
          new TextRun({
            text: isRtl
              ? 'شاخص‌های کلیدی عملکرد (KPIs)'
              : 'Key Performance Indicators (KPIs)',
            bold: true,
            size: 24,
            color: '0F172A',
            font,
            rightToLeft: isRtl,
          }),
        ],
      }),
      new Table({
        visuallyRightToLeft: isRtl,
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            tableHeader: true,
            children: [
              isRtl ? 'شاخص' : 'Metric',
              isRtl ? 'مقدار' : 'Value',
              isRtl ? 'توضیحات' : 'Details',
            ].map(
              (h) =>
                new TableCell({
                  shading: {
                    type: ShadingType.CLEAR,
                    color: 'auto',
                    fill: '1A73E8',
                  },
                  children: [
                    new Paragraph({
                      bidirectional: isRtl,
                      alignment: align,
                      spacing: { before: 60, after: 60 },
                      children: [
                        new TextRun({
                          text: h,
                          bold: true,
                          size: 19,
                          color: 'FFFFFF',
                          font,
                          rightToLeft: isRtl,
                        }),
                      ],
                    }),
                  ],
                })
            ),
          }),
          ...dataset.kpis.map(
            (kpi, i) =>
              new TableRow({
                children: [kpi.label, kpi.value, kpi.subtext || '—'].map(
                  (cellVal, cIdx) =>
                    new TableCell({
                      shading: {
                        type: ShadingType.CLEAR,
                        color: 'auto',
                        fill: i % 2 === 0 ? 'FFFFFF' : 'F8FAFD',
                      },
                      children: [
                        new Paragraph({
                          bidirectional: isRtl,
                          alignment: align,
                          spacing: { before: 50, after: 50 },
                          children: [
                            new TextRun({
                              text: cellVal,
                              bold: cIdx === 1,
                              size: 19,
                              color: cIdx === 1 ? '0F172A' : '334155',
                              font,
                              rightToLeft: isRtl,
                            }),
                          ],
                        }),
                      ],
                    })
                ),
              })
          ),
        ],
      })
    );
  }

  // Data Section Tables
  for (const section of dataset.sections) {
    docChildren.push(
      new Paragraph({
        bidirectional: isRtl,
        alignment: align,
        spacing: { before: 260, after: 90 },
        children: [
          new TextRun({
            text: `${section.title} (${fmtNum(section.rows.length, dataset.uiLang)})`,
            bold: true,
            size: 24,
            color: '0F172A',
            font,
            rightToLeft: isRtl,
          }),
        ],
      })
    );

    const headerRow = new TableRow({
      tableHeader: true,
      children: section.columns.map(
        (col) =>
          new TableCell({
            shading: {
              type: ShadingType.CLEAR,
              color: 'auto',
              fill: '0F172A',
            },
            verticalAlign: VerticalAlign.CENTER,
            children: [
              new Paragraph({
                bidirectional: isRtl,
                alignment: align,
                spacing: { before: 50, after: 50 },
                children: [
                  new TextRun({
                    text: col.header,
                    bold: true,
                    size: 17,
                    color: 'FFFFFF',
                    font,
                    rightToLeft: isRtl,
                  }),
                ],
              }),
            ],
          })
      ),
    });

    const dataRows =
      section.rows.length === 0
        ? [
            new TableRow({
              children: [
                new TableCell({
                  columnSpan: section.columns.length,
                  shading: {
                    type: ShadingType.CLEAR,
                    color: 'auto',
                    fill: 'F8FAFD',
                  },
                  children: [
                    new Paragraph({
                      bidirectional: isRtl,
                      alignment: AlignmentType.CENTER,
                      spacing: { before: 80, after: 80 },
                      children: [
                        new TextRun({
                          text: isRtl
                            ? 'هیچ رکوردی در این بخش یافت نشد.'
                            : 'No matching records found for this section.',
                          italics: true,
                          size: 18,
                          color: '64748B',
                          font,
                          rightToLeft: isRtl,
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
          ]
        : section.rows.map(
            (rowObj, rIdx) =>
              new TableRow({
                children: section.columns.map((col) => {
                  const raw = rowObj[col.key];
                  const valStr =
                    col.numeric && typeof raw === 'number'
                      ? fmtNum(raw, dataset.uiLang)
                      : String(raw ?? '');
                  return new TableCell({
                    shading: {
                      type: ShadingType.CLEAR,
                      color: 'auto',
                      fill: rIdx % 2 === 0 ? 'FFFFFF' : 'F8FAFD',
                    },
                    verticalAlign: VerticalAlign.CENTER,
                    children: [
                      new Paragraph({
                        bidirectional: isRtl,
                        alignment: align,
                        spacing: { before: 40, after: 40 },
                        children: [
                          new TextRun({
                            text: valStr,
                            size: 17,
                            color: '1E293B',
                            font,
                            rightToLeft: isRtl,
                          }),
                        ],
                      }),
                    ],
                  });
                }),
              })
          );

    docChildren.push(
      new Table({
        visuallyRightToLeft: isRtl,
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [headerRow, ...dataRows],
      })
    );
  }

  const doc = new Document({
    creator: 'Promptron Platform',
    title: dataset.reportTitle,
    description: dataset.teamSubtitle,
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 1100,
              bottom: 1000,
              left: 850,
              right: 850,
            },
          },
        },
        headers: {
          default: new Header({ children: headerChildren }),
        },
        footers: {
          default: new Footer({ children: footerChildren }),
        },
        children: docChildren,
      },
    ],
  });

  if (typeof window !== 'undefined' && typeof Blob !== 'undefined') {
    const blob = await Packer.toBlob(doc);
    const arrayBuf = await blob.arrayBuffer();
    return new Uint8Array(arrayBuf);
  }
  const nodeBuf = await Packer.toBuffer(doc);
  return new Uint8Array(nodeBuf);
}

// ============================================================================
// 6. BROWSER BINARY FILE DOWNLOAD HELPER
// ============================================================================

export function downloadBinaryFile(
  bytes: Uint8Array,
  filename: string,
  mimeType: string
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

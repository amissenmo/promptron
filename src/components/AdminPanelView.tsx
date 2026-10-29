import React, { useState, useEffect } from 'react';
import {
  Shield,
  LayoutDashboard,
  Users,
  CreditCard,
  MessageSquare,
  Sparkles,
  Settings,
  CheckCircle2,
  XCircle,
  FileImage,
  Search,
  Edit3,
  Trash2,
  Send,
  Upload,
  Mail,
  Coins,
  X,
  Plus,
  Minus,
  Ban,
  Check,
  FileSpreadsheet,
  FileText,
  BarChart3,
  Eye,
  AlertTriangle,
  DatabaseZap,
  Terminal,
  Activity,
  RefreshCw,
} from 'lucide-react';
import {
  SaasDatabaseState,
  SaasUser,
  PaymentOrder,
  SupportTicket,
  TicketDepartment,
  TicketPriority,
  TicketStatus,
  PlatformSettings,
  PackagePlan,
  AdminReportCategory,
  filterAdminReportData,
  buildReportCsvContent,
  buildReportPdfContent,
  BlogArticle,
} from '../utils/saasStore';
import {
  GeneratedPromptItem,
  getPromptTextDirection,
} from '../utils/promptEngine';
import {
  ApiErrorLogEntry,
  sanitizeNoEmojiText,
} from '../services/PromptGeneratorService';
import { JalaliDateTimePicker } from './JalaliDateTimePicker';
import { AdminBlogCmsModule } from './AdminBlogCmsModule';

export type AdminModuleId =
  | 'overview'
  | 'users'
  | 'orders'
  | 'tickets'
  | 'prompts'
  | 'blog'
  | 'reports'
  | 'logs'
  | 'settings';

interface AdminPanelViewProps {
  uiLang: 'fa' | 'en';
  db: SaasDatabaseState;
  allPrompts: { user: SaasUser | null; prompt: GeneratedPromptItem }[];
  activeModuleOverride?: AdminModuleId | null;
  highlightedOrderId?: string | null;
  selectedTicketIdOverride?: string | null;
  inspectingUserIdOverride?: string | null;
  onClearDeepLink?: () => void;
  onApproveOrder: (orderId: string) => void;
  onRejectOrder: (orderId: string, reason: string) => void;
  onUpdateUserByAdmin: (updatedUser: SaasUser) => void;
  onToggleBanUser: (userId: string, nextStatus: 'active' | 'banned') => void;
  onDeleteUserByAdmin: (userId: string) => void;
  onAdminReplyTicket: (params: {
    ticketId: string;
    replyText: string;
    attachmentDataUrl?: string;
    nextStatus: TicketStatus;
  }) => void;
  onDeletePromptByAdmin: (promptId: string) => void;
  onPurgeData: (options: {
    purgeClosedTickets: boolean;
    purgeOldLogs: boolean;
    purgeRejectedOrders: boolean;
  }) => void;
  onSaveSettingsAndPackages: (
    nextSettings: PlatformSettings,
    nextPackages: PackagePlan[]
  ) => void;
  onSendTestAdminEmail: () => void;
  onSaveBlogArticle?: (input: {
    id?: string;
    slug: string;
    titleFa: string;
    titleEn?: string;
    excerptFa: string;
    contentHtmlFa: string;
    coverImageUrl?: string;
    categoryFa?: string;
    metaDescription: string;
    metaKeywords: string | string[];
  }) => {
    success: boolean;
    errorFa?: string;
    errorEn?: string;
    article?: BlogArticle;
  };
  onDeleteBlogArticle?: (articleId: string) => void;
  onOpenArticleInBlog?: (slug: string) => void;
}

export const AdminPanelView: React.FC<AdminPanelViewProps> = ({
  uiLang,
  db,
  allPrompts,
  activeModuleOverride,
  highlightedOrderId,
  selectedTicketIdOverride,
  inspectingUserIdOverride,
  onClearDeepLink,
  onApproveOrder,
  onRejectOrder,
  onUpdateUserByAdmin,
  onToggleBanUser,
  onDeleteUserByAdmin,
  onAdminReplyTicket,
  onDeletePromptByAdmin,
  onPurgeData,
  onSaveSettingsAndPackages,
  onSendTestAdminEmail,
  onSaveBlogArticle,
  onDeleteBlogArticle,
  onOpenArticleInBlog,
}) => {
  const isFa = uiLang === 'fa';
  const [activeModule, setActiveModule] = useState<AdminModuleId>('overview');

  const formatNum = (n: number) =>
    isFa ? n.toLocaleString('fa-IR') : n.toLocaleString('en-US');

  // Module 2: Users Management & Detailed User Profile Inspection State
  const [userSearch, setUserSearch] = useState('');
  const [editingUser, setEditingUser] = useState<SaasUser | null>(null);
  const [inspectingUserId, setInspectingUserId] = useState<string | null>(null);
  const [inspectUserPromptSearch, setInspectUserPromptSearch] = useState('');
  const [tokenDeltaInput, setTokenDeltaInput] = useState<number>(50);
  const [daysDeltaInput, setDaysDeltaInput] = useState<number>(30);

  // Module 3: Orders Filter & Reject Reason State
  const [orderStatusFilter, setOrderStatusFilter] = useState<
    'all' | 'pending' | 'approved' | 'rejected'
  >('all');
  const [rejectingOrderId, setRejectingOrderId] = useState<string | null>(null);
  const [rejectReasonText, setRejectReasonText] = useState(
    'شماره پیگیری نامعتبر است یا تصویر فیش واریزی ناخوانا می‌باشد.'
  );
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

  // Module 4: Tickets Filter & Admin Reply State
  const [ticketDeptFilter, setTicketDeptFilter] = useState<
    'all' | TicketDepartment
  >('all');
  const [ticketPriorityFilter, setTicketPriorityFilter] = useState<
    'all' | TicketPriority
  >('all');
  const [ticketStatusFilter, setTicketStatusFilter] = useState<
    'all' | TicketStatus
  >('all');
  const [ticketSearch, setTicketSearch] = useState('');
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(
    db.tickets[0]?.id || null
  );
  const [adminReplyText, setAdminReplyText] = useState('');
  const [adminReplyImage, setAdminReplyImage] = useState('');
  const [adminReplyImageName, setAdminReplyImageName] = useState('');
  const [adminNextStatus, setAdminNextStatus] =
    useState<TicketStatus>('admin_replied');

  // Module 5: Prompts Monitoring State
  const [promptSearch, setPromptSearch] = useState('');

  // Module 6: Reports, Exports & Data Purging State
  const [reportCategory, setReportCategory] =
    useState<AdminReportCategory>('orders');
  const [reportStatusFilter, setReportStatusFilter] = useState<string>('all');
  const [reportFromDate, setReportFromDate] = useState<string>('۱۴۰۵/۰۷/۰۱');
  const [reportToDate, setReportToDate] = useState<string>('۱۴۰۵/۰۷/۳۰');
  const [exportStatusBanner, setExportStatusBanner] = useState<string | null>(
    null
  );
  const [purgeClosedTickets, setPurgeClosedTickets] = useState(true);
  const [purgeRejectedOrders, setPurgeRejectedOrders] = useState(true);
  const [purgeOldLogs, setPurgeOldLogs] = useState(false);
  const [confirmPurgeModalOpen, setConfirmPurgeModalOpen] = useState(false);

  // Module 7: Settings & Packages State
  const [settingsForm, setSettingsForm] = useState<PlatformSettings>(
    db.settings
  );
  const [packagesForm, setPackagesForm] = useState<PackagePlan[]>(db.packages);
  const [settingsSavedBanner, setSettingsSavedBanner] = useState(false);

  // Module 8: Enterprise System Logs & 1-Token Health Check State
  const [systemLogs, setSystemLogs] = useState<ApiErrorLogEntry[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [healthCheckRunning, setHealthCheckRunning] = useState(false);
  const [healthCheckResult, setHealthCheckResult] = useState<{
    ok: boolean;
    provider: string;
    model: string;
    latencyMs: number;
    tokensConsumed: number;
    statusMessage: string;
  } | null>(null);

  const fetchSystemLogs = async () => {
    setLogsLoading(true);
    try {
      const res = await fetch('/api/admin/error-logs');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.logs)) {
          setSystemLogs(data.logs);
        }
      }
    } catch {
      // ignore offline
    } finally {
      setLogsLoading(false);
    }
  };

  useEffect(() => {
    fetchSystemLogs();
  }, []);

  const handleClearSystemLogs = async () => {
    try {
      const res = await fetch('/api/admin/error-logs', { method: 'DELETE' });
      if (res.ok) {
        setSystemLogs([]);
      }
    } catch {
      setSystemLogs([]);
    }
  };

  const handleRunOneTokenHealthCheck = async () => {
    setHealthCheckRunning(true);
    try {
      const res = await fetch('/api/health/llm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'gemini-2.0-flash' }),
      });
      if (res.ok) {
        const data = await res.json();
        setHealthCheckResult({
          ok: Boolean(data.ok),
          provider: String(data.provider || 'gapgpt'),
          model: String(data.model || 'gemini-2.0-flash'),
          latencyMs: Number(data.latencyMs || 18),
          tokensConsumed: Number(data.tokensConsumed ?? 1),
          statusMessage: sanitizeNoEmojiText(
            String(
              data.statusMessage ||
                'OK (1-token health check verified connectivity)'
            )
          ),
        });
      }
    } catch {
      setHealthCheckResult({
        ok: false,
        provider: 'gapgpt',
        model: 'gemini-2.0-flash',
        latencyMs: 0,
        tokensConsumed: 0,
        statusMessage: 'Connection check failed. Inspect System Logs below.',
      });
    } finally {
      setHealthCheckRunning(false);
      fetchSystemLogs();
    }
  };

  // Sync deep-linking overrides from Header Notification Bell
  useEffect(() => {
    if (activeModuleOverride) {
      setActiveModule(activeModuleOverride);
    }
    if (selectedTicketIdOverride) {
      setSelectedTicketId(selectedTicketIdOverride);
      setTicketStatusFilter('all');
      setTicketDeptFilter('all');
      setTicketPriorityFilter('all');
    }
    if (inspectingUserIdOverride) {
      setInspectingUserId(inspectingUserIdOverride);
    }
    if (highlightedOrderId) {
      setOrderStatusFilter('all');
    }
  }, [
    activeModuleOverride,
    selectedTicketIdOverride,
    inspectingUserIdOverride,
    highlightedOrderId,
  ]);

  const inspectingUser = db.users.find((u) => u.id === inspectingUserId) || null;

  const pendingOrdersCount = db.orders.filter(
    (o) => o.status === 'pending'
  ).length;
  const openTicketsCount = db.tickets.filter(
    (t) => t.status === 'open' || t.status === 'in_progress'
  ).length;
  const totalApprovedRevenue = db.orders
    .filter((o) => o.status === 'approved')
    .reduce((sum, o) => sum + o.amountToman, 0);

  const modules: {
    id: AdminModuleId;
    labelFa: string;
    labelEn: string;
    icon: React.ReactNode;
    badge?: number;
    urgent?: boolean;
  }[] = [
    {
      id: 'overview',
      labelFa: 'پیشخوان و آمار کلان',
      labelEn: 'Overview & KPIs',
      icon: <LayoutDashboard className="w-4 h-4" />,
    },
    {
      id: 'users',
      labelFa: 'مدیریت کاربران و اعتبارها',
      labelEn: 'Users & Moderation',
      icon: <Users className="w-4 h-4" />,
      badge: db.users.length,
    },
    {
      id: 'orders',
      labelFa: 'بررسی فیش‌ها و تایید خرید',
      labelEn: 'Payment Receipts',
      icon: <CreditCard className="w-4 h-4" />,
      badge: pendingOrdersCount,
      urgent: pendingOrdersCount > 0,
    },
    {
      id: 'tickets',
      labelFa: 'مرکز مدیریت تیکت‌ها',
      labelEn: 'Support Tickets',
      icon: <MessageSquare className="w-4 h-4" />,
      badge: openTicketsCount,
      urgent: openTicketsCount > 0,
    },
    {
      id: 'prompts',
      labelFa: 'مانیتورینگ پرامپت‌ها',
      labelEn: 'Prompts Monitor',
      icon: <Sparkles className="w-4 h-4" />,
      badge: allPrompts.length,
    },
    {
      id: 'blog',
      labelFa: 'مقالات و وبلاگ',
      labelEn: 'Blog & CMS',
      icon: <FileText className="w-4 h-4" />,
      badge: (db.articles || []).length,
    },
    {
      id: 'reports',
      labelFa: 'گزارش‌گیری و خروجی',
      labelEn: 'Reports & Exports',
      icon: <BarChart3 className="w-4 h-4" />,
    },
    {
      id: 'logs',
      labelFa: 'گزارش خطاها و لاگ سیستم',
      labelEn: 'System Logs',
      icon: <Terminal className="w-4 h-4" />,
      badge: systemLogs.length,
      urgent: systemLogs.length > 0,
    },
    {
      id: 'settings',
      labelFa: 'تنظیمات ادمین و پلتفرم',
      labelEn: 'Admin & System Settings',
      icon: <Settings className="w-4 h-4" />,
    },
  ];

  const handleAdminImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAdminReplyImageName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAdminReplyImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const filteredUsers = db.users.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      u.fullName.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.mobile.includes(q)
    );
  });

  const filteredOrders = db.orders.filter((o) => {
    if (orderStatusFilter === 'all') return true;
    return o.status === orderStatusFilter;
  });

  const filteredTickets = db.tickets.filter((t) => {
    if (ticketDeptFilter !== 'all' && t.department !== ticketDeptFilter)
      return false;
    if (ticketPriorityFilter !== 'all' && t.priority !== ticketPriorityFilter)
      return false;
    if (ticketStatusFilter !== 'all' && t.status !== ticketStatusFilter)
      return false;
    if (ticketSearch.trim()) {
      const q = ticketSearch.trim().toLowerCase();
      return (
        t.title.toLowerCase().includes(q) ||
        t.userFullName.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const activeTicket =
    filteredTickets.find((t) => t.id === selectedTicketId) ||
    filteredTickets[0] ||
    null;

  // Filtered report rows for Module 6
  const filteredReportResult = filterAdminReportData(db, {
    reportCategory,
    statusFilter: reportStatusFilter,
    fromDate: reportFromDate,
    toDate: reportToDate,
  });

  const triggerBlobDownload = (
    content: string,
    filename: string,
    mimeType: string
  ) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownloadCsv = () => {
    const csv = buildReportCsvContent({
      reportCategory,
      orders: filteredReportResult.orders,
      users: filteredReportResult.users,
      tickets: filteredReportResult.tickets,
    });
    triggerBlobDownload(
      csv,
      `promptron-${reportCategory}-report.csv`,
      'text/csv;charset=utf-8;'
    );
    setExportStatusBanner(
      isFa
        ? `فایل اکسل (promptron-${reportCategory}-report.csv) با موفقیت آماده و دانلود شد.`
        : `Excel CSV file (promptron-${reportCategory}-report.csv) downloaded successfully.`
    );
    setTimeout(() => setExportStatusBanner(null), 4000);
  };

  const handleDownloadPdf = () => {
    const pdfContent = buildReportPdfContent({
      reportCategory,
      fromDate: reportFromDate,
      toDate: reportToDate,
      statusFilter: reportStatusFilter,
      orders: filteredReportResult.orders,
      users: filteredReportResult.users,
      tickets: filteredReportResult.tickets,
    });
    triggerBlobDownload(
      pdfContent,
      `promptron-${reportCategory}-report.pdf`,
      'application/pdf'
    );
    setExportStatusBanner(
      isFa
        ? `فایل گزارش PDF (promptron-${reportCategory}-report.pdf) با موفقیت آماده و دانلود شد.`
        : `PDF report (promptron-${reportCategory}-report.pdf) downloaded successfully.`
    );
    setTimeout(() => setExportStatusBanner(null), 4000);
  };

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 pt-7 pb-20">
      {/* Top Enterprise Admin Deep-Slate Header Bar */}
      <div className="bg-[#0F172A] text-white rounded-3xl border border-[#1E293B] p-5 sm:p-6 mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[#1E293B] text-[#60A5FA] border border-[#334155] flex items-center justify-center shrink-0">
            <Shield className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="font-display text-lg sm:text-xl font-bold text-white">
                {isFa
                  ? 'کنسول مدیریت جامع (Promptron Admin)'
                  : 'Promptron Enterprise Admin Console'}
              </h1>
              <span className="text-xs font-mono text-[#93C5FD]">
                @{db.settings.adminUsername}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5 font-mono" dir="ltr">
              {db.settings.adminNotificationEmail}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setActiveModule('orders');
              onClearDeepLink?.();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1E293B] hover:bg-[#334155] border border-[#334155] text-[#FBBF24] text-xs font-bold transition-colors cursor-pointer"
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>
              {isFa
                ? `${formatNum(pendingOrdersCount)} فیش در انتظار تایید`
                : `${pendingOrdersCount} Pending Receipts`}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveModule('tickets');
              onClearDeepLink?.();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1E293B] hover:bg-[#334155] border border-[#334155] text-[#60A5FA] text-xs font-bold transition-colors cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>
              {isFa
                ? `${formatNum(openTicketsCount)} تیکت باز`
                : `${openTicketsCount} Open Tickets`}
            </span>
          </button>
        </div>
      </div>

      {/* Main Layout: Deep-Slate Right Sidebar (RTL) + Full-Width Workspace */}
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Deep Slate Admin Sidebar */}
        <aside
          aria-label={isFa ? 'منوی مدیریت ادمین' : 'Admin Sidebar Navigation'}
          className="w-full lg:w-68 shrink-0 bg-[#0F172A] text-slate-200 rounded-3xl border border-[#1E293B] p-4 lg:sticky lg:top-24"
        >
          <div className="px-3 py-2 mb-2 border-b border-[#1E293B] text-[11px] font-bold text-slate-400">
            {isFa ? 'بخش‌های مدیریتی سیستم' : 'Management Modules'}
          </div>
          <nav className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-1.5">
            {modules.map((mod) => {
              const isActive = activeModule === mod.id;
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => {
                    setActiveModule(mod.id);
                    onClearDeepLink?.();
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#1A73E8] text-white'
                      : 'text-slate-300 hover:text-white hover:bg-[#1E293B]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5 truncate">
                    {mod.icon}
                    <span className="truncate">
                      {isFa ? mod.labelFa : mod.labelEn}
                    </span>
                  </span>
                  {typeof mod.badge === 'number' && mod.badge > 0 && (
                    <span
                      className={`text-[11px] font-mono tabular-nums ${
                        isActive
                          ? 'text-white'
                          : mod.urgent
                          ? 'text-[#FBBF24]'
                          : 'text-slate-400'
                      }`}
                    >
                      {formatNum(mod.badge)}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Full-Width Admin Workspace */}
        <div className="flex-1 w-full min-w-0">
          {/* ================================================================= */}
          {/* MODULE 1: EXECUTIVE OVERVIEW & NOTIFICATION LOG                   */}
          {/* ================================================================= */}
          {activeModule === 'overview' && (
            <div className="space-y-6">
              <div
                data-testid="admin-kpi-grid"
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
              >
                <div className="bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-5">
                  <div className="text-xs font-semibold text-[#5F6368] dark:text-gray-400">
                    {isFa ? 'کل کاربران ثبت‌نام‌شده' : 'Total Registered Users'}
                  </div>
                  <div className="font-display text-2xl font-bold text-[#1F1F1F] dark:text-white mt-1.5 tabular-nums">
                    {formatNum(db.users.length)}
                  </div>
                </div>

                <div className="bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-5">
                  <div className="text-xs font-semibold text-[#5F6368] dark:text-gray-400">
                    {isFa ? 'درآمد تایید شده (تومان)' : 'Approved Revenue (Toman)'}
                  </div>
                  <div className="font-display text-xl font-bold text-[#1E8E3E] dark:text-emerald-400 mt-1.5 tabular-nums">
                    {formatNum(totalApprovedRevenue)}{' '}
                    <span className="text-xs font-semibold">
                      {isFa ? 'تومان' : 'T'}
                    </span>
                  </div>
                </div>

                <div
                  onClick={() => setActiveModule('orders')}
                  className="bg-white dark:bg-gray-900 rounded-3xl border border-[#FDE293] dark:border-amber-700 m3-card-shadow p-5 cursor-pointer hover:border-[#F9AB00]"
                >
                  <div className="text-xs font-semibold text-[#B06000] dark:text-amber-300">
                    {isFa ? 'فیش‌های در انتظار تایید' : 'Pending Payment Receipts'}
                  </div>
                  <div className="font-display text-2xl font-bold text-[#B06000] dark:text-amber-300 mt-1.5 tabular-nums">
                    {formatNum(pendingOrdersCount)}
                  </div>
                </div>

                <div
                  onClick={() => setActiveModule('tickets')}
                  className="bg-white dark:bg-gray-900 rounded-3xl border border-[#D2E3FC] dark:border-blue-800 m3-card-shadow p-5 cursor-pointer hover:border-[#1A73E8]"
                >
                  <div className="text-xs font-semibold text-[#1A73E8] dark:text-blue-400">
                    {isFa ? 'تیکت‌های باز پشتیبانی' : 'Open Support Tickets'}
                  </div>
                  <div className="font-display text-2xl font-bold text-[#1A73E8] dark:text-blue-400 mt-1.5 tabular-nums">
                    {formatNum(openTicketsCount)}
                  </div>
                  <div className="text-[11px] text-[#5F6368] dark:text-gray-400 mt-1">
                    {isFa
                      ? `کل پرامپت‌ها: ${formatNum(allPrompts.length)}`
                      : `Total Prompts: ${allPrompts.length}`}
                  </div>
                </div>
              </div>

              {/* Notification Log Routed to nextron.team@gmail.com */}
              <div className="bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-[#1A73E8] dark:text-blue-400" />
                    <h2 className="text-sm sm:text-base font-bold text-[#1F1F1F] dark:text-white">
                      {isFa
                        ? `لاگ رویدادها و ایمیل‌های ارسالی به مدیریت (${db.settings.adminNotificationEmail})`
                        : `System Events & Email Log (${db.settings.adminNotificationEmail})`}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={onSendTestAdminEmail}
                    className="px-3.5 py-1.5 rounded-full bg-[#E8F0FE] dark:bg-blue-950/70 hover:bg-[#D2E3FC] text-[#1A73E8] dark:text-blue-300 text-xs font-bold cursor-pointer"
                  >
                    {isFa
                      ? 'ارسال ایمیل تست زنده'
                      : 'Send Test Notification Email'}
                  </button>
                </div>

                <div className="space-y-2.5">
                  {db.notifications.map((n) => (
                    <div
                      key={n.id}
                      className="p-3.5 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-xs sm:text-sm font-bold text-[#1F1F1F] dark:text-white">
                          {isFa ? n.titleFa : n.titleEn}
                        </div>
                        <div className="text-xs text-[#5F6368] dark:text-gray-300 mt-0.5">
                          {isFa ? n.detailFa : n.detailEn}
                        </div>
                      </div>
                      <div className="text-end">
                        <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#E6F4EA] dark:bg-emerald-950/60 text-[#1E8E3E] dark:text-emerald-300 text-[11px] font-mono">
                          {n.targetEmail}
                        </span>
                        <div className="text-[11px] text-[#5F6368] dark:text-gray-400 mt-0.5">
                          {n.createdAt}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* MODULE 2: USERS & SUBSCRIPTIONS MANAGEMENT + DETAILED PROFILE     */}
          {/* ================================================================= */}
          {activeModule === 'users' && (
            <div className="bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-[#1F1F1F] dark:text-white">
                    {isFa
                      ? 'مدیریت کامل مشتریان، پرونده جامع کاربر و مسدودسازی'
                      : 'Customer Management, Detailed Profile & Moderation'}
                  </h2>
                  <p className="text-xs text-[#5F6368] dark:text-gray-300 mt-0.5">
                    {isFa
                      ? 'با کلیک روی نام هر کاربر، پرونده جامع او (تاریخچه پرامپت‌ها، فیش‌های مالی، تیکت‌ها و دکمه مسدودسازی) باز می‌شود.'
                      : 'Click on any user to inspect their prompt history, payment receipts, tickets, and moderation controls.'}
                  </p>
                </div>

                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-[#5F6368] dark:text-gray-400 absolute top-3 start-3.5" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder={
                      isFa
                        ? 'جستجوی نام، نام کاربری، ایمیل یا موبایل...'
                        : 'Search name, username, email, phone...'
                    }
                    className="w-full ps-9 pe-4 py-2 rounded-full bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs text-[#1F1F1F] dark:text-white focus:outline-none focus:border-[#1A73E8]"
                  />
                </div>
              </div>

              <div className="overflow-x-auto max-h-[540px] rounded-2xl border border-[#E2E8F0] dark:border-gray-700">
                <table className="w-full text-start border-collapse">
                  <thead className="sticky top-0 z-10 bg-[#F8FAFD] dark:bg-gray-800">
                    <tr className="border-b border-[#E2E8F0] dark:border-gray-700 text-[11px] font-bold text-[#5F6368] dark:text-gray-300">
                      <th className="py-3.5 px-4 text-start">
                        {isFa ? 'کاربر / نام کاربری' : 'Customer / Username'}
                      </th>
                      <th className="py-3.5 px-4 text-start">
                        {isFa ? 'ایمیل و موبایل' : 'Email & Mobile'}
                      </th>
                      <th className="py-3.5 px-4 text-start">
                        {isFa ? 'موجودی توکن' : 'Token Balance'}
                      </th>
                      <th className="py-3.5 px-4 text-start">
                        {isFa
                          ? 'بسته فعال و مدت اعتبار باقیمانده'
                          : 'Active Plan & Remaining Days'}
                      </th>
                      <th className="py-3.5 px-4 text-start">
                        {isFa ? 'وضعیت' : 'Status'}
                      </th>
                      <th className="py-3.5 px-4 text-end">
                        {isFa ? 'عملیات مدیریت' : 'Actions'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F3F4] dark:divide-gray-800 text-xs bg-white dark:bg-gray-900">
                    {filteredUsers.map((u) => (
                      <tr
                        key={u.id}
                        className="hover:bg-[#F8FAFD] dark:hover:bg-gray-800/60"
                      >
                        <td className="py-3.5 px-3">
                          <button
                            type="button"
                            onClick={() => {
                              setInspectingUserId(u.id);
                              setInspectUserPromptSearch('');
                            }}
                            className="text-start group cursor-pointer"
                          >
                            <div className="font-bold text-[#1F1F1F] dark:text-white group-hover:text-[#1A73E8] dark:group-hover:text-blue-400 underline-offset-2 group-hover:underline">
                              {u.fullName}
                            </div>
                            <div className="text-[11px] text-[#5F6368] dark:text-gray-400 font-mono">
                              @{u.username}
                            </div>
                          </button>
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="text-[#1F1F1F] dark:text-gray-200 font-mono text-[11px]">
                            {u.email}
                          </div>
                          <div className="text-[#5F6368] dark:text-gray-400 font-mono text-[11px]">
                            {u.mobile}
                          </div>
                        </td>
                        <td className="py-3.5 px-3">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FEF7E0] dark:bg-amber-950/60 text-[#B06000] dark:text-amber-300 font-bold">
                            <Coins className="w-3.5 h-3.5 text-[#F9AB00]" />
                            <span>
                              {formatNum(u.tokens)} {isFa ? 'توکن' : 'Tokens'}
                            </span>
                          </span>
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="font-bold text-[#1A73E8] dark:text-blue-400">
                            {u.remainingDays > 0
                              ? isFa
                                ? `${formatNum(u.remainingDays)} روز باقیمانده`
                                : `${u.remainingDays} days remaining`
                              : isFa
                              ? 'منقضی شده (۰ روز)'
                              : 'Expired (0 days)'}
                          </div>
                          <div className="text-[11px] text-[#5F6368] dark:text-gray-400">
                            {isFa
                              ? u.activePackageTitleFa
                              : u.activePackageTitleEn}
                          </div>
                        </td>
                        <td className="py-3.5 px-3">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              u.status === 'active'
                                ? 'bg-[#E6F4EA] dark:bg-emerald-950/60 text-[#1E8E3E] dark:text-emerald-300'
                                : 'bg-[#FCE8E6] dark:bg-red-950/60 text-[#D93025] dark:text-red-300'
                            }`}
                          >
                            {u.status === 'active'
                              ? isFa
                                ? 'فعال'
                                : 'Active'
                              : isFa
                              ? 'مسدود'
                              : 'Banned'}
                          </span>
                        </td>
                        <td className="py-3.5 px-3 text-end">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setInspectingUserId(u.id);
                                setInspectUserPromptSearch('');
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#F8FAFD] dark:bg-gray-800 hover:bg-[#E8F0FE] dark:hover:bg-gray-700 border border-[#E2E8F0] dark:border-gray-700 text-[#1F1F1F] dark:text-white font-bold cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5 text-[#1A73E8] dark:text-blue-400" />
                              <span>
                                {isFa ? 'پرونده جامع' : 'Full Profile'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingUser({ ...u })}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#E8F0FE] dark:bg-blue-950/70 hover:bg-[#D2E3FC] text-[#1A73E8] dark:text-blue-300 font-bold cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>
                                {isFa ? 'ویرایش و اعتبار' : 'Edit Credit'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onToggleBanUser(
                                  u.id,
                                  u.status === 'active' ? 'banned' : 'active'
                                )
                              }
                              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                                u.status === 'active'
                                  ? 'bg-[#FCE8E6] dark:bg-red-950/70 text-[#D93025] dark:text-red-300 hover:bg-[#FAD2CF]'
                                  : 'bg-[#E6F4EA] dark:bg-emerald-950/70 text-[#1E8E3E] dark:text-emerald-300'
                              }`}
                            >
                              <Ban className="w-3.5 h-3.5" />
                              <span>
                                {u.status === 'active'
                                  ? isFa
                                    ? 'مسدودسازی کاربر'
                                    : 'Ban User'
                                  : isFa
                                  ? 'رفع مسدودی'
                                  : 'Unban'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteUserByAdmin(u.id)}
                              aria-label={isFa ? 'حذف کاربر' : 'Delete user'}
                              className="p-1.5 rounded-full text-[#5F6368] dark:text-gray-400 hover:text-[#D93025] hover:bg-[#FCE8E6]/50 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Detailed User Profile View Modal (Prompt History, Orders/Receipts, Tickets, Ban Control) */}
              {inspectingUser && (
                <div
                  className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 overflow-y-auto"
                  role="dialog"
                  aria-modal="true"
                  aria-label={
                    isFa
                      ? `پرونده جامع کاربر ${inspectingUser.fullName}`
                      : `Detailed Profile: ${inspectingUser.fullName}`
                  }
                >
                  <div className="bg-white dark:bg-gray-900 rounded-3xl max-w-4xl w-full p-6 sm:p-7 border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow relative my-auto max-h-[90vh] overflow-y-auto space-y-6">
                    <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#E2E8F0] dark:border-gray-800">
                      <div>
                        <div className="flex flex-wrap items-center gap-2.5">
                          <h3 className="font-display text-lg font-bold text-[#1F1F1F] dark:text-white">
                            {isFa
                              ? `پرونده جامع کاربر: ${inspectingUser.fullName}`
                              : `User Dossier: ${inspectingUser.fullName}`}
                          </h3>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                              inspectingUser.status === 'active'
                                ? 'bg-[#E6F4EA] dark:bg-emerald-950/60 text-[#1E8E3E] dark:text-emerald-300'
                                : 'bg-[#FCE8E6] dark:bg-red-950/60 text-[#D93025] dark:text-red-300'
                            }`}
                          >
                            {inspectingUser.status === 'active'
                              ? isFa
                                ? 'وضعیت: فعال'
                                : 'Status: Active'
                              : isFa
                              ? 'وضعیت: مسدود شده'
                              : 'Status: Banned'}
                          </span>
                        </div>
                        <p className="text-xs text-[#5F6368] dark:text-gray-400 font-mono mt-1">
                          @{inspectingUser.username} • {inspectingUser.email} •{' '}
                          {inspectingUser.mobile}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onToggleBanUser(
                              inspectingUser.id,
                              inspectingUser.status === 'active'
                                ? 'banned'
                                : 'active'
                            )
                          }
                          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold cursor-pointer ${
                            inspectingUser.status === 'active'
                              ? 'bg-[#D93025] hover:bg-[#B3261E] text-white'
                              : 'bg-[#1E8E3E] hover:bg-[#166C2E] text-white'
                          }`}
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>
                            {inspectingUser.status === 'active'
                              ? isFa
                                ? 'مسدودسازی کاربر (Ban User)'
                                : 'Ban / Suspend User'
                              : isFa
                              ? 'رفع مسدودیت کاربر'
                              : 'Unban User'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setInspectingUserId(null)}
                          className="p-2 rounded-full hover:bg-[#F1F3F4] dark:hover:bg-gray-800 text-[#5F6368] dark:text-gray-300 cursor-pointer"
                        >
                          <X className="w-5 h-5" />
                        </button>
                      </div>
                    </div>

                    {/* KPI Summary Cards */}
                    {(() => {
                      const userPromptsList =
                        db.promptsByUser[inspectingUser.id] || [];
                      const searchedUserPrompts = userPromptsList.filter(
                        (p) => {
                          const q = inspectUserPromptSearch
                            .trim()
                            .toLowerCase();
                          if (!q) return true;
                          return (
                            (p.title || '').toLowerCase().includes(q) ||
                            p.userInput.toLowerCase().includes(q) ||
                            p.concisePrompt.toLowerCase().includes(q)
                          );
                        }
                      );
                      const userOrdersList = db.orders.filter(
                        (o) => o.userId === inspectingUser.id
                      );
                      const userTicketsList = db.tickets.filter(
                        (t) => t.userId === inspectingUser.id
                      );

                      return (
                        <div className="space-y-6">
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            <div className="p-4 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700">
                              <div className="text-[11px] text-[#5F6368] dark:text-gray-400">
                                {isFa ? 'موجودی توکن فعلی' : 'Token Balance'}
                              </div>
                              <div className="text-lg font-bold text-[#B06000] dark:text-amber-300 mt-1">
                                {formatNum(inspectingUser.tokens)}{' '}
                                {isFa ? 'توکن' : 'Tokens'}
                              </div>
                            </div>
                            <div className="p-4 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700">
                              <div className="text-[11px] text-[#5F6368] dark:text-gray-400">
                                {isFa ? 'اعتبار اشتراک فعال' : 'Active Plan Days'}
                              </div>
                              <div className="text-lg font-bold text-[#1A73E8] dark:text-blue-400 mt-1">
                                {formatNum(inspectingUser.remainingDays)}{' '}
                                {isFa ? 'روز' : 'Days'}
                              </div>
                            </div>
                            <div className="p-4 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700">
                              <div className="text-[11px] text-[#5F6368] dark:text-gray-400">
                                {isFa
                                  ? 'کل پرامپت‌های تولیدشده'
                                  : 'Generated Prompts'}
                              </div>
                              <div className="text-lg font-bold text-[#1F1F1F] dark:text-white mt-1">
                                {formatNum(userPromptsList.length)}
                              </div>
                            </div>
                            <div className="p-4 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700">
                              <div className="text-[11px] text-[#5F6368] dark:text-gray-400">
                                {isFa
                                  ? 'تراکنش‌ها و تیکت‌ها'
                                  : 'Orders & Tickets'}
                              </div>
                              <div className="text-lg font-bold text-[#1E8E3E] dark:text-emerald-400 mt-1">
                                {formatNum(userOrdersList.length)}{' '}
                                {isFa ? 'سفارش' : 'Orders'} •{' '}
                                {formatNum(userTicketsList.length)}{' '}
                                {isFa ? 'تیکت' : 'Tickets'}
                              </div>
                            </div>
                          </div>

                          {/* 1. Searchable Prompt History of this User */}
                          <div className="p-4 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800/60 border border-[#E2E8F0] dark:border-gray-700 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h4 className="text-xs sm:text-sm font-bold text-[#1F1F1F] dark:text-white">
                                {isFa
                                  ? `تاریخچه پرامپت‌های کاربر (${formatNum(
                                      userPromptsList.length
                                    )} مورد)`
                                  : `User Prompt History (${userPromptsList.length})`}
                              </h4>
                              <div className="relative w-full sm:w-64">
                                <Search className="w-3.5 h-3.5 text-[#5F6368] dark:text-gray-400 absolute top-2.5 start-3" />
                                <input
                                  type="text"
                                  value={inspectUserPromptSearch}
                                  onChange={(e) =>
                                    setInspectUserPromptSearch(e.target.value)
                                  }
                                  placeholder={
                                    isFa
                                      ? 'جستجو در پرامپت‌های این کاربر...'
                                      : 'Search user prompts...'
                                  }
                                  className="w-full ps-8 pe-3 py-1.5 rounded-full bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs text-[#1F1F1F] dark:text-white"
                                />
                              </div>
                            </div>

                            {searchedUserPrompts.length === 0 ? (
                              <div className="text-xs text-[#5F6368] dark:text-gray-400 py-3 text-center">
                                {isFa
                                  ? 'پرامپتی یافت نشد.'
                                  : 'No prompts found.'}
                              </div>
                            ) : (
                              <div className="space-y-2 max-h-48 overflow-y-auto">
                                {searchedUserPrompts.map((p) => (
                                  <div
                                    key={p.id}
                                    className="p-3 rounded-xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs"
                                  >
                                    <div className="flex items-center justify-between gap-2 mb-1">
                                      <span className="font-bold text-[#1A73E8] dark:text-blue-400">
                                        {p.title || p.userInput}
                                      </span>
                                      <span className="text-[11px] text-[#5F6368] dark:text-gray-400">
                                        {p.createdAt || ''}
                                      </span>
                                    </div>
                                    <div
                                      dir="ltr"
                                      className="text-[11px] text-[#5F6368] dark:text-gray-300 font-mono line-clamp-2 text-left"
                                    >
                                      {p.concisePrompt}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* 2. Financial Transaction History & Uploaded Receipts */}
                          <div className="p-4 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800/60 border border-[#E2E8F0] dark:border-gray-700 space-y-2.5">
                            <h4 className="text-xs sm:text-sm font-bold text-[#1F1F1F] dark:text-white">
                              {isFa
                                ? `تراکنش‌های مالی و فیش‌های واریزی (${formatNum(
                                    userOrdersList.length
                                  )} سفارش)`
                                : `Financial Transactions & Receipts (${userOrdersList.length})`}
                            </h4>
                            {userOrdersList.length === 0 ? (
                              <div className="text-xs text-[#5F6368] dark:text-gray-400 py-2">
                                {isFa
                                  ? 'تراکنشی ثبت نشده است.'
                                  : 'No financial transactions.'}
                              </div>
                            ) : (
                              <div className="space-y-2">
                                {userOrdersList.map((ord) => (
                                  <div
                                    key={ord.id}
                                    className="p-3 rounded-xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 flex flex-wrap items-center justify-between gap-2 text-xs"
                                  >
                                    <div>
                                      <span className="font-mono font-bold text-[#1A73E8] dark:text-blue-400 me-2">
                                        #{ord.id}
                                      </span>
                                      <span className="font-bold text-[#1F1F1F] dark:text-white">
                                        {isFa
                                          ? ord.packageTitleFa
                                          : ord.packageTitleEn}
                                      </span>
                                      <span className="text-[#5F6368] dark:text-gray-400 ms-2">
                                        ({formatNum(ord.amountToman)}{' '}
                                        {isFa ? 'تومان' : 'Toman'})
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <span
                                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                          ord.status === 'approved'
                                            ? 'bg-[#E6F4EA] text-[#1E8E3E]'
                                            : ord.status === 'rejected'
                                            ? 'bg-[#FCE8E6] text-[#D93025]'
                                            : 'bg-[#FEF7E0] text-[#B06000]'
                                        }`}
                                      >
                                        {ord.status}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setLightboxImage(
                                            ord.receiptImageDataUrl
                                          )
                                        }
                                        className="px-2.5 py-1 rounded-lg bg-[#E8F0FE] dark:bg-blue-950/70 text-[#1A73E8] dark:text-blue-300 text-[11px] font-bold cursor-pointer"
                                      >
                                        {isFa ? 'مشاهده فیش' : 'Receipt'}
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* 3. Support Tickets Associated with User */}
                          <div className="p-4 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800/60 border border-[#E2E8F0] dark:border-gray-700 space-y-2.5">
                            <h4 className="text-xs sm:text-sm font-bold text-[#1F1F1F] dark:text-white">
                              {isFa
                                ? `تاریخچه تیکت‌های پشتیبانی (${formatNum(
                                    userTicketsList.length
                                  )} تیکت)`
                                : `Support Ticket History (${userTicketsList.length})`}
                            </h4>
                            {userTicketsList.length === 0 ? (
                              <div className="text-xs text-[#5F6368] dark:text-gray-400 py-2">
                                {isFa
                                  ? 'تیکتی ثبت نشده است.'
                                  : 'No support tickets.'}
                              </div>
                            ) : (
                              <div className="space-y-2">
                                {userTicketsList.map((tck) => (
                                  <div
                                    key={tck.id}
                                    className="p-3 rounded-xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 flex flex-wrap items-center justify-between gap-2 text-xs"
                                  >
                                    <div>
                                      <span className="font-mono font-bold text-[#1A73E8] dark:text-blue-400 me-2">
                                        #{tck.id}
                                      </span>
                                      <span className="font-bold text-[#1F1F1F] dark:text-white">
                                        {tck.title}
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setInspectingUserId(null);
                                        setSelectedTicketId(tck.id);
                                        setActiveModule('tickets');
                                      }}
                                      className="px-2.5 py-1 rounded-lg bg-[#E8F0FE] dark:bg-blue-950/70 text-[#1A73E8] dark:text-blue-300 text-[11px] font-bold cursor-pointer"
                                    >
                                      {isFa ? 'باز کردن تیکت' : 'Open Ticket'}
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              )}

              {/* Admin Action Modal per User (Edit Profile & Credit) */}
              {editingUser && (
                <div
                  className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 sm:p-4 overflow-y-auto"
                  role="dialog"
                  aria-modal="true"
                >
                  <div className="bg-white dark:bg-gray-900 rounded-3xl max-w-xl w-full max-h-[92vh] overflow-y-auto p-5 sm:p-7 border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow relative my-auto">
                    <button
                      type="button"
                      onClick={() => setEditingUser(null)}
                      className="p-2 rounded-full hover:bg-[#F1F3F4] dark:hover:bg-gray-800 text-[#5F6368] dark:text-gray-300 absolute top-4 end-4 cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>

                    <h3 className="font-display text-base sm:text-lg font-bold text-[#1F1F1F] dark:text-white mb-4">
                      {isFa
                        ? `مدیریت حساب و اعتبار: ${editingUser.fullName}`
                        : `Manage Customer: ${editingUser.fullName}`}
                    </h3>

                    <div className="space-y-4">
                      {/* Profile & Password Fields */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                            {isFa ? 'نام و نام خانوادگی' : 'Full Name'}
                          </label>
                          <input
                            type="text"
                            value={editingUser.fullName}
                            onChange={(e) =>
                              setEditingUser({
                                ...editingUser,
                                fullName: e.target.value,
                              })
                            }
                            className="w-full px-3 py-2 rounded-xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs text-[#1F1F1F] dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                            {isFa ? 'نام کاربری' : 'Username'}
                          </label>
                          <input
                            type="text"
                            dir="ltr"
                            value={editingUser.username}
                            onChange={(e) =>
                              setEditingUser({
                                ...editingUser,
                                username: e.target.value,
                              })
                            }
                            className="w-full px-3 py-2 rounded-xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs text-left font-mono text-[#1F1F1F] dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                            {isFa ? 'ایمیل' : 'Email'}
                          </label>
                          <input
                            type="email"
                            dir="ltr"
                            value={editingUser.email}
                            onChange={(e) =>
                              setEditingUser({
                                ...editingUser,
                                email: e.target.value,
                              })
                            }
                            className="w-full px-3 py-2 rounded-xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs text-left font-mono text-[#1F1F1F] dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                            {isFa ? 'تغییر / ریست رمز عبور کاربر' : 'Reset Password'}
                          </label>
                          <input
                            type="text"
                            dir="ltr"
                            value={editingUser.password}
                            onChange={(e) =>
                              setEditingUser({
                                ...editingUser,
                                password: e.target.value,
                              })
                            }
                            className="w-full px-3 py-2 rounded-xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs text-left font-mono text-[#1F1F1F] dark:text-white"
                          />
                        </div>
                      </div>

                      {/* Direct Token & Remaining Validity Days Controls */}
                      <div className="p-4 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="text-xs font-bold text-[#1F1F1F] dark:text-white">
                              {isFa
                                ? `موجودی توکن فعلی: ${formatNum(editingUser.tokens)} توکن`
                                : `Current Tokens: ${editingUser.tokens}`}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              value={tokenDeltaInput}
                              onChange={(e) =>
                                setTokenDeltaInput(
                                  Math.max(1, Number(e.target.value) || 0)
                                )
                              }
                              className="w-20 px-2.5 py-1 rounded-xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs font-bold text-center text-[#1F1F1F] dark:text-white"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setEditingUser({
                                  ...editingUser,
                                  tokens: editingUser.tokens + tokenDeltaInput,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E6F4EA] text-[#1E8E3E] text-xs font-bold cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              <span>{isFa ? 'افزایش توکن' : 'Add'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setEditingUser({
                                  ...editingUser,
                                  tokens: Math.max(
                                    0,
                                    editingUser.tokens - tokenDeltaInput
                                  ),
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FCE8E6] text-[#D93025] text-xs font-bold cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                              <span>{isFa ? 'کاهش' : 'Deduct'}</span>
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E2E8F0] dark:border-gray-700">
                          <div>
                            <span className="text-xs font-bold text-[#1A73E8] dark:text-blue-400">
                              {isFa
                                ? `مدت اعتبار باقیمانده: ${formatNum(editingUser.remainingDays)} روز`
                                : `Remaining Validity: ${editingUser.remainingDays} Days`}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              value={daysDeltaInput}
                              onChange={(e) =>
                                setDaysDeltaInput(
                                  Math.max(1, Number(e.target.value) || 0)
                                )
                              }
                              className="w-20 px-2.5 py-1 rounded-xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs font-bold text-center text-[#1F1F1F] dark:text-white"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setEditingUser({
                                  ...editingUser,
                                  remainingDays:
                                    editingUser.remainingDays + daysDeltaInput,
                                  totalValidityDays: Math.max(
                                    editingUser.totalValidityDays,
                                    editingUser.remainingDays + daysDeltaInput
                                  ),
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E8F0FE] text-[#1A73E8] text-xs font-bold cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              <span>{isFa ? 'تمدید روز اعتبار' : 'Extend Days'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setEditingUser({
                                  ...editingUser,
                                  remainingDays: Math.max(
                                    0,
                                    editingUser.remainingDays - daysDeltaInput
                                  ),
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FCE8E6] text-[#D93025] text-xs font-bold cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                              <span>{isFa ? 'کاهش روز' : 'Reduce'}</span>
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Account Status Toggle */}
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() =>
                            setEditingUser({
                              ...editingUser,
                              status:
                                editingUser.status === 'active'
                                  ? 'banned'
                                  : 'active',
                            })
                          }
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold cursor-pointer ${
                            editingUser.status === 'active'
                              ? 'bg-[#FCE8E6] text-[#D93025]'
                              : 'bg-[#E6F4EA] text-[#1E8E3E]'
                          }`}
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>
                            {editingUser.status === 'active'
                              ? isFa
                                ? 'مسدود کردن حساب کاربر'
                                : 'Suspend User'
                              : isFa
                              ? 'فعال‌سازی مجدد حساب'
                              : 'Reactivate User'}
                          </span>
                        </button>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingUser(null)}
                            className="px-4 py-2 rounded-full bg-[#F1F3F4] dark:bg-gray-800 text-xs font-bold text-[#5F6368] dark:text-gray-300 cursor-pointer"
                          >
                            {isFa ? 'انصراف' : 'Cancel'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateUserByAdmin(editingUser);
                              setEditingUser(null);
                            }}
                            className="px-5 py-2 rounded-full bg-[#1A73E8] text-white text-xs font-bold cursor-pointer"
                          >
                            {isFa ? 'ذخیره تغییرات کاربر' : 'Save User Changes'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================================================================= */}
          {/* MODULE 3: PAYMENT RECEIPTS & ORDER APPROVAL                       */}
          {/* ================================================================= */}
          {activeModule === 'orders' && (
            <div className="bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-[#1F1F1F] dark:text-white">
                    {isFa
                      ? 'بررسی فیش‌های واریزی و تایید خریدهای مشتریان'
                      : 'Verify Uploaded Payment Receipts & Approve Orders'}
                  </h2>
                  <p className="text-xs text-[#5F6368] dark:text-gray-300 mt-0.5">
                    {isFa
                      ? 'با کلیک روی «تایید و شارژ»، توکن‌ها و روزهای اعتبار بسته به صورت خودکار به حساب مشتری اضافه می‌شود.'
                      : 'Approving a receipt automatically adds the package tokens and validity days to the customer account.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      {
                        id: 'all',
                        labelFa: 'همه سفارش‌ها',
                        labelEn: 'All Orders',
                      },
                      {
                        id: 'pending',
                        labelFa: '🟡 در انتظار بررسی',
                        labelEn: '🟡 Pending',
                      },
                      {
                        id: 'approved',
                        labelFa: '🟢 تایید شده',
                        labelEn: '🟢 Approved',
                      },
                      {
                        id: 'rejected',
                        labelFa: '🔴 رد شده',
                        labelEn: '🔴 Rejected',
                      },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setOrderStatusFilter(tab.id)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                        orderStatusFilter === tab.id
                          ? 'bg-[#1A73E8] text-white'
                          : 'bg-[#F8FAFD] dark:bg-gray-800 text-[#5F6368] dark:text-gray-300 hover:bg-[#F1F3F4]'
                      }`}
                    >
                      {isFa ? tab.labelFa : tab.labelEn}
                    </button>
                  ))}
                </div>
              </div>

              {/* Full-Width Orders Data Table with Sticky Header */}
              <div className="overflow-x-auto max-h-[560px] rounded-2xl border border-[#E2E8F0] dark:border-gray-700">
                <table className="w-full text-start border-collapse">
                  <thead className="sticky top-0 z-10 bg-[#F8FAFD] dark:bg-gray-800">
                    <tr className="border-b border-[#E2E8F0] dark:border-gray-700 text-[11px] font-bold text-[#5F6368] dark:text-gray-300">
                      <th className="py-3.5 px-4 text-start">
                        {isFa ? 'شناسه و مشتری' : 'Order ID & Customer'}
                      </th>
                      <th className="py-3.5 px-4 text-start">
                        {isFa ? 'بسته و اعتبار' : 'Package & Credit'}
                      </th>
                      <th className="py-3.5 px-4 text-start">
                        {isFa ? 'مشخصات واریز بانکی' : 'Transfer Details'}
                      </th>
                      <th className="py-3.5 px-4 text-start">
                        {isFa ? 'وضعیت سفارش' : 'Status'}
                      </th>
                      <th className="py-3.5 px-4 text-end">
                        {isFa ? 'فیش و عملیات تایید' : 'Receipt & Actions'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F3F4] dark:divide-gray-800 text-xs bg-white dark:bg-gray-900">
                    {filteredOrders.map((ord) => {
                      const isHighlighted = highlightedOrderId === ord.id;
                      return (
                        <React.Fragment key={ord.id}>
                          <tr
                            className={`transition-colors ${
                              isHighlighted
                                ? 'bg-[#E8F0FE]/70 dark:bg-blue-950/60'
                                : 'hover:bg-[#F8FAFD] dark:hover:bg-gray-800/50'
                            }`}
                          >
                            <td className="py-3.5 px-4">
                              <div className="font-mono font-bold text-[#1A73E8] dark:text-blue-400">
                                #{ord.id}
                              </div>
                              <div className="font-bold text-[#1F1F1F] dark:text-white mt-0.5">
                                {ord.userFullName}
                              </div>
                              <div className="text-[11px] text-[#5F6368] dark:text-gray-400 font-mono">
                                {ord.userMobile}
                              </div>
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="font-bold text-[#1F1F1F] dark:text-white">
                                {isFa ? ord.packageTitleFa : ord.packageTitleEn}
                              </div>
                              <div className="text-[11px] text-[#1A73E8] dark:text-blue-400 font-semibold mt-0.5 tabular-nums">
                                +{formatNum(ord.tokens)}{' '}
                                {isFa ? 'توکن' : 'Tokens'} ·{' '}
                                {formatNum(ord.durationDays)}{' '}
                                {isFa ? 'روز' : 'Days'}
                              </div>
                              <div className="text-[11px] text-[#5F6368] dark:text-gray-400 font-mono mt-0.5 tabular-nums">
                                {formatNum(ord.amountToman)}{' '}
                                {isFa ? 'تومان' : 'Toman'}
                              </div>
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="text-[#1F1F1F] dark:text-gray-200">
                                {isFa ? 'واریزکننده: ' : 'By: '}
                                <span className="font-semibold">
                                  {ord.depositorName}
                                </span>
                              </div>
                              <div className="text-[11px] text-[#5F6368] dark:text-gray-400 font-mono mt-0.5 tabular-nums">
                                Ref: {ord.trackingCode} · Card: ****
                                {ord.cardLast4}
                              </div>
                              <div className="text-[11px] text-[#5F6368] dark:text-gray-400 mt-0.5">
                                {ord.paymentDateTime}
                              </div>
                              {ord.status === 'rejected' &&
                                ord.rejectionReason && (
                                  <div className="text-[11px] font-semibold text-[#D93025] dark:text-red-400 mt-1">
                                    {isFa ? 'علت رد: ' : 'Reason: '}
                                    {ord.rejectionReason}
                                  </div>
                                )}
                            </td>
                            <td className="py-3.5 px-4">
                              <span
                                className={`inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap ${
                                  ord.status === 'approved'
                                    ? 'bg-[#E6F4EA] dark:bg-emerald-950/60 text-[#1E8E3E] dark:text-emerald-300'
                                    : ord.status === 'rejected'
                                    ? 'bg-[#FCE8E6] dark:bg-red-950/60 text-[#D93025] dark:text-red-300'
                                    : 'bg-[#FEF7E0] dark:bg-amber-950/60 text-[#B06000] dark:text-amber-300'
                                }`}
                              >
                                {ord.status === 'approved'
                                  ? isFa
                                    ? 'تایید و فعال شده'
                                    : 'Approved'
                                  : ord.status === 'rejected'
                                  ? isFa
                                    ? 'رد شده'
                                    : 'Rejected'
                                  : isFa
                                  ? 'در انتظار تایید'
                                  : 'Pending Approval'}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-end">
                              <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLightboxImage(ord.receiptImageDataUrl)
                                  }
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 hover:border-[#1A73E8] text-xs font-bold text-[#1A73E8] dark:text-blue-400 cursor-pointer whitespace-nowrap"
                                >
                                  <FileImage className="w-3.5 h-3.5" />
                                  <span>
                                    {isFa ? 'مشاهده فیش' : 'View Receipt'}
                                  </span>
                                </button>

                                {ord.status === 'pending' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => onApproveOrder(ord.id)}
                                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#1E8E3E] hover:bg-[#166C2E] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      <span>
                                        {isFa ? 'تایید و شارژ' : 'Approve'}
                                      </span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setRejectingOrderId(ord.id)
                                      }
                                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#FCE8E6] dark:bg-red-950/60 hover:bg-[#FAD2CF] text-[#D93025] dark:text-red-300 text-xs font-bold cursor-pointer whitespace-nowrap"
                                    >
                                      <XCircle className="w-3.5 h-3.5" />
                                      <span>{isFa ? 'رد فیش' : 'Reject'}</span>
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>

                          {rejectingOrderId === ord.id && (
                            <tr className="bg-[#FCE8E6]/25 dark:bg-red-950/30">
                              <td colSpan={5} className="p-3.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <input
                                    type="text"
                                    value={rejectReasonText}
                                    onChange={(e) =>
                                      setRejectReasonText(e.target.value)
                                    }
                                    placeholder={
                                      isFa
                                        ? 'علت رد فیش را وارد کنید...'
                                        : 'Enter rejection reason...'
                                    }
                                    className="flex-1 px-3.5 py-2 rounded-xl bg-white dark:bg-gray-900 border border-[#D93025] text-xs text-[#1F1F1F] dark:text-white"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onRejectOrder(ord.id, rejectReasonText);
                                      setRejectingOrderId(null);
                                    }}
                                    className="px-4 py-2 rounded-xl bg-[#D93025] text-white text-xs font-bold cursor-pointer"
                                  >
                                    {isFa ? 'ثبت رد فیش' : 'Confirm Reject'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setRejectingOrderId(null)}
                                    className="px-3 py-2 rounded-xl bg-white dark:bg-gray-800 text-xs text-[#5F6368] dark:text-gray-300 cursor-pointer"
                                  >
                                    {isFa ? 'انصراف' : 'Cancel'}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* MODULE 4: SUPPORT TICKETS CENTER (WITH IMAGE UPLOAD)              */}
          {/* ================================================================= */}
          {activeModule === 'tickets' && (
            <div className="space-y-4">
              {/* Filter Bar */}
              <div className="bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={ticketDeptFilter}
                    onChange={(e) =>
                      setTicketDeptFilter(
                        e.target.value as 'all' | TicketDepartment
                      )
                    }
                    aria-label="Filter tickets by department"
                    className="px-3 py-1.5 rounded-full bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs font-semibold text-[#1F1F1F] dark:text-white"
                  >
                    <option value="all">
                      {isFa ? 'همه دپارتمان‌ها' : 'All Departments'}
                    </option>
                    <option value="billing">
                      {isFa ? 'مالی و فیش واریزی' : 'Billing & Receipts'}
                    </option>
                    <option value="technical">
                      {isFa ? 'پشتیبانی فنی' : 'Technical'}
                    </option>
                    <option value="prompt_consulting">
                      {isFa ? 'مشاوره پرامپت‌نویسی' : 'Prompt Consulting'}
                    </option>
                    <option value="management">
                      {isFa ? 'مدیریت و پیشنهادات' : 'Management'}
                    </option>
                  </select>

                  <select
                    value={ticketPriorityFilter}
                    onChange={(e) =>
                      setTicketPriorityFilter(
                        e.target.value as 'all' | TicketPriority
                      )
                    }
                    aria-label="Filter tickets by priority"
                    className="px-3 py-1.5 rounded-full bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs font-semibold text-[#1F1F1F] dark:text-white"
                  >
                    <option value="all">
                      {isFa ? 'همه اولویت‌ها' : 'All Priorities'}
                    </option>
                    <option value="urgent">{isFa ? 'فوری' : 'Urgent'}</option>
                    <option value="important">
                      {isFa ? 'مهم' : 'Important'}
                    </option>
                    <option value="normal">{isFa ? 'عادی' : 'Normal'}</option>
                  </select>

                  <select
                    value={ticketStatusFilter}
                    onChange={(e) =>
                      setTicketStatusFilter(
                        e.target.value as 'all' | TicketStatus
                      )
                    }
                    aria-label="Filter tickets by status"
                    className="px-3 py-1.5 rounded-full bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs font-semibold text-[#1F1F1F] dark:text-white"
                  >
                    <option value="all">
                      {isFa ? 'همه وضعیت‌ها' : 'All Statuses'}
                    </option>
                    <option value="open">
                      {isFa ? 'باز / جدید' : 'Open / New'}
                    </option>
                    <option value="admin_replied">
                      {isFa ? 'پاسخ داده شده' : 'Admin Replied'}
                    </option>
                    <option value="closed">
                      {isFa ? 'بسته شده' : 'Closed'}
                    </option>
                  </select>
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-[#5F6368] dark:text-gray-400 absolute top-2.5 start-3" />
                  <input
                    type="text"
                    value={ticketSearch}
                    onChange={(e) => setTicketSearch(e.target.value)}
                    placeholder={
                      isFa
                        ? 'جستجوی عنوان یا نام مشتری...'
                        : 'Search ticket or user...'
                    }
                    className="w-full ps-9 pe-3 py-1.5 rounded-full bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs text-[#1F1F1F] dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {/* Ticket List */}
                <div className="bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-4 space-y-2.5">
                  {filteredTickets.map((tck) => {
                    const isSelected = activeTicket?.id === tck.id;
                    return (
                      <button
                        key={tck.id}
                        type="button"
                        onClick={() => setSelectedTicketId(tck.id)}
                        className={`w-full text-start p-3.5 rounded-2xl border transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-[#E8F0FE]/60 dark:bg-blue-950/60 border-[#1A73E8]'
                            : 'bg-[#F8FAFD] dark:bg-gray-800 border-[#E2E8F0] dark:border-gray-700 hover:bg-white dark:hover:bg-gray-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="font-mono text-[11px] font-bold text-[#1A73E8] dark:text-blue-400">
                            #{tck.id}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              tck.priority === 'urgent'
                                ? 'bg-[#FCE8E6] text-[#D93025]'
                                : 'bg-[#F1F3F4] dark:bg-gray-700 text-[#5F6368] dark:text-gray-300'
                            }`}
                          >
                            {tck.priority === 'urgent'
                              ? isFa
                                ? 'فوری'
                                : 'Urgent'
                              : tck.userFullName}
                          </span>
                        </div>
                        <div className="text-xs font-bold text-[#1F1F1F] dark:text-white line-clamp-1">
                          {tck.title}
                        </div>
                        <div className="text-[11px] text-[#5F6368] dark:text-gray-400 mt-1">
                          {tck.userFullName} • {tck.updatedAt}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Ticket Thread + Admin Reply with Image Upload */}
                <div className="lg:col-span-2 bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-6 flex flex-col justify-between">
                  {!activeTicket ? (
                    <div className="text-center py-12 text-xs text-[#5F6368] dark:text-gray-400">
                      {isFa ? 'تیکتی انتخاب نشده است.' : 'No ticket selected.'}
                    </div>
                  ) : (
                    <>
                      <div>
                        <div className="pb-4 border-b border-[#F1F3F4] dark:border-gray-800 flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="text-sm sm:text-base font-bold text-[#1F1F1F] dark:text-white">
                              {activeTicket.title}
                            </h3>
                            <p className="text-xs text-[#5F6368] dark:text-gray-400 mt-0.5">
                              {activeTicket.userFullName} (
                              {activeTicket.userEmail} •{' '}
                              {activeTicket.userMobile})
                            </p>
                          </div>
                          <span className="px-3 py-1 rounded-full bg-[#E8F0FE] dark:bg-blue-950/70 text-[#1A73E8] dark:text-blue-300 text-xs font-bold">
                            #{activeTicket.id}
                          </span>
                        </div>

                        <div className="py-4 space-y-3.5 max-h-[400px] overflow-y-auto">
                          {activeTicket.messages.map((msg) => (
                            <div
                              key={msg.id}
                              className={`p-4 rounded-2xl border ${
                                msg.senderRole === 'admin'
                                  ? 'bg-[#E8F0FE]/45 dark:bg-blue-950/40 border-[#D2E3FC] dark:border-blue-800'
                                  : 'bg-[#F8FAFD] dark:bg-gray-800 border-[#E2E8F0] dark:border-gray-700'
                              }`}
                            >
                              <div className="flex items-center justify-between mb-1">
                                <span className="text-xs font-bold text-[#1F1F1F] dark:text-white">
                                  {msg.senderName}
                                </span>
                                <span className="text-[11px] text-[#5F6368] dark:text-gray-400">
                                  {msg.createdAt}
                                </span>
                              </div>
                              <p className="text-xs sm:text-sm text-[#1F1F1F] dark:text-gray-100 leading-relaxed whitespace-pre-wrap">
                                {msg.text}
                              </p>
                              {msg.attachmentDataUrl && (
                                <div className="mt-2.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setLightboxImage(
                                        msg.attachmentDataUrl || null
                                      )
                                    }
                                    className="inline-block cursor-pointer"
                                  >
                                    <img
                                      src={msg.attachmentDataUrl}
                                      alt="Attachment"
                                      className="max-h-40 rounded-xl border border-[#E2E8F0] dark:border-gray-700"
                                    />
                                  </button>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Admin Reply Box */}
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!adminReplyText.trim()) return;
                          onAdminReplyTicket({
                            ticketId: activeTicket.id,
                            replyText: adminReplyText.trim(),
                            attachmentDataUrl: adminReplyImage || undefined,
                            nextStatus: adminNextStatus,
                          });
                          setAdminReplyText('');
                          setAdminReplyImage('');
                          setAdminReplyImageName('');
                        }}
                        className="pt-4 border-t border-[#F1F3F4] dark:border-gray-800 space-y-3"
                      >
                        <textarea
                          rows={3}
                          value={adminReplyText}
                          onChange={(e) => setAdminReplyText(e.target.value)}
                          placeholder={
                            isFa
                              ? 'پاسخ رسمی مدیریت به تیکت مشتری را بنویسید...'
                              : 'Write official Admin response...'
                          }
                          className="w-full p-3.5 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs sm:text-sm text-[#1F1F1F] dark:text-white focus:outline-none focus:border-[#1A73E8]"
                        />

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F8FAFD] dark:bg-gray-800 hover:bg-[#E8F0FE] border border-[#E2E8F0] dark:border-gray-700 text-xs font-bold text-[#1A73E8] dark:text-blue-400 cursor-pointer">
                              <Upload className="w-3.5 h-3.5" />
                              <span>
                                {adminReplyImageName
                                  ? adminReplyImageName
                                  : isFa
                                  ? 'بارگذاری تصویر در پاسخ ادمین'
                                  : 'Attach Image in Admin Reply'}
                              </span>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={handleAdminImageUpload}
                                className="hidden"
                              />
                            </label>

                            <select
                              value={adminNextStatus}
                              onChange={(e) =>
                                setAdminNextStatus(
                                  e.target.value as TicketStatus
                                )
                              }
                              aria-label="Ticket status after reply"
                              className="px-3 py-1.5 rounded-full bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs font-semibold text-[#1F1F1F] dark:text-white"
                            >
                              <option value="admin_replied">
                                {isFa
                                  ? 'وضعیت: پاسخ داده شده'
                                  : 'Status: Admin Replied'}
                              </option>
                              <option value="in_progress">
                                {isFa
                                  ? 'وضعیت: در حال بررسی'
                                  : 'Status: In Progress'}
                              </option>
                              <option value="closed">
                                {isFa ? 'وضعیت: بسته شده' : 'Status: Closed'}
                              </option>
                            </select>
                          </div>

                          <button
                            type="submit"
                            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs font-bold cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>
                              {isFa
                                ? 'ارسال پاسخ مدیریت'
                                : 'Send Admin Response'}
                            </span>
                          </button>
                        </div>
                      </form>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* MODULE 5: PLATFORM-WIDE PROMPTS MONITOR                           */}
          {/* ================================================================= */}
          {activeModule === 'prompts' && (
            <div className="bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-[#1F1F1F] dark:text-white">
                    {isFa
                      ? 'مانیتورینگ پرامپت‌های تولیدشده در کل پلتفرم'
                      : 'Platform-Wide Generated Prompts Monitor'}
                  </h2>
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-[#5F6368] dark:text-gray-400 absolute top-2.5 start-3" />
                  <input
                    type="text"
                    value={promptSearch}
                    onChange={(e) => setPromptSearch(e.target.value)}
                    placeholder={
                      isFa ? 'جستجو در متن پرامپت‌ها...' : 'Search prompts...'
                    }
                    className="w-full ps-9 pe-3 py-1.5 rounded-full bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs text-[#1F1F1F] dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {allPrompts
                  .filter(({ prompt }) =>
                    !promptSearch.trim()
                      ? true
                      : (prompt.title || '')
                          .toLowerCase()
                          .includes(promptSearch.toLowerCase()) ||
                        prompt.userInput
                          .toLowerCase()
                          .includes(promptSearch.toLowerCase()) ||
                        prompt.concisePrompt
                          .toLowerCase()
                          .includes(promptSearch.toLowerCase())
                  )
                  .map(({ user, prompt }) => {
                    const dir = getPromptTextDirection(prompt.outputLanguage);
                    return (
                      <div
                        key={prompt.id}
                        className="p-4 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className="text-xs font-bold text-[#1A73E8] dark:text-blue-400">
                              {user
                                ? user.fullName
                                : isFa
                                ? 'کاربر مهمان'
                                : 'Guest'}{' '}
                              • {prompt.outputLanguage}
                            </span>
                            <button
                              type="button"
                              onClick={() => onDeletePromptByAdmin(prompt.id)}
                              className="text-[#5F6368] dark:text-gray-400 hover:text-[#D93025] cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                          <div className="text-xs font-bold text-[#1F1F1F] dark:text-white mb-2">
                            {prompt.title || prompt.userInput}
                          </div>
                          <div
                            dir={dir}
                            className={`p-3 rounded-xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs text-[#1F1F1F] dark:text-gray-100 whitespace-pre-wrap line-clamp-3 ${
                              dir === 'ltr'
                                ? 'text-left font-sans'
                                : 'text-right'
                            }`}
                          >
                            {prompt.concisePrompt}
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* MODULE 6: ADVANCED REPORTING, EXPORTING (CSV/PDF) & DATA PURGING  */}
          {/* ================================================================= */}
          {activeModule === 'reports' && (
            <div className="space-y-6">
              {/* Filter & Export Card */}
              <div className="bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base sm:text-lg font-bold text-[#1F1F1F] dark:text-white">
                      {isFa
                        ? 'موتور گزارش‌گیری پیشرفته و خروجی رسمی (Excel / PDF)'
                        : 'Advanced Admin Reporting & Official Export Engine'}
                    </h2>
                    <p className="text-xs text-[#5F6368] dark:text-gray-300 mt-0.5">
                      {isFa
                        ? 'فیلتر بر اساس بازه تاریخ شمسی (جلالی)، دسته‌بندی گزارش و وضعیت به همراه دانلود مستقیم اکسل و PDF'
                        : 'Filter by Jalali date ranges, report category, and status with 1-click Excel (.csv) and PDF exports'}
                    </p>
                  </div>

                  {/* Export Buttons */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadCsv}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#1E8E3E] hover:bg-[#166C2E] text-white text-xs font-bold cursor-pointer"
                    >
                      <FileSpreadsheet className="w-4 h-4" />
                      <span>
                        {isFa
                          ? 'خروجی اکسل (Excel / .csv)'
                          : 'Export Excel (.csv)'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadPdf}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs font-bold cursor-pointer"
                    >
                      <FileText className="w-4 h-4" />
                      <span>
                        {isFa ? 'خروجی PDF (.pdf)' : 'Export PDF (.pdf)'}
                      </span>
                    </button>
                  </div>
                </div>

                {exportStatusBanner && (
                  <div className="p-3.5 rounded-2xl bg-[#E6F4EA] dark:bg-emerald-950/60 border border-[#CEEAD6] dark:border-emerald-800 text-[#1E8E3E] dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{exportStatusBanner}</span>
                  </div>
                )}

                {/* Filter Controls Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 p-4 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700">
                  <div>
                    <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1.5">
                      {isFa ? 'دسته‌بندی گزارش' : 'Report Category'}
                    </label>
                    <select
                      value={reportCategory}
                      onChange={(e) => {
                        setReportCategory(e.target.value as AdminReportCategory);
                        setReportStatusFilter('all');
                      }}
                      aria-label={isFa ? 'دسته‌بندی گزارش' : 'Report Category'}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs font-bold text-[#1F1F1F] dark:text-white"
                    >
                      <option value="orders">
                        {isFa
                          ? 'تراکنش‌های مالی و فیش‌ها'
                          : 'Financial Transactions'}
                      </option>
                      <option value="users">
                        {isFa
                          ? 'وضعیت کاربران و اشتراک‌ها'
                          : 'Users & Subscriptions'}
                      </option>
                      <option value="tickets">
                        {isFa ? 'تیکت‌های پشتیبانی' : 'Support Tickets'}
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1.5">
                      {isFa ? 'فیلتر وضعیت' : 'Status Filter'}
                    </label>
                    <select
                      value={reportStatusFilter}
                      onChange={(e) => setReportStatusFilter(e.target.value)}
                      aria-label={isFa ? 'فیلتر وضعیت' : 'Status Filter'}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs font-bold text-[#1F1F1F] dark:text-white"
                    >
                      <option value="all">
                        {isFa ? 'همه وضعیت‌ها' : 'All Statuses'}
                      </option>
                      {reportCategory === 'orders' && (
                        <>
                          <option value="pending">
                            {isFa ? 'در انتظار بررسی' : 'Pending'}
                          </option>
                          <option value="approved">
                            {isFa ? 'تایید شده' : 'Approved'}
                          </option>
                          <option value="rejected">
                            {isFa ? 'رد شده' : 'Rejected'}
                          </option>
                        </>
                      )}
                      {reportCategory === 'users' && (
                        <>
                          <option value="active">
                            {isFa ? 'فعال' : 'Active'}
                          </option>
                          <option value="banned">
                            {isFa ? 'مسدود شده' : 'Banned'}
                          </option>
                        </>
                      )}
                      {reportCategory === 'tickets' && (
                        <>
                          <option value="open">
                            {isFa ? 'باز / جدید' : 'Open'}
                          </option>
                          <option value="admin_replied">
                            {isFa ? 'پاسخ ادمین' : 'Admin Replied'}
                          </option>
                          <option value="closed">
                            {isFa ? 'بسته شده' : 'Closed'}
                          </option>
                        </>
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1.5">
                      {isFa ? 'از تاریخ شمسی' : 'From Jalali Date'}
                    </label>
                    <JalaliDateTimePicker
                      value={reportFromDate}
                      onChange={setReportFromDate}
                      uiLang={uiLang}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1.5">
                      {isFa ? 'تا تاریخ شمسی' : 'To Jalali Date'}
                    </label>
                    <JalaliDateTimePicker
                      value={reportToDate}
                      onChange={setReportToDate}
                      uiLang={uiLang}
                    />
                  </div>
                </div>

                {/* Filtered Report Table Preview */}
                <div className="overflow-x-auto max-h-[380px] rounded-2xl border border-[#E2E8F0] dark:border-gray-700">
                  {reportCategory === 'orders' && (
                    <table className="w-full text-start border-collapse text-xs">
                      <thead className="bg-[#F8FAFD] dark:bg-gray-800 border-b border-[#E2E8F0] dark:border-gray-700 text-[#5F6368] dark:text-gray-300">
                        <tr>
                          <th className="py-3 px-4 text-start">
                            {isFa ? 'شناسه سفارش' : 'Order ID'}
                          </th>
                          <th className="py-3 px-4 text-start">
                            {isFa ? 'مشتری' : 'Customer'}
                          </th>
                          <th className="py-3 px-4 text-start">
                            {isFa ? 'بسته' : 'Package'}
                          </th>
                          <th className="py-3 px-4 text-start">
                            {isFa ? 'مبلغ (تومان)' : 'Amount (Toman)'}
                          </th>
                          <th className="py-3 px-4 text-start">
                            {isFa ? 'وضعیت' : 'Status'}
                          </th>
                          <th className="py-3 px-4 text-start">
                            {isFa ? 'تاریخ ثبت' : 'Created Date'}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F3F4] dark:divide-gray-800 bg-white dark:bg-gray-900">
                        {filteredReportResult.orders.map((o) => (
                          <tr key={o.id}>
                            <td className="py-3 px-4 font-mono font-bold text-[#1A73E8] dark:text-blue-400">
                              #{o.id}
                            </td>
                            <td className="py-3 px-4 font-bold text-[#1F1F1F] dark:text-white">
                              {o.userFullName}
                            </td>
                            <td className="py-3 px-4 text-[#5F6368] dark:text-gray-300">
                              {isFa ? o.packageTitleFa : o.packageTitleEn}
                            </td>
                            <td className="py-3 px-4 font-mono text-[#1F1F1F] dark:text-white">
                              {formatNum(o.amountToman)}
                            </td>
                            <td className="py-3 px-4 font-bold text-[#1F1F1F] dark:text-white">
                              {o.status}
                            </td>
                            <td className="py-3 px-4 text-[#5F6368] dark:text-gray-400">
                              {o.createdAt}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}

                  {reportCategory === 'users' && (
                    <table className="w-full text-start border-collapse text-xs">
                      <thead className="bg-[#F8FAFD] dark:bg-gray-800 border-b border-[#E2E8F0] dark:border-gray-700 text-[#5F6368] dark:text-gray-300">
                        <tr>
                          <th className="py-3 px-4 text-start">
                            {isFa ? 'نام کاربر' : 'Full Name'}
                          </th>
                          <th className="py-3 px-4 text-start">
                            {isFa ? 'نام کاربری' : 'Username'}
                          </th>
                          <th className="py-3 px-4 text-start">
                            {isFa ? 'توکن' : 'Tokens'}
                          </th>
                          <th className="py-3 px-4 text-start">
                            {isFa ? 'روز اعتبار' : 'Remaining Days'}
                          </th>
                          <th className="py-3 px-4 text-start">
                            {isFa ? 'وضعیت' : 'Status'}
                          </th>
                          <th className="py-3 px-4 text-start">
                            {isFa ? 'تاریخ عضویت' : 'Joined Date'}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F3F4] dark:divide-gray-800 bg-white dark:bg-gray-900">
                        {filteredReportResult.users.map((u) => (
                          <tr key={u.id}>
                            <td className="py-3 px-4 font-bold text-[#1F1F1F] dark:text-white">
                              {u.fullName}
                            </td>
                            <td className="py-3 px-4 font-mono text-[#1A73E8] dark:text-blue-400">
                              @{u.username}
                            </td>
                            <td className="py-3 px-4 font-bold text-[#B06000] dark:text-amber-300">
                              {formatNum(u.tokens)}
                            </td>
                            <td className="py-3 px-4 text-[#1F1F1F] dark:text-white">
                              {formatNum(u.remainingDays)}
                            </td>
                            <td className="py-3 px-4 font-bold text-[#1F1F1F] dark:text-white">
                              {u.status}
                            </td>
                            <td className="py-3 px-4 text-[#5F6368] dark:text-gray-400">
                              {u.createdAt}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}

                  {reportCategory === 'tickets' && (
                    <table className="w-full text-start border-collapse text-xs">
                      <thead className="bg-[#F8FAFD] dark:bg-gray-800 border-b border-[#E2E8F0] dark:border-gray-700 text-[#5F6368] dark:text-gray-300">
                        <tr>
                          <th className="py-3 px-4 text-start">
                            {isFa ? 'شناسه تیکت' : 'Ticket ID'}
                          </th>
                          <th className="py-3 px-4 text-start">
                            {isFa ? 'مشتری' : 'Customer'}
                          </th>
                          <th className="py-3 px-4 text-start">
                            {isFa ? 'عنوان' : 'Title'}
                          </th>
                          <th className="py-3 px-4 text-start">
                            {isFa ? 'دپارتمان' : 'Department'}
                          </th>
                          <th className="py-3 px-4 text-start">
                            {isFa ? 'وضعیت' : 'Status'}
                          </th>
                          <th className="py-3 px-4 text-start">
                            {isFa ? 'تاریخ ثبت' : 'Created Date'}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F3F4] dark:divide-gray-800 bg-white dark:bg-gray-900">
                        {filteredReportResult.tickets.map((tck) => (
                          <tr key={tck.id}>
                            <td className="py-3 px-4 font-mono font-bold text-[#1A73E8] dark:text-blue-400">
                              #{tck.id}
                            </td>
                            <td className="py-3 px-4 font-bold text-[#1F1F1F] dark:text-white">
                              {tck.userFullName}
                            </td>
                            <td className="py-3 px-4 text-[#1F1F1F] dark:text-gray-200">
                              {tck.title}
                            </td>
                            <td className="py-3 px-4 text-[#5F6368] dark:text-gray-400">
                              {tck.department}
                            </td>
                            <td className="py-3 px-4 font-bold text-[#1F1F1F] dark:text-white">
                              {tck.status}
                            </td>
                            <td className="py-3 px-4 text-[#5F6368] dark:text-gray-400">
                              {tck.createdAt}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>

              {/* Secure Data Purging (پاکسازی داده‌ها) Card */}
              <div className="bg-white dark:bg-gray-900 rounded-3xl border border-[#FCE8E6] dark:border-red-900/60 m3-card-shadow p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 text-[#D93025] dark:text-red-400">
                      <DatabaseZap className="w-5 h-5" />
                      <h3 className="text-base font-bold">
                        {isFa
                          ? 'پاکسازی داده‌ها و بهینه‌سازی دیتابیس (Data Cleanup)'
                          : 'Database Purging & Optimization (Data Cleanup)'}
                      </h3>
                    </div>
                    <p className="text-xs text-[#5F6368] dark:text-gray-300 mt-1">
                      {isFa
                        ? 'حذف امن تیکت‌های بسته‌شده قدیمی، سفارش‌های رد شده و لاگ‌های آرشیوی برای سبک‌سازی فضای ذخیره‌سازی'
                        : 'Safely purge closed tickets, rejected payment orders, and obsolete logs with confirmation.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setConfirmPurgeModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#D93025] hover:bg-[#B3261E] text-white text-xs font-bold cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>
                      {isFa
                        ? 'اجرای پاکسازی داده‌ها'
                        : 'Execute Data Cleanup'}
                    </span>
                  </button>
                </div>

                <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="flex items-center gap-2.5 p-3.5 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs font-semibold text-[#1F1F1F] dark:text-gray-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={purgeClosedTickets}
                      onChange={(e) => setPurgeClosedTickets(e.target.checked)}
                    />
                    <span>
                      {isFa
                        ? 'حذف تیکت‌های بسته شده (Closed)'
                        : 'Purge Closed Tickets'}
                    </span>
                  </label>

                  <label className="flex items-center gap-2.5 p-3.5 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs font-semibold text-[#1F1F1F] dark:text-gray-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={purgeRejectedOrders}
                      onChange={(e) =>
                        setPurgeRejectedOrders(e.target.checked)
                      }
                    />
                    <span>
                      {isFa
                        ? 'حذف فیش‌ها و سفارش‌های رد شده (Rejected)'
                        : 'Purge Rejected Orders'}
                    </span>
                  </label>

                  <label className="flex items-center gap-2.5 p-3.5 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs font-semibold text-[#1F1F1F] dark:text-gray-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={purgeOldLogs}
                      onChange={(e) => setPurgeOldLogs(e.target.checked)}
                    />
                    <span>
                      {isFa
                        ? 'پاکسازی لاگ‌های قدیمی سیستم'
                        : 'Purge Obsolete System Logs'}
                    </span>
                  </label>
                </div>
              </div>

              {/* Strict Confirmation Modal for Data Purging */}
              {confirmPurgeModalOpen && (
                <div
                  className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-4 overflow-y-auto"
                  role="dialog"
                  aria-modal="true"
                >
                  <div className="bg-white dark:bg-gray-900 rounded-3xl max-w-md w-full max-h-[92vh] overflow-y-auto p-6 border border-[#FCE8E6] dark:border-red-900 m3-card-shadow space-y-4 my-auto">
                    <div className="flex items-center gap-2.5 text-[#D93025] dark:text-red-400">
                      <AlertTriangle className="w-6 h-6 shrink-0" />
                      <h3 className="text-base font-bold">
                        {isFa
                          ? 'تایید نهایی پاکسازی دائمی داده‌ها'
                          : 'Confirm Permanent Data Purge'}
                      </h3>
                    </div>
                    <p className="text-xs text-[#5F6368] dark:text-gray-300 leading-relaxed">
                      {isFa
                        ? 'آیا از حذف دائمی رکوردهای انتخاب‌شده اطمینان دارید؟ این عملیات غیرقابل بازگشت است و داده‌های انتخاب‌شده از دیتابیس حذف خواهند شد.'
                        : 'Are you sure you want to permanently purge the selected records? This operation cannot be undone.'}
                    </p>
                    <div className="flex items-center justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setConfirmPurgeModalOpen(false)}
                        className="px-4 py-2 rounded-full bg-[#F1F3F4] dark:bg-gray-800 text-xs font-bold text-[#5F6368] dark:text-gray-300 cursor-pointer"
                      >
                        {isFa ? 'انصراف' : 'Cancel'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onPurgeData({
                            purgeClosedTickets,
                            purgeOldLogs,
                            purgeRejectedOrders,
                          });
                          setConfirmPurgeModalOpen(false);
                        }}
                        className="px-5 py-2 rounded-full bg-[#D93025] hover:bg-[#B3261E] text-white text-xs font-bold cursor-pointer"
                      >
                        {isFa
                          ? 'تایید نهایی و حذف دائمی'
                          : 'Confirm Permanent Purge'}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================================================================= */}
          {/* MODULE 6.5: BLOG & SEO CMS EDITOR ("مقالات و وبلاگ")               */}
          {/* ================================================================= */}
          {activeModule === 'blog' && (
            <AdminBlogCmsModule
              uiLang={uiLang}
              articles={db.articles || []}
              onSaveArticle={(input) =>
                onSaveBlogArticle
                  ? onSaveBlogArticle(input)
                  : { success: false, errorFa: 'عدم اتصال به ذخیره مقاله' }
              }
              onDeleteArticle={(articleId) =>
                onDeleteBlogArticle && onDeleteBlogArticle(articleId)
              }
              onOpenArticleInBlog={(slug) =>
                onOpenArticleInBlog && onOpenArticleInBlog(slug)
              }
            />
          )}

          {/* ================================================================= */}
          {/* MODULE 7: SYSTEM, ADMIN CREDENTIALS, EMAIL & BANK SETTINGS        */}
          {/* ================================================================= */}
          {activeModule === 'settings' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSaveSettingsAndPackages(settingsForm, packagesForm);
                setSettingsSavedBanner(true);
                setTimeout(() => setSettingsSavedBanner(false), 3500);
              }}
              className="space-y-6"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Admin Account & Email Notification Settings */}
                <div className="bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-6 space-y-4">
                  <h3 className="text-base font-bold text-[#1F1F1F] dark:text-white">
                    {isFa
                      ? 'حساب ادمین و تنظیمات ایمیل اطلاع‌رسانی'
                      : 'Admin Credentials & Notification Email'}
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                        {isFa ? 'نام کاربری ادمین' : 'Admin Username'}
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={settingsForm.adminUsername}
                        onChange={(e) =>
                          setSettingsForm({
                            ...settingsForm,
                            adminUsername: e.target.value,
                          })
                        }
                        className="w-full px-3.5 py-2 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs font-mono text-left text-[#1F1F1F] dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                        {isFa ? 'رمز عبور ادمین' : 'Admin Password'}
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={settingsForm.adminPassword}
                        onChange={(e) =>
                          setSettingsForm({
                            ...settingsForm,
                            adminPassword: e.target.value,
                          })
                        }
                        className="w-full px-3.5 py-2 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs font-mono text-left text-[#1F1F1F] dark:text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                      {isFa
                        ? 'ایمیل رسمی دریافت نوتیفیکیشن‌های مدیریت'
                        : 'Official Admin Notification Email'}
                    </label>
                    <input
                      type="email"
                      dir="ltr"
                      value={settingsForm.adminNotificationEmail}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          adminNotificationEmail: e.target.value,
                        })
                      }
                      className="w-full px-3.5 py-2 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs font-mono text-left text-[#1F1F1F] dark:text-white"
                    />
                  </div>

                  <div className="space-y-2 pt-2">
                    <label className="flex items-center gap-2 text-xs font-semibold text-[#1F1F1F] dark:text-gray-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settingsForm.notifyOnRegistration}
                        onChange={(e) =>
                          setSettingsForm({
                            ...settingsForm,
                            notifyOnRegistration: e.target.checked,
                          })
                        }
                      />
                      <span>
                        {isFa
                          ? 'ارسال ایمیل هنگام ثبت‌نام کاربر جدید'
                          : 'Notify on new user registration'}
                      </span>
                    </label>

                    <label className="flex items-center gap-2 text-xs font-semibold text-[#1F1F1F] dark:text-gray-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settingsForm.notifyOnPaymentReceipt}
                        onChange={(e) =>
                          setSettingsForm({
                            ...settingsForm,
                            notifyOnPaymentReceipt: e.target.checked,
                          })
                        }
                      />
                      <span>
                        {isFa
                          ? 'ارسال ایمیل هنگام بارگذاری فیش واریزی جدید'
                          : 'Notify on new payment receipt upload'}
                      </span>
                    </label>

                    <label className="flex items-center gap-2 text-xs font-semibold text-[#1F1F1F] dark:text-gray-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settingsForm.notifyOnSupportTicket}
                        onChange={(e) =>
                          setSettingsForm({
                            ...settingsForm,
                            notifyOnSupportTicket: e.target.checked,
                          })
                        }
                      />
                      <span>
                        {isFa
                          ? 'ارسال ایمیل هنگام ثبت تیکت پشتیبانی جدید'
                          : 'Notify on new support ticket'}
                      </span>
                    </label>
                  </div>
                </div>

                {/* Bank Account Destination Settings (Saman Bank / No IBAN) */}
                <div className="bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-6 space-y-4">
                  <h3 className="text-base font-bold text-[#1F1F1F] dark:text-white">
                    {isFa
                      ? 'تنظیمات شماره کارت و حساب بانکی مقصد'
                      : 'Destination Bank Card Settings'}
                  </h3>

                  <div>
                    <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                      {isFa ? 'شماره کارت ۱۶ رقمی' : '16-Digit Bank Card Number'}
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={settingsForm.bankCardNumber}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          bankCardNumber: e.target.value,
                        })
                      }
                      className="w-full px-3.5 py-2 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs font-mono text-left text-[#1F1F1F] dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                      {isFa ? 'نام صاحب حساب بانکی' : 'Account Holder Name'}
                    </label>
                    <input
                      type="text"
                      value={settingsForm.bankAccountHolderFa}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          bankAccountHolderFa: e.target.value,
                        })
                      }
                      className="w-full px-3.5 py-2 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs text-[#1F1F1F] dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                      {isFa ? 'نام بانک' : 'Bank Name'}
                    </label>
                    <input
                      type="text"
                      value={settingsForm.bankNameFa}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          bankNameFa: e.target.value,
                        })
                      }
                      className="w-full px-3.5 py-2 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs text-[#1F1F1F] dark:text-white"
                    />
                  </div>
                </div>
              </div>

              {/* Editable Packages Definition */}
              <div className="bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-6">
                <h3 className="text-base font-bold text-[#1F1F1F] dark:text-white mb-4">
                  {isFa
                    ? 'ویرایش تعرفه بسته‌ها، تعداد توکن و روزهای اعتبار'
                    : 'Edit Package Pricing, Tokens & Validity Days'}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {packagesForm.map((pkg, idx) => (
                    <div
                      key={pkg.id}
                      className="p-4 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 space-y-2.5"
                    >
                      <div className="text-xs font-bold text-[#1A73E8] dark:text-blue-400">
                        {pkg.titleFa}
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#5F6368] dark:text-gray-400">
                          {isFa ? 'تعداد توکن بسته' : 'Tokens'}
                        </label>
                        <input
                          type="number"
                          value={pkg.tokens}
                          onChange={(e) => {
                            const val = Number(e.target.value) || 0;
                            setPackagesForm((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, tokens: val } : item
                              )
                            );
                          }}
                          className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs font-bold text-[#1F1F1F] dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#5F6368] dark:text-gray-400">
                          {isFa
                            ? 'مدت اعتبار (به روز)'
                            : 'Validity Duration (Days)'}
                        </label>
                        <input
                          type="number"
                          value={pkg.durationDays}
                          onChange={(e) => {
                            const val = Number(e.target.value) || 0;
                            setPackagesForm((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, durationDays: val }
                                  : item
                              )
                            );
                          }}
                          className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs font-bold text-[#1F1F1F] dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#5F6368] dark:text-gray-400">
                          {isFa ? 'مبلغ (تومان)' : 'Price (Toman)'}
                        </label>
                        <input
                          type="number"
                          value={pkg.priceToman}
                          onChange={(e) => {
                            const val = Number(e.target.value) || 0;
                            setPackagesForm((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      priceToman: val,
                                      priceFormattedFa: `${val.toLocaleString(
                                        'fa-IR'
                                      )} تومان`,
                                      priceFormattedEn: `${val.toLocaleString(
                                        'en-US'
                                      )} Toman`,
                                    }
                                  : item
                              )
                            );
                          }}
                          className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs font-bold text-[#1F1F1F] dark:text-white"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {settingsSavedBanner && (
                <div className="p-3.5 rounded-2xl bg-[#E6F4EA] text-[#1E8E3E] text-xs font-bold flex items-center gap-2">
                  <Check className="w-4 h-4" />
                  <span>
                    {isFa
                      ? 'تنظیمات سیستم، حساب ادمین و تعرفه بسته‌ها با موفقیت ذخیره شد.'
                      : 'System settings, Admin credentials, and packages saved.'}
                  </span>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-6 py-3 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs sm:text-sm font-bold cursor-pointer"
                >
                  {isFa
                    ? 'ذخیره کل تنظیمات ادمین و پلتفرم'
                    : 'Save All Platform Settings'}
                </button>
              </div>
            </form>
          )}

          {/* ================================================================= */}
          {/* MODULE 8: ENTERPRISE SYSTEM LOGS & DIAGNOSTICS (NO EMOJIS)        */}
          {/* ================================================================= */}
          {activeModule === 'logs' && (
            <div
              data-testid="admin-system-logs-module"
              className="space-y-6"
            >
              {/* Header & 1-Token API Health Check Bar */}
              <div className="bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <Terminal className="w-5 h-5 text-[#1A73E8] dark:text-blue-400" />
                      <h2 className="text-base sm:text-lg font-bold text-[#1F1F1F] dark:text-white">
                        {isFa
                          ? 'گزارش خطاها و لاگ سیستم (System Logs)'
                          : 'Enterprise System Logs & API Diagnostics'}
                      </h2>
                    </div>
                    <p className="text-xs text-[#5F6368] dark:text-gray-300 mt-1">
                      {isFa
                        ? 'ثبت دقیق کدهای وضعیت HTTP، آدرس Endpoint، پاسخ خام سرور و گام‌های عملیاتی رفع خطا برای تیم فنی (بدون ایموجی).'
                        : 'Exact HTTP status codes, endpoints, raw error payloads, and actionable resolution steps for administrators.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      data-testid="admin-one-token-health-btn"
                      onClick={handleRunOneTokenHealthCheck}
                      disabled={healthCheckRunning}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#E8F0FE] dark:bg-blue-950/80 hover:bg-[#D2E3FC] text-[#1A73E8] dark:text-blue-300 text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <Activity className="w-3.5 h-3.5" />
                      <span>
                        {healthCheckRunning
                          ? isFa
                            ? 'در حال تست ۱ توکنی...'
                            : 'Pinging (1 Token)...'
                          : isFa
                          ? 'تست سلامت API (۱ توکن)'
                          : '1-Token API Health Check'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={fetchSystemLogs}
                      disabled={logsLoading}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#F8FAFD] dark:bg-gray-800 hover:bg-[#F1F3F4] border border-[#E2E8F0] dark:border-gray-700 text-xs font-bold text-[#1F1F1F] dark:text-gray-200 cursor-pointer"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${
                          logsLoading ? 'animate-spin' : ''
                        }`}
                      />
                      <span>{isFa ? 'بروزرسانی' : 'Refresh'}</span>
                    </button>

                    {systemLogs.length > 0 && (
                      <button
                        type="button"
                        data-testid="admin-clear-logs-btn"
                        onClick={handleClearSystemLogs}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#FCE8E6] dark:bg-red-950/60 hover:bg-[#FAD2CF] text-[#D93025] dark:text-red-300 text-xs font-bold cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>
                          {isFa ? 'پاکسازی لاگ‌ها' : 'Clear System Logs'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {healthCheckResult && (
                  <div
                    data-testid="admin-health-check-result"
                    className={`mt-4 p-4 rounded-2xl border text-xs flex flex-wrap items-center justify-between gap-3 ${
                      healthCheckResult.ok
                        ? 'bg-[#E6F4EA]/80 dark:bg-emerald-950/50 border-[#CEEAD6] dark:border-emerald-800 text-[#1E8E3E] dark:text-emerald-300'
                        : 'bg-[#FCE8E6]/80 dark:bg-red-950/50 border-[#FAD2CF] dark:border-red-800 text-[#D93025] dark:text-red-300'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <div className="font-bold">
                        {isFa
                          ? `نتیجه تست سلامت ارتباط (${healthCheckResult.provider.toUpperCase()} - ${healthCheckResult.model}):`
                          : `1-Token Health Check (${healthCheckResult.provider.toUpperCase()} - ${healthCheckResult.model}):`}
                      </div>
                      <div className="font-mono text-[11px]" dir="ltr">
                        {sanitizeNoEmojiText(healthCheckResult.statusMessage)}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 font-mono text-[11px]" dir="ltr">
                      <span>max_tokens: {healthCheckResult.tokensConsumed}</span>
                      <span>latency: {healthCheckResult.latencyMs}ms</span>
                    </div>
                  </div>
                )}
              </div>

              {/* System Logs List */}
              <div className="bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-6">
                {systemLogs.length === 0 ? (
                  <div className="py-10 text-center text-xs text-[#5F6368] dark:text-gray-400">
                    {isFa
                      ? 'هیچ خطای سیستمی در لاگ ثبت نشده است. تمامی سرویس‌ها پایدار هستند.'
                      : 'No system errors recorded. All services are operating normally.'}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {systemLogs.map((log) => (
                      <div
                        key={log.id}
                        data-testid="system-log-entry"
                        className="p-4 sm:p-5 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800/90 border border-[#E2E8F0] dark:border-gray-700 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] dark:border-gray-700 pb-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              dir="ltr"
                              className={`px-2.5 py-0.5 rounded-md font-mono text-xs font-bold ${
                                log.statusCode === 429
                                  ? 'bg-[#FEF7E0] dark:bg-amber-950/70 text-[#B06000] dark:text-amber-300 border border-[#FDE293] dark:border-amber-800'
                                  : 'bg-[#FCE8E6] dark:bg-red-950/70 text-[#D93025] dark:text-red-300 border border-[#FAD2CF] dark:border-red-800'
                              }`}
                            >
                              {sanitizeNoEmojiText(
                                log.statusText || `${log.statusCode} Error`
                              )}
                            </span>
                            <span
                              dir="ltr"
                              className="text-xs font-mono font-bold text-[#1F1F1F] dark:text-white"
                            >
                              {sanitizeNoEmojiText(log.endpoint)}
                            </span>
                            <span
                              dir="ltr"
                              className="text-[11px] font-mono text-[#5F6368] dark:text-gray-400"
                            >
                              [{sanitizeNoEmojiText(log.tier)} | model:{' '}
                              {sanitizeNoEmojiText(log.routedModel)} | retries:{' '}
                              {log.retryAttempts}]
                            </span>
                          </div>
                          <span
                            dir="ltr"
                            className="text-[11px] font-mono text-[#5F6368] dark:text-gray-400"
                          >
                            {log.timestamp}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                          {/* Raw Error Response */}
                          <div className="p-3 rounded-xl bg-[#0F172A] text-slate-200 border border-[#1E293B]">
                            <div
                              dir="ltr"
                              className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1"
                            >
                              RAW ERROR PAYLOAD / MESSAGE
                            </div>
                            <pre
                              dir="ltr"
                              className="text-[11px] font-mono text-red-300 whitespace-pre-wrap break-all text-left leading-relaxed"
                            >
                              {sanitizeNoEmojiText(
                                log.rawErrorResponse || log.errorMessage
                              )}
                            </pre>
                          </div>

                          {/* Actionable Admin Resolution Steps */}
                          <div className="p-3 rounded-xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 flex flex-col justify-between">
                            <div>
                              <div className="text-[11px] font-bold text-[#1A73E8] dark:text-blue-400 mb-1">
                                {isFa
                                  ? 'اقدام پیشنهادی برای رفع خطا (Actionable Resolution):'
                                  : 'Actionable Resolution Steps:'}
                              </div>
                              <p className="text-xs text-[#1F1F1F] dark:text-gray-200 leading-relaxed">
                                {sanitizeNoEmojiText(
                                  String(
                                    (isFa
                                      ? log.resolutionStepsFa ||
                                        log.resolutionStepsEn
                                      : log.resolutionStepsEn ||
                                        log.resolutionStepsFa) || ''
                                  )
                                )}
                              </p>
                            </div>
                            <div
                              dir="ltr"
                              className="mt-2 pt-2 border-t border-[#F1F3F4] dark:border-gray-800 text-[11px] font-mono text-[#5F6368] dark:text-gray-400"
                            >
                              {sanitizeNoEmojiText(
                                String(log.resolutionStepsEn || '')
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Receipt / Ticket Attachment Image Lightbox */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4 overflow-y-auto"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="bg-white dark:bg-gray-900 rounded-3xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-5 relative my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-bold text-[#1F1F1F] dark:text-white">
                {isFa
                  ? 'مشاهده تصویر فیش / پیوست تیکت'
                  : 'Receipt / Attachment Image'}
              </span>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="p-1.5 rounded-full hover:bg-[#F1F3F4] dark:hover:bg-gray-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={lightboxImage}
              alt="Receipt"
              className="w-full rounded-2xl border border-[#E2E8F0] dark:border-gray-700"
            />
          </div>
        </div>
      )}
    </div>
  );
};

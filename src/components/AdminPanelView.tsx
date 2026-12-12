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
  ChevronDown,
  Loader2,
  Download,
  FileType,
  SlidersHorizontal,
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
  BlogArticle,
  AdminAuditLogEntry,
} from '../utils/saasStore';
import {
  GeneratedPromptItem,
  getPromptTextDirection,
} from '../utils/promptEngine';
import {
  ApiErrorLogEntry,
  sanitizeNoEmojiText,
} from '../services/PromptGeneratorService';
import {
  ADMIN_MODEL_QUICK_SELECTS,
  AiTierNumber,
  DEFAULT_GAPGPT_BASE_URL,
  DEFAULT_TIER_MODELS,
  GapGptTierTestItemResult,
  normalizeGapGptBaseUrl,
} from '../services/aiProvider';
import {
  ReportDomainId,
  ReportDatePreset,
  computeDatePresetRange,
  buildEnterpriseReportDataset,
  generateExcelReportBuffer,
  generateBrandedPdfBytes,
  generateBrandedWordBuffer,
  downloadBinaryFile,
  getDomainLabel,
  formatDateTimeDisplay,
} from '../utils/reportExporter';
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
  onApproveOrder: (
    orderId: string
  ) => Promise<{ success: boolean; errorFa?: string; errorEn?: string }> | void;
  onRejectOrder: (
    orderId: string,
    reason: string
  ) => Promise<{ success: boolean; errorFa?: string; errorEn?: string }> | void;
  onUpdateUserByAdmin: (
    updatedUser: SaasUser
  ) =>
    | Promise<{
        success: boolean;
        user?: SaasUser;
        errorFa?: string;
        errorEn?: string;
      }>
    | void;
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
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState<boolean>(false);

  const formatNum = (n: number) =>
    isFa ? n.toLocaleString('fa-IR') : n.toLocaleString('en-US');

  // Module 2: Users Management & Detailed User Profile Inspection State
  const [userSearch, setUserSearch] = useState('');
  const [editingUser, setEditingUser] = useState<SaasUser | null>(null);
  const [inspectingUserId, setInspectingUserId] = useState<string | null>(null);
  const [inspectUserPromptSearch, setInspectUserPromptSearch] = useState('');
  const [tokenDeltaInput, setTokenDeltaInput] = useState<number>(50);
  const [daysDeltaInput, setDaysDeltaInput] = useState<number>(30);
  const [savingUser, setSavingUser] = useState<boolean>(false);
  const [editUserError, setEditUserError] = useState<string | null>(null);

  // Module 3: Orders Filter & Reject Reason State
  const [orderStatusFilter, setOrderStatusFilter] = useState<
    'all' | 'pending' | 'approved' | 'rejected'
  >('all');
  const [rejectingOrderId, setRejectingOrderId] = useState<string | null>(null);
  const [rejectReasonText, setRejectReasonText] = useState(() =>
    isFa
      ? 'شماره پیگیری نامعتبر است یا تصویر فیش واریزی ناخوانا می‌باشد.'
      : 'Tracking code is invalid or the uploaded transfer receipt image is unreadable.'
  );
  const [processingOrderId, setProcessingOrderId] = useState<string | null>(null);
  const [orderActionError, setOrderActionError] = useState<string | null>(null);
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

  // Module 6: Enterprise Multi-Domain Reporting, Exports (.xlsx / .pdf / .docx) & Data Purging State
  const [reportDomain, setReportDomain] = useState<ReportDomainId>('overview');
  const [reportPreset, setReportPreset] = useState<ReportDatePreset | 'custom'>('last30');
  const [reportFromIso, setReportFromIso] = useState<string>(() =>
    computeDatePresetRange('last30', new Date(), uiLang).fromIso
  );
  const [reportToIso, setReportToIso] = useState<string>(() =>
    computeDatePresetRange('last30', new Date(), uiLang).toIso
  );
  const [reportFromLabel, setReportFromLabel] = useState<string>(() =>
    computeDatePresetRange('last30', new Date(), uiLang).fromLabel
  );
  const [reportToLabel, setReportToLabel] = useState<string>(() =>
    computeDatePresetRange('last30', new Date(), uiLang).toLabel
  );
  const [reportStatusFilter, setReportStatusFilter] = useState<string>('all');
  const [reportPackageOrTierFilter, setReportPackageOrTierFilter] =
    useState<string>('all');
  const [reportSearchKeyword, setReportSearchKeyword] = useState<string>('');
  const [reportCustomTitle, setReportCustomTitle] = useState<string>('');
  const [reportTeamSubtitle, setReportTeamSubtitle] = useState<string>('');
  const [reportExecutiveNote, setReportExecutiveNote] = useState<string>('');
  const [reportAuditLogs, setReportAuditLogs] = useState<AdminAuditLogEntry[]>(
    () => db.auditLogs || []
  );
  const [reportLoadingLive, setReportLoadingLive] = useState<boolean>(false);
  const [reportExportingFormat, setReportExportingFormat] = useState<
    'xlsx' | 'pdf' | 'docx' | null
  >(null);
  const [reportLastSyncedAt, setReportLastSyncedAt] = useState<string | null>(
    null
  );
  const [exportStatusBanner, setExportStatusBanner] = useState<string | null>(
    null
  );
  const [exportErrorBanner, setExportErrorBanner] = useState<string | null>(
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

  // Module 7B: GapGPT AI Engine & Model Routing State (server-persisted, masked key only)
  const [aiBaseUrl, setAiBaseUrl] = useState<string>(DEFAULT_GAPGPT_BASE_URL);
  const [aiApiKeyInput, setAiApiKeyInput] = useState<string>('');
  const [aiHasApiKey, setAiHasApiKey] = useState<boolean>(false);
  const [aiApiKeyMasked, setAiApiKeyMasked] = useState<string | null>(null);
  const [aiTier1Model, setAiTier1Model] = useState<string>(DEFAULT_TIER_MODELS[1]);
  const [aiTier2Model, setAiTier2Model] = useState<string>(DEFAULT_TIER_MODELS[2]);
  const [aiTier3Model, setAiTier3Model] = useState<string>(DEFAULT_TIER_MODELS[3]);
  const [aiConfigLoading, setAiConfigLoading] = useState<boolean>(false);
  const [aiConfigSaving, setAiConfigSaving] = useState<boolean>(false);
  const [aiConfigTestingAll, setAiConfigTestingAll] = useState<boolean>(false);
  const [aiTierTesting, setAiTierTesting] = useState<Record<AiTierNumber, boolean>>({
    1: false,
    2: false,
    3: false,
  });
  const [aiTierResults, setAiTierResults] = useState<
    Record<AiTierNumber, GapGptTierTestItemResult | null>
  >({
    1: null,
    2: null,
    3: null,
  });
  const [aiConfigSaveStatus, setAiConfigSaveStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [aiConfigTestResult, setAiConfigTestResult] = useState<{
    ok: boolean;
    partialSuccess?: boolean;
    mode: 'single' | 'all';
    status: number;
    statusText: string;
    model: string;
    baseUrl: string;
    testedAt: string;
    latencyMs: number;
    messageFa: string;
    messageEn: string;
  } | null>(null);

  const getAdminAuthHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    try {
      const token =
        typeof window !== 'undefined'
          ? window.localStorage.getItem('promptron_session_token')
          : null;
      if (token && token.trim()) {
        headers.Authorization = `Bearer ${token.trim()}`;
      }
    } catch {
      // ignore storage errors
    }
    return headers;
  };

  const fetchAdminAiConfig = async () => {
    setAiConfigLoading(true);
    try {
      const res = await fetch('/api/admin/ai-config', {
        method: 'GET',
        headers: getAdminAuthHeaders(),
        credentials: 'include',
      });
      if (res.ok) {
        const data = await res.json();
        const cfg = data?.config;
        if (cfg) {
          setAiBaseUrl(normalizeGapGptBaseUrl(String(cfg.baseUrl || DEFAULT_GAPGPT_BASE_URL)));
          setAiHasApiKey(Boolean(cfg.hasApiKey));
          setAiApiKeyMasked(cfg.apiKeyMasked || null);
          setAiTier1Model(String(cfg.tier1Model || DEFAULT_TIER_MODELS[1]));
          setAiTier2Model(String(cfg.tier2Model || DEFAULT_TIER_MODELS[2]));
          setAiTier3Model(String(cfg.tier3Model || DEFAULT_TIER_MODELS[3]));
        }
      }
    } catch {
      // ignore offline
    } finally {
      setAiConfigLoading(false);
    }
  };

  const handleSaveAiConfig = async () => {
    setAiConfigSaving(true);
    setAiConfigSaveStatus(null);
    try {
      const normalizedDraftUrl = normalizeGapGptBaseUrl(
        aiBaseUrl.trim() || DEFAULT_GAPGPT_BASE_URL
      );
      const payload: Record<string, unknown> = {
        baseUrl: normalizedDraftUrl,
        tier1Model: aiTier1Model.trim() || DEFAULT_TIER_MODELS[1],
        tier2Model: aiTier2Model.trim() || DEFAULT_TIER_MODELS[2],
        tier3Model: aiTier3Model.trim() || DEFAULT_TIER_MODELS[3],
      };
      if (aiApiKeyInput.trim()) {
        payload.apiKey = aiApiKeyInput.trim();
      }
      const res = await fetch('/api/admin/ai-config', {
        method: 'PUT',
        headers: getAdminAuthHeaders(),
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        setAiConfigSaveStatus({
          ok: false,
          message:
            (isFa ? data?.errorFa : data?.errorEn) ||
            (isFa
              ? 'ذخیره تنظیمات هوش مصنوعی ناموفق بود.'
              : 'Failed to save AI configuration.'),
        });
        return;
      }
      if (data.config) {
        setAiBaseUrl(normalizeGapGptBaseUrl(String(data.config.baseUrl || DEFAULT_GAPGPT_BASE_URL)));
        setAiHasApiKey(Boolean(data.config.hasApiKey));
        setAiApiKeyMasked(data.config.apiKeyMasked || null);
        setAiTier1Model(String(data.config.tier1Model || DEFAULT_TIER_MODELS[1]));
        setAiTier2Model(String(data.config.tier2Model || DEFAULT_TIER_MODELS[2]));
        setAiTier3Model(String(data.config.tier3Model || DEFAULT_TIER_MODELS[3]));
      }
      setAiApiKeyInput('');
      setAiConfigSaveStatus({
        ok: true,
        message: isFa
          ? 'تنظیمات GapGPT و مدل‌های سه‌سطحی با موفقیت در سرور ذخیره شد.'
          : 'GapGPT settings and 3-tier models saved securely on server.',
      });
    } catch {
      setAiConfigSaveStatus({
        ok: false,
        message: isFa
          ? 'خطای ارتباط با سرور هنگام ذخیره تنظیمات هوش مصنوعی.'
          : 'Network error while saving AI configuration.',
      });
    } finally {
      setAiConfigSaving(false);
    }
  };

  const handleTestSingleTierModel = async (tier: AiTierNumber) => {
    const modelForTier =
      tier === 1
        ? aiTier1Model.trim() || DEFAULT_TIER_MODELS[1]
        : tier === 2
        ? aiTier2Model.trim() || DEFAULT_TIER_MODELS[2]
        : aiTier3Model.trim() || DEFAULT_TIER_MODELS[3];
    const draftBaseUrl = aiBaseUrl.trim() || DEFAULT_GAPGPT_BASE_URL;

    setAiTierTesting((prev) => ({ ...prev, [tier]: true }));
    try {
      const res = await fetch('/api/admin/ai-config/test', {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        credentials: 'include',
        body: JSON.stringify({
          mode: 'single',
          tier,
          model: modelForTier,
          baseUrl: draftBaseUrl,
          apiKey: aiApiKeyInput.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      const item: GapGptTierTestItemResult =
        Array.isArray(data?.results) && data.results[0]
          ? data.results[0]
          : {
              tier,
              model: String(data?.model || modelForTier),
              ok: Boolean(data?.ok),
              status: Number(data?.status || res.status || 0),
              latencyMs: Number(data?.latencyMs || 0),
              error: data?.errorEn || data?.messageEn,
              errorFa: data?.errorFa || data?.messageFa,
              errorEn: data?.errorEn || data?.messageEn,
              messageFa: String(data?.messageFa || 'تست مدل انجام شد.'),
              messageEn: String(data?.messageEn || 'Model test completed.'),
            };

      if (data?.baseUrl && typeof data.baseUrl === 'string') {
        setAiBaseUrl(normalizeGapGptBaseUrl(data.baseUrl));
      }

      setAiTierResults((prev) => ({ ...prev, [tier]: item }));
    } catch {
      setAiTierResults((prev) => ({
        ...prev,
        [tier]: {
          tier,
          model: modelForTier,
          ok: false,
          status: 0,
          latencyMs: 0,
          error: 'Network error',
          errorFa: 'خطای شبکه',
          errorEn: 'Network error',
          messageFa: 'برقراری ارتباط با سرور ناموفق بود.',
          messageEn: 'Failed to reach server.',
        },
      }));
    } finally {
      setAiTierTesting((prev) => ({ ...prev, [tier]: false }));
      fetchSystemLogs();
    }
  };

  const handleTestAllGapGptModels = async () => {
    const draftBaseUrl = aiBaseUrl.trim() || DEFAULT_GAPGPT_BASE_URL;
    const t1 = aiTier1Model.trim() || DEFAULT_TIER_MODELS[1];
    const t2 = aiTier2Model.trim() || DEFAULT_TIER_MODELS[2];
    const t3 = aiTier3Model.trim() || DEFAULT_TIER_MODELS[3];

    setAiConfigTestingAll(true);
    setAiTierTesting({ 1: true, 2: true, 3: true });
    setAiConfigTestResult(null);

    try {
      const res = await fetch('/api/admin/ai-config/test', {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        credentials: 'include',
        body: JSON.stringify({
          mode: 'all',
          baseUrl: draftBaseUrl,
          apiKey: aiApiKeyInput.trim() || undefined,
          models: {
            tier1: t1,
            tier2: t2,
            tier3: t3,
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      const testedAt = String(data?.testedAt || new Date().toISOString());
      const resolvedBaseUrl = normalizeGapGptBaseUrl(
        String(data?.baseUrl || draftBaseUrl)
      );
      setAiBaseUrl(resolvedBaseUrl);

      if (Array.isArray(data?.results) && data.results.length > 0) {
        const nextMap: Record<AiTierNumber, GapGptTierTestItemResult | null> = {
          1: null,
          2: null,
          3: null,
        };
        for (const r of data.results as GapGptTierTestItemResult[]) {
          const tierNum: AiTierNumber =
            r.tier === 2 ? 2 : r.tier === 3 ? 3 : 1;
          nextMap[tierNum] = r;
        }
        setAiTierResults((prev) => ({
          1: nextMap[1] || prev[1],
          2: nextMap[2] || prev[2],
          3: nextMap[3] || prev[3],
        }));
      } else {
        const fallbackErrFa =
          data?.messageFa || data?.errorFa || 'خطا در تست اتصال';
        const fallbackErrEn =
          data?.messageEn || data?.errorEn || 'Connection test failed';
        const statusNum = Number(data?.status || res.status || 400);
        setAiTierResults({
          1: {
            tier: 1,
            model: t1,
            ok: false,
            status: statusNum,
            latencyMs: 0,
            errorFa: fallbackErrFa,
            errorEn: fallbackErrEn,
            messageFa: fallbackErrFa,
            messageEn: fallbackErrEn,
          },
          2: {
            tier: 2,
            model: t2,
            ok: false,
            status: statusNum,
            latencyMs: 0,
            errorFa: fallbackErrFa,
            errorEn: fallbackErrEn,
            messageFa: fallbackErrFa,
            messageEn: fallbackErrEn,
          },
          3: {
            tier: 3,
            model: t3,
            ok: false,
            status: statusNum,
            latencyMs: 0,
            errorFa: fallbackErrFa,
            errorEn: fallbackErrEn,
            messageFa: fallbackErrFa,
            messageEn: fallbackErrEn,
          },
        });
      }

      setAiConfigTestResult({
        ok: Boolean(data?.success ?? data?.ok),
        partialSuccess: Boolean(data?.partialSuccess),
        mode: 'all',
        status: Number(data?.status || res.status || 0),
        statusText: String(data?.statusText || ''),
        model: `${t1}, ${t2}, ${t3}`,
        baseUrl: resolvedBaseUrl,
        testedAt,
        latencyMs: Number(data?.latencyMs || 0),
        messageFa: String(data?.messageFa || 'تست هر ۳ مدل انجام شد.'),
        messageEn: String(data?.messageEn || 'All 3 models tested.'),
      });
    } catch {
      const nowIso = new Date().toISOString();
      setAiConfigTestResult({
        ok: false,
        partialSuccess: false,
        mode: 'all',
        status: 0,
        statusText: 'Network Error',
        model: `${t1}, ${t2}, ${t3}`,
        baseUrl: normalizeGapGptBaseUrl(draftBaseUrl),
        testedAt: nowIso,
        latencyMs: 0,
        messageFa: 'برقراری ارتباط با سرور برای تست GapGPT ناموفق بود.',
        messageEn: 'Failed to reach server for GapGPT connection test.',
      });
    } finally {
      setAiConfigTestingAll(false);
      setAiTierTesting({ 1: false, 2: false, 3: false });
      fetchSystemLogs();
    }
  };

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

  const fetchLiveReportSnapshot = async () => {
    setReportLoadingLive(true);
    try {
      const res = await fetch('/api/admin/reports', {
        method: 'GET',
        headers: getAdminAuthHeaders(),
        credentials: 'include',
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.auditLogs)) {
          setReportAuditLogs(data.auditLogs);
        }
        if (Array.isArray(data?.apiErrorLogs)) {
          setSystemLogs(data.apiErrorLogs);
        }
        setReportLastSyncedAt(
          formatDateTimeDisplay(new Date(), uiLang, true)
        );
      }
    } catch {
      // keep local synced state on network hiccup
    } finally {
      setReportLoadingLive(false);
    }
  };

  useEffect(() => {
    fetchSystemLogs();
    fetchAdminAiConfig();
  }, []);

  useEffect(() => {
    if (activeModule === 'settings') {
      fetchAdminAiConfig();
    } else if (activeModule === 'reports') {
      fetchLiveReportSnapshot();
    }
  }, [activeModule]);

  useEffect(() => {
    if (Array.isArray(db.auditLogs) && db.auditLogs.length > 0) {
      setReportAuditLogs(db.auditLogs);
    }
  }, [db.auditLogs]);

  useEffect(() => {
    if (reportFromIso) {
      const d = new Date(reportFromIso);
      if (!Number.isNaN(d.getTime())) {
        setReportFromLabel(formatDateTimeDisplay(d, uiLang, true));
      }
    }
    if (reportToIso) {
      const d = new Date(reportToIso);
      if (!Number.isNaN(d.getTime())) {
        setReportToLabel(formatDateTimeDisplay(d, uiLang, true));
      }
    }
  }, [uiLang]);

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
    const activeModel = aiTier1Model.trim() || DEFAULT_TIER_MODELS[1];
    try {
      const res = await fetch('/api/health/llm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: activeModel }),
      });
      if (res.ok) {
        const data = await res.json();
        setHealthCheckResult({
          ok: Boolean(data.ok),
          provider: String(data.provider || 'gapgpt'),
          model: String(data.model || activeModel),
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
        model: activeModel,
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
      labelFa: 'پیشخوان',
      labelEn: 'Dashboard',
      icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'users',
      labelFa: 'کاربران و اعتبار',
      labelEn: 'Users & Credits',
      icon: <Users className="w-4 h-4 shrink-0" />,
      badge: db.users.length,
    },
    {
      id: 'orders',
      labelFa: 'فیش‌های پرداختی',
      labelEn: 'Receipts',
      icon: <CreditCard className="w-4 h-4 shrink-0" />,
      badge: pendingOrdersCount,
      urgent: pendingOrdersCount > 0,
    },
    {
      id: 'tickets',
      labelFa: 'تیکت‌ها',
      labelEn: 'Tickets',
      icon: <MessageSquare className="w-4 h-4 shrink-0" />,
      badge: openTicketsCount,
      urgent: openTicketsCount > 0,
    },
    {
      id: 'prompts',
      labelFa: 'پرامپت‌ها',
      labelEn: 'Prompts',
      icon: <Sparkles className="w-4 h-4 shrink-0" />,
      badge: allPrompts.length,
    },
    {
      id: 'blog',
      labelFa: 'وبلاگ',
      labelEn: 'Blog',
      icon: <FileText className="w-4 h-4 shrink-0" />,
      badge: (db.articles || []).length,
    },
    {
      id: 'reports',
      labelFa: 'گزارش‌ها',
      labelEn: 'Reports',
      icon: <BarChart3 className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'logs',
      labelFa: 'لاگ سیستم',
      labelEn: 'System Logs',
      icon: <Terminal className="w-4 h-4 shrink-0" />,
      badge: systemLogs.length,
      urgent: systemLogs.length > 0,
    },
    {
      id: 'settings',
      labelFa: 'تنظیمات',
      labelEn: 'Settings',
      icon: <Settings className="w-4 h-4 shrink-0" />,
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

  // Module 2 & 3 Async Persisted Handlers
  const handleSaveEditedUser = async () => {
    if (!editingUser || savingUser) return;
    setSavingUser(true);
    setEditUserError(null);
    try {
      const res = await onUpdateUserByAdmin(editingUser);
      if (res && !res.success) {
        setEditUserError(
          isFa
            ? res.errorFa || 'ذخیره تغییرات کاربر ناموفق بود.'
            : res.errorEn || 'Failed to persist user changes.'
        );
        return;
      }
      setEditingUser(null);
    } catch {
      setEditUserError(
        isFa
          ? 'خطای ارتباط با سرور هنگام ذخیره اطلاعات کاربر.'
          : 'Network error while saving user updates.'
      );
    } finally {
      setSavingUser(false);
    }
  };

  const handleApproveOrderAction = async (orderId: string) => {
    if (processingOrderId) return;
    setProcessingOrderId(orderId);
    setOrderActionError(null);
    try {
      const res = await onApproveOrder(orderId);
      if (res && !res.success) {
        setOrderActionError(
          isFa
            ? res.errorFa || 'تایید سفارش با خطا مواجه شد.'
            : res.errorEn || 'Failed to approve payment order.'
        );
      }
    } catch {
      setOrderActionError(
        isFa
          ? 'خطای شبکه هنگام تایید فیش واریزی.'
          : 'Network error while approving order.'
      );
    } finally {
      setProcessingOrderId(null);
    }
  };

  const handleRejectOrderAction = async (orderId: string, reason: string) => {
    if (processingOrderId) return;
    setProcessingOrderId(orderId);
    setOrderActionError(null);
    try {
      const res = await onRejectOrder(orderId, reason);
      if (res && !res.success) {
        setOrderActionError(
          isFa
            ? res.errorFa || 'رد فیش با خطا مواجه شد.'
            : res.errorEn || 'Failed to reject payment order.'
        );
        return;
      }
      setRejectingOrderId(null);
    } catch {
      setOrderActionError(
        isFa
          ? 'خطای شبکه هنگام رد فیش واریزی.'
          : 'Network error while rejecting order.'
      );
    } finally {
      setProcessingOrderId(null);
    }
  };

  // Module 6: Enterprise Multi-Domain Report Builder & Exporters (.xlsx / .pdf / .docx)
  const applyReportDatePreset = (preset: ReportDatePreset) => {
    setReportPreset(preset);
    const range = computeDatePresetRange(preset, new Date(), uiLang);
    setReportFromIso(range.fromIso);
    setReportToIso(range.toIso);
    setReportFromLabel(range.fromLabel);
    setReportToLabel(range.toLabel);
  };

  const liveReportDataset = buildEnterpriseReportDataset({
    db,
    allPrompts,
    apiErrorLogs: systemLogs,
    auditLogs:
      reportAuditLogs.length > 0 ? reportAuditLogs : db.auditLogs || [],
    filter: {
      domain: reportDomain,
      preset: reportPreset === 'custom' ? undefined : reportPreset,
      fromIso: reportFromIso || undefined,
      toIso: reportToIso || undefined,
      fromLabel: reportFromLabel || undefined,
      toLabel: reportToLabel || undefined,
      statusFilter: reportStatusFilter,
      packageOrTierFilter: reportPackageOrTierFilter,
      searchKeyword: reportSearchKeyword,
      customTitle: reportCustomTitle.trim() || undefined,
      teamSubtitle: reportTeamSubtitle.trim() || undefined,
      executiveNote: reportExecutiveNote.trim() || undefined,
      uiLang,
      generatedBy: db.settings.adminUsername
        ? `@${db.settings.adminUsername}`
        : 'Admin',
    },
  });

  const handleDownloadExcel = async () => {
    if (reportExportingFormat) return;
    setReportExportingFormat('xlsx');
    setExportErrorBanner(null);
    try {
      const bytes = await generateExcelReportBuffer(liveReportDataset);
      const filename = `promptron-${reportDomain}-report.xlsx`;
      downloadBinaryFile(
        bytes,
        filename,
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      setExportStatusBanner(
        isFa
          ? `فایل اکسل چندبرگی (${filename}) با فرمت‌بندی رسمی آماده و دانلود شد.`
          : `Styled multi-sheet Excel workbook (${filename}) downloaded successfully.`
      );
      setTimeout(() => setExportStatusBanner(null), 5000);
    } catch (err) {
      setExportErrorBanner(
        isFa
          ? `خطا در ساخت فایل اکسل: ${err instanceof Error ? err.message : 'خطای ناشناخته'}`
          : `Failed to generate Excel workbook: ${err instanceof Error ? err.message : 'Unknown error'}`
      );
    } finally {
      setReportExportingFormat(null);
    }
  };

  const handleDownloadPdf = async () => {
    if (reportExportingFormat) return;
    setReportExportingFormat('pdf');
    setExportErrorBanner(null);
    try {
      const bytes = await generateBrandedPdfBytes(liveReportDataset);
      const filename = `promptron-${reportDomain}-report.pdf`;
      downloadBinaryFile(bytes, filename, 'application/pdf');
      setExportStatusBanner(
        isFa
          ? `گزارش رسمی PDF (${filename}) با طراحی برند پرامپترون دانلود شد.`
          : `Branded A4 PDF report (${filename}) downloaded successfully.`
      );
      setTimeout(() => setExportStatusBanner(null), 5000);
    } catch (err) {
      setExportErrorBanner(
        isFa
          ? `خطا در ساخت گزارش PDF: ${err instanceof Error ? err.message : 'خطای ناشناخته'}`
          : `Failed to generate PDF report: ${err instanceof Error ? err.message : 'Unknown error'}`
      );
    } finally {
      setReportExportingFormat(null);
    }
  };

  const handleDownloadWord = async () => {
    if (reportExportingFormat) return;
    setReportExportingFormat('docx');
    setExportErrorBanner(null);
    try {
      const bytes = await generateBrandedWordBuffer(liveReportDataset);
      const filename = `promptron-${reportDomain}-report.docx`;
      downloadBinaryFile(
        bytes,
        filename,
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      );
      setExportStatusBanner(
        isFa
          ? `سند رسمی Word (${filename}) با سربرگ و جداول سازمانی دانلود شد.`
          : `Branded Word document (${filename}) downloaded successfully.`
      );
      setTimeout(() => setExportStatusBanner(null), 5000);
    } catch (err) {
      setExportErrorBanner(
        isFa
          ? `خطا در ساخت سند Word: ${err instanceof Error ? err.message : 'خطای ناشناخته'}`
          : `Failed to generate Word document: ${err instanceof Error ? err.message : 'Unknown error'}`
      );
    } finally {
      setReportExportingFormat(null);
    }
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
                {isFa ? 'پنل مدیریت Promptron' : 'Promptron Admin'}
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
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1E293B] hover:bg-[#334155] border border-[#334155] text-[#FBBF24] text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
          >
            <CreditCard className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isFa
                ? `${formatNum(pendingOrdersCount)} فیش جدید`
                : `${pendingOrdersCount} Pending`}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveModule('tickets');
              onClearDeepLink?.();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1E293B] hover:bg-[#334155] border border-[#334155] text-[#60A5FA] text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isFa
                ? `${formatNum(openTicketsCount)} تیکت باز`
                : `${openTicketsCount} Tickets`}
            </span>
          </button>
        </div>
      </div>

      {/* Main Layout: Deep-Slate Right Sidebar (RTL) + Full-Width Workspace */}
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Deep Slate Admin Sidebar (Collapsible on Mobile/Tablet < lg, Sticky Full Sidebar on Desktop >= lg) */}
        <aside
          aria-label={isFa ? 'منوی مدیریت ادمین' : 'Admin Sidebar Navigation'}
          className="w-full lg:w-64 shrink-0 bg-[#0F172A] text-slate-200 rounded-3xl border border-[#1E293B] p-3.5 sm:p-4 lg:sticky lg:top-24"
        >
          {/* Mobile / Tablet Collapsible Header Bar */}
          <button
            type="button"
            data-testid="admin-sidebar-mobile-toggle"
            onClick={() => setMobileSidebarOpen((prev) => !prev)}
            aria-expanded={mobileSidebarOpen}
            className="lg:hidden w-full min-h-[44px] px-3 py-2 rounded-2xl bg-[#1E293B]/70 hover:bg-[#1E293B] flex items-center justify-between gap-2 text-xs font-bold text-white cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 whitespace-nowrap">
              <Shield className="w-4 h-4 text-[#60A5FA] shrink-0" />
              <span>
                {(() => {
                  const activeMod = modules.find((m) => m.id === activeModule);
                  return activeMod
                    ? isFa
                      ? `بخش: ${activeMod.labelFa}`
                      : `Section: ${activeMod.labelEn}`
                    : isFa
                    ? 'بخش‌ها'
                    : 'Sections';
                })()}
              </span>
            </span>
            <ChevronDown
              className={`w-4 h-4 text-slate-300 shrink-0 transition-transform ${
                mobileSidebarOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          <div className="hidden lg:block px-3 py-2 mb-2 border-b border-[#1E293B] text-[11px] font-bold text-slate-400">
            {isFa ? 'بخش‌ها' : 'Sections'}
          </div>
          <nav
            data-testid="admin-sidebar-nav"
            className={`${
              mobileSidebarOpen ? 'grid mt-2.5' : 'hidden'
            } lg:grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1.5`}
          >
            {modules.map((mod) => {
              const isActive = activeModule === mod.id;
              return (
                <button
                  key={mod.id}
                  type="button"
                  data-testid={`admin-nav-${mod.id}`}
                  onClick={() => {
                    setActiveModule(mod.id);
                    setMobileSidebarOpen(false);
                    onClearDeepLink?.();
                  }}
                  className={`w-full min-h-[44px] lg:min-h-0 flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-[#1A73E8] text-white'
                      : 'text-slate-300 hover:text-white hover:bg-[#1E293B]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5 whitespace-nowrap">
                    {mod.icon}
                    <span>{isFa ? mod.labelFa : mod.labelEn}</span>
                  </span>
                  {typeof mod.badge === 'number' && mod.badge > 0 && (
                    <span
                      className={`text-[11px] font-mono tabular-nums shrink-0 ${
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
                    {isFa ? 'کل کاربران' : 'Total Users'}
                  </div>
                  <div className="font-display text-2xl font-bold text-[#1F1F1F] dark:text-white mt-1.5 tabular-nums">
                    {formatNum(db.users.length)}
                  </div>
                </div>

                <div className="bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-5">
                  <div className="text-xs font-semibold text-[#5F6368] dark:text-gray-400">
                    {isFa ? 'درآمد تاییدشده' : 'Approved Revenue'}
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
                    {isFa ? 'فیش‌های در انتظار' : 'Pending Receipts'}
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
                    {isFa ? 'تیکت‌های باز' : 'Open Tickets'}
                  </div>
                  <div className="font-display text-2xl font-bold text-[#1A73E8] dark:text-blue-400 mt-1.5 tabular-nums">
                    {formatNum(openTicketsCount)}
                  </div>
                  <div className="text-[11px] text-[#5F6368] dark:text-gray-400 mt-1">
                    {isFa
                      ? `پرامپت‌ها: ${formatNum(allPrompts.length)}`
                      : `Prompts: ${allPrompts.length}`}
                  </div>
                </div>
              </div>

              {/* Notification Log Routed to nextron.team@gmail.com */}
              <div className="bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-[#1A73E8] dark:text-blue-400 shrink-0" />
                    <h2 className="text-sm sm:text-base font-bold text-[#1F1F1F] dark:text-white">
                      {isFa ? 'لاگ رویدادها و ایمیل‌ها' : 'Events & Email Log'}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={onSendTestAdminEmail}
                    className="px-3.5 py-1.5 rounded-full bg-[#E8F0FE] dark:bg-blue-950/70 hover:bg-[#D2E3FC] text-[#1A73E8] dark:text-blue-300 text-xs font-bold whitespace-nowrap cursor-pointer"
                  >
                    {isFa ? 'ایمیل تست' : 'Test Email'}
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
                    {isFa ? 'کاربران و اعتبار' : 'Users & Credits'}
                  </h2>
                  <p className="text-xs text-[#5F6368] dark:text-gray-300 mt-0.5">
                    {isFa
                      ? 'روی هر کاربر کلیک کنید تا پروفایل، توکن‌ها و دسترسی او باز شود.'
                      : 'Select any user to inspect history, edit credits, or moderate.'}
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
                        ? 'جستجوی کاربر، ایمیل یا موبایل...'
                        : 'Search user, email, phone...'
                    }
                    className="w-full ps-9 pe-4 py-2 rounded-full bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs text-[#1F1F1F] dark:text-white focus:outline-none focus:border-[#1A73E8]"
                  />
                </div>
              </div>

              <div className="w-full overflow-x-auto max-h-[540px] rounded-2xl border border-[#E2E8F0] dark:border-gray-700">
                <table className="w-full min-w-[740px] text-start border-collapse">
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
                  className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-3 sm:p-4 overflow-y-auto"
                  role="dialog"
                  aria-modal="true"
                  aria-label={
                    isFa
                      ? `پرونده جامع کاربر ${inspectingUser.fullName}`
                      : `Detailed Profile: ${inspectingUser.fullName}`
                  }
                >
                  <div className="bg-white dark:bg-gray-900 rounded-3xl max-w-4xl w-full p-5 sm:p-7 border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow relative my-auto max-h-[90dvh] overflow-y-auto space-y-6">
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
                  className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 p-3 sm:p-4 overflow-y-auto"
                  role="dialog"
                  aria-modal="true"
                >
                  <div className="bg-white dark:bg-gray-900 rounded-3xl max-w-xl w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-7 border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow relative my-auto">
                    <button
                      type="button"
                      onClick={() => setEditingUser(null)}
                      aria-label={isFa ? 'بستن' : 'Close'}
                      className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-2 rounded-full hover:bg-[#F1F3F4] dark:hover:bg-gray-800 text-[#5F6368] dark:text-gray-300 absolute top-3 end-3 sm:top-4 sm:end-4 inline-flex items-center justify-center cursor-pointer"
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
                        <div>
                          <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                            {isFa ? 'بسته اشتراک فعال' : 'Active Subscription Plan'}
                          </label>
                          <select
                            data-testid="admin-edit-user-package"
                            value={editingUser.activePackageTitleEn}
                            onChange={(e) => {
                              const selectedPkg = db.packages.find(
                                (p) => p.titleEn === e.target.value
                              );
                              if (selectedPkg) {
                                setEditingUser({
                                  ...editingUser,
                                  activePackageTitleFa: selectedPkg.titleFa,
                                  activePackageTitleEn: selectedPkg.titleEn,
                                });
                              } else {
                                setEditingUser({
                                  ...editingUser,
                                  activePackageTitleFa:
                                    e.target.value === 'Starter Free'
                                      ? 'بسته شروع رایگان'
                                      : e.target.value,
                                  activePackageTitleEn: e.target.value,
                                });
                              }
                            }}
                            className="w-full px-3 py-2 rounded-xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs font-semibold text-[#1F1F1F] dark:text-white"
                          >
                            {!db.packages.some(
                              (p) => p.titleEn === editingUser.activePackageTitleEn
                            ) && (
                              <option value={editingUser.activePackageTitleEn}>
                                {isFa
                                  ? editingUser.activePackageTitleFa
                                  : editingUser.activePackageTitleEn}
                              </option>
                            )}
                            <option value="Starter Free">
                              {isFa ? 'بسته شروع رایگان (Starter Free)' : 'Starter Free'}
                            </option>
                            {db.packages.map((pkg) => (
                              <option key={pkg.id} value={pkg.titleEn}>
                                {isFa ? pkg.titleFa : pkg.titleEn} (
                                {formatNum(pkg.tokens)} {isFa ? 'توکن' : 'Tokens'})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                            {isFa ? 'نقش کاربری (Role)' : 'Account Role'}
                          </label>
                          <select
                            data-testid="admin-edit-user-role"
                            value={editingUser.role}
                            onChange={(e) =>
                              setEditingUser({
                                ...editingUser,
                                role:
                                  e.target.value === 'admin'
                                    ? 'admin'
                                    : 'customer',
                              })
                            }
                            className="w-full px-3 py-2 rounded-xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs font-semibold text-[#1F1F1F] dark:text-white"
                          >
                            <option value="customer">
                              {isFa ? 'کاربر عادی (Customer)' : 'Customer'}
                            </option>
                            <option value="admin">
                              {isFa ? 'مدیر سیستم (Admin)' : 'Administrator'}
                            </option>
                          </select>
                        </div>
                      </div>

                      {editUserError && (
                        <div className="p-3 rounded-xl bg-[#FCE8E6] dark:bg-red-950/60 border border-[#FAD2CF] dark:border-red-800 text-xs font-bold text-[#D93025] dark:text-red-300 flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span>{editUserError}</span>
                        </div>
                      )}

                      {/* Direct Token & Remaining Validity Days Controls */}
                      <div className="p-4 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <label className="text-xs font-bold text-[#1F1F1F] dark:text-white">
                              {isFa
                                ? 'موجودی کل توکن:'
                                : 'Total Token Balance:'}
                            </label>
                            <input
                              type="number"
                              min={0}
                              data-testid="admin-edit-user-total-tokens"
                              value={editingUser.tokens}
                              onChange={(e) =>
                                setEditingUser({
                                  ...editingUser,
                                  tokens: Math.max(
                                    0,
                                    Math.round(Number(e.target.value) || 0)
                                  ),
                                })
                              }
                              className="w-24 px-2.5 py-1 rounded-xl bg-white dark:bg-gray-900 border border-[#1A73E8] text-xs font-bold text-center text-[#1F1F1F] dark:text-white"
                            />
                          </div>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={1}
                              data-testid="admin-edit-user-token-delta"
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
                              data-testid="admin-add-tokens-btn"
                              onClick={() =>
                                setEditingUser({
                                  ...editingUser,
                                  tokens:
                                    Math.max(0, Number(editingUser.tokens) || 0) +
                                    Math.max(1, Number(tokenDeltaInput) || 0),
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E6F4EA] text-[#1E8E3E] text-xs font-bold cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              <span>{isFa ? 'افزایش توکن' : 'Add'}</span>
                            </button>
                            <button
                              type="button"
                              data-testid="admin-deduct-tokens-btn"
                              onClick={() =>
                                setEditingUser({
                                  ...editingUser,
                                  tokens: Math.max(
                                    0,
                                    (Number(editingUser.tokens) || 0) -
                                      (Number(tokenDeltaInput) || 0)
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
                          <div className="flex items-center gap-2">
                            <label className="text-xs font-bold text-[#1A73E8] dark:text-blue-400">
                              {isFa
                                ? 'اعتبار باقیمانده (روز):'
                                : 'Remaining Validity (Days):'}
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={editingUser.remainingDays}
                              onChange={(e) => {
                                const nextDays = Math.max(
                                  0,
                                  Math.round(Number(e.target.value) || 0)
                                );
                                setEditingUser({
                                  ...editingUser,
                                  remainingDays: nextDays,
                                  totalValidityDays: Math.max(
                                    editingUser.totalValidityDays,
                                    nextDays
                                  ),
                                });
                              }}
                              className="w-24 px-2.5 py-1 rounded-xl bg-white dark:bg-gray-900 border border-[#1A73E8] text-xs font-bold text-center text-[#1F1F1F] dark:text-white"
                            />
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
                            disabled={savingUser}
                            onClick={() => {
                              setEditUserError(null);
                              setEditingUser(null);
                            }}
                            className="px-4 py-2 rounded-full bg-[#F1F3F4] dark:bg-gray-800 text-xs font-bold text-[#5F6368] dark:text-gray-300 cursor-pointer disabled:opacity-50"
                          >
                            {isFa ? 'انصراف' : 'Cancel'}
                          </button>
                          <button
                            type="button"
                            data-testid="admin-save-user-btn"
                            disabled={savingUser}
                            onClick={handleSaveEditedUser}
                            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                          >
                            {savingUser && (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            )}
                            <span>
                              {savingUser
                                ? isFa
                                  ? 'در حال ذخیره...'
                                  : 'Saving...'
                                : isFa
                                ? 'ذخیره تغییرات کاربر'
                                : 'Save User Changes'}
                            </span>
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
                    {isFa ? 'فیش‌های پرداختی' : 'Payment Receipts'}
                  </h2>
                  <p className="text-xs text-[#5F6368] dark:text-gray-300 mt-0.5">
                    {isFa
                      ? 'با تایید هر فیش، توکن‌ها و اعتبار بسته خودکار شارژ می‌شود.'
                      : 'Approving a receipt credits tokens and validity days automatically.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      {
                        id: 'all',
                        labelFa: 'همه',
                        labelEn: 'All',
                      },
                      {
                        id: 'pending',
                        labelFa: 'در انتظار',
                        labelEn: 'Pending',
                      },
                      {
                        id: 'approved',
                        labelFa: 'تایید شده',
                        labelEn: 'Approved',
                      },
                      {
                        id: 'rejected',
                        labelFa: 'رد شده',
                        labelEn: 'Rejected',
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
              {orderActionError && (
                <div className="mb-4 p-3.5 rounded-2xl bg-[#FCE8E6] dark:bg-red-950/60 border border-[#FAD2CF] dark:border-red-800 text-xs font-bold text-[#D93025] dark:text-red-300 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{orderActionError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOrderActionError(null)}
                    className="p-1 rounded-full hover:bg-black/10 cursor-pointer"
                    aria-label={isFa ? 'بستن خطا' : 'Dismiss error'}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="w-full overflow-x-auto max-h-[560px] rounded-2xl border border-[#E2E8F0] dark:border-gray-700">
                <table className="w-full min-w-[740px] text-start border-collapse">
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
                      const isProcessing = processingOrderId === ord.id;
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
                                {formatNum(ord.paidAmountToman || ord.amountToman)}{' '}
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
                              {(ord.reviewedBy || ord.reviewedAtIso) &&
                                ord.status !== 'pending' && (
                                  <div className="text-[10px] text-[#5F6368] dark:text-gray-400 mt-1">
                                    {ord.reviewedBy ? `${ord.reviewedBy}` : ''}
                                  </div>
                                )}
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
                                      data-testid={`approve-order-btn-${ord.id}`}
                                      disabled={Boolean(processingOrderId)}
                                      onClick={() =>
                                        handleApproveOrderAction(ord.id)
                                      }
                                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#1E8E3E] hover:bg-[#166C2E] text-white text-xs font-bold cursor-pointer whitespace-nowrap disabled:opacity-60"
                                    >
                                      {isProcessing ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      ) : (
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                      )}
                                      <span>
                                        {isFa ? 'تایید و شارژ' : 'Approve'}
                                      </span>
                                    </button>
                                    <button
                                      type="button"
                                      data-testid={`reject-order-btn-${ord.id}`}
                                      disabled={Boolean(processingOrderId)}
                                      onClick={() =>
                                        setRejectingOrderId(ord.id)
                                      }
                                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#FCE8E6] dark:bg-red-950/60 hover:bg-[#FAD2CF] text-[#D93025] dark:text-red-300 text-xs font-bold cursor-pointer whitespace-nowrap disabled:opacity-60"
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
                                    disabled={Boolean(processingOrderId)}
                                    onClick={() =>
                                      handleRejectOrderAction(
                                        ord.id,
                                        rejectReasonText
                                      )
                                    }
                                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D93025] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                                  >
                                    {isProcessing && (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    )}
                                    <span>
                                      {isFa ? 'ثبت رد فیش' : 'Confirm Reject'}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={Boolean(processingOrderId)}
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
                    {isFa ? 'پرامپت‌های کاربران' : 'Prompts Monitor'}
                  </h2>
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-[#5F6368] dark:text-gray-400 absolute top-2.5 start-3" />
                  <input
                    type="text"
                    value={promptSearch}
                    onChange={(e) => setPromptSearch(e.target.value)}
                    placeholder={
                      isFa ? 'جستجو در پرامپت‌ها...' : 'Search prompts...'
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
              {/* Enterprise Multi-Domain Reporting & Export Studio */}
              <div className="bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-5 sm:p-6 space-y-5">
                {/* Studio Header & 3 Branded Export Buttons */}
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base sm:text-lg font-bold text-[#1F1F1F] dark:text-white">
                        {isFa ? 'گزارش‌ها و خروجی' : 'Reports & Exports'}
                      </h2>
                      <button
                        type="button"
                        onClick={fetchLiveReportSnapshot}
                        disabled={reportLoadingLive}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 hover:border-[#1A73E8] text-[11px] font-bold text-[#1A73E8] dark:text-blue-400 whitespace-nowrap cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`w-3 h-3 ${reportLoadingLive ? 'animate-spin' : ''}`}
                        />
                        <span>{isFa ? 'بروزرسانی' : 'Sync'}</span>
                      </button>
                    </div>
                    <p className="text-xs text-[#5F6368] dark:text-gray-300 mt-1">
                      {isFa
                        ? 'خروجی رسمی با تاریخ شمسی و میلادی در قالب Excel، PDF و Word.'
                        : 'Export branded Excel, PDF, and Word reports with Jalali/Gregorian dates.'}
                    </p>
                    {reportLastSyncedAt && (
                      <p className="text-[11px] text-[#5F6368] dark:text-gray-400 mt-0.5">
                        {isFa ? 'آخرین بروزرسانی: ' : 'Last sync: '}
                        <span className="font-mono">{reportLastSyncedAt}</span>
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      data-testid="export-excel-btn"
                      disabled={Boolean(reportExportingFormat)}
                      onClick={handleDownloadExcel}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#1E8E3E] hover:bg-[#166C2E] text-white text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-60"
                    >
                      {reportExportingFormat === 'xlsx' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <FileSpreadsheet className="w-4 h-4" />
                      )}
                      <span>{isFa ? 'اکسل (.xlsx)' : 'Excel (.xlsx)'}</span>
                    </button>
                    <button
                      type="button"
                      data-testid="export-pdf-btn"
                      disabled={Boolean(reportExportingFormat)}
                      onClick={handleDownloadPdf}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-60"
                    >
                      {reportExportingFormat === 'pdf' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <FileText className="w-4 h-4" />
                      )}
                      <span>{isFa ? 'پی‌دی‌اف (.pdf)' : 'PDF (.pdf)'}</span>
                    </button>
                    <button
                      type="button"
                      data-testid="export-word-btn"
                      disabled={Boolean(reportExportingFormat)}
                      onClick={handleDownloadWord}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#0F172A] hover:bg-[#1E293B] dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-60"
                    >
                      {reportExportingFormat === 'docx' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <FileType className="w-4 h-4" />
                      )}
                      <span>{isFa ? 'ورد (.docx)' : 'Word (.docx)'}</span>
                    </button>
                  </div>
                </div>

                {exportStatusBanner && (
                  <div className="p-3.5 rounded-2xl bg-[#E6F4EA] dark:bg-emerald-950/60 border border-[#CEEAD6] dark:border-emerald-800 text-[#1E8E3E] dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{exportStatusBanner}</span>
                  </div>
                )}

                {exportErrorBanner && (
                  <div className="p-3.5 rounded-2xl bg-[#FCE8E6] dark:bg-red-950/60 border border-[#FAD2CF] dark:border-red-800 text-[#D93025] dark:text-red-300 text-xs font-bold flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{exportErrorBanner}</span>
                  </div>
                )}

                {/* 6 Domain Selector Tabs */}
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      { id: 'overview', labelFa: 'خلاصه مدیریتی جامع', labelEn: 'Executive Overview' },
                      { id: 'users', labelFa: 'کاربران و توکن‌ها', labelEn: 'Users & Plans' },
                      { id: 'orders', labelFa: 'مالی و فیش‌ها', labelEn: 'Orders & Revenue' },
                      { id: 'prompts', labelFa: 'مصرف پرامپت و AI', labelEn: 'Prompts & AI' },
                      { id: 'tickets', labelFa: 'تیکت‌های پشتیبانی', labelEn: 'Support Tickets' },
                      { id: 'logs', labelFa: 'ممیزی و لاگ سیستم', labelEn: 'Audit & System Logs' },
                    ] as { id: ReportDomainId; labelFa: string; labelEn: string }[]
                  ).map((tab) => {
                    const active = reportDomain === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        data-testid={`report-domain-${tab.id}`}
                        onClick={() => {
                          setReportDomain(tab.id);
                          setReportStatusFilter('all');
                          setReportPackageOrTierFilter('all');
                        }}
                        className={`px-3.5 py-2 rounded-2xl text-xs font-bold transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#1A73E8] text-white shadow-sm'
                            : 'bg-[#F8FAFD] dark:bg-gray-800 text-[#5F6368] dark:text-gray-300 border border-[#E2E8F0] dark:border-gray-700 hover:border-[#1A73E8]/50'
                        }`}
                      >
                        {isFa ? tab.labelFa : tab.labelEn}
                      </button>
                    );
                  })}
                </div>

                {/* Date Presets + Exact Calendar Pickers + Domain Filters */}
                <div className="p-4 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800/80 border border-[#E2E8F0] dark:border-gray-700 space-y-4">
                  {/* Quick Date Range Presets */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#1F1F1F] dark:text-gray-200">
                      <SlidersHorizontal className="w-3.5 h-3.5 text-[#1A73E8]" />
                      <span>{isFa ? 'بازه زمانی سریع:' : 'Date Range Presets:'}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: 'today', fa: 'امروز', en: 'Today' },
                          { id: 'last7', fa: '۷ روز اخیر', en: 'Last 7 Days' },
                          { id: 'last30', fa: '۳۰ روز اخیر', en: 'Last 30 Days' },
                          { id: 'thisMonth', fa: 'ماه جاری', en: 'This Month' },
                          { id: 'all', fa: 'کل تاریخچه', en: 'All Time' },
                        ] as { id: ReportDatePreset; fa: string; en: string }[]
                      ).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          data-testid={`report-preset-${p.id}`}
                          onClick={() => applyReportDatePreset(p.id)}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-colors cursor-pointer ${
                            reportPreset === p.id
                              ? 'bg-[#0F172A] dark:bg-blue-600 text-white'
                              : 'bg-white dark:bg-gray-900 text-[#5F6368] dark:text-gray-300 border border-[#E2E8F0] dark:border-gray-700 hover:border-[#1A73E8]'
                          }`}
                        >
                          {isFa ? p.fa : p.en}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Row 1: Full-Width Balanced Date & Time Range Pickers */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                        {isFa ? 'از تاریخ و ساعت' : 'From Date & Time'}
                      </label>
                      <JalaliDateTimePicker
                        value={reportFromLabel}
                        valueIso={reportFromIso}
                        onChange={(formatted, iso) => {
                          setReportPreset('custom');
                          setReportFromLabel(formatted);
                          if (iso) setReportFromIso(iso);
                        }}
                        uiLang={uiLang}
                        includeWeekday
                        ariaLabel={isFa ? 'از تاریخ' : 'From Date'}
                        testId="report-from-date"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                        {isFa ? 'تا تاریخ و ساعت' : 'To Date & Time'}
                      </label>
                      <JalaliDateTimePicker
                        value={reportToLabel}
                        valueIso={reportToIso}
                        onChange={(formatted, iso) => {
                          setReportPreset('custom');
                          setReportToLabel(formatted);
                          if (iso) setReportToIso(iso);
                        }}
                        uiLang={uiLang}
                        includeWeekday
                        showInlineNowButton
                        ariaLabel={isFa ? 'تا تاریخ' : 'To Date'}
                        testId="report-to-date"
                      />
                    </div>
                  </div>

                  {/* Row 2: Status, Package/Tier & Search Controls */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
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
                        {(reportDomain === 'orders' || reportDomain === 'overview') && (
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
                        {reportDomain === 'users' && (
                          <>
                            <option value="active">{isFa ? 'فعال' : 'Active'}</option>
                            <option value="banned">{isFa ? 'مسدود' : 'Banned'}</option>
                          </>
                        )}
                        {reportDomain === 'tickets' && (
                          <>
                            <option value="open">{isFa ? 'باز / جدید' : 'Open'}</option>
                            <option value="admin_replied">
                              {isFa ? 'پاسخ ادمین' : 'Admin Replied'}
                            </option>
                            <option value="in_progress">
                              {isFa ? 'در حال بررسی' : 'In Progress'}
                            </option>
                            <option value="closed">{isFa ? 'بسته شده' : 'Closed'}</option>
                          </>
                        )}
                        {reportDomain === 'logs' && (
                          <>
                            <option value="audit">{isFa ? 'ممیزی ادمین' : 'Admin Audit'}</option>
                            <option value="error">{isFa ? 'خطای API / سیستم' : 'API / System Error'}</option>
                          </>
                        )}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                        {reportDomain === 'prompts'
                          ? isFa
                            ? 'سطح مدل (Tier)'
                            : 'Prompt Tier / Mode'
                          : reportDomain === 'tickets'
                          ? isFa
                            ? 'دپارتمان'
                            : 'Department'
                          : isFa
                          ? 'بسته اشتراک'
                          : 'Package Filter'}
                      </label>
                      <select
                        value={reportPackageOrTierFilter}
                        onChange={(e) =>
                          setReportPackageOrTierFilter(e.target.value)
                        }
                        aria-label={isFa ? 'فیلتر بسته یا سطح' : 'Package or Tier Filter'}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs font-bold text-[#1F1F1F] dark:text-white"
                      >
                        <option value="all">
                          {isFa ? 'همه موارد' : 'All'}
                        </option>
                        {reportDomain === 'prompts' ? (
                          <>
                            <option value="fast">
                              {isFa ? 'سریع (۱ توکن)' : 'Fast (1 Token)'}
                            </option>
                            <option value="interactive">
                              {isFa ? 'تعاملی (۳ توکن)' : 'Interactive (3 Tokens)'}
                            </option>
                            <option value="advanced">
                              {isFa ? 'پیشرفته (۸ توکن)' : 'Advanced (8 Tokens)'}
                            </option>
                          </>
                        ) : reportDomain === 'tickets' ? (
                          <>
                            <option value="technical">
                              {isFa ? 'فنی' : 'Technical'}
                            </option>
                            <option value="billing">
                              {isFa ? 'مالی' : 'Billing'}
                            </option>
                            <option value="general">
                              {isFa ? 'عمومی' : 'General'}
                            </option>
                          </>
                        ) : (
                          db.packages.map((pkg) => (
                            <option key={pkg.id} value={pkg.titleEn}>
                              {isFa ? pkg.titleFa : pkg.titleEn}
                            </option>
                          ))
                        )}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                        {isFa ? 'جستجو در رکوردها' : 'Search Keyword'}
                      </label>
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-[#5F6368] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                        <input
                          type="text"
                          data-testid="report-search-input"
                          value={reportSearchKeyword}
                          onChange={(e) =>
                            setReportSearchKeyword(e.target.value)
                          }
                          placeholder={
                            isFa
                              ? 'نام، کد پیگیری، موضوع...'
                              : 'Name, ref code, subject...'
                          }
                          className="w-full ps-8 pe-3 py-2 rounded-xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs text-[#1F1F1F] dark:text-white"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Branded Report Customization Strip */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-3 border-t border-[#E2E8F0] dark:border-gray-700">
                    <div>
                      <label className="block text-[11px] font-bold text-[#5F6368] dark:text-gray-300 mb-1">
                        {isFa ? 'عنوان سفارشی گزارش (اختیاری)' : 'Custom Report Title (Optional)'}
                      </label>
                      <input
                        type="text"
                        value={reportCustomTitle}
                        onChange={(e) => setReportCustomTitle(e.target.value)}
                        placeholder={getDomainLabel(reportDomain, uiLang)}
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs text-[#1F1F1F] dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#5F6368] dark:text-gray-300 mb-1">
                        {isFa ? 'زیرعنوان واحد / تیم (اختیاری)' : 'Team / Department Subtitle'}
                      </label>
                      <input
                        type="text"
                        value={reportTeamSubtitle}
                        onChange={(e) => setReportTeamSubtitle(e.target.value)}
                        placeholder={
                          isFa
                            ? 'واحد مالی و عملیات پرامپترون'
                            : 'Promptron Finance & Operations'
                        }
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs text-[#1F1F1F] dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#5F6368] dark:text-gray-300 mb-1">
                        {isFa ? 'یادداشت مدیریتی گزارش (اختیاری)' : 'Executive Summary Note'}
                      </label>
                      <input
                        type="text"
                        value={reportExecutiveNote}
                        onChange={(e) => setReportExecutiveNote(e.target.value)}
                        placeholder={
                          isFa
                            ? 'توضیح تکمیلی برای درج در ابتدای PDF/Word/Excel'
                            : 'Optional executive note included in exports'
                        }
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs text-[#1F1F1F] dark:text-white"
                      />
                    </div>
                  </div>
                </div>

                {/* Live Branded Report Preview Panel */}
                <div
                  data-testid="report-live-preview"
                  className="rounded-3xl border border-[#CBD5E1] dark:border-gray-700 overflow-hidden bg-white dark:bg-gray-950"
                >
                  {/* Branded Letterhead */}
                  <div className="bg-gradient-to-r from-[#0F172A] via-[#1E293B] to-[#1A73E8] text-white p-5 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center font-display font-black text-lg text-white shrink-0">
                        P
                      </div>
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold tracking-wider uppercase text-[#93C5FD]">
                          {liveReportDataset.brandTitle} · {liveReportDataset.teamSubtitle}
                        </div>
                        <h3 className="text-sm sm:text-base font-bold text-white truncate">
                          {liveReportDataset.reportTitle}
                        </h3>
                        <div className="text-[11px] text-slate-300 mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                          <span>{liveReportDataset.dateRangeSummary}</span>
                          <span>·</span>
                          <span>{liveReportDataset.activeFiltersSummary}</span>
                        </div>
                      </div>
                    </div>
                    <div className="text-end text-[11px] text-slate-200 space-y-0.5 shrink-0">
                      <div className="font-mono">{liveReportDataset.generatedAtDisplay}</div>
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-white font-bold">
                        <BarChart3 className="w-3 h-3" />
                        <span>
                          {formatNum(liveReportDataset.totalMatchedRecords)}{' '}
                          {isFa ? 'رکورد منطبق' : 'Matched Records'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="p-5 space-y-5">
                    {/* Executive Narrative */}
                    <div className="p-3.5 rounded-2xl bg-[#F8FAFD] dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-800 text-xs text-[#334155] dark:text-gray-300 leading-relaxed">
                      {liveReportDataset.executiveSummaryText}
                    </div>

                    {/* KPI Summary Cards */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                      {liveReportDataset.kpis.map((kpi) => {
                        const toneClasses: Record<typeof kpi.tone, string> = {
                          blue: 'border-[#BFDBFE] dark:border-blue-900/60 bg-[#EFF6FF]/60 dark:bg-blue-950/30 text-[#1D4ED8] dark:text-blue-300',
                          emerald:
                            'border-[#A7F3D0] dark:border-emerald-900/60 bg-[#ECFDF5]/60 dark:bg-emerald-950/30 text-[#047857] dark:text-emerald-300',
                          amber:
                            'border-[#FDE68A] dark:border-amber-900/60 bg-[#FFFBEB]/60 dark:bg-amber-950/30 text-[#B45309] dark:text-amber-300',
                          rose: 'border-[#FECDD3] dark:border-rose-900/60 bg-[#FFF1F2]/60 dark:bg-rose-950/30 text-[#BE123C] dark:text-rose-300',
                          slate:
                            'border-[#E2E8F0] dark:border-gray-700 bg-[#F8FAFD] dark:bg-gray-900 text-[#0F172A] dark:text-white',
                        };
                        return (
                          <div
                            key={kpi.id}
                            className={`p-3.5 rounded-2xl border ${toneClasses[kpi.tone]}`}
                          >
                            <div className="text-[11px] font-bold opacity-80">
                              {kpi.label}
                            </div>
                            <div className="text-base sm:text-lg font-extrabold mt-1 tabular-nums">
                              {kpi.value}
                            </div>
                            {kpi.subtext && (
                              <div className="text-[10px] opacity-75 mt-0.5 truncate">
                                {kpi.subtext}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Dynamic Preview Tables for All Sections in Current Domain */}
                    <div className="space-y-4">
                      {liveReportDataset.sections.map((section) => {
                        const previewRows = section.rows.slice(0, 25);
                        return (
                          <div
                            key={section.id}
                            className="rounded-2xl border border-[#E2E8F0] dark:border-gray-800 overflow-hidden"
                          >
                            <div className="px-4 py-2.5 bg-[#F8FAFD] dark:bg-gray-900 border-b border-[#E2E8F0] dark:border-gray-800 flex items-center justify-between gap-2">
                              <h4 className="text-xs font-bold text-[#0F172A] dark:text-white">
                                {section.title}
                              </h4>
                              <span className="text-[11px] font-bold text-[#5F6368] dark:text-gray-400">
                                {formatNum(section.rows.length)}{' '}
                                {isFa ? 'ردیف' : 'rows'}
                              </span>
                            </div>

                            <div className="w-full overflow-x-auto max-h-[300px]">
                              <table className="w-full min-w-[640px] text-start border-collapse text-xs">
                                <thead className="sticky top-0 bg-white dark:bg-gray-950 border-b border-[#E2E8F0] dark:border-gray-800 text-[11px] font-bold text-[#5F6368] dark:text-gray-300">
                                  <tr>
                                    {section.columns.map((col) => (
                                      <th
                                        key={col.key}
                                        className="py-2.5 px-3.5 text-start whitespace-nowrap"
                                      >
                                        {col.header}
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-[#F1F3F4] dark:divide-gray-800 bg-white dark:bg-gray-950">
                                  {previewRows.length === 0 ? (
                                    <tr>
                                      <td
                                        colSpan={section.columns.length}
                                        className="py-6 px-4 text-center text-[#5F6368] dark:text-gray-400 italic"
                                      >
                                        {isFa
                                          ? 'هیچ رکوردی با فیلترهای انتخاب‌شده یافت نشد.'
                                          : 'No records matched the selected filters.'}
                                      </td>
                                    </tr>
                                  ) : (
                                    previewRows.map((row, idx) => (
                                      <tr
                                        key={idx}
                                        className="hover:bg-[#F8FAFD] dark:hover:bg-gray-900/60"
                                      >
                                        {section.columns.map((col) => {
                                          const rawVal = row[col.key];
                                          const displayVal =
                                            col.numeric &&
                                            typeof rawVal === 'number'
                                              ? formatNum(rawVal)
                                              : String(rawVal ?? '—');
                                          return (
                                            <td
                                              key={col.key}
                                              className={`py-2.5 px-3.5 text-[#1F1F1F] dark:text-gray-200 ${
                                                col.numeric
                                                  ? 'font-mono font-bold tabular-nums'
                                                  : ''
                                              }`}
                                            >
                                              {displayVal}
                                            </td>
                                          );
                                        })}
                                      </tr>
                                    ))
                                  )}
                                </tbody>
                              </table>
                            </div>

                            {section.rows.length > 25 && (
                              <div className="px-4 py-2 bg-[#F8FAFD] dark:bg-gray-900 border-t border-[#E2E8F0] dark:border-gray-800 text-[11px] font-semibold text-[#5F6368] dark:text-gray-400">
                                {isFa
                                  ? `نمایش ۲۵ ردیف اول — تمامی ${formatNum(section.rows.length)} ردیف در فایل‌های خروجی Excel / PDF / Word قرار می‌گیرند.`
                                  : `Showing first 25 rows — all ${formatNum(section.rows.length)} rows are included in Excel / PDF / Word exports.`}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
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
                  className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-3 sm:p-4 overflow-y-auto"
                  role="dialog"
                  aria-modal="true"
                >
                  <div className="bg-white dark:bg-gray-900 rounded-3xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 border border-[#FCE8E6] dark:border-red-900 m3-card-shadow space-y-4 my-auto">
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
              {/* AI Engine & GapGPT Models (Server-Side Persisted & Masked Key) */}
              <div
                data-testid="admin-ai-engine-section"
                className="bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-6 space-y-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-5 h-5 text-[#1A73E8] dark:text-blue-400" />
                      <h3 className="text-base font-bold text-[#1F1F1F] dark:text-white">
                        {isFa ? 'موتور AI و GapGPT' : 'AI Engine & GapGPT'}
                      </h3>
                    </div>
                    <p className="text-xs text-[#5F6368] dark:text-gray-300 mt-1">
                      {isFa
                        ? 'کلید API فقط در سرور ذخیره می‌شود. مدل هر سطح را انتخاب کنید.'
                        : 'API keys stay server-side only. Select active models per tier.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      data-testid="admin-ai-key-status-badge"
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap ${
                        aiHasApiKey
                          ? 'bg-[#E6F4EA] dark:bg-emerald-950/60 text-[#137333] dark:text-emerald-300'
                          : 'bg-[#FEF7E0] dark:bg-amber-950/60 text-[#B06000] dark:text-amber-300'
                      }`}
                    >
                      {aiHasApiKey
                        ? isFa
                          ? `کلید متصل (${aiApiKeyMasked || '••••'})`
                          : `Connected (${aiApiKeyMasked || '••••'})`
                        : isFa
                        ? 'بدون کلید API'
                        : 'No API Key'}
                    </span>
                    {aiConfigLoading && (
                      <RefreshCw className="w-3.5 h-3.5 text-[#1A73E8] animate-spin" />
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                      {isFa ? 'آدرس پایه (Base URL)' : 'Base URL'}
                    </label>
                    <input
                      data-testid="admin-ai-base-url-input"
                      type="url"
                      dir="ltr"
                      value={aiBaseUrl}
                      onChange={(e) => setAiBaseUrl(e.target.value)}
                      placeholder={DEFAULT_GAPGPT_BASE_URL}
                      className="w-full min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs font-mono text-left text-[#1F1F1F] dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                      {isFa
                        ? 'کلید API (خالی = بدون تغییر)'
                        : 'API Key (blank = keep current)'}
                    </label>
                    <input
                      data-testid="admin-ai-api-key-input"
                      type="password"
                      dir="ltr"
                      autoComplete="new-password"
                      value={aiApiKeyInput}
                      onChange={(e) => setAiApiKeyInput(e.target.value)}
                      placeholder={
                        aiHasApiKey
                          ? aiApiKeyMasked || 'sk-••••'
                          : 'sk-...'
                      }
                      className="w-full min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs font-mono text-left text-[#1F1F1F] dark:text-white"
                    />
                  </div>
                </div>

                {/* 3-Tier Dynamic Model Controls with Per-Tier Connection Test & Inline Status */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  {(
                    [
                      {
                        tier: 1 as const,
                        labelFa: 'سطح ۱ · سریع (۱ توکن)',
                        labelEn: 'Tier 1 · Fast (1)',
                        value: aiTier1Model,
                        setter: setAiTier1Model,
                        testId: 'admin-ai-tier1-input',
                      },
                      {
                        tier: 2 as const,
                        labelFa: 'سطح ۲ · تعاملی (۳ توکن)',
                        labelEn: 'Tier 2 · Interactive (3)',
                        value: aiTier2Model,
                        setter: setAiTier2Model,
                        testId: 'admin-ai-tier2-input',
                      },
                      {
                        tier: 3 as const,
                        labelFa: 'سطح ۳ · ایجنت (۸ توکن)',
                        labelEn: 'Tier 3 · Agentic (8)',
                        value: aiTier3Model,
                        setter: setAiTier3Model,
                        testId: 'admin-ai-tier3-input',
                      },
                    ] as const
                  ).map((item) => {
                    const isTierTesting = aiTierTesting[item.tier];
                    const tierResult = aiTierResults[item.tier];
                    return (
                      <div
                        key={item.tier}
                        data-testid={`admin-ai-tier${item.tier}-card`}
                        className="p-4 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800/80 border border-[#E2E8F0] dark:border-gray-700 space-y-2.5 flex flex-col justify-between"
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <label className="block text-xs font-bold text-[#1F1F1F] dark:text-white whitespace-nowrap">
                              {isFa ? item.labelFa : item.labelEn}
                            </label>
                            <button
                              type="button"
                              data-testid={`test-tier-${item.tier}-btn`}
                              onClick={() => handleTestSingleTierModel(item.tier)}
                              disabled={isTierTesting || aiConfigTestingAll}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#E8F0FE] dark:bg-blue-950/70 hover:bg-[#D2E3FC] text-[#1A73E8] dark:text-blue-300 text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-60"
                            >
                              {isTierTesting ? (
                                <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                              ) : (
                                <Activity className="w-3 h-3 shrink-0" />
                              )}
                              <span>
                                {isTierTesting
                                  ? isFa
                                    ? 'تست...'
                                    : 'Testing...'
                                  : isFa
                                  ? 'تست مدل'
                                  : 'Test Model'}
                              </span>
                            </button>
                          </div>

                          <input
                            data-testid={item.testId}
                            type="text"
                            dir="ltr"
                            value={item.value}
                            onChange={(e) => item.setter(e.target.value)}
                            className="w-full min-h-[40px] sm:min-h-0 px-3 py-1.5 rounded-xl bg-white dark:bg-gray-900 border border-[#CBD5E1] dark:border-gray-700 text-xs font-mono text-left text-[#1F1F1F] dark:text-white"
                          />

                          <div className="flex flex-wrap gap-1.5">
                            {ADMIN_MODEL_QUICK_SELECTS[item.tier].map((preset) => {
                              const isSelected = item.value.trim() === preset;
                              return (
                                <button
                                  key={preset}
                                  type="button"
                                  onClick={() => item.setter(preset)}
                                  className={`px-2 py-1 rounded-lg text-[11px] font-mono transition-colors cursor-pointer ${
                                    isSelected
                                      ? 'bg-[#1A73E8] text-white font-bold'
                                      : 'bg-white dark:bg-gray-900 text-[#5F6368] dark:text-gray-300 border border-[#E2E8F0] dark:border-gray-700 hover:border-[#1A73E8]'
                                  }`}
                                >
                                  {preset}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Inline Per-Tier Status Badge */}
                        <div
                          data-testid={`tier-${item.tier}-test-status`}
                          className={`mt-1 px-2.5 py-1.5 rounded-xl text-[11px] font-medium flex items-center gap-1.5 break-words ${
                            !tierResult
                              ? 'bg-white/70 dark:bg-gray-900/60 border border-[#E2E8F0] dark:border-gray-700/80 text-[#5F6368] dark:text-gray-400'
                              : tierResult.ok
                              ? 'bg-[#E6F4EA] dark:bg-emerald-950/60 border border-[#CEEAD6] dark:border-emerald-800/80 text-[#137333] dark:text-emerald-300 font-bold'
                              : 'bg-[#FCE8E6] dark:bg-red-950/60 border border-[#F5B7B1] dark:border-red-800/80 text-[#C5221F] dark:text-red-300 font-bold'
                          }`}
                        >
                          {!tierResult ? (
                            <>
                              <span className="w-1.5 h-1.5 rounded-full bg-gray-400 shrink-0" />
                              <span>{isFa ? 'آماده تست' : 'Not tested'}</span>
                            </>
                          ) : tierResult.ok ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              <span dir="ltr" className="font-mono">
                                HTTP {tierResult.status} • {tierResult.model} • {tierResult.latencyMs}ms
                              </span>
                            </>
                          ) : (
                            <>
                              <XCircle className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                <span dir="ltr" className="font-mono">
                                  HTTP {tierResult.status || 'ERR'} • {tierResult.model}
                                </span>
                                {' • '}
                                {isFa
                                  ? tierResult.errorFa || 'خطای اتصال'
                                  : tierResult.errorEn || tierResult.error || 'Connection error'}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {aiConfigSaveStatus && (
                  <div
                    data-testid="admin-ai-save-status"
                    className={`p-3 rounded-2xl text-xs font-bold flex items-center gap-2 ${
                      aiConfigSaveStatus.ok
                        ? 'bg-[#E6F4EA] dark:bg-emerald-950/50 text-[#137333] dark:text-emerald-300'
                        : 'bg-[#FCE8E6] dark:bg-red-950/50 text-[#C5221F] dark:text-red-300'
                    }`}
                  >
                    {aiConfigSaveStatus.ok ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{aiConfigSaveStatus.message}</span>
                  </div>
                )}

                {aiConfigTestResult && (
                  <div
                    data-testid="admin-ai-test-result"
                    className={`p-3.5 rounded-2xl border text-xs space-y-1 ${
                      aiConfigTestResult.ok
                        ? 'bg-[#E6F4EA]/90 dark:bg-emerald-950/45 border-[#CEEAD6] dark:border-emerald-800 text-[#137333] dark:text-emerald-200'
                        : aiConfigTestResult.partialSuccess
                        ? 'bg-[#FEF7E0]/90 dark:bg-amber-950/45 border-[#FDE293] dark:border-amber-800 text-[#B06000] dark:text-amber-200'
                        : 'bg-[#FCE8E6]/90 dark:bg-red-950/45 border-[#F5B7B1] dark:border-red-800 text-[#A50E0E] dark:text-red-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                      <span>
                        {isFa
                          ? aiConfigTestResult.messageFa
                          : aiConfigTestResult.messageEn}
                      </span>
                      <span dir="ltr" className="font-mono text-[11px]">
                        {aiConfigTestResult.baseUrl} •{' '}
                        {new Date(aiConfigTestResult.testedAt).toLocaleTimeString(
                          isFa ? 'fa-IR' : 'en-US',
                          { hour: '2-digit', minute: '2-digit', second: '2-digit' }
                        )}
                      </span>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    data-testid="test-all-models-btn"
                    onClick={handleTestAllGapGptModels}
                    disabled={aiConfigTestingAll}
                    className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#E8F0FE] dark:bg-blue-950/70 hover:bg-[#D2E3FC] text-[#1A73E8] dark:text-blue-300 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {aiConfigTestingAll ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    ) : (
                      <Activity className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>
                      {aiConfigTestingAll
                        ? isFa
                          ? 'در حال تست ۳ مدل...'
                          : 'Testing 3 Models...'
                        : isFa
                        ? 'تست هر ۳ مدل'
                        : 'Test All 3 Models'}
                    </span>
                  </button>
                  <button
                    type="button"
                    data-testid="admin-ai-save-btn"
                    onClick={handleSaveAiConfig}
                    disabled={aiConfigSaving}
                    className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs font-bold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
                  >
                    <Check className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {aiConfigSaving
                        ? isFa
                          ? 'در حال ذخیره...'
                          : 'Saving...'
                        : isFa
                        ? 'ذخیره تنظیمات AI'
                        : 'Save AI Config'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Admin Account & Email Notification Settings */}
                <div className="bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-6 space-y-4">
                  <h3 className="text-base font-bold text-[#1F1F1F] dark:text-white">
                    {isFa ? 'حساب ادمین و ایمیل' : 'Admin & Email'}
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
                    {isFa ? 'کارت بانکی مقصد' : 'Destination Bank Card'}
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
                  {isFa ? 'تعرفه بسته‌ها و توکن‌ها' : 'Packages & Pricing'}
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
                        {isFa ? 'لاگ سیستم و خطاها' : 'System Logs'}
                      </h2>
                    </div>
                    <p className="text-xs text-[#5F6368] dark:text-gray-300 mt-1">
                      {isFa
                        ? 'کدهای خطا، آدرس Endpoint و راهنمای رفع خطای سرور.'
                        : 'HTTP errors, endpoints, and troubleshooting steps.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      data-testid="admin-one-token-health-btn"
                      onClick={handleRunOneTokenHealthCheck}
                      disabled={healthCheckRunning}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#E8F0FE] dark:bg-blue-950/80 hover:bg-[#D2E3FC] text-[#1A73E8] dark:text-blue-300 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
                    >
                      <Activity className="w-3.5 h-3.5" />
                      <span>
                        {healthCheckRunning
                          ? isFa
                            ? 'در حال تست...'
                            : 'Testing...'
                          : isFa
                          ? 'تست سلامت API'
                          : 'API Health Check'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={fetchSystemLogs}
                      disabled={logsLoading}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#F8FAFD] dark:bg-gray-800 hover:bg-[#F1F3F4] border border-[#E2E8F0] dark:border-gray-700 text-xs font-bold text-[#1F1F1F] dark:text-gray-200 whitespace-nowrap cursor-pointer"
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
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#FCE8E6] dark:bg-red-950/60 hover:bg-[#FAD2CF] text-[#D93025] dark:text-red-300 text-xs font-bold whitespace-nowrap cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{isFa ? 'پاکسازی' : 'Clear Logs'}</span>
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
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-3 sm:p-4 overflow-y-auto"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="bg-white dark:bg-gray-900 rounded-3xl max-w-lg w-full max-h-[90dvh] overflow-y-auto p-5 relative my-auto border border-[#E2E8F0] dark:border-gray-700"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-sm font-bold text-[#1F1F1F] dark:text-white">
                {isFa
                  ? 'مشاهده تصویر فیش / پیوست تیکت'
                  : 'Receipt / Attachment Image'}
              </span>
              <div className="flex items-center gap-1.5">
                <a
                  href={lightboxImage}
                  download="promptron-receipt.png"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#E8F0FE] dark:bg-blue-950/60 text-[#1A73E8] dark:text-blue-300 text-xs font-bold hover:bg-[#D2E3FC]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{isFa ? 'دانلود تصویر' : 'Download'}</span>
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxImage(null)}
                  aria-label={isFa ? 'بستن' : 'Close'}
                  className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-2 rounded-full hover:bg-[#F1F3F4] dark:hover:bg-gray-800 inline-flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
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

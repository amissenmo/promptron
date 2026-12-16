import React, { useState } from 'react';
import {
  LayoutDashboard,
  BookOpen,
  CreditCard,
  MessageSquare,
  UserCheck,
  Coins,
  CalendarClock,
  Sparkles,
  FileImage,
  Copy,
  Check,
  ArrowUpRight,
  Trash2,
  Plus,
  Send,
  Upload,
  X,
  Lock,
  CheckCircle2,
  AlertCircle,
  GitBranch,
  Layers,
} from 'lucide-react';
import {
  SaasUser,
  PaymentOrder,
  SupportTicket,
  TicketDepartment,
  TicketPriority,
} from '../utils/saasStore';
import {
  GeneratedPromptItem,
  CategoryId,
  PromptModeId,
  getPromptTextDirection,
} from '../utils/promptEngine';
import { CATEGORIES, PROMPT_MODES } from '../data/translations';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  getSupportTicketSchema,
  SupportTicketFormValues,
} from '../utils/validationSchemas';
import { FreeTokenRefillCountdown } from './FreeTokenRefillCountdown';

export type DashboardSubTab =
  | 'overview'
  | 'prompts'
  | 'orders'
  | 'tickets'
  | 'profile';

interface UserDashboardViewProps {
  uiLang: 'fa' | 'en';
  user: SaasUser | null;
  isFreeRefillEligible?: boolean;
  onFreeRefillDue?: () => void;
  initialSubTab?: DashboardSubTab;
  prompts: GeneratedPromptItem[];
  orders: PaymentOrder[];
  tickets: SupportTicket[];
  onRequireLogin: () => void;
  onGoToPricing: () => void;
  onGoToStudioWithPrompt: (item: GeneratedPromptItem) => void;
  onContinuePromptInThread?: (item: GeneratedPromptItem) => void;
  onDeletePrompt: (id: string) => void;
  onCreateTicket: (params: {
    title: string;
    department: TicketDepartment;
    priority: TicketPriority;
    mobile: string;
    nationalId: string;
    email: string;
    messageText: string;
    attachmentDataUrl?: string;
  }) => void;
  onReplyTicket: (params: {
    ticketId: string;
    messageText: string;
    attachmentDataUrl?: string;
  }) => void;
  onUpdateProfile: (params: {
    fullName: string;
    username: string;
    email: string;
    mobile: string;
    bio: string;
  }) => { success: boolean; message: string };
  onChangePassword: (params: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }) => { success: boolean; message: string };
}

export const UserDashboardView: React.FC<UserDashboardViewProps> = ({
  uiLang,
  user,
  isFreeRefillEligible = false,
  onFreeRefillDue,
  initialSubTab = 'overview',
  prompts,
  orders,
  tickets,
  onRequireLogin,
  onGoToPricing,
  onGoToStudioWithPrompt,
  onContinuePromptInThread,
  onDeletePrompt,
  onCreateTicket,
  onReplyTicket,
  onUpdateProfile,
  onChangePassword,
}) => {
  const isFa = uiLang === 'fa';
  const [subTab, setSubTab] = useState<DashboardSubTab>(initialSubTab);

  React.useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  // Prompts Filter State ('threads' | 'all' | 'saved')
  const [promptSavedFilter, setPromptSavedFilter] = useState<
    'threads' | 'all' | 'saved'
  >('threads');
  const [promptCatFilter, setPromptCatFilter] = useState<'all' | CategoryId>(
    'all'
  );
  const [promptModeFilter, setPromptModeFilter] = useState<
    'all' | PromptModeId
  >('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Orders Receipt Lightbox State
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

  // Tickets State
  const [newTicketOpen, setNewTicketOpen] = useState(false);
  const [activeTicketId, setActiveTicketId] = useState<string | null>(
    tickets[0]?.id || null
  );
  const [ticketAttachment, setTicketAttachment] = useState('');
  const [ticketAttachmentName, setTicketAttachmentName] = useState('');

  const localizedTicketSchema = React.useMemo(
    () => getSupportTicketSchema(uiLang),
    [uiLang]
  );

  const [avatarLoadError, setAvatarLoadError] = useState(false);

  React.useEffect(() => {
    setAvatarLoadError(false);
  }, [user?.photoUrl]);

  const {
    register: registerTicket,
    handleSubmit: handleTicketFormSubmit,
    reset: resetTicketForm,
    clearErrors: clearTicketErrors,
    formState: { errors: ticketErrors },
  } = useForm<SupportTicketFormValues>({
    resolver: zodResolver(localizedTicketSchema),
    mode: 'onTouched',
    defaultValues: {
      title: '',
      department: 'billing',
      priority: 'normal',
      mobile: user?.mobile || '',
      nationalId: user?.nationalId || '',
      email: user?.email || '',
      messageText: '',
    },
  });

  React.useEffect(() => {
    clearTicketErrors();
  }, [uiLang, clearTicketErrors]);

  // Reply Ticket State
  const [replyText, setReplyText] = useState('');
  const [replyAttachment, setReplyAttachment] = useState('');
  const [replyAttachmentName, setReplyAttachmentName] = useState('');

  // Profile Edit State
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [username, setUsername] = useState(user?.username || '');
  const [email, setEmail] = useState(user?.email || '');
  const [mobile, setMobile] = useState(user?.mobile || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [profileFeedback, setProfileFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  // Password Edit State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordFeedback, setPasswordFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const formatNum = (n: number) =>
    isFa ? n.toLocaleString('fa-IR') : n.toLocaleString('en-US');

  if (!user) {
    return (
      <div className="max-w-[680px] mx-auto px-4 pt-14 pb-20 text-center">
        <div className="bg-white rounded-3xl border border-[#E2E8F0] m3-card-shadow p-8 sm:p-10">
          <div className="w-14 h-14 rounded-2xl bg-[#E8F0FE] text-[#1A73E8] flex items-center justify-center mx-auto mb-4">
            <UserCheck className="w-7 h-7" />
          </div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#1F1F1F]">
            {isFa ? 'ورود به حساب کاربری' : 'Sign In to Your Dashboard'}
          </h2>
          <p className="text-xs sm:text-sm text-[#5F6368] mt-1.5 max-w-sm mx-auto leading-relaxed">
            {isFa
              ? 'مدیریت توکن‌ها، آرشیو پرامپت‌ها، فیش‌های واریزی و تیکت‌های پشتیبانی.'
              : 'Manage your tokens, saved prompts, receipts, and support tickets.'}
          </p>
          <button
            type="button"
            onClick={onRequireLogin}
            className="mt-5 px-6 py-2.5 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
          >
            {isFa ? 'ورود / ثبت‌نام (+۱۰ توکن)' : 'Sign In / Sign Up (+10 Tokens)'}
          </button>
        </div>
      </div>
    );
  }

  const subTabs: {
    id: DashboardSubTab;
    labelFa: string;
    labelEn: string;
    icon: React.ReactNode;
    badge?: number;
  }[] = [
    {
      id: 'overview',
      labelFa: 'خلاصه حساب',
      labelEn: 'Overview',
      icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'prompts',
      labelFa: 'پرامپت‌های من',
      labelEn: 'My Prompts',
      icon: <BookOpen className="w-4 h-4 shrink-0" />,
      badge: prompts.length,
    },
    {
      id: 'orders',
      labelFa: 'تراکنش‌ها',
      labelEn: 'Billing',
      icon: <CreditCard className="w-4 h-4 shrink-0" />,
      badge: orders.length,
    },
    {
      id: 'tickets',
      labelFa: 'پشتیبانی',
      labelEn: 'Support',
      icon: <MessageSquare className="w-4 h-4 shrink-0" />,
      badge: tickets.length,
    },
    {
      id: 'profile',
      labelFa: 'پروفایل',
      labelEn: 'Profile',
      icon: <UserCheck className="w-4 h-4 shrink-0" />,
    },
  ];

  const handleImageFileSelect = (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'new' | 'reply'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        if (target === 'new') {
          setTicketAttachment(reader.result);
          setTicketAttachmentName(file.name);
        } else {
          setReplyAttachment(reader.result);
          setReplyAttachmentName(file.name);
        }
      }
    };
    reader.readAsDataURL(file);
  };

  const onValidCreateTicketSubmit = (values: SupportTicketFormValues) => {
    onCreateTicket({
      title: values.title.trim(),
      department: values.department,
      priority: values.priority,
      mobile: values.mobile.trim(),
      nationalId: values.nationalId.trim(),
      email: values.email.trim(),
      messageText: values.messageText.trim(),
      attachmentDataUrl: ticketAttachment || undefined,
    });
    resetTicketForm({
      title: '',
      department: 'billing',
      priority: 'normal',
      mobile: user?.mobile || '',
      nationalId: user?.nationalId || '',
      email: user?.email || '',
      messageText: '',
    });
    setTicketAttachment('');
    setTicketAttachmentName('');
    setNewTicketOpen(false);
  };

  const handleReplyTicketSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicketId || !replyText.trim()) return;
    onReplyTicket({
      ticketId: activeTicketId,
      messageText: replyText.trim(),
      attachmentDataUrl: replyAttachment || undefined,
    });
    setReplyText('');
    setReplyAttachment('');
    setReplyAttachmentName('');
  };

  const filteredPrompts = prompts.filter((p) => {
    if (promptSavedFilter === 'saved' && !p.saved) return false;
    if (promptCatFilter !== 'all' && p.category !== promptCatFilter)
      return false;
    if (promptModeFilter !== 'all' && p.mode !== promptModeFilter) return false;
    return true;
  });

  const activeTicket =
    tickets.find((t) => t.id === activeTicketId) || tickets[0] || null;

  const deptLabel = (d: TicketDepartment) => {
    const mapFa: Record<TicketDepartment, string> = {
      billing: 'مالی و پیگیری واریز',
      technical: 'پشتیبانی فنی',
      prompt_consulting: 'مشاوره مهندسی پرامپت',
      management: 'مدیریت و پیشنهادات',
    };
    const mapEn: Record<TicketDepartment, string> = {
      billing: 'Billing & Receipts',
      technical: 'Technical Support',
      prompt_consulting: 'Prompt Consulting',
      management: 'Management & Feedback',
    };
    return isFa ? mapFa[d] : mapEn[d];
  };

  const validityPct = Math.min(
    100,
    Math.max(
      8,
      Math.round(
        (user.remainingDays / Math.max(1, user.totalValidityDays || 30)) * 100
      )
    )
  );

  return (
    <div className="max-w-[1280px] mx-auto px-3 sm:px-6 pt-6 sm:pt-8 pb-20">
      <div className="flex flex-col lg:flex-row gap-5 sm:gap-6 items-start">
        {/* Clean Right-Side Sidebar Navigation (RTL) */}
        <aside
          aria-label={isFa ? 'منوی پنل کاربری' : 'User Dashboard Navigation'}
          className="w-full lg:w-72 shrink-0 bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-4 sm:p-5 lg:sticky lg:top-24"
        >
          {/* User Identity Header inside Sidebar */}
          <div className="flex items-center gap-3 pb-4 mb-4 border-b border-[#F1F3F4] dark:border-gray-800">
            <div className="w-11 h-11 rounded-2xl bg-[#1A73E8] text-white flex items-center justify-center font-display text-base font-bold uppercase shrink-0 overflow-hidden">
              {user.photoUrl && !avatarLoadError ? (
                <img
                  src={user.photoUrl}
                  alt={user.fullName}
                  data-testid="dashboard-user-avatar"
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarLoadError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                user.fullName.charAt(0)
              )}
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-sm sm:text-base font-bold text-[#1F1F1F] dark:text-white truncate">
                {user.fullName}
              </h1>
              <p className="text-[11px] text-[#5F6368] dark:text-gray-400 truncate font-mono" dir="ltr">
                @{user.username}
              </p>
            </div>
          </div>

          {/* Vertical Sidebar Links on Desktop / Clean 2-Col Grid on Mobile (Zero Truncation) */}
          <nav
            data-testid="user-dashboard-tabs"
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-1.5"
          >
            {subTabs.map((tab) => {
              const active = subTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`dashboard-tab-${tab.id}`}
                  onClick={() => setSubTab(tab.id)}
                  className={`w-full min-h-[42px] sm:min-h-0 flex items-center justify-between gap-1.5 px-3 py-2.5 rounded-2xl text-xs sm:text-[13px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#E8F0FE] dark:bg-blue-950/70 text-[#1A73E8] dark:text-blue-300'
                      : 'text-[#5F6368] dark:text-gray-300 hover:text-[#1F1F1F] dark:hover:text-white hover:bg-[#F8FAFD] dark:hover:bg-gray-800'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 whitespace-nowrap">
                    {tab.icon}
                    <span>{isFa ? tab.labelFa : tab.labelEn}</span>
                  </span>
                  {typeof tab.badge === 'number' && (
                    <span
                      className={`text-[11px] font-mono tabular-nums shrink-0 ${
                        active ? 'text-[#1A73E8]' : 'text-[#5F6368]'
                      }`}
                    >
                      {formatNum(tab.badge)}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Upgrade / Buy Tokens Action inside Sidebar */}
          <div className="mt-4 pt-3.5 border-t border-[#F1F3F4]">
            <button
              type="button"
              data-testid="dashboard-topup-btn"
              onClick={onGoToPricing}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs sm:text-sm font-bold whitespace-nowrap transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>{isFa ? 'شارژ توکن' : 'Top Up'}</span>
            </button>
          </div>
        </aside>

        {/* Main Workspace Content Area */}
        <div className="flex-1 w-full min-w-0">
          {/* ================================================================= */}
          {/* TAB 1: OVERVIEW & VALIDITY (Bento-Box Grid Layout)                */}
          {/* ================================================================= */}
          {subTab === 'overview' && (
            <div className="space-y-6">
              {/* Top Bento Row: "Tokens Remaining" & "Days Remaining" Side-by-Side */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Bento Card 1: Tokens Remaining */}
                <div className="bg-white rounded-3xl border border-[#E2E8F0] m3-card-shadow p-6 flex flex-col justify-between">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <span className="text-xs font-bold text-[#5F6368]">
                        {isFa ? 'موجودی توکن' : 'Token Balance'}
                      </span>
                      <div className="font-display text-3xl sm:text-4xl font-bold text-[#1F1F1F] mt-2 tabular-nums">
                        {formatNum(user.tokens)}{' '}
                        <span className="text-sm font-bold text-[#B06000]">
                          {isFa ? 'توکن' : 'Tokens'}
                        </span>
                      </div>
                      <FreeTokenRefillCountdown
                        freeTokenRefillAt={user.freeTokenRefillAt}
                        isEligible={isFreeRefillEligible}
                        tokenBalance={user.tokens}
                        uiLang={uiLang}
                        onRefillDue={onFreeRefillDue}
                        variant="card"
                      />
                    </div>
                    <div className="w-12 h-12 rounded-2xl bg-[#FEF7E0] text-[#F9AB00] flex items-center justify-center shrink-0">
                      <Coins className="w-6 h-6" />
                    </div>
                  </div>
                  <div className="mt-5 pt-4 border-t border-[#F1F3F4] flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#5F6368]">
                      {isFa ? 'سریع، تعاملی و پیشرفته' : 'All prompt modes'}
                    </span>
                    <button
                      type="button"
                      onClick={onGoToPricing}
                      className="font-bold text-[#1A73E8] hover:underline cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      {isFa ? '+ شارژ توکن' : '+ Top Up'}
                    </button>
                  </div>
                </div>

                {/* Bento Card 2: Days Remaining */}
                <div className="bg-white rounded-3xl border border-[#E2E8F0] m3-card-shadow p-6 flex flex-col justify-between">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <span className="text-xs font-bold text-[#5F6368]">
                        {isFa ? 'اعتبار اشتراک' : 'Plan Validity'}
                      </span>
                      <div className="font-display text-3xl sm:text-4xl font-bold text-[#1F1F1F] mt-2 tabular-nums">
                        {formatNum(user.remainingDays)}{' '}
                        <span className="text-sm font-bold text-[#1A73E8]">
                          {isFa ? 'روز' : 'Days'}
                        </span>
                      </div>
                      <p className="text-xs text-[#5F6368] mt-1">
                        {isFa
                          ? user.activePackageTitleFa
                          : user.activePackageTitleEn}
                      </p>
                    </div>
                    <div className="w-12 h-12 rounded-2xl bg-[#E8F0FE] text-[#1A73E8] flex items-center justify-center shrink-0">
                      <CalendarClock className="w-6 h-6" />
                    </div>
                  </div>
                  <div className="mt-4">
                    <div className="w-full h-2.5 rounded-full bg-[#F1F3F4] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#1A73E8]"
                        style={{ width: `${validityPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Second Bento Row: Saved Prompts, Orders/Receipts, and Support Tickets */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <div className="bg-white rounded-3xl border border-[#E2E8F0] m3-card-shadow p-5 flex flex-col justify-between">
                  <div>
                    <div className="w-10 h-10 rounded-2xl bg-[#E6F4EA] text-[#1E8E3E] flex items-center justify-center mb-3">
                      <BookOpen className="w-5 h-5" />
                    </div>
                    <div className="text-xs font-semibold text-[#5F6368]">
                      {isFa ? 'پرامپت‌های من' : 'My Prompts'}
                    </div>
                    <div className="font-display text-2xl font-bold text-[#1F1F1F] mt-1 tabular-nums">
                      {formatNum(prompts.length)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSubTab('prompts')}
                    className="mt-4 text-start text-xs font-bold text-[#1A73E8] hover:underline cursor-pointer"
                  >
                    {isFa ? 'مشاهده ←' : 'Open →'}
                  </button>
                </div>

                <div className="bg-white rounded-3xl border border-[#E2E8F0] m3-card-shadow p-5 flex flex-col justify-between">
                  <div>
                    <div className="w-10 h-10 rounded-2xl bg-[#FEF7E0] text-[#B06000] flex items-center justify-center mb-3">
                      <CreditCard className="w-5 h-5" />
                    </div>
                    <div className="text-xs font-semibold text-[#5F6368]">
                      {isFa ? 'تراکنش‌ها و فیش‌ها' : 'Billing & Receipts'}
                    </div>
                    <div className="font-display text-2xl font-bold text-[#1F1F1F] mt-1 tabular-nums">
                      {formatNum(orders.length)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSubTab('orders')}
                    className="mt-4 text-start text-xs font-bold text-[#1A73E8] hover:underline cursor-pointer"
                  >
                    {isFa ? 'پیگیری ←' : 'Track →'}
                  </button>
                </div>

                <div className="bg-white rounded-3xl border border-[#E2E8F0] m3-card-shadow p-5 flex flex-col justify-between">
                  <div>
                    <div className="w-10 h-10 rounded-2xl bg-[#FCE8E6] text-[#D93025] flex items-center justify-center mb-3">
                      <MessageSquare className="w-5 h-5" />
                    </div>
                    <div className="text-xs font-semibold text-[#5F6368]">
                      {isFa ? 'پشتیبانی' : 'Support'}
                    </div>
                    <div className="font-display text-2xl font-bold text-[#1F1F1F] mt-1 tabular-nums">
                      {formatNum(tickets.length)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSubTab('tickets')}
                    className="mt-4 text-start text-xs font-bold text-[#1A73E8] hover:underline cursor-pointer"
                  >
                    {isFa ? 'تیکت‌ها ←' : 'Tickets →'}
                  </button>
                </div>
              </div>

              {/* Third Bento Row: Recent Receipts & Recent Support Tickets */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="bg-white rounded-3xl border border-[#E2E8F0] m3-card-shadow p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-sm font-bold text-[#1F1F1F]">
                      {isFa ? 'آخرین تراکنش‌ها' : 'Recent Billing'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setSubTab('orders')}
                      className="text-xs font-semibold text-[#1A73E8] hover:underline cursor-pointer whitespace-nowrap"
                    >
                      {isFa ? 'همه' : 'View All'}
                    </button>
                  </div>
                  {orders.length === 0 ? (
                    <p className="text-xs text-[#5F6368]">
                      {isFa
                        ? 'هنوز سفارشی ثبت نشده است.'
                        : 'No orders submitted yet.'}
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {orders.slice(0, 3).map((ord) => (
                        <div
                          key={ord.id}
                          className="p-3.5 rounded-2xl bg-[#F8FAFD] border border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#1F1F1F] break-words">
                              {isFa ? ord.packageTitleFa : ord.packageTitleEn}
                            </div>
                            <div className="text-[11px] text-[#5F6368] mt-0.5 tabular-nums break-words">
                              #{ord.id} · {ord.paymentDateTime}
                            </div>
                          </div>
                          <span
                            className={`text-xs font-bold whitespace-nowrap shrink-0 ${
                              ord.status === 'approved'
                                ? 'text-[#1E8E3E]'
                                : ord.status === 'rejected'
                                ? 'text-[#D93025]'
                                : 'text-[#B06000]'
                            }`}
                          >
                            {ord.status === 'approved'
                              ? isFa
                                ? 'تایید شده'
                                : 'Approved'
                              : ord.status === 'rejected'
                              ? isFa
                                ? 'رد شده'
                                : 'Rejected'
                              : isFa
                              ? 'در انتظار تایید'
                              : 'Pending'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-white rounded-3xl border border-[#E2E8F0] m3-card-shadow p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-sm font-bold text-[#1F1F1F]">
                      {isFa
                        ? 'آخرین تیکت‌های پشتیبانی'
                        : 'Recent Support Tickets'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        setSubTab('tickets');
                        setNewTicketOpen(true);
                      }}
                      className="text-xs font-semibold text-[#1A73E8] hover:underline cursor-pointer"
                    >
                      {isFa ? '+ ثبت تیکت جدید' : '+ New Ticket'}
                    </button>
                  </div>
                  {tickets.length === 0 ? (
                    <p className="text-xs text-[#5F6368]">
                      {isFa
                        ? 'هیچ تیکتی ثبت نشده است.'
                        : 'No support tickets yet.'}
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {tickets.slice(0, 3).map((tck) => (
                        <div
                          key={tck.id}
                          onClick={() => {
                            setActiveTicketId(tck.id);
                            setSubTab('tickets');
                          }}
                          className="p-3.5 rounded-2xl bg-[#F8FAFD] hover:bg-[#E8F0FE]/40 border border-[#E2E8F0] flex items-center justify-between gap-2 cursor-pointer transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#1F1F1F] truncate">
                              {tck.title}
                            </div>
                            <div className="text-[11px] text-[#5F6368] mt-0.5">
                              #{tck.id} · {deptLabel(tck.department)}
                            </div>
                          </div>
                          <span
                            className={`text-xs font-bold shrink-0 ${
                              tck.status === 'admin_replied'
                                ? 'text-[#1E8E3E]'
                                : tck.status === 'closed'
                                ? 'text-[#5F6368]'
                                : 'text-[#1A73E8]'
                            }`}
                          >
                            {tck.status === 'admin_replied'
                              ? isFa
                                ? 'پاسخ داده شده'
                                : 'Replied'
                              : tck.status === 'closed'
                              ? isFa
                                ? 'بسته شده'
                                : 'Closed'
                              : isFa
                              ? 'در حال بررسی'
                              : 'Open'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

      {/* ================================================================= */}
      {/* TAB 2: MY PROMPTS & PROJECT THREADS (پرامپت‌های من و زنجیره‌ها)   */}
      {/* ================================================================= */}
      {subTab === 'prompts' && (
        <div className="bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#F1F3F4] dark:border-gray-800 mb-5">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPromptSavedFilter('threads')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                  promptSavedFilter === 'threads'
                    ? 'bg-[#E8F0FE] dark:bg-blue-950/70 text-[#1A73E8] dark:text-blue-300'
                    : 'bg-[#F8FAFD] dark:bg-gray-800 text-[#5F6368] dark:text-gray-300'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>
                  {isFa
                    ? 'پروژه‌ها و زنجیره‌های پرامپت (Threads)'
                    : 'Project Threads'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setPromptSavedFilter('all')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                  promptSavedFilter === 'all'
                    ? 'bg-[#E8F0FE] dark:bg-blue-950/70 text-[#1A73E8] dark:text-blue-300'
                    : 'bg-[#F8FAFD] dark:bg-gray-800 text-[#5F6368] dark:text-gray-300'
                }`}
              >
                {isFa ? 'همه پرامپت‌های من' : 'All My Prompts'}
              </button>
              <button
                type="button"
                onClick={() => setPromptSavedFilter('saved')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                  promptSavedFilter === 'saved'
                    ? 'bg-[#E8F0FE] dark:bg-blue-950/70 text-[#1A73E8] dark:text-blue-300'
                    : 'bg-[#F8FAFD] dark:bg-gray-800 text-[#5F6368] dark:text-gray-300'
                }`}
              >
                {isFa ? 'ذخیره‌شده‌ها (نشان‌شده)' : 'Saved / Bookmarked'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={promptCatFilter}
                onChange={(e) =>
                  setPromptCatFilter(e.target.value as 'all' | CategoryId)
                }
                aria-label="Filter by category"
                className="px-3 py-1.5 rounded-full bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs font-semibold text-[#1F1F1F] dark:text-white"
              >
                <option value="all">
                  {isFa ? 'همه دسته‌بندی‌ها' : 'All Categories'}
                </option>
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {isFa ? c.labelFa : c.labelEn}
                  </option>
                ))}
              </select>

              <select
                value={promptModeFilter}
                onChange={(e) =>
                  setPromptModeFilter(e.target.value as 'all' | PromptModeId)
                }
                aria-label="Filter by mode"
                className="px-3 py-1.5 rounded-full bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs font-semibold text-[#1F1F1F] dark:text-white"
              >
                <option value="all">
                  {isFa ? 'همه مدل‌ها (سریع/تعاملی/پیشرفته)' : 'All Modes'}
                </option>
                {PROMPT_MODES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {isFa ? m.labelFa : m.labelEn}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredPrompts.length === 0 ? (
            <div className="text-center py-12 text-xs sm:text-sm text-[#5F6368] dark:text-gray-400">
              {isFa
                ? 'پرامپتی با این فیلتر یافت نشد.'
                : 'No prompts match the selected filter.'}
            </div>
          ) : promptSavedFilter === 'threads' ? (
            <div className="space-y-5">
              {(() => {
                const groups: Record<
                  string,
                  { title: string; items: GeneratedPromptItem[] }
                > = {};
                filteredPrompts.forEach((p) => {
                  const key = p.projectId || `single-${p.id}`;
                  const title =
                    p.projectTitle ||
                    p.title ||
                    p.userInput.slice(0, 50);
                  if (!groups[key]) {
                    groups[key] = { title, items: [] };
                  }
                  groups[key].items.push(p);
                });

                return Object.entries(groups).map(([gKey, group]) => {
                  const orderedSteps = [...group.items].sort(
                    (a, b) => (a.stepNumber || 1) - (b.stepNumber || 1)
                  );
                  const latestStep = orderedSteps[orderedSteps.length - 1];

                  return (
                    <div
                      key={gKey}
                      className="rounded-3xl bg-[#F8FAFD] dark:bg-gray-800/80 border border-[#E2E8F0] dark:border-gray-700 p-5 space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0] dark:border-gray-700">
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-9 rounded-2xl bg-[#E8F0FE] dark:bg-blue-950/70 text-[#1A73E8] dark:text-blue-300 flex items-center justify-center shrink-0">
                            <Layers className="w-4 h-4" />
                          </div>
                          <div>
                            <h3 className="text-sm sm:text-base font-bold text-[#1F1F1F] dark:text-white">
                              {group.title}
                            </h3>
                            <p className="text-[11px] text-[#5F6368] dark:text-gray-400">
                              {isFa
                                ? `زنجیره پرامپت شامل ${formatNum(orderedSteps.length)} گام متوالی با حفظ حافظه زمینه`
                                : `Project thread containing ${orderedSteps.length} chained prompt step(s)`}
                            </p>
                          </div>
                        </div>

                        {onContinuePromptInThread && latestStep && (
                          <button
                            type="button"
                            onClick={() => onContinuePromptInThread(latestStep)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs font-bold cursor-pointer"
                          >
                            <GitBranch className="w-3.5 h-3.5" />
                            <span>
                              {isFa
                                ? `+ ساخت پرامپت بعدی در این پروژه (گام ${formatNum(orderedSteps.length + 1)})`
                                : `+ Continue Thread (Step ${orderedSteps.length + 1})`}
                            </span>
                          </button>
                        )}
                      </div>

                      <div className="space-y-3">
                        {orderedSteps.map((step, idx) => {
                          const dir = getPromptTextDirection(
                            step.outputLanguage
                          );
                          return (
                            <div
                              key={step.id}
                              className="p-4 rounded-2xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                                <div className="flex items-center gap-2">
                                  <span className="px-2.5 py-0.5 rounded-full bg-[#E8F0FE] dark:bg-blue-950/70 text-[#1A73E8] dark:text-blue-300 text-[11px] font-bold">
                                    {isFa
                                      ? `گام ${formatNum(step.stepNumber || idx + 1)}`
                                      : `Step ${step.stepNumber || idx + 1}`}
                                  </span>
                                  <span className="text-xs font-bold text-[#1F1F1F] dark:text-white">
                                    {step.title || step.userInput}
                                  </span>
                                </div>
                                <span className="text-[11px] text-[#5F6368] dark:text-gray-400">
                                  {step.outputLanguage} •{' '}
                                  {step.targetAI.toUpperCase()} •{' '}
                                  {step.createdAt}
                                </span>
                              </div>

                              <div
                                dir={dir}
                                className={`p-3 rounded-xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs text-[#1F1F1F] dark:text-gray-100 whitespace-pre-wrap line-clamp-3 leading-relaxed ${
                                  dir === 'ltr'
                                    ? 'text-left font-sans'
                                    : 'text-right'
                                }`}
                              >
                                {step.concisePrompt}
                              </div>

                              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        await navigator.clipboard.writeText(
                                          step.concisePrompt
                                        );
                                      } catch {
                                        // ignore
                                      }
                                      setCopiedId(step.id);
                                      setTimeout(() => setCopiedId(null), 2000);
                                    }}
                                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#1A73E8] text-white text-xs font-bold cursor-pointer"
                                  >
                                    {copiedId === step.id ? (
                                      <Check className="w-3.5 h-3.5" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                    <span>
                                      {copiedId === step.id
                                        ? isFa
                                          ? 'کپی شد'
                                          : 'Copied'
                                        : isFa
                                        ? 'کپی پرامپت'
                                        : 'Copy'}
                                    </span>
                                  </button>

                                  {onContinuePromptInThread && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onContinuePromptInThread(step)
                                      }
                                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#E8F0FE] dark:bg-blue-950/60 text-[#1A73E8] dark:text-blue-300 text-xs font-bold cursor-pointer"
                                    >
                                      <GitBranch className="w-3.5 h-3.5" />
                                      <span>
                                        {isFa
                                          ? 'ادامه از این گام'
                                          : 'Continue from here'}
                                      </span>
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => onGoToStudioWithPrompt(step)}
                                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs font-semibold text-[#1F1F1F] dark:text-gray-200 cursor-pointer"
                                  >
                                    <span>
                                      {isFa
                                        ? 'ویرایش در استودیو'
                                        : 'Open in Studio'}
                                    </span>
                                    <ArrowUpRight className="w-3.5 h-3.5" />
                                  </button>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => onDeletePrompt(step.id)}
                                  aria-label={
                                    isFa ? 'حذف پرامپت' : 'Delete prompt'
                                  }
                                  className="p-1.5 rounded-full text-[#5F6368] hover:text-[#D93025] cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredPrompts.map((item) => {
                const dir = getPromptTextDirection(item.outputLanguage);
                return (
                  <div
                    key={item.id}
                    className="p-5 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#E8F0FE] dark:bg-blue-950/70 text-[#1A73E8] dark:text-blue-300 text-[11px] font-bold">
                          {item.outputLanguage} • {item.targetAI.toUpperCase()}
                        </span>
                        <span className="text-[11px] text-[#5F6368] dark:text-gray-400">
                          {item.createdAt}
                        </span>
                      </div>
                      {item.projectTitle && (
                        <div className="text-[11px] font-bold text-[#1A73E8] dark:text-blue-400 mb-1 flex items-center gap-1">
                          <Layers className="w-3 h-3" />
                          <span>
                            {item.projectTitle} ({isFa ? 'گام' : 'Step'}{' '}
                            {formatNum(item.stepNumber || 1)})
                          </span>
                        </div>
                      )}
                      <h4 className="text-sm font-bold text-[#1F1F1F] dark:text-white mb-1">
                        {item.title || item.userInput}
                      </h4>
                      {item.title && item.title !== item.userInput && (
                        <p className="text-[11px] text-[#5F6368] dark:text-gray-400 mb-2 truncate">
                          {item.userInput}
                        </p>
                      )}
                      <div
                        dir={dir}
                        className={`p-3.5 rounded-xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs text-[#1F1F1F] dark:text-gray-100 whitespace-pre-wrap line-clamp-4 leading-relaxed ${
                          dir === 'ltr' ? 'text-left font-sans' : 'text-right'
                        }`}
                      >
                        {item.concisePrompt}
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-[#E2E8F0] dark:border-gray-700 flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(
                                item.concisePrompt
                              );
                            } catch {
                              // ignore
                            }
                            setCopiedId(item.id);
                            setTimeout(() => setCopiedId(null), 2000);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#1A73E8] text-white text-xs font-bold cursor-pointer"
                        >
                          {copiedId === item.id ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {copiedId === item.id
                              ? isFa
                                ? 'کپی شد'
                                : 'Copied'
                              : isFa
                              ? 'کپی پرامپت'
                              : 'Copy'}
                          </span>
                        </button>

                        {onContinuePromptInThread && (
                          <button
                            type="button"
                            onClick={() => onContinuePromptInThread(item)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#E8F0FE] dark:bg-blue-950/60 text-[#1A73E8] dark:text-blue-300 text-xs font-bold cursor-pointer"
                          >
                            <GitBranch className="w-3.5 h-3.5" />
                            <span>
                              {isFa ? 'ادامه در زنجیره' : 'Continue Thread'}
                            </span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onGoToStudioWithPrompt(item)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs font-semibold text-[#1F1F1F] dark:text-gray-200 hover:bg-[#F1F3F4] cursor-pointer"
                        >
                          <span>
                            {isFa ? 'ویرایش در استودیو' : 'Open in Studio'}
                          </span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => onDeletePrompt(item.id)}
                        aria-label={isFa ? 'حذف پرامپت' : 'Delete prompt'}
                        className="p-1.5 rounded-full text-[#5F6368] hover:text-[#D93025] hover:bg-[#FCE8E6]/50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: ORDERS & RECEIPTS (خریدها و تراکنش‌های مالی)               */}
      {/* ================================================================= */}
      {subTab === 'orders' && (
        <div className="bg-white rounded-3xl border border-[#E2E8F0] m3-card-shadow p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#1F1F1F]">
                {isFa
                  ? 'تراکنش‌ها و فیش‌های پرداختی'
                  : 'Billing & Payment Receipts'}
              </h2>
              <p className="text-xs text-[#5F6368] mt-0.5">
                {isFa
                  ? 'وضعیت تایید فیش‌های بانکی شما'
                  : 'Status of your uploaded bank receipts'}
              </p>
            </div>
            <button
              type="button"
              onClick={onGoToPricing}
              className="px-4 py-2 rounded-full bg-[#1A73E8] text-white text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              {isFa ? '+ شارژ توکن' : '+ Top Up'}
            </button>
          </div>

          {orders.length === 0 ? (
            <div className="text-center py-12 text-xs sm:text-sm text-[#5F6368]">
              {isFa
                ? 'شما هنوز فیش واریزی ثبت نکرده‌اید.'
                : 'You have not submitted any payment receipts yet.'}
            </div>
          ) : (
            <div className="space-y-3">
              {orders.map((ord) => (
                <div
                  key={ord.id}
                  className="p-3.5 sm:p-5 rounded-2xl bg-[#F8FAFD] border border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      <span className="font-mono text-xs font-bold text-[#1A73E8]">
                        #{ord.id}
                      </span>
                      <span className="text-xs sm:text-sm font-bold text-[#1F1F1F]">
                        {isFa ? ord.packageTitleFa : ord.packageTitleEn}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#E8F0FE] text-[#1A73E8] text-[11px] font-bold whitespace-nowrap tabular-nums">
                        +{formatNum(ord.tokens)} {isFa ? 'توکن' : 'Tokens'} /{' '}
                        {formatNum(ord.durationDays)} {isFa ? 'روز' : 'Days'}
                      </span>
                    </div>

                    <div className="text-[11px] sm:text-xs text-[#5F6368] break-words leading-relaxed">
                      {isFa
                        ? `مبلغ: ${formatNum(ord.amountToman)} تومان | کد پیگیری: ${ord.trackingCode} | کارت: ****${ord.cardLast4} | تاریخ: ${ord.paymentDateTime}`
                        : `Amount: ${formatNum(ord.amountToman)} Toman | Ref: ${ord.trackingCode} | Card: ****${ord.cardLast4} | Date: ${ord.paymentDateTime}`}
                    </div>

                    {ord.status === 'rejected' && ord.rejectionReason && (
                      <div className="p-2.5 rounded-xl bg-[#FCE8E6] text-[#D93025] text-xs font-semibold mt-2">
                        {isFa
                          ? `علت رد شدن توسط ادمین: ${ord.rejectionReason}`
                          : `Admin Rejection Reason: ${ord.rejectionReason}`}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setLightboxImage(ord.receiptImageDataUrl)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-full bg-white border border-[#E2E8F0] hover:border-[#1A73E8] text-xs font-semibold text-[#1A73E8] whitespace-nowrap cursor-pointer"
                    >
                      <FileImage className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {isFa ? 'مشاهده فیش' : 'View Receipt'}
                      </span>
                    </button>

                    {ord.status === 'pending' && (
                      <span className="px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-full bg-[#FEF7E0] border border-[#FDE293] text-[#B06000] text-xs font-bold whitespace-nowrap">
                        {isFa
                          ? '🟡 در انتظار بررسی'
                          : '🟡 Pending Approval'}
                      </span>
                    )}
                    {ord.status === 'approved' && (
                      <span className="px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-full bg-[#E6F4EA] border border-[#CEEAD6] text-[#1E8E3E] text-xs font-bold whitespace-nowrap">
                        {isFa
                          ? '🟢 تایید و فعال‌شده'
                          : '🟢 Approved & Active'}
                      </span>
                    )}
                    {ord.status === 'rejected' && (
                      <span className="px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-full bg-[#FCE8E6] border border-[#FAD2CF] text-[#D93025] text-xs font-bold whitespace-nowrap">
                        {isFa ? '🔴 رد شده' : '🔴 Rejected'}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: SUPPORT TICKETS WITH IMAGE UPLOAD (پشتیبانی و تیکت‌ها)     */}
      {/* ================================================================= */}
      {subTab === 'tickets' && (
        <div className="space-y-5">
          {/* Header & + New Ticket Button */}
          <div className="bg-white rounded-3xl border border-[#E2E8F0] m3-card-shadow p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#1F1F1F]">
                {isFa ? 'پشتیبانی و تیکت‌ها' : 'Support Tickets'}
              </h2>
              <p className="text-xs text-[#5F6368] mt-0.5">
                {isFa
                  ? 'ارسال تیکت مستقیم با قابلیت پیوست تصویر'
                  : 'Message our team with optional image attachments'}
              </p>
            </div>
            <button
              type="button"
              data-testid="new-ticket-toggle-button"
              onClick={() => setNewTicketOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#111111] hover:bg-black text-white text-xs sm:text-sm font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isFa ? 'ثبت تیکت جدید' : 'New Support Ticket'}</span>
            </button>
          </div>

          {/* Collapsible New Ticket Form with Strict Zod Validation & Image Upload */}
          {newTicketOpen && (
            <form
              onSubmit={handleTicketFormSubmit(onValidCreateTicketSubmit)}
              data-testid="support-ticket-form"
              noValidate
              className="bg-white dark:bg-gray-900 rounded-3xl border-2 border-[#111111] dark:border-gray-700 m3-composer-shadow p-4 sm:p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm sm:text-base font-bold text-[#1F1F1F] dark:text-white">
                  {isFa ? 'ارسال تیکت پشتیبانی جدید' : 'Submit New Support Ticket'}
                </h3>
                <button
                  type="button"
                  onClick={() => setNewTicketOpen(false)}
                  className="text-xs text-[#5F6368] hover:text-[#1F1F1F] dark:hover:text-white cursor-pointer"
                >
                  {isFa ? 'بستن فرم' : 'Close'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                    {isFa ? 'عنوان / موضوع تیکت *' : 'Ticket Subject *'}
                  </label>
                  <input
                    type="text"
                    data-testid="ticket-title-input"
                    {...registerTicket('title')}
                    placeholder={
                      isFa
                        ? 'مثلاً: پیگیری فعال‌سازی بسته'
                        : 'e.g. Package activation inquiry'
                    }
                    className={`w-full px-3.5 py-2 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border text-xs sm:text-sm text-[#1F1F1F] dark:text-white focus:outline-none ${
                      ticketErrors.title
                        ? 'border-[#D93025]'
                        : 'border-[#E2E8F0] dark:border-gray-700 focus:border-[#111111]'
                    }`}
                  />
                  {ticketErrors.title && (
                    <p
                      data-testid="ticket-error-title"
                      className="mt-1 text-[11px] font-semibold text-[#D93025]"
                    >
                      {ticketErrors.title.message}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                    {isFa ? 'دپارتمان مربوطه' : 'Department'}
                  </label>
                  <select
                    data-testid="ticket-department-select"
                    {...registerTicket('department')}
                    className="w-full px-3.5 py-2 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs sm:text-sm text-[#1F1F1F] dark:text-white"
                  >
                    <option value="billing">
                      {isFa
                        ? 'بخش مالی و پیگیری واریز'
                        : 'Billing & Payment Receipts'}
                    </option>
                    <option value="technical">
                      {isFa ? 'پشتیبانی فنی' : 'Technical Support'}
                    </option>
                    <option value="prompt_consulting">
                      {isFa
                        ? 'مشاوره مهندسی پرامپت'
                        : 'Prompt Engineering Consulting'}
                    </option>
                    <option value="management">
                      {isFa ? 'مدیریت و پیشنهادات' : 'Management & Suggestions'}
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                    {isFa ? 'اولویت تیکت' : 'Priority'}
                  </label>
                  <select
                    data-testid="ticket-priority-select"
                    {...registerTicket('priority')}
                    className="w-full px-3.5 py-2 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs sm:text-sm text-[#1F1F1F] dark:text-white"
                  >
                    <option value="normal">{isFa ? 'عادی' : 'Normal'}</option>
                    <option value="important">
                      {isFa ? 'مهم' : 'Important'}
                    </option>
                    <option value="urgent">{isFa ? 'فوری' : 'Urgent'}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                    {isFa ? 'شماره موبایل (۱۱ رقم) *' : 'Mobile Number (11 digits) *'}
                  </label>
                  <input
                    type="tel"
                    dir="ltr"
                    maxLength={11}
                    inputMode="numeric"
                    data-testid="ticket-mobile-input"
                    {...registerTicket('mobile')}
                    placeholder="09123456789"
                    className={`w-full px-3.5 py-2 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border text-xs sm:text-sm text-[#1F1F1F] dark:text-white focus:outline-none ${
                      ticketErrors.mobile
                        ? 'border-[#D93025]'
                        : 'border-[#E2E8F0] dark:border-gray-700 focus:border-[#111111]'
                    }`}
                  />
                  {ticketErrors.mobile && (
                    <p
                      data-testid="ticket-error-mobile"
                      className="mt-1 text-[11px] font-semibold text-[#D93025]"
                    >
                      {ticketErrors.mobile.message}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                    {isFa ? 'کد ملی (۱۰ رقم) *' : 'National ID (10 digits) *'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    maxLength={10}
                    inputMode="numeric"
                    data-testid="ticket-nationalid-input"
                    {...registerTicket('nationalId')}
                    placeholder="0012345678"
                    className={`w-full px-3.5 py-2 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border text-xs sm:text-sm text-[#1F1F1F] dark:text-white focus:outline-none ${
                      ticketErrors.nationalId
                        ? 'border-[#D93025]'
                        : 'border-[#E2E8F0] dark:border-gray-700 focus:border-[#111111]'
                    }`}
                  />
                  {ticketErrors.nationalId && (
                    <p
                      data-testid="ticket-error-nationalId"
                      className="mt-1 text-[11px] font-semibold text-[#D93025]"
                    >
                      {ticketErrors.nationalId.message}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                    {isFa ? 'ایمیل معتبر *' : 'Valid Email *'}
                  </label>
                  <input
                    type="email"
                    dir="ltr"
                    data-testid="ticket-email-input"
                    {...registerTicket('email')}
                    placeholder="name@gmail.com"
                    className={`w-full px-3.5 py-2 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border text-xs sm:text-sm text-[#1F1F1F] dark:text-white focus:outline-none ${
                      ticketErrors.email
                        ? 'border-[#D93025]'
                        : 'border-[#E2E8F0] dark:border-gray-700 focus:border-[#111111]'
                    }`}
                  />
                  {ticketErrors.email && (
                    <p
                      data-testid="ticket-error-email"
                      className="mt-1 text-[11px] font-semibold text-[#D93025]"
                    >
                      {ticketErrors.email.message}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                  {isFa ? 'متن کامل پیام یا درخواست *' : 'Message Details *'}
                </label>
                <textarea
                  rows={4}
                  data-testid="ticket-message-input"
                  {...registerTicket('messageText')}
                  placeholder={
                    isFa
                      ? 'سوال یا توضیحات خود را بنویسید...'
                      : 'Describe your question or issue...'
                  }
                  className={`w-full p-3.5 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border text-xs sm:text-sm text-[#1F1F1F] dark:text-white focus:outline-none ${
                    ticketErrors.messageText
                      ? 'border-[#D93025]'
                      : 'border-[#E2E8F0] dark:border-gray-700 focus:border-[#111111]'
                  }`}
                />
                {ticketErrors.messageText && (
                  <p
                    data-testid="ticket-error-messageText"
                    className="mt-1 text-[11px] font-semibold text-[#D93025]"
                  >
                    {ticketErrors.messageText.message}
                  </p>
                )}
              </div>

              {/* Ticket Image Upload */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#F8FAFD] dark:bg-gray-800 hover:bg-[#F1F3F4] border border-[#E2E8F0] dark:border-gray-700 text-xs font-bold text-[#111111] dark:text-white cursor-pointer">
                    <Upload className="w-4 h-4" />
                    <span>
                      {ticketAttachmentName
                        ? ticketAttachmentName
                        : isFa
                        ? 'پیوست تصویر / اسکرین‌شات'
                        : 'Attach Image / Screenshot'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleImageFileSelect(e, 'new')}
                      className="hidden"
                    />
                  </label>

                  {ticketAttachment && (
                    <img
                      src={ticketAttachment}
                      alt="Ticket attachment preview"
                      loading="lazy"
                      decoding="async"
                      className="w-12 h-10 object-cover rounded-xl border border-[#E2E8F0]"
                    />
                  )}
                </div>

                <button
                  type="submit"
                  data-testid="ticket-submit-button"
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#111111] hover:bg-black text-white text-xs sm:text-sm font-bold cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>{isFa ? 'ارسال تیکت پشتیبانی' : 'Submit Ticket'}</span>
                </button>
              </div>
            </form>
          )}

          {/* Two-Column Ticket List + Full Conversation Thread */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Left/Start Column: Ticket List */}
            <div className="bg-white rounded-3xl border border-[#E2E8F0] m3-card-shadow p-4 space-y-2.5">
              <div className="text-xs font-bold text-[#5F6368] px-2 pb-1">
                {isFa ? 'لیست تیکت‌های شما' : 'Your Tickets'}
              </div>
              {tickets.length === 0 ? (
                <div className="text-xs text-[#5F6368] p-4 text-center">
                  {isFa ? 'تیکتی وجود ندارد.' : 'No tickets found.'}
                </div>
              ) : (
                tickets.map((tck) => {
                  const isSelected = activeTicket?.id === tck.id;
                  return (
                    <button
                      key={tck.id}
                      type="button"
                      onClick={() => setActiveTicketId(tck.id)}
                      className={`w-full text-start p-3.5 rounded-2xl border transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-[#E8F0FE]/60 border-[#1A73E8]'
                          : 'bg-[#F8FAFD] border-[#E2E8F0] hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-mono text-[11px] font-bold text-[#1A73E8]">
                          #{tck.id}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            tck.status === 'admin_replied'
                              ? 'bg-[#E6F4EA] text-[#1E8E3E]'
                              : tck.status === 'closed'
                              ? 'bg-[#F1F3F4] text-[#5F6368]'
                              : 'bg-[#FEF7E0] text-[#B06000]'
                          }`}
                        >
                          {tck.status === 'admin_replied'
                            ? isFa
                              ? 'پاسخ ادمین'
                              : 'Admin Replied'
                            : tck.status === 'closed'
                            ? isFa
                              ? 'بسته شده'
                              : 'Closed'
                            : isFa
                            ? 'باز / در انتظار'
                            : 'Open'}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-[#1F1F1F] line-clamp-1">
                        {tck.title}
                      </div>
                      <div className="text-[11px] text-[#5F6368] mt-1">
                        {deptLabel(tck.department)} • {tck.updatedAt}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Right/End Column: Active Ticket Conversation Thread */}
            <div className="lg:col-span-2 bg-white rounded-3xl border border-[#E2E8F0] m3-card-shadow p-5 sm:p-6 flex flex-col justify-between">
              {!activeTicket ? (
                <div className="text-center py-14 text-xs text-[#5F6368]">
                  {isFa
                    ? 'یک تیکت را برای مشاهده گفتگو انتخاب کنید.'
                    : 'Select a ticket to view the conversation.'}
                </div>
              ) : (
                <>
                  <div>
                    <div className="pb-4 border-b border-[#F1F3F4] flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm sm:text-base font-bold text-[#1F1F1F]">
                          {activeTicket.title}
                        </h3>
                        <div className="text-xs text-[#5F6368] mt-0.5">
                          #{activeTicket.id} • {deptLabel(activeTicket.department)}
                        </div>
                      </div>
                      <span className="px-3 py-1 rounded-full bg-[#E8F0FE] text-[#1A73E8] text-xs font-bold">
                        {activeTicket.priority === 'urgent'
                          ? isFa
                            ? 'اولویت فوری'
                            : 'Urgent'
                          : activeTicket.priority === 'important'
                          ? isFa
                            ? 'اولویت مهم'
                            : 'Important'
                          : isFa
                          ? 'اولویت عادی'
                          : 'Normal'}
                      </span>
                    </div>

                    {/* Messages Thread */}
                    <div className="py-4 space-y-3.5 max-h-[420px] overflow-y-auto">
                      {activeTicket.messages.map((msg) => {
                        const isAdmin = msg.senderRole === 'admin';
                        return (
                          <div
                            key={msg.id}
                            className={`p-4 rounded-2xl border ${
                              isAdmin
                                ? 'bg-[#E8F0FE]/45 border-[#D2E3FC]'
                                : 'bg-[#F8FAFD] border-[#E2E8F0]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 mb-1.5">
                              <span
                                className={`text-xs font-bold ${
                                  isAdmin ? 'text-[#1A73E8]' : 'text-[#1F1F1F]'
                                }`}
                              >
                                {msg.senderName}
                              </span>
                              <span className="text-[11px] text-[#5F6368]">
                                {msg.createdAt}
                              </span>
                            </div>
                            <p className="text-xs sm:text-sm text-[#1F1F1F] leading-relaxed whitespace-pre-wrap">
                              {msg.text}
                            </p>
                            {msg.attachmentDataUrl && (
                              <div className="mt-3">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLightboxImage(
                                      msg.attachmentDataUrl || null
                                    )
                                  }
                                  className="inline-block group cursor-pointer"
                                >
                                  <img
                                    src={msg.attachmentDataUrl}
                                    alt="Ticket attachment"
                                    className="max-h-40 rounded-xl border border-[#E2E8F0] group-hover:border-[#1A73E8] transition-colors"
                                  />
                                  <span className="block text-[11px] text-[#1A73E8] font-semibold mt-1">
                                    {isFa
                                      ? '🔍 بزرگ‌نمایی تصویر پیوست'
                                      : '🔍 Click to enlarge image'}
                                  </span>
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Reply Box with Image Attachment */}
                  <form
                    onSubmit={handleReplyTicketSubmit}
                    className="pt-4 border-t border-[#F1F3F4] space-y-3"
                  >
                    <textarea
                      rows={2}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder={
                        isFa
                          ? 'پاسخ جدید خود را بنویسید...'
                          : 'Write a reply...'
                      }
                      className="w-full p-3 rounded-2xl bg-[#F8FAFD] border border-[#E2E8F0] text-xs sm:text-sm text-[#1F1F1F] focus:outline-none focus:border-[#1A73E8]"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F8FAFD] hover:bg-[#E8F0FE] border border-[#E2E8F0] text-xs font-semibold text-[#1A73E8] cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                          <span>
                            {replyAttachmentName
                              ? replyAttachmentName
                              : isFa
                              ? 'بارگذاری تصویر در پاسخ'
                              : 'Attach Image'}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => handleImageFileSelect(e, 'reply')}
                            className="hidden"
                          />
                        </label>
                        {replyAttachment && (
                          <img
                            src={replyAttachment}
                            alt="Reply preview"
                            className="w-10 h-8 object-cover rounded-lg border border-[#E2E8F0]"
                          />
                        )}
                      </div>

                      <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs font-bold cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{isFa ? 'ارسال پاسخ' : 'Send Reply'}</span>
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
      {/* TAB 5: PROFILE & CHANGE PASSWORD (ویرایش اطلاعات و تغییر رمز)     */}
      {/* ================================================================= */}
      {subTab === 'profile' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Edit Profile Information */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const res = onUpdateProfile({
                fullName,
                username,
                email,
                mobile,
                bio,
              });
              setProfileFeedback({ ok: res.success, text: res.message });
            }}
            className="bg-white rounded-3xl border border-[#E2E8F0] m3-card-shadow p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-[#1F1F1F]">
              {isFa ? 'اطلاعات پروفایل' : 'Profile Details'}
            </h3>

            <div>
              <label className="block text-xs font-bold text-[#1F1F1F] mb-1">
                {isFa ? 'نام و نام خانوادگی' : 'Full Name'}
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[#F8FAFD] border border-[#E2E8F0] text-xs sm:text-sm text-[#1F1F1F]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#1F1F1F] mb-1">
                  {isFa ? 'نام کاربری' : 'Username'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-[#F8FAFD] border border-[#E2E8F0] text-xs sm:text-sm text-[#1F1F1F] text-left"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#1F1F1F] mb-1">
                  {isFa ? 'شماره موبایل' : 'Mobile'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-[#F8FAFD] border border-[#E2E8F0] text-xs sm:text-sm text-[#1F1F1F] text-left"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1F1F1F] mb-1">
                {isFa ? 'ایمیل' : 'Email'}
              </label>
              <input
                type="email"
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[#F8FAFD] border border-[#E2E8F0] text-xs sm:text-sm text-[#1F1F1F] text-left"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1F1F1F] mb-1">
                {isFa ? 'حوزه تخصصی' : 'Role / Specialty'}
              </label>
              <textarea
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full p-3 rounded-2xl bg-[#F8FAFD] border border-[#E2E8F0] text-xs sm:text-sm text-[#1F1F1F]"
              />
            </div>

            {profileFeedback && (
              <div
                className={`p-3 rounded-2xl text-xs font-semibold flex items-center gap-2 ${
                  profileFeedback.ok
                    ? 'bg-[#E6F4EA] text-[#1E8E3E]'
                    : 'bg-[#FCE8E6] text-[#D93025]'
                }`}
              >
                {profileFeedback.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{profileFeedback.text}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full py-2.5 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs sm:text-sm font-bold cursor-pointer"
            >
              {isFa ? 'ذخیره تغییرات' : 'Save Changes'}
            </button>
          </form>

          {/* Change Password */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const res = onChangePassword({
                currentPassword,
                newPassword,
                confirmPassword,
              });
              setPasswordFeedback({ ok: res.success, text: res.message });
              if (res.success) {
                setCurrentPassword('');
                setNewPassword('');
                setConfirmPassword('');
              }
            }}
            className="bg-white rounded-3xl border border-[#E2E8F0] m3-card-shadow p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#1A73E8]" />
              <h3 className="text-base font-bold text-[#1F1F1F]">
                {isFa ? 'تغییر رمز عبور' : 'Change Password'}
              </h3>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1F1F1F] mb-1">
                {isFa ? 'رمز عبور فعلی' : 'Current Password'}
              </label>
              <input
                type="password"
                dir="ltr"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[#F8FAFD] border border-[#E2E8F0] text-xs sm:text-sm text-[#1F1F1F] text-left"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1F1F1F] mb-1">
                {isFa ? 'رمز عبور جدید' : 'New Password'}
              </label>
              <input
                type="password"
                dir="ltr"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[#F8FAFD] border border-[#E2E8F0] text-xs sm:text-sm text-[#1F1F1F] text-left"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1F1F1F] mb-1">
                {isFa ? 'تکرار رمز عبور جدید' : 'Confirm New Password'}
              </label>
              <input
                type="password"
                dir="ltr"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[#F8FAFD] border border-[#E2E8F0] text-xs sm:text-sm text-[#1F1F1F] text-left"
              />
            </div>

            {passwordFeedback && (
              <div
                className={`p-3 rounded-2xl text-xs font-semibold flex items-center gap-2 ${
                  passwordFeedback.ok
                    ? 'bg-[#E6F4EA] text-[#1E8E3E]'
                    : 'bg-[#FCE8E6] text-[#D93025]'
                }`}
              >
                {passwordFeedback.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{passwordFeedback.text}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full py-2.5 rounded-full bg-[#1E8E3E] hover:bg-[#166C2E] text-white text-xs sm:text-sm font-bold cursor-pointer"
            >
              {isFa ? 'بروزرسانی رمز عبور' : 'Update Password'}
            </button>
          </form>
        </div>
      )}
        </div>
      </div>

      {/* Lightbox for Receipt or Ticket Images */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-3 sm:p-4 overflow-y-auto"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="bg-white dark:bg-gray-900 rounded-3xl max-w-lg w-full max-h-[90dvh] overflow-y-auto p-5 relative my-auto border border-[#E2E8F0] dark:border-gray-700"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-bold text-[#1F1F1F] dark:text-white">
                {isFa ? 'مشاهده تصویر پیوست' : 'Image Preview'}
              </span>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                aria-label={isFa ? 'بستن' : 'Close'}
                className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-2 rounded-full hover:bg-[#F1F3F4] dark:hover:bg-gray-800 text-[#5F6368] dark:text-gray-400 inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={lightboxImage}
              alt="Preview"
              className="w-full rounded-2xl border border-[#E2E8F0] dark:border-gray-700"
            />
          </div>
        </div>
      )}
    </div>
  );
};

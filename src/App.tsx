import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  Code2,
  Palette,
  FileSpreadsheet,
  GraduationCap,
  Brain,
  PenTool,
  Loader2,
  Check,
  AlertCircle,
  CheckCircle2,
  GitBranchPlus,
  Layers,
  X,
  ChevronDown,
  Link2,
  Globe,
} from 'lucide-react';
import {
  CategoryId,
  PromptModeId,
  TargetAIId,
  OutputLanguageId,
  ClarifyingQuestion,
  InteractiveQAPair,
  PromptThreadStep,
  GeneratedPromptItem,
  canAffordMode,
  deductModeTokens,
  buildCleanPromptPair,
  buildInteractiveConcatenatedContext,
  getDefaultClarifyingQuestions,
} from './utils/promptEngine';
import {
  getUserFacingErrorToastMessage,
  sanitizeNoEmojiText,
} from './services/PromptGeneratorService';
import {
  SaasDatabaseState,
  SaasUser,
  PackagePlan,
  TicketPriority,
  TicketStatus,
  PlatformSettings,
  AdminNotificationItem,
  loadSaasDatabase,
  saveSaasDatabase,
  submitReceiptOrder,
  approveOrderByAdmin,
  rejectOrderByAdmin,
  purgeDatabaseRecords,
  setUserBanStatusByAdmin,
  saveOrUpdateBlogArticle,
  deleteBlogArticleByAdmin,
  addBlogComment,
  validateStrictAccountUniqueness,
} from './utils/saasStore';
import {
  CATEGORIES,
  PROMPT_MODES,
  OUTPUT_LANGUAGE_OPTIONS,
  TARGET_AI_OPTIONS,
  COPY,
} from './data/translations';
import { Header, ActiveViewId } from './components/Header';
import { PromptOutputCard } from './components/PromptOutputCard';
import { TripleModelShowcase } from './components/TripleModelShowcase';
import { AuthModal } from './components/AuthModal';
import { ApiSettingsModal } from './components/ApiSettingsModal';
import type { WalletHistoryItem } from './components/TokenWalletModal';
import type { DashboardSubTab } from './components/UserDashboardView';
import type { AdminModuleId } from './components/AdminPanelView';
import { Footer } from './components/Footer';
import type { DedicatedPageId } from './components/DedicatedContentPage';
import { InteractiveHeroBackground } from './components/InteractiveHeroBackground';
import { SeoHead } from './components/SeoHead';
import { consumeGoogleRedirectResult } from './lib/firebase';

// Code-split secondary route views via React.lazy() for faster initial bundle load
const BlogView = React.lazy(() =>
  import('./components/BlogView').then((m) => ({ default: m.BlogView }))
);
const LibraryView = React.lazy(() =>
  import('./components/ConnectedAccountsModal').then((m) => ({
    default: m.LibraryView,
  }))
);
const ConnectedAccountsView = React.lazy(() =>
  import('./components/ConnectedAccountsModal').then((m) => ({
    default: m.ConnectedAccountsView,
  }))
);
const PricingWalletView = React.lazy(() =>
  import('./components/TokenWalletModal').then((m) => ({
    default: m.PricingWalletView,
  }))
);
const UserDashboardView = React.lazy(() =>
  import('./components/UserDashboardView').then((m) => ({
    default: m.UserDashboardView,
  }))
);
const AdminPanelView = React.lazy(() =>
  import('./components/AdminPanelView').then((m) => ({
    default: m.AdminPanelView,
  }))
);
const DedicatedContentPage = React.lazy(() =>
  import('./components/DedicatedContentPage').then((m) => ({
    default: m.DedicatedContentPage,
  }))
);

function RouteLoadingSkeleton() {
  return (
    <div
      data-testid="route-loading-skeleton"
      className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-4 animate-pulse"
    >
      <div className="h-8 w-56 rounded-2xl bg-gray-200 dark:bg-gray-800" />
      <div className="h-4 w-80 max-w-full rounded-xl bg-gray-200/80 dark:bg-gray-800/80" />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4">
        <div className="h-40 rounded-3xl bg-gray-200/70 dark:bg-gray-800/70" />
        <div className="h-40 rounded-3xl bg-gray-200/70 dark:bg-gray-800/70" />
        <div className="h-40 rounded-3xl bg-gray-200/70 dark:bg-gray-800/70" />
      </div>
    </div>
  );
}

const INITIAL_FA_SAMPLE =
  'فرمول اکسل محاسبه سود و زیان ماهانه به همراه نمودار';

function getViewFromPathname(pathname: string): ActiveViewId {
  const clean = pathname.replace(/\/+$/, '').toLowerCase();
  if (clean === '/blog' || clean.startsWith('/blog/')) return 'blog';
  if (clean === '/guide') return 'guide';
  if (clean === '/terms') return 'terms';
  if (clean === '/privacy') return 'privacy';
  if (clean === '/faq') return 'faq';
  if (clean === '/pricing') return 'pricing';
  if (clean === '/dashboard') return 'dashboard';
  if (clean === '/admin') return 'admin';
  return 'studio';
}

function getBlogSlugFromPathname(pathname: string): string | null {
  const clean = pathname.replace(/\/+$/, '');
  if (clean.toLowerCase().startsWith('/blog/')) {
    const slugPart = decodeURIComponent(clean.slice('/blog/'.length)).trim();
    return slugPart || null;
  }
  return null;
}

function getPathFromView(view: ActiveViewId, blogSlug?: string | null): string {
  if (view === 'blog') {
    return blogSlug ? `/blog/${blogSlug}` : '/blog';
  }
  if (
    view === 'guide' ||
    view === 'terms' ||
    view === 'privacy' ||
    view === 'faq' ||
    view === 'pricing' ||
    view === 'dashboard' ||
    view === 'admin'
  ) {
    return `/${view}`;
  }
  return '/';
}

function getOrCreateClientGuestId(): string {
  if (typeof window === 'undefined') return 'ssr-guest';
  try {
    const key = 'promptron_guest_fp_v1';
    const existing = window.localStorage.getItem(key);
    if (existing && existing.trim().length >= 8) {
      return existing.trim();
    }
    const generated = `fp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(key, generated);
    return generated;
  } catch {
    return 'browser-guest-fp';
  }
}

export default function App() {
  // Default to Persian (RTL) as requested, with 1-click switch to English (LTR)
  const [uiLang, setUiLang] = useState<'fa' | 'en'>('fa');
  const [darkMode, setDarkMode] = useState(false);
  const t = COPY[uiLang];
  const isFa = uiLang === 'fa';

  useEffect(() => {
    document.documentElement.dir = uiLang === 'fa' ? 'rtl' : 'ltr';
    document.documentElement.lang = uiLang;
  }, [uiLang]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  // Persistent SaaS Database State synced with Live Backend Database
  const [db, setDb] = useState<SaasDatabaseState>(() => loadSaasDatabase());

  const updateDb = (nextDb: SaasDatabaseState) => {
    setDb(nextDb);
    saveSaasDatabase(nextDb);
  };

  // Current Logged-In User (Customer or Admin)
  const [currentUserId, setCurrentUserId] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem('promptron_active_user_id') || null;
    } catch {
      return null;
    }
  });
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('promptron_admin_session') === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      if (currentUserId) {
        window.localStorage.setItem('promptron_active_user_id', currentUserId);
      } else {
        window.localStorage.removeItem('promptron_active_user_id');
      }
    } catch {
      // ignore storage errors
    }
  }, [currentUserId]);

  useEffect(() => {
    try {
      if (isAdminLoggedIn) {
        window.localStorage.setItem('promptron_admin_session', '1');
      } else {
        window.localStorage.removeItem('promptron_admin_session');
      }
    } catch {
      // ignore storage errors
    }
  }, [isAdminLoggedIn]);

  const matchedCustomer = db.users.find((u) => u.id === currentUserId) || null;

  // Immediate Ban Enforcement: if a logged-in customer is banned, log them out immediately
  useEffect(() => {
    if (matchedCustomer && matchedCustomer.status === 'banned') {
      setCurrentUserId(null);
      setErrorBanner(
        isFa
          ? 'حساب کاربری شما توسط مدیریت مسدود شده است و دسترسی شما قطع گردید.'
          : 'Your account has been suspended by the administrator.'
      );
    }
  }, [matchedCustomer, isFa]);

  const currentUser: SaasUser | null = isAdminLoggedIn
    ? {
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
      }
    : matchedCustomer && matchedCustomer.status === 'active'
    ? matchedCustomer
    : null;

  // Guest Token Balance tracked strictly on Backend (IP + Cookie + Fingerprint)
  const [guestTokens, setGuestTokens] = useState<number>(10);
  const [guestRemainingDays] = useState<number>(7);

  const syncLiveBackendDatabase = async () => {
    try {
      const guestFp = getOrCreateClientGuestId();
      const res = await fetch('/api/db/state', {
        method: 'GET',
        headers: {
          'x-guest-id': guestFp,
        },
        credentials: 'include',
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.state) {
        updateDb(data.state);
      }
      if (data?.guestQuota && typeof data.guestQuota.remainingTokens === 'number') {
        setGuestTokens(data.guestQuota.remainingTokens);
      }
    } catch {
      // fallback to local state if offline
    }
  };

  useEffect(() => {
    syncLiveBackendDatabase();
    consumeGoogleRedirectResult()
      .then(async (googleProfile) => {
        if (!googleProfile?.email) return;
        const res = await fetch('/api/auth/google', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(googleProfile),
        });
        const data = await res.json();
        if (res.ok && data?.success && data?.user) {
          if (data.state) updateDb(data.state);
          if (data.user.role === 'admin') {
            setIsAdminLoggedIn(true);
            setCurrentUserId(null);
            setActiveView('admin');
          } else {
            setIsAdminLoggedIn(false);
            setCurrentUserId(data.user.id);
            setActiveView('dashboard');
          }
        }
      })
      .catch(() => {});
  }, []);

  const activeTokenBalance = currentUser ? currentUser.tokens : guestTokens;
  const activeRemainingDays = currentUser
    ? currentUser.remainingDays
    : guestRemainingDays;

  // Multi-View SPA Navigation State synced with URL Pathname
  const [activeView, setActiveView] = useState<ActiveViewId>(() =>
    getViewFromPathname(window.location.pathname)
  );
  const [activeBlogSlug, setActiveBlogSlug] = useState<string | null>(() =>
    getBlogSlugFromPathname(window.location.pathname)
  );
  const [dashboardSubTab, setDashboardSubTab] =
    useState<DashboardSubTab>('overview');

  // Admin Deep-Linking State (triggered from Notification Bell)
  const [adminDeepLinkModule, setAdminDeepLinkModule] =
    useState<AdminModuleId | null>(null);
  const [adminHighlightedOrderId, setAdminHighlightedOrderId] = useState<
    string | null
  >(null);
  const [adminSelectedTicketId, setAdminSelectedTicketId] = useState<
    string | null
  >(null);
  const [adminInspectingUserId, setAdminInspectingUserId] = useState<
    string | null
  >(null);

  const navigateToView = (
    view: ActiveViewId,
    subTab?: DashboardSubTab,
    blogSlug?: string | null
  ) => {
    setActiveView(view);
    if (view === 'blog') {
      setActiveBlogSlug(blogSlug ?? null);
    } else {
      setActiveBlogSlug(null);
    }
    if (subTab) {
      setDashboardSubTab(subTab);
    } else if (view === 'dashboard') {
      setDashboardSubTab('overview');
    }
    const targetPath = getPathFromView(view, blogSlug);
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    const onPopState = () => {
      setActiveView(getViewFromPathname(window.location.pathname));
      setActiveBlogSlug(getBlogSlugFromPathname(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Studio Composer State
  const [selectedCategory, setSelectedCategory] = useState<CategoryId>('excel');
  const [userInput, setUserInput] = useState<string>(INITIAL_FA_SAMPLE);
  const [selectedMode, setSelectedMode] = useState<PromptModeId>('fast');
  const [outputLanguage, setOutputLanguage] =
    useState<OutputLanguageId>('English');
  const [targetAI, setTargetAI] = useState<TargetAIId>('chatgpt');

  // Contextual Prompt Chaining (Project Thread Session State)
  const [activeThreadSession, setActiveThreadSession] = useState<{
    projectId: string;
    projectTitle: string;
    parentPromptId?: string;
    steps: PromptThreadStep[];
  } | null>(null);

  // Mode 2 Interactive Step State
  const [clarifyingOpen, setClarifyingOpen] = useState(false);
  const [clarifyingLoading, setClarifyingLoading] = useState(false);
  const [clarifyingQuestions, setClarifyingQuestions] = useState<
    ClarifyingQuestion[]
  >([]);
  const [selectedClarifications, setSelectedClarifications] = useState<
    Record<string, string>
  >({});

  // Prompt Generation & Result State
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [userErrorToast, setUserErrorToast] = useState<string | null>(null);
  const [destinationDropdownOpen, setDestinationDropdownOpen] = useState(false);
  const destinationDropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        destinationDropdownRef.current &&
        !destinationDropdownRef.current.contains(e.target as Node)
      ) {
        setDestinationDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const showUserErrorToast = (msg?: string) => {
    const cleanMsg = sanitizeNoEmojiText(
      msg || getUserFacingErrorToastMessage(uiLang)
    );
    setUserErrorToast(cleanMsg);
    setTimeout(() => setUserErrorToast(null), 5500);
  };

  const [currentResult, setCurrentResult] = useState<GeneratedPromptItem>(
    () => {
      const initial = buildCleanPromptPair({
        category: 'excel',
        mode: 'fast',
        targetAI: 'chatgpt',
        outputLanguage: 'English',
        userInput: INITIAL_FA_SAMPLE,
      });
      return {
        ...initial,
        id: 'prompt-initial',
        title: 'فرمول سود و زیان ماهانه اکسل',
        projectId: 'proj-excel-demo',
        projectTitle: 'سیستم حسابداری و مالی اکسل',
        stepNumber: 1,
        createdAt: '۱۴۰۵/۰۷/۲۸',
        saved: false,
      };
    }
  );

  // Guest / Active Library Items
  const [guestLibraryItems, setGuestLibraryItems] = useState<
    GeneratedPromptItem[]
  >(() => {
    const secondSample = buildCleanPromptPair({
      category: 'general',
      mode: 'fast',
      targetAI: 'gemini',
      outputLanguage: 'Persian',
      userInput: 'برنامه غذایی و ورزشی هفتگی برای تناسب اندام در خانه',
    });
    return [
      { ...currentResult, saved: true },
      {
        ...secondSample,
        id: 'prompt-sample-2',
        title: 'برنامه غذایی و ورزشی هفتگی در خانه',
        createdAt: '۱۴۰۵/۰۷/۲۸',
        saved: true,
      },
    ];
  });

  const activeUserPrompts: GeneratedPromptItem[] = currentUser
    ? db.promptsByUser[currentUser.id] || guestLibraryItems
    : guestLibraryItems;

  const [walletHistory, setWalletHistory] = useState<WalletHistoryItem[]>([
    {
      id: 'wh-init',
      titleFa: 'هدیه خوش‌آمدگویی (۱۰ توکن رایگان + ۷ روز اعتبار)',
      titleEn: 'Welcome Gift (10 Free Tokens + 7 Days Trial)',
      delta: 10,
      balanceAfter: 10,
    },
  ]);

  // Auth Modal State
  const [authModalOpen, setAuthModalOpen] = useState(false);

  // Connected AI Accounts
  const [connectedPlatforms, setConnectedPlatforms] = useState<string[]>([
    'chatgpt',
    'gemini',
    'claude',
    'deepseek',
    'perplexity',
  ]);
  const [customWebhooks, setCustomWebhooks] = useState<Record<string, string>>(
    {}
  );

  // API Settings Modal State
  const [apiModalOpen, setApiModalOpen] = useState(false);
  const [customApiKey, setCustomApiKey] = useState('');
  const [customBackendUrl, setCustomBackendUrl] = useState('');
  const [apiConnected, setApiConnected] = useState(true);

  const activeCategoryMeta =
    CATEGORIES.find((c) => c.id === selectedCategory) || CATEGORIES[0];

  const categoryIcons: Record<CategoryId, React.ReactNode> = {
    general: <Sparkles className="w-3.5 h-3.5" />,
    coding: <Code2 className="w-3.5 h-3.5" />,
    image: <Palette className="w-3.5 h-3.5" />,
    excel: <FileSpreadsheet className="w-3.5 h-3.5" />,
    academic: <GraduationCap className="w-3.5 h-3.5" />,
    psychology: <Brain className="w-3.5 h-3.5" />,
    content: <PenTool className="w-3.5 h-3.5" />,
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 5000);
  };

  // Start or continue a Project Thread from any existing prompt
  const handleContinuePromptInThread = (baseItem: GeneratedPromptItem) => {
    const projId = baseItem.projectId || `proj-${baseItem.id}`;
    const projTitle =
      baseItem.projectTitle ||
      baseItem.title ||
      baseItem.userInput.slice(0, 40);

    // Find all existing steps belonging to this project in activeUserPrompts
    const matchingPrompts = activeUserPrompts
      .filter((p) => (p.projectId || `proj-${p.id}`) === projId)
      .sort((a, b) => (a.stepNumber || 1) - (b.stepNumber || 1));

    const stepsList: PromptThreadStep[] =
      matchingPrompts.length > 0
        ? matchingPrompts.map((p, idx) => ({
            id: p.id,
            stepNumber: p.stepNumber || idx + 1,
            title: p.title || p.userInput.slice(0, 40),
            userInput: p.userInput,
            concisePrompt: p.concisePrompt,
          }))
        : [
            {
              id: baseItem.id,
              stepNumber: baseItem.stepNumber || 1,
              title: baseItem.title || baseItem.userInput.slice(0, 40),
              userInput: baseItem.userInput,
              concisePrompt: baseItem.concisePrompt,
            },
          ];

    setActiveThreadSession({
      projectId: projId,
      projectTitle: projTitle,
      parentPromptId: baseItem.id,
      steps: stepsList,
    });
    setSelectedCategory(baseItem.category);
    setOutputLanguage(baseItem.outputLanguage);
    setTargetAI(baseItem.targetAI);
    setUserInput(
      isFa
        ? `گام بعدی برای «${projTitle}»: داشبورد تحلیلی و ماکروهای خودکار را به ساختار قبلی اضافه کن`
        : `Next step for "${projTitle}": Add automated macros and executive KPI dashboard to the previous architecture`
    );
    navigateToView('studio');
    showToast(
      isFa
        ? `حالت زنجیره پروژه فعال شد: گام ${stepsList.length + 1} در ادامه «${projTitle}»`
        : `Project Thread active: Step ${stepsList.length + 1} continuing "${projTitle}"`
    );
  };

  const handleToggleLang = () => {
    const nextLang = uiLang === 'fa' ? 'en' : 'fa';
    setUiLang(nextLang);
    const cat =
      CATEGORIES.find((c) => c.id === selectedCategory) || CATEGORIES[0];
    setUserInput(nextLang === 'fa' ? cat.examplesFa[0] : cat.examplesEn[0]);
  };

  const handleSelectCategory = (catId: CategoryId) => {
    setSelectedCategory(catId);
    setClarifyingOpen(false);
    setErrorBanner(null);
    const cat = CATEGORIES.find((c) => c.id === catId);
    if (cat) {
      setUserInput(isFa ? cat.examplesFa[0] : cat.examplesEn[0]);
    }
  };

  // Refresh live database state whenever switching to Admin, Dashboard, Blog, or Pricing views
  useEffect(() => {
    if (
      activeView === 'admin' ||
      activeView === 'dashboard' ||
      activeView === 'blog' ||
      activeView === 'pricing'
    ) {
      syncLiveBackendDatabase();
    }
  }, [activeView]);

  const recordWalletDeductionHistory = (
    mode: PromptModeId,
    cost: number,
    newBalance: number
  ) => {
    const modeMeta =
      PROMPT_MODES.find((m) => m.id === mode) || PROMPT_MODES[0];
    setWalletHistory((prev) => [
      {
        id: `wh-${Date.now()}`,
        titleFa: `ساخت پرامپت (${modeMeta.labelFa})`,
        titleEn: `Generated Prompt (${modeMeta.labelEn})`,
        delta: -cost,
        balanceAfter: newBalance,
      },
      ...prev,
    ]);
  };

  const deductCurrentUserTokens = (mode: PromptModeId) => {
    const deduction = deductModeTokens(activeTokenBalance, mode);
    if (!deduction.success) return deduction;

    if (currentUser && !isAdminLoggedIn) {
      const nextUsers = db.users.map((u) =>
        u.id === currentUser.id ? { ...u, tokens: deduction.newBalance } : u
      );
      updateDb({ ...db, users: nextUsers });
    } else if (!currentUser) {
      setGuestTokens(deduction.newBalance);
    }

    recordWalletDeductionHistory(mode, deduction.cost, deduction.newBalance);
    return deduction;
  };

  const saveGeneratedPromptToStore = (item: GeneratedPromptItem) => {
    setCurrentResult(item);
    if (currentUser && !isAdminLoggedIn) {
      const existing = db.promptsByUser[currentUser.id] || [];
      const filtered = existing.filter((p) => p.id !== item.id);
      updateDb({
        ...db,
        promptsByUser: {
          ...db.promptsByUser,
          [currentUser.id]: [item, ...filtered],
        },
      });
    } else {
      setGuestLibraryItems((prev) => [
        item,
        ...prev.filter((p) => p.id !== item.id),
      ]);
    }
  };

  // Build structured Q&A pairs for Interactive Model 2
  const activeInteractiveQAPairs: InteractiveQAPair[] =
    selectedMode === 'interactive'
      ? clarifyingQuestions
          .map((q) => ({
            question: q.question,
            answer: (selectedClarifications[q.question] || '').trim(),
          }))
          .filter((qa) => qa.answer.length > 0)
      : [];

  const handleBuildClick = async () => {
    setErrorBanner(null);
    if (!userInput.trim()) {
      setErrorBanner(
        isFa
          ? 'لطفاً ابتدا خواسته خود را در کادر بالا بنویسید.'
          : 'Please describe what you would like to create first.'
      );
      return;
    }

    if (!canAffordMode(activeTokenBalance, selectedMode)) {
      if (!currentUser) {
        setErrorBanner(
          isFa
            ? 'سهمیه ۱۰ توکن رایگان مهمان شما به پایان رسیده است. لطفاً برای ادامه، ثبت‌نام کنید یا وارد حساب خود شوید.'
            : 'Your one-time 10 free guest tokens are exhausted. Please sign in or register to continue.'
        );
        setAuthModalOpen(true);
      } else {
        setActiveView('pricing');
      }
      return;
    }

    if (selectedMode === 'interactive' && !clarifyingOpen) {
      setClarifyingLoading(true);
      try {
        const res = await fetch('/api/clarify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            category: selectedCategory,
            userInput,
            uiLang,
            customApiKey,
            customerId: currentUser?.id || 'guest',
          }),
        });
        const data = await res.json();
        const qs: ClarifyingQuestion[] =
          data.questions ||
          getDefaultClarifyingQuestions(selectedCategory, uiLang);
        setClarifyingQuestions(qs);
        const defaults: Record<string, string> = {};
        qs.forEach((q) => {
          if (q.options.length > 0) defaults[q.question] = q.options[0];
        });
        setSelectedClarifications(defaults);
        setClarifyingOpen(true);
      } catch {
        const qs = getDefaultClarifyingQuestions(selectedCategory, uiLang);
        setClarifyingQuestions(qs);
        const defaults: Record<string, string> = {};
        qs.forEach((q) => {
          if (q.options.length > 0) defaults[q.question] = q.options[0];
        });
        setSelectedClarifications(defaults);
        setClarifyingOpen(true);
      } finally {
        setClarifyingLoading(false);
      }
      return;
    }

    await executeGeneratePrompt();
  };

  const executeGeneratePrompt = async () => {
    if (!canAffordMode(activeTokenBalance, selectedMode)) {
      if (!currentUser) {
        setErrorBanner(
          isFa
            ? 'سهمیه ۱۰ توکن رایگان مهمان شما به پایان رسیده است. لطفاً برای ادامه، ثبت‌نام کنید یا وارد حساب خود شوید.'
            : 'Your one-time 10 free guest tokens are exhausted. Please sign in or register to continue.'
        );
        setAuthModalOpen(true);
      } else {
        setActiveView('pricing');
      }
      return;
    }

    setIsGenerating(true);
    setErrorBanner(null);

    const nextStepNum = activeThreadSession
      ? activeThreadSession.steps.length + 1
      : 1;

    const selectedTierNumber: 1 | 2 | 3 =
      selectedMode === 'fast' ? 1 : selectedMode === 'interactive' ? 2 : 3;

    const guestFp = getOrCreateClientGuestId();

    try {
      const requestPayload = {
        category: selectedCategory,
        mode: selectedMode,
        tier: selectedTierNumber,
        targetAI,
        outputLanguage,
        userInput,
        clarifications:
          selectedMode === 'interactive' ? selectedClarifications : {},
        interactiveQA:
          selectedMode === 'interactive' ? activeInteractiveQAPairs : [],
        threadHistory: activeThreadSession ? activeThreadSession.steps : [],
        projectId: activeThreadSession?.projectId,
        projectTitle: activeThreadSession?.projectTitle,
        parentPromptId: activeThreadSession?.parentPromptId,
        stepNumber: activeThreadSession ? nextStepNum : undefined,
        customApiKey,
        userId: currentUser && !isAdminLoggedIn ? currentUser.id : null,
        isAdmin: isAdminLoggedIn,
        customerId: currentUser?.id || guestFp,
      };

      // Primary Path: Real-Time SSE Streaming Endpoint (`/api/generate-stream`) with atomic Backend Token Deduction
      const streamRes = await fetch('/api/generate-stream', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-guest-id': guestFp,
        },
        credentials: 'include',
        body: JSON.stringify(requestPayload),
      });

      if (streamRes.status === 402) {
        const errData = await streamRes.json().catch(() => ({}));
        if (typeof errData.remainingTokens === 'number' && !currentUser) {
          setGuestTokens(errData.remainingTokens);
        }
        if (!currentUser || errData.code === 'GUEST_TOKENS_EXHAUSTED') {
          setErrorBanner(
            sanitizeNoEmojiText(
              isFa
                ? errData.errorFa ||
                    'سهمیه ۱۰ توکن رایگان مهمان شما به پایان رسیده است. لطفاً برای ادامه وارد شوید.'
                : errData.errorEn ||
                    'Your 10 free guest tokens are exhausted. Please sign in to continue.'
            )
          );
          setAuthModalOpen(true);
        } else {
          setActiveView('pricing');
        }
        return;
      }

      let generated: GeneratedPromptItem | null = null;
      let backendDeducted = false;

      if (
        streamRes.ok &&
        streamRes.body &&
        (streamRes.headers.get('content-type') || '').includes('text/event-stream')
      ) {
        const streamingPlaceholderId = `stream-${Date.now()}`;
        const reader = streamRes.body.getReader();
        const decoder = new TextDecoder();
        let sseBuffer = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          sseBuffer += decoder.decode(value, { stream: true });

          const blocks = sseBuffer.split('\n\n');
          sseBuffer = blocks.pop() || '';

          for (const block of blocks) {
            const lines = block.split('\n');
            let eventType = 'message';
            let dataLine = '';
            for (const line of lines) {
              if (line.startsWith('event:')) {
                eventType = line.slice('event:'.length).trim();
              } else if (line.startsWith('data:')) {
                dataLine += line.slice('data:'.length).trim();
              }
            }
            if (!dataLine) continue;

            try {
              const payload = JSON.parse(dataLine);
              if (eventType === 'meta') {
                backendDeducted = true;
                if (typeof payload.newBalance === 'number') {
                  if (!currentUser) {
                    setGuestTokens(payload.newBalance);
                  } else if (!isAdminLoggedIn) {
                    setDb((prevDb) => ({
                      ...prevDb,
                      users: prevDb.users.map((u) =>
                        u.id === currentUser.id
                          ? { ...u, tokens: payload.newBalance }
                          : u
                      ),
                    }));
                  }
                  recordWalletDeductionHistory(
                    selectedMode,
                    payload.cost || 1,
                    payload.newBalance
                  );
                }

                // Initialize progressive streaming card
                setCurrentResult((prev) => ({
                  ...prev,
                  id: streamingPlaceholderId,
                  category: selectedCategory,
                  mode: selectedMode,
                  targetAI,
                  outputLanguage,
                  userInput,
                  title: userInput.slice(0, 45),
                  concisePrompt: '',
                  detailedPrompt: '',
                  createdAt: new Date().toLocaleDateString('fa-IR'),
                  saved: false,
                }));
              } else if (eventType === 'chunk') {
                const liveText = sanitizeNoEmojiText(
                  String(payload.accumulatedConcise || '')
                );
                if (liveText) {
                  setCurrentResult((prev) => ({
                    ...prev,
                    concisePrompt: liveText,
                    detailedPrompt: liveText,
                  }));
                }
              } else if (eventType === 'complete') {
                if (payload.result) {
                  generated = payload.result as GeneratedPromptItem;
                }
                if (payload.state) {
                  updateDb(payload.state);
                }
              }
            } catch {
              // ignore malformed SSE event
            }
          }
        }
      }

      if (!generated) {
        const response = await fetch('/api/generate-prompt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestPayload),
        });
        if (!response.ok) {
          showUserErrorToast(getUserFacingErrorToastMessage(uiLang));
        } else {
          generated = await response.json();
        }
      }

      if (!generated) {
        throw new Error('Generation returned empty payload');
      }

      const enrichedItem: GeneratedPromptItem = {
        ...generated,
        title: generated.title || userInput.slice(0, 45),
        projectId: activeThreadSession?.projectId || generated.projectId,
        projectTitle:
          activeThreadSession?.projectTitle || generated.projectTitle,
        parentPromptId:
          activeThreadSession?.parentPromptId || generated.parentPromptId,
        stepNumber: activeThreadSession ? nextStepNum : generated.stepNumber,
        saved: false,
      };

      if (!backendDeducted) {
        deductCurrentUserTokens(selectedMode);
      }
      saveGeneratedPromptToStore(enrichedItem);

      if (activeThreadSession) {
        setActiveThreadSession({
          ...activeThreadSession,
          parentPromptId: enrichedItem.id,
          steps: [
            ...activeThreadSession.steps,
            {
              id: enrichedItem.id,
              stepNumber: nextStepNum,
              title: enrichedItem.title || enrichedItem.userInput.slice(0, 40),
              userInput: enrichedItem.userInput,
              concisePrompt: enrichedItem.concisePrompt,
            },
          ],
        });
      }
      setClarifyingOpen(false);
    } catch {
      showUserErrorToast(getUserFacingErrorToastMessage(uiLang));
      const fallback = buildCleanPromptPair({
        category: selectedCategory,
        mode: selectedMode,
        targetAI,
        outputLanguage,
        userInput,
        clarifications: selectedClarifications,
        interactiveQA: activeInteractiveQAPairs,
        threadHistory: activeThreadSession ? activeThreadSession.steps : [],
        projectId: activeThreadSession?.projectId,
        projectTitle: activeThreadSession?.projectTitle,
        parentPromptId: activeThreadSession?.parentPromptId,
        stepNumber: activeThreadSession ? nextStepNum : undefined,
      });
      const item: GeneratedPromptItem = {
        ...fallback,
        id: `prompt-${Date.now()}`,
        title: userInput.slice(0, 45),
        createdAt: new Date().toLocaleDateString('fa-IR'),
        saved: false,
      };
      deductCurrentUserTokens(selectedMode);
      saveGeneratedPromptToStore(item);
      if (activeThreadSession) {
        setActiveThreadSession({
          ...activeThreadSession,
          parentPromptId: item.id,
          steps: [
            ...activeThreadSession.steps,
            {
              id: item.id,
              stepNumber: nextStepNum,
              title: item.title || item.userInput.slice(0, 40),
              userInput: item.userInput,
              concisePrompt: item.concisePrompt,
            },
          ],
        });
      }
      setClarifyingOpen(false);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSavePromptWithTitle = (id: string, customTitle: string) => {
    const cleanTitle =
      customTitle.trim() || currentResult.userInput.slice(0, 45);
    const updatedCurrent: GeneratedPromptItem =
      currentResult.id === id
        ? { ...currentResult, title: cleanTitle, saved: true }
        : { ...currentResult, id, title: cleanTitle, saved: true };

    setCurrentResult(updatedCurrent);

    if (currentUser && !isAdminLoggedIn) {
      const existing = db.promptsByUser[currentUser.id] || [];
      const found = existing.some((item) => item.id === id);
      const nextList = found
        ? existing.map((item) =>
            item.id === id
              ? { ...item, title: cleanTitle, saved: true }
              : item
          )
        : [updatedCurrent, ...existing];
      updateDb({
        ...db,
        promptsByUser: {
          ...db.promptsByUser,
          [currentUser.id]: nextList,
        },
      });
      fetch('/api/prompts/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          prompt: updatedCurrent,
        }),
      })
        .then((r) => r.json())
        .then((data) => {
          if (data?.state) updateDb(data.state);
        })
        .catch(() => {});
    } else {
      setGuestLibraryItems((prev) => {
        const found = prev.some((item) => item.id === id);
        return found
          ? prev.map((item) =>
              item.id === id
                ? { ...item, title: cleanTitle, saved: true }
                : item
            )
          : [updatedCurrent, ...prev];
      });
    }

    showToast(
      isFa
        ? `پرامپت با عنوان «${cleanTitle}» در کتابخانه شما ذخیره شد.`
        : `Prompt saved as "${cleanTitle}" in your library.`
    );
  };

  const handleDeletePrompt = (id: string) => {
    if (currentUser && !isAdminLoggedIn) {
      const existing = db.promptsByUser[currentUser.id] || [];
      updateDb({
        ...db,
        promptsByUser: {
          ...db.promptsByUser,
          [currentUser.id]: existing.filter((i) => i.id !== id),
        },
      });
      fetch(`/api/prompts/${encodeURIComponent(id)}?userId=${encodeURIComponent(currentUser.id)}`, {
        method: 'DELETE',
      })
        .then((r) => r.json())
        .then((data) => {
          if (data?.state) updateDb(data.state);
        })
        .catch(() => {});
    } else {
      setGuestLibraryItems((prev) => prev.filter((i) => i.id !== id));
    }
  };

  // All prompts flattened for Admin Monitor
  const allPlatformPrompts: {
    user: SaasUser | null;
    prompt: GeneratedPromptItem;
  }[] = [];
  Object.entries(db.promptsByUser).forEach(([uId, list]) => {
    const u = db.users.find((usr) => usr.id === uId) || null;
    list.forEach((p) => allPlatformPrompts.push({ user: u, prompt: p }));
  });

  const pendingOrdersCount = db.orders.filter(
    (o) => o.status === 'pending'
  ).length;
  const openTicketsCount = db.tickets.filter(
    (t) => t.status === 'open' || t.status === 'in_progress'
  ).length;

  // Handle Admin Notification Click -> Deep Link directly to Admin module & entity
  const handleClickAdminNotification = (notif: AdminNotificationItem) => {
    const nextNotifs = db.notifications.map((n) =>
      n.id === notif.id ? { ...n, read: true } : n
    );
    updateDb({ ...db, notifications: nextNotifs });
    fetch('/api/admin/notifications/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notificationId: notif.id }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data?.state) updateDb(data.state);
      })
      .catch(() => {});

    const targetMod: AdminModuleId =
      notif.targetModule ||
      (notif.type === 'payment_receipt'
        ? 'orders'
        : notif.type === 'support_ticket'
        ? 'tickets'
        : notif.type === 'registration'
        ? 'users'
        : 'overview');

    setAdminDeepLinkModule(targetMod);
    if (targetMod === 'orders') {
      setAdminHighlightedOrderId(notif.targetEntityId || null);
      setAdminSelectedTicketId(null);
      setAdminInspectingUserId(null);
    } else if (targetMod === 'tickets') {
      setAdminSelectedTicketId(notif.targetEntityId || null);
      setAdminHighlightedOrderId(null);
      setAdminInspectingUserId(null);
    } else if (targetMod === 'users') {
      setAdminInspectingUserId(notif.targetEntityId || null);
      setAdminHighlightedOrderId(null);
      setAdminSelectedTicketId(null);
    }
    navigateToView('admin');
  };

  const handleMarkAllNotificationsRead = () => {
    const nextNotifs = db.notifications.map((n) => ({ ...n, read: true }));
    updateDb({ ...db, notifications: nextNotifs });
    fetch('/api/admin/notifications/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data?.state) updateDb(data.state);
      })
      .catch(() => {});
  };

  const activeTargetAIMeta =
    TARGET_AI_OPTIONS.find((opt) => opt.id === targetAI) ||
    TARGET_AI_OPTIONS[0];

  return (
    <div
      className={`min-h-screen flex flex-col transition-colors ${
        darkMode
          ? 'bg-gray-950 text-white'
          : 'bg-[#F8FAFD] text-[#1F1F1F]'
      }`}
    >
      {/* Dynamic Technical SEO Meta Tags, Canonical Links & Structured JSON-LD */}
      <SeoHead
        activeView={activeView}
        uiLang={uiLang}
        activeBlogSlug={activeBlogSlug}
        articles={db.articles}
      />

      {/* Clean Minimalist 3-Zone Top Header */}
      <Header
        uiLang={uiLang}
        onToggleLang={handleToggleLang}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((prev) => !prev)}
        activeView={activeView}
        onSelectView={(view, subTab) => navigateToView(view, subTab)}
        tokenBalance={activeTokenBalance}
        remainingDays={activeRemainingDays}
        apiConnected={apiConnected}
        user={currentUser}
        pendingOrdersCount={pendingOrdersCount}
        openTicketsCount={openTicketsCount}
        notifications={db.notifications}
        onClickAdminNotification={handleClickAdminNotification}
        onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
        onOpenApiSettings={() => {
          if (!currentUser) {
            setAuthModalOpen(true);
            return;
          }
          setApiModalOpen(true);
        }}
        onOpenAuthModal={() => setAuthModalOpen(true)}
        onLogout={() => {
          setCurrentUserId(null);
          setIsAdminLoggedIn(false);
          setApiModalOpen(false);
          navigateToView('studio');
        }}
      />

      {/* Welcome / Action Toast */}
      {toastMessage && (
        <div className="fixed bottom-5 end-5 z-50 flex items-center gap-2 px-4 py-3 rounded-2xl bg-[#1E8E3E] text-white text-xs sm:text-sm font-bold m3-card-shadow max-w-md">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{sanitizeNoEmojiText(toastMessage)}</span>
        </div>
      )}

      {/* User-Facing Non-Technical Error Toast (Strictly Emoji-Free) */}
      {userErrorToast && (
        <div
          data-testid="user-error-toast"
          role="alert"
          className="fixed bottom-5 start-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-[#1F1F1F] dark:bg-gray-900 text-white border border-[#D93025]/50 text-xs sm:text-sm font-semibold m3-card-shadow max-w-md"
        >
          <AlertCircle className="w-4 h-4 text-[#F28B82] shrink-0" />
          <span>{sanitizeNoEmojiText(userErrorToast)}</span>
          <button
            type="button"
            onClick={() => setUserErrorToast(null)}
            aria-label={isFa ? 'بستن اعلان خطا' : 'Dismiss error notification'}
            className="ms-1 p-1 rounded-full hover:bg-white/10 text-gray-300 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Content Area: Multi-View SPA Routing */}
      <main className="flex-1 w-full relative isolate">
        {/* Interactive Hover Grid & Floating AI Logos — Strictly on Public Pages ONLY, Disabled on Admin & User Dashboards */}
        {activeView !== 'admin' && activeView !== 'dashboard' && (
          <InteractiveHeroBackground />
        )}

        {activeView === 'studio' && (
          <div className="w-full max-w-[860px] mx-auto px-3 sm:px-6 pt-6 sm:pt-8 pb-20 relative z-10">
            {/* 1. Minimal Hero Greeting */}
            <div className="text-center mb-6">
              <h1
                className="font-display text-2xl sm:text-3xl font-bold text-[#1F1F1F] dark:text-white tracking-tight"
                style={{ textWrap: 'balance' }}
              >
                {t.heroTitle}
              </h1>
              <p className="mt-2 text-sm sm:text-base text-[#5F6368] dark:text-gray-300">
                {t.heroSubtitle}
              </p>
            </div>

            {/* 2. Unified Google-Gemini-Style Composer Card (100% width on mobile) */}
            <section
              aria-label="Prompt Composer"
              data-testid="prompt-studio-composer-card"
              className="w-full bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-composer-shadow p-3.5 sm:p-6 transition-all"
            >
              {/* Top Row Inside Card — Compact Category Chips + Sleek Project Thread Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-[#F1F3F4] dark:border-gray-800">
                <div
                  role="tablist"
                  aria-label="Prompt Categories"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  {CATEGORIES.map((cat) => {
                    const isSelected = selectedCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        onClick={() => handleSelectCategory(cat.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                          isSelected
                            ? 'bg-[#E8F0FE] dark:bg-blue-950/80 text-[#1A73E8] dark:text-blue-300'
                            : 'bg-[#F8FAFD] dark:bg-gray-800 text-[#5F6368] dark:text-gray-300 hover:bg-[#F1F3F4] dark:hover:bg-gray-700 hover:text-[#1F1F1F] dark:hover:text-white'
                        }`}
                      >
                        <span>{categoryIcons[cat.id]}</span>
                        <span>{isFa ? cat.labelFa : cat.labelEn}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Condensed Project Thread Linked-Icon Toggle near Input Box */}
                {activeThreadSession ? (
                  <div
                    data-testid="project-thread-toggle"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E6F4EA] dark:bg-emerald-950/70 border border-[#CEEAD6] dark:border-emerald-800 text-[11px] font-bold text-[#1E8E3E] dark:text-emerald-300"
                    title={
                      isFa
                        ? `زنجیره پروژه فعال: ${activeThreadSession.projectTitle} (${activeThreadSession.steps.length} گام قبلی)`
                        : `Active Project Thread: ${activeThreadSession.projectTitle}`
                    }
                  >
                    <Link2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate max-w-[160px]">
                      {isFa
                        ? `گام ${activeThreadSession.steps.length + 1}: ${activeThreadSession.projectTitle}`
                        : `Step ${activeThreadSession.steps.length + 1}: ${activeThreadSession.projectTitle}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveThreadSession(null)}
                      aria-label={
                        isFa ? 'خروج از زنجیره پروژه' : 'Exit Project Thread'
                      }
                      className="p-0.5 rounded-full hover:bg-emerald-200/60 dark:hover:bg-emerald-900 text-[#1E8E3E] dark:text-emerald-300 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    data-testid="project-thread-toggle"
                    onClick={() => handleContinuePromptInThread(currentResult)}
                    title={
                      isFa
                        ? 'ادامه پرامپت قبلی در قالب زنجیره پروژه (Project Thread)'
                        : 'Continue previous prompt in Project Thread'
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F8FAFD] dark:bg-gray-800 hover:bg-[#E6F4EA] dark:hover:bg-emerald-950/60 border border-[#E2E8F0] dark:border-gray-700 hover:border-[#CEEAD6] text-[11px] font-bold text-[#5F6368] dark:text-gray-300 hover:text-[#1E8E3E] dark:hover:text-emerald-300 transition-colors cursor-pointer shrink-0"
                  >
                    <Link2 className="w-3.5 h-3.5 shrink-0 text-[#1E8E3E] dark:text-emerald-400" />
                    <span>
                      {isFa ? 'زنجیره پروژه' : 'Project Thread'}
                    </span>
                  </button>
                )}
              </div>

              {/* Middle Area — Clean Auto-Expanding Textarea */}
              <div className="mt-4">
                <textarea
                  id="studio-prompt-input"
                  rows={3}
                  value={userInput}
                  onChange={(e) => {
                    setUserInput(e.target.value);
                    if (errorBanner) setErrorBanner(null);
                  }}
                  placeholder={
                    isFa
                      ? activeCategoryMeta.placeholderFa
                      : activeCategoryMeta.placeholderEn
                  }
                  aria-label={t.heroTitle}
                  className="w-full resize-none bg-transparent text-[#1F1F1F] dark:text-white placeholder-[#5F6368]/65 dark:placeholder-gray-400 text-base sm:text-lg leading-relaxed focus:outline-none"
                />

                {/* 3 Clickable Quick Examples Chips */}
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-medium text-[#5F6368] dark:text-gray-400 me-1">
                    {t.quickExamplesLabel}
                  </span>
                  {(isFa
                    ? activeCategoryMeta.examplesFa
                    : activeCategoryMeta.examplesEn
                  ).map((example, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setUserInput(example);
                        setErrorBanner(null);
                      }}
                      className="px-3 py-1 rounded-full bg-[#F1F3F4] dark:bg-gray-800 hover:bg-[#E8F0FE] dark:hover:bg-blue-950/70 text-[#5F6368] dark:text-gray-300 hover:text-[#1A73E8] dark:hover:text-blue-300 text-xs transition-colors cursor-pointer truncate max-w-[240px]"
                    >
                      {example}
                    </button>
                  ))}
                </div>
              </div>

              {/* Single Compact Horizontal Control Bar Below Textarea */}
              <div
                data-testid="compact-control-bar"
                className="mt-4 pt-3.5 border-t border-[#F1F3F4] dark:border-gray-800 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 flex-1 min-w-0">
                  {/* Control 1: Compact 3-Tier Segmented Pill (سریع / تعاملی / پیشرفته) */}
                  <div
                    role="radiogroup"
                    aria-label="Prompt Mode"
                    data-testid="prompt-mode-selector"
                    className="inline-flex items-center p-0.5 rounded-full bg-[#F1F3F4] dark:bg-gray-800 border border-[#E2E8F0]/70 dark:border-gray-700 shrink-0"
                  >
                    {PROMPT_MODES.map((modeItem) => {
                      const active = selectedMode === modeItem.id;
                      const shortLabelFa =
                        modeItem.id === 'fast'
                          ? 'سریع (۱)'
                          : modeItem.id === 'interactive'
                          ? 'تعاملی (۳)'
                          : 'پیشرفته (۸)';
                      const shortLabelEn =
                        modeItem.id === 'fast'
                          ? 'Fast (1)'
                          : modeItem.id === 'interactive'
                          ? 'Interactive (3)'
                          : 'Advanced (8)';
                      return (
                        <button
                          key={modeItem.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          title={isFa ? modeItem.tooltipFa : modeItem.tooltipEn}
                          onClick={() => {
                            setSelectedMode(modeItem.id);
                            if (modeItem.id !== 'interactive') {
                              setClarifyingOpen(false);
                            }
                          }}
                          className={`px-2.5 py-1.5 rounded-full text-[11px] sm:text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                            active
                              ? 'bg-white dark:bg-gray-900 text-[#1A73E8] dark:text-blue-400 shadow-2xs'
                              : 'text-[#5F6368] dark:text-gray-300 hover:text-[#1F1F1F] dark:hover:text-white'
                          }`}
                        >
                          {isFa ? shortLabelFa : shortLabelEn}
                        </button>
                      );
                    })}
                  </div>

                  {/* Control 2: Compact Output Language Selector (خروجی) */}
                  <div className="relative inline-flex items-center shrink-0">
                    <Globe className="w-3.5 h-3.5 text-[#5F6368] dark:text-gray-400 absolute start-2.5 pointer-events-none" />
                    <select
                      aria-label="Output Language"
                      data-testid="output-language-select"
                      value={outputLanguage}
                      onChange={(e) =>
                        setOutputLanguage(e.target.value as OutputLanguageId)
                      }
                      className="ps-7 pe-6 py-1.5 rounded-full bg-[#F1F3F4] dark:bg-gray-800 hover:bg-[#E8EAED] dark:hover:bg-gray-700 border border-[#E2E8F0]/70 dark:border-gray-700 text-[11px] sm:text-xs font-semibold text-[#1F1F1F] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1A73E8]/30 cursor-pointer appearance-none"
                    >
                      {OUTPUT_LANGUAGE_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {isFa ? opt.labelFa : opt.labelEn}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3 h-3 text-[#5F6368] dark:text-gray-400 absolute end-2 pointer-events-none" />
                  </div>

                  {/* Control 3: Sleek Minimal Destination Agent Dropdown (ChatGPT, Claude (Claude Code), Gemini, DeepSeek (Codex), Grok (AntiGravity)) */}
                  <div
                    ref={destinationDropdownRef}
                    className="relative inline-block shrink-0"
                  >
                    <button
                      type="button"
                      data-testid="destination-agent-dropdown"
                      aria-haspopup="listbox"
                      aria-expanded={destinationDropdownOpen}
                      onClick={() =>
                        setDestinationDropdownOpen((prev) => !prev)
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F1F3F4] dark:bg-gray-800 hover:bg-[#E8F0FE] dark:hover:bg-gray-700 border border-[#E2E8F0]/70 dark:border-gray-700 text-[11px] sm:text-xs font-bold text-[#1F1F1F] dark:text-white transition-colors cursor-pointer"
                    >
                      <span className="text-[#5F6368] dark:text-gray-400 font-medium">
                        {isFa ? 'مقصد:' : 'Agent:'}
                      </span>
                      <span className="text-[#1A73E8] dark:text-blue-400">
                        {activeTargetAIMeta.shortName}
                      </span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-[#5F6368] dark:text-gray-400 transition-transform ${
                          destinationDropdownOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {destinationDropdownOpen && (
                      <div
                        role="listbox"
                        aria-label="Destination Agent"
                        data-testid="destination-agent-menu"
                        className="absolute bottom-full mb-2 start-0 z-40 w-60 rounded-2xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow py-1.5 overflow-hidden"
                      >
                        <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#5F6368] dark:text-gray-400 border-b border-[#F1F3F4] dark:border-gray-800">
                          {isFa
                            ? 'انتخاب هوش مصنوعی و ایجنت مقصد'
                            : 'Select Destination AI Agent'}
                        </div>
                        {TARGET_AI_OPTIONS.map((opt) => {
                          const isSelected = targetAI === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              data-testid={`destination-option-${opt.id}`}
                              onClick={() => {
                                setTargetAI(opt.id);
                                setCurrentResult((prev) => ({
                                  ...prev,
                                  targetAI: opt.id,
                                }));
                                setDestinationDropdownOpen(false);
                              }}
                              className={`w-full px-3 py-2 text-start flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-[#E8F0FE] dark:bg-blue-950/70 text-[#1A73E8] dark:text-blue-300 font-bold'
                                  : 'text-[#1F1F1F] dark:text-gray-200 hover:bg-[#F8FAFD] dark:hover:bg-gray-800 font-medium'
                              }`}
                            >
                              <div className="flex flex-col">
                                <span dir="ltr" className="text-xs font-bold">
                                  {opt.shortName}
                                </span>
                                {opt.badgeText && (
                                  <span className="text-[10px] text-[#5F6368] dark:text-gray-400">
                                    {opt.badgeText}
                                  </span>
                                )}
                              </div>
                              {isSelected && (
                                <Check className="w-3.5 h-3.5 text-[#1A73E8] dark:text-blue-400 shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Primary Submit Button */}
                <button
                  type="button"
                  onClick={handleBuildClick}
                  disabled={isGenerating || clarifyingLoading}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  {isGenerating || clarifyingLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{t.generatingBtn}</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>{t.generateBtn}</span>
                    </>
                  )}
                </button>
              </div>

              {errorBanner && (
                <div
                  role="alert"
                  className="mt-3 p-3 rounded-2xl bg-[#FCE8E6] dark:bg-red-950/60 text-[#D93025] dark:text-red-300 text-xs font-semibold flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{sanitizeNoEmojiText(errorBanner)}</span>
                </div>
              )}
            </section>

            {/* 3. Interactive Step for Mode 2 (Refined Q&A Data Flow) */}
            {clarifyingOpen && (
              <section
                aria-label={t.clarifyTitle}
                className="mt-5 p-5 sm:p-6 rounded-3xl bg-[#FEF7E0]/90 dark:bg-gray-900 border border-[#F9AB00] dark:border-amber-700 m3-card-shadow transition-all"
              >
                <div className="mb-4">
                  <h2 className="text-sm sm:text-base font-bold text-[#1F1F1F] dark:text-white">
                    {t.clarifyTitle}
                  </h2>
                  <p className="text-xs text-[#5F6368] dark:text-gray-300 mt-0.5">
                    {t.clarifySubtitle}
                  </p>
                </div>

                <div className="space-y-3.5">
                  {clarifyingQuestions.map((q, qIndex) => (
                    <div
                      key={q.id || qIndex}
                      className="p-4 rounded-2xl bg-white dark:bg-gray-800 border border-[#FDE293] dark:border-gray-700 space-y-2.5"
                    >
                      <div className="text-xs sm:text-sm font-bold text-[#1F1F1F] dark:text-white">
                        {q.question}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {q.options.map((opt) => {
                          const isChosen =
                            selectedClarifications[q.question] === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() =>
                                setSelectedClarifications((prev) => ({
                                  ...prev,
                                  [q.question]: opt,
                                }))
                              }
                              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer border ${
                                isChosen
                                  ? 'bg-[#1A73E8] text-white border-[#1A73E8]'
                                  : 'bg-[#F8FAFD] dark:bg-gray-900 text-[#5F6368] dark:text-gray-300 border-[#E2E8F0] dark:border-gray-700 hover:bg-[#F1F3F4] dark:hover:bg-gray-700'
                              }`}
                            >
                              {isChosen && <Check className="w-3.5 h-3.5" />}
                              <span>{opt}</span>
                            </button>
                          );
                        })}
                      </div>
                      <div>
                        <input
                          type="text"
                          value={selectedClarifications[q.question] || ''}
                          onChange={(e) =>
                            setSelectedClarifications((prev) => ({
                              ...prev,
                              [q.question]: e.target.value,
                            }))
                          }
                          placeholder={
                            isFa
                              ? 'یا پاسخ دقیق‌تر خود را اینجا بنویسید...'
                              : 'Or type your custom answer here...'
                          }
                          aria-label={q.question}
                          className="w-full px-3.5 py-1.5 rounded-xl bg-[#F8FAFD] dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs text-[#1F1F1F] dark:text-white focus:outline-none focus:border-[#1A73E8]"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Live Concatenated Payload Preview (Original Request + System Questions + User Answers) */}
                {activeInteractiveQAPairs.length > 0 && (
                  <div className="mt-4 p-3.5 rounded-2xl bg-white/90 dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700">
                    <div className="text-[11px] font-bold text-[#1A73E8] dark:text-blue-400 mb-1">
                      {isFa
                        ? 'پیش‌نمایش داده ترکیبی ارسالی به هسته هوش مصنوعی (خواسته اصلی + سوالات سیستم + پاسخ‌های شما):'
                        : 'Concatenated Payload Preview (Original Request + System Questions + Your Answers):'}
                    </div>
                    <pre
                      dir="ltr"
                      className="text-[11px] font-mono text-[#5F6368] dark:text-gray-300 whitespace-pre-wrap text-left leading-relaxed"
                    >
                      {
                        buildInteractiveConcatenatedContext({
                          userInput,
                          interactiveQA: activeInteractiveQAPairs,
                          threadHistory: activeThreadSession?.steps,
                        }).concatenatedString
                      }
                    </pre>
                  </div>
                )}

                <div className="mt-4 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setClarifyingOpen(false)}
                    className="px-4 py-2 rounded-full bg-white dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs font-semibold text-[#5F6368] dark:text-gray-300 hover:text-[#1F1F1F] dark:hover:text-white cursor-pointer"
                  >
                    {t.backBtn}
                  </button>
                  <button
                    type="button"
                    onClick={executeGeneratePrompt}
                    disabled={isGenerating}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                  >
                    {isGenerating ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                    <span>{t.generateFinalBtn}</span>
                  </button>
                </div>
              </section>
            )}

            {/* 4. The Unified, Clean Prompt Result Card */}
            <PromptOutputCard
              result={currentResult}
              selectedTargetAI={targetAI}
              uiLang={uiLang}
              isGenerating={isGenerating}
              connectedPlatforms={connectedPlatforms}
              customWebhooks={customWebhooks}
              customApiKey={customApiKey}
              onSavePromptWithTitle={handleSavePromptWithTitle}
              onContinueInThread={handleContinuePromptInThread}
            />

            {/* 5. Triple Model Showcase (Fast vs Interactive vs Agentic) */}
            <TripleModelShowcase
              uiLang={uiLang}
              selectedMode={selectedMode}
              onSelectModeAndExample={(mode, sampleText) => {
                setSelectedCategory('excel');
                setSelectedMode(mode);
                setUserInput(sampleText);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          </div>
        )}

        <React.Suspense fallback={<RouteLoadingSkeleton />}>
          {activeView === 'blog' && (
            <BlogView
            uiLang={uiLang}
            articles={db.articles || []}
            activeSlug={activeBlogSlug}
            currentUser={currentUser}
            onSelectArticleSlug={(slug) => navigateToView('blog', undefined, slug)}
            onAddComment={(articleIdOrSlug, content) => {
              const res = addBlogComment(db, {
                articleIdOrSlug,
                user: currentUser,
                content,
              });
              if (res.success && res.updatedDb) {
                updateDb(res.updatedDb);
                if (currentUser) {
                  fetch(`/api/articles/${encodeURIComponent(articleIdOrSlug)}/comments`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ user: currentUser, content }),
                  })
                    .then((r) => r.json())
                    .then((data) => {
                      if (data?.state) updateDb(data.state);
                    })
                    .catch(() => {});
                }
                showToast(
                  isFa
                    ? 'دیدگاه شما با موفقیت در مقاله ثبت شد.'
                    : 'Your comment has been published.'
                );
              }
              return {
                success: res.success,
                errorFa: res.errorFa,
                errorEn: res.errorEn,
              };
            }}
            onRequireLogin={() => setAuthModalOpen(true)}
          />
        )}

        {activeView === 'library' &&
          (currentUser ? (
            <LibraryView
              uiLang={uiLang}
              items={activeUserPrompts}
              onLoadIntoStudio={(item) => {
                setCurrentResult(item);
                setUserInput(item.userInput);
                setSelectedCategory(item.category);
                setOutputLanguage(item.outputLanguage);
                setTargetAI(item.targetAI);
                setActiveThreadSession(null);
                setActiveView('studio');
              }}
              onContinueInThread={handleContinuePromptInThread}
              onDeleteItem={handleDeletePrompt}
            />
          ) : (
            <div className="max-w-[540px] mx-auto px-4 py-16 text-center">
              <div className="bg-white dark:bg-gray-900 rounded-3xl border border-[#E2E8F0] dark:border-gray-700 p-8 m3-card-shadow">
                <h2 className="text-lg font-bold text-[#1F1F1F] dark:text-white mb-2">
                  {isFa
                    ? 'دسترسی به کتابخانه پرامپت‌های من نیازمند ورود است'
                    : 'Sign in required to access My Prompts'}
                </h2>
                <p className="text-xs text-[#5F6368] dark:text-gray-300 mb-5">
                  {isFa
                    ? 'برای مشاهده و مدیریت پرامپت‌های ذخیره‌شده خود، لطفاً وارد حساب کاربری شوید.'
                    : 'Please sign in to your account to view and manage your saved prompts.'}
                </p>
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="px-6 py-2.5 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs font-bold cursor-pointer"
                >
                  {isFa ? 'ورود / ثبت‌نام' : 'Sign in / Register'}
                </button>
              </div>
            </div>
          ))}

        {activeView === 'accounts' && (
          <ConnectedAccountsView
            uiLang={uiLang}
            connectedPlatforms={connectedPlatforms}
            onTogglePlatform={(id) =>
              setConnectedPlatforms((prev) =>
                prev.includes(id)
                  ? prev.filter((item) => item !== id)
                  : [...prev, id]
              )
            }
            customWebhooks={customWebhooks}
            onChangeWebhook={(id, url) =>
              setCustomWebhooks((prev) => ({ ...prev, [id]: url }))
            }
          />
        )}

        {activeView === 'pricing' && (
          <PricingWalletView
            uiLang={uiLang}
            tokenBalance={activeTokenBalance}
            remainingDays={activeRemainingDays}
            packages={db.packages}
            settings={db.settings}
            user={currentUser}
            userOrders={
              currentUser
                ? db.orders.filter((o) => o.userId === currentUser.id)
                : []
            }
            history={walletHistory}
            onRequireLogin={() => setAuthModalOpen(true)}
            onSubmitReceiptOrder={(params) => {
              if (!currentUser) {
                setAuthModalOpen(true);
                return { success: false, errorFa: 'ابتدا وارد شوید' };
              }
              const res = submitReceiptOrder(db, {
                user: currentUser,
                ...params,
              });
              if (res.success && res.updatedDb) {
                updateDb(res.updatedDb);
                fetch('/api/orders', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    userId: currentUser.id,
                    ...params,
                  }),
                })
                  .then((r) => r.json())
                  .then((data) => {
                    if (data?.state) updateDb(data.state);
                  })
                  .catch(() => {});
                setDashboardSubTab('orders');
                setActiveView('dashboard');
                showToast(
                  isFa
                    ? `فیش واریزی شما با موفقیت ثبت شد و پس از تایید مدیریت (${db.settings.adminNotificationEmail})، بسته شما فعال خواهد شد.`
                    : `Receipt submitted! Your package will activate once approved by Admin (${db.settings.adminNotificationEmail}).`
                );
              }
              return {
                success: res.success,
                errorFa: res.errorFa,
                errorEn: res.errorEn,
              };
            }}
          />
        )}

        {activeView === 'dashboard' && (
          <UserDashboardView
            uiLang={uiLang}
            user={currentUser}
            initialSubTab={dashboardSubTab}
            prompts={activeUserPrompts}
            orders={
              currentUser
                ? db.orders.filter((o) => o.userId === currentUser.id)
                : []
            }
            tickets={
              currentUser
                ? db.tickets.filter((tck) => tck.userId === currentUser.id)
                : []
            }
            onRequireLogin={() => setAuthModalOpen(true)}
            onGoToPricing={() => setActiveView('pricing')}
            onGoToStudioWithPrompt={(item) => {
              setCurrentResult(item);
              setUserInput(item.userInput);
              setSelectedCategory(item.category);
              setOutputLanguage(item.outputLanguage);
              setTargetAI(item.targetAI);
              setActiveThreadSession(null);
              setActiveView('studio');
            }}
            onContinuePromptInThread={handleContinuePromptInThread}
            onDeletePrompt={handleDeletePrompt}
            onCreateTicket={({
              title,
              department,
              priority,
              mobile,
              nationalId,
              email,
              messageText,
              attachmentDataUrl,
            }) => {
              if (!currentUser) return;
              fetch('/api/tickets', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  userId: currentUser.id,
                  title,
                  department,
                  priority,
                  mobile,
                  nationalId,
                  email,
                  messageText,
                  attachmentDataUrl,
                }),
              })
                .then((r) => r.json())
                .then((data) => {
                  if (data?.state) {
                    updateDb(data.state);
                  }
                })
                .catch(() => {});

              const nowStr = new Date().toLocaleDateString('fa-IR');
              const newTckId = `TCK-${Math.floor(100 + Math.random() * 900)}`;
              const newTicket = {
                id: newTckId,
                userId: currentUser.id,
                userFullName: currentUser.fullName,
                userEmail: email || currentUser.email,
                userMobile: mobile || currentUser.mobile,
                userNationalId: nationalId || currentUser.nationalId,
                title,
                department,
                priority,
                status: 'open' as const,
                createdAt: nowStr,
                updatedAt: nowStr,
                messages: [
                  {
                    id: `msg-${Date.now()}`,
                    senderRole: 'customer' as const,
                    senderName: currentUser.fullName,
                    text: messageText,
                    attachmentDataUrl,
                    createdAt: nowStr,
                  },
                ],
              };
              updateDb({
                ...db,
                tickets: [newTicket, ...db.tickets],
              });
              showToast(
                isFa
                  ? 'تیکت پشتیبانی شما با موفقیت ثبت و برای مدیریت ارسال شد.'
                  : 'Your support ticket has been submitted.'
              );
            }}
            onReplyTicket={({ ticketId, messageText, attachmentDataUrl }) => {
              if (!currentUser) return;
              const nowStr = new Date().toLocaleDateString('fa-IR');
              const updatedTickets = db.tickets.map((tck) =>
                tck.id === ticketId
                  ? {
                      ...tck,
                      status: 'open' as const,
                      updatedAt: nowStr,
                      messages: [
                        ...tck.messages,
                        {
                          id: `msg-${Date.now()}`,
                          senderRole: 'customer' as const,
                          senderName: currentUser.fullName,
                          text: messageText,
                          attachmentDataUrl,
                          createdAt: nowStr,
                        },
                      ],
                    }
                  : tck
              );
              updateDb({ ...db, tickets: updatedTickets });
              fetch(`/api/tickets/${encodeURIComponent(ticketId)}/reply`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  senderRole: 'customer',
                  senderName: currentUser.fullName,
                  messageText,
                  attachmentDataUrl,
                }),
              })
                .then((r) => r.json())
                .then((data) => {
                  if (data?.state) updateDb(data.state);
                })
                .catch(() => {});
            }}
            onUpdateProfile={({ fullName, username, email, mobile, bio }) => {
              if (!currentUser) {
                return { success: false, message: 'Not logged in' };
              }
              const uniqueCheck = validateStrictAccountUniqueness(db, {
                username,
                email,
                mobile,
                excludeUserId: currentUser.id,
              });
              if (!uniqueCheck.isUnique) {
                return {
                  success: false,
                  message: isFa
                    ? uniqueCheck.errorFa || 'نام کاربری یا ایمیل تکراری است.'
                    : uniqueCheck.errorEn || 'Duplicate username or email.',
                };
              }
              const nextUsers = db.users.map((u) =>
                u.id === currentUser.id
                  ? { ...u, fullName, username, email, mobile, bio }
                  : u
              );
              updateDb({ ...db, users: nextUsers });
              fetch(`/api/users/${encodeURIComponent(currentUser.id)}/profile`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ fullName, username, email, mobile, bio }),
              })
                .then((r) => r.json())
                .then((data) => {
                  if (data?.state) updateDb(data.state);
                })
                .catch(() => {});
              return {
                success: true,
                message: isFa
                  ? 'اطلاعات پروفایل شما با موفقیت بروزرسانی شد.'
                  : 'Profile updated successfully.',
              };
            }}
            onChangePassword={({
              currentPassword,
              newPassword,
              confirmPassword,
            }) => {
              if (!currentUser) {
                return { success: false, message: 'Not logged in' };
              }
              if (currentUser.password !== currentPassword) {
                return {
                  success: false,
                  message: isFa
                    ? 'رمز عبور فعلی اشتباه است.'
                    : 'Current password is incorrect.',
                };
              }
              if (newPassword.length < 4 || newPassword !== confirmPassword) {
                return {
                  success: false,
                  message: isFa
                    ? 'رمز عبور جدید و تکرار آن باید حداقل ۴ کاراکتر و یکسان باشند.'
                    : 'New password and confirmation must match (min 4 chars).',
                };
              }
              const nextUsers = db.users.map((u) =>
                u.id === currentUser.id ? { ...u, password: newPassword } : u
              );
              updateDb({ ...db, users: nextUsers });
              fetch(`/api/users/${encodeURIComponent(currentUser.id)}/password`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  currentPassword,
                  newPassword,
                  confirmPassword,
                }),
              })
                .then((r) => r.json())
                .then((data) => {
                  if (data?.state) updateDb(data.state);
                })
                .catch(() => {});
              return {
                success: true,
                message: isFa
                  ? 'رمز عبور شما با موفقیت تغییر یافت.'
                  : 'Password updated successfully.',
              };
            }}
          />
        )}

        {activeView === 'admin' && currentUser?.role === 'admin' && (
          <AdminPanelView
            uiLang={uiLang}
            db={db}
            allPrompts={allPlatformPrompts}
            activeModuleOverride={adminDeepLinkModule}
            highlightedOrderId={adminHighlightedOrderId}
            selectedTicketIdOverride={adminSelectedTicketId}
            inspectingUserIdOverride={adminInspectingUserId}
            onClearDeepLink={() => {
              setAdminDeepLinkModule(null);
              setAdminHighlightedOrderId(null);
              setAdminSelectedTicketId(null);
              setAdminInspectingUserId(null);
            }}
            onApproveOrder={(orderId) => {
              const nextDb = approveOrderByAdmin(db, orderId);
              updateDb(nextDb);
              fetch(`/api/admin/orders/${encodeURIComponent(orderId)}/approve`, {
                method: 'POST',
              })
                .then((r) => r.json())
                .then((data) => {
                  if (data?.state) updateDb(data.state);
                })
                .catch(() => {});
              showToast(
                isFa
                  ? `فیش #${orderId} تایید شد و توکن‌ها + روزهای اعتبار به حساب مشتری اضافه گردید.`
                  : `Order #${orderId} approved and customer account credited!`
              );
            }}
            onRejectOrder={(orderId, reason) => {
              const nextDb = rejectOrderByAdmin(db, orderId, reason);
              updateDb(nextDb);
              fetch(`/api/admin/orders/${encodeURIComponent(orderId)}/reject`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ reason }),
              })
                .then((r) => r.json())
                .then((data) => {
                  if (data?.state) updateDb(data.state);
                })
                .catch(() => {});
              showToast(
                isFa
                  ? `فیش #${orderId} رد شد و علت به مشتری اعلام گردید.`
                  : `Order #${orderId} rejected.`
              );
            }}
            onUpdateUserByAdmin={(updatedUser) => {
              const nextUsers = db.users.map((u) =>
                u.id === updatedUser.id ? updatedUser : u
              );
              updateDb({ ...db, users: nextUsers });
              fetch(`/api/admin/users/${encodeURIComponent(updatedUser.id)}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(updatedUser),
              })
                .then((r) => r.json())
                .then((data) => {
                  if (data?.state) updateDb(data.state);
                })
                .catch(() => {});
              showToast(
                isFa
                  ? `اطلاعات و اعتبار کاربر «${updatedUser.fullName}» بروزرسانی شد.`
                  : `Updated user ${updatedUser.fullName}.`
              );
            }}
            onToggleBanUser={(userId, nextStatus) => {
              const nextDb = setUserBanStatusByAdmin(db, userId, nextStatus);
              updateDb(nextDb);
              fetch(`/api/admin/users/${encodeURIComponent(userId)}/ban`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status: nextStatus }),
              })
                .then((r) => r.json())
                .then((data) => {
                  if (data?.state) updateDb(data.state);
                })
                .catch(() => {});
              const targetUsr = db.users.find((u) => u.id === userId);
              showToast(
                nextStatus === 'banned'
                  ? isFa
                    ? `کاربر «${targetUsr?.fullName || userId}» مسدود شد و دسترسی او به پلتفرم قطع گردید.`
                    : `User "${targetUsr?.fullName || userId}" has been banned.`
                  : isFa
                  ? `حساب کاربر «${targetUsr?.fullName || userId}» مجدداً فعال شد.`
                  : `User "${targetUsr?.fullName || userId}" has been reactivated.`
              );
            }}
            onDeleteUserByAdmin={(userId) => {
              updateDb({
                ...db,
                users: db.users.filter((u) => u.id !== userId),
              });
              fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
                method: 'DELETE',
              })
                .then((r) => r.json())
                .then((data) => {
                  if (data?.state) updateDb(data.state);
                })
                .catch(() => {});
              showToast(
                isFa ? 'حساب کاربری حذف شد.' : 'User account removed.'
              );
            }}
            onAdminReplyTicket={({
              ticketId,
              replyText,
              attachmentDataUrl,
              nextStatus,
            }) => {
              const nowStr = new Date().toLocaleDateString('fa-IR');
              const nextTickets = db.tickets.map((tck) =>
                tck.id === ticketId
                  ? {
                      ...tck,
                      status: nextStatus,
                      updatedAt: nowStr,
                      messages: [
                        ...tck.messages,
                        {
                          id: `msg-${Date.now()}`,
                          senderRole: 'admin' as const,
                          senderName: db.settings.adminDisplayName,
                          text: replyText,
                          attachmentDataUrl,
                          createdAt: nowStr,
                        },
                      ],
                    }
                  : tck
              );
              updateDb({ ...db, tickets: nextTickets });
              fetch(`/api/tickets/${encodeURIComponent(ticketId)}/reply`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  senderRole: 'admin',
                  senderName: db.settings.adminDisplayName,
                  messageText: replyText,
                  attachmentDataUrl,
                  nextStatus,
                }),
              })
                .then((r) => r.json())
                .then((data) => {
                  if (data?.state) updateDb(data.state);
                })
                .catch(() => {});
              showToast(
                isFa
                  ? 'پاسخ مدیریت با موفقیت در تیکت ثبت شد.'
                  : 'Admin reply posted to ticket.'
              );
            }}
            onDeletePromptByAdmin={(promptId) => {
              const nextMap: Record<string, GeneratedPromptItem[]> = {};
              Object.entries(db.promptsByUser).forEach(([uId, list]) => {
                nextMap[uId] = list.filter((p) => p.id !== promptId);
              });
              updateDb({ ...db, promptsByUser: nextMap });
              fetch(`/api/prompts/${encodeURIComponent(promptId)}`, {
                method: 'DELETE',
              })
                .then((r) => r.json())
                .then((data) => {
                  if (data?.state) updateDb(data.state);
                })
                .catch(() => {});
            }}
            onPurgeData={(options) => {
              const res = purgeDatabaseRecords(db, options);
              const totalRemoved =
                res.removedTicketsCount +
                res.removedLogsCount +
                res.removedOrdersCount;
              updateDb(res.updatedDb);
              fetch('/api/admin/purge', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(options),
              })
                .then((r) => r.json())
                .then((data) => {
                  if (data?.state) updateDb(data.state);
                })
                .catch(() => {});
              showToast(
                isFa
                  ? `پاکسازی دیتابیس انجام شد: ${totalRemoved} رکورد قدیمی/ردشده به طور دائمی حذف گردید.`
                  : `Database cleanup complete: ${totalRemoved} obsolete record(s) permanently purged.`
              );
            }}
            onSaveSettingsAndPackages={(
              nextSettings: PlatformSettings,
              nextPackages: PackagePlan[]
            ) => {
              updateDb({
                ...db,
                settings: nextSettings,
                packages: nextPackages,
              });
              fetch('/api/admin/settings', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  settings: nextSettings,
                  packages: nextPackages,
                }),
              })
                .then((r) => r.json())
                .then((data) => {
                  if (data?.state) updateDb(data.state);
                })
                .catch(() => {});
            }}
            onSendTestAdminEmail={() => {
              fetch('/api/admin/test-email', { method: 'POST' })
                .then((r) => r.json())
                .then((data) => {
                  if (data?.state) updateDb(data.state);
                })
                .catch(() => {});
              showToast(
                isFa
                  ? `ایمیل تست به ${db.settings.adminNotificationEmail} ارسال و در لاگ ثبت شد.`
                  : `Test email logged for ${db.settings.adminNotificationEmail}.`
              );
            }}
            onSaveBlogArticle={(articleInput) => {
              const res = saveOrUpdateBlogArticle(db, articleInput);
              if (res.success && res.updatedDb) {
                updateDb(res.updatedDb);
                fetch('/api/admin/articles', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(articleInput),
                })
                  .then((r) => r.json())
                  .then((data) => {
                    if (data?.state) updateDb(data.state);
                  })
                  .catch(() => {});
                showToast(
                  isFa
                    ? `مقاله «${res.article?.titleFa}» در وبلاگ ذخیره و منتشر شد.`
                    : `Article "${res.article?.titleFa}" published.`
                );
              }
              return {
                success: res.success,
                errorFa: res.errorFa,
                errorEn: res.errorEn,
                article: res.article,
              };
            }}
            onDeleteBlogArticle={(articleId) => {
              const nextDb = deleteBlogArticleByAdmin(db, articleId);
              updateDb(nextDb);
              fetch(`/api/admin/articles/${encodeURIComponent(articleId)}`, {
                method: 'DELETE',
              })
                .then((r) => r.json())
                .then((data) => {
                  if (data?.state) updateDb(data.state);
                })
                .catch(() => {});
              showToast(
                isFa ? 'مقاله از وبلاگ حذف شد.' : 'Article deleted from blog.'
              );
            }}
            onOpenArticleInBlog={(slug) => {
              navigateToView('blog', undefined, slug);
            }}
          />
        )}
          {(activeView === 'guide' ||
            activeView === 'terms' ||
            activeView === 'privacy' ||
            activeView === 'faq') && (
            <DedicatedContentPage
              pageId={activeView as DedicatedPageId}
              uiLang={uiLang}
              adminEmail={db.settings.adminNotificationEmail}
              onBackToStudio={() => navigateToView('studio')}
              onNavigatePage={(page) => navigateToView(page)}
              onGoToPricing={() => navigateToView('pricing')}
            />
          )}
        </React.Suspense>
      </main>

      {/* Clean SaaS Footer */}
      <Footer
        uiLang={uiLang}
        adminEmail={db.settings.adminNotificationEmail}
        onNavigateView={(view, openTicketTab) => {
          navigateToView(view, openTicketTab ? 'tickets' : undefined);
        }}
      />

      {/* Real Password-Based & Google OAuth Login & Registration Modal */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        uiLang={uiLang}
        db={db}
        onLoginSuccess={(loggedInUser, updatedState) => {
          if (updatedState) {
            updateDb(updatedState);
          } else {
            syncLiveBackendDatabase();
          }
          if (loggedInUser.role === 'admin') {
            setIsAdminLoggedIn(true);
            setCurrentUserId(null);
            setActiveView('admin');
            showToast(
              isFa
                ? 'خوش آمدید امیر عزیز! پنل مدیریت جامع ادمین فعال شد.'
                : 'Welcome Admin! Enterprise Admin Panel unlocked.'
            );
          } else {
            setIsAdminLoggedIn(false);
            setCurrentUserId(loggedInUser.id);
            setActiveView('dashboard');
            showToast(
              isFa
                ? `${loggedInUser.fullName} عزیز خوش آمدید!`
                : `Welcome back, ${loggedInUser.fullName}!`
            );
          }
        }}
        onRegisterSuccess={(updatedDb, newUser) => {
          updateDb(updatedDb);
          setIsAdminLoggedIn(false);
          setCurrentUserId(newUser.id);
          setActiveView('dashboard');
          showToast(
            isFa
              ? `${newUser.fullName} عزیز خوش آمدید! ۱۰ توکن رایگان و ۷ روز اعتبار آزمایشی به حساب شما اضافه شد.`
              : `Welcome ${newUser.fullName}! 10 Free Tokens and 7 trial days added to your account.`
          );
        }}
      />

      {/* Clean API Settings Modal (Protected by Auth Guard) */}
      <ApiSettingsModal
        isOpen={Boolean(currentUser) && apiModalOpen}
        onClose={() => setApiModalOpen(false)}
        uiLang={uiLang}
        customApiKey={customApiKey}
        onChangeCustomApiKey={setCustomApiKey}
        customBackendUrl={customBackendUrl}
        onChangeCustomBackendUrl={setCustomBackendUrl}
        apiConnected={apiConnected}
        onPingSuccess={() => setApiConnected(true)}
      />
    </div>
  );
}

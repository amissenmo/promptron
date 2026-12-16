import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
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
  ChevronUp,
  Link2,
  Globe,
  History,
  Wand2,
} from 'lucide-react';
import {
  CategoryId,
  PromptModeId,
  TargetAIId,
  OutputLanguageId,
  ClarifyingQuestion,
  RequestScopeAssessment,
  InteractiveQAPair,
  PromptSuggestionItem,
  PromptThreadStep,
  GeneratedPromptItem,
  canAffordMode,
  deductModeTokens,
  assessRequestScope,
  buildCleanPromptPair,
  buildInteractiveConcatenatedContext,
  buildContextAwareStarterSuggestions,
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
  purgeDatabaseRecords,
  saveOrUpdateBlogArticle,
  deleteBlogArticleByAdmin,
  addBlogComment,
  validateStrictAccountUniqueness,
  isFreeRefillEligibleUser,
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
import {
  consumeGoogleRedirectResultWithDetails,
  getLocalizedAuthErrorMessage,
  signOutFirebaseSession,
  syncUserToFirestore,
} from './lib/firebase';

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
const INITIAL_EN_SAMPLE =
  'Monthly business profit & loss Excel table with automated chart formulas';

const THEME_STORAGE_KEY = 'promptron_theme';
const LANG_STORAGE_KEY = 'promptron_lang';
const SESSION_TOKEN_STORAGE_KEY = 'promptron_session_token';
const ACTIVE_THREAD_STORAGE_KEY = 'promptron_active_thread_v1';

interface ActiveThreadSessionState {
  projectId: string;
  projectTitle: string;
  parentPromptId?: string;
  previousOutputDraft: string;
  refinementNotesDraft: string;
  steps: PromptThreadStep[];
}

function readInitialActiveThreadSession(): ActiveThreadSessionState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_THREAD_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveThreadSessionState>;
    if (!parsed || !parsed.projectId || !Array.isArray(parsed.steps)) {
      return null;
    }
    return {
      projectId: parsed.projectId,
      projectTitle: parsed.projectTitle || 'Project Chain',
      parentPromptId: parsed.parentPromptId,
      previousOutputDraft: parsed.previousOutputDraft || '',
      refinementNotesDraft: parsed.refinementNotesDraft || '',
      steps: parsed.steps,
    };
  } catch {
    return null;
  }
}

function readInitialUiLang(): 'fa' | 'en' {
  if (typeof window === 'undefined') return 'fa';
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'fa') return saved;
  } catch {
    // ignore storage errors
  }
  return 'fa';
}

function readInitialDarkMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
    return (
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches
    );
  } catch {
    return false;
  }
}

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
  // Persisted bilingual preference (FA/RTL default, 1-click switch to EN/LTR) & zero-flash theme state
  const [uiLang, setUiLang] = useState<'fa' | 'en'>(() => readInitialUiLang());
  const [darkMode, setDarkMode] = useState<boolean>(() => readInitialDarkMode());
  const t = COPY[uiLang];
  const isFa = uiLang === 'fa';

  useEffect(() => {
    document.documentElement.dir = uiLang === 'fa' ? 'rtl' : 'ltr';
    document.documentElement.lang = uiLang;
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, uiLang);
    } catch {
      // ignore storage errors
    }
  }, [uiLang]);

  useEffect(() => {
    const resolvedTheme = darkMode ? 'dark' : 'light';
    document.documentElement.classList.toggle('dark', darkMode);
    document.documentElement.dataset.theme = resolvedTheme;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, resolvedTheme);
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  const handleToggleDarkMode = () => {
    setDarkMode((prev) => {
      const next = !prev;
      const resolvedTheme = next ? 'dark' : 'light';
      document.documentElement.classList.toggle('dark', next);
      document.documentElement.dataset.theme = resolvedTheme;
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, resolvedTheme);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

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
    let isMounted = true;

    const restoreSessionAndHandleRedirect = async () => {
      await syncLiveBackendDatabase();

      // 1. Process any pending Firebase `signInWithRedirect` return result at top-level mount
      try {
        const redirectOutcome = await consumeGoogleRedirectResultWithDetails();
        if (!isMounted) return;

        if (
          redirectOutcome.status === 'authenticated' &&
          redirectOutcome.user?.email
        ) {
          const gp = redirectOutcome.user;
          const res = await fetch('/api/auth/google', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
              uid: gp.uid,
              email: gp.email,
              displayName: gp.displayName || gp.fullName,
              fullName: gp.fullName,
              photoURL: gp.photoURL || gp.photoUrl,
              photoUrl: gp.photoUrl || gp.photoURL,
              idToken: gp.idToken,
            }),
          });
          const data = await res.json();
          if (isMounted && res.ok && data?.success && data?.user) {
            if (data.sessionToken) {
              try {
                window.localStorage.setItem(
                  SESSION_TOKEN_STORAGE_KEY,
                  String(data.sessionToken)
                );
              } catch {
                // ignore storage errors
              }
            }
            if (data.state) updateDb(data.state);
            await syncUserToFirestore(data.user);
            if (data.user.role === 'admin') {
              setIsAdminLoggedIn(true);
              setCurrentUserId(null);
              setActiveView('admin');
            } else {
              setIsAdminLoggedIn(false);
              setCurrentUserId(data.user.id);
              setActiveView('dashboard');
            }
            const langNow = readInitialUiLang();
            showToast(
              data.isNewUser
                ? COPY[langNow].welcomeToast
                : COPY[langNow].returnedUserToast
            );
            return;
          }
        } else if (
          redirectOutcome.status === 'error' ||
          redirectOutcome.status === 'cancelled'
        ) {
          const langNow = readInitialUiLang();
          const localized = getLocalizedAuthErrorMessage(
            redirectOutcome.errorCode || 'auth/unknown',
            langNow
          );
          showUserErrorToast(localized.message);
        }
      } catch (err) {
        console.error('[Promptron App] Google redirect sync error:', err);
      }

      // 2. Restore persistent server-signed session across page reloads
      try {
        const storedBearer = (() => {
          try {
            return window.localStorage.getItem(SESSION_TOKEN_STORAGE_KEY) || '';
          } catch {
            return '';
          }
        })();
        const sessionHeaders: Record<string, string> = {};
        if (storedBearer) {
          sessionHeaders.Authorization = `Bearer ${storedBearer}`;
        }
        const sessionRes = await fetch('/api/auth/session', {
          method: 'GET',
          headers: sessionHeaders,
          credentials: 'include',
        });
        if (!sessionRes.ok || !isMounted) return;
        const sessionData = await sessionRes.json();
        if (sessionData?.authenticated && sessionData?.user) {
          if (sessionData.state) updateDb(sessionData.state);
          if (sessionData.user.role === 'admin' && sessionData.user.id === 'admin-master') {
            setIsAdminLoggedIn(true);
            setCurrentUserId(null);
          } else {
            setIsAdminLoggedIn(sessionData.user.role === 'admin' && sessionData.user.id === 'admin-master');
            setCurrentUserId(sessionData.user.id);
          }
        }
      } catch {
        // fallback to local storage session if offline
      }
    };

    restoreSessionAndHandleRedirect();
    return () => {
      isMounted = false;
    };
  }, []);

  const refreshUserSessionBalance = useCallback(async () => {
    try {
      const storedBearer = (() => {
        try {
          return window.localStorage.getItem(SESSION_TOKEN_STORAGE_KEY) || '';
        } catch {
          return '';
        }
      })();
      const headers: Record<string, string> = {};
      if (storedBearer) {
        headers.Authorization = `Bearer ${storedBearer}`;
      }
      const res = await fetch('/api/auth/session', {
        method: 'GET',
        headers,
        credentials: 'include',
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.authenticated && data?.state) {
        updateDb(data.state);
      }
    } catch {
      // ignore transient network errors during background refill refresh
    }
  }, [updateDb]);

  const activeTokenBalance = currentUser ? currentUser.tokens : guestTokens;
  const activeRemainingDays = currentUser
    ? currentUser.remainingDays
    : guestRemainingDays;
  const isCurrentUserFreeRefillEligible = Boolean(
    currentUser &&
      !isAdminLoggedIn &&
      isFreeRefillEligibleUser(currentUser, db.orders)
  );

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
  const [customDomain, setCustomDomain] = useState<string>('');
  const [userInput, setUserInput] = useState<string>(() =>
    readInitialUiLang() === 'en' ? INITIAL_EN_SAMPLE : INITIAL_FA_SAMPLE
  );
  const [selectedMode, setSelectedMode] = useState<PromptModeId>('fast');
  const [outputLanguage, setOutputLanguage] =
    useState<OutputLanguageId>('English');
  const [targetAI, setTargetAI] = useState<TargetAIId>('chatgpt');

  // Contextual Prompt Chaining (Stateful Project Thread Session State)
  const [activeThreadSession, setActiveThreadSession] =
    useState<ActiveThreadSessionState | null>(() =>
      readInitialActiveThreadSession()
    );
  const [chainTrailExpanded, setChainTrailExpanded] = useState(true);

  useEffect(() => {
    try {
      if (activeThreadSession) {
        window.localStorage.setItem(
          ACTIVE_THREAD_STORAGE_KEY,
          JSON.stringify(activeThreadSession)
        );
      } else {
        window.localStorage.removeItem(ACTIVE_THREAD_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, [activeThreadSession]);

  // Mode 2 Scope-Adaptive Interactive Interview State
  const [clarifyingOpen, setClarifyingOpen] = useState(false);
  const [clarifyingLoading, setClarifyingLoading] = useState(false);
  const [clarifyingQuestions, setClarifyingQuestions] = useState<
    ClarifyingQuestion[]
  >([]);
  const [clarifyingScope, setClarifyingScope] =
    useState<RequestScopeAssessment | null>(null);
  const [selectedClarifications, setSelectedClarifications] = useState<
    Record<string, string>
  >({});

  // Prompt Generation, Suggestions & Result State
  const [isGenerating, setIsGenerating] = useState(false);
  const [liveFollowUpSuggestions, setLiveFollowUpSuggestions] = useState<
    PromptSuggestionItem[]
  >([]);
  const [followUpSuggestionsLoading, setFollowUpSuggestionsLoading] =
    useState(false);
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
      const initEn = readInitialUiLang() === 'en';
      const initial = buildCleanPromptPair({
        category: 'excel',
        mode: 'fast',
        targetAI: 'chatgpt',
        outputLanguage: 'English',
        userInput: initEn ? INITIAL_EN_SAMPLE : INITIAL_FA_SAMPLE,
      });
      return {
        ...initial,
        id: 'prompt-initial',
        title: initEn
          ? 'Monthly Excel Profit & Loss Formula'
          : 'فرمول سود و زیان ماهانه اکسل',
        projectId: 'proj-excel-demo',
        projectTitle: initEn
          ? 'Excel Financial & Accounting System'
          : 'سیستم حسابداری و مالی اکسل',
        stepNumber: 1,
        createdAt: initEn ? '2026/10/20' : '۱۴۰۵/۰۷/۲۸',
        saved: false,
      };
    }
  );

  // Guest / Active Library Items
  const [guestLibraryItems, setGuestLibraryItems] = useState<
    GeneratedPromptItem[]
  >(() => {
    const initEn = readInitialUiLang() === 'en';
    const secondSample = buildCleanPromptPair({
      category: 'general',
      mode: 'fast',
      targetAI: 'gemini',
      outputLanguage: initEn ? 'English' : 'Persian',
      userInput: initEn
        ? 'Weekly healthy meal plan and 30-minute home workout routine'
        : 'برنامه غذایی و ورزشی هفتگی برای تناسب اندام در خانه',
    });
    return [
      { ...currentResult, saved: true },
      {
        ...secondSample,
        id: 'prompt-sample-2',
        title: initEn
          ? 'Weekly Home Fitness & Meal Schedule'
          : 'برنامه غذایی و ورزشی هفتگی در خانه',
        createdAt: initEn ? '2026/10/20' : '۱۴۰۵/۰۷/۲۸',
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

  const mergedWalletHistory = useMemo<WalletHistoryItem[]>(() => {
    if (!currentUser) return walletHistory;
    const serverLedger = db.tokenLedgerByUser?.[currentUser.id] || [];
    if (serverLedger.length === 0) return walletHistory;
    const mappedServer: WalletHistoryItem[] = serverLedger.map((entry) => ({
      id: entry.id,
      titleFa: entry.titleFa,
      titleEn: entry.titleEn,
      delta: entry.delta,
      balanceAfter: entry.balanceAfter,
    }));
    const seen = new Set(mappedServer.map((item) => item.id));
    return [
      ...mappedServer,
      ...walletHistory.filter((item) => !seen.has(item.id)),
    ].slice(0, 40);
  }, [currentUser, db.tokenLedgerByUser, walletHistory]);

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

  // Start or continue a Stateful Project Thread from any existing prompt
  const handleContinuePromptInThread = (
    baseItem: GeneratedPromptItem,
    prefilledPreviousOutput?: string
  ) => {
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
            previousPrompt: p.previousPrompt,
            previousOutput: p.previousOutput,
            refinementNotes: p.refinementNotes,
            nextObjective: p.nextObjective,
            outputLanguage: p.outputLanguage,
            createdAt: p.createdAt,
          }))
        : [
            {
              id: baseItem.id,
              stepNumber: baseItem.stepNumber || 1,
              title: baseItem.title || baseItem.userInput.slice(0, 40),
              userInput: baseItem.userInput,
              concisePrompt: baseItem.concisePrompt,
              previousPrompt: baseItem.previousPrompt,
              previousOutput: baseItem.previousOutput,
              refinementNotes: baseItem.refinementNotes,
              nextObjective: baseItem.nextObjective,
              outputLanguage: baseItem.outputLanguage,
              createdAt: baseItem.createdAt,
            },
          ];

    setActiveThreadSession({
      projectId: projId,
      projectTitle: projTitle,
      parentPromptId: baseItem.id,
      previousOutputDraft:
        typeof prefilledPreviousOutput === 'string'
          ? prefilledPreviousOutput
          : baseItem.previousOutput || '',
      refinementNotesDraft: '',
      steps: stepsList,
    });
    setChainTrailExpanded(true);
    setSelectedCategory(baseItem.category);
    if (baseItem.customDomain) {
      setCustomDomain(baseItem.customDomain);
    }
    setOutputLanguage(baseItem.outputLanguage);
    setTargetAI(baseItem.targetAI);
    setUserInput(
      prefilledPreviousOutput
        ? isFa
          ? `پرامپت مرحله ${stepsList.length + 1} را با تحلیل خروجی دریافتی و رفع نواقص ارتقا بده`
          : `Refine Step ${stepsList.length + 1} based on the observed AI output above`
        : isFa
        ? `گام بعدی برای «${projTitle}»: خروجی قبلی را دقیق‌تر کن و معیارهای اجرایی و لبه را اضافه کن`
        : `Next step for "${projTitle}": Expand the prior prompt with stricter edge cases and validation`
    );
    navigateToView('studio');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast(
      isFa
        ? `حالت زنجیره حافظه‌دار فعال شد: گام ${stepsList.length + 1} در ادامه «${projTitle}»`
        : `Stateful Chain active: Step ${stepsList.length + 1} continuing "${projTitle}"`
    );
  };

  // Trigger a chained next step directly from an AI Studio follow-up suggestion chip
  const handleSelectFollowUpSuggestion = (
    baseItem: GeneratedPromptItem,
    suggestion: PromptSuggestionItem,
    prefilledPreviousOutput?: string
  ) => {
    const projId = baseItem.projectId || `proj-${baseItem.id}`;
    const projTitle =
      baseItem.projectTitle ||
      baseItem.title ||
      baseItem.userInput.slice(0, 40);

    const existingSteps =
      activeThreadSession && activeThreadSession.projectId === projId
        ? activeThreadSession.steps
        : [
            {
              id: baseItem.id,
              stepNumber: baseItem.stepNumber || 1,
              title: baseItem.title || baseItem.userInput.slice(0, 40),
              userInput: baseItem.userInput,
              concisePrompt: baseItem.concisePrompt,
              previousPrompt: baseItem.previousPrompt,
              previousOutput: baseItem.previousOutput,
              refinementNotes: baseItem.refinementNotes,
              nextObjective: baseItem.nextObjective,
              outputLanguage: baseItem.outputLanguage,
              createdAt: baseItem.createdAt,
            },
          ];

    const refinementText = isFa ? suggestion.promptTextFa : suggestion.promptTextEn;
    const labelText = isFa ? suggestion.labelFa : suggestion.labelEn;

    setActiveThreadSession({
      projectId: projId,
      projectTitle: projTitle,
      parentPromptId: baseItem.id,
      previousOutputDraft:
        typeof prefilledPreviousOutput === 'string'
          ? prefilledPreviousOutput
          : activeThreadSession?.previousOutputDraft ||
            baseItem.previousOutput ||
            '',
      refinementNotesDraft: labelText,
      steps: existingSteps,
    });
    setChainTrailExpanded(true);
    setSelectedCategory(baseItem.category);
    if (baseItem.customDomain) {
      setCustomDomain(baseItem.customDomain);
    }
    setOutputLanguage(baseItem.outputLanguage);
    setTargetAI(baseItem.targetAI);
    setUserInput(refinementText);
    setClarifyingOpen(false);
    navigateToView('studio');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast(
      isFa
        ? `پیشنهاد «${labelText}» به گام بعدی زنجیره اضافه شد.`
        : `Loaded follow-up step: "${labelText}"`
    );
  };

  const handleToggleLang = () => {
    const nextLang: 'fa' | 'en' = uiLang === 'fa' ? 'en' : 'fa';
    document.documentElement.dir = nextLang === 'fa' ? 'rtl' : 'ltr';
    document.documentElement.lang = nextLang;
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, nextLang);
    } catch {
      // ignore storage errors
    }
    setUiLang(nextLang);
    const cat =
      CATEGORIES.find((c) => c.id === selectedCategory) || CATEGORIES[0];
    setUserInput(nextLang === 'fa' ? cat.examplesFa[0] : cat.examplesEn[0]);
    setCurrentResult((prev) =>
      prev.id === 'prompt-initial'
        ? {
            ...prev,
            title:
              nextLang === 'en'
                ? 'Monthly Excel Profit & Loss Formula'
                : 'فرمول سود و زیان ماهانه اکسل',
            projectTitle:
              nextLang === 'en'
                ? 'Excel Financial & Accounting System'
                : 'سیستم حسابداری و مالی اکسل',
            userInput:
              nextLang === 'en' ? INITIAL_EN_SAMPLE : INITIAL_FA_SAMPLE,
            createdAt: nextLang === 'en' ? '2026/10/20' : '۱۴۰۵/۰۷/۲۸',
          }
        : prev
    );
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
      const localScope = assessRequestScope(
        userInput,
        customDomain.trim(),
        selectedCategory,
        Boolean(activeThreadSession && activeThreadSession.steps.length > 0)
      );
      const clarifyController = new AbortController();
      const clarifyTimer = setTimeout(() => clarifyController.abort(), 26000);
      try {
        const res = await fetch('/api/clarify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: clarifyController.signal,
          body: JSON.stringify({
            category: selectedCategory,
            customDomain: customDomain.trim(),
            userInput,
            uiLang,
            threadHistory: activeThreadSession?.steps || [],
            customApiKey,
            customerId: currentUser?.id || 'guest',
          }),
        });
        clearTimeout(clarifyTimer);
        const data = await res.json();
        const qs: ClarifyingQuestion[] =
          data.questions ||
          getDefaultClarifyingQuestions(
            selectedCategory,
            uiLang,
            userInput,
            customDomain.trim(),
            {
              hasThreadHistory: Boolean(
                activeThreadSession && activeThreadSession.steps.length > 0
              ),
            }
          );
        setClarifyingQuestions(qs);
        setClarifyingScope(data.scope || localScope);
        setSelectedClarifications({});
        setClarifyingOpen(true);
      } catch {
        clearTimeout(clarifyTimer);
        const qs = getDefaultClarifyingQuestions(
          selectedCategory,
          uiLang,
          userInput,
          customDomain.trim(),
          {
            hasThreadHistory: Boolean(
              activeThreadSession && activeThreadSession.steps.length > 0
            ),
          }
        );
        setClarifyingQuestions(qs);
        setClarifyingScope(localScope);
        setSelectedClarifications({});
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
    setLiveFollowUpSuggestions([]);

    const nextStepNum = activeThreadSession
      ? activeThreadSession.steps.length + 1
      : 1;

    const lastThreadStep = activeThreadSession
      ? activeThreadSession.steps[activeThreadSession.steps.length - 1]
      : undefined;
    const previousPromptForChain = activeThreadSession
      ? lastThreadStep?.concisePrompt || currentResult.concisePrompt || undefined
      : undefined;
    const previousOutputForChain = activeThreadSession?.previousOutputDraft.trim()
      ? activeThreadSession.previousOutputDraft.trim()
      : undefined;
    const refinementNotesForChain = activeThreadSession?.refinementNotesDraft.trim()
      ? activeThreadSession.refinementNotesDraft.trim()
      : undefined;
    const nextObjectiveForChain = activeThreadSession
      ? userInput.trim()
      : undefined;

    const selectedTierNumber: 1 | 2 | 3 =
      selectedMode === 'fast' ? 1 : selectedMode === 'interactive' ? 2 : 3;

    const guestFp = getOrCreateClientGuestId();

    try {
      const requestPayload = {
        category: selectedCategory,
        customDomain: customDomain.trim(),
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
        previousPrompt: previousPromptForChain,
        previousOutput: previousOutputForChain,
        refinementNotes: refinementNotesForChain,
        nextObjective: nextObjectiveForChain,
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
        if (typeof errData.remainingTokens === 'number') {
          if (!currentUser) {
            setGuestTokens(errData.remainingTokens);
          } else if (!isAdminLoggedIn) {
            setDb((prevDb) => ({
              ...prevDb,
              users: prevDb.users.map((u) =>
                u.id === currentUser.id
                  ? {
                      ...u,
                      tokens: errData.remainingTokens,
                      freeTokenRefillAt:
                        errData.freeTokenRefillAt !== undefined
                          ? errData.freeTokenRefillAt
                          : u.freeTokenRefillAt,
                    }
                  : u
              ),
            }));
          }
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
                          ? {
                              ...u,
                              tokens: payload.newBalance,
                              freeTokenRefillAt:
                                payload.freeTokenRefillAt !== undefined
                                  ? payload.freeTokenRefillAt
                                  : u.freeTokenRefillAt,
                            }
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
                  comprehensivePrompt: '',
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
                    comprehensivePrompt: liveText,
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

      if (generated.errorNotice) {
        showUserErrorToast(
          isFa
            ? generated.errorNotice.messageFa
            : generated.errorNotice.messageEn
        );
      }

      const enrichedItem: GeneratedPromptItem = {
        ...generated,
        customDomain: customDomain.trim() || generated.customDomain,
        title: generated.title || userInput.slice(0, 45),
        projectId: activeThreadSession?.projectId || generated.projectId,
        projectTitle:
          activeThreadSession?.projectTitle || generated.projectTitle,
        parentPromptId:
          activeThreadSession?.parentPromptId || generated.parentPromptId,
        stepNumber: activeThreadSession ? nextStepNum : generated.stepNumber,
        previousPrompt: previousPromptForChain || generated.previousPrompt,
        previousOutput: previousOutputForChain || generated.previousOutput,
        refinementNotes: refinementNotesForChain || generated.refinementNotes,
        nextObjective: nextObjectiveForChain || generated.nextObjective,
        saved: false,
      };

      if (!backendDeducted) {
        deductCurrentUserTokens(selectedMode);
      }
      saveGeneratedPromptToStore(enrichedItem);

      if (activeThreadSession) {
        const nextSteps: PromptThreadStep[] = [
          ...activeThreadSession.steps,
          {
            id: enrichedItem.id,
            stepNumber: nextStepNum,
            title: enrichedItem.title || enrichedItem.userInput.slice(0, 40),
            userInput: enrichedItem.userInput,
            concisePrompt: enrichedItem.concisePrompt,
            previousPrompt: previousPromptForChain,
            previousOutput: previousOutputForChain,
            refinementNotes: refinementNotesForChain,
            nextObjective: nextObjectiveForChain,
            outputLanguage: enrichedItem.outputLanguage,
            createdAt: enrichedItem.createdAt,
          },
        ];
        setActiveThreadSession({
          ...activeThreadSession,
          parentPromptId: enrichedItem.id,
          previousOutputDraft: '',
          refinementNotesDraft: '',
          steps: nextSteps,
        });
        if (currentUser && !isAdminLoggedIn) {
          fetch('/api/threads/save', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              userId: currentUser.id,
              thread: {
                id: activeThreadSession.projectId,
                title: activeThreadSession.projectTitle,
                category: selectedCategory,
                customDomain: customDomain.trim() || undefined,
                updatedAt: new Date().toISOString(),
                steps: nextSteps,
              },
            }),
          }).catch(() => {});
        }
      }
      setClarifyingOpen(false);

      // Asynchronously upgrade post-generation follow-up suggestions via AI Studio Suggestions endpoint
      setFollowUpSuggestionsLoading(true);
      fetch('/api/suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'followup',
          category: enrichedItem.category,
          customDomain: enrichedItem.customDomain || '',
          userInput: enrichedItem.userInput,
          concisePrompt: enrichedItem.concisePrompt,
          previousOutput: previousOutputForChain || '',
          targetAI: enrichedItem.targetAI,
          uiLang,
          customApiKey,
        }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((sData) => {
          if (sData && Array.isArray(sData.suggestions) && sData.suggestions.length > 0) {
            setLiveFollowUpSuggestions(sData.suggestions);
          }
        })
        .catch(() => {})
        .finally(() => {
          setFollowUpSuggestionsLoading(false);
        });
    } catch {
      showUserErrorToast(getUserFacingErrorToastMessage(uiLang));
      const fallback = buildCleanPromptPair({
        category: selectedCategory,
        customDomain: customDomain.trim(),
        mode: selectedMode,
        targetAI,
        outputLanguage,
        userInput,
        clarifications: selectedClarifications,
        interactiveQA: activeInteractiveQAPairs,
        threadHistory: activeThreadSession ? activeThreadSession.steps : [],
        previousPrompt: previousPromptForChain,
        previousOutput: previousOutputForChain,
        refinementNotes: refinementNotesForChain,
        nextObjective: nextObjectiveForChain,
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
          previousOutputDraft: '',
          refinementNotesDraft: '',
          steps: [
            ...activeThreadSession.steps,
            {
              id: item.id,
              stepNumber: nextStepNum,
              title: item.title || item.userInput.slice(0, 40),
              userInput: item.userInput,
              concisePrompt: item.concisePrompt,
              previousPrompt: previousPromptForChain,
              previousOutput: previousOutputForChain,
              refinementNotes: refinementNotesForChain,
              nextObjective: nextObjectiveForChain,
              outputLanguage: item.outputLanguage,
              createdAt: item.createdAt,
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

  const getAuthRequestHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    try {
      const token =
        typeof window !== 'undefined'
          ? window.localStorage.getItem(SESSION_TOKEN_STORAGE_KEY)
          : null;
      if (token && token.trim()) {
        headers.Authorization = `Bearer ${token.trim()}`;
      }
    } catch {
      // ignore storage errors
    }
    return headers;
  };

  // Handle Admin Notification Click -> Deep Link directly to Admin module & entity
  const handleClickAdminNotification = (notif: AdminNotificationItem) => {
    const nextNotifs = db.notifications.map((n) =>
      n.id === notif.id ? { ...n, read: true } : n
    );
    updateDb({ ...db, notifications: nextNotifs });
    fetch('/api/admin/notifications/read', {
      method: 'POST',
      headers: getAuthRequestHeaders(),
      credentials: 'include',
      body: JSON.stringify({ notifId: notif.id }),
    })
      .then((r) => (r.ok ? r.json() : null))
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
      headers: getAuthRequestHeaders(),
      credentials: 'include',
      body: JSON.stringify({}),
    })
      .then((r) => (r.ok ? r.json() : null))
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
      className={`min-h-screen flex flex-col overflow-x-clip transition-colors ${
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
        onToggleDarkMode={handleToggleDarkMode}
        activeView={activeView}
        onSelectView={(view, subTab) => navigateToView(view, subTab)}
        tokenBalance={activeTokenBalance}
        remainingDays={activeRemainingDays}
        apiConnected={apiConnected}
        user={currentUser}
        isFreeRefillEligible={isCurrentUserFreeRefillEligible}
        onFreeRefillDue={refreshUserSessionBalance}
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
          try {
            window.localStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
          } catch {
            // ignore storage errors
          }
          fetch('/api/auth/logout', {
            method: 'POST',
            credentials: 'include',
          }).catch(() => {});
          signOutFirebaseSession().catch(() => {});
          navigateToView('studio');
        }}
      />

      {/* Welcome / Action Toast */}
      {toastMessage && (
        <div className="fixed bottom-4 inset-x-3 sm:inset-x-auto sm:bottom-5 sm:end-5 z-[70] flex items-center gap-2 px-4 py-3 rounded-2xl bg-[#1E8E3E] text-white text-xs sm:text-sm font-bold m3-card-shadow max-w-[calc(100vw-1.5rem)] sm:max-w-md">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span className="min-w-0 break-words">{sanitizeNoEmojiText(toastMessage)}</span>
        </div>
      )}

      {/* User-Facing Non-Technical Error Toast (Strictly Emoji-Free) */}
      {userErrorToast && (
        <div
          data-testid="user-error-toast"
          role="alert"
          className="fixed bottom-4 inset-x-3 sm:inset-x-auto sm:bottom-5 sm:start-5 z-[70] flex items-center justify-between gap-2.5 px-4 py-3 rounded-2xl bg-[#1F1F1F] dark:bg-gray-900 text-white border border-[#D93025]/50 text-xs sm:text-sm font-semibold m3-card-shadow max-w-[calc(100vw-1.5rem)] sm:max-w-md"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertCircle className="w-4 h-4 text-[#F28B82] shrink-0" />
            <span className="min-w-0 break-words">{sanitizeNoEmojiText(userErrorToast)}</span>
          </div>
          <button
            type="button"
            onClick={() => setUserErrorToast(null)}
            aria-label={isFa ? 'بستن اعلان خطا' : 'Dismiss error notification'}
            className="ms-1 p-1.5 rounded-full hover:bg-white/10 text-gray-300 cursor-pointer shrink-0"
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
          <div className="w-full max-w-[860px] mx-auto px-3 sm:px-6 pt-4 sm:pt-8 pb-16 sm:pb-20 relative z-10">
            {/* 1. Minimal Hero Greeting */}
            <div className="text-center mb-4 sm:mb-6">
              <h1
                className="font-display text-xl sm:text-3xl md:text-4xl font-bold text-[#1F1F1F] dark:text-white tracking-tight leading-snug"
                style={{ textWrap: 'balance' }}
              >
                {t.heroTitle}
              </h1>
              <p className="mt-1.5 sm:mt-2 text-xs sm:text-sm md:text-base text-[#5F6368] dark:text-gray-300 max-w-md sm:max-w-xl mx-auto leading-relaxed">
                {t.heroSubtitle}
              </p>
            </div>

            {/* 2. Unified Google-Gemini-Style Composer Card (100% width on mobile) */}
            <section
              aria-label="Prompt Composer"
              data-testid="prompt-studio-composer-card"
              className="w-full bg-white dark:bg-gray-900 rounded-2xl sm:rounded-3xl border border-[#E2E8F0] dark:border-gray-700 m3-composer-shadow p-3.5 sm:p-5 md:p-6 transition-all"
            >
              {/* Top Row Inside Card — Compact Category Chips + Sleek Project Thread Toggle */}
              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2 pb-3 border-b border-[#F1F3F4] dark:border-gray-800 min-w-0">
                <div
                  role="tablist"
                  aria-label="Prompt Categories"
                  className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 overflow-x-auto sm:overflow-visible no-scrollbar pb-0.5 sm:pb-0 -mx-1 px-1 max-w-full"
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
                        className={`min-h-[34px] sm:min-h-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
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

                {/* Condensed Project Thread Linked-Icon Banner near Input Box */}
                {activeThreadSession ? (
                  <div
                    data-testid="project-thread-toggle"
                    className="inline-flex items-center gap-1.5 py-1.5 px-3 rounded-full bg-[#E6F4EA] dark:bg-emerald-950/70 border border-[#CEEAD6] dark:border-emerald-800 text-xs font-bold text-[#1E8E3E] dark:text-emerald-300 max-w-full min-w-0"
                    title={
                      isFa
                        ? `زنجیره پروژه فعال: ${activeThreadSession.projectTitle} (${activeThreadSession.steps.length} گام قبلی)`
                        : `Active Project Thread: ${activeThreadSession.projectTitle}`
                    }
                  >
                    <Link2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate min-w-0">
                      <span>
                        {isFa
                          ? `گام ${activeThreadSession.steps.length + 1}: `
                          : `Step ${activeThreadSession.steps.length + 1}: `}
                      </span>
                      <bdi dir="auto" data-testid="active-chain-title">
                        {activeThreadSession.projectTitle}
                      </bdi>
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveThreadSession(null)}
                      aria-label={
                        isFa ? 'خروج از زنجیره پروژه' : 'Exit Project Thread'
                      }
                      className="p-0.5 rounded-full hover:bg-emerald-200/60 dark:hover:bg-emerald-900 text-[#1E8E3E] dark:text-emerald-300 cursor-pointer shrink-0"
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
                    className="self-start sm:self-auto inline-flex items-center gap-1.5 py-1.5 px-3 rounded-full bg-[#F8FAFD] dark:bg-gray-800 hover:bg-[#E6F4EA] dark:hover:bg-emerald-950/60 border border-[#E2E8F0] dark:border-gray-700 hover:border-[#CEEAD6] text-xs font-bold text-[#5F6368] dark:text-gray-300 hover:text-[#1E8E3E] dark:hover:text-emerald-300 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <Link2 className="w-3.5 h-3.5 shrink-0 text-[#1E8E3E] dark:text-emerald-400" />
                    <span>
                      {isFa ? 'زنجیره پروژه' : 'Project Thread'}
                    </span>
                  </button>
                )}
              </div>

              {/* Middle Area — Clean Auto-Expanding Textarea */}
              <div className="mt-3 sm:mt-4">
                <textarea
                  id="studio-prompt-input"
                  dir="auto"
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
                  className="w-full resize-none bg-transparent text-[#1F1F1F] dark:text-white placeholder-[#5F6368]/65 dark:placeholder-gray-400 text-sm sm:text-base leading-relaxed focus:outline-none"
                />

                {/* Custom Specialty / Domain Input (Optional Hyper-Specialization) */}
                <div className="mt-2 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2">
                  <label
                    htmlFor="custom-domain-input"
                    className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold text-[#5F6368] dark:text-gray-300 shrink-0"
                  >
                    <Layers className="w-3.5 h-3.5 text-[#1A73E8] dark:text-blue-400 shrink-0" />
                    <span>{isFa ? 'تخصص دلخواه:' : 'Specialty:'}</span>
                  </label>
                  <div className="relative flex-1 min-w-0">
                    <input
                      id="custom-domain-input"
                      data-testid="custom-domain-input"
                      dir="auto"
                      type="text"
                      value={customDomain}
                      onChange={(e) => setCustomDomain(e.target.value)}
                      placeholder={
                        isFa
                          ? 'مثلاً: حقوق، React، سئو'
                          : 'e.g., Tax Law, React, SEO'
                      }
                      className="w-full min-h-[40px] sm:min-h-[36px] px-3 pe-8 py-1.5 rounded-xl bg-[#F8FAFD] dark:bg-gray-800/80 border border-[#E2E8F0] dark:border-gray-700 text-xs sm:text-[13px] text-[#1F1F1F] dark:text-white placeholder-[#5F6368]/65 dark:placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#1A73E8]/30 focus:border-[#1A73E8] transition-colors"
                    />
                    {customDomain.trim().length > 0 && (
                      <button
                        type="button"
                        onClick={() => setCustomDomain('')}
                        aria-label={isFa ? 'پاک کردن تخصص' : 'Clear custom specialty'}
                        className="absolute inset-y-0 end-2 inline-flex items-center justify-center text-[#5F6368] hover:text-[#1F1F1F] dark:text-gray-400 dark:hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Domain-Aware Smart Starter Suggestions (AI Studio Style) */}
                {(() => {
                  const starterSuggestions = buildContextAwareStarterSuggestions({
                    category: selectedCategory,
                    customDomain,
                    uiLang,
                    userInput,
                  });
                  return (
                    <div
                      data-testid="starter-suggestions-bar"
                      className="mt-2.5 pt-2.5 border-t border-[#F1F3F4] dark:border-gray-800/80"
                    >
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#1A73E8] dark:text-blue-400 mb-1.5">
                        <Wand2 className="w-3.5 h-3.5 shrink-0" />
                        <span className="min-w-0 break-words">
                          {isFa
                            ? customDomain.trim()
                              ? `پیشنهادهای «${customDomain.trim()}»:`
                              : 'پیشنهادهای شروع:'
                            : customDomain.trim()
                            ? `Ideas for "${customDomain.trim()}":`
                            : 'Quick Starters:'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        {starterSuggestions.map((chip) => (
                          <button
                            key={chip.id}
                            type="button"
                            data-testid={`starter-chip-${chip.id}`}
                            onClick={() => {
                              setUserInput(
                                isFa ? chip.promptTextFa : chip.promptTextEn
                              );
                              setErrorBanner(null);
                            }}
                            className="min-h-[36px] sm:min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-[#E8F0FE]/70 dark:bg-blue-950/50 hover:bg-[#D2E3FC] dark:hover:bg-blue-900/70 border border-[#D2E3FC] dark:border-blue-800/70 text-[#1A73E8] dark:text-blue-300 text-xs font-semibold transition-colors cursor-pointer text-start"
                          >
                            <Sparkles className="w-3 h-3 shrink-0" />
                            <span>{isFa ? chip.labelFa : chip.labelEn}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* 3 Clickable Quick Examples Chips */}
                <div className="mt-2 flex flex-wrap items-center gap-1.5 min-w-0">
                  <span className="text-[11px] sm:text-xs font-medium text-[#5F6368] dark:text-gray-400 me-1">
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
                      className="min-h-[34px] sm:min-h-0 px-3 py-1.5 rounded-full bg-[#F1F3F4] dark:bg-gray-800 hover:bg-[#E8F0FE] dark:hover:bg-blue-950/70 text-[#5F6368] dark:text-gray-300 hover:text-[#1A73E8] dark:hover:text-blue-300 text-xs transition-colors cursor-pointer truncate max-w-full sm:max-w-[240px]"
                    >
                      {example}
                    </button>
                  ))}
                </div>

                {/* Stateful Chain Memory & History Trail Panel */}
                {activeThreadSession && (
                  <div
                    data-testid="stateful-chain-memory-panel"
                    className="mt-3 p-3 sm:p-3.5 rounded-2xl bg-[#E6F4EA]/55 dark:bg-emerald-950/30 border border-[#CEEAD6] dark:border-emerald-800/80 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 py-1 px-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <History className="w-3.5 h-3.5 text-[#137333] dark:text-emerald-400 shrink-0" />
                        <span className="text-xs font-bold text-[#137333] dark:text-emerald-300">
                          {isFa
                            ? `حافظه زنجیره (${activeThreadSession.steps.length} گام)`
                            : `Chain Memory (${activeThreadSession.steps.length} step${activeThreadSession.steps.length > 1 ? 's' : ''})`}
                        </span>
                      </div>
                      <button
                        type="button"
                        data-testid="toggle-chain-trail-btn"
                        onClick={() => setChainTrailExpanded((prev) => !prev)}
                        className="min-h-[32px] sm:min-h-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/90 dark:bg-gray-900 border border-[#CEEAD6] dark:border-emerald-800 text-[11px] font-bold text-[#137333] dark:text-emerald-300 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <span>
                          {chainTrailExpanded
                            ? isFa
                              ? 'بستن تاریخچه'
                              : 'Hide Trail'
                            : isFa
                            ? 'تاریخچه گام‌ها'
                            : 'Show Trail'}
                        </span>
                        {chainTrailExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>

                    {chainTrailExpanded && (
                      <div
                        data-testid="chain-history-trail"
                        className="space-y-2 max-h-48 overflow-y-auto pe-1"
                      >
                        {activeThreadSession.steps.map((step, sIdx) => (
                          <div
                            key={step.id || sIdx}
                            className="py-1.5 px-3 rounded-xl bg-white/90 dark:bg-gray-900/90 border border-[#CEEAD6]/80 dark:border-emerald-900 text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2 font-bold text-[#1F1F1F] dark:text-white min-w-0">
                              <span className="truncate min-w-0">
                                <span>
                                  {isFa
                                    ? `گام ${step.stepNumber || sIdx + 1}: `
                                    : `Step ${step.stepNumber || sIdx + 1}: `}
                                </span>
                                <bdi dir="auto">
                                  {step.title || step.userInput}
                                </bdi>
                              </span>
                            </div>
                            <p
                              dir="auto"
                              data-testid="chain-step-prompt-preview"
                              className="text-[11px] text-[#5F6368] dark:text-gray-300 line-clamp-2 break-words leading-relaxed"
                            >
                              {step.concisePrompt}
                            </p>
                            {step.previousOutput && (
                              <p className="text-[11px] text-[#137333] dark:text-emerald-300 line-clamp-1">
                                <strong>{isFa ? 'خروجی ثبت‌شده:' : 'Output:'}</strong>{' '}
                                <bdi dir="auto">{step.previousOutput}</bdi>
                              </p>
                            )}
                            {step.refinementNotes && (
                              <p className="text-[11px] text-[#1A73E8] dark:text-blue-300 line-clamp-1">
                                <strong>{isFa ? 'اصلاحیه:' : 'Refinement:'}</strong>{' '}
                                <bdi dir="auto">{step.refinementNotes}</bdi>
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label
                          htmlFor="chain-previous-output-input"
                          className="block text-[11px] font-bold text-[#1F1F1F] dark:text-gray-200 mb-1"
                        >
                          {isFa
                            ? 'خروجی قبلی AI (اختیاری)'
                            : 'Prior AI Output (Optional)'}
                        </label>
                        <textarea
                          id="chain-previous-output-input"
                          data-testid="chain-previous-output-input"
                          dir="auto"
                          rows={2}
                          value={activeThreadSession.previousOutputDraft}
                          onChange={(e) =>
                            setActiveThreadSession((prev) =>
                              prev
                                ? { ...prev, previousOutputDraft: e.target.value }
                                : prev
                            )
                          }
                          placeholder={
                            isFa
                              ? 'خروجی قبلی را اینجا بچسبانید...'
                              : 'Paste prior AI output to refine...'
                          }
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-gray-900 border border-[#CEEAD6] dark:border-emerald-800 text-xs text-[#1F1F1F] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1E8E3E]/30 resize-y"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="chain-refinement-notes-input"
                          className="block text-[11px] font-bold text-[#1F1F1F] dark:text-gray-200 mb-1"
                        >
                          {isFa
                            ? 'نکات اصلاحی (اختیاری)'
                            : 'Refinement Notes (Optional)'}
                        </label>
                        <textarea
                          id="chain-refinement-notes-input"
                          data-testid="chain-refinement-notes-input"
                          dir="auto"
                          rows={2}
                          value={activeThreadSession.refinementNotesDraft}
                          onChange={(e) =>
                            setActiveThreadSession((prev) =>
                              prev
                                ? { ...prev, refinementNotesDraft: e.target.value }
                                : prev
                            )
                          }
                          placeholder={
                            isFa
                              ? 'مثلاً: مثال عددی و تست اضافه شود...'
                              : 'e.g., Add edge cases, JSON schema, metrics...'
                          }
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-gray-900 border border-[#CEEAD6] dark:border-emerald-800 text-xs text-[#1F1F1F] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1E8E3E]/30 resize-y"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Single Compact Horizontal Control Bar Below Textarea */}
              <div
                data-testid="compact-control-bar"
                className="mt-4 pt-3.5 border-t border-[#F1F3F4] dark:border-gray-800 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-between gap-2.5"
              >
                <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
                  {/* Control 1: Compact 3-Tier Segmented Pill (سریع / تعاملی / پیشرفته) */}
                  <div
                    role="radiogroup"
                    aria-label="Prompt Mode"
                    data-testid="prompt-mode-selector"
                    className="inline-flex items-center p-0.5 rounded-full bg-[#F1F3F4] dark:bg-gray-800 border border-[#E2E8F0]/70 dark:border-gray-700 max-w-full overflow-x-auto no-scrollbar"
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
                          className={`min-h-[38px] sm:min-h-0 px-2.5 py-1.5 rounded-full text-[11px] sm:text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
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
                      className="min-h-[40px] sm:min-h-0 ps-7 pe-6 py-1.5 rounded-full bg-[#F1F3F4] dark:bg-gray-800 hover:bg-[#E8EAED] dark:hover:bg-gray-700 border border-[#E2E8F0]/70 dark:border-gray-700 text-[11px] sm:text-xs font-semibold text-[#1F1F1F] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1A73E8]/30 cursor-pointer appearance-none"
                    >
                      {OUTPUT_LANGUAGE_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {isFa ? opt.labelFa : opt.labelEn}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3 h-3 text-[#5F6368] dark:text-gray-400 absolute end-2 pointer-events-none" />
                  </div>

                  {/* Control 3: Sleek Minimal Destination Agent Dropdown (8 standalone platforms & agents) */}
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
                      className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F1F3F4] dark:bg-gray-800 hover:bg-[#E8F0FE] dark:hover:bg-gray-700 border border-[#E2E8F0]/70 dark:border-gray-700 text-[11px] sm:text-xs font-bold text-[#1F1F1F] dark:text-white transition-colors cursor-pointer"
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
                        className="absolute bottom-full mb-2 start-0 z-30 w-60 max-w-[calc(100vw-2rem)] max-h-[60dvh] overflow-y-auto rounded-2xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow py-1.5"
                      >
                        <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#5F6368] dark:text-gray-400 border-b border-[#F1F3F4] dark:border-gray-800">
                          {isFa ? 'مدل مقصد' : 'Destination Agent'}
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
                              className={`w-full min-h-[42px] sm:min-h-0 px-3 py-2 text-start flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-[#E8F0FE] dark:bg-blue-950/70 text-[#1A73E8] dark:text-blue-300 font-bold'
                                  : 'text-[#1F1F1F] dark:text-gray-200 hover:bg-[#F8FAFD] dark:hover:bg-gray-800 font-medium'
                              }`}
                            >
                              <div className="flex flex-col min-w-0">
                                <span dir="ltr" className="text-xs font-bold truncate">
                                  {opt.shortName}
                                </span>
                                {opt.badgeText && (
                                  <span className="text-[10px] text-[#5F6368] dark:text-gray-400 truncate">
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
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-5 py-2.5 sm:py-2 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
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

            {/* 3. Scope-Adaptive Interactive Interview for Mode 2 */}
            {clarifyingOpen && (
              <section
                aria-label={t.clarifyTitle}
                data-testid="interactive-interview-panel"
                className="mt-5 p-4 sm:p-6 rounded-3xl bg-[#FEF7E0]/90 dark:bg-gray-900 border border-[#F9AB00] dark:border-amber-700 m3-card-shadow transition-all"
              >
                <div className="flex flex-wrap items-start justify-between gap-2.5 mb-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm sm:text-base font-bold text-[#1F1F1F] dark:text-white">
                        {t.clarifyTitle}
                      </h2>
                      {clarifyingScope && (
                        <span
                          data-testid="interactive-scope-badge"
                          className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white dark:bg-gray-800 border border-[#FDE293] dark:border-amber-700 text-[11px] font-bold text-[#B06000] dark:text-amber-300"
                        >
                          {isFa
                            ? clarifyingScope.labelFa
                            : clarifyingScope.labelEn}
                        </span>
                      )}
                      <span
                        data-testid="interactive-answered-counter"
                        className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#E8F0FE] dark:bg-blue-950/70 text-[11px] font-bold text-[#1A73E8] dark:text-blue-300"
                      >
                        {isFa
                          ? `${activeInteractiveQAPairs.length} از ${clarifyingQuestions.length} پاسخ`
                          : `${activeInteractiveQAPairs.length}/${clarifyingQuestions.length} answered`}
                      </span>
                    </div>
                    <p className="text-xs text-[#5F6368] dark:text-gray-300 mt-1">
                      {isFa
                        ? 'به هر تعداد سوال که می‌خواهید پاسخ دهید و پرامپت را بسازید.'
                        : 'Answer any questions below, then generate your prompt.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    data-testid="quick-fill-defaults-btn"
                    onClick={() => {
                      const defaults: Record<string, string> = {};
                      clarifyingQuestions.forEach((q) => {
                        if (selectedClarifications[q.question]?.trim()) {
                          defaults[q.question] = selectedClarifications[q.question];
                        } else if (q.options.length > 0) {
                          defaults[q.question] = q.options[0];
                        }
                      });
                      setSelectedClarifications(defaults);
                    }}
                    className="min-h-[40px] sm:min-h-0 px-3 py-1.5 rounded-full bg-white dark:bg-gray-800 border border-[#FDE293] dark:border-amber-700 text-[11px] font-bold text-[#B06000] dark:text-amber-300 hover:bg-[#FEF7E0] whitespace-nowrap cursor-pointer shrink-0"
                  >
                    {isFa ? 'پر کردن پیش‌فرض' : 'Fill Defaults'}
                  </button>
                </div>

                {(() => {
                  const shouldGroup =
                    clarifyingQuestions.length >= 5 &&
                    clarifyingQuestions.some((q) => q.groupFa || q.groupEn);

                  const groups: Array<{
                    label: string;
                    items: Array<{ q: ClarifyingQuestion; idx: number }>;
                  }> = [];

                  if (shouldGroup) {
                    const groupMap = new Map<
                      string,
                      Array<{ q: ClarifyingQuestion; idx: number }>
                    >();
                    clarifyingQuestions.forEach((q, idx) => {
                      const label =
                        (isFa ? q.groupFa : q.groupEn) ||
                        (isFa ? 'جزئیات تخصصی تکمیلی' : 'Additional Specialist Context');
                      const arr = groupMap.get(label) || [];
                      arr.push({ q, idx });
                      groupMap.set(label, arr);
                    });
                    groupMap.forEach((items, label) => groups.push({ label, items }));
                  } else {
                    groups.push({
                      label: '',
                      items: clarifyingQuestions.map((q, idx) => ({ q, idx })),
                    });
                  }

                  return (
                    <div className="space-y-4">
                      {groups.map((grp, gIdx) => (
                        <div key={gIdx} className="space-y-3">
                          {grp.label && (
                            <div className="text-xs font-bold text-[#B06000] dark:text-amber-300 px-1 flex items-center gap-1.5">
                              <Layers className="w-3.5 h-3.5 shrink-0" />
                              <span>{grp.label}</span>
                            </div>
                          )}
                          {grp.items.map(({ q, idx: qIndex }) => (
                            <div
                              key={q.id || qIndex}
                              data-testid={`clarifying-question-${qIndex}`}
                              className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-gray-800 border border-[#FDE293] dark:border-gray-700 space-y-2.5"
                            >
                              <div className="text-xs sm:text-sm font-bold text-[#1F1F1F] dark:text-white flex items-start justify-between gap-2">
                                <span>
                                  {qIndex + 1}. {q.question}
                                </span>
                                {selectedClarifications[q.question]?.trim() && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSelectedClarifications((prev) => {
                                        const next = { ...prev };
                                        delete next[q.question];
                                        return next;
                                      })
                                    }
                                    className="text-[11px] font-semibold text-[#5F6368] hover:text-[#D93025] dark:text-gray-400 cursor-pointer shrink-0"
                                  >
                                    {isFa ? 'پاک کردن' : 'Clear'}
                                  </button>
                                )}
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
                                        setSelectedClarifications((prev) => {
                                          if (prev[q.question] === opt) {
                                            const next = { ...prev };
                                            delete next[q.question];
                                            return next;
                                          }
                                          return {
                                            ...prev,
                                            [q.question]: opt,
                                          };
                                        })
                                      }
                                      className={`min-h-[44px] sm:min-h-[34px] inline-flex items-center gap-1.5 px-3.5 py-2 sm:py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer border text-start ${
                                        isChosen
                                          ? 'bg-[#1A73E8] text-white border-[#1A73E8]'
                                          : 'bg-[#F8FAFD] dark:bg-gray-900 text-[#5F6368] dark:text-gray-300 border-[#E2E8F0] dark:border-gray-700 hover:bg-[#F1F3F4] dark:hover:bg-gray-700'
                                      }`}
                                    >
                                      {isChosen && (
                                        <Check className="w-3.5 h-3.5 shrink-0" />
                                      )}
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
                                      ? 'یا پاسخ دلخواه / جزئیات دقیق خود را بنویسید (اختیاری)...'
                                      : 'Or type your custom answer / edge-case note (optional)...'
                                  }
                                  aria-label={q.question}
                                  className="w-full min-h-[44px] sm:min-h-[38px] px-3.5 py-2 sm:py-1.5 rounded-xl bg-[#F8FAFD] dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs text-[#1F1F1F] dark:text-white focus:outline-none focus:border-[#1A73E8]"
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  );
                })()}

                {/* Live Concatenated Payload Preview (Original Request + System Questions + User Answers + Chain Memory) */}
                {(activeInteractiveQAPairs.length > 0 ||
                  Boolean(activeThreadSession)) && (
                  <div className="mt-4 p-3.5 rounded-2xl bg-white/90 dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700">
                    <div className="text-[11px] font-bold text-[#1A73E8] dark:text-blue-400 mb-1">
                      {isFa
                        ? 'پیش‌نمایش داده ترکیبی ارسالی به هسته هوش مصنوعی (خواسته اصلی + پاسخ‌های فعلی + حافظه زنجیره):'
                        : 'Concatenated Payload Preview (Request + Current Answers + Chain Memory):'}
                    </div>
                    <pre
                      dir="ltr"
                      className="text-[11px] font-mono text-[#5F6368] dark:text-gray-300 whitespace-pre-wrap text-left leading-relaxed max-h-40 overflow-y-auto"
                    >
                      {
                        buildInteractiveConcatenatedContext({
                          userInput,
                          customDomain: customDomain.trim(),
                          interactiveQA: activeInteractiveQAPairs,
                          threadHistory: activeThreadSession?.steps,
                          previousOutput:
                            activeThreadSession?.previousOutputDraft,
                          refinementNotes:
                            activeThreadSession?.refinementNotesDraft,
                          nextObjective: activeThreadSession
                            ? userInput
                            : undefined,
                        }).concatenatedString
                      }
                    </pre>
                  </div>
                )}

                <div className="mt-4 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setClarifyingOpen(false)}
                    className="min-h-[44px] sm:min-h-0 px-4 py-2 rounded-full bg-white dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-xs font-semibold text-[#5F6368] dark:text-gray-300 hover:text-[#1F1F1F] dark:hover:text-white cursor-pointer"
                  >
                    {t.backBtn}
                  </button>
                  <button
                    type="button"
                    data-testid="generate-with-current-answers-btn"
                    onClick={executeGeneratePrompt}
                    disabled={isGenerating}
                    className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 sm:py-2 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {isGenerating ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                    <span>
                      {isFa
                        ? activeInteractiveQAPairs.length <
                          clarifyingQuestions.length
                          ? 'تولید بهترین پرامپت با پاسخ‌های فعلی'
                          : t.generateFinalBtn
                        : activeInteractiveQAPairs.length <
                          clarifyingQuestions.length
                        ? 'Generate Best Prompt With Current Answers'
                        : t.generateFinalBtn}
                    </span>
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
              onSelectFollowUpSuggestion={handleSelectFollowUpSuggestion}
              suggestedFollowUpsOverride={liveFollowUpSuggestions}
              suggestionsLoading={followUpSuggestionsLoading}
              onNotify={showToast}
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
            isFreeRefillEligible={isCurrentUserFreeRefillEligible}
            onFreeRefillDue={refreshUserSessionBalance}
            userOrders={
              currentUser
                ? db.orders.filter((o) => o.userId === currentUser.id)
                : []
            }
            history={mergedWalletHistory}
            onRequireLogin={() => setAuthModalOpen(true)}
            onSubmitReceiptOrder={async (params) => {
              if (!currentUser) {
                setAuthModalOpen(true);
                return {
                  success: false,
                  errorFa: 'لطفاً ابتدا وارد حساب کاربری خود شوید.',
                  errorEn: 'Please sign in first.',
                };
              }
              try {
                const response = await fetch('/api/orders', {
                  method: 'POST',
                  headers: getAuthRequestHeaders(),
                  credentials: 'include',
                  body: JSON.stringify({
                    userId: currentUser.id,
                    packageId: params.pkg.id,
                    pkg: params.pkg,
                    depositorName: params.depositorName,
                    cardLast4: params.cardLast4,
                    trackingCode: params.trackingCode,
                    paymentDateTime: params.paymentDateTime,
                    receiptImageDataUrl: params.receiptImageDataUrl,
                    paidAmountToman: params.paidAmountToman,
                    notes: params.notes,
                  }),
                });
                const data = await response.json().catch(() => ({}));
                if (!response.ok || !data?.success) {
                  return {
                    success: false,
                    errorFa:
                      data?.errorFa ||
                      'ثبت فیش واریزی در سرور ناموفق بود. لطفاً مجدداً تلاش کنید.',
                    errorEn:
                      data?.errorEn ||
                      'Failed to store payment receipt on server.',
                  };
                }
                if (data.state) {
                  updateDb(data.state);
                }
                setDashboardSubTab('orders');
                setActiveView('dashboard');
                const orderIdText = data?.order?.id ? ` (#${data.order.id})` : '';
                showToast(
                  isFa
                    ? `فیش واریزی شما${orderIdText} با موفقیت در سرور ثبت شد و برای تایید مدیریت ارسال گردید.`
                    : `Receipt${orderIdText} saved securely and sent to Admin for approval.`
                );
                return { success: true };
              } catch {
                return {
                  success: false,
                  errorFa:
                    'ارتباط با سرور هنگام ثبت فیش برقرار نشد. لطفاً مجدداً تلاش کنید.',
                  errorEn:
                    'Network error while submitting payment receipt. Please retry.',
                };
              }
            }}
          />
        )}

        {activeView === 'dashboard' && (
          <UserDashboardView
            uiLang={uiLang}
            user={currentUser}
            isFreeRefillEligible={isCurrentUserFreeRefillEligible}
            onFreeRefillDue={refreshUserSessionBalance}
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
            onApproveOrder={async (orderId) => {
              try {
                const response = await fetch(
                  `/api/admin/orders/${encodeURIComponent(orderId)}/approve`,
                  {
                    method: 'POST',
                    headers: getAuthRequestHeaders(),
                    credentials: 'include',
                  }
                );
                const data = await response.json().catch(() => ({}));
                if (!response.ok || !data?.success) {
                  const errMsg =
                    (isFa ? data?.errorFa : data?.errorEn) ||
                    (isFa
                      ? `خطا در تایید فیش #${orderId} در سرور.`
                      : `Failed to approve order #${orderId} on server.`);
                  showToast(errMsg);
                  return {
                    success: false,
                    errorFa: data?.errorFa || errMsg,
                    errorEn: data?.errorEn || errMsg,
                  };
                }
                if (data.state) {
                  updateDb(data.state);
                }
                if (data.alreadyApproved) {
                  showToast(
                    isFa
                      ? `فیش #${orderId} قبلاً تایید شده بود (از شارژ تکراری جلوگیری شد).`
                      : `Order #${orderId} was already approved (duplicate credit prevented).`
                  );
                } else if (data.user) {
                  showToast(
                    isFa
                      ? `فیش #${orderId} تایید و در دیتابیس ثبت شد. موجودی جدید «${data.user.fullName}»: ${data.user.tokens.toLocaleString('fa-IR')} توکن.`
                      : `Order #${orderId} approved & persisted! ${data.user.fullName} now has ${data.user.tokens} tokens.`
                  );
                } else {
                  showToast(
                    isFa
                      ? `فیش #${orderId} تایید شد و توکن‌ها + روزهای اعتبار به حساب مشتری اضافه گردید.`
                      : `Order #${orderId} approved and customer account credited!`
                  );
                }
                return { success: true };
              } catch {
                const msg = isFa
                  ? 'خطای ارتباط با سرور هنگام تایید فیش واریزی.'
                  : 'Network error while approving payment receipt.';
                showToast(msg);
                return { success: false, errorFa: msg, errorEn: msg };
              }
            }}
            onRejectOrder={async (orderId, reason) => {
              try {
                const response = await fetch(
                  `/api/admin/orders/${encodeURIComponent(orderId)}/reject`,
                  {
                    method: 'POST',
                    headers: getAuthRequestHeaders(),
                    credentials: 'include',
                    body: JSON.stringify({ reason }),
                  }
                );
                const data = await response.json().catch(() => ({}));
                if (!response.ok || !data?.success) {
                  const errMsg =
                    (isFa ? data?.errorFa : data?.errorEn) ||
                    (isFa
                      ? `رد فیش #${orderId} در سرور ناموفق بود.`
                      : `Failed to reject order #${orderId}.`);
                  showToast(errMsg);
                  return { success: false, errorFa: errMsg, errorEn: errMsg };
                }
                if (data.state) {
                  updateDb(data.state);
                }
                showToast(
                  isFa
                    ? `فیش #${orderId} رد شد و علت به مشتری اعلام گردید.`
                    : `Order #${orderId} rejected.`
                );
                return { success: true };
              } catch {
                const msg = isFa
                  ? 'خطای ارتباط با سرور هنگام رد فیش.'
                  : 'Network error while rejecting receipt.';
                showToast(msg);
                return { success: false, errorFa: msg, errorEn: msg };
              }
            }}
            onUpdateUserByAdmin={async (updatedUser) => {
              const sanitizedUser = {
                ...updatedUser,
                tokens: Math.max(0, Math.round(Number(updatedUser.tokens) || 0)),
                remainingDays: Math.max(
                  0,
                  Math.round(Number(updatedUser.remainingDays) || 0)
                ),
              };
              try {
                const response = await fetch(
                  `/api/admin/users/${encodeURIComponent(sanitizedUser.id)}`,
                  {
                    method: 'PUT',
                    headers: getAuthRequestHeaders(),
                    credentials: 'include',
                    body: JSON.stringify(sanitizedUser),
                  }
                );
                const data = await response.json().catch(() => ({}));
                if (!response.ok || !data?.success) {
                  const errMsg =
                    (isFa ? data?.errorFa : data?.errorEn) ||
                    (isFa
                      ? 'ذخیره تغییرات کاربر و موجودی توکن در سرور ناموفق بود.'
                      : 'Failed to persist user and token updates on server.');
                  showToast(errMsg);
                  return {
                    success: false,
                    errorFa: data?.errorFa || errMsg,
                    errorEn: data?.errorEn || errMsg,
                  };
                }
                if (data.state) {
                  updateDb(data.state);
                } else if (data.user) {
                  setDb((prev) => {
                    const next = {
                      ...prev,
                      users: prev.users.map((u) =>
                        u.id === data.user.id ? data.user : u
                      ),
                    };
                    saveSaasDatabase(next);
                    return next;
                  });
                }
                const savedUser = data.user || sanitizedUser;
                showToast(
                  isFa
                    ? `تغییرات کاربر «${savedUser.fullName}» (${savedUser.tokens.toLocaleString('fa-IR')} توکن) با موفقیت در پایگاه داده ذخیره شد.`
                    : `Saved user ${savedUser.fullName} (${savedUser.tokens} tokens) persistently to database.`
                );
                return { success: true, user: savedUser };
              } catch {
                const msg = isFa
                  ? 'خطای شبکه هنگام ذخیره تغییرات کاربر در سرور.'
                  : 'Network error while saving user changes.';
                showToast(msg);
                return { success: false, errorFa: msg, errorEn: msg };
              }
            }}
            onToggleBanUser={(userId, nextStatus) => {
              fetch(`/api/admin/users/${encodeURIComponent(userId)}/ban`, {
                method: 'POST',
                headers: getAuthRequestHeaders(),
                credentials: 'include',
                body: JSON.stringify({ status: nextStatus }),
              })
                .then((r) => (r.ok ? r.json() : null))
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
              fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
                method: 'DELETE',
                headers: getAuthRequestHeaders(),
                credentials: 'include',
              })
                .then((r) => (r.ok ? r.json() : null))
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
                headers: getAuthRequestHeaders(),
                credentials: 'include',
                body: JSON.stringify(options),
              })
                .then((r) => (r.ok ? r.json() : null))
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
                headers: getAuthRequestHeaders(),
                credentials: 'include',
                body: JSON.stringify({
                  settings: nextSettings,
                  packages: nextPackages,
                }),
              })
                .then((r) => (r.ok ? r.json() : null))
                .then((data) => {
                  if (data?.state) updateDb(data.state);
                })
                .catch(() => {});
            }}
            onSendTestAdminEmail={() => {
              fetch('/api/admin/test-email', {
                method: 'POST',
                headers: getAuthRequestHeaders(),
                credentials: 'include',
              })
                .then((r) => (r.ok ? r.json() : null))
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

import React, { useState, useEffect, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  browserPopupRedirectResolver,
} from 'firebase/auth';
import {
  X,
  Lock,
  User,
  Mail,
  Phone,
  CreditCard,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  Loader2,
  Info,
} from 'lucide-react';
import {
  SaasDatabaseState,
  SaasUser,
  authenticateSaasAccount,
  registerCustomerAccount,
} from '../utils/saasStore';
import {
  auth,
  googleAuthProvider,
  extractFirebaseAuthError,
  isUserCancelledAuthError,
  isUnauthorizedDomainAuthError,
  getFriendlyAuthMaintenanceToast,
  shouldFallbackToRedirect,
  isRestrictedInAppBrowser,
  syncUserToFirestore,
} from '../lib/firebase';
import {
  registrationSchema,
  RegistrationFormValues,
} from '../utils/validationSchemas';
import { PROMPTRON_LOGO_PATH } from './SeoHead';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  uiLang: 'fa' | 'en';
  db: SaasDatabaseState;
  onLoginSuccess: (user: SaasUser, updatedDb?: SaasDatabaseState) => void;
  onRegisterSuccess: (updatedDb: SaasDatabaseState, newUser: SaasUser) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  uiLang,
  db,
  onLoginSuccess,
  onRegisterSuccess,
}) => {
  const isFa = uiLang === 'fa';
  const [tab, setTab] = useState<'login' | 'signup' | 'forgot'>('login');

  // Login State
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginSubmitted, setLoginSubmitted] = useState(false);

  // Strict Registration Form powered by React Hook Form + Zod
  const {
    register,
    handleSubmit: handleHookFormSubmit,
    formState: { errors: signupErrors },
    reset: resetSignupForm,
  } = useForm<RegistrationFormValues>({
    resolver: zodResolver(registrationSchema),
    mode: 'onTouched',
    defaultValues: {
      fullName: '',
      username: '',
      email: '',
      mobile: '',
      nationalId: '',
      password: '',
      confirmPassword: '',
    },
  });

  // Google OAuth Native Firebase Popup/Redirect State (Zero cached emails in UI state)
  const [googleLoading, setGoogleLoading] = useState(false);

  // Forgot Password State
  const [recoveryInput, setRecoveryInput] = useState('');
  const [recoveryMessage, setRecoveryMessage] = useState<string | null>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastNotice, setToastNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const resetMessages = useCallback(() => {
    setErrorMsg(null);
    setToastNotice(null);
    setRecoveryMessage(null);
    setLoginSubmitted(false);
    setGoogleLoading(false);
    setSubmitting(false);
  }, []);

  // Automatically clear any stale error banner or loading state whenever the modal opens or closes
  useEffect(() => {
    resetMessages();
  }, [isOpen, resetMessages]);

  // Auto-dismiss friendly toast notifications after 6 seconds
  useEffect(() => {
    if (!toastNotice) return;
    const timer = window.setTimeout(() => {
      setToastNotice(null);
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [toastNotice]);

  const completeBackendGoogleProvisioning = useCallback(
    async (payload: {
      uid: string;
      email: string;
      fullName: string;
      photoUrl?: string;
      idToken?: string;
    }) => {
      const response = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok || !data.success || !data.user) {
        throw new Error(
          (isFa ? data.errorFa : data.errorEn) || 'Google authentication failed'
        );
      }
      await syncUserToFirestore(data.user);
      if (data.isNewUser) {
        onRegisterSuccess(data.state || data.updatedDb, data.user);
      } else {
        onLoginSuccess(data.user, data.state || data.updatedDb);
      }
      onClose();
    },
    [isFa, onClose, onLoginSuccess, onRegisterSuccess]
  );

  // Handle OAuth Redirect return state (`getRedirectResult`) when returning from mobile/in-app redirect flow
  useEffect(() => {
    let isMounted = true;
    const checkRedirectResult = async () => {
      try {
        const credential = await getRedirectResult(
          auth,
          browserPopupRedirectResolver
        );
        if (!isMounted || !credential || !credential.user) return;

        setGoogleLoading(true);
        const fbUser = credential.user;
        const idToken = await fbUser.getIdToken();
        const email = (fbUser.email || '').trim().toLowerCase();
        const fullName =
          (fbUser.displayName || '').trim() ||
          (email ? email.split('@')[0] : 'Google User');

        await completeBackendGoogleProvisioning({
          uid: fbUser.uid,
          email,
          fullName,
          photoUrl: fbUser.photoURL || undefined,
          idToken,
        });
      } catch (redirectErr) {
        if (!isMounted) return;
        const details = extractFirebaseAuthError(redirectErr);
        if (isUserCancelledAuthError(details.code)) {
          setErrorMsg(null);
          return;
        }
        if (isUnauthorizedDomainAuthError(details.code)) {
          setErrorMsg(null);
          setToastNotice(getFriendlyAuthMaintenanceToast(uiLang));
          return;
        }
        console.warn(
          '[Promptron AuthModal] getRedirectResult warning:',
          details
        );
      } finally {
        if (isMounted) {
          setGoogleLoading(false);
        }
      }
    };

    checkRedirectResult();
    return () => {
      isMounted = false;
    };
  }, [completeBackendGoogleProvisioning, uiLang]);

  if (!isOpen) return null;

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginSubmitted(true);
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: loginIdentifier,
          password: loginPassword,
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success || !data.user) {
        setErrorMsg(
          isFa ? data.errorFa || 'خطا در ورود' : data.errorEn || 'Login failed'
        );
        return;
      }
      onLoginSuccess(data.user, data.state);
      onClose();
    } catch {
      const res = authenticateSaasAccount(db, loginIdentifier, loginPassword);
      if (!res.success || !res.user) {
        setErrorMsg(
          isFa ? res.errorFa || 'خطا در ورود' : res.errorEn || 'Login failed'
        );
        return;
      }
      onLoginSuccess(res.user);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const onValidSignupSubmit = async (values: RegistrationFormValues) => {
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const data = await response.json();
      if (!response.ok || !data.success || !data.newUser) {
        setErrorMsg(
          isFa
            ? data.errorFa || 'خطا در ثبت‌نام'
            : data.errorEn || 'Registration failed'
        );
        return;
      }
      resetSignupForm();
      onRegisterSuccess(data.state || data.updatedDb, data.newUser);
      onClose();
    } catch {
      const res = registerCustomerAccount(db, values);
      if (!res.success || !res.updatedDb || !res.newUser) {
        setErrorMsg(
          isFa
            ? res.errorFa || 'خطا در ثبت‌نام'
            : res.errorEn || 'Registration failed'
        );
        return;
      }
      resetSignupForm();
      onRegisterSuccess(res.updatedDb, res.newUser);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  /**
   * Bulletproof Firebase Google OAuth handler:
   * 1. Attempts `signInWithPopup` first (or `signInWithRedirect` directly in known restricted mobile webviews).
   * 2. If `auth/unauthorized-domain` is thrown, captures it gracefully and shows a friendly toast notification
   *    ("Login system is currently undergoing maintenance. Please try again in a few minutes.") without breaking form layout.
   * 3. If `signInWithPopup` fails with popup-blocked or environment-specific errors, automatically falls back to `signInWithRedirect`.
   */
  const handleGoogleOAuthClick = async () => {
    resetMessages();
    setGoogleLoading(true);

    // Proactively use redirect in mobile in-app browsers that block popups entirely
    if (isRestrictedInAppBrowser()) {
      try {
        await signInWithRedirect(
          auth,
          googleAuthProvider,
          browserPopupRedirectResolver
        );
        return;
      } catch (redirectErr) {
        const redirectDetails = extractFirebaseAuthError(redirectErr);
        setGoogleLoading(false);
        if (isUnauthorizedDomainAuthError(redirectDetails.code)) {
          setToastNotice(getFriendlyAuthMaintenanceToast(uiLang));
          return;
        }
        setErrorMsg(
          isFa
            ? 'امکان انتقال به درگاه ورود گوگل در این مرورگر وجود ندارد. لطفاً با نام کاربری وارد شوید.'
            : 'Unable to redirect to Google sign-in in this browser. Please sign in with credentials.'
        );
        return;
      }
    }

    try {
      const credential = await signInWithPopup(
        auth,
        googleAuthProvider,
        browserPopupRedirectResolver
      );
      const fbUser = credential.user;
      const idToken = await fbUser.getIdToken();
      const email = (fbUser.email || '').trim().toLowerCase();
      const fullName =
        (fbUser.displayName || '').trim() ||
        (email ? email.split('@')[0] : 'Google User');

      await completeBackendGoogleProvisioning({
        uid: fbUser.uid,
        email,
        fullName,
        photoUrl: fbUser.photoURL || undefined,
        idToken,
      });
    } catch (popupErr) {
      const details = extractFirebaseAuthError(popupErr);

      // 1. User closed or cancelled the popup window -> keep UI state completely clean
      if (isUserCancelledAuthError(details.code)) {
        console.info(
          `[Promptron AuthModal] Google sign-in popup closed by user (${details.code}).`
        );
        setErrorMsg(null);
        return;
      }

      // 2. Unregistered domain (`auth/unauthorized-domain`) -> show friendly toast notification instead of red inline block
      if (isUnauthorizedDomainAuthError(details.code)) {
        console.warn(
          '[Promptron AuthModal] Domain not registered in Firebase Console (auth/unauthorized-domain). Showing maintenance toast.'
        );
        setErrorMsg(null);
        setToastNotice(getFriendlyAuthMaintenanceToast(uiLang));
        return;
      }

      // 3. Popup blocked or unsupported environment -> automatically fall back to `signInWithRedirect`
      if (shouldFallbackToRedirect(details.code)) {
        try {
          console.info(
            `[Promptron AuthModal] Popup blocked or unsupported (${details.code}). Falling back to signInWithRedirect...`
          );
          await signInWithRedirect(
            auth,
            googleAuthProvider,
            browserPopupRedirectResolver
          );
          return;
        } catch (redirectErr) {
          const redirectDetails = extractFirebaseAuthError(redirectErr);
          if (isUnauthorizedDomainAuthError(redirectDetails.code)) {
            setErrorMsg(null);
            setToastNotice(getFriendlyAuthMaintenanceToast(uiLang));
            return;
          }
          if (!isUserCancelledAuthError(redirectDetails.code)) {
            setErrorMsg(
              isFa
                ? 'امکان باز کردن پنجره یا انتقال به درگاه گوگل وجود ندارد. لطفاً با نام کاربری وارد شوید.'
                : 'Unable to complete Google sign-in redirect. Please sign in with credentials.'
            );
          }
          return;
        }
      }

      // 4. Other network or unexpected auth error
      if (details.code === 'auth/network-request-failed') {
        setErrorMsg(
          isFa
            ? 'ارتباط شبکه با سرویس احراز هویت گوگل برقرار نشد. لطفاً اتصال اینترنت خود را بررسی کنید.'
            : 'Network connection to Google Authentication failed. Please check your internet connection.'
        );
        return;
      }

      console.warn('[Promptron AuthModal] Google OAuth warning:', details);
      setErrorMsg(
        isFa
          ? 'خطا در ارتباط با سرویس احراز هویت گوگل. لطفاً چند لحظه دیگر مجدداً تلاش کنید.'
          : 'Google authentication is temporarily unavailable. Please try again shortly.'
      );
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleForgotSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    const q = recoveryInput.trim().toLowerCase();
    if (!q) {
      setErrorMsg(
        isFa
          ? 'لطفاً ایمیل، نام کاربری یا شماره موبایل خود را وارد کنید.'
          : 'Please enter your email, username, or mobile number.'
      );
      return;
    }
    const found = db.users.find(
      (u) =>
        u.email.toLowerCase() === q ||
        u.username.toLowerCase() === q ||
        u.mobile.trim() === q
    );
    if (found) {
      setRecoveryMessage(
        isFa
          ? 'اگر حساب کاربری با این مشخصات ثبت شده باشد، لینک بازیابی رمز عبور ارسال شد.'
          : 'If an account matches this identifier, a password recovery link has been sent.'
      );
    } else {
      setErrorMsg(
        isFa
          ? 'حسابی با این مشخصات یافت نشد.'
          : 'No account found with this identifier.'
      );
    }
  };

  const renderGoogleOAuthButton = () => (
    <button
      type="button"
      data-testid="google-oauth-button"
      disabled={googleLoading}
      onClick={handleGoogleOAuthClick}
      className="w-full py-2.5 px-4 rounded-2xl bg-white dark:bg-gray-800 hover:bg-[#F8FAFD] dark:hover:bg-gray-700 border border-[#CBD5E1] dark:border-gray-700 hover:border-[#0F172A] dark:hover:border-white text-xs sm:text-sm font-bold text-[#0F172A] dark:text-white flex items-center justify-center gap-2.5 transition-all cursor-pointer disabled:opacity-60"
    >
      {googleLoading ? (
        <Loader2 className="w-4 h-4 animate-spin text-[#0F172A] dark:text-white" />
      ) : (
        <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
          />
          <path
            fill="#FBBC05"
            d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
          />
        </svg>
      )}
      <span>
        {isFa
          ? 'ورود امن با حساب گوگل (Google OAuth)'
          : 'Continue with Google'}
      </span>
    </button>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={
        isFa ? 'ورود و ثبت‌نام حساب کاربری' : 'Account Login and Registration'
      }
    >
      {/* Floating Toast Notification for Graceful OAuth Maintenance / Domain Status */}
      {toastNotice && (
        <div
          role="status"
          aria-live="polite"
          data-testid="oauth-maintenance-toast"
          className="fixed top-5 inset-x-4 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 z-60 max-w-md w-full bg-[#0F172A] dark:bg-gray-800 text-white border border-slate-700/80 rounded-2xl px-4 py-3 shadow-xl flex items-center justify-between gap-3 transition-all"
        >
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-medium leading-relaxed">
            <Info className="w-4 h-4 text-sky-400 shrink-0" />
            <span>{toastNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastNotice(null)}
            aria-label={isFa ? 'بستن اعلان' : 'Dismiss notification'}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="bg-white dark:bg-gray-900 rounded-3xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-5 sm:p-8 border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow relative my-auto">
        <button
          type="button"
          onClick={onClose}
          aria-label={isFa ? 'بستن پنجره' : 'Close'}
          className="p-2 rounded-full hover:bg-[#F1F3F4] dark:hover:bg-gray-800 text-[#5F6368] dark:text-gray-400 transition-colors cursor-pointer absolute top-4 end-4"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Brand Logo & Header */}
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-white dark:bg-gray-800 border border-[#CBD5E1] dark:border-gray-700 flex items-center justify-center p-1.5 mb-3 shadow-2xs overflow-hidden">
            <img
              src={PROMPTRON_LOGO_PATH}
              alt="Promptron Logo"
              width={40}
              height={40}
              decoding="async"
              className="w-full h-full object-contain dark:invert"
            />
          </div>

          <h2 className="font-display text-lg sm:text-xl font-bold text-[#0F172A] dark:text-white">
            {tab === 'login'
              ? isFa
                ? 'ورود به حساب کاربری Promptron'
                : 'Sign In to Promptron'
              : tab === 'signup'
              ? isFa
                ? 'ایجاد حساب کاربری جدید'
                : 'Create Your Account'
              : isFa
              ? 'بازیابی رمز عبور'
              : 'Password Recovery'}
          </h2>
          <p className="text-xs text-[#5F6368] dark:text-gray-300 mt-1">
            {tab === 'login'
              ? isFa
                ? 'با درگاه رسمی گوگل یا نام کاربری خود وارد پلتفرم شوید.'
                : 'Sign in with Google OAuth or your credentials.'
              : tab === 'signup'
              ? isFa
                ? 'با ثبت‌نام در پرامپترون، ۱۰ توکن رایگان و ۷ روز اعتبار آزمایشی دریافت کنید.'
                : 'New accounts receive 10 Free Starter Tokens and 7 days trial validity.'
              : isFa
              ? 'ایمیل یا شماره موبایل ثبت‌شده خود را برای دریافت لینک تغییر رمز وارد کنید.'
              : 'Enter your registered email or mobile number to reset your password.'}
          </p>
        </div>

        {/* Mode Switcher Segmented Control */}
        {tab !== 'forgot' && (
          <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[#F1F3F4] dark:bg-gray-800 mb-6">
            <button
              type="button"
              data-testid="auth-tab-login"
              onClick={() => {
                setTab('login');
                resetMessages();
              }}
              className={`py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                tab === 'login'
                  ? 'bg-[#0F172A] text-white dark:bg-white dark:text-[#0F172A] shadow-2xs'
                  : 'text-[#5F6368] dark:text-gray-400 hover:text-[#0F172A] dark:hover:text-white'
              }`}
            >
              {isFa ? 'ورود به حساب' : 'Sign In'}
            </button>
            <button
              type="button"
              data-testid="auth-tab-signup"
              onClick={() => {
                setTab('signup');
                resetMessages();
              }}
              className={`py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                tab === 'signup'
                  ? 'bg-[#0F172A] text-white dark:bg-white dark:text-[#0F172A] shadow-2xs'
                  : 'text-[#5F6368] dark:text-gray-400 hover:text-[#0F172A] dark:hover:text-white'
              }`}
            >
              {isFa ? 'ثبت‌نام حساب جدید' : 'Create Account'}
            </button>
          </div>
        )}

        {/* LOGIN FORM */}
        {tab === 'login' && (
          <form onSubmit={handleLoginSubmit} className="space-y-4" noValidate>
            {renderGoogleOAuthButton()}

            <div className="relative flex items-center justify-center my-3">
              <div className="border-t border-[#E8EAED] dark:border-gray-700 w-full" />
              <span className="bg-white dark:bg-gray-900 px-3 text-[11px] text-[#5F6368] dark:text-gray-400 whitespace-nowrap">
                {isFa ? 'یا ورود با نام کاربری' : 'or sign in with credentials'}
              </span>
              <div className="border-t border-[#E8EAED] dark:border-gray-700 w-full" />
            </div>

            <div>
              <label
                htmlFor="auth-login-identifier"
                className="block text-xs font-bold text-[#0F172A] dark:text-gray-200 mb-1.5"
              >
                {isFa
                  ? 'نام کاربری، ایمیل یا شماره موبایل'
                  : 'Username, Email, or Mobile Number'}
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[#5F6368] absolute top-3.5 start-3.5" />
                <input
                  id="auth-login-identifier"
                  type="text"
                  dir="ltr"
                  value={loginIdentifier}
                  onChange={(e) => {
                    setLoginIdentifier(e.target.value);
                    setErrorMsg(null);
                  }}
                  placeholder="name@company.com"
                  className={`w-full ps-10 pe-4 py-2.5 rounded-2xl border text-sm text-[#0F172A] dark:text-white text-left focus:outline-none transition-all ${
                    loginSubmitted && loginIdentifier.trim().length < 2
                      ? 'border-[#D93025] bg-[#FCE8E6]/20'
                      : 'border-[#CBD5E1] dark:border-gray-700 bg-[#F8FAFD] dark:bg-gray-800 focus:border-[#0F172A] dark:focus:border-white focus:bg-white dark:focus:bg-gray-900'
                  }`}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="auth-login-password"
                  className="block text-xs font-bold text-[#0F172A] dark:text-gray-200"
                >
                  {isFa ? 'رمز عبور' : 'Password'}
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setTab('forgot');
                    resetMessages();
                  }}
                  className="text-[11px] font-semibold text-[#1A73E8] hover:underline cursor-pointer"
                >
                  {isFa
                    ? 'رمز عبور خود را فراموش کرده‌اید؟'
                    : 'Forgot your password?'}
                </button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#5F6368] absolute top-3.5 start-3.5" />
                <input
                  id="auth-login-password"
                  type="password"
                  dir="ltr"
                  value={loginPassword}
                  onChange={(e) => {
                    setLoginPassword(e.target.value);
                    setErrorMsg(null);
                  }}
                  placeholder="••••••••"
                  className={`w-full ps-10 pe-4 py-2.5 rounded-2xl border text-sm text-[#0F172A] dark:text-white text-left focus:outline-none transition-all ${
                    loginSubmitted && loginPassword.length < 4
                      ? 'border-[#D93025] bg-[#FCE8E6]/20'
                      : 'border-[#CBD5E1] dark:border-gray-700 bg-[#F8FAFD] dark:bg-gray-800 focus:border-[#0F172A] dark:focus:border-white focus:bg-white dark:focus:bg-gray-900'
                  }`}
                />
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="p-3 rounded-2xl bg-[#FCE8E6] border border-[#FAD2CF] text-[#D93025] text-xs font-semibold flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-2xl bg-[#0F172A] hover:bg-black dark:bg-white dark:hover:bg-gray-100 text-white dark:text-[#0F172A] text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{isFa ? 'ورود به حساب کاربری' : 'Sign In'}</span>
            </button>
          </form>
        )}

        {/* STRICT ZOD-VALIDATED REGISTRATION FORM */}
        {tab === 'signup' && (
          <form
            onSubmit={handleHookFormSubmit(onValidSignupSubmit)}
            className="space-y-3.5"
            noValidate
            data-testid="signup-form"
          >
            {renderGoogleOAuthButton()}

            <div className="relative flex items-center justify-center my-2">
              <div className="border-t border-[#E8EAED] dark:border-gray-700 w-full" />
              <span className="bg-white dark:bg-gray-900 px-3 text-[11px] text-[#5F6368] dark:text-gray-400 whitespace-nowrap">
                {isFa ? 'یا ثبت‌نام با فرم مشخصات' : 'or register with details'}
              </span>
              <div className="border-t border-[#E8EAED] dark:border-gray-700 w-full" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#0F172A] dark:text-gray-200 mb-1">
                  {isFa ? 'نام و نام خانوادگی *' : 'Full Name *'}
                </label>
                <input
                  type="text"
                  data-testid="signup-fullname-input"
                  {...register('fullName')}
                  placeholder={isFa ? 'نام کامل شما' : 'Your Full Name'}
                  className={`w-full px-3.5 py-2.5 rounded-2xl border text-xs sm:text-sm text-[#0F172A] dark:text-white focus:outline-none transition-all ${
                    signupErrors.fullName
                      ? 'border-[#D93025] bg-[#FCE8E6]/20'
                      : 'border-[#CBD5E1] dark:border-gray-700 bg-[#F8FAFD] dark:bg-gray-800 focus:border-[#0F172A]'
                  }`}
                />
                {signupErrors.fullName && (
                  <p
                    data-testid="signup-error-fullName"
                    className="mt-1 text-[11px] font-semibold text-[#D93025]"
                  >
                    {signupErrors.fullName.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0F172A] dark:text-gray-200 mb-1">
                  {isFa ? 'نام کاربری انگلیسی *' : 'Username *'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  data-testid="signup-username-input"
                  {...register('username')}
                  placeholder="username"
                  className={`w-full px-3.5 py-2.5 rounded-2xl border text-xs sm:text-sm text-[#0F172A] dark:text-white text-left focus:outline-none transition-all ${
                    signupErrors.username
                      ? 'border-[#D93025] bg-[#FCE8E6]/20'
                      : 'border-[#CBD5E1] dark:border-gray-700 bg-[#F8FAFD] dark:bg-gray-800 focus:border-[#0F172A]'
                  }`}
                />
                {signupErrors.username && (
                  <p
                    data-testid="signup-error-username"
                    className="mt-1 text-[11px] font-semibold text-[#D93025]"
                  >
                    {signupErrors.username.message}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#0F172A] dark:text-gray-200 mb-1">
                  {isFa ? 'آدرس ایمیل *' : 'Email Address *'}
                </label>
                <div className="relative">
                  <Mail className="w-3.5 h-3.5 text-[#5F6368] absolute top-3.5 start-3" />
                  <input
                    type="email"
                    dir="ltr"
                    data-testid="signup-email-input"
                    {...register('email')}
                    placeholder="name@domain.com"
                    className={`w-full ps-8 pe-3 py-2.5 rounded-2xl border text-xs sm:text-sm text-[#0F172A] dark:text-white text-left focus:outline-none transition-all ${
                      signupErrors.email
                        ? 'border-[#D93025] bg-[#FCE8E6]/20'
                        : 'border-[#CBD5E1] dark:border-gray-700 bg-[#F8FAFD] dark:bg-gray-800 focus:border-[#0F172A]'
                    }`}
                  />
                </div>
                {signupErrors.email && (
                  <p
                    data-testid="signup-error-email"
                    className="mt-1 text-[11px] font-semibold text-[#D93025]"
                  >
                    {signupErrors.email.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0F172A] dark:text-gray-200 mb-1">
                  {isFa
                    ? 'شماره موبایل (۱۱ رقم) *'
                    : 'Mobile Number (11 digits) *'}
                </label>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 text-[#5F6368] absolute top-3.5 start-3" />
                  <input
                    type="tel"
                    dir="ltr"
                    inputMode="numeric"
                    maxLength={11}
                    data-testid="signup-mobile-input"
                    {...register('mobile')}
                    placeholder="09123456789"
                    className={`w-full ps-8 pe-3 py-2.5 rounded-2xl border text-xs sm:text-sm text-[#0F172A] dark:text-white text-left font-mono focus:outline-none transition-all ${
                      signupErrors.mobile
                        ? 'border-[#D93025] bg-[#FCE8E6]/20'
                        : 'border-[#CBD5E1] dark:border-gray-700 bg-[#F8FAFD] dark:bg-gray-800 focus:border-[#0F172A]'
                    }`}
                  />
                </div>
                {signupErrors.mobile && (
                  <p
                    data-testid="signup-error-mobile"
                    className="mt-1 text-[11px] font-semibold text-[#D93025]"
                  >
                    {signupErrors.mobile.message}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0F172A] dark:text-gray-200 mb-1">
                {isFa ? 'کد ملی (۱۰ رقم عددی) *' : 'National ID (10 digits) *'}
              </label>
              <div className="relative">
                <CreditCard className="w-3.5 h-3.5 text-[#5F6368] absolute top-3.5 start-3" />
                <input
                  type="text"
                  dir="ltr"
                  inputMode="numeric"
                  maxLength={10}
                  data-testid="signup-nationalid-input"
                  {...register('nationalId')}
                  placeholder="0012345678"
                  className={`w-full ps-8 pe-3 py-2.5 rounded-2xl border text-xs sm:text-sm text-[#0F172A] dark:text-white text-left font-mono focus:outline-none transition-all ${
                    signupErrors.nationalId
                      ? 'border-[#D93025] bg-[#FCE8E6]/20'
                      : 'border-[#CBD5E1] dark:border-gray-700 bg-[#F8FAFD] dark:bg-gray-800 focus:border-[#0F172A]'
                  }`}
                />
              </div>
              {signupErrors.nationalId && (
                <p
                  data-testid="signup-error-nationalId"
                  className="mt-1 text-[11px] font-semibold text-[#D93025]"
                >
                  {signupErrors.nationalId.message}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#0F172A] dark:text-gray-200 mb-1">
                  {isFa
                    ? 'رمز عبور (حداقل ۸ کاراکتر) *'
                    : 'Password (min 8 chars) *'}
                </label>
                <input
                  type="password"
                  dir="ltr"
                  data-testid="signup-password-input"
                  {...register('password')}
                  placeholder="••••••••"
                  className={`w-full px-3.5 py-2.5 rounded-2xl border text-xs sm:text-sm text-[#0F172A] dark:text-white text-left focus:outline-none transition-all ${
                    signupErrors.password
                      ? 'border-[#D93025] bg-[#FCE8E6]/20'
                      : 'border-[#CBD5E1] dark:border-gray-700 bg-[#F8FAFD] dark:bg-gray-800 focus:border-[#0F172A]'
                  }`}
                />
                {signupErrors.password && (
                  <p
                    data-testid="signup-error-password"
                    className="mt-1 text-[11px] font-semibold text-[#D93025]"
                  >
                    {signupErrors.password.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0F172A] dark:text-gray-200 mb-1">
                  {isFa ? 'تکرار رمز عبور *' : 'Confirm Password *'}
                </label>
                <input
                  type="password"
                  dir="ltr"
                  data-testid="signup-confirmpassword-input"
                  {...register('confirmPassword')}
                  placeholder="••••••••"
                  className={`w-full px-3.5 py-2.5 rounded-2xl border text-xs sm:text-sm text-[#0F172A] dark:text-white text-left focus:outline-none transition-all ${
                    signupErrors.confirmPassword
                      ? 'border-[#D93025] bg-[#FCE8E6]/20'
                      : 'border-[#CBD5E1] dark:border-gray-700 bg-[#F8FAFD] dark:bg-gray-800 focus:border-[#0F172A]'
                  }`}
                />
                {signupErrors.confirmPassword && (
                  <p
                    data-testid="signup-error-confirmPassword"
                    className="mt-1 text-[11px] font-semibold text-[#D93025]"
                  >
                    {signupErrors.confirmPassword.message}
                  </p>
                )}
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="p-3 rounded-2xl bg-[#FCE8E6] border border-[#FAD2CF] text-[#D93025] text-xs font-semibold flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              data-testid="signup-submit-button"
              disabled={submitting}
              className="w-full py-3 rounded-2xl bg-[#0F172A] hover:bg-black dark:bg-white dark:hover:bg-gray-100 text-white dark:text-[#0F172A] text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              <span>
                {isFa ? 'تکمیل ثبت‌نام و ایجاد حساب' : 'Create Account'}
              </span>
            </button>
          </form>
        )}

        {/* FORGOT PASSWORD FORM */}
        {tab === 'forgot' && (
          <form onSubmit={handleForgotSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-[#0F172A] dark:text-gray-200 mb-1.5">
                {isFa
                  ? 'ایمیل، نام کاربری یا شماره موبایل'
                  : 'Email, Username, or Mobile Number'}
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[#5F6368] absolute top-3.5 start-3.5" />
                <input
                  type="text"
                  dir="ltr"
                  value={recoveryInput}
                  onChange={(e) => setRecoveryInput(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full ps-10 pe-4 py-2.5 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#CBD5E1] dark:border-gray-700 text-sm text-[#0F172A] dark:text-white text-left focus:outline-none focus:border-[#0F172A]"
                />
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-2xl bg-[#FCE8E6] text-[#D93025] text-xs font-semibold">
                {errorMsg}
              </div>
            )}

            {recoveryMessage && (
              <div className="p-3 rounded-2xl bg-[#E6F4EA] text-[#1E8E3E] text-xs font-semibold">
                {recoveryMessage}
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  resetMessages();
                }}
                className="flex-1 py-2.5 rounded-2xl bg-[#F1F3F4] dark:bg-gray-800 text-xs font-bold text-[#5F6368] dark:text-gray-300 hover:text-[#0F172A] cursor-pointer"
              >
                {isFa ? 'بازگشت به ورود' : 'Back to Login'}
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-2xl bg-[#0F172A] text-xs font-bold text-white hover:bg-black cursor-pointer"
              >
                {isFa ? 'ارسال لینک بازیابی' : 'Send Recovery Link'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

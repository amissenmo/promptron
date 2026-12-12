import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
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
  authenticateWithGoogleOAuth,
  getLocalizedAuthErrorMessage,
  syncUserToFirestore,
} from '../lib/firebase';
import {
  getRegistrationSchema,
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

  // Strict Registration Form powered by React Hook Form + Localized Zod Schema
  const localizedRegistrationSchema = useMemo(
    () => getRegistrationSchema(uiLang),
    [uiLang]
  );

  const {
    register,
    handleSubmit: handleHookFormSubmit,
    formState: { errors: signupErrors },
    reset: resetSignupForm,
    clearErrors: clearSignupErrors,
  } = useForm<RegistrationFormValues>({
    resolver: zodResolver(localizedRegistrationSchema),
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

  // Clear stale validation messages in previous language when uiLang toggles
  useEffect(() => {
    clearSignupErrors();
  }, [uiLang, clearSignupErrors]);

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
      displayName?: string;
      photoUrl?: string;
      photoURL?: string;
      idToken?: string;
    }) => {
      const response = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          uid: payload.uid,
          email: payload.email,
          displayName: payload.displayName || payload.fullName,
          fullName: payload.fullName,
          photoURL: payload.photoURL || payload.photoUrl,
          photoUrl: payload.photoUrl || payload.photoURL,
          idToken: payload.idToken,
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success || !data.user) {
        throw new Error(
          (isFa ? data.errorFa : data.errorEn) || 'Google authentication failed'
        );
      }
      if (data.sessionToken) {
        try {
          window.localStorage.setItem(
            'promptron_session_token',
            String(data.sessionToken)
          );
        } catch {
          // ignore storage errors
        }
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

  // Note: `getRedirectResult` is processed exclusively on top-level App mount so
  // returning from `signInWithRedirect` always completes even when AuthModal is closed.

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
        credentials: 'include',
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
      if (data.sessionToken) {
        try {
          window.localStorage.setItem(
            'promptron_session_token',
            String(data.sessionToken)
          );
        } catch {
          // ignore storage errors
        }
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
        credentials: 'include',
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
      if (data.sessionToken) {
        try {
          window.localStorage.setItem(
            'promptron_session_token',
            String(data.sessionToken)
          );
        } catch {
          // ignore storage errors
        }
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
   * End-to-end Google OAuth handler:
   * - Uses `signInWithPopup` with automatic fallback to `signInWithRedirect` on popup-blocked,
   *   cancelled-popup-request, or restricted mobile in-app webviews.
   * - Surfaces localized FA/EN toast/error messages for `auth/unauthorized-domain`,
   *   `auth/network-request-failed`, and `auth/popup-closed-by-user` with `console.error` diagnostics.
   */
  const handleGoogleOAuthClick = async () => {
    resetMessages();
    setGoogleLoading(true);

    try {
      const result = await authenticateWithGoogleOAuth();

      if (result.status === 'redirecting') {
        const notice = getLocalizedAuthErrorMessage(
          result.errorCode || 'auth/popup-blocked',
          uiLang
        );
        setToastNotice(notice.message);
        return;
      }

      if (result.status === 'authenticated' && result.user) {
        await completeBackendGoogleProvisioning(result.user);
        return;
      }

      if (result.status === 'cancelled') {
        const notice = getLocalizedAuthErrorMessage(
          result.errorCode || 'auth/popup-closed-by-user',
          uiLang
        );
        setErrorMsg(null);
        setToastNotice(notice.message);
        return;
      }

      const localized = getLocalizedAuthErrorMessage(
        result.errorCode || 'auth/unknown',
        uiLang
      );
      if (localized.isToast) {
        setErrorMsg(null);
        setToastNotice(localized.message);
      } else {
        setErrorMsg(localized.message);
      }
    } catch (err) {
      console.error('[Promptron AuthModal] Google OAuth backend sync failed:', err);
      setErrorMsg(
        err instanceof Error && err.message
          ? err.message
          : isFa
          ? 'خطا در تکمیل ورود با حساب گوگل. لطفاً مجدداً تلاش کنید.'
          : 'Failed to complete Google sign-in. Please try again.'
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
      className="w-full min-h-[44px] py-2.5 px-4 rounded-2xl bg-white dark:bg-gray-800 hover:bg-[#F8FAFD] dark:hover:bg-gray-700 border border-[#CBD5E1] dark:border-gray-700 hover:border-[#0F172A] dark:hover:border-white text-xs sm:text-sm font-bold text-[#0F172A] dark:text-white flex items-center justify-center gap-2.5 transition-all cursor-pointer disabled:opacity-60"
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
        {isFa ? 'ورود با گوگل' : 'Continue with Google'}
      </span>
    </button>
  );

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto"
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
          className="fixed top-4 inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 z-[70] max-w-[calc(100vw-1.5rem)] sm:max-w-md w-full bg-[#0F172A] dark:bg-gray-800 text-white border border-slate-700/80 rounded-2xl px-4 py-3 shadow-xl flex items-center justify-between gap-3 transition-all"
        >
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-medium leading-relaxed min-w-0">
            <Info className="w-4 h-4 text-sky-400 shrink-0" />
            <span className="min-w-0 break-words">{toastNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastNotice(null)}
            aria-label={isFa ? 'بستن اعلان' : 'Dismiss notification'}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="bg-white dark:bg-gray-900 rounded-3xl max-w-lg w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-8 border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow relative my-auto">
        <button
          type="button"
          onClick={onClose}
          aria-label={isFa ? 'بستن پنجره' : 'Close'}
          className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-2 rounded-full hover:bg-[#F1F3F4] dark:hover:bg-gray-800 text-[#5F6368] dark:text-gray-400 transition-colors cursor-pointer absolute top-3 end-3 sm:top-4 sm:end-4 inline-flex items-center justify-center"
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
                ? 'ورود به Promptron'
                : 'Sign In to Promptron'
              : tab === 'signup'
              ? isFa
                ? 'ساخت حساب کاربری'
                : 'Create Account'
              : isFa
              ? 'بازیابی رمز عبور'
              : 'Reset Password'}
          </h2>
          <p className="text-xs text-[#5F6368] dark:text-gray-300 mt-1">
            {tab === 'login'
              ? isFa
                ? 'با گوگل یا نام کاربری وارد شوید.'
                : 'Sign in with Google or your credentials.'
              : tab === 'signup'
              ? isFa
                ? '۱۰ توکن هدیه + ۷ روز اعتبار رایگان.'
                : '10 free tokens + 7-day trial included.'
              : isFa
              ? 'ایمیل یا موبایل خود را وارد کنید.'
              : 'Enter your registered email or mobile.'}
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
              className={`py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                tab === 'login'
                  ? 'bg-[#0F172A] text-white dark:bg-white dark:text-[#0F172A] shadow-2xs'
                  : 'text-[#5F6368] dark:text-gray-400 hover:text-[#0F172A] dark:hover:text-white'
              }`}
            >
              {isFa ? 'ورود' : 'Sign In'}
            </button>
            <button
              type="button"
              data-testid="auth-tab-signup"
              onClick={() => {
                setTab('signup');
                resetMessages();
              }}
              className={`py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                tab === 'signup'
                  ? 'bg-[#0F172A] text-white dark:bg-white dark:text-[#0F172A] shadow-2xs'
                  : 'text-[#5F6368] dark:text-gray-400 hover:text-[#0F172A] dark:hover:text-white'
              }`}
            >
              {isFa ? 'ثبت‌نام' : 'Sign Up'}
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
                {isFa ? 'یا با نام کاربری' : 'or with credentials'}
              </span>
              <div className="border-t border-[#E8EAED] dark:border-gray-700 w-full" />
            </div>

            <div>
              <label
                htmlFor="auth-login-identifier"
                className="block text-xs font-bold text-[#0F172A] dark:text-gray-200 mb-1.5"
              >
                {isFa ? 'نام کاربری، ایمیل یا موبایل' : 'Username, Email, or Mobile'}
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
              <span>{isFa ? 'ورود' : 'Sign In'}</span>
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
              <span>{isFa ? 'ایجاد حساب' : 'Create Account'}</span>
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

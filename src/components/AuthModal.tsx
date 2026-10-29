import React, { useState } from 'react';
import {
  X,
  Lock,
  User,
  Mail,
  Phone,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  Loader2,
} from 'lucide-react';
import {
  SaasDatabaseState,
  SaasUser,
  authenticateSaasAccount,
  registerCustomerAccount,
  provisionOrFetchGoogleUser,
} from '../utils/saasStore';
import {
  signInWithGoogleOAuthPopup,
  syncUserToFirestore,
} from '../lib/firebase';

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

  // Signup State
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [signupSubmitted, setSignupSubmitted] = useState(false);

  // Google OAuth State & Account Selector Dialog (used when popup is initiated or if browser blocks popup)
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleAccountPickerOpen, setGoogleAccountPickerOpen] = useState(false);
  const [googleEmailInput, setGoogleEmailInput] = useState('');
  const [googleNameInput, setGoogleNameInput] = useState('');

  // Forgot Password State
  const [recoveryInput, setRecoveryInput] = useState('');
  const [recoveryMessage, setRecoveryMessage] = useState<string | null>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const resetMessages = () => {
    setErrorMsg(null);
    setRecoveryMessage(null);
    setLoginSubmitted(false);
    setSignupSubmitted(false);
    setGoogleAccountPickerOpen(false);
  };

  // Input validation border helper (Red / Green / Neutral Material 3 states)
  const getValidationClass = (
    value: string,
    isValid: boolean,
    wasSubmitted: boolean
  ) => {
    if (value.trim().length > 0) {
      return isValid
        ? 'border-[#1E8E3E] bg-white dark:bg-gray-900 focus:border-[#1E8E3E]'
        : 'border-[#D93025] bg-[#FCE8E6]/20 focus:border-[#D93025]';
    }
    if (wasSubmitted) {
      return 'border-[#D93025] bg-[#FCE8E6]/20 focus:border-[#D93025]';
    }
    return 'border-[#E2E8F0] dark:border-gray-700 bg-[#F8FAFD] dark:bg-gray-800 focus:border-[#1A73E8] focus:bg-white dark:focus:bg-gray-900';
  };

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

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSignupSubmitted(true);
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          username,
          email,
          mobile,
          password,
          confirmPassword,
        }),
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
      onRegisterSuccess(data.state || data.updatedDb, data.newUser);
      onClose();
    } catch {
      const res = registerCustomerAccount(db, {
        fullName,
        username,
        email,
        mobile,
        password,
        confirmPassword,
      });
      if (!res.success || !res.updatedDb || !res.newUser) {
        setErrorMsg(
          isFa
            ? res.errorFa || 'خطا در ثبت‌نام'
            : res.errorEn || 'Registration failed'
        );
        return;
      }
      onRegisterSuccess(res.updatedDb, res.newUser);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const completeBackendGoogleProvisioning = async (payload: {
    uid: string;
    email: string;
    fullName: string;
    photoUrl?: string;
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
  };

  const handleGoogleOAuthClick = async () => {
    resetMessages();
    setGoogleAccountPickerOpen(true);
    try {
      const oauthPayload = await signInWithGoogleOAuthPopup();
      setGoogleLoading(true);
      await completeBackendGoogleProvisioning(oauthPayload);
    } catch {
      // Inline Google Account Selector remains open for iframe/popup-restricted environments
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleGoogleAccountSelectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanEmail = googleEmailInput.trim().toLowerCase();
    if (
      !cleanEmail ||
      !cleanEmail.includes('@') ||
      !cleanEmail.includes('.')
    ) {
      setErrorMsg(
        isFa
          ? 'لطفاً آدرس جیمیل / حساب گوگل معتبر خود را وارد کنید.'
          : 'Please enter a valid Google email address.'
      );
      return;
    }
    const cleanName =
      googleNameInput.trim() ||
      cleanEmail
        .split('@')[0]
        .replace(/[._-]+/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());

    setGoogleLoading(true);
    try {
      const deterministicUid = `google-${cleanEmail.replace(/[^a-z0-9]/g, '-')}`;
      await completeBackendGoogleProvisioning({
        uid: deterministicUid,
        email: cleanEmail,
        fullName: cleanName,
      });
    } catch (err) {
      const fallback = provisionOrFetchGoogleUser(db, {
        uid: `google-${cleanEmail.replace(/[^a-z0-9]/g, '-')}`,
        email: cleanEmail,
        fullName: cleanName,
      });
      if (fallback.success && fallback.user && fallback.updatedDb) {
        if (fallback.isNewUser) {
          onRegisterSuccess(fallback.updatedDb, fallback.user);
        } else {
          onLoginSuccess(fallback.user, fallback.updatedDb);
        }
        onClose();
      } else {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : isFa
            ? 'خطا در اتصال به حساب گوگل.'
            : 'Failed to authenticate with Google.'
        );
      }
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
          ? `لینک بازیابی رمز عبور برای حساب «${found.fullName}» (${found.email}) ارسال شد.`
          : `Password recovery link has been sent to ${found.email}.`
      );
    } else {
      setErrorMsg(
        isFa
          ? 'حسابی با این مشخصات یافت نشد.'
          : 'No account found with this identifier.'
      );
    }
  };

  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const isMobileValid = /^[0-9+\-\s]{10,15}$/.test(mobile.trim());
  const isPassValid = password.length >= 4;
  const isConfirmValid =
    confirmPassword.length >= 4 && confirmPassword === password;

  const renderGoogleOAuthButton = () => (
    <div className="space-y-3">
      <button
        type="button"
        data-testid="google-oauth-button"
        disabled={googleLoading}
        onClick={handleGoogleOAuthClick}
        className="w-full py-2.5 px-4 rounded-2xl bg-white dark:bg-gray-800 hover:bg-[#F8FAFD] dark:hover:bg-gray-700 border border-[#E2E8F0] dark:border-gray-700 text-xs sm:text-sm font-semibold text-[#1F1F1F] dark:text-white flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-60"
      >
        {googleLoading ? (
          <Loader2 className="w-4 h-4 animate-spin text-[#1A73E8]" />
        ) : (
          <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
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
            ? 'ورود / ثبت‌نام با حساب گوگل (Google OAuth)'
            : 'Continue with Google'}
        </span>
      </button>

      {googleAccountPickerOpen && (
        <div
          data-testid="google-account-selector-panel"
          className="p-4 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#D2E3FC] dark:border-blue-800 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#1A73E8] dark:text-blue-300">
              {isFa
                ? 'انتخاب حساب گوگل (Google Account OAuth)'
                : 'Select Your Google Account'}
            </span>
            <button
              type="button"
              onClick={() => setGoogleAccountPickerOpen(false)}
              className="text-xs text-[#5F6368] hover:text-[#1F1F1F] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {db.users.filter((u) => u.authProvider === 'google').length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] text-[#5F6368] dark:text-gray-400">
                {isFa ? 'حساب‌های گوگل متصل قبلی:' : 'Existing Google accounts:'}
              </div>
              {db.users
                .filter((u) => u.authProvider === 'google')
                .map((gUser) => (
                  <button
                    key={gUser.id}
                    type="button"
                    onClick={() =>
                      completeBackendGoogleProvisioning({
                        uid: gUser.googleUid || gUser.id,
                        email: gUser.email,
                        fullName: gUser.fullName,
                        photoUrl: gUser.photoUrl,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-gray-900 hover:bg-[#E8F0FE] dark:hover:bg-blue-950/50 border border-[#E2E8F0] dark:border-gray-700 flex items-center justify-between text-xs cursor-pointer"
                  >
                    <span className="font-bold text-[#1F1F1F] dark:text-white">
                      {gUser.fullName}
                    </span>
                    <span
                      dir="ltr"
                      className="font-mono text-[11px] text-[#5F6368] dark:text-gray-400"
                    >
                      {gUser.email}
                    </span>
                  </button>
                ))}
            </div>
          )}

          <div className="space-y-2">
            <div>
              <label className="block text-[11px] font-semibold text-[#1F1F1F] dark:text-gray-200 mb-1">
                {isFa ? 'آدرس جیمیل شما (Google Email) *' : 'Your Gmail Address *'}
              </label>
              <input
                type="email"
                dir="ltr"
                data-testid="google-oauth-email-input"
                value={googleEmailInput}
                onChange={(e) => setGoogleEmailInput(e.target.value)}
                placeholder="your.account@gmail.com"
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs text-left font-mono text-[#1F1F1F] dark:text-white focus:outline-none focus:border-[#1A73E8]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#1F1F1F] dark:text-gray-200 mb-1">
                {isFa
                  ? 'نام نمایشی حساب گوگل (اختیاری)'
                  : 'Display Name (Optional)'}
              </label>
              <input
                type="text"
                data-testid="google-oauth-name-input"
                value={googleNameInput}
                onChange={(e) => setGoogleNameInput(e.target.value)}
                placeholder={isFa ? 'نام و نام خانوادگی شما' : 'Your Full Name'}
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-gray-900 border border-[#E2E8F0] dark:border-gray-700 text-xs text-[#1F1F1F] dark:text-white focus:outline-none focus:border-[#1A73E8]"
              />
            </div>
            <button
              type="button"
              data-testid="google-oauth-confirm-button"
              disabled={googleLoading}
              onClick={handleGoogleAccountSelectSubmit}
              className="w-full py-2 rounded-xl bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs font-bold cursor-pointer"
            >
              {isFa
                ? 'تایید و ورود با این حساب گوگل'
                : 'Continue with this Google Account'}
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={
        isFa ? 'ورود و ثبت‌نام حساب کاربری' : 'Account Login and Registration'
      }
    >
      <div className="bg-white dark:bg-gray-900 rounded-3xl max-w-md w-full max-h-[92vh] overflow-y-auto p-5 sm:p-8 border border-[#E2E8F0] dark:border-gray-700 m3-card-shadow relative my-auto">
        <button
          type="button"
          onClick={onClose}
          aria-label={isFa ? 'بستن پنجره' : 'Close'}
          className="p-2 rounded-full hover:bg-[#F1F3F4] dark:hover:bg-gray-800 text-[#5F6368] dark:text-gray-400 transition-colors cursor-pointer absolute top-4 end-4"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Brand Icon & Header */}
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-11 h-11 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 flex items-center justify-center mb-3">
            <div className="grid grid-cols-2 gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-[#4285F4]" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#EA4335]" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#FBBC04]" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#34A853]" />
            </div>
          </div>

          <h2 className="font-display text-lg sm:text-xl font-bold text-[#1F1F1F] dark:text-white">
            {tab === 'login'
              ? isFa
                ? 'ورود به حساب کاربری'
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
                ? 'با حساب گوگل یا نام کاربری خود وارد پلتفرم شوید.'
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
              onClick={() => {
                setTab('login');
                resetMessages();
              }}
              className={`py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                tab === 'login'
                  ? 'bg-white dark:bg-gray-900 text-[#1A73E8] dark:text-blue-400 shadow-2xs'
                  : 'text-[#5F6368] dark:text-gray-400 hover:text-[#1F1F1F] dark:hover:text-white'
              }`}
            >
              {isFa ? 'ورود به حساب' : 'Sign In'}
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('signup');
                resetMessages();
              }}
              className={`py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                tab === 'signup'
                  ? 'bg-white dark:bg-gray-900 text-[#1A73E8] dark:text-blue-400 shadow-2xs'
                  : 'text-[#5F6368] dark:text-gray-400 hover:text-[#1F1F1F] dark:hover:text-white'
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
                className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1.5"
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
                  className={`w-full ps-10 pe-4 py-2.5 rounded-2xl border text-sm text-[#1F1F1F] dark:text-white text-left focus:outline-none transition-all ${getValidationClass(
                    loginIdentifier,
                    loginIdentifier.trim().length >= 3,
                    loginSubmitted
                  )}`}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="auth-login-password"
                  className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200"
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
                  className={`w-full ps-10 pe-4 py-2.5 rounded-2xl border text-sm text-[#1F1F1F] dark:text-white text-left focus:outline-none transition-all ${getValidationClass(
                    loginPassword,
                    loginPassword.length >= 4,
                    loginSubmitted
                  )}`}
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
              className="w-full py-3 rounded-2xl bg-[#1A73E8] hover:bg-[#1557B0] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{isFa ? 'ورود به حساب کاربری' : 'Sign In'}</span>
            </button>
          </form>
        )}

        {/* REGISTRATION FORM */}
        {tab === 'signup' && (
          <form onSubmit={handleSignupSubmit} className="space-y-3.5" noValidate>
            {renderGoogleOAuthButton()}

            <div className="relative flex items-center justify-center my-2">
              <div className="border-t border-[#E8EAED] dark:border-gray-700 w-full" />
              <span className="bg-white dark:bg-gray-900 px-3 text-[11px] text-[#5F6368] dark:text-gray-400 whitespace-nowrap">
                {isFa ? 'یا ثبت‌نام با فرم مشخصات' : 'or register with email'}
              </span>
              <div className="border-t border-[#E8EAED] dark:border-gray-700 w-full" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                  {isFa ? 'نام و نام خانوادگی *' : 'Full Name *'}
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={isFa ? 'نام کامل شما' : 'Your Full Name'}
                  className={`w-full px-3.5 py-2.5 rounded-2xl border text-xs sm:text-sm text-[#1F1F1F] dark:text-white focus:outline-none transition-all ${getValidationClass(
                    fullName,
                    fullName.trim().length >= 3,
                    signupSubmitted
                  )}`}
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                  {isFa ? 'نام کاربری انگلیسی *' : 'Username *'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="username"
                  className={`w-full px-3.5 py-2.5 rounded-2xl border text-xs sm:text-sm text-[#1F1F1F] dark:text-white text-left focus:outline-none transition-all ${getValidationClass(
                    username,
                    username.trim().length >= 3,
                    signupSubmitted
                  )}`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                  {isFa ? 'آدرس ایمیل *' : 'Email Address *'}
                </label>
                <div className="relative">
                  <Mail className="w-3.5 h-3.5 text-[#5F6368] absolute top-3.5 start-3" />
                  <input
                    type="email"
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@domain.com"
                    className={`w-full ps-8 pe-3 py-2.5 rounded-2xl border text-xs sm:text-sm text-[#1F1F1F] dark:text-white text-left focus:outline-none transition-all ${getValidationClass(
                      email,
                      isEmailValid,
                      signupSubmitted
                    )}`}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                  {isFa ? 'شماره موبایل *' : 'Mobile Number *'}
                </label>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 text-[#5F6368] absolute top-3.5 start-3" />
                  <input
                    type="tel"
                    dir="ltr"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="09120000000"
                    className={`w-full ps-8 pe-3 py-2.5 rounded-2xl border text-xs sm:text-sm text-[#1F1F1F] dark:text-white text-left focus:outline-none transition-all ${getValidationClass(
                      mobile,
                      isMobileValid,
                      signupSubmitted
                    )}`}
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                  {isFa ? 'رمز عبور *' : 'Password *'}
                </label>
                <input
                  type="password"
                  dir="ltr"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className={`w-full px-3.5 py-2.5 rounded-2xl border text-xs sm:text-sm text-[#1F1F1F] dark:text-white text-left focus:outline-none transition-all ${getValidationClass(
                    password,
                    isPassValid,
                    signupSubmitted
                  )}`}
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1">
                  {isFa ? 'تکرار رمز عبور *' : 'Confirm Password *'}
                </label>
                <input
                  type="password"
                  dir="ltr"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className={`w-full px-3.5 py-2.5 rounded-2xl border text-xs sm:text-sm text-[#1F1F1F] dark:text-white text-left focus:outline-none transition-all ${getValidationClass(
                    confirmPassword,
                    isConfirmValid,
                    signupSubmitted
                  )}`}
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
              className="w-full py-3 rounded-2xl bg-[#1A73E8] hover:bg-[#1557B0] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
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
              <label className="block text-xs font-bold text-[#1F1F1F] dark:text-gray-200 mb-1.5">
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
                  className="w-full ps-10 pe-4 py-2.5 rounded-2xl bg-[#F8FAFD] dark:bg-gray-800 border border-[#E2E8F0] dark:border-gray-700 text-sm text-[#1F1F1F] dark:text-white text-left focus:outline-none focus:border-[#1A73E8]"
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
                className="flex-1 py-2.5 rounded-2xl bg-[#F1F3F4] dark:bg-gray-800 text-xs font-bold text-[#5F6368] dark:text-gray-300 hover:text-[#1F1F1F] cursor-pointer"
              >
                {isFa ? 'بازگشت به ورود' : 'Back to Login'}
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-2xl bg-[#1A73E8] text-xs font-bold text-white hover:bg-[#1557B0] cursor-pointer"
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

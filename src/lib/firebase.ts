import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut as firebaseSignOut,
  browserLocalPersistence,
  browserSessionPersistence,
  inMemoryPersistence,
  browserPopupRedirectResolver,
  setPersistence,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  setLogLevel,
  doc,
  setDoc,
  getDoc,
  getDocFromServer,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { SaasUser } from '../utils/saasStore';

export const firebaseApp = initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);

// Silence noisy internal SDK transport timeout banners on VPN/proxied networks;
// structured application errors are still explicitly surfaced via handleFirestoreError.
if (typeof window !== 'undefined') {
  setLogLevel('silent');
}

export const firestoreDb = (() => {
  if (typeof window !== 'undefined') {
    try {
      // Force long-polling in browsers to avoid 10s WebChannel streaming hangs behind proxies/VPNs.
      return initializeFirestore(
        firebaseApp,
        {
          experimentalForceLongPolling: true,
          ignoreUndefinedProperties: true,
        },
        firebaseConfig.firestoreDatabaseId
      );
    } catch {
      return getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);
    }
  }
  return getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);
})();

export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({
  prompt: 'select_account',
});

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testFirestoreConnection() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }
  try {
    await Promise.race([
      getDocFromServer(doc(firestoreDb, 'test', 'connection')),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('firestore-connection-timeout')), 6000)
      ),
    ]);
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.warn('Firestore operating in offline fallback mode; Express backend remains active.');
    }
  }
}

if (typeof window !== 'undefined') {
  testFirestoreConnection();
}

/**
 * Syncs a user record into Firestore `/users/{uid}` when authenticated via Firebase Auth.
 */
export async function syncUserToFirestore(user: SaasUser): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== user.id) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  try {
    await Promise.race([
      (async () => {
        const existingSnap = await getDoc(doc(firestoreDb, 'users', user.id));
        if (!existingSnap.exists()) {
          await setDoc(doc(firestoreDb, 'users', user.id), {
            id: user.id,
            role: user.role,
            fullName: user.fullName,
            username: user.username,
            email: user.email,
            mobile: user.mobile || '',
            nationalId: user.nationalId || '',
            bio: user.bio || '',
            photoUrl: user.photoUrl || '',
            authProvider: user.authProvider || 'google',
            tokens: Math.min(10, user.tokens),
            activePackageTitleFa: user.activePackageTitleFa,
            activePackageTitleEn: user.activePackageTitleEn,
            remainingDays: user.remainingDays,
            totalValidityDays: user.totalValidityDays,
            status: user.status,
            createdAt: user.createdAt,
          });
        }
      })(),
      new Promise<void>((resolve) => setTimeout(resolve, 5000)),
    ]);
  } catch {
    // Backend API remains authoritative if Firestore write rule or network restricts access
  }
}

export interface GoogleOAuthUserPayload {
  uid: string;
  email: string;
  fullName: string;
  displayName?: string;
  photoUrl?: string;
  photoURL?: string;
  idToken?: string;
}

export interface FirebaseAuthErrorDetails {
  code: string;
  message: string;
  origin: string;
  authDomain: string;
}

export interface GoogleOAuthAttemptResult {
  status: 'authenticated' | 'redirecting' | 'cancelled' | 'error';
  user?: GoogleOAuthUserPayload;
  errorCode?: string;
  errorMessage?: string;
}

export interface GoogleRedirectOutcome {
  status: 'authenticated' | 'none' | 'cancelled' | 'error';
  user?: GoogleOAuthUserPayload;
  errorCode?: string;
  errorMessage?: string;
}

/**
 * Extracts structured Firebase Auth error code and diagnostic metadata.
 */
export function extractFirebaseAuthError(
  err: unknown
): FirebaseAuthErrorDetails {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || 'auth/unknown')
      : 'auth/unknown';
  const message =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err !== null && 'message' in err
      ? String((err as { message?: unknown }).message || '')
      : String(err);
  const origin =
    typeof window !== 'undefined' && window.location
      ? window.location.origin
      : 'server';

  return {
    code,
    message,
    origin,
    authDomain: firebaseConfig.authDomain || '',
  };
}

/**
 * Returns true if the Firebase error code indicates the user intentionally closed the popup.
 */
export function isUserCancelledAuthError(code: string): boolean {
  return (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/user-cancelled'
  );
}

/**
 * Returns true if the Firebase error code indicates an unregistered domain (`auth/unauthorized-domain`).
 */
export function isUnauthorizedDomainAuthError(code: string): boolean {
  return code === 'auth/unauthorized-domain';
}

/**
 * Returns a friendly, non-technical maintenance toast message when `auth/unauthorized-domain` occurs.
 */
export function getFriendlyAuthMaintenanceToast(
  uiLang: 'fa' | 'en' = 'en'
): string {
  return uiLang === 'fa'
    ? 'سامانه ورود در حال حاضر در حال بروزرسانی است. لطفا چند دقیقه دیگر مجددا تلاش کنید.'
    : 'Login system is currently undergoing maintenance. Please try again in a few minutes.';
}

/**
 * Returns localized, clear user-facing error or toast copy for Firebase Auth error codes.
 */
export function getLocalizedAuthErrorMessage(
  code: string,
  uiLang: 'fa' | 'en' = 'en'
): { message: string; isToast: boolean } {
  const isFa = uiLang === 'fa';
  if (code === 'auth/unauthorized-domain') {
    return {
      message: getFriendlyAuthMaintenanceToast(uiLang),
      isToast: true,
    };
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/user-cancelled') {
    return {
      message: isFa
        ? 'پنجره ورود گوگل قبل از تکمیل بسته شد. هر زمان مایل بودید دوباره تلاش کنید.'
        : 'Google sign-in popup was closed before completing. Please try again whenever ready.',
      isToast: true,
    };
  }
  if (code === 'auth/network-request-failed') {
    return {
      message: isFa
        ? 'ارتباط شبکه با سرویس احراز هویت گوگل برقرار نشد. لطفاً اتصال اینترنت خود را بررسی کنید.'
        : 'Network connection to Google Authentication failed. Please check your internet connection.',
      isToast: false,
    };
  }
  if (shouldFallbackToRedirect(code)) {
    return {
      message: isFa
        ? 'پنجره پاپ‌آپ مرورگر مسدود شده است؛ در حال انتقال امن به صفحه ورود گوگل...'
        : 'Browser popup was blocked; redirecting securely to Google sign-in...',
      isToast: true,
    };
  }
  return {
    message: isFa
      ? 'خطا در ارتباط با سرویس احراز هویت گوگل. لطفاً چند لحظه دیگر مجدداً تلاش کنید.'
      : 'Google authentication encountered an error. Please try again shortly.',
    isToast: false,
  };
}

/**
 * Returns true if the Firebase error code indicates popup authentication is blocked, cancelled by concurrent popup,
 * or unsupported and should automatically fall back to `signInWithRedirect`.
 */
export function shouldFallbackToRedirect(code: string): boolean {
  return (
    code === 'auth/popup-blocked' ||
    code === 'auth/cancelled-popup-request' ||
    code === 'auth/operation-not-supported-in-this-environment' ||
    code === 'auth/web-storage-unsupported' ||
    code === 'auth/cross-origin-cookies'
  );
}

/**
 * Detects restrictive in-app browsers (Instagram, Telegram, Line, LinkedIn, FBAN/FBAV)
 * where third-party popups are blocked by the webview container.
 */
export function isRestrictedInAppBrowser(userAgent?: string): boolean {
  const ua =
    userAgent ??
    (typeof navigator !== 'undefined' ? navigator.userAgent || '' : '');
  return /Instagram|FBAN|FBAV|Line\/|Telegram|LinkedInApp|Snapchat|MicroMessenger/i.test(
    ua
  );
}

async function ensureAuthPersistence(): Promise<void> {
  try {
    const isIframe =
      typeof window !== 'undefined' && window.self !== window.top;
    if (isIframe) {
      await setPersistence(auth, browserSessionPersistence);
      return;
    }
    await setPersistence(auth, browserLocalPersistence);
  } catch {
    try {
      await setPersistence(auth, browserSessionPersistence);
    } catch {
      try {
        await setPersistence(auth, inMemoryPersistence);
      } catch {
        // ignore persistence fallback error
      }
    }
  }
}

/**
 * Primary Google OAuth authenticator with structured status, non-throwing diagnostics,
 * automatic `signInWithRedirect` fallback for restricted/mobile environments, and silent user cancellation handling.
 */
export async function authenticateWithGoogleOAuth(): Promise<GoogleOAuthAttemptResult> {
  await ensureAuthPersistence();

  // If running inside a restrictive in-app webview, go straight to signInWithRedirect
  if (isRestrictedInAppBrowser()) {
    try {
      await signInWithRedirect(
        auth,
        googleAuthProvider,
        browserPopupRedirectResolver
      );
      return { status: 'redirecting' };
    } catch (redirectErr) {
      const details = extractFirebaseAuthError(redirectErr);
      console.error(
        '[Promptron Firebase Auth] signInWithRedirect failed in restricted webview:',
        details
      );
      return {
        status: 'error',
        errorCode: details.code,
        errorMessage: details.message,
      };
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
    const photo = fbUser.photoURL || undefined;

    return {
      status: 'authenticated',
      user: {
        uid: fbUser.uid,
        email,
        fullName,
        displayName: fullName,
        photoUrl: photo,
        photoURL: photo,
        idToken,
      },
    };
  } catch (popupErr) {
    const details = extractFirebaseAuthError(popupErr);

    // 1. User closed the popup window -> return cancelled status + log diagnostic details
    if (isUserCancelledAuthError(details.code)) {
      console.error(
        `[Promptron Firebase Auth] Google sign-in popup closed by user (${details.code}):`,
        details
      );
      return {
        status: 'cancelled',
        errorCode: details.code,
        errorMessage: details.message,
      };
    }

    // 2. Popup blocked or concurrent popup request -> fall back gracefully to signInWithRedirect
    if (shouldFallbackToRedirect(details.code)) {
      try {
        console.info(
          `[Promptron Firebase Auth] Falling back to signInWithRedirect due to "${details.code}"...`
        );
        await signInWithRedirect(
          auth,
          googleAuthProvider,
          browserPopupRedirectResolver
        );
        return {
          status: 'redirecting',
          errorCode: details.code,
        };
      } catch (redirectErr) {
        const redirectDetails = extractFirebaseAuthError(redirectErr);
        console.error(
          `[Promptron Firebase Auth] signInWithRedirect fallback encountered "${redirectDetails.code}":`,
          redirectDetails
        );
        return {
          status: 'error',
          errorCode: redirectDetails.code,
          errorMessage: redirectDetails.message,
        };
      }
    }

    // 3. Other Firebase error (e.g., auth/unauthorized-domain, auth/network-request-failed)
    console.error(
      `[Promptron Firebase Auth] signInWithPopup encountered "${details.code}":`,
      details
    );
    return {
      status: 'error',
      errorCode: details.code,
      errorMessage: details.message,
    };
  }
}

/**
 * Backwards-compatible wrapper around `authenticateWithGoogleOAuth`.
 * Returns null cleanly on cancellation or redirect instead of throwing an uncaught exception.
 */
export async function signInWithGoogleOAuthPopup(): Promise<GoogleOAuthUserPayload | null> {
  const result = await authenticateWithGoogleOAuth();
  if (result.status === 'authenticated' && result.user) {
    return result.user;
  }
  return null;
}

/**
 * Consumes any pending `signInWithRedirect` result on top-level app mount with full diagnostic outcome.
 */
export async function consumeGoogleRedirectResultWithDetails(): Promise<GoogleRedirectOutcome> {
  try {
    await ensureAuthPersistence();
    const credential = await getRedirectResult(
      auth,
      browserPopupRedirectResolver
    );
    if (!credential || !credential.user) {
      return { status: 'none' };
    }
    const fbUser = credential.user;
    const idToken = await fbUser.getIdToken();
    const email = (fbUser.email || '').trim().toLowerCase();
    const fullName =
      (fbUser.displayName || '').trim() ||
      (email ? email.split('@')[0] : 'Google User');
    const photo = fbUser.photoURL || undefined;

    return {
      status: 'authenticated',
      user: {
        uid: fbUser.uid,
        email,
        fullName,
        displayName: fullName,
        photoUrl: photo,
        photoURL: photo,
        idToken,
      },
    };
  } catch (err) {
    const details = extractFirebaseAuthError(err);
    console.error(
      `[Promptron Firebase Auth] getRedirectResult encountered "${details.code}":`,
      details
    );
    if (isUserCancelledAuthError(details.code)) {
      return {
        status: 'cancelled',
        errorCode: details.code,
        errorMessage: details.message,
      };
    }
    return {
      status: 'error',
      errorCode: details.code,
      errorMessage: details.message,
    };
  }
}

/**
 * Backwards-compatible wrapper around `consumeGoogleRedirectResultWithDetails`.
 */
export async function consumeGoogleRedirectResult(): Promise<GoogleOAuthUserPayload | null> {
  const outcome = await consumeGoogleRedirectResultWithDetails();
  return outcome.status === 'authenticated' && outcome.user
    ? outcome.user
    : null;
}

export async function signOutFirebaseSession(): Promise<void> {
  try {
    await firebaseSignOut(auth);
  } catch (err) {
    console.warn(
      '[Promptron Firebase Auth] signOut warning:',
      extractFirebaseAuthError(err)
    );
  }
}

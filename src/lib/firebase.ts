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
  setPersistence,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  getDocFromServer,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { SaasUser } from '../utils/saasStore';

export const firebaseApp = initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);
export const firestoreDb = getFirestore(
  firebaseApp,
  firebaseConfig.firestoreDatabaseId
);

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
  try {
    await getDocFromServer(doc(firestoreDb, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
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
  try {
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
  } catch {
    // Backend API remains authoritative if Firestore write rule restricts non-admin fields
  }
}

export interface GoogleOAuthUserPayload {
  uid: string;
  email: string;
  fullName: string;
  photoUrl?: string;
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
 * Returns true if the Firebase error code indicates the user intentionally closed or cancelled the popup.
 */
export function isUserCancelledAuthError(code: string): boolean {
  return (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    code === 'auth/user-cancelled'
  );
}

/**
 * Returns true if the Firebase error code indicates popup authentication is blocked or unsupported
 * and should automatically fall back to `signInWithRedirect`.
 */
export function shouldFallbackToRedirect(code: string): boolean {
  return (
    code === 'auth/popup-blocked' ||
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
    await setPersistence(auth, browserLocalPersistence);
  } catch (localErr) {
    console.error(
      '[Promptron Firebase Auth] browserLocalPersistence unavailable, falling back to browserSessionPersistence:',
      extractFirebaseAuthError(localErr)
    );
    try {
      await setPersistence(auth, browserSessionPersistence);
    } catch (sessionErr) {
      console.error(
        '[Promptron Firebase Auth] browserSessionPersistence failed:',
        extractFirebaseAuthError(sessionErr)
      );
    }
  }
}

/**
 * Primary Google OAuth authenticator with structured status, explicit `console.error` diagnostics,
 * automatic `signInWithRedirect` fallback for restricted/mobile environments, and clean cancellation handling.
 */
export async function authenticateWithGoogleOAuth(): Promise<GoogleOAuthAttemptResult> {
  await ensureAuthPersistence();

  // If running inside a restrictive in-app webview, go straight to signInWithRedirect
  if (isRestrictedInAppBrowser()) {
    try {
      await signInWithRedirect(auth, googleAuthProvider);
      return { status: 'redirecting' };
    } catch (redirectErr) {
      const details = extractFirebaseAuthError(redirectErr);
      console.error(
        '[Promptron Firebase Auth] signInWithRedirect failed in restricted webview:',
        details,
        redirectErr
      );
      return {
        status: 'error',
        errorCode: details.code,
        errorMessage: details.message,
      };
    }
  }

  try {
    const credential = await signInWithPopup(auth, googleAuthProvider);
    const fbUser = credential.user;
    const idToken = await fbUser.getIdToken();
    const email = (fbUser.email || '').trim().toLowerCase();
    const fullName =
      (fbUser.displayName || '').trim() ||
      (email ? email.split('@')[0] : 'Google User');

    return {
      status: 'authenticated',
      user: {
        uid: fbUser.uid,
        email,
        fullName,
        photoUrl: fbUser.photoURL || undefined,
        idToken,
      },
    };
  } catch (popupErr) {
    const details = extractFirebaseAuthError(popupErr);
    console.error(
      `[Promptron Firebase Auth] signInWithPopup encountered "${details.code}":`,
      details,
      popupErr
    );

    // 1. User intentionally closed the popup window -> reset UI cleanly with zero red error state
    if (isUserCancelledAuthError(details.code)) {
      return {
        status: 'cancelled',
        errorCode: details.code,
        errorMessage: details.message,
      };
    }

    // 2. Popup blocked or environment restricts popups/cookies -> fall back gracefully to signInWithRedirect
    if (shouldFallbackToRedirect(details.code)) {
      try {
        console.error(
          `[Promptron Firebase Auth] Falling back to signInWithRedirect due to "${details.code}"...`
        );
        await signInWithRedirect(auth, googleAuthProvider);
        return {
          status: 'redirecting',
          errorCode: details.code,
        };
      } catch (redirectErr) {
        const redirectDetails = extractFirebaseAuthError(redirectErr);
        console.error(
          `[Promptron Firebase Auth] signInWithRedirect fallback failed with "${redirectDetails.code}":`,
          redirectDetails,
          redirectErr
        );
        return {
          status: 'error',
          errorCode: redirectDetails.code,
          errorMessage: redirectDetails.message,
        };
      }
    }

    // 3. Other Firebase error (e.g., auth/unauthorized-domain, auth/network-request-failed)
    return {
      status: 'error',
      errorCode: details.code,
      errorMessage: details.message,
    };
  }
}

/**
 * Backwards-compatible wrapper around `authenticateWithGoogleOAuth`.
 */
export async function signInWithGoogleOAuthPopup(): Promise<GoogleOAuthUserPayload | null> {
  const result = await authenticateWithGoogleOAuth();
  if (result.status === 'authenticated' && result.user) {
    return result.user;
  }
  if (result.status === 'cancelled' || result.status === 'redirecting') {
    return null;
  }
  const errorToThrow = new Error(
    result.errorMessage || 'Google authentication failed'
  ) as Error & { code?: string };
  errorToThrow.code = result.errorCode || 'auth/unknown';
  throw errorToThrow;
}

/**
 * Consumes any pending `signInWithRedirect` result from Firebase Auth on application startup.
 */
export async function consumeGoogleRedirectResult(): Promise<GoogleOAuthUserPayload | null> {
  try {
    const credential = await getRedirectResult(auth);
    if (!credential || !credential.user) return null;
    const fbUser = credential.user;
    const idToken = await fbUser.getIdToken();
    const email = (fbUser.email || '').trim().toLowerCase();
    const fullName =
      (fbUser.displayName || '').trim() ||
      (email ? email.split('@')[0] : 'Google User');

    return {
      uid: fbUser.uid,
      email,
      fullName,
      photoUrl: fbUser.photoURL || undefined,
      idToken,
    };
  } catch (err) {
    const details = extractFirebaseAuthError(err);
    console.error(
      `[Promptron Firebase Auth] getRedirectResult encountered "${details.code}":`,
      details,
      err
    );
    return null;
  }
}

export async function signOutFirebaseSession(): Promise<void> {
  try {
    await firebaseSignOut(auth);
  } catch (err) {
    console.error(
      '[Promptron Firebase Auth] signOut error:',
      extractFirebaseAuthError(err)
    );
  }
}

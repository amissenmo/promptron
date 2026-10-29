import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut as firebaseSignOut,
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

/**
 * Triggers native Google OAuth authentication exclusively via Firebase Auth (`signInWithPopup` or `signInWithRedirect`).
 * Never caches or exposes user emails in local UI state.
 */
export async function signInWithGoogleOAuthPopup(): Promise<GoogleOAuthUserPayload | null> {
  try {
    const credential = await signInWithPopup(auth, googleAuthProvider);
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
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(auth, googleAuthProvider);
      return null;
    }
    throw err;
  }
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
  } catch {
    return null;
  }
}

export async function signOutFirebaseSession(): Promise<void> {
  try {
    await firebaseSignOut(auth);
  } catch {
    // ignore
  }
}

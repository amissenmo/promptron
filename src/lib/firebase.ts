import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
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
  const path = `users/${user.id}`;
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
 * Triggers real Google OAuth account selection popup via Firebase Auth (`signInWithPopup` with `prompt: 'select_account'`).
 */
export async function signInWithGoogleOAuthPopup(): Promise<GoogleOAuthUserPayload> {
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
}

export async function signOutFirebaseSession(): Promise<void> {
  try {
    await firebaseSignOut(auth);
  } catch {
    // ignore
  }
}

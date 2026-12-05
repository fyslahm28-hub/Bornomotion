import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  type Firestore,
} from 'firebase/firestore';
import { getFunctions, type Functions } from 'firebase/functions';
import firebaseConfig from '../firebase-applet-config.json';
import { app, appCheck } from './firebaseAppCheck';
import { isNativeAndroid } from './utils/androidBridge';

export { appCheck, getAppCheckHeaders } from './firebaseAppCheck';

export const OWNER_NAME = 'FOYSAL AHAMAD';
export const OWNER_EMAIL = 'foysalahamad102@gmail.com';

// CRITICAL: Always pass firebaseConfig.firestoreDatabaseId so the app hits the provisioned Enterprise database
export const db: Firestore = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth: Auth = getAuth(app);
export const functions: Functions = getFunctions(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

const appCheckInstance = appCheck;
const appCheckSupported = Boolean(appCheckInstance) || isNativeAndroid();

export const firebaseRuntimeInfo = {
  projectId: firebaseConfig.projectId,
  firestoreDatabaseId: firebaseConfig.firestoreDatabaseId,
  appCheckActive: appCheckSupported,
  appCheckStatus: appCheckSupported ? ('configured' as const) : ('setup_pending' as const),
  useCloudFunctions: import.meta.env.VITE_USE_CLOUD_FUNCTIONS === 'true',
};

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
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<{ ok: boolean; error?: string }> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { ok: true };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return { ok: false, error: msg };
    }
    // Missing or insufficient permissions on unauthenticated ping simply confirms online connectivity to Firestore
    return { ok: true };
  }
}

export async function signInWithFirebaseGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signInWithEmailPassword(email: string, password: string): Promise<User> {
  const result = await signInWithEmailAndPassword(auth, email.trim(), password);
  return result.user;
}

export async function registerOwnerWithEmailPassword(email: string, password: string): Promise<User> {
  const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (result.user) {
    await updateProfile(result.user, { displayName: OWNER_NAME }).catch(() => {});
    if (!result.user.emailVerified) {
      await sendEmailVerification(result.user).catch(() => {});
    }
  }
  return result.user;
}

export async function sendVerificationForCurrentUser(): Promise<void> {
  if (auth.currentUser && !auth.currentUser.emailVerified) {
    await sendEmailVerification(auth.currentUser);
  }
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

// NOTE: testConnection() is intentionally NOT auto-run on module load anymore.
// It fired a Firestore request on every app start and slowed first paint on
// weak networks. Call it explicitly from diagnostics when needed.

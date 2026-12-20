import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { AuthenticatedPlayer } from './authSession';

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

const app: FirebaseApp = initializeApp(firebaseConfig);

function createFirestoreInstance(): Firestore {
  // CRITICAL: Explicitly pass firestoreDatabaseId from firebase-applet-config.json
  if (typeof window === 'undefined') {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
  try {
    // Use HTTP long-polling to avoid WebChannel streaming hangs/aborts behind proxies,
    // mobile carriers, VPNs, and sandboxed preview iframes (real-time multiplayer uses WS).
    return initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
        experimentalLongPollingOptions: { timeoutSeconds: 20 },
        ignoreUndefinedProperties: true,
      },
      firebaseConfig.firestoreDatabaseId,
    );
  } catch {
    // Already initialized (e.g. hot reload) — reuse existing instance
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db: Firestore = createFirestoreInstance();
export const auth: Auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

const persistenceReadyPromise: Promise<void> =
  typeof window !== 'undefined'
    ? setPersistence(auth, browserLocalPersistence).catch(() => {
        // Fallback to Firebase default persistence if storage is restricted
      })
    : Promise.resolve();

export function toAuthenticatedPlayer(user: User | null): AuthenticatedPlayer | null {
  if (!user) return null;
  return {
    uid: user.uid,
    displayName: user.displayName ?? null,
    email: user.email ?? null,
    photoURL: user.photoURL ?? null,
    emailVerified: Boolean(user.emailVerified),
  };
}

export function isFirestoreOfflineError(error: unknown): boolean {
  if (!error) return false;
  const code = typeof error === 'object' && 'code' in error ? String((error as { code?: unknown }).code) : '';
  if (code === 'unavailable') return true;
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    msg.includes('client is offline') ||
    msg.includes('could not reach cloud firestore backend') ||
    msg.includes('backend didn\'t respond') ||
    msg.includes('network error') ||
    msg.includes('failed to fetch')
  );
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

let connectionTested = false;
let connectionTestPromise: Promise<boolean> | null = null;

export async function testFirestoreConnection(): Promise<boolean> {
  if (connectionTested) return true;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  if (connectionTestPromise) return connectionTestPromise;

  connectionTestPromise = (async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
        connectionTested = true;
        return true;
      } catch (error) {
        if (isFirestoreOfflineError(error)) {
          if (attempt === 0) {
            await new Promise((resolve) => setTimeout(resolve, 1500));
            continue;
          }
          console.error('Please check your Firebase configuration (Firestore client is offline).');
          return false;
        }
        // Any server response (e.g. NOT_FOUND / permission-denied) proves backend is reachable
        connectionTested = true;
        return true;
      }
    }
    return false;
  })().finally(() => {
    connectionTestPromise = null;
  });

  return connectionTestPromise;
}

// Run startup connection check once in browser environments
if (typeof window !== 'undefined') {
  void testFirestoreConnection();
}

export async function signInWithGoogleAccount(): Promise<User> {
  await persistenceReadyPromise;
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutFirebaseAccount(): Promise<void> {
  await signOut(auth);
}

export function subscribeFirebaseAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

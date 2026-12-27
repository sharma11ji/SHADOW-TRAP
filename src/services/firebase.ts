import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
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
import type { AuthenticatedPlayer, ServiceHealth } from './authSession';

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

export interface FirestoreHealthSnapshot {
  health: ServiceHealth;
  error: string | null;
}

let firestoreHealth: FirestoreHealthSnapshot = { health: 'idle', error: null };
const firestoreHealthListeners = new Set<(snap: FirestoreHealthSnapshot) => void>();
let connectionTestPromise: Promise<boolean> | null = null;

function emitFirestoreHealth(next: FirestoreHealthSnapshot): void {
  firestoreHealth = next;
  for (const fn of firestoreHealthListeners) {
    fn(next);
  }
}

export function getFirestoreHealth(): FirestoreHealthSnapshot {
  return firestoreHealth;
}

export function subscribeFirestoreHealth(
  cb: (snap: FirestoreHealthSnapshot) => void,
): () => void {
  firestoreHealthListeners.add(cb);
  cb(firestoreHealth);
  return () => {
    firestoreHealthListeners.delete(cb);
  };
}

export function markFirestoreOffline(): void {
  emitFirestoreHealth({
    health: 'offline',
    error: 'Device is offline. Cloud Save will resume when reconnected.',
  });
}

export async function testFirestoreConnection(force = false): Promise<boolean> {
  if (!force && firestoreHealth.health === 'connected') return true;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    markFirestoreOffline();
    return false;
  }
  if (connectionTestPromise && !force) return connectionTestPromise;

  emitFirestoreHealth({ health: 'checking', error: null });

  const runPromise = (async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
        emitFirestoreHealth({ health: 'connected', error: null });
        return true;
      } catch (error) {
        if (isFirestoreOfflineError(error)) {
          if (attempt === 0) {
            await new Promise((resolve) => setTimeout(resolve, 1200));
            continue;
          }
          emitFirestoreHealth({
            health: 'offline',
            error: 'Could not reach Cloud Firestore. Check your internet connection and retry.',
          });
          console.error('Please check your Firebase configuration (Firestore client is offline).');
          return false;
        }
        const code =
          error && typeof error === 'object' && 'code' in error
            ? String((error as { code?: unknown }).code)
            : '';
        // NOT_FOUND or permission-denied still proves the Firestore server responded
        if (code === 'not-found' || code === 'permission-denied') {
          emitFirestoreHealth({ health: 'connected', error: null });
          return true;
        }
        emitFirestoreHealth({
          health: 'error',
          error: error instanceof Error ? error.message : 'Unable to reach Cloud Firestore.',
        });
        return false;
      }
    }
    return false;
  })().finally(() => {
    if (connectionTestPromise === runPromise) {
      connectionTestPromise = null;
    }
  });

  connectionTestPromise = runPromise;
  return runPromise;
}

// Run startup connection check once in browser environments
if (typeof window !== 'undefined') {
  void testFirestoreConnection();
}

function isTopLevelWindow(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self === window.top;
  } catch {
    return false;
  }
}

let redirectChecked = false;

/**
 * Resolves a pending Google redirect sign-in on top-level browsers (e.g., Android Chrome
 * or GitHub Pages after returning from Google OAuth). Returns null when no redirect occurred.
 */
export async function resolveGoogleRedirectSignIn(): Promise<User | null> {
  if (redirectChecked || typeof window === 'undefined') return null;
  redirectChecked = true;
  try {
    await persistenceReadyPromise;
    const result = await getRedirectResult(auth);
    return result?.user ?? null;
  } catch (err) {
    // Re-throw so App can surface an understandable message instead of failing silently
    throw err;
  }
}

/**
 * Signs in with Google via popup (primary, iframe-safe).
 * Automatically falls back to redirect sign-in on standalone/top-level browsers
 * (such as Android Chrome on GitHub Pages) when popups are blocked or unsupported.
 * Returns null if a full-page redirect has been initiated.
 */
export async function signInWithGoogleAccount(): Promise<User | null> {
  await persistenceReadyPromise;
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    const shouldRedirect =
      isTopLevelWindow() &&
      (code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment');
    if (shouldRedirect) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw error;
  }
}

export async function signOutFirebaseAccount(): Promise<void> {
  await signOut(auth);
}

export function subscribeFirebaseAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

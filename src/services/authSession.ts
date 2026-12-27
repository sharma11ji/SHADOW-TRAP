/**
 * Pure authentication session state machine & error mapping for SHADOW TRAP.
 * Backed exclusively by Firebase Authentication (no mock or simulated sessions).
 */
import type { Language } from '../game/types';

export type AuthSessionStatus = 'checking' | 'unauthenticated' | 'authenticated';

export interface AuthenticatedPlayer {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
  emailVerified: boolean;
}

export interface AuthSessionState {
  status: AuthSessionStatus;
  user: AuthenticatedPlayer | null;
  busy: boolean;
  error: string | null;
}

export function createInitialAuthSessionState(): AuthSessionState {
  return {
    status: 'checking',
    user: null,
    busy: false,
    error: null,
  };
}

/**
 * Transitions auth state when Firebase `onAuthStateChanged` emits.
 * Returning players with a persisted Firebase session move directly to 'authenticated'
 * and bypass the login screen.
 */
export function resolveFirebaseAuthUser(
  state: AuthSessionState,
  user: AuthenticatedPlayer | null,
): AuthSessionState {
  if (user && user.uid) {
    return {
      status: 'authenticated',
      user,
      busy: false,
      error: null,
    };
  }
  return {
    status: 'unauthenticated',
    user: null,
    busy: false,
    error: state.error,
  };
}

export function beginSignIn(state: AuthSessionState): AuthSessionState {
  return {
    ...state,
    busy: true,
    error: null,
  };
}

export function failSignIn(
  state: AuthSessionState,
  error: unknown,
  language: Language = 'en',
): AuthSessionState {
  return {
    ...state,
    status: state.user ? 'authenticated' : 'unauthenticated',
    busy: false,
    error: mapFirebaseAuthError(error, language),
  };
}

export function completeSignOut(): AuthSessionState {
  return {
    status: 'unauthenticated',
    user: null,
    busy: false,
    error: null,
  };
}

export function shouldShowAuthLoading(state: AuthSessionState): boolean {
  return state.status === 'checking';
}

export function shouldShowLoginScreen(state: AuthSessionState): boolean {
  return state.status === 'unauthenticated';
}

export function isPlayerAuthenticated(state: AuthSessionState): boolean {
  return state.status === 'authenticated' && state.user !== null;
}

export type ServiceHealth =
  | 'idle'
  | 'checking'
  | 'connected'
  | 'offline'
  | 'not_configured'
  | 'error';

export type OnlineHubStatus =
  | 'signed_out'
  | 'signing_in'
  | 'authenticated'
  | 'connecting'
  | 'online'
  | 'connection_error';

export interface OnlineHubStatusInput {
  auth: AuthSessionState;
  browserOnline: boolean;
  firestoreHealth: ServiceHealth;
  relayHealth: ServiceHealth;
  wsConnected: boolean;
}

/**
 * Returns true when running on a static host (e.g. GitHub Pages) with no
 * configured external API backend URL (VITE_API_URL).
 */
export function isStaticHostWithoutBackend(hostname: string, apiBase: string): boolean {
  if (apiBase.trim().length > 0) return false;
  const host = hostname.trim().toLowerCase();
  return (
    host.endsWith('.github.io') ||
    host.endsWith('.pages.dev') ||
    host.endsWith('.netlify.app')
  );
}

/**
 * Computes the single honest status displayed in the Online Hub & Account UI.
 * Never reports 'online' unless Firebase Auth, Firestore, and the live multiplayer
 * backend WebSocket are ALL genuinely connected.
 */
export function deriveOnlineHubStatus(input: OnlineHubStatusInput): OnlineHubStatus {
  const { auth, browserOnline, firestoreHealth, relayHealth, wsConnected } = input;

  if (auth.busy) return 'signing_in';
  if (auth.status === 'checking') return 'connecting';
  if (!isPlayerAuthenticated(auth)) return 'signed_out';

  if (!browserOnline) return 'connection_error';

  // Full Online requires Firebase Auth + Firestore + Multiplayer Relay WS connected
  if (firestoreHealth === 'connected' && relayHealth === 'connected' && wsConnected) {
    return 'online';
  }

  if (
    firestoreHealth === 'checking' ||
    relayHealth === 'checking'
  ) {
    return 'connecting';
  }

  if (
    firestoreHealth === 'error' ||
    firestoreHealth === 'offline' ||
    relayHealth === 'error' ||
    relayHealth === 'offline' ||
    relayHealth === 'not_configured'
  ) {
    return 'connection_error';
  }

  return 'authenticated';
}

export function getOnlineHubStatusLabel(status: OnlineHubStatus, language: Language = 'en'): string {
  const hi = language === 'hi';
  switch (status) {
    case 'signed_out':
      return hi ? 'साइन आउट' : 'Signed Out';
    case 'signing_in':
      return hi ? 'साइन इन...' : 'Signing In';
    case 'authenticated':
      return hi ? 'प्रमाणित' : 'Authenticated';
    case 'connecting':
      return hi ? 'कनेक्टिंग...' : 'Connecting';
    case 'online':
      return hi ? 'ऑनलाइन' : 'Online';
    case 'connection_error':
      return hi ? 'कनेक्शन त्रुटि' : 'Connection Error';
  }
}

function extractAuthErrorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string') return code;
  }
  if (error instanceof Error) {
    const match = error.message.match(/auth\/[a-z0-9-]+/i);
    if (match) return match[0].toLowerCase();
  }
  return '';
}

/**
 * Maps Firebase Auth error codes into concise, player-friendly messages
 * without exposing raw internal stack traces or sensitive details.
 */
export function mapFirebaseAuthError(error: unknown, language: Language = 'en'): string {
  const hi = language === 'hi';
  const code = extractAuthErrorCode(error);

  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return hi
        ? 'साइन-इन विंडो बंद हो गई। जारी रखने के लिए पुनः प्रयास करें।'
        : 'Sign-in was cancelled. Tap Continue with Google to try again.';
    case 'auth/popup-blocked':
      return hi
        ? 'ब्राउज़र ने साइन-इन पॉपअप ब्लॉक कर दिया। कृपया पॉपअप अनुमति दें या रीडायरेक्ट साइन-इन आज़माएँ।'
        : 'Your browser blocked the sign-in popup. Allow popups for this site or retry sign-in.';
    case 'auth/operation-not-supported-in-this-environment':
    case 'auth/web-storage-unsupported':
      return hi
        ? 'यह ब्राउज़र पॉपअप/स्टोरेज साइन-इन समर्थित नहीं करता। कृपया Chrome या Safari में खोलें।'
        : 'This browser restricts sign-in storage or popups. Open in Chrome or Safari and retry.';
    case 'auth/network-request-failed':
      return hi
        ? 'नेटवर्क कनेक्शन त्रुटि। कृपया अपना इंटरनेट जांचें और पुनः प्रयास करें।'
        : 'Network error while connecting to Firebase. Check your internet connection and try again.';
    case 'auth/unauthorized-domain':
      return hi
        ? 'यह डोमेन अभी Firebase Authentication में अधिकृत नहीं है।'
        : 'This domain is not authorized in Firebase Authentication settings yet.';
    case 'auth/too-many-requests':
      return hi
        ? 'बहुत अधिक प्रयास किए गए। कृपया थोड़ी देर बाद पुनः प्रयास करें।'
        : 'Too many sign-in attempts. Please wait a moment and try again.';
    case 'auth/user-disabled':
      return hi
        ? 'यह खाता अक्षम है। कृपया किसी अन्य Google खाते से साइन इन करें।'
        : 'This account has been disabled. Please sign in with a different Google account.';
    default:
      return hi
        ? 'साइन इन पूरा नहीं हो सका। कृपया पुनः प्रयास करें।'
        : 'Unable to complete sign-in right now. Please check your connection and try again.';
  }
}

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
        ? 'ब्राउज़र ने साइन-इन पॉपअप ब्लॉक कर दिया। कृपया पॉपअप अनुमति दें और फिर से प्रयास करें।'
        : 'Your browser blocked the sign-in popup. Please allow popups for this site and try again.';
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

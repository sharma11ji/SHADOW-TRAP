import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  beginSignIn,
  completeSignOut,
  createInitialAuthSessionState,
  deriveOnlineHubStatus,
  failSignIn,
  getOnlineHubStatusLabel,
  isPlayerAuthenticated,
  isStaticHostWithoutBackend,
  mapFirebaseAuthError,
  resolveFirebaseAuthUser,
  shouldShowAuthLoading,
  shouldShowLoginScreen,
  type AuthenticatedPlayer,
} from './authSession';

const SAMPLE_PLAYER: AuthenticatedPlayer = {
  uid: 'firebase-uid-123',
  displayName: 'Shadow Runner',
  email: 'runner@example.com',
  photoURL: null,
  emailVerified: true,
};

describe('authSession', () => {
  it('starts in checking state so returning signed-in players do not see a login flicker', () => {
    const initial = createInitialAuthSessionState();
    assert.equal(shouldShowAuthLoading(initial), true);
    assert.equal(shouldShowLoginScreen(initial), false);
    assert.equal(isPlayerAuthenticated(initial), false);
  });

  it('shows login screen for first-time players when Firebase resolves null', () => {
    const initial = createInitialAuthSessionState();
    const resolved = resolveFirebaseAuthUser(initial, null);

    assert.equal(shouldShowAuthLoading(resolved), false);
    assert.equal(shouldShowLoginScreen(resolved), true);
    assert.equal(isPlayerAuthenticated(resolved), false);
  });

  it('skips login screen automatically when returning player has persisted Firebase session', () => {
    const initial = createInitialAuthSessionState();
    const resolved = resolveFirebaseAuthUser(initial, SAMPLE_PLAYER);

    assert.equal(shouldShowAuthLoading(resolved), false);
    assert.equal(shouldShowLoginScreen(resolved), false);
    assert.equal(isPlayerAuthenticated(resolved), true);
    assert.equal(resolved.user?.uid, SAMPLE_PLAYER.uid);
    assert.equal(resolved.user?.email, SAMPLE_PLAYER.email);
  });

  it('handles sign-in busy state, error recovery, and retry cleanly', () => {
    let state = resolveFirebaseAuthUser(createInitialAuthSessionState(), null);
    state = beginSignIn(state);
    assert.equal(state.busy, true);
    assert.equal(state.error, null);

    state = failSignIn(state, { code: 'auth/network-request-failed' }, 'en');
    assert.equal(state.busy, false);
    assert.equal(shouldShowLoginScreen(state), true);
    assert.match(state.error ?? '', /network error/i);

    state = beginSignIn(state);
    assert.equal(state.error, null);
    state = resolveFirebaseAuthUser(state, SAMPLE_PLAYER);
    assert.equal(isPlayerAuthenticated(state), true);
    assert.equal(state.busy, false);
  });

  it('transitions cleanly back to login screen on logout', () => {
    const authed = resolveFirebaseAuthUser(createInitialAuthSessionState(), SAMPLE_PLAYER);
    assert.equal(isPlayerAuthenticated(authed), true);

    const loggedOut = completeSignOut();
    assert.equal(shouldShowLoginScreen(loggedOut), true);
    assert.equal(isPlayerAuthenticated(loggedOut), false);
    assert.equal(loggedOut.user, null);
    assert.equal(loggedOut.error, null);
  });

  it('maps Firebase Auth error codes into safe user-facing messages in EN and HI', () => {
    assert.match(
      mapFirebaseAuthError({ code: 'auth/popup-closed-by-user' }, 'en'),
      /cancelled/i,
    );
    assert.match(
      mapFirebaseAuthError({ code: 'auth/popup-blocked' }, 'en'),
      /popup/i,
    );
    assert.match(
      mapFirebaseAuthError({ code: 'auth/operation-not-supported-in-this-environment' }, 'en'),
      /browser|storage/i,
    );
    assert.match(
      mapFirebaseAuthError({ code: 'auth/web-storage-unsupported' }, 'en'),
      /browser|storage/i,
    );
    assert.match(
      mapFirebaseAuthError({ code: 'auth/unauthorized-domain' }, 'en'),
      /not authorized/i,
    );
    assert.match(
      mapFirebaseAuthError({ code: 'auth/network-request-failed' }, 'hi'),
      /नेटवर्क/,
    );
    // Unknown errors never leak raw internal error text
    const fallback = mapFirebaseAuthError(new Error('INTERNAL_SECRET_TOKEN_XYZ'), 'en');
    assert.equal(fallback.includes('INTERNAL_SECRET_TOKEN_XYZ'), false);
  });

  it('detects static hosts without a configured multiplayer backend URL', () => {
    assert.equal(isStaticHostWithoutBackend('sharma11ji.github.io', ''), true);
    assert.equal(isStaticHostWithoutBackend('sharma11ji.github.io', 'https://api.example.com'), false);
    assert.equal(isStaticHostWithoutBackend('example.pages.dev', ''), true);
    assert.equal(isStaticHostWithoutBackend('example.netlify.app', ''), true);
    assert.equal(isStaticHostWithoutBackend('localhost', ''), false);
    assert.equal(isStaticHostWithoutBackend('ais-dev.run.app', ''), false);
  });

  it('derives all 6 Online Hub statuses honestly and never reports online unless all services are connected', () => {
    const checkingAuth = createInitialAuthSessionState();
    const signedOut = resolveFirebaseAuthUser(checkingAuth, null);
    const signingIn = beginSignIn(signedOut);
    const authed = resolveFirebaseAuthUser(checkingAuth, SAMPLE_PLAYER);

    assert.equal(
      deriveOnlineHubStatus({
        auth: signingIn,
        browserOnline: true,
        firestoreHealth: 'connected',
        relayHealth: 'connected',
        wsConnected: true,
      }),
      'signing_in',
    );
    assert.equal(
      deriveOnlineHubStatus({
        auth: checkingAuth,
        browserOnline: true,
        firestoreHealth: 'idle',
        relayHealth: 'idle',
        wsConnected: false,
      }),
      'connecting',
    );
    assert.equal(
      deriveOnlineHubStatus({
        auth: signedOut,
        browserOnline: true,
        firestoreHealth: 'connected',
        relayHealth: 'connected',
        wsConnected: true,
      }),
      'signed_out',
    );
    assert.equal(
      deriveOnlineHubStatus({
        auth: authed,
        browserOnline: false,
        firestoreHealth: 'connected',
        relayHealth: 'connected',
        wsConnected: true,
      }),
      'connection_error',
    );
    assert.equal(
      deriveOnlineHubStatus({
        auth: authed,
        browserOnline: true,
        firestoreHealth: 'connected',
        relayHealth: 'not_configured',
        wsConnected: false,
      }),
      'connection_error',
    );
    assert.equal(
      deriveOnlineHubStatus({
        auth: authed,
        browserOnline: true,
        firestoreHealth: 'connected',
        relayHealth: 'connected',
        wsConnected: false,
      }),
      'authenticated',
    );
    assert.equal(
      deriveOnlineHubStatus({
        auth: authed,
        browserOnline: true,
        firestoreHealth: 'checking',
        relayHealth: 'idle',
        wsConnected: false,
      }),
      'connecting',
    );
    assert.equal(
      deriveOnlineHubStatus({
        auth: authed,
        browserOnline: true,
        firestoreHealth: 'connected',
        relayHealth: 'connected',
        wsConnected: true,
      }),
      'online',
    );
    assert.equal(
      deriveOnlineHubStatus({
        auth: authed,
        browserOnline: true,
        firestoreHealth: 'error',
        relayHealth: 'connected',
        wsConnected: true,
      }),
      'connection_error',
    );
    assert.equal(
      deriveOnlineHubStatus({
        auth: authed,
        browserOnline: true,
        firestoreHealth: 'idle',
        relayHealth: 'idle',
        wsConnected: false,
      }),
      'authenticated',
    );
  });

  it('returns clear English and Hindi labels for all 6 Online Hub statuses', () => {
    assert.equal(getOnlineHubStatusLabel('signed_out', 'en'), 'Signed Out');
    assert.equal(getOnlineHubStatusLabel('signing_in', 'en'), 'Signing In');
    assert.equal(getOnlineHubStatusLabel('authenticated', 'en'), 'Authenticated');
    assert.equal(getOnlineHubStatusLabel('connecting', 'en'), 'Connecting');
    assert.equal(getOnlineHubStatusLabel('online', 'en'), 'Online');
    assert.equal(getOnlineHubStatusLabel('connection_error', 'en'), 'Connection Error');
    assert.equal(getOnlineHubStatusLabel('online', 'hi'), 'ऑनलाइन');
    assert.equal(getOnlineHubStatusLabel('connection_error', 'hi'), 'कनेक्शन त्रुटि');
  });
});

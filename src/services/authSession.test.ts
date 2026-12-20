import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  beginSignIn,
  completeSignOut,
  createInitialAuthSessionState,
  failSignIn,
  isPlayerAuthenticated,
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
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildVersionCheckUrl,
  computeBackoffDelayMs,
  evaluateSafeReloadState,
  findCompetingScopeRegistrations,
  findObsoleteAppCaches,
  hasRecentReloadAttempt,
  isNewerBuildAvailable,
  isTrustedUpdateOrigin,
  normalizeBasePath,
  recordPendingUpdateReload,
  RELOAD_LOOP_GUARD_MS,
  shouldRunUpdateCheck,
  TRUSTED_PROD_ORIGIN,
  validateVersionManifest,
  verifyPostReloadSuccess,
  type StorageLike,
} from './webAutoUpdate';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

test('normalizeBasePath and buildVersionCheckUrl preserve GitHub Pages /shadow-trap-game/ scope safely', () => {
  assert.equal(normalizeBasePath('shadow-trap-game'), '/shadow-trap-game/');
  assert.equal(normalizeBasePath('/shadow-trap-game'), '/shadow-trap-game/');
  assert.equal(normalizeBasePath('/'), '/');

  const prodUrl = buildVersionCheckUrl('/shadow-trap-game/', TRUSTED_PROD_ORIGIN, 123456);
  assert.equal(prodUrl, 'https://sharma11ji.github.io/shadow-trap-game/version.json?t=123456');

  // Reject insecure HTTP for remote hosts
  assert.equal(isTrustedUpdateOrigin('http://sharma11ji.github.io'), false);
  assert.equal(buildVersionCheckUrl('/shadow-trap-game/', 'http://evil.example.com', 1), null);
  // Allow HTTPS production & local dev/test hosts
  assert.equal(isTrustedUpdateOrigin(TRUSTED_PROD_ORIGIN), true);
  assert.equal(isTrustedUpdateOrigin('http://localhost:3000'), true);
  assert.equal(isTrustedUpdateOrigin('http://127.0.0.1:3000'), true);
});

test('validateVersionManifest enforces strict schema and rejects unsafe payloads', () => {
  const valid = validateVersionManifest({
    app: 'SHADOW TRAP',
    version: '1.2.0',
    buildId: '1.2.0-abc12345-20261222010101',
    buildTime: '2026-12-22T01:01:01.000Z',
    basePath: '/shadow-trap-game/',
  });
  assert.ok(valid);
  assert.equal(valid.version, '1.2.0');
  assert.equal(valid.basePath, '/shadow-trap-game/');

  // Wrong app name
  assert.equal(validateVersionManifest({ app: 'OTHER', version: '1.0', buildId: 'a' }), null);
  // Script injection attempt in buildId/version
  assert.equal(
    validateVersionManifest({ app: 'SHADOW TRAP', version: '<script>', buildId: '1.0' }),
    null,
  );
  // Malformed missing buildId
  assert.equal(validateVersionManifest({ app: 'SHADOW TRAP', version: '1.0' }), null);

  // Newer build comparison ignores dev builds
  assert.equal(isNewerBuildAvailable('1.0.0-dev', valid), false);
  assert.equal(isNewerBuildAvailable('1.2.0-abc12345-20261222010101', valid), false);
  assert.equal(isNewerBuildAvailable('1.1.0-old00000-20261220000000', valid), true);
});

test('evaluateSafeReloadState blocks reloads during gameplay, bosses, challenges, sync, and editor', () => {
  const idleBase = {
    phase: 'title' as const,
    openWorldActive: false,
    trollModeActive: false,
    realtyRushActive: false,
    inActiveMultiplayerMatch: false,
    showLevelEditor: false,
    cloudSyncBusy: false,
    hasCloudConflict: false,
    hasActiveDialogue: false,
  };

  assert.equal(evaluateSafeReloadState(idleBase).safeToReloadNow, true);
  assert.equal(evaluateSafeReloadState({ ...idleBase, phase: 'playing' }).safeToReloadNow, false);
  assert.equal(evaluateSafeReloadState({ ...idleBase, phase: 'paused' }).safeToReloadNow, false);
  assert.equal(evaluateSafeReloadState({ ...idleBase, phase: 'victory' }).safeToReloadNow, false);
  assert.equal(evaluateSafeReloadState({ ...idleBase, phase: 'gameover' }).safeToReloadNow, false);
  assert.equal(evaluateSafeReloadState({ ...idleBase, openWorldActive: true }).safeToReloadNow, false);
  assert.equal(evaluateSafeReloadState({ ...idleBase, trollModeActive: true }).safeToReloadNow, false);
  assert.equal(evaluateSafeReloadState({ ...idleBase, realtyRushActive: true }).safeToReloadNow, false);
  assert.equal(
    evaluateSafeReloadState({ ...idleBase, inActiveMultiplayerMatch: true }).safeToReloadNow,
    false,
  );
  assert.equal(evaluateSafeReloadState({ ...idleBase, showLevelEditor: true }).safeToReloadNow, false);
  assert.equal(evaluateSafeReloadState({ ...idleBase, cloudSyncBusy: true }).safeToReloadNow, false);
  assert.equal(evaluateSafeReloadState({ ...idleBase, hasCloudConflict: true }).safeToReloadNow, false);
  assert.equal(evaluateSafeReloadState({ ...idleBase, hasActiveDialogue: true }).safeToReloadNow, false);
});

test('check throttling, backoff, loop guard, and post-reload verification prevent false successes', () => {
  assert.equal(
    shouldRunUpdateCheck({
      online: false,
      isVisible: true,
      lastCheckAt: 0,
      nowMs: 1000,
      minIntervalMs: 60_000,
    }),
    false,
  );
  assert.equal(
    shouldRunUpdateCheck({
      online: true,
      isVisible: true,
      lastCheckAt: 1000,
      nowMs: 30_000,
      minIntervalMs: 60_000,
    }),
    false,
  );
  assert.equal(
    shouldRunUpdateCheck({
      online: true,
      isVisible: true,
      lastCheckAt: 1000,
      nowMs: 30_000,
      minIntervalMs: 60_000,
      force: true,
    }),
    true,
  );

  assert.equal(computeBackoffDelayMs(0), 30_000);
  assert.equal(computeBackoffDelayMs(1), 60_000);
  assert.equal(computeBackoffDelayMs(10), 300_000);

  const storage = createMemoryStorage();
  const nowMs = 1_700_000_000_000;
  recordPendingUpdateReload(storage, {
    targetBuildId: '1.2.0-new',
    targetVersion: '1.2.0',
    attemptedAt: nowMs,
  });
  assert.equal(hasRecentReloadAttempt(storage, '1.2.0-new', nowMs + 10_000), true);
  assert.equal(
    hasRecentReloadAttempt(storage, '1.2.0-new', nowMs + RELOAD_LOOP_GUARD_MS + 1),
    false,
  );

  // Stale build must NOT claim success
  assert.deepEqual(verifyPostReloadSuccess(storage, '1.1.0-old'), {
    updated: false,
    version: null,
    buildId: null,
  });

  // Matching freshly loaded build confirms update once, then clears
  recordPendingUpdateReload(storage, {
    targetBuildId: '1.2.0-new',
    targetVersion: '1.2.0',
    attemptedAt: nowMs,
  });
  assert.deepEqual(verifyPostReloadSuccess(storage, '1.2.0-new'), {
    updated: true,
    version: '1.2.0',
    buildId: '1.2.0-new',
  });
  assert.deepEqual(verifyPostReloadSuccess(storage, '1.2.0-new'), {
    updated: false,
    version: null,
    buildId: null,
  });
});

test('scope duplicate check and obsolete cache detection isolate SHADOW TRAP safely', () => {
  const competing = findCompetingScopeRegistrations(
    [
      { scope: 'https://sharma11ji.github.io/shadow-trap-game/', id: 'primary' },
      { scope: 'https://sharma11ji.github.io/shadow-trap-game/', id: 'dup' },
      { scope: 'https://sharma11ji.github.io/other-app/', id: 'other' },
    ],
    'https://sharma11ji.github.io/shadow-trap-game/',
  );
  assert.equal(competing.length, 1);
  assert.equal(competing[0].id, 'dup');

  const obsolete = findObsoleteAppCaches(
    [
      'shadow-trap-precache-v1',
      'shadow-trap-precache-v2',
      'shadow-trap-google-fonts-webfonts',
      'other-site-cache-v1',
    ],
    ['shadow-trap-precache-v2', 'shadow-trap-google-fonts-webfonts'],
  );
  assert.deepEqual(obsolete, ['shadow-trap-precache-v1']);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createAppUpdateController,
  FLEXIBLE_DISMISS_COOLDOWN_MS,
  formatUpdateBytes,
  RESUME_CHECK_MIN_INTERVAL_MS,
  sanitizeNativeUpdatePayload,
  type StorageLike,
} from './appUpdateService';
import {
  PLAY_APP_UPDATE_TYPE,
  PLAY_INSTALL_STATUS,
  PLAY_UPDATE_AVAILABILITY,
  type ShadowTrapAndroidUpdateBridge,
  type UpdateCheckTrigger,
} from './appUpdateTypes';
import { createDefaultSave, STORAGE_KEY } from '../game/storage';

function createMemoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

function createBridgeSpy() {
  const calls = {
    checks: [] as UpdateCheckTrigger[],
    flexibleStarts: 0,
    immediateStarts: 0,
    completeInstalls: 0,
    dismissals: [] as number[],
    flushedAcks: [] as string[],
  };
  let initialSnapshotJson = '';
  let completeInstallReturn = true;

  const bridge: ShadowTrapAndroidUpdateBridge = {
    getUpdateSnapshotJson: () => initialSnapshotJson,
    checkForUpdate: (trigger) => {
      calls.checks.push(trigger);
    },
    startFlexibleUpdate: () => {
      calls.flexibleStarts += 1;
      return true;
    },
    startImmediateUpdate: () => {
      calls.immediateStarts += 1;
      return true;
    },
    completeFlexibleInstall: () => {
      calls.completeInstalls += 1;
      return completeInstallReturn;
    },
    dismissFlexibleUpdate: (versionCode) => {
      calls.dismissals.push(versionCode);
    },
    notifyProgressFlushed: (requestId) => {
      calls.flushedAcks.push(requestId);
    },
  };

  return {
    bridge,
    calls,
    setInitialJson: (json: string) => {
      initialSnapshotJson = json;
    },
    setCompleteInstallReturn: (val: boolean) => {
      completeInstallReturn = val;
    },
  };
}

test('1. Flexible update lifecycle: available -> downloading progress -> downloaded -> save flush -> restart', async () => {
  const storage = createMemoryStorage();
  const spy = createBridgeSpy();
  let nowMs = 1_700_000_000_000;
  let flushCount = 0;

  const controller = createAppUpdateController({
    getBridge: () => spy.bridge,
    isOnline: () => true,
    now: () => nowMs,
    storage,
  });
  controller.registerBeforeInstallSaveFlush(async () => {
    flushCount += 1;
  });

  controller.start();
  assert.deepEqual(spy.calls.checks, ['startup']);

  // Play reports Flexible update available
  controller.applyNativePayload({
    source: 'google_play',
    availabilityCode: PLAY_UPDATE_AVAILABILITY.UPDATE_AVAILABLE,
    installStatusCode: PLAY_INSTALL_STATUS.UNKNOWN,
    updateType: PLAY_APP_UPDATE_TYPE.FLEXIBLE,
    installedVersionName: '10.0.0',
    installedVersionCode: 10,
    availableVersionName: '10.1.0',
    availableVersionCode: 11,
    updatePriority: 2,
    totalBytesToDownload: 16_777_216,
    whatsNew: 'Improved boss audio cues and smoother touch controls.',
  });

  let snap = controller.getSnapshot();
  assert.equal(snap.platformSupported, true);
  assert.equal(snap.phase, 'available');
  assert.equal(snap.mode, 'flexible');
  assert.equal(snap.requiresImmediateAction, false);
  assert.equal(formatUpdateBytes(snap.totalBytesToDownload), '16.0 MB');

  // Player taps Update -> background download starts
  assert.equal(controller.startUpdate(), true);
  assert.equal(spy.calls.flexibleStarts, 1);

  controller.applyNativePayload({
    source: 'google_play',
    availabilityCode: PLAY_UPDATE_AVAILABILITY.UPDATE_AVAILABLE,
    installStatusCode: PLAY_INSTALL_STATUS.DOWNLOADING,
    updateType: PLAY_APP_UPDATE_TYPE.FLEXIBLE,
    installedVersionName: '10.0.0',
    installedVersionCode: 10,
    availableVersionName: '10.1.0',
    availableVersionCode: 11,
    bytesDownloaded: 8_388_608,
    totalBytesToDownload: 16_777_216,
  });
  snap = controller.getSnapshot();
  assert.equal(snap.phase, 'downloading');
  assert.equal(snap.progressPercent, 50);

  // Download completes -> prompt player to restart
  controller.applyNativePayload({
    source: 'google_play',
    availabilityCode: PLAY_UPDATE_AVAILABILITY.UPDATE_AVAILABLE,
    installStatusCode: PLAY_INSTALL_STATUS.DOWNLOADED,
    updateType: PLAY_APP_UPDATE_TYPE.FLEXIBLE,
    installedVersionName: '10.0.0',
    installedVersionCode: 10,
    availableVersionName: '10.1.0',
    availableVersionCode: 11,
    bytesDownloaded: 16_777_216,
    totalBytesToDownload: 16_777_216,
  });
  snap = controller.getSnapshot();
  assert.equal(snap.phase, 'downloaded');
  assert.equal(snap.progressPercent, 100);

  // Completing install flushes player save before triggering Play restart
  const completed = await controller.completeFlexibleInstall();
  assert.equal(completed, true);
  assert.equal(flushCount, 1);
  assert.equal(spy.calls.completeInstalls, 1);
  controller.stop();
});

test('2. Immediate security update blocks gameplay, cannot be dismissed, and launches Immediate flow', () => {
  const storage = createMemoryStorage();
  const spy = createBridgeSpy();

  const controller = createAppUpdateController({
    getBridge: () => spy.bridge,
    isOnline: () => true,
    now: () => 1_700_000_000_000,
    storage,
  });
  controller.start();

  controller.applyNativePayload({
    source: 'google_play',
    availabilityCode: PLAY_UPDATE_AVAILABILITY.UPDATE_AVAILABLE,
    installStatusCode: PLAY_INSTALL_STATUS.UNKNOWN,
    updateType: PLAY_APP_UPDATE_TYPE.IMMEDIATE,
    installedVersionName: '10.0.0',
    installedVersionCode: 10,
    availableVersionName: '10.0.1',
    availableVersionCode: 11,
    updatePriority: 5,
    totalBytesToDownload: 6_291_456,
    whatsNew: 'Critical security update.',
  });

  const snap = controller.getSnapshot();
  assert.equal(snap.mode, 'immediate');
  assert.equal(snap.phase, 'available');
  assert.equal(snap.requiresImmediateAction, true);

  // Cannot dismiss critical security updates
  assert.equal(controller.dismissFlexiblePrompt(), false);
  assert.equal(controller.getSnapshot().dismissedForCurrentVersion, false);

  // Starting update calls official Immediate API
  assert.equal(controller.startUpdate(), true);
  assert.equal(spy.calls.immediateStarts, 1);
  controller.stop();
});

test('3. Interrupted downloads transition cleanly and permit immediate retry', () => {
  const spy = createBridgeSpy();
  const controller = createAppUpdateController({
    getBridge: () => spy.bridge,
    isOnline: () => true,
    now: () => 1_700_000_000_000,
    storage: createMemoryStorage(),
  });
  controller.start();

  controller.applyNativePayload({
    source: 'google_play',
    availabilityCode: PLAY_UPDATE_AVAILABILITY.UPDATE_AVAILABLE,
    installStatusCode: PLAY_INSTALL_STATUS.CANCELED,
    updateType: PLAY_APP_UPDATE_TYPE.FLEXIBLE,
    installedVersionName: '10.0.0',
    installedVersionCode: 10,
    availableVersionCode: 11,
    bytesDownloaded: 2_000_000,
    totalBytesToDownload: 10_000_000,
    errorCode: 'USER_CANCELED',
    errorMessage: 'Update download was interrupted.',
  });

  const snap = controller.getSnapshot();
  assert.equal(snap.phase, 'interrupted');
  assert.equal(controller.startUpdate(), true);
  assert.equal(spy.calls.flexibleStarts, 1);
  controller.stop();
});

test('4. Failed installations surface clear error state without crashing or corrupting state', async () => {
  const spy = createBridgeSpy();
  spy.setCompleteInstallReturn(false);

  const controller = createAppUpdateController({
    getBridge: () => spy.bridge,
    isOnline: () => true,
    now: () => 1_700_000_000_000,
    storage: createMemoryStorage(),
  });
  controller.start();

  controller.applyNativePayload({
    source: 'google_play',
    availabilityCode: PLAY_UPDATE_AVAILABILITY.UPDATE_AVAILABLE,
    installStatusCode: PLAY_INSTALL_STATUS.DOWNLOADED,
    updateType: PLAY_APP_UPDATE_TYPE.FLEXIBLE,
    installedVersionName: '10.0.0',
    installedVersionCode: 10,
    availableVersionCode: 11,
  });

  const ok = await controller.completeFlexibleInstall();
  assert.equal(ok, false);
  const snap = controller.getSnapshot();
  assert.equal(snap.phase, 'failed');
  assert.equal(snap.flushingProgress, false);
  assert.equal(snap.errorCode, 'COMPLETE_INSTALL_FAILED');
  controller.stop();
});

test('5. Offline startup & non-Android browser startup stay graceful and never simulate updates', () => {
  // Non-Android browser (no native Google Play bridge)
  const webController = createAppUpdateController({
    getBridge: () => null,
    isOnline: () => true,
    now: () => 1_700_000_000_000,
    storage: createMemoryStorage(),
  });
  webController.start();
  assert.equal(webController.getSnapshot().platformSupported, false);
  assert.equal(webController.getSnapshot().phase, 'unsupported');
  assert.equal(webController.startUpdate(), false);
  webController.stop();

  // Android startup while offline
  const spy = createBridgeSpy();
  const offlineController = createAppUpdateController({
    getBridge: () => spy.bridge,
    isOnline: () => false,
    now: () => 1_700_000_000_000,
    storage: createMemoryStorage(),
  });
  offlineController.start();
  assert.equal(spy.calls.checks.length, 0);
  assert.equal(offlineController.getSnapshot().phase, 'offline');
  assert.equal(offlineController.getSnapshot().errorCode, null);
  offlineController.stop();
});

test('6. Existing player progress is preserved and flushed intact before update install', async () => {
  const storage = createMemoryStorage();
  const spy = createBridgeSpy();

  const existingSave = createDefaultSave();
  existingSave.unlockedLevel = 27;
  existingSave.totalCoins = 4250;
  existingSave.totalGems = 85;
  storage.setItem(STORAGE_KEY, JSON.stringify(existingSave));

  const controller = createAppUpdateController({
    getBridge: () => spy.bridge,
    isOnline: () => true,
    now: () => 1_700_000_000_000,
    storage,
  });

  let savedBeforeRestart = false;
  controller.registerBeforeInstallSaveFlush(() => {
    const updated = { ...existingSave, totalCoins: 4500 };
    storage.setItem(STORAGE_KEY, JSON.stringify(updated));
    savedBeforeRestart = true;
  });

  controller.start();
  controller.applyNativePayload({
    source: 'google_play',
    availabilityCode: PLAY_UPDATE_AVAILABILITY.UPDATE_AVAILABLE,
    installStatusCode: PLAY_INSTALL_STATUS.DOWNLOADED,
    updateType: PLAY_APP_UPDATE_TYPE.FLEXIBLE,
    installedVersionName: '10.0.0',
    installedVersionCode: 10,
    availableVersionCode: 11,
  });

  await controller.completeFlexibleInstall();
  assert.equal(savedBeforeRestart, true);

  // Verify player save data remained intact and upgraded cleanly in storage
  const rawAfter = storage.getItem(STORAGE_KEY);
  assert.ok(rawAfter);
  const parsedAfter = JSON.parse(rawAfter);
  assert.equal(parsedAfter.unlockedLevel, 27);
  assert.equal(parsedAfter.totalCoins, 4500);
  assert.equal(parsedAfter.totalGems, 85);
  controller.stop();
});

test('7. Returning to game resumes interrupted Immediate updates, suppresses repeated Flexible popups, and rejects untrusted payloads', () => {
  const storage = createMemoryStorage();
  const spy = createBridgeSpy();
  let nowMs = 1_700_000_000_000;

  const controller = createAppUpdateController({
    getBridge: () => spy.bridge,
    isOnline: () => true,
    now: () => nowMs,
    storage,
  });
  controller.start();
  assert.equal(spy.calls.checks.length, 1);

  // Rapid non-urgent resume within throttle window is skipped to avoid API/popup spam
  nowMs += 5_000;
  assert.equal(controller.checkForUpdate('resume'), false);
  assert.equal(spy.calls.checks.length, 1);

  // After throttle window, resume check executes
  nowMs += RESUME_CHECK_MIN_INTERVAL_MS + 1_000;
  assert.equal(controller.checkForUpdate('resume'), true);
  assert.equal(spy.calls.checks.length, 2);

  // Flexible dismissal suppresses duplicate popup for same version during 24h cooldown
  controller.applyNativePayload({
    source: 'google_play',
    availabilityCode: PLAY_UPDATE_AVAILABILITY.UPDATE_AVAILABLE,
    installStatusCode: PLAY_INSTALL_STATUS.UNKNOWN,
    updateType: PLAY_APP_UPDATE_TYPE.FLEXIBLE,
    installedVersionName: '10.0.0',
    installedVersionCode: 10,
    availableVersionCode: 11,
  });
  assert.equal(controller.dismissFlexiblePrompt(), true);
  assert.equal(controller.getSnapshot().dismissedForCurrentVersion, true);

  // Re-receiving same version within cooldown stays suppressed
  controller.applyNativePayload({
    source: 'google_play',
    availabilityCode: PLAY_UPDATE_AVAILABILITY.UPDATE_AVAILABLE,
    installStatusCode: PLAY_INSTALL_STATUS.UNKNOWN,
    updateType: PLAY_APP_UPDATE_TYPE.FLEXIBLE,
    installedVersionName: '10.0.0',
    installedVersionCode: 10,
    availableVersionCode: 11,
  });
  assert.equal(controller.getSnapshot().dismissedForCurrentVersion, true);

  // After 24h cooldown, popup can show again
  nowMs += FLEXIBLE_DISMISS_COOLDOWN_MS + 1000;
  controller.applyNativePayload({
    source: 'google_play',
    availabilityCode: PLAY_UPDATE_AVAILABILITY.UPDATE_AVAILABLE,
    installStatusCode: PLAY_INSTALL_STATUS.UNKNOWN,
    updateType: PLAY_APP_UPDATE_TYPE.FLEXIBLE,
    installedVersionName: '10.0.0',
    installedVersionCode: 10,
    availableVersionCode: 11,
  });
  assert.equal(controller.getSnapshot().dismissedForCurrentVersion, false);

  // Returning to game after interrupted Immediate update sets resumedAfterInterruption & bypasses throttle
  controller.applyNativePayload({
    source: 'google_play',
    availabilityCode: PLAY_UPDATE_AVAILABILITY.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS,
    installStatusCode: PLAY_INSTALL_STATUS.UNKNOWN,
    updateType: PLAY_APP_UPDATE_TYPE.IMMEDIATE,
    installedVersionName: '10.0.0',
    installedVersionCode: 10,
    availableVersionCode: 12,
    updatePriority: 5,
  });
  const interruptedSnap = controller.getSnapshot();
  assert.equal(interruptedSnap.requiresImmediateAction, true);
  assert.equal(interruptedSnap.resumedAfterInterruption, true);
  assert.equal(interruptedSnap.phase, 'interrupted');

  // Even 1 second later, resume check runs immediately because an Immediate update is interrupted
  nowMs += 1_000;
  assert.equal(controller.checkForUpdate('resume'), true);
  assert.equal(spy.calls.checks.length, 3);

  // Security validation: reject non-Google-Play sources and strip APK / URL injection in release notes
  assert.equal(
    sanitizeNativeUpdatePayload({
      source: 'third_party_apk',
      availabilityCode: PLAY_UPDATE_AVAILABILITY.UPDATE_AVAILABLE,
      availableVersionCode: 99,
    }),
    null,
  );
  const sanitized = sanitizeNativeUpdatePayload({
    source: 'google_play',
    availabilityCode: PLAY_UPDATE_AVAILABILITY.UPDATE_AVAILABLE,
    installedVersionCode: 10,
    availableVersionCode: 12,
    whatsNew: 'Download https://evil.example/shadowtrap.apk <script>alert(1)</script>',
  });
  assert.ok(sanitized);
  assert.equal(sanitized.whatsNew, null);
  controller.stop();
});

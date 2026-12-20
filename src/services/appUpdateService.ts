import {
  PLAY_APP_UPDATE_TYPE,
  PLAY_INSTALL_STATUS,
  PLAY_UPDATE_AVAILABILITY,
  type AppUpdateSnapshot,
  type NativePlayUpdatePayload,
  type PlayAppUpdateTypeCode,
  type PlayInstallStatusCode,
  type PlayUpdateAvailabilityCode,
  type ShadowTrapAndroidUpdateBridge,
  type UpdateCheckTrigger,
  type UpdateDismissalRecord,
  type UpdateMode,
  type UpdatePhase,
} from './appUpdateTypes';

export const UPDATE_DISMISSAL_STORAGE_KEY = 'shadow_trap_update_dismissal_v1';
export const FLEXIBLE_DISMISS_COOLDOWN_MS = 24 * 60 * 60 * 1000; // 24 hours
export const RESUME_CHECK_MIN_INTERVAL_MS = 60 * 1000; // 1 minute throttle on normal resumes
export const CRITICAL_SECURITY_PRIORITY_THRESHOLD = 4;
const MAX_VERSION_LABEL_LEN = 32;
const MAX_WHATS_NEW_LEN = 480;
const MAX_ERROR_MESSAGE_LEN = 160;

const VALID_AVAILABILITY_CODES = new Set<number>(Object.values(PLAY_UPDATE_AVAILABILITY));
const VALID_INSTALL_STATUS_CODES = new Set<number>(Object.values(PLAY_INSTALL_STATUS));
const VALID_UPDATE_TYPE_CODES = new Set<number>(Object.values(PLAY_APP_UPDATE_TYPE));

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface AppUpdateControllerDeps {
  getBridge: () => ShadowTrapAndroidUpdateBridge | null;
  isOnline: () => boolean;
  now: () => number;
  storage: StorageLike | null;
}

export type SaveFlushHandler = () => void | Promise<void>;

export interface SanitizedNativeUpdate {
  source: 'google_play';
  availabilityCode: PlayUpdateAvailabilityCode;
  installStatusCode: PlayInstallStatusCode;
  updateType: PlayAppUpdateTypeCode | null;
  installedVersionName: string;
  installedVersionCode: number;
  availableVersionName: string | null;
  availableVersionCode: number | null;
  updatePriority: number;
  clientVersionStalenessDays: number | null;
  bytesDownloaded: number;
  totalBytesToDownload: number;
  whatsNew: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  checking: boolean;
  offline: boolean;
}

function clampSafeText(value: unknown, maxLen: number): string | null {
  if (typeof value !== 'string') return null;
  // Strip control characters and neutralize any HTML angle brackets to enforce plain text
  const cleaned = value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[<>]/g, '')
    .trim();
  if (!cleaned) return null;
  return cleaned.length > maxLen ? cleaned.slice(0, maxLen) : cleaned;
}

function toSafeNonNegInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return fallback;
  return Math.floor(value);
}

/**
 * Validates and sanitizes payloads coming from the Android Google Play bridge.
 * Rejects any non-Google-Play distribution source or malformed payload.
 */
export function sanitizeNativeUpdatePayload(raw: unknown): SanitizedNativeUpdate | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as NativePlayUpdatePayload;

  // Strict security check: only accept official Google Play In-App Updates metadata.
  if (data.source !== 'google_play') return null;

  const rawAvailability = typeof data.availabilityCode === 'number' ? data.availabilityCode : PLAY_UPDATE_AVAILABILITY.UNKNOWN;
  const availabilityCode: PlayUpdateAvailabilityCode = VALID_AVAILABILITY_CODES.has(rawAvailability)
    ? (rawAvailability as PlayUpdateAvailabilityCode)
    : PLAY_UPDATE_AVAILABILITY.UNKNOWN;

  const rawInstallStatus = typeof data.installStatusCode === 'number' ? data.installStatusCode : PLAY_INSTALL_STATUS.UNKNOWN;
  const installStatusCode: PlayInstallStatusCode = VALID_INSTALL_STATUS_CODES.has(rawInstallStatus)
    ? (rawInstallStatus as PlayInstallStatusCode)
    : PLAY_INSTALL_STATUS.UNKNOWN;

  const updateType: PlayAppUpdateTypeCode | null =
    typeof data.updateType === 'number' && VALID_UPDATE_TYPE_CODES.has(data.updateType)
      ? (data.updateType as PlayAppUpdateTypeCode)
      : null;

  const installedVersionName = clampSafeText(data.installedVersionName, MAX_VERSION_LABEL_LEN) ?? '1.0.0';
  const installedVersionCode = toSafeNonNegInt(data.installedVersionCode, 1);

  const rawAvailCode =
    typeof data.availableVersionCode === 'number' &&
    Number.isFinite(data.availableVersionCode) &&
    data.availableVersionCode > 0
      ? Math.floor(data.availableVersionCode)
      : null;

  // Never allow a downgrade or same-version code to be treated as an available update
  const availableVersionCode =
    rawAvailCode !== null && rawAvailCode > installedVersionCode ? rawAvailCode : null;

  const availableVersionName =
    availableVersionCode !== null
      ? clampSafeText(data.availableVersionName, MAX_VERSION_LABEL_LEN) ?? `Build ${availableVersionCode}`
      : null;

  const updatePriority = Math.min(5, Math.max(0, toSafeNonNegInt(data.updatePriority, 0)));
  const clientVersionStalenessDays =
    typeof data.clientVersionStalenessDays === 'number' &&
    Number.isFinite(data.clientVersionStalenessDays) &&
    data.clientVersionStalenessDays >= 0
      ? Math.floor(data.clientVersionStalenessDays)
      : null;

  const totalBytesToDownload = toSafeNonNegInt(data.totalBytesToDownload, 0);
  const rawDownloaded = toSafeNonNegInt(data.bytesDownloaded, 0);
  const bytesDownloaded =
    totalBytesToDownload > 0 ? Math.min(rawDownloaded, totalBytesToDownload) : rawDownloaded;

  // Reject any release notes containing suspicious apk download links
  const candidateNotes = clampSafeText(data.whatsNew, MAX_WHATS_NEW_LEN);
  const whatsNew =
    candidateNotes && /(https?:\/\/|\.apk\b|javascript:)/i.test(candidateNotes)
      ? null
      : candidateNotes;

  const errorCode = clampSafeText(data.errorCode, 64);
  const errorMessage = clampSafeText(data.errorMessage, MAX_ERROR_MESSAGE_LEN);

  return {
    source: 'google_play',
    availabilityCode,
    installStatusCode,
    updateType,
    installedVersionName,
    installedVersionCode,
    availableVersionName,
    availableVersionCode,
    updatePriority,
    clientVersionStalenessDays,
    bytesDownloaded,
    totalBytesToDownload,
    whatsNew,
    errorCode,
    errorMessage,
    checking: data.checking === true,
    offline: data.offline === true,
  };
}

export function formatUpdateBytes(bytes: number): string | null {
  if (!Number.isFinite(bytes) || bytes <= 0) return null;
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function createUnsupportedSnapshot(): AppUpdateSnapshot {
  return {
    platformSupported: false,
    source: 'none',
    phase: 'unsupported',
    mode: 'none',
    availabilityCode: PLAY_UPDATE_AVAILABILITY.UNKNOWN,
    installStatusCode: PLAY_INSTALL_STATUS.UNKNOWN,
    installedVersionName: '1.0.0',
    installedVersionCode: 0,
    availableVersionName: null,
    availableVersionCode: null,
    updatePriority: 0,
    clientVersionStalenessDays: null,
    bytesDownloaded: 0,
    totalBytesToDownload: 0,
    progressPercent: null,
    whatsNew: null,
    requiresImmediateAction: false,
    resumedAfterInterruption: false,
    flushingProgress: false,
    errorCode: null,
    errorMessage: null,
    lastCheckedAt: null,
    dismissedForCurrentVersion: false,
  };
}

function readDismissalRecord(storage: StorageLike | null): UpdateDismissalRecord | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(UPDATE_DISMISSAL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UpdateDismissalRecord>;
    if (
      typeof parsed.versionCode === 'number' &&
      Number.isFinite(parsed.versionCode) &&
      typeof parsed.dismissedAt === 'number' &&
      Number.isFinite(parsed.dismissedAt)
    ) {
      return {
        versionCode: Math.floor(parsed.versionCode),
        dismissedAt: parsed.dismissedAt,
      };
    }
  } catch {
    // Ignore malformed dismissal storage safely
  }
  return null;
}

function writeDismissalRecord(storage: StorageLike | null, record: UpdateDismissalRecord): void {
  if (!storage) return;
  try {
    storage.setItem(UPDATE_DISMISSAL_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage quota errors
  }
}

function isDismissedForVersion(
  record: UpdateDismissalRecord | null,
  versionCode: number | null,
  nowMs: number,
): boolean {
  if (!record || versionCode === null) return false;
  if (record.versionCode !== versionCode) return false;
  return nowMs - record.dismissedAt < FLEXIBLE_DISMISS_COOLDOWN_MS;
}

function resolveMode(payload: SanitizedNativeUpdate): UpdateMode {
  if (payload.updateType === PLAY_APP_UPDATE_TYPE.IMMEDIATE) return 'immediate';
  if (payload.updateType === PLAY_APP_UPDATE_TYPE.FLEXIBLE) return 'flexible';
  if (
    payload.availabilityCode === PLAY_UPDATE_AVAILABILITY.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS
  ) {
    return 'immediate';
  }
  if (payload.availabilityCode === PLAY_UPDATE_AVAILABILITY.UPDATE_AVAILABLE) {
    return payload.updatePriority >= CRITICAL_SECURITY_PRIORITY_THRESHOLD
      ? 'immediate'
      : 'flexible';
  }
  if (
    payload.installStatusCode === PLAY_INSTALL_STATUS.PENDING ||
    payload.installStatusCode === PLAY_INSTALL_STATUS.DOWNLOADING ||
    payload.installStatusCode === PLAY_INSTALL_STATUS.DOWNLOADED ||
    payload.installStatusCode === PLAY_INSTALL_STATUS.INSTALLING
  ) {
    return payload.updatePriority >= CRITICAL_SECURITY_PRIORITY_THRESHOLD
      ? 'immediate'
      : 'flexible';
  }
  return 'none';
}

function resolvePhase(payload: SanitizedNativeUpdate, mode: UpdateMode): UpdatePhase {
  if (payload.offline) return 'offline';
  if (payload.checking) return 'checking';

  switch (payload.installStatusCode) {
    case PLAY_INSTALL_STATUS.DOWNLOADED:
      return 'downloaded';
    case PLAY_INSTALL_STATUS.DOWNLOADING:
      return 'downloading';
    case PLAY_INSTALL_STATUS.PENDING:
      return 'pending';
    case PLAY_INSTALL_STATUS.INSTALLING:
      return 'installing';
    case PLAY_INSTALL_STATUS.INSTALLED:
      return 'installed';
    case PLAY_INSTALL_STATUS.FAILED:
      return 'failed';
    case PLAY_INSTALL_STATUS.CANCELED:
      return mode === 'immediate' ||
        payload.availabilityCode === PLAY_UPDATE_AVAILABILITY.UPDATE_AVAILABLE ||
        payload.availabilityCode ===
          PLAY_UPDATE_AVAILABILITY.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS
        ? 'interrupted'
        : 'idle';
    default:
      break;
  }

  if (
    payload.availabilityCode === PLAY_UPDATE_AVAILABILITY.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS
  ) {
    return 'interrupted';
  }
  if (
    payload.availabilityCode === PLAY_UPDATE_AVAILABILITY.UPDATE_AVAILABLE &&
    payload.availableVersionCode !== null
  ) {
    return 'available';
  }
  if (payload.errorCode) {
    return 'failed';
  }
  return 'idle';
}

export class AppUpdateController {
  private deps: AppUpdateControllerDeps;
  private snapshot: AppUpdateSnapshot;
  private listeners = new Set<(snapshot: AppUpdateSnapshot) => void>();
  private saveFlushHandlers = new Set<SaveFlushHandler>();
  private lastResumeCheckAt = 0;
  private started = false;
  private detachLifecycle: (() => void) | null = null;

  constructor(deps: AppUpdateControllerDeps) {
    this.deps = deps;
    this.snapshot = createUnsupportedSnapshot();
  }

  getSnapshot(): AppUpdateSnapshot {
    return this.snapshot;
  }

  subscribe(listener: (snapshot: AppUpdateSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.listeners.delete(listener);
    };
  }

  registerBeforeInstallSaveFlush(handler: SaveFlushHandler): () => void {
    this.saveFlushHandlers.add(handler);
    return () => {
      this.saveFlushHandlers.delete(handler);
    };
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener(this.snapshot);
    }
  }

  private updateSnapshot(next: AppUpdateSnapshot): void {
    this.snapshot = next;
    this.emit();
  }

  /**
   * Starts automatic update checks on startup and on returning to the game.
   * Safe no-op in regular web browsers (never simulates updates).
   */
  start(): void {
    if (this.started) return;
    this.started = true;

    const bridge = this.deps.getBridge();
    if (!bridge) {
      this.updateSnapshot(createUnsupportedSnapshot());
      return;
    }

    // Wire native push event callback and save-flush callback
    if (typeof window !== 'undefined') {
      window.__SHADOW_TRAP_ON_PLAY_UPDATE__ = (payloadJson: string) => {
        this.applyNativePayloadJson(payloadJson);
      };
      window.__SHADOW_TRAP_FLUSH_SAVE_FOR_UPDATE__ = (requestId: string) => {
        void this.flushProgressAndAcknowledge(requestId);
      };

      const onVisibilityChange = () => {
        if (document.visibilityState === 'visible') {
          this.checkForUpdate('resume');
        }
      };
      const onWindowFocus = () => {
        this.checkForUpdate('resume');
      };

      document.addEventListener('visibilitychange', onVisibilityChange);
      window.addEventListener('focus', onWindowFocus);
      this.detachLifecycle = () => {
        document.removeEventListener('visibilitychange', onVisibilityChange);
        window.removeEventListener('focus', onWindowFocus);
        delete window.__SHADOW_TRAP_ON_PLAY_UPDATE__;
        delete window.__SHADOW_TRAP_FLUSH_SAVE_FOR_UPDATE__;
      };
    }

    // Hydrate current native snapshot if already available
    try {
      const initialJson = bridge.getUpdateSnapshotJson();
      if (initialJson) {
        this.applyNativePayloadJson(initialJson);
      }
    } catch {
      // Ignore bridge read failures safely
    }

    this.checkForUpdate('startup');
  }

  stop(): void {
    if (!this.started) return;
    this.started = false;
    this.detachLifecycle?.();
    this.detachLifecycle = null;
  }

  /**
   * Requests an official Google Play update check through the native Android bridge.
   * Respects offline state and throttles non-urgent resume checks to prevent popup spam.
   */
  checkForUpdate(trigger: UpdateCheckTrigger): boolean {
    const bridge = this.deps.getBridge();
    if (!bridge) {
      this.updateSnapshot(createUnsupportedSnapshot());
      return false;
    }

    const nowMs = this.deps.now();
    const urgentState =
      this.snapshot.requiresImmediateAction ||
      this.snapshot.phase === 'downloaded' ||
      this.snapshot.phase === 'downloading' ||
      this.snapshot.phase === 'interrupted';

    if (
      trigger === 'resume' &&
      !urgentState &&
      this.lastResumeCheckAt > 0 &&
      nowMs - this.lastResumeCheckAt < RESUME_CHECK_MIN_INTERVAL_MS
    ) {
      return false;
    }

    if (!this.deps.isOnline()) {
      // Offline startup or resume: stay graceful without crashing or faking an update
      if (this.snapshot.phase !== 'downloaded' && !this.snapshot.requiresImmediateAction) {
        this.updateSnapshot({
          ...this.snapshot,
          platformSupported: true,
          source: 'google_play',
          phase: 'offline',
          errorCode: null,
          errorMessage: null,
          lastCheckedAt: nowMs,
        });
      }
      return false;
    }

    this.lastResumeCheckAt = nowMs;
    try {
      bridge.checkForUpdate(trigger);
      return true;
    } catch {
      this.updateSnapshot({
        ...this.snapshot,
        platformSupported: true,
        source: 'google_play',
        phase: 'failed',
        errorCode: 'BRIDGE_CHECK_ERROR',
        errorMessage: 'Unable to check Google Play for updates right now.',
        lastCheckedAt: nowMs,
      });
      return false;
    }
  }

  applyNativePayloadJson(payloadJson: string): boolean {
    let parsed: unknown;
    try {
      parsed = JSON.parse(payloadJson);
    } catch {
      return false;
    }
    return this.applyNativePayload(parsed);
  }

  applyNativePayload(rawPayload: unknown): boolean {
    const sanitized = sanitizeNativeUpdatePayload(rawPayload);
    if (!sanitized) return false;

    const nowMs = this.deps.now();
    const mode = resolveMode(sanitized);
    const phase = resolvePhase(sanitized, mode);
    const resumedAfterInterruption =
      sanitized.availabilityCode ===
        PLAY_UPDATE_AVAILABILITY.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS ||
      (mode === 'immediate' && phase === 'interrupted');

    const requiresImmediateAction =
      mode === 'immediate' &&
      (phase === 'available' ||
        phase === 'pending' ||
        phase === 'downloading' ||
        phase === 'downloaded' ||
        phase === 'installing' ||
        phase === 'interrupted' ||
        phase === 'failed');

    const dismissalRecord = readDismissalRecord(this.deps.storage);
    // Never suppress Immediate security updates or ready-to-install Flexible downloads
    const dismissedForCurrentVersion =
      !requiresImmediateAction &&
      phase === 'available' &&
      mode === 'flexible' &&
      isDismissedForVersion(dismissalRecord, sanitized.availableVersionCode, nowMs);

    const progressPercent =
      sanitized.totalBytesToDownload > 0
        ? Math.min(
            100,
            Math.max(
              0,
              Math.round((sanitized.bytesDownloaded / sanitized.totalBytesToDownload) * 100),
            ),
          )
        : phase === 'downloaded' || phase === 'installed'
          ? 100
          : null;

    this.updateSnapshot({
      platformSupported: true,
      source: 'google_play',
      phase,
      mode,
      availabilityCode: sanitized.availabilityCode,
      installStatusCode: sanitized.installStatusCode,
      installedVersionName: sanitized.installedVersionName,
      installedVersionCode: sanitized.installedVersionCode,
      availableVersionName: sanitized.availableVersionName,
      availableVersionCode: sanitized.availableVersionCode,
      updatePriority: sanitized.updatePriority,
      clientVersionStalenessDays: sanitized.clientVersionStalenessDays,
      bytesDownloaded: sanitized.bytesDownloaded,
      totalBytesToDownload: sanitized.totalBytesToDownload,
      progressPercent,
      whatsNew: sanitized.whatsNew,
      requiresImmediateAction,
      resumedAfterInterruption,
      flushingProgress: false,
      errorCode: sanitized.errorCode,
      errorMessage: sanitized.errorMessage,
      lastCheckedAt: nowMs,
      dismissedForCurrentVersion,
    });
    return true;
  }

  /**
   * Starts the official Google Play Flexible or Immediate update flow
   * matching the current update mode reported by Google Play.
   */
  startUpdate(): boolean {
    const bridge = this.deps.getBridge();
    if (!bridge || !this.snapshot.platformSupported) return false;
    if (
      this.snapshot.phase !== 'available' &&
      this.snapshot.phase !== 'interrupted' &&
      this.snapshot.phase !== 'failed'
    ) {
      return false;
    }

    try {
      if (this.snapshot.mode === 'immediate' || this.snapshot.requiresImmediateAction) {
        return bridge.startImmediateUpdate();
      }
      if (this.snapshot.mode === 'flexible') {
        return bridge.startFlexibleUpdate();
      }
      return false;
    } catch {
      this.updateSnapshot({
        ...this.snapshot,
        phase: 'failed',
        errorCode: 'START_FLOW_FAILED',
        errorMessage: 'Could not launch Google Play update flow.',
      });
      return false;
    }
  }

  /**
   * Flushes all local/cloud game progress cleanly, then asks Google Play to
   * complete installation and restart the app.
   */
  async completeFlexibleInstall(): Promise<boolean> {
    const bridge = this.deps.getBridge();
    if (!bridge || !this.snapshot.platformSupported) return false;
    if (this.snapshot.phase !== 'downloaded') return false;

    this.updateSnapshot({ ...this.snapshot, flushingProgress: true });
    await this.runSaveFlushHandlers();

    try {
      const ok = bridge.completeFlexibleInstall();
      if (!ok) {
        this.updateSnapshot({
          ...this.snapshot,
          flushingProgress: false,
          phase: 'failed',
          errorCode: 'COMPLETE_INSTALL_FAILED',
          errorMessage: 'Installation could not be started. Please try again.',
        });
      }
      return ok;
    } catch {
      this.updateSnapshot({
        ...this.snapshot,
        flushingProgress: false,
        phase: 'failed',
        errorCode: 'COMPLETE_INSTALL_EXCEPTION',
        errorMessage: 'Installation was interrupted. Your progress is safe.',
      });
      return false;
    }
  }

  /**
   * Dismisses a non-critical Flexible update prompt for the current version (24h cooldown).
   * Immediate security updates cannot be dismissed.
   */
  dismissFlexiblePrompt(): boolean {
    if (this.snapshot.requiresImmediateAction || this.snapshot.mode !== 'flexible') {
      return false;
    }
    if (this.snapshot.availableVersionCode === null) return false;

    const record: UpdateDismissalRecord = {
      versionCode: this.snapshot.availableVersionCode,
      dismissedAt: this.deps.now(),
    };
    writeDismissalRecord(this.deps.storage, record);

    const bridge = this.deps.getBridge();
    try {
      bridge?.dismissFlexibleUpdate(this.snapshot.availableVersionCode);
    } catch {
      // Dismissal is already recorded locally
    }

    this.updateSnapshot({
      ...this.snapshot,
      dismissedForCurrentVersion: true,
    });
    return true;
  }

  private async runSaveFlushHandlers(): Promise<void> {
    const tasks: Array<Promise<void>> = [];
    for (const handler of this.saveFlushHandlers) {
      try {
        const res = handler();
        if (res && typeof (res as Promise<void>).then === 'function') {
          tasks.push(
            (res as Promise<void>).catch(() => {
              // Never block install forever on a transient cloud error; local save is synchronous
            }),
          );
        }
      } catch {
        // Keep flushing remaining handlers
      }
    }
    if (tasks.length > 0) {
      await Promise.race([
        Promise.all(tasks),
        new Promise<void>((resolve) => setTimeout(resolve, 1500)),
      ]);
    }
  }

  private async flushProgressAndAcknowledge(requestId: string): Promise<void> {
    await this.runSaveFlushHandlers();
    const bridge = this.deps.getBridge();
    try {
      bridge?.notifyProgressFlushed(requestId);
    } catch {
      // Ignore bridge ack failure
    }
  }
}

export function createAppUpdateController(
  overrides: Partial<AppUpdateControllerDeps> = {},
): AppUpdateController {
  return new AppUpdateController({
    getBridge:
      overrides.getBridge ??
      (() => (typeof window !== 'undefined' ? window.ShadowTrapAndroidUpdates ?? null : null)),
    isOnline:
      overrides.isOnline ??
      (() => (typeof navigator !== 'undefined' ? navigator.onLine !== false : true)),
    now: overrides.now ?? (() => Date.now()),
    storage:
      overrides.storage !== undefined
        ? overrides.storage
        : typeof window !== 'undefined'
          ? window.localStorage
          : null,
  });
}

export const appUpdateService = createAppUpdateController();

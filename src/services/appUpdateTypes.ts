/**
 * Official Google Play In-App Updates type contracts for SHADOW TRAP.
 * Mirrors com.google.android.play.core.install.model.* constants strictly.
 */

export const PLAY_UPDATE_AVAILABILITY = {
  UNKNOWN: 0,
  UPDATE_NOT_AVAILABLE: 1,
  UPDATE_AVAILABLE: 2,
  DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS: 3,
} as const;

export type PlayUpdateAvailabilityCode =
  (typeof PLAY_UPDATE_AVAILABILITY)[keyof typeof PLAY_UPDATE_AVAILABILITY];

export const PLAY_APP_UPDATE_TYPE = {
  FLEXIBLE: 0,
  IMMEDIATE: 1,
} as const;

export type PlayAppUpdateTypeCode =
  (typeof PLAY_APP_UPDATE_TYPE)[keyof typeof PLAY_APP_UPDATE_TYPE];

export const PLAY_INSTALL_STATUS = {
  UNKNOWN: 0,
  PENDING: 1,
  DOWNLOADING: 2,
  INSTALLING: 3,
  INSTALLED: 4,
  FAILED: 5,
  CANCELED: 6,
  DOWNLOADED: 11,
} as const;

export type PlayInstallStatusCode =
  (typeof PLAY_INSTALL_STATUS)[keyof typeof PLAY_INSTALL_STATUS];

export type UpdateMode = 'none' | 'flexible' | 'immediate';

export type UpdateCheckTrigger = 'startup' | 'resume';

export type UpdatePhase =
  | 'unsupported'
  | 'idle'
  | 'checking'
  | 'available'
  | 'pending'
  | 'downloading'
  | 'downloaded'
  | 'installing'
  | 'installed'
  | 'interrupted'
  | 'failed'
  | 'offline';

export interface AppUpdateSnapshot {
  /** True only when hosted inside the official Android Google Play wrapper */
  platformSupported: boolean;
  /** Trusted distribution source reported by native Play Core API */
  source: 'google_play' | 'none';
  phase: UpdatePhase;
  mode: UpdateMode;
  availabilityCode: PlayUpdateAvailabilityCode;
  installStatusCode: PlayInstallStatusCode;
  installedVersionName: string;
  installedVersionCode: number;
  availableVersionName: string | null;
  availableVersionCode: number | null;
  /** Play update priority (0-5; >= 4 treated as critical security / immediate) */
  updatePriority: number;
  clientVersionStalenessDays: number | null;
  bytesDownloaded: number;
  totalBytesToDownload: number;
  /** Download progress percentage 0..100 when totalBytesToDownload > 0 */
  progressPercent: number | null;
  /** Plain-text release notes from trusted release metadata (never HTML/URLs) */
  whatsNew: string | null;
  /** True when user must update before continuing gameplay (critical security update) */
  requiresImmediateAction: boolean;
  /** True when an Immediate update was interrupted and must resume on return */
  resumedAfterInterruption: boolean;
  /** True while save data is flushing right before Google Play completes install */
  flushingProgress: boolean;
  /** Human-readable status or safe error code key */
  errorCode: string | null;
  errorMessage: string | null;
  lastCheckedAt: number | null;
  /** True when a non-critical Flexible banner was dismissed for this version */
  dismissedForCurrentVersion: boolean;
}

/**
 * Native payload emitted by ShadowTrapUpdateBridge (Kotlin) via WebView bridge.
 * All fields are untrusted until validated by sanitizeNativeUpdatePayload.
 */
export interface NativePlayUpdatePayload {
  source?: unknown;
  availabilityCode?: unknown;
  installStatusCode?: unknown;
  updateType?: unknown;
  installedVersionName?: unknown;
  installedVersionCode?: unknown;
  availableVersionName?: unknown;
  availableVersionCode?: unknown;
  updatePriority?: unknown;
  clientVersionStalenessDays?: unknown;
  bytesDownloaded?: unknown;
  totalBytesToDownload?: unknown;
  whatsNew?: unknown;
  errorCode?: unknown;
  errorMessage?: unknown;
  checking?: unknown;
  offline?: unknown;
}

/**
 * Native Android @JavascriptInterface exposed exclusively inside the signed Android build
 * by ShadowTrapUpdateBridge.kt on https://appassets.androidplatform.net.
 */
export interface ShadowTrapAndroidUpdateBridge {
  getUpdateSnapshotJson(): string;
  checkForUpdate(trigger: UpdateCheckTrigger): void;
  startFlexibleUpdate(): boolean;
  startImmediateUpdate(): boolean;
  completeFlexibleInstall(): boolean;
  dismissFlexibleUpdate(availableVersionCode: number): void;
  notifyProgressFlushed(requestId: string): void;
}

export interface UpdateDismissalRecord {
  versionCode: number;
  dismissedAt: number;
}

declare global {
  interface Window {
    ShadowTrapAndroidUpdates?: ShadowTrapAndroidUpdateBridge;
    __SHADOW_TRAP_ON_PLAY_UPDATE__?: (payloadJson: string) => void;
    __SHADOW_TRAP_FLUSH_SAVE_FOR_UPDATE__?: (requestId: string) => void;
  }
}

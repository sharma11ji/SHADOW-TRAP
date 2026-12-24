/**
 * Pure, framework-free Automatic Update Policy & Validation Helpers
 * for SHADOW TRAP (React + Vite + TypeScript + PWA on GitHub Pages).
 *
 * Security & Safety invariants:
 * - Only accepts version manifests over HTTPS from trusted same-origin hosts
 *   (plus localhost/127.0.0.1 during local testing).
 * - Never executes remote scripts or injects untrusted HTML.
 * - Blocks auto-reload during any active gameplay, boss fight, challenge,
 *   multiplayer match, editor session, or cloud save sync/conflict.
 * - Uses sessionStorage loop guards so a failed/stale CDN response can never
 *   cause infinite reload loops.
 */

export const TRUSTED_PROD_ORIGIN = 'https://sharma11ji.github.io';
export const DEFAULT_GITHUB_PAGES_BASE = '/shadow-trap-game/';

export const VERSION_CHECK_INTERVAL_MS = 10 * 60 * 1000; // 10 min periodic check while active
export const VERSION_CHECK_MIN_THROTTLE_MS = 60 * 1000; // 1 min throttle on tab focus/visibility return
export const RELOAD_LOOP_GUARD_MS = 60 * 1000; // Never attempt reloading the exact same buildId twice within 60s
export const AUTO_RELOAD_GRACE_MS = 1400; // Brief non-jarring notice before safe reload on idle menu

export const PENDING_UPDATE_STORAGE_KEY = 'shadow_trap_web_update_pending_v1';
export const LAST_RELOAD_GUARD_KEY = 'shadow_trap_web_update_guard_v1';

const SAFE_ID_PATTERN = /^[a-zA-Z0-9._-]+$/;
const MAX_VERSION_FIELD_LEN = 64;

export interface WebVersionManifest {
  app: 'SHADOW TRAP';
  version: string;
  buildId: string;
  buildTime: string | null;
  basePath: string | null;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface PendingUpdateRecord {
  targetBuildId: string;
  targetVersion: string;
  attemptedAt: number;
}

export interface GameplaySafetyContext {
  phase: 'title' | 'playing' | 'paused' | 'victory' | 'gameover';
  openWorldActive: boolean;
  trollModeActive: boolean;
  realtyRushActive: boolean;
  inActiveMultiplayerMatch: boolean;
  showLevelEditor: boolean;
  cloudSyncBusy: boolean;
  hasCloudConflict: boolean;
  hasActiveDialogue: boolean;
}

export interface SafeReloadDecision {
  safeToReloadNow: boolean;
  reason:
    | 'safe_idle'
    | 'active_gameplay'
    | 'paused_run'
    | 'viewing_run_result'
    | 'open_world'
    | 'troll_mode'
    | 'realty_rush'
    | 'multiplayer_match'
    | 'level_editor'
    | 'cloud_sync'
    | 'cloud_conflict'
    | 'dialogue';
}

export type WebUpdateStatus =
  | 'idle'
  | 'checking'
  | 'downloading'
  | 'waiting_safe_point'
  | 'applying'
  | 'updated'
  | 'offline'
  | 'error';

export function normalizeBasePath(basePath: string): string {
  const raw = (basePath || '/').trim();
  if (!raw || raw === '/') return '/';
  const withLeading = raw.startsWith('/') ? raw : `/${raw}`;
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`;
}

export function isTrustedUpdateOrigin(origin: string, protocol?: string): boolean {
  if (!origin) return false;
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }

  const effectiveProtocol = (protocol || parsed.protocol).toLowerCase();
  const hostname = parsed.hostname.toLowerCase();

  // Allow localhost / 127.0.0.1 for local dev & automated verification
  if (hostname === 'localhost' || hostname === '127.0.0.1') {
    return effectiveProtocol === 'http:' || effectiveProtocol === 'https:';
  }

  // Strictly enforce HTTPS for all non-local deployments
  if (effectiveProtocol !== 'https:' || parsed.protocol !== 'https:') {
    return false;
  }

  // Accept official GitHub Pages production origin
  if (parsed.origin === TRUSTED_PROD_ORIGIN) {
    return true;
  }

  // Accept same-origin HTTPS preview/hosted deployments (e.g. AI Studio preview/cloud run)
  return Boolean(parsed.hostname.includes('.'));
}

export function buildVersionCheckUrl(
  basePath: string,
  origin: string,
  cacheBustMs: number = Date.now(),
): string | null {
  if (!isTrustedUpdateOrigin(origin)) return null;
  const normalizedBase = normalizeBasePath(basePath);
  const url = new URL(`${normalizedBase}version.json`, origin);
  if (url.origin !== new URL(origin).origin) {
    return null;
  }
  url.searchParams.set('t', String(Math.floor(cacheBustMs)));
  return url.toString();
}

export function validateVersionManifest(raw: unknown): WebVersionManifest | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  if (obj.app !== 'SHADOW TRAP') return null;

  const version = typeof obj.version === 'string' ? obj.version.trim() : '';
  const buildId = typeof obj.buildId === 'string' ? obj.buildId.trim() : '';
  if (
    !version ||
    !buildId ||
    version.length > MAX_VERSION_FIELD_LEN ||
    buildId.length > MAX_VERSION_FIELD_LEN ||
    !SAFE_ID_PATTERN.test(version) ||
    !SAFE_ID_PATTERN.test(buildId)
  ) {
    return null;
  }

  let buildTime: string | null = null;
  if (typeof obj.buildTime === 'string') {
    const trimmedTime = obj.buildTime.trim();
    if (trimmedTime.length <= 40 && !Number.isNaN(Date.parse(trimmedTime))) {
      buildTime = trimmedTime;
    }
  }

  let basePath: string | null = null;
  if (typeof obj.basePath === 'string') {
    const trimmedBase = obj.basePath.trim();
    if (trimmedBase.startsWith('/') && trimmedBase.length <= 80 && !/[\s<>'"]/.test(trimmedBase)) {
      basePath = normalizeBasePath(trimmedBase);
    }
  }

  return {
    app: 'SHADOW TRAP',
    version,
    buildId,
    buildTime,
    basePath,
  };
}

export function isNewerBuildAvailable(
  currentBuildId: string,
  remote: WebVersionManifest | null,
): boolean {
  if (!remote || !currentBuildId) return false;
  // Never force reloads against a dev server build
  if (currentBuildId.endsWith('-dev')) return false;
  return remote.buildId !== currentBuildId;
}

/**
 * Determines whether it is completely safe to activate a downloaded update and reload.
 * Active gameplay, boss fights, challenges, open world, multiplayer matches, editor,
 * dialogues, result cards, and active cloud syncs ALWAYS block unexpected reloads.
 */
export function evaluateSafeReloadState(ctx: GameplaySafetyContext): SafeReloadDecision {
  if (ctx.cloudSyncBusy) return { safeToReloadNow: false, reason: 'cloud_sync' };
  if (ctx.hasCloudConflict) return { safeToReloadNow: false, reason: 'cloud_conflict' };
  if (ctx.inActiveMultiplayerMatch) return { safeToReloadNow: false, reason: 'multiplayer_match' };
  if (ctx.openWorldActive) return { safeToReloadNow: false, reason: 'open_world' };
  if (ctx.trollModeActive) return { safeToReloadNow: false, reason: 'troll_mode' };
  if (ctx.realtyRushActive) return { safeToReloadNow: false, reason: 'realty_rush' };
  if (ctx.showLevelEditor) return { safeToReloadNow: false, reason: 'level_editor' };
  if (ctx.hasActiveDialogue) return { safeToReloadNow: false, reason: 'dialogue' };
  if (ctx.phase === 'playing') return { safeToReloadNow: false, reason: 'active_gameplay' };
  if (ctx.phase === 'paused') return { safeToReloadNow: false, reason: 'paused_run' };
  if (ctx.phase === 'victory' || ctx.phase === 'gameover') {
    return { safeToReloadNow: false, reason: 'viewing_run_result' };
  }
  return { safeToReloadNow: true, reason: 'safe_idle' };
}

export function shouldRunUpdateCheck(params: {
  online: boolean;
  isVisible: boolean;
  lastCheckAt: number;
  nowMs: number;
  minIntervalMs: number;
  force?: boolean;
}): boolean {
  if (!params.online) return false;
  if (!params.isVisible && !params.force) return false;
  if (params.force) return true;
  if (params.lastCheckAt <= 0) return true;
  return params.nowMs - params.lastCheckAt >= params.minIntervalMs;
}

export function computeBackoffDelayMs(consecutiveFailures: number): number {
  const step = Math.max(0, Math.min(4, Math.floor(consecutiveFailures)));
  return Math.min(5 * 60 * 1000, 30 * 1000 * Math.pow(2, step));
}

export function hasRecentReloadAttempt(
  storage: StorageLike | null,
  targetBuildId: string,
  nowMs: number = Date.now(),
): boolean {
  if (!storage || !targetBuildId) return false;
  try {
    const raw = storage.getItem(LAST_RELOAD_GUARD_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Partial<PendingUpdateRecord>;
    if (
      parsed.targetBuildId === targetBuildId &&
      typeof parsed.attemptedAt === 'number' &&
      Number.isFinite(parsed.attemptedAt)
    ) {
      return nowMs - parsed.attemptedAt < RELOAD_LOOP_GUARD_MS;
    }
  } catch {
    // Ignore corrupted storage safely
  }
  return false;
}

export function recordPendingUpdateReload(
  storage: StorageLike | null,
  record: PendingUpdateRecord,
): void {
  if (!storage) return;
  try {
    const json = JSON.stringify(record);
    storage.setItem(PENDING_UPDATE_STORAGE_KEY, json);
    storage.setItem(LAST_RELOAD_GUARD_KEY, json);
  } catch {
    // Ignore quota errors
  }
}

/**
 * Confirms an update ONLY when the freshly loaded app's buildId actually matches
 * the expected newly deployed buildId (prevents false success messages).
 */
export function verifyPostReloadSuccess(
  storage: StorageLike | null,
  currentBuildId: string,
): { updated: boolean; version: string | null; buildId: string | null } {
  if (!storage || !currentBuildId) {
    return { updated: false, version: null, buildId: null };
  }
  try {
    const raw = storage.getItem(PENDING_UPDATE_STORAGE_KEY);
    if (!raw) return { updated: false, version: null, buildId: null };
    storage.removeItem(PENDING_UPDATE_STORAGE_KEY);
    const parsed = JSON.parse(raw) as Partial<PendingUpdateRecord>;
    if (
      typeof parsed.targetBuildId === 'string' &&
      parsed.targetBuildId === currentBuildId &&
      typeof parsed.targetVersion === 'string' &&
      SAFE_ID_PATTERN.test(parsed.targetVersion)
    ) {
      return { updated: true, version: parsed.targetVersion, buildId: currentBuildId };
    }
  } catch {
    try {
      storage.removeItem(PENDING_UPDATE_STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
  }
  return { updated: false, version: null, buildId: null };
}

/**
 * Identifies duplicate service worker registrations competing for the exact same app scope
 * without touching unrelated applications hosted on the same GitHub Pages origin.
 */
export function findCompetingScopeRegistrations<T extends { scope: string }>(
  registrations: readonly T[],
  expectedScopeUrl: string,
): T[] {
  const normExpected = normalizeBasePath(new URL(expectedScopeUrl).pathname);
  const expectedOrigin = new URL(expectedScopeUrl).origin;
  const matching = registrations.filter((reg) => {
    try {
      const parsed = new URL(reg.scope);
      return parsed.origin === expectedOrigin && normalizeBasePath(parsed.pathname) === normExpected;
    } catch {
      return false;
    }
  });
  return matching.length > 1 ? matching.slice(1) : [];
}

/**
 * Returns only obsolete Workbox/static cache names owned by SHADOW TRAP
 * so unrelated origin caches and IndexedDB/Firebase auth data are never touched.
 */
export function findObsoleteAppCaches(
  cacheNames: readonly string[],
  activeCacheNames: readonly string[],
  appPrefix = 'shadow-trap',
): string[] {
  const activeSet = new Set(activeCacheNames);
  return cacheNames.filter((name) => name.startsWith(appPrefix) && !activeSet.has(name));
}

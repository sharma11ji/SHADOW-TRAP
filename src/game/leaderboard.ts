import type { LocalLeaderboardEntry, LocalLeaderboardMode, SaveData } from './types';

export interface LeaderboardSubmissionInput {
  mode: LocalLeaderboardMode;
  score: number;
  distanceM?: number;
  survivalTimeSec?: number;
  clearTimeSec?: number;
  dateKey?: string;
  challengeTitle?: string;
  runNonce?: string | number;
}

export interface LeaderboardSubmissionResult {
  nextSave: SaveData;
  accepted: boolean;
  duplicate: boolean;
  isNewBest: boolean;
  entry: LocalLeaderboardEntry | null;
}

/**
 * Optional future online adapter contract — never fakes server data or requires paid APIs.
 * Local device records always remain primary and 100% functional offline.
 */
export interface OptionalLeaderboardAdapter {
  readonly id: string;
  submitEntry: (entry: LocalLeaderboardEntry) => Promise<void>;
}

let registeredOnlineAdapter: OptionalLeaderboardAdapter | null = null;

export function registerOptionalLeaderboardAdapter(
  adapter: OptionalLeaderboardAdapter | null,
): void {
  registeredOnlineAdapter = adapter;
}

export function getOptionalLeaderboardAdapter(): OptionalLeaderboardAdapter | null {
  return registeredOnlineAdapter;
}

/**
 * Generates a deterministic idempotency key for a run submission to prevent duplicate score inserts.
 */
export function buildSubmissionKey(input: LeaderboardSubmissionInput): string {
  const score = Math.max(0, Math.round(input.score));
  const dist = Math.max(0, Math.round(input.distanceM ?? 0));
  const timeMs = Math.max(0, Math.round((input.clearTimeSec ?? input.survivalTimeSec ?? 0) * 100));
  const tag = input.runNonce !== undefined ? String(input.runNonce) : input.dateKey ?? 'run';
  return `${input.mode}:${tag}:${score}:${dist}:${timeMs}`;
}

export function getLocalLeaderboard(
  save: SaveData,
  mode: LocalLeaderboardMode,
  limit = 10,
): LocalLeaderboardEntry[] {
  const entries = (save.localLeaderboard ?? []).filter((e) => e.mode === mode);
  const sorted = [...entries].sort((a, b) => {
    if (mode === 'daily_challenge') {
      const ta = a.clearTimeSec ?? Number.POSITIVE_INFINITY;
      const tb = b.clearTimeSec ?? Number.POSITIVE_INFINITY;
      if (ta !== tb) return ta - tb;
      return b.score - a.score;
    }
    if (b.score !== a.score) return b.score - a.score;
    return (b.distanceM ?? 0) - (a.distanceM ?? 0);
  });
  return sorted.slice(0, Math.max(1, limit));
}

/**
 * Saves a local personal record, prevents duplicate submissions, and keeps the local list bounded.
 */
export function submitLocalLeaderboardEntry(
  save: SaveData,
  input: LeaderboardSubmissionInput,
): LeaderboardSubmissionResult {
  const submissionKey = buildSubmissionKey(input);
  const submittedIds = save.submittedRecordIds ?? [];
  if (submittedIds.includes(submissionKey)) {
    return {
      nextSave: save,
      accepted: false,
      duplicate: true,
      isNewBest: false,
      entry: null,
    };
  }

  const prevModeEntries = getLocalLeaderboard(save, input.mode, 50);
  const prevTop = prevModeEntries[0];
  const isNewBest =
    input.mode === 'daily_challenge'
      ? !prevTop ||
        (input.clearTimeSec !== undefined &&
          input.clearTimeSec < (prevTop.clearTimeSec ?? Number.POSITIVE_INFINITY))
      : !prevTop || input.score > prevTop.score;

  const entry: LocalLeaderboardEntry = {
    id: `local_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    submissionKey,
    mode: input.mode,
    score: Math.max(0, Math.round(input.score)),
    distanceM: input.distanceM !== undefined ? Math.max(0, Math.round(input.distanceM)) : undefined,
    survivalTimeSec:
      input.survivalTimeSec !== undefined
        ? Number(Math.max(0, input.survivalTimeSec).toFixed(2))
        : undefined,
    clearTimeSec:
      input.clearTimeSec !== undefined
        ? Number(Math.max(0, input.clearTimeSec).toFixed(2))
        : undefined,
    dateKey: input.dateKey,
    challengeTitle: input.challengeTitle,
    recordedAt: new Date().toISOString(),
    source: 'local',
  };

  const otherModeEntries = (save.localLeaderboard ?? []).filter((e) => e.mode !== input.mode);
  const updatedModeEntries = [...prevModeEntries, entry]
    .sort((a, b) => {
      if (input.mode === 'daily_challenge') {
        const ta = a.clearTimeSec ?? Number.POSITIVE_INFINITY;
        const tb = b.clearTimeSec ?? Number.POSITIVE_INFINITY;
        if (ta !== tb) return ta - tb;
        return b.score - a.score;
      }
      if (b.score !== a.score) return b.score - a.score;
      return (b.distanceM ?? 0) - (a.distanceM ?? 0);
    })
    .slice(0, 25);

  const nextSubmitted = [...submittedIds, submissionKey].slice(-120);

  const nextSave: SaveData = {
    ...save,
    localLeaderboard: [...otherModeEntries, ...updatedModeEntries],
    submittedRecordIds: nextSubmitted,
    lastSavedAt: new Date().toISOString(),
  };

  // Optional online adapter hook (never blocks offline local save)
  if (registeredOnlineAdapter) {
    void registeredOnlineAdapter.submitEntry(entry).catch(() => {});
  }

  return {
    nextSave,
    accepted: true,
    duplicate: false,
    isNewBest,
    entry,
  };
}

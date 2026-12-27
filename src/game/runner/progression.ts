import type { RunnerRunSummary, ShadowRunnerSaveState } from './types';

export function createDefaultShadowRunnerSave(): ShadowRunnerSaveState {
  return {
    bestScore: 0,
    bestDistanceM: 0,
    bestEmbers: 0,
    totalRuns: 0,
    totalDistanceM: 0,
    totalEmbersCollected: 0,
  };
}

export function sanitizeShadowRunnerSave(input: unknown): ShadowRunnerSaveState {
  if (!input || typeof input !== 'object') {
    return createDefaultShadowRunnerSave();
  }
  const raw = input as Partial<ShadowRunnerSaveState>;
  const safeInt = (val: unknown): number => {
    const n = Number(val);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  };
  return {
    bestScore: safeInt(raw.bestScore),
    bestDistanceM: safeInt(raw.bestDistanceM),
    bestEmbers: safeInt(raw.bestEmbers),
    totalRuns: safeInt(raw.totalRuns),
    totalDistanceM: safeInt(raw.totalDistanceM),
    totalEmbersCollected: safeInt(raw.totalEmbersCollected),
  };
}

export function applyRunnerRunToSave(
  prev: ShadowRunnerSaveState | undefined,
  summary: RunnerRunSummary,
): ShadowRunnerSaveState {
  const base = sanitizeShadowRunnerSave(prev);
  return {
    bestScore: Math.max(base.bestScore, Math.floor(summary.score)),
    bestDistanceM: Math.max(base.bestDistanceM, Math.floor(summary.distanceM)),
    bestEmbers: Math.max(base.bestEmbers, Math.floor(summary.embersCollected)),
    totalRuns: base.totalRuns + 1,
    totalDistanceM: base.totalDistanceM + Math.max(0, Math.floor(summary.distanceM)),
    totalEmbersCollected: base.totalEmbersCollected + Math.max(0, Math.floor(summary.embersCollected)),
  };
}

export function mergeShadowRunnerSave(
  local: ShadowRunnerSaveState | undefined,
  cloud: ShadowRunnerSaveState | undefined,
): ShadowRunnerSaveState {
  const a = sanitizeShadowRunnerSave(local);
  const b = sanitizeShadowRunnerSave(cloud);
  return {
    bestScore: Math.max(a.bestScore, b.bestScore),
    bestDistanceM: Math.max(a.bestDistanceM, b.bestDistanceM),
    bestEmbers: Math.max(a.bestEmbers, b.bestEmbers),
    totalRuns: Math.max(a.totalRuns, b.totalRuns),
    totalDistanceM: Math.max(a.totalDistanceM, b.totalDistanceM),
    totalEmbersCollected: Math.max(a.totalEmbersCollected, b.totalEmbersCollected),
  };
}

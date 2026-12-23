import { TROLL_COIN_REWARD, TROLL_LEVELS } from './levels';
import type {
  TrollLevelProgress,
  TrollModeSaveState,
  TrollTouchButtonId,
  TrollTouchButtonPlacement,
  TrollTouchSettings,
} from './types';

const TROLL_BTN_IDS: readonly TrollTouchButtonId[] = ['left', 'right', 'jump'];

export function createDefaultTrollTouchSettings(): TrollTouchSettings {
  return {
    sizeScale: 1,
    opacity: 0.35,
    swapSides: false,
  };
}

export function sanitizeTrollTouchSettings(raw: unknown): TrollTouchSettings | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const src = raw as Record<string, unknown>;
  const sizeScaleRaw = Number(src.sizeScale);
  const opacityRaw = Number(src.opacity);
  const sizeScale = Number.isFinite(sizeScaleRaw)
    ? Number(Math.max(0.85, Math.min(1.4, sizeScaleRaw)).toFixed(3))
    : 1;
  const opacity = Number.isFinite(opacityRaw)
    ? Number(Math.max(0.15, Math.min(0.85, opacityRaw)).toFixed(2))
    : 0.35;
  const swapSides = Boolean(src.swapSides);

  let customLayout: Partial<Record<TrollTouchButtonId, TrollTouchButtonPlacement>> | undefined;
  if (src.customLayout && typeof src.customLayout === 'object' && !Array.isArray(src.customLayout)) {
    const rawMap = src.customLayout as Record<string, unknown>;
    const cleanMap: Partial<Record<TrollTouchButtonId, TrollTouchButtonPlacement>> = {};
    let count = 0;
    for (const id of TROLL_BTN_IDS) {
      const entry = rawMap[id];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const rec = entry as Record<string, unknown>;
      const xRaw = Number(rec.xRatio);
      const yRaw = Number(rec.yRatio);
      const sRaw = Number(rec.scale);
      if (!Number.isFinite(xRaw) || !Number.isFinite(yRaw) || !Number.isFinite(sRaw)) continue;
      cleanMap[id] = {
        xRatio: Number(Math.max(0.02, Math.min(0.98, xRaw)).toFixed(4)),
        yRatio: Number(Math.max(0.02, Math.min(0.98, yRaw)).toFixed(4)),
        scale: Number(Math.max(0.75, Math.min(1.6, sRaw)).toFixed(3)),
      };
      count += 1;
    }
    if (count > 0) customLayout = cleanMap;
  }

  return {
    ...(customLayout ? { customLayout } : {}),
    sizeScale,
    opacity,
    swapSides,
  };
}

export function createDefaultTrollSave(): TrollModeSaveState {
  return {
    highestUnlockedLevel: 1,
    totalDeaths: 0,
    levels: {},
  };
}

function sanitizeLevelProgress(raw: unknown): TrollLevelProgress | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  const cleared = Boolean(rec.cleared);
  const rawStars = Math.floor(Number(rec.stars) || 0);
  const stars = Math.max(0, Math.min(3, cleared ? Math.max(1, rawStars) : 0)) as 0 | 1 | 2 | 3;

  const rawTime = rec.bestTimeSec;
  const bestTimeSec =
    typeof rawTime === 'number' && Number.isFinite(rawTime) && rawTime >= 0
      ? Number(rawTime.toFixed(2))
      : null;

  const rawDeaths = rec.bestDeaths;
  const bestDeaths =
    typeof rawDeaths === 'number' && Number.isFinite(rawDeaths) && rawDeaths >= 0
      ? Math.floor(rawDeaths)
      : null;

  return {
    cleared,
    stars,
    bestTimeSec,
    bestDeaths,
    coinRewardClaimed: Boolean(rec.coinRewardClaimed || cleared),
  };
}

export function sanitizeTrollSave(raw: unknown): TrollModeSaveState {
  const maxLvl = TROLL_LEVELS.length;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createDefaultTrollSave();
  }
  const src = raw as Record<string, unknown>;
  const levels: Record<number, TrollLevelProgress> = {};
  let highestFromClears = 1;

  if (src.levels && typeof src.levels === 'object' && !Array.isArray(src.levels)) {
    for (const [key, val] of Object.entries(src.levels as Record<string, unknown>)) {
      const num = Number(key);
      if (!Number.isInteger(num) || num < 1 || num > maxLvl) continue;
      const clean = sanitizeLevelProgress(val);
      if (clean) {
        levels[num] = clean;
        if (clean.cleared) {
          highestFromClears = Math.max(highestFromClears, Math.min(maxLvl, num + 1));
        }
      }
    }
  }

  const rawUnlocked = Math.floor(Number(src.highestUnlockedLevel) || 1);
  const highestUnlockedLevel = Math.max(
    1,
    Math.min(maxLvl, Math.max(rawUnlocked, highestFromClears)),
  );
  const totalDeaths = Math.max(0, Math.floor(Number(src.totalDeaths) || 0));
  const touchSettings = sanitizeTrollTouchSettings(src.touchSettings);

  return {
    highestUnlockedLevel,
    totalDeaths,
    levels,
    ...(touchSettings ? { touchSettings } : {}),
  };
}

export function computeTrollStars(levelDeaths: number): 1 | 2 | 3 {
  const d = Math.max(0, Math.floor(levelDeaths));
  if (d === 0) return 3;
  if (d <= 3) return 2;
  return 1;
}

export function isTrollLevelUnlocked(
  trollSave: TrollModeSaveState | undefined,
  levelNumber: number,
): boolean {
  if (levelNumber <= 1) return true;
  if (levelNumber > TROLL_LEVELS.length) return false;
  const highest = trollSave?.highestUnlockedLevel ?? 1;
  return levelNumber <= highest;
}

export function getTotalTrollStars(trollSave: TrollModeSaveState | undefined): number {
  if (!trollSave) return 0;
  let sum = 0;
  for (const prog of Object.values(trollSave.levels)) {
    if (prog?.cleared) sum += prog.stars;
  }
  return sum;
}

export function getClearedTrollCount(trollSave: TrollModeSaveState | undefined): number {
  if (!trollSave) return 0;
  let count = 0;
  for (const prog of Object.values(trollSave.levels)) {
    if (prog?.cleared) count += 1;
  }
  return count;
}

export function getContinueTrollLevel(trollSave: TrollModeSaveState | undefined): number {
  const maxLvl = TROLL_LEVELS.length;
  const state = trollSave ?? createDefaultTrollSave();
  for (let i = 1; i <= maxLvl; i++) {
    if (!state.levels[i]?.cleared && i <= state.highestUnlockedLevel) {
      return i;
    }
  }
  return Math.max(1, Math.min(maxLvl, state.highestUnlockedLevel));
}

export function recordTrollDeath(
  trollSave: TrollModeSaveState | undefined,
): TrollModeSaveState {
  const base = sanitizeTrollSave(trollSave);
  return {
    ...base,
    totalDeaths: base.totalDeaths + 1,
  };
}

export function recordTrollLevelClear(
  trollSave: TrollModeSaveState | undefined,
  levelNumber: number,
  elapsedSec: number,
  levelDeaths: number,
): {
  nextTrollSave: TrollModeSaveState;
  coinsAwarded: number;
  starsEarned: 1 | 2 | 3;
  isNewBestTime: boolean;
  isNewBestDeaths: boolean;
  firstClear: boolean;
} {
  const base = sanitizeTrollSave(trollSave);
  const maxLvl = TROLL_LEVELS.length;
  const safeLevel = Math.max(1, Math.min(maxLvl, Math.floor(levelNumber)));
  const safeTime = Math.max(0, Number(elapsedSec.toFixed(2)));
  const safeDeaths = Math.max(0, Math.floor(levelDeaths));
  const starsEarned = computeTrollStars(safeDeaths);

  const prev = base.levels[safeLevel];
  const firstClear = !prev?.cleared;
  const coinsAwarded = prev?.coinRewardClaimed ? 0 : TROLL_COIN_REWARD;

  const isNewBestTime =
    prev?.bestTimeSec === null || prev?.bestTimeSec === undefined || safeTime < prev.bestTimeSec;
  const isNewBestDeaths =
    prev?.bestDeaths === null || prev?.bestDeaths === undefined || safeDeaths < prev.bestDeaths;

  const nextLevelProgress: TrollLevelProgress = {
    cleared: true,
    stars: Math.max(prev?.stars ?? 0, starsEarned) as 1 | 2 | 3,
    bestTimeSec:
      prev?.bestTimeSec !== null && prev?.bestTimeSec !== undefined
        ? Math.min(prev.bestTimeSec, safeTime)
        : safeTime,
    bestDeaths:
      prev?.bestDeaths !== null && prev?.bestDeaths !== undefined
        ? Math.min(prev.bestDeaths, safeDeaths)
        : safeDeaths,
    coinRewardClaimed: true,
  };

  const nextHighest = Math.max(
    base.highestUnlockedLevel,
    Math.min(maxLvl, safeLevel + 1),
  );

  return {
    nextTrollSave: {
      highestUnlockedLevel: nextHighest,
      totalDeaths: base.totalDeaths,
      levels: {
        ...base.levels,
        [safeLevel]: nextLevelProgress,
      },
    },
    coinsAwarded,
    starsEarned,
    isNewBestTime,
    isNewBestDeaths,
    firstClear,
  };
}

export function mergeTrollSave(
  localRaw: TrollModeSaveState | undefined,
  cloudRaw: TrollModeSaveState | undefined,
): TrollModeSaveState {
  const local = sanitizeTrollSave(localRaw);
  const cloud = sanitizeTrollSave(cloudRaw);
  const levels: Record<number, TrollLevelProgress> = {};

  for (let i = 1; i <= TROLL_LEVELS.length; i++) {
    const a = local.levels[i];
    const b = cloud.levels[i];
    if (!a && !b) continue;
    if (a && !b) {
      levels[i] = { ...a };
      continue;
    }
    if (!a && b) {
      levels[i] = { ...b };
      continue;
    }
    if (a && b) {
      const bestTimeSec =
        a.bestTimeSec !== null && b.bestTimeSec !== null
          ? Math.min(a.bestTimeSec, b.bestTimeSec)
          : a.bestTimeSec ?? b.bestTimeSec;
      const bestDeaths =
        a.bestDeaths !== null && b.bestDeaths !== null
          ? Math.min(a.bestDeaths, b.bestDeaths)
          : a.bestDeaths ?? b.bestDeaths;
      const cleared = a.cleared || b.cleared;
      levels[i] = {
        cleared,
        stars: (cleared ? Math.max(1, a.stars, b.stars) : 0) as 0 | 1 | 2 | 3,
        bestTimeSec,
        bestDeaths,
        coinRewardClaimed: a.coinRewardClaimed || b.coinRewardClaimed || cleared,
      };
    }
  }

  return sanitizeTrollSave({
    highestUnlockedLevel: Math.max(local.highestUnlockedLevel, cloud.highestUnlockedLevel),
    totalDeaths: Math.max(local.totalDeaths, cloud.totalDeaths),
    levels,
    ...(local.touchSettings ? { touchSettings: local.touchSettings } : cloud.touchSettings ? { touchSettings: cloud.touchSettings } : {}),
  });
}

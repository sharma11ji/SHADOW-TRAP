import { getTodayDateKey } from './daily';
import type { DailyLoginStreakState, SaveData } from './types';

export const LOGIN_STREAK_CYCLE_DAYS = 7;
export const MAX_STREAK_BONUS_MULTIPLIER = 2.0;
export const STREAK_CYCLE_BONUS_STEP = 0.1;

export interface LoginRewardTier {
  day: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  coins: number;
  embers: number;
  isMilestone?: boolean;
}

export const LOGIN_STREAK_REWARDS: readonly LoginRewardTier[] = [
  { day: 1, coins: 50, embers: 10 },
  { day: 2, coins: 75, embers: 15 },
  { day: 3, coins: 100, embers: 25 },
  { day: 4, coins: 130, embers: 35 },
  { day: 5, coins: 170, embers: 50 },
  { day: 6, coins: 220, embers: 70 },
  { day: 7, coins: 350, embers: 120, isMilestone: true },
] as const;

export type LoginStreakStatus = 'ready' | 'claimed_today' | 'clock_rollback';

export interface LoginStreakEvaluation {
  todayKey: string;
  canClaim: boolean;
  status: LoginStreakStatus;
  /** Streak shown to player right now (0 if first login or a day was missed). */
  effectiveCurrentStreak: number;
  /** Streak day reached once today's reward is claimed (or the day already claimed today). */
  activeStreakDay: number;
  /** Slot (1..7) highlighted on the 7-day track. */
  cycleDay: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  /** Reward bonus multiplier for the active cycle (1.0x for days 1-7, +10% per extra cycle up to 2.0x). */
  bonusMultiplier: number;
  rewardCoins: number;
  rewardEmbers: number;
  isMilestone: boolean;
  longestStreak: number;
  totalClaims: number;
  missedDayReset: boolean;
  lastClaimDateKey: string | null;
}

export interface ClaimLoginRewardResult {
  claimed: boolean;
  reason?: Exclude<LoginStreakStatus, 'ready'>;
  nextSave: SaveData;
  rewardCoins: number;
  rewardEmbers: number;
  streakDay: number;
  cycleDay: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  bonusMultiplier: number;
  isMilestone: boolean;
}

const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

function toNonNegativeInt(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.floor(num);
}

/**
 * Validates strict YYYY-MM-DD calendar date keys (rejects impossible dates like 2026-02-31).
 */
export function isValidDateKey(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = DATE_KEY_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

/**
 * Returns integer calendar days from `fromKey` to `toKey` using UTC midnight math (DST-safe).
 * Returns null if either date key is invalid.
 */
export function getDateKeyDayDiff(fromKey: string, toKey: string): number | null {
  if (!isValidDateKey(fromKey) || !isValidDateKey(toKey)) return null;
  const f = DATE_KEY_RE.exec(fromKey)!;
  const t = DATE_KEY_RE.exec(toKey)!;
  const fromMs = Date.UTC(Number(f[1]), Number(f[2]) - 1, Number(f[3]));
  const toMs = Date.UTC(Number(t[1]), Number(t[2]) - 1, Number(t[3]));
  return Math.round((toMs - fromMs) / MS_PER_DAY);
}

export function createDefaultLoginStreakState(): DailyLoginStreakState {
  return {
    currentStreak: 0,
    longestStreak: 0,
    lastClaimDateKey: null,
    totalClaims: 0,
    lastRewardCoins: 0,
    lastRewardEmbers: 0,
  };
}

export function sanitizeLoginStreakState(raw: unknown): DailyLoginStreakState {
  if (!raw || typeof raw !== 'object') {
    return createDefaultLoginStreakState();
  }
  const obj = raw as Partial<DailyLoginStreakState>;
  const lastClaimDateKey = isValidDateKey(obj.lastClaimDateKey) ? obj.lastClaimDateKey : null;
  const currentStreak = lastClaimDateKey ? toNonNegativeInt(obj.currentStreak) : 0;
  const longestStreak = Math.max(currentStreak, toNonNegativeInt(obj.longestStreak));
  const totalClaims = Math.max(currentStreak > 0 ? 1 : 0, toNonNegativeInt(obj.totalClaims));

  return {
    currentStreak,
    longestStreak,
    lastClaimDateKey,
    totalClaims,
    lastRewardCoins: toNonNegativeInt(obj.lastRewardCoins),
    lastRewardEmbers: toNonNegativeInt(obj.lastRewardEmbers),
  };
}

export function getCycleDayForStreak(streakDay: number): 1 | 2 | 3 | 4 | 5 | 6 | 7 {
  const safe = Math.max(1, Math.floor(streakDay));
  return (((safe - 1) % LOGIN_STREAK_CYCLE_DAYS) + 1) as 1 | 2 | 3 | 4 | 5 | 6 | 7;
}

export function getStreakBonusMultiplier(streakDay: number): number {
  const safe = Math.max(1, Math.floor(streakDay));
  const completedCycles = Math.floor((safe - 1) / LOGIN_STREAK_CYCLE_DAYS);
  const raw = 1 + completedCycles * STREAK_CYCLE_BONUS_STEP;
  return Math.min(MAX_STREAK_BONUS_MULTIPLIER, Math.round(raw * 100) / 100);
}

export function getRewardForStreakDay(streakDay: number): {
  cycleDay: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  coins: number;
  embers: number;
  bonusMultiplier: number;
  isMilestone: boolean;
} {
  const cycleDay = getCycleDayForStreak(streakDay);
  const tier = LOGIN_STREAK_REWARDS[cycleDay - 1];
  const bonusMultiplier = getStreakBonusMultiplier(streakDay);
  return {
    cycleDay,
    coins: Math.round(tier.coins * bonusMultiplier),
    embers: Math.round(tier.embers * bonusMultiplier),
    bonusMultiplier,
    isMilestone: Boolean(tier.isMilestone),
  };
}

function resolveDateKey(nowOrDateKey?: Date | string): string {
  if (typeof nowOrDateKey === 'string') {
    if (isValidDateKey(nowOrDateKey)) return nowOrDateKey;
    return getTodayDateKey(new Date());
  }
  return getTodayDateKey(nowOrDateKey ?? new Date());
}

/**
 * Evaluates login streak status without mutating save state.
 * Matches `src/game/daily.ts` calendar-day boundaries so Daily Challenge and Login Streak reset together.
 */
export function evaluateLoginStreak(
  rawState: DailyLoginStreakState | undefined,
  nowOrDateKey?: Date | string,
): LoginStreakEvaluation {
  const state = sanitizeLoginStreakState(rawState);
  const todayKey = resolveDateKey(nowOrDateKey);

  if (!state.lastClaimDateKey) {
    const reward = getRewardForStreakDay(1);
    return {
      todayKey,
      canClaim: true,
      status: 'ready',
      effectiveCurrentStreak: 0,
      activeStreakDay: 1,
      cycleDay: reward.cycleDay,
      bonusMultiplier: reward.bonusMultiplier,
      rewardCoins: reward.coins,
      rewardEmbers: reward.embers,
      isMilestone: reward.isMilestone,
      longestStreak: state.longestStreak,
      totalClaims: state.totalClaims,
      missedDayReset: false,
      lastClaimDateKey: null,
    };
  }

  const diffDays = getDateKeyDayDiff(state.lastClaimDateKey, todayKey);
  if (diffDays === null || diffDays < 0) {
    // Reject backward clock tampering while preserving the player's saved streak.
    const activeDay = Math.max(1, state.currentStreak);
    const reward = getRewardForStreakDay(activeDay);
    return {
      todayKey,
      canClaim: false,
      status: 'clock_rollback',
      effectiveCurrentStreak: state.currentStreak,
      activeStreakDay: activeDay,
      cycleDay: reward.cycleDay,
      bonusMultiplier: reward.bonusMultiplier,
      rewardCoins: 0,
      rewardEmbers: 0,
      isMilestone: reward.isMilestone,
      longestStreak: state.longestStreak,
      totalClaims: state.totalClaims,
      missedDayReset: false,
      lastClaimDateKey: state.lastClaimDateKey,
    };
  }

  if (diffDays === 0) {
    const activeDay = Math.max(1, state.currentStreak);
    const reward = getRewardForStreakDay(activeDay);
    return {
      todayKey,
      canClaim: false,
      status: 'claimed_today',
      effectiveCurrentStreak: state.currentStreak,
      activeStreakDay: activeDay,
      cycleDay: reward.cycleDay,
      bonusMultiplier: reward.bonusMultiplier,
      rewardCoins: state.lastRewardCoins ?? reward.coins,
      rewardEmbers: state.lastRewardEmbers ?? reward.embers,
      isMilestone: reward.isMilestone,
      longestStreak: state.longestStreak,
      totalClaims: state.totalClaims,
      missedDayReset: false,
      lastClaimDateKey: state.lastClaimDateKey,
    };
  }

  if (diffDays === 1) {
    const nextDay = Math.max(1, state.currentStreak) + 1;
    const reward = getRewardForStreakDay(nextDay);
    return {
      todayKey,
      canClaim: true,
      status: 'ready',
      effectiveCurrentStreak: state.currentStreak,
      activeStreakDay: nextDay,
      cycleDay: reward.cycleDay,
      bonusMultiplier: reward.bonusMultiplier,
      rewardCoins: reward.coins,
      rewardEmbers: reward.embers,
      isMilestone: reward.isMilestone,
      longestStreak: state.longestStreak,
      totalClaims: state.totalClaims,
      missedDayReset: false,
      lastClaimDateKey: state.lastClaimDateKey,
    };
  }

  // Missed one or more full days: reset current streak cleanly while keeping longestStreak.
  const reward = getRewardForStreakDay(1);
  return {
    todayKey,
    canClaim: true,
    status: 'ready',
    effectiveCurrentStreak: 0,
    activeStreakDay: 1,
    cycleDay: reward.cycleDay,
    bonusMultiplier: reward.bonusMultiplier,
    rewardCoins: reward.coins,
    rewardEmbers: reward.embers,
    isMilestone: reward.isMilestone,
    longestStreak: state.longestStreak,
    totalClaims: state.totalClaims,
    missedDayReset: true,
    lastClaimDateKey: state.lastClaimDateKey,
  };
}

/**
 * Claims today's daily login reward, awarding both Coins and Embers.
 * Never double-claims on the same calendar date and blocks backward clock rollback.
 */
export function claimDailyLoginReward(
  save: SaveData,
  nowOrDateKey?: Date | string,
): ClaimLoginRewardResult {
  const evaluation = evaluateLoginStreak(save.loginStreak, nowOrDateKey);
  if (!evaluation.canClaim) {
    return {
      claimed: false,
      reason: evaluation.status === 'ready' ? 'claimed_today' : evaluation.status,
      nextSave: save,
      rewardCoins: 0,
      rewardEmbers: 0,
      streakDay: evaluation.effectiveCurrentStreak,
      cycleDay: evaluation.cycleDay,
      bonusMultiplier: evaluation.bonusMultiplier,
      isMilestone: false,
    };
  }

  const nextStreakDay = evaluation.activeStreakDay;
  const nextLongest = Math.max(evaluation.longestStreak, nextStreakDay);
  const nextTotalClaims = evaluation.totalClaims + 1;
  const nowIso = nowOrDateKey instanceof Date ? nowOrDateKey.toISOString() : new Date().toISOString();

  const nextSave: SaveData = {
    ...save,
    totalCoins: Math.max(0, Math.floor((Number(save.totalCoins) || 0) + evaluation.rewardCoins)),
    totalEmbers: Math.max(0, Math.floor((Number(save.totalEmbers) || 0) + evaluation.rewardEmbers)),
    loginStreak: {
      currentStreak: nextStreakDay,
      longestStreak: nextLongest,
      lastClaimDateKey: evaluation.todayKey,
      totalClaims: nextTotalClaims,
      lastRewardCoins: evaluation.rewardCoins,
      lastRewardEmbers: evaluation.rewardEmbers,
    },
    lastSavedAt: nowIso,
  };

  return {
    claimed: true,
    nextSave,
    rewardCoins: evaluation.rewardCoins,
    rewardEmbers: evaluation.rewardEmbers,
    streakDay: nextStreakDay,
    cycleDay: evaluation.cycleDay,
    bonusMultiplier: evaluation.bonusMultiplier,
    isMilestone: evaluation.isMilestone,
  };
}

/**
 * Non-destructively merges local and cloud login streak state across devices.
 * Preserves the highest longestStreak, highest totalClaims, and the most recent valid claim date.
 */
export function mergeLoginStreakState(
  localRaw: DailyLoginStreakState | undefined,
  cloudRaw: DailyLoginStreakState | undefined,
): DailyLoginStreakState {
  const local = sanitizeLoginStreakState(localRaw);
  const cloud = sanitizeLoginStreakState(cloudRaw);

  let chosenDateKey: string | null = null;
  let chosenCurrent = 0;
  let chosenCoins = 0;
  let chosenEmbers = 0;

  if (local.lastClaimDateKey && !cloud.lastClaimDateKey) {
    chosenDateKey = local.lastClaimDateKey;
    chosenCurrent = local.currentStreak;
    chosenCoins = local.lastRewardCoins ?? 0;
    chosenEmbers = local.lastRewardEmbers ?? 0;
  } else if (!local.lastClaimDateKey && cloud.lastClaimDateKey) {
    chosenDateKey = cloud.lastClaimDateKey;
    chosenCurrent = cloud.currentStreak;
    chosenCoins = cloud.lastRewardCoins ?? 0;
    chosenEmbers = cloud.lastRewardEmbers ?? 0;
  } else if (local.lastClaimDateKey && cloud.lastClaimDateKey) {
    const diff = getDateKeyDayDiff(cloud.lastClaimDateKey, local.lastClaimDateKey);
    if (diff !== null && diff > 0) {
      chosenDateKey = local.lastClaimDateKey;
      chosenCurrent = local.currentStreak;
      chosenCoins = local.lastRewardCoins ?? 0;
      chosenEmbers = local.lastRewardEmbers ?? 0;
    } else if (diff !== null && diff < 0) {
      chosenDateKey = cloud.lastClaimDateKey;
      chosenCurrent = cloud.currentStreak;
      chosenCoins = cloud.lastRewardCoins ?? 0;
      chosenEmbers = cloud.lastRewardEmbers ?? 0;
    } else {
      chosenDateKey = local.lastClaimDateKey;
      chosenCurrent = Math.max(local.currentStreak, cloud.currentStreak);
      chosenCoins = Math.max(local.lastRewardCoins ?? 0, cloud.lastRewardCoins ?? 0);
      chosenEmbers = Math.max(local.lastRewardEmbers ?? 0, cloud.lastRewardEmbers ?? 0);
    }
  }

  return {
    currentStreak: chosenCurrent,
    longestStreak: Math.max(local.longestStreak, cloud.longestStreak, chosenCurrent),
    lastClaimDateKey: chosenDateKey,
    totalClaims: Math.max(local.totalClaims, cloud.totalClaims, chosenCurrent > 0 ? 1 : 0),
    lastRewardCoins: chosenCoins,
    lastRewardEmbers: chosenEmbers,
  };
}

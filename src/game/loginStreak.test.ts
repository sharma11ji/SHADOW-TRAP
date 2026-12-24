import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateCloudConflict, mergeSaveData } from './cloudSync';
import {
  claimDailyLoginReward,
  evaluateLoginStreak,
  getDateKeyDayDiff,
  getRewardForStreakDay,
  getStreakBonusMultiplier,
  isValidDateKey,
  LOGIN_STREAK_REWARDS,
  MAX_STREAK_BONUS_MULTIPLIER,
  mergeLoginStreakState,
} from './loginStreak';
import { createDefaultSave, sanitizeSaveData } from './storage';

test('isValidDateKey rejects invalid or impossible calendar dates', () => {
  assert.equal(isValidDateKey('2026-12-23'), true);
  assert.equal(isValidDateKey('2024-02-29'), true);
  assert.equal(isValidDateKey('2026-02-29'), false);
  assert.equal(isValidDateKey('2026-02-31'), false);
  assert.equal(isValidDateKey('2026-13-01'), false);
  assert.equal(isValidDateKey('not-a-date'), false);
  assert.equal(isValidDateKey(null), false);
});

test('getDateKeyDayDiff calculates exact UTC calendar-day differences', () => {
  assert.equal(getDateKeyDayDiff('2026-03-07', '2026-03-08'), 1);
  assert.equal(getDateKeyDayDiff('2026-03-08', '2026-03-08'), 0);
  assert.equal(getDateKeyDayDiff('2026-03-08', '2026-03-06'), -2);
  assert.equal(getDateKeyDayDiff('2026-12-31', '2027-01-01'), 1);
  assert.equal(getDateKeyDayDiff('2026-02-31', '2026-03-01'), null);
});

test('first login claim awards Day 1 coins and embers and keeps dailyStreak independent', () => {
  const base = createDefaultSave();
  base.dailyStreak = 4; // Daily Challenge streak must remain untouched

  const evalBefore = evaluateLoginStreak(base.loginStreak, '2026-12-01');
  assert.equal(evalBefore.canClaim, true);
  assert.equal(evalBefore.status, 'ready');
  assert.equal(evalBefore.activeStreakDay, 1);
  assert.equal(evalBefore.rewardCoins, LOGIN_STREAK_REWARDS[0].coins);
  assert.equal(evalBefore.rewardEmbers, LOGIN_STREAK_REWARDS[0].embers);

  const res = claimDailyLoginReward(base, '2026-12-01');
  assert.equal(res.claimed, true);
  assert.equal(res.streakDay, 1);
  assert.equal(res.nextSave.totalCoins, LOGIN_STREAK_REWARDS[0].coins);
  assert.equal(res.nextSave.totalEmbers, LOGIN_STREAK_REWARDS[0].embers);
  assert.equal(res.nextSave.loginStreak?.currentStreak, 1);
  assert.equal(res.nextSave.loginStreak?.longestStreak, 1);
  assert.equal(res.nextSave.loginStreak?.totalClaims, 1);
  assert.equal(res.nextSave.loginStreak?.lastClaimDateKey, '2026-12-01');
  assert.equal(res.nextSave.dailyStreak, 4);
});

test('consecutive 7-day claims escalate rewards and grant Day 7 milestone bonus', () => {
  let save = createDefaultSave();
  let expectedCoins = 0;
  let expectedEmbers = 0;

  for (let i = 0; i < 7; i++) {
    const dateKey = `2026-12-0${i + 1}`;
    const res = claimDailyLoginReward(save, dateKey);
    assert.equal(res.claimed, true);
    assert.equal(res.streakDay, i + 1);
    assert.equal(res.cycleDay, i + 1);
    assert.equal(res.isMilestone, i === 6);
    expectedCoins += LOGIN_STREAK_REWARDS[i].coins;
    expectedEmbers += LOGIN_STREAK_REWARDS[i].embers;
    save = res.nextSave;
  }

  assert.equal(save.totalCoins, expectedCoins);
  assert.equal(save.totalEmbers, expectedEmbers);
  assert.equal(save.loginStreak?.currentStreak, 7);
  assert.equal(save.loginStreak?.longestStreak, 7);
  assert.equal(save.loginStreak?.totalClaims, 7);
});

test('cycle 2+ applies +10% streak bonus per cycle capped at 2.0x', () => {
  assert.equal(getStreakBonusMultiplier(1), 1.0);
  assert.equal(getStreakBonusMultiplier(7), 1.0);
  assert.equal(getStreakBonusMultiplier(8), 1.1);
  assert.equal(getStreakBonusMultiplier(15), 1.2);
  assert.equal(getStreakBonusMultiplier(100), MAX_STREAK_BONUS_MULTIPLIER);

  const day8 = getRewardForStreakDay(8);
  assert.equal(day8.cycleDay, 1);
  assert.equal(day8.bonusMultiplier, 1.1);
  assert.equal(day8.coins, Math.round(LOGIN_STREAK_REWARDS[0].coins * 1.1));
  assert.equal(day8.embers, Math.round(LOGIN_STREAK_REWARDS[0].embers * 1.1));
});

test('same-day double claim is blocked without modifying balances', () => {
  const first = claimDailyLoginReward(createDefaultSave(), '2026-12-10');
  assert.equal(first.claimed, true);

  const second = claimDailyLoginReward(first.nextSave, '2026-12-10');
  assert.equal(second.claimed, false);
  assert.equal(second.reason, 'claimed_today');
  assert.equal(second.nextSave.totalCoins, first.nextSave.totalCoins);
  assert.equal(second.nextSave.totalEmbers, first.nextSave.totalEmbers);
  assert.equal(second.nextSave.loginStreak?.currentStreak, 1);
  assert.equal(second.nextSave.loginStreak?.totalClaims, 1);
});

test('backward clock rollback is rejected and preserves saved streak', () => {
  let save = claimDailyLoginReward(createDefaultSave(), '2026-12-10').nextSave;
  save = claimDailyLoginReward(save, '2026-12-11').nextSave;
  assert.equal(save.loginStreak?.currentStreak, 2);

  const evaluation = evaluateLoginStreak(save.loginStreak, '2026-12-09');
  assert.equal(evaluation.canClaim, false);
  assert.equal(evaluation.status, 'clock_rollback');

  const blocked = claimDailyLoginReward(save, '2026-12-09');
  assert.equal(blocked.claimed, false);
  assert.equal(blocked.reason, 'clock_rollback');
  assert.equal(blocked.nextSave.loginStreak?.currentStreak, 2);
  assert.equal(blocked.nextSave.loginStreak?.lastClaimDateKey, '2026-12-11');
});

test('missed day resets current streak to Day 1 while preserving longestStreak and totalClaims', () => {
  let save = claimDailyLoginReward(createDefaultSave(), '2026-12-01').nextSave;
  save = claimDailyLoginReward(save, '2026-12-02').nextSave;
  save = claimDailyLoginReward(save, '2026-12-03').nextSave;
  assert.equal(save.loginStreak?.currentStreak, 3);

  // Skip Dec 4 -> claim on Dec 5
  const evaluation = evaluateLoginStreak(save.loginStreak, '2026-12-05');
  assert.equal(evaluation.canClaim, true);
  assert.equal(evaluation.missedDayReset, true);
  assert.equal(evaluation.effectiveCurrentStreak, 0);
  assert.equal(evaluation.activeStreakDay, 1);

  const res = claimDailyLoginReward(save, '2026-12-05');
  assert.equal(res.claimed, true);
  assert.equal(res.streakDay, 1);
  assert.equal(res.nextSave.loginStreak?.currentStreak, 1);
  assert.equal(res.nextSave.loginStreak?.longestStreak, 3);
  assert.equal(res.nextSave.loginStreak?.totalClaims, 4);
});

test('sanitizeSaveData handles legacy saves missing totalEmbers and loginStreak', () => {
  const legacy = createDefaultSave() as unknown as Record<string, unknown>;
  delete legacy.totalEmbers;
  delete legacy.loginStreak;

  const sanitized = sanitizeSaveData(legacy as Partial<ReturnType<typeof createDefaultSave>>);
  assert.equal(sanitized.totalEmbers, 0);
  assert.deepEqual(sanitized.loginStreak, {
    currentStreak: 0,
    longestStreak: 0,
    lastClaimDateKey: null,
    totalClaims: 0,
    lastRewardCoins: 0,
    lastRewardEmbers: 0,
  });
});

test('cloud sync merge preserves max embers, highest longestStreak, and latest valid claim date', () => {
  const local = createDefaultSave();
  local.totalCoins = 200;
  local.totalEmbers = 120;
  local.loginStreak = {
    currentStreak: 4,
    longestStreak: 6,
    lastClaimDateKey: '2026-12-12',
    totalClaims: 10,
    lastRewardCoins: 130,
    lastRewardEmbers: 35,
  };

  const cloud = createDefaultSave();
  cloud.totalCoins = 500;
  cloud.totalEmbers = 40;
  cloud.loginStreak = {
    currentStreak: 2,
    longestStreak: 9,
    lastClaimDateKey: '2026-12-10',
    totalClaims: 12,
    lastRewardCoins: 75,
    lastRewardEmbers: 15,
  };

  const mergedStreak = mergeLoginStreakState(local.loginStreak, cloud.loginStreak);
  assert.equal(mergedStreak.lastClaimDateKey, '2026-12-12');
  assert.equal(mergedStreak.currentStreak, 4);
  assert.equal(mergedStreak.longestStreak, 9);
  assert.equal(mergedStreak.totalClaims, 12);

  const merged = mergeSaveData(local, cloud);
  assert.equal(merged.totalCoins, 500);
  assert.equal(merged.totalEmbers, 120);
  assert.equal(merged.loginStreak?.lastClaimDateKey, '2026-12-12');
  assert.equal(merged.loginStreak?.longestStreak, 9);

  // Conflict detector recognizes embers gain as meaningful local progress
  local.lastSavedAt = '2026-12-12T10:00:00.000Z';
  cloud.lastSavedAt = '2026-12-12T10:05:00.000Z';
  const decision = evaluateCloudConflict(local, cloud);
  assert.notEqual(decision, 'pull_cloud');
});

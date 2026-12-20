import assert from 'node:assert/strict';
import test from 'node:test';
import { ACHIEVEMENTS, SKINS, SURVIVAL_MILESTONES } from './constants';
import {
  buildDailyChallengeLevel,
  formatCountdownMs,
  getFeaturedDailyChallenge,
  getMsUntilNextDailyReset,
  isConsecutiveDateKey,
} from './daily';
import {
  buildEndlessSurvivalInitialLevel,
  computeEndlessDifficulty,
  computeEndlessScore,
  generateEndlessChunk,
  updateEndlessSurvivalCorridor,
} from './endlessSurvival';
import { buildHudSnapshot, buildRunSnapshot, createSimulation, stepSimulation } from './engine';
import {
  buildSubmissionKey,
  getLocalLeaderboard,
  getOptionalLeaderboardAdapter,
  registerOptionalLeaderboardAdapter,
  submitLocalLeaderboardEntry,
} from './leaderboard';
import {
  createDefaultSave,
  recordDailyChallengeCompletion,
  recordEndlessSurvivalRun,
  sanitizeSaveData,
} from './storage';
import type { InputState } from './types';

function emptyInput(overrides: Partial<InputState> = {}): InputState {
  return {
    left: false,
    right: false,
    down: false,
    jumpHeld: false,
    jumpJustPressed: false,
    jumpJustReleased: false,
    dashJustPressed: false,
    specialJustPressed: false,
    ...overrides,
  };
}

test('Daily Challenge generates deterministic unique daily gauntlets and rolls over across dates', () => {
  const dayA1 = getFeaturedDailyChallenge('2026-12-14');
  const dayA2 = getFeaturedDailyChallenge('2026-12-14');
  const dayB = getFeaturedDailyChallenge('2026-12-15');

  assert.deepEqual(dayA1, dayA2);
  assert.notEqual(dayA1.id, dayB.id);
  assert.equal(dayA1.isFeaturedDaily, true);
  assert.ok(dayA1.trapCombo && dayA1.trapCombo.length === 3);
  assert.ok((dayA1.maxTimeSec ?? 0) >= 50);
  assert.ok((dayA1.maxLives ?? 0) >= 1 && (dayA1.maxLives ?? 0) <= 3);

  assert.equal(isConsecutiveDateKey('2026-12-14', '2026-12-15'), true);
  assert.equal(isConsecutiveDateKey('2026-12-14', '2026-12-16'), false);
  assert.equal(formatCountdownMs(3661_000), '01:01:01');
  const ms = getMsUntilNextDailyReset(new Date(2026, 11, 14, 23, 59, 0, 0));
  assert.equal(ms, 60_000);
});

test('Daily Challenge custom level is spawn-safe and enforces limited lives + time limit', () => {
  const daily = getFeaturedDailyChallenge('2026-12-14');
  const lvl = buildDailyChallengeLevel(daily);
  assert.ok(lvl.platforms.length >= 6);
  assert.ok(lvl.traps.length >= 3);
  assert.ok(lvl.exitGate.x > 1200);

  const sim = createSimulation(lvl, {
    gameMode: 'campaign',
    dailyChallenge: daily,
  });
  assert.equal(sim.player.maxHearts, Math.min(3, daily.maxLives ?? 3));
  assert.equal(sim.timeLimitSec, daily.maxTimeSec ?? null);

  // Standing idle for 1.5s on spawn sanctuary must deal 0 damage
  for (let i = 0; i < 90; i++) {
    stepSimulation(sim, emptyInput(), 1 / 60);
  }
  assert.equal(sim.damageTaken, 0);
  assert.equal(sim.phase, 'playing');
});

test('Daily Challenge tracks best time, consecutive streaks, prevents double rewards, and unlocks Chrono Stalker skin', () => {
  let save = createDefaultSave();
  const c1 = getFeaturedDailyChallenge('2026-12-12');
  const r1 = recordDailyChallengeCompletion(save, c1.id, c1.rewardCoins, {
    clearTimeSec: 34.5,
    dateKey: c1.dateKey,
    rewardGems: c1.rewardGems,
    challengeTitle: c1.title,
    runNonce: 1,
  });
  assert.equal(r1.alreadyCompleted, false);
  assert.equal(r1.newBestTime, true);
  assert.equal(r1.bestTimeSec, 34.5);
  assert.equal(r1.nextSave.dailyStreak, 1);
  const coinsAfterFirst = r1.nextSave.totalCoins;

  // Replay same day faster: no double coins, updates best time
  const r1Fast = recordDailyChallengeCompletion(r1.nextSave, c1.id, c1.rewardCoins, {
    clearTimeSec: 28.2,
    dateKey: c1.dateKey,
    rewardGems: c1.rewardGems,
    challengeTitle: c1.title,
    runNonce: 2,
  });
  assert.equal(r1Fast.alreadyCompleted, true);
  assert.equal(r1Fast.newBestTime, true);
  assert.equal(r1Fast.bestTimeSec, 28.2);
  assert.equal(r1Fast.nextSave.totalCoins, coinsAfterFirst);

  // Consecutive days 2 & 3 -> unlocks exclusive Chrono Stalker skin & daily_devotee achievement
  const c2 = getFeaturedDailyChallenge('2026-12-13');
  const r2 = recordDailyChallengeCompletion(r1Fast.nextSave, c2.id, c2.rewardCoins, {
    clearTimeSec: 30.0,
    dateKey: c2.dateKey,
    rewardGems: c2.rewardGems,
    challengeTitle: c2.title,
    runNonce: 3,
  });
  assert.equal(r2.nextSave.dailyStreak, 2);

  const c3 = getFeaturedDailyChallenge('2026-12-14');
  const r3 = recordDailyChallengeCompletion(r2.nextSave, c3.id, c3.rewardCoins, {
    clearTimeSec: 29.1,
    dateKey: c3.dateKey,
    rewardGems: c3.rewardGems,
    challengeTitle: c3.title,
    runNonce: 4,
  });
  assert.equal(r3.nextSave.dailyStreak, 3);
  assert.ok(r3.nextSave.ownedSkins.includes('chrono_stalker'));
  assert.ok(r3.newlyUnlockedSkins.includes('chrono_stalker'));
  assert.ok(r3.nextSave.unlockedAchievements.includes('daily_devotee'));
});

test('Endless Survival generates fair escalating chunks, streams/prunes corridor, and ends cleanly on death', () => {
  const lvl = buildEndlessSurvivalInitialLevel(1337, 'shadow');
  const sim = createSimulation(lvl, { gameMode: 'endless_survival' });
  assert.ok(sim.endlessSurvival);
  assert.equal(sim.gateUnlocked, false);

  // Spawn sanctuary safety: 1.5s idle = 0 damage
  for (let i = 0; i < 90; i++) {
    stepSimulation(sim, emptyInput(), 1 / 60);
  }
  assert.equal(sim.damageTaken, 0);
  assert.equal(sim.phase, 'playing');

  // Verify difficulty escalation math
  const early = computeEndlessDifficulty(20, 5);
  const late = computeEndlessDifficulty(600, 120);
  assert.ok(late.tier > early.tier);
  assert.ok(late.speedScale > early.speedScale);
  assert.ok(late.speedScale <= 1.65);

  // Verify fair gap geometry across 40 generated chunks
  let cx = 520;
  let cy = 612;
  let last = '';
  for (let i = 0; i < 40; i++) {
    const diff = computeEndlessDifficulty(i * 18, i * 3);
    const ch = generateEndlessChunk(i, cx, cy, 4242, diff.tier, diff.speedScale, last);
    const firstPlat = ch.platforms[0];
    assert.ok(firstPlat, `chunk ${i} should have at least one platform`);
    const gap = firstPlat.x - cx;
    assert.ok(gap >= 60 && gap <= 148, `chunk ${i} gap ${gap} must be fair`);
    assert.ok(ch.endX > cx, `chunk ${i} must advance corridor`);
    cx = ch.endX;
    cy = ch.endY;
    last = ch.kind;
  }

  // Advance player far forward and verify streaming + pruning keep platform count bounded
  for (let step = 0; step < 30; step++) {
    sim.player.x += 280;
    sim.cameraX = sim.player.x - 320;
    updateEndlessSurvivalCorridor(sim);
  }
  assert.ok((sim.endlessSurvival?.distanceM ?? 0) >= 250);
  assert.ok((sim.endlessSurvival?.score ?? 0) >= computeEndlessScore(250, 0, 0, 0, 0));
  assert.ok(sim.platforms.length <= 36, `platform count (${sim.platforms.length}) must stay bounded by pruning`);

  // Verify HUD & RunSnapshot carry Endless telemetry
  const hud = buildHudSnapshot(sim);
  assert.equal(hud.gameMode, 'endless_survival');
  assert.ok((hud.endlessScore ?? 0) > 0);
  assert.ok((hud.endlessDistanceM ?? 0) >= 250);

  // Falling into abyss immediately kills player and ends run (no checkpoint loop)
  sim.player.y = sim.level.height + 120;
  stepSimulation(sim, emptyInput(), 1 / 60);
  assert.equal(sim.player.hearts, 0);
  assert.equal(sim.pendingEndPhase, 'gameover');
  for (let i = 0; i < 90; i++) {
    stepSimulation(sim, emptyInput(), 1 / 60);
  }
  assert.equal(sim.phase, 'gameover');
  const snap = buildRunSnapshot(sim, null);
  assert.equal(snap.outcome, 'gameover');
  assert.ok((snap.endlessScore ?? 0) > 0);
});

test('Endless Survival milestones, exclusive Abyss Runner skin, and 600-tick performance budget', () => {
  const save = createDefaultSave();
  const res = recordEndlessSurvivalRun(save, {
    score: 10500,
    distanceM: 520,
    survivalTimeSec: 112.4,
    coinsCollected: 25,
    gemsCollected: 3,
    runNonce: 77,
  });

  assert.equal(res.isNewBestScore, true);
  assert.equal(res.isNewBestDistance, true);
  assert.equal(res.milestonesEarned.length, SURVIVAL_MILESTONES.length);
  assert.ok(res.nextSave.ownedSkins.includes('abyss_runner'));
  assert.ok(res.newlyUnlockedSkins.includes('abyss_runner'));
  assert.ok(res.nextSave.unlockedAchievements.includes('endless_voyager'));
  assert.ok(res.nextSave.unlockedAchievements.includes('endless_legend'));
  assert.equal(SKINS.length, 8);
  assert.equal(ACHIEVEMENTS.length, 28);

  // 600-tick performance benchmark (< 250ms)
  const lvl = buildEndlessSurvivalInitialLevel(999, 'shadow');
  const sim = createSimulation(lvl, { gameMode: 'endless_survival' });
  const t0 = performance.now();
  for (let i = 0; i < 600; i++) {
    stepSimulation(sim, emptyInput({ right: i < 12 }), 1 / 60);
  }
  const elapsedMs = performance.now() - t0;
  assert.ok(elapsedMs < 250, `600 endless ticks took ${elapsedMs.toFixed(1)}ms (> 250ms budget)`);
});

test('Offline-first Local Leaderboard prevents duplicates, sorts records, persists cleanly, and supports optional adapter', () => {
  let save = createDefaultSave();
  const input = {
    mode: 'endless_survival' as const,
    score: 3400,
    distanceM: 210,
    survivalTimeSec: 44.5,
    runNonce: 'run_abc',
  };
  const key = buildSubmissionKey(input);
  assert.ok(key.startsWith('endless_survival:run_abc:3400:210:'));

  const first = submitLocalLeaderboardEntry(save, input);
  assert.equal(first.accepted, true);
  assert.equal(first.duplicate, false);
  assert.equal(first.entry?.source, 'local');

  // Exact resubmission must be rejected as duplicate
  const dup = submitLocalLeaderboardEntry(first.nextSave, input);
  assert.equal(dup.accepted, false);
  assert.equal(dup.duplicate, true);
  assert.equal(getLocalLeaderboard(dup.nextSave, 'endless_survival').length, 1);

  // Higher score ranks #1
  const second = submitLocalLeaderboardEntry(dup.nextSave, {
    mode: 'endless_survival',
    score: 6200,
    distanceM: 390,
    survivalTimeSec: 81.2,
    runNonce: 'run_def',
  });
  const list = getLocalLeaderboard(second.nextSave, 'endless_survival');
  assert.equal(list.length, 2);
  assert.equal(list[0].score, 6200);
  assert.equal(list[1].score, 3400);

  // Survives JSON roundtrip through sanitizeSaveData
  const restored = sanitizeSaveData(JSON.parse(JSON.stringify(second.nextSave)));
  assert.equal(getLocalLeaderboard(restored, 'endless_survival').length, 2);
  assert.equal(getLocalLeaderboard(restored, 'endless_survival')[0].score, 6200);

  // Optional online adapter hook can be registered & cleared cleanly
  let adapterCalled = 0;
  registerOptionalLeaderboardAdapter({
    id: 'test_adapter',
    submitEntry: async () => {
      adapterCalled += 1;
    },
  });
  assert.equal(getOptionalLeaderboardAdapter()?.id, 'test_adapter');
  submitLocalLeaderboardEntry(restored, {
    mode: 'endless_survival',
    score: 7100,
    distanceM: 420,
    survivalTimeSec: 90.0,
    runNonce: 'run_ghi',
  });
  assert.equal(adapterCalled, 1);
  registerOptionalLeaderboardAdapter(null);
  assert.equal(getOptionalLeaderboardAdapter(), null);
});

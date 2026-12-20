import assert from 'node:assert/strict';
import test from 'node:test';
import { ACHIEVEMENTS, TOTAL_LEVELS, WORLDS } from './constants';
import { createSimulation, stepSimulation } from './engine';
import { ALL_LEVEL_META, getLevel, getLevelRole } from './levels';
import { createPrecisionWorldState, getLevelMechanicProfile } from './precisionTraps';
import { createSpecialChallengeState } from './specialChallenges';
import {
  createDefaultSave,
  createDefaultSkillTree,
  createDefaultUpgrades,
  getCampaignProgressSummary,
  recordLevelVictory,
  sanitizeSaveData,
} from './storage';
import type { InputState, SimulationConfig } from './types';

const IDLE_INPUT: InputState = {
  left: false,
  right: false,
  down: false,
  jumpHeld: false,
  jumpJustPressed: false,
  jumpJustReleased: false,
  dashJustPressed: false,
  specialJustPressed: false,
};

function makeSimConfig(): SimulationConfig {
  return {
    skinId: 'lantern_wanderer',
    weaponId: 'shadow_sword',
    weaponLevel: 1,
    unlockedAbilities: ['double_jump', 'shadow_dash', 'shadow_shield'],
    equippedSpecial: 'shadow_shield',
    upgrades: createDefaultUpgrades(),
    skillTree: createDefaultSkillTree(),
    reducedShake: false,
    graphicsQuality: 'medium',
    gameMode: 'campaign',
    dailyChallenge: null,
    shadowChallenge: null,
    ghostReplay: null,
  };
}

test('5-World Structure: Exact world names, 10 levels each, 50 unique stages, Challenges & Boss Milestones', () => {
  assert.equal(TOTAL_LEVELS, 50);
  assert.equal(WORLDS.length, 5);
  assert.deepEqual(
    WORLDS.map((w) => [w.name, w.levelStart, w.levelEnd]),
    [
      ['The Awakening', 1, 10],
      ['The Deception', 11, 20],
      ['The Hunt', 21, 30],
      ['The Nightmare', 31, 40],
      ['The Final Shadow', 41, 50],
    ],
  );

  assert.equal(ALL_LEVEL_META.length, 50);
  const titles = new Set<string>();
  const specialChallenges: number[] = [];
  const milestoneBosses: number[] = [];

  for (const meta of ALL_LEVEL_META) {
    assert.ok(meta.title.trim().length >= 3, `Level ${meta.number} needs a non-empty title`);
    assert.ok(meta.mechanicFocus.trim().length >= 5, `Level ${meta.number} needs English mechanicFocus`);
    assert.ok(meta.mechanicFocusHi.trim().length >= 4, `Level ${meta.number} needs Hindi mechanicFocusHi`);
    titles.add(meta.title);

    const expectedRole =
      meta.number % 10 === 0
        ? 'milestone_boss'
        : meta.number % 5 === 0
          ? 'special_challenge'
          : 'standard';
    assert.equal(meta.levelRole, expectedRole);
    assert.equal(getLevelRole(meta.number), expectedRole);

    if (meta.levelRole === 'special_challenge') specialChallenges.push(meta.number);
    if (meta.levelRole === 'milestone_boss') {
      milestoneBosses.push(meta.number);
      assert.equal(meta.isBoss, true, `Milestone Level ${meta.number} must have a boss encounter`);
      assert.ok(meta.bossName, `Milestone Level ${meta.number} must define bossName`);
    }
  }

  assert.equal(titles.size, 50, 'All 50 campaign levels must have unique titles');
  assert.deepEqual(specialChallenges, [5, 15, 25, 35, 45]);
  assert.deepEqual(milestoneBosses, [10, 20, 30, 40, 50]);

  // Level 48 features Twin Eclipse Warden mini-boss & Level 50 culminates in Eclipse Overlord
  assert.ok(
    getLevel(48).enemies.some((e) => e.isMiniBoss && e.miniBossName === 'Twin Eclipse Warden'),
    'Level 48 must feature Twin Eclipse Warden mini-boss',
  );
  assert.equal(getLevel(50).boss?.name, 'Eclipse Overlord');
});

test('Progressive Mechanics Gating: Clean per-world escalation with zero premature deception in World 1', () => {
  // World 1 (1-10): Learning core movement, spikes, moving platforms — NO hidden traps, disappearing floors, fake safe zones, or fake exits
  for (let n = 1; n <= 10; n++) {
    const profile = getLevelMechanicProfile(n);
    assert.ok(!profile.activeMechanics.includes('hidden_traps'), `W1 L${n} must not use hidden_traps`);
    assert.ok(!profile.activeMechanics.includes('disappearing_floors'), `W1 L${n} must not use disappearing_floors`);
    assert.ok(!profile.activeMechanics.includes('fake_safe_zones'), `W1 L${n} must not use fake_safe_zones`);
    assert.ok(!profile.activeMechanics.includes('surprise_endings'), `W1 L${n} must not use surprise_endings`);
    const sc = createSpecialChallengeState(getLevel(n));
    assert.equal(sc.fakeExits.length, 0, `W1 L${n} must not spawn fake exits`);
    assert.equal(sc.envShift.enabled, false, `W1 L${n} must not enable envShift`);
  }

  // World 2 (11-20): Deception mechanics introduced progressively
  assert.ok(getLevelMechanicProfile(11).activeMechanics.includes('hidden_traps'));
  assert.ok(getLevelMechanicProfile(12).activeMechanics.includes('disappearing_floors'));
  assert.ok(getLevelMechanicProfile(14).activeMechanics.includes('fake_safe_zones'));
  assert.ok(createSpecialChallengeState(getLevel(15)).fakeExits.length >= 1);

  // World 3 (21-30): Reactive obstacles, reversing lifts, moving shadow hazards
  assert.ok(getLevelMechanicProfile(21).activeMechanics.includes('reactive_obstacles'));
  assert.ok(createSpecialChallengeState(getLevel(21)).reversingPlatforms.length >= 1);
  assert.ok(createSpecialChallengeState(getLevel(22)).movingShadowObstacles.length >= 1);

  // World 4 (31-40): Environmental shifting hazards
  assert.equal(createSpecialChallengeState(getLevel(35)).envShift.enabled, true);

  // World 5 (41-50): Full mastery combination
  assert.equal(getLevelMechanicProfile(45).activeMechanics.length, 7);
  assert.equal(getLevelMechanicProfile(49).activeMechanics.length, 7);
});

test('Spawn & Geometry Fairness Across All 50 Levels: Standing idle at spawn deals 0 unavoidable damage', () => {
  for (let n = 1; n <= TOTAL_LEVELS; n++) {
    const level = getLevel(n);
    const prec = createPrecisionWorldState(level);
    assert.ok(level.exitGate.x > level.spawnX + 300, `Level ${n} exit must lie beyond spawn`);
    assert.ok(prec.profile.difficultyTier >= 1 && prec.profile.difficultyTier <= 10);

    const sim = createSimulation(level, makeSimConfig());
    const startHearts = sim.player.hearts;
    for (let tick = 0; tick < 72; tick++) {
      stepSimulation(sim, IDLE_INPUT, 1 / 60);
    }
    assert.equal(sim.phase, 'playing', `Level ${n} spawn must remain safe after 1.2s idle`);
    assert.equal(sim.player.hearts, startHearts, `Level ${n} spawn must deal 0 unavoidable damage while idle`);
  }
});

test('Campaign Progression, Replayability, Best Times, World Mastery Rewards & Save Persistence', () => {
  let save = createDefaultSave();
  assert.equal(save.saveVersion, 5);
  assert.equal(save.unlockedLevel, 1);

  // Initial summary
  const initSummary = getCampaignProgressSummary(save, 1);
  assert.equal(initSummary.completedLevelsCount, 0);
  assert.equal(initSummary.totalLevels, 50);
  assert.equal(initSummary.percentComplete, 0);
  assert.equal(initSummary.nextLevel, 1);
  assert.equal(initSummary.currentWorld.name, 'The Awakening');
  assert.equal(initSummary.worlds[0].unlocked, true);
  assert.equal(initSummary.worlds[1].unlocked, false);

  // Complete Levels 1..9 of World 1 (world mastery reward must NOT grant early)
  for (let lvl = 1; lvl <= 9; lvl++) {
    const res = recordLevelVictory(save, lvl, 28, 10, 10, false, false, { damageTaken: 0 });
    save = res.nextSave;
    assert.equal(res.worldRewardEarned, null, `World 1 reward should not trigger on Level ${lvl}`);
    assert.equal(save.unlockedLevel, lvl + 1);
  }
  assert.equal(save.unlockedLevel, 10);
  assert.equal(save.unlockedAchievements.includes('forest_master'), false);

  // Complete Level 10 (World 1 Boss Milestone) -> grants World 1 Mastery Reward + forest_master achievement + unlocks World 2 (Lv 11)
  const coinsBefore = save.totalCoins;
  const gemsBefore = save.totalGems;
  const w1Clear = recordLevelVictory(save, 10, 42, 12, 12, true, true, {
    damageTaken: 1,
  });
  save = w1Clear.nextSave;
  const w1Reward = w1Clear.worldRewardEarned;
  assert.ok(w1Reward, 'Clearing all 10 levels in World 1 must award World Mastery Reward');
  if (!w1Reward) throw new Error('Expected w1Reward');
  assert.equal(w1Reward.worldId, 'forest');
  assert.equal(w1Reward.coins, WORLDS[0].worldRewardCoins);
  assert.equal(w1Reward.gems, WORLDS[0].worldRewardGems);
  assert.equal(w1Reward.relic, 'Awakening Crest');
  assert.ok(save.rareRelics.includes('Awakening Crest'));
  assert.ok(save.claimedWorldRewards?.includes('forest'));
  assert.ok(save.unlockedAchievements.includes('forest_master'));
  assert.equal(save.unlockedLevel, 11);
  assert.ok(save.totalCoins >= coinsBefore + (WORLDS[0].worldRewardCoins ?? 0));
  assert.ok(save.totalGems >= gemsBefore + (WORLDS[0].worldRewardGems ?? 0));

  // Replaying an earlier completed level (Level 1) keeps unlockedLevel >= 11, updates bestTime when faster, and does NOT double-grant World 1 reward
  const replaySlow = recordLevelVictory(save, 1, 50, 5, 10, false, false);
  save = replaySlow.nextSave;
  assert.equal(replaySlow.newBestTime, false);
  assert.equal(save.completedLevels[1].bestTime, 28);
  assert.equal(save.unlockedLevel, 11, 'Replaying Level 1 must never regress unlockedLevel');

  const replayFast = recordLevelVictory(save, 1, 17.5, 10, 10, true, false, { damageTaken: 0 });
  save = replayFast.nextSave;
  assert.equal(replayFast.newBestTime, true);
  assert.equal(save.completedLevels[1].bestTime, 17.5);
  assert.equal(replayFast.worldRewardEarned, null, 'World Mastery Reward must only be granted once');

  // Replaying Level 10 also does NOT double-grant World 1 reward
  const replayBoss = recordLevelVictory(save, 10, 35, 12, 12, true, true);
  save = replayBoss.nextSave;
  assert.equal(replayBoss.worldRewardEarned, null);

  // Sanitize round-trip preserves claimedWorldRewards & completedLevels
  const restored = sanitizeSaveData(JSON.parse(JSON.stringify(save)));
  assert.deepEqual(restored.claimedWorldRewards, ['forest']);
  assert.equal(restored.unlockedLevel, 11);
  assert.equal(restored.completedLevels[1].bestTime, 17.5);

  const midSummary = getCampaignProgressSummary(restored, 11);
  assert.equal(midSummary.completedLevelsCount, 10);
  assert.equal(midSummary.percentComplete, 20);
  assert.equal(midSummary.worldsCompletedCount, 1);
  assert.equal(midSummary.worlds[0].completed, true);
  assert.equal(midSummary.worlds[0].rewardClaimed, true);
  assert.equal(midSummary.worlds[1].unlocked, true);
  assert.equal(midSummary.worlds[1].isCurrent, true);
  assert.equal(midSummary.nextLevel, 11);

  // Verify all 5 world mastery achievements exist
  const worldAchIds = [
    'forest_master',
    'world_deception_master',
    'world_hunt_master',
    'world_nightmare_master',
    'world_shadow_master',
  ];
  for (const id of worldAchIds) {
    assert.ok(ACHIEVEMENTS.some((a) => a.id === id), `Achievement ${id} must exist`);
  }
});

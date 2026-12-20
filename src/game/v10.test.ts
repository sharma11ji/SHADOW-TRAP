import assert from 'node:assert/strict';
import test from 'node:test';
import { buildHudSnapshot, createSimulation, stepSimulation } from './engine';
import { getLevel } from './levels';
import {
  buildSpecialChallengeLevel,
  createSpecialChallengeState,
  SPECIAL_CHALLENGES,
} from './specialChallenges';
import {
  createDefaultSave,
  createDefaultSkillTree,
  createDefaultUpgrades,
  recordShadowChallengeCompletion,
} from './storage';
import type { InputState, SimulationConfig, TrapBossSeal } from './types';
import { SHADOW_CHALLENGES } from './v3data';

function makeConfig(overrides: Partial<SimulationConfig> = {}): SimulationConfig {
  return {
    skinId: 'lantern_wanderer',
    weaponId: 'shadow_sword',
    weaponLevel: 1,
    unlockedAbilities: ['double_jump', 'shadow_dash', 'shadow_shield'],
    equippedSpecial: 'shadow_shield',
    upgrades: createDefaultUpgrades(),
    skillTree: createDefaultSkillTree(),
    reducedShake: false,
    graphicsQuality: 'high',
    gameMode: 'campaign',
    dailyChallenge: null,
    shadowChallenge: null,
    ghostReplay: null,
    ...overrides,
  };
}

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

test('v10.1: All 9 Special Challenge & Boss Encounter levels build cleanly with spawn safety and valid geometry', () => {
  assert.equal(SPECIAL_CHALLENGES.length, 9);
  const specialLevels = SPECIAL_CHALLENGES.filter((c) => c.category === 'special_level');
  const bossEncounters = SPECIAL_CHALLENGES.filter((c) => c.category === 'boss_encounter');
  assert.equal(specialLevels.length, 5);
  assert.equal(bossEncounters.length, 4);

  const titles = new Set<string>();
  for (const def of SPECIAL_CHALLENGES) {
    assert.ok(!titles.has(def.title), `Duplicate trial title: ${def.title}`);
    titles.add(def.title);

    const level = buildSpecialChallengeLevel(def.id);
    assert.equal(level.specialChallengeId, def.id);
    assert.ok(level.width >= 1200, `${def.id} width must be valid`);
    assert.ok(level.platforms.length >= 2, `${def.id} must have ground & safe platforms`);
    assert.ok(level.exitGate.x > level.spawnX + 200, `${def.id} exit gate must be separated from spawn`);

    const sim = createSimulation(level, makeConfig());
    assert.ok(sim.specialChallenge, `${def.id} must initialize specialChallenge state`);

    // Spawn safety: standing still for 1.5s at spawn must never cause unavoidable death
    const startHearts = sim.player.hearts;
    for (let i = 0; i < 90; i++) {
      stepSimulation(sim, emptyInput(), 1 / 60);
    }
    assert.equal(
      sim.player.hearts,
      startHearts,
      `${def.id} must not deal unavoidable spawn damage in the first 1.5s`,
    );
    assert.equal(sim.phase, 'playing');
  }
});

test('v10.2: All 4 Boss-Style Trap Encounters cycle telegraphed attack patterns, advance 3 seal phases, and unlock exit', () => {
  const bossIds = [
    'boss_clockwork_reaper',
    'boss_mirage_warden',
    'boss_obsidian_weaver',
    'boss_eclipse_sovereign',
  ] as const;

  for (const id of bossIds) {
    const level = buildSpecialChallengeLevel(id);
    const sim = createSimulation(level, makeConfig());
    const tb = sim.specialChallenge?.trapBoss;
    assert.ok(tb, `${id} must create a TrapBossState`);
    if (!tb) return;
    assert.equal(sim.gateUnlocked, false, `${id} exit gate must start locked`);
    assert.equal(tb.seals.length, 3, `${id} must have 3 Arena Seals`);
    assert.equal(tb.phase, 1);

    // Check HUD exposes boss bar cleanly without clutter
    const hudStart = buildHudSnapshot(sim);
    assert.equal(hudStart.bossName, tb.name);
    assert.equal(hudStart.bossHp, 3);
    assert.equal(hudStart.bossMaxHp, 3);

    // Step forward until boss choreographs an attack and verify telegraph precedes active frames
    let sawTelegraph = false;
    for (let i = 0; i < 240; i++) {
      stepSimulation(sim, emptyInput(), 1 / 60);
      if (tb.hazards.some((h) => h.state === 'telegraph' && h.timer > 0.2)) {
        sawTelegraph = true;
        break;
      }
    }
    assert.ok(sawTelegraph, `${id} must telegraph boss trap attacks before becoming lethal`);

    // Activate all 3 Arena Seals sequentially
    for (let sIdx = 0; sIdx < 3; sIdx++) {
      const currentSeal: TrapBossSeal = tb.seals[sIdx];
      assert.equal(currentSeal.visible, true, `${id} seal ${sIdx + 1} should be visible`);
      // Move player onto seal
      sim.player.x = currentSeal.x - sim.player.w * 0.5;
      sim.player.y = currentSeal.y - sim.player.h * 0.5;
      sim.player.invulnTimer = 0.5; // isolate seal touch from hazards
      stepSimulation(sim, emptyInput(), 1 / 60);

      assert.equal(currentSeal.activated, true, `${id} seal ${sIdx + 1} should activate on touch`);
      assert.equal(tb.sealsActivated, sIdx + 1);
      if (sIdx < 2) {
        assert.equal(tb.phase, sIdx + 2, `${id} should advance to phase ${sIdx + 2}`);
        assert.equal(tb.seals[sIdx + 1].visible, true, `${id} should reveal next seal`);
      }
    }

    assert.equal(tb.defeated, true, `${id} trap boss should be defeated after 3 seals`);
    assert.equal(sim.gateUnlocked, true, `${id} exit gate must unlock upon boss defeat`);

    const hudEnd = buildHudSnapshot(sim);
    assert.equal(hudEnd.bossName, null, `${id} HUD boss bar clears after defeat`);
  }
});

test('v10.3: Countdown Crucible survival trial locks exit gate until survival clock elapses and updates HUD countdown', () => {
  const level = buildSpecialChallengeLevel('sp_survival_clock');
  const sim = createSimulation(level, makeConfig());
  const sc = sim.specialChallenge;
  assert.ok(sc && sc.survivalTargetSec === 26);
  assert.equal(sim.gateUnlocked, false);
  assert.equal(sim.timeLimitSec, null, 'Survival trial must NOT fail player when countdown hits 0');

  const hudBefore = buildHudSnapshot(sim);
  assert.equal(hudBefore.timeLimitSec, 26);

  // Advance survival clock cleanly without letting player take lethal damage
  for (let i = 0; i < 27 * 30; i++) {
    sim.player.invulnTimer = 0.5;
    sim.player.x = level.spawnX;
    sim.player.y = level.spawnY;
    stepSimulation(sim, emptyInput(), 1 / 30);
  }

  assert.equal(sc.survivalCleared, true, 'Survival objective should complete at target time');
  assert.equal(sim.gateUnlocked, true, 'Exit gate should unlock once survival clock completes');
  assert.equal(sim.phase, 'playing', 'Player should remain alive to reach the unlocked exit gate');
});

test('v10.4: Temporary Checkpoints override respawn while active and cleanly revert to permanent checkpoint upon expiration', () => {
  const level = buildSpecialChallengeLevel('sp_precision_jumps');
  const sim = createSimulation(level, makeConfig());
  const sc = sim.specialChallenge!;
  const tc = sc.temporaryCheckpoints[0];
  assert.ok(tc, 'Precision jumps trial must include a temporary checkpoint');

  const permanentX = sim.respawnX;
  const permanentY = sim.respawnY;

  // Touch temporary checkpoint
  sim.player.x = tc.x - sim.player.w * 0.5;
  sim.player.y = tc.y - sim.player.h * 0.5;
  stepSimulation(sim, emptyInput(), 1 / 60);

  assert.equal(tc.active, true);
  assert.ok(tc.remainingSec > 0);
  assert.equal(sim.respawnX, tc.x - sim.player.w * 0.5);
  assert.equal(sim.respawnY, tc.y - sim.player.h - 4);

  // Let temporary checkpoint expire
  tc.remainingSec = 0.02;
  stepSimulation(sim, emptyInput(), 1 / 30);

  assert.equal(tc.active, false);
  assert.equal(tc.expired, true);
  assert.equal(sim.respawnX, permanentX, 'Respawn X must revert to permanent checkpoint');
  assert.equal(sim.respawnY, permanentY, 'Respawn Y must revert to permanent checkpoint');
});

test('v10.5: Reversing Platforms support the player, carry horizontal velocity, and reverse direction on step impact', () => {
  const level = buildSpecialChallengeLevel('sp_limited_platforms');
  const sim = createSimulation(level, makeConfig());
  const rp = sim.specialChallenge!.reversingPlatforms.find((p) => p.reverseOnStep);
  assert.ok(rp, 'Shattered Abyss must include a step-reversing platform');

  const initialDir = rp.dir;
  // Place player right above the reversing platform and let them land on it
  sim.player.x = rp.x + rp.w * 0.5 - sim.player.w * 0.5;
  sim.player.y = rp.y - sim.player.h - 2;
  sim.player.vy = 120;
  sim.player.vx = 0;

  stepSimulation(sim, emptyInput(), 1 / 30);

  assert.equal(sim.player.onGround, true, 'Player should stand solidly on reversing platform');
  assert.equal(rp.dir, -initialDir, 'Step-reversing platform should invert direction on step');

  // Verify player moves with the platform on subsequent tick
  const xBefore = sim.player.x;
  stepSimulation(sim, emptyInput(), 1 / 30);
  assert.notEqual(sim.player.x, xBefore, 'Reversing platform should carry player along its motion');
});

test('v10.6: Moving Shadow Obstacles patrol & deal contact damage; Invisible Obstacles echo-reveal & support walkable ledges', () => {
  // Moving Shadow Obstacles
  const survLvl = buildSpecialChallengeLevel('sp_survival_clock');
  const simSurv = createSimulation(survLvl, makeConfig());
  const mso = simSurv.specialChallenge!.movingShadowObstacles[0];
  assert.ok(mso);
  const startX = mso.x;
  for (let i = 0; i < 30; i++) {
    stepSimulation(simSurv, emptyInput(), 1 / 30);
  }
  assert.notEqual(mso.x, startX, 'Moving shadow obstacle must patrol continuously');

  // Overlap player with moving shadow obstacle
  simSurv.player.invulnTimer = 0;
  const heartsBefore = simSurv.player.hearts;
  simSurv.player.x = mso.x + 2;
  simSurv.player.y = mso.y + 10;
  stepSimulation(simSurv, emptyInput(), 1 / 60);
  assert.equal(simSurv.player.hearts, heartsBefore - 1, 'Moving shadow obstacle must damage player on contact');

  // Invisible Obstacles (Phantom Labyrinth)
  const invLvl = buildSpecialChallengeLevel('sp_invisible_labyrinth');
  const simInv = createSimulation(invLvl, makeConfig());
  const invPlat = simInv.specialChallenge!.invisibleObstacles.find((o) => o.kind === 'platform');
  assert.ok(invPlat, 'Phantom Labyrinth must include invisible walkable platforms');

  // Land on invisible platform and verify proximity reveal + solid support
  simInv.player.x = invPlat.x + 20;
  simInv.player.y = invPlat.y - simInv.player.h - 2;
  simInv.player.vy = 100;
  stepSimulation(simInv, emptyInput(), 1 / 30);
  assert.equal(simInv.player.onGround, true, 'Player must be able to land on invisible platform');
  assert.ok(invPlat.revealAlpha >= 0.45, 'Nearby invisible platform must reveal cleanly');
});

test('v10.7: Fake Exits trigger telegraphed ambush; Dynamic Environment Shifting toggles phases; Campaign L8-50 scales progressively', () => {
  // Fake Exit in Skyline Needle
  const pjLvl = buildSpecialChallengeLevel('sp_precision_jumps');
  const simPj = createSimulation(pjLvl, makeConfig());
  const fe = simPj.specialChallenge!.fakeExits[0];
  assert.ok(fe, 'Skyline Needle must feature a Fake Exit');
  assert.equal(fe.triggered, false);

  // Walk player into Fake Exit
  simPj.player.x = fe.x + 12;
  simPj.player.y = fe.y + 30;
  const heartsBefore = simPj.player.hearts;
  stepSimulation(simPj, emptyInput(), 1 / 60);
  assert.equal(fe.triggered, true, 'Fake Exit should dissolve on player contact');
  assert.ok(fe.ambushTimer > 0.4, 'Fake Exit must provide a fair telegraph window before ambush');
  assert.equal(fe.ambushActive, false, 'Fake Exit ambush must NOT activate instantly on contact');
  assert.equal(simPj.player.hearts, heartsBefore, 'Fake Exit ambush must telegraph fairly, never instant-kill');

  // Player evades clear during the 0.55s telegraph; ambush activates cleanly without unavoidable hit
  simPj.player.x = fe.x - 120;
  for (let i = 0; i < 20; i++) {
    stepSimulation(simPj, emptyInput(), 1 / 30);
  }
  assert.equal(fe.ambushActive, true, 'Fake Exit ambush activates cleanly after telegraph');
  assert.equal(simPj.player.hearts, heartsBefore, 'Stepping clear during Fake Exit telegraph avoids all damage');

  // Dynamic Environment Shifting in Living Cataclysm
  const swLvl = buildSpecialChallengeLevel('sp_shifting_world');
  const simSw = createSimulation(swLvl, makeConfig());
  const env = simSw.specialChallenge!.envShift;
  assert.equal(env.enabled, true);
  assert.equal(env.phase, 0);

  // Advance past 5.5s cycle
  for (let i = 0; i < 185; i++) {
    simSw.player.invulnTimer = 0.5;
    stepSimulation(simSw, emptyInput(), 1 / 30);
  }
  assert.equal(env.phase, 1, 'Dynamic shifting world must transition from Phase 0 to Phase 1');

  // Campaign progression check across Worlds 1-4 (Levels 8, 15, 21, 22, 35)
  const l8 = createSpecialChallengeState(getLevel(8));
  const l15 = createSpecialChallengeState(getLevel(15));
  const l21 = createSpecialChallengeState(getLevel(21));
  const l22 = createSpecialChallengeState(getLevel(22));
  const l35 = createSpecialChallengeState(getLevel(35));
  assert.ok(l8.temporaryCheckpoints.length >= 1, 'Level 8 should introduce temporary checkpoints');
  assert.ok(l15.fakeExits.length >= 1, 'Level 15 (World 2 Special Challenge) should introduce fake exits');
  assert.ok(l21.reversingPlatforms.length >= 1, 'Level 21 (World 3) should introduce reversing platforms');
  assert.ok(l22.movingShadowObstacles.length >= 1, 'Level 22 (World 3) should introduce moving shadow obstacles');
  assert.equal(l35.envShift.enabled, true, 'Level 35 (World 4 Special Challenge) should enable dynamic env shift');
});

test('v10.8: Android/mobile performance budget, save compatibility (saveVersion 5), and SHADOW_CHALLENGES invariant preserved', () => {
  // Preserve existing v3 SHADOW_CHALLENGES count & saveVersion 5 compatibility
  assert.equal(SHADOW_CHALLENGES.length, 10);
  const save = createDefaultSave();
  assert.equal(save.saveVersion, 5);

  const rewardRes = recordShadowChallengeCompletion(save, 'boss_clockwork_reaper', 140, 5);
  assert.ok(rewardRes.nextSave.completedShadowChallenges.includes('boss_clockwork_reaper'));
  assert.equal(rewardRes.nextSave.totalCoins, save.totalCoins + 140);
  assert.equal(rewardRes.nextSave.totalGems, save.totalGems + 5);

  // Heaviest encounter (Eclipse Sovereign combines boss patterns + moving shadows + reversing platforms + env shift)
  const heavyLvl = buildSpecialChallengeLevel('boss_eclipse_sovereign');
  const sim = createSimulation(heavyLvl, makeConfig({ graphicsQuality: 'low' }));
  const t0 = performance.now();
  for (let i = 0; i < 600; i++) {
    sim.player.invulnTimer = 0.5;
    stepSimulation(sim, emptyInput({ right: i % 120 < 60, left: i % 120 >= 60 }), 1 / 60);
  }
  const elapsedMs = performance.now() - t0;
  assert.ok(
    elapsedMs < 350,
    `600 frames of Eclipse Sovereign should stay well under mobile budget (<350ms), took ${elapsedMs.toFixed(1)}ms`,
  );
});

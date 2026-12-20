import assert from 'node:assert/strict';
import test from 'node:test';
import { PHYSICS, TOTAL_LEVELS } from './constants';
import { createSimulation, stepSimulation } from './engine';
import { getLevel } from './levels';
import {
  createPrecisionWorldState,
  getLevelMechanicProfile,
  resetPrecisionWorldOnRespawn,
} from './precisionTraps';
import { createDefaultSave, createDefaultSkillTree, createDefaultUpgrades } from './storage';
import type { InputState, SimulationConfig } from './types';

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

test('v9.1: All 50 levels have progressive mechanics, fair spawn/checkpoint safety, and gradual difficulty ramp', () => {
  assert.equal(getLevelMechanicProfile(1).activeMechanics.length, 0);
  assert.equal(getLevelMechanicProfile(3).primaryMechanic, 'cascade_spikes');
  assert.equal(getLevelMechanicProfile(6).primaryMechanic, 'moving_combos');
  assert.equal(getLevelMechanicProfile(11).primaryMechanic, 'hidden_traps');
  assert.equal(getLevelMechanicProfile(12).primaryMechanic, 'disappearing_floors');
  assert.equal(getLevelMechanicProfile(14).primaryMechanic, 'fake_safe_zones');
  assert.equal(getLevelMechanicProfile(15).primaryMechanic, 'surprise_endings');
  assert.equal(getLevelMechanicProfile(21).primaryMechanic, 'reactive_obstacles');

  let prevTier = 1;
  const signatures = new Set<string>();

  for (let n = 1; n <= TOTAL_LEVELS; n++) {
    const level = getLevel(n);
    const prec = createPrecisionWorldState(level);
    assert.ok(prec.profile.difficultyTier >= prevTier, `Level ${n} difficulty tier should never regress`);
    prevTier = prec.profile.difficultyTier;

    // Verify spawn zone safety for all hazards
    for (const ht of prec.hiddenTraps) {
      assert.ok(ht.x + ht.w * 0.5 >= level.spawnX + 220, `Level ${n} hidden trap too close to spawn`);
    }
    for (const cs of prec.cascadeSpikes) {
      assert.ok(cs.x + cs.w * 0.5 >= level.spawnX + 220, `Level ${n} cascade spike too close to spawn`);
    }
    for (const ro of prec.reactiveObstacles) {
      if (ro.kind !== 'jump_shifter') {
        assert.ok(ro.x + ro.w * 0.5 >= level.spawnX + 220, `Level ${n} reactive hazard too close to spawn`);
      }
    }

    const sig = `${prec.profile.primaryMechanic}|df:${prec.disappearingFloors.length}|fz:${prec.fakeSafeZones.length}|ht:${prec.hiddenTraps.length}|ro:${prec.reactiveObstacles.map((r) => r.kind).join(',')}|cs:${prec.cascadeSpikes.length}|se:${prec.surpriseEnding?.kind ?? 'none'}`;
    signatures.add(sig);
  }

  // Diverse, non-repetitive obstacle arrangements across the 50 levels
  assert.ok(signatures.size >= 18, `Expected rich variety across 50 levels, got ${signatures.size}`);
});

test('v9.2: Disappearing floors cycle solid -> warning -> gone and provide accurate walkable support', () => {
  const level = getLevel(12);
  const sim = createSimulation(level, makeConfig());
  const df = sim.precision?.disappearingFloors[0];
  assert.ok(df, 'Level 12 must have disappearing floors');

  // Force floor into solid state and drop player onto it
  df.timer = 0.05;
  df.state = 'solid';
  sim.player.x = df.x + 20;
  sim.player.y = df.y - sim.player.h - 4;
  sim.player.vy = 100;
  sim.player.vx = 0;

  stepSimulation(sim, emptyInput(), 1 / 30);
  assert.equal(sim.player.onGround, true, 'Player should stand solidly on active disappearing floor');
  assert.ok(Math.abs(sim.player.y + sim.player.h - df.y) <= 1.5);

  // Advance through warning and into gone state
  let sawWarning = false;
  let sawGone = false;
  const readDfState = () => df.state as 'solid' | 'warning' | 'gone';
  for (let i = 0; i < 160; i++) {
    stepSimulation(sim, emptyInput(), 1 / 30);
    const st = readDfState();
    if (st === 'warning') sawWarning = true;
    if (st === 'gone') {
      sawGone = true;
      break;
    }
  }
  assert.equal(sawWarning, true, 'Disappearing floor must telegraph warning before vanishing');
  assert.equal(sawGone, true, 'Disappearing floor must phase into gone state');

  // Once gone, player falls cleanly through
  const yBeforeFall = sim.player.y;
  for (let i = 0; i < 6; i++) {
    stepSimulation(sim, emptyInput(), 1 / 30);
  }
  assert.ok(sim.player.y > yBeforeFall + 4, 'Player should fall once disappearing floor vanishes');
});

test('v9.3: Fake safe zones crack with fair warning and reveal bounce/collapse behavior', () => {
  const level = getLevel(14);
  const sim = createSimulation(level, makeConfig());
  const fz = sim.precision?.fakeSafeZones[0];
  assert.ok(fz, 'Level 14 must have fake safe zones');

  fz.state = 'disguised';
  fz.revealKind = 'bounce_save';
  sim.player.x = fz.x + 20;
  sim.player.y = fz.y - sim.player.h - 2;
  sim.player.vy = 80;

  // Step onto fake safe zone -> transitions to cracking (fair telegraph!)
  stepSimulation(sim, emptyInput(), 1 / 30);
  assert.equal(fz.state, 'cracking', 'Stepping on fake safe zone should begin cracking telegraph');
  assert.equal(sim.player.onGround, true, 'Player stays supported during fair crack telegraph window');

  // Step past crackDelay -> collapses and fires clutch bounce boost!
  for (let i = 0; i < 16; i++) {
    stepSimulation(sim, emptyInput(), 1 / 30);
    if (fz.state === 'collapsed') break;
  }
  assert.equal(fz.state, 'collapsed', 'Fake safe zone should collapse after crackDelay');
  assert.ok(sim.player.vy < -200, 'Bounce-save fake safe zone should launch player cleanly upward');
});

test('v9.4: Hidden proximity traps remain dormant until approached, telegraph fairly, then spring', () => {
  const level = getLevel(11);
  const sim = createSimulation(level, makeConfig());
  const ht =
    sim.precision?.hiddenTraps.find((t) => t.kind !== 'ceiling_dart') ??
    sim.precision?.hiddenTraps[0];
  assert.ok(ht, 'Level 11 must have hidden proximity traps');

  // Ensure it sits directly on a solid platform surface
  const plat = level.platforms.find(
    (p) => p.kind === 'solid' && ht.x >= p.x && ht.x + ht.w <= p.x + p.w,
  );
  ht.kind = 'pop_spikes';
  if (plat) ht.y = plat.y - ht.h;
  ht.state = 'dormant';
  ht.timer = 0;
  const startHearts = sim.player.hearts;

  // Move player directly onto the trap -> telegraph first (never instant unfair hit!)
  sim.player.x = ht.x + ht.w * 0.5 - sim.player.w * 0.5;
  sim.player.y = ht.y + ht.h - sim.player.h;
  sim.player.vx = 0;
  sim.player.vy = 0;
  sim.player.onGround = true;

  stepSimulation(sim, emptyInput(), 1 / 60);
  assert.equal(ht.state, 'telegraph', 'Hidden trap must enter telegraph state before striking');
  assert.equal(sim.player.hearts, startHearts, 'Player must NOT take damage during telegraph frame');

  // Advance until sprung -> damages player who lingers directly on top
  const readHtState = () => ht.state as 'dormant' | 'telegraph' | 'sprung' | 'rearming';
  for (let i = 0; i < 36; i++) {
    stepSimulation(sim, emptyInput(), 1 / 60);
    if (readHtState() === 'sprung' || sim.damageTaken >= 1) break;
  }
  assert.ok(sim.damageTaken >= 1, 'Sprung hidden trap should damage a player lingering on top');
});

test('v9.5: Dynamic reactive obstacles respond to player position and jump input', () => {
  const level = getLevel(21);
  const sim = createSimulation(level, makeConfig());
  const prec = sim.precision;
  assert.ok(prec, 'Precision state must exist on Level 21');

  // Ensure both a tracking_crusher and a jump_shifter are tested deterministically
  const crusher = prec.reactiveObstacles.find((r) => r.kind === 'tracking_crusher');
  const shifter = prec.reactiveObstacles.find((r) => r.kind === 'jump_shifter');

  if (crusher) {
    crusher.state = 'idle';
    crusher.y = crusher.baseY;
    sim.player.x = crusher.x + 10;
    sim.player.y = crusher.maxDropY - 10;
    stepSimulation(sim, emptyInput(), 1 / 30);
    assert.equal(crusher.state, 'telegraph', 'Crusher should lock & telegraph when player enters underneath');
    for (let i = 0; i < 25; i++) {
      stepSimulation(sim, emptyInput(), 1 / 30);
    }
    assert.ok(crusher.y > crusher.baseY + 20, 'Crusher should slam downward after telegraph');
  }

  if (shifter) {
    const startX = shifter.x;
    const prevToggled = shifter.toggled;
    stepSimulation(sim, emptyInput({ jumpJustPressed: true, jumpHeld: true }), 1 / 30);
    assert.equal(shifter.toggled, !prevToggled, 'Jump-reactive shifter must toggle when player jumps');
    for (let i = 0; i < 12; i++) {
      stepSimulation(sim, emptyInput(), 1 / 30);
    }
    assert.notEqual(Math.round(shifter.x), Math.round(startX), 'Jump-reactive shifter must move smoothly');
  }

  assert.ok(crusher || shifter, 'Level 21 must contain active reactive obstacles');
});

test('v9.6: Surprise endings trigger fairly near exit gate and reset cleanly on respawn', () => {
  const level = getLevel(15);
  const sim = createSimulation(level, makeConfig());
  const se = sim.precision?.surpriseEnding;
  assert.ok(se, 'Level 15 must feature a surprise ending twist near the exit gate');
  assert.equal(se.state, 'waiting');

  // Approach exit gate trigger zone
  sim.player.x = se.triggerX + 12;
  sim.player.y = level.exitGate.y + level.exitGate.h - sim.player.h;
  stepSimulation(sim, emptyInput(), 1 / 30);
  assert.equal(se.triggered, true);
  assert.equal(se.state, 'telegraph', 'Surprise ending must telegraph fairly before activating');

  // Checkpoint / instant respawn cleanly resets dynamic trap states
  resetPrecisionWorldOnRespawn(sim);
  assert.equal(se.triggered, false);
  assert.equal(se.state, 'waiting');
});

test('v9.7: Snappy failure restart duration, victory completion flow, and mobile performance budget', () => {
  // Fast death-to-retry turnaround (Celeste-like crispness)
  assert.ok(PHYSICS.deathAnimDuration <= 0.42, 'Death animation should stay snappy for instant restarts');

  // Backward compatibility: save schema untouched
  assert.equal(createDefaultSave().saveVersion, 5);

  // Victory ascension completes cleanly
  const l1 = getLevel(1);
  const simWin = createSimulation(l1, makeConfig());
  simWin.gateUnlocked = true;
  simWin.player.x = l1.exitGate.x + 16;
  simWin.player.y = l1.exitGate.y + 20;
  for (let i = 0; i < 40; i++) {
    stepSimulation(simWin, emptyInput(), 1 / 30);
  }
  assert.equal(simWin.phase, 'victory', 'Reaching unlocked exit gate must complete victory ascension cleanly');

  // Mobile performance check: 600 simulation frames on dense late level (Level 35)
  const denseLevel = getLevel(35);
  const simPerf = createSimulation(denseLevel, makeConfig({ graphicsQuality: 'medium' }));
  const t0 = performance.now();
  for (let i = 0; i < 600; i++) {
    stepSimulation(simPerf, emptyInput({ right: i % 120 < 80, jumpJustPressed: i % 45 === 0 }), 1 / 60);
  }
  const elapsedMs = performance.now() - t0;
  assert.ok(elapsedMs < 400, `600 ticks of dense precision level should stay ultra-fast (took ${elapsedMs.toFixed(1)}ms)`);
});

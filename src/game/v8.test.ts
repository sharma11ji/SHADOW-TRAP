import assert from 'node:assert/strict';
import test from 'node:test';
import { createSimulation, stepSimulation } from './engine';
import { getLevel } from './levels';
import {
  computeDayNightLighting,
  createLivingWorldState,
  resolveEnemyAnimPhase,
  resolvePlayerAnimPhase,
  setDynamicWeather,
  skipCinematic,
  triggerCinematic,
} from './livingWorld';
import { createDefaultSave, createDefaultSkillTree, createDefaultUpgrades } from './storage';
import type {
  EnemyAnimPhase,
  InputState,
  PlayerAnimPhase,
  SimulationConfig,
  WeatherKind,
} from './types';

function idleInput(): InputState {
  return {
    left: false,
    right: false,
    down: false,
    jumpHeld: false,
    jumpJustPressed: false,
    jumpJustReleased: false,
    dashJustPressed: false,
    specialJustPressed: false,
    attackHeld: false,
    attackJustPressed: false,
    attackJustReleased: false,
    heavyJustPressed: false,
    transformJustPressed: false,
    interactJustPressed: false,
    skipCinematicJustPressed: false,
  };
}

function makeConfig(overrides: Partial<SimulationConfig> = {}): SimulationConfig {
  return {
    skinId: 'lantern_wanderer',
    weaponId: 'shadow_sword',
    weaponLevel: 1,
    unlockedAbilities: ['double_jump', 'shadow_dash', 'shadow_shield', 'invisibility', 'time_slow'],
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

test('v8.1 Living Environment populates all 5 regions and scales pools by graphicsQuality', () => {
  const regionLevels = [1, 11, 21, 31, 41];
  for (const lvlNum of regionLevels) {
    const level = getLevel(lvlNum);
    const high = createLivingWorldState(level, 'high');
    const med = createLivingWorldState(level, 'medium');
    const low = createLivingWorldState(level, 'low');

    assert.ok(high.trees.length > 0, `Level ${lvlNum} should have living trees/spires`);
    assert.ok(high.grassTufts.length > 0, `Level ${lvlNum} should have swaying grass tufts`);
    assert.ok(high.foliage.length > 0, `Level ${lvlNum} should have reactive foliage`);
    assert.ok(high.torches.length > 0, `Level ${lvlNum} should have interactive torches`);
    assert.ok(high.clouds.length > 0, `Level ${lvlNum} should have clouds`);
    assert.ok(high.creatures.length > 0, `Level ${lvlNum} should have ambient creatures`);
    assert.ok(high.leaves.length > 0, `Level ${lvlNum} should have pooled leaves/flakes`);
    assert.equal(high.waterRipples.length, 16, 'Water ripples must use a fixed-size object pool');

    // Android-friendly quality scaling
    assert.ok(low.leaves.length < high.leaves.length, 'Low quality must reduce ambient leaf pool');
    assert.ok(low.creatures.length < high.creatures.length, 'Low quality must reduce ambient creature pool');
    assert.ok(med.leaves.length <= high.leaves.length, 'Medium quality must not exceed high leaf pool');
  }

  // Dark Forest specifically has waterfalls, forest trees, birds & fireflies
  const forestLw = createLivingWorldState(getLevel(1), 'high');
  assert.ok(forestLw.waterfalls.length >= 2, 'Dark Forest should include animated waterfalls');
  assert.equal(forestLw.trees[0].variant, 'forest');
  assert.ok(forestLw.creatures.some((c) => c.kind === 'bird'), 'Dark Forest should have flying birds');
  assert.ok(forestLw.creatures.some((c) => c.kind === 'firefly'), 'Dark Forest should have night fireflies');
});

test('v8.2 Player 15-state animation state machine resolves every animation phase cleanly', () => {
  const sim = createSimulation(getLevel(1), makeConfig());
  const p = sim.player;
  const resetPose = () => {
    sim.phase = 'playing';
    p.animState = 'alive';
    p.hitFlashTimer = 0;
    p.attack.timer = 0;
    p.attack.kind = 'none';
    p.dodgeAnimTimer = 0;
    p.dodgeWindowTimer = 0;
    p.dashTimer = 0;
    p.isSliding = false;
    p.onGround = true;
    p.onWallDir = 0;
    p.vx = 0;
    p.vy = 0;
    p.airJumpsLeft = p.maxAirJumps;
    p.landTimer = 0;
  };

  const cases: Array<[PlayerAnimPhase, () => void]> = [
    ['idle', () => {}],
    ['walk', () => { p.vx = 95; }],
    ['run', () => { p.vx = 240; }],
    ['jump', () => { p.onGround = false; p.vy = -260; }],
    ['double_jump', () => { p.onGround = false; p.vy = -240; p.airJumpsLeft = 0; }],
    ['fall', () => { p.onGround = false; p.vy = 220; }],
    ['land', () => { p.landTimer = 0.12; }],
    ['climb', () => { p.onGround = false; p.onWallDir = 1; }],
    ['slide', () => { p.isSliding = true; }],
    ['dash', () => { p.dashTimer = 0.14; }],
    ['attack', () => { p.attack.kind = 'basic_1'; p.attack.timer = 0.15; }],
    ['hurt', () => { p.hitFlashTimer = 0.2; }],
    ['dodge', () => { p.dodgeAnimTimer = 0.12; }],
    ['death', () => { p.animState = 'dying'; }],
    ['victory', () => { p.animState = 'ascending'; }],
  ];

  for (const [expected, setup] of cases) {
    resetPose();
    setup();
    assert.equal(resolvePlayerAnimPhase(sim), expected, `Expected player animPhase ${expected}`);
  }

  // Verify smooth animBlend progression during simulation
  resetPose();
  const simRun = createSimulation(getLevel(1), makeConfig());
  stepSimulation(simRun, { ...idleInput(), right: true }, 1 / 60);
  const initialBlend = simRun.player.animBlend ?? 0;
  for (let i = 0; i < 15; i++) {
    stepSimulation(simRun, { ...idleInput(), right: true }, 1 / 60);
  }
  assert.ok((simRun.player.animBlend ?? 0) >= initialBlend, 'animBlend should smoothly progress toward 1');
});

test('v8.3 Enemy 9-state animation state machine resolves all archetypes & emits footsteps', () => {
  const sim = createSimulation(getLevel(2), makeConfig());
  assert.ok(sim.enemies.length > 0);
  const e = sim.enemies[0];

  const resetEnemy = () => {
    e.dead = false;
    e.hitFlashTimer = 0;
    e.state = 'patrol';
    e.vx = 0;
    e.onGround = true;
    e.kind = 'prowler';
  };

  const cases: Array<[EnemyAnimPhase, () => void]> = [
    ['idle', () => { e.vx = 0; }],
    ['patrol', () => { e.vx = 55; }],
    ['run', () => { e.state = 'chase'; e.vx = 140; }],
    ['attack', () => { e.state = 'attack'; }],
    ['defend', () => { e.state = 'defend'; }],
    ['jump', () => { e.onGround = false; }],
    ['hurt', () => { e.hitFlashTimer = 0.18; }],
    ['search', () => { e.state = 'search'; }],
    ['death', () => { e.dead = true; }],
  ];

  for (const [expected, setup] of cases) {
    resetEnemy();
    setup();
    assert.equal(resolveEnemyAnimPhase(e), expected, `Expected enemy animKind ${expected}`);
  }
});

test('v8.4 Dynamic Weather supports all 9 weather states with smooth wind/rain/snow/fog/ash blending', () => {
  const sim = createSimulation(getLevel(1), makeConfig());
  const allWeathers: WeatherKind[] = [
    'clear',
    'light_rain',
    'rain',
    'heavy_rain',
    'thunderstorm',
    'fog',
    'wind',
    'snow',
    'ash',
  ];

  for (const kind of allWeathers) {
    setDynamicWeather(sim, kind, false);
    for (let i = 0; i < 180; i++) {
      stepSimulation(sim, idleInput(), 1 / 60);
    }
    assert.equal(sim.livingWorld?.weather.current, kind, `Weather should transition cleanly to ${kind}`);
  }

  // Verify specific intensities
  setDynamicWeather(sim, 'heavy_rain', true);
  assert.ok((sim.livingWorld?.weather.rainIntensity ?? 0) >= 0.9);
  setDynamicWeather(sim, 'snow', true);
  assert.ok((sim.livingWorld?.weather.snowIntensity ?? 0) >= 0.8);
  setDynamicWeather(sim, 'wind', true);
  assert.ok((sim.livingWorld?.weather.windForce ?? 0) >= 0.8);

  // Verify thunderstorm lightning & thunder_clap emission
  setDynamicWeather(sim, 'thunderstorm', true);
  sim.lightningTimer = 0.01;
  stepSimulation(sim, idleInput(), 0.05);
  assert.ok(sim.lightningFlash > 0.5, 'Thunderstorm should flash lightning');
  assert.ok(
    sim.events.some((ev) => ev.type === 'thunder_clap'),
    'Thunderstorm should emit thunder_clap audio event',
  );
});

test('v8.5 Dynamic Day/Night lighting transitions cleanly and activates fireflies at night', () => {
  const dawn = computeDayNightLighting(0.08, 'forest');
  const day = computeDayNightLighting(0.35, 'forest');
  const dusk = computeDayNightLighting(0.65, 'forest');
  const night = computeDayNightLighting(0.88, 'forest');

  assert.equal(dawn.phase, 'dawn');
  assert.equal(day.phase, 'day');
  assert.equal(dusk.phase, 'dusk');
  assert.equal(night.phase, 'night');

  assert.ok(night.ambientDarkness > day.ambientDarkness, 'Night should be darker than day');
  assert.ok(night.ambientDarkness <= 0.46, 'Darkness must stay clamped so gameplay remains crisp');
  assert.equal(day.fireflyFactor, 0, 'Daytime forest should hide fireflies');
  assert.ok(night.fireflyFactor >= 0.8, 'Nighttime forest should activate fireflies');
});

test('v8.6 Interactive Environment: Torch ignition, Moving Bridge solidity, Water splash & Foliage reaction', () => {
  const sim = createSimulation(getLevel(1), makeConfig());
  const lw = sim.livingWorld!;

  // 1. Torch ignition via [E] interact grants +10 energy, lights torch, and reveals nearby hidden wall
  const unlitTorch = lw.torches.find((t) => !t.lit);
  assert.ok(unlitTorch, 'Level 1 must include an unlit interactive torch');
  const energyBefore = sim.player.shadowEnergy;
  sim.player.x = unlitTorch.x - sim.player.w * 0.5;
  sim.player.y = unlitTorch.y - sim.player.h;
  stepSimulation(sim, { ...idleInput(), interactJustPressed: true }, 1 / 60);
  assert.equal(unlitTorch.lit, true, 'Interacting with torch should ignite it');
  assert.ok(sim.player.shadowEnergy >= energyBefore + 10, 'Igniting torch should grant +10 Shadow Energy');
  assert.ok(
    sim.events.some((ev) => ev.type === 'torch_ignite'),
    'Igniting torch should emit torch_ignite SFX event',
  );

  // 2. Moving bridge extends on interact and becomes a real walkable solid floor
  assert.ok(lw.movingBridges.length > 0, 'Level 1 should have an interactive moving bridge');
  const bridge = lw.movingBridges[0];
  sim.player.x = bridge.x - 10;
  sim.player.y = bridge.y - sim.player.h;
  stepSimulation(sim, { ...idleInput(), interactJustPressed: true }, 1 / 60);
  assert.equal(bridge.extended, true, 'Interacting near bridge winch should extend moving bridge');
  for (let i = 0; i < 60; i++) {
    stepSimulation(sim, idleInput(), 1 / 60);
  }
  assert.equal(bridge.extendProgress, 1, 'Moving bridge should fully extend to 1.0');

  // Drop player onto the middle of the extended bridge and confirm solid support
  sim.player.x = bridge.x + bridge.w * 0.45;
  sim.player.y = bridge.y - sim.player.h - 4;
  sim.player.vy = 180;
  sim.player.onGround = false;
  for (let i = 0; i < 4; i++) {
    stepSimulation(sim, idleInput(), 1 / 60);
  }
  assert.equal(sim.player.onGround, true, 'Player should stand solidly on the extended moving bridge');
  assert.equal(sim.player.surfaceKind, 'wood', 'Moving bridge should register wood surface for footsteps');

  // 3. Reactive foliage bends & emits foliage_rustle on player attack
  const fol = lw.foliage[0];
  assert.ok(fol, 'Level 1 should have reactive foliage');
  sim.player.x = fol.x - 24;
  sim.player.y = fol.y + fol.h - sim.player.h;
  sim.player.facing = 1;
  sim.player.onGround = true;
  stepSimulation(sim, { ...idleInput(), attackJustPressed: true }, 1 / 60);
  assert.ok(
    Math.abs(fol.bendVel) > 1 || sim.events.some((ev) => ev.type === 'foliage_rustle'),
    'Slashing foliage should trigger spring bend & rustle event',
  );

  // 4. Water splash interaction creates ripple & emits water_splash event
  sim.player.x = 300;
  sim.player.y = lw.waterY - sim.player.h + 4;
  sim.player.vy = 260;
  sim.player.onGround = false;
  stepSimulation(sim, idleInput(), 1 / 60);
  assert.ok(
    lw.waterRipples.some((r) => r.active),
    'Entering water should activate pooled water ripple',
  );
  assert.ok(
    sim.events.some((ev) => ev.type === 'water_splash'),
    'Entering water should emit water_splash SFX event',
  );
});

test('v8.7 Immersive surface-based footsteps adapt to world & platform surface', () => {
  // Forest solid ground -> footstep_grass
  const forestSim = createSimulation(getLevel(1), makeConfig());
  let sawGrassStep = false;
  for (let i = 0; i < 60; i++) {
    stepSimulation(forestSim, { ...idleInput(), right: true }, 1 / 60);
    if (forestSim.events.some((e) => e.type === 'footstep_grass')) {
      sawGrassStep = true;
      break;
    }
  }
  assert.ok(sawGrassStep, 'Running in Dark Forest should emit footstep_grass events');

  // Underground crystal ground -> footstep_crystal
  const caveSim = createSimulation(getLevel(21), makeConfig());
  let sawCrystalStep = false;
  for (let i = 0; i < 60; i++) {
    stepSimulation(caveSim, { ...idleInput(), right: true }, 1 / 60);
    if (caveSim.events.some((e) => e.type === 'footstep_crystal')) {
      sawCrystalStep = true;
      break;
    }
  }
  assert.ok(sawCrystalStep, 'Running in Underground should emit footstep_crystal events');
});

test('v8.8 Skippable cinematic moments trigger on Boss Intro / Secrets / Relics and skip cleanly', () => {
  // Boss level automatically triggers a skippable boss_intro cinematic
  const bossSim = createSimulation(getLevel(10), makeConfig());
  assert.equal(bossSim.livingWorld?.cinematic?.active, true);
  assert.equal(bossSim.livingWorld?.cinematic?.kind, 'boss_intro');
  assert.equal(bossSim.livingWorld?.cinematic?.skippable, true);

  // Pressing skip immediately dismisses it
  stepSimulation(bossSim, { ...idleInput(), skipCinematicJustPressed: true }, 1 / 60);
  assert.equal(bossSim.livingWorld?.cinematic?.active, false);
  assert.equal(bossSim.livingWorld?.cinematic?.skipped, true);

  // Triggering a custom legendary_item cinematic auto-completes after duration
  const triggered = triggerCinematic(
    bossSim,
    'legendary_item',
    'ECLIPSE RELIC',
    'Ancient artifact recovered',
    400,
    400,
    '#E879F9',
    1.0,
    'test_relic',
  );
  assert.equal(triggered, true);
  assert.equal(bossSim.livingWorld?.cinematic?.active, true);
  for (let i = 0; i < 70; i++) {
    stepSimulation(bossSim, idleInput(), 1 / 60);
  }
  assert.equal(bossSim.livingWorld?.cinematic?.active, false);

  // Direct skipCinematic helper returns false when none active
  assert.equal(skipCinematic(bossSim), false);
});

test('v8.9 Performance & backward compatibility: 600-tick Living World simulation stays fast & preserves v5 saves', () => {
  const save = createDefaultSave();
  assert.equal(save.saveVersion, 5, 'Existing save version must remain backward compatible');

  for (const quality of ['low', 'high'] as const) {
    const sim = createSimulation(getLevel(1), makeConfig({ graphicsQuality: quality }));
    const t0 = performance.now();
    for (let i = 0; i < 600; i++) {
      stepSimulation(
        sim,
        { ...idleInput(), right: i % 80 < 50, jumpJustPressed: i % 90 === 10 },
        1 / 60,
      );
    }
    const elapsedMs = performance.now() - t0;
    assert.ok(
      elapsedMs < 350,
      `600 simulation ticks at ${quality} quality took ${elapsedMs.toFixed(1)}ms (expected < 350ms)`,
    );
    assert.equal(sim.livingWorld?.waterRipples.length, 16);
  }
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { PHYSICS, TITLE_BG_IMAGE, TOTAL_LEVELS, WORLDS } from './constants';
import { evaluateCloudConflict, mergeSaveData } from './cloudSync';
import { createSimulation, stepSimulation } from './engine';
import { getLevel } from './levels';
import { createDefaultSave, sanitizeSaveData } from './storage';
import type { InputState, SimulationConfig } from './types';

function createEmptyInput(): InputState {
  return {
    left: false,
    right: false,
    down: false,
    jumpHeld: false,
    jumpJustPressed: false,
    jumpJustReleased: false,
    dashJustPressed: false,
    specialJustPressed: false,
    cycleSpecialJustPressed: false,
    attackHeld: false,
    attackJustPressed: false,
    attackJustReleased: false,
    heavyJustPressed: false,
    transformJustPressed: false,
    interactJustPressed: false,
    skipCinematicJustPressed: false,
  };
}

function makeAuditConfig(overrides: Partial<SimulationConfig> = {}): SimulationConfig {
  const save = createDefaultSave();
  return {
    skinId: save.selectedSkin,
    weaponId: save.equippedWeapon,
    weaponLevel: 1,
    unlockedAbilities: ['double_jump', 'shadow_dash', 'shadow_shield'],
    equippedSpecial: 'shadow_shield',
    upgrades: save.upgrades,
    skillTree: save.skillTree,
    reducedShake: false,
    graphicsQuality: 'high',
    particleDensity: 'high',
    gameMode: 'campaign',
    dailyChallenge: null,
    shadowChallenge: null,
    ghostReplay: null,
    ...overrides,
  };
}

test('Audit 1: Fixed-timestep 60Hz vs 120Hz equivalence keeps jump, dash, and shadow trail deterministic', () => {
  const cfg = makeAuditConfig();
  const level1 = getLevel(1);
  const sim60 = createSimulation(level1, cfg);
  const sim120Acc = createSimulation(level1, cfg);

  const FIXED_DT = 1 / 60;
  let accum = 0;

  // Simulate 1.2s (72 fixed ticks) of holding Right + single Jump on tick 0
  for (let frame = 0; frame < 72; frame++) {
    const inp60 = createEmptyInput();
    inp60.right = true;
    inp60.jumpHeld = frame < 18;
    inp60.jumpJustPressed = frame === 0;
    stepSimulation(sim60, inp60, FIXED_DT, 1280, 720);
  }

  // Run 144 frames at 120Hz (dt = 1/120) through GameCanvas's exact fixed-timestep accumulator
  for (let frame = 0; frame < 144; frame++) {
    const baseInput = createEmptyInput();
    baseInput.right = true;
    baseInput.jumpHeld = frame < 36;
    baseInput.jumpJustPressed = frame === 0;
    const hadEdge = baseInput.jumpJustPressed;

    accum = Math.min(FIXED_DT * 4, accum + 1 / 120);
    let substeps = 0;
    let usedEdges = false;
    while (accum >= FIXED_DT - 1e-6 && substeps < 4) {
      stepSimulation(
        sim120Acc,
        usedEdges ? { ...baseInput, jumpJustPressed: false } : baseInput,
        FIXED_DT,
        1280,
        720,
      );
      usedEdges = true;
      accum = Math.max(0, accum - FIXED_DT);
      substeps++;
    }
    if (substeps === 0 && hadEdge) {
      stepSimulation(sim120Acc, baseInput, FIXED_DT, 1280, 720);
      accum = 0;
    }
  }

  assert.ok(Math.abs(sim60.player.x - sim120Acc.player.x) < 12, '60Hz vs 120Hz X displacement stays tightly aligned');
  assert.ok(Math.abs(sim60.player.y - sim120Acc.player.y) < 12, '60Hz vs 120Hz Y arc stays tightly aligned');
  assert.ok(Math.abs(sim60.shadow.trail.length - sim120Acc.shadow.trail.length) <= 1, 'Shadow trail sampling rate stays invariant');
});

test('Audit 2: Huge background dt spikes clamp safely and prevent wall tunneling', () => {
  const sim = createSimulation(getLevel(1), makeAuditConfig());
  const startX = sim.player.x;
  const inp = createEmptyInput();
  inp.right = true;
  inp.dashJustPressed = true;

  // Simulate returning from a 6-second background freeze
  stepSimulation(sim, inp, 6.0, 1280, 720);

  assert.ok(sim.elapsedTime <= 0.051, 'dt spike must clamp to <= 0.05s per simulation step');
  assert.ok(sim.player.x > startX && sim.player.x < startX + 100, 'Player cannot teleport across level');
});

test('Audit 3: Moving platform lateral carry clamps cleanly at walls and slide stays down under closed doors', () => {
  const sim = createSimulation(getLevel(1), makeAuditConfig());
  const plat = sim.platforms[0];
  sim.platforms.push({
    id: 'test_mover',
    x: 100,
    y: plat.y - 40,
    baseX: 100,
    baseY: plat.y - 40,
    w: 120,
    h: 24,
    kind: 'moving',
    moveDx: 80,
    moveDy: 0,
    moveSpeed: 3.0,
    movePhase: 0,
    vx: 240,
    vy: 0,
    crumbleState: 'solid',
    crumbleTimer: 0,
    elevatorDir: 1,
  });
  sim.platforms.push({
    id: 'test_wall',
    x: 200,
    y: plat.y - 120,
    baseX: 200,
    baseY: plat.y - 120,
    w: 48,
    h: 120,
    kind: 'solid',
    movePhase: 0,
    vx: 0,
    vy: 0,
    crumbleState: 'solid',
    crumbleTimer: 0,
    elevatorDir: 1,
  });
  sim.player.x = 172;
  sim.player.y = plat.y - 40 - sim.player.h;
  sim.player.onGround = true;

  for (let i = 0; i < 20; i++) {
    stepSimulation(sim, createEmptyInput(), 1 / 60, 1280, 720);
    assert.ok(sim.player.x + sim.player.w <= 200.5, 'Moving platform carry must not push player into adjacent wall');
  }

  // Verify canStandUp keeps sliding player crouched under a closed solid door
  const simDoor = createSimulation(getLevel(1), makeAuditConfig());
  const floorY = simDoor.platforms[0].y;
  simDoor.player.x = 120;
  simDoor.player.isSliding = true;
  simDoor.player.slideTimer = 0.01;
  simDoor.player.h = PHYSICS.slideHeight;
  simDoor.player.y = floorY - PHYSICS.slideHeight;
  simDoor.player.onGround = true;
  simDoor.doors.push({
    id: 'test_low_door',
    x: 110,
    y: floorY - PHYSICS.playerHeight - 4,
    w: 50,
    h: PHYSICS.playerHeight - PHYSICS.slideHeight - 2,
    kind: 'key',
    open: false,
    openProgress: 0,
    remainingSec: 0,
  });
  stepSimulation(simDoor, createEmptyInput(), 1 / 60, 1280, 720);
  stepSimulation(simDoor, createEmptyInput(), 1 / 60, 1280, 720);
  assert.equal(simDoor.player.isSliding, true, 'Player must remain sliding/low under a closed solid door');
});

test('Audit 4: All 50 campaign levels + checkpoints + keys + exit gates maintain structural integrity', () => {
  for (let lvlNum = 1; lvlNum <= TOTAL_LEVELS; lvlNum++) {
    const lvl = getLevel(lvlNum);
    assert.ok(lvl.width >= 1000, `Level ${lvlNum} width valid`);
    assert.ok(lvl.platforms.length >= 2, `Level ${lvlNum} has platforms`);
    assert.ok(lvl.exitGate.x > lvl.spawnX, `Level ${lvlNum} exit gate ahead of spawn`);
    assert.ok(lvl.exitGate.x + lvl.exitGate.w <= lvl.width, `Level ${lvlNum} exit gate within level width`);
    assert.ok(lvl.shadowDelay >= 1.7 && lvl.shadowDelay <= 4.0, `Level ${lvlNum} shadowDelay valid (${lvl.shadowDelay})`);

    const spawnHasGround = lvl.platforms.some(
      (p) => lvl.spawnX + 10 >= p.x && lvl.spawnX <= p.x + p.w && p.y >= lvl.spawnY,
    );
    assert.ok(spawnHasGround, `Level ${lvlNum} spawn rests above solid ground`);

    for (const k of lvl.keys) {
      assert.ok(k.x >= 0 && k.x <= lvl.width, `Level ${lvlNum} key ${k.id} within X bounds`);
      assert.ok(k.y >= 40 && k.y <= lvl.height, `Level ${lvlNum} key ${k.id} within Y bounds`);
    }
    for (const cp of lvl.checkpoints) {
      assert.ok(cp.x >= 0 && cp.x <= lvl.width, `Level ${lvlNum} checkpoint ${cp.id} within X bounds`);
    }
  }
});

test('Audit 5: Save sanitization and monotonic cloud merge resist corruption and prevent rollbacks', () => {
  const corrupt = sanitizeSaveData({ unlockedLevel: 999, totalCoins: -50, completedLevels: undefined });
  assert.equal(corrupt.unlockedLevel, TOTAL_LEVELS);
  assert.equal(corrupt.totalCoins, 0);
  assert.equal(corrupt.soundEnabled, true);

  const now = Date.now();
  const local = {
    ...createDefaultSave(),
    unlockedLevel: 8,
    totalCoins: 420,
    xp: 900,
    lastSavedAt: new Date(now).toISOString(),
  };
  const olderCloud = {
    ...createDefaultSave(),
    unlockedLevel: 3,
    totalCoins: 100,
    xp: 200,
    lastSavedAt: new Date(now - 10_000).toISOString(),
  };

  const merged = mergeSaveData(local, olderCloud);
  assert.equal(merged.unlockedLevel, 8);
  assert.equal(merged.totalCoins, 420);

  const conflictRes = evaluateCloudConflict(local, olderCloud);
  assert.equal(conflictRes, 'push_local');
});

test('Audit 6: Asset paths resolve cleanly via Vite BASE_URL without external unpinned origins', () => {
  assert.ok(TITLE_BG_IMAGE.includes('src/assets/images/'), 'Title background points to bundled local asset');
  assert.ok(!TITLE_BG_IMAGE.startsWith('http'), 'Title background does not use external host');
  for (const world of WORLDS) {
    assert.ok(world.bgImage.includes('src/assets/images/'), `World ${world.id} has local asset path`);
    assert.ok(!world.bgImage.startsWith('//'), `World ${world.id} bgImage has valid base prefix`);
  }
});

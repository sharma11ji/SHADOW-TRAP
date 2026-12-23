import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceTrollAccumulator,
  createTrollInput,
  createTrollState,
  getActiveSolids,
  queueTrollJump,
  stepTrollState,
} from './engine';
import {
  TROLL_COIN_REWARD,
  TROLL_DEATH_LINES,
  TROLL_GROUND_Y,
  TROLL_HEIGHT,
  TROLL_LEVELS,
  TROLL_PHYSICS,
  TROLL_SHY_DOOR_TOAST,
  TROLL_WIDTH,
} from './levels';
import {
  computeTrollStars,
  createDefaultTrollSave,
  createDefaultTrollTouchSettings,
  getContinueTrollLevel,
  getTotalTrollStars,
  isTrollLevelUnlocked,
  mergeTrollSave,
  recordTrollDeath,
  recordTrollLevelClear,
  sanitizeTrollSave,
  sanitizeTrollTouchSettings,
} from './progression';
import {
  computeTrollStageLayout,
  resolveNonOverlappingPlacement,
  TROLL_MIN_BUTTON_SIZE_PX,
  TROLL_TOUCH_BUTTON_IDS,
} from '../../services/trollTouchLayout';
import { createDefaultSave, sanitizeSaveData } from '../storage';
import { mergeSaveData } from '../cloudSync';

const DT = TROLL_PHYSICS.fixedDt;

function stepFrames(
  state: ReturnType<typeof createTrollState>,
  input: ReturnType<typeof createTrollInput>,
  seconds: number,
) {
  const steps = Math.ceil(seconds / DT);
  const allEvents = [];
  for (let i = 0; i < steps; i++) {
    stepTrollState(state, input, DT, { randomFn: () => 0 });
    allEvents.push(...state.events);
  }
  return allEvents;
}

test('all 5 Troll Mode levels have valid data, bounds, hints, and completable vertical jumps', () => {
  assert.equal(TROLL_LEVELS.length, 5);
  const maxJumpH = (TROLL_PHYSICS.jumpVelocity * TROLL_PHYSICS.jumpVelocity) / (2 * TROLL_PHYSICS.gravity);
  assert.ok(maxJumpH > 110, `expected jump height > 110, got ${maxJumpH}`);

  for (const lvl of TROLL_LEVELS) {
    assert.ok(lvl.id >= 1 && lvl.name.length > 0 && lvl.hint.length > 0);
    assert.ok(lvl.start[0] >= 0 && lvl.start[0] + TROLL_PHYSICS.playerW <= TROLL_WIDTH);
    assert.ok(lvl.start[1] >= 0 && lvl.start[1] + TROLL_PHYSICS.playerH <= TROLL_HEIGHT);
    assert.ok(lvl.solids.length > 0);
    assert.ok(lvl.goal.x >= 0 && lvl.goal.x + TROLL_PHYSICS.doorW <= TROLL_WIDTH);
    assert.ok(lvl.goal.y >= 0 && lvl.goal.y + TROLL_PHYSICS.doorH <= TROLL_HEIGHT);
    if (lvl.goal.run) {
      assert.ok(lvl.goal.run.tx >= 0 && lvl.goal.run.tx + TROLL_PHYSICS.doorW <= TROLL_WIDTH);
      assert.ok(lvl.goal.run.ty >= 0 && lvl.goal.run.ty + TROLL_PHYSICS.doorH <= TROLL_HEIGHT);
      assert.ok(lvl.goal.run.range > 0);
    }
    // Validate every death cause has >= 3 Hinglish lines
    for (const cause of ['spike', 'popup', 'ceiling', 'fake', 'fall'] as const) {
      assert.ok(TROLL_DEATH_LINES[cause].length >= 3, `missing lines for ${cause}`);
    }
  }

  // Verify upper platforms in Levels 3, 4, 5 are within vertical jump reach (< 113.7 px)
  assert.ok(TROLL_GROUND_Y - 290 < maxJumpH);
  assert.ok(290 - 200 < maxJumpH);
  assert.ok(200 - 115 < maxJumpH);
  assert.ok(290 - 205 < maxJumpH);
});

test('accumulator produces identical simulation count across 60Hz, 90Hz, and 120Hz frame deltas', () => {
  const simulate = (hz: number) => {
    let acc = 0;
    let steps = 0;
    for (let i = 0; i < hz; i++) {
      acc = advanceTrollAccumulator(acc, 1 / hz, () => {
        steps++;
      });
    }
    return steps;
  };
  const s60 = simulate(60);
  const s90 = simulate(90);
  const s120 = simulate(120);
  assert.ok(Math.abs(s60 - 120) <= 1);
  assert.ok(Math.abs(s90 - 120) <= 1);
  assert.ok(Math.abs(s120 - 120) <= 1);
});

test('player physics supports coyote time, jump buffer, and variable jump cut', () => {
  const state = createTrollState(0, {
    levelDef: {
      id: 99,
      name: 'Phys',
      hint: 'Test',
      start: [20, TROLL_GROUND_Y - 28],
      solids: [{ x: 0, y: TROLL_GROUND_Y, w: 60, h: 70 }],
      goal: { x: 740, y: TROLL_GROUND_Y - 58 },
    },
  });
  const input = createTrollInput();
  // Settle on ground
  stepFrames(state, input, 0.05);
  assert.equal(state.player.onGround, true);

  // Full jump vs short hop (release immediately)
  input.jump = true;
  queueTrollJump(input);
  stepTrollState(state, input, DT);
  assert.equal(state.player.vy < -600, true);
  input.jump = false;
  stepTrollState(state, input, DT);
  const expectedVy = TROLL_PHYSICS.jumpCutVelocity + TROLL_PHYSICS.gravity * DT;
  assert.equal(Math.abs(state.player.vy - expectedVy) < 1e-6, true);

  // Coyote time jump after stepping off ledge
  const state2 = createTrollState(0, {
    levelDef: {
      id: 100,
      name: 'Coyote',
      hint: 'Test',
      start: [50, TROLL_GROUND_Y - 28],
      solids: [{ x: 0, y: TROLL_GROUND_Y, w: 60, h: 70 }],
      goal: { x: 740, y: TROLL_GROUND_Y - 58 },
    },
  });
  const in2 = createTrollInput();
  stepFrames(state2, in2, 0.03);
  in2.right = true;
  stepFrames(state2, in2, 0.08);
  assert.equal(state2.player.onGround, false);
  assert.ok(state2.player.coyote > 0);
  in2.jump = true;
  queueTrollJump(in2);
  stepTrollState(state2, in2, DT);
  assert.ok(state2.player.vy < -500);
});

test('vanish platform arms on stand and disappears after 0.5s', () => {
  const state = createTrollState(0, {
    levelDef: {
      id: 101,
      name: 'Vanish',
      hint: 'Test',
      start: [40, TROLL_GROUND_Y - 28],
      solids: [],
      vanish: [{ x: 0, y: TROLL_GROUND_Y, w: 120, h: 70 }],
      goal: { x: 740, y: TROLL_GROUND_Y - 58 },
    },
  });
  const input = createTrollInput();
  const ev1 = stepFrames(state, input, 0.05);
  assert.equal(state.vanish[0].state, 'armed');
  assert.ok(ev1.some((e) => e.type === 'trap_crack'));
  assert.equal(getActiveSolids(state).length, 1);

  stepFrames(state, input, 0.52);
  assert.equal(state.vanish[0].state, 'gone');
  assert.equal(getActiveSolids(state).length, 0);
});

test('static spikes kill on contact and auto-respawn resets the level', () => {
  const state = createTrollState(0, {
    levelDef: {
      id: 102,
      name: 'Spikes',
      hint: 'Test',
      start: [100, TROLL_GROUND_Y - 28],
      solids: [{ x: 0, y: TROLL_GROUND_Y, w: 800, h: 70 }],
      spikes: [{ x: 100, y: TROLL_GROUND_Y, w: 36 }],
      goal: { x: 740, y: TROLL_GROUND_Y - 58 },
    },
  });
  const input = createTrollInput();
  const ev = stepFrames(state, input, 0.05);
  assert.equal(state.player.dead, true);
  assert.equal(state.levelDeaths, 1);
  assert.ok(ev.some((e) => e.type === 'death' && e.cause === 'spike'));

  const evRespawn = stepFrames(state, input, 0.75);
  assert.equal(state.player.dead, false);
  assert.equal(state.levelDeaths, 1); // level deaths persist across auto-respawn
  assert.ok(evRespawn.some((e) => e.type === 'respawn'));
});

test('popup spikes trigger within 95px, rise in 0.09s, and kill only after 60% risen', () => {
  const state = createTrollState(0, {
    levelDef: {
      id: 103,
      name: 'Popup',
      hint: 'Test',
      start: [200, TROLL_GROUND_Y - 28],
      solids: [{ x: 0, y: TROLL_GROUND_Y, w: 800, h: 70 }],
      popups: [{ x: 200, y: TROLL_GROUND_Y, w: 36 }],
      goal: { x: 740, y: TROLL_GROUND_Y - 58 },
    },
  });
  const input = createTrollInput();
  // First 0.03s -> rises to ~33%, should NOT kill yet
  stepFrames(state, input, 0.03);
  assert.equal(state.popups[0].on, true);
  assert.ok(state.popups[0].rise > 0.25 && state.popups[0].rise < 0.55);
  assert.equal(state.player.dead, false);

  // After another 0.06s -> risen > 60%, kills with popup cause
  const ev = stepFrames(state, input, 0.06);
  assert.ok(ev.some((e) => e.type === 'death' && e.cause === 'popup'));
});

test('falling ceiling drops at trigger, kills on contact, and rests as a solid block', () => {
  // Miss case -> lands on ground as solid
  const missState = createTrollState(0, {
    levelDef: {
      id: 104,
      name: 'CeilMiss',
      hint: 'Test',
      start: [200, TROLL_GROUND_Y - 28],
      solids: [{ x: 0, y: TROLL_GROUND_Y, w: 800, h: 70 }],
      ceilings: [{ x: 400, w: 60, trig: 180 }],
      goal: { x: 740, y: TROLL_GROUND_Y - 58 },
    },
  });
  const in1 = createTrollInput();
  stepFrames(missState, in1, 0.05);
  assert.equal(missState.ceilings[0].state, 'fall');
  stepFrames(missState, in1, 0.4);
  assert.equal(missState.ceilings[0].state, 'rest');
  assert.equal(missState.ceilings[0].y, TROLL_GROUND_Y - 60);
  assert.equal(getActiveSolids(missState).length, 2);

  // Hit case -> kills player with ceiling cause
  const hitState = createTrollState(0, {
    levelDef: {
      id: 105,
      name: 'CeilHit',
      hint: 'Test',
      start: [410, TROLL_GROUND_Y - 28],
      solids: [{ x: 0, y: TROLL_GROUND_Y, w: 800, h: 70 }],
      ceilings: [{ x: 400, w: 60, trig: 390 }],
      goal: { x: 740, y: TROLL_GROUND_Y - 58 },
    },
  });
  const ev = stepFrames(hitState, in1, 0.4);
  assert.ok(ev.some((e) => e.type === 'death' && e.cause === 'ceiling'));
});

test('fake door kills and shy goal door slides away with toast before becoming enterable', () => {
  const fakeState = createTrollState(0, {
    levelDef: {
      id: 106,
      name: 'Fake',
      hint: 'Test',
      start: [200, TROLL_GROUND_Y - 28],
      solids: [{ x: 0, y: TROLL_GROUND_Y, w: 800, h: 70 }],
      fakeDoors: [{ x: 200, y: TROLL_GROUND_Y - 58 }],
      goal: { x: 740, y: TROLL_GROUND_Y - 58 },
    },
  });
  const evFake = stepFrames(fakeState, createTrollInput(), 0.05);
  assert.ok(evFake.some((e) => e.type === 'death' && e.cause === 'fake'));

  const shyState = createTrollState(0, {
    levelDef: {
      id: 107,
      name: 'Shy',
      hint: 'Test',
      start: [640, TROLL_GROUND_Y - 28],
      solids: [{ x: 0, y: TROLL_GROUND_Y, w: 800, h: 70 }],
      goal: { x: 660, y: TROLL_GROUND_Y - 58, run: { tx: 740, ty: 240, range: 100 } },
    },
  });
  const evShy = stepFrames(shyState, createTrollInput(), 0.05);
  assert.equal(shyState.won, false);
  assert.equal(shyState.goal.run?.state, 1);
  assert.ok(evShy.some((e) => e.type === 'door_shy' && e.toast === TROLL_SHY_DOOR_TOAST));

  // Finish sliding
  stepFrames(shyState, createTrollInput(), 0.45);
  assert.equal(shyState.goal.run?.state, 2);
  assert.equal(shyState.goal.x, 740);
  assert.equal(shyState.goal.y, 240);
});

test('fall below screen triggers fall death', () => {
  const state = createTrollState(0, {
    levelDef: {
      id: 108,
      name: 'Fall',
      hint: 'Test',
      start: [100, TROLL_GROUND_Y - 28],
      solids: [],
      goal: { x: 740, y: TROLL_GROUND_Y - 58 },
    },
  });
  const ev = stepFrames(state, createTrollInput(), 0.7);
  assert.ok(ev.some((e) => e.type === 'death' && e.cause === 'fall'));
});

test('star rules, sequential unlocks, one-time coin rewards, save migration, and cloud merge', () => {
  assert.equal(computeTrollStars(0), 3);
  assert.equal(computeTrollStars(1), 2);
  assert.equal(computeTrollStars(3), 2);
  assert.equal(computeTrollStars(4), 1);
  assert.equal(computeTrollStars(50), 1);

  let troll = createDefaultTrollSave();
  assert.equal(isTrollLevelUnlocked(troll, 1), true);
  assert.equal(isTrollLevelUnlocked(troll, 2), false);
  assert.equal(getContinueTrollLevel(troll), 1);

  troll = recordTrollDeath(recordTrollDeath(troll));
  assert.equal(troll.totalDeaths, 2);

  // First clear of Level 1 with 2 deaths -> 2 stars, +25 coins, Level 2 unlocked
  const c1 = recordTrollLevelClear(troll, 1, 14.5, 2);
  assert.equal(c1.starsEarned, 2);
  assert.equal(c1.coinsAwarded, TROLL_COIN_REWARD);
  assert.equal(c1.firstClear, true);
  assert.equal(isTrollLevelUnlocked(c1.nextTrollSave, 2), true);
  assert.equal(isTrollLevelUnlocked(c1.nextTrollSave, 3), false);
  assert.equal(getContinueTrollLevel(c1.nextTrollSave), 2);

  // Replay clear of Level 1 with 0 deaths -> 3 stars upgrade, 0 coins (no farming!)
  const c1Replay = recordTrollLevelClear(c1.nextTrollSave, 1, 11.2, 0);
  assert.equal(c1Replay.starsEarned, 3);
  assert.equal(c1Replay.coinsAwarded, 0);
  assert.equal(c1Replay.firstClear, false);
  assert.equal(c1Replay.nextTrollSave.levels[1].bestTimeSec, 11.2);
  assert.equal(c1Replay.nextTrollSave.levels[1].bestDeaths, 0);
  assert.equal(getTotalTrollStars(c1Replay.nextTrollSave), 3);

  // Legacy save migration (no trollMode field)
  const legacy = createDefaultSave();
  delete (legacy as Partial<typeof legacy>).trollMode;
  const migrated = sanitizeSaveData(legacy);
  assert.ok(migrated.trollMode);
  assert.equal(migrated.trollMode.highestUnlockedLevel, 1);
  assert.equal(migrated.trollMode.totalDeaths, 0);

  // Merge picks better progress across devices
  const localSave = createDefaultSave();
  localSave.trollMode = sanitizeTrollSave({
    highestUnlockedLevel: 3,
    totalDeaths: 12,
    levels: {
      1: { cleared: true, stars: 2, bestTimeSec: 12, bestDeaths: 2, coinRewardClaimed: true },
      2: { cleared: true, stars: 3, bestTimeSec: 18, bestDeaths: 0, coinRewardClaimed: true },
    },
  });
  const cloudSave = createDefaultSave();
  cloudSave.trollMode = sanitizeTrollSave({
    highestUnlockedLevel: 4,
    totalDeaths: 20,
    levels: {
      1: { cleared: true, stars: 3, bestTimeSec: 9.5, bestDeaths: 0, coinRewardClaimed: true },
      3: { cleared: true, stars: 1, bestTimeSec: 31, bestDeaths: 6, coinRewardClaimed: true },
    },
  });
  const merged = mergeTrollSave(localSave.trollMode, cloudSave.trollMode);
  assert.equal(merged.highestUnlockedLevel, 4);
  assert.equal(merged.totalDeaths, 20);
  assert.equal(merged.levels[1].stars, 3);
  assert.equal(merged.levels[1].bestTimeSec, 9.5);
  assert.equal(merged.levels[2].stars, 3);
  assert.equal(merged.levels[3].cleared, true);

  const mergedFull = mergeSaveData(localSave, cloudSave);
  assert.equal(mergedFull.trollMode?.highestUnlockedLevel, 4);
  assert.equal(mergedFull.trollMode?.levels[1].bestTimeSec, 9.5);
});

function circleOverlapsRect(
  cx: number,
  cy: number,
  r: number,
  rect: { left: number; top: number; width: number; height: number },
): boolean {
  const closestX = Math.max(rect.left, Math.min(cx, rect.left + rect.width));
  const closestY = Math.max(rect.top, Math.min(cy, rect.top + rect.height));
  return Math.hypot(cx - closestX, cy - closestY) < r - 0.5;
}

test('default Troll controls never overlap playable 16:9 canvas across phone and tablet sizes', () => {
  const viewports = [
    { width: 640, height: 360 },
    { width: 800, height: 360 },
    { width: 915, height: 412 },
    { width: 1024, height: 768 },
  ];

  for (const vp of viewports) {
    for (const swapSides of [false, true]) {
      const settings = { ...createDefaultTrollTouchSettings(), swapSides };
      const layout = computeTrollStageLayout({
        viewportWidth: vp.width,
        viewportHeight: vp.height,
        showControls: true,
        touchSettings: settings,
      });

      // Exact 16:9 canvas ratio (allowing floor rounding within 2px)
      assert.ok(
        Math.abs(layout.canvas.width / layout.canvas.height - 16 / 9) < 0.03,
        `expected 16:9 canvas at ${vp.width}x${vp.height}`,
      );

      // Every visible button meets minimum 48px size, stays inside screen, and avoids canvas
      for (const id of TROLL_TOUCH_BUTTON_IDS) {
        const b = layout.buttons[id];
        const r = b.sizePx / 2;
        assert.ok(b.sizePx >= TROLL_MIN_BUTTON_SIZE_PX, `${id} smaller than 48px`);
        assert.ok(b.centerX - r >= 0 && b.centerX + r <= vp.width, `${id} out of horizontal bounds`);
        assert.ok(b.centerY - r >= 36 && b.centerY + r <= vp.height, `${id} out of vertical bounds`);
        assert.equal(
          circleOverlapsRect(b.centerX, b.centerY, r, layout.canvas),
          false,
          `${id} overlaps canvas at ${vp.width}x${vp.height} (swapSides=${swapSides})`,
        );
      }

      // Check left-handed side swap flips left/right relative to jump
      if (!swapSides) {
        assert.ok(layout.buttons.left.centerX < layout.buttons.right.centerX);
        assert.ok(layout.buttons.right.centerX < layout.buttons.jump.centerX);
      } else {
        assert.ok(layout.buttons.jump.centerX < layout.buttons.left.centerX);
        assert.ok(layout.buttons.left.centerX < layout.buttons.right.centerX);
      }
    }
  }
});

test('resolveNonOverlappingPlacement clamps to screen edges and separates overlapping buttons', () => {
  const vw = 800;
  const vh = 360;
  const others = {
    left: { centerX: 40, centerY: 320, sizePx: 56 },
    right: { centerX: 104, centerY: 320, sizePx: 56 },
    jump: { centerX: 760, centerY: 316, sizePx: 64 },
  };

  // Attempt to drag jump right on top of left arrow
  const placed = resolveNonOverlappingPlacement('jump', 40, 320, 1, others, 64, vw, vh);
  const cx = placed.xRatio * vw;
  const cy = placed.yRatio * vh;
  assert.ok(cx >= 32 && cx <= vw - 32);
  assert.ok(cy >= 36 + 32 && cy <= vh - 32);
  assert.ok(Math.hypot(cx - others.left.centerX, cy - others.left.centerY) >= 59);
  assert.ok(Math.hypot(cx - others.right.centerX, cy - others.right.centerY) >= 59);

  // Attempt to drag left arrow off screen corner
  const edge = resolveNonOverlappingPlacement('left', -200, -100, 1, others, 56, vw, vh);
  assert.ok(edge.xRatio * vw >= 28);
  assert.ok(edge.yRatio * vh >= 36 + 28);
});

test('touchSettings and lastSelectedHomeGame sanitize, migrate, and persist safely', () => {
  const raw = sanitizeTrollTouchSettings({
    sizeScale: 5, // clamped to 1.4
    opacity: 0.01, // clamped to 0.15
    swapSides: true,
    customLayout: {
      jump: { xRatio: 0.85, yRatio: 0.72, scale: 1.2 },
    },
  });
  assert.ok(raw);
  assert.equal(raw.sizeScale, 1.4);
  assert.equal(raw.opacity, 0.15);
  assert.equal(raw.swapSides, true);
  assert.ok(raw.customLayout?.jump);

  const localSave = createDefaultSave();
  localSave.lastSelectedHomeGame = 'troll';
  localSave.trollMode = sanitizeTrollSave({
    highestUnlockedLevel: 2,
    totalDeaths: 4,
    levels: {},
    touchSettings: raw,
  });
  const sanitized = sanitizeSaveData(localSave);
  assert.equal(sanitized.lastSelectedHomeGame, 'troll');
  assert.equal(sanitized.trollMode?.touchSettings?.swapSides, true);
  assert.equal(sanitized.trollMode?.touchSettings?.customLayout?.jump?.scale, 1.2);

  // Cloud merge preserves local device's touchSettings when cloud doesn't have custom settings
  const cloudSave = createDefaultSave();
  const merged = mergeTrollSave(localSave.trollMode, cloudSave.trollMode);
  assert.equal(merged.touchSettings?.swapSides, true);
  assert.equal(merged.touchSettings?.opacity, 0.15);
});

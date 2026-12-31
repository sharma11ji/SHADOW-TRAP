import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createRunnerState,
  declineRunnerRevive,
  EMBER_POOL_SIZE,
  isPatternRowFair,
  OBS_POOL_SIZE,
  PARTICLE_POOL_SIZE,
  POWERUP_POOL_SIZE,
  queueRunnerAction,
  reviveRunnerRun,
  RUNNER_JETPACK_ALTITUDE,
  RUNNER_LANE_WIDTH,
  RUNNER_SLIDE_DURATION,
  RUNNER_TRAIN_ROOF_Y,
  SEG_POOL_SIZE,
  selectFairPatternRow,
  startRunnerRun,
  stepRunner,
} from './runner/engine';
import { computeRunnerCameraTargets, stepRunnerCamera } from './runner/renderer';
import {
  classifySwipe,
  createDoubleTapDetector,
  createSwipeTracker,
  mapKeyToRunnerAction,
} from './runner/input';
import {
  applyRunnerRunToSave,
  createDefaultShadowRunnerSave,
  mergeShadowRunnerSave,
  sanitizeShadowRunnerSave,
} from './runner/progression';
import { mergeSaveData } from './cloudSync';
import { createDefaultSave, sanitizeSaveData } from './storage';

test('3-lane switching clamps cleanly and interpolates smoothly', () => {
  const state = createRunnerState({ phase: 'playing', seed: 101 });
  assert.equal(state.player.targetLane, 0);

  queueRunnerAction(state, 'left');
  for (let i = 0; i < 20; i++) stepRunner(state, 1 / 60);
  assert.equal(state.player.targetLane, -1);
  assert.ok(state.player.x < -RUNNER_LANE_WIDTH * 0.85, `Expected player near left lane, got ${state.player.x}`);

  // Extra left swipe must stay clamped to -1
  queueRunnerAction(state, 'left');
  stepRunner(state, 1 / 60);
  assert.equal(state.player.targetLane, -1);

  // Two rights reach +1 cleanly
  queueRunnerAction(state, 'right');
  queueRunnerAction(state, 'right');
  for (let i = 0; i < 30; i++) stepRunner(state, 1 / 60);
  assert.equal(state.player.targetLane, 1);
  assert.ok(state.player.x > RUNNER_LANE_WIDTH * 0.85);
});

test('Jump, slide, jump-cancel out of slide, and mid-air fast-fall into slide behave crisply', () => {
  const state = createRunnerState({ phase: 'playing', seed: 202 });

  // Jump emits dynamic pitch jump event and leaves ground
  queueRunnerAction(state, 'jump');
  stepRunner(state, 1 / 60);
  assert.equal(state.player.onGround, false);
  assert.ok(state.player.vy > 10);
  const jumpEv = state.events.find((e) => e.type === 'jump');
  assert.ok(jumpEv && typeof jumpEv.pitch === 'number' && jumpEv.pitch > 0.9);

  // Advance partway up the jump arc so the player is clearly airborne before fast-falling
  for (let i = 0; i < 8; i++) stepRunner(state, 1 / 60);
  assert.ok(state.player.y > 1.0, `Expected airborne jump height, got ${state.player.y}`);

  // Swipe down in mid-air triggers fast fall and buffers roll on landing
  queueRunnerAction(state, 'slide');
  stepRunner(state, 1 / 60);
  assert.ok(state.player.vy < -20, 'Expected mid-air slide to trigger fast fall');

  let landedIntoSlide = false;
  for (let i = 0; i < 40; i++) {
    stepRunner(state, 1 / 60);
    if (state.player.onGround && state.player.slideTimer > 0) {
      landedIntoSlide = true;
      break;
    }
  }
  assert.equal(landedIntoSlide, true, 'Expected fast-fall touchdown to roll smoothly into slide');

  // Jump cancels slide immediately
  queueRunnerAction(state, 'jump');
  stepRunner(state, 1 / 60);
  assert.equal(state.player.slideTimer, 0);
  assert.equal(state.player.onGround, false);
});

test('Pattern generator guarantees a fair, escapable route on every generated row across all tiers', () => {
  for (let tier = 1; tier <= 5; tier++) {
    for (let r = 0; r < 100; r++) {
      for (let l = 0; l < 10; l++) {
        const row = selectFairPatternRow(r / 100, l / 10, tier);
        assert.equal(
          isPatternRowFair(row),
          true,
          `Unfair row emitted at tier=${tier}, rng=${r / 100}, lane=${l / 10}: ${JSON.stringify(row)}`,
        );
      }
    }
  }
});

test('Object pools recycle cleanly and never grow unbounded during long endless runs', () => {
  const state = createRunnerState({ phase: 'playing', seed: 303 });
  for (let i = 0; i < 1200; i++) {
    // Keep player airborne / invulnerable to stress recycling over 20 full simulated seconds
    state.player.invulnTimer = 1;
    stepRunner(state, 1 / 60);
  }
  assert.equal(state.segments.length, SEG_POOL_SIZE);
  assert.equal(state.obstacles.length, OBS_POOL_SIZE);
  assert.equal(state.embers.length, EMBER_POOL_SIZE);
  assert.equal(state.powerups.length, POWERUP_POOL_SIZE);
  assert.equal(state.particles.length, PARTICLE_POOL_SIZE);
  assert.ok(state.distanceM > 150, `Expected substantial distance traveled, got ${state.distanceM}m`);
  assert.ok(state.patternsSpawned > 10, 'Expected obstacles spawned continuously over run');
});

test('Shield absorbs impact, stumble closes Shadow Copy gap, and monolith triggers Game Over summary', () => {
  const state = createRunnerState({ phase: 'playing', seed: 404 });
  startRunnerRun(state, 'lantern_wanderer');
  state.player.shieldActive = true;

  // Place a monolith dead ahead in center lane
  const ob = state.obstacles[0];
  ob.active = true;
  ob.kind = 'monolith';
  ob.lane = 0;
  ob.z = 0.2;
  ob.length = 2;
  ob.bottomY = 0;
  ob.height = 3.2;
  ob.halfWidth = 0.95;
  ob.hitResolved = false;

  // First impact breaks shield instead of killing player
  stepRunner(state, 1 / 60);
  assert.equal(state.player.shieldActive, false);
  assert.equal(state.player.dead, false);

  // Clear invuln and place a low barrier for stumble test
  state.player.invulnTimer = 0;
  state.hitstopTimer = 0;
  const bar = state.obstacles[1];
  bar.active = true;
  bar.kind = 'low_barrier';
  bar.lane = 0;
  bar.z = 0.2;
  bar.length = 1.4;
  bar.bottomY = 0;
  bar.height = 1.2;
  bar.halfWidth = 0.95;
  bar.hitResolved = false;

  stepRunner(state, 1 / 60);
  assert.equal(state.player.dead, false, 'First non-fatal barrier stumble should alert Shadow Copy');
  assert.ok(state.player.stumbleTimer > 0);
  assert.ok(state.player.shadowProximity > 0.7);

  // Second mistake while stumbled captures player and freezes Game Over summary
  state.player.invulnTimer = 0;
  state.hitstopTimer = 0;
  const bar2 = state.obstacles[2];
  bar2.active = true;
  bar2.kind = 'low_barrier';
  bar2.lane = 0;
  bar2.z = 0.2;
  bar2.length = 1.4;
  bar2.bottomY = 0;
  bar2.height = 1.2;
  bar2.halfWidth = 0.95;
  bar2.hitResolved = false;

  stepRunner(state, 1 / 60);
  assert.equal(state.player.dead, true);

  for (let i = 0; i < 45; i++) stepRunner(state, 1 / 60);
  assert.equal(state.phase, 'gameover');
  assert.ok(state.frozenSummary !== null);
  assert.equal(state.frozenSummary?.deathReason, 'shadow');
});

test('Ember collection awards score, combo multiplier, and magnet pulls across all lanes', () => {
  const state = createRunnerState({ phase: 'playing', seed: 505 });
  state.player.magnetTimer = 5.0;

  const em = state.embers[0];
  em.active = true;
  em.collected = false;
  em.lane = 1;
  em.x = RUNNER_LANE_WIDTH;
  em.y = 1.0;
  em.z = 2.0;
  em.isRelic = false;

  for (let i = 0; i < 15; i++) {
    stepRunner(state, 1 / 60);
    if (em.collected) break;
  }
  assert.equal(em.collected, true, 'Magnet should pull right-lane ember to center player');
  assert.equal(state.embersCollected, 1);
  assert.ok(state.score > 0);
});

test('Swipe classifier and tracker prevent accidental double-switches and stuck inputs', () => {
  assert.equal(classifySwipe(8, 5, 100), null, 'Small jitter must stay inside deadzone');
  assert.equal(classifySwipe(-45, 5, 120), 'left');
  assert.equal(classifySwipe(45, -4, 120), 'right');
  assert.equal(classifySwipe(3, -48, 120), 'jump');
  assert.equal(classifySwipe(-2, 48, 120), 'slide');
  assert.equal(classifySwipe(20, 20, 120), null, 'Ambiguous diagonal should be ignored');

  // Single-fire guarantee during continuous drag
  const tracker = createSwipeTracker(1.0);
  tracker.onDown(7, 100, 300, 0);
  assert.equal(tracker.onMove(7, 145, 302, 50), 'right');
  assert.equal(tracker.onMove(7, 220, 305, 100), null, 'Same gesture must not fire twice');
  assert.equal(tracker.onUp(7, 250, 305, 130), null);
  assert.equal(tracker.isActive(), false);

  // Cancel clears stuck gesture cleanly
  tracker.onDown(9, 100, 300, 200);
  assert.equal(tracker.isActive(), true);
  tracker.cancel();
  assert.equal(tracker.isActive(), false);

  // Keyboard mapping
  assert.equal(mapKeyToRunnerAction('ArrowLeft'), 'left');
  assert.equal(mapKeyToRunnerAction(' '), 'jump');
  assert.equal(mapKeyToRunnerAction('s'), 'slide');
  assert.equal(mapKeyToRunnerAction('Escape'), 'pause');
});

test('Shadow Runner progression sanitizes, persists, and merges cleanly with cloud saves', () => {
  assert.deepEqual(sanitizeShadowRunnerSave(null), createDefaultShadowRunnerSave());

  const run1 = applyRunnerRunToSave(undefined, {
    score: 1200,
    bestScore: 1200,
    isNewBestScore: true,
    distanceM: 180,
    bestDistanceM: 180,
    isNewBestDistance: true,
    embersCollected: 45,
    relicsCollected: 2,
    coinsEarned: 60,
    maxMultiplier: 3,
    realmReached: 'forest',
    durationSec: 40,
    deathReason: 'monolith',
  });
  assert.equal(run1.bestScore, 1200);
  assert.equal(run1.totalRuns, 1);

  const cloud = {
    bestScore: 2400,
    bestDistanceM: 120,
    bestEmbers: 80,
    totalRuns: 3,
    totalDistanceM: 500,
    totalEmbersCollected: 120,
  };
  const merged = mergeShadowRunnerSave(run1, cloud);
  assert.equal(merged.bestScore, 2400);
  assert.equal(merged.bestDistanceM, 180);
  assert.equal(merged.bestEmbers, 80);

  // Full SaveData integration & cloudSync compatibility
  const localSave = sanitizeSaveData({ ...createDefaultSave(), shadowRunner: run1 });
  const cloudSave = sanitizeSaveData({ ...createDefaultSave(), shadowRunner: cloud });
  const mergedSave = mergeSaveData(localSave, cloudSave);
  assert.equal(mergedSave.shadowRunner?.bestScore, 2400);
  assert.equal(mergedSave.shadowRunner?.bestDistanceM, 180);
});

test('Rapid consecutive swipes transition smoothly across all three lanes without teleporting or escaping bounds', () => {
  const state = createRunnerState({ phase: 'playing', seed: 606 });
  assert.equal(state.player.x, 0);

  // First frame after swiping right must move partway (smooth interpolation, never instant teleport)
  queueRunnerAction(state, 'right');
  stepRunner(state, 1 / 60);
  assert.equal(state.player.targetLane, 1);
  assert.ok(state.player.x > 0.1 && state.player.x < RUNNER_LANE_WIDTH * 0.5, `Expected smooth intermediate x, got ${state.player.x}`);

  // Spam right 5 times: must clamp strictly to +RUNNER_LANE_WIDTH
  for (let i = 0; i < 5; i++) queueRunnerAction(state, 'right');
  for (let i = 0; i < 40; i++) stepRunner(state, 1 / 60);
  assert.equal(state.player.targetLane, 1);
  assert.equal(state.player.x, RUNNER_LANE_WIDTH, 'Player should settle cleanly on right lane center');

  // Rapid consecutive double-left jumps straight from Right (+1) to Left (-1) target smoothly
  queueRunnerAction(state, 'left');
  queueRunnerAction(state, 'left');
  stepRunner(state, 1 / 60);
  assert.equal(state.player.targetLane, -1);
  assert.ok(state.player.x > 0, 'Must glide across center rather than teleporting straight to left lane');

  // Spam left beyond boundary & confirm strict clamp
  for (let i = 0; i < 5; i++) queueRunnerAction(state, 'left');
  for (let i = 0; i < 50; i++) stepRunner(state, 1 / 60);
  assert.equal(state.player.targetLane, -1);
  assert.equal(state.player.x, -RUNNER_LANE_WIDTH, 'Player should settle cleanly on left lane center');

  // Rapid zigzag reversal (right + jump on same frame) preserves both actions cleanly
  queueRunnerAction(state, 'right');
  queueRunnerAction(state, 'jump');
  stepRunner(state, 1 / 60);
  assert.equal(state.player.targetLane, 0);
  assert.equal(state.player.onGround, false);
  assert.ok(state.player.vy > 10);
});

test('Jump and slide never conflict on same frame or when jumping out of a slide', () => {
  const state = createRunnerState({ phase: 'playing', seed: 707 });

  // Slide on ground runs full slide duration and returns cleanly to running stance
  queueRunnerAction(state, 'slide');
  stepRunner(state, 1 / 60);
  assert.ok(state.player.slideTimer > RUNNER_SLIDE_DURATION * 0.9);
  assert.equal(state.player.onGround, true);

  // Even with a stale slide buffer left over, jumping cancels slide cleanly without triggering fast-fall
  state.player.slideBufferTimer = 0.12;
  queueRunnerAction(state, 'jump');
  stepRunner(state, 1 / 60);
  assert.equal(state.player.onGround, false);
  assert.equal(state.player.slideTimer, 0);
  assert.equal(state.player.slideBufferTimer, 0);
  assert.ok(state.player.vy > 10, 'Stale slide buffer must not kill upward jump velocity');

  // Wait for clean landing (should NOT ghost-trigger a slide)
  let landed = false;
  for (let i = 0; i < 60; i++) {
    stepRunner(state, 1 / 60);
    if (state.player.onGround) {
      landed = true;
      break;
    }
  }
  assert.equal(landed, true, 'Player should land cleanly from jump');
  assert.equal(state.player.y, 0);
  assert.equal(state.player.slideTimer, 0);

  // Slide then jump on the same frame: latest intent (jump) wins cleanly
  queueRunnerAction(state, 'slide');
  queueRunnerAction(state, 'jump');
  stepRunner(state, 1 / 60);
  assert.equal(state.player.onGround, false);
  assert.equal(state.player.slideTimer, 0);
  assert.ok(state.player.vy > 10);
});

test('Multitouch swipe tracker supports simultaneous thumbs, per-pointer cancel, and chained L-swipes', () => {
  const tracker = createSwipeTracker(1.0);

  // Two simultaneous pointers stay tracked independently
  tracker.onDown(1, 80, 500, 0);
  tracker.onDown(2, 300, 500, 10);
  assert.equal(tracker.activeCount(), 2);

  assert.equal(tracker.onMove(1, 130, 502, 40), 'right');
  assert.equal(tracker.onMove(2, 302, 450, 50), 'jump');

  // Canceling pointer 1 does NOT cancel pointer 2
  tracker.cancel(1);
  assert.equal(tracker.activeCount(), 1);
  assert.equal(tracker.isActive(), true);

  tracker.onUp(2, 302, 440, 80);
  assert.equal(tracker.activeCount(), 0);
  assert.equal(tracker.isActive(), false);

  // Continuous single-direction drag never double-fires, while sharp perpendicular turn chains
  tracker.onDown(5, 100, 300, 100);
  assert.equal(tracker.onMove(5, 145, 300, 140), 'right');
  assert.equal(tracker.onMove(5, 220, 300, 180), null, 'Continued right drag must not fire a second right');
  assert.equal(tracker.onMove(5, 220, 240, 220), 'jump', 'Crisp upward turn chains into jump');
  assert.equal(tracker.onUp(5, 220, 230, 250), null);
});

test('Third-person follow camera frames all 3 lanes and smooths gently across mobile screen sizes', () => {
  const viewports = [
    { name: 'small-phone', width: 320, height: 568 },
    { name: 'android-mid', width: 360, height: 640 },
    { name: 'iphone-portrait', width: 390, height: 844 },
    { name: 'tall-android', width: 412, height: 915 },
    { name: 'tablet-portrait', width: 768, height: 1024 },
  ];

  for (const vp of viewports) {
    const t = computeRunnerCameraTargets(vp.width, vp.height, 0, 0, 0, false, 0, false);
    const scaleAtPlayer = t.fov / (0 - t.camZ);
    const playerFeetY = t.horizonY + t.camY * scaleAtPlayer;
    const outerLaneHalfPx = RUNNER_LANE_WIDTH * 1.5 * scaleAtPlayer;

    assert.ok(
      outerLaneHalfPx < vp.width * 0.48,
      `${vp.name}: outer lanes must fit cleanly inside screen (${outerLaneHalfPx} vs ${vp.width * 0.48})`,
    );
    assert.ok(
      playerFeetY > vp.height * 0.5 && playerFeetY < vp.height * 0.72,
      `${vp.name}: player feet should sit in lower-middle sweet spot (got ${(playerFeetY / vp.height).toFixed(2)})`,
    );
    assert.ok(
      t.horizonY > vp.height * 0.28 && t.horizonY < vp.height * 0.42,
      `${vp.name}: track ahead must stay well visible (horizon=${(t.horizonY / vp.height).toFixed(2)})`,
    );
  }

  // Smooth exponential follow avoids instant snap on sudden lane switch
  const start = computeRunnerCameraTargets(390, 844, 0, 0, 0, false, 0, false);
  const rig = { camX: start.camX, camY: start.camY, camZ: start.camZ, fov: start.fov, roll: start.roll };
  const dest = computeRunnerCameraTargets(390, 844, RUNNER_LANE_WIDTH, 1.5, 0.25, false, 0.2, false);
  stepRunnerCamera(rig, dest, 1 / 60);
  assert.ok(rig.camX > 0 && rig.camX < dest.camX, 'Camera X must damp smoothly rather than snapping');
  assert.ok(rig.camY > start.camY && rig.camY < dest.camY, 'Camera Y must follow jump gently');
});

test('Sloped train ramp lifts player cleanly onto parked train roof and drops off back end safely', () => {
  const state = createRunnerState({ phase: 'playing', seed: 808 });
  // Clear auto-spawned obstacles for deterministic ramp + train test
  for (const ob of state.obstacles) ob.active = false;

  const ramp = state.obstacles[0];
  ramp.active = true;
  ramp.kind = 'train_ramp';
  ramp.lane = 0;
  ramp.z = 5.0;
  ramp.length = 6.0;
  ramp.bottomY = 0;
  ramp.height = RUNNER_TRAIN_ROOF_Y;
  ramp.roofY = RUNNER_TRAIN_ROOF_Y;
  ramp.isRamp = true;
  ramp.velocityZ = 0;
  ramp.halfWidth = 1.02;
  ramp.hitResolved = false;

  const train = state.obstacles[1];
  train.active = true;
  train.kind = 'monolith';
  train.lane = 0;
  train.z = 13.5;
  train.length = 11.0;
  train.bottomY = 0;
  train.height = RUNNER_TRAIN_ROOF_Y;
  train.roofY = RUNNER_TRAIN_ROOF_Y;
  train.isRamp = false;
  train.velocityZ = 0;
  train.halfWidth = 1.05;
  train.hitResolved = false;

  let reachedRoof = false;
  for (let i = 0; i < 65; i++) {
    stepRunner(state, 1 / 60);
    assert.equal(state.player.dead, false, 'Riding ramp onto train roof must never kill player');
    if (state.player.y >= RUNNER_TRAIN_ROOF_Y - 0.15 && state.player.onGround) {
      reachedRoof = true;
    }
  }
  assert.equal(reachedRoof, true, 'Player should ride ramp smoothly up onto train roof');

  // Continuing forward drops off end of train safely back to track y=0
  for (let i = 0; i < 90; i++) stepRunner(state, 1 / 60);
  assert.equal(state.player.dead, false);
  assert.equal(state.player.y, 0);
  assert.equal(state.player.onGround, true);
});

test('Hoverboard activates on command, absorbs oncoming train crash, and blasts obstacles clear', () => {
  const state = createRunnerState({ phase: 'playing', seed: 909, hoverboardsLeft: 3 });
  for (const ob of state.obstacles) ob.active = false;

  queueRunnerAction(state, 'hoverboard');
  stepRunner(state, 1 / 60);
  assert.equal(state.hoverboardsLeft, 2);
  assert.ok(state.player.hoverboardTimer > 25);

  const train = state.obstacles[0];
  train.active = true;
  train.kind = 'train_moving';
  train.lane = 0;
  train.z = 0.6;
  train.length = 10;
  train.bottomY = 0;
  train.height = RUNNER_TRAIN_ROOF_Y;
  train.roofY = RUNNER_TRAIN_ROOF_Y;
  train.isRamp = false;
  train.velocityZ = 14;
  train.halfWidth = 1.05;
  train.hitResolved = false;

  stepRunner(state, 1 / 60);
  assert.equal(state.player.dead, false, 'Hoverboard must absorb oncoming train crash');
  assert.equal(state.player.hoverboardTimer, 0, 'Hoverboard breaks on crash absorption');
  assert.equal(train.active, false, 'Hoverboard shockwave blasts crashed train away');
  assert.ok(state.player.invulnTimer > 1.0);
});

test('Jetpack flies to sky altitude and Super Sneakers jump clears train roof height', () => {
  const state = createRunnerState({ phase: 'playing', seed: 1010 });
  for (const ob of state.obstacles) ob.active = false;

  // Super Sneakers jump height check
  state.player.sneakersTimer = 8.0;
  queueRunnerAction(state, 'jump');
  let maxY = 0;
  for (let i = 0; i < 40; i++) {
    stepRunner(state, 1 / 60);
    if (state.player.y > maxY) maxY = state.player.y;
  }
  assert.ok(
    maxY > RUNNER_TRAIN_ROOF_Y + 0.5,
    `Super Sneakers jump should clear train roof (${RUNNER_TRAIN_ROOF_Y}), got ${maxY.toFixed(2)}`,
  );

  // Jetpack ascent check
  state.player.jetpackTimer = 5.0;
  for (let i = 0; i < 45; i++) stepRunner(state, 1 / 60);
  assert.ok(
    state.player.y > RUNNER_JETPACK_ALTITUDE * 0.85,
    `Jetpack should fly near ${RUNNER_JETPACK_ALTITUDE}, got ${state.player.y.toFixed(2)}`,
  );
});

test('Save Me revive prompt continues run with Key or ends cleanly when declined', () => {
  const state = createRunnerState({
    phase: 'playing',
    seed: 1111,
    availableKeys: 3,
    enableRevivePrompt: true,
  });
  for (const ob of state.obstacles) ob.active = false;

  const train = state.obstacles[0];
  train.active = true;
  train.kind = 'monolith';
  train.lane = 0;
  train.z = 0.2;
  train.length = 4;
  train.bottomY = 0;
  train.height = RUNNER_TRAIN_ROOF_Y;
  train.roofY = RUNNER_TRAIN_ROOF_Y;
  train.isRamp = false;
  train.velocityZ = 0;
  train.halfWidth = 1.0;
  train.hitResolved = false;

  stepRunner(state, 1 / 60);
  assert.equal(state.player.dead, true);

  for (let i = 0; i < 35; i++) stepRunner(state, 1 / 60);
  assert.equal(state.phase, 'revive');

  const revived = reviveRunnerRun(state, 'key');
  assert.equal(revived, true);
  assert.equal(state.phase, 'playing');
  assert.equal(state.player.dead, false);
  assert.equal(state.availableKeys, 2);
  assert.equal(state.reviveCount, 1);

  // Crash again and decline revive -> transitions to gameover summary
  state.player.invulnTimer = 0;
  const bar = state.obstacles[1];
  bar.active = true;
  bar.kind = 'monolith';
  bar.lane = 0;
  bar.z = 0.2;
  bar.length = 4;
  bar.bottomY = 0;
  bar.height = RUNNER_TRAIN_ROOF_Y;
  bar.roofY = RUNNER_TRAIN_ROOF_Y;
  bar.isRamp = false;
  bar.velocityZ = 0;
  bar.halfWidth = 1.0;
  bar.hitResolved = false;

  stepRunner(state, 1 / 60);
  for (let i = 0; i < 35; i++) stepRunner(state, 1 / 60);
  assert.equal(state.phase, 'revive');
  declineRunnerRevive(state);
  assert.equal(state.phase, 'gameover');
  assert.ok(state.frozenSummary !== null);
});

test('Double-tap detector and 3-page lastSelectedHomeGame sanitize cleanly', () => {
  const dbl = createDoubleTapDetector();
  assert.equal(dbl.onTap(120, 400, 100), false);
  assert.equal(dbl.onTap(124, 404, 240), true);
  assert.equal(dbl.onTap(124, 404, 300), false, 'Should reset after firing double-tap');

  assert.equal(mapKeyToRunnerAction('h'), 'hoverboard');
  assert.equal(mapKeyToRunnerAction('Shift'), 'hoverboard');

  const def = createDefaultSave();
  assert.equal(def.lastSelectedHomeGame, 'runner');
  assert.equal(sanitizeSaveData({ ...def, lastSelectedHomeGame: 'shadow' }).lastSelectedHomeGame, 'shadow');
  assert.equal(sanitizeSaveData({ ...def, lastSelectedHomeGame: 'troll' }).lastSelectedHomeGame, 'troll');
  assert.equal(sanitizeSaveData({ ...def, lastSelectedHomeGame: 'runner' }).lastSelectedHomeGame, 'runner');
});


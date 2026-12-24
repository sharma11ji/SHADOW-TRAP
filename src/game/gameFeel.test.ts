import assert from 'node:assert/strict';
import test from 'node:test';
import { getLevel } from './levels';
import { createSimulation, stepSimulation } from './engine';
import {
  DEATH_SLOWMO_DURATION,
  DEATH_SLOWMO_MIN_SCALE,
  EMBER_CHAIN_WINDOW_SEC,
  MAX_COLLECT_POPUPS,
  addTraumaValue,
  computeDamageFlashAlpha,
  computeDeathTimeScale,
  computeShakeOffset,
  decayTrauma,
  getShakeIntensityForEvent,
  resolveAccessibilityEffects,
  smoothCameraFollow,
  stepEmberCollectionFeedback,
} from './gameFeel';
import { createDefaultSkillTree, createDefaultUpgrades } from './storage';
import type { InputState, SimulationConfig } from './types';

function makeBaseConfig(overrides: Partial<SimulationConfig> = {}): SimulationConfig {
  return {
    skinId: 'lantern_wanderer',
    weaponId: 'shadow_sword',
    weaponLevel: 1,
    unlockedAbilities: ['shadow_dash', 'double_jump'],
    equippedSpecial: 'shadow_shield',
    upgrades: createDefaultUpgrades(),
    skillTree: createDefaultSkillTree(),
    reducedShake: false,
    reducedEffects: false,
    graphicsQuality: 'high',
    particleDensity: 'high',
    gameMode: 'campaign',
    dailyChallenge: null,
    shadowChallenge: null,
    ghostReplay: null,
    ...overrides,
  };
}

const IDLE_INPUT: InputState = {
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
};

test('screen shake scales by impact severity and returns to exact zero with zero drift', () => {
  const normal = getShakeIntensityForEvent('normal_damage');
  const obstacle = getShakeIntensityForEvent('obstacle_damage');
  const major = getShakeIntensityForEvent('major_impact');
  const death = getShakeIntensityForEvent('death');

  assert.ok(normal < obstacle, 'obstacle shake should exceed normal damage');
  assert.ok(obstacle < major, 'major impact shake should exceed obstacle damage');
  assert.ok(major < death, 'death shake should be strongest impact');

  const active = computeShakeOffset(0.7, 1.23, 1, 11);
  assert.ok(Math.abs(active.x) > 0 || Math.abs(active.y) > 0, 'shake must displace camera while active');

  // Decay smoothly until completely settled at 0
  let trauma = 0.8;
  for (let i = 0; i < 60; i++) {
    trauma = decayTrauma(trauma, 1 / 60, 2.25);
  }
  assert.equal(trauma, 0, 'trauma must settle strictly at 0');
  const settled = computeShakeOffset(trauma, 99.4, 1, 11);
  assert.deepEqual(settled, { x: 0, y: 0 }, 'shake must return to exact origin with zero drift');
});

test('accessibility settings disable shake when OFF and soften motion/flash/glows cleanly', () => {
  const shakeOff = resolveAccessibilityEffects({
    reducedShake: true,
    reducedEffects: false,
    graphicsQuality: 'high',
    particleDensity: 'high',
  });
  assert.equal(shakeOff.shakeScale, 0, 'Screen Shake OFF must set shakeScale strictly to 0');
  assert.equal(addTraumaValue(0, 0.9, shakeOff.shakeScale), 0);
  assert.deepEqual(computeShakeOffset(0.9, 1.5, shakeOff.shakeScale), { x: 0, y: 0 });

  const reduced = resolveAccessibilityEffects({
    reducedShake: false,
    reducedEffects: true,
    graphicsQuality: 'high',
    particleDensity: 'high',
  });
  assert.ok(reduced.shakeScale < 0.5, 'Reduced Motion must soften shake');
  assert.ok(reduced.flashScale < 0.5, 'Reduced Motion must soften flash intensity');
  assert.equal(reduced.glowEnabled, false, 'Reduced Motion must disable extra glows');
  assert.ok(reduced.deathDurationSec < DEATH_SLOWMO_DURATION, 'Reduced Motion shortens death slow-mo');
  assert.ok(reduced.deathSlowMoMinScale > DEATH_SLOWMO_MIN_SCALE, 'Reduced Motion softens death slow-mo');

  const lowQ = resolveAccessibilityEffects({
    reducedShake: false,
    reducedEffects: false,
    graphicsQuality: 'low',
    particleDensity: 'high',
  });
  assert.equal(lowQ.glowEnabled, false, 'Low graphics quality must disable extra glows');
  assert.ok(lowQ.particleScale <= 0.45, 'Low graphics quality must cap particle density');
});

test('damage flash curve peaks cleanly and never exceeds configured max alpha', () => {
  assert.equal(computeDamageFlashAlpha(0, 0.28, 0.34), 0);
  assert.ok(Math.abs(computeDamageFlashAlpha(0.28, 0.28, 0.34) - 0.34) < 1e-6);
  const mid = computeDamageFlashAlpha(0.14, 0.28, 0.34);
  assert.ok(mid > 0 && mid < 0.2, 'mid-decay flash should ease out quickly');
  assert.equal(computeDamageFlashAlpha(0.2, 0.2, 0.14), 0.14);
});

test('death slow-motion eases cleanly and simulation restarts without corrupting state or replay', () => {
  const startScale = computeDeathTimeScale(DEATH_SLOWMO_DURATION, DEATH_SLOWMO_DURATION);
  const endScale = computeDeathTimeScale(0.01, DEATH_SLOWMO_DURATION);
  assert.ok(startScale < 0.35, 'death slow-mo begins slow for impact clarity');
  assert.ok(endScale > startScale, 'death slow-mo eases smoothly upward before gameover');

  const level = getLevel(1);
  const sim = createSimulation(level, makeBaseConfig());
  // Collect one sample before death to confirm replay integrity
  for (let i = 0; i < 12; i++) {
    stepSimulation(sim, { ...IDLE_INPUT, right: true }, 1 / 60, 1280, 720);
  }
  const samplesBeforeDeath = sim.recordedGhost.length;

  // Trigger fatal fall into abyss via engine step
  sim.player.hearts = 1;
  sim.player.invulnTimer = 0;
  sim.player.y = level.height + 500;
  stepSimulation(sim, IDLE_INPUT, 1 / 60, 1280, 720);

  assert.equal(sim.pendingEndPhase, 'gameover', 'fatal hit enters dying transition');
  assert.equal(sim.deathSlowMoActive, true, 'death slow-motion activates');
  assert.ok((sim.damageFlashTimer ?? 0) > 0, 'red damage flash triggers on fatal hit');
  assert.ok(sim.trauma > 0, 'death triggers camera impact shake');

  // Step through entire death transition using unscaled fixed dt
  const elapsedAtDeath = sim.elapsedTime;
  let steps = 0;
  while (sim.phase === 'playing' && steps < 60) {
    stepSimulation(sim, { ...IDLE_INPUT, left: true, jumpJustPressed: true }, 1 / 60, 1280, 720);
    steps++;
  }
  assert.equal(sim.phase, 'gameover', 'transitions smoothly to gameover within ~0.5s');
  assert.equal(sim.deathSlowMoActive, false, 'slow-mo deactivates cleanly');
  assert.equal(sim.elapsedTime, elapsedAtDeath, 'permanent run timer does not advance or warp during death');
  assert.equal(sim.recordedGhost.length, samplesBeforeDeath, 'shadow replay stops cleanly without corrupting samples');

  // Restart produces pristine fresh simulation
  const restarted = createSimulation(level, makeBaseConfig());
  assert.equal(restarted.phase, 'playing');
  assert.equal(restarted.trauma, 0);
  assert.equal(restarted.damageFlashTimer, 0);
  assert.equal(restarted.deathSlowMoActive, false);
  assert.equal(restarted.emberChainCount, 0);
  assert.equal(restarted.collectPopups?.length, MAX_COLLECT_POPUPS);
});

test('progressive ember collection feedback escalates visuals/audio without altering totals', () => {
  const first = stepEmberCollectionFeedback(0, 0, false);
  assert.equal(first.chainCount, 1);
  assert.equal(first.tier, 0);
  assert.equal(first.emitRing, false);
  assert.equal(first.popupText, '+1');

  const third = stepEmberCollectionFeedback(2, EMBER_CHAIN_WINDOW_SEC * 0.5, false);
  assert.equal(third.chainCount, 3);
  assert.equal(third.tier, 1);
  assert.ok(third.audioIntensity > first.audioIntensity, 'chime pitch ascends on streak');

  const fifth = stepEmberCollectionFeedback(4, 0.8, false);
  assert.equal(fifth.chainCount, 5);
  assert.equal(fifth.tier, 2);
  assert.equal(fifth.emitRing, true, 'milestone emits subtle collection ring');
  assert.ok(fifth.particleCount > first.particleCount);
  assert.equal(fifth.popupText, '+1 · x5');

  const eighth = stepEmberCollectionFeedback(7, 0.8, false);
  assert.equal(eighth.tier, 3);
  assert.ok(eighth.audioIntensity > fifth.audioIntensity);

  // Expired window resets streak cleanly back to 1
  const reset = stepEmberCollectionFeedback(8, 0, false);
  assert.equal(reset.chainCount, 1);
  assert.equal(reset.tier, 0);
});

test('camera smoothing is frame-rate-independent and strictly clamped inside level bounds', () => {
  const c60 = smoothCameraFollow(100, 500, 1 / 60, 8, 0, 1200);
  let c120 = 100;
  c120 = smoothCameraFollow(c120, 500, 1 / 120, 8, 0, 1200);
  c120 = smoothCameraFollow(c120, 500, 1 / 120, 8, 0, 1200);
  assert.ok(Math.abs(c60 - c120) < 0.25, 'exponential damping matches across frame rates');

  assert.equal(smoothCameraFollow(-50, -200, 1 / 60, 8, 0, 1200), 0, 'never drifts below min bound');
  assert.equal(smoothCameraFollow(1300, 2000, 1 / 60, 8, 0, 1200), 1200, 'never drifts above max bound');
});

test('collectPopups and particles remain strictly pooled and bounded during gameplay', () => {
  const level = getLevel(1);
  const sim = createSimulation(level, makeBaseConfig({ particleDensity: 'low', graphicsQuality: 'low' }));
  const initialParticleLen = sim.particles.length;
  const initialPopupLen = sim.collectPopups?.length ?? 0;

  // Move player across coins if any exist in level 1
  for (let i = 0; i < 60; i++) {
    stepSimulation(sim, { ...IDLE_INPUT, right: true }, 1 / 60, 1280, 720);
  }
  assert.equal(sim.particles.length, initialParticleLen, 'particle pool must never allocate new slots');
  assert.equal(sim.collectPopups?.length, initialPopupLen, 'collect popup pool must remain strictly fixed');
  assert.ok(sim.particles.length <= 240, 'particle pool stays bounded for budget Android GPUs');
});

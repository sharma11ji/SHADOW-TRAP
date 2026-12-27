import assert from 'node:assert/strict';
import test from 'node:test';
import {
  COIN_PITCH_MAX,
  COIN_PITCH_MIN,
  computeCoinPitchMultiplier,
  computeJumpPitchMultiplier,
  JUMP_PITCH_MAX,
  JUMP_PITCH_MIN,
  SoundEngine,
} from './audio';
import { PHYSICS } from './constants';
import { createSimulation, stepSimulation } from './engine';
import { getLevel } from './levels';
import type { InputState, LevelDef } from './types';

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

function makeMinimalLevel(overrides: Partial<LevelDef> = {}): LevelDef {
  const base = getLevel(1);
  return {
    ...base,
    platforms: [{ id: 'floor', x: 0, y: 624, w: 2200, h: 160, kind: 'solid' }],
    traps: [],
    enemies: [],
    hiddenWalls: [],
    breakables: [],
    jumpPads: [],
    switches: [],
    keys: [],
    coins: [],
    gems: [],
    checkpoints: [],
    spawnX: 200,
    spawnY: 580,
    shadowDelay: 2.5,
    exitGate: { x: 2000, y: 520, w: 56, h: 104 },
    ...overrides,
  };
}

test('computeJumpPitchMultiplier rises smoothly with speed and combo while staying clamped', () => {
  const still = computeJumpPitchMultiplier(0, PHYSICS.runSpeed, 0);
  const jog = computeJumpPitchMultiplier(150, PHYSICS.runSpeed, 0);
  const run = computeJumpPitchMultiplier(PHYSICS.runSpeed, PHYSICS.runSpeed, 0);
  const negRun = computeJumpPitchMultiplier(-PHYSICS.runSpeed, PHYSICS.runSpeed, 0);
  const dash = computeJumpPitchMultiplier(PHYSICS.dashSpeed, PHYSICS.runSpeed, 0);
  const runCombo = computeJumpPitchMultiplier(PHYSICS.runSpeed, PHYSICS.runSpeed, 6);
  const extreme = computeJumpPitchMultiplier(9999, PHYSICS.runSpeed, 99);
  const badInput = computeJumpPitchMultiplier(Number.NaN, 0, Number.NaN);

  assert.ok(still >= JUMP_PITCH_MIN && still < jog);
  assert.ok(jog < run && run < dash);
  assert.equal(run, negRun, 'Negative velocity should use speed magnitude');
  assert.ok(runCombo > run, 'Active combo should give a subtle extra pitch lift');
  assert.equal(extreme, JUMP_PITCH_MAX, 'Extreme speed/combo must clamp to JUMP_PITCH_MAX');
  assert.equal(badInput, still, 'Non-finite inputs should safely fall back to standstill pitch');
});

test('computeCoinPitchMultiplier escalates with combo count, ember chain intensity, and speed', () => {
  const base = computeCoinPitchMultiplier(0, 1, 0, PHYSICS.runSpeed);
  const combo2 = computeCoinPitchMultiplier(2, 1, 0, PHYSICS.runSpeed);
  const combo6 = computeCoinPitchMultiplier(6, 1, 0, PHYSICS.runSpeed);
  const chainBoost = computeCoinPitchMultiplier(0, 1.32, 0, PHYSICS.runSpeed);
  const movingCombo = computeCoinPitchMultiplier(3, 1.15, PHYSICS.runSpeed, PHYSICS.runSpeed);
  const staticCombo = computeCoinPitchMultiplier(3, 1.15, 0, PHYSICS.runSpeed);
  const extreme = computeCoinPitchMultiplier(99, 5, 9999, PHYSICS.runSpeed);
  const badInput = computeCoinPitchMultiplier(Number.NaN, Number.NaN, Number.NaN, -10);

  assert.equal(base, COIN_PITCH_MIN);
  assert.ok(combo2 > base && combo6 > combo2);
  assert.ok(chainBoost > base);
  assert.ok(movingCombo > staticCombo, 'Player speed should add a subtle upward pitch sparkle');
  assert.equal(extreme, COIN_PITCH_MAX, 'Extreme combo/chain must clamp to COIN_PITCH_MAX');
  assert.equal(badInput, COIN_PITCH_MIN);
});

test('Simulation emits higher-pitched jump events at higher horizontal speed and higher-pitched coin events with combo', () => {
  // 1. Slow jump vs fast jump
  const lvl = makeMinimalLevel();
  const slowSim = createSimulation(lvl);
  const fastSim = createSimulation(lvl);

  // Settle both players onto the ground
  for (let i = 0; i < 6; i++) {
    stepSimulation(slowSim, IDLE_INPUT, 1 / 60);
    stepSimulation(fastSim, IDLE_INPUT, 1 / 60);
  }

  slowSim.player.vx = 0;
  fastSim.player.vx = PHYSICS.dashSpeed;

  const jumpInput: InputState = { ...IDLE_INPUT, jumpJustPressed: true, jumpHeld: true };
  stepSimulation(slowSim, jumpInput, 1 / 60);
  stepSimulation(fastSim, jumpInput, 1 / 60);

  const slowJump = slowSim.events.find((e) => e.type === 'jump');
  const fastJump = fastSim.events.find((e) => e.type === 'jump');

  assert.ok(slowJump && typeof slowJump.pitch === 'number', 'Expected pitch on slow jump event');
  assert.ok(fastJump && typeof fastJump.pitch === 'number', 'Expected pitch on fast jump event');
  assert.ok(
    fastJump.pitch > slowJump.pitch,
    `Expected fast jump pitch (${fastJump.pitch}) > slow jump pitch (${slowJump.pitch})`,
  );

  // 2. Coin collection without combo vs with active combat combo
  const coinLvl = makeMinimalLevel({
    coins: [{ id: 'c1', x: 214, y: 600 }],
  });
  const baseCoinSim = createSimulation(coinLvl);
  const comboCoinSim = createSimulation(coinLvl);

  comboCoinSim.player.comboCount = 5;
  comboCoinSim.player.comboDisplayTimer = 2.0;

  stepSimulation(baseCoinSim, IDLE_INPUT, 1 / 60);
  stepSimulation(comboCoinSim, IDLE_INPUT, 1 / 60);

  const baseCoin = baseCoinSim.events.find((e) => e.type === 'coin');
  const comboCoin = comboCoinSim.events.find((e) => e.type === 'coin');

  assert.ok(baseCoin && typeof baseCoin.pitch === 'number', 'Expected pitch on base coin event');
  assert.ok(comboCoin && typeof comboCoin.pitch === 'number', 'Expected pitch on combo coin event');
  assert.ok(
    comboCoin.pitch > baseCoin.pitch,
    `Expected combo coin pitch (${comboCoin.pitch}) > base coin pitch (${baseCoin.pitch})`,
  );
});

test('SoundEngine schedules higher oscillator start frequencies for higher pitch multipliers and keeps coin shimmer harmonic', () => {
  const scheduledStartFreqs: number[] = [];
  const originalRandom = Math.random;
  Math.random = () => 0.5; // deterministic jitter = 1.0

  const makeMockParam = (recordStart: boolean) => ({
    value: 0,
    setValueAtTime: (val: number) => {
      if (recordStart) scheduledStartFreqs.push(val);
    },
    linearRampToValueAtTime: () => {},
    exponentialRampToValueAtTime: () => {},
    setTargetAtTime: () => {},
  });

  const mockCtx = {
    state: 'running',
    currentTime: 1.0,
    sampleRate: 44100,
    destination: {},
    resume: async () => {},
    createGain: () => ({ gain: makeMockParam(false), connect: () => {} }),
    createOscillator: () => ({
      type: 'sine',
      frequency: makeMockParam(true),
      connect: () => {},
      start: () => {},
      stop: () => {},
    }),
  };

  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    AudioContext: function MockAudioContext() {
      return mockCtx;
    },
  };

  try {
    const engine = new SoundEngine();
    engine.setSettings(true, false, 0.9, 0);

    // Jump pitch scaling
    scheduledStartFreqs.length = 0;
    engine.playEvents([{ type: 'jump', intensity: 1, pitch: 0.94 }]);
    const lowJumpFreq = scheduledStartFreqs[0];

    scheduledStartFreqs.length = 0;
    engine.playEvents([{ type: 'jump', intensity: 1, pitch: 1.26 }]);
    const highJumpFreq = scheduledStartFreqs[0];

    assert.ok(lowJumpFreq > 0 && highJumpFreq > lowJumpFreq);
    assert.ok(Math.abs(highJumpFreq / lowJumpFreq - 1.26 / 0.94) < 0.01);

    // Coin pitch scaling + 3rd harmonic shimmer at high combo pitch
    scheduledStartFreqs.length = 0;
    engine.playEvents([{ type: 'coin', intensity: 1, pitch: 1.0 }]);
    const baseCoinOscCount = scheduledStartFreqs.length;
    const baseCoinFreq = scheduledStartFreqs[0];

    scheduledStartFreqs.length = 0;
    engine.playEvents([{ type: 'coin', intensity: 1, pitch: 1.4 }]);
    const highCoinOscCount = scheduledStartFreqs.length;
    const highCoinFreq = scheduledStartFreqs[0];

    assert.equal(baseCoinOscCount, 2, 'Base coin should play 2 tones');
    assert.equal(highCoinOscCount, 3, 'High-pitch coin should add 3rd shimmer harmonic');
    assert.ok(highCoinFreq > baseCoinFreq);
    assert.ok(Math.abs(highCoinFreq / baseCoinFreq - 1.4) < 0.01);

    // Legacy coin callers relying on intensity without pitch continue to work
    scheduledStartFreqs.length = 0;
    engine.playEvents([{ type: 'coin', intensity: 1.25 }]);
    assert.equal(scheduledStartFreqs.length, 3);
    assert.ok(Math.abs(scheduledStartFreqs[0] / baseCoinFreq - 1.25) < 0.01);

    // Non-finite pitch falls back safely without NaN frequencies
    scheduledStartFreqs.length = 0;
    engine.playEvents([{ type: 'jump', pitch: Number.NaN }]);
    assert.ok(Number.isFinite(scheduledStartFreqs[0]) && scheduledStartFreqs[0] > 0);
  } finally {
    Math.random = originalRandom;
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});

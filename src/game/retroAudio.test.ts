import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeShadowProximityAudio,
  RETRO_SFX_EVENT_TYPES,
  SHADOW_PROXIMITY_AUDIO_RANGE,
  SoundEngine,
} from './audio';
import { createSimulation, resetShadowTrail, stepSimulation } from './engine';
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
    shadowDelay: 1.5,
    exitGate: { x: 2000, y: 520, w: 56, h: 104 },
    ...overrides,
  };
}

test('computeShadowProximityAudio scales intensity and tightens cadence as Shadow approaches', () => {
  const outOfRange = computeShadowProximityAudio(SHADOW_PROXIMITY_AUDIO_RANGE + 20);
  assert.equal(outOfRange.inRange, false);
  assert.equal(outOfRange.intensity, 0);

  const farEdge = computeShadowProximityAudio(220);
  const mid = computeShadowProximityAudio(120);
  const danger = computeShadowProximityAudio(45);

  assert.equal(farEdge.inRange, true);
  assert.equal(mid.inRange, true);
  assert.equal(danger.inRange, true);
  assert.ok(danger.intensity > mid.intensity && mid.intensity > farEdge.intensity);
  assert.ok(danger.intervalSec < mid.intervalSec && mid.intervalSec < farEdge.intervalSec);
  assert.ok(danger.intensity <= 1 && farEdge.intensity >= 0.35);
});

test('Trap activations emit retro SFX within range and cull distant traps', () => {
  const lvl = makeMinimalLevel({
    traps: [
      {
        id: 't_spikes_near',
        kind: 'timed_spikes',
        x: 320,
        y: 604,
        w: 64,
        h: 20,
        period: 2.0,
        cycleOffset: 1.85, // starts in telegraph, flips to active shortly
      },
      {
        id: 't_pend_near',
        kind: 'pendulum',
        x: 360,
        y: 410,
        w: 36,
        h: 36,
        period: 1.6,
        armLength: 140,
        swingAngle: 0.7,
      },
      {
        id: 't_saw_near',
        kind: 'sawblade',
        x: 420,
        y: 520,
        w: 36,
        h: 36,
        period: 1.4,
        moveDx: 80,
        moveDy: 0,
      },
    ],
  });

  const sim = createSimulation(lvl);
  const seen = new Set<string>();
  for (let i = 0; i < 180; i++) {
    stepSimulation(sim, IDLE_INPUT, 1 / 60);
    for (const ev of sim.events) seen.add(ev.type);
  }

  assert.ok(seen.has('trap_spike_activate'), 'Expected timed spikes to emit trap_spike_activate');
  assert.ok(seen.has('trap_pendulum_whoosh'), 'Expected pendulum apex cross to emit trap_pendulum_whoosh');
  assert.ok(seen.has('trap_sawblade_whir'), 'Expected sawblade sweep to emit trap_sawblade_whir');

  // Verify far-away traps (> 900px away) do not spam audio events
  const farLvl = makeMinimalLevel({
    traps: [
      {
        id: 't_spikes_far',
        kind: 'timed_spikes',
        x: 1700,
        y: 604,
        w: 64,
        h: 20,
        period: 2.0,
        cycleOffset: 1.85,
      },
      {
        id: 't_pend_far',
        kind: 'pendulum',
        x: 1750,
        y: 410,
        w: 36,
        h: 36,
        period: 1.6,
        armLength: 140,
        swingAngle: 0.7,
      },
    ],
  });
  const farSim = createSimulation(farLvl);
  const farSeen = new Set<string>();
  for (let i = 0; i < 160; i++) {
    stepSimulation(farSim, IDLE_INPUT, 1 / 60);
    for (const ev of farSim.events) farSeen.add(ev.type);
  }
  assert.equal(farSeen.has('trap_spike_activate'), false);
  assert.equal(farSeen.has('trap_pendulum_whoosh'), false);
});

test('Shadow Copy proximity warning fires near player, silences when invisible, and resets cleanly', () => {
  const lvl = makeMinimalLevel({ shadowDelay: 1.0 });
  const sim = createSimulation(lvl);

  // Move right for 1.3s so Shadow spawns and starts chasing
  const moveRight: InputState = { ...IDLE_INPUT, right: true };
  for (let i = 0; i < 78; i++) {
    stepSimulation(sim, moveRight, 1 / 60);
  }
  assert.equal(sim.shadow.active, true, 'Shadow Copy should be active');

  // Position shadow ~120px behind player (inside 240px warning range, outside hit radius)
  sim.shadow.trail = [{ t: sim.shadow.elapsedMoving - 1.0, x: sim.player.x - 120, y: sim.player.y, facing: 1, onWall: false, inAir: false }];
  sim.shadow.headIndex = 0;
  sim.shadow.proximityPulseTimer = 0;

  let proxEvents = 0;
  for (let i = 0; i < 45; i++) {
    // Keep shadow pinned at ~110px behind while stepping
    sim.shadow.trail[0].x = sim.player.x - 110;
    sim.shadow.trail[0].y = sim.player.y;
    stepSimulation(sim, IDLE_INPUT, 1 / 60);
    for (const ev of sim.events) {
      if (ev.type === 'shadow_proximity_warn') proxEvents += 1;
    }
  }
  assert.ok(proxEvents >= 2, `Expected repeated shadow_proximity_warn pulses, got ${proxEvents}`);

  // Invisibility silences shadow proximity warnings
  sim.player.invisTimer = 2.0;
  let invisProx = 0;
  for (let i = 0; i < 30; i++) {
    sim.shadow.trail[0].x = sim.player.x - 95;
    stepSimulation(sim, IDLE_INPUT, 1 / 60);
    for (const ev of sim.events) {
      if (ev.type === 'shadow_proximity_warn') invisProx += 1;
    }
  }
  assert.equal(invisProx, 0, 'Invisibility should suppress shadow_proximity_warn');

  // Resetting shadow trail clears proximity pulse timer
  sim.shadow.proximityPulseTimer = 0.42;
  resetShadowTrail(sim, lvl.spawnX, lvl.spawnY);
  assert.equal(sim.shadow.proximityPulseTimer, 0);
});

test('Weapon combos emit retro combo step, ascending combo hit, and 3x milestone fanfare events', () => {
  const lvl = makeMinimalLevel({
    enemies: [
      {
        id: 'dummy_prowler',
        kind: 'prowler',
        x: 256,
        y: 588,
        patrolMinX: 200,
        patrolMaxX: 400,
        speed: 0,
        maxHp: 500,
        isMiniBoss: true,
      },
    ],
  });
  const sim = createSimulation(lvl);
  // Keep enemy alert & sturdy so stealth takedown doesn't one-shot it before the 3-hit combo completes
  sim.enemies[0].hp = 500;
  sim.enemies[0].maxHp = 500;
  sim.enemies[0].alertness = 100;

  // Settle player cleanly onto the floor
  for (let i = 0; i < 10; i++) {
    sim.enemies[0].x = sim.player.x + 160;
    stepSimulation(sim, IDLE_INPUT, 1 / 60);
  }

  const emitted: Array<{ type: string; intensity?: number }> = [];
  const pressAttack: InputState = { ...IDLE_INPUT, attackJustPressed: true, attackHeld: false };

  // Execute 3 rapid melee attacks to complete basic_1 -> basic_2 -> basic_3 combo chain
  for (let hit = 0; hit < 3; hit++) {
    sim.enemies[0].x = sim.player.x + 34;
    sim.enemies[0].y = sim.player.y + 6;
    sim.enemies[0].vx = 0;
    sim.player.facing = 1;

    stepSimulation(sim, pressAttack, 1 / 60);
    for (const ev of sim.events) emitted.push({ type: ev.type, intensity: ev.intensity });

    // Advance until current swing + cooldown finish (still well inside comboWindow)
    for (let f = 0; f < 30; f++) {
      sim.enemies[0].x = sim.player.x + 34;
      sim.enemies[0].y = sim.player.y + 6;
      sim.enemies[0].vx = 0;
      stepSimulation(sim, IDLE_INPUT, 1 / 60);
      for (const ev of sim.events) emitted.push({ type: ev.type, intensity: ev.intensity });
      if (sim.player.attack.timer <= 0 && sim.player.attack.cooldown <= 0 && f >= 4) break;
    }
  }

  assert.ok(sim.player.comboCount >= 3, `Expected comboCount >= 3, got ${sim.player.comboCount}`);
  const stepEvents = emitted.filter((e) => e.type === 'weapon_combo_step');
  const hitEvents = emitted.filter((e) => e.type === 'weapon_combo_hit');
  const milestoneEvents = emitted.filter((e) => e.type === 'weapon_combo_milestone');

  assert.ok(stepEvents.length >= 2, 'Expected weapon_combo_step on basic_2 and basic_3 swings');
  assert.ok(stepEvents.some((e) => (e.intensity ?? 0) >= 0.9), 'Expected finisher combo step intensity >= 0.9');
  assert.ok(hitEvents.length >= 2, 'Expected weapon_combo_hit on consecutive combo hits');
  assert.ok(milestoneEvents.length >= 1, 'Expected weapon_combo_milestone at 3-hit combo streak');
});

test('SoundEngine synthesizes all retro SFX events cleanly with Web Audio API and honors mute', () => {
  const oscTypes: string[] = [];
  let freqSteps = 0;
  let noiseStarts = 0;

  const mockParam = () => ({
    value: 0,
    setValueAtTime: () => {
      freqSteps += 1;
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
    createBuffer: (_ch: number, len: number) => ({
      getChannelData: () => new Float32Array(len),
    }),
    createBufferSource: () => ({
      buffer: null,
      loop: false,
      connect: () => {},
      start: () => {
        noiseStarts += 1;
      },
      stop: () => {},
    }),
    createBiquadFilter: () => ({
      type: 'lowpass',
      frequency: mockParam(),
      Q: mockParam(),
      connect: () => {},
    }),
    createGain: () => ({
      gain: mockParam(),
      connect: () => {},
    }),
    createOscillator: () => {
      const node = {
        _type: 'sine',
        get type() {
          return this._type;
        },
        set type(v: string) {
          this._type = v;
          oscTypes.push(v);
        },
        frequency: mockParam(),
        connect: () => {},
        start: () => {},
        stop: () => {},
      };
      return node;
    },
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

    // Play every new retro SFX event
    engine.playEvents(RETRO_SFX_EVENT_TYPES.map((type) => ({ type, intensity: 0.85 })));

    assert.ok(oscTypes.includes('square'), 'Retro SFX should synthesize square-wave pulse oscillators');
    assert.ok(oscTypes.includes('triangle'), 'Retro SFX should synthesize triangle-wave oscillators');
    assert.ok(freqSteps >= 20, `Expected stepped retro frequency scheduling, got ${freqSteps}`);
    assert.ok(noiseStarts >= 3, `Expected retro filtered noise bursts for traps, got ${noiseStarts}`);

    // Verify mute suppresses all new oscillator creation
    const countBeforeMute = oscTypes.length;
    engine.setSettings(false, false, 0.9, 0);
    engine.playEvents([{ type: 'shadow_proximity_warn', intensity: 1 }, { type: 'weapon_combo_milestone', intensity: 1 }]);
    assert.equal(oscTypes.length, countBeforeMute, 'Muted engine should not schedule oscillators');
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});

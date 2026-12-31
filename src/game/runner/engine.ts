import { computeCoinPitchMultiplier, computeJumpPitchMultiplier } from '../audio';
import { SKIN_BY_ID, WORLDS, WORLD_BY_ID } from '../constants';
import type { GameEventType, SkinId, WorldId } from '../types';
import type {
  HoverboardId,
  RunnerAction,
  RunnerEmber,
  RunnerHudSnapshot,
  RunnerLane,
  RunnerObstacle,
  RunnerObstacleKind,
  RunnerParticle,
  RunnerPatternRow,
  RunnerPowerup,
  RunnerPowerupKind,
  RunnerPropKind,
  RunnerRunSummary,
  RunnerState,
  RunnerTrackSegment,
} from './types';

// Core spatial constants
export const RUNNER_LANE_WIDTH = 2.6;
export const RUNNER_LANES: readonly RunnerLane[] = [-1, 0, 1] as const;
export const RUNNER_SEGMENT_LENGTH = 15;
export const RUNNER_VISIBLE_DISTANCE = 170;
export const RUNNER_RECYCLE_BEHIND_Z = 24;

// Player physics (tuned for crisp Subway Surfers feel)
export const RUNNER_START_SPEED = 24.5;
export const RUNNER_MAX_SPEED = 52;
export const RUNNER_SPEED_ACCEL = 0.28;
export const RUNNER_GRAVITY = 56;
export const RUNNER_JUMP_VELOCITY = 17.8;
export const RUNNER_SNEAKERS_JUMP_VELOCITY = 24.8;
export const RUNNER_FAST_FALL_VELOCITY = -34;
export const RUNNER_SLIDE_DURATION = 0.68;
export const RUNNER_JUMP_BUFFER = 0.14;
export const RUNNER_SLIDE_BUFFER = 0.14;
export const RUNNER_COYOTE_TIME = 0.12;
export const RUNNER_PLAYER_HEIGHT = 1.9;
export const RUNNER_PLAYER_SLIDE_HEIGHT = 0.85;
export const RUNNER_PLAYER_HALF_WIDTH = 0.56;
export const RUNNER_PLAYER_HALF_DEPTH = 0.45;
export const RUNNER_UNITS_PER_METER = 2.4;
export const RUNNER_TRAIN_ROOF_Y = 2.85;
export const RUNNER_JETPACK_ALTITUDE = 6.8;

// Power-up durations
export const RUNNER_MAGNET_DURATION = 10.0;
export const RUNNER_DASH_DURATION = 2.6;
export const RUNNER_DASH_SPEED_BONUS = 20;
export const RUNNER_HOVERBOARD_DURATION = 30.0;
export const RUNNER_JETPACK_DURATION = 7.5;
export const RUNNER_SNEAKERS_DURATION = 10.0;
export const RUNNER_SCORE2X_DURATION = 12.0;
export const RUNNER_REALM_DISTANCE_M = 280;
export const RUNNER_REVIVE_COUNTDOWN = 4.5;

// Fixed object-pool capacities (zero runtime allocations during gameplay)
export const SEG_POOL_SIZE = 18;
export const OBS_POOL_SIZE = 44;
export const EMBER_POOL_SIZE = 72;
export const POWERUP_POOL_SIZE = 8;
export const PARTICLE_POOL_SIZE = 96;

const PROP_KINDS_BY_WORLD: Record<WorldId, readonly RunnerPropKind[]> = {
  forest: ['station_sign', 'graffiti_wall', 'lantern_post', 'tree'],
  city: ['graffiti_wall', 'signal_tower', 'station_sign', 'lantern_post'],
  underground: ['pillar', 'signal_tower', 'lantern_post', 'graffiti_wall'],
  castle: ['station_sign', 'pillar', 'arch_frame', 'banner'],
  shadow: ['signal_tower', 'obelisk', 'graffiti_wall', 'arch_frame'],
};

const REALM_ORDER: readonly WorldId[] = ['forest', 'city', 'underground', 'castle', 'shadow'] as const;

export const SUBWAY_ZONE_NAMES: Record<WorldId, { en: string; hi: string }> = {
  forest: { en: 'Metro Central', hi: 'मेट्रो सेंट्रल' },
  city: { en: 'Neon Overpass', hi: 'नियॉन ओवरपास' },
  underground: { en: 'Subway Tunnel', hi: 'सबवे टनल' },
  castle: { en: 'Sunset Viaduct', hi: 'सनसेट पुल' },
  shadow: { en: 'Midnight Yard', hi: 'मिडनाइट यार्ड' },
};

function nextRng(state: RunnerState): number {
  state.rngState = (Math.imul(state.rngState, 1664525) + 1013904223) >>> 0;
  return state.rngState / 4294967296;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function pushEvent(state: RunnerState, type: GameEventType, intensity = 1, pitch?: number): void {
  if (state.events.length >= 24) return;
  if (typeof pitch === 'number' && Number.isFinite(pitch)) {
    state.events.push({ type, intensity, pitch });
  } else {
    state.events.push({ type, intensity });
  }
}

export function laneToX(lane: RunnerLane): number {
  return lane * RUNNER_LANE_WIDTH;
}

export function isLaneActionPassable(kind: RunnerObstacleKind | null): boolean {
  // Every obstacle except solid ground trains (monolith / train_moving) can be cleared by jump/slide/ramp
  return kind !== 'monolith' && kind !== 'train_moving';
}

/**
 * Validates that a spawned obstacle row ALWAYS leaves a fair, reachable escape route:
 * - Either at least one lane is completely empty (null), OR
 * - At least one lane is passable via jump/slide/ramp.
 */
export function isPatternRowFair(row: RunnerPatternRow): boolean {
  const [l, c, r] = row.lanes;
  const openCount = (l === null ? 1 : 0) + (c === null ? 1 : 0) + (r === null ? 1 : 0);
  if (openCount >= 1) return true;
  return isLaneActionPassable(l) || isLaneActionPassable(c) || isLaneActionPassable(r);
}

function makeEmptySegment(): RunnerTrackSegment {
  return {
    active: false,
    index: 0,
    zStart: 0,
    length: RUNNER_SEGMENT_LENGTH,
    worldId: 'forest',
    hasLeftProp: false,
    hasRightProp: false,
    propKind: 'station_sign',
    hasOverheadArch: false,
    gapLanes: [false, false, false],
    floorCrackSeed: 0,
  };
}

function makeEmptyObstacle(): RunnerObstacle {
  return {
    active: false,
    id: 0,
    kind: 'low_barrier',
    lane: 0,
    z: 0,
    length: 1.4,
    height: 1.15,
    bottomY: 0,
    halfWidth: 0.9,
    worldId: 'forest',
    animPhase: 0,
    hitResolved: false,
    telegraph: 0,
    roofY: 0,
    isRamp: false,
    velocityZ: 0,
    trainVariant: 0,
  };
}

function makeEmptyEmber(): RunnerEmber {
  return {
    active: false,
    id: 0,
    lane: 0,
    x: 0,
    y: 1.0,
    z: 0,
    collected: false,
    isRelic: false,
    isKey: false,
    animPhase: 0,
  };
}

function makeEmptyPowerup(): RunnerPowerup {
  return {
    active: false,
    id: 0,
    kind: 'magnet',
    lane: 0,
    y: 1.25,
    z: 0,
    collected: false,
    animPhase: 0,
  };
}

function makeEmptyParticle(): RunnerParticle {
  return {
    active: false,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    life: 0,
    maxLife: 0.5,
    size: 4,
    color: '#FBBF24',
    glow: false,
  };
}

function acquireSegment(state: RunnerState): RunnerTrackSegment | null {
  for (let i = 0; i < state.segments.length; i++) {
    if (!state.segments[i].active) return state.segments[i];
  }
  return null;
}

function acquireObstacle(state: RunnerState): RunnerObstacle | null {
  for (let i = 0; i < state.obstacles.length; i++) {
    if (!state.obstacles[i].active) return state.obstacles[i];
  }
  return null;
}

function acquireEmber(state: RunnerState): RunnerEmber | null {
  for (let i = 0; i < state.embers.length; i++) {
    if (!state.embers[i].active) return state.embers[i];
  }
  return null;
}

function acquirePowerup(state: RunnerState): RunnerPowerup | null {
  for (let i = 0; i < state.powerups.length; i++) {
    if (!state.powerups[i].active) return state.powerups[i];
  }
  return null;
}

export function spawnRunnerParticles(
  state: RunnerState,
  x: number,
  y: number,
  z: number,
  count: number,
  color: string,
  spread = 4.5,
  upBias = 4.0,
  glow = true,
): void {
  const cap = state.reducedEffects ? Math.max(2, Math.floor(count * 0.45)) : count;
  let spawned = 0;
  for (let i = 0; i < state.particles.length && spawned < cap; i++) {
    const pt = state.particles[i];
    if (pt.active) continue;
    pt.active = true;
    pt.x = x + (nextRng(state) - 0.5) * 0.6;
    pt.y = y + (nextRng(state) - 0.5) * 0.4;
    pt.z = z + (nextRng(state) - 0.5) * 0.5;
    pt.vx = (nextRng(state) - 0.5) * spread * 2;
    pt.vy = upBias + nextRng(state) * spread * 1.1;
    pt.vz = (nextRng(state) - 0.5) * spread;
    pt.maxLife = 0.28 + nextRng(state) * 0.36;
    pt.life = pt.maxLife;
    pt.size = 3 + nextRng(state) * 4.5;
    pt.color = color;
    pt.glow = glow;
    spawned += 1;
  }
}

function spawnObstacle(
  state: RunnerState,
  kind: RunnerObstacleKind,
  lane: RunnerLane,
  z: number,
  lengthOverride?: number,
): void {
  const ob = acquireObstacle(state);
  if (!ob) return;
  ob.active = true;
  ob.id = state.nextEntityId++;
  ob.kind = kind;
  ob.lane = lane;
  ob.z = z;
  ob.worldId = state.worldId;
  ob.animPhase = nextRng(state) * Math.PI * 2;
  ob.hitResolved = false;
  ob.telegraph = 0;
  ob.halfWidth = 0.96;
  ob.roofY = 0;
  ob.isRamp = false;
  ob.velocityZ = 0;
  ob.trainVariant = Math.floor(nextRng(state) * 4) % 4;

  switch (kind) {
    case 'low_barrier':
      ob.length = lengthOverride ?? 1.25;
      ob.bottomY = 0;
      ob.height = 1.18;
      break;
    case 'high_arch':
      ob.length = lengthOverride ?? 1.45;
      ob.bottomY = 1.08;
      ob.height = 2.85;
      break;
    case 'monolith':
      ob.length = lengthOverride ?? 11.2;
      ob.bottomY = 0;
      ob.height = RUNNER_TRAIN_ROOF_Y;
      ob.roofY = RUNNER_TRAIN_ROOF_Y;
      ob.halfWidth = 1.05;
      break;
    case 'train_moving':
      ob.length = lengthOverride ?? 12.2;
      ob.bottomY = 0;
      ob.height = RUNNER_TRAIN_ROOF_Y;
      ob.roofY = RUNNER_TRAIN_ROOF_Y;
      ob.halfWidth = 1.05;
      ob.velocityZ = 14.5;
      break;
    case 'train_ramp':
      ob.length = lengthOverride ?? 6.4;
      ob.bottomY = 0;
      ob.height = RUNNER_TRAIN_ROOF_Y;
      ob.roofY = RUNNER_TRAIN_ROOF_Y;
      ob.isRamp = true;
      ob.halfWidth = 1.02;
      break;
    case 'abyss_gap':
      ob.length = lengthOverride ?? 4.8;
      ob.bottomY = -2;
      ob.height = 0.1;
      ob.halfWidth = 1.0;
      break;
    case 'wraith_saw':
      ob.length = lengthOverride ?? 1.3;
      ob.bottomY = 0;
      ob.height = 1.28;
      ob.halfWidth = 0.82;
      break;
  }
}

function spawnEmberLine(
  state: RunnerState,
  lane: RunnerLane,
  startZ: number,
  count: number,
  spacing: number,
  arc = false,
  baseY = 1.0,
  rampEndY?: number,
): void {
  for (let i = 0; i < count; i++) {
    const em = acquireEmber(state);
    if (!em) return;
    const t = count <= 1 ? 0.5 : i / (count - 1);
    let y = baseY;
    if (typeof rampEndY === 'number') {
      y = baseY + (rampEndY - baseY) * t;
    } else if (arc) {
      y = baseY + Math.sin(t * Math.PI) * 2.1;
    }
    em.active = true;
    em.id = state.nextEntityId++;
    em.lane = lane;
    em.x = laneToX(lane);
    em.y = y;
    em.z = startZ + i * spacing;
    em.collected = false;
    const keyRoll = nextRng(state);
    em.isKey = count >= 5 && i === count - 1 && keyRoll < 0.065;
    em.isRelic = !em.isKey && count >= 5 && i === Math.floor(count / 2) && nextRng(state) < 0.2;
    em.animPhase = i * 0.45;
  }
}

function maybeSpawnPowerup(state: RunnerState, lane: RunnerLane, z: number, y = 1.25): void {
  if (state.patternsSpawned < 2) return;
  if (nextRng(state) > 0.145) return;
  const pu = acquirePowerup(state);
  if (!pu) return;
  const roll = nextRng(state);
  let kind: RunnerPowerupKind;
  if (roll < 0.24) kind = 'magnet';
  else if (roll < 0.46) kind = 'jetpack';
  else if (roll < 0.66) kind = 'sneakers';
  else if (roll < 0.84) kind = 'multiplier';
  else kind = 'hoverboard';

  pu.active = true;
  pu.id = state.nextEntityId++;
  pu.kind = kind;
  pu.lane = lane;
  pu.y = y;
  pu.z = z;
  pu.collected = false;
  pu.animPhase = nextRng(state) * Math.PI * 2;
}

/**
 * Generates a guaranteed-fair Subway Surfers obstacle pattern row scaled to difficulty tier (1..5).
 */
export function selectFairPatternRow(
  rngValue: number,
  lanePick: number,
  difficultyTier: number,
): RunnerPatternRow {
  const safeIdx = Math.floor(lanePick * 3) % 3; // 0, 1, 2
  const pickLane = (i: number): RunnerLane => (i - 1) as RunnerLane;

  // Tier 1: friendly Subway Surfers start — barriers, signal arches, and train boarding ramps!
  if (difficultyTier <= 1) {
    const lanes: [RunnerObstacleKind | null, RunnerObstacleKind | null, RunnerObstacleKind | null] = [
      null,
      null,
      null,
    ];
    if (rngValue < 0.28) {
      lanes[safeIdx] = 'low_barrier';
      return { lanes, zOffset: 6, emberLane: pickLane(safeIdx), emberArc: true };
    }
    if (rngValue < 0.54) {
      lanes[safeIdx] = 'high_arch';
      return { lanes, zOffset: 6, emberLane: pickLane(safeIdx), emberArc: false };
    }
    if (rngValue < 0.78) {
      lanes[safeIdx] = 'train_ramp';
      return {
        lanes,
        zOffset: 4.5,
        length: 6.4,
        emberLane: pickLane(safeIdx),
        emberArc: false,
        spawnTrainBehindRamp: true,
      };
    }
    lanes[safeIdx] = 'monolith';
    const openAlt = (safeIdx + 1) % 3;
    return { lanes, zOffset: 7, length: 11.0, emberLane: pickLane(openAlt), emberArc: false };
  }

  // Tier 2+: Full Subway Surfers mix: train ramps, moving oncoming trains, twin trains, barriers & arches!
  if (rngValue < 0.2) {
    // Twin parked trains leaving 1 crisp open corridor (or roof-hop with Super Sneakers)
    const lanes: [RunnerObstacleKind | null, RunnerObstacleKind | null, RunnerObstacleKind | null] = [
      'monolith',
      'monolith',
      'monolith',
    ];
    lanes[safeIdx] = null;
    return { lanes, zOffset: 7, length: 11.5, emberLane: pickLane(safeIdx), emberArc: false };
  }
  if (rngValue < 0.38) {
    // Sloped boarding ramp + adjacent parked train + open lane!
    const lanes: [RunnerObstacleKind | null, RunnerObstacleKind | null, RunnerObstacleKind | null] = [
      null,
      null,
      null,
    ];
    lanes[safeIdx] = 'train_ramp';
    lanes[(safeIdx + 1) % 3] = 'monolith';
    return {
      lanes,
      zOffset: 4.5,
      length: 6.4,
      emberLane: pickLane(safeIdx),
      emberArc: false,
      spawnTrainBehindRamp: true,
    };
  }
  if (rngValue < 0.54) {
    // Full-width low railway barrier row -> Jump over in any lane!
    return {
      lanes: ['low_barrier', 'low_barrier', 'low_barrier'],
      zOffset: 6.5,
      emberLane: pickLane(safeIdx),
      emberArc: true,
    };
  }
  if (rngValue < 0.68) {
    // Full-width overhead railway signal sign -> Slide under!
    return {
      lanes: ['high_arch', 'high_arch', 'high_arch'],
      zOffset: 6.5,
      emberLane: pickLane(safeIdx),
      emberArc: false,
    };
  }
  if (rngValue < 0.84) {
    // Oncoming Express Train with headlights + low barrier + clear lane!
    const lanes: [RunnerObstacleKind | null, RunnerObstacleKind | null, RunnerObstacleKind | null] = [
      null,
      null,
      null,
    ];
    lanes[safeIdx] = 'train_moving';
    lanes[(safeIdx + 1) % 3] = 'low_barrier';
    const clearIdx = (safeIdx + 2) % 3;
    return { lanes, zOffset: 8.5, length: 12.0, emberLane: pickLane(clearIdx), emberArc: false };
  }
  if (rngValue < 0.93) {
    // Twin oncoming trains or ramp + moving train!
    const lanes: [RunnerObstacleKind | null, RunnerObstacleKind | null, RunnerObstacleKind | null] = [
      null,
      null,
      null,
    ];
    lanes[safeIdx] = 'train_ramp';
    lanes[(safeIdx + 1) % 3] = 'train_moving';
    return {
      lanes,
      zOffset: 4.5,
      length: 6.4,
      emberLane: pickLane(safeIdx),
      emberArc: false,
      spawnTrainBehindRamp: true,
    };
  }
  // Track repair chasm + parked train + open corridor
  const lanes: [RunnerObstacleKind | null, RunnerObstacleKind | null, RunnerObstacleKind | null] = [
    null,
    null,
    null,
  ];
  lanes[safeIdx] = 'low_barrier';
  lanes[(safeIdx + 1) % 3] = 'monolith';
  const clearLane = (safeIdx + 2) % 3;
  return { lanes, zOffset: 7, emberLane: pickLane(clearLane), emberArc: false };
}

function getDifficultyTier(distanceM: number): number {
  if (distanceM < 55) return 1;
  if (distanceM < 160) return 2;
  if (distanceM < 320) return 3;
  if (distanceM < 540) return 4;
  return 5;
}

function spawnNextSegment(state: RunnerState, allowObstacles: boolean): void {
  const seg = acquireSegment(state);
  if (!seg) return;

  const idx = state.segmentCounter++;
  const zStart = state.nextSegmentZ;
  state.nextSegmentZ += RUNNER_SEGMENT_LENGTH;

  seg.active = true;
  seg.index = idx;
  seg.zStart = zStart;
  seg.length = RUNNER_SEGMENT_LENGTH;
  seg.worldId = state.worldId;
  seg.hasLeftProp = true;
  seg.hasRightProp = true;
  const props = PROP_KINDS_BY_WORLD[state.worldId];
  seg.propKind = props[idx % props.length];
  seg.hasOverheadArch = idx % 3 === 1;
  seg.gapLanes = [false, false, false];
  seg.floorCrackSeed = idx * 31;

  if (!allowObstacles || state.safeCooldownSegments > 0) {
    if (state.safeCooldownSegments > 0) state.safeCooldownSegments -= 1;
    if (idx >= 2 && idx % 2 === 0) {
      const lane = (Math.floor(nextRng(state) * 3) - 1) as RunnerLane;
      spawnEmberLine(state, lane, zStart + 2.5, 5, 2.2, false, 0.9);
    }
    return;
  }

  const tier = getDifficultyTier(state.distanceM);
  const row = selectFairPatternRow(nextRng(state), nextRng(state), tier);
  if (!isPatternRowFair(row)) {
    return;
  }

  state.patternsSpawned += 1;
  const obsZ = zStart + row.zOffset;
  let openLane: RunnerLane | null = null;
  let spawnedTrainWithRamp = false;
  let rampLane: RunnerLane | null = null;

  for (let i = 0; i < 3; i++) {
    const kind = row.lanes[i];
    const lane = (i - 1) as RunnerLane;
    if (kind === null) {
      if (openLane === null) openLane = lane;
      continue;
    }
    if (kind === 'abyss_gap') {
      seg.gapLanes[i] = true;
    }
    spawnObstacle(state, kind, lane, obsZ, row.length);

    if (kind === 'train_ramp' && row.spawnTrainBehindRamp) {
      const rampLen = row.length ?? 6.4;
      const carLen = 11.4;
      const carZ = obsZ + rampLen * 0.5 + carLen * 0.5 - 0.1;
      spawnObstacle(state, 'monolith', lane, carZ, carLen);
      spawnedTrainWithRamp = true;
      rampLane = lane;
      // Coins climbing the ramp + running across the train roof!
      spawnEmberLine(state, lane, obsZ - rampLen * 0.35, 4, 1.55, false, 0.9, RUNNER_TRAIN_ROOF_Y + 0.85);
      spawnEmberLine(state, lane, carZ - carLen * 0.35, 5, 1.9, false, RUNNER_TRAIN_ROOF_Y + 0.85);
      maybeSpawnPowerup(state, lane, carZ + 1.5, RUNNER_TRAIN_ROOF_Y + 1.2);
      state.safeCooldownSegments = Math.max(state.safeCooldownSegments, 1);
    }
  }

  // Prevent back-to-back overlapping long parked/moving trains in the same segment
  const hasLongTrain = row.lanes.some((k) => k === 'monolith' || k === 'train_moving');
  if (hasLongTrain) {
    state.safeCooldownSegments = Math.max(state.safeCooldownSegments, 1);
  }

  if (!spawnedTrainWithRamp && row.emberLane !== null && row.emberLane !== undefined) {
    spawnEmberLine(
      state,
      row.emberLane,
      row.emberArc ? obsZ - 3.6 : zStart + 2.0,
      row.emberArc ? 5 : 4,
      row.emberArc ? 1.8 : 2.3,
      Boolean(row.emberArc),
      0.95,
    );
  } else if (spawnedTrainWithRamp && openLane !== null && openLane !== rampLane) {
    maybeSpawnPowerup(state, openLane, obsZ + 3.0, 1.25);
  }

  if (!spawnedTrainWithRamp && openLane !== null) {
    maybeSpawnPowerup(state, openLane, obsZ + 3.2, 1.25);
  }

  if (tier === 1 && nextRng(state) < 0.35) {
    state.safeCooldownSegments = Math.max(state.safeCooldownSegments, 1);
  }
}

export interface CreateRunnerOptions {
  seed?: number;
  skinId?: SkinId;
  boardId?: HoverboardId;
  bestScore?: number;
  bestDistanceM?: number;
  hoverboardsLeft?: number;
  availableKeys?: number;
  availableCoins?: number;
  enableRevivePrompt?: boolean;
  phase?: RunnerState['phase'];
  reducedEffects?: boolean;
}

export function createRunnerState(options: CreateRunnerOptions = {}): RunnerState {
  const seed = options.seed ?? 0x5ad07f1;
  const skinId = options.skinId ?? 'lantern_wanderer';
  const skin = SKIN_BY_ID[skinId];
  const baseSpeed = RUNNER_START_SPEED * (0.96 + skin.perk.speedMultiplier * 0.04);

  const state: RunnerState = {
    phase: options.phase ?? 'menu',
    seed,
    rngState: seed >>> 0,
    skinId,
    worldId: 'forest',
    worldIndex: 0,
    distanceZ: 0,
    distanceM: 0,
    speed: baseSpeed,
    baseSpeed,
    elapsedSec: 0,
    score: 0,
    scoreAccumulator: 0,
    bestScore: Math.max(0, Math.floor(options.bestScore ?? 0)),
    bestDistanceM: Math.max(0, Math.floor(options.bestDistanceM ?? 0)),
    embersCollected: 0,
    relicsCollected: 0,
    keysCollected: 0,
    comboCount: 0,
    comboTimer: 0,
    emberChainCount: 0,
    emberChainTimer: 0,
    maxMultiplier: 1,
    multiplier: 1,
    hoverboardsLeft: Math.max(0, Math.floor(options.hoverboardsLeft ?? 5)),
    enableRevivePrompt: Boolean(options.enableRevivePrompt),
    availableKeys: Math.max(0, Math.floor(options.availableKeys ?? 0)),
    availableCoins: Math.max(0, Math.floor(options.availableCoins ?? 0)),
    reviveCount: 0,
    reviveTimer: 0,
    trauma: 0,
    hitstopTimer: 0,
    speedLinesIntensity: 0,
    nextSegmentZ: -RUNNER_SEGMENT_LENGTH,
    segmentCounter: 0,
    nextEntityId: 1,
    patternsSpawned: 0,
    safeCooldownSegments: 3,
    jetpackCoinNextZ: 55,
    realmBannerTimer: 0,
    realmBannerWorldId: 'forest',
    lastDeathReason: 'barrier',
    frozenSummary: null,
    reducedEffects: Boolean(options.reducedEffects),
    player: {
      targetLane: 0,
      prevLane: 0,
      x: 0,
      vx: 0,
      y: 0,
      vy: 0,
      groundY: 0,
      onGround: true,
      coyoteTimer: RUNNER_COYOTE_TIME,
      jumpBufferTimer: 0,
      slideBufferTimer: 0,
      slideTimer: 0,
      rollAngle: 0,
      scaleX: 1,
      scaleY: 1,
      stridePhase: 0,
      invulnTimer: 0,
      hitFlashTimer: 0,
      stumbleTimer: 0,
      shadowProximity: 0.24,
      magnetTimer: 0,
      dashTimer: 0,
      hoverboardTimer: 0,
      hoverboardCooldown: 0,
      jetpackTimer: 0,
      sneakersTimer: 0,
      score2xTimer: 0,
      shieldActive: false,
      boardId: options.boardId ?? 'classic',
      deathTimer: 0,
      dead: false,
    },
    segments: Array.from({ length: SEG_POOL_SIZE }, makeEmptySegment),
    obstacles: Array.from({ length: OBS_POOL_SIZE }, makeEmptyObstacle),
    embers: Array.from({ length: EMBER_POOL_SIZE }, makeEmptyEmber),
    powerups: Array.from({ length: POWERUP_POOL_SIZE }, makeEmptyPowerup),
    particles: Array.from({ length: PARTICLE_POOL_SIZE }, makeEmptyParticle),
    events: [],
    queuedActions: [],
    menuTime: 0,
  };

  while (state.nextSegmentZ < RUNNER_VISIBLE_DISTANCE) {
    spawnNextSegment(state, false);
  }

  return state;
}

export function startRunnerRun(
  state: RunnerState,
  skinId?: SkinId,
  options?: {
    boardId?: HoverboardId;
    hoverboardsLeft?: number;
    availableKeys?: number;
    availableCoins?: number;
    enableRevivePrompt?: boolean;
  },
): void {
  const nextSkin = skinId ?? state.skinId;
  const fresh = createRunnerState({
    seed: (Date.now() ^ Math.floor(Math.random() * 0xfffff)) >>> 0,
    skinId: nextSkin,
    boardId: options?.boardId ?? state.player.boardId,
    bestScore: state.bestScore,
    bestDistanceM: state.bestDistanceM,
    hoverboardsLeft: options?.hoverboardsLeft ?? state.hoverboardsLeft,
    availableKeys: options?.availableKeys ?? state.availableKeys,
    availableCoins: options?.availableCoins ?? state.availableCoins,
    enableRevivePrompt: options?.enableRevivePrompt ?? state.enableRevivePrompt,
    phase: 'playing',
    reducedEffects: state.reducedEffects,
  });
  Object.assign(state, fresh);
  // Guard chase intro: Guard + Dog start visibly close for first 2.5s before dropping back!
  state.player.shadowProximity = 0.72;
  if (SKIN_BY_ID[nextSkin].perk.extraHearts > 0) {
    state.player.shieldActive = true;
  }
}

export function queueRunnerAction(state: RunnerState, action: RunnerAction): void {
  if (state.phase !== 'playing' || state.player.dead) return;
  if (state.queuedActions.length < 8) {
    state.queuedActions.push(action);
  }
}

function activateHoverboard(state: RunnerState): void {
  const p = state.player;
  if (p.hoverboardTimer > 0 || p.hoverboardCooldown > 0 || p.jetpackTimer > 0) return;
  if (state.hoverboardsLeft <= 0) return;
  state.hoverboardsLeft -= 1;
  p.hoverboardTimer = RUNNER_HOVERBOARD_DURATION;
  spawnRunnerParticles(state, p.x, p.y + 0.35, 0, 14, '#22D3EE', 5.2, 3.0, true);
  pushEvent(state, 'shield_activate', 1);
}

function consumeActions(state: RunnerState): void {
  const p = state.player;
  while (state.queuedActions.length > 0) {
    const action = state.queuedActions.shift()!;
    if (action === 'left') {
      if (p.targetLane > -1) {
        p.prevLane = p.targetLane;
        p.targetLane = (p.targetLane - 1) as RunnerLane;
        p.rollAngle = -0.26;
        pushEvent(state, 'footstep', 0.7);
      } else {
        p.rollAngle = -0.14;
      }
    } else if (action === 'right') {
      if (p.targetLane < 1) {
        p.prevLane = p.targetLane;
        p.targetLane = (p.targetLane + 1) as RunnerLane;
        p.rollAngle = 0.26;
        pushEvent(state, 'footstep', 0.7);
      } else {
        p.rollAngle = 0.14;
      }
    } else if (action === 'jump') {
      p.jumpBufferTimer = RUNNER_JUMP_BUFFER;
      p.slideBufferTimer = 0;
    } else if (action === 'slide') {
      p.slideBufferTimer = RUNNER_SLIDE_BUFFER;
      p.jumpBufferTimer = 0;
    } else if (action === 'hoverboard') {
      activateHoverboard(state);
    }
  }
}

export function getReviveCosts(reviveCount: number): { keyCost: number; coinCost: number } {
  const safeCount = Math.max(0, Math.floor(reviveCount));
  return {
    keyCost: Math.min(8, 1 << Math.min(3, safeCount)),
    coinCost: 150 * (safeCount + 1),
  };
}

export function reviveRunnerRun(state: RunnerState, method: 'key' | 'coins'): boolean {
  if (state.phase !== 'revive') return false;
  const { keyCost, coinCost } = getReviveCosts(state.reviveCount);
  if (method === 'key') {
    const totalKeys = state.availableKeys + state.keysCollected;
    if (totalKeys < keyCost) return false;
    const fromCollected = Math.min(state.keysCollected, keyCost);
    state.keysCollected -= fromCollected;
    state.availableKeys = Math.max(0, state.availableKeys - (keyCost - fromCollected));
  } else {
    const totalCoins = state.availableCoins + state.embersCollected;
    if (totalCoins < coinCost) return false;
    state.availableCoins = Math.max(0, state.availableCoins - coinCost);
  }

  // Blast clear any hazards in front of player and resume seamlessly!
  for (let i = 0; i < state.obstacles.length; i++) {
    const ob = state.obstacles[i];
    if (ob.active && ob.z > -6 && ob.z < 26) {
      if (ob.kind !== 'abyss_gap') {
        ob.active = false;
      } else {
        ob.hitResolved = true;
      }
    }
  }
  const p = state.player;
  p.dead = false;
  p.deathTimer = 0;
  p.y = 0;
  p.vy = 0;
  p.groundY = 0;
  p.onGround = true;
  p.slideTimer = 0;
  p.stumbleTimer = 0;
  p.shadowProximity = 0.22;
  p.invulnTimer = 2.2;
  p.hitFlashTimer = 0.2;
  state.reviveCount += 1;
  state.reviveTimer = 0;
  state.phase = 'playing';
  state.trauma = 0.5;
  spawnRunnerParticles(state, p.x, 1.2, 0.5, 22, '#38BDF8', 6.8, 4.5, true);
  spawnRunnerParticles(state, p.x, 1.2, 0.5, 16, '#FDE047', 6.2, 4.0, true);
  pushEvent(state, 'shield_activate', 1);
  return true;
}

export function declineRunnerRevive(state: RunnerState): void {
  if (state.phase !== 'revive') return;
  freezeGameOverSummary(state);
}

function triggerDeath(state: RunnerState, reason: RunnerRunSummary['deathReason']): void {
  const p = state.player;
  if (p.dead) return;
  p.dead = true;
  p.deathTimer = 0.45;
  p.hitFlashTimer = 0.2;
  state.hitstopTimer = 0.06;
  state.trauma = 0.95;
  state.lastDeathReason = reason;
  spawnRunnerParticles(state, p.x, p.y + 1.1, 0, 22, '#FB7185', 6.5, 4.5, true);
  spawnRunnerParticles(state, p.x, p.y + 0.9, 0, 14, '#A78BFA', 5.0, 3.0, true);
  pushEvent(state, 'ground_slam', 1);
  pushEvent(state, 'shadow_spawn', 1);
}

function freezeGameOverSummary(state: RunnerState): void {
  const isNewBestScore = state.score > state.bestScore;
  const isNewBestDistance = state.distanceM > state.bestDistanceM;
  const bestScore = Math.max(state.bestScore, state.score);
  const bestDistanceM = Math.max(state.bestDistanceM, state.distanceM);
  state.bestScore = bestScore;
  state.bestDistanceM = bestDistanceM;
  const coinsEarned = Math.max(
    1,
    Math.floor(state.embersCollected * 0.65 + state.relicsCollected * 8 + state.distanceM * 0.12),
  );
  state.frozenSummary = {
    score: state.score,
    bestScore,
    isNewBestScore,
    distanceM: state.distanceM,
    bestDistanceM,
    isNewBestDistance,
    embersCollected: state.embersCollected,
    relicsCollected: state.relicsCollected,
    keysCollected: state.keysCollected,
    coinsEarned,
    maxMultiplier: state.maxMultiplier,
    realmReached: state.worldId,
    durationSec: Math.round(state.elapsedSec),
    deathReason: state.lastDeathReason,
  };
  state.phase = 'gameover';
}

function clearObstaclesInShockwave(state: RunnerState, minZ = -4, maxZ = 15): void {
  for (let i = 0; i < state.obstacles.length; i++) {
    const o = state.obstacles[i];
    if (o.active && o.z >= minZ && o.z <= maxZ && o.kind !== 'abyss_gap') {
      o.active = false;
      spawnRunnerParticles(state, laneToX(o.lane), 1.2, o.z, 8, '#38BDF8', 5.5, 3.6, true);
    }
  }
}

function handleObstacleImpact(state: RunnerState, ob: RunnerObstacle): void {
  const p = state.player;
  ob.hitResolved = true;

  if (p.dashTimer > 0 || p.jetpackTimer > 0) {
    ob.active = false;
    state.score += 40 * state.multiplier;
    state.trauma = Math.max(state.trauma, 0.35);
    spawnRunnerParticles(state, laneToX(ob.lane), 1.0, ob.z, 14, '#38BDF8', 6.5, 4.5, true);
    pushEvent(state, 'breakable_smash', 1);
    return;
  }

  if (p.invulnTimer > 0) return;

  // Hoverboard absorbs 1 crash & blasts nearby obstacles away!
  if (p.hoverboardTimer > 0) {
    p.hoverboardTimer = 0;
    p.hoverboardCooldown = 1.6;
    p.invulnTimer = 1.5;
    p.hitFlashTimer = 0.16;
    state.hitstopTimer = 0.05;
    state.trauma = 0.7;
    if (ob.kind !== 'abyss_gap') ob.active = false;
    clearObstaclesInShockwave(state, -4, 16);
    spawnRunnerParticles(state, p.x, p.y + 1.0, 0.5, 22, '#22D3EE', 6.5, 4.5, true);
    pushEvent(state, 'shield_break', 1);
    pushEvent(state, 'breakable_smash', 1);
    return;
  }

  if (p.shieldActive) {
    p.shieldActive = false;
    p.invulnTimer = 1.25;
    p.hitFlashTimer = 0.16;
    state.hitstopTimer = 0.05;
    state.trauma = 0.65;
    if (ob.kind !== 'abyss_gap') ob.active = false;
    spawnRunnerParticles(state, p.x, p.y + 1.2, 0.5, 20, '#FBBF24', 6.0, 4.2, true);
    pushEvent(state, 'shield_break', 1);
    return;
  }

  const reasonMap: Record<RunnerObstacleKind, RunnerRunSummary['deathReason']> = {
    low_barrier: 'barrier',
    high_arch: 'arch',
    monolith: 'monolith',
    train_moving: 'train',
    train_ramp: 'barrier',
    abyss_gap: 'gap',
    wraith_saw: 'saw',
  };

  if (
    ob.kind === 'abyss_gap' ||
    ob.kind === 'monolith' ||
    ob.kind === 'train_moving' ||
    p.stumbleTimer > 0
  ) {
    triggerDeath(
      state,
      p.stumbleTimer > 0 && ob.kind !== 'abyss_gap' ? 'shadow' : reasonMap[ob.kind],
    );
    return;
  }

  triggerStumble(state);
}

function triggerStumble(state: RunnerState): void {
  const p = state.player;
  p.stumbleTimer = 5.5;
  p.invulnTimer = 0.9;
  p.hitFlashTimer = 0.18;
  p.shadowProximity = 0.86;
  state.hitstopTimer = 0.04;
  state.trauma = 0.58;
  state.comboCount = 0;
  state.comboTimer = 0;
  state.multiplier = p.score2xTimer > 0 ? 2 : 1;
  state.speed = Math.max(state.baseSpeed * 0.85, state.speed * 0.86);
  spawnRunnerParticles(state, p.x, p.y + 1.0, 0.4, 14, '#FB7185', 5.0, 3.8, true);
  pushEvent(state, 'enemy_hit', 1);
  pushEvent(state, 'shadow_warn', 1);
}

function computeSupportingSurfaceY(state: RunnerState, x: number, y: number, vy: number): number {
  let highest = 0;
  for (let i = 0; i < state.obstacles.length; i++) {
    const ob = state.obstacles[i];
    if (!ob.active || ob.roofY <= 0) continue;
    const obMinZ = ob.z - ob.length * 0.5 - 0.35;
    const obMaxZ = ob.z + ob.length * 0.5 + 0.35;
    if (obMinZ > 0 || obMaxZ < 0) continue;
    const laneCenterX = laneToX(ob.lane);
    if (Math.abs(x - laneCenterX) > ob.halfWidth + 0.28) continue;

    if (ob.isRamp) {
      const t = clamp((0 - (ob.z - ob.length * 0.5)) / Math.max(0.1, ob.length), 0, 1);
      const rampY = ob.roofY * t;
      if (y <= rampY + 0.65) {
        if (rampY > highest) highest = rampY;
      }
    } else if (y >= ob.roofY - 0.58 && vy <= 2.5) {
      if (ob.roofY > highest) highest = ob.roofY;
    }
  }
  return highest;
}

function recyclePassedObjects(state: RunnerState): void {
  const minZ = -RUNNER_RECYCLE_BEHIND_Z;
  for (let i = 0; i < state.segments.length; i++) {
    const s = state.segments[i];
    if (s.active && s.zStart + s.length < minZ) {
      s.active = false;
    }
  }
  for (let i = 0; i < state.obstacles.length; i++) {
    const o = state.obstacles[i];
    if (o.active && o.z + o.length * 0.5 < minZ) {
      o.active = false;
    }
  }
  for (let i = 0; i < state.embers.length; i++) {
    const e = state.embers[i];
    if (e.active && (e.collected || e.z < minZ)) {
      e.active = false;
    }
  }
  for (let i = 0; i < state.powerups.length; i++) {
    const pu = state.powerups[i];
    if (pu.active && (pu.collected || pu.z < minZ)) {
      pu.active = false;
    }
  }
}

export function stepRunner(state: RunnerState, rawDt: number): void {
  state.events.length = 0;
  const dt = Math.max(0, Math.min(0.05, Number.isFinite(rawDt) ? rawDt : 1 / 60));

  state.trauma = Math.max(0, state.trauma - dt * 2.4);

  // Ambient live-world run during Menu (invulnerable, scenic)
  if (state.phase === 'menu') {
    state.menuTime += dt;
    const cruiseSpeed = 16;
    state.distanceZ += cruiseSpeed * dt;
    state.player.stridePhase += cruiseSpeed * dt * 0.68;
    state.player.x = Math.sin(state.menuTime * 0.6) * 0.25;
    state.player.rollAngle = Math.cos(state.menuTime * 0.6) * 0.04;
    for (let i = 0; i < state.segments.length; i++) {
      if (state.segments[i].active) state.segments[i].zStart -= cruiseSpeed * dt;
    }
    for (let i = 0; i < state.embers.length; i++) {
      if (state.embers[i].active) {
        state.embers[i].z -= cruiseSpeed * dt;
        state.embers[i].animPhase += dt * 4.5;
      }
    }
    state.nextSegmentZ -= cruiseSpeed * dt;
    recyclePassedObjects(state);
    while (state.nextSegmentZ < RUNNER_VISIBLE_DISTANCE) {
      spawnNextSegment(state, false);
    }
    return;
  }

  // Save Me revive countdown
  if (state.phase === 'revive') {
    state.reviveTimer = Math.max(0, state.reviveTimer - dt);
    stepParticles(state, dt, 3);
    if (state.reviveTimer <= 0) {
      freezeGameOverSummary(state);
    }
    return;
  }

  if (state.phase !== 'playing') return;

  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return;
  }

  const p = state.player;

  if (p.dead) {
    p.deathTimer -= dt;
    p.hitFlashTimer = Math.max(0, p.hitFlashTimer - dt);
    p.shadowProximity = Math.min(1, p.shadowProximity + dt * 2.6);
    stepParticles(state, dt, 6);
    if (p.deathTimer <= 0) {
      const { keyCost, coinCost } = getReviveCosts(state.reviveCount);
      const canRevive =
        state.enableRevivePrompt &&
        (state.availableKeys + state.keysCollected >= keyCost ||
          state.availableCoins + state.embersCollected >= coinCost);
      if (canRevive) {
        state.phase = 'revive';
        state.reviveTimer = RUNNER_REVIVE_COUNTDOWN;
      } else {
        freezeGameOverSummary(state);
      }
    }
    return;
  }

  state.elapsedSec += dt;

  // Tick powerup & status timers
  p.invulnTimer = Math.max(0, p.invulnTimer - dt);
  p.hitFlashTimer = Math.max(0, p.hitFlashTimer - dt);
  p.magnetTimer = Math.max(0, p.magnetTimer - dt);
  p.dashTimer = Math.max(0, p.dashTimer - dt);
  p.hoverboardTimer = Math.max(0, p.hoverboardTimer - dt);
  p.hoverboardCooldown = Math.max(0, p.hoverboardCooldown - dt);
  p.sneakersTimer = Math.max(0, p.sneakersTimer - dt);
  p.score2xTimer = Math.max(0, p.score2xTimer - dt);

  const wasJetpack = p.jetpackTimer > 0;
  if (p.jetpackTimer > 0) {
    p.jetpackTimer = Math.max(0, p.jetpackTimer - dt);
    if (wasJetpack && p.jetpackTimer === 0) {
      p.invulnTimer = Math.max(p.invulnTimer, 1.4);
    }
  }

  if (p.stumbleTimer > 0) {
    p.stumbleTimer = Math.max(0, p.stumbleTimer - dt);
  }
  if (state.comboTimer > 0) {
    state.comboTimer = Math.max(0, state.comboTimer - dt);
    if (state.comboTimer === 0) {
      state.comboCount = 0;
    }
  }
  const baseMult = 1 + Math.floor(state.comboCount / 10);
  state.multiplier = Math.min(10, baseMult * (p.score2xTimer > 0 ? 2 : 1));
  if (state.multiplier > state.maxMultiplier) {
    state.maxMultiplier = state.multiplier;
  }

  if (state.emberChainTimer > 0) {
    state.emberChainTimer = Math.max(0, state.emberChainTimer - dt);
    if (state.emberChainTimer === 0) state.emberChainCount = 0;
  }
  if (state.realmBannerTimer > 0) {
    state.realmBannerTimer = Math.max(0, state.realmBannerTimer - dt);
  }

  // Smooth Guard + Dog pursuer proximity (closes in on start & after stumble!)
  const introChase = state.elapsedSec < 2.2 ? 0.56 : 0.14;
  const targetProx = p.stumbleTimer > 0 ? 0.8 + Math.sin(state.elapsedSec * 9) * 0.06 : introChase;
  p.shadowProximity += (targetProx - p.shadowProximity) * (1 - Math.exp(-3.8 * dt));

  // Speed progression
  const skinSpeedMult = SKIN_BY_ID[state.skinId].perk.speedMultiplier;
  const targetCruiseSpeed = clamp(
    (RUNNER_START_SPEED + state.elapsedSec * RUNNER_SPEED_ACCEL) * skinSpeedMult,
    RUNNER_START_SPEED * 0.9,
    RUNNER_MAX_SPEED,
  );
  const targetSpeed =
    p.jetpackTimer > 0
      ? targetCruiseSpeed + 18
      : p.dashTimer > 0
        ? targetCruiseSpeed + RUNNER_DASH_SPEED_BONUS
        : targetCruiseSpeed;
  state.speed += (targetSpeed - state.speed) * (1 - Math.exp(-5.0 * dt));
  state.speedLinesIntensity = clamp(
    (state.speed - 32) / 26 + (p.dashTimer > 0 || p.jetpackTimer > 0 ? 0.72 : 0),
    0,
    1,
  );

  // Consume swipe/keyboard inputs
  consumeActions(state);

  // Lateral lane spring-damped transition
  const targetX = clamp(laneToX(p.targetLane), -RUNNER_LANE_WIDTH, RUNNER_LANE_WIDTH);
  const xLerp = 1 - Math.exp(-18.5 * dt);
  const prevX = p.x;
  let nextX = p.x + (targetX - p.x) * xLerp;
  if (Math.abs(targetX - nextX) < 0.002) {
    nextX = targetX;
  }
  p.x = clamp(nextX, -RUNNER_LANE_WIDTH, RUNNER_LANE_WIDTH);
  p.vx = dt > 0 ? (p.x - prevX) / dt : 0;
  p.rollAngle += (clamp(p.vx * 0.022, -0.32, 0.32) - p.rollAngle) * (1 - Math.exp(-14 * dt));

  // Support ground height (0 on tracks, up to 2.85 on train roof / ramp!)
  const supportY = computeSupportingSurfaceY(state, p.x, p.y, p.vy);
  const prevGroundY = p.groundY;
  p.groundY = supportY;

  // Jetpack flight overrides vertical gravity
  if (p.jetpackTimer > 0) {
    p.y += (RUNNER_JETPACK_ALTITUDE - p.y) * (1 - Math.exp(-7.5 * dt));
    p.vy = 0;
    p.onGround = false;
    p.slideTimer = 0;
    p.jumpBufferTimer = 0;
    p.slideBufferTimer = 0;
    if (!state.reducedEffects && Math.floor(state.elapsedSec * 45) % 2 === 0) {
      spawnRunnerParticles(state, p.x - 0.16, p.y + 0.5, -0.2, 1, '#FB923C', 1.2, -2.5, true);
      spawnRunnerParticles(state, p.x + 0.16, p.y + 0.5, -0.2, 1, '#FDE047', 1.2, -2.5, true);
    }
  } else {
    // Stepping off end of train roof drops player into air cleanly
    if (p.onGround && p.y > supportY + 0.35) {
      p.onGround = false;
    } else if (p.onGround && supportY >= prevGroundY && Math.abs(p.y - supportY) <= 0.65) {
      // Smoothly ride up a sloped train ramp
      p.y = supportY;
    }

    p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
    p.slideBufferTimer = Math.max(0, p.slideBufferTimer - dt);
    if (p.onGround) {
      p.coyoteTimer = RUNNER_COYOTE_TIME;
    } else {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }

    let didJumpThisStep = false;
    if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
      p.vy = p.sneakersTimer > 0 ? RUNNER_SNEAKERS_JUMP_VELOCITY : RUNNER_JUMP_VELOCITY;
      p.onGround = false;
      p.coyoteTimer = 0;
      p.jumpBufferTimer = 0;
      p.slideBufferTimer = 0;
      p.slideTimer = 0;
      p.scaleX = 0.8;
      p.scaleY = 1.24;
      didJumpThisStep = true;
      spawnRunnerParticles(
        state,
        p.x,
        p.y + 0.1,
        0,
        7,
        p.sneakersTimer > 0 ? '#22D3EE' : '#CBD5E1',
        2.8,
        2.2,
        p.sneakersTimer > 0,
      );
      const jumpPitch = computeJumpPitchMultiplier(state.speed * 10, 400, state.comboCount);
      pushEvent(state, 'jump', 1, jumpPitch);
    }

    if (!didJumpThisStep && p.slideBufferTimer > 0) {
      if (p.onGround) {
        p.slideTimer = RUNNER_SLIDE_DURATION;
        p.slideBufferTimer = 0;
        p.jumpBufferTimer = 0;
        p.scaleX = 1.26;
        p.scaleY = 0.62;
        spawnRunnerParticles(state, p.x, p.y + 0.15, 0, 6, '#A78BFA', 2.6, 1.5, true);
        pushEvent(state, 'slide', 1);
      } else if (p.vy > RUNNER_FAST_FALL_VELOCITY) {
        p.vy = RUNNER_FAST_FALL_VELOCITY;
        p.jumpBufferTimer = 0;
        p.slideBufferTimer = RUNNER_SLIDE_BUFFER;
      }
    }

    if (p.slideTimer > 0) {
      p.slideTimer = Math.max(0, p.slideTimer - dt);
    }

    if (!p.onGround) {
      const gravMult = p.vy < 0 ? 1.18 : 1.0;
      p.vy -= RUNNER_GRAVITY * gravMult * dt;
      p.y += p.vy * dt;
      const landFloor = computeSupportingSurfaceY(state, p.x, p.y, p.vy);
      if (p.y <= landFloor) {
        p.y = landFloor;
        p.vy = 0;
        p.groundY = landFloor;
        p.onGround = true;
        p.scaleX = 1.22;
        p.scaleY = 0.78;
        spawnRunnerParticles(state, p.x, p.y + 0.08, 0, 6, '#94A3B8', 2.4, 1.2, false);
        pushEvent(state, 'land', 0.85);
      }
    }
  }

  // Hoverboard trail sparks
  if (p.hoverboardTimer > 0 && !state.reducedEffects && Math.floor(state.elapsedSec * 36) % 2 === 0) {
    spawnRunnerParticles(state, p.x, p.y + 0.16, -0.35, 1, '#22D3EE', 1.4, 1.0, true);
  }

  const scaleDamp = 1 - Math.exp(-15 * dt);
  p.scaleX += (1 - p.scaleX) * scaleDamp;
  p.scaleY += (1 - p.scaleY) * scaleDamp;

  // Advance track forward relative to player
  const dz = state.speed * dt;
  state.distanceZ += dz;
  const newDistM = Math.floor(state.distanceZ / RUNNER_UNITS_PER_METER);
  if (newDistM > state.distanceM) {
    state.distanceM = newDistM;
  }
  state.scoreAccumulator += dz * 0.52 * state.multiplier;
  if (state.scoreAccumulator >= 1) {
    const whole = Math.floor(state.scoreAccumulator);
    state.score += whole;
    state.scoreAccumulator -= whole;
  }
  p.stridePhase += dz * 0.72;

  // Spawn sky coin streaks while Jetpack is active!
  if (p.jetpackTimer > 0.5) {
    state.jetpackCoinNextZ -= dz;
    if (state.jetpackCoinNextZ <= 72) {
      const skyLane = (Math.floor(nextRng(state) * 3) - 1) as RunnerLane;
      spawnEmberLine(state, skyLane, 88, 6, 2.2, false, RUNNER_JETPACK_ALTITUDE);
      state.jetpackCoinNextZ = 104;
    }
  } else {
    state.jetpackCoinNextZ = 55;
  }

  // Zone / Realm progression
  const targetWorldIdx = Math.floor(state.distanceM / RUNNER_REALM_DISTANCE_M) % REALM_ORDER.length;
  if (targetWorldIdx !== state.worldIndex) {
    state.worldIndex = targetWorldIdx;
    state.worldId = REALM_ORDER[targetWorldIdx];
    state.realmBannerWorldId = state.worldId;
    state.realmBannerTimer = 2.6;
    pushEvent(state, 'wave_clear', 0.85);
  }

  // Move pooled segments & entities
  state.nextSegmentZ -= dz;
  for (let i = 0; i < state.segments.length; i++) {
    if (state.segments[i].active) state.segments[i].zStart -= dz;
  }

  const playerBottom = p.y;
  const playerTop = p.y + (p.slideTimer > 0 ? RUNNER_PLAYER_SLIDE_HEIGHT : RUNNER_PLAYER_HEIGHT);

  for (let i = 0; i < state.obstacles.length; i++) {
    const ob = state.obstacles[i];
    if (!ob.active) continue;
    ob.z -= dz + ob.velocityZ * dt;
    ob.animPhase += dt * (ob.kind === 'wraith_saw' ? 9.5 : 3.2);
    ob.telegraph = clamp(1 - ob.z / 38, 0, 1);

    if (ob.hitResolved) continue;

    // Ramps never deal damage — they safely lift the player onto train roofs!
    if (ob.isRamp) continue;

    const obMinZ = ob.z - ob.length * 0.5;
    const obMaxZ = ob.z + ob.length * 0.5;
    const zOverlap = obMaxZ >= -RUNNER_PLAYER_HALF_DEPTH && obMinZ <= RUNNER_PLAYER_HALF_DEPTH;
    if (!zOverlap) continue;

    const laneCenterX = laneToX(ob.lane);
    const xOverlap = Math.abs(p.x - laneCenterX) < ob.halfWidth + RUNNER_PLAYER_HALF_WIDTH * 0.65;
    if (!xOverlap) continue;

    if (ob.kind === 'abyss_gap') {
      if (p.y <= 0.14 && p.dashTimer <= 0 && p.jetpackTimer <= 0) {
        handleObstacleImpact(state, ob);
      }
      continue;
    }

    const obBottom = ob.bottomY;
    const obTop = ob.bottomY + ob.height;

    // Standing cleanly on top of a train roof is safe!
    if (ob.roofY > 0 && p.y >= ob.roofY - 0.45) {
      continue;
    }

    const yOverlap = playerTop > obBottom + 0.08 && playerBottom < obTop - 0.1;
    if (!yOverlap) continue;

    // Subway Surfers side-swipe graze: swiping sideways into a train body bounces back + stumbles instead of instant death!
    const isTrain = ob.kind === 'monolith' || ob.kind === 'train_moving';
    const isSideGraze =
      isTrain &&
      ob.roofY > 0 &&
      obMinZ < -0.85 &&
      p.prevLane !== ob.lane &&
      Math.abs(p.vx) > 2.2;

    if (isSideGraze && p.hoverboardTimer <= 0 && !p.shieldActive && p.invulnTimer <= 0) {
      p.targetLane = p.prevLane;
      p.x = laneToX(p.prevLane) * 0.55 + p.x * 0.45;
      if (p.stumbleTimer > 0) {
        handleObstacleImpact(state, ob);
      } else {
        triggerStumble(state);
      }
      continue;
    }

    handleObstacleImpact(state, ob);
  }

  // Coin / Key collection + magnet pull
  const skinMagnet = SKIN_BY_ID[state.skinId].perk.coinMagnetRadius / 30;
  const magnetRange = p.magnetTimer > 0 ? 22 : 1.75 * skinMagnet;
  for (let i = 0; i < state.embers.length; i++) {
    const em = state.embers[i];
    if (!em.active || em.collected) continue;
    em.z -= dz;
    em.animPhase += dt * 5.2;

    const dzEm = em.z;
    const dxEm = p.x - em.x;
    const dyEm = p.y + 0.9 - em.y;

    if (p.magnetTimer > 0 && em.z > -2 && em.z < magnetRange) {
      const pull = 1 - Math.exp(-15 * dt);
      em.x += dxEm * pull;
      em.y += dyEm * pull;
      em.z -= dzEm * pull * 0.35;
    }

    const collectRadius = p.magnetTimer > 0 ? 1.65 : p.sneakersTimer > 0 ? 1.45 : 1.28;
    if (
      Math.abs(em.z) <= collectRadius &&
      Math.abs(p.x - em.x) <= collectRadius &&
      Math.abs(p.y + 0.9 - em.y) <= collectRadius + 0.55
    ) {
      em.collected = true;
      state.embersCollected += 1;
      if (em.isKey) state.keysCollected += 1;
      else if (em.isRelic) state.relicsCollected += 1;
      state.emberChainCount = Math.min(20, state.emberChainCount + 1);
      state.emberChainTimer = 1.6;
      state.comboCount += 1;
      state.comboTimer = 3.2;
      const baseMultNow = 1 + Math.floor(state.comboCount / 10);
      state.multiplier = Math.min(10, baseMultNow * (p.score2xTimer > 0 ? 2 : 1));
      if (state.multiplier > state.maxMultiplier) {
        state.maxMultiplier = state.multiplier;
      }
      const pts = (em.isKey ? 200 : em.isRelic ? 120 : 20) * state.multiplier;
      state.score += pts;

      spawnRunnerParticles(
        state,
        em.x,
        em.y,
        Math.max(0, em.z),
        em.isKey || em.isRelic ? 12 : 5,
        em.isKey ? '#22D3EE' : em.isRelic ? '#38BDF8' : '#FDE047',
        3.2,
        2.5,
        true,
      );
      const chainIntensity = clamp(1 + (state.emberChainCount - 1) * 0.045, 1, 1.45);
      const coinPitch = computeCoinPitchMultiplier(
        state.comboCount,
        chainIntensity,
        state.speed * 10,
        400,
      );
      if (em.isKey) {
        pushEvent(state, 'key', 1);
      } else if (em.isRelic) {
        pushEvent(state, 'gem', 1);
      } else {
        pushEvent(state, 'coin', chainIntensity, coinPitch);
      }
    }
  }

  // Power-ups collection
  for (let i = 0; i < state.powerups.length; i++) {
    const pu = state.powerups[i];
    if (!pu.active || pu.collected) continue;
    pu.z -= dz;
    pu.animPhase += dt * 4.0;
    const pux = laneToX(pu.lane);
    if (
      Math.abs(pu.z) <= 1.45 &&
      Math.abs(p.x - pux) <= 1.4 &&
      Math.abs(p.y + 0.9 - pu.y) <= 1.9
    ) {
      pu.collected = true;
      if (pu.kind === 'magnet') {
        p.magnetTimer = RUNNER_MAGNET_DURATION;
        spawnRunnerParticles(state, pux, pu.y, 0, 14, '#FB923C', 4.5, 3.2, true);
        pushEvent(state, 'secret', 1);
      } else if (pu.kind === 'shield') {
        p.shieldActive = true;
        spawnRunnerParticles(state, pux, pu.y, 0, 14, '#FBBF24', 4.5, 3.2, true);
        pushEvent(state, 'shield_activate', 1);
      } else if (pu.kind === 'hoverboard') {
        state.hoverboardsLeft += 1;
        p.hoverboardTimer = RUNNER_HOVERBOARD_DURATION;
        spawnRunnerParticles(state, pux, pu.y, 0, 16, '#22D3EE', 5.2, 3.4, true);
        pushEvent(state, 'shield_activate', 1);
      } else if (pu.kind === 'jetpack') {
        p.jetpackTimer = RUNNER_JETPACK_DURATION;
        p.invulnTimer = Math.max(p.invulnTimer, RUNNER_JETPACK_DURATION + 1.0);
        state.jetpackCoinNextZ = 48;
        state.trauma = Math.max(state.trauma, 0.3);
        spawnRunnerParticles(state, pux, pu.y, 0, 20, '#F97316', 5.8, 3.8, true);
        pushEvent(state, 'dash', 1);
      } else if (pu.kind === 'sneakers') {
        p.sneakersTimer = RUNNER_SNEAKERS_DURATION;
        spawnRunnerParticles(state, pux, pu.y, 0, 14, '#4ADE80', 4.5, 3.2, true);
        pushEvent(state, 'spring_pad', 1);
      } else if (pu.kind === 'multiplier') {
        p.score2xTimer = RUNNER_SCORE2X_DURATION;
        spawnRunnerParticles(state, pux, pu.y, 0, 16, '#F472B6', 4.8, 3.2, true);
        pushEvent(state, 'wave_clear', 1);
      } else {
        p.dashTimer = RUNNER_DASH_DURATION;
        p.invulnTimer = Math.max(p.invulnTimer, RUNNER_DASH_DURATION + 0.5);
        state.trauma = Math.max(state.trauma, 0.35);
        spawnRunnerParticles(state, pux, pu.y, 0, 18, '#38BDF8', 5.8, 3.5, true);
        pushEvent(state, 'dash', 1);
      }
    }
  }

  stepParticles(state, dt, state.speed * 0.45);
  recyclePassedObjects(state);

  while (state.nextSegmentZ < RUNNER_VISIBLE_DISTANCE) {
    spawnNextSegment(state, true);
  }
}

function stepParticles(state: RunnerState, dt: number, dragZ: number): void {
  for (let i = 0; i < state.particles.length; i++) {
    const pt = state.particles[i];
    if (!pt.active) continue;
    pt.life -= dt;
    if (pt.life <= 0) {
      pt.active = false;
      continue;
    }
    pt.vy -= 14 * dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.z += (pt.vz - dragZ) * dt;
    if (pt.y < 0.05) {
      pt.y = 0.05;
      pt.vy *= -0.35;
    }
  }
}

export function getRunnerHudSnapshot(state: RunnerState): RunnerHudSnapshot {
  const zone = SUBWAY_ZONE_NAMES[state.worldId] ?? SUBWAY_ZONE_NAMES.forest;
  const { keyCost, coinCost } = getReviveCosts(state.reviveCount);
  return {
    phase: state.phase,
    score: Math.floor(state.score),
    bestScore: Math.max(state.bestScore, Math.floor(state.score)),
    distanceM: state.distanceM,
    embers: state.embersCollected,
    relics: state.relicsCollected,
    keysCollected: state.keysCollected,
    multiplier: state.multiplier,
    speedKmh: Math.round(state.speed * 1.65),
    worldId: state.worldId,
    worldName: zone.en,
    shieldActive: state.player.shieldActive,
    magnetRatio: clamp(state.player.magnetTimer / RUNNER_MAGNET_DURATION, 0, 1),
    dashRatio: clamp(state.player.dashTimer / RUNNER_DASH_DURATION, 0, 1),
    hoverboardRatio: clamp(state.player.hoverboardTimer / RUNNER_HOVERBOARD_DURATION, 0, 1),
    jetpackRatio: clamp(state.player.jetpackTimer / RUNNER_JETPACK_DURATION, 0, 1),
    sneakersRatio: clamp(state.player.sneakersTimer / RUNNER_SNEAKERS_DURATION, 0, 1),
    score2xRatio: clamp(state.player.score2xTimer / RUNNER_SCORE2X_DURATION, 0, 1),
    hoverboardsLeft: state.hoverboardsLeft,
    boardId: state.player.boardId,
    onTrainRoof: state.player.groundY > 0.5,
    shadowDanger: clamp(state.player.shadowProximity, 0, 1),
    reviveTimer: state.reviveTimer,
    reviveKeyCost: keyCost,
    reviveCoinCost: coinCost,
    elapsedSec: Math.floor(state.elapsedSec),
    skinId: state.skinId,
  };
}

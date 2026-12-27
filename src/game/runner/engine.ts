import { computeCoinPitchMultiplier, computeJumpPitchMultiplier } from '../audio';
import { SKIN_BY_ID, WORLDS, WORLD_BY_ID } from '../constants';
import type { GameEventType, SkinId, WorldId } from '../types';
import type {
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

// Core spatial constants (world units ~= meters * 10)
export const RUNNER_LANE_WIDTH = 2.6;
export const RUNNER_LANES: readonly RunnerLane[] = [-1, 0, 1] as const;
export const RUNNER_SEGMENT_LENGTH = 14;
export const RUNNER_VISIBLE_DISTANCE = 158;
export const RUNNER_RECYCLE_BEHIND_Z = 22;

// Player physics
export const RUNNER_START_SPEED = 24;
export const RUNNER_MAX_SPEED = 50;
export const RUNNER_SPEED_ACCEL = 0.28; // units/sec gained per second
export const RUNNER_GRAVITY = 56;
export const RUNNER_JUMP_VELOCITY = 17.8;
export const RUNNER_FAST_FALL_VELOCITY = -34;
export const RUNNER_SLIDE_DURATION = 0.68;
export const RUNNER_JUMP_BUFFER = 0.14;
export const RUNNER_SLIDE_BUFFER = 0.14;
export const RUNNER_COYOTE_TIME = 0.1;
export const RUNNER_PLAYER_HEIGHT = 1.9;
export const RUNNER_PLAYER_SLIDE_HEIGHT = 0.85;
export const RUNNER_PLAYER_HALF_WIDTH = 0.56;
export const RUNNER_PLAYER_HALF_DEPTH = 0.45;
export const RUNNER_UNITS_PER_METER = 2.4;

// Power-up durations
export const RUNNER_MAGNET_DURATION = 9.0;
export const RUNNER_DASH_DURATION = 2.6;
export const RUNNER_DASH_SPEED_BONUS = 20;
export const RUNNER_REALM_DISTANCE_M = 280;

// Fixed object-pool capacities (zero runtime allocations during gameplay)
export const SEG_POOL_SIZE = 18;
export const OBS_POOL_SIZE = 44;
export const EMBER_POOL_SIZE = 72;
export const POWERUP_POOL_SIZE = 8;
export const PARTICLE_POOL_SIZE = 96;

const PROP_KINDS_BY_WORLD: Record<WorldId, readonly RunnerPropKind[]> = {
  forest: ['tree', 'lantern_post', 'pillar'],
  city: ['pillar', 'banner', 'lantern_post'],
  underground: ['obelisk', 'lantern_post', 'pillar'],
  castle: ['banner', 'pillar', 'arch_frame'],
  shadow: ['obelisk', 'banner', 'arch_frame'],
};

const REALM_ORDER: readonly WorldId[] = ['forest', 'city', 'underground', 'castle', 'shadow'] as const;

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
  // Every obstacle except monolith can be cleared by jump/slide; null is fully open
  return kind !== 'monolith';
}

/**
 * Validates that a spawned obstacle row ALWAYS leaves a fair, reachable escape route:
 * - Either at least one lane is completely empty (null), OR
 * - At least one lane is a jumpable low_barrier / gap or slideable high_arch.
 * Never spawns 3 impassable monoliths simultaneously.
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
    propKind: 'tree',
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

  switch (kind) {
    case 'low_barrier':
      ob.length = lengthOverride ?? 1.25;
      ob.bottomY = 0;
      ob.height = 1.18;
      break;
    case 'high_arch':
      ob.length = lengthOverride ?? 1.45;
      ob.bottomY = 1.08; // player must slide (height 0.85) under it
      ob.height = 2.8;
      break;
    case 'monolith':
      ob.length = lengthOverride ?? 6.2;
      ob.bottomY = 0;
      ob.height = 3.25;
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
): void {
  for (let i = 0; i < count; i++) {
    const em = acquireEmber(state);
    if (!em) return;
    const t = count <= 1 ? 0.5 : i / (count - 1);
    const arcY = arc ? 1.0 + Math.sin(t * Math.PI) * 2.1 : 1.0;
    em.active = true;
    em.id = state.nextEntityId++;
    em.lane = lane;
    em.x = laneToX(lane);
    em.y = arcY;
    em.z = startZ + i * spacing;
    em.collected = false;
    em.isRelic = count >= 5 && i === Math.floor(count / 2) && nextRng(state) < 0.22;
    em.animPhase = i * 0.45;
  }
}

function maybeSpawnPowerup(state: RunnerState, lane: RunnerLane, z: number): void {
  if (state.patternsSpawned < 3) return;
  if (nextRng(state) > 0.11) return;
  const pu = acquirePowerup(state);
  if (!pu) return;
  const roll = nextRng(state);
  const kind: RunnerPowerupKind =
    roll < 0.42 ? 'magnet' : roll < 0.78 ? 'shield' : 'dash';
  pu.active = true;
  pu.id = state.nextEntityId++;
  pu.kind = kind;
  pu.lane = lane;
  pu.y = 1.25;
  pu.z = z;
  pu.collected = false;
  pu.animPhase = nextRng(state) * Math.PI * 2;
}

/**
 * Generates a guaranteed-fair obstacle pattern row scaled to current difficulty tier (1..5).
 */
export function selectFairPatternRow(
  rngValue: number,
  lanePick: number,
  difficultyTier: number,
): RunnerPatternRow {
  const safeIdx = Math.floor(lanePick * 3) % 3; // 0, 1, 2
  const pickLane = (i: number): RunnerLane => (i - 1) as RunnerLane;

  // Tier 1: gentle onboarding — single barrier/arch/monolith with 2 completely open lanes
  if (difficultyTier <= 1) {
    const lanes: [RunnerObstacleKind | null, RunnerObstacleKind | null, RunnerObstacleKind | null] = [
      null,
      null,
      null,
    ];
    if (rngValue < 0.36) {
      lanes[safeIdx] = 'low_barrier';
      return { lanes, zOffset: 7, emberLane: pickLane(safeIdx), emberArc: true };
    }
    if (rngValue < 0.68) {
      lanes[safeIdx] = 'high_arch';
      return { lanes, zOffset: 7, emberLane: pickLane(safeIdx), emberArc: false };
    }
    lanes[safeIdx] = 'monolith';
    const openAlt = (safeIdx + 1) % 3;
    return { lanes, zOffset: 7, length: 5.8, emberLane: pickLane(openAlt), emberArc: false };
  }

  // Tier 2+: rich Subway-Surfers-inspired shadow combinations (always >= 1 fair escape route)
  if (rngValue < 0.22) {
    // Twin monolith gate leaving 1 crystal-clear corridor
    const lanes: [RunnerObstacleKind | null, RunnerObstacleKind | null, RunnerObstacleKind | null] = [
      'monolith',
      'monolith',
      'monolith',
    ];
    lanes[safeIdx] = null;
    return { lanes, zOffset: 7, length: 6.4, emberLane: pickLane(safeIdx), emberArc: false };
  }
  if (rngValue < 0.42) {
    // Full-width low barrier wall -> Jump over anywhere!
    return {
      lanes: ['low_barrier', 'low_barrier', 'low_barrier'],
      zOffset: 7,
      emberLane: pickLane(safeIdx),
      emberArc: true,
    };
  }
  if (rngValue < 0.6) {
    // Full-width overhead blade arch -> Slide under!
    return {
      lanes: ['high_arch', 'high_arch', 'high_arch'],
      zOffset: 7,
      emberLane: pickLane(safeIdx),
      emberArc: false,
    };
  }
  if (rngValue < 0.76) {
    // Mixed monolith + jump barrier + open lane (choice & skill expression)
    const lanes: [RunnerObstacleKind | null, RunnerObstacleKind | null, RunnerObstacleKind | null] = [
      null,
      null,
      null,
    ];
    lanes[safeIdx] = 'low_barrier';
    lanes[(safeIdx + 1) % 3] = 'monolith';
    return { lanes, zOffset: 7, emberLane: pickLane(safeIdx), emberArc: true };
  }
  if (rngValue < 0.9 && difficultyTier >= 2) {
    // Fractured abyss gap across 2 lanes with 1 solid bridge or jumpable arc
    const lanes: [RunnerObstacleKind | null, RunnerObstacleKind | null, RunnerObstacleKind | null] = [
      'abyss_gap',
      'abyss_gap',
      'abyss_gap',
    ];
    lanes[safeIdx] = null;
    return { lanes, zOffset: 7, length: 4.8, emberLane: pickLane(safeIdx), emberArc: false };
  }
  // Cursed spinning saw + monolith + clear escape route
  const lanes: [RunnerObstacleKind | null, RunnerObstacleKind | null, RunnerObstacleKind | null] = [
    null,
    null,
    null,
  ];
  lanes[safeIdx] = 'wraith_saw';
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
  seg.hasLeftProp = idx % 1 === 0;
  seg.hasRightProp = idx % 1 === 0;
  const props = PROP_KINDS_BY_WORLD[state.worldId];
  seg.propKind = props[idx % props.length];
  seg.hasOverheadArch = idx % 4 === 2;
  seg.gapLanes = [false, false, false];
  seg.floorCrackSeed = idx * 31;

  if (!allowObstacles || state.safeCooldownSegments > 0) {
    if (state.safeCooldownSegments > 0) state.safeCooldownSegments -= 1;
    // Welcome ember ribbon right down the center or side lane
    if (idx >= 2 && idx % 2 === 0) {
      const lane = (Math.floor(nextRng(state) * 3) - 1) as RunnerLane;
      spawnEmberLine(state, lane, zStart + 2.5, 4, 2.3, false);
    }
    return;
  }

  const tier = getDifficultyTier(state.distanceM);
  const row = selectFairPatternRow(nextRng(state), nextRng(state), tier);
  if (!isPatternRowFair(row)) {
    // Hard safety net: never emit an unfair row
    return;
  }

  state.patternsSpawned += 1;
  const obsZ = zStart + row.zOffset;
  let openLane: RunnerLane | null = null;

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
  }

  if (row.emberLane !== null && row.emberLane !== undefined) {
    spawnEmberLine(
      state,
      row.emberLane,
      row.emberArc ? obsZ - 3.6 : zStart + 2.0,
      row.emberArc ? 5 : 4,
      row.emberArc ? 1.8 : 2.3,
      Boolean(row.emberArc),
    );
  }

  if (openLane !== null) {
    maybeSpawnPowerup(state, openLane, obsZ + 3.2);
  }

  // Give slightly more breathing room in early tiers
  if (tier === 1 && nextRng(state) < 0.4) {
    state.safeCooldownSegments = 1;
  }
}

export interface CreateRunnerOptions {
  seed?: number;
  skinId?: SkinId;
  bestScore?: number;
  bestDistanceM?: number;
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
    comboCount: 0,
    comboTimer: 0,
    emberChainCount: 0,
    emberChainTimer: 0,
    maxMultiplier: 1,
    multiplier: 1,
    trauma: 0,
    hitstopTimer: 0,
    speedLinesIntensity: 0,
    nextSegmentZ: -RUNNER_SEGMENT_LENGTH,
    segmentCounter: 0,
    nextEntityId: 1,
    patternsSpawned: 0,
    safeCooldownSegments: 3, // generous calm runway at start
    realmBannerTimer: 0,
    realmBannerWorldId: 'forest',
    lastDeathReason: 'barrier',
    frozenSummary: null,
    reducedEffects: Boolean(options.reducedEffects),
    player: {
      targetLane: 0,
      x: 0,
      vx: 0,
      y: 0,
      vy: 0,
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
      shadowProximity: 0.18,
      magnetTimer: 0,
      dashTimer: 0,
      shieldActive: false,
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

export function startRunnerRun(state: RunnerState, skinId?: SkinId): void {
  const nextSkin = skinId ?? state.skinId;
  const fresh = createRunnerState({
    seed: (Date.now() ^ Math.floor(Math.random() * 0xfffff)) >>> 0,
    skinId: nextSkin,
    bestScore: state.bestScore,
    bestDistanceM: state.bestDistanceM,
    phase: 'playing',
    reducedEffects: state.reducedEffects,
  });
  Object.assign(state, fresh);
  // Equip bonus shield for skins with extra hearts perk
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

function consumeActions(state: RunnerState): void {
  const p = state.player;
  while (state.queuedActions.length > 0) {
    const action = state.queuedActions.shift()!;
    if (action === 'left') {
      if (p.targetLane > -1) {
        p.targetLane = (p.targetLane - 1) as RunnerLane;
        p.rollAngle = -0.26;
        pushEvent(state, 'footstep', 0.7);
      } else {
        // Subtle bump feedback against left wall
        p.rollAngle = -0.14;
      }
    } else if (action === 'right') {
      if (p.targetLane < 1) {
        p.targetLane = (p.targetLane + 1) as RunnerLane;
        p.rollAngle = 0.26;
        pushEvent(state, 'footstep', 0.7);
      } else {
        p.rollAngle = 0.14;
      }
    } else if (action === 'jump') {
      // Latest vertical intent wins so jump & slide never conflict
      p.jumpBufferTimer = RUNNER_JUMP_BUFFER;
      p.slideBufferTimer = 0;
    } else if (action === 'slide') {
      p.slideBufferTimer = RUNNER_SLIDE_BUFFER;
      p.jumpBufferTimer = 0;
    }
  }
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
    Math.floor(state.embersCollected * 0.6 + state.relicsCollected * 8 + state.distanceM * 0.12),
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
    coinsEarned,
    maxMultiplier: state.maxMultiplier,
    realmReached: state.worldId,
    durationSec: Math.round(state.elapsedSec),
    deathReason: state.lastDeathReason,
  };
  state.phase = 'gameover';
}

function handleObstacleImpact(state: RunnerState, ob: RunnerObstacle): void {
  const p = state.player;
  ob.hitResolved = true;

  if (p.dashTimer > 0) {
    // Phantom Dash smashes straight through barriers & saws!
    ob.active = false;
    state.score += 40 * state.multiplier;
    state.trauma = Math.max(state.trauma, 0.35);
    spawnRunnerParticles(state, laneToX(ob.lane), 1.0, ob.z, 14, '#38BDF8', 6.5, 4.5, true);
    pushEvent(state, 'breakable_smash', 1);
    return;
  }

  if (p.invulnTimer > 0) return;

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
    abyss_gap: 'gap',
    wraith_saw: 'saw',
  };

  // Fatal impact on abyss gap or monolith head-on, OR when Shadow Copy is already right behind!
  if (ob.kind === 'abyss_gap' || ob.kind === 'monolith' || p.stumbleTimer > 0) {
    triggerDeath(state, p.stumbleTimer > 0 && ob.kind !== 'abyss_gap' ? 'shadow' : reasonMap[ob.kind]);
    return;
  }

  // First stumble on barrier/arch/saw pulls Shadow Copy dangerously close for 5.5s
  p.stumbleTimer = 5.5;
  p.invulnTimer = 0.9;
  p.hitFlashTimer = 0.18;
  p.shadowProximity = 0.84;
  state.hitstopTimer = 0.04;
  state.trauma = 0.58;
  state.comboCount = 0;
  state.comboTimer = 0;
  state.multiplier = 1;
  state.speed = Math.max(state.baseSpeed * 0.85, state.speed * 0.86);
  spawnRunnerParticles(state, p.x, p.y + 1.0, 0.4, 14, '#FB7185', 5.0, 3.8, true);
  pushEvent(state, 'enemy_hit', 1);
  pushEvent(state, 'shadow_warn', 1);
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
    if (o.active && o.z + o.length < minZ) {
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

  // Decay screen trauma even during hitstop/death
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

  if (state.phase !== 'playing') return;

  // Hitstop freezes physics briefly for juicy impact feel
  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return;
  }

  const p = state.player;

  // Death tumble beat before showing Game Over summary
  if (p.dead) {
    p.deathTimer -= dt;
    p.hitFlashTimer = Math.max(0, p.hitFlashTimer - dt);
    p.shadowProximity = Math.min(1, p.shadowProximity + dt * 2.6);
    stepParticles(state, dt, 6);
    if (p.deathTimer <= 0) {
      freezeGameOverSummary(state);
    }
    return;
  }

  state.elapsedSec += dt;

  // Tick player timers
  p.invulnTimer = Math.max(0, p.invulnTimer - dt);
  p.hitFlashTimer = Math.max(0, p.hitFlashTimer - dt);
  p.magnetTimer = Math.max(0, p.magnetTimer - dt);
  p.dashTimer = Math.max(0, p.dashTimer - dt);
  if (p.stumbleTimer > 0) {
    p.stumbleTimer = Math.max(0, p.stumbleTimer - dt);
  }
  if (state.comboTimer > 0) {
    state.comboTimer = Math.max(0, state.comboTimer - dt);
    if (state.comboTimer === 0) {
      state.comboCount = 0;
      state.multiplier = 1;
    }
  }
  if (state.emberChainTimer > 0) {
    state.emberChainTimer = Math.max(0, state.emberChainTimer - dt);
    if (state.emberChainTimer === 0) state.emberChainCount = 0;
  }
  if (state.realmBannerTimer > 0) {
    state.realmBannerTimer = Math.max(0, state.realmBannerTimer - dt);
  }

  // Smooth Shadow Copy pursuer proximity
  const targetProx = p.stumbleTimer > 0 ? 0.78 + Math.sin(state.elapsedSec * 9) * 0.06 : 0.16;
  p.shadowProximity += (targetProx - p.shadowProximity) * (1 - Math.exp(-3.8 * dt));

  // Speed progression
  const skinSpeedMult = SKIN_BY_ID[state.skinId].perk.speedMultiplier;
  const targetCruiseSpeed = clamp(
    (RUNNER_START_SPEED + state.elapsedSec * RUNNER_SPEED_ACCEL) * skinSpeedMult,
    RUNNER_START_SPEED * 0.9,
    RUNNER_MAX_SPEED,
  );
  const targetSpeed = p.dashTimer > 0 ? targetCruiseSpeed + RUNNER_DASH_SPEED_BONUS : targetCruiseSpeed;
  state.speed += (targetSpeed - state.speed) * (1 - Math.exp(-5.0 * dt));
  state.speedLinesIntensity = clamp((state.speed - 32) / 26 + (p.dashTimer > 0 ? 0.65 : 0), 0, 1);

  // Consume swipe/keyboard inputs
  consumeActions(state);

  // Lateral lane spring-damped transition (crisp & smooth ~90ms, strictly clamped to outer rails)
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

  // Jump buffering + coyote time (conflict-free against slide)
  p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
  p.slideBufferTimer = Math.max(0, p.slideBufferTimer - dt);
  if (p.onGround) {
    p.coyoteTimer = RUNNER_COYOTE_TIME;
  } else {
    p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
  }

  let didJumpThisStep = false;
  if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
    p.vy = RUNNER_JUMP_VELOCITY;
    p.onGround = false;
    p.coyoteTimer = 0;
    p.jumpBufferTimer = 0;
    p.slideBufferTimer = 0; // clear stale slide buffer so it cannot fast-fall the jump
    p.slideTimer = 0; // instant jump-cancel out of slide
    p.scaleX = 0.8;
    p.scaleY = 1.24;
    didJumpThisStep = true;
    spawnRunnerParticles(state, p.x, 0.1, 0, 7, '#CBD5E1', 2.8, 2.2, false);
    const jumpPitch = computeJumpPitchMultiplier(state.speed * 10, 400, state.comboCount);
    pushEvent(state, 'jump', 1, jumpPitch);
  }

  // Slide buffering (and instant mid-air fast-fall cancel straight into slide!)
  if (!didJumpThisStep && p.slideBufferTimer > 0) {
    if (p.onGround) {
      p.slideTimer = RUNNER_SLIDE_DURATION;
      p.slideBufferTimer = 0;
      p.jumpBufferTimer = 0;
      p.scaleX = 1.26;
      p.scaleY = 0.62;
      spawnRunnerParticles(state, p.x, 0.15, 0, 6, '#A78BFA', 2.6, 1.5, true);
      pushEvent(state, 'slide', 1);
    } else if (p.vy > RUNNER_FAST_FALL_VELOCITY) {
      p.vy = RUNNER_FAST_FALL_VELOCITY;
      p.jumpBufferTimer = 0;
      p.slideBufferTimer = RUNNER_SLIDE_BUFFER; // immediately roll on touchdown
    }
  }

  if (p.slideTimer > 0) {
    p.slideTimer = Math.max(0, p.slideTimer - dt);
  }

  // Vertical integration
  if (!p.onGround) {
    const gravMult = p.vy < 0 ? 1.18 : 1.0;
    p.vy -= RUNNER_GRAVITY * gravMult * dt;
    p.y += p.vy * dt;
    if (p.y <= 0) {
      p.y = 0;
      p.vy = 0;
      p.onGround = true;
      p.scaleX = 1.22;
      p.scaleY = 0.78;
      spawnRunnerParticles(state, p.x, 0.08, 0, 6, '#94A3B8', 2.4, 1.2, false);
      pushEvent(state, 'land', 0.85);
    }
  }

  // Recover squash & stretch smoothly
  const scaleDamp = 1 - Math.exp(-15 * dt);
  p.scaleX += (1 - p.scaleX) * scaleDamp;
  p.scaleY += (1 - p.scaleY) * scaleDamp;

  // Advance track forward relative to player (player sits at z = 0)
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

  // Realm progression across all 5 SHADOW TRAP worlds
  const targetWorldIdx = Math.floor(state.distanceM / RUNNER_REALM_DISTANCE_M) % REALM_ORDER.length;
  if (targetWorldIdx !== state.worldIndex) {
    state.worldIndex = targetWorldIdx;
    state.worldId = REALM_ORDER[targetWorldIdx];
    state.realmBannerWorldId = state.worldId;
    state.realmBannerTimer = 2.6;
    pushEvent(state, 'wave_clear', 0.85);
  }

  // Move pooled segments & entities toward z = 0
  state.nextSegmentZ -= dz;
  for (let i = 0; i < state.segments.length; i++) {
    if (state.segments[i].active) state.segments[i].zStart -= dz;
  }

  const playerBottom = p.y;
  const playerTop = p.y + (p.slideTimer > 0 ? RUNNER_PLAYER_SLIDE_HEIGHT : RUNNER_PLAYER_HEIGHT);

  for (let i = 0; i < state.obstacles.length; i++) {
    const ob = state.obstacles[i];
    if (!ob.active) continue;
    ob.z -= dz;
    ob.animPhase += dt * (ob.kind === 'wraith_saw' ? 9.5 : 3.2);
    ob.telegraph = clamp(1 - ob.z / 38, 0, 1);

    if (ob.hitResolved) continue;

    // Collision check around player Z plane (z=0)
    const obMinZ = ob.z - ob.length * 0.5;
    const obMaxZ = ob.z + ob.length * 0.5;
    const zOverlap = obMaxZ >= -RUNNER_PLAYER_HALF_DEPTH && obMinZ <= RUNNER_PLAYER_HALF_DEPTH;
    if (!zOverlap) continue;

    const laneCenterX = laneToX(ob.lane);
    const xOverlap = Math.abs(p.x - laneCenterX) < ob.halfWidth + RUNNER_PLAYER_HALF_WIDTH * 0.65;
    if (!xOverlap) continue;

    if (ob.kind === 'abyss_gap') {
      if (p.y <= 0.14 && p.dashTimer <= 0) {
        handleObstacleImpact(state, ob);
      }
      continue;
    }

    const obBottom = ob.bottomY;
    const obTop = ob.bottomY + ob.height;
    const yOverlap = playerTop > obBottom + 0.08 && playerBottom < obTop - 0.1;
    if (yOverlap) {
      handleObstacleImpact(state, ob);
    }
  }

  // Embers collection + magnet pull
  const skinMagnet = SKIN_BY_ID[state.skinId].perk.coinMagnetRadius / 30;
  const magnetRange = p.magnetTimer > 0 ? 18 : 1.75 * skinMagnet;
  for (let i = 0; i < state.embers.length; i++) {
    const em = state.embers[i];
    if (!em.active || em.collected) continue;
    em.z -= dz;
    em.animPhase += dt * 5.2;

    const dzEm = em.z;
    const dxEm = p.x - em.x;
    const dyEm = p.y + 0.9 - em.y;

    if (p.magnetTimer > 0 && em.z > -2 && em.z < magnetRange) {
      const pull = 1 - Math.exp(-13 * dt);
      em.x += dxEm * pull;
      em.y += dyEm * pull;
      em.z -= dzEm * pull * 0.35;
    }

    const collectRadius = p.magnetTimer > 0 ? 1.55 : 1.25;
    if (
      Math.abs(em.z) <= collectRadius &&
      Math.abs(p.x - em.x) <= collectRadius &&
      Math.abs(p.y + 0.9 - em.y) <= collectRadius + 0.45
    ) {
      em.collected = true;
      state.embersCollected += 1;
      if (em.isRelic) state.relicsCollected += 1;
      state.emberChainCount = Math.min(20, state.emberChainCount + 1);
      state.emberChainTimer = 1.6;
      state.comboCount += 1;
      state.comboTimer = 3.2;
      state.multiplier = Math.min(5, 1 + Math.floor(state.comboCount / 10));
      if (state.multiplier > state.maxMultiplier) {
        state.maxMultiplier = state.multiplier;
      }
      const pts = (em.isRelic ? 120 : 20) * state.multiplier;
      state.score += pts;

      spawnRunnerParticles(
        state,
        em.x,
        em.y,
        Math.max(0, em.z),
        em.isRelic ? 12 : 5,
        em.isRelic ? '#38BDF8' : '#FBBF24',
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
      if (em.isRelic) {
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
      Math.abs(pu.z) <= 1.4 &&
      Math.abs(p.x - pux) <= 1.35 &&
      Math.abs(p.y + 0.9 - pu.y) <= 1.8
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
      } else {
        p.dashTimer = RUNNER_DASH_DURATION;
        p.invulnTimer = Math.max(p.invulnTimer, RUNNER_DASH_DURATION + 0.5);
        state.trauma = Math.max(state.trauma, 0.35);
        spawnRunnerParticles(state, pux, pu.y, 0, 18, '#38BDF8', 5.8, 3.5, true);
        pushEvent(state, 'dash', 1);
      }
    }
  }

  // Update particles & recycle old segments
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
  const world = WORLD_BY_ID[state.worldId] ?? WORLDS[0];
  return {
    phase: state.phase,
    score: Math.floor(state.score),
    bestScore: Math.max(state.bestScore, Math.floor(state.score)),
    distanceM: state.distanceM,
    embers: state.embersCollected,
    relics: state.relicsCollected,
    multiplier: state.multiplier,
    speedKmh: Math.round(state.speed * 1.45),
    worldId: state.worldId,
    worldName: world.realmName ?? world.name,
    shieldActive: state.player.shieldActive,
    magnetRatio: clamp(state.player.magnetTimer / RUNNER_MAGNET_DURATION, 0, 1),
    dashRatio: clamp(state.player.dashTimer / RUNNER_DASH_DURATION, 0, 1),
    shadowDanger: clamp(state.player.shadowProximity, 0, 1),
    elapsedSec: Math.floor(state.elapsedSec),
    skinId: state.skinId,
  };
}

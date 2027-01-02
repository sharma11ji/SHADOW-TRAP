import type { GameEvent, SkinId, WorldId } from '../types';

export type RunnerLane = -1 | 0 | 1;

export type RunnerPhase = 'menu' | 'playing' | 'paused' | 'revive' | 'gameover';

export type RunnerAction = 'left' | 'right' | 'jump' | 'slide' | 'hoverboard';

export type HoverboardId = 'classic' | 'flame' | 'neon' | 'gold';

export type RunnerObstacleKind =
  | 'low_barrier'   // Red-white railway sawhorse — Jump over
  | 'high_arch'     // Elevated railway signal / gantry sign — Slide under
  | 'monolith'      // Parked subway train car — Switch lane or run/jump onto roof!
  | 'train_moving'  // Oncoming express train with headlights — Switch lane or roof-hop!
  | 'train_ramp'    // Sloped boarding ramp leading onto a train roof
  | 'abyss_gap'     // Track repair chasm — Jump over or switch lane
  | 'wraith_saw';   // Spinning track cutter hazard — Jump or switch lane

export type RunnerPowerupKind =
  | 'magnet'
  | 'shield'
  | 'dash'
  | 'hoverboard'
  | 'jetpack'
  | 'sneakers'
  | 'multiplier';

export type RunnerPropKind =
  | 'pillar'
  | 'lantern_post'
  | 'tree'
  | 'banner'
  | 'obelisk'
  | 'arch_frame'
  | 'station_sign'
  | 'graffiti_wall'
  | 'signal_tower';

export interface RunnerTrackSegment {
  active: boolean;
  index: number;
  zStart: number;
  length: number;
  worldId: WorldId;
  hasLeftProp: boolean;
  hasRightProp: boolean;
  propKind: RunnerPropKind;
  hasOverheadArch: boolean;
  /** Bitmask or boolean per lane indicating an open floor gap across the segment center */
  gapLanes: [boolean, boolean, boolean];
  floorCrackSeed: number;
}

export interface RunnerObstacle {
  active: boolean;
  id: number;
  kind: RunnerObstacleKind;
  lane: RunnerLane;
  /** World Z position (distance ahead of camera/origin along track) */
  z: number;
  /** Depth length along Z */
  length: number;
  /** Height from floor (y=0) */
  height: number;
  /** Clearance below obstacle bottom (e.g. high_arch starts above slide height) */
  bottomY: number;
  /** Half-width in lane units (relative to lane spacing) */
  halfWidth: number;
  worldId: WorldId;
  /** Phase for rotating saw / blinking train headlights */
  animPhase: number;
  /** True once passed or already collided (prevents double-hitting the same obstacle) */
  hitResolved: boolean;
  /** Visual sway/telegraph pulse intensity */
  telegraph: number;
  /** Train roof height (>0 if player can stand/run on top of this car or ramp) */
  roofY: number;
  /** True if sloped ramp rising from 0 at zNear to roofY at zFar */
  isRamp: boolean;
  /** Extra oncoming Z speed (for moving trains) */
  velocityZ: number;
  /** Visual color livery variant 0..3 */
  trainVariant: number;
}

export interface RunnerEmber {
  active: boolean;
  id: number;
  lane: RunnerLane;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  isRelic: boolean;
  isKey: boolean;
  animPhase: number;
}

export interface RunnerPowerup {
  active: boolean;
  id: number;
  kind: RunnerPowerupKind;
  lane: RunnerLane;
  y: number;
  z: number;
  collected: boolean;
  animPhase: number;
}

export interface RunnerParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  glow: boolean;
}

export interface RunnerPlayerState {
  targetLane: RunnerLane;
  prevLane: RunnerLane;
  /** Continuous lateral world coordinate in [-laneWidth, +laneWidth] */
  x: number;
  vx: number;
  /** Height above ground (0 = on track, ~2.85 = on train roof, ~6.8 = jetpack) */
  y: number;
  vy: number;
  /** Current ground floor below player (0 on track, >0 on train roof/ramp) */
  groundY: number;
  onGround: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  slideBufferTimer: number;
  slideTimer: number;
  /** Bank angle in radians when switching lanes */
  rollAngle: number;
  /** Squash & stretch multipliers */
  scaleX: number;
  scaleY: number;
  /** Stride distance phase for gait animation synced to actual speed */
  stridePhase: number;
  /** Brief invulnerability after shield/hoverboard break or jetpack landing */
  invulnTimer: number;
  /** Visual hurt flash timer */
  hitFlashTimer: number;
  /** Stumble recovery timer — while > 0, Guard + Dog chase right behind */
  stumbleTimer: number;
  /** Distance-normalized pursuer proximity: 0 = far safe, 1 = right behind/caught */
  shadowProximity: number;
  /** Active power-up remaining timers (seconds) */
  magnetTimer: number;
  dashTimer: number;
  hoverboardTimer: number;
  hoverboardCooldown: number;
  jetpackTimer: number;
  sneakersTimer: number;
  score2xTimer: number;
  shieldActive: boolean;
  boardId: HoverboardId;
  /** Death tumble timer for smooth Game Over / Save Me beat */
  deathTimer: number;
  dead: boolean;
}

export interface RunnerPatternRow {
  lanes: [RunnerObstacleKind | null, RunnerObstacleKind | null, RunnerObstacleKind | null];
  zOffset: number;
  length?: number;
  emberLane?: RunnerLane | null;
  emberArc?: boolean;
  spawnTrainBehindRamp?: boolean;
}

export interface RunnerRunSummary {
  score: number;
  bestScore: number;
  isNewBestScore: boolean;
  distanceM: number;
  bestDistanceM: number;
  isNewBestDistance: boolean;
  embersCollected: number;
  relicsCollected: number;
  keysCollected?: number;
  coinsEarned: number;
  maxMultiplier: number;
  realmReached: WorldId;
  durationSec: number;
  deathReason: 'barrier' | 'arch' | 'monolith' | 'train' | 'gap' | 'saw' | 'shadow';
}

export interface RunnerHudSnapshot {
  phase: RunnerPhase;
  score: number;
  bestScore: number;
  distanceM: number;
  embers: number;
  relics: number;
  keysCollected: number;
  multiplier: number;
  speedKmh: number;
  worldId: WorldId;
  worldName: string;
  shieldActive: boolean;
  magnetRatio: number;
  dashRatio: number;
  hoverboardRatio: number;
  jetpackRatio: number;
  sneakersRatio: number;
  score2xRatio: number;
  hoverboardsLeft: number;
  boardId: HoverboardId;
  onTrainRoof: boolean;
  shadowDanger: number;
  reviveTimer: number;
  reviveKeyCost: number;
  reviveCoinCost: number;
  elapsedSec: number;
  skinId: SkinId;
}

export interface ShadowRunnerSaveState {
  bestScore: number;
  bestDistanceM: number;
  bestEmbers: number;
  totalRuns: number;
  totalDistanceM: number;
  totalEmbersCollected: number;
  keys?: number;
  hoverboards?: number;
  selectedBoard?: HoverboardId;
  unlockedBoards?: HoverboardId[];
}

export interface RunnerState {
  phase: RunnerPhase;
  seed: number;
  rngState: number;
  skinId: SkinId;
  worldId: WorldId;
  worldIndex: number;
  /** Distance traveled along Z axis in world units */
  distanceZ: number;
  distanceM: number;
  speed: number;
  baseSpeed: number;
  elapsedSec: number;
  score: number;
  scoreAccumulator: number;
  bestScore: number;
  bestDistanceM: number;
  embersCollected: number;
  relicsCollected: number;
  keysCollected: number;
  comboCount: number;
  comboTimer: number;
  emberChainCount: number;
  emberChainTimer: number;
  maxMultiplier: number;
  multiplier: number;
  /** Hoverboards inventory for current run */
  hoverboardsLeft: number;
  /** Revive / Save Me state */
  enableRevivePrompt: boolean;
  availableKeys: number;
  availableCoins: number;
  reviveCount: number;
  reviveTimer: number;
  /** Screen shake trauma [0..1] */
  trauma: number;
  /** Hitstop freeze timer (seconds) */
  hitstopTimer: number;
  /** Subtle dynamic FOV boost [0..1] during dash / jetpack / high speed */
  speedLinesIntensity: number;
  /** Next segment world Z & sequence counter */
  nextSegmentZ: number;
  segmentCounter: number;
  nextEntityId: number;
  patternsSpawned: number;
  safeCooldownSegments: number;
  jetpackCoinNextZ: number;
  /** Current world transition cross-fade */
  realmBannerTimer: number;
  realmBannerWorldId: WorldId;
  lastDeathReason: RunnerRunSummary['deathReason'];
  frozenSummary: RunnerRunSummary | null;
  reducedEffects: boolean;
  player: RunnerPlayerState;
  segments: RunnerTrackSegment[];
  obstacles: RunnerObstacle[];
  embers: RunnerEmber[];
  powerups: RunnerPowerup[];
  particles: RunnerParticle[];
  events: GameEvent[];
  /** Pending one-shot player actions consumed on next step */
  queuedActions: RunnerAction[];
  /** Ambient time for menu showcase camera sway */
  menuTime: number;
}

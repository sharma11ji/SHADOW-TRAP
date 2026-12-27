import type { GameEvent, SkinId, WorldId } from '../types';

export type RunnerLane = -1 | 0 | 1;

export type RunnerPhase = 'menu' | 'playing' | 'paused' | 'gameover';

export type RunnerAction = 'left' | 'right' | 'jump' | 'slide';

export type RunnerObstacleKind =
  | 'low_barrier'   // Jump over
  | 'high_arch'     // Slide under (overhead blade/runic beam)
  | 'monolith'      // Solid pillar / cursed sarcophagus cart — must switch lane
  | 'abyss_gap'     // Fractured floor pit — must jump over or switch lane
  | 'wraith_saw';   // Spinning shadow saw hazard — jump or switch lane

export type RunnerPowerupKind = 'magnet' | 'shield' | 'dash';

export type RunnerPropKind =
  | 'pillar'
  | 'lantern_post'
  | 'tree'
  | 'banner'
  | 'obelisk'
  | 'arch_frame';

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
  /** Phase for rotating saw / floating wraith animation */
  animPhase: number;
  /** True once passed or already collided (prevents double-hitting the same obstacle) */
  hitResolved: boolean;
  /** Visual sway/telegraph pulse intensity */
  telegraph: number;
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
  /** Continuous lateral world coordinate in [-laneWidth, +laneWidth] */
  x: number;
  vx: number;
  /** Height above ground (0 = on track) */
  y: number;
  vy: number;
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
  /** Brief invulnerability after shield break or dash */
  invulnTimer: number;
  /** Visual hurt flash timer */
  hitFlashTimer: number;
  /** Stumble recovery timer — while > 0, Shadow Copy stalks dangerously close */
  stumbleTimer: number;
  /** Distance-normalized pursuer proximity: 0 = far safe, 1 = right behind/caught */
  shadowProximity: number;
  /** Active power-up remaining timers (seconds) */
  magnetTimer: number;
  dashTimer: number;
  shieldActive: boolean;
  /** Death tumble timer for smooth Game Over beat */
  deathTimer: number;
  dead: boolean;
}

export interface RunnerPatternRow {
  lanes: [RunnerObstacleKind | null, RunnerObstacleKind | null, RunnerObstacleKind | null];
  zOffset: number;
  length?: number;
  emberLane?: RunnerLane | null;
  emberArc?: boolean;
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
  coinsEarned: number;
  maxMultiplier: number;
  realmReached: WorldId;
  durationSec: number;
  deathReason: 'barrier' | 'arch' | 'monolith' | 'gap' | 'saw' | 'shadow';
}

export interface RunnerHudSnapshot {
  phase: RunnerPhase;
  score: number;
  bestScore: number;
  distanceM: number;
  embers: number;
  relics: number;
  multiplier: number;
  speedKmh: number;
  worldId: WorldId;
  worldName: string;
  shieldActive: boolean;
  magnetRatio: number;
  dashRatio: number;
  shadowDanger: number;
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
  comboCount: number;
  comboTimer: number;
  emberChainCount: number;
  emberChainTimer: number;
  maxMultiplier: number;
  multiplier: number;
  /** Screen shake trauma [0..1] */
  trauma: number;
  /** Hitstop freeze timer (seconds) */
  hitstopTimer: number;
  /** Subtle dynamic FOV boost [0..1] during dash / high speed */
  speedLinesIntensity: number;
  /** Next segment world Z & sequence counter */
  nextSegmentZ: number;
  segmentCounter: number;
  nextEntityId: number;
  patternsSpawned: number;
  safeCooldownSegments: number;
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

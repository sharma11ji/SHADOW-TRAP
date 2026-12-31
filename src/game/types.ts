import type { OpenWorldSaveState } from './openWorldTypes';
import type { RealtyRushSaveState } from './realty/types';
import type { ShadowRunnerSaveState } from './runner/types';
import type { TrollModeSaveState } from './troll/types';

export type WorldId = 'forest' | 'city' | 'underground' | 'castle' | 'shadow';

export type SkinId =
  | 'lantern_wanderer'
  | 'crimson_ronin'
  | 'eclipse_knight'
  | 'phantom_rogue'
  | 'astral_warden'
  | 'void_sovereign'
  | 'chrono_stalker'
  | 'abyss_runner';

export type WeaponId =
  | 'shadow_sword'
  | 'dark_blade'
  | 'crystal_blade'
  | 'flame_sword'
  | 'legendary_shadow_blade'
  | 'eclipse_katana'
  | 'void_reaper'
  | 'dawnbreaker';

export type AbilityId =
  | 'double_jump'
  | 'shadow_dash'
  | 'shadow_shield'
  | 'invisibility'
  | 'time_slow';

export type SpecialAbilityId = 'shadow_shield' | 'invisibility' | 'time_slow';

export type UpgradeKey =
  | 'dash_mastery'
  | 'shield_fortitude'
  | 'phantom_veil'
  | 'chrono_warp'
  | 'vitality_core'
  | 'treasure_magnet';

export type SkillNodeId =
  | 'combo_fury'
  | 'heavy_breaker'
  | 'charged_surge'
  | 'phantom_step'
  | 'energy_conduit'
  | 'transform_mastery'
  | 'iron_will'
  | 'relic_hunter'
  | 'second_wind';

export type SkillBranch = 'blade' | 'shadow' | 'survival';

export type ParticleDensity = 'low' | 'medium' | 'high';

export type GameMode =
  | 'campaign'
  | 'survival'
  | 'endless_survival'
  | 'time_attack'
  | 'shadow_challenge';

export type WeatherKind =
  | 'clear'
  | 'light_rain'
  | 'heavy_rain'
  | 'rain'
  | 'thunderstorm'
  | 'fog'
  | 'wind'
  | 'snow'
  | 'ash';

export type PlayerAnimPhase =
  | 'idle'
  | 'walk'
  | 'run'
  | 'jump'
  | 'double_jump'
  | 'fall'
  | 'land'
  | 'climb'
  | 'slide'
  | 'dash'
  | 'attack'
  | 'hurt'
  | 'dodge'
  | 'death'
  | 'victory';

export type EnemyAnimPhase =
  | 'idle'
  | 'patrol'
  | 'run'
  | 'attack'
  | 'defend'
  | 'jump'
  | 'hurt'
  | 'search'
  | 'death';

export type SurfaceKind = 'grass' | 'stone' | 'wood' | 'crystal' | 'metal' | 'water';

export type CinematicKind =
  | 'boss_intro'
  | 'story_event'
  | 'secret_discovery'
  | 'legendary_item'
  | 'major_victory';

export interface LivingTree {
  x: number;
  y: number;
  height: number;
  crownRadius: number;
  swayPhase: number;
  layer: 0 | 1;
  variant: 'forest' | 'dead_oak' | 'crystal_spire' | 'pine' | 'void_tree';
}

export interface GrassTuft {
  x: number;
  y: number;
  height: number;
  blades: number;
  phase: number;
  bend: number;
  tint: string;
}

export interface ReactiveFoliage {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'fern' | 'banner' | 'crystal_cluster' | 'vine';
  bend: number;
  bendVel: number;
  cooldown: number;
  color: string;
}

export interface RuntimeTorch {
  id: string;
  x: number;
  y: number;
  lit: boolean;
  radius: number;
  flickerPhase: number;
  revealsHiddenWallId?: string;
  energyGranted: boolean;
}

export interface RuntimeMovingBridge {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  extended: boolean;
  extendProgress: number;
  triggerSwitchId?: string;
  triggerLeverId?: string;
  autoRetractTimer: number;
}

export interface WaterfallFeature {
  x: number;
  topY: number;
  bottomY: number;
  width: number;
  phase: number;
  tint: string;
}

export interface CloudItem {
  x: number;
  y: number;
  w: number;
  h: number;
  speed: number;
  alpha: number;
  layer: 0 | 1;
}

export interface AmbientCreature {
  active: boolean;
  kind: 'bird' | 'bat' | 'firefly' | 'moth' | 'wisp';
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  size: number;
  color: string;
}

export interface AmbientLeaf {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  rotSpeed: number;
  size: number;
  color: string;
  kind: 'leaf' | 'snow' | 'ember' | 'petal';
}

export interface WaterRipple {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
}

export interface DynamicWeatherState {
  current: WeatherKind;
  target: WeatherKind;
  transition: number;
  cycleTimer: number;
  windForce: number;
  windTarget: number;
  rainIntensity: number;
  snowIntensity: number;
  fogDensity: number;
  ashIntensity: number;
  lightningFlash: number;
}

export interface DayNightLightingState {
  timeOfDay: number; // 0..1 (0.0-0.2 dawn, 0.2-0.55 day, 0.55-0.75 dusk, 0.75-1.0 night)
  phase: 'dawn' | 'day' | 'dusk' | 'night';
  ambientDarkness: number; // 0..0.46 (clamped so gameplay stays crisp)
  skyTint: string;
  sunAngle: number;
  shadowLength: number;
  fireflyFactor: number; // 0..1
}

export interface CinematicSequenceState {
  active: boolean;
  kind: CinematicKind;
  title: string;
  subtitle: string;
  timer: number;
  duration: number;
  skippable: boolean;
  focusX: number;
  focusY: number;
  accentColor: string;
  skipped: boolean;
}

export interface LivingWorldState {
  worldId: WorldId;
  trees: LivingTree[];
  grassTufts: GrassTuft[];
  foliage: ReactiveFoliage[];
  torches: RuntimeTorch[];
  movingBridges: RuntimeMovingBridge[];
  waterfalls: WaterfallFeature[];
  clouds: CloudItem[];
  creatures: AmbientCreature[];
  leaves: AmbientLeaf[];
  waterRipples: WaterRipple[];
  weather: DynamicWeatherState;
  lighting: DayNightLightingState;
  cinematic: CinematicSequenceState | null;
  cinematicsShown: string[];
  waterY: number;
  waterProximity: number; // 0..1 for water ambience
  ambientChirpTimer: number;
  dustSeed: number;
}

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type TouchControlsMode = 'auto' | 'on' | 'off';

export type TouchControlStyle = 'buttons' | 'joystick';

export type TouchControlMargin = 'compact' | 'normal' | 'wide';

export type TouchControlId =
  | 'left'
  | 'right'
  | 'joystick'
  | 'jump'
  | 'attack'
  | 'dash'
  | 'special';

export interface TouchButtonPlacement {
  /** Horizontal center as normalized fraction of viewport width (0..1) */
  xRatio: number;
  /** Vertical center as normalized fraction of viewport height (0..1) */
  yRatio: number;
  /** Individual size multiplier relative to computed base diameter (0.6..1.6) */
  scale: number;
}

export type CustomTouchLayout = Partial<Record<TouchControlId, TouchButtonPlacement>>;

export type Language = 'en' | 'hi';

export type GamePhase = 'title' | 'playing' | 'paused' | 'victory' | 'gameover';

export type AttackKind =
  | 'none'
  | 'basic_1'
  | 'basic_2'
  | 'basic_3'
  | 'heavy'
  | 'shadow_strike'
  | 'air_slash'
  | 'ground_slam'
  | 'charged_wave'
  | 'eclipse_finisher';

export interface WorldTheme {
  id: WorldId;
  index: number;
  name: string;
  hindiName: string;
  realmName?: string;
  subtitle?: string;
  hindiSubtitle?: string;
  worldRewardCoins?: number;
  worldRewardGems?: number;
  worldRelic?: string;
  levelStart: number;
  levelEnd: number;
  bgImage: string;
  skyTop: string;
  skyBottom: string;
  fogColor: string;
  waterColor: string;
  waterHighlight: string;
  lightShaftColor: string;
  tileFill: string;
  tileDark: string;
  tileTop: string;
  tileTopHighlight: string;
  inkOutline: string;
  accentColor: string;
  particleColor: string;
  musicNotes: number[];
}

export interface CharacterPerk {
  extraHearts: number;
  speedMultiplier: number;
  shadowDelayBonus: number;
  coinMagnetRadius: number;
  damageMultiplier?: number;
  energyGainMultiplier?: number;
}

export interface SkinDef {
  id: SkinId;
  name: string;
  hindiName: string;
  cost: number;
  isSecret?: boolean;
  unlockHint: string;
  unlockHintHi: string;
  milestoneType?:
    | 'boss_count'
    | 'daily_count'
    | 'daily_streak'
    | 'levels_count'
    | 'secret_boss'
    | 'memories_count'
    | 'endless_distance'
    | 'endless_score';
  milestoneTarget?: number;
  cloakColor: string;
  cloakShade: string;
  tunicColor: string;
  scarfColor: string;
  lanternColor: string;
  eyeGlow: string;
  crestStyle: 'hood' | 'ronin_hat' | 'horned_helm' | 'mask' | 'halo_crown' | 'void_crown';
  tagline: string;
  perkLabel: string;
  perkLabelHi: string;
  perk: CharacterPerk;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  hindiName: string;
  tagline: string;
  hindiTagline: string;
  baseDamage: number;
  attackSpeed: number; // multiplier: 1.0 = normal, 1.2 = faster
  reach: number; // px melee reach
  critChance: number; // 0..1
  armorBreak: boolean;
  burnDamage?: number;
  bladeColor: string;
  bladeGlow: string;
  hiltColor: string;
  specialName: string;
  specialNameHi: string;
  specialDesc: string;
  specialDescHi: string;
  costCoins: number;
  costGems: number;
  unlockLevel?: number;
  isSecret?: boolean;
  secretHint?: string;
  secretHintHi?: string;
  maxUpgradeLevel: number;
}

export interface SkillNodeDef {
  id: SkillNodeId;
  branch: SkillBranch;
  tier: 1 | 2 | 3;
  name: string;
  hindiName: string;
  description: string;
  hindiDescription: string;
  maxLevel: number;
  costCoins: number;
  costGems: number;
  requires?: SkillNodeId;
  accentColor: string;
}

export interface PlayerRankDef {
  minLevel: number;
  title: string;
  hindiTitle: string;
  color: string;
}

export interface AbilityDef {
  id: AbilityId;
  name: string;
  hindiName: string;
  description: string;
  hindiDescription: string;
  keyHint: string;
  unlockLevel: number;
  unlockCostCoins: number;
  unlockCostGems: number;
  cooldown: number;
  duration: number;
  accentColor: string;
  isSpecial: boolean;
}

export interface UpgradeDef {
  key: UpgradeKey;
  name: string;
  hindiName: string;
  description: string;
  hindiDescription: string;
  maxLevel: number;
  baseCostCoins: number;
  costStepCoins: number;
  gemCostFromLevel: number;
  accentColor: string;
}

export interface AchievementDef {
  id: string;
  title: string;
  hindiTitle: string;
  description: string;
  hindiDescription: string;
  target: number;
  rewardCoins: number;
  rewardGems: number;
}

export interface DialogueLine {
  speaker: string;
  speakerHi: string;
  role: string;
  roleHi: string;
  accentColor: string;
  text: string;
  textHi: string;
}

export interface StoryChapterDef {
  worldId: WorldId;
  chapterNumber: number;
  triggerLevel: number;
  title: string;
  hindiTitle: string;
  npcName: string;
  npcNameHi: string;
  missionSummary: string;
  missionSummaryHi: string;
  lines: DialogueLine[];
}

export interface StoryMemoryDef {
  id: string;
  worldId: WorldId;
  levelNumber: number;
  title: string;
  hindiTitle: string;
  lore: string;
  loreHi: string;
  relicName: string;
  relicNameHi: string;
}

export interface SecretMissionDef {
  id: string;
  title: string;
  hindiTitle: string;
  description: string;
  hindiDescription: string;
  worldId: WorldId;
  levelNumber: number;
  target: number;
  metric:
    | 'enemies_defeated'
    | 'combos_landed'
    | 'breakables_smashed'
    | 'switches_activated'
    | 'transformations_used'
    | 'treasure_rooms'
    | 'no_hit_clear'
    | 'survival_wave'
    | 'time_attack_clears'
    | 'secret_boss';
  rewardCoins: number;
  rewardGems: number;
}

export type ShadowChallengeRestriction =
  | 'no_double_jump'
  | 'swift_shadow'
  | 'glass_cannon'
  | 'no_specials'
  | 'extra_traps'
  | 'melee_trial';

export interface ShadowChallengeDef {
  id: string;
  title: string;
  hindiTitle: string;
  description: string;
  hindiDescription: string;
  levelNumber: number;
  restriction: ShadowChallengeRestriction;
  timeLimitSec: number;
  rewardCoins: number;
  rewardGems: number;
}

export interface PlatformDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'solid' | 'crumble' | 'moving' | 'gate_barrier' | 'fragile_bridge' | 'elevator';
  moveDx?: number;
  moveDy?: number;
  moveSpeed?: number;
  switchId?: string;
  elevatorMinY?: number;
  elevatorMaxY?: number;
  elevatorSpeed?: number;
}

export interface HiddenWallDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  treasureRoomId?: string;
}

export interface JumpPadDef {
  id: string;
  x: number;
  y: number;
  w: number;
  power?: number;
}

export interface BreakableDef {
  id: string;
  kind: 'crate' | 'crystal' | 'urn' | 'breakable_wall' | 'explosive_barrel' | 'treasure_container';
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  loot: 'coins' | 'gem' | 'heart' | 'energy';
  explosionRadius?: number;
  revealsSecretId?: string;
}

export interface EnvSwitchDef {
  id: string;
  x: number;
  y: number;
  targetPlatformId?: string;
  opensSecret?: boolean;
}

export interface ShadowZoneDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind?: 'alcove' | 'canopy' | 'mist';
}

export interface DoorDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'key' | 'switch' | 'timed' | 'puzzle';
  durationSec?: number;
  puzzleId?: string;
}

export interface LeverDef {
  id: string;
  x: number;
  y: number;
  targetDoorId?: string;
  targetPlatformId?: string;
  opensSecret?: boolean;
  timedSec?: number;
}

export interface PressurePlateDef {
  id: string;
  x: number;
  y: number;
  w: number;
  targetDoorId?: string;
  targetPlatformId?: string;
  timedSec?: number;
  requiresBlock?: boolean;
}

export interface PushBlockDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LightNodeDef {
  id: string;
  kind: 'emitter' | 'mirror' | 'receptor';
  x: number;
  y: number;
  dirX?: number;
  dirY?: number;
  angleDeg?: number;
  targetDoorId?: string;
  puzzleId?: string;
}

export interface SymbolPillarDef {
  id: string;
  x: number;
  y: number;
  symbolIndex: number;
  puzzleId: string;
  expectedOrder: number;
  targetDoorId?: string;
}

export interface TrapDef {
  id: string;
  kind: 'spikes' | 'timed_spikes' | 'pendulum' | 'sawblade';
  x: number;
  y: number;
  w: number;
  h: number;
  cycleOffset?: number;
  period?: number;
  armLength?: number;
  swingAngle?: number;
  moveDx?: number;
  moveDy?: number;
}

export type EnemyKind =
  | 'prowler'
  | 'swooper'
  | 'sentinel'
  | 'stalker'
  | 'crusher'
  | 'splitter'
  | 'hunter'
  | 'archer'
  | 'demon'
  | 'guardian'
  | 'assassin'
  | 'elite_warrior';

export interface EnemyDef {
  id: string;
  kind: EnemyKind;
  x: number;
  y: number;
  patrolMinX: number;
  patrolMaxX: number;
  speed?: number;
  ceilingY?: number;
  floorY?: number;
  maxHp?: number;
  isMiniBoss?: boolean;
  miniBossName?: string;
  visionRange?: number;
}

export type BossKind =
  | 'forest_warden'
  | 'clockwork_reaper'
  | 'abyss_golem'
  | 'vampire_sovereign'
  | 'eclipse_overlord'
  | 'ancient_architect';

export interface BossDef {
  id: string;
  kind: BossKind;
  name: string;
  hindiName: string;
  title: string;
  hindiTitle: string;
  maxHp: number;
  x: number;
  y: number;
  arenaMinX: number;
  arenaMaxX: number;
  floorY: number;
  accentColor: string;
  isSecretBoss?: boolean;
}

export interface CollectibleDef {
  id: string;
  x: number;
  y: number;
  secret?: boolean;
  memoryId?: string;
}

export interface CheckpointDef {
  id: string;
  x: number;
  y: number;
}

export interface ExitGateDef {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LevelDef {
  number: number;
  worldId: WorldId;
  worldIndex: number;
  stageInWorld: number;
  title: string;
  hindiHint?: string;
  archetype: string;
  weather?: WeatherKind;
  parTimeSec?: number;
  width: number;
  height: number;
  spawnX: number;
  spawnY: number;
  shadowDelay: number;
  platforms: PlatformDef[];
  hiddenWalls: HiddenWallDef[];
  jumpPads?: JumpPadDef[];
  breakables?: BreakableDef[];
  switches?: EnvSwitchDef[];
  shadowZones?: ShadowZoneDef[];
  doors?: DoorDef[];
  levers?: LeverDef[];
  pressurePlates?: PressurePlateDef[];
  pushBlocks?: PushBlockDef[];
  lightNodes?: LightNodeDef[];
  symbolPillars?: SymbolPillarDef[];
  traps: TrapDef[];
  enemies: EnemyDef[];
  boss?: BossDef;
  keys: CollectibleDef[];
  coins: CollectibleDef[];
  gems?: CollectibleDef[];
  memoryOrb?: CollectibleDef;
  checkpoints: CheckpointDef[];
  exitGate: ExitGateDef;
  levelRole?: 'standard' | 'special_challenge' | 'milestone_boss';
  mechanicFocus?: string;
  mechanicFocusHi?: string;
  specialChallengeId?: SpecialChallengeId;
}

export interface InputState {
  left: boolean;
  right: boolean;
  down: boolean;
  jumpHeld: boolean;
  jumpJustPressed: boolean;
  jumpJustReleased: boolean;
  dashJustPressed: boolean;
  specialJustPressed: boolean;
  cycleSpecialJustPressed?: boolean;
  attackHeld?: boolean;
  attackJustPressed?: boolean;
  attackJustReleased?: boolean;
  heavyJustPressed?: boolean;
  transformJustPressed?: boolean;
  interactJustPressed?: boolean;
  skipCinematicJustPressed?: boolean;
}

export interface ShadowSample {
  t: number;
  x: number;
  y: number;
  facing: 1 | -1;
  onWall: boolean;
  inAir: boolean;
}

export interface GhostSample {
  t: number; // tenths of a second rounded
  x: number;
  y: number;
  f: 1 | -1;
}

export interface GhostReplayData {
  levelNumber: number;
  bestTime: number;
  samples: GhostSample[];
}

export interface DashGhost {
  active: boolean;
  x: number;
  y: number;
  facing: 1 | -1;
  life: number;
  maxLife: number;
  color: string;
}

export interface PlayerAttackState {
  kind: AttackKind;
  timer: number;
  duration: number;
  cooldown: number;
  comboStep: 0 | 1 | 2 | 3;
  comboWindow: number;
  chargeTime: number;
  hitIds: string[];
  facing: 1 | -1;
  arcAngle: number;
  hitboxX: number;
  hitboxY: number;
  hitboxW: number;
  hitboxH: number;
  damage: number;
  isCrit: boolean;
  armorBreak: boolean;
}

export interface PlayerProjectile {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  damage: number;
  color: string;
  glow: string;
  pierce: boolean;
  hitIds: string[];
}

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: 1 | -1;
  onGround: boolean;
  onWallDir: -1 | 0 | 1;
  coyoteTimer: number;
  jumpBufferTimer: number;
  wallJumpLockTimer: number;
  airJumpsLeft: number;
  maxAirJumps: number;
  dashTimer: number;
  dashCooldown: number;
  dashMaxCooldown: number;
  slideTimer: number;
  isSliding: boolean;
  shieldCharges: number;
  shieldTimer: number;
  invisTimer: number;
  timeSlowTimer: number;
  specialCooldown: number;
  specialMaxCooldown: number;
  equippedSpecial: SpecialAbilityId;
  // v3.0 Combat & Shadow Transformation 2.0
  weaponId: WeaponId;
  weaponLevel: number;
  attack: PlayerAttackState;
  attackBufferTimer: number;
  heavyBufferTimer: number;
  slamActive: boolean;
  comboCount: number;
  comboDisplayTimer: number;
  dodgeWindowTimer: number;
  shadowEnergy: number; // 0..100
  transformed: boolean;
  transformTimer: number;
  transformMaxDuration: number;
  transformCooldown: number;
  secondWindUsed: boolean;
  // Core vitality & visuals
  invulnTimer: number;
  hitFlashTimer: number;
  scaleX: number;
  scaleY: number;
  walkDist: number;
  hearts: number;
  maxHearts: number;
  scarfPoints: Array<{ x: number; y: number }>;
  hasMovedSinceReset: boolean;
  animState: 'alive' | 'dying' | 'respawning' | 'ascending';
  animTimer: number;
  respawnSpiralTimer: number;
  // v7.0 Advanced Physics & Stealth State
  wallCoyoteTimer?: number;
  wallCoyoteDir?: -1 | 0 | 1;
  isHiddenInShadow?: boolean;
  stealthBonusTimer?: number;
  noiseLevel?: number;
  landingImpact?: number;
  // v8.0 Advanced 15-State Animation & Surface Tracking
  animPhase?: PlayerAnimPhase;
  prevAnimPhase?: PlayerAnimPhase;
  animBlend?: number;
  animCycle?: number;
  landTimer?: number;
  dodgeAnimTimer?: number;
  surfaceKind?: SurfaceKind;
}

export interface ShadowCopyState {
  active: boolean;
  warningTimer: number;
  elapsedMoving: number;
  x: number;
  y: number;
  facing: 1 | -1;
  onWall: boolean;
  inAir: boolean;
  trail: ShadowSample[];
  headIndex: number;
  pulsePhase: number;
  proximityPulseTimer?: number;
}

export interface RuntimePlatform extends PlatformDef {
  baseX: number;
  baseY: number;
  vx: number;
  vy: number;
  movePhase: number;
  crumbleState: 'solid' | 'shaking' | 'fallen';
  crumbleTimer: number;
  gateOpen?: boolean;
  elevatorTriggered?: boolean;
  elevatorDir?: -1 | 1;
  elevatorCooldown?: number;
}

export interface RuntimeHiddenWall extends HiddenWallDef {
  revealed: boolean;
  alpha: number;
}

export interface RuntimeJumpPad extends JumpPadDef {
  bounceTimer: number;
}

export interface RuntimeBreakable extends BreakableDef {
  maxHp: number;
  broken: boolean;
  hitFlashTimer: number;
}

export interface RuntimeEnvSwitch extends EnvSwitchDef {
  activated: boolean;
  glowTimer: number;
}

export interface RuntimeDoor extends DoorDef {
  open: boolean;
  openProgress: number;
  remainingSec: number;
}

export interface RuntimeLever extends LeverDef {
  pulled: boolean;
  cooldown: number;
}

export interface RuntimePressurePlate extends PressurePlateDef {
  pressed: boolean;
  depressProgress: number;
  holdTimer: number;
}

export interface RuntimePushBlock extends PushBlockDef {
  vx: number;
  vy: number;
  onGround: boolean;
}

export interface RuntimeLightNode extends LightNodeDef {
  angleDeg: number;
  energized: boolean;
  cooldown: number;
}

export interface LightBeamSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  energized: boolean;
}

export interface RuntimeSymbolPillar extends SymbolPillarDef {
  activated: boolean;
  flashErrorTimer: number;
  cooldown: number;
}

export interface NoisePulse {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
}

export interface RuntimeTrap extends TrapDef {
  timer: number;
  state: 'idle' | 'telegraph' | 'active';
  bobX: number;
  bobY: number;
  angle: number;
  baseX: number;
  baseY: number;
}

export interface RuntimeEnemy extends EnemyDef {
  hp: number;
  maxHp: number;
  dead: boolean;
  koTimer: number;
  hitFlashTimer: number;
  burnTimer: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  baseY: number;
  state:
    | 'patrol'
    | 'chase'
    | 'telegraph'
    | 'attack'
    | 'recover'
    | 'defend'
    | 'dodge'
    | 'search'
    | 'retreat';
  stateTimer: number;
  animPhase: number;
  aimX: number;
  aimY: number;
  blinkTargetX: number;
  blinkTargetY: number;
  alertTimer: number;
  jumpCooldown: number;
  dodgeCooldown: number;
  cloaked: boolean;
  lastSeenPlayerX: number;
  onGround: boolean;
  // v7.0 Smart AI & Stealth
  alertness?: number; // 0..100
  investigateX?: number | null;
  searchTimer?: number;
  reactCooldown?: number;
  stealthKilled?: boolean;
  // v8.0 Enemy Animation State
  animKind?: EnemyAnimPhase;
  animBlend?: number;
  enemyStepTimer?: number;
}

export type BossWeaknessKind = 'fire' | 'crystal' | 'heavy' | 'light' | 'shadow';

export interface RuntimeBoss extends BossDef {
  hp: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: 1 | -1;
  phase: 1 | 2 | 3;
  state:
    | 'intro'
    | 'idle'
    | 'phase_shift'
    | 'guard'
    | 'stunned'
    | 'telegraph_dash'
    | 'dash'
    | 'telegraph_slam'
    | 'slam'
    | 'telegraph_barrage'
    | 'barrage'
    | 'vulnerable'
    | 'defeated';
  stateTimer: number;
  introBannerTimer: number;
  phaseBannerTimer: number;
  attackCounter: number;
  hitFlashTimer: number;
  invulnTimer: number;
  animPhase: number;
  defeatTimer: number;
  sealX: number;
  sealY: number;
  sealActive: boolean;
  critWindowTimer: number;
  // v7.0 Boss AI Evolution
  guardTimer?: number;
  stunTimer?: number;
  armorBroken?: boolean;
  weakness?: BossWeaknessKind;
  specialCooldown?: number;
  uniqueRewardRelic?: string;
}

export interface ShadowProjectile {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  radius: number;
  gravity: number;
  color: string;
  leavesPuddle?: boolean;
}

export interface HazardPuddle {
  active: boolean;
  x: number;
  y: number;
  w: number;
  life: number;
  maxLife: number;
}

export interface ShockwaveRing {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  gravity: number;
}

export interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  text: string;
  color: string;
}

export type GameEventType =
  | 'jump'
  | 'double_jump'
  | 'wall_jump'
  | 'dash'
  | 'slide'
  | 'spring_pad'
  | 'shield_activate'
  | 'shield_break'
  | 'invis_activate'
  | 'timeslow_activate'
  | 'sword_swing'
  | 'heavy_swing'
  | 'charged_wave'
  | 'ground_slam'
  | 'enemy_hit'
  | 'enemy_crit'
  | 'enemy_block'
  | 'enemy_ko'
  | 'perfect_dodge'
  | 'transform_start'
  | 'eclipse_finisher'
  | 'breakable_smash'
  | 'switch_activate'
  | 'thunder'
  | 'memory_found'
  | 'wave_clear'
  | 'land'
  | 'footstep'
  | 'coin'
  | 'gem'
  | 'key'
  | 'secret'
  | 'checkpoint'
  | 'shadow_warn'
  | 'shadow_spawn'
  | 'trap_telegraph'
  | 'sentinel_charge'
  | 'sentinel_fire'
  | 'stalker_blink'
  | 'crusher_slam'
  | 'boss_roar'
  | 'boss_hit'
  | 'boss_defeat'
  | 'hurt'
  | 'gate_unlock'
  | 'victory'
  | 'gameover'
  | 'mount_summon'
  | 'magic_cast'
  | 'potion_drink'
  | 'craft_anvil'
  | 'chest_open'
  | 'zone_transition'
  | 'finisher_strike'
  // v7.0 Gameplay Evolution SFX
  | 'barrel_explode'
  | 'stealth_takedown'
  | 'enemy_alert'
  | 'door_open'
  | 'lever_pull'
  | 'puzzle_solve'
  | 'puzzle_fail'
  | 'mirror_rotate'
  | 'block_slide'
  | 'wall_break'
  | 'boss_guard'
  | 'boss_stun'
  // v8.0 Living World & Immersive Audio SFX
  | 'footstep_grass'
  | 'footstep_stone'
  | 'footstep_wood'
  | 'footstep_crystal'
  | 'footstep_metal'
  | 'water_splash'
  | 'torch_ignite'
  | 'foliage_rustle'
  | 'bridge_move'
  | 'enemy_step'
  | 'thunder_clap'
  | 'bird_chirp'
  | 'cinematic_cue'
  // v9.0 Precision Platformer Trap & Restart SFX
  | 'floor_phase_warn'
  | 'floor_vanish'
  | 'fake_floor_crack'
  | 'hidden_trap_telegraph'
  | 'hidden_trap_snap'
  | 'crusher_lock'
  | 'shifter_toggle'
  | 'surprise_twist'
  | 'instant_restart'
  // v10.0 Special Challenges & Boss Trap Encounters SFX
  | 'temp_checkpoint'
  | 'temp_checkpoint_expire'
  | 'platform_reverse'
  | 'fake_exit_trigger'
  | 'env_phase_shift'
  | 'sonar_ping'
  | 'trap_boss_pattern'
  | 'trap_boss_seal'
  | 'trap_boss_defeat'
  // Retro Chiptune Trap, Shadow Proximity & Weapon Combo SFX
  | 'trap_spike_activate'
  | 'trap_pendulum_whoosh'
  | 'trap_sawblade_whir'
  | 'shadow_proximity_warn'
  | 'weapon_combo_step'
  | 'weapon_combo_hit'
  | 'weapon_combo_milestone';

export interface GameEvent {
  type: GameEventType;
  intensity?: number;
  pitch?: number;
}

export type DailyModifierId =
  | 'swift_shadow'
  | 'no_hit_trial'
  | 'coin_rush'
  | 'boss_slayer'
  | 'daily_gauntlet';

export type DailyDifficulty = 'standard' | 'hard' | 'extreme';

export interface DailyChallengeDef {
  dateKey: string;
  id: string;
  title: string;
  hindiTitle: string;
  description: string;
  hindiDescription: string;
  levelNumber: number;
  modifier: DailyModifierId;
  rewardCoins: number;
  rewardGems?: number;
  targetCoins?: number;
  maxTimeSec?: number;
  maxLives?: number;
  difficulty?: DailyDifficulty;
  worldId?: WorldId;
  trapCombo?: string[];
  trapComboHi?: string[];
  isFeaturedDaily?: boolean;
  seed?: number;
}

export interface SurvivalMilestoneDef {
  id: string;
  title: string;
  hindiTitle: string;
  description: string;
  hindiDescription: string;
  metric: 'distance' | 'score' | 'time';
  target: number;
  rewardCoins: number;
  rewardGems: number;
  unlocksSkinId?: SkinId;
}

export type LocalLeaderboardMode = 'endless_survival' | 'daily_challenge';

export interface LocalLeaderboardEntry {
  id: string;
  submissionKey: string;
  mode: LocalLeaderboardMode;
  score: number;
  distanceM?: number;
  survivalTimeSec?: number;
  clearTimeSec?: number;
  dateKey?: string;
  challengeTitle?: string;
  recordedAt: string;
  source: 'local';
}

export interface EndlessSurvivalState {
  seed: number;
  chunkIndex: number;
  nextChunkX: number;
  maxPlayerX: number;
  distanceM: number;
  score: number;
  difficultyTier: number;
  speedScale: number;
  trapsPassed: number;
  lastChunkKind: string;
  bestScoreSnapshot: number;
}

export interface RunStatsDelta {
  enemiesDefeated: number;
  totalDamageDealt: number;
  combosLanded: number;
  maxCombo: number;
  transformationsUsed: number;
  breakablesSmashed: number;
  switchesActivated: number;
  survivalWaveReached: number;
  memoryFoundId: string | null;
  treasureRoomIds: string[];
  ghostSamples: GhostSample[];
  // v7.0 Run Tracking
  stealthTakedowns?: number;
  puzzlesSolvedIds?: string[];
  miniBossesDefeatedIds?: string[];
  bossRelicEarned?: string | null;
  ngPlusLevel?: number;
}

export interface RunSnapshot {
  outcome: 'victory' | 'gameover';
  gameMode: GameMode;
  levelNumber: number;
  levelTitle: string;
  worldName: string;
  clearTime: number;
  parTimeSec: number | null;
  timeAttackMedal: 'gold' | 'silver' | 'bronze' | null;
  stars: 0 | 1 | 2 | 3;
  xpEarned: number;
  leveledUpTo: number | null;
  coinsCollected: number;
  totalCoins: number;
  gemsCollected: number;
  totalGems: number;
  keysCollected: number;
  totalKeys: number;
  secretsFound: number;
  totalSecrets: number;
  heartsRemaining: number;
  damageTaken: number;
  enemiesDefeated: number;
  maxCombo: number;
  survivalWaveReached: number;
  bossDefeatedName: string | null;
  bossRewardCoins: number;
  bossRewardGems: number;
  isSecretBossVictory: boolean;
  alternateEndingTriggered: boolean;
  defeatReason: string;
  isGrandVictory: boolean;
  newlyUnlockedLevel: number | null;
  newlyUnlockedAbilities: AbilityId[];
  newlyUnlockedWeapons: WeaponId[];
  memoryDiscoveredTitle: string | null;
  dailyChallengeId: string | null;
  dailyCompleted: boolean;
  dailyRewardCoins: number;
  dailyRewardGems?: number;
  dailyBestTimeSec?: number | null;
  shadowChallengeId: string | null;
  shadowChallengeCompleted: boolean;
  ghostBestTime: number | null;
  newBestTime: boolean;
  // Endless Survival & Personal Records
  endlessScore?: number;
  endlessDistanceM?: number;
  endlessSurvivalTimeSec?: number;
  endlessPreviousBestScore?: number;
  endlessPreviousBestDistance?: number;
  isNewPersonalRecord?: boolean;
  newlyUnlockedSkins?: SkinId[];
  survivalMilestonesEarned?: Array<{
    id: string;
    title: string;
    coins: number;
    gems: number;
  }>;
  worldCompletedReward?: {
    worldId: WorldId;
    worldName: string;
    coins: number;
    gems: number;
    relic: string;
  } | null;
}

export interface HudSnapshot {
  gameMode: GameMode;
  levelNumber: number;
  levelTitle: string;
  worldId: WorldId;
  worldName: string;
  weather: WeatherKind;
  hearts: number;
  maxHearts: number;
  keysCollected: number;
  totalKeys: number;
  coinsCollected: number;
  totalCoins: number;
  gemsCollected: number;
  totalGems: number;
  shadowActive: boolean;
  shadowCountdown: number;
  shadowDistance: number;
  checkpointReached: boolean;
  gateUnlocked: boolean;
  elapsedTime: number;
  timeLimitSec: number | null;
  survivalWave: number;
  survivalEnemiesLeft: number;
  // v3.0 Combat & Transformation HUD
  weaponId: WeaponId;
  comboCount: number;
  chargeRatio: number;
  shadowEnergy: number;
  transformed: boolean;
  transformTimer: number;
  transformCooldown: number;
  ghostDeltaSec: number | null;
  // v2.0 Abilities HUD
  airJumpsLeft: number;
  canDoubleJump: boolean;
  canDash: boolean;
  dashCooldown: number;
  dashMaxCooldown: number;
  equippedSpecial: SpecialAbilityId;
  specialUnlocked: boolean;
  specialCooldown: number;
  specialMaxCooldown: number;
  shieldCharges: number;
  invisActive: boolean;
  timeSlowActive: boolean;
  // Boss HUD
  bossName: string | null;
  bossTitle: string | null;
  bossIntroTimer: number;
  bossPhaseBannerTimer: number;
  bossHp: number;
  bossMaxHp: number;
  bossPhase: 1 | 2 | 3;
  bossVulnerable: boolean;
  bossCritWindow: boolean;
  dailyTitle: string | null;
  challengeTitle: string | null;
  combatIntensity: number; // 0..1 for adaptive audio
  // Endless Survival HUD Telemetry
  endlessScore?: number;
  endlessDistanceM?: number;
  endlessSpeedScale?: number;
  endlessBestScore?: number;
}

export interface LevelProgress {
  bestTime: number;
  coinsCollected: number;
  totalCoins: number;
  gemsCollected: number;
  stars: 1 | 2 | 3;
  secretFound: boolean;
}

export interface UpgradeLevels {
  dash_mastery: number;
  shield_fortitude: number;
  phantom_veil: number;
  chrono_warp: number;
  vitality_core: number;
  treasure_magnet: number;
}

export type SkillTreeLevels = Record<SkillNodeId, number>;

export interface PlayerStats {
  enemiesDefeated: number;
  totalDamageDealt: number;
  combosLanded: number;
  maxCombo: number;
  transformationsUsed: number;
  breakablesSmashed: number;
  switchesActivated: number;
  survivalWavesCleared: number;
  timeAttackClears: number;
}

export interface DailyLoginStreakState {
  currentStreak: number;
  longestStreak: number;
  lastClaimDateKey: string | null;
  totalClaims: number;
  lastRewardCoins?: number;
  lastRewardEmbers?: number;
}

export interface SaveData {
  saveVersion: number;
  unlockedLevel: number;
  totalCoins: number;
  totalGems: number;
  totalEmbers?: number;
  xp: number;
  playerLevel: number;
  ownedSkins: SkinId[];
  selectedSkin: SkinId;
  unlockedAbilities: AbilityId[];
  equippedSpecial: SpecialAbilityId;
  upgrades: UpgradeLevels;
  // v3.0 Armory, Skill Tree, Story, Modes, Replays & Settings
  ownedWeapons: WeaponId[];
  equippedWeapon: WeaponId;
  weaponLevels: Partial<Record<WeaponId, number>>;
  skillTree: SkillTreeLevels;
  storyChaptersSeen: number[];
  discoveredMemories: string[];
  discoveredTreasureRooms: string[];
  completedSecretMissions: string[];
  claimedSecretMissions: string[];
  completedShadowChallenges: string[];
  survivalBestWave: number;
  survivalBestKills: number;
  timeAttackBests: Record<number, number>;
  ghostReplays: Record<number, GhostReplayData>;
  ghostReplayEnabled: boolean;
  secretBossDefeated: boolean;
  alternateEndingUnlocked: boolean;
  rareRelics: string[];
  stats: PlayerStats;
  // Core campaign & settings
  completedLevels: Record<number, LevelProgress>;
  bossesDefeated: number[];
  completedDailyDates: string[];
  dailyStreak: number;
  loginStreak?: DailyLoginStreakState;
  unlockedAchievements: string[];
  claimedAchievements: string[];
  totalAbilitiesUsed: number;
  totalSecretsFound: number;
  lastSavedAt: string;
  soundEnabled: boolean;
  musicEnabled: boolean;
  sfxVolume: number;
  musicVolume: number;
  touchControlsMode: TouchControlsMode;
  touchSensitivity: number;
  touchControlStyle?: TouchControlStyle;
  touchControlOpacity?: number;
  touchControlMargin?: TouchControlMargin;
  customTouchLayout?: CustomTouchLayout;
  touchJoystickSensitivity?: number;
  hapticsEnabled?: boolean;
  trollMode?: TrollModeSaveState;
  realtyRush?: RealtyRushSaveState;
  shadowRunner?: ShadowRunnerSaveState;
  lastSelectedHomeGame?: 'runner' | 'shadow' | 'troll';
  graphicsQuality: GraphicsQuality;
  particleDensity?: ParticleDensity;
  reducedShake: boolean;
  reducedEffects?: boolean;
  weatherAudioEnabled?: boolean;
  language: Language;
  // v5.0 Open World Adventure State
  openWorld?: OpenWorldSaveState;
  // v7.0 New Game Plus, Stealth, Puzzles & Mini-Bosses
  ngPlusUnlocked?: boolean;
  ngPlusActive?: boolean;
  ngPlusCycle?: number;
  ngPlusRelics?: string[];
  puzzlesSolved?: string[];
  stealthTakedowns?: number;
  miniBossesDefeated?: string[];
  claimedWorldRewards?: WorldId[];
  // Daily Challenge & Endless Survival Records (Local, Offline-First)
  lastDailyDateKey?: string | null;
  dailyBestTimes?: Record<string, number>;
  endlessBestScore?: number;
  endlessBestDistance?: number;
  endlessBestTime?: number;
  endlessTotalRuns?: number;
  claimedSurvivalMilestones?: string[];
  localLeaderboard?: LocalLeaderboardEntry[];
  submittedRecordIds?: string[];
}

export interface SimulationConfig {
  skinId: SkinId;
  weaponId: WeaponId;
  weaponLevel: number;
  unlockedAbilities: AbilityId[];
  equippedSpecial: SpecialAbilityId;
  upgrades: UpgradeLevels;
  skillTree: SkillTreeLevels;
  reducedShake: boolean;
  reducedEffects?: boolean;
  graphicsQuality: GraphicsQuality;
  particleDensity?: ParticleDensity;
  gameMode: GameMode;
  dailyChallenge: DailyChallengeDef | null;
  shadowChallenge: ShadowChallengeDef | null;
  ghostReplay: GhostReplayData | null;
  ngPlusLevel?: number;
}

export interface SimulationState {
  level: LevelDef;
  gameMode: GameMode;
  skinId: SkinId;
  unlockedAbilities: Set<AbilityId>;
  upgrades: UpgradeLevels;
  skillTree: SkillTreeLevels;
  reducedShake: boolean;
  reducedEffects?: boolean;
  graphicsQuality: GraphicsQuality;
  particleDensity: ParticleDensity;
  dailyChallenge: DailyChallengeDef | null;
  shadowChallenge: ShadowChallengeDef | null;
  phase: 'playing' | 'victory' | 'gameover';
  player: PlayerState;
  shadow: ShadowCopyState;
  platforms: RuntimePlatform[];
  hiddenWalls: RuntimeHiddenWall[];
  jumpPads: RuntimeJumpPad[];
  breakables: RuntimeBreakable[];
  switches: RuntimeEnvSwitch[];
  traps: RuntimeTrap[];
  enemies: RuntimeEnemy[];
  boss: RuntimeBoss | null;
  projectiles: ShadowProjectile[];
  playerProjectiles: PlayerProjectile[];
  puddles: HazardPuddle[];
  shockwaves: ShockwaveRing[];
  dashGhosts: DashGhost[];
  keysCollected: Set<string>;
  coinsCollected: Set<string>;
  gemsCollected: Set<string>;
  checkpointsActivated: Set<string>;
  memoryCollected: boolean;
  treasureRoomsDiscovered: Set<string>;
  respawnX: number;
  respawnY: number;
  gateUnlocked: boolean;
  elapsedTime: number;
  timeLimitSec: number | null;
  worldTimeScale: number;
  damageTaken: number;
  abilitiesUsedThisRun: number;
  // v3.0 Mode, Weather, Ghost & Combat Run Tracking
  survivalWave: number;
  survivalWaveTimer: number;
  weather: WeatherKind;
  lightningFlash: number;
  lightningTimer: number;
  ghostReplay: GhostReplayData | null;
  ghostX: number;
  ghostY: number;
  ghostFacing: 1 | -1;
  ghostActive: boolean;
  recordedGhost: GhostSample[];
  ghostRecordAccum: number;
  enemiesDefeatedThisRun: number;
  damageDealtThisRun: number;
  combosLandedThisRun: number;
  maxComboThisRun: number;
  transformationsUsedThisRun: number;
  breakablesSmashedThisRun: number;
  switchesActivatedThisRun: number;
  combatIntensity: number;
  // Effects & Camera
  hitstopTimer: number;
  trauma: number;
  shakeClock?: number;
  damageFlashTimer?: number;
  deathSlowMoActive?: boolean;
  deathFadeProgress?: number;
  emberChainCount?: number;
  emberChainTimer?: number;
  collectPopups?: Array<{
    active: boolean;
    x: number;
    y: number;
    life: number;
    maxLife: number;
    color: string;
    isGem: boolean;
  }>;
  cameraX: number;
  cameraY: number;
  defeatReason: string;
  endDelayTimer: number;
  pendingEndPhase: 'victory' | 'gameover' | null;
  particles: Particle[];
  particleCursor: number;
  floatingTexts: FloatingText[];
  stepSoundTimer: number;
  events: GameEvent[];
  // v7.0 Interactive World, Stealth, Puzzles & New Game+
  shadowZones: ShadowZoneDef[];
  doors: RuntimeDoor[];
  levers: RuntimeLever[];
  pressurePlates: RuntimePressurePlate[];
  pushBlocks: RuntimePushBlock[];
  lightNodes: RuntimeLightNode[];
  lightBeams: LightBeamSegment[];
  symbolPillars: RuntimeSymbolPillar[];
  noisePulses: NoisePulse[];
  puzzlesSolvedThisRun: Set<string>;
  stealthTakedownsThisRun: number;
  miniBossesDefeatedThisRun: Set<string>;
  ngPlusLevel: number;
  bossRelicEarned: string | null;
  // v8.0 Living World & Immersive Experience State
  livingWorld?: LivingWorldState;
  // v9.0 Precision Platformer Trap Patterns, Dynamic Obstacles & Surprise Twists
  precision?: PrecisionWorldState;
  // v10.0 Special Challenge Levels, Boss Trap Encounters & New Mechanics
  specialChallenge?: SpecialChallengeRuntimeState;
  // Endless Survival Procedural Corridor State
  endlessSurvival?: EndlessSurvivalState;
}

export type PrecisionMechanicId =
  | 'cascade_spikes'
  | 'disappearing_floors'
  | 'fake_safe_zones'
  | 'hidden_traps'
  | 'reactive_obstacles'
  | 'moving_combos'
  | 'surprise_endings';

export interface LevelMechanicProfile {
  levelNumber: number;
  primaryMechanic: PrecisionMechanicId;
  activeMechanics: PrecisionMechanicId[];
  difficultyTier: number; // 1..10 gradual curve
  cadenceMultiplier: number; // 0.85..1.35 rhythm speed
  hasSurpriseEnding: boolean;
}

export interface DisappearingFloor {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  cycleSec: number;
  solidDuration: number;
  warnDuration: number;
  phaseOffset: number;
  timer: number;
  state: 'solid' | 'warning' | 'gone';
  alpha: number;
}

export interface FakeSafeZone {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  state: 'disguised' | 'cracking' | 'collapsed';
  timer: number;
  crackDelay: number;
  respawnDelay: number;
  revealKind: 'bounce_save' | 'spike_drop' | 'pit_reveal';
  bounceCooldown: number;
}

export interface HiddenProximityTrap {
  id: string;
  kind: 'pop_spikes' | 'ceiling_dart' | 'shadow_snap';
  x: number;
  y: number;
  w: number;
  h: number;
  triggerRadius: number;
  telegraphSec: number;
  activeSec: number;
  rearmSec: number;
  state: 'dormant' | 'telegraph' | 'sprung' | 'rearming';
  timer: number;
  projX: number;
  projY: number;
  projVy: number;
}

export interface ReactiveObstacle {
  id: string;
  kind: 'tracking_crusher' | 'jump_shifter' | 'proximity_saw' | 'sweep_laser';
  x: number;
  y: number;
  w: number;
  h: number;
  baseX: number;
  baseY: number;
  targetX: number;
  targetY: number;
  vx: number;
  vy: number;
  state: 'idle' | 'telegraph' | 'active' | 'returning';
  timer: number;
  toggled: boolean;
  progress: number;
  angle: number;
  triggerRange: number;
  maxDropY: number;
  speed: number;
}

export interface CascadeSpikeNode {
  id: string;
  groupId: string;
  x: number;
  y: number;
  w: number;
  h: number;
  period: number;
  phaseOffset: number;
  timer: number;
  state: 'idle' | 'telegraph' | 'active';
}

export interface SurpriseEndingEvent {
  id: string;
  kind: 'false_ledge_bounce' | 'gate_guard_wave' | 'clutch_crusher';
  triggerX: number;
  x: number;
  y: number;
  w: number;
  h: number;
  triggered: boolean;
  resolved: boolean;
  timer: number;
  telegraphSec: number;
  activeSec: number;
  state: 'waiting' | 'telegraph' | 'active' | 'done';
}

export interface PrecisionWorldState {
  profile: LevelMechanicProfile;
  disappearingFloors: DisappearingFloor[];
  fakeSafeZones: FakeSafeZone[];
  hiddenTraps: HiddenProximityTrap[];
  reactiveObstacles: ReactiveObstacle[];
  cascadeSpikes: CascadeSpikeNode[];
  surpriseEnding: SurpriseEndingEvent | null;
  jumpToggleCount: number;
  victoryBurstTimer: number;
  quickRestartFlash: number;
}

export type SpecialChallengeId =
  | 'sp_survival_clock'
  | 'sp_limited_platforms'
  | 'sp_invisible_labyrinth'
  | 'sp_shifting_world'
  | 'sp_precision_jumps'
  | 'boss_clockwork_reaper'
  | 'boss_mirage_warden'
  | 'boss_obsidian_weaver'
  | 'boss_eclipse_sovereign';

export type SpecialChallengeCategory = 'special_level' | 'boss_encounter';

export interface SpecialChallengeDef {
  id: SpecialChallengeId;
  category: SpecialChallengeCategory;
  tier: 1 | 2 | 3 | 4;
  title: string;
  hindiTitle: string;
  subtitle: string;
  worldId: WorldId;
  mechanicsSummary: string;
  survivalTargetSec?: number;
  rewardCoins: number;
  rewardGems: number;
}

export interface TemporaryCheckpoint {
  id: string;
  x: number;
  y: number;
  durationSec: number;
  remainingSec: number;
  active: boolean;
  expired: boolean;
}

export interface MovingShadowObstacle {
  id: string;
  kind: 'shadow_pillar' | 'shadow_curtain' | 'shadow_orb_ring';
  x: number;
  y: number;
  w: number;
  h: number;
  baseX: number;
  baseY: number;
  moveDx: number;
  moveDy: number;
  speed: number;
  phase: number;
  active: boolean;
}

export interface ReversingPlatform {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  vx: number;
  vy: number;
  speed: number;
  axis: 'x' | 'y';
  dir: 1 | -1;
  reverseOnStep: boolean;
  stepCooldown: number;
  pulseIntervalSec: number;
  pulseTimer: number;
}

export interface InvisibleObstacle {
  id: string;
  kind: 'platform' | 'spike_block';
  x: number;
  y: number;
  w: number;
  h: number;
  revealAlpha: number;
  phasePeriod: number;
  phaseOffset: number;
  solidWhenHidden: boolean;
}

export interface FakeExitDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  triggered: boolean;
  dissolveTimer: number;
  ambushKind: 'shadow_wave' | 'spike_surge' | 'collapse_escape';
  ambushTimer: number;
  ambushActive: boolean;
  trueExitX: number;
  trueExitY: number;
}

export interface DynamicEnvShiftState {
  enabled: boolean;
  phase: 0 | 1; // 0: Normal Umbral, 1: Shifted Surge
  cycleSec: number;
  timer: number;
  warningSec: number;
  isWarning: boolean;
  gravityScale: number;
}

export interface TrapBossHazard {
  id: string;
  kind: 'beam_v' | 'beam_h' | 'crusher' | 'floor_wave' | 'shadow_wall';
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  state: 'telegraph' | 'active' | 'fade';
  timer: number;
  maxTimer: number;
}

export interface TrapBossSeal {
  id: string;
  x: number;
  y: number;
  activated: boolean;
  activeOrder: number;
  visible: boolean;
}

export interface TrapBossState {
  id: SpecialChallengeId;
  name: string;
  title: string;
  phase: 1 | 2 | 3;
  maxPhases: 3;
  patternIndex: number;
  patternTimer: number;
  patternCooldown: number;
  sealsActivated: number;
  sealsRequired: number;
  seals: TrapBossSeal[];
  hazards: TrapBossHazard[];
  defeated: boolean;
  coreX: number;
  coreY: number;
  pulseAngle: number;
}

export interface SpecialChallengeRuntimeState {
  challengeId: SpecialChallengeId | null;
  category: SpecialChallengeCategory | 'campaign_hybrid';
  title: string;
  survivalTargetSec: number | null;
  survivalElapsedSec: number;
  survivalCleared: boolean;
  temporaryCheckpoints: TemporaryCheckpoint[];
  savedPermanentRespawnX: number;
  savedPermanentRespawnY: number;
  movingShadowObstacles: MovingShadowObstacle[];
  reversingPlatforms: ReversingPlatform[];
  invisibleObstacles: InvisibleObstacle[];
  fakeExits: FakeExitDef[];
  envShift: DynamicEnvShiftState;
  sonarTimer: number;
  sonarRadius: number;
  trapBoss: TrapBossState | null;
}

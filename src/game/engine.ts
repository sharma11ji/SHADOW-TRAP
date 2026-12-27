import {
  computeCoinPitchMultiplier,
  computeJumpPitchMultiplier,
  computeShadowProximityAudio,
} from './audio';
import {
  ABILITY_BY_ID,
  PHYSICS,
  SKIN_BY_ID,
  TOTAL_LEVELS,
  WORLD_BY_ID,
} from './constants';
import { evaluateDailyChallengeSuccess } from './daily';
import {
  createEndlessSurvivalState,
  updateEndlessSurvivalCorridor,
} from './endlessSurvival';
import {
  MAX_COLLECT_POPUPS,
  addTraumaValue,
  computeDeathTimeScale,
  decayTrauma,
  getShakeIntensityForEvent,
  resolveAccessibilityEffects,
  smoothCameraFollow,
  stepEmberCollectionFeedback,
} from './gameFeel';
import {
  computeLevelStars,
  createDefaultSkillTree,
  createDefaultUpgrades,
  getEffectiveWeaponDamage,
} from './storage';
import { SECRET_BOSS_LEVEL, STORY_MEMORIES, WEAPON_BY_ID } from './v3data';
import {
  applyNewGamePlusModifiers,
  detonateExplosiveBarrel,
  emitNoisePulse,
  evaluateEnemyVision,
  getBossUniqueRelic,
  getBossWeakness,
  hasFloorAhead,
  hasObstacleAhead,
  hitSymbolPillar,
  isBossWeaknessExploited,
  isBreakableSolid,
  isDoorSolid,
  isEntityInActiveBand,
  isStealthTakedownEligible,
  recomputeLightBeams,
  rotateMirrorNode,
  triggerLever,
  updateDoors,
  updateElevators,
  updatePlayerStealthState,
  updatePushBlocksAndPlates,
  type V7WorldCallbacks,
} from './v7systems';
import {
  createLivingWorldState,
  getWalkableMovingBridge,
  stepLivingWorld,
  triggerCinematic,
  type LivingWorldCallbacks,
} from './livingWorld';
import {
  createPrecisionWorldState,
  getWalkablePrecisionFloor,
  resetPrecisionWorldOnRespawn,
  stepPrecisionWorld,
  type PrecisionCallbacks,
} from './precisionTraps';
import {
  createSpecialChallengeState,
  getWalkableSpecialFloor,
  resetSpecialChallengeOnRespawn,
  stepSpecialChallengeWorld,
  type SpecialChallengeCallbacks,
} from './specialChallenges';
import type {
  AbilityId,
  AttackKind,
  DailyChallengeDef,
  DashGhost,
  EnemyKind,
  FloatingText,
  GameEventType,
  GameMode,
  HazardPuddle,
  HudSnapshot,
  InputState,
  LevelDef,
  NoisePulse,
  Particle,
  PlayerProjectile,
  RunSnapshot,
  RunStatsDelta,
  RuntimeBoss,
  RuntimeBreakable,
  RuntimeDoor,
  RuntimeEnemy,
  RuntimeEnvSwitch,
  RuntimeHiddenWall,
  RuntimeJumpPad,
  RuntimeLever,
  RuntimeLightNode,
  RuntimePlatform,
  RuntimePressurePlate,
  RuntimePushBlock,
  RuntimeSymbolPillar,
  RuntimeTrap,
  ShadowProjectile,
  ShockwaveRing,
  SimulationConfig,
  SimulationState,
  SkinId,
  SpecialAbilityId,
  WeaponId,
} from './types';

const SPECIAL_ORDER: SpecialAbilityId[] = ['shadow_shield', 'invisibility', 'time_slow'];

function createParticlePool(): Particle[] {
  return Array.from({ length: PHYSICS.maxParticles }, () => ({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 0,
    maxLife: 1,
    size: 4,
    color: '#ffffff',
    gravity: 0,
  }));
}

function createProjectilePool(): ShadowProjectile[] {
  return Array.from({ length: PHYSICS.maxProjectiles }, () => ({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 0,
    radius: 8,
    gravity: 0,
    color: '#A855F7',
  }));
}

function createPlayerProjectilePool(): PlayerProjectile[] {
  return Array.from({ length: PHYSICS.maxPlayerProjectiles }, () => ({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    radius: 14,
    life: 0,
    damage: 30,
    color: '#38BDF8',
    glow: '#BAE6FD',
    pierce: true,
    hitIds: [],
  }));
}

function createPuddlePool(): HazardPuddle[] {
  return Array.from({ length: PHYSICS.maxPuddles }, () => ({
    active: false,
    x: 0,
    y: 0,
    w: 54,
    life: 0,
    maxLife: 2.2,
  }));
}

function createShockwavePool(): ShockwaveRing[] {
  return Array.from({ length: PHYSICS.maxShockwaves }, () => ({
    active: false,
    x: 0,
    y: 0,
    radius: 6,
    maxRadius: 120,
    life: 0,
    maxLife: 0.45,
    color: '#F43F5E',
  }));
}

function createDashGhostPool(): DashGhost[] {
  return Array.from({ length: PHYSICS.maxDashGhosts }, () => ({
    active: false,
    x: 0,
    y: 0,
    facing: 1,
    life: 0,
    maxLife: 0.22,
    color: '#38BDF8',
  }));
}

function createFloatingTextPool(): FloatingText[] {
  return Array.from({ length: PHYSICS.maxFloatingTexts }, () => ({
    active: false,
    x: 0,
    y: 0,
    vy: -36,
    life: 0,
    maxLife: 1,
    text: '',
    color: '#FDE68A',
  }));
}

function createCollectPopupPool(): NonNullable<SimulationState['collectPopups']> {
  return Array.from({ length: MAX_COLLECT_POPUPS }, () => ({
    active: false,
    x: 0,
    y: 0,
    life: 0,
    maxLife: 0.28,
    color: '#FDE047',
    isGem: false,
  }));
}

function spawnCollectPopup(
  sim: SimulationState,
  x: number,
  y: number,
  color: string,
  isGem = false,
): void {
  const pool = sim.collectPopups;
  if (!pool || pool.length === 0) return;
  let slot = pool[0];
  for (let i = 0; i < pool.length; i++) {
    if (!pool[i].active) {
      slot = pool[i];
      break;
    }
  }
  slot.active = true;
  slot.x = x;
  slot.y = y;
  slot.maxLife = isGem ? 0.34 : 0.26;
  slot.life = slot.maxLife;
  slot.color = color;
  slot.isGem = isGem;
}

function createNoisePulsePool(): NoisePulse[] {
  return Array.from({ length: 12 }, () => ({
    active: false,
    x: 0,
    y: 0,
    radius: 0,
    maxRadius: 120,
    life: 0,
    maxLife: 0.4,
  }));
}

function defaultEnemyHp(kind: EnemyKind): number {
  switch (kind) {
    case 'prowler':
      return 36;
    case 'swooper':
      return 32;
    case 'sentinel':
      return 48;
    case 'stalker':
      return 44;
    case 'crusher':
      return 58;
    case 'splitter':
      return 42;
    case 'hunter':
      return 42;
    case 'archer':
      return 34;
    case 'demon':
      return 46;
    case 'guardian':
      return 68;
    case 'assassin':
      return 44;
    case 'elite_warrior':
      return 84;
  }
}

export function getParticleDensityScale(density?: 'low' | 'medium' | 'high'): number {
  if (density === 'low') return 0.35;
  if (density === 'medium') return 0.65;
  return 1.0;
}

export function spawnParticles(
  sim: SimulationState,
  x: number,
  y: number,
  count: number,
  color: string,
  speedMin: number,
  speedMax: number,
  gravity = 260,
  sizeMin = 2.5,
  sizeMax = 5.5,
): void {
  const profile = resolveAccessibilityEffects({
    reducedShake: Boolean(sim.reducedShake),
    reducedEffects: Boolean(sim.reducedEffects),
    graphicsQuality: sim.graphicsQuality,
    particleDensity: sim.particleDensity,
  });
  const scaledCount =
    profile.particleScale < 1 ? Math.max(1, Math.ceil(count * profile.particleScale)) : count;
  for (let i = 0; i < scaledCount; i++) {
    const p = sim.particles[sim.particleCursor];
    sim.particleCursor = (sim.particleCursor + 1) % sim.particles.length;
    const angle = (Math.PI * 2 * i) / Math.max(1, scaledCount) + (Math.random() - 0.5) * 0.7;
    const spd = speedMin + Math.random() * (speedMax - speedMin);
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = Math.cos(angle) * spd;
    p.vy = Math.sin(angle) * spd - 35;
    p.maxLife = 0.28 + Math.random() * 0.4;
    p.life = p.maxLife;
    p.size = sizeMin + Math.random() * (sizeMax - sizeMin);
    p.color = color;
    p.gravity = gravity;
  }
}

export function spawnShockwave(
  sim: SimulationState,
  x: number,
  y: number,
  maxRadius: number,
  color: string,
  duration = 0.45,
): void {
  const slot = sim.shockwaves.find((s) => !s.active) ?? sim.shockwaves[0];
  slot.active = true;
  slot.x = x;
  slot.y = y;
  slot.radius = 8;
  slot.maxRadius = maxRadius;
  slot.maxLife = duration;
  slot.life = duration;
  slot.color = color;
}

function spawnDashGhost(sim: SimulationState, x: number, y: number, facing: 1 | -1, color: string): void {
  const slot = sim.dashGhosts.find((g) => !g.active) ?? sim.dashGhosts[0];
  slot.active = true;
  slot.x = x;
  slot.y = y;
  slot.facing = facing;
  slot.maxLife = 0.24;
  slot.life = 0.24;
  slot.color = color;
}

export function spawnFloatingText(
  sim: SimulationState,
  x: number,
  y: number,
  text: string,
  color: string,
): void {
  const slot = sim.floatingTexts.find((f) => !f.active) ?? sim.floatingTexts[0];
  slot.active = true;
  slot.x = x;
  slot.y = y;
  slot.vy = -44;
  slot.maxLife = 1.1;
  slot.life = 1.1;
  slot.text = text;
  slot.color = color;
}

function pushEvent(sim: SimulationState, type: GameEventType, intensity = 1, pitch?: number): void {
  if (typeof pitch === 'number' && Number.isFinite(pitch)) {
    sim.events.push({ type, intensity, pitch });
  } else {
    sim.events.push({ type, intensity });
  }
}

function addTrauma(sim: SimulationState, amount: number): void {
  const profile = resolveAccessibilityEffects({
    reducedShake: Boolean(sim.reducedShake),
    reducedEffects: Boolean(sim.reducedEffects),
    graphicsQuality: sim.graphicsQuality,
    particleDensity: sim.particleDensity,
  });
  sim.trauma = addTraumaValue(sim.trauma, amount, profile.shakeScale);
}

function createScarf(x: number, y: number): Array<{ x: number; y: number }> {
  return Array.from({ length: 6 }, (_, i) => ({ x: x - i * 5, y: y + i * 1.5 }));
}

function getEffectiveShadowDelay(sim: SimulationState): number {
  const perk = SKIN_BY_ID[sim.skinId].perk;
  const dailyOffset = sim.dailyChallenge?.modifier === 'swift_shadow' ? -0.5 : 0;
  return Math.max(1.2, sim.level.shadowDelay + perk.shadowDelayBonus + dailyOffset);
}

function addShadowEnergy(sim: SimulationState, rawAmount: number): void {
  const p = sim.player;
  if (p.transformed) return;
  const conduitMult = 1 + sim.skillTree.energy_conduit * 0.25;
  const skinMult = SKIN_BY_ID[sim.skinId].perk.energyGainMultiplier ?? 1;
  const weaponMult =
    p.weaponId === 'legendary_shadow_blade' || p.weaponId === 'void_reaper' ? 1.25 : 1;
  const prev = p.shadowEnergy;
  p.shadowEnergy = Math.min(100, p.shadowEnergy + rawAmount * conduitMult * skinMult * weaponMult);
  if (prev < 100 && p.shadowEnergy >= 100) {
    spawnFloatingText(sim, p.x + p.w * 0.5, p.y - 28, 'SHADOW FORM READY [T]', '#E879F9');
  }
}

export function createSimulation(
  rawLevel: LevelDef,
  configOrSkinId: SkinId | Partial<SimulationConfig> = 'lantern_wanderer',
  dailyChallengeArg: DailyChallengeDef | null = null,
): SimulationState {
  const cfg: Partial<SimulationConfig> =
    typeof configOrSkinId === 'string'
      ? { skinId: configOrSkinId, dailyChallenge: dailyChallengeArg }
      : configOrSkinId;

  const ngPlusLevel = Math.max(0, Math.floor(cfg.ngPlusLevel ?? 0));
  const level = ngPlusLevel > 0 ? applyNewGamePlusModifiers(rawLevel, ngPlusLevel) : rawLevel;

  const skinId: SkinId = cfg.skinId ?? 'lantern_wanderer';
  const weaponId: WeaponId = cfg.weaponId ?? 'shadow_sword';
  const weaponLevel = Math.max(1, Math.min(5, cfg.weaponLevel ?? 1));
  const dailyChallenge = cfg.dailyChallenge !== undefined ? cfg.dailyChallenge : dailyChallengeArg;
  const shadowChallenge = cfg.shadowChallenge ?? null;
  const gameMode: GameMode = cfg.gameMode ?? (shadowChallenge ? 'shadow_challenge' : 'campaign');
  const upgrades = cfg.upgrades ? { ...createDefaultUpgrades(), ...cfg.upgrades } : createDefaultUpgrades();
  const skillTree = cfg.skillTree ? { ...createDefaultSkillTree(), ...cfg.skillTree } : createDefaultSkillTree();
  const unlockedList: AbilityId[] = cfg.unlockedAbilities
    ? Array.from(new Set(cfg.unlockedAbilities))
    : ['double_jump', 'shadow_dash'];
  const unlockedAbilities = new Set<AbilityId>(unlockedList);

  if (shadowChallenge?.restriction === 'no_double_jump') {
    unlockedAbilities.delete('double_jump');
  }

  const equippedSpecial: SpecialAbilityId = cfg.equippedSpecial ?? 'shadow_shield';
  const reducedShake = Boolean(cfg.reducedShake);
  const graphicsQuality = cfg.graphicsQuality ?? 'high';
  const particleDensity = cfg.particleDensity ?? 'high';

  const skin = SKIN_BY_ID[skinId];
  let maxHearts = 3 + skin.perk.extraHearts + upgrades.vitality_core;
  if (shadowChallenge?.restriction === 'glass_cannon') {
    maxHearts = 1;
  }
  if (dailyChallenge?.maxLives && dailyChallenge.maxLives > 0) {
    maxHearts = Math.min(maxHearts, dailyChallenge.maxLives);
  }

  const dashMaxCooldown = Math.max(0.6, PHYSICS.dashBaseCooldown - upgrades.dash_mastery * 0.22);
  const maxAirJumps = unlockedAbilities.has('double_jump') ? 1 : 0;
  const specialDef = ABILITY_BY_ID[equippedSpecial];

  const platforms: RuntimePlatform[] = level.platforms.map((p) => ({
    ...p,
    baseX: p.x,
    baseY: p.y,
    vx: 0,
    vy: 0,
    movePhase: 0,
    crumbleState: 'solid',
    crumbleTimer: 0,
    gateOpen: false,
    elevatorTriggered: false,
    elevatorDir: -1,
    elevatorCooldown: 0,
  }));

  const hiddenWalls: RuntimeHiddenWall[] = level.hiddenWalls.map((hw) => ({
    ...hw,
    revealed: false,
    alpha: 1,
  }));

  const jumpPads: RuntimeJumpPad[] = (level.jumpPads ?? []).map((jp) => ({
    ...jp,
    bounceTimer: 0,
  }));

  const breakables: RuntimeBreakable[] = (level.breakables ?? []).map((b) => ({
    ...b,
    maxHp: b.hp,
    broken: false,
    hitFlashTimer: 0,
  }));

  const switches: RuntimeEnvSwitch[] = (level.switches ?? []).map((sw) => ({
    ...sw,
    activated: false,
    glowTimer: 0,
  }));

  const doors: RuntimeDoor[] = (level.doors ?? []).map((d) => ({
    ...d,
    open: false,
    openProgress: 0,
    remainingSec: 0,
  }));

  const levers: RuntimeLever[] = (level.levers ?? []).map((lv) => ({
    ...lv,
    pulled: false,
    cooldown: 0,
  }));

  const pressurePlates: RuntimePressurePlate[] = (level.pressurePlates ?? []).map((pp) => ({
    ...pp,
    pressed: false,
    depressProgress: 0,
    holdTimer: 0,
  }));

  const pushBlocks: RuntimePushBlock[] = (level.pushBlocks ?? []).map((pb) => ({
    ...pb,
    vx: 0,
    vy: 0,
    onGround: false,
  }));

  const lightNodes: RuntimeLightNode[] = (level.lightNodes ?? []).map((ln) => ({
    ...ln,
    angleDeg: ln.angleDeg ?? 45,
    energized: ln.kind === 'emitter',
    cooldown: 0,
  }));

  const symbolPillars: RuntimeSymbolPillar[] = (level.symbolPillars ?? []).map((sp) => ({
    ...sp,
    activated: false,
    flashErrorTimer: 0,
    cooldown: 0,
  }));

  const traps: RuntimeTrap[] = level.traps.map((t) => ({
    ...t,
    timer: t.cycleOffset ?? 0,
    state: t.kind === 'spikes' || t.kind === 'sawblade' ? 'active' : 'idle',
    bobX: t.x,
    bobY: t.y + (t.armLength ?? 160),
    angle: 0,
    baseX: t.x,
    baseY: t.y,
  }));

  const enemies: RuntimeEnemy[] = level.enemies.map((e) => {
    const baseHp = e.maxHp ?? defaultEnemyHp(e.kind);
    const maxHp = e.isMiniBoss ? Math.max(baseHp, 175) : baseHp;
    return {
      ...e,
      hp: maxHp,
      maxHp,
      dead: false,
      koTimer: 0,
      hitFlashTimer: 0,
      burnTimer: 0,
      vx: (e.speed ?? 100) * (e.kind === 'sentinel' || e.kind === 'crusher' ? 0 : 1),
      vy: 0,
      facing: e.kind === 'sentinel' || e.kind === 'archer' ? -1 : 1,
      baseY: e.y,
      state: 'patrol',
      stateTimer: 0.9,
      animPhase: 0,
      aimX: e.x - 100,
      aimY: e.y,
      blinkTargetX: e.x,
      blinkTargetY: e.y,
      alertTimer: 0,
      jumpCooldown: 0,
      dodgeCooldown: 0,
      cloaked: e.kind === 'assassin',
      lastSeenPlayerX: e.x,
      onGround: true,
      alertness: 0,
      investigateX: null,
      searchTimer: 0,
      reactCooldown: 0,
      stealthKilled: false,
    };
  });

  const boss: RuntimeBoss | null = level.boss
    ? {
        ...level.boss,
        hp: level.boss.maxHp,
        vx: 0,
        vy: 0,
        w: level.boss.isSecretBoss ? 86 : 76,
        h: level.boss.isSecretBoss ? 96 : 88,
        facing: -1,
        phase: 1,
        state: 'intro',
        stateTimer: 1.25,
        introBannerTimer: 0,
        phaseBannerTimer: 0,
        attackCounter: 0,
        hitFlashTimer: 0,
        invulnTimer: 0,
        animPhase: 0,
        defeatTimer: 0,
        sealX: (level.boss.arenaMinX + level.boss.arenaMaxX) * 0.5,
        sealY: level.boss.floorY,
        sealActive: false,
        critWindowTimer: 0,
        guardTimer: 0,
        stunTimer: 0,
        armorBroken: false,
        weakness: getBossWeakness(level.boss.kind),
        specialCooldown: 2.0,
        uniqueRewardRelic: getBossUniqueRelic(level.boss.kind),
      }
    : null;

  const timeLimitSec =
    gameMode === 'time_attack'
      ? Math.round((level.parTimeSec ?? 45) * 1.45)
      : shadowChallenge
        ? shadowChallenge.timeLimitSec
        : dailyChallenge?.maxTimeSec
          ? dailyChallenge.maxTimeSec
          : null;

  const transformMaxDuration =
    PHYSICS.transformBaseDuration + skillTree.transform_mastery * 3;

  const sim: SimulationState = {
    level,
    gameMode,
    skinId,
    unlockedAbilities,
    upgrades,
    skillTree,
    reducedShake,
    graphicsQuality,
    particleDensity,
    dailyChallenge,
    shadowChallenge,
    phase: 'playing',
    player: {
      x: level.spawnX,
      y: level.spawnY,
      vx: 0,
      vy: 0,
      w: PHYSICS.playerWidth,
      h: PHYSICS.playerHeight,
      facing: 1,
      onGround: false,
      onWallDir: 0,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      wallJumpLockTimer: 0,
      airJumpsLeft: maxAirJumps,
      maxAirJumps,
      dashTimer: 0,
      dashCooldown: 0,
      dashMaxCooldown,
      slideTimer: 0,
      isSliding: false,
      shieldCharges: 0,
      shieldTimer: 0,
      invisTimer: 0,
      timeSlowTimer: 0,
      specialCooldown: 0,
      specialMaxCooldown: specialDef.cooldown || 10,
      equippedSpecial,
      weaponId,
      weaponLevel,
      attack: {
        kind: 'none',
        timer: 0,
        duration: 0,
        cooldown: 0,
        comboStep: 0,
        comboWindow: 0,
        chargeTime: 0,
        hitIds: [],
        facing: 1,
        arcAngle: 0,
        hitboxX: 0,
        hitboxY: 0,
        hitboxW: 0,
        hitboxH: 0,
        damage: 0,
        isCrit: false,
        armorBreak: false,
      },
      attackBufferTimer: 0,
      heavyBufferTimer: 0,
      slamActive: false,
      comboCount: 0,
      comboDisplayTimer: 0,
      dodgeWindowTimer: 0,
      shadowEnergy: 0,
      transformed: false,
      transformTimer: 0,
      transformMaxDuration,
      transformCooldown: 0,
      secondWindUsed: false,
      invulnTimer: 0,
      hitFlashTimer: 0,
      scaleX: 1,
      scaleY: 1,
      walkDist: 0,
      hearts: maxHearts,
      maxHearts,
      scarfPoints: createScarf(level.spawnX, level.spawnY + 12),
      hasMovedSinceReset: false,
      animState: 'alive',
      animTimer: 0,
      respawnSpiralTimer: 0,
      wallCoyoteTimer: 0,
      wallCoyoteDir: 0,
      isHiddenInShadow: false,
      stealthBonusTimer: 0,
      noiseLevel: 0,
      landingImpact: 0,
      animPhase: 'idle',
      prevAnimPhase: 'idle',
      animBlend: 1,
      animCycle: 0,
      landTimer: 0,
      dodgeAnimTimer: 0,
      surfaceKind: level.worldId === 'forest' ? 'grass' : level.worldId === 'underground' ? 'crystal' : 'stone',
    },
    shadow: {
      active: false,
      warningTimer: 0,
      elapsedMoving: 0,
      x: level.spawnX,
      y: level.spawnY,
      facing: 1,
      onWall: false,
      inAir: false,
      trail: [],
      headIndex: 0,
      pulsePhase: 0,
      proximityPulseTimer: 0,
    },
    platforms,
    hiddenWalls,
    jumpPads,
    breakables,
    switches,
    traps,
    enemies,
    boss,
    projectiles: createProjectilePool(),
    playerProjectiles: createPlayerProjectilePool(),
    puddles: createPuddlePool(),
    shockwaves: createShockwavePool(),
    dashGhosts: createDashGhostPool(),
    keysCollected: new Set<string>(),
    coinsCollected: new Set<string>(),
    gemsCollected: new Set<string>(),
    checkpointsActivated: new Set<string>(),
    memoryCollected: false,
    treasureRoomsDiscovered: new Set<string>(),
    respawnX: level.spawnX,
    respawnY: level.spawnY,
    gateUnlocked:
      gameMode !== 'survival' && gameMode !== 'endless_survival' && level.keys.length === 0 && !boss,
    elapsedTime: 0,
    timeLimitSec,
    endlessSurvival:
      gameMode === 'endless_survival' ? createEndlessSurvivalState(level) : undefined,
    worldTimeScale: 1,
    damageTaken: 0,
    abilitiesUsedThisRun: 0,
    survivalWave: 1,
    survivalWaveTimer: 0,
    weather: level.weather ?? 'clear',
    reducedEffects: Boolean(cfg.reducedEffects),
    lightningFlash: 0,
    lightningTimer: 3.8,
    ghostReplay: cfg.ghostReplay ?? null,
    ghostX: level.spawnX,
    ghostY: level.spawnY,
    ghostFacing: 1,
    ghostActive: Boolean(cfg.ghostReplay && cfg.ghostReplay.samples.length > 1),
    recordedGhost: [],
    ghostRecordAccum: 0,
    enemiesDefeatedThisRun: 0,
    damageDealtThisRun: 0,
    combosLandedThisRun: 0,
    maxComboThisRun: 0,
    transformationsUsedThisRun: 0,
    breakablesSmashedThisRun: 0,
    switchesActivatedThisRun: 0,
    combatIntensity: 0,
    hitstopTimer: 0,
    trauma: 0,
    shakeClock: 0,
    damageFlashTimer: 0,
    deathSlowMoActive: false,
    deathFadeProgress: 0,
    emberChainCount: 0,
    emberChainTimer: 0,
    collectPopups: createCollectPopupPool(),
    cameraX: Math.max(0, level.spawnX - 320),
    cameraY: 0,
    defeatReason: '',
    endDelayTimer: 0,
    pendingEndPhase: null,
    particles: createParticlePool(),
    particleCursor: 0,
    floatingTexts: createFloatingTextPool(),
    stepSoundTimer: 0,
    events: [],
    shadowZones: level.shadowZones ?? [],
    doors,
    levers,
    pressurePlates,
    pushBlocks,
    lightNodes,
    lightBeams: [],
    symbolPillars,
    noisePulses: createNoisePulsePool(),
    puzzlesSolvedThisRun: new Set<string>(),
    stealthTakedownsThisRun: 0,
    miniBossesDefeatedThisRun: new Set<string>(),
    ngPlusLevel,
    bossRelicEarned: null,
    livingWorld: createLivingWorldState(
      level,
      particleDensity === 'low' || graphicsQuality === 'low'
        ? 'low'
        : particleDensity === 'medium' || graphicsQuality === 'medium'
          ? 'medium'
          : 'high',
    ),
    precision: createPrecisionWorldState(level),
    specialChallenge: createSpecialChallengeState(level),
  };

  if (
    sim.specialChallenge &&
    (sim.specialChallenge.trapBoss || sim.specialChallenge.survivalTargetSec !== null)
  ) {
    sim.gateUnlocked = false;
  }

  if (sim.lightNodes.length > 0) {
    recomputeLightBeams(sim);
  }
  if (sim.boss) {
    triggerCinematic(
      sim,
      'boss_intro',
      sim.boss.name.toUpperCase(),
      sim.boss.title,
      sim.boss.x + sim.boss.w * 0.5,
      sim.boss.y + sim.boss.h * 0.5,
      sim.boss.accentColor,
      2.4,
      `boss_intro_${sim.boss.id}`,
    );
  } else if (gameMode === 'campaign' && level.stageInWorld === 1 && level.number > 1) {
    const worldMeta = WORLD_BY_ID[level.worldId];
    triggerCinematic(
      sim,
      'story_event',
      worldMeta.name.toUpperCase(),
      level.title,
      level.spawnX + 180,
      level.spawnY,
      worldMeta.waterHighlight,
      2.2,
      `world_entry_${level.worldId}`,
    );
  }
  return sim;
}

export function resetShadowTrail(sim: SimulationState, originX: number, originY: number): void {
  sim.shadow.active = false;
  sim.shadow.warningTimer = 0;
  sim.shadow.elapsedMoving = 0;
  sim.shadow.x = originX;
  sim.shadow.y = originY;
  sim.shadow.trail = [];
  sim.shadow.headIndex = 0;
  sim.shadow.proximityPulseTimer = 0;
  sim.player.hasMovedSinceReset = false;
}

export function resetPlayerToCheckpoint(sim: SimulationState): void {
  const p = sim.player;
  p.x = sim.respawnX;
  p.y = sim.respawnY;
  p.vx = 0;
  p.vy = 0;
  p.h = PHYSICS.playerHeight;
  p.isSliding = false;
  p.slideTimer = 0;
  p.dashTimer = 0;
  p.slamActive = false;
  p.attack.kind = 'none';
  p.attack.timer = 0;
  p.onGround = false;
  p.onWallDir = 0;
  p.coyoteTimer = 0;
  p.jumpBufferTimer = 0;
  p.wallJumpLockTimer = 0;
  p.airJumpsLeft = p.maxAirJumps;
  p.invulnTimer = 1.15 + sim.skillTree.iron_will * 0.3;
  p.hitFlashTimer = 0.14;
  p.scaleX = 0.72;
  p.scaleY = 1.28;
  p.animState = 'alive';
  p.respawnSpiralTimer = 0.65;
  p.scarfPoints = createScarf(p.x + p.w * 0.5, p.y + 12);

  for (const plat of sim.platforms) {
    if (plat.kind === 'crumble') {
      plat.crumbleState = 'solid';
      plat.crumbleTimer = 0;
    }
  }
  for (const proj of sim.projectiles) proj.active = false;
  for (const pud of sim.puddles) pud.active = false;

  spawnShockwave(sim, p.x + p.w * 0.5, p.y + p.h * 0.5, 76, '#FBBF24', 0.42);
  spawnParticles(sim, p.x + p.w * 0.5, p.y + p.h * 0.5, 16, '#FDE047', 40, 160, -60, 2.5, 5);
  resetShadowTrail(sim, sim.respawnX, sim.respawnY);
  resetPrecisionWorldOnRespawn(sim);
  resetSpecialChallengeOnRespawn(sim);
}

function aabbOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function triggerPerfectDodge(sim: SimulationState): void {
  const p = sim.player;
  p.dodgeWindowTimer = 0;
  p.invulnTimer = Math.max(p.invulnTimer, 0.55);
  const gain = 18 + sim.skillTree.phantom_step * 10;
  addShadowEnergy(sim, gain);
  sim.hitstopTimer = 0.04;
  const cx = p.x + p.w * 0.5;
  const cy = p.y + p.h * 0.5;
  spawnShockwave(sim, cx, cy, 96, '#38BDF8', 0.36);
  spawnParticles(sim, cx, cy, 16, '#7DD3FC', 60, 220, 0, 2.5, 5);
  spawnFloatingText(sim, cx, p.y - 24, `PERFECT DODGE +${gain}%`, '#7DD3FC');
  pushEvent(sim, 'perfect_dodge', 1);
}

function triggerPlayerHit(sim: SimulationState, reason: string): void {
  const p = sim.player;
  if (sim.pendingEndPhase !== null || sim.phase !== 'playing') return;

  // Perfect Dodge during dash evasion window!
  if (reason !== 'Fell into the abyss' && reason !== 'Time limit expired' && p.dodgeWindowTimer > 0) {
    triggerPerfectDodge(sim);
    return;
  }

  if (p.invulnTimer > 0 && reason !== 'Time limit expired') {
    return;
  }

  // Shadow Transformation umbral armor absorbs one non-abyss strike!
  if (
    reason !== 'Fell into the abyss' &&
    reason !== 'Time limit expired' &&
    p.transformed &&
    p.transformTimer > 1.8
  ) {
    p.transformTimer = Math.max(0.5, p.transformTimer - 2.4);
    p.invulnTimer = 0.85 + sim.skillTree.iron_will * 0.3;
    p.hitFlashTimer = 0.12;
    addTrauma(sim, 0.35);
    const cx = p.x + p.w * 0.5;
    const cy = p.y + p.h * 0.5;
    spawnShockwave(sim, cx, cy, 110, '#E879F9', 0.4);
    spawnFloatingText(sim, cx, p.y - 20, 'UMBRAL ARMOR!', '#E879F9');
    pushEvent(sim, 'shield_break', 0.9);
    return;
  }

  // Shadow Shield absorbs non-abyss damage!
  if (reason !== 'Fell into the abyss' && reason !== 'Time limit expired' && p.shieldCharges > 0) {
    p.shieldCharges -= 1;
    if (p.shieldCharges <= 0) {
      p.shieldTimer = 0;
    }
    p.invulnTimer = 0.9 + sim.skillTree.iron_will * 0.3;
    p.hitFlashTimer = 0.12;
    sim.hitstopTimer = 0.05;
    addTrauma(sim, 0.38);
    const cx = p.x + p.w * 0.5;
    const cy = p.y + p.h * 0.5;
    spawnShockwave(sim, cx, cy, 108, '#F4B942', 0.42);
    spawnParticles(sim, cx, cy, 20, '#FDE047', 80, 250, 140, 2.5, 5.5);
    spawnFloatingText(sim, cx, p.y - 18, 'SHIELD BLOCKED!', '#FDE047');
    pushEvent(sim, 'shield_break', 1);
    return;
  }

  // Second Wind survival node: cheat death once per run!
  if (
    reason !== 'Fell into the abyss' &&
    reason !== 'Time limit expired' &&
    p.hearts <= 1 &&
    sim.skillTree.second_wind > 0 &&
    !p.secondWindUsed
  ) {
    p.secondWindUsed = true;
    p.hearts = 1;
    p.invulnTimer = 1.85;
    p.hitFlashTimer = 0.16;
    sim.hitstopTimer = 0.07;
    addTrauma(sim, 0.55);
    const cx = p.x + p.w * 0.5;
    const cy = p.y + p.h * 0.5;
    spawnShockwave(sim, cx, cy, 190, '#34D399', 0.55);
    spawnParticles(sim, cx, cy, 28, '#6EE7B7', 80, 280, -40, 3, 6);
    spawnFloatingText(sim, cx, p.y - 26, 'SECOND WIND!', '#6EE7B7');
    pushEvent(sim, 'shield_activate', 1);
    return;
  }

  if (
    reason === 'Time limit expired' ||
    (sim.gameMode === 'endless_survival' && reason === 'Fell into the abyss')
  ) {
    p.hearts = 0;
  } else {
    p.hearts = Math.max(0, p.hearts - 1);
  }
  const lowerReason = reason.toLowerCase();
  const isMajorObstacle =
    lowerReason.includes('crusher') ||
    lowerReason.includes('saw') ||
    lowerReason.includes('pendulum') ||
    lowerReason.includes('boss') ||
    lowerReason.includes('abyss');
  const isObstacle =
    isMajorObstacle || lowerReason.includes('spike') || lowerReason.includes('trap');
  const hitProfile = resolveAccessibilityEffects({
    reducedShake: Boolean(sim.reducedShake),
    reducedEffects: Boolean(sim.reducedEffects),
    graphicsQuality: sim.graphicsQuality,
    particleDensity: sim.particleDensity,
  });

  sim.damageTaken += 1;
  p.hitFlashTimer = sim.reducedEffects ? 0.1 : 0.16;
  sim.damageFlashTimer = sim.reducedEffects ? 0.16 : 0.24;
  sim.hitstopTimer = p.hearts <= 0 ? 0.08 : isMajorObstacle ? 0.068 : 0.052;
  addTrauma(
    sim,
    getShakeIntensityForEvent(
      p.hearts <= 0
        ? 'death'
        : isMajorObstacle
          ? 'major_impact'
          : isObstacle
            ? 'obstacle_damage'
            : 'normal_damage',
    ),
  );
  sim.defeatReason = reason;

  const cx = p.x + p.w * 0.5;
  const cy = p.y + p.h * 0.5;
  spawnShockwave(sim, cx, cy, isMajorObstacle ? 128 : 104, '#F43F5E', 0.44);
  spawnParticles(sim, cx, cy, isMajorObstacle ? 22 : 16, '#F43F5E', 85, 290, 300, 2.5, 5.8);
  spawnParticles(sim, cx, cy, 8, '#FCA5A5', 55, 195, 150, 2, 4.2);
  pushEvent(sim, 'hurt', isMajorObstacle ? 1.15 : 1);

  if (p.hearts <= 0) {
    p.animState = 'dying';
    p.animTimer = hitProfile.deathDurationSec;
    p.vx = -p.facing * 120;
    p.vy = -240;
    sim.damageFlashTimer = sim.reducedEffects ? 0.2 : 0.34;
    sim.deathSlowMoActive = true;
    sim.deathFadeProgress = 0;
    spawnParticles(sim, cx, cy, 24, '#FBBF24', 50, 230, -35, 2.5, 5.2);
    sim.pendingEndPhase = 'gameover';
    sim.endDelayTimer = hitProfile.deathDurationSec;
    pushEvent(sim, 'gameover', 1);
  } else if (
    (sim.gameMode === 'survival' || sim.gameMode === 'endless_survival') &&
    reason !== 'Fell into the abyss'
  ) {
    // In Survival & Endless Survival, stay in corridor/arena with i-frames + knockback instead of teleporting to spawn
    p.invulnTimer = 1.25 + sim.skillTree.iron_will * 0.3;
    p.vx = -p.facing * 200;
    p.vy = -240;
    spawnFloatingText(sim, cx, p.y - 18, `HP ${p.hearts}/${p.maxHearts}`, '#FB7185');
  } else {
    resetPlayerToCheckpoint(sim);
    spawnFloatingText(sim, p.x + p.w * 0.5, p.y - 16, 'CHECKPOINT', '#FBBF24');
  }
}

function checkGateUnlock(sim: SimulationState): void {
  if (sim.gateUnlocked || sim.gameMode === 'survival' || sim.gameMode === 'endless_survival') return;
  const allKeys = sim.keysCollected.size >= sim.level.keys.length;
  const bossDone = !sim.boss || sim.boss.state === 'defeated';
  if (allKeys && bossDone) {
    sim.gateUnlocked = true;
    const g = sim.level.exitGate;
    spawnShockwave(sim, g.x + g.w * 0.5, g.y + g.h * 0.5, 130, '#FDE047', 0.55);
    spawnParticles(sim, g.x + g.w * 0.5, g.y + g.h * 0.5, 26, '#FDE047', 70, 240, -40, 3, 6);
    spawnFloatingText(sim, sim.player.x + sim.player.w * 0.5, sim.player.y - 32, 'GATE UNLOCKED!', '#34D399');
    pushEvent(sim, 'gate_unlock', 1);
  }
}

function isPlatformSolid(plat: RuntimePlatform): boolean {
  if ((plat.kind === 'crumble' || plat.kind === 'fragile_bridge') && plat.crumbleState === 'fallen') {
    return false;
  }
  if (plat.kind === 'gate_barrier' && plat.gateOpen) return false;
  return true;
}

function updatePlatforms(sim: SimulationState, dt: number): void {
  for (const plat of sim.platforms) {
    if (plat.kind === 'crumble' || plat.kind === 'fragile_bridge') {
      if (plat.crumbleState === 'shaking') {
        plat.crumbleTimer -= dt;
        if (plat.crumbleTimer <= 0) {
          plat.crumbleState = 'fallen';
          plat.crumbleTimer =
            plat.kind === 'fragile_bridge' ? 2.6 : PHYSICS.crumbleRespawnTime;
          spawnParticles(
            sim,
            plat.x + plat.w * 0.5,
            plat.y + 12,
            12,
            plat.kind === 'fragile_bridge' ? '#D97706' : '#64748B',
            40,
            140,
            420,
            3,
            6,
          );
          if (plat.kind === 'fragile_bridge') {
            pushEvent(sim, 'breakable_smash', 0.7);
          }
        }
      } else if (plat.crumbleState === 'fallen') {
        plat.crumbleTimer -= dt;
        if (plat.crumbleTimer <= 0) {
          plat.crumbleState = 'solid';
          plat.crumbleTimer = 0;
        }
      }
    } else if (plat.kind === 'moving') {
      const prevX = plat.x;
      const prevY = plat.y;
      plat.movePhase += dt * (plat.moveSpeed ?? 1.4);
      plat.x = plat.baseX + Math.sin(plat.movePhase) * (plat.moveDx ?? 0);
      plat.y = plat.baseY + Math.sin(plat.movePhase) * (plat.moveDy ?? 0);
      plat.vx = dt > 0 ? (plat.x - prevX) / dt : 0;
      plat.vy = dt > 0 ? (plat.y - prevY) / dt : 0;
    }
  }
  updateElevators(sim, dt);
}

function canStandUp(sim: SimulationState): boolean {
  const p = sim.player;
  const standY = p.y - (PHYSICS.playerHeight - p.h);
  for (const plat of sim.platforms) {
    if (!isPlatformSolid(plat)) continue;
    if (aabbOverlap(p.x + 2, standY, p.w - 4, PHYSICS.playerHeight - 2, plat.x, plat.y, plat.w, plat.h)) {
      return false;
    }
  }
  for (const door of sim.doors) {
    if (!isDoorSolid(door)) continue;
    if (aabbOverlap(p.x + 2, standY, p.w - 4, PHYSICS.playerHeight - 2, door.x, door.y, door.w, door.h)) {
      return false;
    }
  }
  for (const br of sim.breakables) {
    if (!isBreakableSolid(br)) continue;
    if (aabbOverlap(p.x + 2, standY, p.w - 4, PHYSICS.playerHeight - 2, br.x, br.y, br.w, br.h)) {
      return false;
    }
  }
  return true;
}

function exitSlide(sim: SimulationState): void {
  const p = sim.player;
  if (!p.isSliding) return;
  if (!canStandUp(sim)) return;
  p.y -= PHYSICS.playerHeight - p.h;
  p.h = PHYSICS.playerHeight;
  p.isSliding = false;
  p.slideTimer = 0;
}

function activateSpecialAbility(sim: SimulationState): void {
  const p = sim.player;
  if (
    sim.shadowChallenge?.restriction === 'no_specials' ||
    sim.shadowChallenge?.restriction === 'melee_trial'
  ) {
    spawnFloatingText(sim, p.x + p.w * 0.5, p.y - 20, 'SPECIALS SEALED', '#FB7185');
    return;
  }
  const spec = p.equippedSpecial;
  if (!sim.unlockedAbilities.has(spec) || p.specialCooldown > 0) return;

  const cx = p.x + p.w * 0.5;
  const cy = p.y + p.h * 0.5;
  sim.abilitiesUsedThisRun += 1;
  p.hasMovedSinceReset = true;

  if (spec === 'shadow_shield') {
    const tier = sim.upgrades.shield_fortitude;
    p.shieldCharges = 1 + tier;
    p.shieldTimer = 8 + tier * 1.5;
    p.specialMaxCooldown = Math.max(5.5, 10 - tier * 1.1);
    p.specialCooldown = p.specialMaxCooldown;
    spawnShockwave(sim, cx, cy, 88, '#F4B942', 0.42);
    spawnParticles(sim, cx, cy, 16, '#FDE047', 45, 150, -30, 2.5, 5);
    spawnFloatingText(sim, cx, p.y - 20, `SHIELD ×${p.shieldCharges}`, '#F4B942');
    pushEvent(sim, 'shield_activate', 1);
  } else if (spec === 'invisibility') {
    const tier = sim.upgrades.phantom_veil;
    p.invisTimer = 3.4 + tier * 0.9;
    p.specialMaxCooldown = Math.max(8, 12 - tier * 0.8);
    p.specialCooldown = p.specialMaxCooldown;
    spawnShockwave(sim, cx, cy, 84, '#C084FC', 0.42);
    spawnParticles(sim, cx, cy, 18, '#C084FC', 40, 145, -40, 2.5, 5);
    spawnFloatingText(sim, cx, p.y - 20, 'SHADOW VEIL', '#C084FC');
    pushEvent(sim, 'invis_activate', 1);
  } else if (spec === 'time_slow') {
    const tier = sim.upgrades.chrono_warp;
    p.timeSlowTimer = 3.8 + tier * 1.0;
    p.specialMaxCooldown = Math.max(8.5, 13 - tier * 0.9);
    p.specialCooldown = p.specialMaxCooldown;
    spawnShockwave(sim, cx, cy, 130, '#2DD4BF', 0.5);
    spawnParticles(sim, cx, cy, 20, '#5EEAD4', 50, 175, -20, 2.5, 5);
    spawnFloatingText(sim, cx, p.y - 20, 'TIME SLOW', '#2DD4BF');
    pushEvent(sim, 'timeslow_activate', 1);
  }
}

function cycleEquippedSpecial(sim: SimulationState): void {
  const unlockedSpecials = SPECIAL_ORDER.filter((id) => sim.unlockedAbilities.has(id));
  if (unlockedSpecials.length <= 1) return;
  const idx = unlockedSpecials.indexOf(sim.player.equippedSpecial);
  const next = unlockedSpecials[(idx + 1) % unlockedSpecials.length];
  sim.player.equippedSpecial = next;
  const def = ABILITY_BY_ID[next];
  sim.player.specialMaxCooldown = def.cooldown || 10;
  spawnFloatingText(sim, sim.player.x + sim.player.w * 0.5, sim.player.y - 22, def.name.toUpperCase(), def.accentColor);
}

// ============================================================================
// VERSION 3.0 COMBAT SYSTEM & SHADOW TRANSFORMATION 2.0
// ============================================================================

function computePlayerAttackDamage(
  sim: SimulationState,
  kind: AttackKind,
): { damage: number; isCrit: boolean; armorBreak: boolean } {
  const p = sim.player;
  const weapon = WEAPON_BY_ID[p.weaponId] ?? WEAPON_BY_ID.shadow_sword;
  let dmg = getEffectiveWeaponDamage(p.weaponId, p.weaponLevel);
  const skinDmgMult = SKIN_BY_ID[sim.skinId].perk.damageMultiplier ?? 1;
  dmg *= skinDmgMult;

  // Skill Tree bonuses
  const comboFuryMult = 1 + sim.skillTree.combo_fury * 0.12;
  const heavyBreakerMult = 1 + sim.skillTree.heavy_breaker * 0.2;
  const chargedSurgeMult = 1 + sim.skillTree.charged_surge * 0.25;
  const transformFinisherMult = 1 + sim.skillTree.transform_mastery * 0.35;

  let armorBreak = weapon.armorBreak;

  if (kind === 'basic_1') {
    dmg *= 1.0 * comboFuryMult;
  } else if (kind === 'basic_2') {
    dmg *= 1.15 * comboFuryMult;
  } else if (kind === 'basic_3') {
    dmg *= 1.42 * comboFuryMult;
    armorBreak = true;
  } else if (kind === 'air_slash') {
    dmg *= (p.weaponId === 'eclipse_katana' ? 1.38 : 1.12) * comboFuryMult;
  } else if (kind === 'heavy') {
    dmg *= 1.85 * heavyBreakerMult;
    armorBreak = true;
  } else if (kind === 'ground_slam') {
    dmg *= 1.95 * heavyBreakerMult;
    armorBreak = true;
  } else if (kind === 'shadow_strike') {
    dmg *= 1.65 * comboFuryMult;
    armorBreak = true;
  } else if (kind === 'charged_wave') {
    dmg *= 1.75 * chargedSurgeMult;
    armorBreak = true;
  } else if (kind === 'eclipse_finisher') {
    dmg *= 3.4 * transformFinisherMult;
    armorBreak = true;
  }

  if (p.transformed) {
    dmg *= 1.65;
    armorBreak = true;
  }

  const critChance = Math.min(0.85, weapon.critChance + (p.transformed ? 0.2 : 0) + (kind === 'basic_3' ? 0.1 : 0));
  const isCrit = kind === 'eclipse_finisher' || Math.random() < critChance;
  if (isCrit) {
    dmg *= 1.5;
  }

  return {
    damage: Math.max(1, Math.round(dmg)),
    isCrit,
    armorBreak,
  };
}

function updateAttackHitbox(sim: SimulationState): void {
  const p = sim.player;
  const atk = p.attack;
  if (atk.kind === 'none' || atk.timer <= 0) return;

  const weapon = WEAPON_BY_ID[p.weaponId] ?? WEAPON_BY_ID.shadow_sword;
  const reach = weapon.reach * (p.transformed ? 1.24 : 1.0);
  const cx = p.x + p.w * 0.5;
  const cy = p.y + p.h * 0.5;

  if (atk.kind === 'ground_slam') {
    const slamRadius = 118 + sim.skillTree.heavy_breaker * 24;
    atk.hitboxX = cx - slamRadius;
    atk.hitboxY = p.y + p.h - 46;
    atk.hitboxW = slamRadius * 2;
    atk.hitboxH = 68;
  } else if (atk.kind === 'eclipse_finisher') {
    atk.hitboxX = cx - 360;
    atk.hitboxY = cy - 260;
    atk.hitboxW = 720;
    atk.hitboxH = 520;
  } else if (atk.kind === 'heavy') {
    const w = reach + 24;
    atk.hitboxX = atk.facing > 0 ? cx - 8 : cx - w + 8;
    atk.hitboxY = cy - 34;
    atk.hitboxW = w;
    atk.hitboxH = 66;
  } else if (atk.kind === 'shadow_strike') {
    const w = reach + 34;
    atk.hitboxX = atk.facing > 0 ? cx - 16 : cx - w + 16;
    atk.hitboxY = cy - 28;
    atk.hitboxW = w;
    atk.hitboxH = 56;
  } else if (atk.kind === 'air_slash') {
    const w = reach + 16;
    atk.hitboxX = atk.facing > 0 ? cx - 12 : cx - w + 12;
    atk.hitboxY = cy - 36;
    atk.hitboxW = w;
    atk.hitboxH = 74;
  } else {
    const w = reach;
    atk.hitboxX = atk.facing > 0 ? cx - 6 : cx - w + 6;
    atk.hitboxY = cy - 26;
    atk.hitboxW = w;
    atk.hitboxH = 52;
  }
}

function startMeleeAttack(sim: SimulationState, kind: AttackKind): void {
  const p = sim.player;
  const atk = p.attack;
  const weapon = WEAPON_BY_ID[p.weaponId] ?? WEAPON_BY_ID.shadow_sword;
  const speed = weapon.attackSpeed * (p.transformed ? 1.18 : 1);

  const { damage, isCrit, armorBreak } = computePlayerAttackDamage(sim, kind);
  let duration = PHYSICS.basicAttackDuration / speed;
  let cooldown = 0.14 / speed;

  if (kind === 'heavy') {
    duration = PHYSICS.heavyAttackDuration / speed;
    cooldown = 0.32 / speed;
  } else if (kind === 'shadow_strike') {
    duration = 0.24 / speed;
    cooldown = 0.22 / speed;
    p.vx = p.facing * 520;
  } else if (kind === 'air_slash') {
    duration = 0.22 / speed;
    cooldown = 0.18 / speed;
    if (p.vy > -120) p.vy = -170;
  } else if (kind === 'ground_slam') {
    duration = 0.28;
    cooldown = 0.34;
  } else if (kind === 'eclipse_finisher') {
    duration = 0.42;
    cooldown = 0.4;
  }

  atk.kind = kind;
  atk.duration = duration;
  atk.timer = duration;
  atk.cooldown = cooldown;
  atk.facing = p.facing;
  atk.hitIds = [];
  atk.damage = damage;
  atk.isCrit = isCrit;
  atk.armorBreak = armorBreak;
  atk.arcAngle = kind === 'basic_2' ? -0.9 : kind === 'basic_3' ? 0.3 : 0.7;

  p.hasMovedSinceReset = true;
  p.scaleX = kind === 'heavy' ? 1.24 : 1.14;
  p.scaleY = kind === 'heavy' ? 0.84 : 0.92;
  if (p.onGround && (kind === 'basic_1' || kind === 'basic_2' || kind === 'basic_3')) {
    p.vx += p.facing * 85;
  }

  updateAttackHitbox(sim);

  const cx = p.x + p.w * 0.5 + p.facing * 24;
  const cy = p.y + p.h * 0.5;
  if (kind === 'heavy') {
    spawnParticles(sim, cx, cy, 10, weapon.bladeGlow, 60, 210, 60, 2.5, 5);
    pushEvent(sim, 'heavy_swing', 1);
  } else if (kind === 'ground_slam') {
    pushEvent(sim, 'ground_slam', 1);
  } else if (kind === 'eclipse_finisher') {
    pushEvent(sim, 'eclipse_finisher', 1);
  } else {
    spawnParticles(sim, cx, cy, 5, weapon.bladeGlow, 40, 140, 0, 2, 4);
    pushEvent(sim, 'sword_swing', kind === 'basic_3' ? 1 : 0.78);
    if (kind === 'basic_2' || kind === 'air_slash' || kind === 'shadow_strike') {
      pushEvent(sim, 'weapon_combo_step', 0.75);
    } else if (kind === 'basic_3') {
      pushEvent(sim, 'weapon_combo_step', 1);
    }
  }
}

function fireChargedEnergyWave(sim: SimulationState): void {
  const p = sim.player;
  const weapon = WEAPON_BY_ID[p.weaponId] ?? WEAPON_BY_ID.shadow_sword;
  const { damage, isCrit } = computePlayerAttackDamage(sim, 'charged_wave');
  const slot = sim.playerProjectiles.find((pr) => !pr.active) ?? sim.playerProjectiles[0];
  slot.active = true;
  slot.x = p.x + p.w * 0.5 + p.facing * 24;
  slot.y = p.y + p.h * 0.5 - 2;
  slot.vx = p.facing * 620;
  slot.vy = 0;
  slot.radius = p.transformed ? 22 : 16;
  slot.life = 1.05;
  slot.damage = damage;
  slot.color = p.transformed ? '#E879F9' : weapon.bladeGlow;
  slot.glow = p.transformed ? '#FDE047' : weapon.bladeColor;
  slot.pierce = true;
  slot.hitIds = [];

  p.attack.kind = 'charged_wave';
  p.attack.duration = 0.24;
  p.attack.timer = 0.24;
  p.attack.cooldown = 0.26;
  p.attack.facing = p.facing;
  p.attack.hitIds = [];
  p.attack.damage = 0; // projectile handles hits
  p.attack.isCrit = isCrit;
  p.attack.armorBreak = true;
  p.hasMovedSinceReset = true;

  addTrauma(sim, 0.24);
  spawnShockwave(sim, slot.x, slot.y, 58, slot.color, 0.28);
  spawnParticles(sim, slot.x, slot.y, 14, slot.color, 70, 220, 0, 2.5, 5.5);
  spawnFloatingText(sim, p.x + p.w * 0.5, p.y - 24, 'ENERGY WAVE!', slot.color);
  pushEvent(sim, 'charged_wave', 1);
}

function triggerShadowTransformation(sim: SimulationState): void {
  const p = sim.player;
  const cx = p.x + p.w * 0.5;
  const cy = p.y + p.h * 0.5;

  // If already transformed, pressing T unleashes Eclipse Finisher!
  if (p.transformed) {
    if (p.transformMaxDuration - p.transformTimer < 0.35) return;
    p.transformed = false;
    p.transformTimer = 0;
    p.transformCooldown = 2.0;
    p.invulnTimer = Math.max(p.invulnTimer, 0.9);
    addTrauma(sim, 0.82);
    sim.hitstopTimer = 0.08;
    spawnShockwave(sim, cx, cy, 360, '#E879F9', 0.58);
    spawnShockwave(sim, cx, cy, 240, '#FDE047', 0.45);
    spawnParticles(sim, cx, cy, 42, '#E879F9', 100, 380, -40, 3, 7);
    spawnFloatingText(sim, cx, p.y - 34, 'ECLIPSE FINISHER!', '#FDE047');
    startMeleeAttack(sim, 'eclipse_finisher');
    return;
  }

  if (p.shadowEnergy < 100 || p.transformCooldown > 0) return;

  p.shadowEnergy = 0;
  p.transformed = true;
  p.transformMaxDuration = PHYSICS.transformBaseDuration + sim.skillTree.transform_mastery * 3;
  p.transformTimer = p.transformMaxDuration;
  p.invulnTimer = Math.max(p.invulnTimer, 0.8);
  p.hasMovedSinceReset = true;
  sim.transformationsUsedThisRun += 1;
  sim.abilitiesUsedThisRun += 1;
  addTrauma(sim, 0.6);
  sim.hitstopTimer = 0.06;

  spawnShockwave(sim, cx, cy, 180, '#E879F9', 0.52);
  spawnShockwave(sim, cx, cy, 120, '#FDE047', 0.38);
  spawnParticles(sim, cx, cy, 32, '#E879F9', 70, 260, -60, 3, 6.5);
  spawnFloatingText(sim, cx, p.y - 30, 'SHADOW WARRIOR!', '#E879F9');
  pushEvent(sim, 'transform_start', 1);
}

function registerComboHit(sim: SimulationState): void {
  const p = sim.player;
  p.comboCount += 1;
  p.comboDisplayTimer = 2.6;
  if (p.comboCount > sim.maxComboThisRun) {
    sim.maxComboThisRun = p.comboCount;
  }
  if (p.comboCount >= 2) {
    const comboRatio = Math.min(1, (p.comboCount - 2) / 7);
    pushEvent(sim, 'weapon_combo_hit', comboRatio);
  }
  if (p.comboCount === 3 || (p.comboCount > 3 && p.comboCount % 3 === 0)) {
    sim.combosLandedThisRun += 1;
    pushEvent(sim, 'weapon_combo_milestone', Math.min(1, p.comboCount / 9));
  }
}

function damageEnemy(
  sim: SimulationState,
  e: RuntimeEnemy,
  damage: number,
  isCrit: boolean,
  armorBreak: boolean,
  attackerX: number,
  knockbackForce: number,
): void {
  if (e.dead) return;
  const ex = e.x + 18;
  const ey = e.y + 18;
  const attackFromFront = (attackerX < ex && e.facing === -1) || (attackerX > ex && e.facing === 1);
  const stealthStrike = isStealthTakedownEligible(sim, e, attackerX);

  // Armored Guardian blocks frontal basic attacks unless Armor Break or Stealth Takedown is active!
  if (e.kind === 'guardian' && attackFromFront && !armorBreak && !stealthStrike) {
    e.state = 'defend';
    e.stateTimer = 0.45;
    e.alertness = 100;
    spawnParticles(sim, ex - e.facing * 14, ey, 8, '#CBD5E1', 50, 160, 140, 2, 4);
    spawnFloatingText(sim, ex, e.y - 16, 'BLOCKED! USE HEAVY', '#94A3B8');
    pushEvent(sim, 'enemy_block', 1);
    return;
  }

  // Elite Shadow Warrior can dodge a non-crit basic hit if dodge cooldown is ready (unless stealth-ambushed)!
  if (
    e.kind === 'elite_warrior' &&
    e.dodgeCooldown <= 0 &&
    !armorBreak &&
    !stealthStrike &&
    e.state !== 'recover'
  ) {
    e.dodgeCooldown = 2.8;
    e.state = 'dodge';
    e.stateTimer = 0.28;
    e.alertness = 100;
    e.vx = -Math.sign(attackerX - ex || 1) * 320;
    spawnDashGhost(sim, e.x, e.y, e.facing, '#FB7185');
    spawnFloatingText(sim, ex, e.y - 18, 'EVADED!', '#FB7185');
    pushEvent(sim, 'dash', 0.7);
    return;
  }

  const effectiveDamage = stealthStrike
    ? e.isMiniBoss
      ? Math.round(damage * 2.5)
      : Math.max(Math.round(damage * 2.8), e.hp)
    : damage;
  const finalDamage = Math.max(1, Math.round(effectiveDamage));
  e.hp = Math.max(0, e.hp - finalDamage);
  e.hitFlashTimer = 0.14;
  e.cloaked = false;
  e.alertness = 100;
  e.lastSeenPlayerX = attackerX;
  sim.damageDealtThisRun += finalDamage;
  registerComboHit(sim);
  addShadowEnergy(sim, stealthStrike ? 28 : isCrit ? 12 : 8);

  if (stealthStrike) {
    sim.stealthTakedownsThisRun += 1;
    e.stealthKilled = e.hp <= 0;
    spawnShockwave(sim, ex, ey, 94, '#A855F7', 0.36);
    spawnParticles(sim, ex, ey, 22, '#C084FC', 70, 240, 120, 2.5, 5.5);
    spawnFloatingText(sim, ex, e.y - 24, 'STEALTH TAKEDOWN!', '#C084FC');
    pushEvent(sim, 'stealth_takedown', 1);
  }

  const weapon = WEAPON_BY_ID[sim.player.weaponId];
  if (weapon?.burnDamage && weapon.burnDamage > 0) {
    e.burnTimer = 2.6;
  }

  // Knockback
  if (e.kind !== 'crusher' && e.kind !== 'sentinel') {
    const dir = ex >= attackerX ? 1 : -1;
    e.vx = dir * knockbackForce;
    e.x = Math.max(e.patrolMinX - 42, Math.min(e.patrolMaxX + 42, e.x + dir * (knockbackForce * 0.045)));
    if (e.onGround) {
      e.vy = -170;
      e.onGround = false;
    }
  }

  sim.hitstopTimer = Math.max(sim.hitstopTimer, stealthStrike || isCrit ? 0.064 : 0.036);
  addTrauma(
    sim,
    getShakeIntensityForEvent(stealthStrike || isCrit ? 'enemy_crit' : 'enemy_hit'),
  );
  spawnParticles(
    sim,
    ex,
    ey,
    isCrit ? 15 : 9,
    isCrit ? '#FDE047' : '#FB7185',
    55,
    210,
    180,
    2.4,
    5,
  );
  if (!stealthStrike) {
    spawnFloatingText(
      sim,
      ex,
      e.y - 14,
      isCrit ? `CRIT ${finalDamage}!` : `-${finalDamage}`,
      isCrit ? '#FDE047' : '#FCA5A5',
    );
    pushEvent(sim, isCrit ? 'enemy_crit' : 'enemy_hit', 1);
  }

  if (e.hp <= 0) {
    e.dead = true;
    e.koTimer = 0.48;
    sim.enemiesDefeatedThisRun += 1;
    addShadowEnergy(sim, sim.player.weaponId === 'void_reaper' ? 24 : 15);
    spawnShockwave(sim, ex, ey, e.isMiniBoss ? 128 : 72, e.isMiniBoss ? '#FDE047' : '#FB7185', 0.38);
    spawnParticles(sim, ex, ey, e.isMiniBoss ? 34 : 22, e.isMiniBoss ? '#FDE047' : '#F43F5E', 65, 250, 140, 2.5, 6);
    if (e.isMiniBoss) {
      sim.miniBossesDefeatedThisRun.add(e.id);
      sim.gemsCollected.add(`mb_gem_${e.id}`);
      for (let c = 0; c < 6; c++) sim.coinsCollected.add(`mb_coin_${e.id}_${c}`);
      spawnFloatingText(
        sim,
        ex,
        e.y - 30,
        `${(e.miniBossName ?? 'MINI-BOSS').toUpperCase()} SLAIN! +1 GEM`,
        '#FDE047',
      );
      pushEvent(sim, 'boss_defeat', 0.85);
    } else {
      spawnFloatingText(sim, ex, e.y - 26, stealthStrike ? 'SILENT KO' : 'VANQUISHED!', '#FDE047');
      pushEvent(sim, 'enemy_ko', 1);
    }
  }
}

function getV7Callbacks(): V7WorldCallbacks {
  return {
    pushEvent,
    spawnParticles,
    spawnShockwave,
    spawnFloatingText,
    addTrauma,
    damageEnemy,
    damageBoss,
    damageBreakable,
    triggerPlayerHit,
  };
}

function activateEnvSwitch(sim: SimulationState, sw: RuntimeEnvSwitch): void {
  if (sw.activated) return;
  sw.activated = true;
  sw.glowTimer = 1.2;
  sim.switchesActivatedThisRun += 1;
  addTrauma(sim, 0.28);
  spawnShockwave(sim, sw.x + 14, sw.y + 12, 92, '#38BDF8', 0.42);
  spawnParticles(sim, sw.x + 14, sw.y + 12, 18, '#7DD3FC', 50, 180, -40, 2.5, 5);
  pushEvent(sim, 'switch_activate', 1);

  if (sw.targetPlatformId) {
    const plat = sim.platforms.find((pl) => pl.id === sw.targetPlatformId);
    if (plat) {
      plat.gateOpen = true;
      spawnShockwave(sim, plat.x + plat.w * 0.5, plat.y + plat.h * 0.5, 96, '#34D399', 0.45);
      spawnFloatingText(sim, sw.x + 14, sw.y - 22, 'BARRIER OPENED!', '#34D399');
    }
  } else if (sw.opensSecret) {
    for (const hw of sim.hiddenWalls) {
      if (!hw.revealed) {
        hw.revealed = true;
        if (hw.treasureRoomId) sim.treasureRoomsDiscovered.add(hw.treasureRoomId);
        spawnParticles(sim, hw.x + hw.w * 0.5, hw.y + hw.h * 0.5, 16, '#FDE047', 40, 140, 40, 2.5, 5);
      }
    }
    spawnFloatingText(sim, sw.x + 14, sw.y - 22, 'SECRET REVEALED!', '#FDE047');
  } else if (sim.boss && sim.boss.state !== 'defeated') {
    // Arena Rune Switch resonance shatters boss guard & exposes Critical Window!
    sim.boss.guardTimer = 0;
    sim.boss.armorBroken = true;
    sim.boss.critWindowTimer = 4.5;
    sim.boss.state = 'vulnerable';
    sim.boss.stateTimer = 4.2;
    sim.boss.sealActive = true;
    spawnShockwave(sim, sim.boss.x + sim.boss.w * 0.5, sim.boss.y + sim.boss.h * 0.5, 150, '#FDE047', 0.5);
    spawnFloatingText(sim, sw.x + 14, sw.y - 24, 'SEAL RESONANCE · CRIT OPEN!', '#FDE047');
    pushEvent(sim, 'boss_stun', 0.9);
  } else {
    spawnFloatingText(sim, sw.x + 14, sw.y - 20, 'RUNE ACTIVATED!', '#38BDF8');
  }
}

function damageBreakable(sim: SimulationState, br: RuntimeBreakable, damage: number): void {
  if (br.broken) return;
  br.hp = Math.max(0, br.hp - damage);
  br.hitFlashTimer = 0.14;
  const cx = br.x + br.w * 0.5;
  const cy = br.y + br.h * 0.5;
  const sparkCol =
    br.kind === 'crystal'
      ? '#38BDF8'
      : br.kind === 'explosive_barrel'
        ? '#F97316'
        : br.kind === 'breakable_wall'
          ? '#94A3B8'
          : '#D97706';
  spawnParticles(sim, cx, cy, 8, sparkCol, 45, 150, 220, 2, 4.5);

  if (br.hp <= 0) {
    br.broken = true;
    sim.breakablesSmashedThisRun += 1;

    // Explosive Barrel chain-reaction blast!
    if (br.kind === 'explosive_barrel') {
      detonateExplosiveBarrel(sim, br, getV7Callbacks());
      return;
    }

    // Breakable Stone Wall reveals secret room / shortcut!
    if (br.kind === 'breakable_wall') {
      addTrauma(sim, 0.36);
      spawnShockwave(sim, cx, cy, 94, '#CBD5E1', 0.4);
      spawnParticles(sim, cx, cy, 26, '#94A3B8', 70, 250, 320, 3, 6.5);
      pushEvent(sim, 'wall_break', 1);
      emitNoisePulse(sim, cx, cy, 240, 60);
      if (br.revealsSecretId) {
        sim.treasureRoomsDiscovered.add(br.revealsSecretId);
      }
      spawnFloatingText(sim, cx, cy - 22, 'SECRET WALL SHATTERED!', '#FDE047');
      return;
    }

    // Hidden Treasure Container rich payout!
    if (br.kind === 'treasure_container') {
      addTrauma(sim, 0.25);
      spawnShockwave(sim, cx, cy, 88, '#FDE047', 0.44);
      spawnParticles(sim, cx, cy, 24, '#FDE047', 65, 240, 140, 2.5, 5.5);
      sim.gemsCollected.add(`tc_gem_${br.id}`);
      const coinBonus = 5 + sim.skillTree.relic_hunter * 2;
      for (let i = 0; i < coinBonus; i++) {
        sim.coinsCollected.add(`tc_coin_${br.id}_${i}`);
      }
      if (br.revealsSecretId) sim.treasureRoomsDiscovered.add(br.revealsSecretId);
      spawnFloatingText(sim, cx, cy - 22, `TREASURE! +${coinBonus} COINS · +1 GEM`, '#FDE047');
      pushEvent(sim, 'chest_open', 1);
      return;
    }

    addTrauma(sim, 0.22);
    spawnShockwave(sim, cx, cy, 62, br.kind === 'crystal' ? '#38BDF8' : '#FBBF24', 0.34);
    spawnParticles(sim, cx, cy, 18, br.kind === 'crystal' ? '#7DD3FC' : '#F59E0B', 60, 220, 260, 2.5, 5.5);
    pushEvent(sim, 'breakable_smash', 1);
    emitNoisePulse(sim, cx, cy, 170, 38);

    if (br.loot === 'heart') {
      if (sim.player.hearts < sim.player.maxHearts) {
        sim.player.hearts += 1;
        spawnFloatingText(sim, cx, cy - 16, '+1 HEART', '#34D399');
      } else {
        addShadowEnergy(sim, 22);
        spawnFloatingText(sim, cx, cy - 16, '+22% ENERGY', '#E879F9');
      }
    } else if (br.loot === 'energy') {
      addShadowEnergy(sim, 30);
      spawnFloatingText(sim, cx, cy - 16, '+30% SHADOW', '#C084FC');
    } else if (br.loot === 'gem') {
      sim.gemsCollected.add(`br_gem_${br.id}`);
      spawnFloatingText(sim, cx, cy - 16, '+1 GEM', '#38BDF8');
      pushEvent(sim, 'gem', 1);
    } else {
      const bonusCount = 2 + sim.skillTree.relic_hunter;
      for (let i = 0; i < bonusCount; i++) {
        sim.coinsCollected.add(`br_coin_${br.id}_${i}`);
      }
      spawnFloatingText(sim, cx, cy - 16, `+${bonusCount} COINS`, '#FDE047');
      const coinPitch = computeCoinPitchMultiplier(
        sim.player.comboCount,
        1,
        Math.abs(sim.player.vx),
        PHYSICS.runSpeed,
      );
      pushEvent(sim, 'coin', 1, coinPitch);
    }
  }
}

function resolveCombatHits(sim: SimulationState, dt: number): void {
  const p = sim.player;
  const atk = p.attack;
  const px = p.x + p.w * 0.5;
  const v7cb = getV7Callbacks();

  // 1. Active melee swing hitbox checks
  if (atk.kind !== 'none' && atk.timer > 0 && atk.damage > 0) {
    updateAttackHitbox(sim);
    const kb =
      atk.kind === 'heavy' || atk.kind === 'ground_slam' || atk.kind === 'eclipse_finisher'
        ? 340
        : atk.kind === 'shadow_strike'
          ? 270
          : 175;

    for (const e of sim.enemies) {
      if (e.dead || atk.hitIds.includes(e.id)) continue;
      const ew = e.kind === 'guardian' || e.kind === 'elite_warrior' ? 38 : 34;
      const eh = e.kind === 'guardian' || e.kind === 'elite_warrior' ? 42 : 36;
      if (aabbOverlap(atk.hitboxX, atk.hitboxY, atk.hitboxW, atk.hitboxH, e.x, e.y, ew, eh)) {
        atk.hitIds.push(e.id);
        damageEnemy(sim, e, atk.damage, atk.isCrit, atk.armorBreak, px, kb);
      }
    }

    // Breakables (crates, barrels, breakable walls, treasure containers, crystals, urns)
    for (const br of sim.breakables) {
      if (br.broken || atk.hitIds.includes(br.id)) continue;
      if (aabbOverlap(atk.hitboxX, atk.hitboxY, atk.hitboxW, atk.hitboxH, br.x, br.y, br.w, br.h)) {
        atk.hitIds.push(br.id);
        damageBreakable(sim, br, atk.damage);
      }
    }

    // Rune Switches (can be struck with sword!)
    for (const sw of sim.switches) {
      if (sw.activated || atk.hitIds.includes(sw.id)) continue;
      if (aabbOverlap(atk.hitboxX, atk.hitboxY, atk.hitboxW, atk.hitboxH, sw.x - 6, sw.y - 6, 40, 36)) {
        atk.hitIds.push(sw.id);
        activateEnvSwitch(sim, sw);
      }
    }

    // v7.0 Interactive Levers (struck with sword!)
    for (const lv of sim.levers) {
      if (lv.cooldown > 0 || atk.hitIds.includes(`lv_${lv.id}`)) continue;
      if (aabbOverlap(atk.hitboxX, atk.hitboxY, atk.hitboxW, atk.hitboxH, lv.x - 6, lv.y - 6, 38, 38)) {
        atk.hitIds.push(`lv_${lv.id}`);
        triggerLever(sim, lv, v7cb);
      }
    }

    // v7.0 Light Reflection Mirrors (struck with sword to rotate!)
    for (const ln of sim.lightNodes) {
      if (ln.kind !== 'mirror' || ln.cooldown > 0 || atk.hitIds.includes(`ln_${ln.id}`)) continue;
      if (aabbOverlap(atk.hitboxX, atk.hitboxY, atk.hitboxW, atk.hitboxH, ln.x - 22, ln.y - 22, 44, 44)) {
        atk.hitIds.push(`ln_${ln.id}`);
        rotateMirrorNode(sim, ln, v7cb);
      }
    }

    // v7.0 Symbol Combination Pillars (struck with sword in sequence!)
    for (const sp of sim.symbolPillars) {
      if (sp.cooldown > 0 || sp.activated || atk.hitIds.includes(`sp_${sp.id}`)) continue;
      if (aabbOverlap(atk.hitboxX, atk.hitboxY, atk.hitboxW, atk.hitboxH, sp.x - 6, sp.y - 6, 44, 52)) {
        atk.hitIds.push(`sp_${sp.id}`);
        hitSymbolPillar(sim, sp, v7cb);
      }
    }

    // Boss melee hits with v7.0 Guard, Weakness & Stun mechanics!
    const b = sim.boss;
    if (b && b.state !== 'defeated' && b.state !== 'intro' && !atk.hitIds.includes(b.id)) {
      if (aabbOverlap(atk.hitboxX, atk.hitboxY, atk.hitboxW, atk.hitboxH, b.x, b.y, b.w, b.h)) {
        atk.hitIds.push(b.id);
        const bx = b.x + b.w * 0.5;
        const fromFront = (px < bx && b.facing === -1) || (px > bx && b.facing === 1);
        const weaknessHit = isBossWeaknessExploited(b.weakness, p.weaponId, atk.kind);
        const breaksGuard =
          atk.armorBreak ||
          weaknessHit ||
          !fromFront ||
          atk.kind === 'heavy' ||
          atk.kind === 'ground_slam' ||
          atk.kind === 'eclipse_finisher';

        if (b.state === 'guard' && !breaksGuard) {
          spawnParticles(sim, bx - b.facing * 24, b.y + b.h * 0.5, 12, '#94A3B8', 60, 190, 120, 2.5, 4.5);
          spawnFloatingText(sim, bx, b.y - 20, 'GUARDED! HEAVY / FLANK', '#CBD5E1');
          pushEvent(sim, 'boss_guard', 1);
        } else {
          if (b.state === 'guard' && breaksGuard) {
            b.guardTimer = 0;
            b.armorBroken = true;
            b.state = 'stunned';
            b.stunTimer = 2.4;
            b.stateTimer = 2.4;
            b.critWindowTimer = 3.0;
            spawnShockwave(sim, bx, b.y + b.h * 0.5, 145, '#FDE047', 0.45);
            spawnFloatingText(sim, bx, b.y - 38, 'GUARD SHATTERED! STUNNED', '#FDE047');
            pushEvent(sim, 'boss_stun', 1);
          }

          const isCritWindow =
            b.state === 'vulnerable' || b.state === 'stunned' || b.critWindowTimer > 0;
          let bossDmg =
            atk.kind === 'eclipse_finisher'
              ? 2
              : isCritWindow
                ? atk.kind === 'heavy' || atk.kind === 'ground_slam' || atk.isCrit
                  ? 2
                  : 1
                : b.isSecretBoss
                  ? 0
                  : 1;
          if (bossDmg > 0 && weaknessHit) {
            bossDmg += 1;
            spawnFloatingText(sim, bx, b.y - 52, 'WEAKNESS EXPLOITED!', '#38BDF8');
          }
          if (bossDmg > 0) {
            damageBoss(sim, bossDmg, isCritWindow || weaknessHit);
            addShadowEnergy(sim, 14);
            registerComboHit(sim);
          } else {
            spawnFloatingText(sim, bx, b.y - 20, 'HIT RUNE SWITCH / CRIT WINDOW!', '#38BDF8');
            pushEvent(sim, 'enemy_block', 0.9);
          }
        }
      }
    }
  }

  // 2. Transformed Teleport-Dash damages enemies passed through!
  if (p.transformed && p.dashTimer > 0) {
    for (const e of sim.enemies) {
      if (e.dead || e.hitFlashTimer > 0) continue;
      if (aabbOverlap(p.x - 8, p.y - 4, p.w + 16, p.h + 8, e.x, e.y, 36, 38)) {
        const { damage, isCrit } = computePlayerAttackDamage(sim, 'shadow_strike');
        damageEnemy(sim, e, damage, isCrit, true, px, 280);
      }
    }
  }

  // 3. Player Charged Energy Wave Projectiles
  for (const proj of sim.playerProjectiles) {
    if (!proj.active) continue;
    proj.x += proj.vx * dt;
    proj.y += proj.vy * dt;
    proj.life -= dt;
    if (proj.life <= 0 || proj.x < 0 || proj.x > sim.level.width) {
      proj.active = false;
      continue;
    }

    for (const e of sim.enemies) {
      if (e.dead || proj.hitIds.includes(e.id)) continue;
      if (
        aabbOverlap(
          proj.x - proj.radius,
          proj.y - proj.radius,
          proj.radius * 2,
          proj.radius * 2,
          e.x,
          e.y,
          36,
          40,
        )
      ) {
        proj.hitIds.push(e.id);
        damageEnemy(sim, e, proj.damage, false, true, proj.x, 220);
        if (!proj.pierce) {
          proj.active = false;
          break;
        }
      }
    }

    for (const br of sim.breakables) {
      if (br.broken || proj.hitIds.includes(br.id)) continue;
      if (
        aabbOverlap(
          proj.x - proj.radius,
          proj.y - proj.radius,
          proj.radius * 2,
          proj.radius * 2,
          br.x,
          br.y,
          br.w,
          br.h,
        )
      ) {
        proj.hitIds.push(br.id);
        damageBreakable(sim, br, proj.damage);
      }
    }

    // Charged energy wave can also hit levers & mirrors from afar!
    for (const lv of sim.levers) {
      if (lv.cooldown > 0 || proj.hitIds.includes(`lv_${lv.id}`)) continue;
      if (aabbOverlap(proj.x - proj.radius, proj.y - proj.radius, proj.radius * 2, proj.radius * 2, lv.x, lv.y, 28, 30)) {
        proj.hitIds.push(`lv_${lv.id}`);
        triggerLever(sim, lv, v7cb);
      }
    }
    for (const ln of sim.lightNodes) {
      if (ln.kind !== 'mirror' || ln.cooldown > 0 || proj.hitIds.includes(`ln_${ln.id}`)) continue;
      if (aabbOverlap(proj.x - proj.radius, proj.y - proj.radius, proj.radius * 2, proj.radius * 2, ln.x - 18, ln.y - 18, 36, 36)) {
        proj.hitIds.push(`ln_${ln.id}`);
        rotateMirrorNode(sim, ln, v7cb);
      }
    }

    const b = sim.boss;
    if (b && b.state !== 'defeated' && b.state !== 'intro' && !proj.hitIds.includes(b.id)) {
      if (
        aabbOverlap(
          proj.x - proj.radius,
          proj.y - proj.radius,
          proj.radius * 2,
          proj.radius * 2,
          b.x,
          b.y,
          b.w,
          b.h,
        )
      ) {
        proj.hitIds.push(b.id);
        if (b.state === 'guard') {
          b.guardTimer = 0;
          b.state = 'stunned';
          b.stunTimer = 2.0;
          b.stateTimer = 2.0;
          b.critWindowTimer = 2.6;
          pushEvent(sim, 'boss_stun', 1);
          spawnFloatingText(sim, b.x + b.w * 0.5, b.y - 34, 'WAVE GUARD BREAK!', '#FDE047');
        }
        const canHit = !b.isSecretBoss || b.state === 'vulnerable' || b.state === 'stunned' || b.critWindowTimer > 0;
        if (canHit) {
          const weak = isBossWeaknessExploited(b.weakness, p.weaponId, 'charged_wave');
          damageBoss(sim, weak ? 2 : 1, b.critWindowTimer > 0 || weak);
        }
      }
    }
  }
}

function updatePlayer(sim: SimulationState, input: InputState, dt: number): void {
  const p = sim.player;
  const perk = SKIN_BY_ID[sim.skinId].perk;
  const transformSpeedMult = p.transformed ? 1.3 : 1.0;
  const runSpeed = PHYSICS.runSpeed * perk.speedMultiplier * transformSpeedMult;
  const wasOnGround = p.onGround;

  if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
  if (p.hitFlashTimer > 0) p.hitFlashTimer = Math.max(0, p.hitFlashTimer - dt);
  if (p.wallJumpLockTimer > 0) p.wallJumpLockTimer = Math.max(0, p.wallJumpLockTimer - dt);
  if (p.respawnSpiralTimer > 0) p.respawnSpiralTimer = Math.max(0, p.respawnSpiralTimer - dt);
  if (p.dashCooldown > 0) p.dashCooldown = Math.max(0, p.dashCooldown - dt);
  if (p.specialCooldown > 0) p.specialCooldown = Math.max(0, p.specialCooldown - dt);
  if (p.dodgeWindowTimer > 0) p.dodgeWindowTimer = Math.max(0, p.dodgeWindowTimer - dt);
  if (p.transformCooldown > 0) p.transformCooldown = Math.max(0, p.transformCooldown - dt);
  if (p.comboDisplayTimer > 0) {
    p.comboDisplayTimer = Math.max(0, p.comboDisplayTimer - dt);
    if (p.comboDisplayTimer <= 0) p.comboCount = 0;
  }

  // Attack timers
  const atk = p.attack;
  if (atk.timer > 0) {
    atk.timer = Math.max(0, atk.timer - dt);
    if (atk.timer <= 0) {
      atk.kind = 'none';
    }
  }
  if (atk.cooldown > 0) atk.cooldown = Math.max(0, atk.cooldown - dt);
  if (atk.comboWindow > 0) {
    atk.comboWindow = Math.max(0, atk.comboWindow - dt);
    if (atk.comboWindow <= 0) atk.comboStep = 0;
  }
  if (p.attackBufferTimer > 0) p.attackBufferTimer = Math.max(0, p.attackBufferTimer - dt);
  if (p.heavyBufferTimer > 0) p.heavyBufferTimer = Math.max(0, p.heavyBufferTimer - dt);

  if (p.shieldTimer > 0) {
    p.shieldTimer = Math.max(0, p.shieldTimer - dt);
    if (p.shieldTimer <= 0) p.shieldCharges = 0;
  }
  if (p.invisTimer > 0) p.invisTimer = Math.max(0, p.invisTimer - dt);
  if (p.timeSlowTimer > 0) p.timeSlowTimer = Math.max(0, p.timeSlowTimer - dt);

  if (p.transformed) {
    p.transformTimer = Math.max(0, p.transformTimer - dt);
    if (Math.random() < 0.32 && sim.graphicsQuality !== 'low') {
      spawnParticles(sim, p.x + p.w * 0.5, p.y + p.h * 0.5, 1, '#E879F9', 15, 55, -50, 2, 4);
    }
    if (p.transformTimer <= 0) {
      p.transformed = false;
      p.transformCooldown = 1.5;
      spawnFloatingText(sim, p.x + p.w * 0.5, p.y - 20, 'SHADOW FORM ENDED', '#C084FC');
    }
  }

  if (input.cycleSpecialJustPressed) {
    cycleEquippedSpecial(sim);
  }
  if (input.specialJustPressed) {
    activateSpecialAbility(sim);
  }
  if (input.transformJustPressed) {
    triggerShadowTransformation(sim);
  }

  // Combat Input Handling
  if (input.attackJustPressed) {
    p.attackBufferTimer = 0.16;
  }
  if (input.heavyJustPressed) {
    p.heavyBufferTimer = 0.18;
  }

  // Charged Energy Attack charge accumulation
  const chargeThreshold = Math.max(
    0.2,
    PHYSICS.chargeAttackThreshold * (1 - sim.skillTree.charged_surge * 0.3),
  );
  if (input.attackHeld && !p.slamActive) {
    atk.chargeTime = Math.min(chargeThreshold * 1.4, atk.chargeTime + dt);
  }
  if (input.attackJustReleased) {
    if (atk.chargeTime >= chargeThreshold && atk.cooldown <= 0) {
      fireChargedEnergyWave(sim);
    }
    atk.chargeTime = 0;
  } else if (!input.attackHeld) {
    atk.chargeTime = 0;
  }

  // Execute buffered Heavy or Basic/Air/Slam/Shadow Strike attacks
  if (p.heavyBufferTimer > 0 && atk.cooldown <= 0 && atk.timer <= 0) {
    p.heavyBufferTimer = 0;
    exitSlide(sim);
    if (!p.onGround && input.down) {
      p.slamActive = true;
      p.vy = 860;
      p.vx *= 0.25;
      p.hasMovedSinceReset = true;
    } else {
      startMeleeAttack(sim, 'heavy');
    }
  } else if (p.attackBufferTimer > 0 && atk.cooldown <= 0 && atk.timer <= 0) {
    p.attackBufferTimer = 0;
    exitSlide(sim);
    if (p.dashTimer > 0) {
      startMeleeAttack(sim, 'shadow_strike');
    } else if (!p.onGround && input.down) {
      p.slamActive = true;
      p.vy = 860;
      p.vx *= 0.25;
      p.hasMovedSinceReset = true;
    } else if (!p.onGround) {
      startMeleeAttack(sim, 'air_slash');
    } else {
      const nextStep = (atk.comboWindow > 0 ? (atk.comboStep % 3) + 1 : 1) as 1 | 2 | 3;
      atk.comboStep = nextStep;
      atk.comboWindow = PHYSICS.comboWindow;
      const kind: AttackKind =
        nextStep === 1 ? 'basic_1' : nextStep === 2 ? 'basic_2' : 'basic_3';
      startMeleeAttack(sim, kind);
    }
  }

  sim.worldTimeScale = p.timeSlowTimer > 0 ? 0.38 : 1.0;

  const recover = Math.min(1, dt * 14);
  p.scaleX += (1 - p.scaleX) * recover;
  p.scaleY += (1 - p.scaleY) * recover;

  const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (moveDir !== 0 && p.wallJumpLockTimer <= 0 && p.dashTimer <= 0) {
    p.facing = moveDir > 0 ? 1 : -1;
    p.hasMovedSinceReset = true;
  }

  // Trigger Shadow Dash (also grants Perfect Dodge evasion window!)
  if (
    input.dashJustPressed &&
    sim.unlockedAbilities.has('shadow_dash') &&
    p.dashCooldown <= 0 &&
    p.dashTimer <= 0
  ) {
    exitSlide(sim);
    const dashDir = moveDir !== 0 ? (moveDir > 0 ? 1 : -1) : p.facing;
    p.facing = dashDir;
    p.dashTimer = PHYSICS.dashDuration;
    p.dashCooldown = p.transformed ? p.dashMaxCooldown * 0.65 : p.dashMaxCooldown;
    p.vx = dashDir * (p.transformed ? PHYSICS.dashSpeed * 1.25 : PHYSICS.dashSpeed);
    p.vy = 0;
    p.dodgeWindowTimer = PHYSICS.perfectDodgeWindow + sim.skillTree.phantom_step * 0.06;
    p.invulnTimer = Math.max(p.invulnTimer, PHYSICS.dashDuration + 0.08);
    p.scaleX = 1.32;
    p.scaleY = 0.72;
    p.hasMovedSinceReset = true;
    sim.abilitiesUsedThisRun += 1;
    const ghostCol = p.transformed ? '#E879F9' : '#38BDF8';
    spawnDashGhost(sim, p.x, p.y, p.facing, ghostCol);
    spawnShockwave(sim, p.x + p.w * 0.5, p.y + p.h * 0.5, 58, ghostCol, 0.28);
    spawnParticles(sim, p.x + p.w * 0.5, p.y + p.h * 0.5, 10, ghostCol, 60, 180, 0, 2, 4.5);
    pushEvent(sim, 'dash', 1);
  }

  if (input.jumpJustPressed) {
    p.jumpBufferTimer = PHYSICS.jumpBufferTime;
    p.hasMovedSinceReset = true;
  } else {
    p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
  }

  // Handle Crouch / Slide on ground
  if (p.dashTimer <= 0 && p.onGround && input.down && atk.timer <= 0) {
    if (!p.isSliding) {
      const startSpeed = Math.abs(p.vx) > 90 ? PHYSICS.slideSpeed : 0;
      p.y += p.h - PHYSICS.slideHeight;
      p.h = PHYSICS.slideHeight;
      p.isSliding = true;
      p.slideTimer = startSpeed > 0 ? PHYSICS.slideDuration : 0;
      if (startSpeed > 0) {
        p.vx = p.facing * startSpeed;
        p.scaleX = 1.24;
        p.scaleY = 0.76;
        spawnParticles(sim, p.x + p.w * 0.5, p.y + p.h, 6, '#CBD5E1', 35, 110, 120, 2, 4);
        pushEvent(sim, 'slide', 0.85);
      }
    } else if (p.slideTimer > 0) {
      p.slideTimer = Math.max(0, p.slideTimer - dt);
      p.vx *= Math.pow(0.28, dt);
      if (Math.random() < 0.35) {
        spawnParticles(sim, p.x + p.w * 0.5, p.y + p.h, 1, '#94A3B8', 20, 60, 80, 2, 3.5);
      }
    } else {
      const targetVx = moveDir * (runSpeed * 0.42);
      p.vx += (targetVx - p.vx) * Math.min(1, dt * 12);
    }
  } else if (p.isSliding) {
    exitSlide(sim);
  }

  if (p.dashTimer > 0) {
    p.dashTimer = Math.max(0, p.dashTimer - dt);
    p.vy = 0;
    if (Math.floor(p.dashTimer * 60) % 2 === 0) {
      spawnDashGhost(
        sim,
        p.x,
        p.y,
        p.facing,
        p.transformed ? '#E879F9' : SKIN_BY_ID[sim.skinId].lanternColor,
      );
    }
    if (p.dashTimer <= 0) {
      // Preserve crisp exit momentum when player holds direction
      p.vx *= moveDir !== 0 && Math.sign(moveDir) === Math.sign(p.vx) ? 0.64 : 0.46;
    }
  } else if (p.wallJumpLockTimer <= 0 && !p.isSliding && !p.slamActive) {
    const baseAccel = p.onGround ? PHYSICS.groundAccel : PHYSICS.airAccel;
    const decel = p.onGround ? PHYSICS.groundDecel : PHYSICS.airDecel;
    if (moveDir !== 0) {
      // Snap turn-around boost when reversing direction
      const reversing = p.vx !== 0 && Math.sign(p.vx) !== moveDir;
      const accel = reversing ? baseAccel * 1.48 : baseAccel;
      const targetVx = moveDir * runSpeed;
      if (p.vx < targetVx) p.vx = Math.min(targetVx, p.vx + accel * dt);
      else if (p.vx > targetVx) p.vx = Math.max(targetVx, p.vx - accel * dt);
    } else {
      if (Math.abs(p.vx) <= decel * dt) p.vx = 0;
      else p.vx -= Math.sign(p.vx) * decel * dt;
    }
  }

  if (p.onGround) {
    p.coyoteTimer = PHYSICS.coyoteTime;
    p.airJumpsLeft = p.maxAirJumps;
    p.wallCoyoteTimer = 0;
    p.wallCoyoteDir = 0;
  } else {
    p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    if (p.onWallDir !== 0) {
      p.wallCoyoteTimer = 0.1;
      p.wallCoyoteDir = p.onWallDir;
    } else if ((p.wallCoyoteTimer ?? 0) > 0) {
      p.wallCoyoteTimer = Math.max(0, (p.wallCoyoteTimer ?? 0) - dt);
      if (p.wallCoyoteTimer <= 0) p.wallCoyoteDir = 0;
    }
  }

  const effectiveWallDir = p.onWallDir !== 0 ? p.onWallDir : (p.wallCoyoteTimer ?? 0) > 0 ? (p.wallCoyoteDir ?? 0) : 0;

  if (p.jumpBufferTimer > 0) {
    if (p.coyoteTimer > 0) {
      exitSlide(sim);
      p.dashTimer = 0;
      p.slamActive = false;
      p.vy = PHYSICS.jumpVelocity;
      p.onGround = false;
      p.coyoteTimer = 0;
      p.jumpBufferTimer = 0;
      p.scaleX = 0.8;
      p.scaleY = 1.22;
      spawnParticles(sim, p.x + p.w * 0.5, p.y + p.h, 6, '#CBD5E1', 35, 115, 120, 2, 4);
      pushEvent(sim, 'jump', 1, computeJumpPitchMultiplier(Math.abs(p.vx), PHYSICS.runSpeed, p.comboCount));
    } else if (effectiveWallDir !== 0) {
      exitSlide(sim);
      p.dashTimer = 0;
      p.slamActive = false;
      p.vx = -effectiveWallDir * PHYSICS.wallJumpVx;
      p.vy = PHYSICS.wallJumpVy;
      p.facing = (-effectiveWallDir) as 1 | -1;
      p.wallJumpLockTimer = PHYSICS.wallJumpLock;
      p.jumpBufferTimer = 0;
      p.airJumpsLeft = p.maxAirJumps;
      p.scaleX = 0.82;
      p.scaleY = 1.2;
      const wallX = effectiveWallDir > 0 ? p.x + p.w : p.x;
      spawnParticles(sim, wallX, p.y + p.h * 0.5, 7, '#E2E8F0', 50, 145, 180, 2, 4.5);
      pushEvent(sim, 'wall_jump', 1, computeJumpPitchMultiplier(Math.abs(p.vx), PHYSICS.runSpeed, p.comboCount));
      p.onWallDir = 0;
      p.wallCoyoteTimer = 0;
      p.wallCoyoteDir = 0;
    } else if (p.airJumpsLeft > 0 && sim.unlockedAbilities.has('double_jump')) {
      exitSlide(sim);
      p.dashTimer = 0;
      p.slamActive = false;
      p.vy = PHYSICS.doubleJumpVelocity;
      p.airJumpsLeft -= 1;
      p.jumpBufferTimer = 0;
      p.scaleX = 0.8;
      p.scaleY = 1.24;
      spawnShockwave(sim, p.x + p.w * 0.5, p.y + p.h, 46, '#6EE7B7', 0.28);
      spawnParticles(sim, p.x + p.w * 0.5, p.y + p.h, 9, '#6EE7B7', 45, 140, 80, 2, 4.5);
      pushEvent(sim, 'double_jump', 1, computeJumpPitchMultiplier(Math.abs(p.vx), PHYSICS.runSpeed, p.comboCount));
    }
  }

  if (input.jumpJustReleased && p.vy < -120) {
    p.vy *= PHYSICS.jumpCutMultiplier;
  }

  if (p.dashTimer <= 0) {
    // Apex hang-time for precision air control + faster responsive falling
    const nearApex = !p.onGround && !p.slamActive && Math.abs(p.vy) < 92 && input.jumpHeld;
    const gravMult = p.slamActive ? 1.8 : nearApex ? 0.65 : p.vy > 45 ? 1.22 : 1.0;
    p.vy = Math.min(p.slamActive ? 980 : PHYSICS.maxFallSpeed, p.vy + PHYSICS.gravity * gravMult * dt);
    if (!p.onGround && !p.slamActive && p.onWallDir !== 0 && p.vy > PHYSICS.wallSlideSpeed && moveDir === p.onWallDir) {
      p.vy = PHYSICS.wallSlideSpeed;
    }
  }

  // Sub-stepped movement integration to eliminate high-speed tunneling (Dash / Ground Slam)
  const totalDx = p.vx * dt;
  const totalDy = p.vy * dt;
  const maxStepDisp = 14;
  const substeps = Math.max(1, Math.min(6, Math.ceil(Math.max(Math.abs(totalDx), Math.abs(totalDy)) / maxStepDisp)));
  const subDt = dt / substeps;

  p.onWallDir = 0;
  p.onGround = false;
  p.landingImpact = Math.max(0, (p.landingImpact ?? 0) - dt * 4);

  for (let step = 0; step < substeps; step++) {
    // Horizontal substep
    p.x += p.vx * subDt;
    p.x = Math.max(0, Math.min(sim.level.width - p.w, p.x));

    for (const plat of sim.platforms) {
      if (!isPlatformSolid(plat)) continue;
      if (aabbOverlap(p.x, p.y, p.w, p.h, plat.x, plat.y, plat.w, plat.h)) {
        if (p.vx > 0) {
          p.x = plat.x - p.w;
          p.vx = 0;
          p.dashTimer = 0;
          if (!wasOnGround) p.onWallDir = 1;
        } else if (p.vx < 0) {
          p.x = plat.x + plat.w;
          p.vx = 0;
          p.dashTimer = 0;
          if (!wasOnGround) p.onWallDir = -1;
        }
      }
    }

    // Solid Breakable Walls block player until destroyed
    for (const br of sim.breakables) {
      if (!isBreakableSolid(br)) continue;
      if (aabbOverlap(p.x, p.y, p.w, p.h, br.x, br.y, br.w, br.h)) {
        if (p.vx > 0) {
          p.x = br.x - p.w;
          p.vx = 0;
          p.dashTimer = 0;
        } else if (p.vx < 0) {
          p.x = br.x + br.w;
          p.vx = 0;
          p.dashTimer = 0;
        }
      }
    }

    // Closed Interactive Doors block player until opened
    for (const door of sim.doors) {
      if (!isDoorSolid(door)) continue;
      if (aabbOverlap(p.x, p.y, p.w, p.h, door.x, door.y, door.w, door.h)) {
        if (p.vx > 0) {
          p.x = door.x - p.w;
          p.vx = 0;
          p.dashTimer = 0;
        } else if (p.vx < 0) {
          p.x = door.x + door.w;
          p.vx = 0;
          p.dashTimer = 0;
        }
      }
    }

    // Push Blocks lateral solid resistance (allows pushing!)
    for (const blk of sim.pushBlocks) {
      if (aabbOverlap(p.x, p.y, p.w, p.h, blk.x, blk.y, blk.w, blk.h)) {
        if (p.y + p.h > blk.y + 8) {
          if (p.vx > 0 && p.x + p.w - p.vx * subDt <= blk.x + 8) {
            p.x = blk.x - p.w;
          } else if (p.vx < 0 && p.x - p.vx * subDt >= blk.x + blk.w - 8) {
            p.x = blk.x + blk.w;
          }
        }
      }
    }

    // Vertical substep
    const prevBottom = p.y + p.h;
    p.y += p.vy * subDt;

    for (const plat of sim.platforms) {
      if (!isPlatformSolid(plat)) continue;
      if (aabbOverlap(p.x, p.y, p.w, p.h, plat.x, plat.y, plat.w, plat.h)) {
        if (p.vy >= 0 && prevBottom <= plat.y + 26) {
          const impactVy = p.vy;
          p.y = plat.y - p.h;
          p.vy = 0;
          p.onGround = true;
          p.airJumpsLeft = p.maxAirJumps;
          if (plat.kind === 'moving' && plat.vx !== 0) {
            const carryDx = plat.vx * subDt;
            p.x = Math.max(0, Math.min(sim.level.width - p.w, p.x + carryDx));
            for (const wall of sim.platforms) {
              if (wall === plat || !isPlatformSolid(wall)) continue;
              if (aabbOverlap(p.x, p.y, p.w, p.h, wall.x, wall.y, wall.w, wall.h)) {
                p.x = carryDx > 0 ? wall.x - p.w : wall.x + wall.w;
              }
            }
            for (const door of sim.doors) {
              if (!isDoorSolid(door)) continue;
              if (aabbOverlap(p.x, p.y, p.w, p.h, door.x, door.y, door.w, door.h)) {
                p.x = carryDx > 0 ? door.x - p.w : door.x + door.w;
              }
            }
          } else if (plat.kind === 'elevator') {
            p.y += plat.vy * subDt;
          }

          if (p.slamActive) {
            p.slamActive = false;
            addTrauma(sim, 0.56);
            const slamRadius = 118 + sim.skillTree.heavy_breaker * 24;
            spawnShockwave(sim, p.x + p.w * 0.5, p.y + p.h, slamRadius, '#F59E0B', 0.44);
            spawnParticles(sim, p.x + p.w * 0.5, p.y + p.h, 22, '#FBBF24', 70, 260, 260, 3, 6);
            spawnFloatingText(sim, p.x + p.w * 0.5, p.y - 18, 'GROUND SLAM!', '#FDE047');
            emitNoisePulse(sim, p.x + p.w * 0.5, p.y + p.h, 280, 72);
            startMeleeAttack(sim, 'ground_slam');
          } else if (!wasOnGround && impactVy > 220) {
            const impactScale = Math.min(1, impactVy / 650);
            p.landingImpact = impactScale;
            p.scaleX = 1.15 + impactScale * 0.14;
            p.scaleY = 0.85 - impactScale * 0.12;
            spawnParticles(
              sim,
              p.x + p.w * 0.5,
              p.y + p.h,
              Math.round(4 + impactScale * 6),
              '#94A3B8',
              30,
              95 + impactScale * 40,
              160,
              2,
              4,
            );
            pushEvent(sim, 'land', impactScale);
            if (impactVy > 360) {
              emitNoisePulse(sim, p.x + p.w * 0.5, p.y + p.h, 195, 44);
            }
          }

          if ((plat.kind === 'crumble' || plat.kind === 'fragile_bridge') && plat.crumbleState === 'solid') {
            plat.crumbleState = 'shaking';
            plat.crumbleTimer =
              plat.kind === 'fragile_bridge' ? 0.26 : PHYSICS.crumbleShakeTime;
          }
        } else if (p.vy < 0) {
          // Ledge corner nudge: grazing a platform edge by <= 8px nudges smoothly past instead of head-bonking!
          const overlapLeft = p.x + p.w - plat.x;
          const overlapRight = plat.x + plat.w - p.x;
          if (overlapLeft > 0 && overlapLeft <= 8) {
            p.x = plat.x - p.w - 0.5;
          } else if (overlapRight > 0 && overlapRight <= 8) {
            p.x = plat.x + plat.w + 0.5;
          } else {
            p.y = plat.y + plat.h;
            p.vy = 0;
          }
        }
      }
    }

    // Stand on top of Push Blocks
    for (const blk of sim.pushBlocks) {
      if (aabbOverlap(p.x, p.y, p.w, p.h, blk.x, blk.y, blk.w, blk.h)) {
        if (p.vy >= 0 && prevBottom <= blk.y + 18) {
          p.y = blk.y - p.h;
          p.vy = 0;
          p.onGround = true;
          p.airJumpsLeft = p.maxAirJumps;
        }
      }
    }

    // Stand on extended Interactive Moving Bridges
    if (p.vy >= 0) {
      const bridge = getWalkableMovingBridge(sim, p.x, p.y, p.w, p.h, prevBottom);
      if (bridge) {
        p.y = bridge.y - p.h;
        p.vy = 0;
        p.onGround = true;
        p.airJumpsLeft = p.maxAirJumps;
      }
    }

    // Stand on Precision Platformer Floors (disappearing floors, intact fake safe zones, jump-reactive shifters)
    if (p.vy >= 0 && !p.onGround) {
      const precFloor = getWalkablePrecisionFloor(sim, p.x, p.y, p.w, p.h, prevBottom);
      if (precFloor) {
        p.y = precFloor.y - p.h;
        p.vy = 0;
        p.onGround = true;
        p.airJumpsLeft = p.maxAirJumps;
        if (precFloor.vx !== 0) {
          p.x = Math.max(0, Math.min(sim.level.width - p.w, p.x + precFloor.vx * subDt));
        }
        if (precFloor.vy !== 0) {
          p.y += precFloor.vy * subDt;
        }
      }
    }

    // Stand on Special Challenge Reversing Platforms & Invisible Walkable Ledges
    if (p.vy >= 0 && !p.onGround) {
      const specFloor = getWalkableSpecialFloor(sim, p.x, p.y, p.w, p.h, prevBottom);
      if (specFloor) {
        p.y = specFloor.y - p.h;
        p.vy = 0;
        p.onGround = true;
        p.airJumpsLeft = p.maxAirJumps;
        if (specFloor.vx !== 0) {
          p.x = Math.max(0, Math.min(sim.level.width - p.w, p.x + specFloor.vx * subDt));
        }
        if (specFloor.vy !== 0) {
          p.y += specFloor.vy * subDt;
        }
      }
    }
  }

  // Wall cling proximity probe
  if (!p.onGround && p.onWallDir === 0) {
    for (const plat of sim.platforms) {
      if (!isPlatformSolid(plat)) continue;
      if (plat.h < 44) continue;
      if (p.y + p.h > plat.y + 6 && p.y < plat.y + plat.h - 6) {
        if (Math.abs(p.x + p.w - plat.x) <= 3) {
          p.onWallDir = 1;
          break;
        }
        if (Math.abs(p.x - (plat.x + plat.w)) <= 3) {
          p.onWallDir = -1;
          break;
        }
      }
    }
  }

  // Interactive [E] key triggers the single closest nearby Lever, Mirror, or Symbol Pillar
  if (input.interactJustPressed) {
    const v7cb = getV7Callbacks();
    const pxCenter = p.x + p.w * 0.5;
    const pyCenter = p.y + p.h * 0.5;
    let bestDist = 72;
    let bestAction: (() => void) | null = null;

    for (const lv of sim.levers) {
      const d = Math.hypot(lv.x + 14 - pxCenter, lv.y + 14 - pyCenter);
      if (d <= bestDist) {
        bestDist = d;
        bestAction = () => triggerLever(sim, lv, v7cb);
      }
    }
    for (const ln of sim.lightNodes) {
      if (ln.kind !== 'mirror') continue;
      const d = Math.hypot(ln.x - pxCenter, ln.y - pyCenter);
      if (d <= bestDist) {
        bestDist = d;
        bestAction = () => rotateMirrorNode(sim, ln, v7cb);
      }
    }
    for (const sp of sim.symbolPillars) {
      if (sp.activated) continue;
      const d = Math.hypot(sp.x + 16 - pxCenter, sp.y + 20 - pyCenter);
      if (d <= bestDist) {
        bestDist = d;
        bestAction = () => hitSymbolPillar(sim, sp, v7cb);
      }
    }
    if (bestAction) bestAction();
  }

  // Interactive Spring Jump Pads
  for (const jp of sim.jumpPads) {
    if (jp.bounceTimer > 0) jp.bounceTimer = Math.max(0, jp.bounceTimer - dt);
    if (
      p.vy >= -80 &&
      aabbOverlap(p.x + 2, p.y + p.h - 14, p.w - 4, 16, jp.x, jp.y, jp.w, 16)
    ) {
      exitSlide(sim);
      p.slamActive = false;
      p.vy = jp.power ?? -840;
      p.onGround = false;
      p.airJumpsLeft = p.maxAirJumps;
      p.scaleX = 0.76;
      p.scaleY = 1.3;
      jp.bounceTimer = 0.36;
      spawnShockwave(sim, jp.x + jp.w * 0.5, jp.y, 64, '#34D399', 0.34);
      spawnParticles(sim, jp.x + jp.w * 0.5, jp.y, 12, '#6EE7B7', 50, 175, 100, 2.5, 5);
      pushEvent(sim, 'spring_pad', 1);
    }
  }

  // Step-on Rune Switch Activation
  for (const sw of sim.switches) {
    if (sw.glowTimer > 0) sw.glowTimer = Math.max(0, sw.glowTimer - dt);
    if (!sw.activated && aabbOverlap(p.x, p.y, p.w, p.h, sw.x - 4, sw.y - 4, 34, 30)) {
      activateEnvSwitch(sim, sw);
    }
  }

  for (const br of sim.breakables) {
    if (br.hitFlashTimer > 0) br.hitFlashTimer = Math.max(0, br.hitFlashTimer - dt);
  }

  if (p.onGround && Math.abs(p.vx) > 25 && !p.isSliding) {
    p.walkDist += Math.abs(p.vx) * dt;
    sim.stepSoundTimer -= dt;
    if (sim.stepSoundTimer <= 0) {
      sim.stepSoundTimer = 0.28;
      pushEvent(sim, 'footstep', 0.5);
    }
  } else {
    sim.stepSoundTimer = 0.08;
  }

  const anchorX = p.x + p.w * 0.5 - p.facing * 5;
  const anchorY = p.y + (p.isSliding ? 8 : 14);
  p.scarfPoints[0].x = anchorX;
  p.scarfPoints[0].y = anchorY;
  for (let i = 1; i < p.scarfPoints.length; i++) {
    const prev = p.scarfPoints[i - 1];
    const curr = p.scarfPoints[i];
    const targetX = prev.x - p.facing * 6;
    const targetY = prev.y + 1.5 + Math.sin(sim.elapsedTime * 7 + i * 0.7) * 1.4;
    curr.x += (targetX - curr.x) * Math.min(1, dt * 18);
    curr.y += (targetY - curr.y) * Math.min(1, dt * 18);
  }

  if (p.y > sim.level.height + 64) {
    triggerPlayerHit(sim, 'Fell into the abyss');
  }
}

function updateShadowCopy(sim: SimulationState, dt: number): void {
  const p = sim.player;
  const sh = sim.shadow;
  sh.pulsePhase += dt * 6;

  if (!p.hasMovedSinceReset) return;

  sh.elapsedMoving += dt;

  const lastSample = sh.trail[sh.trail.length - 1];
  if (!lastSample || sh.elapsedMoving - lastSample.t >= PHYSICS.shadowSampleRate) {
    sh.trail.push({
      t: sh.elapsedMoving,
      x: p.x,
      y: p.y + (p.h - PHYSICS.playerHeight),
      facing: p.facing,
      onWall: p.onWallDir !== 0,
      inAir: !p.onGround,
    });
  }

  const delay = getEffectiveShadowDelay(sim);
  const timeToSpawn = delay - sh.elapsedMoving;

  if (!sh.active && timeToSpawn <= PHYSICS.shadowWarningDuration && timeToSpawn > 0) {
    if (sh.warningTimer === 0) pushEvent(sim, 'shadow_warn', 1);
    sh.warningTimer = PHYSICS.shadowWarningDuration - timeToSpawn;
    if (sh.trail.length > 0) {
      sh.x = sh.trail[0].x;
      sh.y = sh.trail[0].y;
    }
  }

  if (sh.elapsedMoving >= delay && sh.trail.length > 0) {
    if (!sh.active) {
      sh.active = true;
      sh.warningTimer = 0;
      spawnShockwave(sim, sh.x + p.w * 0.5, sh.y + PHYSICS.playerHeight * 0.5, 62, '#E11D48', 0.4);
      spawnParticles(sim, sh.x + p.w * 0.5, sh.y + PHYSICS.playerHeight * 0.5, 18, '#E11D48', 50, 180, -40, 3, 6);
      spawnFloatingText(sim, sh.x + p.w * 0.5, sh.y - 14, 'SHADOW AWAKENED', '#FB7185');
      pushEvent(sim, 'shadow_spawn', 1);
    }

    const playbackT = sh.elapsedMoving - delay;
    while (sh.headIndex + 1 < sh.trail.length && sh.trail[sh.headIndex + 1].t <= playbackT) {
      sh.headIndex++;
    }

    const curr = sh.trail[sh.headIndex];
    const next = sh.trail[sh.headIndex + 1];
    if (next && next.t > curr.t) {
      const alpha = Math.max(0, Math.min(1, (playbackT - curr.t) / (next.t - curr.t)));
      sh.x = curr.x + (next.x - curr.x) * alpha;
      sh.y = curr.y + (next.y - curr.y) * alpha;
    } else {
      sh.x = curr.x;
      sh.y = curr.y;
    }
    sh.facing = curr.facing;
    sh.onWall = curr.onWall;
    sh.inAir = curr.inAir;

    if (sh.headIndex > 90) {
      sh.trail.splice(0, sh.headIndex - 10);
      sh.headIndex = 10;
    }

    if (p.invisTimer <= 0) {
      const dx = sh.x + p.w * 0.5 - (p.x + p.w * 0.5);
      const dy = sh.y + PHYSICS.playerHeight * 0.5 - (p.y + p.h * 0.5);
      const distSq = dx * dx + dy * dy;
      if (distSq <= PHYSICS.shadowHitRadius * PHYSICS.shadowHitRadius) {
        triggerPlayerHit(sim, 'Caught by your Shadow Copy');
      } else if (sim.pendingEndPhase === null) {
        const prox = computeShadowProximityAudio(Math.sqrt(distSq));
        if (prox.inRange) {
          sh.proximityPulseTimer = (sh.proximityPulseTimer ?? 0) - dt;
          if (sh.proximityPulseTimer <= 0) {
            pushEvent(sim, 'shadow_proximity_warn', prox.intensity);
            sh.proximityPulseTimer = prox.intervalSec;
          }
        } else {
          sh.proximityPulseTimer = 0;
        }
      }
    } else {
      sh.proximityPulseTimer = 0;
    }
  }
}

function updateHiddenWalls(sim: SimulationState, dt: number): void {
  const p = sim.player;
  for (const hw of sim.hiddenWalls) {
    if (!hw.revealed) {
      if (aabbOverlap(p.x - 16, p.y - 8, p.w + 32, p.h + 16, hw.x, hw.y, hw.w, hw.h)) {
        hw.revealed = true;
        if (hw.treasureRoomId) {
          sim.treasureRoomsDiscovered.add(hw.treasureRoomId);
          spawnFloatingText(sim, hw.x + hw.w * 0.5, hw.y - 16, 'HIDDEN TREASURE ROOM!', '#FDE047');
        } else {
          spawnFloatingText(sim, hw.x + hw.w * 0.5, hw.y - 10, 'SECRET PATH!', '#FDE047');
        }
        spawnParticles(sim, hw.x + hw.w * 0.5, hw.y + hw.h * 0.5, 16, '#FDE047', 40, 140, 40, 2.5, 5);
        pushEvent(sim, 'secret', 1);
        if (
          triggerCinematic(
            sim,
            'secret_discovery',
            hw.treasureRoomId ? 'SECRET VAULT DISCOVERED' : 'HIDDEN PASSAGE FOUND',
            'Explore the concealed chamber for rare spoils',
            hw.x + hw.w * 0.5,
            hw.y + hw.h * 0.5,
            '#FDE047',
            2.0,
            `secret_${hw.id}`,
          )
        ) {
          pushEvent(sim, 'cinematic_cue', 0.7);
        }
      }
    } else if (hw.alpha > 0.14) {
      hw.alpha = Math.max(0.14, hw.alpha - dt * 2.4);
    }
  }
}

function updateTraps(sim: SimulationState, dt: number): void {
  const p = sim.player;
  const px = p.x + p.w * 0.5;
  const py = p.y + p.h * 0.5;
  const TRAP_AUDIO_RANGE = 420;
  const SAW_AUDIO_RANGE = 360;

  for (const trap of sim.traps) {
    if (trap.kind === 'spikes') {
      trap.state = 'active';
      if (aabbOverlap(p.x + 4, p.y + 6, p.w - 8, p.h - 6, trap.x + 4, trap.y + 4, trap.w - 8, trap.h - 4)) {
        triggerPlayerHit(sim, 'Impaled by floor spikes');
      }
    } else if (trap.kind === 'timed_spikes') {
      const period = trap.period ?? 2.8;
      const prevState = trap.state;
      trap.timer = (trap.timer + dt) % period;
      const activeEnd = period * 0.36;
      const telegraphStart = period * 0.78;
      const tDist = Math.hypot(trap.x + trap.w * 0.5 - px, trap.y + trap.h * 0.5 - py);

      if (trap.timer < activeEnd) {
        trap.state = 'active';
        if (prevState !== 'active' && tDist <= TRAP_AUDIO_RANGE) {
          pushEvent(sim, 'trap_spike_activate', Math.max(0.28, 1 - tDist / TRAP_AUDIO_RANGE));
        }
      } else if (trap.timer >= telegraphStart) {
        trap.state = 'telegraph';
        if (prevState !== 'telegraph' && tDist <= TRAP_AUDIO_RANGE) {
          pushEvent(sim, 'trap_telegraph', Math.max(0.25, 0.65 * (1 - tDist / TRAP_AUDIO_RANGE)));
        }
      } else {
        trap.state = 'idle';
      }

      if (
        trap.state === 'active' &&
        aabbOverlap(p.x + 4, p.y + 6, p.w - 8, p.h - 6, trap.x + 4, trap.y + 4, trap.w - 8, trap.h - 4)
      ) {
        triggerPlayerHit(sim, 'Caught in timed spike trap');
      }
    } else if (trap.kind === 'pendulum') {
      const period = trap.period ?? 2.5;
      const prevAngle = trap.angle;
      trap.timer += dt;
      const maxAng = trap.swingAngle ?? 0.75;
      trap.angle = Math.sin((trap.timer / period) * Math.PI * 2) * maxAng;
      const arm = trap.armLength ?? 180;
      trap.bobX = trap.x + Math.sin(trap.angle) * arm;
      trap.bobY = trap.y + Math.cos(trap.angle) * arm;
      trap.state = 'active';

      const dx = trap.bobX - px;
      const dy = trap.bobY - py;
      const crossedApex = (prevAngle < 0 && trap.angle >= 0) || (prevAngle > 0 && trap.angle <= 0);
      if (crossedApex) {
        const dist = Math.hypot(dx, dy);
        if (dist <= TRAP_AUDIO_RANGE) {
          pushEvent(sim, 'trap_pendulum_whoosh', Math.max(0.24, 1 - dist / TRAP_AUDIO_RANGE));
        }
      }
      if (dx * dx + dy * dy <= 24 * 24) {
        triggerPlayerHit(sim, 'Struck by pendulum blade');
      }
    } else if (trap.kind === 'sawblade') {
      const period = trap.period ?? 3.0;
      const prevPhase = Math.sin((trap.timer / period) * Math.PI * 2);
      trap.timer += dt;
      trap.angle += dt * 11;
      const phase = Math.sin((trap.timer / period) * Math.PI * 2);
      trap.x = trap.baseX + phase * (trap.moveDx ?? 0);
      trap.y = trap.baseY + phase * (trap.moveDy ?? 0);
      trap.state = 'active';

      const dx = trap.x + trap.w * 0.5 - px;
      const dy = trap.y + trap.h * 0.5 - py;
      const crossedSweep = (prevPhase < 0 && phase >= 0) || (prevPhase > 0 && phase <= 0);
      if (crossedSweep) {
        const dist = Math.hypot(dx, dy);
        if (dist <= SAW_AUDIO_RANGE) {
          pushEvent(sim, 'trap_sawblade_whir', Math.max(0.22, 1 - dist / SAW_AUDIO_RANGE));
        }
      }
      if (dx * dx + dy * dy <= 22 * 22) {
        triggerPlayerHit(sim, 'Sliced by Shadow Sawblade');
      }
    }
  }
}

function spawnProjectile(
  sim: SimulationState,
  x: number,
  y: number,
  vx: number,
  vy: number,
  opts?: { gravity?: number; radius?: number; color?: string; leavesPuddle?: boolean; life?: number },
): void {
  const slot = sim.projectiles.find((pr) => !pr.active);
  if (!slot) return;
  slot.active = true;
  slot.x = x;
  slot.y = y;
  slot.vx = vx;
  slot.vy = vy;
  slot.life = opts?.life ?? 2.6;
  slot.radius = opts?.radius ?? 8;
  slot.gravity = opts?.gravity ?? 0;
  slot.color = opts?.color ?? '#A855F7';
  slot.leavesPuddle = opts?.leavesPuddle ?? false;
}

function spawnPuddle(sim: SimulationState, x: number, y: number): void {
  const slot = sim.puddles.find((pd) => !pd.active) ?? sim.puddles[0];
  slot.active = true;
  slot.x = x - 28;
  slot.y = y - 8;
  slot.w = 56;
  slot.maxLife = 2.4;
  slot.life = 2.4;
}

function stepGroundEnemyPhysics(sim: SimulationState, e: RuntimeEnemy, dt: number): void {
  const ew = e.kind === 'guardian' || e.kind === 'elite_warrior' ? 38 : 34;
  const eh = e.kind === 'guardian' || e.kind === 'elite_warrior' ? 42 : 36;
  e.vy = Math.min(620, e.vy + PHYSICS.gravity * 0.85 * dt);
  const prevBottom = e.y + eh;
  e.y += e.vy * dt;
  e.onGround = false;

  for (const plat of sim.platforms) {
    if (!isPlatformSolid(plat)) continue;
    if (aabbOverlap(e.x, e.y, ew, eh, plat.x, plat.y, plat.w, plat.h)) {
      if (e.vy >= 0 && prevBottom <= plat.y + 26) {
        e.y = plat.y - eh;
        e.vy = 0;
        e.onGround = true;
      }
    }
  }
  if (!e.onGround && e.y > e.baseY + 2) {
    e.y = e.baseY;
    e.vy = 0;
    e.onGround = true;
  }
}

// ============================================================================
// ADVANCED SHADOW AI 3.0 (6 V2 CLASSES + 6 NEW V3 CLASSES)
// ============================================================================

function updateEnemies(sim: SimulationState, dt: number, viewportW = 1280): void {
  const p = sim.player;
  const px = p.x + p.w * 0.5;
  const py = p.y + p.h * 0.5;
  const playerInvis = p.invisTimer > 0;
  const playerDetectable = !playerInvis && !p.isHiddenInShadow;
  const playerStealthHidden = playerInvis || Boolean(p.isHiddenInShadow);
  const playerAttacking = p.attack.kind !== 'none' && p.attack.timer > 0;

  let activeNearbyCount = 0;

  for (const e of sim.enemies) {
    if (e.dead) {
      if (e.koTimer > 0) e.koTimer = Math.max(0, e.koTimer - dt);
      continue;
    }

    // Android performance optimization: skip distant off-screen patrollers unless actively chasing
    const distX = px - (e.x + 18);
    const distY = py - (e.y + 18);
    const absDistX = Math.abs(distX);
    const absDistY = Math.abs(distY);
    if (
      e.state === 'patrol' &&
      absDistX > 780 &&
      !isEntityInActiveBand(e.x, sim.cameraX, viewportW, 480)
    ) {
      continue;
    }

    e.animPhase += dt * 6;
    if (e.alertTimer > 0) e.alertTimer = Math.max(0, e.alertTimer - dt);
    if (e.jumpCooldown > 0) e.jumpCooldown = Math.max(0, e.jumpCooldown - dt);
    if (e.dodgeCooldown > 0) e.dodgeCooldown = Math.max(0, e.dodgeCooldown - dt);
    if (e.hitFlashTimer > 0) e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
    if ((e.reactCooldown ?? 0) > 0) e.reactCooldown = Math.max(0, (e.reactCooldown ?? 0) - dt);

    // Flame Sword / Dawnbreaker burn DoT
    if (e.burnTimer > 0) {
      const prevSec = Math.floor(e.burnTimer * 2);
      e.burnTimer = Math.max(0, e.burnTimer - dt);
      const nextSec = Math.floor(e.burnTimer * 2);
      if (nextSec !== prevSec) {
        const burnDmg = WEAPON_BY_ID[p.weaponId]?.burnDamage ?? 5;
        e.hp = Math.max(0, e.hp - burnDmg);
        spawnParticles(sim, e.x + 18, e.y + 14, 4, '#FB923C', 20, 90, -60, 2, 4);
        spawnFloatingText(sim, e.x + 18, e.y - 10, `-${burnDmg}`, '#FB923C');
        if (e.hp <= 0) {
          e.dead = true;
          e.koTimer = 0.45;
          sim.enemiesDefeatedThisRun += 1;
          addShadowEnergy(sim, 14);
          pushEvent(sim, 'enemy_ko', 0.9);
          continue;
        }
      }
    }

    const baseSpeed = e.speed ?? 100;
    if (absDistX < 420 && absDistY < 240) activeNearbyCount++;

    // Reactive enemy defense/evasion when player initiates an attack nearby
    if (
      playerAttacking &&
      !playerStealthHidden &&
      absDistX < 105 &&
      absDistY < 60 &&
      (e.reactCooldown ?? 0) <= 0
    ) {
      if (e.kind === 'guardian' && (e.state === 'chase' || e.state === 'patrol')) {
        e.state = 'defend';
        e.stateTimer = 0.5;
        e.facing = distX >= 0 ? 1 : -1;
        e.reactCooldown = 1.6;
      } else if ((e.kind === 'hunter' || e.kind === 'prowler') && e.onGround && e.state === 'chase') {
        e.vy = -340;
        e.vx = (distX >= 0 ? -1 : 1) * baseSpeed * 1.1;
        e.onGround = false;
        e.reactCooldown = 2.0;
      }
    }

    // Evaluate stealth vision gauge on patrolling non-prowler guards for diegetic `?` feedback
    if (
      e.kind !== 'prowler' &&
      (e.kind === 'hunter' || e.kind === 'guardian' || e.kind === 'elite_warrior' || e.kind === 'archer') &&
      e.state === 'patrol'
    ) {
      evaluateEnemyVision(sim, e, dt, e.visionRange ?? 280);
    }

    // ---- V2.0 & V7.0 SMART STEALTH/OBSTACLE ENEMY CLASSES ----
    if (e.kind === 'prowler') {
      const spotted = evaluateEnemyVision(sim, e, dt, 275);
      if (e.state === 'patrol') {
        const stepDir = e.vx >= 0 ? 1 : -1;
        const obstacle = hasObstacleAhead(sim, e.x, e.y, 34, 36, stepDir);
        const floorOk = hasFloorAhead(sim, e.x, e.y, 34, 36, stepDir);
        if (obstacle !== 'none' || !floorOk) {
          e.vx = -stepDir * Math.abs(baseSpeed);
          e.facing = (-stepDir) as 1 | -1;
        } else {
          e.x += e.vx * dt;
        }
        if (e.x <= e.patrolMinX) {
          e.x = e.patrolMinX;
          e.vx = Math.abs(baseSpeed);
          e.facing = 1;
        } else if (e.x >= e.patrolMaxX) {
          e.x = e.patrolMaxX;
          e.vx = -Math.abs(baseSpeed);
          e.facing = -1;
        }
        if (playerDetectable && (spotted || (absDistY < 115 && absDistX < 275))) {
          e.state = 'chase';
          e.alertTimer = 0.75;
          e.alertness = 100;
          e.facing = distX >= 0 ? 1 : -1;
          e.lastSeenPlayerX = px;
          pushEvent(sim, 'enemy_alert', 0.7);
        }
      } else if (e.state === 'search') {
        if (playerInvis) {
          e.state = 'patrol';
          e.vx = e.facing * baseSpeed;
        } else if (playerDetectable && spotted) {
          e.state = 'chase';
          e.alertTimer = 0.7;
          e.alertness = 100;
          pushEvent(sim, 'enemy_alert', 0.8);
        } else {
          const targetX = e.investigateX ?? e.lastSeenPlayerX;
          const toTarget = targetX - (e.x + 18);
          if (Math.abs(toTarget) > 16) {
            const dir = toTarget >= 0 ? 1 : -1;
            e.facing = dir;
            if (hasFloorAhead(sim, e.x, e.y, 34, 36, dir) && hasObstacleAhead(sim, e.x, e.y, 34, 36, dir) === 'none') {
              e.x = Math.max(e.patrolMinX - 24, Math.min(e.patrolMaxX + 24, e.x + dir * baseSpeed * 0.9 * dt));
            }
          }
          e.searchTimer = Math.max(0, (e.searchTimer ?? e.stateTimer) - dt);
          e.stateTimer = e.searchTimer;
          e.alertness = Math.max(0, (e.alertness ?? 50) - dt * 20);
          if (e.searchTimer <= 0) {
            e.state = 'patrol';
            e.investigateX = null;
            e.vx = e.facing * baseSpeed;
          }
        }
      } else if (e.state === 'chase') {
        if (playerInvis) {
          e.state = 'patrol';
          e.alertness = 0;
          e.vx = e.facing * baseSpeed;
        } else if (p.isHiddenInShadow) {
          // Player escaped into shadow zone -> enemy searches last seen location then returns to patrol!
          e.state = 'search';
          e.searchTimer = 2.2;
          e.stateTimer = 2.2;
          e.investigateX = e.lastSeenPlayerX;
          e.alertness = 60;
        } else if (absDistX > 340 || absDistY > 170) {
          e.state = 'patrol';
          e.vx = e.facing * baseSpeed;
        } else {
          e.facing = distX >= 0 ? 1 : -1;
          e.vx = e.facing * (baseSpeed * 1.42);
          const obs = hasObstacleAhead(sim, e.x, e.y, 34, 36, e.facing);
          const flr = hasFloorAhead(sim, e.x, e.y, 34, 36, e.facing);
          if (e.onGround && e.jumpCooldown <= 0 && (distY < -32 || obs === 'hazard' || !flr || (absDistX < 120 && !p.onGround))) {
            e.vy = -410;
            e.onGround = false;
            e.jumpCooldown = 1.15;
          }
          if (obs !== 'wall') {
            e.x = Math.max(e.patrolMinX - 24, Math.min(e.patrolMaxX + 24, e.x + e.vx * dt));
          }
          if (absDistX < 145 && absDistY < 56) {
            e.state = 'telegraph';
            e.stateTimer = 0.34;
          }
        }
      } else if (e.state === 'telegraph') {
        if (!playerDetectable) {
          e.state = 'patrol';
          e.vx = e.facing * baseSpeed;
        } else {
          e.stateTimer -= dt;
          if (e.stateTimer <= 0) {
            e.state = 'attack';
            e.stateTimer = 0.46;
            e.vx = e.facing * (baseSpeed * 2.15);
          }
        }
      } else if (e.state === 'attack') {
        if (!playerDetectable) {
          e.state = 'patrol';
          e.vx = e.facing * baseSpeed;
        } else {
          if (hasObstacleAhead(sim, e.x, e.y, 34, 36, e.facing) !== 'wall') {
            e.x = Math.max(e.patrolMinX - 24, Math.min(e.patrolMaxX + 24, e.x + e.vx * dt));
          }
          e.stateTimer -= dt;
          if (e.stateTimer <= 0 || e.x <= e.patrolMinX - 24 || e.x >= e.patrolMaxX + 24) {
            e.state = 'recover';
            e.stateTimer = 0.42;
            e.vx = e.facing * baseSpeed;
          }
        }
      } else {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) e.state = 'patrol';
      }
      stepGroundEnemyPhysics(sim, e, dt);
      if (playerDetectable && !p.isHiddenInShadow && aabbOverlap(p.x + 4, p.y + 4, p.w - 8, p.h - 4, e.x + 4, e.y + 4, 28, 30)) {
        triggerPlayerHit(sim, 'Defeated by Shadow Prowler');
      }
    } else if (e.kind === 'swooper') {
      const dx = px - e.x;
      const dy = py - e.y;
      if (e.state === 'patrol') {
        e.x += e.vx * dt;
        if (e.x <= e.patrolMinX) {
          e.x = e.patrolMinX;
          e.vx = Math.abs(baseSpeed);
          e.facing = 1;
        } else if (e.x >= e.patrolMaxX) {
          e.x = e.patrolMaxX;
          e.vx = -Math.abs(baseSpeed);
          e.facing = -1;
        }
        e.y = e.baseY + Math.sin(e.animPhase * 0.65) * 18;
        if (playerDetectable && Math.abs(dx) < 185 && dy > 20 && dy < 250) {
          e.state = 'telegraph';
          e.stateTimer = 0.42;
          e.alertTimer = 0.65;
          e.aimX = px;
          e.aimY = Math.min(sim.level.height - 80, py + 12);
          e.facing = dx >= 0 ? 1 : -1;
        }
      } else if (e.state === 'telegraph') {
        e.stateTimer -= dt;
        e.y -= 24 * dt;
        if (!playerDetectable) {
          e.state = 'recover';
          e.stateTimer = 0.5;
        } else if (e.stateTimer <= 0) {
          e.state = 'attack';
          e.stateTimer = 0.55;
          const dist = Math.hypot(e.aimX - e.x, e.aimY - e.y) || 1;
          e.vx = ((e.aimX - e.x) / dist) * (baseSpeed * 2.25);
          e.vy = ((e.aimY - e.y) / dist) * (baseSpeed * 2.25);
        }
      } else if (e.state === 'attack') {
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'recover';
          e.stateTimer = 0.75;
        }
      } else {
        e.y += (e.baseY - e.y) * Math.min(1, dt * 4);
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'patrol';
          e.vx = e.facing * baseSpeed;
          e.vy = 0;
        }
      }
      const dSq = (e.x - px) * (e.x - px) + (e.y - py) * (e.y - py);
      if (playerDetectable && dSq <= 24 * 24) triggerPlayerHit(sim, 'Struck by Shadow Wisp');
    } else if (e.kind === 'sentinel') {
      const dist = Math.hypot(distX, distY);
      if (playerDetectable) e.facing = distX >= 0 ? 1 : -1;

      if (e.state === 'patrol') {
        e.stateTimer -= dt;
        if (playerDetectable && dist < 470 && e.stateTimer <= 0) {
          e.state = 'telegraph';
          e.stateTimer = 0.62;
          e.alertTimer = 0.65;
          e.aimX = px + p.vx * 0.16;
          e.aimY = py;
          pushEvent(sim, 'sentinel_charge', 0.8);
        }
      } else if (e.state === 'telegraph') {
        e.stateTimer -= dt;
        if (!playerDetectable) {
          e.state = 'patrol';
          e.stateTimer = 0.5;
        } else if (e.stateTimer <= 0) {
          const sx = e.x + 18;
          const sy = e.y + 14;
          const adx = e.aimX - sx;
          const ady = e.aimY - sy;
          const len = Math.hypot(adx, ady) || 1;
          spawnProjectile(sim, sx, sy, (adx / len) * 290, (ady / len) * 290, { color: '#C084FC' });
          spawnParticles(sim, sx, sy, 8, '#A855F7', 40, 120, 0, 2, 4.5);
          pushEvent(sim, 'sentinel_fire', 1);
          e.state = 'recover';
          e.stateTimer = 1.6;
        }
      } else {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'patrol';
          e.stateTimer = 0.4;
        }
      }
      if (playerDetectable && aabbOverlap(p.x + 4, p.y + 4, p.w - 8, p.h - 4, e.x + 4, e.y + 4, 28, 38)) {
        triggerPlayerHit(sim, 'Burned by Shadow Sentinel');
      }
    } else if (e.kind === 'stalker') {
      if (e.state === 'patrol') {
        e.x += e.vx * dt;
        if (e.x <= e.patrolMinX) {
          e.x = e.patrolMinX;
          e.vx = Math.abs(baseSpeed * 0.85);
          e.facing = 1;
        } else if (e.x >= e.patrolMaxX) {
          e.x = e.patrolMaxX;
          e.vx = -Math.abs(baseSpeed * 0.85);
          e.facing = -1;
        }
        e.stateTimer = Math.max(0, e.stateTimer - dt);
        if (playerDetectable && e.stateTimer <= 0 && absDistY < 110 && absDistX < 285 && absDistX > 65) {
          e.state = 'telegraph';
          e.stateTimer = 0.52;
          e.alertTimer = 0.7;
          e.facing = distX >= 0 ? 1 : -1;
          const rawTarget = px - e.facing * 72;
          e.blinkTargetX = Math.max(e.patrolMinX, Math.min(e.patrolMaxX, rawTarget));
          e.blinkTargetY = e.y;
          pushEvent(sim, 'stalker_blink', 0.7);
        }
      } else if (e.state === 'telegraph') {
        e.stateTimer -= dt;
        if (!playerDetectable) {
          e.state = 'patrol';
          e.stateTimer = 0.8;
        } else if (e.stateTimer <= 0) {
          spawnParticles(sim, e.x + 18, e.y + 18, 10, '#C084FC', 40, 140, 0, 2, 4.5);
          e.x = e.blinkTargetX;
          e.y = e.blinkTargetY;
          spawnParticles(sim, e.x + 18, e.y + 18, 12, '#E879F9', 50, 160, 0, 2.5, 5);
          e.state = 'attack';
          e.stateTimer = 0.42;
          e.vx = e.facing * (baseSpeed * 1.95);
          pushEvent(sim, 'stalker_blink', 1);
        }
      } else if (e.state === 'attack') {
        e.x = Math.max(e.patrolMinX, Math.min(e.patrolMaxX, e.x + e.vx * dt));
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'recover';
          e.stateTimer = 1.05;
          e.vx = e.facing * (baseSpeed * 0.85);
        }
      } else {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'patrol';
          e.stateTimer = 0.85;
        }
      }
      if (playerDetectable && aabbOverlap(p.x + 4, p.y + 4, p.w - 8, p.h - 4, e.x + 4, e.y + 4, 28, 34)) {
        triggerPlayerHit(sim, 'Ambushed by Umbral Stalker');
      }
    } else if (e.kind === 'crusher') {
      const ceilY = e.ceilingY ?? e.baseY;
      const flrY = e.floorY ?? e.baseY + 180;
      const cDistX = Math.abs(px - (e.x + 22));
      if (e.state === 'patrol') {
        e.y = ceilY;
        if (playerDetectable && cDistX < 104 && py > e.y && py < flrY + 80) {
          e.state = 'telegraph';
          e.stateTimer = 0.42;
          e.alertTimer = 0.5;
          pushEvent(sim, 'trap_telegraph', 0.9);
        }
      } else if (e.state === 'telegraph') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'attack';
          e.vy = 680;
        }
      } else if (e.state === 'attack') {
        e.y += e.vy * dt;
        if (e.y >= flrY) {
          e.y = flrY;
          e.vy = 0;
          e.state = 'recover';
          e.stateTimer = 0.75;
          addTrauma(sim, 0.32);
          spawnShockwave(sim, e.x + 22, e.y + 40, 68, '#F97316', 0.35);
          spawnParticles(sim, e.x + 22, e.y + 40, 12, '#94A3B8', 40, 150, 260, 2.5, 5);
          pushEvent(sim, 'crusher_slam', 1);
        }
      } else {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.y -= 130 * dt;
          if (e.y <= ceilY) {
            e.y = ceilY;
            e.state = 'patrol';
          }
        }
      }
      if (aabbOverlap(p.x + 3, p.y + 4, p.w - 6, p.h - 4, e.x + 2, e.y + 2, 40, 38)) {
        triggerPlayerHit(sim, 'Crushed by Gloom Crusher');
      }
    } else if (e.kind === 'splitter') {
      if (e.state === 'patrol') {
        e.x += e.vx * dt;
        if (e.x <= e.patrolMinX) {
          e.x = e.patrolMinX;
          e.vx = Math.abs(baseSpeed * 0.85);
          e.facing = 1;
        } else if (e.x >= e.patrolMaxX) {
          e.x = e.patrolMaxX;
          e.vx = -Math.abs(baseSpeed * 0.85);
          e.facing = -1;
        }
        e.stateTimer -= dt;
        if (playerDetectable && e.stateTimer <= 0 && absDistX < 350 && absDistY < 160) {
          e.state = 'telegraph';
          e.stateTimer = 0.48;
          e.alertTimer = 0.6;
          e.facing = distX >= 0 ? 1 : -1;
          pushEvent(sim, 'sentinel_charge', 0.6);
        }
      } else if (e.state === 'telegraph') {
        e.stateTimer -= dt;
        if (!playerDetectable) {
          e.state = 'patrol';
          e.stateTimer = 0.5;
        } else if (e.stateTimer <= 0) {
          const sx = e.x + 18;
          const sy = e.y + 8;
          const vx = Math.max(-250, Math.min(250, (px - sx) * 1.15));
          spawnProjectile(sim, sx, sy, vx, -340, {
            gravity: 780,
            radius: 7.5,
            color: '#34D399',
            leavesPuddle: true,
            life: 2.2,
          });
          pushEvent(sim, 'sentinel_fire', 0.8);
          e.state = 'recover';
          e.stateTimer = 1.65;
        }
      } else {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'patrol';
          e.stateTimer = 0.5;
        }
      }
      stepGroundEnemyPhysics(sim, e, dt);
      if (playerDetectable && aabbOverlap(p.x + 4, p.y + 4, p.w - 8, p.h - 4, e.x + 4, e.y + 4, 28, 30)) {
        triggerPlayerHit(sim, 'Corrupted by Blight Shade');
      }

      // ---- V3.0 NEW ENEMY CLASSES ----
    } else if (e.kind === 'hunter') {
      // Shadow Hunter: fast chaser that leaps platforms and searches last known position if player cloaks!
      if (e.state === 'patrol') {
        e.x += e.vx * dt;
        if (e.x <= e.patrolMinX) {
          e.x = e.patrolMinX;
          e.vx = Math.abs(baseSpeed);
          e.facing = 1;
        } else if (e.x >= e.patrolMaxX) {
          e.x = e.patrolMaxX;
          e.vx = -Math.abs(baseSpeed);
          e.facing = -1;
        }
        if (playerDetectable && absDistX < 340 && absDistY < 160) {
          e.state = 'chase';
          e.alertTimer = 0.7;
          e.lastSeenPlayerX = px;
        }
      } else if (e.state === 'chase') {
        if (!playerDetectable) {
          e.state = 'search';
          e.stateTimer = 1.4;
        } else if (absDistX > 430) {
          e.state = 'patrol';
          e.vx = e.facing * baseSpeed;
        } else {
          e.lastSeenPlayerX = px;
          e.facing = distX >= 0 ? 1 : -1;
          e.vx = e.facing * (baseSpeed * 1.58);
          e.x = Math.max(e.patrolMinX - 48, Math.min(e.patrolMaxX + 48, e.x + e.vx * dt));
          if (e.onGround && e.jumpCooldown <= 0 && (distY < -28 || absDistX < 130)) {
            e.vy = -440;
            e.onGround = false;
            e.jumpCooldown = 1.05;
          }
          if (absDistX < 115 && absDistY < 58) {
            e.state = 'telegraph';
            e.stateTimer = 0.28;
          }
        }
      } else if (e.state === 'search') {
        e.stateTimer -= dt;
        const sdx = e.lastSeenPlayerX - (e.x + 18);
        e.facing = sdx >= 0 ? 1 : -1;
        if (Math.abs(sdx) > 16) {
          e.x = Math.max(e.patrolMinX - 30, Math.min(e.patrolMaxX + 30, e.x + e.facing * baseSpeed * 0.9 * dt));
        }
        if (playerDetectable && absDistX < 300) {
          e.state = 'chase';
        } else if (e.stateTimer <= 0) {
          e.state = 'patrol';
          e.vx = e.facing * baseSpeed;
        }
      } else if (e.state === 'telegraph') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'attack';
          e.stateTimer = 0.38;
          e.vx = e.facing * (baseSpeed * 2.35);
          if (e.onGround) {
            e.vy = -210;
            e.onGround = false;
          }
        }
      } else if (e.state === 'attack') {
        e.x = Math.max(e.patrolMinX - 48, Math.min(e.patrolMaxX + 48, e.x + e.vx * dt));
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'recover';
          e.stateTimer = 0.45;
        }
      } else {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) e.state = 'chase';
      }
      stepGroundEnemyPhysics(sim, e, dt);
      if (playerDetectable && aabbOverlap(p.x + 4, p.y + 4, p.w - 8, p.h - 4, e.x + 4, e.y + 4, 28, 32)) {
        triggerPlayerHit(sim, 'Slashed by Shadow Hunter');
      }
    } else if (e.kind === 'archer') {
      // Dark Archer: kites backward if player rushes close, fires aimed shadow arrows!
      if (playerDetectable) e.facing = distX >= 0 ? 1 : -1;
      if (e.state === 'patrol') {
        e.stateTimer = Math.max(0, e.stateTimer - dt);
        if (playerDetectable && absDistX < 140 && absDistY < 100) {
          e.state = 'retreat';
          e.stateTimer = 0.55;
        } else if (playerDetectable && absDistX < 460 && absDistY < 200 && e.stateTimer <= 0) {
          e.state = 'telegraph';
          e.stateTimer = 0.54;
          e.alertTimer = 0.6;
          e.aimX = px + p.vx * 0.14;
          e.aimY = py - 4;
          pushEvent(sim, 'sentinel_charge', 0.65);
        } else {
          e.x += e.vx * dt;
          if (e.x <= e.patrolMinX) {
            e.x = e.patrolMinX;
            e.vx = Math.abs(baseSpeed * 0.75);
          } else if (e.x >= e.patrolMaxX) {
            e.x = e.patrolMaxX;
            e.vx = -Math.abs(baseSpeed * 0.75);
          }
        }
      } else if (e.state === 'retreat') {
        e.stateTimer -= dt;
        const awayDir = distX >= 0 ? -1 : 1;
        e.x = Math.max(e.patrolMinX, Math.min(e.patrolMaxX, e.x + awayDir * baseSpeed * 1.4 * dt));
        if (e.stateTimer <= 0) {
          e.state = 'telegraph';
          e.stateTimer = 0.42;
          e.aimX = px;
          e.aimY = py;
        }
      } else if (e.state === 'telegraph') {
        e.stateTimer -= dt;
        if (!playerDetectable) {
          e.state = 'patrol';
          e.stateTimer = 0.6;
        } else if (e.stateTimer <= 0) {
          const sx = e.x + 18;
          const sy = e.y + 14;
          const adx = e.aimX - sx;
          const ady = e.aimY - sy;
          const len = Math.hypot(adx, ady) || 1;
          spawnProjectile(sim, sx, sy, (adx / len) * 365, (ady / len) * 365, {
            color: '#F472B6',
            radius: 6.5,
            life: 2.2,
          });
          pushEvent(sim, 'sentinel_fire', 0.9);
          e.state = 'recover';
          e.stateTimer = 1.45;
        }
      } else {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'patrol';
          e.stateTimer = 0.35;
        }
      }
      stepGroundEnemyPhysics(sim, e, dt);
      if (playerDetectable && aabbOverlap(p.x + 4, p.y + 4, p.w - 8, p.h - 4, e.x + 4, e.y + 4, 28, 34)) {
        triggerPlayerHit(sim, 'Pierced by Dark Archer');
      }
    } else if (e.kind === 'demon') {
      // Flying Demon: hovers, swoops, and launches fiery bolts from the air!
      const dx = px - e.x;
      const dy = py - e.y;
      if (e.state === 'patrol') {
        e.x += e.vx * dt;
        if (e.x <= e.patrolMinX) {
          e.x = e.patrolMinX;
          e.vx = Math.abs(baseSpeed);
          e.facing = 1;
        } else if (e.x >= e.patrolMaxX) {
          e.x = e.patrolMaxX;
          e.vx = -Math.abs(baseSpeed);
          e.facing = -1;
        }
        e.y = e.baseY + Math.sin(e.animPhase * 0.7) * 20;
        e.stateTimer = Math.max(0, e.stateTimer - dt);
        if (playerDetectable && e.stateTimer <= 0 && Math.abs(dx) < 320 && Math.abs(dy) < 260) {
          e.state = 'telegraph';
          e.stateTimer = 0.48;
          e.alertTimer = 0.6;
          e.aimX = px;
          e.aimY = py;
          e.facing = dx >= 0 ? 1 : -1;
        }
      } else if (e.state === 'telegraph') {
        e.stateTimer -= dt;
        e.y -= 18 * dt;
        if (!playerDetectable) {
          e.state = 'recover';
          e.stateTimer = 0.5;
        } else if (e.stateTimer <= 0) {
          // Fire twin demon ember bolts + swoop!
          const len = Math.hypot(e.aimX - e.x, e.aimY - e.y) || 1;
          spawnProjectile(sim, e.x, e.y + 8, ((e.aimX - e.x) / len) * 280, ((e.aimY - e.y) / len) * 280, {
            color: '#F97316',
            radius: 8,
          });
          pushEvent(sim, 'sentinel_fire', 0.85);
          e.state = 'attack';
          e.stateTimer = 0.45;
          e.vx = ((e.aimX - e.x) / len) * (baseSpeed * 1.9);
          e.vy = ((e.aimY - e.y) / len) * (baseSpeed * 1.4);
        }
      } else if (e.state === 'attack') {
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'recover';
          e.stateTimer = 0.95;
        }
      } else {
        e.y += (e.baseY - e.y) * Math.min(1, dt * 4);
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'patrol';
          e.vx = e.facing * baseSpeed;
          e.vy = 0;
          e.stateTimer = 0.8;
        }
      }
      const dSq = (e.x - px) * (e.x - px) + (e.y - py) * (e.y - py);
      if (playerDetectable && dSq <= 25 * 25) triggerPlayerHit(sim, 'Scorched by Flying Demon');
    } else if (e.kind === 'guardian') {
      // Armored Guardian: marches deliberately, blocks frontal basic attacks, executes heavy shield bash!
      if (e.state === 'patrol') {
        e.x += e.vx * dt;
        if (e.x <= e.patrolMinX) {
          e.x = e.patrolMinX;
          e.vx = Math.abs(baseSpeed * 0.72);
          e.facing = 1;
        } else if (e.x >= e.patrolMaxX) {
          e.x = e.patrolMaxX;
          e.vx = -Math.abs(baseSpeed * 0.72);
          e.facing = -1;
        }
        if (playerDetectable && absDistX < 250 && absDistY < 100) {
          e.state = 'chase';
          e.alertTimer = 0.7;
        }
      } else if (e.state === 'chase') {
        if (!playerDetectable || absDistX > 330) {
          e.state = 'patrol';
          e.vx = e.facing * baseSpeed * 0.72;
        } else {
          e.facing = distX >= 0 ? 1 : -1;
          e.vx = e.facing * (baseSpeed * 0.92);
          e.x = Math.max(e.patrolMinX - 24, Math.min(e.patrolMaxX + 24, e.x + e.vx * dt));
          if (absDistX < 105 && absDistY < 60) {
            e.state = 'telegraph';
            e.stateTimer = 0.46;
          }
        }
      } else if (e.state === 'defend') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) e.state = 'chase';
      } else if (e.state === 'telegraph') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'attack';
          e.stateTimer = 0.36;
          e.vx = e.facing * (baseSpeed * 2.2);
          addTrauma(sim, 0.22);
        }
      } else if (e.state === 'attack') {
        e.x = Math.max(e.patrolMinX - 24, Math.min(e.patrolMaxX + 24, e.x + e.vx * dt));
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'recover';
          e.stateTimer = 0.65;
        }
      } else {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) e.state = 'chase';
      }
      stepGroundEnemyPhysics(sim, e, dt);
      if (playerDetectable && aabbOverlap(p.x + 4, p.y + 4, p.w - 8, p.h - 4, e.x + 4, e.y + 4, 32, 38)) {
        triggerPlayerHit(sim, 'Crushed by Armored Guardian');
      }
    } else if (e.kind === 'assassin') {
      // Invisible Assassin: stays cloaked until near player, blinks behind player, then strikes!
      if (e.state === 'patrol') {
        e.cloaked = true;
        e.x += e.vx * dt;
        if (e.x <= e.patrolMinX) {
          e.x = e.patrolMinX;
          e.vx = Math.abs(baseSpeed * 0.95);
          e.facing = 1;
        } else if (e.x >= e.patrolMaxX) {
          e.x = e.patrolMaxX;
          e.vx = -Math.abs(baseSpeed * 0.95);
          e.facing = -1;
        }
        e.stateTimer = Math.max(0, e.stateTimer - dt);
        if (playerDetectable && e.stateTimer <= 0 && absDistX < 290 && absDistY < 110) {
          e.state = 'telegraph';
          e.stateTimer = 0.44;
          e.cloaked = false;
          e.alertTimer = 0.65;
          const behindX = px - p.facing * 56;
          e.blinkTargetX = Math.max(e.patrolMinX, Math.min(e.patrolMaxX, behindX));
          e.blinkTargetY = e.y;
          e.facing = px >= e.blinkTargetX ? 1 : -1;
          pushEvent(sim, 'stalker_blink', 0.8);
        }
      } else if (e.state === 'telegraph') {
        e.stateTimer -= dt;
        if (!playerDetectable) {
          e.state = 'patrol';
          e.cloaked = true;
        } else if (e.stateTimer <= 0) {
          e.x = e.blinkTargetX;
          e.facing = px >= e.x ? 1 : -1;
          e.state = 'attack';
          e.stateTimer = 0.36;
          e.vx = e.facing * (baseSpeed * 2.4);
          spawnParticles(sim, e.x + 18, e.y + 18, 12, '#FB7185', 50, 170, 0, 2, 4.5);
          pushEvent(sim, 'stalker_blink', 1);
        }
      } else if (e.state === 'attack') {
        e.x = Math.max(e.patrolMinX - 24, Math.min(e.patrolMaxX + 24, e.x + e.vx * dt));
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'recover';
          e.stateTimer = 0.9;
        }
      } else {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'patrol';
          e.cloaked = true;
          e.stateTimer = 0.8;
        }
      }
      stepGroundEnemyPhysics(sim, e, dt);
      if (playerDetectable && aabbOverlap(p.x + 4, p.y + 4, p.w - 8, p.h - 4, e.x + 4, e.y + 4, 28, 34)) {
        triggerPlayerHit(sim, 'Assassinated by Invisible Assassin');
      }
    } else if (e.kind === 'elite_warrior') {
      // Elite Shadow Warrior: aggressive duelist that dodges, leaps, and tactically retreats below 35% HP!
      const lowHp = e.hp <= e.maxHp * 0.35;
      if (e.state === 'patrol') {
        e.x += e.vx * dt;
        if (e.x <= e.patrolMinX) {
          e.x = e.patrolMinX;
          e.vx = Math.abs(baseSpeed);
          e.facing = 1;
        } else if (e.x >= e.patrolMaxX) {
          e.x = e.patrolMaxX;
          e.vx = -Math.abs(baseSpeed);
          e.facing = -1;
        }
        if (playerDetectable && absDistX < 360 && absDistY < 160) {
          e.state = 'chase';
          e.alertTimer = 0.8;
        }
      } else if (e.state === 'chase') {
        if (!playerDetectable) {
          e.state = 'search';
          e.stateTimer = 1.2;
        } else if (lowHp && absDistX < 130 && e.dodgeCooldown <= 0) {
          e.state = 'retreat';
          e.stateTimer = 0.65;
          e.dodgeCooldown = 3.2;
          spawnFloatingText(sim, e.x + 18, e.y - 18, 'TACTICAL RETREAT', '#F59E0B');
        } else {
          e.lastSeenPlayerX = px;
          e.facing = distX >= 0 ? 1 : -1;
          e.vx = e.facing * (baseSpeed * 1.48);
          e.x = Math.max(e.patrolMinX - 40, Math.min(e.patrolMaxX + 40, e.x + e.vx * dt));
          if (e.onGround && e.jumpCooldown <= 0 && distY < -30) {
            e.vy = -460;
            e.onGround = false;
            e.jumpCooldown = 1.1;
          }
          if (absDistX < 135 && absDistY < 64) {
            e.state = 'telegraph';
            e.stateTimer = 0.32;
          }
        }
      } else if (e.state === 'retreat') {
        e.stateTimer -= dt;
        const away = distX >= 0 ? -1 : 1;
        e.x = Math.max(e.patrolMinX, Math.min(e.patrolMaxX, e.x + away * baseSpeed * 1.65 * dt));
        if (e.stateTimer <= 0) {
          // Fires a counter slash wave from range!
          spawnProjectile(sim, e.x + 18, e.y + 18, (distX >= 0 ? 1 : -1) * 320, 0, {
            color: '#F43F5E',
            radius: 8,
            life: 1.6,
          });
          e.state = 'chase';
        }
      } else if (e.state === 'dodge') {
        e.x = Math.max(e.patrolMinX - 30, Math.min(e.patrolMaxX + 30, e.x + e.vx * dt));
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'telegraph';
          e.stateTimer = 0.25;
        }
      } else if (e.state === 'search') {
        e.stateTimer -= dt;
        if (playerDetectable && absDistX < 320) e.state = 'chase';
        else if (e.stateTimer <= 0) e.state = 'patrol';
      } else if (e.state === 'telegraph') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'attack';
          e.stateTimer = 0.42;
          e.vx = e.facing * (baseSpeed * 2.45);
          pushEvent(sim, 'sword_swing', 0.9);
        }
      } else if (e.state === 'attack') {
        e.x = Math.max(e.patrolMinX - 40, Math.min(e.patrolMaxX + 40, e.x + e.vx * dt));
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'recover';
          e.stateTimer = 0.52;
        }
      } else {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) e.state = 'chase';
      }
      stepGroundEnemyPhysics(sim, e, dt);
      if (playerDetectable && aabbOverlap(p.x + 4, p.y + 4, p.w - 8, p.h - 4, e.x + 4, e.y + 4, 32, 38)) {
        triggerPlayerHit(sim, 'Struck down by Elite Shadow Warrior');
      }
    }
  }

  // Smoothly update combat intensity for adaptive audio!
  const targetIntensity =
    p.transformed || (sim.boss && sim.boss.state !== 'defeated' && sim.boss.state !== 'intro')
      ? 1.0
      : Math.min(1, activeNearbyCount * 0.35 + (p.comboCount > 0 ? 0.3 : 0));
  sim.combatIntensity += (targetIntensity - sim.combatIntensity) * Math.min(1, dt * 3.5);

  // Update Enemy Projectiles
  for (const proj of sim.projectiles) {
    if (!proj.active) continue;
    proj.vy += proj.gravity * dt;
    proj.x += proj.vx * dt;
    proj.y += proj.vy * dt;
    proj.life -= dt;
    if (proj.life <= 0) {
      proj.active = false;
      continue;
    }

    for (const plat of sim.platforms) {
      if (!isPlatformSolid(plat)) continue;
      if (
        proj.x + proj.radius > plat.x &&
        proj.x - proj.radius < plat.x + plat.w &&
        proj.y + proj.radius > plat.y &&
        proj.y - proj.radius < plat.y + plat.h
      ) {
        proj.active = false;
        if (proj.leavesPuddle && proj.vy >= 0) {
          spawnPuddle(sim, proj.x, plat.y);
        }
        spawnParticles(sim, proj.x, proj.y, 8, proj.color, 40, 130, 80, 2, 4);
        break;
      }
    }
    if (!proj.active) continue;

    const dx = proj.x - px;
    const dy = proj.y - py;
    if (dx * dx + dy * dy <= (proj.radius + 14) * (proj.radius + 14)) {
      proj.active = false;
      triggerPlayerHit(sim, 'Hit by Shadow Projectile');
    }
  }

  // Update Blight Puddles
  for (const pud of sim.puddles) {
    if (!pud.active) continue;
    pud.life -= dt;
    if (pud.life <= 0) {
      pud.active = false;
      continue;
    }
    if (aabbOverlap(p.x + 4, p.y + p.h - 10, p.w - 8, 10, pud.x + 4, pud.y, pud.w - 8, 10)) {
      triggerPlayerHit(sim, 'Stepped in Shadow Blight');
    }
  }
}

// ============================================================================
// SURVIVAL MODE WAVE SPAWNER
// ============================================================================

function updateSurvivalMode(sim: SimulationState, dt: number): void {
  if (sim.gameMode !== 'survival') return;
  const alive = sim.enemies.filter((e) => !e.dead).length;
  if (alive > 0) {
    sim.survivalWaveTimer = 0;
    return;
  }

  sim.survivalWaveTimer += dt;
  if (sim.survivalWaveTimer < 1.35) return;

  sim.survivalWave += 1;
  sim.survivalWaveTimer = 0;
  const wave = sim.survivalWave;

  // Heal +1 Heart & grant bonus Shadow Energy on Wave Clear!
  if (sim.player.hearts < sim.player.maxHearts) {
    sim.player.hearts += 1;
  }
  addShadowEnergy(sim, 25);
  spawnShockwave(sim, sim.player.x + 16, sim.player.y + 20, 160, '#34D399', 0.5);
  spawnFloatingText(sim, sim.player.x + 16, sim.player.y - 34, `WAVE ${wave} INCOMING!`, '#FDE047');
  pushEvent(sim, 'wave_clear', 1);

  // Refresh breakables every 2 waves
  if (wave % 2 === 1) {
    for (const br of sim.breakables) {
      br.broken = false;
      br.hp = br.maxHp;
    }
  }

  const arenaW = sim.level.width;
  const floorY = 612;
  const count = Math.min(8, 2 + wave);
  const pool: EnemyKind[] =
    wave <= 2
      ? ['hunter', 'archer', 'prowler', 'demon']
      : wave <= 4
        ? ['hunter', 'archer', 'demon', 'guardian', 'assassin']
        : ['elite_warrior', 'guardian', 'assassin', 'demon', 'archer', 'hunter'];

  sim.enemies = [];
  for (let i = 0; i < count; i++) {
    const kind = pool[(wave + i) % pool.length];
    const side = i % 2 === 0 ? 110 + i * 48 : arenaW - 150 - i * 48;
    const isFlying = kind === 'demon' || kind === 'swooper';
    const maxHp = Math.round(defaultEnemyHp(kind) * (1 + (wave - 1) * 0.12));
    sim.enemies.push({
      id: `sv_w${wave}_${i}`,
      kind,
      x: Math.max(70, Math.min(arenaW - 110, side)),
      y: isFlying ? 210 + (i % 2) * 70 : floorY - (kind === 'guardian' || kind === 'elite_warrior' ? 42 : 38),
      patrolMinX: 56,
      patrolMaxX: arenaW - 96,
      speed: 105 + Math.min(75, wave * 8),
      hp: maxHp,
      maxHp,
      dead: false,
      koTimer: 0,
      hitFlashTimer: 0,
      burnTimer: 0,
      vx: i % 2 === 0 ? 110 : -110,
      vy: 0,
      facing: i % 2 === 0 ? 1 : -1,
      baseY: isFlying ? 220 : floorY - 40,
      state: 'patrol',
      stateTimer: 0.7,
      animPhase: i,
      aimX: sim.player.x,
      aimY: sim.player.y,
      blinkTargetX: side,
      blinkTargetY: floorY - 40,
      alertTimer: 0,
      jumpCooldown: 0,
      dodgeCooldown: 0,
      cloaked: kind === 'assassin',
      lastSeenPlayerX: sim.player.x,
      onGround: !isFlying,
    });
  }
}

// ============================================================================
// BOSS EVOLUTION SYSTEM + SECRET FINAL BOSS (LEVEL 51: THE ANCIENT ARCHITECT)
// ============================================================================

export function damageBoss(sim: SimulationState, amount = 1, isCrit = false, stunBreak = false): void {
  const b = sim.boss;
  if (!b || b.state === 'defeated' || (b.invulnTimer > 0 && !stunBreak)) return;

  b.hp = Math.max(0, b.hp - amount);
  b.hitFlashTimer = 0.18;
  b.invulnTimer = 0.48;
  b.sealActive = false;
  sim.damageDealtThisRun += amount * 25;
  sim.hitstopTimer = 0.07;
  addTrauma(sim, getShakeIntensityForEvent('boss_hit'));

  const cx = b.x + b.w * 0.5;
  const cy = b.y + b.h * 0.5;
  spawnShockwave(sim, cx, cy, 130, isCrit ? '#FDE047' : b.accentColor, 0.45);
  spawnParticles(sim, cx, cy, 24, b.accentColor, 80, 260, 120, 3, 6.5);
  spawnFloatingText(
    sim,
    cx,
    b.y - 18,
    isCrit ? `CRITICAL -${amount}!` : `BOSS -${amount}`,
    '#FDE047',
  );
  pushEvent(sim, 'boss_hit', 1);

  const hpRatio = b.hp / b.maxHp;
  const hasThreePhases = b.kind === 'eclipse_overlord' || b.kind === 'ancient_architect';
  if (hasThreePhases) {
    if (b.hp > 0 && hpRatio <= 0.35 && b.phase < 3) {
      b.phase = 3;
      b.state = 'phase_shift';
      b.stateTimer = 0.9;
      b.phaseBannerTimer = 2.0;
      b.critWindowTimer = 0;
      for (const sw of sim.switches) sw.activated = false; // Reset rune switches for Phase 3!
      spawnShockwave(sim, cx, cy, 220, '#E879F9', 0.62);
      spawnFloatingText(
        sim,
        cx,
        b.y - 44,
        b.isSecretBoss ? 'PHASE III · ARCHITECT OF ECLIPSE!' : 'PHASE III · ECLIPSE FURY!',
        '#E879F9',
      );
      pushEvent(sim, 'boss_roar', 1);
      return;
    } else if (b.hp > 0 && hpRatio <= 0.68 && b.phase < 2) {
      b.phase = 2;
      b.state = 'phase_shift';
      b.stateTimer = 0.85;
      b.phaseBannerTimer = 2.0;
      b.critWindowTimer = 0;
      for (const sw of sim.switches) sw.activated = false;
      spawnShockwave(sim, cx, cy, 185, '#F43F5E', 0.55);
      spawnFloatingText(sim, cx, b.y - 42, 'PHASE II · AWAKENED!', '#FB7185');
      pushEvent(sim, 'boss_roar', 1);
      return;
    }
  } else if (b.hp > 0 && hpRatio <= 0.5 && b.phase === 1) {
    b.phase = 2;
    b.state = 'phase_shift';
    b.stateTimer = 0.8;
    b.phaseBannerTimer = 1.9;
    spawnShockwave(sim, cx, cy, 175, '#F43F5E', 0.55);
    spawnFloatingText(sim, cx, b.y - 42, 'PHASE II · ENRAGED!', '#FB7185');
    pushEvent(sim, 'boss_roar', 1);
    return;
  }

  if (b.hp <= 0) {
    b.state = 'defeated';
    b.defeatTimer = 1.15;
    b.vx = 0;
    b.vy = 0;
    b.critWindowTimer = 0;
    sim.bossRelicEarned = b.uniqueRewardRelic ?? null;
    spawnShockwave(sim, cx, cy, 240, '#FDE047', 0.78);
    spawnShockwave(sim, cx, cy, 170, b.accentColor, 0.6);
    spawnParticles(sim, cx, cy, 48, '#FDE047', 80, 340, 80, 3, 7.5);
    spawnParticles(sim, cx, cy, 36, b.accentColor, 60, 280, -40, 3, 7);
    spawnFloatingText(
      sim,
      cx,
      b.y - 24,
      b.uniqueRewardRelic ? `${b.name.toUpperCase()} SLAIN · ${b.uniqueRewardRelic}` : `${b.name.toUpperCase()} DEFEATED!`,
      '#34D399',
    );
    pushEvent(sim, 'boss_defeat', 1);
    if (
      triggerCinematic(
        sim,
        'major_victory',
        `${b.name.toUpperCase()} VANQUISHED`,
        b.uniqueRewardRelic ? `Relic Claimed: ${b.uniqueRewardRelic}` : 'The realm breathes freely once more',
        cx,
        cy,
        '#FDE047',
        2.5,
        `boss_defeat_${b.id}`,
      )
    ) {
      pushEvent(sim, 'cinematic_cue', 0.9);
    }
    checkGateUnlock(sim);
  } else if (b.state === 'vulnerable' && !b.isSecretBoss) {
    b.state = 'idle';
    b.stateTimer = b.phase === 3 ? 0.42 : b.phase === 2 ? 0.55 : 0.8;
    b.attackCounter = 0;
  }
}

function fireBossSignatureBarrage(
  sim: SimulationState,
  b: RuntimeBoss,
  px: number,
  py: number,
  speedScale: number,
): void {
  const bx = b.x + b.w * 0.5;
  const by = b.y + b.h * 0.5;
  const baseAngle = Math.atan2(py - by, px - bx);

  if (b.kind === 'forest_warden') {
    const count = b.phase >= 2 ? 4 : 3;
    for (let i = 0; i < count; i++) {
      const spread = (i - (count - 1) * 0.5) * 115;
      spawnProjectile(sim, bx, by - 14, spread + (px > bx ? 75 : -75), -380 - i * 24, {
        gravity: 720,
        radius: 8.5,
        color: '#34D399',
        leavesPuddle: true,
        life: 2.5,
      });
    }
  } else if (b.kind === 'clockwork_reaper') {
    const count = b.phase >= 2 ? 5 : 3;
    for (let i = 0; i < count; i++) {
      const offset = (i - (count - 1) * 0.5) * 0.22;
      const spd = 285 * speedScale;
      spawnProjectile(sim, bx, by - 8, Math.cos(baseAngle + offset) * spd, Math.sin(baseAngle + offset) * spd, {
        color: '#F59E0B',
        radius: 9,
      });
    }
  } else if (b.kind === 'abyss_golem') {
    const count = b.phase >= 2 ? 5 : 3;
    const span = b.arenaMaxX - b.arenaMinX;
    for (let i = 0; i < count; i++) {
      const rx = b.arenaMinX + ((i + 0.5) / count) * span;
      spawnProjectile(sim, rx, 120, 0, 140 + i * 25, {
        gravity: 560,
        radius: 10.5,
        color: '#2DD4BF',
        life: 2.4,
      });
    }
  } else if (b.kind === 'vampire_sovereign') {
    const blinkX = Math.max(b.arenaMinX + 40, Math.min(b.arenaMaxX - 40, px > bx ? b.arenaMaxX - 90 : b.arenaMinX + 90));
    spawnParticles(sim, bx, by, 14, '#F43F5E', 50, 180, 0, 2.5, 5);
    b.x = blinkX;
    const newBx = b.x + b.w * 0.5;
    const newAng = Math.atan2(py - by, px - newBx);
    const count = b.phase >= 2 ? 6 : 4;
    for (let i = 0; i < count; i++) {
      const offset = (i - (count - 1) * 0.5) * 0.24;
      const spd = 265 * speedScale;
      spawnProjectile(sim, newBx, by - 12, Math.cos(newAng + offset) * spd, Math.sin(newAng + offset) * spd, {
        color: '#F43F5E',
        radius: 8.5,
      });
    }
  } else if (b.kind === 'ancient_architect') {
    // Secret Final Boss: Teleports to opposite side + fires geometric Dawn/Void constellation + Phase 3 sky lances!
    const targetX = px > (b.arenaMinX + b.arenaMaxX) * 0.5 ? b.arenaMinX + 80 : b.arenaMaxX - 80;
    spawnParticles(sim, bx, by, 18, '#FDE047', 60, 210, 0, 2.5, 5.5);
    b.x = targetX;
    const nbx = b.x + b.w * 0.5;
    const nAng = Math.atan2(py - by, px - nbx);
    const count = b.phase === 3 ? 7 : b.phase === 2 ? 5 : 4;
    for (let i = 0; i < count; i++) {
      const ang = nAng + (i - (count - 1) * 0.5) * 0.26;
      const spd = 275 * speedScale;
      spawnProjectile(sim, nbx, by - 14, Math.cos(ang) * spd, Math.sin(ang) * spd, {
        color: i % 2 === 0 ? '#FDE047' : '#E879F9',
        radius: 9,
      });
    }
    if (b.phase >= 2) {
      for (let m = 0; m < b.phase; m++) {
        spawnProjectile(sim, px + (m - 0.5) * 140, 108, 0, 180 + m * 25, {
          gravity: 480,
          radius: 9.5,
          color: '#38BDF8',
          life: 2.3,
        });
      }
    }
  } else {
    const count = b.phase === 3 ? 8 : b.phase === 2 ? 6 : 4;
    for (let i = 0; i < count; i++) {
      const ang = baseAngle + (i - (count - 1) * 0.5) * (b.phase === 3 ? 0.34 : 0.28);
      const spd = 270 * speedScale;
      spawnProjectile(sim, bx, by - 12, Math.cos(ang) * spd, Math.sin(ang) * spd, {
        color: '#E879F9',
        radius: 9,
      });
    }
    if (b.phase === 3) {
      spawnProjectile(sim, px, 110, 0, 200, {
        gravity: 480,
        radius: 10,
        color: '#FDE047',
        life: 2.2,
      });
    }
  }
}

function updateBoss(sim: SimulationState, dt: number): void {
  const b = sim.boss;
  if (!b) return;
  b.animPhase += dt * (b.phase === 3 ? 9.5 : b.phase === 2 ? 8 : 5.5);
  if (b.hitFlashTimer > 0) b.hitFlashTimer = Math.max(0, b.hitFlashTimer - dt);
  if (b.invulnTimer > 0) b.invulnTimer = Math.max(0, b.invulnTimer - dt);
  if (b.introBannerTimer > 0) b.introBannerTimer = Math.max(0, b.introBannerTimer - dt);
  if (b.phaseBannerTimer > 0) b.phaseBannerTimer = Math.max(0, b.phaseBannerTimer - dt);
  if (b.critWindowTimer > 0) b.critWindowTimer = Math.max(0, b.critWindowTimer - dt);

  if (b.state === 'defeated') {
    if (b.defeatTimer > 0) b.defeatTimer = Math.max(0, b.defeatTimer - dt);
    return;
  }

  const p = sim.player;
  const px = p.x + p.w * 0.5;
  const py = p.y + p.h * 0.5;
  const bx = b.x + b.w * 0.5;
  const by = b.y + b.h * 0.5;

  if (b.state === 'intro') {
    if (px >= b.arenaMinX - 80) {
      if (b.introBannerTimer === 0 && b.stateTimer > 1.15) {
        b.introBannerTimer = 2.15;
        addTrauma(sim, 0.45);
        spawnShockwave(sim, bx, by, 145, b.accentColor, 0.55);
        pushEvent(sim, 'boss_roar', 1);
      }
      b.stateTimer -= dt;
      if (b.stateTimer <= 0) {
        b.state = 'idle';
        b.stateTimer = 0.7;
        spawnFloatingText(sim, bx, b.y - 22, b.name.toUpperCase(), b.accentColor);
      }
    }
    return;
  }

  if (b.state === 'phase_shift') {
    b.stateTimer -= dt;
    b.y = b.floorY - b.h - Math.sin(b.stateTimer * 9) * 14;
    if (b.stateTimer <= 0) {
      b.y = b.floorY - b.h;
      b.state = 'idle';
      b.stateTimer = 0.45;
      b.attackCounter = 0;
    }
    return;
  }

  const speedScale = b.phase === 3 ? 1.45 : b.phase === 2 ? 1.25 : 1.0;

  if (b.state === 'idle') {
    b.facing = px >= bx ? 1 : -1;
    b.y = b.floorY - b.h;
    b.stateTimer -= dt;
    if (b.stateTimer <= 0) {
      if (b.attackCounter >= 2) {
        b.state = 'vulnerable';
        b.stateTimer = b.phase === 3 ? 3.2 : 3.8;
        b.critWindowTimer = b.stateTimer;
        b.sealActive = true;
        b.sealX = bx > (b.arenaMinX + b.arenaMaxX) * 0.5 ? b.arenaMinX + 135 : b.arenaMaxX - 110;
        b.sealY = b.floorY;
        spawnFloatingText(sim, bx, b.y - 24, 'CRIT WINDOW · STRIKE!', '#FDE047');
      } else {
        const roll = (b.attackCounter + b.phase + sim.level.worldIndex) % 3;
        b.attackCounter++;
        if (roll === 0) {
          b.state = 'telegraph_dash';
          b.stateTimer = b.phase >= 2 ? 0.44 : 0.58;
          pushEvent(sim, 'boss_roar', 0.7);
        } else if (roll === 1) {
          b.state = 'telegraph_slam';
          b.stateTimer = b.phase >= 2 ? 0.44 : 0.56;
          pushEvent(sim, 'sentinel_charge', 0.9);
        } else {
          b.state = 'telegraph_barrage';
          b.stateTimer = b.phase >= 2 ? 0.48 : 0.62;
          pushEvent(sim, 'sentinel_charge', 1);
        }
      }
    }
  } else if (b.state === 'guard') {
    b.facing = px >= bx ? 1 : -1;
    b.stateTimer -= dt;
    b.guardTimer = b.stateTimer;
    if (b.stateTimer <= 0) {
      b.guardTimer = 0;
      b.state = 'telegraph_dash';
      b.stateTimer = 0.42;
    }
  } else if (b.state === 'stunned') {
    b.stateTimer -= dt;
    b.stunTimer = b.stateTimer;
    if (b.stateTimer <= 0) {
      b.stunTimer = 0;
      b.armorBroken = false;
      b.state = 'idle';
      b.stateTimer = 0.55;
      b.attackCounter = 0;
    }
  } else if (b.state === 'telegraph_dash') {
    b.facing = px >= bx ? 1 : -1;
    b.stateTimer -= dt;
    if (b.stateTimer <= 0) {
      b.state = 'dash';
      b.stateTimer = 0.72;
      b.vx = b.facing * (440 * speedScale);
    }
  } else if (b.state === 'dash') {
    b.x += b.vx * dt;
    b.stateTimer -= dt;
    if (Math.random() < 0.4) {
      spawnParticles(sim, bx, b.floorY - 12, 2, b.accentColor, 20, 90, 60, 2, 4.5);
    }
    if (b.x <= b.arenaMinX || b.x >= b.arenaMaxX || b.stateTimer <= 0) {
      b.x = Math.max(b.arenaMinX, Math.min(b.arenaMaxX, b.x));
      b.vx = 0;
      addTrauma(sim, 0.35);
      spawnParticles(sim, bx, b.floorY, 12, b.accentColor, 50, 170, 220, 3, 6);
      b.critWindowTimer = Math.max(b.critWindowTimer, 1.35);
      b.state = 'idle';
      b.stateTimer = b.phase >= 2 ? 0.46 : 0.7;
    }
  } else if (b.state === 'telegraph_slam') {
    b.stateTimer -= dt;
    b.y -= 125 * dt;
    if (b.stateTimer <= 0) {
      b.state = 'slam';
      b.vy = 760 * speedScale;
      b.vx = Math.max(-190, Math.min(190, (px - bx) * 0.9));
    }
  } else if (b.state === 'slam') {
    b.x = Math.max(b.arenaMinX, Math.min(b.arenaMaxX, b.x + b.vx * dt));
    b.y += b.vy * dt;
    if (b.y + b.h >= b.floorY) {
      b.y = b.floorY - b.h;
      b.vx = 0;
      b.vy = 0;
      addTrauma(sim, 0.58);
      spawnShockwave(sim, bx, b.floorY, 155, b.accentColor, 0.46);
      pushEvent(sim, 'crusher_slam', 1);
      const boltSpeed = 240 * speedScale;
      spawnProjectile(sim, bx - 24, b.floorY - 14, -boltSpeed, 0, { color: b.accentColor, radius: 9 });
      spawnProjectile(sim, bx + 24, b.floorY - 14, boltSpeed, 0, { color: b.accentColor, radius: 9 });
      if (b.kind === 'abyss_golem' || b.kind === 'ancient_architect') {
        spawnProjectile(sim, px, 115, 0, 160, { gravity: 560, radius: 10, color: '#2DD4BF', life: 2.2 });
      }
      b.critWindowTimer = Math.max(b.critWindowTimer, 1.45);
      b.state = 'idle';
      b.stateTimer = b.phase >= 2 ? 0.52 : 0.82;
    }
  } else if (b.state === 'telegraph_barrage') {
    b.stateTimer -= dt;
    if (b.stateTimer <= 0) {
      fireBossSignatureBarrage(sim, b, px, py, speedScale);
      pushEvent(sim, 'sentinel_fire', 1);
      // Enter defensive Guard phase periodically in Phase 2+ (or NG+)!
      if (b.phase >= 2 || sim.ngPlusLevel > 0) {
        b.state = 'guard';
        b.stateTimer = 1.65;
        b.guardTimer = 1.65;
        spawnFloatingText(sim, bx, b.y - 26, 'BOSS GUARDING · USE HEAVY!', '#CBD5E1');
        pushEvent(sim, 'boss_guard', 0.8);
      } else {
        b.state = 'idle';
        b.stateTimer = b.phase >= 2 ? 0.58 : 0.88;
      }
    }
  } else if (b.state === 'vulnerable') {
    b.stateTimer -= dt;
    if (
      b.sealActive &&
      aabbOverlap(p.x, p.y, p.w, p.h, b.sealX - 24, b.sealY - 28, 48, 28)
    ) {
      damageBoss(sim, b.isSecretBoss ? 2 : 1, true);
      return;
    }
    if (b.stateTimer <= 0) {
      b.sealActive = false;
      b.state = 'idle';
      b.stateTimer = 0.58;
      b.attackCounter = 0;
    }
  }

  if (aabbOverlap(p.x + 2, p.y + 2, p.w - 4, p.h - 2, b.x + 8, b.y + 6, b.w - 16, b.h - 6)) {
    const isStomp =
      p.vy > 0 &&
      p.y + p.h <= b.y + 38 &&
      (b.state === 'vulnerable' || b.state === 'stunned' || b.state === 'idle' || b.critWindowTimer > 0);
    if (isStomp) {
      p.vy = -530;
      p.airJumpsLeft = p.maxAirJumps;
      p.scaleX = 0.82;
      p.scaleY = 1.22;
      damageBoss(sim, 1, b.critWindowTimer > 0);
    } else if (b.state !== 'vulnerable' && b.state !== 'stunned') {
      triggerPlayerHit(sim, `Struck by ${b.name}`);
    }
  }
}

function updatePickupsAndGoal(sim: SimulationState): void {
  const p = sim.player;
  const px = p.x + p.w * 0.5;
  const py = p.y + p.h * 0.5;
  const magnetRadius = SKIN_BY_ID[sim.skinId].perk.coinMagnetRadius + sim.upgrades.treasure_magnet * 24;

  // Coins / Embers (with progressive visual/audio feedback; no score formula changes)
  for (const coin of sim.level.coins) {
    if (sim.coinsCollected.has(coin.id)) continue;
    const dx = coin.x - px;
    const dy = coin.y - py;
    if (dx * dx + dy * dy <= magnetRadius * magnetRadius) {
      sim.coinsCollected.add(coin.id);
      addShadowEnergy(sim, 4);
      const fb = stepEmberCollectionFeedback(
        sim.emberChainCount ?? 0,
        sim.emberChainTimer ?? 0,
        Boolean(coin.secret),
      );
      sim.emberChainCount = fb.chainCount;
      sim.emberChainTimer = fb.chainTimer;
      spawnCollectPopup(sim, coin.x, coin.y, fb.ringColor, false);
      if (fb.emitRing && !sim.reducedEffects) {
        spawnShockwave(sim, coin.x, coin.y, fb.tier >= 3 ? 52 : 38, fb.ringColor, 0.28);
      }
      spawnParticles(
        sim,
        coin.x,
        coin.y,
        fb.particleCount,
        fb.particleColor,
        42,
        fb.speedMax,
        75,
        1.8,
        fb.sizeMax,
      );
      spawnFloatingText(sim, coin.x, coin.y - 12, fb.popupText, fb.popupColor);
      const coinPitch = computeCoinPitchMultiplier(
        sim.player.comboCount,
        fb.audioIntensity,
        Math.abs(sim.player.vx),
        PHYSICS.runSpeed,
      );
      pushEvent(sim, 'coin', fb.audioIntensity, coinPitch);
    }
  }

  // Shadow Gems
  for (const gem of sim.level.gems ?? []) {
    if (sim.gemsCollected.has(gem.id)) continue;
    const dx = gem.x - px;
    const dy = gem.y - py;
    const gemR = Math.max(36, magnetRadius * 0.85);
    if (dx * dx + dy * dy <= gemR * gemR) {
      sim.gemsCollected.add(gem.id);
      addShadowEnergy(sim, 12);
      spawnCollectPopup(sim, gem.x, gem.y, '#7DD3FC', true);
      spawnShockwave(sim, gem.x, gem.y, 56, '#38BDF8', 0.34);
      spawnParticles(sim, gem.x, gem.y, 14, '#38BDF8', 55, 165, 60, 2.4, 5);
      spawnFloatingText(sim, gem.x, gem.y - 16, '+1 GEM', '#7DD3FC');
      pushEvent(sim, 'gem', 1);
    }
  }

  // Hidden Story Memory Orb
  const mem = sim.level.memoryOrb;
  if (mem && !sim.memoryCollected) {
    const dx = mem.x - px;
    const dy = mem.y - py;
    if (dx * dx + dy * dy <= 38 * 38) {
      sim.memoryCollected = true;
      addShadowEnergy(sim, 30);
      spawnShockwave(sim, mem.x, mem.y, 96, '#E879F9', 0.5);
      spawnParticles(sim, mem.x, mem.y, 24, '#FDE047', 60, 210, -40, 2.5, 5.5);
      spawnFloatingText(sim, mem.x, mem.y - 24, 'HIDDEN MEMORY FOUND!', '#E879F9');
      pushEvent(sim, 'memory_found', 1);
      const memoryInfo = STORY_MEMORIES.find((m) => m.id === mem.memoryId);
      if (
        triggerCinematic(
          sim,
          'legendary_item',
          (memoryInfo?.relicName ?? 'ANCIENT RELIC').toUpperCase(),
          memoryInfo?.title ?? 'A forgotten fragment of the Shadow Kingdom',
          mem.x,
          mem.y,
          '#E879F9',
          2.2,
          `memory_${mem.id}`,
        )
      ) {
        pushEvent(sim, 'cinematic_cue', 0.8);
      }
    }
  }

  // Keys
  for (const key of sim.level.keys) {
    if (sim.keysCollected.has(key.id)) continue;
    const dx = key.x - px;
    const dy = key.y - py;
    if (dx * dx + dy * dy <= 34 * 34) {
      sim.keysCollected.add(key.id);
      spawnParticles(sim, key.x, key.y, 16, '#FDE047', 65, 190, 60, 2.5, 5.5);
      spawnFloatingText(
        sim,
        key.x,
        key.y - 18,
        `KEY ${sim.keysCollected.size}/${sim.level.keys.length}`,
        '#FEF08A',
      );
      pushEvent(sim, 'key', 1);
      checkGateUnlock(sim);
    }
  }

  // Checkpoints
  for (const cp of sim.level.checkpoints) {
    if (sim.checkpointsActivated.has(cp.id)) continue;
    if (aabbOverlap(p.x, p.y, p.w, p.h, cp.x - 24, cp.y - 68, 48, 68)) {
      sim.checkpointsActivated.add(cp.id);
      sim.respawnX = cp.x - p.w * 0.5;
      sim.respawnY = cp.y - PHYSICS.playerHeight - 4;
      resetShadowTrail(sim, sim.respawnX, sim.respawnY);
      spawnShockwave(sim, cp.x, cp.y - 40, 88, '#F59E0B', 0.45);
      spawnParticles(sim, cp.x, cp.y - 36, 18, '#F59E0B', 50, 175, -80, 3, 5.5);
      spawnFloatingText(sim, cp.x, cp.y - 64, 'CHECKPOINT SAVED', '#FBBF24');
      pushEvent(sim, 'checkpoint', 1);
    }
  }

  // Exit Gate -> Victory Ascension!
  if (sim.gameMode === 'survival') return;
  const gate = sim.level.exitGate;
  if (
    sim.gateUnlocked &&
    sim.pendingEndPhase === null &&
    aabbOverlap(p.x, p.y, p.w, p.h, gate.x + 8, gate.y + 10, gate.w - 16, gate.h - 10)
  ) {
    exitSlide(sim);
    p.animState = 'ascending';
    p.animTimer = PHYSICS.victoryAnimDuration;
    p.vx = 0;
    p.vy = -85;
    sim.pendingEndPhase = 'victory';
    sim.endDelayTimer = PHYSICS.victoryAnimDuration;
    const gx = gate.x + gate.w * 0.5;
    const gy = gate.y + gate.h * 0.5;
    spawnShockwave(sim, gx, gy, 175, '#FDE047', 0.68);
    spawnShockwave(sim, gx, gy, 120, '#34D399', 0.52);
    spawnParticles(sim, gx, gy, 36, '#FDE047', 75, 290, -110, 3, 6.5);
    spawnParticles(sim, gx, gy, 22, '#6EE7B7', 50, 210, -140, 2.5, 5.5);
    pushEvent(sim, 'victory', 1);
  }
}

function updateWeatherAndGhost(sim: SimulationState, dt: number): void {
  // Dynamic Thunderstorm lightning flashes
  if (sim.lightningFlash > 0) {
    sim.lightningFlash = Math.max(0, sim.lightningFlash - dt * 2.8);
  }
  const isStorm =
    sim.weather === 'thunderstorm' || sim.livingWorld?.weather.current === 'thunderstorm';
  if (isStorm && sim.graphicsQuality !== 'low') {
    sim.lightningTimer -= dt;
    if (sim.lightningTimer <= 0) {
      sim.lightningFlash = sim.reducedEffects ? 0.22 : 0.85;
      sim.lightningTimer = 5.5 + Math.random() * 6.5;
      if (!sim.reducedEffects) {
        addTrauma(sim, 0.14);
      }
      pushEvent(sim, 'thunder', 0.8);
      pushEvent(sim, 'thunder_clap', 0.85);
    }
  }

  // Record Ghost Replay samples (10Hz, up to 600 samples)
  if (sim.gameMode !== 'survival' && sim.recordedGhost.length < 600) {
    sim.ghostRecordAccum += dt;
    if (sim.ghostRecordAccum >= 0.1) {
      sim.ghostRecordAccum -= 0.1;
      sim.recordedGhost.push({
        t: Math.round(sim.elapsedTime * 10) / 10,
        x: Math.round(sim.player.x),
        y: Math.round(sim.player.y),
        f: sim.player.facing,
      });
    }
  }

  // Playback Ghost Replay runner if available
  const replay = sim.ghostReplay;
  if (replay && replay.samples.length > 1) {
    const samples = replay.samples;
    const t = sim.elapsedTime;
    const last = samples[samples.length - 1];
    if (t >= last.t) {
      sim.ghostX = last.x;
      sim.ghostY = last.y;
      sim.ghostFacing = last.f;
      sim.ghostActive = false;
    } else {
      sim.ghostActive = true;
      let idx = Math.min(samples.length - 2, Math.floor(t * 10));
      while (idx > 0 && samples[idx].t > t) idx--;
      while (idx < samples.length - 2 && samples[idx + 1].t < t) idx++;
      const a = samples[idx];
      const b = samples[idx + 1];
      const span = Math.max(0.001, b.t - a.t);
      const frac = Math.max(0, Math.min(1, (t - a.t) / span));
      sim.ghostX = a.x + (b.x - a.x) * frac;
      sim.ghostY = a.y + (b.y - a.y) * frac;
      sim.ghostFacing = a.f;
    }
  }
}

function updateEffects(sim: SimulationState, dt: number): void {
  sim.shakeClock = (sim.shakeClock ?? 0) + dt;
  sim.trauma = decayTrauma(sim.trauma, dt, 2.25);

  if ((sim.damageFlashTimer ?? 0) > 0) {
    sim.damageFlashTimer = Math.max(0, (sim.damageFlashTimer ?? 0) - dt);
  }
  if ((sim.emberChainTimer ?? 0) > 0) {
    sim.emberChainTimer = Math.max(0, (sim.emberChainTimer ?? 0) - dt);
    if (sim.emberChainTimer <= 0) {
      sim.emberChainCount = 0;
    }
  }

  if (sim.collectPopups) {
    for (let i = 0; i < sim.collectPopups.length; i++) {
      const cp = sim.collectPopups[i];
      if (!cp.active) continue;
      cp.life -= dt;
      if (cp.life <= 0) cp.active = false;
    }
  }

  for (let i = 0; i < sim.particles.length; i++) {
    const p = sim.particles[i];
    if (!p.active) continue;
    p.life -= dt;
    if (p.life <= 0) {
      p.active = false;
      continue;
    }
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }

  for (let i = 0; i < sim.shockwaves.length; i++) {
    const sw = sim.shockwaves[i];
    if (!sw.active) continue;
    sw.life -= dt;
    if (sw.life <= 0) {
      sw.active = false;
      continue;
    }
    const prog = 1 - sw.life / sw.maxLife;
    sw.radius = 8 + (sw.maxRadius - 8) * (1 - (1 - prog) * (1 - prog));
  }

  for (let i = 0; i < sim.dashGhosts.length; i++) {
    const g = sim.dashGhosts[i];
    if (!g.active) continue;
    g.life -= dt;
    if (g.life <= 0) g.active = false;
  }

  for (let i = 0; i < sim.floatingTexts.length; i++) {
    const ft = sim.floatingTexts[i];
    if (!ft.active) continue;
    ft.life -= dt;
    if (ft.life <= 0) {
      ft.active = false;
      continue;
    }
    ft.y += ft.vy * dt;
  }
}

export function stepSimulation(
  sim: SimulationState,
  input: InputState,
  rawDt: number,
  viewportW = 1280,
  viewportH = 720,
): void {
  sim.events.length = 0;
  const dt = Math.min(Math.max(rawDt, 0), 0.05);

  if (sim.phase !== 'playing') {
    updateEffects(sim, dt);
    return;
  }

  if (sim.pendingEndPhase !== null) {
    const p = sim.player;
    const isDeath = sim.pendingEndPhase === 'gameover';
    const endProfile = resolveAccessibilityEffects({
      reducedShake: Boolean(sim.reducedShake),
      reducedEffects: Boolean(sim.reducedEffects),
      graphicsQuality: sim.graphicsQuality,
      particleDensity: sim.particleDensity,
    });
    // Brief death slow-motion affects ONLY the dying animation motion, never permanent timers or replay data
    const deathSimDt = isDeath
      ? dt *
        computeDeathTimeScale(
          sim.endDelayTimer,
          endProfile.deathDurationSec,
          endProfile.deathSlowMoMinScale,
        )
      : dt;

    p.animPhase = isDeath ? 'death' : 'victory';
    p.animBlend = 1;
    p.animTimer = Math.max(0, p.animTimer - dt);
    if (p.animState === 'ascending') {
      const gx = sim.level.exitGate.x + sim.level.exitGate.w * 0.5 - p.w * 0.5;
      p.x += (gx - p.x) * Math.min(1, dt * 8);
      p.y += p.vy * dt;
      p.vy *= Math.pow(0.94, dt * 60);
      if (Math.random() < 0.55) {
        spawnParticles(sim, p.x + p.w * 0.5, p.y + p.h * 0.5, 2, '#FEF08A', 20, 90, -120, 2, 4.5);
      }
    } else if (p.animState === 'dying') {
      p.vy += 420 * deathSimDt;
      p.x += p.vx * deathSimDt * 0.55;
      p.y += p.vy * deathSimDt * 0.55;
      sim.deathFadeProgress = Math.max(
        0,
        Math.min(1, 1 - sim.endDelayTimer / Math.max(0.05, endProfile.deathDurationSec)),
      );
      if (Math.random() < 0.4) {
        spawnParticles(sim, p.x + p.w * 0.5, p.y + p.h * 0.5, 1, '#FB7185', 22, 100, 55, 2.2, 4.8);
      }
    }
    updateEffects(sim, isDeath ? dt * 0.72 + deathSimDt * 0.28 : dt);
    sim.endDelayTimer -= dt;
    if (sim.endDelayTimer <= 0) {
      sim.deathSlowMoActive = false;
      sim.deathFadeProgress = isDeath ? 1 : 0;
      sim.phase = sim.pendingEndPhase;
    }
    return;
  }

  if (sim.hitstopTimer > 0) {
    sim.hitstopTimer = Math.max(0, sim.hitstopTimer - dt);
    updateEffects(sim, dt);
    return;
  }

  sim.elapsedTime += dt;
  if (sim.timeLimitSec !== null && sim.elapsedTime >= sim.timeLimitSec) {
    triggerPlayerHit(sim, 'Time limit expired');
    updateEffects(sim, dt);
    return;
  }

  const worldDt = dt * sim.worldTimeScale;
  const v7cb = getV7Callbacks();

  updatePlatforms(sim, worldDt);
  updateDoors(sim, worldDt);
  updatePlayer(sim, input, dt);
  if (sim.pendingEndPhase === null && sim.gameMode === 'endless_survival') {
    updateEndlessSurvivalCorridor(sim);
  }
  if (sim.pendingEndPhase === null) {
    updatePlayerStealthState(sim, dt);
    updatePushBlocksAndPlates(sim, worldDt, v7cb);
    resolveCombatHits(sim, dt);
    updateShadowCopy(sim, worldDt);
  }
  if (sim.pendingEndPhase === null) {
    updateHiddenWalls(sim, dt);
    const trapDt =
      sim.gameMode === 'endless_survival' && sim.endlessSurvival
        ? worldDt * (1 + (sim.endlessSurvival.speedScale - 1) * 0.25)
        : worldDt;
    updateTraps(sim, trapDt);
    const precCb: PrecisionCallbacks = {
      spawnParticles,
      spawnShockwave,
      spawnFloatingText,
      pushEvent,
      addTrauma,
      triggerPlayerHit,
    };
    stepPrecisionWorld(sim, input, worldDt, precCb);
    if (sim.pendingEndPhase === null) {
      const specCb: SpecialChallengeCallbacks = {
        spawnParticles,
        spawnShockwave,
        spawnFloatingText,
        pushEvent,
        addTrauma,
        triggerPlayerHit,
      };
      stepSpecialChallengeWorld(sim, input, worldDt, specCb);
    }
  }
  if (sim.pendingEndPhase === null) {
    updateEnemies(sim, worldDt, viewportW);
    updateSurvivalMode(sim, worldDt);
    updateBoss(sim, worldDt);
  }
  if (sim.pendingEndPhase === null) {
    updatePickupsAndGoal(sim);
    updateWeatherAndGhost(sim, dt);
    const lwCb: LivingWorldCallbacks = {
      spawnParticles,
      spawnFloatingText,
      spawnShockwave,
      pushEvent,
      addShadowEnergy,
    };
    stepLivingWorld(sim, input, dt, lwCb);
  }
  updateEffects(sim, dt);

  const targetCamX = sim.player.x + sim.player.facing * 90 - viewportW * 0.42;
  const maxCamX = Math.max(0, sim.level.width - viewportW);
  sim.cameraX = smoothCameraFollow(sim.cameraX, targetCamX, dt, 8.2, 0, maxCamX);

  const targetCamY = sim.player.y - viewportH * 0.56;
  const maxCamY = Math.max(0, sim.level.height - viewportH);
  sim.cameraY = smoothCameraFollow(sim.cameraY, targetCamY, dt, 6.4, 0, maxCamY);
}

export function buildRunStatsDelta(sim: SimulationState): RunStatsDelta {
  return {
    enemiesDefeated: sim.enemiesDefeatedThisRun,
    totalDamageDealt: sim.damageDealtThisRun,
    combosLanded: sim.combosLandedThisRun,
    maxCombo: sim.maxComboThisRun,
    transformationsUsed: sim.transformationsUsedThisRun,
    breakablesSmashed: sim.breakablesSmashedThisRun,
    switchesActivated: sim.switchesActivatedThisRun,
    survivalWaveReached: sim.gameMode === 'survival' ? sim.survivalWave : 0,
    memoryFoundId:
      sim.memoryCollected && sim.level.memoryOrb?.memoryId
        ? sim.level.memoryOrb.memoryId
        : null,
    treasureRoomIds: Array.from(sim.treasureRoomsDiscovered),
    ghostSamples: sim.recordedGhost,
    stealthTakedowns: sim.stealthTakedownsThisRun,
    puzzlesSolvedIds: Array.from(sim.puzzlesSolvedThisRun),
    miniBossesDefeatedIds: Array.from(sim.miniBossesDefeatedThisRun),
    bossRelicEarned: sim.bossRelicEarned,
    ngPlusLevel: sim.ngPlusLevel,
  };
}

export function buildHudSnapshot(sim: SimulationState): HudSnapshot {
  const world = WORLD_BY_ID[sim.level.worldId];
  const p = sim.player;
  const sh = sim.shadow;
  const delay = getEffectiveShadowDelay(sim);
  const countdown = sh.active ? 0 : Math.max(0, delay - sh.elapsedMoving);
  const shadowDistance = sh.active
    ? Math.round(Math.hypot(sh.x - p.x, sh.y - p.y))
    : 999;

  const trapBoss = sim.specialChallenge?.trapBoss;
  const trapBossVisible = Boolean(trapBoss && !trapBoss.defeated);
  const bossVisible = Boolean(sim.boss && sim.boss.state !== 'defeated') || trapBossVisible;
  const chargeThreshold = Math.max(
    0.2,
    PHYSICS.chargeAttackThreshold * (1 - sim.skillTree.charged_surge * 0.3),
  );
  const ghostDeltaSec =
    sim.ghostReplay && sim.ghostReplay.bestTime > 0
      ? Number((sim.elapsedTime - sim.ghostReplay.bestTime).toFixed(1))
      : null;

  const hudTimeLimitSec =
    sim.specialChallenge?.survivalTargetSec !== null &&
    sim.specialChallenge?.survivalTargetSec !== undefined &&
    !sim.specialChallenge.survivalCleared
      ? sim.specialChallenge.survivalTargetSec
      : sim.timeLimitSec;

  return {
    gameMode: sim.gameMode,
    levelNumber: sim.level.number,
    levelTitle: sim.level.title,
    worldId: sim.level.worldId,
    worldName: world.name,
    weather: sim.weather,
    hearts: p.hearts,
    maxHearts: p.maxHearts,
    keysCollected: sim.keysCollected.size,
    totalKeys: sim.level.keys.length,
    coinsCollected: sim.coinsCollected.size,
    totalCoins: sim.level.coins.length,
    gemsCollected: sim.gemsCollected.size,
    totalGems: sim.level.gems?.length ?? 0,
    shadowActive: sh.active,
    shadowCountdown: countdown,
    shadowDistance,
    checkpointReached: sim.checkpointsActivated.size > 0,
    gateUnlocked: sim.gateUnlocked,
    elapsedTime: sim.elapsedTime,
    timeLimitSec: hudTimeLimitSec,
    survivalWave: sim.survivalWave,
    survivalEnemiesLeft: sim.enemies.filter((e) => !e.dead).length,
    weaponId: p.weaponId,
    comboCount: p.comboCount,
    chargeRatio: Math.min(1, p.attack.chargeTime / chargeThreshold),
    shadowEnergy: Math.round(p.shadowEnergy),
    transformed: p.transformed,
    transformTimer: p.transformTimer,
    transformCooldown: p.transformCooldown,
    ghostDeltaSec,
    airJumpsLeft: p.airJumpsLeft,
    canDoubleJump: sim.unlockedAbilities.has('double_jump'),
    canDash: sim.unlockedAbilities.has('shadow_dash'),
    dashCooldown: p.dashCooldown,
    dashMaxCooldown: p.dashMaxCooldown,
    equippedSpecial: p.equippedSpecial,
    specialUnlocked:
      sim.unlockedAbilities.has(p.equippedSpecial) &&
      sim.shadowChallenge?.restriction !== 'no_specials' &&
      sim.shadowChallenge?.restriction !== 'melee_trial',
    specialCooldown: p.specialCooldown,
    specialMaxCooldown: p.specialMaxCooldown,
    shieldCharges: p.shieldCharges,
    invisActive: p.invisTimer > 0,
    timeSlowActive: p.timeSlowTimer > 0,
    bossName:
      sim.boss && sim.boss.state !== 'defeated'
        ? sim.boss.name
        : trapBossVisible && trapBoss
          ? trapBoss.name
          : null,
    bossTitle:
      sim.boss && sim.boss.state !== 'defeated'
        ? sim.boss.title
        : trapBossVisible && trapBoss
          ? trapBoss.title
          : null,
    bossIntroTimer:
      sim.boss && sim.boss.state !== 'defeated' ? sim.boss.introBannerTimer : 0,
    bossPhaseBannerTimer:
      sim.boss && sim.boss.state !== 'defeated' ? sim.boss.phaseBannerTimer : 0,
    bossHp:
      sim.boss && sim.boss.state !== 'defeated'
        ? sim.boss.hp
        : trapBossVisible && trapBoss
          ? Math.max(0, trapBoss.sealsRequired - trapBoss.sealsActivated)
          : 0,
    bossMaxHp:
      sim.boss && sim.boss.state !== 'defeated'
        ? sim.boss.maxHp
        : trapBossVisible && trapBoss
          ? trapBoss.sealsRequired
          : 0,
    bossPhase:
      sim.boss && sim.boss.state !== 'defeated'
        ? sim.boss.phase
        : trapBossVisible && trapBoss
          ? trapBoss.phase
          : 1,
    bossVulnerable: Boolean(
      (sim.boss && sim.boss.state === 'vulnerable') ||
        (trapBossVisible && trapBoss && trapBoss.seals.some((s) => s.visible && !s.activated)),
    ),
    bossCritWindow: Boolean(sim.boss && sim.boss.state !== 'defeated' && sim.boss.critWindowTimer > 0),
    dailyTitle: sim.dailyChallenge?.title ?? null,
    challengeTitle:
      sim.shadowChallenge?.title ??
      (sim.level.specialChallengeId ? sim.level.title : null),
    combatIntensity: sim.combatIntensity,
    endlessScore: sim.endlessSurvival?.score,
    endlessDistanceM: sim.endlessSurvival?.distanceM,
    endlessSpeedScale: sim.endlessSurvival?.speedScale,
    endlessBestScore: sim.endlessSurvival?.bestScoreSnapshot,
  };
}

export function buildRunSnapshot(
  sim: SimulationState,
  newlyUnlockedLevel: number | null,
  progression?: {
    stars?: 1 | 2 | 3;
    xpEarned?: number;
    leveledUpTo?: number | null;
    newlyUnlockedAbilities?: AbilityId[];
    newlyUnlockedWeapons?: WeaponId[];
    newBestTime?: boolean;
    ghostBestTime?: number | null;
    timeAttackMedal?: 'gold' | 'silver' | 'bronze' | null;
  },
): RunSnapshot {
  const world = WORLD_BY_ID[sim.level.worldId];
  const secretsFound = sim.hiddenWalls.filter((hw) => hw.revealed).length;
  const outcome = sim.phase === 'victory' ? 'victory' : 'gameover';
  const bossDefeated = Boolean(sim.boss && sim.boss.state === 'defeated');
  const bossDefeatedName = bossDefeated && sim.boss ? sim.boss.name : null;
  const isSecretBossVictory = outcome === 'victory' && sim.level.number === SECRET_BOSS_LEVEL;

  const computedStars: 0 | 1 | 2 | 3 =
    outcome === 'victory'
      ? (progression?.stars ??
        computeLevelStars(
          sim.coinsCollected.size,
          sim.level.coins.length,
          sim.damageTaken,
          secretsFound > 0,
          sim.elapsedTime,
          bossDefeated,
        ))
      : 0;

  const par = sim.level.parTimeSec ?? 45;
  const timeAttackMedal: 'gold' | 'silver' | 'bronze' | null =
    sim.gameMode === 'time_attack' && outcome === 'victory'
      ? (progression?.timeAttackMedal ??
        (sim.elapsedTime <= par ? 'gold' : sim.elapsedTime <= par * 1.25 ? 'silver' : 'bronze'))
      : null;

  const memoryDef =
    sim.memoryCollected && sim.level.memoryOrb?.memoryId
      ? STORY_MEMORIES.find((m) => m.id === sim.level.memoryOrb?.memoryId)
      : undefined;

  const shadowChallengeCompleted = Boolean(sim.shadowChallenge && outcome === 'victory');
  const base = {
    outcome,
    gameMode: sim.gameMode,
    levelNumber: sim.level.number,
    levelTitle: sim.level.title,
    worldName: world.name,
    clearTime: sim.elapsedTime,
    parTimeSec: sim.level.parTimeSec ?? null,
    timeAttackMedal,
    stars: computedStars,
    xpEarned: progression?.xpEarned ?? (outcome === 'victory' ? 45 + computedStars * 20 : 0),
    leveledUpTo: progression?.leveledUpTo ?? null,
    coinsCollected: sim.coinsCollected.size,
    totalCoins: sim.level.coins.length,
    gemsCollected: sim.gemsCollected.size,
    totalGems: sim.level.gems?.length ?? 0,
    keysCollected: sim.keysCollected.size,
    totalKeys: sim.level.keys.length,
    secretsFound,
    totalSecrets: sim.hiddenWalls.length,
    heartsRemaining: sim.player.hearts,
    damageTaken: sim.damageTaken,
    enemiesDefeated: sim.enemiesDefeatedThisRun,
    maxCombo: sim.maxComboThisRun,
    survivalWaveReached: sim.gameMode === 'survival' ? sim.survivalWave : 0,
    bossDefeatedName,
    bossRewardCoins: bossDefeated ? (isSecretBossVictory ? 120 : 30) : 0,
    bossRewardGems: bossDefeated ? (isSecretBossVictory ? 8 : 3) : 0,
    isSecretBossVictory,
    alternateEndingTriggered: isSecretBossVictory,
    defeatReason: sim.defeatReason || 'Fallen in the shadows',
    isGrandVictory: outcome === 'victory' && (sim.level.number === TOTAL_LEVELS || isSecretBossVictory),
    newlyUnlockedLevel,
    newlyUnlockedAbilities: progression?.newlyUnlockedAbilities ?? [],
    newlyUnlockedWeapons: progression?.newlyUnlockedWeapons ?? [],
    memoryDiscoveredTitle: memoryDef?.title ?? null,
    shadowChallengeId: sim.shadowChallenge?.id ?? null,
    shadowChallengeCompleted,
    ghostBestTime: progression?.ghostBestTime ?? sim.ghostReplay?.bestTime ?? null,
    newBestTime: Boolean(progression?.newBestTime),
  } as const;

  const dailyCompleted = sim.dailyChallenge
    ? evaluateDailyChallengeSuccess(sim.dailyChallenge, base)
    : false;

  return {
    ...base,
    dailyChallengeId: sim.dailyChallenge?.id ?? null,
    dailyCompleted,
    dailyRewardCoins: dailyCompleted && sim.dailyChallenge ? sim.dailyChallenge.rewardCoins : 0,
    dailyRewardGems: dailyCompleted && sim.dailyChallenge ? (sim.dailyChallenge.rewardGems ?? 2) : 0,
    endlessScore: sim.endlessSurvival?.score,
    endlessDistanceM: sim.endlessSurvival?.distanceM,
    endlessSurvivalTimeSec: sim.endlessSurvival ? Number(sim.elapsedTime.toFixed(2)) : undefined,
  };
}

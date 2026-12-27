import { computeJumpPitchMultiplier } from './audio';
import { PHYSICS } from './constants';
import {
  OPEN_WORLD_NPCS,
  OPEN_WORLD_QUESTS,
  REGION_BY_ID,
  SHRINE_REGISTRY,
  ZONE_BY_ID,
} from './openWorldData';
import { DUNGEON_BY_ID } from './openWorldDungeons';
import {
  addInventoryItems,
  advanceQuestObjectives,
  consumeInventoryItem,
  createDefaultOpenWorldSave,
  DAY_CYCLE_DURATION_SEC,
  evaluateStoryEnding,
  getArmorStats,
  getDayNightState,
  getMountStats,
  ITEM_BY_ID,
  MAGIC_BY_ID,
} from './openWorldSystems';
import type {
  ActiveWorldEvent,
  DamageElement,
  DungeonDef,
  EndingId,
  MagicSpellId,
  MountId,
  NpcDef,
  OpenWorldEnemyKind,
  OpenWorldHudSnapshot,
  OpenWorldSaveState,
  OpenWorldZoneDef,
  RegionId,
  WorldEventKind,
} from './openWorldTypes';
import { getEffectiveWeaponDamage } from './storage';
import type {
  FloatingText,
  GameEvent,
  GraphicsQuality,
  Particle,
  SaveData,
  WeaponId,
} from './types';
import { WEAPON_BY_ID } from './v3data';

export interface OpenWorldInput {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jumpPressed: boolean;
  jumpHeld: boolean;
  dashPressed: boolean;
  attackPressed: boolean;
  heavyPressed: boolean;
  magicPressed: boolean;
  finisherPressed: boolean;
  interactPressed: boolean;
  mountPressed: boolean;
  weaponCyclePressed: boolean;
  spellCyclePressed: boolean;
  potionHpPressed: boolean;
  potionManaPressed: boolean;
  potionBuffPressed: boolean;
}

export function createEmptyOpenWorldInput(): OpenWorldInput {
  return {
    left: false,
    right: false,
    up: false,
    down: false,
    jumpPressed: false,
    jumpHeld: false,
    dashPressed: false,
    attackPressed: false,
    heavyPressed: false,
    magicPressed: false,
    finisherPressed: false,
    interactPressed: false,
    mountPressed: false,
    weaponCyclePressed: false,
    spellCyclePressed: false,
    potionHpPressed: false,
    potionManaPressed: false,
    potionBuffPressed: false,
  };
}

export interface RuntimeOwPlatform {
  x: number;
  y: number;
  w: number;
  h: number;
  baseX: number;
  baseY: number;
  kind: 'solid' | 'oneway' | 'moving' | 'crumble' | 'secret_wall';
  moveDx: number;
  moveDy: number;
  moveSpeed: number;
  movePhase: number;
  secretId?: string;
  revealed: boolean;
}

export interface RuntimeOwEnemy {
  id: string;
  kind: OpenWorldEnemyKind;
  name: string;
  bossTitle?: string;
  bossKind?: string;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  homeX: number;
  homeY: number;
  patrolRange: number;
  hp: number;
  maxHp: number;
  damage: number;
  weakness: DamageElement;
  nightOnly: boolean;
  isBoss: boolean;
  isMiniBoss: boolean;
  isEventMob?: boolean;
  dropMaterialId: string;
  xpReward: number;
  coinReward: number;
  phase: 1 | 2 | 3;
  attackCooldown: number;
  aiTimer: number;
  hurtTimer: number;
  staggerTimer: number;
  chillTimer: number;
  dead: boolean;
}

export interface RuntimeOwProjectile {
  id: string;
  fromPlayer: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  element: DamageElement;
  color: string;
  life: number;
  lifesteal?: number;
}

export interface RuntimeOwChest {
  id: string;
  x: number;
  y: number;
  rarity: 'common' | 'rare' | 'epic';
  requiresKeyId?: string;
  requiresPuzzleId?: string;
  coins: number;
  gems: number;
  items: Record<string, number>;
  hidden?: boolean;
  opened: boolean;
  isEventChest?: boolean;
}

export interface RuntimeOwPlayer {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  onGround: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  airJumpsLeft: number;
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  dashTimer: number;
  dashCooldown: number;
  invulnTimer: number;
  attackTimer: number;
  attackCooldown: number;
  attackKind: 'none' | 'light1' | 'light2' | 'light3' | 'heavy' | 'finisher';
  comboStep: number;
  comboWindow: number;
  comboCount: number;
  comboResetTimer: number;
  spellCooldown: number;
  attackHitIds: Set<string>;
  mountedId: MountId | null;
  buffKind: 'attack_boost' | 'defense_boost' | 'night_sight' | null;
  buffTimer: number;
  animTime: number;
}

export interface OpenWorldCallbacks {
  onSaveChanged?: (nextSave: SaveData) => void;
  onOpenNpc?: (npc: NpcDef) => void;
  onEndingTriggered?: (endingId: EndingId) => void;
  onDungeonCleared?: (dungeon: DungeonDef) => void;
}

export interface OpenWorldSimState {
  save: SaveData;
  zone: OpenWorldZoneDef;
  dungeon: DungeonDef | null;
  width: number;
  height: number;
  platforms: RuntimeOwPlatform[];
  enemies: RuntimeOwEnemy[];
  chests: RuntimeOwChest[];
  projectiles: RuntimeOwProjectile[];
  player: RuntimeOwPlayer;
  npcs: NpcDef[];
  particles: Particle[];
  particleCursor: number;
  floatingTexts: FloatingText[];
  events: GameEvent[];
  cameraX: number;
  cameraY: number;
  elapsedTime: number;
  hitstopTimer: number;
  trauma: number;
  lightningFlash: number;
  lightningTimer: number;
  activeWorldEvent: ActiveWorldEvent | null;
  nextEventTimer: number;
  rescueTarget: { x: number; y: number; rescued: boolean; active: boolean } | null;
  toastText: string | null;
  toastTimer: number;
  zoneBanner: { title: string; subtitle: string; timer: number; maxTimer: number } | null;
  nightSpawned: boolean;
  dungeonExitReady: boolean;
  callbacks: OpenWorldCallbacks;
}

function getWeaponElement(weaponId: WeaponId): DamageElement {
  switch (weaponId) {
    case 'flame_sword':
    case 'dawnbreaker':
      return 'fire';
    case 'crystal_blade':
      return 'crystal';
    case 'dark_blade':
    case 'void_reaper':
      return 'armor_break';
    default:
      return 'shadow';
  }
}

function createParticlePool(quality: GraphicsQuality): Particle[] {
  const count = quality === 'low' ? 48 : quality === 'medium' ? 96 : 160;
  return Array.from({ length: count }, () => ({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    size: 3,
    color: '#ffffff',
    alpha: 0,
    life: 0,
    maxLife: 1,
    gravity: 0,
  }));
}

export function spawnOwParticle(
  state: OpenWorldSimState,
  x: number,
  y: number,
  vx: number,
  vy: number,
  size: number,
  color: string,
  maxLife: number,
  gravity = 220,
): void {
  const p = state.particles[state.particleCursor];
  state.particleCursor = (state.particleCursor + 1) % state.particles.length;
  p.active = true;
  p.x = x;
  p.y = y;
  p.vx = vx;
  p.vy = vy;
  p.size = size;
  p.color = color;
  p.life = maxLife;
  p.maxLife = maxLife;
  p.gravity = gravity;
}

export function addOwFloatingText(
  state: OpenWorldSimState,
  x: number,
  y: number,
  text: string,
  color: string,
): void {
  if (state.floatingTexts.length > 26) state.floatingTexts.shift();
  state.floatingTexts.push({ active: true, x, y, vy: -46, text, color, life: 1.05, maxLife: 1.05 });
}

function showToast(state: OpenWorldSimState, text: string, duration = 2.8): void {
  state.toastText = text;
  state.toastTimer = duration;
}

function commitSave(state: OpenWorldSimState, nextSave: SaveData): void {
  state.save = nextSave;
  state.callbacks.onSaveChanged?.(nextSave);
}

function computePlayerMaxStats(save: SaveData): { maxHp: number; maxMana: number; defensePct: number; speedMult: number } {
  const ow = save.openWorld ?? createDefaultOpenWorldSave();
  const armorLvl = ow.armorLevels[ow.equippedArmor] ?? 1;
  const armor = getArmorStats(ow.equippedArmor, armorLvl);
  const maxHp = 110 + (save.playerLevel - 1) * 10 + save.upgrades.vitality_core * 20 + armor.bonusHp;
  const maxMana = 100 + save.skillTree.energy_conduit * 15 + armor.bonusMana;
  return {
    maxHp,
    maxMana,
    defensePct: armor.defense,
    speedMult: 1 + armor.bonusSpeedPct / 100,
  };
}

function buildRuntimeEnemies(
  spawns: OpenWorldZoneDef['enemies'],
  ow: OpenWorldSaveState,
  isNight: boolean,
  isDungeon: boolean,
): RuntimeOwEnemy[] {
  const out: RuntimeOwEnemy[] = [];
  for (const s of spawns) {
    if (s.nightOnly && !isNight) continue;
    if (!isDungeon && s.isBoss && ow.defeatedRegionBosses.includes(s.id)) continue;
    const isLarge = Boolean(s.isBoss || s.isMiniBoss);
    out.push({
      id: s.id,
      kind: s.kind,
      name: s.name ?? s.kind,
      bossTitle: s.bossTitle,
      bossKind: s.bossKind,
      x: s.x,
      y: s.y,
      w: s.isBoss ? 68 : s.isMiniBoss ? 52 : 34,
      h: s.isBoss ? 84 : s.isMiniBoss ? 64 : 46,
      vx: 0,
      vy: 0,
      facing: -1,
      homeX: s.x,
      homeY: s.y,
      patrolRange: s.patrolRange,
      hp: s.hp,
      maxHp: s.hp,
      damage: s.damage,
      weakness: s.weakness,
      nightOnly: Boolean(s.nightOnly),
      isBoss: Boolean(s.isBoss),
      isMiniBoss: Boolean(s.isMiniBoss),
      dropMaterialId: s.dropMaterialId,
      xpReward: s.xpReward,
      coinReward: s.coinReward,
      phase: 1,
      attackCooldown: 1.0,
      aiTimer: 0,
      hurtTimer: 0,
      staggerTimer: 0,
      chillTimer: 0,
      dead: false,
    });
  }
  return out;
}

export function createOpenWorldSimulation(
  save: SaveData,
  callbacks: OpenWorldCallbacks = {},
  options?: { zoneId?: string; dungeonId?: string | null; spawnSide?: 'left' | 'right' | 'shrine' },
): OpenWorldSimState {
  const ow = save.openWorld ?? createDefaultOpenWorldSave();
  const zoneId = options?.zoneId ?? ow.currentZoneId ?? 'df_whispering_glade';
  const zone = ZONE_BY_ID[zoneId] ?? ZONE_BY_ID.df_whispering_glade;
  const dungeon = options?.dungeonId ? DUNGEON_BY_ID[options.dungeonId] ?? null : null;

  const stats = computePlayerMaxStats(save);
  const dayNight = getDayNightState(ow.worldTimeSec);

  const activePlatformsSrc = dungeon ? dungeon.platforms : zone.platforms;
  const activeChestsSrc = dungeon ? dungeon.chests : zone.chests;
  const activeEnemiesSrc = dungeon ? dungeon.enemies : zone.enemies;

  const spawnPos = dungeon
    ? dungeon.spawn
    : options?.spawnSide === 'right'
      ? zone.spawnRight
      : options?.spawnSide === 'shrine' && zone.shrineSpawn
        ? zone.shrineSpawn
        : zone.spawnLeft;

  const player: RuntimeOwPlayer = {
    x: spawnPos.x,
    y: spawnPos.y,
    w: 28,
    h: 44,
    vx: 0,
    vy: 0,
    facing: options?.spawnSide === 'right' ? -1 : 1,
    onGround: false,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    airJumpsLeft: 1,
    hp: stats.maxHp,
    maxHp: stats.maxHp,
    mana: stats.maxMana,
    maxMana: stats.maxMana,
    dashTimer: 0,
    dashCooldown: 0,
    invulnTimer: 0.4,
    attackTimer: 0,
    attackCooldown: 0,
    attackKind: 'none',
    comboStep: 0,
    comboWindow: 0,
    comboCount: 0,
    comboResetTimer: 0,
    spellCooldown: 0,
    attackHitIds: new Set(),
    mountedId: dungeon ? null : ow.activeMount,
    buffKind: null,
    buffTimer: 0,
    animTime: 0,
  };

  const state: OpenWorldSimState = {
    save,
    zone,
    dungeon,
    width: dungeon ? dungeon.width : zone.width,
    height: dungeon ? dungeon.height : zone.height,
    platforms: activePlatformsSrc.map((p) => ({
      x: p.x,
      y: p.y,
      w: p.w,
      h: p.h,
      baseX: p.x,
      baseY: p.y,
      kind: p.kind,
      moveDx: p.moveDx ?? 0,
      moveDy: p.moveDy ?? 0,
      moveSpeed: p.moveSpeed ?? 1.5,
      movePhase: 0,
      secretId: p.secretId,
      revealed: false,
    })),
    enemies: buildRuntimeEnemies(activeEnemiesSrc, ow, dayNight.isNight, Boolean(dungeon)),
    chests: activeChestsSrc.map((c) => ({
      ...c,
      opened: ow.openedChests.includes(c.id),
    })),
    projectiles: [],
    player,
    npcs: dungeon ? [] : OPEN_WORLD_NPCS.filter((n) => n.zoneId === zone.id),
    particles: createParticlePool(
      save.particleDensity === 'low' || save.graphicsQuality === 'low'
        ? 'low'
        : save.particleDensity === 'medium' || save.graphicsQuality === 'medium'
          ? 'medium'
          : 'high',
    ),
    particleCursor: 0,
    floatingTexts: [],
    events: [],
    cameraX: Math.max(0, spawnPos.x - 400),
    cameraY: 0,
    elapsedTime: 0,
    hitstopTimer: 0,
    trauma: 0,
    lightningFlash: 0,
    lightningTimer: 5,
    activeWorldEvent: null,
    nextEventTimer: dungeon ? 9999 : 42,
    rescueTarget: null,
    toastText: null,
    toastTimer: 0,
    zoneBanner: {
      title: dungeon ? dungeon.name : zone.name,
      subtitle: dungeon ? dungeon.subtitle : zone.subtitle,
      timer: 3.2,
      maxTimer: 3.2,
    },
    nightSpawned: dayNight.isNight,
    dungeonExitReady: false,
    callbacks,
  };

  return state;
}

export function transitionToZone(
  state: OpenWorldSimState,
  targetRegionId: RegionId,
  targetZoneId: string,
  spawnSide: 'left' | 'right' | 'shrine' = 'left',
): { transitioned: boolean; reason?: string } {
  const ow = state.save.openWorld ?? createDefaultOpenWorldSave();
  if (!ow.unlockedRegions.includes(targetRegionId)) {
    const reg = REGION_BY_ID[targetRegionId];
    showToast(state, `Locked: ${reg.unlockRequirementLabel}`);
    return { transitioned: false, reason: reg.unlockRequirementLabel };
  }
  const targetZone = ZONE_BY_ID[targetZoneId];
  if (!targetZone) return { transitioned: false, reason: 'Unknown zone' };

  const wasNew = !ow.discoveredZones.includes(targetZoneId);
  let nextOw: OpenWorldSaveState = {
    ...ow,
    currentRegionId: targetRegionId,
    currentZoneId: targetZoneId,
    discoveredZones: wasNew ? [...ow.discoveredZones, targetZoneId] : ow.discoveredZones,
    explorationXp: ow.explorationXp + (wasNew ? 45 : 0),
  };

  const qRes = advanceQuestObjectives(nextOw, OPEN_WORLD_QUESTS, 'visit_zone', targetZoneId, 1);
  nextOw = qRes.nextOw;

  const nextSave: SaveData = {
    ...state.save,
    xp: state.save.xp + (wasNew ? 45 : 0),
    openWorld: nextOw,
    lastSavedAt: new Date().toISOString(),
  };

  const prevHpRatio = state.player.hp / Math.max(1, state.player.maxHp);
  const prevManaRatio = state.player.mana / Math.max(1, state.player.maxMana);
  const nextSim = createOpenWorldSimulation(nextSave, state.callbacks, {
    zoneId: targetZoneId,
    dungeonId: null,
    spawnSide,
  });

  Object.assign(state, nextSim);
  state.player.hp = Math.max(25, Math.round(state.player.maxHp * prevHpRatio));
  state.player.mana = Math.round(state.player.maxMana * prevManaRatio);
  state.events.push({ type: 'zone_transition' });
  if (wasNew) {
    showToast(state, `Discovered ${targetZone.name}! +45 Exploration XP`);
  }
  commitSave(state, nextSave);
  return { transitioned: true };
}

export function enterDungeon(state: OpenWorldSimState, dungeonId: string): boolean {
  const dungeon = DUNGEON_BY_ID[dungeonId];
  if (!dungeon) return false;
  const nextSim = createOpenWorldSimulation(state.save, state.callbacks, {
    zoneId: state.zone.id,
    dungeonId,
  });
  Object.assign(state, nextSim);
  state.events.push({ type: 'zone_transition' });
  showToast(state, `Entered Dungeon: ${dungeon.name}`);
  return true;
}

export function exitDungeonToOverworld(state: OpenWorldSimState): void {
  const returnZoneId = state.dungeon?.entranceZoneId ?? state.zone.id;
  const nextSim = createOpenWorldSimulation(state.save, state.callbacks, {
    zoneId: returnZoneId,
    dungeonId: null,
    spawnSide: 'shrine',
  });
  Object.assign(state, nextSim);
  state.events.push({ type: 'zone_transition' });
}

export function fastTravelToShrine(
  state: OpenWorldSimState,
  shrineId: string,
): { success: boolean; reason?: string } {
  const ow = state.save.openWorld ?? createDefaultOpenWorldSave();
  const entry = SHRINE_REGISTRY.find((s) => s.shrineId === shrineId);
  if (!entry) return { success: false, reason: 'Unknown shrine' };
  if (!ow.unlockedRegions.includes(entry.regionId)) {
    return { success: false, reason: 'Region locked' };
  }
  if (!ow.discoveredShrines.includes(shrineId)) {
    return { success: false, reason: 'Shrine not yet discovered' };
  }
  const res = transitionToZone(state, entry.regionId, entry.zoneId, 'shrine');
  if (res.transitioned) {
    state.player.hp = state.player.maxHp;
    state.player.mana = state.player.maxMana;
    showToast(state, `Fast Traveled to ${entry.name}`);
    return { success: true };
  }
  return { success: false, reason: res.reason };
}

export function spawnRandomWorldEvent(state: OpenWorldSimState, forcedKind?: WorldEventKind): ActiveWorldEvent | null {
  if (state.dungeon || state.activeWorldEvent) return null;
  const kinds: WorldEventKind[] = [
    'shadow_invasion',
    'traveling_merchant',
    'treasure_discovery',
    'monster_ambush',
    'ancient_guardian',
    'rescue_mission',
  ];
  const kind = forcedKind ?? kinds[Math.floor(Math.random() * kinds.length)];
  const regOrder = REGION_BY_ID[state.zone.regionId].order;
  const scaleHp = 80 + regOrder * 45;
  const scaleDmg = 14 + regOrder * 5;
  const baseMat =
    regOrder === 1
      ? 'forest_herb'
      : regOrder === 2
        ? 'iron_ore'
        : regOrder === 3
          ? 'crystal_shard'
          : regOrder === 4
            ? 'frost_core'
            : 'void_ember';

  const px = Math.max(420, Math.min(state.width - 420, state.player.x + 280 * state.player.facing));

  const defs: Record<WorldEventKind, { title: string; hindiTitle: string; desc: string; target: number; dur: number }> = {
    shadow_invasion: {
      title: 'Shadow Invasion!',
      hindiTitle: 'छाया आक्रमण!',
      desc: 'Defeat the 2 Shadow Invaders breaching this zone!',
      target: 2,
      dur: 65,
    },
    traveling_merchant: {
      title: 'Wandering Relic Caravan',
      hindiTitle: 'भ्रमणशील व्यापारी काफिला',
      desc: 'Claim the caravan bonus supply crate before it departs!',
      target: 1,
      dur: 55,
    },
    treasure_discovery: {
      title: 'Hidden Treasure Discovery!',
      hindiTitle: 'गुप्त खजाने की खोज!',
      desc: 'A shimmering shadow chest appeared nearby—open it in time!',
      target: 1,
      dur: 60,
    },
    monster_ambush: {
      title: 'Monster Ambush!',
      hindiTitle: 'राक्षसों का घात हमला!',
      desc: 'Survive and defeat the ambush raiders!',
      target: 2,
      dur: 60,
    },
    ancient_guardian: {
      title: 'Ancient Guardian Awakening',
      hindiTitle: 'प्राचीन रक्षक का जागरण',
      desc: 'Vanquish the awakened Ancient Guardian for rare gems!',
      target: 1,
      dur: 75,
    },
    rescue_mission: {
      title: 'Villager Rescue Mission',
      hindiTitle: 'ग्रामीण बचाव अभियान',
      desc: 'Reach the trapped traveler and press E to rescue them!',
      target: 1,
      dur: 65,
    },
  };

  const d = defs[kind];
  const ev: ActiveWorldEvent = {
    id: `ev_${Date.now()}_${kind}`,
    kind,
    title: d.title,
    hindiTitle: d.hindiTitle,
    description: d.desc,
    zoneId: state.zone.id,
    regionId: state.zone.regionId,
    remainingSec: d.dur,
    durationSec: d.dur,
    progress: 0,
    target: d.target,
    completed: false,
    rewardCoins: 65 + regOrder * 25,
    rewardXp: 70 + regOrder * 25,
    rewardItemId: baseMat,
  };

  state.activeWorldEvent = ev;
  showToast(state, `World Event: ${ev.title}`, 3.5);

  if (kind === 'shadow_invasion' || kind === 'monster_ambush') {
    for (let i = 0; i < 2; i++) {
      state.enemies.push({
        id: `${ev.id}_mob_${i}`,
        kind: i === 0 ? 'hunter' : 'assassin',
        name: kind === 'shadow_invasion' ? 'Void Invader' : 'Ambush Raider',
        x: Math.max(240, Math.min(state.width - 240, px + (i === 0 ? -70 : 90))),
        y: 525,
        w: 34,
        h: 46,
        vx: 0,
        vy: 0,
        facing: -1,
        homeX: px,
        homeY: 525,
        patrolRange: 260,
        hp: scaleHp,
        maxHp: scaleHp,
        damage: scaleDmg,
        weakness: i === 0 ? 'fire' : 'shadow',
        nightOnly: false,
        isBoss: false,
        isMiniBoss: false,
        isEventMob: true,
        dropMaterialId: baseMat,
        xpReward: 32,
        coinReward: 20,
        phase: 1,
        attackCooldown: 1.0,
        aiTimer: 0,
        hurtTimer: 0,
        staggerTimer: 0,
        chillTimer: 0,
        dead: false,
      });
    }
  } else if (kind === 'ancient_guardian') {
    state.enemies.push({
      id: `${ev.id}_guardian`,
      kind: 'elite',
      name: 'Ancient Guardian',
      bossTitle: 'Awakened World Event Guardian',
      x: px,
      y: 510,
      w: 54,
      h: 66,
      vx: 0,
      vy: 0,
      facing: -1,
      homeX: px,
      homeY: 510,
      patrolRange: 300,
      hp: Math.round(scaleHp * 2.1),
      maxHp: Math.round(scaleHp * 2.1),
      damage: Math.round(scaleDmg * 1.25),
      weakness: 'crystal',
      nightOnly: false,
      isBoss: false,
      isMiniBoss: true,
      isEventMob: true,
      dropMaterialId: 'lunar_opal',
      xpReward: 90,
      coinReward: 65,
      phase: 1,
      attackCooldown: 1.2,
      aiTimer: 0,
      hurtTimer: 0,
      staggerTimer: 0,
      chillTimer: 0,
      dead: false,
    });
  } else if (kind === 'treasure_discovery' || kind === 'traveling_merchant') {
    state.chests.push({
      id: `${ev.id}_chest`,
      x: px,
      y: 540,
      rarity: 'rare',
      coins: 55 + regOrder * 20,
      gems: 1,
      items: { [baseMat]: 2, health_potion: 1 },
      opened: false,
      isEventChest: true,
    });
  } else if (kind === 'rescue_mission') {
    state.rescueTarget = { x: px, y: 525, rescued: false, active: true };
  }

  return ev;
}

function advanceActiveWorldEvent(state: OpenWorldSimState, delta = 1): void {
  const ev = state.activeWorldEvent;
  if (!ev || ev.completed) return;
  ev.progress = Math.min(ev.target, ev.progress + delta);
  if (ev.progress >= ev.target) {
    ev.completed = true;
    let ow = state.save.openWorld ?? createDefaultOpenWorldSave();
    ow = addInventoryItems(ow, { [ev.rewardItemId]: 2 });
    ow = {
      ...ow,
      explorationXp: ow.explorationXp + ev.rewardXp,
      worldEventsCompleted: ow.worldEventsCompleted + 1,
    };
    const qRes = advanceQuestObjectives(ow, OPEN_WORLD_QUESTS, 'complete_event', ev.kind, 1);
    ow = qRes.nextOw;
    const nextSave: SaveData = {
      ...state.save,
      totalCoins: state.save.totalCoins + ev.rewardCoins,
      totalGems: state.save.totalGems + 1,
      xp: state.save.xp + ev.rewardXp,
      openWorld: ow,
      lastSavedAt: new Date().toISOString(),
    };
    commitSave(state, nextSave);
    state.events.push({ type: 'victory' });
    showToast(state, `Event Complete! +${ev.rewardCoins} Coins +${ev.rewardXp} XP`, 3.4);
    state.activeWorldEvent = null;
    state.rescueTarget = null;
    state.nextEventTimer = 65;
  }
}

export function refreshSimulationFromSave(state: OpenWorldSimState, nextSave: SaveData): void {
  state.save = nextSave;
  const stats = computePlayerMaxStats(nextSave);
  state.player.maxHp = stats.maxHp;
  state.player.maxMana = stats.maxMana;
  state.player.hp = Math.min(state.player.hp, stats.maxHp);
  state.player.mana = Math.min(state.player.mana, stats.maxMana);
  const ow = nextSave.openWorld ?? createDefaultOpenWorldSave();
  if (!state.dungeon && ow.activeMount && ow.unlockedMounts.includes(ow.activeMount)) {
    state.player.mountedId = ow.activeMount;
  } else if (!ow.activeMount) {
    state.player.mountedId = null;
  }
}

function rectsOverlap(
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

function applyDamageToEnemy(
  state: OpenWorldSimState,
  enemy: RuntimeOwEnemy,
  rawDamage: number,
  element: DamageElement,
  knockDir: number,
  isFinisher = false,
): void {
  if (enemy.dead) return;
  const isWeak = enemy.weakness === element;
  const dmg = Math.max(
    1,
    Math.round(rawDamage * (isWeak ? 1.45 : 1) * (state.player.buffKind === 'attack_boost' ? 1.35 : 1)),
  );
  enemy.hp = Math.max(0, enemy.hp - dmg);
  enemy.hurtTimer = 0.22;
  enemy.vx = knockDir * (enemy.isBoss ? 140 : 260);
  enemy.vy = enemy.isBoss ? -80 : -150;
  if (isWeak || isFinisher) {
    enemy.staggerTimer = Math.max(enemy.staggerTimer, isFinisher ? 0.9 : 0.45);
  }
  if (element === 'frost') {
    enemy.chillTimer = 3.5;
  }

  state.player.comboCount += 1;
  state.player.comboResetTimer = 2.6;
  state.trauma = Math.min(1, state.trauma + (isFinisher ? 0.55 : isWeak ? 0.28 : 0.16));
  state.hitstopTimer = Math.max(state.hitstopTimer, isFinisher ? 0.08 : isWeak ? 0.045 : 0.025);

  const label = isFinisher ? `EXECUTE! -${dmg}` : isWeak ? `WEAK! -${dmg}` : `-${dmg}`;
  addOwFloatingText(
    state,
    enemy.x + enemy.w * 0.5,
    enemy.y - 8,
    label,
    isFinisher ? '#F43F5E' : isWeak ? '#FDE047' : '#FFFFFF',
  );
  state.events.push({ type: isFinisher ? 'finisher_strike' : isWeak ? 'enemy_crit' : 'enemy_hit' });
  if (state.player.comboCount >= 2) {
    state.events.push({
      type: 'weapon_combo_hit',
      intensity: Math.min(1, (state.player.comboCount - 2) / 7),
    });
  }
  if (state.player.comboCount >= 3 && state.player.comboCount % 3 === 0) {
    state.events.push({
      type: 'weapon_combo_milestone',
      intensity: Math.min(1, state.player.comboCount / 9),
    });
  }

  for (let i = 0; i < (isFinisher ? 16 : 7); i++) {
    spawnOwParticle(
      state,
      enemy.x + enemy.w * 0.5,
      enemy.y + enemy.h * 0.45,
      (Math.random() - 0.5) * 260 + knockDir * 90,
      -80 - Math.random() * 160,
      isFinisher ? 5 : 3.5,
      isWeak ? '#FDE047' : '#F43F5E',
      0.42,
      360,
    );
  }

  // Boss phase transitions
  if (enemy.isBoss && enemy.hp > 0) {
    const ratio = enemy.hp / enemy.maxHp;
    if (ratio < 0.35 && enemy.phase < 3) {
      enemy.phase = 3;
      showToast(state, `${enemy.name} enters Phase III!`);
      state.events.push({ type: 'boss_roar' });
    } else if (ratio < 0.7 && enemy.phase < 2) {
      enemy.phase = 2;
      showToast(state, `${enemy.name} enters Phase II!`);
      state.events.push({ type: 'boss_roar' });
    }
  }

  if (enemy.hp <= 0) {
    handleEnemyDefeated(state, enemy);
  }
}

function handleEnemyDefeated(state: OpenWorldSimState, enemy: RuntimeOwEnemy): void {
  enemy.dead = true;
  state.events.push({ type: enemy.isBoss ? 'boss_defeat' : 'enemy_ko' });
  addOwFloatingText(
    state,
    enemy.x + enemy.w * 0.5,
    enemy.y - 24,
    `+${enemy.xpReward} XP  +${enemy.coinReward}c`,
    '#34D399',
  );

  let ow = state.save.openWorld ?? createDefaultOpenWorldSave();
  ow = addInventoryItems(ow, { [enemy.dropMaterialId]: 1 });
  ow = { ...ow, explorationXp: ow.explorationXp + enemy.xpReward };

  // Quest progression
  const q1 = advanceQuestObjectives(ow, OPEN_WORLD_QUESTS, 'kill_enemy', enemy.kind, 1);
  ow = q1.nextOw;
  if (enemy.nightOnly) {
    const qn = advanceQuestObjectives(ow, OPEN_WORLD_QUESTS, 'kill_night_enemy', enemy.kind, 1);
    ow = qn.nextOw;
  }
  if (enemy.isBoss) {
    const qb = advanceQuestObjectives(ow, OPEN_WORLD_QUESTS, 'defeat_boss', enemy.id, 1);
    ow = qb.nextOw;
  }

  // World event progress
  if (enemy.isEventMob) {
    advanceActiveWorldEvent(state, 1);
  }

  let bonusGems = enemy.isBoss ? 3 : enemy.isMiniBoss ? 1 : 0;
  let endingToTrigger: EndingId | null = null;
  let clearedDungeon: DungeonDef | null = null;

  // Region Boss Unlock Chain
  if (!state.dungeon && enemy.isBoss) {
    if (!ow.defeatedRegionBosses.includes(enemy.id)) {
      ow = { ...ow, defeatedRegionBosses: [...ow.defeatedRegionBosses, enemy.id] };
    }
    const unlockMap: Record<string, RegionId> = {
      boss_sylvan_dread_lord: 'abandoned_kingdom',
      boss_hollow_regent: 'underground_empire',
      boss_abyssal_warden: 'haunted_mountains',
      boss_frostpeak_revenant: 'shadow_realm',
    };
    const nextReg = unlockMap[enemy.id];
    if (nextReg && !ow.unlockedRegions.includes(nextReg)) {
      ow = { ...ow, unlockedRegions: [...ow.unlockedRegions, nextReg] };
      showToast(state, `Region Unlocked: ${REGION_BY_ID[nextReg].name}!`, 4);
    }
    if (enemy.id === 'boss_shadow_king') {
      ow = { ...ow, shadowKingDefeated: true };
      const ending = evaluateStoryEnding(ow);
      if (!ow.unlockedEndings.includes(ending)) {
        ow = { ...ow, unlockedEndings: [...ow.unlockedEndings, ending] };
      }
      endingToTrigger = ending;
    }
  }

  // Dungeon Final Boss Clear!
  if (state.dungeon && enemy.isBoss) {
    state.dungeonExitReady = true;
    clearedDungeon = state.dungeon;
    if (!ow.clearedDungeons.includes(state.dungeon.id)) {
      ow = { ...ow, clearedDungeons: [...ow.clearedDungeons, state.dungeon.id] };
    }
    ow = addInventoryItems(ow, state.dungeon.rewardItems);
    const qd = advanceQuestObjectives(ow, OPEN_WORLD_QUESTS, 'clear_dungeon', state.dungeon.id, 1);
    ow = qd.nextOw;
    bonusGems += state.dungeon.rewardGems;
    showToast(state, `Dungeon Cleared: ${state.dungeon.name}!`, 4);
  }

  // Player XP & Level-up
  let xp = state.save.xp + enemy.xpReward;
  let playerLevel = state.save.playerLevel;
  let bonusCoins = 0;
  while (xp >= 100 + (playerLevel - 1) * 55) {
    xp -= 100 + (playerLevel - 1) * 55;
    playerLevel += 1;
    bonusCoins += 20;
    showToast(state, `Level Up! Lv.${playerLevel}`);
  }

  const nextSave: SaveData = {
    ...state.save,
    xp,
    playerLevel,
    totalCoins: state.save.totalCoins + enemy.coinReward + bonusCoins,
    totalGems: state.save.totalGems + bonusGems,
    stats: {
      ...state.save.stats,
      enemiesDefeated: state.save.stats.enemiesDefeated + 1,
    },
    openWorld: ow,
    lastSavedAt: new Date().toISOString(),
  };

  commitSave(state, nextSave);
  if (clearedDungeon) state.callbacks.onDungeonCleared?.(clearedDungeon);
  if (endingToTrigger) state.callbacks.onEndingTriggered?.(endingToTrigger);
}

function findFinisherTarget(state: OpenWorldSimState): RuntimeOwEnemy | null {
  const p = state.player;
  const px = p.x + p.w * 0.5;
  const py = p.y + p.h * 0.5;
  for (const e of state.enemies) {
    if (e.dead) continue;
    const lowEnough = e.hp / e.maxHp <= 0.35 || e.staggerTimer > 0.1;
    if (!lowEnough) continue;
    const dx = e.x + e.w * 0.5 - px;
    const dy = e.y + e.h * 0.5 - py;
    if (Math.hypot(dx, dy) <= 130) return e;
  }
  return null;
}

export function stepOpenWorldSimulation(
  state: OpenWorldSimState,
  input: OpenWorldInput,
  rawDt: number,
): void {
  const dt = Math.min(rawDt, 0.05);
  state.events = [];
  state.elapsedTime += dt;

  // Timers
  if (state.toastTimer > 0) {
    state.toastTimer = Math.max(0, state.toastTimer - dt);
    if (state.toastTimer === 0) state.toastText = null;
  }
  if (state.zoneBanner) {
    state.zoneBanner.timer -= dt;
    if (state.zoneBanner.timer <= 0) state.zoneBanner = null;
  }
  if (state.trauma > 0) state.trauma = Math.max(0, state.trauma - dt * 1.8);
  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return;
  }

  // Advance Day/Night clock (in open world)
  const ow = state.save.openWorld ?? createDefaultOpenWorldSave();
  if (!state.dungeon) {
    ow.worldTimeSec = (ow.worldTimeSec + dt) % DAY_CYCLE_DURATION_SEC;
    const dn = getDayNightState(ow.worldTimeSec);
    if (dn.isNight && !state.nightSpawned) {
      state.nightSpawned = true;
      // Spawn night-only enemies dynamically
      const nightSpawns = state.zone.enemies.filter((e) => e.nightOnly);
      for (const ns of nightSpawns) {
        if (!state.enemies.some((ex) => ex.id === ns.id && !ex.dead)) {
          state.enemies.push(...buildRuntimeEnemies([ns], ow, true, false));
        }
      }
      showToast(state, 'Night falls — Nocturnal monsters & Night NPCs emerge!');
    } else if (!dn.isNight && state.nightSpawned) {
      state.nightSpawned = false;
      state.enemies = state.enemies.filter((e) => !e.nightOnly);
    }

    // Random World Event ticker
    if (state.activeWorldEvent) {
      state.activeWorldEvent.remainingSec -= dt;
      if (state.activeWorldEvent.remainingSec <= 0) {
        showToast(state, `World Event expired: ${state.activeWorldEvent.title}`);
        state.enemies = state.enemies.filter((e) => !e.isEventMob);
        state.chests = state.chests.filter((c) => !c.isEventChest);
        state.rescueTarget = null;
        state.activeWorldEvent = null;
        state.nextEventTimer = 55;
      }
    } else {
      state.nextEventTimer -= dt;
      if (state.nextEventTimer <= 0) {
        spawnRandomWorldEvent(state);
      }
    }
  }

  // Storm lightning flash
  const weather = state.dungeon ? state.dungeon.weather : state.zone.weather;
  if (weather === 'storm') {
    state.lightningTimer -= dt;
    if (state.lightningTimer <= 0) {
      state.lightningFlash = 0.7;
      state.lightningTimer = 6 + Math.random() * 6;
      state.events.push({ type: 'thunder' });
    }
    if (state.lightningFlash > 0) state.lightningFlash = Math.max(0, state.lightningFlash - dt * 2.4);
  }

  const p = state.player;
  p.animTime += dt;
  const stats = computePlayerMaxStats(state.save);

  // Passive mana regen
  p.mana = Math.min(p.maxMana, p.mana + dt * 7.5);
  if (p.dashCooldown > 0) p.dashCooldown = Math.max(0, p.dashCooldown - dt);
  if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
  if (p.attackCooldown > 0) p.attackCooldown = Math.max(0, p.attackCooldown - dt);
  if (p.attackTimer > 0) {
    p.attackTimer = Math.max(0, p.attackTimer - dt);
    if (p.attackTimer === 0) p.attackKind = 'none';
  }
  if (p.comboWindow > 0) {
    p.comboWindow = Math.max(0, p.comboWindow - dt);
    if (p.comboWindow === 0) p.comboStep = 0;
  }
  if (p.comboResetTimer > 0) {
    p.comboResetTimer = Math.max(0, p.comboResetTimer - dt);
    if (p.comboResetTimer === 0) p.comboCount = 0;
  }
  if (p.spellCooldown > 0) p.spellCooldown = Math.max(0, p.spellCooldown - dt);
  if (p.buffTimer > 0) {
    p.buffTimer = Math.max(0, p.buffTimer - dt);
    if (p.buffTimer === 0) p.buffKind = null;
  }

  // ---- QUICK ACTIONS: WEAPON SWITCH, SPELL CYCLE, MOUNT, POTIONS ----
  if (input.weaponCyclePressed && state.save.ownedWeapons.length > 1) {
    const idx = state.save.ownedWeapons.indexOf(state.save.equippedWeapon);
    const nextWeapon = state.save.ownedWeapons[(idx + 1) % state.save.ownedWeapons.length];
    commitSave(state, { ...state.save, equippedWeapon: nextWeapon });
    showToast(state, `Weapon: ${WEAPON_BY_ID[nextWeapon].name}`, 1.8);
    state.events.push({ type: 'sword_swing' });
  }

  if (input.spellCyclePressed && ow.unlockedSpells.length > 1) {
    const idx = ow.unlockedSpells.indexOf(ow.equippedSpell);
    const nextSpell = ow.unlockedSpells[(idx + 1) % ow.unlockedSpells.length];
    commitSave(state, { ...state.save, openWorld: { ...ow, equippedSpell: nextSpell } });
    showToast(state, `Spell: ${MAGIC_BY_ID[nextSpell].name}`, 1.8);
  }

  if (input.mountPressed) {
    if (state.dungeon) {
      showToast(state, 'Mounts cannot be summoned inside Dungeons');
    } else if (ow.unlockedMounts.length === 0) {
      showToast(state, 'Unlock a Mount via Ranger Kael in Lantern Village!');
    } else if (p.mountedId) {
      p.mountedId = null;
      commitSave(state, { ...state.save, openWorld: { ...ow, activeMount: null } });
      showToast(state, 'Dismounted');
    } else {
      const mountToUse = ow.unlockedMounts[ow.unlockedMounts.length - 1];
      p.mountedId = mountToUse;
      commitSave(state, { ...state.save, openWorld: { ...ow, activeMount: mountToUse } });
      state.events.push({ type: 'mount_summon' });
      showToast(state, `Mounted: ${mountToUse.replace('_', ' ').toUpperCase()}`);
    }
  }

  if (input.potionHpPressed) {
    const itemId = (ow.inventory.greater_health_potion ?? 0) > 0 ? 'greater_health_potion' : 'health_potion';
    const res = consumeInventoryItem(ow, itemId, 1);
    if (res.consumed) {
      const heal = ITEM_BY_ID[itemId].healHp ?? 55;
      p.hp = Math.min(p.maxHp, p.hp + heal);
      commitSave(state, { ...state.save, openWorld: res.nextOw });
      addOwFloatingText(state, p.x + 14, p.y - 10, `+${heal} HP`, '#34D399');
      state.events.push({ type: 'potion_drink' });
    }
  }

  if (input.potionManaPressed) {
    const res = consumeInventoryItem(ow, 'energy_potion', 1);
    if (res.consumed) {
      p.mana = Math.min(p.maxMana, p.mana + 65);
      commitSave(state, { ...state.save, openWorld: res.nextOw });
      addOwFloatingText(state, p.x + 14, p.y - 10, '+65 MANA', '#38BDF8');
      state.events.push({ type: 'potion_drink' });
    }
  }

  if (input.potionBuffPressed) {
    const buffId = (ow.inventory.shadow_ward_draught ?? 0) > 0 ? 'shadow_ward_draught' : 'lantern_elixir';
    const res = consumeInventoryItem(ow, buffId, 1);
    if (res.consumed) {
      const def = ITEM_BY_ID[buffId];
      p.buffKind = def.buffKind ?? 'attack_boost';
      p.buffTimer = def.buffDurationSec ?? 25;
      commitSave(state, { ...state.save, openWorld: res.nextOw });
      showToast(state, `${def.name} Active!`);
      state.events.push({ type: 'potion_drink' });
    }
  }

  // ---- MOVING PLATFORMS ----
  for (const plat of state.platforms) {
    if (plat.kind === 'moving') {
      plat.movePhase += dt * plat.moveSpeed;
      const s = Math.sin(plat.movePhase);
      plat.x = plat.baseX + plat.moveDx * s;
      plat.y = plat.baseY + plat.moveDy * s;
    }
  }

  // ---- PLAYER MOVEMENT + MOUNT PHYSICS ----
  const mountBonus = p.mountedId ? getMountStats(p.mountedId, ow.mountLevels[p.mountedId] ?? 1) : null;
  const moveSpeed = 315 * stats.speedMult * (mountBonus ? 1 + mountBonus.speedBonusPct / 100 : 1);
  const jumpVelocity = -585 * (mountBonus ? 1 + mountBonus.jumpBonusPct / 100 : 1);

  if (input.dashPressed && p.dashCooldown <= 0) {
    p.dashTimer = 0.17;
    p.dashCooldown = 1.25 * (mountBonus ? mountBonus.dashCooldownMult : 1);
    p.invulnTimer = Math.max(p.invulnTimer, 0.25);
    p.vx = p.facing * 720;
    p.vy = 0;
    state.events.push({ type: 'dash' });
    for (let i = 0; i < 6; i++) {
      spawnOwParticle(state, p.x + 14, p.y + 22, -p.facing * (80 + Math.random() * 140), (Math.random() - 0.5) * 60, 4, '#38BDF8', 0.28, 0);
    }
  }

  if (p.dashTimer > 0) {
    p.dashTimer = Math.max(0, p.dashTimer - dt);
  } else {
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (dir !== 0) {
      p.facing = dir as 1 | -1;
      p.vx += (dir * moveSpeed - p.vx) * Math.min(1, dt * (p.onGround ? 18 : 11));
    } else {
      p.vx *= Math.pow(0.001, dt);
      if (Math.abs(p.vx) < 6) p.vx = 0;
    }
    p.vy = Math.min(PHYSICS.maxFallSpeed, p.vy + PHYSICS.gravity * dt);
  }

  if (input.jumpPressed) p.jumpBufferTimer = 0.13;
  else if (p.jumpBufferTimer > 0) p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);

  if (p.onGround) {
    p.coyoteTimer = 0.12;
    p.airJumpsLeft = 1;
  } else if (p.coyoteTimer > 0) {
    p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
  }

  if (p.jumpBufferTimer > 0) {
    if (p.coyoteTimer > 0) {
      p.vy = jumpVelocity;
      p.onGround = false;
      p.coyoteTimer = 0;
      p.jumpBufferTimer = 0;
      state.events.push({
        type: 'jump',
        pitch: computeJumpPitchMultiplier(Math.abs(p.vx), PHYSICS.runSpeed, p.comboCount),
      });
    } else if (p.airJumpsLeft > 0) {
      p.vy = jumpVelocity * 0.92;
      p.airJumpsLeft -= 1;
      p.jumpBufferTimer = 0;
      state.events.push({
        type: 'double_jump',
        pitch: computeJumpPitchMultiplier(Math.abs(p.vx), PHYSICS.runSpeed, p.comboCount),
      });
    }
  }

  // Integrate & resolve platforms
  const prevBottom = p.y + p.h;
  p.x = Math.max(12, Math.min(state.width - p.w - 12, p.x + p.vx * dt));
  p.y += p.vy * dt;
  p.onGround = false;

  for (const plat of state.platforms) {
    if (plat.kind === 'secret_wall') {
      if (rectsOverlap(p.x, p.y, p.w, p.h, plat.x, plat.y, plat.w, plat.h) && !plat.revealed) {
        plat.revealed = true;
        showToast(state, 'Secret Passage Discovered!');
        state.events.push({ type: 'secret' });
      }
      continue;
    }
    const horiz = p.x + p.w > plat.x + 2 && p.x < plat.x + plat.w - 2;
    if (!horiz) continue;
    if (plat.kind === 'oneway' || plat.kind === 'moving') {
      if (p.vy >= 0 && prevBottom <= plat.y + 12 && p.y + p.h >= plat.y && !input.down) {
        p.y = plat.y - p.h;
        p.vy = 0;
        p.onGround = true;
      }
    } else if (plat.kind === 'solid') {
      if (rectsOverlap(p.x, p.y, p.w, p.h, plat.x, plat.y, plat.w, plat.h)) {
        if (p.vy >= 0 && prevBottom <= plat.y + 18) {
          p.y = plat.y - p.h;
          p.vy = 0;
          p.onGround = true;
        }
      }
    }
  }

  // Fall safety respawn
  if (p.y > state.height + 60) {
    const safe = state.dungeon ? state.dungeon.spawn : state.zone.spawnLeft;
    p.x = safe.x;
    p.y = safe.y;
    p.vx = 0;
    p.vy = 0;
    p.hp = Math.max(15, p.hp - 18);
    state.events.push({ type: 'hurt' });
  }

  // ---- COMBAT: SWORD COMBO, HEAVY, MAGIC, FINISHER ----
  const weaponId = state.save.equippedWeapon;
  const weaponLevel = state.save.weaponLevels[weaponId] ?? 1;
  const baseWeaponDmg = getEffectiveWeaponDamage(weaponId, weaponLevel);
  const weaponElem = getWeaponElement(weaponId);

  if (input.finisherPressed) {
    const target = findFinisherTarget(state);
    if (target) {
      p.x = target.x - p.facing * 26;
      p.attackKind = 'finisher';
      p.attackTimer = 0.28;
      p.invulnTimer = Math.max(p.invulnTimer, 0.45);
      applyDamageToEnemy(state, target, Math.round(baseWeaponDmg * 2.8), weaponElem, p.facing, true);
    }
  }

  if ((input.attackPressed || input.heavyPressed) && p.attackCooldown <= 0) {
    const isHeavy = input.heavyPressed;
    p.attackHitIds.clear();
    if (isHeavy) {
      p.attackKind = 'heavy';
      p.attackTimer = 0.26;
      p.attackCooldown = 0.48;
      state.events.push({ type: 'heavy_swing' });
    } else {
      p.comboStep = (p.comboStep % 3) + 1;
      p.comboWindow = 0.65;
      p.attackKind = p.comboStep === 1 ? 'light1' : p.comboStep === 2 ? 'light2' : 'light3';
      p.attackTimer = 0.18;
      p.attackCooldown = 0.24;
      state.events.push({ type: 'sword_swing' });
    }
  }

  if (p.attackTimer > 0 && p.attackKind !== 'none' && p.attackKind !== 'finisher') {
    const reach = p.attackKind === 'heavy' ? 88 : 68;
    const hitX = p.facing === 1 ? p.x + p.w - 4 : p.x - reach + 4;
    const hitY = p.y - 8;
    const hitH = p.h + 16;
    const dmgMult = p.attackKind === 'heavy' ? 1.55 : p.attackKind === 'light3' ? 1.3 : 1.0;
    const elem: DamageElement = p.attackKind === 'heavy' ? 'armor_break' : weaponElem;

    for (const e of state.enemies) {
      if (e.dead || p.attackHitIds.has(e.id)) continue;
      if (rectsOverlap(hitX, hitY, reach, hitH, e.x, e.y, e.w, e.h)) {
        p.attackHitIds.add(e.id);
        applyDamageToEnemy(state, e, Math.round(baseWeaponDmg * dmgMult), elem, p.facing);
      }
    }
  }

  // Magic Ability Casting
  if (input.magicPressed && p.spellCooldown <= 0) {
    const spell = MAGIC_BY_ID[ow.equippedSpell] ?? MAGIC_BY_ID.shadow_bolt;
    if (p.mana >= spell.manaCost) {
      p.mana -= spell.manaCost;
      p.spellCooldown = spell.cooldownSec;
      state.events.push({ type: 'magic_cast' });
      const spellPower = ow.equippedArmor === 'abyssal_crystal_aegis' ? 1.15 : 1.0;
      const dmg = Math.round((spell.baseDamage + state.save.playerLevel * 4) * spellPower);

      if (spell.id === 'frost_nova') {
        // Radial burst around player
        for (const e of state.enemies) {
          if (e.dead) continue;
          const dist = Math.hypot(e.x + e.w * 0.5 - (p.x + p.w * 0.5), e.y - p.y);
          if (dist <= 200) {
            applyDamageToEnemy(state, e, dmg, 'frost', e.x >= p.x ? 1 : -1);
          }
        }
        for (let i = 0; i < 16; i++) {
          const ang = (i / 16) * Math.PI * 2;
          spawnOwParticle(state, p.x + 14, p.y + 22, Math.cos(ang) * 220, Math.sin(ang) * 180, 4.5, '#38BDF8', 0.45, 0);
        }
      } else if (spell.id === 'shadow_bolt') {
        for (let b = 0; b < 2; b++) {
          state.projectiles.push({
            id: `mp_${Date.now()}_${b}`,
            fromPlayer: true,
            x: p.x + (p.facing === 1 ? p.w : 0),
            y: p.y + 16 + b * 10,
            vx: p.facing * (540 + b * 60),
            vy: (b - 0.5) * 22,
            radius: 8,
            damage: Math.round(dmg * 0.65),
            element: 'shadow',
            color: spell.color,
            life: 1.4,
          });
        }
      } else {
        // Solar Flame Burst with lifesteal
        state.projectiles.push({
          id: `mp_flame_${Date.now()}`,
          fromPlayer: true,
          x: p.x + (p.facing === 1 ? p.w : 0),
          y: p.y + 20,
          vx: p.facing * 460,
          vy: 0,
          radius: 13,
          damage: dmg,
          element: 'fire',
          color: spell.color,
          life: 1.5,
          lifesteal: 18,
        });
      }
    } else {
      showToast(state, 'Not enough Mana!', 1.4);
    }
  }

  // ---- HAZARDS ----
  const hazards = state.dungeon ? state.dungeon.hazards : state.zone.hazards;
  for (const hz of hazards) {
    if (p.invulnTimer <= 0 && rectsOverlap(p.x + 4, p.y + 4, p.w - 8, p.h - 6, hz.x, hz.y, hz.w, hz.h)) {
      const dmg = Math.max(6, Math.round(16 * (1 - stats.defensePct / 100)));
      p.hp = Math.max(0, p.hp - dmg);
      p.invulnTimer = 0.9;
      p.vy = -340;
      state.events.push({ type: 'hurt' });
      addOwFloatingText(state, p.x + 14, p.y - 8, `-${dmg}`, '#FB7185');
    }
  }

  // ---- ENEMY AI & BOSS PATTERNS ----
  for (const e of state.enemies) {
    if (e.dead) continue;
    if (e.hurtTimer > 0) e.hurtTimer = Math.max(0, e.hurtTimer - dt);
    if (e.staggerTimer > 0) e.staggerTimer = Math.max(0, e.staggerTimer - dt);
    if (e.chillTimer > 0) e.chillTimer = Math.max(0, e.chillTimer - dt);
    if (e.attackCooldown > 0) e.attackCooldown = Math.max(0, e.attackCooldown - dt);

    const speedScale = e.chillTimer > 0 ? 0.55 : e.isBoss ? 1 + (e.phase - 1) * 0.18 : 1;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const dist = Math.hypot(dx, dy);

    if (e.staggerTimer <= 0) {
      if (dist < (e.isBoss ? 520 : 340)) {
        e.facing = dx >= 0 ? 1 : -1;
        if (e.kind === 'archer' || e.isBoss) {
          // Approach or fire projectile
          if (Math.abs(dx) > (e.isBoss ? 110 : 210)) {
            e.vx = e.facing * (e.isBoss ? 155 : 105) * speedScale;
          } else {
            e.vx *= 0.85;
          }
          if (e.attackCooldown <= 0 && dist < 440) {
            e.attackCooldown = e.isBoss ? Math.max(1.1, 2.2 - e.phase * 0.35) : 2.2;
            const shots = e.isBoss && e.phase >= 2 ? 3 : 1;
            for (let s = 0; s < shots; s++) {
              const spread = (s - (shots - 1) / 2) * 0.24;
              const ang = Math.atan2(dy, dx) + spread;
              state.projectiles.push({
                id: `ep_${e.id}_${Date.now()}_${s}`,
                fromPlayer: false,
                x: e.x + e.w * 0.5,
                y: e.y + e.h * 0.4,
                vx: Math.cos(ang) * 320,
                vy: Math.sin(ang) * 320,
                radius: e.isBoss ? 9 : 6,
                damage: e.damage,
                element: 'shadow',
                color: e.isBoss ? '#F43F5E' : '#C084FC',
                life: 2.3,
              });
            }
            state.events.push({ type: 'sentinel_fire' });
          }
        } else if (e.kind === 'flier') {
          e.vx = e.facing * 145 * speedScale;
          e.y = e.homeY + Math.sin(state.elapsedTime * 3 + e.homeX) * 44;
        } else {
          e.vx = e.facing * (e.kind === 'assassin' ? 195 : 135) * speedScale;
        }
      } else {
        // Patrol
        e.aiTimer += dt;
        const offset = Math.sin(e.aiTimer * 1.1) * e.patrolRange * 0.5;
        const targetX = e.homeX + offset;
        e.vx = Math.max(-95, Math.min(95, (targetX - e.x) * 2.2));
        if (Math.abs(e.vx) > 8) e.facing = e.vx > 0 ? 1 : -1;
      }
    } else {
      e.vx *= 0.85;
    }

    e.x = Math.max(24, Math.min(state.width - e.w - 24, e.x + e.vx * dt));
    if (e.kind !== 'flier') {
      e.vy = Math.min(600, e.vy + PHYSICS.gravity * dt);
      e.y += e.vy * dt;
      for (const plat of state.platforms) {
        if (plat.kind === 'secret_wall') continue;
        if (e.x + e.w > plat.x && e.x < plat.x + plat.w && e.vy >= 0 && e.y + e.h >= plat.y && e.y + e.h <= plat.y + 28) {
          e.y = plat.y - e.h;
          e.vy = 0;
        }
      }
    }

    // Contact damage to player
    if (p.invulnTimer <= 0 && rectsOverlap(p.x + 4, p.y + 4, p.w - 8, p.h - 6, e.x + 4, e.y + 4, e.w - 8, e.h - 6)) {
      const defBonus = p.buffKind === 'defense_boost' ? 25 : 0;
      const totalDef = Math.min(78, stats.defensePct + defBonus);
      const dmg = Math.max(4, Math.round(e.damage * (1 - totalDef / 100)));
      p.hp = Math.max(0, p.hp - dmg);
      p.invulnTimer = 0.85;
      p.vx = (p.x >= e.x ? 1 : -1) * 240;
      p.vy = -210;
      state.trauma = Math.min(1, state.trauma + 0.25);
      state.events.push({ type: 'hurt' });
      addOwFloatingText(state, p.x + 14, p.y - 10, `-${dmg}`, '#FB7185');
    }
  }

  // ---- PROJECTILES ----
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const proj = state.projectiles[i];
    proj.x += proj.vx * dt;
    proj.y += proj.vy * dt;
    proj.life -= dt;
    let remove = proj.life <= 0 || proj.x < 0 || proj.x > state.width;

    if (!remove && proj.fromPlayer) {
      for (const e of state.enemies) {
        if (e.dead) continue;
        if (rectsOverlap(proj.x - proj.radius, proj.y - proj.radius, proj.radius * 2, proj.radius * 2, e.x, e.y, e.w, e.h)) {
          applyDamageToEnemy(state, e, proj.damage, proj.element, proj.vx >= 0 ? 1 : -1);
          if (proj.lifesteal) {
            p.hp = Math.min(p.maxHp, p.hp + proj.lifesteal);
            addOwFloatingText(state, p.x + 14, p.y - 12, `+${proj.lifesteal} HP`, '#34D399');
          }
          remove = true;
          break;
        }
      }
    } else if (!remove && !proj.fromPlayer && p.invulnTimer <= 0) {
      if (rectsOverlap(proj.x - proj.radius, proj.y - proj.radius, proj.radius * 2, proj.radius * 2, p.x, p.y, p.w, p.h)) {
        const totalDef = Math.min(78, stats.defensePct + (p.buffKind === 'defense_boost' ? 25 : 0));
        const dmg = Math.max(4, Math.round(proj.damage * (1 - totalDef / 100)));
        p.hp = Math.max(0, p.hp - dmg);
        p.invulnTimer = 0.75;
        state.events.push({ type: 'hurt' });
        addOwFloatingText(state, p.x + 14, p.y - 10, `-${dmg}`, '#FB7185');
        remove = true;
      }
    }
    if (remove) state.projectiles.splice(i, 1);
  }

  // Player defeat recovery -> Respawn at last Shrine safely (never loses save!)
  if (p.hp <= 0) {
    p.hp = p.maxHp;
    p.mana = p.maxMana;
    p.invulnTimer = 1.6;
    if (state.dungeon) {
      exitDungeonToOverworld(state);
      showToast(state, 'Retreated from Dungeon — Restored at Shrine');
    } else {
      const safe = state.zone.shrineSpawn ?? state.zone.spawnLeft;
      p.x = safe.x;
      p.y = safe.y;
      p.vx = 0;
      p.vy = 0;
      showToast(state, 'Restored at Sanctuary Shrine');
    }
    state.events.push({ type: 'checkpoint' });
  }

  // ---- HIDDEN LOCATIONS DISCOVERY ----
  if (!state.dungeon) {
    for (const hid of state.zone.hiddenLocations) {
      if (ow.discoveredHiddenLocations.includes(hid.id)) continue;
      if (Math.hypot(p.x - hid.x, p.y - hid.y) <= hid.radius) {
        let nextOw: OpenWorldSaveState = {
          ...ow,
          discoveredHiddenLocations: [...ow.discoveredHiddenLocations, hid.id],
          explorationXp: ow.explorationXp + hid.xpReward,
        };
        if (hid.collectibleId) {
          nextOw = addInventoryItems(nextOw, { [hid.collectibleId]: 1 });
        }
        const qRes = advanceQuestObjectives(nextOw, OPEN_WORLD_QUESTS, 'discover_secret', hid.id, 1);
        nextOw = qRes.nextOw;
        commitSave(state, { ...state.save, xp: state.save.xp + hid.xpReward, openWorld: nextOw });
        state.events.push({ type: 'memory_found' });
        showToast(state, `Hidden Location: ${hid.name}! +${hid.xpReward} XP`, 3.5);
      }
    }
  }

  // ---- INTERACTION (E / TAP) & SEAMLESS ZONE PORTALS ----
  const px = p.x + p.w * 0.5;
  const py = p.y + p.h * 0.5;

  // Seamless walk-through for left/right open-world edge portals
  if (!state.dungeon) {
    for (const portal of state.zone.portals) {
      if (portal.kind === 'zone_left' && p.x <= 46 && portal.targetRegionId && portal.targetZoneId) {
        transitionToZone(state, portal.targetRegionId, portal.targetZoneId, portal.targetSpawnSide ?? 'right');
        return;
      }
      if (portal.kind === 'zone_right' && p.x + p.w >= state.width - 46 && portal.targetRegionId && portal.targetZoneId) {
        const res = transitionToZone(state, portal.targetRegionId, portal.targetZoneId, portal.targetSpawnSide ?? 'left');
        if (!res.transitioned) p.x = state.width - p.w - 64;
        return;
      }
    }
  }

  if (input.interactPressed) {
    handleInteractAction(state, px, py);
  }

  // ---- PARTICLES, FLOATING TEXTS & CAMERA ----
  for (const part of state.particles) {
    if (!part.active) continue;
    part.life -= dt;
    if (part.life <= 0) {
      part.active = false;
      continue;
    }
    part.x += part.vx * dt;
    part.y += part.vy * dt;
    part.vy += part.gravity * dt;
  }
  for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
    const ft = state.floatingTexts[i];
    ft.y += ft.vy * dt;
    ft.life -= dt;
    if (ft.life <= 0) state.floatingTexts.splice(i, 1);
  }

  const targetCamX = Math.max(0, Math.min(state.width - 1100, p.x - 460 + p.facing * 70));
  state.cameraX += (targetCamX - state.cameraX) * Math.min(1, dt * 8);
}

function handleInteractAction(state: OpenWorldSimState, px: number, py: number): void {
  const ow = state.save.openWorld ?? createDefaultOpenWorldSave();
  const dn = getDayNightState(ow.worldTimeSec);

  // 1. Rescue mission target
  if (state.rescueTarget?.active && !state.rescueTarget.rescued) {
    if (Math.hypot(px - state.rescueTarget.x, py - state.rescueTarget.y) <= 85) {
      state.rescueTarget.rescued = true;
      advanceActiveWorldEvent(state, 1);
      return;
    }
  }

  // 2. NPCs
  for (const npc of state.npcs) {
    if (npc.nightOnly && !dn.isNight) continue;
    if (Math.hypot(px - npc.x, py - npc.y) <= 82) {
      const qRes = advanceQuestObjectives(ow, OPEN_WORLD_QUESTS, 'talk_npc', npc.id, 1);
      if (qRes.updatedQuestIds.length > 0) {
        commitSave(state, { ...state.save, openWorld: qRes.nextOw });
      }
      state.callbacks.onOpenNpc?.(npc);
      return;
    }
  }

  // 3. Puzzle Switches
  const switches = state.dungeon ? state.dungeon.puzzleSwitches : state.zone.puzzleSwitches;
  for (const sw of switches) {
    if (ow.solvedPuzzles.includes(sw.puzzleGroupId)) continue;
    if (Math.hypot(px - sw.x, py - sw.y) <= 78) {
      let nextOw: OpenWorldSaveState = {
        ...ow,
        solvedPuzzles: [...ow.solvedPuzzles, sw.puzzleGroupId],
        explorationXp: ow.explorationXp + 40,
      };
      const qRes = advanceQuestObjectives(nextOw, OPEN_WORLD_QUESTS, 'solve_puzzle', sw.puzzleGroupId, 1);
      nextOw = qRes.nextOw;
      commitSave(state, { ...state.save, xp: state.save.xp + 40, openWorld: nextOw });
      state.events.push({ type: 'switch_activate' });
      showToast(state, `Puzzle Solved: ${sw.label}! Seal Unlocked!`);
      return;
    }
  }

  // 4. Treasure Chests
  for (const chest of state.chests) {
    if (chest.opened) continue;
    if (Math.hypot(px - chest.x, py - chest.y) <= 78) {
      if (chest.requiresPuzzleId && !ow.solvedPuzzles.includes(chest.requiresPuzzleId)) {
        showToast(state, 'Sealed! Activate the glowing Rune Switch first.');
        return;
      }
      if (chest.requiresKeyId && (ow.inventory[chest.requiresKeyId] ?? 0) <= 0) {
        const keyName = ITEM_BY_ID[chest.requiresKeyId]?.name ?? 'Key';
        showToast(state, `Requires ${keyName}`);
        return;
      }
      chest.opened = true;
      let nextOw = addInventoryItems(ow, chest.items);
      if (!chest.isEventChest) {
        nextOw = { ...nextOw, openedChests: [...nextOw.openedChests, chest.id] };
      }
      const qRes = advanceQuestObjectives(nextOw, OPEN_WORLD_QUESTS, 'open_chest', chest.id, 1);
      nextOw = qRes.nextOw;
      commitSave(state, {
        ...state.save,
        totalCoins: state.save.totalCoins + chest.coins,
        totalGems: state.save.totalGems + chest.gems,
        openWorld: nextOw,
      });
      state.events.push({ type: 'chest_open' });
      showToast(state, `Opened Chest! +${chest.coins} Coins${chest.gems ? ` +${chest.gems} Gems` : ''}`);
      if (chest.isEventChest) advanceActiveWorldEvent(state, 1);
      return;
    }
  }

  // 5. Shrines & Dungeon Entrances
  if (!state.dungeon) {
    for (const portal of state.zone.portals) {
      if (Math.hypot(px - portal.x, py - portal.y) > 85) continue;
      if (portal.kind === 'shrine' && portal.shrineId) {
        const isNew = !ow.discoveredShrines.includes(portal.shrineId);
        const nextOw: OpenWorldSaveState = {
          ...ow,
          lastShrineId: portal.shrineId,
          discoveredShrines: isNew ? [...ow.discoveredShrines, portal.shrineId] : ow.discoveredShrines,
          explorationXp: ow.explorationXp + (isNew ? 50 : 0),
        };
        state.player.hp = state.player.maxHp;
        state.player.mana = state.player.maxMana;
        commitSave(state, { ...state.save, openWorld: nextOw });
        state.events.push({ type: 'checkpoint' });
        showToast(state, isNew ? `Shrine Discovered & HP Restored!` : 'Rested at Shrine — Full HP & Mana');
        return;
      }
      if (portal.kind === 'dungeon_entrance' && portal.dungeonId) {
        enterDungeon(state, portal.dungeonId);
        return;
      }
    }
  } else if (state.dungeonExitReady && px > state.width - 360) {
    exitDungeonToOverworld(state);
  }
}

export function buildOpenWorldHudSnapshot(
  state: OpenWorldSimState,
  coopPlayersCount = 0,
): OpenWorldHudSnapshot {
  const ow = state.save.openWorld ?? createDefaultOpenWorldSave();
  const dn = getDayNightState(ow.worldTimeSec);
  const stats = computePlayerMaxStats(state.save);
  const p = state.player;
  const px = p.x + p.w * 0.5;
  const py = p.y + p.h * 0.5;

  let promptLabel: string | null = null;
  let promptKind: OpenWorldHudSnapshot['promptKind'] = null;

  const finisherTarget = findFinisherTarget(state);
  if (finisherTarget) {
    promptLabel = `Press V — Execute ${finisherTarget.name}!`;
    promptKind = 'finisher';
  } else if (state.rescueTarget?.active && !state.rescueTarget.rescued && Math.hypot(px - state.rescueTarget.x, py - state.rescueTarget.y) <= 85) {
    promptLabel = 'Press E — Rescue Trapped Traveler';
    promptKind = 'rescue';
  } else {
    for (const npc of state.npcs) {
      if (npc.nightOnly && !dn.isNight) continue;
      if (Math.hypot(px - npc.x, py - npc.y) <= 82) {
        promptLabel = `Press E — Talk to ${npc.name}`;
        promptKind = 'npc';
        break;
      }
    }
    if (!promptLabel) {
      const switches = state.dungeon ? state.dungeon.puzzleSwitches : state.zone.puzzleSwitches;
      for (const sw of switches) {
        if (!ow.solvedPuzzles.includes(sw.puzzleGroupId) && Math.hypot(px - sw.x, py - sw.y) <= 78) {
          promptLabel = `Press E — Activate ${sw.label}`;
          promptKind = 'puzzle';
          break;
        }
      }
    }
    if (!promptLabel) {
      for (const chest of state.chests) {
        if (!chest.opened && Math.hypot(px - chest.x, py - chest.y) <= 78) {
          promptLabel = 'Press E — Open Treasure Chest';
          promptKind = 'chest';
          break;
        }
      }
    }
    if (!promptLabel && !state.dungeon) {
      for (const portal of state.zone.portals) {
        if (Math.hypot(px - portal.x, py - portal.y) <= 85) {
          if (portal.kind === 'shrine') {
            promptLabel = `Press E — Attune ${portal.label}`;
            promptKind = 'shrine';
            break;
          }
          if (portal.kind === 'dungeon_entrance') {
            promptLabel = `Press E — Enter ${portal.label}`;
            promptKind = 'dungeon';
            break;
          }
        }
      }
    }
  }

  // Active boss bar (nearest living boss or mini-boss within 750px)
  let bossBar: OpenWorldHudSnapshot['bossBar'] = null;
  for (const e of state.enemies) {
    if (e.dead || (!e.isBoss && !e.isMiniBoss)) continue;
    if (Math.abs(e.x - p.x) <= 760) {
      bossBar = {
        name: e.name,
        title: e.bossTitle ?? (e.isMiniBoss ? 'Mini-Boss' : 'Region Boss'),
        hp: e.hp,
        maxHp: e.maxHp,
        phase: e.phase,
        isMiniBoss: e.isMiniBoss,
        accentColor: e.isMiniBoss ? '#F59E0B' : '#F43F5E',
      };
      break;
    }
  }

  const dungeonProgress = state.dungeon
    ? {
        miniBossDone: state.enemies.filter((e) => e.isMiniBoss).every((e) => e.dead),
        finalBossDone: state.enemies.filter((e) => e.isBoss).every((e) => e.dead),
        chestsOpened: state.chests.filter((c) => c.opened).length,
        totalChests: state.chests.length,
      }
    : null;

  const spell = MAGIC_BY_ID[ow.equippedSpell] ?? MAGIC_BY_ID.shadow_bolt;

  return {
    regionId: state.zone.regionId,
    regionName: REGION_BY_ID[state.zone.regionId].name,
    zoneId: state.zone.id,
    zoneName: state.zone.name,
    inDungeonId: state.dungeon?.id ?? null,
    inDungeonName: state.dungeon?.name ?? null,
    hp: Math.round(p.hp),
    maxHp: Math.round(p.maxHp),
    mana: Math.round(p.mana),
    maxMana: Math.round(p.maxMana),
    defensePct: stats.defensePct + (p.buffKind === 'defense_boost' ? 25 : 0),
    dayNight: dn,
    equippedWeapon: state.save.equippedWeapon,
    dashCooldown: p.dashCooldown,
    equippedSpell: ow.equippedSpell,
    spellCooldown: p.spellCooldown,
    spellMaxCooldown: spell.cooldownSec,
    mountedId: p.mountedId,
    canMount: !state.dungeon && ow.unlockedMounts.length > 0,
    mountAvailableId: ow.unlockedMounts[ow.unlockedMounts.length - 1] ?? null,
    comboCount: p.comboCount,
    activeBuffLabel:
      p.buffKind === 'attack_boost'
        ? `ATK +35% (${Math.ceil(p.buffTimer)}s)`
        : p.buffKind === 'defense_boost'
          ? `DEF +25% (${Math.ceil(p.buffTimer)}s)`
          : null,
    healthPotions: (ow.inventory.health_potion ?? 0) + (ow.inventory.greater_health_potion ?? 0),
    energyPotions: ow.inventory.energy_potion ?? 0,
    promptLabel,
    promptKind,
    canFinisher: Boolean(finisherTarget),
    bossBar,
    activeEvent: state.activeWorldEvent,
    toastText: state.toastText,
    zoneBanner: state.zoneBanner
      ? {
          title: state.zoneBanner.title,
          subtitle: state.zoneBanner.subtitle,
          alpha: Math.min(1, state.zoneBanner.timer / 0.8),
        }
      : null,
    dungeonProgress,
    coopPlayersCount,
  };
}

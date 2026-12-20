import { TILE, WORLDS } from './constants';
import type {
  CustomLevelDraft,
  CustomLevelEditorData,
  PvpArenaId,
} from './onlineTypes';
import type { BossKind, LevelDef, WeatherKind, WorldId } from './types';

export const EDITOR_GRID = 48;
export const CUSTOM_LEVEL_LIMITS = {
  minWidth: 1152,
  maxWidth: 3456,
  minHeight: 672,
  maxHeight: 960,
  maxPlatforms: 120,
  maxTraps: 80,
  maxEnemies: 40,
  maxJumpPads: 20,
  maxCoins: 60,
  maxGems: 10,
  maxKeys: 5,
  maxBreakables: 25,
} as const;

export const CUSTOM_LEVELS_STORAGE_KEY = 'shadow_trap_custom_levels_v1';

export function createBlankCustomLevel(
  title = 'Untitled Shadow Trial',
  worldId: WorldId = 'forest',
): CustomLevelDraft {
  const id = `custom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const floorY = 576;
  return {
    id,
    title,
    description: 'A custom SHADOW TRAP challenge built in the Level Creator.',
    difficulty: 'normal',
    playTested: false,
    updatedAt: new Date().toISOString(),
    editorData: {
      width: 1920,
      height: 720,
      worldId,
      weather: worldId === 'forest' ? 'rain' : worldId === 'shadow' ? 'ash' : 'clear',
      shadowDelay: 4.5,
      spawnX: 96,
      spawnY: floorY - 48,
      exitX: 1680,
      exitY: floorY - 84,
      platforms: [
        { id: 'p_start', x: 0, y: floorY, w: 480, h: 144, kind: 'solid' },
        { id: 'p_mid', x: 624, y: floorY - 48, w: 384, h: 192, kind: 'solid' },
        { id: 'p_move', x: 1104, y: floorY - 96, w: 144, h: 24, kind: 'moving', moveDx: 144, moveDy: 0, moveSpeed: 1.5 },
        { id: 'p_end', x: 1440, y: floorY, w: 480, h: 144, kind: 'solid' },
      ],
      traps: [{ id: 't_1', kind: 'spikes', x: 768, y: floorY - 68, w: 72, h: 20 }],
      enemies: [{ id: 'e_1', kind: 'hunter', x: 1536, y: floorY - 42, patrolRange: 140 }],
      jumpPads: [{ id: 'jp_1', x: 384, y: floorY - 14 }],
      coins: [
        { id: 'c_1', x: 528, y: floorY - 120 },
        { id: 'c_2', x: 804, y: floorY - 130 },
        { id: 'c_3', x: 1200, y: floorY - 160 },
      ],
      gems: [{ id: 'g_1', x: 1584, y: floorY - 120 }],
      keys: [],
      breakables: [{ id: 'b_1', x: 240, y: floorY - 40 }],
    },
  };
}

export interface CustomLevelValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export function validateCustomLevel(
  title: string,
  data: CustomLevelEditorData,
): CustomLevelValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const cleanTitle = title.trim();
  if (cleanTitle.length < 3 || cleanTitle.length > 48) {
    errors.push('Level title must be between 3 and 48 characters.');
  }

  if (
    !Number.isFinite(data.width) ||
    data.width < CUSTOM_LEVEL_LIMITS.minWidth ||
    data.width > CUSTOM_LEVEL_LIMITS.maxWidth
  ) {
    errors.push('Level width is out of allowed bounds.');
  }
  if (
    !Number.isFinite(data.height) ||
    data.height < CUSTOM_LEVEL_LIMITS.minHeight ||
    data.height > CUSTOM_LEVEL_LIMITS.maxHeight
  ) {
    errors.push('Level height is out of allowed bounds.');
  }

  const solidPlatforms = data.platforms.filter((p) => p.kind === 'solid');
  if (solidPlatforms.length < 2) {
    errors.push('Place at least 2 solid platforms so the stage is playable.');
  }
  if (data.platforms.length > CUSTOM_LEVEL_LIMITS.maxPlatforms) {
    errors.push(`Maximum ${CUSTOM_LEVEL_LIMITS.maxPlatforms} platforms allowed.`);
  }
  if (data.traps.length > CUSTOM_LEVEL_LIMITS.maxTraps) {
    errors.push(`Maximum ${CUSTOM_LEVEL_LIMITS.maxTraps} traps allowed.`);
  }
  if (data.enemies.length > CUSTOM_LEVEL_LIMITS.maxEnemies) {
    errors.push(`Maximum ${CUSTOM_LEVEL_LIMITS.maxEnemies} enemies allowed.`);
  }
  if (data.coins.length > CUSTOM_LEVEL_LIMITS.maxCoins) {
    errors.push(`Maximum ${CUSTOM_LEVEL_LIMITS.maxCoins} coins allowed.`);
  }
  if (data.keys.length > CUSTOM_LEVEL_LIMITS.maxKeys) {
    errors.push(`Maximum ${CUSTOM_LEVEL_LIMITS.maxKeys} keys allowed.`);
  }

  // Spawn bounds & solid floor check below spawn
  if (data.spawnX < 16 || data.spawnX > data.width - 64 || data.spawnY < 16 || data.spawnY > data.height - 64) {
    errors.push('Player Spawn Point must be placed inside the playable arena.');
  }
  const hasFloorUnderSpawn = data.platforms.some(
    (p) =>
      data.spawnX + 16 >= p.x - 8 &&
      data.spawnX + 16 <= p.x + p.w + 8 &&
      p.y >= data.spawnY + 24 &&
      p.y <= data.spawnY + 240,
  );
  if (!hasFloorUnderSpawn) {
    errors.push('Place a platform underneath the Player Spawn Point.');
  }

  // Exit gate bounds & separation from spawn
  if (data.exitX < 16 || data.exitX > data.width - 72 || data.exitY < 16 || data.exitY > data.height - 84) {
    errors.push('Exit Gate must be placed inside the playable arena.');
  }
  const distSpawnExit = Math.hypot(data.exitX - data.spawnX, data.exitY - data.spawnY);
  if (distSpawnExit < 180) {
    errors.push('Exit Gate must be at least 180px away from the Player Spawn Point.');
  }

  // Spawn should not overlap a spike/trap directly
  const spawnOverlapTrap = data.traps.some(
    (t) =>
      data.spawnX < t.x + t.w + 16 &&
      data.spawnX + 32 > t.x - 16 &&
      data.spawnY < t.y + t.h + 16 &&
      data.spawnY + 48 > t.y - 16,
  );
  if (spawnOverlapTrap) {
    errors.push('Remove traps directly touching the Player Spawn Point.');
  }

  if (data.coins.length === 0) {
    warnings.push('Adding a few coins makes the stage more rewarding.');
  }
  if (data.enemies.length === 0 && data.traps.length === 0) {
    warnings.push('No traps or enemies placed yet.');
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

export function compileCustomLevelToLevelDef(
  draft: Pick<CustomLevelDraft, 'id' | 'title' | 'editorData'>,
): LevelDef {
  const d = draft.editorData;
  const world = WORLDS.find((w) => w.id === d.worldId) ?? WORLDS[0];

  return {
    number: 99,
    worldId: d.worldId,
    worldIndex: world.index,
    stageInWorld: 1,
    title: draft.title.trim() || 'Custom Level',
    archetype: 'custom_creator',
    weather: d.weather as WeatherKind,
    parTimeSec: Math.max(25, Math.round(d.width / 42)),
    width: d.width,
    height: d.height,
    spawnX: d.spawnX,
    spawnY: d.spawnY,
    shadowDelay: Math.max(2.5, Math.min(10, d.shadowDelay || 4.5)),
    platforms: d.platforms.map((p) => ({
      id: p.id,
      x: p.x,
      y: p.y,
      w: p.w,
      h: p.h,
      kind: p.kind,
      moveDx: p.kind === 'moving' ? p.moveDx ?? 140 : undefined,
      moveDy: p.kind === 'moving' ? p.moveDy ?? 0 : undefined,
      moveSpeed: p.kind === 'moving' ? p.moveSpeed ?? 1.5 : undefined,
    })),
    hiddenWalls: [],
    jumpPads: d.jumpPads.map((jp) => ({
      id: jp.id,
      x: jp.x,
      y: jp.y,
      w: 52,
      power: 820,
    })),
    breakables: d.breakables.map((b, i) => ({
      id: b.id,
      kind: i % 2 === 0 ? 'crate' : 'crystal',
      x: b.x,
      y: b.y,
      w: 36,
      h: 40,
      hp: 30,
      loot: i % 3 === 0 ? 'heart' : 'coins',
    })),
    switches: [],
    traps: d.traps.map((t) => ({
      id: t.id,
      kind: t.kind,
      x: t.x,
      y: t.y,
      w: t.w,
      h: t.h,
      period: t.kind === 'timed_spikes' ? 2.6 : undefined,
      moveDx: t.kind === 'sawblade' ? t.moveDx ?? 140 : undefined,
    })),
    enemies: d.enemies.map((e) => ({
      id: e.id,
      kind: e.kind,
      x: e.x,
      y: e.y,
      patrolMinX: Math.max(24, e.x - (e.patrolRange || 120)),
      patrolMaxX: Math.min(d.width - 48, e.x + (e.patrolRange || 120)),
      speed: 130,
    })),
    keys: d.keys.map((k) => ({ id: k.id, x: k.x, y: k.y })),
    coins: d.coins.map((c) => ({ id: c.id, x: c.x, y: c.y })),
    gems: d.gems.map((g) => ({ id: g.id, x: g.x, y: g.y })),
    checkpoints: [],
    exitGate: {
      x: d.exitX,
      y: d.exitY,
      w: 62,
      h: 84,
    },
  };
}

export interface PvpArenaMeta {
  id: PvpArenaId;
  name: string;
  hindiName: string;
  worldId: WorldId;
  weather: WeatherKind;
  description: string;
}

export const PVP_ARENAS: PvpArenaMeta[] = [
  {
    id: 'moonlit_ruin',
    name: 'Moonlit Ruin',
    hindiName: 'चाँदनी खंडहर',
    worldId: 'forest',
    weather: 'rain',
    description: 'Symmetrical forest temple platforms with dual launch pads and high-ground duels.',
  },
  {
    id: 'iron_foundry',
    name: 'Iron Foundry',
    hindiName: 'लौह भट्टी',
    worldId: 'city',
    weather: 'fog',
    description: 'Multi-tier industrial catwalks with moving steel bridges and tight corners.',
  },
  {
    id: 'eclipse_sanctum',
    name: 'Eclipse Sanctum',
    hindiName: 'ग्रहण गर्भगृह',
    worldId: 'shadow',
    weather: 'ash',
    description: 'Open shadow-rift colosseum with central shrine elevation and sudden-death edges.',
  },
];

export function buildPvpArenaLevel(arenaId: PvpArenaId): LevelDef {
  const meta = PVP_ARENAS.find((a) => a.id === arenaId) ?? PVP_ARENAS[0];
  const world = WORLDS.find((w) => w.id === meta.worldId) ?? WORLDS[0];
  const floorY = 600;
  const width = 1440;
  const height = 740;

  if (arenaId === 'iron_foundry') {
    return {
      number: 95,
      worldId: 'city',
      worldIndex: 1,
      stageInWorld: 1,
      title: meta.name,
      archetype: 'pvp_arena',
      weather: 'fog',
      width,
      height,
      spawnX: 200,
      spawnY: floorY - 48,
      shadowDelay: 999,
      platforms: [
        { id: 'p_floor', x: 48, y: floorY, w: width - 96, h: 140, kind: 'solid' },
        { id: 'p_wall_l', x: 0, y: 0, w: 48, h: height, kind: 'solid' },
        { id: 'p_wall_r', x: width - 48, y: 0, w: 48, h: height, kind: 'solid' },
        { id: 'p_l1', x: 160, y: 460, w: 260, h: 24, kind: 'solid' },
        { id: 'p_r1', x: width - 420, y: 460, w: 260, h: 24, kind: 'solid' },
        { id: 'p_mid', x: 560, y: 360, w: 320, h: 24, kind: 'solid' },
        { id: 'p_m1', x: 380, y: 260, w: 150, h: 22, kind: 'moving', moveDx: 220, moveDy: 0, moveSpeed: 1.4 },
      ],
      hiddenWalls: [],
      jumpPads: [
        { id: 'jp_l', x: 96, y: floorY - 14, w: 54, power: 820 },
        { id: 'jp_r', x: width - 150, y: floorY - 14, w: 54, power: 820 },
      ],
      breakables: [],
      switches: [],
      traps: [],
      enemies: [],
      keys: [],
      coins: [],
      gems: [],
      checkpoints: [],
      exitGate: { x: -400, y: -400, w: 48, h: 64 },
    };
  }

  if (arenaId === 'eclipse_sanctum') {
    return {
      number: 96,
      worldId: 'shadow',
      worldIndex: 4,
      stageInWorld: 1,
      title: meta.name,
      archetype: 'pvp_arena',
      weather: 'ash',
      width,
      height,
      spawnX: 220,
      spawnY: floorY - 48,
      shadowDelay: 999,
      platforms: [
        { id: 'p_floor', x: 48, y: floorY, w: width - 96, h: 140, kind: 'solid' },
        { id: 'p_wall_l', x: 0, y: 0, w: 48, h: height, kind: 'solid' },
        { id: 'p_wall_r', x: width - 48, y: 0, w: 48, h: height, kind: 'solid' },
        { id: 'p_center', x: 520, y: 468, w: 400, h: 26, kind: 'solid' },
        { id: 'p_top_l', x: 200, y: 340, w: 230, h: 22, kind: 'solid' },
        { id: 'p_top_r', x: width - 430, y: 340, w: 230, h: 22, kind: 'solid' },
        { id: 'p_crown', x: 600, y: 228, w: 240, h: 22, kind: 'solid' },
      ],
      hiddenWalls: [],
      jumpPads: [
        { id: 'jp_c1', x: 450, y: floorY - 14, w: 54, power: 860 },
        { id: 'jp_c2', x: width - 504, y: floorY - 14, w: 54, power: 860 },
      ],
      breakables: [],
      switches: [],
      traps: [],
      enemies: [],
      keys: [],
      coins: [],
      gems: [],
      checkpoints: [],
      exitGate: { x: -400, y: -400, w: 48, h: 64 },
    };
  }

  return {
    number: 94,
    worldId: world.id,
    worldIndex: world.index,
    stageInWorld: 1,
    title: meta.name,
    archetype: 'pvp_arena',
    weather: meta.weather,
    width,
    height,
    spawnX: 200,
    spawnY: floorY - 48,
    shadowDelay: 999,
    platforms: [
      { id: 'p_floor', x: 48, y: floorY, w: width - 96, h: 140, kind: 'solid' },
      { id: 'p_wall_l', x: 0, y: 0, w: 48, h: height, kind: 'solid' },
      { id: 'p_wall_r', x: width - 48, y: 0, w: 48, h: height, kind: 'solid' },
      { id: 'p_left', x: 180, y: 472, w: 240, h: 24, kind: 'solid' },
      { id: 'p_right', x: width - 420, y: 472, w: 240, h: 24, kind: 'solid' },
      { id: 'p_mid', x: 540, y: 356, w: 360, h: 24, kind: 'solid' },
      { id: 'p_high_l', x: 260, y: 256, w: 180, h: 22, kind: 'solid' },
      { id: 'p_high_r', x: width - 440, y: 256, w: 180, h: 22, kind: 'solid' },
    ],
    hiddenWalls: [],
    jumpPads: [
      { id: 'jp_1', x: 112, y: floorY - 14, w: 52, power: 830 },
      { id: 'jp_2', x: width - 164, y: floorY - 14, w: 52, power: 830 },
    ],
    breakables: [],
    switches: [],
    traps: [],
    enemies: [],
    keys: [],
    coins: [],
    gems: [],
    checkpoints: [],
    exitGate: { x: -400, y: -400, w: 48, h: 64 },
  };
}

export const RAID_BOSS_CATALOG: Array<{
  worldIndex: number;
  worldId: WorldId;
  bossKind: BossKind;
  name: string;
  title: string;
  accentColor: string;
  baseHp: number;
}> = [
  {
    worldIndex: 0,
    worldId: 'forest',
    bossKind: 'forest_warden',
    name: 'Thornbark Warden',
    title: 'Co-op Raid · Dark Forest',
    accentColor: '#34D399',
    baseHp: 420,
  },
  {
    worldIndex: 1,
    worldId: 'city',
    bossKind: 'clockwork_reaper',
    name: 'Clockwork Reaper',
    title: 'Co-op Raid · Abandoned City',
    accentColor: '#60A5FA',
    baseHp: 520,
  },
  {
    worldIndex: 2,
    worldId: 'underground',
    bossKind: 'abyss_golem',
    name: 'Abyss Golem',
    title: 'Co-op Raid · Underground',
    accentColor: '#F59E0B',
    baseHp: 620,
  },
  {
    worldIndex: 3,
    worldId: 'castle',
    bossKind: 'vampire_sovereign',
    name: 'Vampire Sovereign',
    title: 'Co-op Raid · Haunted Castle',
    accentColor: '#FB7185',
    baseHp: 740,
  },
  {
    worldIndex: 4,
    worldId: 'shadow',
    bossKind: 'ancient_architect',
    name: 'The Ancient Architect',
    title: 'Co-op Raid · Shadow World',
    accentColor: '#C084FC',
    baseHp: 900,
  },
];

export function buildBossRaidLevel(worldIndex: number): LevelDef {
  const entry = RAID_BOSS_CATALOG[Math.max(0, Math.min(RAID_BOSS_CATALOG.length - 1, worldIndex))];
  const floorY = 600;
  const width = 1536;
  const height = 740;
  return {
    number: 97,
    worldId: entry.worldId,
    worldIndex: entry.worldIndex,
    stageInWorld: 10,
    title: `Raid: ${entry.name}`,
    archetype: 'boss_raid',
    weather: entry.worldId === 'forest' ? 'rain' : entry.worldId === 'shadow' ? 'ash' : 'thunderstorm',
    width,
    height,
    spawnX: 200,
    spawnY: floorY - 48,
    shadowDelay: 999,
    platforms: [
      { id: 'p_floor', x: 48, y: floorY, w: width - 96, h: 140, kind: 'solid' },
      { id: 'p_wl', x: 0, y: 0, w: 48, h: height, kind: 'solid' },
      { id: 'p_wr', x: width - 48, y: 0, w: 48, h: height, kind: 'solid' },
      { id: 'p_l', x: 180, y: 460, w: 220, h: 24, kind: 'solid' },
      { id: 'p_m', x: 640, y: 380, w: 256, h: 24, kind: 'solid' },
      { id: 'p_r', x: width - 400, y: 460, w: 220, h: 24, kind: 'solid' },
    ],
    hiddenWalls: [],
    jumpPads: [
      { id: 'jp_raid_l', x: 108, y: floorY - 14, w: 52, power: 840 },
      { id: 'jp_raid_r', x: width - 160, y: floorY - 14, w: 52, power: 840 },
    ],
    breakables: [],
    switches: [],
    traps: [],
    enemies: [],
    keys: [],
    coins: [],
    gems: [],
    checkpoints: [],
    exitGate: { x: -400, y: -400, w: TILE, h: 64 },
  };
}

export interface UndoRedoState<T> {
  past: T[];
  present: T;
  future: T[];
  maxSteps: number;
}

export function createUndoRedo<T>(initial: T, maxSteps = 50): UndoRedoState<T> {
  return { past: [], present: initial, future: [], maxSteps };
}

export function pushUndoState<T>(history: UndoRedoState<T>, next: T): UndoRedoState<T> {
  const past = [...history.past, history.present];
  if (past.length > history.maxSteps) past.shift();
  return { ...history, past, present: next, future: [] };
}

export function undoState<T>(history: UndoRedoState<T>): UndoRedoState<T> {
  if (history.past.length === 0) return history;
  const prev = history.past[history.past.length - 1];
  return {
    ...history,
    past: history.past.slice(0, -1),
    present: prev,
    future: [history.present, ...history.future].slice(0, history.maxSteps),
  };
}

export function redoState<T>(history: UndoRedoState<T>): UndoRedoState<T> {
  if (history.future.length === 0) return history;
  const next = history.future[0];
  return {
    ...history,
    past: [...history.past, history.present].slice(-history.maxSteps),
    present: next,
    future: history.future.slice(1),
  };
}

export function loadLocalCustomLevels(): CustomLevelDraft[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(CUSTOM_LEVELS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalCustomLevels(levels: CustomLevelDraft[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(CUSTOM_LEVELS_STORAGE_KEY, JSON.stringify(levels.slice(0, 30)));
  } catch {
    // ignore storage quota
  }
}

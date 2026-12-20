import type {
  DynamicEnvShiftState,
  FakeExitDef,
  GameEventType,
  InputState,
  InvisibleObstacle,
  LevelDef,
  MovingShadowObstacle,
  ReversingPlatform,
  SimulationState,
  SpecialChallengeDef,
  SpecialChallengeId,
  SpecialChallengeRuntimeState,
  TemporaryCheckpoint,
  TrapBossHazard,
  TrapBossSeal,
  TrapBossState,
} from './types';

export interface SpecialChallengeCallbacks {
  spawnParticles: (
    sim: SimulationState,
    x: number,
    y: number,
    count: number,
    color: string,
    speedMin: number,
    speedMax: number,
    gravity?: number,
    sizeMin?: number,
    sizeMax?: number,
  ) => void;
  spawnShockwave: (
    sim: SimulationState,
    x: number,
    y: number,
    maxRadius: number,
    color: string,
    life?: number,
  ) => void;
  spawnFloatingText: (
    sim: SimulationState,
    x: number,
    y: number,
    text: string,
    color: string,
  ) => void;
  pushEvent: (sim: SimulationState, type: GameEventType, intensity?: number) => void;
  addTrauma: (sim: SimulationState, amount: number) => void;
  triggerPlayerHit: (sim: SimulationState, reason: string) => void;
}

export interface WalkableSpecialFloor {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  kind: 'reversing' | 'invisible';
  id: string;
}

const GROUND_Y = 624;
const LEVEL_HEIGHT = 768;

// ============================================================================
// 9 CURATED SPECIAL CHALLENGE LEVELS & BOSS-STYLE TRAP ENCOUNTERS
// Ordered progressively from Tier I -> Tier IV
// ============================================================================

export const SPECIAL_CHALLENGES: SpecialChallengeDef[] = [
  // 5 SPECIAL CHALLENGE LEVELS
  {
    id: 'sp_survival_clock',
    category: 'special_level',
    tier: 1,
    title: 'Countdown Crucible',
    hindiTitle: 'समय की कसौटी',
    subtitle: 'Survive 26s of escalating rhythmic traps until the sanctuary gate opens.',
    worldId: 'forest',
    mechanicsSummary: 'Time Survival · Moving Shadows · Temporary Checkpoint',
    survivalTargetSec: 26,
    rewardCoins: 85,
    rewardGems: 3,
  },
  {
    id: 'sp_limited_platforms',
    category: 'special_level',
    tier: 2,
    title: 'Shattered Abyss',
    hindiTitle: 'टूटा पाताल',
    subtitle: 'Minimal safe footholds bridged by reversing and vanishing ledges.',
    worldId: 'city',
    mechanicsSummary: 'Limited Platforms · Reversing Bridges · Temp Checkpoint',
    rewardCoins: 100,
    rewardGems: 3,
  },
  {
    id: 'sp_invisible_labyrinth',
    category: 'special_level',
    tier: 2,
    title: 'Phantom Labyrinth',
    hindiTitle: 'अदृश्य भूलभुलैया',
    subtitle: 'Read rhythmic sonar pulses to cross unseen ledges and hidden spike blocks.',
    worldId: 'underground',
    mechanicsSummary: 'Invisible Obstacles · Sonar Echo · Proximity Traps',
    rewardCoins: 115,
    rewardGems: 4,
  },
  {
    id: 'sp_shifting_world',
    category: 'special_level',
    tier: 3,
    title: 'Living Cataclysm',
    hindiTitle: 'बदलता प्रलय',
    subtitle: 'The arena shifts gravity and obstacle phases every 5.5 seconds.',
    worldId: 'castle',
    mechanicsSummary: 'Shifting World · Moving Shadows · Reversing Platforms',
    rewardCoins: 130,
    rewardGems: 4,
  },
  {
    id: 'sp_precision_jumps',
    category: 'special_level',
    tier: 3,
    title: 'Skyline Needle',
    hindiTitle: 'आकाश की सुई',
    subtitle: 'Pure precision jumps, reversing lifts, and a deceptive mirage gate.',
    worldId: 'shadow',
    mechanicsSummary: 'Precision Jumps · Temp Checkpoints · Fake Exit Twist',
    rewardCoins: 150,
    rewardGems: 5,
  },
  // 4 BOSS-STYLE TRAP ENCOUNTERS
  {
    id: 'boss_clockwork_reaper',
    category: 'boss_encounter',
    tier: 2,
    title: 'The Clockwork Reaper',
    hindiTitle: 'कालचक्र संहारक',
    subtitle: 'Observe laser sweeps and crusher barrages, then strike 3 Arena Seals.',
    worldId: 'city',
    mechanicsSummary: 'Pattern Boss · Laser Sweeps · Crusher Waves · 3 Seals',
    rewardCoins: 140,
    rewardGems: 5,
  },
  {
    id: 'boss_mirage_warden',
    category: 'boss_encounter',
    tier: 3,
    title: 'The Mirage Warden',
    hindiTitle: 'माया रक्षक',
    subtitle: 'Navigate closing shadow curtains, unseen ledges, and a false exit trap.',
    worldId: 'underground',
    mechanicsSummary: 'Pattern Boss · Shadow Curtains · Fake Exit · 3 Seals',
    rewardCoins: 165,
    rewardGems: 5,
  },
  {
    id: 'boss_obsidian_weaver',
    category: 'boss_encounter',
    tier: 3,
    title: 'The Obsidian Weaver',
    hindiTitle: 'पाषाण बुनकर',
    subtitle: 'Survive cross-grid beams and surging waves atop reversing platforms.',
    worldId: 'castle',
    mechanicsSummary: 'Pattern Boss · Cross-Grid Beams · Reversing Ledges · 3 Seals',
    rewardCoins: 190,
    rewardGems: 6,
  },
  {
    id: 'boss_eclipse_sovereign',
    category: 'boss_encounter',
    tier: 4,
    title: 'The Eclipse Sovereign',
    hindiTitle: 'ग्रहण सम्राट',
    subtitle: 'Master trial uniting shifting phases, moving shadows, temp checkpoints, and mirage exits.',
    worldId: 'shadow',
    mechanicsSummary: 'Master Pattern Boss · All Mechanics · Final Fake Exit',
    rewardCoins: 240,
    rewardGems: 8,
  },
];

export const SPECIAL_CHALLENGE_BY_ID: Record<SpecialChallengeId, SpecialChallengeDef> =
  SPECIAL_CHALLENGES.reduce(
    (acc, def) => {
      acc[def.id] = def;
      return acc;
    },
    {} as Record<SpecialChallengeId, SpecialChallengeDef>,
  );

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

// ============================================================================
// BESPOKE GEOMETRY BUILDERS FOR ALL 9 SPECIAL & BOSS CHALLENGE LEVELS
// ============================================================================

export function buildSpecialChallengeLevel(id: SpecialChallengeId): LevelDef {
  const meta = SPECIAL_CHALLENGE_BY_ID[id];

  switch (id) {
    case 'sp_survival_clock':
      return {
        number: 101,
        worldId: meta.worldId,
        worldIndex: 0,
        stageInWorld: 1,
        title: meta.title,
        archetype: 'special_survival_clock',
        weather: 'fog',
        parTimeSec: 34,
        width: 1280,
        height: LEVEL_HEIGHT,
        spawnX: 110,
        spawnY: GROUND_Y - 46,
        shadowDelay: 99, // Survival crucible focuses on pure trap observation & timing
        specialChallengeId: id,
        platforms: [
          { id: 'sp_g1', x: 0, y: GROUND_Y, w: 1280, h: 160, kind: 'solid' },
          { id: 'sp_l1', x: 180, y: 500, w: 170, h: 24, kind: 'solid' },
          { id: 'sp_l2', x: 540, y: 448, w: 200, h: 24, kind: 'solid' },
          { id: 'sp_l3', x: 920, y: 500, w: 170, h: 24, kind: 'solid' },
        ],
        hiddenWalls: [],
        jumpPads: [
          { id: 'jp_sc1', x: 380, y: GROUND_Y - 14, w: 46, power: -780 },
          { id: 'jp_sc2', x: 840, y: GROUND_Y - 14, w: 46, power: -780 },
        ],
        traps: [
          { id: 't_sc1', kind: 'timed_spikes', x: 460, y: GROUND_Y - 20, w: 72, h: 20, period: 3.1, cycleOffset: 0 },
          { id: 't_sc2', kind: 'timed_spikes', x: 740, y: GROUND_Y - 20, w: 72, h: 20, period: 3.1, cycleOffset: 1.55 },
        ],
        enemies: [],
        keys: [],
        coins: [
          { id: 'c_sc1', x: 264, y: 454 },
          { id: 'c_sc2', x: 640, y: 400 },
          { id: 'c_sc3', x: 1004, y: 454 },
        ],
        gems: [{ id: 'g_sc1', x: 640, y: 364 }],
        checkpoints: [],
        exitGate: { x: 1140, y: GROUND_Y - 96, w: 68, h: 96 },
      };

    case 'sp_limited_platforms':
      return {
        number: 102,
        worldId: meta.worldId,
        worldIndex: 1,
        stageInWorld: 2,
        title: meta.title,
        archetype: 'special_limited_platforms',
        weather: 'rain',
        parTimeSec: 42,
        width: 2420,
        height: LEVEL_HEIGHT,
        spawnX: 88,
        spawnY: GROUND_Y - 46,
        shadowDelay: 4.5,
        specialChallengeId: id,
        platforms: [
          { id: 'lp_start', x: 0, y: GROUND_Y, w: 290, h: 160, kind: 'solid' },
          { id: 'lp_isl1', x: 540, y: 560, w: 120, h: 26, kind: 'solid' },
          { id: 'lp_isl2', x: 960, y: 500, w: 132, h: 26, kind: 'solid' },
          { id: 'lp_isl3', x: 1440, y: 540, w: 132, h: 26, kind: 'solid' },
          { id: 'lp_isl4', x: 1860, y: 484, w: 120, h: 26, kind: 'solid' },
          { id: 'lp_end', x: 2140, y: 516, w: 280, h: 260, kind: 'solid' },
        ],
        hiddenWalls: [],
        jumpPads: [{ id: 'jp_lp1', x: 1482, y: 540 - 14, w: 46, power: -780 }],
        traps: [
          { id: 't_lp1', kind: 'pendulum', x: 1260, y: 240, w: 24, h: 24, armLength: 175, swingAngle: 0.72, period: 2.8 },
        ],
        enemies: [],
        keys: [{ id: 'k_lp1', x: 1026, y: 446 }],
        coins: [
          { id: 'c_lp1', x: 600, y: 510 },
          { id: 'c_lp2', x: 1260, y: 452 },
          { id: 'c_lp3', x: 1920, y: 432 },
        ],
        gems: [{ id: 'g_lp1', x: 1920, y: 392 }],
        checkpoints: [{ id: 'cp_lp1', x: 1020, y: 500 }],
        exitGate: { x: 2290, y: 516 - 96, w: 68, h: 96 },
      };

    case 'sp_invisible_labyrinth':
      return {
        number: 103,
        worldId: meta.worldId,
        worldIndex: 2,
        stageInWorld: 3,
        title: meta.title,
        archetype: 'special_invisible_labyrinth',
        weather: 'fog',
        parTimeSec: 46,
        width: 2360,
        height: LEVEL_HEIGHT,
        spawnX: 90,
        spawnY: GROUND_Y - 46,
        shadowDelay: 4.8,
        specialChallengeId: id,
        platforms: [
          { id: 'il_start', x: 0, y: GROUND_Y, w: 320, h: 160, kind: 'solid' },
          { id: 'il_mid1', x: 760, y: 552, w: 220, h: 220, kind: 'solid' },
          { id: 'il_mid2', x: 1420, y: 520, w: 230, h: 260, kind: 'solid' },
          { id: 'il_end', x: 2040, y: 496, w: 320, h: 280, kind: 'solid' },
        ],
        hiddenWalls: [],
        jumpPads: [],
        traps: [],
        enemies: [],
        keys: [{ id: 'k_il1', x: 1530, y: 468 }],
        coins: [
          { id: 'c_il1', x: 460, y: 530 },
          { id: 'c_il2', x: 640, y: 506 },
          { id: 'c_il3', x: 1120, y: 484 },
          { id: 'c_il4', x: 1300, y: 472 },
          { id: 'c_il5', x: 1790, y: 466 },
        ],
        gems: [{ id: 'g_il1', x: 1210, y: 430 }],
        checkpoints: [{ id: 'cp_il1', x: 860, y: 552 }],
        exitGate: { x: 2210, y: 496 - 96, w: 68, h: 96 },
      };

    case 'sp_shifting_world':
      return {
        number: 104,
        worldId: meta.worldId,
        worldIndex: 3,
        stageInWorld: 4,
        title: meta.title,
        archetype: 'special_shifting_world',
        weather: 'thunderstorm',
        parTimeSec: 48,
        width: 2480,
        height: LEVEL_HEIGHT,
        spawnX: 90,
        spawnY: GROUND_Y - 46,
        shadowDelay: 4.4,
        specialChallengeId: id,
        platforms: [
          { id: 'sw_p1', x: 0, y: GROUND_Y, w: 340, h: 160, kind: 'solid' },
          { id: 'sw_p2', x: 460, y: 564, w: 280, h: 210, kind: 'solid' },
          { id: 'sw_p3', x: 880, y: 500, w: 280, h: 280, kind: 'solid' },
          { id: 'sw_p4', x: 1320, y: 548, w: 300, h: 230, kind: 'solid' },
          { id: 'sw_p5', x: 1780, y: 486, w: 250, h: 290, kind: 'solid' },
          { id: 'sw_end', x: 2140, y: 510, w: 340, h: 270, kind: 'solid' },
        ],
        hiddenWalls: [],
        jumpPads: [{ id: 'jp_sw1', x: 1520, y: 548 - 14, w: 46, power: -790 }],
        traps: [
          { id: 't_sw1', kind: 'timed_spikes', x: 560, y: 544, w: 68, h: 20, period: 2.9, cycleOffset: 0 },
          { id: 't_sw2', kind: 'sawblade', x: 1440, y: 514, w: 34, h: 34, moveDx: 72, moveDy: 0, period: 2.8 },
        ],
        enemies: [],
        keys: [{ id: 'k_sw1', x: 1890, y: 432 }],
        coins: [
          { id: 'c_sw1', x: 600, y: 492 },
          { id: 'c_sw2', x: 1020, y: 446 },
          { id: 'c_sw3', x: 1470, y: 468 },
        ],
        gems: [{ id: 'g_sw1', x: 1020, y: 396 }],
        checkpoints: [{ id: 'cp_sw1', x: 960, y: 500 }],
        exitGate: { x: 2320, y: 510 - 96, w: 68, h: 96 },
      };

    case 'sp_precision_jumps':
      return {
        number: 105,
        worldId: meta.worldId,
        worldIndex: 4,
        stageInWorld: 5,
        title: meta.title,
        archetype: 'special_precision_jumps',
        weather: 'ash',
        parTimeSec: 50,
        width: 2620,
        height: LEVEL_HEIGHT,
        spawnX: 88,
        spawnY: GROUND_Y - 46,
        shadowDelay: 4.5,
        specialChallengeId: id,
        platforms: [
          { id: 'pj_start', x: 0, y: GROUND_Y, w: 280, h: 160, kind: 'solid' },
          { id: 'pj_1', x: 390, y: 556, w: 92, h: 24, kind: 'solid' },
          { id: 'pj_2', x: 590, y: 494, w: 92, h: 24, kind: 'solid' },
          { id: 'pj_3', x: 810, y: 444, w: 120, h: 24, kind: 'solid' },
          { id: 'pj_4', x: 1240, y: 500, w: 140, h: 26, kind: 'solid' },
          { id: 'pj_5', x: 1680, y: 468, w: 220, h: 300, kind: 'solid' },
          { id: 'pj_fake_plat', x: 1990, y: 468, w: 180, h: 300, kind: 'solid' },
          { id: 'pj_true_end', x: 2270, y: 420, w: 340, h: 350, kind: 'solid' },
        ],
        hiddenWalls: [],
        jumpPads: [{ id: 'jp_pj1', x: 2110, y: 468 - 14, w: 46, power: -760 }],
        traps: [
          { id: 't_pj1', kind: 'timed_spikes', x: 1756, y: 448, w: 64, h: 20, period: 2.7, cycleOffset: 0 },
        ],
        enemies: [],
        keys: [],
        coins: [
          { id: 'c_pj1', x: 436, y: 510 },
          { id: 'c_pj2', x: 636, y: 448 },
          { id: 'c_pj3', x: 1310, y: 452 },
          { id: 'c_pj4', x: 2220, y: 364 },
        ],
        gems: [{ id: 'g_pj1', x: 870, y: 392 }],
        checkpoints: [{ id: 'cp_pj1', x: 1300, y: 500 }],
        exitGate: { x: 2450, y: 420 - 96, w: 68, h: 96 },
      };

    // 4 BOSS-STYLE TRAP ENCOUNTERS (Dedicated tactical single-screen / compact arenas!)
    case 'boss_clockwork_reaper':
    case 'boss_mirage_warden':
    case 'boss_obsidian_weaver':
    case 'boss_eclipse_sovereign': {
      const worldIndex =
        id === 'boss_clockwork_reaper'
          ? 1
          : id === 'boss_mirage_warden'
            ? 2
            : id === 'boss_obsidian_weaver'
              ? 3
              : 4;
      const num = 110 + worldIndex;
      return {
        number: num,
        worldId: meta.worldId,
        worldIndex,
        stageInWorld: 10,
        title: meta.title,
        archetype: `trap_boss_${id}`,
        weather: id === 'boss_obsidian_weaver' ? 'thunderstorm' : id === 'boss_eclipse_sovereign' ? 'ash' : 'fog',
        parTimeSec: 45,
        width: 1280,
        height: LEVEL_HEIGHT,
        spawnX: 96,
        spawnY: GROUND_Y - 46,
        shadowDelay: 99, // Pure Boss Trap Pattern encounter
        specialChallengeId: id,
        platforms: [
          { id: 'tb_floor', x: 0, y: GROUND_Y, w: 1280, h: 160, kind: 'solid' },
          { id: 'tb_l', x: 140, y: 492, w: 190, h: 24, kind: 'solid' },
          { id: 'tb_c', x: 520, y: 430, w: 240, h: 24, kind: 'solid' },
          { id: 'tb_r', x: 950, y: 492, w: 190, h: 24, kind: 'solid' },
        ],
        hiddenWalls: [],
        jumpPads: [
          { id: 'tb_jp_l', x: 356, y: GROUND_Y - 14, w: 46, power: -780 },
          { id: 'tb_jp_r', x: 878, y: GROUND_Y - 14, w: 46, power: -780 },
        ],
        traps: [],
        enemies: [],
        keys: [],
        coins: [
          { id: `c_${id}_1`, x: 235, y: 446 },
          { id: `c_${id}_2`, x: 640, y: 382 },
          { id: `c_${id}_3`, x: 1045, y: 446 },
        ],
        gems: [{ id: `g_${id}_1`, x: 640, y: 342 }],
        checkpoints: [],
        exitGate: { x: 1168, y: GROUND_Y - 96, w: 68, h: 96 },
      };
    }
  }
}

function createTrapBossState(id: SpecialChallengeId): TrapBossState {
  const def = SPECIAL_CHALLENGE_BY_ID[id];
  const seals: TrapBossSeal[] = [
    { id: `${id}_seal_1`, x: 235, y: 454, activated: false, activeOrder: 1, visible: true },
    { id: `${id}_seal_2`, x: 1045, y: 454, activated: false, activeOrder: 2, visible: false },
    { id: `${id}_seal_3`, x: 640, y: 392, activated: false, activeOrder: 3, visible: false },
  ];
  return {
    id,
    name: def.title,
    title: def.subtitle,
    phase: 1,
    maxPhases: 3,
    patternIndex: 0,
    patternTimer: 1.15, // Fair opening breath so player sees arena before first telegraph
    patternCooldown: 1.15,
    sealsActivated: 0,
    sealsRequired: 3,
    seals,
    hazards: [],
    defeated: false,
    coreX: 640,
    coreY: 162,
    pulseAngle: 0,
  };
}

// ============================================================================
// RUNTIME STATE FACTORY (BOTH SPECIAL CHALLENGES & CAMPAIGN PROGRESSION)
// ============================================================================

export function createSpecialChallengeState(level: LevelDef): SpecialChallengeRuntimeState {
  const baseEnv: DynamicEnvShiftState = {
    enabled: false,
    phase: 0,
    cycleSec: 5.5,
    timer: 0,
    warningSec: 1.0,
    isWarning: false,
    gravityScale: 1,
  };

  const temporaryCheckpoints: TemporaryCheckpoint[] = [];
  const movingShadowObstacles: MovingShadowObstacle[] = [];
  const reversingPlatforms: ReversingPlatform[] = [];
  const invisibleObstacles: InvisibleObstacle[] = [];
  const fakeExits: FakeExitDef[] = [];
  let trapBoss: TrapBossState | null = null;
  let survivalTargetSec: number | null = null;

  const scId = level.specialChallengeId ?? null;
  if (scId) {
    const def = SPECIAL_CHALLENGE_BY_ID[scId];
    if (scId === 'sp_survival_clock') {
      survivalTargetSec = def.survivalTargetSec ?? 26;
      temporaryCheckpoints.push({
        id: 'tc_sc_1',
        x: 640,
        y: 448,
        durationSec: 14,
        remainingSec: 0,
        active: false,
        expired: false,
      });
      movingShadowObstacles.push(
        {
          id: 'mso_sc_1',
          kind: 'shadow_pillar',
          x: 420,
          y: 516,
          w: 28,
          h: 108,
          baseX: 640,
          baseY: 516,
          moveDx: 340,
          moveDy: 0,
          speed: 1.05,
          phase: 0,
          active: true,
        },
        {
          id: 'mso_sc_2',
          kind: 'shadow_orb_ring',
          x: 640,
          y: 350,
          w: 32,
          h: 32,
          baseX: 640,
          baseY: 340,
          moveDx: 280,
          moveDy: 74,
          speed: 1.35,
          phase: 1.6,
          active: true,
        },
      );
      reversingPlatforms.push({
        id: 'rp_sc_1',
        x: 560,
        y: 352,
        w: 112,
        h: 20,
        minX: 340,
        maxX: 820,
        minY: 352,
        maxY: 352,
        vx: 0,
        vy: 0,
        speed: 120,
        axis: 'x',
        dir: 1,
        reverseOnStep: true,
        stepCooldown: 0,
        pulseIntervalSec: 0,
        pulseTimer: 0,
      });
    } else if (scId === 'sp_limited_platforms') {
      temporaryCheckpoints.push({
        id: 'tc_lp_1',
        x: 1506,
        y: 540,
        durationSec: 13,
        remainingSec: 0,
        active: false,
        expired: false,
      });
      reversingPlatforms.push(
        {
          id: 'rp_lp_1',
          x: 340,
          y: 586,
          w: 96,
          h: 20,
          minX: 310,
          maxX: 430,
          minY: 586,
          maxY: 586,
          vx: 0,
          vy: 0,
          speed: 96,
          axis: 'x',
          dir: 1,
          reverseOnStep: true,
          stepCooldown: 0,
          pulseIntervalSec: 0,
          pulseTimer: 0,
        },
        {
          id: 'rp_lp_2',
          x: 720,
          y: 530,
          w: 96,
          h: 20,
          minX: 690,
          maxX: 840,
          minY: 530,
          maxY: 530,
          vx: 0,
          vy: 0,
          speed: 108,
          axis: 'x',
          dir: 1,
          reverseOnStep: false,
          stepCooldown: 0,
          pulseIntervalSec: 3.4,
          pulseTimer: 0,
        },
        {
          id: 'rp_lp_3',
          x: 1620,
          y: 512,
          w: 96,
          h: 20,
          minX: 1600,
          maxX: 1750,
          minY: 512,
          maxY: 512,
          vx: 0,
          vy: 0,
          speed: 112,
          axis: 'x',
          dir: -1,
          reverseOnStep: true,
          stepCooldown: 0,
          pulseIntervalSec: 0,
          pulseTimer: 0,
        },
        {
          id: 'rp_lp_4',
          x: 2000,
          y: 500,
          w: 92,
          h: 20,
          minX: 1990,
          maxX: 2040,
          minY: 452,
          maxY: 540,
          vx: 0,
          vy: 0,
          speed: 78,
          axis: 'y',
          dir: -1,
          reverseOnStep: false,
          stepCooldown: 0,
          pulseIntervalSec: 3.2,
          pulseTimer: 0,
        },
      );
      movingShadowObstacles.push({
        id: 'mso_lp_1',
        kind: 'shadow_pillar',
        x: 1160,
        y: 440,
        w: 24,
        h: 110,
        baseX: 1210,
        baseY: 440,
        moveDx: 85,
        moveDy: 0,
        speed: 1.3,
        phase: 0.4,
        active: true,
      });
    } else if (scId === 'sp_invisible_labyrinth') {
      invisibleObstacles.push(
        { id: 'inv_p1', kind: 'platform', x: 390, y: 582, w: 110, h: 22, revealAlpha: 0.2, phasePeriod: 3.4, phaseOffset: 0, solidWhenHidden: true },
        { id: 'inv_p2', kind: 'platform', x: 575, y: 556, w: 110, h: 22, revealAlpha: 0.2, phasePeriod: 3.4, phaseOffset: 0.6, solidWhenHidden: true },
        { id: 'inv_s1', kind: 'spike_block', x: 840, y: 528, w: 40, h: 24, revealAlpha: 0.2, phasePeriod: 3.2, phaseOffset: 1.1, solidWhenHidden: false },
        { id: 'inv_p3', kind: 'platform', x: 1045, y: 536, w: 116, h: 22, revealAlpha: 0.2, phasePeriod: 3.4, phaseOffset: 0.4, solidWhenHidden: true },
        { id: 'inv_p4', kind: 'platform', x: 1235, y: 522, w: 116, h: 22, revealAlpha: 0.2, phasePeriod: 3.4, phaseOffset: 1.0, solidWhenHidden: true },
        { id: 'inv_s2', kind: 'spike_block', x: 1490, y: 496, w: 40, h: 24, revealAlpha: 0.2, phasePeriod: 3.2, phaseOffset: 0.5, solidWhenHidden: false },
        { id: 'inv_p5', kind: 'platform', x: 1715, y: 512, w: 114, h: 22, revealAlpha: 0.2, phasePeriod: 3.4, phaseOffset: 0.2, solidWhenHidden: true },
        { id: 'inv_p6', kind: 'platform', x: 1885, y: 498, w: 108, h: 22, revealAlpha: 0.2, phasePeriod: 3.4, phaseOffset: 0.8, solidWhenHidden: true },
      );
      temporaryCheckpoints.push({
        id: 'tc_il_1',
        x: 1510,
        y: 520,
        durationSec: 15,
        remainingSec: 0,
        active: false,
        expired: false,
      });
    } else if (scId === 'sp_shifting_world') {
      baseEnv.enabled = true;
      baseEnv.cycleSec = 5.5;
      baseEnv.warningSec = 1.0;
      reversingPlatforms.push(
        {
          id: 'rp_sw_1',
          x: 750,
          y: 532,
          w: 96,
          h: 20,
          minX: 745,
          maxX: 805,
          minY: 532,
          maxY: 532,
          vx: 0,
          vy: 0,
          speed: 92,
          axis: 'x',
          dir: 1,
          reverseOnStep: true,
          stepCooldown: 0,
          pulseIntervalSec: 0,
          pulseTimer: 0,
        },
        {
          id: 'rp_sw_2',
          x: 1640,
          y: 512,
          w: 96,
          h: 20,
          minX: 1630,
          maxX: 1705,
          minY: 512,
          maxY: 512,
          vx: 0,
          vy: 0,
          speed: 105,
          axis: 'x',
          dir: -1,
          reverseOnStep: false,
          stepCooldown: 0,
          pulseIntervalSec: 2.75,
          pulseTimer: 0,
        },
      );
      movingShadowObstacles.push(
        {
          id: 'mso_sw_1',
          kind: 'shadow_curtain',
          x: 1040,
          y: 380,
          w: 28,
          h: 120,
          baseX: 1020,
          baseY: 380,
          moveDx: 115,
          moveDy: 0,
          speed: 1.4,
          phase: 0,
          active: true,
        },
        {
          id: 'mso_sw_2',
          kind: 'shadow_pillar',
          x: 1920,
          y: 376,
          w: 26,
          h: 110,
          baseX: 1905,
          baseY: 376,
          moveDx: 95,
          moveDy: 0,
          speed: 1.5,
          phase: 1.2,
          active: true,
        },
      );
      temporaryCheckpoints.push({
        id: 'tc_sw_1',
        x: 1410,
        y: 548,
        durationSec: 14,
        remainingSec: 0,
        active: false,
        expired: false,
      });
    } else if (scId === 'sp_precision_jumps') {
      temporaryCheckpoints.push(
        {
          id: 'tc_pj_1',
          x: 870,
          y: 444,
          durationSec: 14,
          remainingSec: 0,
          active: false,
          expired: false,
        },
        {
          id: 'tc_pj_2',
          x: 1730,
          y: 468,
          durationSec: 12,
          remainingSec: 0,
          active: false,
          expired: false,
        },
      );
      reversingPlatforms.push(
        {
          id: 'rp_pj_1',
          x: 990,
          y: 472,
          w: 96,
          h: 20,
          minX: 960,
          maxX: 1120,
          minY: 472,
          maxY: 472,
          vx: 0,
          vy: 0,
          speed: 118,
          axis: 'x',
          dir: 1,
          reverseOnStep: true,
          stepCooldown: 0,
          pulseIntervalSec: 0,
          pulseTimer: 0,
        },
        {
          id: 'rp_pj_2',
          x: 1440,
          y: 486,
          w: 96,
          h: 20,
          minX: 1410,
          maxX: 1560,
          minY: 486,
          maxY: 486,
          vx: 0,
          vy: 0,
          speed: 125,
          axis: 'x',
          dir: -1,
          reverseOnStep: false,
          stepCooldown: 0,
          pulseIntervalSec: 2.8,
          pulseTimer: 0,
        },
      );
      movingShadowObstacles.push({
        id: 'mso_pj_1',
        kind: 'shadow_pillar',
        x: 1140,
        y: 382,
        w: 24,
        h: 118,
        baseX: 1140,
        baseY: 382,
        moveDx: 0,
        moveDy: 52,
        speed: 1.65,
        phase: 0,
        active: true,
      });
      fakeExits.push({
        id: 'fe_pj_1',
        x: 2030,
        y: 468 - 96,
        w: 68,
        h: 96,
        triggered: false,
        dissolveTimer: 0,
        ambushKind: 'shadow_wave',
        ambushTimer: 0,
        ambushActive: false,
        trueExitX: level.exitGate.x,
        trueExitY: level.exitGate.y,
      });
    } else {
      // 4 Boss-Style Trap Encounters
      trapBoss = createTrapBossState(scId);
      if (scId === 'boss_mirage_warden' || scId === 'boss_eclipse_sovereign') {
        invisibleObstacles.push(
          { id: `${scId}_inv1`, kind: 'platform', x: 375, y: 392, w: 98, h: 20, revealAlpha: 0.25, phasePeriod: 3.6, phaseOffset: 0, solidWhenHidden: true },
          { id: `${scId}_inv2`, kind: 'platform', x: 805, y: 392, w: 98, h: 20, revealAlpha: 0.25, phasePeriod: 3.6, phaseOffset: 1.2, solidWhenHidden: true },
        );
        fakeExits.push({
          id: `fe_${scId}`,
          x: 606,
          y: GROUND_Y - 96,
          w: 68,
          h: 96,
          triggered: false,
          dissolveTimer: 0,
          ambushKind: 'spike_surge',
          ambushTimer: 0,
          ambushActive: false,
          trueExitX: level.exitGate.x,
          trueExitY: level.exitGate.y,
        });
      }
      if (scId === 'boss_obsidian_weaver' || scId === 'boss_eclipse_sovereign') {
        reversingPlatforms.push({
          id: `rp_${scId}_1`,
          x: 560,
          y: 536,
          w: 112,
          h: 20,
          minX: 350,
          maxX: 820,
          minY: 536,
          maxY: 536,
          vx: 0,
          vy: 0,
          speed: 124,
          axis: 'x',
          dir: 1,
          reverseOnStep: true,
          stepCooldown: 0,
          pulseIntervalSec: 0,
          pulseTimer: 0,
        });
      }
      if (scId === 'boss_eclipse_sovereign') {
        baseEnv.enabled = true;
        baseEnv.cycleSec = 6.5;
        baseEnv.warningSec = 1.1;
        temporaryCheckpoints.push({
          id: 'tc_eclipse_1',
          x: 640,
          y: 430,
          durationSec: 15,
          remainingSec: 0,
          active: false,
          expired: false,
        });
      }
    }

    return {
      challengeId: scId,
      category: def.category,
      title: def.title,
      survivalTargetSec,
      survivalElapsedSec: 0,
      survivalCleared: false,
      temporaryCheckpoints,
      savedPermanentRespawnX: level.spawnX,
      savedPermanentRespawnY: level.spawnY,
      movingShadowObstacles,
      reversingPlatforms,
      invisibleObstacles,
      fakeExits,
      envShift: baseEnv,
      sonarTimer: 0,
      sonarRadius: 0,
      trapBoss,
    };
  }

  // PROGRESSIVE INTEGRATION INTO CAMPAIGN LEVELS 5..50 (aligned with Worlds 1-5, strictly safe from spawn!)
  if (!level.boss && level.number >= 5 && level.number <= 50) {
    const walkable = level.platforms
      .filter((p) => p.kind === 'solid' && p.w >= 190 && p.x > level.spawnX + 340 && p.x + p.w < level.exitGate.x - 160)
      .sort((a, b) => a.x - b.x);

    const midPlat = walkable[Math.floor(walkable.length * 0.45)];
    const latePlat = walkable[Math.floor(walkable.length * 0.78)];

    // World 1 (L5 Special Challenge, L8) & later multi-stage challenges: Temporary Checkpoints
    if (midPlat && (level.number === 5 || level.number === 8 || level.number === 18 || level.number === 28 || level.number === 32 || level.number === 35 || level.number === 38 || level.number === 45)) {
      temporaryCheckpoints.push({
        id: `camp_tc_${level.number}`,
        x: Math.round(midPlat.x + midPlat.w * 0.5),
        y: midPlat.y,
        durationSec: 14,
        remainingSec: 0,
        active: false,
        expired: false,
      });
    }

    // World 2 (11-20): Fake Exits introduced in L15 Special Challenge, L17, L19 & echoed in later worlds
    if (
      latePlat &&
      (level.number === 15 ||
        level.number === 17 ||
        level.number === 19 ||
        (level.number >= 24 && level.number % 7 === 3) ||
        level.number === 45)
    ) {
      const fx = Math.round(latePlat.x + latePlat.w * 0.5 - 34);
      if (Math.abs(fx - level.exitGate.x) > 220) {
        fakeExits.push({
          id: `camp_fe_${level.number}`,
          x: fx,
          y: latePlat.y - 96,
          w: 68,
          h: 96,
          triggered: false,
          dissolveTimer: 0,
          ambushKind: 'shadow_wave',
          ambushTimer: 0,
          ambushActive: false,
          trueExitX: level.exitGate.x,
          trueExitY: level.exitGate.y,
        });
      }
    }

    // World 3 (21-30) onward: Reversing Platforms introduced in L21+
    if (
      midPlat &&
      level.number >= 21 &&
      (level.number === 21 || level.number === 25 || level.number % 3 === 0 || level.number === 45)
    ) {
      const rx = Math.round(midPlat.x + 28);
      const ry = Math.max(210, midPlat.y - 96);
      reversingPlatforms.push({
        id: `camp_rp_${level.number}`,
        x: rx,
        y: ry,
        w: 92,
        h: 20,
        minX: rx,
        maxX: rx + Math.min(120, Math.max(64, midPlat.w - 130)),
        minY: ry,
        maxY: ry,
        vx: 0,
        vy: 0,
        speed: 96 + level.worldIndex * 10,
        axis: 'x',
        dir: 1,
        reverseOnStep: true,
        stepCooldown: 0,
        pulseIntervalSec: 0,
        pulseTimer: 0,
      });
    }

    // World 3 (21-30) onward: Moving Shadow Obstacles introduced in L22+
    if (
      latePlat &&
      level.number >= 22 &&
      (level.number === 25 || level.number === 45 || level.number % 2 === 0)
    ) {
      const mx = Math.round(latePlat.x + latePlat.w * 0.5);
      const my = latePlat.y - 106;
      movingShadowObstacles.push({
        id: `camp_mso_${level.number}`,
        kind: level.number % 4 === 0 ? 'shadow_curtain' : 'shadow_pillar',
        x: mx,
        y: my,
        w: 24,
        h: 96,
        baseX: mx,
        baseY: my,
        moveDx: Math.min(72, Math.max(38, (latePlat.w - 100) * 0.35)),
        moveDy: 0,
        speed: 1.15 + level.worldIndex * 0.12,
        phase: (level.number * 0.9) % 6.28,
        active: true,
      });
    }

    // World 4 (31-40) & World 5 (41-50): Dynamic Environment Shifting on Special Challenges & late Nightmare/Shadow stages
    if (
      level.number === 35 ||
      level.number === 37 ||
      level.number === 39 ||
      level.number === 43 ||
      level.number === 45 ||
      level.number === 48 ||
      level.number === 49
    ) {
      baseEnv.enabled = true;
      baseEnv.cycleSec = level.number >= 41 ? 6.0 : 6.8;
      baseEnv.warningSec = 1.1;
    }
  }

  return {
    challengeId: null,
    category: 'campaign_hybrid',
    title: level.title,
    survivalTargetSec: null,
    survivalElapsedSec: 0,
    survivalCleared: false,
    temporaryCheckpoints,
    savedPermanentRespawnX: level.spawnX,
    savedPermanentRespawnY: level.spawnY,
    movingShadowObstacles,
    reversingPlatforms,
    invisibleObstacles,
    fakeExits,
    envShift: baseEnv,
    sonarTimer: 0,
    sonarRadius: 0,
    trapBoss: null,
  };
}

// ============================================================================
// WALKABLE FLOOR COLLISION (REVERSING & INVISIBLE PLATFORMS)
// ============================================================================

export function getWalkableSpecialFloor(
  sim: SimulationState,
  px: number,
  py: number,
  pw: number,
  ph: number,
  prevBottom: number,
): WalkableSpecialFloor | null {
  const sc = sim.specialChallenge;
  if (!sc) return null;

  for (const rp of sc.reversingPlatforms) {
    if (aabbOverlap(px, py, pw, ph, rp.x, rp.y, rp.w, rp.h) && prevBottom <= rp.y + 24) {
      if (rp.reverseOnStep && rp.stepCooldown <= 0) {
        rp.dir = rp.dir === 1 ? -1 : 1;
        rp.stepCooldown = 0.65;
        sim.events.push({ type: 'platform_reverse', intensity: 0.85 });
      }
      return {
        x: rp.x,
        y: rp.y,
        w: rp.w,
        h: rp.h,
        vx: rp.vx,
        vy: rp.vy,
        kind: 'reversing',
        id: rp.id,
      };
    }
  }

  for (const inv of sc.invisibleObstacles) {
    if (inv.kind !== 'platform') continue;
    if (aabbOverlap(px, py, pw, ph, inv.x, inv.y, inv.w, inv.h) && prevBottom <= inv.y + 22) {
      inv.revealAlpha = Math.max(inv.revealAlpha, 0.92);
      return {
        x: inv.x,
        y: inv.y,
        w: inv.w,
        h: inv.h,
        vx: 0,
        vy: 0,
        kind: 'invisible',
        id: inv.id,
      };
    }
  }

  return null;
}

// ============================================================================
// TRAP BOSS PATTERN CHOREOGRAPHER (4 UNIQUE BOSSES, ALWAYS FAIR TELEGRAPHS)
// ============================================================================

function spawnTrapBossPattern(
  sim: SimulationState,
  boss: TrapBossState,
  cb: SpecialChallengeCallbacks,
): void {
  const phaseSpeed = 1 + (boss.phase - 1) * 0.16;
  const patternSlot = boss.patternIndex % 3;
  boss.patternIndex += 1;
  cb.pushEvent(sim, 'trap_boss_pattern', 0.9);

  const px = sim.player.x + sim.player.w * 0.5;

  if (boss.id === 'boss_clockwork_reaper') {
    if (patternSlot === 0) {
      // Pattern 1: Alternating Vertical Laser Columns with wide safe gaps
      const offset = (boss.patternIndex % 2) * 140;
      for (let x = 180 + offset; x <= 1060; x += 280) {
        boss.hazards.push({
          id: `tb_bv_${boss.patternIndex}_${x}`,
          kind: 'beam_v',
          x,
          y: 120,
          w: 32,
          h: GROUND_Y - 120,
          vx: 0,
          vy: 0,
          state: 'telegraph',
          timer: Math.max(0.58, 0.78 / phaseSpeed),
          maxTimer: 0.72,
        });
      }
    } else if (patternSlot === 1) {
      // Pattern 2: Sequenced Overhead Stone Crushers with guaranteed standing pockets
      const cols = [260, 560, 860];
      for (let i = 0; i < cols.length; i++) {
        boss.hazards.push({
          id: `tb_cr_${boss.patternIndex}_${i}`,
          kind: 'crusher',
          x: cols[i] + (boss.patternIndex % 2 === 0 ? 0 : 75),
          y: 148,
          w: 62,
          h: 48,
          vx: 0,
          vy: 560 * phaseSpeed,
          state: 'telegraph',
          timer: 0.62 + i * 0.22,
          maxTimer: 0.7,
        });
      }
    } else {
      // Pattern 3: Ground Floor Wave + Targeted Tracking Column
      boss.hazards.push(
        {
          id: `tb_fw_${boss.patternIndex}_a`,
          kind: 'floor_wave',
          x: 200,
          y: GROUND_Y - 22,
          w: 240,
          h: 22,
          vx: 0,
          vy: 0,
          state: 'telegraph',
          timer: 0.68,
          maxTimer: 0.65,
        },
        {
          id: `tb_fw_${boss.patternIndex}_b`,
          kind: 'floor_wave',
          x: 780,
          y: GROUND_Y - 22,
          w: 240,
          h: 22,
          vx: 0,
          vy: 0,
          state: 'telegraph',
          timer: 0.68,
          maxTimer: 0.65,
        },
        {
          id: `tb_aim_${boss.patternIndex}`,
          kind: 'beam_v',
          x: Math.max(120, Math.min(1120, Math.round(px - 16))),
          y: 120,
          w: 32,
          h: GROUND_Y - 120,
          vx: 0,
          vy: 0,
          state: 'telegraph',
          timer: 0.74,
          maxTimer: 0.56,
        },
      );
    }
  } else if (boss.id === 'boss_mirage_warden') {
    if (patternSlot === 0) {
      // Pattern 1: Sweeping Shadow Curtain from left edge (jumpable height over floor or climb ledges!)
      boss.hazards.push({
        id: `tb_mw_wall_${boss.patternIndex}`,
        kind: 'shadow_wall',
        x: 60,
        y: GROUND_Y - 86,
        w: 34,
        h: 86,
        vx: 270 * phaseSpeed,
        vy: 0,
        state: 'telegraph',
        timer: 0.62,
        maxTimer: 3.4,
      });
    } else if (patternSlot === 1) {
      // Pattern 2: Horizontal Mid-Air Beam sweeping upper decks (floor is 100% safe!)
      boss.hazards.push({
        id: `tb_mw_bh_${boss.patternIndex}`,
        kind: 'beam_h',
        x: 80,
        y: boss.phase >= 2 ? 464 : 402,
        w: 1120,
        h: 26,
        vx: 0,
        vy: 0,
        state: 'telegraph',
        timer: 0.74,
        maxTimer: 0.68,
      });
    } else {
      // Pattern 3: Twin Closing Shadow Walls from both sides (elevated platforms stay safe!)
      boss.hazards.push(
        {
          id: `tb_mw_tw_l_${boss.patternIndex}`,
          kind: 'shadow_wall',
          x: 70,
          y: GROUND_Y - 78,
          w: 30,
          h: 78,
          vx: 230 * phaseSpeed,
          vy: 0,
          state: 'telegraph',
          timer: 0.68,
          maxTimer: 2.3,
        },
        {
          id: `tb_mw_tw_r_${boss.patternIndex}`,
          kind: 'shadow_wall',
          x: 1180,
          y: GROUND_Y - 78,
          w: 30,
          h: 78,
          vx: -230 * phaseSpeed,
          vy: 0,
          state: 'telegraph',
          timer: 0.68,
          maxTimer: 2.3,
        },
      );
    }
  } else if (boss.id === 'boss_obsidian_weaver') {
    if (patternSlot === 0) {
      // Pattern 1: Cross-Grid Beams (1 horizontal + 2 vertical forming readable safe quadrants)
      boss.hazards.push(
        {
          id: `tb_ow_h_${boss.patternIndex}`,
          kind: 'beam_h',
          x: 60,
          y: 468,
          w: 1160,
          h: 24,
          vx: 0,
          vy: 0,
          state: 'telegraph',
          timer: 0.76,
          maxTimer: 0.65,
        },
        {
          id: `tb_ow_v1_${boss.patternIndex}`,
          kind: 'beam_v',
          x: 410,
          y: 120,
          w: 30,
          h: GROUND_Y - 120,
          vx: 0,
          vy: 0,
          state: 'telegraph',
          timer: 0.76,
          maxTimer: 0.65,
        },
        {
          id: `tb_ow_v2_${boss.patternIndex}`,
          kind: 'beam_v',
          x: 840,
          y: 120,
          w: 30,
          h: GROUND_Y - 120,
          vx: 0,
          vy: 0,
          state: 'telegraph',
          timer: 0.76,
          maxTimer: 0.65,
        },
      );
    } else if (patternSlot === 1) {
      // Pattern 2: Floor Spike Surge (reversing platform & side ledges are safe!)
      boss.hazards.push({
        id: `tb_ow_fl_${boss.patternIndex}`,
        kind: 'floor_wave',
        x: 160,
        y: GROUND_Y - 22,
        w: 960,
        h: 22,
        vx: 0,
        vy: 0,
        state: 'telegraph',
        timer: 0.82,
        maxTimer: 0.85,
      });
    } else {
      // Pattern 3: Tracking Twin Crushers
      const cx1 = Math.max(120, Math.min(1080, Math.round(px - 28)));
      const cx2 = cx1 > 640 ? cx1 - 240 : cx1 + 240;
      boss.hazards.push(
        {
          id: `tb_ow_c1_${boss.patternIndex}`,
          kind: 'crusher',
          x: cx1,
          y: 146,
          w: 58,
          h: 46,
          vx: 0,
          vy: 600 * phaseSpeed,
          state: 'telegraph',
          timer: 0.68,
          maxTimer: 0.68,
        },
        {
          id: `tb_ow_c2_${boss.patternIndex}`,
          kind: 'crusher',
          x: cx2,
          y: 146,
          w: 58,
          h: 46,
          vx: 0,
          vy: 600 * phaseSpeed,
          state: 'telegraph',
          timer: 0.82,
          maxTimer: 0.68,
        },
      );
    }
  } else {
    // Master Boss: The Eclipse Sovereign (combines sweeping walls, cross beams, and crushers)
    if (patternSlot === 0) {
      boss.hazards.push(
        {
          id: `tb_es_v1_${boss.patternIndex}`,
          kind: 'beam_v',
          x: 280,
          y: 110,
          w: 32,
          h: GROUND_Y - 110,
          vx: 0,
          vy: 0,
          state: 'telegraph',
          timer: 0.72,
          maxTimer: 0.65,
        },
        {
          id: `tb_es_v2_${boss.patternIndex}`,
          kind: 'beam_v',
          x: 624,
          y: 110,
          w: 32,
          h: GROUND_Y - 110,
          vx: 0,
          vy: 0,
          state: 'telegraph',
          timer: 0.72,
          maxTimer: 0.65,
        },
        {
          id: `tb_es_v3_${boss.patternIndex}`,
          kind: 'beam_v',
          x: 968,
          y: 110,
          w: 32,
          h: GROUND_Y - 110,
          vx: 0,
          vy: 0,
          state: 'telegraph',
          timer: 0.72,
          maxTimer: 0.65,
        },
      );
    } else if (patternSlot === 1) {
      boss.hazards.push(
        {
          id: `tb_es_wall_${boss.patternIndex}`,
          kind: 'shadow_wall',
          x: boss.patternIndex % 2 === 0 ? 70 : 1170,
          y: GROUND_Y - 82,
          w: 32,
          h: 82,
          vx: (boss.patternIndex % 2 === 0 ? 1 : -1) * 290 * phaseSpeed,
          vy: 0,
          state: 'telegraph',
          timer: 0.64,
          maxTimer: 3.2,
        },
        {
          id: `tb_es_h_${boss.patternIndex}`,
          kind: 'beam_h',
          x: 80,
          y: 356,
          w: 1120,
          h: 24,
          vx: 0,
          vy: 0,
          state: 'telegraph',
          timer: 0.74,
          maxTimer: 0.62,
        },
      );
    } else {
      const aimX = Math.max(140, Math.min(1080, Math.round(px - 30)));
      boss.hazards.push(
        {
          id: `tb_es_cr_${boss.patternIndex}`,
          kind: 'crusher',
          x: aimX,
          y: 144,
          w: 60,
          h: 46,
          vx: 0,
          vy: 610 * phaseSpeed,
          state: 'telegraph',
          timer: 0.66,
          maxTimer: 0.66,
        },
        {
          id: `tb_es_fw_${boss.patternIndex}`,
          kind: 'floor_wave',
          x: 420,
          y: GROUND_Y - 22,
          w: 440,
          h: 22,
          vx: 0,
          vy: 0,
          state: 'telegraph',
          timer: 0.78,
          maxTimer: 0.68,
        },
      );
    }
  }
}

// ============================================================================
// MAIN SIMULATION STEP FOR SPECIAL CHALLENGES & NEW MECHANICS
// ============================================================================

export function resetSpecialChallengeOnRespawn(sim: SimulationState): void {
  const sc = sim.specialChallenge;
  if (!sc) return;

  if (sc.trapBoss && !sc.trapBoss.defeated) {
    sc.trapBoss.hazards.length = 0;
    sc.trapBoss.patternTimer = 0.95;
  }
  for (const fe of sc.fakeExits) {
    fe.ambushActive = false;
    fe.ambushTimer = 0;
  }
}

export function stepSpecialChallengeWorld(
  sim: SimulationState,
  input: InputState,
  dt: number,
  cb: SpecialChallengeCallbacks,
): void {
  const sc = sim.specialChallenge;
  if (!sc) return;

  const p = sim.player;
  const px = p.x + p.w * 0.5;
  const py = p.y + p.h * 0.5;

  // Lock exit gate until survival clock or trap boss is cleared!
  if (sc.survivalTargetSec !== null && !sc.survivalCleared) {
    sim.gateUnlocked = false;
    sc.survivalElapsedSec += dt;
    if (sc.survivalElapsedSec >= sc.survivalTargetSec) {
      sc.survivalCleared = true;
      sim.gateUnlocked = true;
      const g = sim.level.exitGate;
      cb.spawnShockwave(sim, g.x + g.w * 0.5, g.y + g.h * 0.5, 165, '#34D399', 0.55);
      cb.spawnParticles(sim, g.x + g.w * 0.5, g.y + g.h * 0.5, 28, '#FDE047', 60, 240, -60, 3, 6);
      cb.spawnFloatingText(sim, px, p.y - 28, 'SURVIVED · GATE OPEN!', '#34D399');
      cb.pushEvent(sim, 'gate_unlock', 1);
    }
  }

  // 1. Dynamic Environment Shifting (Phase 0 <-> Phase 1 with crisp 1s warning)
  if (sc.envShift.enabled) {
    const env = sc.envShift;
    env.timer += dt;
    const warnStart = env.cycleSec - env.warningSec;
    env.isWarning = env.timer >= warnStart;
    if (env.timer >= env.cycleSec) {
      env.timer -= env.cycleSec;
      env.phase = env.phase === 0 ? 1 : 0;
      env.isWarning = false;
      env.gravityScale = env.phase === 1 ? 0.78 : 1.0;
      cb.addTrauma(sim, 0.22);
      cb.pushEvent(sim, 'env_phase_shift', 0.9);
      cb.spawnFloatingText(
        sim,
        px,
        p.y - 26,
        env.phase === 1 ? 'LOW GRAVITY SURGE' : 'UMBRAL SHIFT',
        env.phase === 1 ? '#38BDF8' : '#A78BFA',
      );
    }
    // Apply subtle buoyant lift during Phase 1 Low-Gravity Surge
    if (env.phase === 1 && !p.onGround && p.vy > -300) {
      p.vy -= 310 * dt;
    }
  }

  // 2. Temporary Checkpoints (time-limited respawn anchors that expire cleanly)
  for (const tc of sc.temporaryCheckpoints) {
    if (!tc.active && !tc.expired && Math.hypot(px - tc.x, py - (tc.y - 24)) <= 44) {
      // Save permanent checkpoint before overriding
      const anyActiveTemp = sc.temporaryCheckpoints.some((item) => item.active);
      if (!anyActiveTemp) {
        sc.savedPermanentRespawnX = sim.respawnX;
        sc.savedPermanentRespawnY = sim.respawnY;
      }
      for (const other of sc.temporaryCheckpoints) {
        if (other !== tc) other.active = false;
      }
      tc.active = true;
      tc.remainingSec = tc.durationSec;
      sim.respawnX = tc.x - p.w * 0.5;
      sim.respawnY = tc.y - p.h - 4;
      cb.spawnShockwave(sim, tc.x, tc.y - 26, 76, '#A78BFA', 0.4);
      cb.spawnParticles(sim, tc.x, tc.y - 24, 16, '#C4B5FD', 45, 160, -60, 2.5, 5);
      cb.spawnFloatingText(sim, tc.x, tc.y - 54, `TEMP CHECKPOINT (${tc.durationSec}s)`, '#C4B5FD');
      cb.pushEvent(sim, 'temp_checkpoint', 1);
    } else if (tc.active) {
      tc.remainingSec -= dt;
      if (tc.remainingSec <= 0) {
        tc.active = false;
        tc.expired = true;
        tc.remainingSec = 0;
        // Revert respawn cleanly to last permanent checkpoint / spawn
        sim.respawnX = sc.savedPermanentRespawnX;
        sim.respawnY = sc.savedPermanentRespawnY;
        cb.spawnParticles(sim, tc.x, tc.y - 24, 12, '#64748B', 30, 110, 80, 2, 4);
        cb.spawnFloatingText(sim, tc.x, tc.y - 48, 'CHECKPOINT FADED', '#94A3B8');
        cb.pushEvent(sim, 'temp_checkpoint_expire', 0.85);
      }
    }
  }

  // 3. Reversing Platforms (direction flip at rail edges, pulse interval, or player landing)
  for (const rp of sc.reversingPlatforms) {
    const prevX = rp.x;
    const prevY = rp.y;
    if (rp.stepCooldown > 0) rp.stepCooldown = Math.max(0, rp.stepCooldown - dt);
    if (rp.pulseIntervalSec > 0) {
      rp.pulseTimer += dt;
      if (rp.pulseTimer >= rp.pulseIntervalSec) {
        rp.pulseTimer -= rp.pulseIntervalSec;
        rp.dir = rp.dir === 1 ? -1 : 1;
        cb.pushEvent(sim, 'platform_reverse', 0.55);
      }
    }
    const envBoost = sc.envShift.enabled && sc.envShift.phase === 1 ? 1.25 : 1;
    if (rp.axis === 'x') {
      rp.x += rp.dir * rp.speed * envBoost * dt;
      if (rp.x <= rp.minX) {
        rp.x = rp.minX;
        rp.dir = 1;
      } else if (rp.x >= rp.maxX) {
        rp.x = rp.maxX;
        rp.dir = -1;
      }
    } else {
      rp.y += rp.dir * rp.speed * envBoost * dt;
      if (rp.y <= rp.minY) {
        rp.y = rp.minY;
        rp.dir = 1;
      } else if (rp.y >= rp.maxY) {
        rp.y = rp.maxY;
        rp.dir = -1;
      }
    }
    rp.vx = dt > 0 ? (rp.x - prevX) / dt : 0;
    rp.vy = dt > 0 ? (rp.y - prevY) / dt : 0;
  }

  // 4. Moving Shadow Obstacles
  for (const mso of sc.movingShadowObstacles) {
    if (!mso.active) continue;
    const phaseMult = sc.envShift.enabled && sc.envShift.phase === 1 ? 1.28 : 1;
    mso.phase += dt * mso.speed * phaseMult;
    mso.x = mso.baseX + Math.sin(mso.phase) * mso.moveDx;
    mso.y = mso.baseY + Math.cos(mso.phase) * mso.moveDy;

    if (
      sim.pendingEndPhase === null &&
      aabbOverlap(p.x + 6, p.y + 6, p.w - 12, p.h - 10, mso.x + 4, mso.y + 4, mso.w - 8, mso.h - 8)
    ) {
      cb.triggerPlayerHit(sim, 'Struck by moving shadow obstacle');
    }
  }

  // 5. Invisible & Temporary Obstacles + Rhythmic Sonar Echo Reveal
  if (sc.invisibleObstacles.length > 0) {
    sc.sonarTimer += dt;
    if (sc.sonarTimer >= 3.0 || input.jumpJustPressed) {
      if (sc.sonarTimer >= 3.0) {
        sc.sonarTimer = 0;
        cb.pushEvent(sim, 'sonar_ping', 0.65);
      }
      sc.sonarRadius = 18;
    }
    if (sc.sonarRadius > 0) {
      sc.sonarRadius += dt * 420;
      if (sc.sonarRadius > 520) sc.sonarRadius = 0;
    }

    for (const inv of sc.invisibleObstacles) {
      const cx = inv.x + inv.w * 0.5;
      const cy = inv.y + inv.h * 0.5;
      const dist = Math.hypot(px - cx, py - cy);
      const nearReveal = dist < 135 ? 1 - dist / 135 : 0;
      const sonarHit =
        sc.sonarRadius > 0 && Math.abs(dist - sc.sonarRadius) < 70 ? 0.82 : 0;
      const cycleReveal = Math.sin((sim.elapsedTime + inv.phaseOffset) * (Math.PI * 2 / inv.phasePeriod)) > 0.72 ? 0.55 : 0;
      const targetAlpha = Math.max(0.08, Math.min(1, Math.max(nearReveal, sonarHit, cycleReveal)));
      if (targetAlpha > inv.revealAlpha) {
        inv.revealAlpha = Math.min(1, inv.revealAlpha + dt * 5.2);
      } else {
        inv.revealAlpha = Math.max(targetAlpha, inv.revealAlpha - dt * 1.15);
      }

      if (
        inv.kind === 'spike_block' &&
        sim.pendingEndPhase === null &&
        aabbOverlap(p.x + 6, p.y + 6, p.w - 12, p.h - 8, inv.x + 5, inv.y + 5, inv.w - 10, inv.h - 8)
      ) {
        inv.revealAlpha = 1;
        cb.triggerPlayerHit(sim, 'Hit unseen phantom hazard');
      }
    }
  }

  // 6. Fake Exits (Mirage Gate that dissolves into an unexpected fair challenge!)
  for (const fe of sc.fakeExits) {
    if (!fe.triggered) {
      if (
        sim.pendingEndPhase === null &&
        aabbOverlap(p.x, p.y, p.w, p.h, fe.x - 10, fe.y, fe.w + 20, fe.h)
      ) {
        fe.triggered = true;
        fe.dissolveTimer = 0.7;
        fe.ambushTimer = 0.55; // Fair telegraph before ambush!
        fe.ambushActive = false;
        cb.addTrauma(sim, 0.35);
        cb.spawnShockwave(sim, fe.x + fe.w * 0.5, fe.y + fe.h * 0.5, 130, '#A855F7', 0.48);
        cb.spawnParticles(sim, fe.x + fe.w * 0.5, fe.y + fe.h * 0.5, 24, '#C084FC', 65, 230, -40, 3, 6);
        cb.spawnFloatingText(sim, fe.x + fe.w * 0.5, fe.y - 16, 'MIRAGE EXIT!', '#E879F9');
        cb.pushEvent(sim, 'fake_exit_trigger', 1);
      }
    } else {
      if (fe.dissolveTimer > 0) fe.dissolveTimer = Math.max(0, fe.dissolveTimer - dt);
      if (fe.ambushTimer > 0) {
        fe.ambushTimer -= dt;
        if (fe.ambushTimer <= 0) {
          fe.ambushActive = true;
          fe.ambushTimer = -0.65; // Active hazard window (0.65s) then clears
          cb.pushEvent(sim, 'hidden_trap_snap', 0.9);
        }
      } else if (fe.ambushActive) {
        fe.ambushTimer += dt;
        if (
          sim.pendingEndPhase === null &&
          aabbOverlap(p.x + 6, p.y + 6, p.w - 12, p.h - 6, fe.x + 4, fe.y + fe.h - 24, fe.w - 8, 24)
        ) {
          cb.triggerPlayerHit(sim, 'Caught by Fake Exit ambush');
        }
        if (fe.ambushTimer >= 0) {
          fe.ambushActive = false;
        }
      }
    }
  }

  // 7. Boss-Style Trap Encounters
  const boss = sc.trapBoss;
  if (boss) {
    boss.pulseAngle += dt * (1.8 + boss.phase * 0.55);

    if (!boss.defeated) {
      sim.gateUnlocked = false;

      // Pattern spawn cadence (pauses cleanly while current telegraph settles)
      boss.patternTimer -= dt;
      if (boss.patternTimer <= 0) {
        spawnTrapBossPattern(sim, boss, cb);
        boss.patternTimer = Math.max(1.85, 2.75 - (boss.phase - 1) * 0.36);
      }

      // Check Arena Seals (touching the active glowing seal damages the trap boss & advances phase!)
      for (const seal of boss.seals) {
        if (!seal.visible || seal.activated) continue;
        if (Math.hypot(px - seal.x, py - seal.y) <= 36) {
          seal.activated = true;
          boss.sealsActivated += 1;
          cb.addTrauma(sim, 0.38);
          cb.spawnShockwave(sim, seal.x, seal.y, 120, '#38BDF8', 0.45);
          cb.spawnParticles(sim, seal.x, seal.y, 24, '#7DD3FC', 65, 230, -60, 2.5, 5.5);
          cb.pushEvent(sim, 'trap_boss_seal', 1);

          // Clear current active hazards briefly for fair phase transition breathing room!
          boss.hazards.length = 0;
          boss.patternTimer = 1.25;

          if (boss.sealsActivated >= boss.sealsRequired) {
            boss.defeated = true;
            sim.gateUnlocked = true;
            const g = sim.level.exitGate;
            cb.spawnShockwave(sim, boss.coreX, boss.coreY, 210, '#FDE047', 0.65);
            cb.spawnParticles(sim, boss.coreX, boss.coreY, 36, '#FDE047', 80, 300, 120, 3, 6.5);
            cb.spawnShockwave(sim, g.x + g.w * 0.5, g.y + g.h * 0.5, 145, '#34D399', 0.55);
            cb.spawnFloatingText(sim, boss.coreX, boss.coreY + 32, `${boss.name.toUpperCase()} SHATTERED!`, '#FDE047');
            cb.pushEvent(sim, 'trap_boss_defeat', 1);
            cb.pushEvent(sim, 'gate_unlock', 1);
          } else {
            boss.phase = Math.min(3, boss.sealsActivated + 1) as 1 | 2 | 3;
            const nextSeal = boss.seals.find((s) => !s.activated && !s.visible);
            if (nextSeal) nextSeal.visible = true;
            cb.spawnFloatingText(
              sim,
              seal.x,
              seal.y - 26,
              `SEAL ${boss.sealsActivated}/${boss.sealsRequired} · PHASE ${boss.phase}`,
              '#38BDF8',
            );
          }
        }
      }
    }

    // Step all active Trap Boss hazards (always telegraph -> active -> fade)
    for (let i = boss.hazards.length - 1; i >= 0; i--) {
      const hz = boss.hazards[i];
      if (hz.state === 'telegraph') {
        hz.timer -= dt;
        if (hz.timer <= 0) {
          hz.state = 'active';
          hz.timer = hz.maxTimer;
          if (hz.kind === 'crusher') {
            cb.pushEvent(sim, 'crusher_lock', 0.85);
          } else {
            cb.pushEvent(sim, 'hidden_trap_snap', 0.75);
          }
        }
      } else if (hz.state === 'active') {
        hz.timer -= dt;
        if (hz.kind === 'crusher') {
          hz.y = Math.min(GROUND_Y - hz.h, hz.y + hz.vy * dt);
          if (hz.y >= GROUND_Y - hz.h && hz.vy > 0) {
            hz.vy = 0;
            cb.addTrauma(sim, 0.28);
            cb.pushEvent(sim, 'crusher_slam', 0.85);
            cb.spawnParticles(sim, hz.x + hz.w * 0.5, GROUND_Y, 12, '#CBD5E1', 50, 175, 220, 2.5, 5);
          }
        } else if (hz.kind === 'shadow_wall') {
          hz.x += hz.vx * dt;
        }

        // Forgiving inset hitbox during active frames only
        if (
          sim.pendingEndPhase === null &&
          aabbOverlap(p.x + 6, p.y + 6, p.w - 12, p.h - 8, hz.x + 5, hz.y + 5, hz.w - 10, hz.h - 8)
        ) {
          cb.triggerPlayerHit(sim, `Defeated by ${boss.name}`);
        }

        if (hz.timer <= 0) {
          hz.state = 'fade';
          hz.timer = 0.16;
        }
      } else {
        hz.timer -= dt;
        if (hz.timer <= 0) {
          boss.hazards.splice(i, 1);
        }
      }
    }
  }
}

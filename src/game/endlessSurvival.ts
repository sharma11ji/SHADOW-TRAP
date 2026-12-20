import { WORLDS } from './constants';
import type {
  CollectibleDef,
  EndlessSurvivalState,
  JumpPadDef,
  LevelDef,
  PlatformDef,
  RuntimeBreakable,
  RuntimeJumpPad,
  RuntimePlatform,
  RuntimeTrap,
  SimulationState,
  TrapDef,
  WorldId,
} from './types';

const ENDLESS_FLOOR_Y = 612;
const ENDLESS_MIN_Y = 360;
const ENDLESS_MAX_Y = 612;
const PIXELS_PER_METER = 28;

function nextRng(state: { s: number }): number {
  state.s = (Math.imul(state.s, 1664525) + 1013904223) >>> 0;
  return state.s / 4294967296;
}

export function computeEndlessDifficulty(distanceM: number, elapsedSec: number): {
  tier: number;
  speedScale: number;
} {
  const progressFactor = distanceM / 120 + elapsedSec / 35;
  const tier = Math.max(1, Math.min(6, 1 + Math.floor(progressFactor)));
  const speedScale = Number(Math.min(1.65, 1 + progressFactor * 0.11).toFixed(3));
  return { tier, speedScale };
}

export function computeEndlessScore(
  distanceM: number,
  elapsedSec: number,
  coinsCollected: number,
  gemsCollected: number,
  trapsPassed: number,
): number {
  return Math.max(
    0,
    Math.floor(
      distanceM * 10 +
        elapsedSec * 5 +
        coinsCollected * 25 +
        gemsCollected * 100 +
        trapsPassed * 15,
    ),
  );
}

interface GeneratedChunk {
  kind: string;
  endX: number;
  endY: number;
  platforms: PlatformDef[];
  traps: TrapDef[];
  jumpPads: JumpPadDef[];
  coins: CollectibleDef[];
  gems: CollectibleDef[];
  breakables: Array<{
    id: string;
    kind: 'urn' | 'crystal';
    x: number;
    y: number;
    w: number;
    h: number;
    hp: number;
    loot: 'heart' | 'energy' | 'coins';
  }>;
}

/**
 * Generates one mathematically fair, playable endless trap sequence chunk.
 * Invariants guaranteed on every chunk:
 * - Horizontal jump gap <= 148px (well within jump + double jump + dash)
 * - Vertical climb step <= 105px (or assisted by Jump Pad)
 * - Every solid landing zone >= 128px wide with >= 40px trap-free entry margin
 */
export function generateEndlessChunk(
  chunkIndex: number,
  startX: number,
  startY: number,
  seed: number,
  tier: number,
  speedScale: number,
  lastKind: string,
): GeneratedChunk {
  const rngState = { s: (seed ^ Math.imul(chunkIndex + 1, 0x9e3779b9)) >>> 0 };
  const rand = () => nextRng(rngState);

  const platforms: PlatformDef[] = [];
  const traps: TrapDef[] = [];
  const jumpPads: JumpPadDef[] = [];
  const coins: CollectibleDef[] = [];
  const gems: CollectibleDef[] = [];
  const breakables: GeneratedChunk['breakables'] = [];

  // Every 6th chunk is a rewarding Sanctuary Rest Ledge with bonus coins & heart/energy urn
  if (chunkIndex > 0 && chunkIndex % 6 === 0) {
    const gap = 88;
    const x = startX + gap;
    const y = Math.max(460, Math.min(ENDLESS_MAX_Y, startY));
    const w = 260;
    platforms.push({ id: `es_sanc_${chunkIndex}`, x, y, w, h: 808 - y, kind: 'solid' });
    coins.push(
      { id: `es_sc_${chunkIndex}_1`, x: x + 76, y: y - 48 },
      { id: `es_sc_${chunkIndex}_2`, x: x + 124, y: y - 62 },
      { id: `es_sc_${chunkIndex}_3`, x: x + 172, y: y - 48 },
    );
    gems.push({ id: `es_sg_${chunkIndex}`, x: x + 124, y: y - 102 });
    breakables.push({
      id: `es_urn_${chunkIndex}`,
      kind: 'urn',
      x: x + 206,
      y: y - 36,
      w: 32,
      h: 36,
      hp: 15,
      loot: chunkIndex % 12 === 0 ? 'heart' : 'energy',
    });
    return {
      kind: 'sanctuary_ledge',
      endX: x + w,
      endY: y,
      platforms,
      traps,
      jumpPads,
      coins,
      gems,
      breakables,
    };
  }

  // Tier-gated obstacle pool for escalating variety & unpredictable trap combinations
  const tier1 = ['simple_spike_hop', 'stepped_arc', 'wide_gap_vault'];
  const tier2 = [...tier1, 'moving_bridge', 'pendulum_hall', 'pulsing_spikes', 'jump_pad_leap'];
  const tier3 = [...tier2, 'crumbling_steps', 'sawblade_deck', 'vertical_saw_corridor'];
  const tier4 = [...tier3, 'pendulum_saw_combo', 'crumble_spike_gauntlet', 'moving_saw_relay'];

  const pool = tier <= 1 ? tier1 : tier === 2 ? tier2 : tier === 3 ? tier3 : tier4;
  let kind = pool[Math.floor(rand() * pool.length)];
  if (kind === lastKind && pool.length > 1) {
    kind = pool[(pool.indexOf(kind) + 1) % pool.length];
  }

  const gap = Math.round(Math.min(144, 84 + rand() * (34 + tier * 6)));
  const rawDeltaY = Math.round((rand() - 0.5) * 96);
  const nextY = Math.max(ENDLESS_MIN_Y, Math.min(ENDLESS_MAX_Y, startY + rawDeltaY));
  const x0 = startX + gap;

  if (kind === 'simple_spike_hop') {
    const w = 300;
    platforms.push({ id: `es_p_${chunkIndex}`, x: x0, y: nextY, w, h: 808 - nextY, kind: 'solid' });
    traps.push({
      id: `es_t_${chunkIndex}`,
      kind: 'spikes',
      x: x0 + 124,
      y: nextY - 22,
      w: 48,
      h: 22,
    });
    coins.push(
      { id: `es_c_${chunkIndex}_1`, x: x0 + 148, y: nextY - 78 },
      { id: `es_c_${chunkIndex}_2`, x: x0 + 220, y: nextY - 46 },
    );
    return { kind, endX: x0 + w, endY: nextY, platforms, traps, jumpPads, coins, gems, breakables };
  }

  if (kind === 'stepped_arc') {
    const w1 = 160;
    const w2 = 190;
    const y2 = Math.max(ENDLESS_MIN_Y, nextY - 64);
    const x2 = x0 + w1 + 96;
    platforms.push(
      { id: `es_p_${chunkIndex}_a`, x: x0, y: nextY, w: w1, h: 808 - nextY, kind: 'solid' },
      { id: `es_p_${chunkIndex}_b`, x: x2, y: y2, w: w2, h: 808 - y2, kind: 'solid' },
    );
    coins.push(
      { id: `es_c_${chunkIndex}_1`, x: x0 + 80, y: nextY - 46 },
      { id: `es_c_${chunkIndex}_2`, x: x2 + 95, y: y2 - 50 },
    );
    return { kind, endX: x2 + w2, endY: y2, platforms, traps, jumpPads, coins, gems, breakables };
  }

  if (kind === 'wide_gap_vault' || kind === 'jump_pad_leap') {
    const w1 = 152;
    const highY = Math.max(ENDLESS_MIN_Y, nextY - 82);
    const x2 = x0 + w1 + 140;
    const w2 = 240;
    platforms.push(
      { id: `es_p_${chunkIndex}_a`, x: x0, y: nextY, w: w1, h: 808 - nextY, kind: 'solid' },
      { id: `es_p_${chunkIndex}_b`, x: x2, y: highY, w: w2, h: 808 - highY, kind: 'solid' },
    );
    jumpPads.push({
      id: `es_jp_${chunkIndex}`,
      x: x0 + w1 - 62,
      y: nextY - 14,
      w: 46,
      power: -840,
    });
    if (tier >= 2) {
      traps.push({
        id: `es_t_${chunkIndex}`,
        kind: 'spikes',
        x: x2 + 106,
        y: highY - 22,
        w: 44,
        h: 22,
      });
    }
    coins.push(
      { id: `es_c_${chunkIndex}_1`, x: x0 + w1 + 52, y: highY - 76 },
      { id: `es_c_${chunkIndex}_2`, x: x2 + 128, y: highY - 72 },
    );
    return { kind, endX: x2 + w2, endY: highY, platforms, traps, jumpPads, coins, gems, breakables };
  }

  if (kind === 'moving_bridge') {
    const bridgeW = 104;
    const landX = x0 + bridgeW + 132;
    const landW = 210;
    platforms.push(
      {
        id: `es_mv_${chunkIndex}`,
        x: x0,
        y: nextY,
        w: bridgeW,
        h: 24,
        kind: 'moving',
        moveDx: 88,
        moveDy: 0,
        moveSpeed: Number((1.35 * speedScale).toFixed(2)),
      },
      { id: `es_land_${chunkIndex}`, x: landX, y: nextY, w: landW, h: 808 - nextY, kind: 'solid' },
    );
    coins.push({ id: `es_c_${chunkIndex}_1`, x: x0 + 96, y: nextY - 56 });
    return { kind, endX: landX + landW, endY: nextY, platforms, traps, jumpPads, coins, gems, breakables };
  }

  if (kind === 'pendulum_hall') {
    const w = 340;
    platforms.push({ id: `es_p_${chunkIndex}`, x: x0, y: nextY, w, h: 808 - nextY, kind: 'solid' });
    traps.push({
      id: `es_pend_${chunkIndex}`,
      kind: 'pendulum',
      x: x0 + 170,
      y: Math.max(120, nextY - 190),
      w: 28,
      h: 28,
      armLength: 132,
      swingAngle: 0.72,
      period: Math.max(1.55, Number((2.5 / speedScale).toFixed(2))),
      cycleOffset: chunkIndex * 0.7,
    });
    coins.push(
      { id: `es_c_${chunkIndex}_1`, x: x0 + 115, y: nextY - 48 },
      { id: `es_c_${chunkIndex}_2`, x: x0 + 225, y: nextY - 48 },
    );
    return { kind, endX: x0 + w, endY: nextY, platforms, traps, jumpPads, coins, gems, breakables };
  }

  if (kind === 'pulsing_spikes') {
    const w = 350;
    platforms.push({ id: `es_p_${chunkIndex}`, x: x0, y: nextY, w, h: 808 - nextY, kind: 'solid' });
    traps.push(
      {
        id: `es_ps_${chunkIndex}_a`,
        kind: 'timed_spikes',
        x: x0 + 96,
        y: nextY - 22,
        w: 48,
        h: 22,
        period: Math.max(1.85, Number((2.65 / speedScale).toFixed(2))),
        cycleOffset: 0,
      },
      {
        id: `es_ps_${chunkIndex}_b`,
        kind: 'timed_spikes',
        x: x0 + 214,
        y: nextY - 22,
        w: 48,
        h: 22,
        period: Math.max(1.85, Number((2.65 / speedScale).toFixed(2))),
        cycleOffset: 1.0,
      },
    );
    coins.push({ id: `es_c_${chunkIndex}_1`, x: x0 + 178, y: nextY - 62 });
    return { kind, endX: x0 + w, endY: nextY, platforms, traps, jumpPads, coins, gems, breakables };
  }

  if (kind === 'crumbling_steps') {
    const s2x = x0 + 174;
    const landX = s2x + 174;
    const landW = 200;
    platforms.push(
      { id: `es_cr_${chunkIndex}_1`, x: x0, y: nextY, w: 96, h: 24, kind: 'crumble' },
      { id: `es_cr_${chunkIndex}_2`, x: s2x, y: nextY - 18, w: 96, h: 24, kind: 'fragile_bridge' },
      { id: `es_cr_${chunkIndex}_land`, x: landX, y: nextY, w: landW, h: 808 - nextY, kind: 'solid' },
    );
    coins.push(
      { id: `es_c_${chunkIndex}_1`, x: x0 + 48, y: nextY - 46 },
      { id: `es_c_${chunkIndex}_2`, x: s2x + 48, y: nextY - 64 },
    );
    return { kind, endX: landX + landW, endY: nextY, platforms, traps, jumpPads, coins, gems, breakables };
  }

  if (kind === 'sawblade_deck') {
    const w = 360;
    platforms.push({ id: `es_p_${chunkIndex}`, x: x0, y: nextY, w, h: 808 - nextY, kind: 'solid' });
    traps.push({
      id: `es_saw_${chunkIndex}`,
      kind: 'sawblade',
      x: x0 + 166,
      y: nextY - 28,
      w: 28,
      h: 28,
      moveDx: 92,
      period: Math.max(1.75, Number((2.9 / speedScale).toFixed(2))),
      cycleOffset: chunkIndex * 0.4,
    });
    coins.push(
      { id: `es_c_${chunkIndex}_1`, x: x0 + 140, y: nextY - 82 },
      { id: `es_c_${chunkIndex}_2`, x: x0 + 220, y: nextY - 82 },
    );
    return { kind, endX: x0 + w, endY: nextY, platforms, traps, jumpPads, coins, gems, breakables };
  }

  if (kind === 'vertical_saw_corridor') {
    const w = 350;
    platforms.push({ id: `es_p_${chunkIndex}`, x: x0, y: nextY, w, h: 808 - nextY, kind: 'solid' });
    traps.push({
      id: `es_vsaw_${chunkIndex}`,
      kind: 'sawblade',
      x: x0 + 162,
      y: nextY - 78,
      w: 28,
      h: 28,
      moveDy: 52,
      period: Math.max(1.65, Number((2.6 / speedScale).toFixed(2))),
      cycleOffset: chunkIndex * 0.55,
    });
    coins.push({ id: `es_c_${chunkIndex}_1`, x: x0 + 175, y: nextY - 52 });
    return { kind, endX: x0 + w, endY: nextY, platforms, traps, jumpPads, coins, gems, breakables };
  }

  if (kind === 'pendulum_saw_combo') {
    const w = 420;
    platforms.push({ id: `es_p_${chunkIndex}`, x: x0, y: nextY, w, h: 808 - nextY, kind: 'solid' });
    traps.push(
      {
        id: `es_pend_${chunkIndex}`,
        kind: 'pendulum',
        x: x0 + 135,
        y: Math.max(120, nextY - 190),
        w: 28,
        h: 28,
        armLength: 130,
        swingAngle: 0.68,
        period: Math.max(1.6, Number((2.45 / speedScale).toFixed(2))),
        cycleOffset: 0.2,
      },
      {
        id: `es_saw_${chunkIndex}`,
        kind: 'sawblade',
        x: x0 + 295,
        y: nextY - 28,
        w: 28,
        h: 28,
        moveDx: 56,
        period: Math.max(1.65, Number((2.5 / speedScale).toFixed(2))),
        cycleOffset: 0.6,
      },
    );
    gems.push({ id: `es_g_${chunkIndex}`, x: x0 + 215, y: nextY - 96 });
    return { kind, endX: x0 + w, endY: nextY, platforms, traps, jumpPads, coins, gems, breakables };
  }

  if (kind === 'crumble_spike_gauntlet') {
    const landX = x0 + 180;
    const landW = 310;
    platforms.push(
      { id: `es_cr_${chunkIndex}`, x: x0, y: nextY, w: 98, h: 24, kind: 'crumble' },
      { id: `es_land_${chunkIndex}`, x: landX, y: nextY, w: landW, h: 808 - nextY, kind: 'solid' },
    );
    traps.push({
      id: `es_tsp_${chunkIndex}`,
      kind: 'timed_spikes',
      x: landX + 136,
      y: nextY - 22,
      w: 52,
      h: 22,
      period: Math.max(1.75, Number((2.55 / speedScale).toFixed(2))),
      cycleOffset: 0.4,
    });
    coins.push(
      { id: `es_c_${chunkIndex}_1`, x: x0 + 49, y: nextY - 46 },
      { id: `es_c_${chunkIndex}_2`, x: landX + 228, y: nextY - 52 },
    );
    return { kind, endX: landX + landW, endY: nextY, platforms, traps, jumpPads, coins, gems, breakables };
  }

  // moving_saw_relay
  const bridgeW = 104;
  const landX = x0 + bridgeW + 132;
  const landW = 290;
  platforms.push(
    {
      id: `es_mv_${chunkIndex}`,
      x: x0,
      y: nextY,
      w: bridgeW,
      h: 24,
      kind: 'moving',
      moveDx: 88,
      moveDy: 0,
      moveSpeed: Number((1.45 * speedScale).toFixed(2)),
    },
    { id: `es_land_${chunkIndex}`, x: landX, y: nextY, w: landW, h: 808 - nextY, kind: 'solid' },
  );
  traps.push({
    id: `es_saw_${chunkIndex}`,
    kind: 'sawblade',
    x: landX + 148,
    y: nextY - 28,
    w: 28,
    h: 28,
    moveDx: 66,
    period: Math.max(1.65, Number((2.55 / speedScale).toFixed(2))),
    cycleOffset: 0.3,
  });
  coins.push(
    { id: `es_c_${chunkIndex}_1`, x: x0 + 96, y: nextY - 56 },
    { id: `es_c_${chunkIndex}_2`, x: landX + 145, y: nextY - 78 },
  );
  return { kind, endX: landX + landW, endY: nextY, platforms, traps, jumpPads, coins, gems, breakables };
}

/**
 * Builds the initial Endless Survival corridor LevelDef with a guaranteed-safe starting sanctuary
 * and 4 starter obstacle chunks ahead.
 */
export function buildEndlessSurvivalInitialLevel(
  seed: number = Date.now() & 0x7fffffff,
  worldId: WorldId = 'shadow',
): LevelDef {
  const world = WORLDS.find((w) => w.id === worldId) ?? WORLDS[4];
  const platforms: PlatformDef[] = [
    // Safe starting sanctuary (0..520, zero traps — safe to stand idle at start)
    { id: 'es_start', x: 0, y: ENDLESS_FLOOR_Y, w: 520, h: 196, kind: 'solid' },
  ];
  const traps: TrapDef[] = [];
  const jumpPads: JumpPadDef[] = [];
  const coins: CollectibleDef[] = [
    { id: 'es_start_c1', x: 300, y: ENDLESS_FLOOR_Y - 48 },
    { id: 'es_start_c2', x: 360, y: ENDLESS_FLOOR_Y - 48 },
  ];
  const gems: CollectibleDef[] = [];
  const breakables: LevelDef['breakables'] = [];

  let cursorX = 520;
  let cursorY = ENDLESS_FLOOR_Y;
  let lastKind = '';

  for (let i = 0; i < 4; i++) {
    const chunk = generateEndlessChunk(i, cursorX, cursorY, seed, 1, 1.0, lastKind);
    platforms.push(...chunk.platforms);
    traps.push(...chunk.traps);
    jumpPads.push(...chunk.jumpPads);
    coins.push(...chunk.coins);
    gems.push(...chunk.gems);
    breakables.push(...chunk.breakables);
    cursorX = chunk.endX;
    cursorY = chunk.endY;
    lastKind = chunk.kind;
  }

  return {
    number: 98,
    worldId: world.id,
    worldIndex: world.index,
    stageInWorld: 1,
    title: 'Endless Survival',
    archetype: 'endless_survival',
    weather: 'ash',
    parTimeSec: 999,
    hindiHint: 'बढ़ते जालों से बचते हुए यथासंभव दूर तक जीवित रहें!',
    width: Math.max(4000, cursorX + 2400),
    height: 760,
    spawnX: 120,
    spawnY: ENDLESS_FLOOR_Y - 46,
    shadowDelay: 9999, // Endless Survival is driven by escalating trap sequences, not Shadow Copy
    platforms,
    hiddenWalls: [],
    jumpPads,
    breakables,
    traps,
    enemies: [],
    keys: [],
    coins,
    gems,
    checkpoints: [],
    exitGate: { x: -600, y: -600, w: 1, h: 1 },
  };
}

export function createEndlessSurvivalState(
  level: LevelDef,
  seed: number = Date.now() & 0x7fffffff,
  bestScoreSnapshot = 0,
): EndlessSurvivalState {
  let maxPlatEnd = 520;
  for (const p of level.platforms) {
    if (p.x + p.w > maxPlatEnd) maxPlatEnd = p.x + p.w;
  }
  return {
    seed,
    chunkIndex: 4,
    nextChunkX: maxPlatEnd,
    maxPlayerX: level.spawnX,
    distanceM: 0,
    score: 0,
    difficultyTier: 1,
    speedScale: 1.0,
    trapsPassed: 0,
    lastChunkKind: 'simple_spike_hop',
    bestScoreSnapshot,
  };
}

/**
 * Advances Endless Survival progress, streams new fair chunks ahead of the camera,
 * and prunes far-behind entities to keep Android performance locked at 60fps.
 */
export function updateEndlessSurvivalCorridor(sim: SimulationState): void {
  if (sim.gameMode !== 'endless_survival' || !sim.endlessSurvival) return;
  const es = sim.endlessSurvival;

  if (sim.player.x > es.maxPlayerX) {
    es.maxPlayerX = sim.player.x;
  }

  es.distanceM = Math.max(0, Math.floor((es.maxPlayerX - sim.level.spawnX) / PIXELS_PER_METER));
  const diff = computeEndlessDifficulty(es.distanceM, sim.elapsedTime);
  es.difficultyTier = diff.tier;
  es.speedScale = diff.speedScale;

  // Count passed traps monotonically
  let passedNow = 0;
  for (const t of sim.traps) {
    if (t.x + t.w < sim.player.x - 16) passedNow += 1;
  }
  if (passedNow > es.trapsPassed) {
    es.trapsPassed = passedNow;
  }

  es.score = computeEndlessScore(
    es.distanceM,
    sim.elapsedTime,
    sim.coinsCollected.size,
    sim.gemsCollected.size,
    es.trapsPassed,
  );

  // Stream ahead so player always sees >= 1800px of corridor ahead
  const horizonX = Math.max(sim.cameraX, sim.player.x) + 1850;
  while (es.nextChunkX < horizonX) {
    const lastPlat = sim.platforms[sim.platforms.length - 1];
    const startY = lastPlat ? lastPlat.baseY : ENDLESS_FLOOR_Y;
    const chunk = generateEndlessChunk(
      es.chunkIndex,
      es.nextChunkX,
      startY,
      es.seed,
      es.difficultyTier,
      es.speedScale,
      es.lastChunkKind,
    );

    for (const p of chunk.platforms) {
      const rp: RuntimePlatform = {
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
      };
      sim.platforms.push(rp);
      sim.level.platforms.push(p);
    }

    for (const t of chunk.traps) {
      const rt: RuntimeTrap = {
        ...t,
        timer: t.cycleOffset ?? 0,
        state: t.kind === 'spikes' || t.kind === 'sawblade' ? 'active' : 'idle',
        bobX: t.x,
        bobY: t.y + (t.armLength ?? 160),
        angle: 0,
        baseX: t.x,
        baseY: t.y,
      };
      sim.traps.push(rt);
      sim.level.traps.push(t);
    }

    for (const jp of chunk.jumpPads) {
      const rjp: RuntimeJumpPad = { ...jp, bounceTimer: 0 };
      sim.jumpPads.push(rjp);
      sim.level.jumpPads?.push(jp);
    }

    for (const b of chunk.breakables) {
      const rb: RuntimeBreakable = {
        ...b,
        maxHp: b.hp,
        broken: false,
        hitFlashTimer: 0,
      };
      sim.breakables.push(rb);
      sim.level.breakables?.push(b);
    }

    sim.level.coins.push(...chunk.coins);
    if (!sim.level.gems) sim.level.gems = [];
    sim.level.gems.push(...chunk.gems);

    es.nextChunkX = chunk.endX;
    es.chunkIndex += 1;
    es.lastChunkKind = chunk.kind;
    sim.level.width = Math.max(sim.level.width, es.nextChunkX + 2000);
  }

  // Prune far-behind geometry to keep memory & collision checks O(1) on Android
  const pruneX = Math.min(sim.cameraX, sim.player.x) - 950;
  if (pruneX > 200 && sim.platforms.length > 26) {
    sim.platforms = sim.platforms.filter((p) => p.x + p.w > pruneX);
    sim.traps = sim.traps.filter((t) => t.x + t.w + (t.moveDx ?? 0) > pruneX);
    sim.jumpPads = sim.jumpPads.filter((jp) => jp.x + jp.w > pruneX);
    sim.breakables = sim.breakables.filter((b) => b.x + b.w > pruneX);
    sim.level.coins = sim.level.coins.filter((c) => c.x > pruneX);
    if (sim.level.gems) {
      sim.level.gems = sim.level.gems.filter((g) => g.x > pruneX);
    }
  }
}

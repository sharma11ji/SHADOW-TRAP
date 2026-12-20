import type {
  CascadeSpikeNode,
  DisappearingFloor,
  FakeSafeZone,
  GameEventType,
  HiddenProximityTrap,
  InputState,
  LevelDef,
  LevelMechanicProfile,
  PlatformDef,
  PrecisionMechanicId,
  PrecisionWorldState,
  ReactiveObstacle,
  SimulationState,
  SurpriseEndingEvent,
} from './types';

export interface PrecisionCallbacks {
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

export interface WalkablePrecisionFloor {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  sourceKind: 'disappearing' | 'fake_safe' | 'jump_shifter';
  id: string;
}

const ALL_MECHANICS_PROGRESSION: PrecisionMechanicId[] = [
  'cascade_spikes',
  'disappearing_floors',
  'fake_safe_zones',
  'hidden_traps',
  'reactive_obstacles',
  'moving_combos',
  'surprise_endings',
];

function seededHash(seed: number): number {
  let x = (seed ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 0xffffffff;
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

/**
 * Progressive mechanic schedule across all 50 levels (plus Secret Boss 51),
 * strictly aligned with the 5-World Campaign Progression:
 * - World 1 (1-10, The Awakening): Core movement, spikes, gaps, moving combos & cascade spikes.
 * - World 2 (11-20, The Deception): Hidden traps, disappearing floors, fake safe zones & fake exits.
 * - World 3 (21-30, The Hunt): Reactive traps, timed/reversing platforms & intelligent sequences.
 * - World 4 (31-40, The Nightmare): Multi-stage hazards, env shifts & precision combinations.
 * - World 5 (41-50, The Final Shadow): Hardest mastery combinations & boss-style finales.
 */
export function getLevelMechanicProfile(levelNumber: number): LevelMechanicProfile {
  const n = Math.max(1, Math.floor(levelNumber));
  const difficultyTier = Math.min(10, Math.max(1, Math.ceil(n / 5)));
  const cadenceMultiplier = Number((0.86 + (difficultyTier - 1) * 0.048).toFixed(3));

  // World 1: THE AWAKENING (1-10) — Pure core learning: no hidden traps, fake safe zones, or vanishing floors
  if (n <= 10) {
    if (n <= 2) {
      return {
        levelNumber: n,
        primaryMechanic: 'cascade_spikes',
        activeMechanics: [],
        difficultyTier,
        cadenceMultiplier,
        hasSurpriseEnding: false,
      };
    }
    if (n <= 5) {
      return {
        levelNumber: n,
        primaryMechanic: 'cascade_spikes',
        activeMechanics: n === 5 ? ['cascade_spikes', 'moving_combos'] : ['cascade_spikes'],
        difficultyTier,
        cadenceMultiplier,
        hasSurpriseEnding: false,
      };
    }
    return {
      levelNumber: n,
      primaryMechanic: 'moving_combos',
      activeMechanics: ['moving_combos', 'cascade_spikes'],
      difficultyTier,
      cadenceMultiplier,
      hasSurpriseEnding: false,
    };
  }

  // World 2: THE DECEPTION (11-20) — Hidden traps, disappearing floors, fake safe zones & fake exits
  if (n <= 20) {
    if (n === 11) {
      return {
        levelNumber: n,
        primaryMechanic: 'hidden_traps',
        activeMechanics: ['hidden_traps', 'cascade_spikes'],
        difficultyTier,
        cadenceMultiplier,
        hasSurpriseEnding: false,
      };
    }
    if (n <= 13) {
      return {
        levelNumber: n,
        primaryMechanic: 'disappearing_floors',
        activeMechanics: ['disappearing_floors', 'hidden_traps'],
        difficultyTier,
        cadenceMultiplier,
        hasSurpriseEnding: false,
      };
    }
    if (n === 14) {
      return {
        levelNumber: n,
        primaryMechanic: 'fake_safe_zones',
        activeMechanics: ['fake_safe_zones', 'disappearing_floors', 'hidden_traps'],
        difficultyTier,
        cadenceMultiplier,
        hasSurpriseEnding: false,
      };
    }
    if (n === 15) {
      return {
        levelNumber: n,
        primaryMechanic: 'surprise_endings',
        activeMechanics: ['disappearing_floors', 'fake_safe_zones', 'hidden_traps', 'surprise_endings'],
        difficultyTier,
        cadenceMultiplier,
        hasSurpriseEnding: true,
      };
    }
    const w2Cycle: PrecisionMechanicId[] = ['hidden_traps', 'disappearing_floors', 'fake_safe_zones', 'surprise_endings'];
    const primaryMechanic = w2Cycle[(n - 16) % w2Cycle.length];
    const hasSurpriseEnding = n >= 15 && n % 2 === 1;
    return {
      levelNumber: n,
      primaryMechanic,
      activeMechanics: [
        'hidden_traps',
        'disappearing_floors',
        'fake_safe_zones',
        ...(hasSurpriseEnding ? (['surprise_endings'] as PrecisionMechanicId[]) : []),
      ],
      difficultyTier,
      cadenceMultiplier,
      hasSurpriseEnding,
    };
  }

  // World 3: THE HUNT (21-30) — Reactive obstacles, moving combos & combined sequences
  if (n <= 30) {
    const w3Cycle: PrecisionMechanicId[] = ['reactive_obstacles', 'moving_combos', 'cascade_spikes', 'disappearing_floors'];
    const primaryMechanic = n === 25 ? 'reactive_obstacles' : w3Cycle[(n - 21) % w3Cycle.length];
    const hasSurpriseEnding = n === 25 || n === 27 || n === 29;
    return {
      levelNumber: n,
      primaryMechanic,
      activeMechanics: [
        'reactive_obstacles',
        'moving_combos',
        'cascade_spikes',
        'disappearing_floors',
        ...(n >= 23 ? (['hidden_traps'] as PrecisionMechanicId[]) : []),
        ...(hasSurpriseEnding ? (['surprise_endings'] as PrecisionMechanicId[]) : []),
      ],
      difficultyTier,
      cadenceMultiplier,
      hasSurpriseEnding,
    };
  }

  // World 4: THE NIGHTMARE (31-40) — Complex hazards, multi-stage precision, all mechanics layered
  if (n <= 40) {
    const w4Cycle: PrecisionMechanicId[] = [
      'reactive_obstacles',
      'disappearing_floors',
      'fake_safe_zones',
      'hidden_traps',
      'surprise_endings',
    ];
    const primaryMechanic = n === 35 ? 'surprise_endings' : w4Cycle[(n - 31) % w4Cycle.length];
    const hasSurpriseEnding = n >= 35 || n % 2 === 1;
    return {
      levelNumber: n,
      primaryMechanic,
      activeMechanics: [
        'cascade_spikes',
        'disappearing_floors',
        'fake_safe_zones',
        'hidden_traps',
        'reactive_obstacles',
        'moving_combos',
        ...(hasSurpriseEnding ? (['surprise_endings'] as PrecisionMechanicId[]) : []),
      ],
      difficultyTier,
      cadenceMultiplier,
      hasSurpriseEnding,
    };
  }

  // World 5: THE FINAL SHADOW (41-51) — Peak mastery trap combinations
  const primaryIdx = (n - 41) % ALL_MECHANICS_PROGRESSION.length;
  const primaryMechanic = n === 45 || n === 50 ? 'surprise_endings' : ALL_MECHANICS_PROGRESSION[primaryIdx];
  const hasSurpriseEnding = n % 2 === 1 || n >= 45;
  return {
    levelNumber: n,
    primaryMechanic,
    activeMechanics: [...ALL_MECHANICS_PROGRESSION],
    difficultyTier,
    cadenceMultiplier,
    hasSurpriseEnding,
  };
}

function isZoneClearOfCriticalPoints(
  level: LevelDef,
  x: number,
  w: number,
  extraPadding = 0,
): boolean {
  const cx = x + w * 0.5;
  // Never interfere with player spawn safety zone
  if (cx < level.spawnX + 250) return false;
  // Never overlap checkpoints
  for (const cp of level.checkpoints) {
    if (Math.abs(cx - cp.x) < 105 + extraPadding) return false;
  }
  // Never bury exit gate itself
  const gateCx = level.exitGate.x + level.exitGate.w * 0.5;
  if (Math.abs(cx - gateCx) < 92) return false;
  // Avoid overlapping existing static traps directly
  for (const tr of level.traps) {
    if (x < tr.x + tr.w + 26 && x + w > tr.x - 26) return false;
  }
  // Avoid overlapping keys or jump pads directly
  for (const key of level.keys) {
    if (Math.abs(cx - key.x) < 46) return false;
  }
  for (const jp of level.jumpPads ?? []) {
    if (x < jp.x + jp.w + 24 && x + w > jp.x - 24) return false;
  }
  return true;
}

function findSafeWalkablePlatforms(level: LevelDef): PlatformDef[] {
  return level.platforms
    .filter(
      (p) =>
        p.kind === 'solid' &&
        p.w >= 140 &&
        p.y >= 240 &&
        p.y <= 660 &&
        p.x + p.w > level.spawnX + 280,
    )
    .sort((a, b) => a.x - b.x);
}

/**
 * Deterministically builds fair, skill-based precision platformer traps,
 * disappearing floors, fake safe zones, reactive obstacles, and surprise endings
 * tailored to each level's actual geometry.
 */
export function createPrecisionWorldState(level: LevelDef): PrecisionWorldState {
  const profile = getLevelMechanicProfile(level.number);
  const disappearingFloors: DisappearingFloor[] = [];
  const fakeSafeZones: FakeSafeZone[] = [];
  const hiddenTraps: HiddenProximityTrap[] = [];
  const reactiveObstacles: ReactiveObstacle[] = [];
  const cascadeSpikes: CascadeSpikeNode[] = [];
  let surpriseEnding: SurpriseEndingEvent | null = null;

  // Bespoke Special Challenge & Boss Trap arenas use their own hand-tuned layouts
  if (level.specialChallengeId) {
    if (level.specialChallengeId === 'sp_invisible_labyrinth') {
      hiddenTraps.push(
        {
          id: 'ht_inv_1',
          kind: 'pop_spikes',
          x: 780,
          y: 552 - 20,
          w: 44,
          h: 20,
          triggerRadius: 112,
          telegraphSec: 0.42,
          activeSec: 0.72,
          rearmSec: 1.65,
          state: 'dormant',
          timer: 0,
          projX: 802,
          projY: 550,
          projVy: 0,
        },
        {
          id: 'ht_inv_2',
          kind: 'pop_spikes',
          x: 1580,
          y: 520 - 20,
          w: 44,
          h: 20,
          triggerRadius: 112,
          telegraphSec: 0.42,
          activeSec: 0.72,
          rearmSec: 1.65,
          state: 'dormant',
          timer: 0,
          projX: 1602,
          projY: 518,
          projVy: 0,
        },
      );
    }
    return {
      profile,
      disappearingFloors,
      fakeSafeZones,
      hiddenTraps,
      reactiveObstacles,
      cascadeSpikes,
      surpriseEnding,
      jumpToggleCount: 0,
      victoryBurstTimer: 0,
      quickRestartFlash: 0,
    };
  }

  const occupiedRanges: Array<{ x: number; w: number; y: number }> = [];
  const isSlotFree = (x: number, w: number, y: number, pad = 42): boolean => {
    for (const r of occupiedRanges) {
      if (Math.abs(r.y - y) < 88 && x < r.x + r.w + pad && x + w > r.x - pad) {
        return false;
      }
    }
    return true;
  };
  const claimSlot = (x: number, w: number, y: number) => {
    occupiedRanges.push({ x, w, y });
  };
  const isLedgeClearOfPlatforms = (x: number, y: number, w: number, h: number): boolean => {
    for (const p of level.platforms) {
      if (x < p.x + p.w + 8 && x + w > p.x - 8) {
        if (y - 58 < p.y + p.h && y + h + 8 > p.y) {
          return false;
        }
      }
    }
    return true;
  };

  // Boss arenas (World 2+) get optional elevated rhythm platforms
  if (level.boss) {
    const b = level.boss;
    const span = b.arenaMaxX - b.arenaMinX;
    if (level.number >= 20 && span >= 360) {
      const midX = b.arenaMinX + span * 0.5;
      disappearingFloors.push(
        {
          id: `df_boss_l_${level.number}`,
          x: Math.round(midX - 185),
          y: b.floorY - 122,
          w: 96,
          h: 20,
          cycleSec: 4.4,
          solidDuration: 2.35,
          warnDuration: 0.65,
          phaseOffset: 0,
          timer: 0,
          state: 'solid',
          alpha: 1,
        },
        {
          id: `df_boss_r_${level.number}`,
          x: Math.round(midX + 89),
          y: b.floorY - 122,
          w: 96,
          h: 20,
          cycleSec: 4.4,
          solidDuration: 2.35,
          warnDuration: 0.65,
          phaseOffset: 2.2,
          timer: 2.2,
          state: 'solid',
          alpha: 1,
        },
      );
    }
    return {
      profile,
      disappearingFloors,
      fakeSafeZones,
      hiddenTraps,
      reactiveObstacles,
      cascadeSpikes,
      surpriseEnding: null,
      jumpToggleCount: 0,
      victoryBurstTimer: 0,
      quickRestartFlash: 0,
    };
  }

  const walkable = findSafeWalkablePlatforms(level);
  const active = new Set<PrecisionMechanicId>(profile.activeMechanics);
  const seedBase = level.number * 7919 + level.worldIndex * 104729;
  const speedScale = profile.cadenceMultiplier;

  // 1. INTELLIGENT CASCADE SPIKE WAVES (phased sequential timing patterns)
  if (active.has('cascade_spikes')) {
    const desiredGroups = level.number <= 4 ? 1 : Math.min(3, 1 + Math.floor(profile.difficultyTier / 4));
    let placedGroups = 0;
    for (let i = 0; i < walkable.length && placedGroups < desiredGroups; i++) {
      const idx = (i + Math.floor(seededHash(seedBase + i * 17) * walkable.length)) % walkable.length;
      const plat = walkable[idx];
      if (plat.w < 200) continue;
      const segments = level.number <= 2 ? 3 : Math.min(5, 3 + Math.floor(profile.difficultyTier / 4));
      const segW = 30;
      const totalW = segments * segW;
      const startX = Math.round(plat.x + Math.max(36, (plat.w - totalW) * (0.28 + seededHash(seedBase + i * 31) * 0.4)));
      if (startX + totalW > plat.x + plat.w - 28) continue;
      if (!isZoneClearOfCriticalPoints(level, startX, totalW)) continue;
      if (!isSlotFree(startX, totalW, plat.y)) continue;

      const period = Math.max(2.1, 3.1 / speedScale);
      const reverseDir = seededHash(seedBase + placedGroups * 73) > 0.5;
      const groupId = `cw_${level.number}_${placedGroups}`;
      for (let s = 0; s < segments; s++) {
        const order = reverseDir ? segments - 1 - s : s;
        const offset = (order * 0.26) % period;
        cascadeSpikes.push({
          id: `${groupId}_s${s}`,
          groupId,
          x: startX + s * segW,
          y: plat.y - 18,
          w: segW - 2,
          h: 18,
          period,
          phaseOffset: offset,
          timer: offset,
          state: 'idle',
        });
      }
      claimSlot(startX, totalW, plat.y);
      placedGroups += 1;
    }
  }

  // 2. DISAPPEARING FLOORS (phase-synced blinking stepping stones & elevated skill shortcuts)
  if (active.has('disappearing_floors')) {
    const desiredPairs = Math.min(3, 1 + Math.floor(profile.difficultyTier / 3));
    let placed = 0;
    for (let i = 0; i < walkable.length && placed < desiredPairs; i++) {
      const plat = walkable[(i + (level.number % Math.max(1, walkable.length))) % walkable.length];
      if (plat.w < 170) continue;
      const fx = Math.round(plat.x + 28 + seededHash(seedBase + 201 + i * 19) * Math.max(10, plat.w - 220));
      const fy = Math.max(200, plat.y - (86 + (i % 2) * 26));
      if (!isSlotFree(fx, 198, fy, 30)) continue;
      if (!isLedgeClearOfPlatforms(fx, fy, 88, 20) || !isLedgeClearOfPlatforms(fx + 106, fy - 18, 88, 20)) continue;
      const cycleSec = Math.max(3.1, 4.3 / speedScale);
      const warnDuration = 0.58;
      const solidDuration = cycleSec * 0.56;
      disappearingFloors.push(
        {
          id: `df_${level.number}_${placed}_a`,
          x: fx,
          y: fy,
          w: 88,
          h: 20,
          cycleSec,
          solidDuration,
          warnDuration,
          phaseOffset: 0,
          timer: 0,
          state: 'solid',
          alpha: 1,
        },
        {
          id: `df_${level.number}_${placed}_b`,
          x: fx + 106,
          y: fy - 18,
          w: 88,
          h: 20,
          cycleSec,
          solidDuration,
          warnDuration,
          phaseOffset: cycleSec * 0.48,
          timer: cycleSec * 0.48,
          state: 'solid',
          alpha: 1,
        },
      );
      claimSlot(fx, 198, fy);
      placed += 1;
    }
  }

  // 3. FAKE SAFE ZONES (subtle hairline crack tell -> fair 0.30s telegraph -> collapse or bounce launch!)
  if (active.has('fake_safe_zones')) {
    const desiredCount = Math.min(3, 1 + Math.floor(profile.difficultyTier / 4));
    let placed = 0;
    for (let i = 0; i < walkable.length && placed < desiredCount; i++) {
      const plat = walkable[(i * 2 + level.number) % walkable.length];
      if (plat.w < 180) continue;
      const fw = 84;
      const xCandidates = [
        Math.round(plat.x + 32 + seededHash(seedBase + 409 + i * 23) * Math.max(8, plat.w - fw - 64)),
        Math.round(plat.x + Math.max(24, plat.w - fw - 36)),
        Math.round(plat.x + 28),
      ];
      const yCandidates = [Math.max(190, plat.y - 78), Math.max(170, plat.y - 116)];
      let chosenX: number | null = null;
      let chosenY: number | null = null;
      for (const fy of yCandidates) {
        for (const fx of xCandidates) {
          if (!isZoneClearOfCriticalPoints(level, fx, fw)) continue;
          if (!isSlotFree(fx, fw, fy, 34)) continue;
          if (!isLedgeClearOfPlatforms(fx, fy, fw, 22)) continue;
          chosenX = fx;
          chosenY = fy;
          break;
        }
        if (chosenX !== null) break;
      }
      if (chosenX === null || chosenY === null) continue;

      const roll = seededHash(seedBase + 457 + placed * 41);
      const revealKind: FakeSafeZone['revealKind'] =
        roll < 0.45 ? 'bounce_save' : roll < 0.78 ? 'pit_reveal' : 'spike_drop';

      fakeSafeZones.push({
        id: `fsz_${level.number}_${placed}`,
        x: chosenX,
        y: chosenY,
        w: fw,
        h: 22,
        state: 'disguised',
        timer: 0,
        crackDelay: Math.max(0.26, 0.34 - profile.difficultyTier * 0.008),
        respawnDelay: 2.35,
        revealKind,
        bounceCooldown: 0,
      });
      claimSlot(chosenX, fw, chosenY);
      placed += 1;
    }
  }

  // 4. HIDDEN PROXIMITY TRAPS (concealed pop-up spikes / ceiling darts / shadow snaps with fair telegraph)
  if (active.has('hidden_traps')) {
    const desiredCount = Math.min(4, 1 + Math.floor(profile.difficultyTier / 3));
    let placed = 0;
    for (let i = 0; i < walkable.length && placed < desiredCount; i++) {
      const plat = walkable[(i + 1 + level.number) % walkable.length];
      if (plat.w < 170) continue;
      const hx = Math.round(plat.x + 42 + seededHash(seedBase + 613 + i * 29) * Math.max(12, plat.w - 110));
      const hw = 42;
      if (!isZoneClearOfCriticalPoints(level, hx, hw, 12)) continue;
      if (!isSlotFree(hx, hw, plat.y, 44)) continue;

      const kindRoll = (level.number + placed) % 3;
      const kind: HiddenProximityTrap['kind'] =
        kindRoll === 0 ? 'pop_spikes' : kindRoll === 1 ? 'shadow_snap' : 'ceiling_dart';
      const hy = kind === 'ceiling_dart' ? Math.max(140, plat.y - 164) : plat.y - 20;

      hiddenTraps.push({
        id: `ht_${level.number}_${placed}`,
        kind,
        x: hx,
        y: hy,
        w: hw,
        h: 20,
        triggerRadius: kind === 'ceiling_dart' ? 112 : 96,
        telegraphSec: Math.max(0.24, 0.32 - profile.difficultyTier * 0.007),
        activeSec: 0.52,
        rearmSec: 1.75,
        state: 'dormant',
        timer: 0,
        projX: hx + hw * 0.5,
        projY: hy + 18,
        projVy: 0,
      });
      claimSlot(hx, hw, plat.y);
      placed += 1;
    }
  }

  // 5. DYNAMIC REACTIVE OBSTACLES (tracking crushers, jump-reactive shifters, proximity saws, sweep lasers)
  if (active.has('reactive_obstacles') || active.has('moving_combos')) {
    const desiredCount = Math.min(4, 2 + Math.floor(profile.difficultyTier / 4));
    let placed = 0;
    for (let i = 0; i < walkable.length && placed < desiredCount; i++) {
      const plat = walkable[(i + 2 + level.number) % walkable.length];
      if (plat.w < 190) continue;
      const ox = Math.round(plat.x + plat.w * 0.5 - 26);
      if (!isZoneClearOfCriticalPoints(level, ox, 64, 16)) continue;
      if (!isSlotFree(ox, 88, plat.y - 60, 48)) continue;

      const selector = (placed + level.number) % 4;
      if (selector === 0) {
        // Player-tracking Ceiling Crusher
        const baseY = Math.max(150, plat.y - 142);
        reactiveObstacles.push({
          id: `ro_crush_${level.number}_${placed}`,
          kind: 'tracking_crusher',
          x: ox,
          y: baseY,
          w: 52,
          h: 44,
          baseX: ox,
          baseY,
          targetX: ox,
          targetY: plat.y - 44,
          vx: 0,
          vy: 0,
          state: 'idle',
          timer: 0,
          toggled: false,
          progress: 0,
          angle: 0,
          triggerRange: 88,
          maxDropY: plat.y - 44,
          speed: 560 * speedScale,
        });
      } else if (selector === 1) {
        // Jump-Reactive Shifting Rune Platform (moves when player jumps!)
        const baseY = Math.max(200, plat.y - 84);
        const shiftDx = seededHash(seedBase + 809 + placed * 13) > 0.5 ? 92 : -92;
        const clampedTargetX = Math.max(60, Math.min(level.width - 150, ox + shiftDx));
        reactiveObstacles.push({
          id: `ro_shift_${level.number}_${placed}`,
          kind: 'jump_shifter',
          x: ox,
          y: baseY,
          w: 88,
          h: 20,
          baseX: ox,
          baseY,
          targetX: clampedTargetX,
          targetY: baseY - 26,
          vx: 0,
          vy: 0,
          state: 'idle',
          timer: 0,
          toggled: false,
          progress: 0,
          angle: 0,
          triggerRange: 320,
          maxDropY: baseY,
          speed: 4.8,
        });
      } else if (selector === 2) {
        // Proximity-Accelerating Sawblade
        const sawY = plat.y - 54;
        const span = Math.min(115, Math.max(58, (plat.w - 90) * 0.42));
        reactiveObstacles.push({
          id: `ro_saw_${level.number}_${placed}`,
          kind: 'proximity_saw',
          x: ox,
          y: sawY,
          w: 36,
          h: 36,
          baseX: ox,
          baseY: sawY,
          targetX: ox + span,
          targetY: sawY,
          vx: 0,
          vy: 0,
          state: 'idle',
          timer: seededHash(seedBase + 911 + placed) * 3.14,
          toggled: false,
          progress: 0,
          angle: 0,
          triggerRange: 175,
          maxDropY: span,
          speed: 1.55 * speedScale,
        });
      } else {
        // Sweeping Shadow Laser Emitter (mounted high, fires brief rhythmic vertical pulse)
        const baseY = Math.max(135, plat.y - 168);
        reactiveObstacles.push({
          id: `ro_laser_${level.number}_${placed}`,
          kind: 'sweep_laser',
          x: ox + 10,
          y: baseY,
          w: 24,
          h: plat.y - baseY,
          baseX: ox + 10,
          baseY,
          targetX: ox + 10,
          targetY: plat.y,
          vx: 0,
          vy: 0,
          state: 'idle',
          timer: seededHash(seedBase + 997 + placed) * 1.4,
          toggled: false,
          progress: 0,
          angle: 0,
          triggerRange: 210,
          maxDropY: plat.y - baseY,
          speed: speedScale,
        });
      }
      claimSlot(ox, 88, plat.y - 60);
      placed += 1;
    }
  }

  // 6. CLEVER SURPRISE ENDINGS (near exit gate on milestone & late levels — always fair & recoverable!)
  if (profile.hasSurpriseEnding) {
    const gate = level.exitGate;
    const gateFloorY = gate.y + gate.h;
    const approachX = Math.max(level.spawnX + 340, gate.x - 126);
    const kindRoll = level.number % 3;
    const kind: SurpriseEndingEvent['kind'] =
      kindRoll === 0
        ? 'false_ledge_bounce'
        : kindRoll === 1
          ? 'gate_guard_wave'
          : 'clutch_crusher';

    surpriseEnding = {
      id: `se_${level.number}`,
      kind,
      triggerX: Math.max(level.spawnX + 260, approachX - 88),
      x: approachX,
      y: kind === 'clutch_crusher' ? Math.max(140, gateFloorY - 146) : gateFloorY - 20,
      w: kind === 'clutch_crusher' ? 54 : 76,
      h: kind === 'clutch_crusher' ? 42 : 20,
      triggered: false,
      resolved: false,
      timer: 0,
      telegraphSec: 0.34,
      activeSec: 0.62,
      state: 'waiting',
    };
  }

  return {
    profile,
    disappearingFloors,
    fakeSafeZones,
    hiddenTraps,
    reactiveObstacles,
    cascadeSpikes,
    surpriseEnding,
    jumpToggleCount: 0,
    victoryBurstTimer: 0,
    quickRestartFlash: 0,
  };
}

/**
 * Resets dynamic one-shot / reactive trap states cleanly on checkpoint respawn
 * so the player always faces a fair, predictable retry.
 */
export function resetPrecisionWorldOnRespawn(sim: SimulationState): void {
  const prec = sim.precision;
  if (!prec) return;

  for (const fz of prec.fakeSafeZones) {
    fz.state = 'disguised';
    fz.timer = 0;
    fz.bounceCooldown = 0;
  }
  for (const ht of prec.hiddenTraps) {
    ht.state = 'dormant';
    ht.timer = 0;
    ht.projX = ht.x + ht.w * 0.5;
    ht.projY = ht.y + 18;
    ht.projVy = 0;
  }
  for (const ro of prec.reactiveObstacles) {
    if (ro.kind === 'tracking_crusher') {
      ro.state = 'idle';
      ro.timer = 0;
      ro.y = ro.baseY;
      ro.vy = 0;
    } else if (ro.kind === 'sweep_laser') {
      ro.state = 'idle';
      ro.timer = 0;
    }
  }
  if (prec.surpriseEnding) {
    prec.surpriseEnding.triggered = false;
    prec.surpriseEnding.resolved = false;
    prec.surpriseEnding.timer = 0;
    prec.surpriseEnding.state = 'waiting';
  }
}

/**
 * Checks whether the player can land/stand on any active disappearing floor,
 * intact fake safe zone, or jump-reactive shifting platform.
 */
export function getWalkablePrecisionFloor(
  sim: SimulationState,
  px: number,
  py: number,
  pw: number,
  ph: number,
  prevBottom: number,
): WalkablePrecisionFloor | null {
  const prec = sim.precision;
  if (!prec) return null;

  // 1. Disappearing floors (solid when state === 'solid' or 'warning')
  for (const df of prec.disappearingFloors) {
    if (df.state === 'gone') continue;
    if (aabbOverlap(px, py, pw, ph, df.x, df.y, df.w, df.h) && prevBottom <= df.y + 22) {
      return {
        x: df.x,
        y: df.y,
        w: df.w,
        h: df.h,
        vx: 0,
        vy: 0,
        sourceKind: 'disappearing',
        id: df.id,
      };
    }
  }

  // 2. Fake Safe Zones (solid while disguised or cracking; stepping starts crack timer!)
  for (const fz of prec.fakeSafeZones) {
    if (fz.state === 'collapsed') continue;
    if (aabbOverlap(px, py, pw, ph, fz.x, fz.y, fz.w, fz.h) && prevBottom <= fz.y + 22) {
      if (fz.state === 'disguised') {
        fz.state = 'cracking';
        fz.timer = fz.crackDelay;
      }
      return {
        x: fz.x,
        y: fz.y,
        w: fz.w,
        h: fz.h,
        vx: 0,
        vy: 0,
        sourceKind: 'fake_safe',
        id: fz.id,
      };
    }
  }

  // 3. Jump-Reactive Shifting Rune Platforms
  for (const ro of prec.reactiveObstacles) {
    if (ro.kind !== 'jump_shifter') continue;
    if (aabbOverlap(px, py, pw, ph, ro.x, ro.y, ro.w, ro.h) && prevBottom <= ro.y + 24) {
      return {
        x: ro.x,
        y: ro.y,
        w: ro.w,
        h: ro.h,
        vx: ro.vx,
        vy: ro.vy,
        sourceKind: 'jump_shifter',
        id: ro.id,
      };
    }
  }

  return null;
}

/**
 * Advances all precision platformer traps, disappearing floors, fake safe zones,
 * dynamic reactive obstacles, cascade waves, and surprise endings.
 */
export function stepPrecisionWorld(
  sim: SimulationState,
  input: InputState,
  dt: number,
  cb: PrecisionCallbacks,
): void {
  const prec = sim.precision;
  if (!prec) return;

  if (prec.quickRestartFlash > 0) {
    prec.quickRestartFlash = Math.max(0, prec.quickRestartFlash - dt * 3.8);
  }

  const p = sim.player;
  const px = p.x + p.w * 0.5;
  const py = p.y + p.h * 0.5;

  // Toggle all Jump-Reactive Shifters whenever the player jumps!
  if (input.jumpJustPressed && sim.pendingEndPhase === null) {
    let toggledAny = false;
    for (const ro of prec.reactiveObstacles) {
      if (ro.kind === 'jump_shifter') {
        ro.toggled = !ro.toggled;
        ro.state = 'active';
        toggledAny = true;
      }
    }
    if (toggledAny) {
      prec.jumpToggleCount += 1;
      cb.pushEvent(sim, 'shifter_toggle', 0.7);
    }
  }

  // 1. Update Disappearing Floors
  for (const df of prec.disappearingFloors) {
    const prevState = df.state;
    df.timer = (df.timer + dt) % df.cycleSec;
    const warnStart = Math.max(0.1, df.solidDuration - df.warnDuration);
    if (df.timer < warnStart) {
      df.state = 'solid';
      df.alpha = 1;
    } else if (df.timer < df.solidDuration) {
      df.state = 'warning';
      df.alpha = 0.55 + Math.sin(df.timer * 34) * 0.35;
      if (prevState === 'solid' && Math.abs(px - (df.x + df.w * 0.5)) < 420) {
        cb.pushEvent(sim, 'floor_phase_warn', 0.5);
      }
    } else {
      df.state = 'gone';
      df.alpha = 0.16;
      if (prevState !== 'gone' && Math.abs(px - (df.x + df.w * 0.5)) < 420) {
        cb.spawnParticles(sim, df.x + df.w * 0.5, df.y + 8, 8, '#A78BFA', 25, 95, 40, 2, 4);
        cb.pushEvent(sim, 'floor_vanish', 0.55);
      }
    }
  }

  // 2. Update Fake Safe Zones
  for (const fz of prec.fakeSafeZones) {
    if (fz.bounceCooldown > 0) {
      fz.bounceCooldown = Math.max(0, fz.bounceCooldown - dt);
    }
    if (fz.state === 'cracking') {
      const wasFresh = fz.timer >= fz.crackDelay - dt * 1.5;
      if (wasFresh) {
        cb.pushEvent(sim, 'fake_floor_crack', 0.85);
        cb.spawnParticles(sim, fz.x + fz.w * 0.5, fz.y + 10, 7, '#CBD5E1', 35, 110, 220, 2, 4);
      }
      fz.timer -= dt;
      if (fz.timer <= 0) {
        fz.state = 'collapsed';
        fz.timer = fz.respawnDelay;
        cb.spawnParticles(sim, fz.x + fz.w * 0.5, fz.y + 12, 14, '#94A3B8', 50, 175, 360, 2.5, 5.5);
        cb.addTrauma(sim, 0.22);

        // If bounce_save and player is right above it, give an exhilarating clutch boost!
        if (
          fz.revealKind === 'bounce_save' &&
          fz.bounceCooldown <= 0 &&
          px >= fz.x - 10 &&
          px <= fz.x + fz.w + 10 &&
          Math.abs(p.y + p.h - fz.y) < 34
        ) {
          p.vy = -760;
          p.onGround = false;
          p.airJumpsLeft = p.maxAirJumps;
          p.scaleX = 0.78;
          p.scaleY = 1.28;
          fz.bounceCooldown = 0.5;
          cb.spawnShockwave(sim, fz.x + fz.w * 0.5, fz.y + 8, 78, '#A78BFA', 0.36);
          cb.spawnFloatingText(sim, fz.x + fz.w * 0.5, fz.y - 20, 'TRAP BOOST!', '#C4B5FD');
          cb.pushEvent(sim, 'spring_pad', 1);
        }
      }
    } else if (fz.state === 'collapsed') {
      fz.timer -= dt;
      // Spike_drop fake zones expose brief recessed spikes right beneath the collapsed ledge
      if (
        fz.revealKind === 'spike_drop' &&
        fz.timer > fz.respawnDelay - 0.85 &&
        sim.pendingEndPhase === null &&
        aabbOverlap(p.x + 6, p.y + 8, p.w - 12, p.h - 8, fz.x + 8, fz.y + 6, fz.w - 16, 16)
      ) {
        cb.triggerPlayerHit(sim, 'Sprung a fake safe zone');
      }
      if (fz.timer <= 0) {
        fz.state = 'disguised';
        fz.timer = 0;
      }
    }
  }

  // 3. Update Hidden Proximity Traps (fair telegraph before strike!)
  for (const ht of prec.hiddenTraps) {
    const cx = ht.x + ht.w * 0.5;
    const cy = ht.y + ht.h * 0.5;
    const distX = Math.abs(px - cx);
    const distY = Math.abs(py - cy);

    if (ht.state === 'dormant') {
      const triggered =
        ht.kind === 'ceiling_dart'
          ? distX <= ht.triggerRadius && py > ht.y && py - ht.y <= 240
          : distX <= ht.triggerRadius && distY <= 86;
      if (triggered) {
        ht.state = 'telegraph';
        ht.timer = ht.telegraphSec;
        ht.projX = cx;
        ht.projY = ht.y + 18;
        ht.projVy = 0;
        cb.pushEvent(sim, 'hidden_trap_telegraph', 0.85);
        cb.spawnParticles(sim, cx, cy, 5, '#FDE047', 25, 80, -30, 2, 3.5);
      }
    } else if (ht.state === 'telegraph') {
      ht.timer -= dt;
      if (ht.timer <= 0) {
        ht.state = 'sprung';
        ht.timer = ht.activeSec;
        ht.projX = cx;
        ht.projY = ht.y + 18;
        ht.projVy = ht.kind === 'ceiling_dart' ? 540 : 0;
        cb.pushEvent(sim, 'hidden_trap_snap', 0.9);
        cb.spawnParticles(sim, cx, cy, 10, '#FB7185', 45, 160, 120, 2, 4.5);
        if (
          ht.kind !== 'ceiling_dart' &&
          sim.pendingEndPhase === null &&
          aabbOverlap(p.x + 5, p.y + 6, p.w - 10, p.h - 6, ht.x + 5, ht.y + 3, ht.w - 10, ht.h - 3)
        ) {
          cb.triggerPlayerHit(
            sim,
            ht.kind === 'shadow_snap' ? 'Caught by hidden shadow snare' : 'Ambushed by hidden floor spikes',
          );
        }
      }
    } else if (ht.state === 'sprung') {
      ht.timer -= dt;
      if (ht.kind === 'ceiling_dart') {
        ht.projY += ht.projVy * dt;
        const ddx = ht.projX - px;
        const ddy = ht.projY - py;
        if (sim.pendingEndPhase === null && ddx * ddx + ddy * ddy <= 18 * 18) {
          cb.triggerPlayerHit(sim, 'Struck by concealed shadow dart');
        }
      } else {
        // Forgiving inset hitbox on pop_spikes / shadow_snap
        if (
          sim.pendingEndPhase === null &&
          aabbOverlap(p.x + 5, p.y + 6, p.w - 10, p.h - 6, ht.x + 5, ht.y + 3, ht.w - 10, ht.h - 3)
        ) {
          cb.triggerPlayerHit(
            sim,
            ht.kind === 'shadow_snap' ? 'Caught by hidden shadow snare' : 'Ambushed by hidden floor spikes',
          );
        }
      }
      if (ht.timer <= 0) {
        ht.state = 'rearming';
        ht.timer = ht.rearmSec;
      }
    } else if (ht.state === 'rearming') {
      ht.timer -= dt;
      if (ht.timer <= 0) {
        ht.state = 'dormant';
        ht.timer = 0;
      }
    }
  }

  // 4. Update Dynamic Reactive Obstacles
  for (const ro of prec.reactiveObstacles) {
    if (ro.kind === 'tracking_crusher') {
      const cx = ro.x + ro.w * 0.5;
      if (ro.state === 'idle') {
        if (Math.abs(px - cx) <= ro.triggerRange && py > ro.y && py <= ro.maxDropY + 64) {
          ro.state = 'telegraph';
          ro.timer = 0.28;
          cb.pushEvent(sim, 'crusher_lock', 0.85);
        }
      } else if (ro.state === 'telegraph') {
        ro.timer -= dt;
        if (ro.timer <= 0) {
          ro.state = 'active';
          ro.vy = ro.speed;
        }
      } else if (ro.state === 'active') {
        ro.y += ro.vy * dt;
        if (ro.y >= ro.maxDropY) {
          ro.y = ro.maxDropY;
          ro.vy = 0;
          ro.state = 'returning';
          ro.timer = 0.42; // pause briefly on floor before lifting
          cb.addTrauma(sim, 0.34);
          cb.pushEvent(sim, 'crusher_slam', 0.9);
          cb.spawnParticles(sim, cx, ro.y + ro.h, 14, '#CBD5E1', 55, 190, 220, 2.5, 5);
        }
        if (
          sim.pendingEndPhase === null &&
          aabbOverlap(p.x + 5, p.y + 4, p.w - 10, p.h - 4, ro.x + 4, ro.y + 6, ro.w - 8, ro.h - 6)
        ) {
          cb.triggerPlayerHit(sim, 'Crushed by reactive stone block');
        }
      } else if (ro.state === 'returning') {
        if (ro.timer > 0) {
          ro.timer -= dt;
        } else {
          ro.y -= 145 * dt;
          if (ro.y <= ro.baseY) {
            ro.y = ro.baseY;
            ro.state = 'idle';
          }
        }
      }
    } else if (ro.kind === 'jump_shifter') {
      const prevX = ro.x;
      const prevY = ro.y;
      const goal = ro.toggled ? 1 : 0;
      const step = Math.min(1, dt * ro.speed);
      if (ro.progress < goal) {
        ro.progress = Math.min(goal, ro.progress + step);
      } else if (ro.progress > goal) {
        ro.progress = Math.max(goal, ro.progress - step);
      }
      // Smooth ease-in-out
      const ease = ro.progress * ro.progress * (3 - 2 * ro.progress);
      ro.x = ro.baseX + (ro.targetX - ro.baseX) * ease;
      ro.y = ro.baseY + (ro.targetY - ro.baseY) * ease;
      ro.vx = dt > 0 ? (ro.x - prevX) / dt : 0;
      ro.vy = dt > 0 ? (ro.y - prevY) / dt : 0;
      if (Math.abs(ro.progress - goal) < 0.005) {
        ro.state = 'idle';
      }
    } else if (ro.kind === 'proximity_saw') {
      const cx = ro.x + ro.w * 0.5;
      const cy = ro.y + ro.h * 0.5;
      const near = Math.hypot(px - cx, py - cy) <= ro.triggerRange;
      ro.state = near ? 'active' : 'idle';
      const mult = near ? 2.05 : 1.0;
      ro.timer += dt * ro.speed * mult;
      ro.angle += dt * (near ? 19 : 9);
      const span = ro.maxDropY;
      ro.x = ro.baseX + Math.sin(ro.timer) * span;
      if (
        sim.pendingEndPhase === null &&
        Math.hypot(ro.x + ro.w * 0.5 - px, ro.y + ro.h * 0.5 - py) <= 19
      ) {
        cb.triggerPlayerHit(sim, 'Sliced by reactive sawblade');
      }
    } else if (ro.kind === 'sweep_laser') {
      const cycle = 2.9 / Math.max(0.85, ro.speed);
      ro.timer = (ro.timer + dt) % cycle;
      const activeEnd = cycle * 0.28;
      const warnStart = cycle * 0.78;
      if (ro.timer < activeEnd) {
        ro.state = 'active';
        if (
          sim.pendingEndPhase === null &&
          aabbOverlap(p.x + 6, p.y + 4, p.w - 12, p.h - 4, ro.x + 6, ro.y, ro.w - 12, ro.h)
        ) {
          cb.triggerPlayerHit(sim, 'Seared by shadow beam');
        }
      } else if (ro.timer >= warnStart) {
        if (ro.state !== 'telegraph' && Math.abs(px - (ro.x + ro.w * 0.5)) < 380) {
          cb.pushEvent(sim, 'trap_telegraph', 0.55);
        }
        ro.state = 'telegraph';
      } else {
        ro.state = 'idle';
      }
    }
  }

  // 5. Update Intelligent Cascade Spike Waves
  for (const cs of prec.cascadeSpikes) {
    const prevState = cs.state;
    cs.timer = (cs.timer + dt) % cs.period;
    const activeEnd = cs.period * 0.28;
    const warnStart = cs.period * 0.78;

    if (cs.timer < activeEnd) {
      cs.state = 'active';
      if (
        sim.pendingEndPhase === null &&
        aabbOverlap(p.x + 5, p.y + 6, p.w - 10, p.h - 6, cs.x + 3, cs.y + 3, cs.w - 6, cs.h - 3)
      ) {
        cb.triggerPlayerHit(sim, 'Caught in cascade spike wave');
      }
    } else if (cs.timer >= warnStart) {
      cs.state = 'telegraph';
      if (prevState === 'idle' && Math.abs(px - (cs.x + cs.w * 0.5)) < 320) {
        cb.pushEvent(sim, 'trap_telegraph', 0.4);
      }
    } else {
      cs.state = 'idle';
    }
  }

  // 6. Update Clever Surprise Ending Twist (near exit gate)
  const se = prec.surpriseEnding;
  if (se && !se.resolved && sim.pendingEndPhase === null) {
    if (se.state === 'waiting') {
      if (px >= se.triggerX && px <= sim.level.exitGate.x + 40) {
        se.triggered = true;
        se.state = 'telegraph';
        se.timer = se.telegraphSec;
        cb.pushEvent(sim, 'surprise_twist', 0.9);
        cb.spawnParticles(sim, se.x + se.w * 0.5, se.y + se.h * 0.5, 10, '#38BDF8', 40, 140, -60, 2, 4.5);
      }
    } else if (se.state === 'telegraph') {
      se.timer -= dt;
      if (se.timer <= 0) {
        se.state = 'active';
        se.timer = se.activeSec;
        cb.addTrauma(sim, 0.25);
        if (se.kind === 'false_ledge_bounce') {
          cb.spawnShockwave(sim, se.x + se.w * 0.5, se.y + 6, 86, '#A78BFA', 0.4);
        } else {
          cb.pushEvent(sim, 'hidden_trap_snap', 0.9);
        }
      }
    } else if (se.state === 'active') {
      se.timer -= dt;
      if (se.kind === 'false_ledge_bounce') {
        // Launches player cleanly in a thrilling arc over the final stretch into the gate!
        if (aabbOverlap(p.x, p.y, p.w, p.h, se.x - 8, se.y - 16, se.w + 16, se.h + 20)) {
          p.vy = -720;
          p.vx = Math.max(p.vx, 250);
          p.onGround = false;
          p.airJumpsLeft = p.maxAirJumps;
          se.state = 'done';
          se.resolved = true;
          cb.spawnShockwave(sim, se.x + se.w * 0.5, se.y, 92, '#38BDF8', 0.42);
          cb.spawnFloatingText(sim, se.x + se.w * 0.5, se.y - 24, 'FINAL LEAP!', '#38BDF8');
          cb.pushEvent(sim, 'spring_pad', 1);
        }
      } else if (se.kind === 'gate_guard_wave') {
        if (aabbOverlap(p.x + 6, p.y + 6, p.w - 12, p.h - 6, se.x + 6, se.y + 4, se.w - 12, se.h - 4)) {
          cb.triggerPlayerHit(sim, 'Caught by final gate ambush');
        }
      } else if (se.kind === 'clutch_crusher') {
        const floorY = sim.level.exitGate.y + sim.level.exitGate.h - se.h;
        se.y = Math.min(floorY, se.y + 520 * dt);
        if (aabbOverlap(p.x + 6, p.y + 6, p.w - 12, p.h - 6, se.x + 6, se.y + 6, se.w - 12, se.h - 6)) {
          cb.triggerPlayerHit(sim, 'Crushed by final gate seal');
        }
      }
      if (se.timer <= 0 && !se.resolved) {
        se.state = 'done';
        se.resolved = true;
      }
    }
  }
}

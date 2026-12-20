import { BOSS_LEVELS, WORLDS } from './constants';
import type {
  CollectibleDef,
  DailyChallengeDef,
  DailyDifficulty,
  DailyModifierId,
  JumpPadDef,
  LevelDef,
  PlatformDef,
  RunSnapshot,
  TrapDef,
} from './types';

function hashString(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

function makePrng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getTodayDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMsUntilNextDailyReset(now: Date = new Date()): number {
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    0,
    0,
  );
  return Math.max(0, nextMidnight.getTime() - now.getTime());
}

export function formatCountdownMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function isConsecutiveDateKey(prevDateKey: string | null | undefined, nextDateKey: string): boolean {
  if (!prevDateKey) return false;
  const prevMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(prevDateKey);
  const nextMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(nextDateKey);
  if (!prevMatch || !nextMatch) return false;
  const prevUtc = Date.UTC(Number(prevMatch[1]), Number(prevMatch[2]) - 1, Number(prevMatch[3]));
  const nextUtc = Date.UTC(Number(nextMatch[1]), Number(nextMatch[2]) - 1, Number(nextMatch[3]));
  return nextUtc - prevUtc === 86_400_000;
}

const DAILY_TITLES: Array<{ en: string; hi: string }> = [
  { en: 'Eclipse Gauntlet', hi: 'ग्रहण परीक्षा' },
  { en: 'Phantom Spire', hi: 'माया शिखर' },
  { en: 'Obsidian Crossing', hi: 'पाषाण पारगमन' },
  { en: 'Twilight Precipice', hi: 'गोधूलि कगार' },
  { en: 'Shattered Relay', hi: 'टूटा सेतु' },
  { en: 'Umbral Vault', hi: 'छाया कोष' },
  { en: 'Iron Pendulum Run', hi: 'लौह लोलक पथ' },
  { en: 'Cinder Corridor', hi: 'अंगार गलियारा' },
  { en: 'Hollow Ascent', hi: 'खोखली चढ़ाई' },
  { en: 'Moonlit Trial', hi: 'चाँदनी चुनौती' },
  { en: 'Silent Razor Path', hi: 'मौन धार पथ' },
  { en: 'Warden’s Crucible', hi: 'रक्षक अग्निपरीक्षा' },
];

type TrapTag =
  | 'sawblades'
  | 'pendulums'
  | 'lasers'
  | 'crumbling_floors'
  | 'moving_lifts'
  | 'spike_waves'
  | 'dart_turrets'
  | 'jump_pads';

const TRAP_TAG_LABELS: Record<TrapTag, { en: string; hi: string }> = {
  sawblades: { en: 'Patrol Sawblades', hi: 'घूमते आरे' },
  pendulums: { en: 'Swinging Pendulums', hi: 'झूलते लोलक' },
  lasers: { en: 'Pulse Lasers', hi: 'लेज़र किरणें' },
  crumbling_floors: { en: 'Crumbling Bridges', hi: 'टूटते पुल' },
  moving_lifts: { en: 'Moving Platforms', hi: 'चलते मंच' },
  spike_waves: { en: 'Timed Spike Strips', hi: 'समयबद्ध काँटे' },
  dart_turrets: { en: 'Shadow Darts', hi: 'छाया तीर' },
  jump_pads: { en: 'High-Vault Pads', hi: 'उछाल पैड' },
};

const ALL_TRAP_TAGS: TrapTag[] = [
  'sawblades',
  'pendulums',
  'lasers',
  'crumbling_floors',
  'moving_lifts',
  'spike_waves',
  'dart_turrets',
  'jump_pads',
];

/**
 * Generates the single featured unique Daily Challenge for a given calendar date (YYYY-MM-DD).
 * Deterministic offline across all devices for the same date; automatically changes on date rollover.
 */
export function getFeaturedDailyChallenge(dateKey: string = getTodayDateKey()): DailyChallengeDef {
  const seed = hashString(`shadow_trap_daily_v12:${dateKey}`);
  const rng = makePrng(seed);

  const titleEntry = DAILY_TITLES[Math.floor(rng() * DAILY_TITLES.length)];
  const world = WORLDS[Math.floor(rng() * WORLDS.length)];

  const diffRoll = rng();
  const difficulty: DailyDifficulty =
    diffRoll < 0.34 ? 'standard' : diffRoll < 0.72 ? 'hard' : 'extreme';

  const maxLives = difficulty === 'extreme' ? 1 : difficulty === 'hard' ? 2 : 3;
  const maxTimeSec = difficulty === 'extreme' ? 52 : difficulty === 'hard' ? 62 : 75;
  const rewardCoins = difficulty === 'extreme' ? 120 : difficulty === 'hard' ? 90 : 65;
  const rewardGems = difficulty === 'extreme' ? 6 : difficulty === 'hard' ? 4 : 3;

  // Pick 3 distinct trap mechanics for today's unique obstacle arrangement
  const pool = [...ALL_TRAP_TAGS];
  const chosenTags: TrapTag[] = [];
  for (let i = 0; i < 3 && pool.length > 0; i++) {
    const idx = Math.floor(rng() * pool.length);
    chosenTags.push(pool.splice(idx, 1)[0]);
  }

  const livesDescEn =
    maxLives === 1 ? '1 Life only' : `${maxLives} Lives limit`;
  const livesDescHi =
    maxLives === 1 ? 'केवल 1 जीवन' : `${maxLives} जीवन सीमा`;

  return {
    dateKey,
    id: `${dateKey}:daily_gauntlet`,
    title: titleEntry.en,
    hindiTitle: titleEntry.hi,
    description: `Clear today's custom trap gauntlet within ${maxTimeSec}s (${livesDescEn}).`,
    hindiDescription: `${maxTimeSec}s के भीतर आज की विशेष ट्रैप परीक्षा पूरी करें (${livesDescHi})।`,
    levelNumber: 90,
    modifier: 'daily_gauntlet',
    rewardCoins,
    rewardGems,
    maxTimeSec,
    maxLives,
    difficulty,
    worldId: world.id,
    trapCombo: chosenTags.map((t) => TRAP_TAG_LABELS[t].en),
    trapComboHi: chosenTags.map((t) => TRAP_TAG_LABELS[t].hi),
    isFeaturedDaily: true,
    seed,
  };
}

/**
 * Builds a dedicated, guaranteed-fair, playable precision-platformer level
 * for the Featured Daily Challenge using its date seed & trap combinations.
 */
export function buildDailyChallengeLevel(challenge: DailyChallengeDef): LevelDef {
  const seed = challenge.seed ?? hashString(`daily_lvl:${challenge.dateKey}`);
  const rng = makePrng(seed ^ 0x5f3759df);
  const world = WORLDS.find((w) => w.id === challenge.worldId) ?? WORLDS[seed % WORLDS.length];
  const difficulty: DailyDifficulty = challenge.difficulty ?? 'hard';
  const segmentCount = difficulty === 'extreme' ? 8 : difficulty === 'hard' ? 7 : 6;
  const speedScale = difficulty === 'extreme' ? 1.24 : difficulty === 'hard' ? 1.12 : 1.0;

  const floorBaseY = 612;
  const platforms: PlatformDef[] = [
    // Guaranteed safe spawn sanctuary (0..420, 0 traps)
    { id: 'dc_spawn', x: 0, y: floorBaseY, w: 420, h: 196, kind: 'solid' },
  ];
  const traps: TrapDef[] = [];
  const jumpPads: JumpPadDef[] = [];
  const coins: CollectibleDef[] = [];
  const gems: CollectibleDef[] = [];
  const checkpoints: Array<{ id: string; x: number; y: number }> = [];

  const comboText = (challenge.trapCombo ?? []).join(' ').toLowerCase();
  const hasSaw = comboText.includes('saw') || seed % 2 === 0;
  const hasPendulum = comboText.includes('pendulum') || seed % 3 === 0;
  const hasVerticalSaw = comboText.includes('laser') || difficulty !== 'standard';
  const hasCrumble = comboText.includes('crumbl') || seed % 2 === 1;
  const hasMoving = comboText.includes('moving') || seed % 3 === 1;
  const hasJumpPad = comboText.includes('pad') || seed % 4 === 0;

  let cursorX = 420;
  let currentY = floorBaseY;
  const midSegment = Math.floor(segmentCount / 2);

  for (let i = 0; i < segmentCount; i++) {
    const gap = Math.round(92 + rng() * 44); // 92..136px (fair single/double jump)
    const deltaY = Math.round((rng() - 0.48) * 90);
    const nextY = Math.max(390, Math.min(612, currentY + deltaY));
    const segW = Math.round(280 + rng() * 140);
    const segX = cursorX + gap;

    // Optional jump pad on previous edge if climbing steeply or jump-pad combo
    if (nextY < currentY - 65 || (hasJumpPad && i % 3 === 1)) {
      jumpPads.push({
        id: `dc_jp_${i}`,
        x: cursorX - 66,
        y: currentY - 14,
        w: 46,
        power: -820,
      });
    }

    const patternRoll = (i + Math.floor(rng() * 4)) % 5;

    if (patternRoll === 0 && hasMoving) {
      // Moving bridge crossing over safe chasm
      const bridgeW = 104;
      platforms.push({
        id: `dc_mov_${i}`,
        x: segX,
        y: nextY,
        w: bridgeW,
        h: 24,
        kind: 'moving',
        moveDx: 88,
        moveDy: 0,
        moveSpeed: Number((1.35 * speedScale).toFixed(2)),
      });
      coins.push(
        { id: `dc_c_${i}_a`, x: segX + 52, y: nextY - 46 },
        { id: `dc_c_${i}_b`, x: segX + 128, y: nextY - 62 },
      );
      const landX = segX + bridgeW + 132;
      platforms.push({
        id: `dc_land_${i}`,
        x: landX,
        y: nextY,
        w: 220,
        h: 808 - nextY,
        kind: 'solid',
      });
      if (hasSaw) {
        traps.push({
          id: `dc_saw_${i}`,
          kind: 'sawblade',
          x: landX + 114,
          y: nextY - 28,
          w: 28,
          h: 28,
          moveDx: 48,
          period: Math.max(1.75, Number((2.75 / speedScale).toFixed(2))),
          cycleOffset: i * 0.4,
        });
      }
      cursorX = landX + 220;
      currentY = nextY;
    } else if (patternRoll === 1 && hasCrumble) {
      // Crumbling stepping stones + solid recovery ledge
      const s1x = segX;
      const s2x = segX + 168;
      platforms.push(
        { id: `dc_cr1_${i}`, x: s1x, y: nextY, w: 96, h: 24, kind: 'crumble' },
        { id: `dc_cr2_${i}`, x: s2x, y: nextY - 18, w: 96, h: 24, kind: 'fragile_bridge' },
        { id: `dc_cr_land_${i}`, x: s2x + 168, y: nextY, w: 220, h: 808 - nextY, kind: 'solid' },
      );
      coins.push(
        { id: `dc_c_${i}_a`, x: s1x + 48, y: nextY - 42 },
        { id: `dc_c_${i}_b`, x: s2x + 48, y: nextY - 60 },
      );
      cursorX = s2x + 168 + 220;
      currentY = nextY;
    } else {
      // Solid platform with curated trap arrangement
      platforms.push({
        id: `dc_plat_${i}`,
        x: segX,
        y: nextY,
        w: segW,
        h: 808 - nextY,
        kind: 'solid',
      });

      const trapX = segX + Math.round(segW * 0.42);
      if (patternRoll === 2 && hasPendulum) {
        traps.push({
          id: `dc_pend_${i}`,
          kind: 'pendulum',
          x: segX + Math.round(segW * 0.5),
          y: Math.max(120, nextY - 190),
          w: 28,
          h: 28,
          armLength: 132,
          swingAngle: 0.7,
          period: Math.max(1.65, Number((2.5 / speedScale).toFixed(2))),
          cycleOffset: i * 0.9,
        });
      } else if (patternRoll === 3 && hasVerticalSaw) {
        traps.push({
          id: `dc_vsaw_${i}`,
          kind: 'sawblade',
          x: trapX,
          y: nextY - 76,
          w: 28,
          h: 28,
          moveDy: 50,
          period: Math.max(1.75, Number((2.65 / speedScale).toFixed(2))),
          cycleOffset: i * 0.6,
        });
      } else if (patternRoll === 4 && hasSaw) {
        const patrolHalf = Math.max(42, Math.min(88, Math.floor((segW - 150) * 0.5)));
        traps.push({
          id: `dc_saw_${i}`,
          kind: 'sawblade',
          x: segX + Math.round(segW * 0.5) - 14,
          y: nextY - 28,
          w: 28,
          h: 28,
          moveDx: patrolHalf,
          period: Math.max(1.8, Number((2.8 / speedScale).toFixed(2))),
          cycleOffset: i * 0.5,
        });
      } else {
        // Timed/static spike strip with generous landing clearance
        traps.push({
          id: `dc_spk_${i}`,
          kind: i % 2 === 0 ? 'timed_spikes' : 'spikes',
          x: trapX,
          y: nextY - 22,
          w: 52,
          h: 22,
          period: Math.max(1.9, Number((2.6 / speedScale).toFixed(2))),
          cycleOffset: i * 0.5,
        });
      }

      coins.push(
        { id: `dc_c_${i}_a`, x: segX + Math.round(segW * 0.3), y: nextY - 48 },
        { id: `dc_c_${i}_b`, x: segX + Math.round(segW * 0.7), y: nextY - 58 },
      );

      if (i === midSegment) {
        checkpoints.push({
          id: 'dc_cp_mid',
          x: segX + segW - 56,
          y: nextY,
        });
        gems.push({ id: 'dc_gem_mid', x: segX + Math.round(segW * 0.5), y: nextY - 96 });
      }

      cursorX = segX + segW;
      currentY = nextY;
    }
  }

  // Final Exit Sanctuary
  const exitPlatX = cursorX + 96;
  const exitPlatY = Math.min(600, currentY);
  platforms.push({
    id: 'dc_exit_plat',
    x: exitPlatX,
    y: exitPlatY,
    w: 320,
    h: 808 - exitPlatY,
    kind: 'solid',
  });
  gems.push({ id: 'dc_gem_end', x: exitPlatX + 96, y: exitPlatY - 56 });

  return {
    number: challenge.levelNumber,
    worldId: world.id,
    worldIndex: world.index,
    stageInWorld: 1,
    title: challenge.title,
    archetype: 'daily_gauntlet',
    weather: world.id === 'forest' ? 'light_rain' : world.id === 'castle' ? 'fog' : 'wind',
    parTimeSec: Math.round((challenge.maxTimeSec ?? 60) * 0.65),
    hindiHint: challenge.hindiDescription,
    width: exitPlatX + 360,
    height: 760,
    spawnX: 110,
    spawnY: floorBaseY - 46,
    shadowDelay: difficulty === 'extreme' ? 2.4 : difficulty === 'hard' ? 2.9 : 3.5,
    platforms,
    hiddenWalls: [],
    jumpPads,
    breakables: [],
    traps,
    enemies: [],
    keys: [],
    coins,
    gems,
    checkpoints,
    exitGate: {
      x: exitPlatX + 206,
      y: exitPlatY - 96,
      w: 68,
      h: 96,
    },
  };
}

/**
 * Legacy-compatible 3-trial daily generator (preserved for backward compatibility and existing tests).
 */
export function getDailyChallengesForDate(
  dateKey: string,
  unlockedLevel: number,
): DailyChallengeDef[] {
  const seed = hashString(dateKey);
  const maxReachable = Math.max(5, Math.min(50, unlockedLevel + 3));

  const lvl1 = ((seed % Math.min(maxReachable, 25)) || 1) + (seed % 2 === 0 ? 0 : 1);
  const safeLvl1 = Math.max(
    1,
    Math.min(50, BOSS_LEVELS.includes(lvl1 as 10 | 20 | 30 | 40 | 50) ? lvl1 - 1 : lvl1),
  );

  const lvl2Raw = ((seed >>> 5) % maxReachable) + 2;
  const safeLvl2 = Math.max(
    2,
    Math.min(50, BOSS_LEVELS.includes(lvl2Raw as 10 | 20 | 30 | 40 | 50) ? lvl2Raw - 1 : lvl2Raw),
  );

  const bossIdx = (seed >>> 11) % BOSS_LEVELS.length;
  const bossCandidate = BOSS_LEVELS[Math.min(bossIdx, Math.floor((unlockedLevel - 1) / 10))];
  const useBossTrial = unlockedLevel >= 10 || seed % 2 === 0;

  const thirdChallenge: DailyChallengeDef = useBossTrial
    ? {
        dateKey,
        id: `${dateKey}:boss_slayer`,
        title: `Boss Trial: Level ${bossCandidate}`,
        hindiTitle: `बॉस चुनौती: लेवल ${bossCandidate}`,
        description: `Enter Arena ${bossCandidate} and vanquish the World Boss to claim the Shadow Bounty.`,
        hindiDescription: `लेवल ${bossCandidate} के बॉस को हराकर विशेष इनाम जीतें।`,
        levelNumber: bossCandidate,
        modifier: 'boss_slayer',
        rewardCoins: 35,
        rewardGems: 2,
        difficulty: 'extreme',
      }
    : {
        dateKey,
        id: `${dateKey}:no_hit_trial`,
        title: `Untouched Escape · Level ${Math.min(5, Math.max(2, (seed % 4) + 2))}`,
        hindiTitle: `अजेय चुनौती · लेवल ${Math.min(5, Math.max(2, (seed % 4) + 2))}`,
        description: 'Escape the stage without losing a single Heart to earn the Ghost Mastery reward.',
        hindiDescription: 'बिना एक भी जीवन गँवाए लेवल पूरा करें।',
        levelNumber: Math.min(5, Math.max(2, (seed % 4) + 2)),
        modifier: 'no_hit_trial',
        rewardCoins: 30,
        rewardGems: 2,
        maxLives: 1,
        difficulty: 'hard',
      };

  const c1: DailyChallengeDef = {
    dateKey,
    id: `${dateKey}:swift_shadow`,
    title: `Swift Shadow · Level ${safeLvl1}`,
    hindiTitle: `तेज़ छाया दौड़ · लेवल ${safeLvl1}`,
    description: 'Shadow Copy awakens 0.5s faster. Escape the Exit Gate before it catches you!',
    hindiDescription: 'Shadow Copy 0.5s पहले जागेगी — बचकर दरवाजे तक पहुँचें!',
    levelNumber: safeLvl1,
    modifier: 'swift_shadow',
    rewardCoins: 20,
    rewardGems: 2,
    maxTimeSec: 65,
    difficulty: 'standard',
  };

  const c2: DailyChallengeDef = {
    dateKey,
    id: `${dateKey}:coin_rush`,
    title: `Treasure Rush · Level ${safeLvl2}`,
    hindiTitle: `खज़ाना खोज · लेवल ${safeLvl2}`,
    description: 'Collect at least 6 Coins (including secret paths) and escape the level.',
    hindiDescription: 'कम से कम 6 सिक्के इकट्ठा करके लेवल जीतें।',
    levelNumber: safeLvl2,
    modifier: 'coin_rush',
    rewardCoins: 25,
    rewardGems: 2,
    targetCoins: 6,
    difficulty: 'hard',
  };

  return [c1, c2, thirdChallenge];
}

export function evaluateDailyChallengeSuccess(
  challenge: DailyChallengeDef,
  snapshot: Omit<RunSnapshot, 'dailyChallengeId' | 'dailyCompleted' | 'dailyRewardCoins'>,
): boolean {
  if (snapshot.outcome !== 'victory') return false;
  if (snapshot.levelNumber !== challenge.levelNumber) return false;

  const mod: DailyModifierId = challenge.modifier;
  if (mod === 'daily_gauntlet') {
    const withinTime = challenge.maxTimeSec ? snapshot.clearTime <= challenge.maxTimeSec : true;
    return withinTime;
  }
  if (mod === 'swift_shadow') {
    return challenge.maxTimeSec ? snapshot.clearTime <= challenge.maxTimeSec : true;
  }
  if (mod === 'coin_rush') {
    return snapshot.coinsCollected >= (challenge.targetCoins ?? 5);
  }
  if (mod === 'no_hit_trial') {
    return snapshot.damageTaken === 0;
  }
  if (mod === 'boss_slayer') {
    return Boolean(snapshot.bossDefeatedName);
  }
  return true;
}

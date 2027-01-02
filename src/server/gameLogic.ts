import crypto from 'node:crypto';
import type {
  GlobalEventDef,
  LeaderboardCategory,
  RoomPlayerState,
} from '../game/onlineTypes';
import type { AttackKind, WeaponId } from '../game/types';
import { WEAPON_BY_ID } from '../game/v3data';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(): string {
  let code = '';
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    code += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
  }
  return code;
}

export function generatePlayerCode(uid: string): string {
  const hash = crypto.createHash('sha256').update(uid).digest();
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += ROOM_CODE_ALPHABET[hash[i] % ROOM_CODE_ALPHABET.length];
  }
  return `ST-${suffix}`;
}

export function sanitizeUsername(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\- ]/g, '').trim().slice(0, 24);
  return cleaned.length >= 2 ? cleaned : 'ShadowRunner';
}

const BLOCKED_WORDS = ['fuck', 'shit', 'bitch', 'asshole', 'bastard', 'slut', 'cunt', 'nigger', 'faggot'];

export function sanitizeChatText(raw: string): { ok: boolean; text: string; reason?: string } {
  if (typeof raw !== 'string') return { ok: false, text: '', reason: 'Invalid message' };
  const stripped = raw.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!stripped) return { ok: false, text: '', reason: 'Message cannot be empty' };
  if (stripped.length > 160) return { ok: false, text: '', reason: 'Message too long (max 160 chars)' };

  let moderated = stripped;
  for (const word of BLOCKED_WORDS) {
    const re = new RegExp(`\\b${word}\\b`, 'gi');
    moderated = moderated.replace(re, '***');
  }
  return { ok: true, text: moderated };
}

export class SlidingWindowLimiter {
  private buckets = new Map<string, number[]>();

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number,
  ) {}

  allow(key: string, nowMs = Date.now()): boolean {
    const arr = this.buckets.get(key) ?? [];
    const cutoff = nowMs - this.windowMs;
    const recent = arr.filter((t) => t > cutoff);
    if (recent.length >= this.maxRequests) {
      this.buckets.set(key, recent);
      return false;
    }
    recent.push(nowMs);
    this.buckets.set(key, recent);
    return true;
  }
}

export interface AuthoritativeHitResult {
  hit: boolean;
  damage: number;
  knockbackVx: number;
  knockbackVy: number;
  isCrit: boolean;
}

/**
 * Server-authoritative PvP hit computation.
 * Client sends ONLY attack intent (kind, facing); server computes reach, damage, and knockback.
 */
export function computeAuthoritativePvpHit(
  attacker: Pick<RoomPlayerState, 'x' | 'y' | 'facing' | 'weaponId' | 'weaponLevel' | 'downed'>,
  target: Pick<RoomPlayerState, 'x' | 'y' | 'hp' | 'downed' | 'invulnUntil'>,
  attackKind: AttackKind,
  nowMs: number,
): AuthoritativeHitResult {
  if (attacker.downed || target.downed || target.hp <= 0 || nowMs < target.invulnUntil) {
    return { hit: false, damage: 0, knockbackVx: 0, knockbackVy: 0, isCrit: false };
  }

  const weapon = WEAPON_BY_ID[attacker.weaponId as WeaponId] ?? WEAPON_BY_ID.shadow_sword;
  const isHeavy = attackKind === 'heavy' || attackKind === 'ground_slam';
  const isWave = attackKind === 'charged_wave';
  const reach = isWave ? 320 : Math.min(130, weapon.reach + (isHeavy ? 18 : 8));
  const verticalWindow = attackKind === 'ground_slam' ? 96 : 74;

  const dx = target.x - attacker.x;
  const dy = Math.abs(target.y - attacker.y);
  const inFront = attacker.facing === 1 ? dx >= -18 && dx <= reach : dx <= 18 && dx >= -reach;
  const withinSlam = attackKind === 'ground_slam' && Math.abs(dx) <= 115 && dy <= verticalWindow;

  if (!withinSlam && (!inFront || dy > verticalWindow)) {
    return { hit: false, damage: 0, knockbackVx: 0, knockbackVy: 0, isCrit: false };
  }

  // Normalized competitive PvP damage scaling so skill matters and high-tier blades stay balanced
  const tierBonus = Math.min(4, Math.max(0, (attacker.weaponLevel ?? 1) - 1)) * 1.5;
  const basePvp = Math.round(12 + (weapon.baseDamage - 24) * 0.22 + tierBonus);
  const mult = isHeavy ? 1.45 : isWave ? 1.2 : attackKind === 'basic_3' ? 1.3 : 1.0;
  const isCrit = attackKind === 'basic_3' || attackKind === 'heavy';
  const damage = Math.max(8, Math.min(34, Math.round(basePvp * mult)));
  const dir = dx >= 0 ? 1 : -1;

  return {
    hit: true,
    damage,
    knockbackVx: dir * (isHeavy ? 420 : 280),
    knockbackVy: isHeavy ? -260 : -170,
    isCrit,
  };
}

export function calculateEloDelta(winnerRating: number, loserRating: number): {
  winnerDelta: number;
  loserDelta: number;
} {
  const k = 28;
  const expectedWin = 1 / (1 + Math.pow(10, (loserRating - winnerRating) / 400));
  const delta = Math.max(6, Math.round(k * (1 - expectedWin)));
  return { winnerDelta: delta, loserDelta: -Math.max(5, Math.round(delta * 0.85)) };
}

export interface LeaderboardSubmissionPayload {
  category: LeaderboardCategory;
  levelNumber?: number;
  clearTimeSec?: number;
  survivalWave?: number;
  survivalKills?: number;
  runnerScore?: number;
  runnerDistanceM?: number;
  runnerEmbers?: number;
  xp?: number;
  playerLevel?: number;
  runDurationSec?: number;
  dateKey?: string;
  submissionKey?: string;
}

/**
 * Server-side anti-cheat plausibility gate for leaderboard submissions.
 */
export function validateLeaderboardSubmission(
  payload: LeaderboardSubmissionPayload,
): { ok: true; normalizedScore: number; displayValue: string } | { ok: false; reason: string } {
  const { category } = payload;

  if (category === 'best_pvp') {
    return { ok: false, reason: 'PvP rankings are updated strictly by authoritative arena matches.' };
  }

  if (category === 'shadow_runner') {
    const score = Math.floor(Number(payload.runnerScore));
    const distM = Math.floor(Number(payload.runnerDistanceM ?? 0));
    const dur =
      payload.runDurationSec === undefined
        ? Math.max(1, distM / 18)
        : Number(payload.runDurationSec);
    if (!Number.isFinite(score) || score <= 0 || score > 25_000_000) {
      return { ok: false, reason: 'Runner score out of plausible bounds.' };
    }
    if (!Number.isFinite(distM) || distM < 0 || distM > 500_000) {
      return { ok: false, reason: 'Runner distance out of plausible bounds.' };
    }
    if (!Number.isFinite(dur) || dur < 0 || (distM > 40 && dur < distM / 80)) {
      return { ok: false, reason: 'Runner duration failed plausibility check.' };
    }
    return {
      ok: true,
      normalizedScore: score,
      displayValue: `${score.toLocaleString()} pts · ${distM} m`,
    };
  }

  if (category === 'fastest_level') {
    const lvl = Math.floor(Number(payload.levelNumber));
    const clearTime = Number(payload.clearTimeSec);
    if (!Number.isFinite(lvl) || lvl < 1 || lvl > 51) {
      return { ok: false, reason: 'Invalid level number.' };
    }
    // Anti-cheat: no level in SHADOW TRAP can legitimately finish under 3.5 seconds
    if (!Number.isFinite(clearTime) || clearTime < 3.5 || clearTime > 1800) {
      return { ok: false, reason: 'Clear time failed anti-cheat plausibility check.' };
    }
    const rounded = Math.round(clearTime * 100) / 100;
    return {
      ok: true,
      normalizedScore: Math.round(1000000 - rounded * 100), // Higher score = faster time
      displayValue: `${rounded.toFixed(2)}s · Lv.${lvl}`,
    };
  }

  if (category === 'highest_survival') {
    const wave = Math.floor(Number(payload.survivalWave));
    const kills = Math.floor(Number(payload.survivalKills ?? 0));
    const dur = Number(payload.runDurationSec ?? wave * 10);
    if (!Number.isFinite(wave) || wave < 1 || wave > 150) {
      return { ok: false, reason: 'Survival wave out of plausible range.' };
    }
    if (!Number.isFinite(kills) || kills < 0 || kills > wave * 25) {
      return { ok: false, reason: 'Survival kill count failed plausibility check.' };
    }
    if (dur < wave * 3) {
      return { ok: false, reason: 'Survival run duration too short for reported wave.' };
    }
    return {
      ok: true,
      normalizedScore: wave * 1000 + kills,
      displayValue: `Wave ${wave} · ${kills} KOs`,
    };
  }

  if (category === 'daily_challenge') {
    const clearTime = Number(payload.clearTimeSec);
    const dateKey = typeof payload.dateKey === 'string' ? payload.dateKey.trim() : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
      return { ok: false, reason: 'Invalid daily challenge date key.' };
    }
    if (!Number.isFinite(clearTime) || clearTime < 4.0 || clearTime > 1800) {
      return { ok: false, reason: 'Daily clear time failed plausibility check.' };
    }
    const rounded = Math.round(clearTime * 100) / 100;
    return {
      ok: true,
      normalizedScore: Math.round(1000000 - rounded * 100),
      displayValue: `${rounded.toFixed(2)}s`,
    };
  }

  if (category === 'top_players' || category === 'weekly' || category === 'monthly') {
    const playerLevel = Math.floor(Number(payload.playerLevel));
    const xp = Math.floor(Number(payload.xp));
    if (!Number.isFinite(playerLevel) || playerLevel < 1 || playerLevel > 250) {
      return { ok: false, reason: 'Player level out of bounds.' };
    }
    if (!Number.isFinite(xp) || xp < 0 || xp > 2_000_000) {
      return { ok: false, reason: 'XP out of bounds.' };
    }
    const score = playerLevel * 1000 + Math.min(99999, xp);
    return {
      ok: true,
      normalizedScore: score,
      displayValue: `Lv.${playerLevel} · ${score.toLocaleString()} pts`,
    };
  }

  return { ok: false, reason: 'Unknown leaderboard category.' };
}

export function getUtcDateInfo(now = new Date()): {
  dateKey: string;
  nextResetIso: string;
  msUntilReset: number;
} {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const nextMidnight = new Date(Date.UTC(y, now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0));
  return {
    dateKey: `${y}-${m}-${d}`,
    nextResetIso: nextMidnight.toISOString(),
    msUntilReset: Math.max(0, nextMidnight.getTime() - now.getTime()),
  };
}

export interface RawGhostSampleInput {
  t: number;
  x: number;
  y: number;
  f: number;
}

export function downsampleGhostSamples(
  samples: Array<{ t: number; x: number; y: number; f: 1 | -1 }>,
  maxSamples = 240,
): Array<{ t: number; x: number; y: number; f: 1 | -1 }> {
  if (samples.length <= maxSamples) return samples;
  const result: Array<{ t: number; x: number; y: number; f: 1 | -1 }> = [];
  const step = (samples.length - 1) / (maxSamples - 1);
  for (let i = 0; i < maxSamples; i++) {
    result.push(samples[Math.round(i * step)]);
  }
  return result;
}

export function validateGhostSubmission(body: {
  levelNumber?: unknown;
  clearTimeSec?: unknown;
  samples?: unknown;
}):
  | {
      ok: true;
      levelNumber: number;
      clearTimeSec: number;
      samples: Array<{ t: number; x: number; y: number; f: 1 | -1 }>;
    }
  | { ok: false; reason: string } {
  const levelNumber = Math.floor(Number(body.levelNumber));
  const clearTimeSec = Number(body.clearTimeSec);
  if (!Number.isFinite(levelNumber) || levelNumber < 1 || levelNumber > 51) {
    return { ok: false, reason: 'Invalid level number for ghost.' };
  }
  if (!Number.isFinite(clearTimeSec) || clearTimeSec < 3.5 || clearTimeSec > 1800) {
    return { ok: false, reason: 'Ghost clear time failed plausibility check.' };
  }
  if (!Array.isArray(body.samples) || body.samples.length < 4 || body.samples.length > 600) {
    return { ok: false, reason: 'Ghost sample count out of bounds (4–600).' };
  }

  const sanitized: Array<{ t: number; x: number; y: number; f: 1 | -1 }> = [];
  let prevT = -1;
  for (const raw of body.samples as RawGhostSampleInput[]) {
    if (!raw || typeof raw !== 'object') {
      return { ok: false, reason: 'Malformed ghost sample.' };
    }
    const t = Number(raw.t);
    const x = Number(raw.x);
    const y = Number(raw.y);
    if (
      !Number.isFinite(t) ||
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      t < 0 ||
      t > clearTimeSec + 5 ||
      Math.abs(x) > 50000 ||
      Math.abs(y) > 20000
    ) {
      return { ok: false, reason: 'Ghost sample coordinates out of bounds.' };
    }
    if (t < prevT) {
      return { ok: false, reason: 'Ghost timestamps must be non-decreasing.' };
    }
    prevT = t;
    sanitized.push({
      t: Math.round(t * 10) / 10,
      x: Math.round(x),
      y: Math.round(y),
      f: Number(raw.f) === -1 ? -1 : 1,
    });
  }

  return {
    ok: true,
    levelNumber,
    clearTimeSec: Math.round(clearTimeSec * 100) / 100,
    samples: downsampleGhostSamples(sanitized, 240),
  };
}

export function getPeriodKeys(now = new Date()): { weekKey: string; monthKey: string; seasonKey: string } {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const startOfYear = Date.UTC(year, 0, 1);
  const weekNum = Math.ceil(((now.getTime() - startOfYear) / 86400000 + 1) / 7);
  const season = Math.floor(now.getUTCMonth() / 3) + 1;
  return {
    weekKey: `${year}-W${String(weekNum).padStart(2, '0')}`,
    monthKey: `${year}-${month}`,
    seasonKey: `${year}-S${season}`,
  };
}

/**
 * Deterministic UTC server-controlled Global Events calendar.
 */
export function computeServerGlobalEvents(
  now = new Date(),
  communityTotals: Record<string, number> = {},
  userProgress: Record<string, number> = {},
  userClaimed: Record<string, boolean> = {},
): GlobalEventDef[] {
  const { weekKey, monthKey, seasonKey } = getPeriodKeys(now);
  const nowMs = now.getTime();

  // Compute real UTC week boundaries (Mon 00:00 UTC -> next Mon 00:00 UTC)
  const day = now.getUTCDay();
  const diffToMon = (day + 6) % 7;
  const weekStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - diffToMon, 0, 0, 0));
  const weekEnd = new Date(weekStart.getTime() + 7 * 86400000);

  // Compute real UTC 48h rotating boss event window
  const cycle48h = Math.floor(nowMs / (48 * 3600000));
  const bossStart = new Date(cycle48h * 48 * 3600000);
  const bossEnd = new Date((cycle48h + 1) * 48 * 3600000);

  // Compute real UTC day window for limited-time mission
  const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0));
  const dayEnd = new Date(dayStart.getTime() + 86400000);

  // Compute real UTC month/season end
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0));
  const monthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0));

  const defs: Array<Omit<GlobalEventDef, 'remainingSec' | 'communityTotal' | 'myProgress' | 'claimed'>> = [
    {
      id: `weekly_${weekKey}`,
      kind: 'weekly_challenge',
      title: `Weekly Shadow Hunt (${weekKey})`,
      hindiTitle: `साप्ताहिक शैडो शिकार (${weekKey})`,
      description: 'Defeat 15 Shadow Enemies or PvP rivals in Online or Campaign runs before weekly reset.',
      hindiDescription: 'साप्ताहिक रीसेट से पहले 15 शैडो शत्रुओं या PvP प्रतिद्वंद्वियों को परास्त करें।',
      target: 15,
      unitLabel: 'KOs',
      rewardCoins: 220,
      rewardGems: 5,
      worldId: 'forest',
      startsAt: weekStart.toISOString(),
      endsAt: weekEnd.toISOString(),
    },
    {
      id: `boss_event_${cycle48h}`,
      kind: 'boss_event',
      title: 'Eclipse Raid: Ancient Architect',
      hindiTitle: 'ग्रहण रेड: प्राचीन शिल्पी',
      description: 'Deal 300 boss damage or clear a Multiplayer Boss Raid during the 48-hour surge.',
      hindiDescription: '48 घंटे के बॉस इवेंट में 300 बॉस डैमेज दें या मल्टीप्लेयर बॉस रेड जीतें।',
      target: 300,
      unitLabel: 'Boss DMG',
      rewardCoins: 300,
      rewardGems: 8,
      worldId: 'shadow',
      startsAt: bossStart.toISOString(),
      endsAt: bossEnd.toISOString(),
    },
    {
      id: `limited_${dayStart.toISOString().slice(0, 10)}`,
      kind: 'limited_mission',
      title: '24-Hour Arena Duelist',
      hindiTitle: '24-घंटे अखाड़ा द्वंद्व',
      description: 'Complete 2 Online PvP Arena or Co-op Room matches before UTC midnight.',
      hindiDescription: 'UTC मध्यरात्रि से पहले 2 ऑनलाइन PvP या को-ऑप मैच पूरे करें।',
      target: 2,
      unitLabel: 'Matches',
      rewardCoins: 140,
      rewardGems: 3,
      worldId: 'city',
      startsAt: dayStart.toISOString(),
      endsAt: dayEnd.toISOString(),
    },
    {
      id: `season_${seasonKey}`,
      kind: 'seasonal_reward',
      title: `Season ${seasonKey} Shadow Vanguard`,
      hindiTitle: `सीज़न ${seasonKey} शैडो वैनगार्ड`,
      description: 'Clear 10 stages, community levels, or online matches this season for the Vanguard Crest reward.',
      hindiDescription: 'वैनगार्ड इनाम के लिए इस सीज़न 10 लेवल या ऑनलाइन मैच पूरे करें।',
      target: 10,
      unitLabel: 'Clears',
      rewardCoins: 500,
      rewardGems: 15,
      rewardTitle: 'Shadow Vanguard',
      worldId: 'castle',
      startsAt: monthStart.toISOString(),
      endsAt: monthEnd.toISOString(),
    },
    {
      id: `community_${monthKey}`,
      kind: 'community_competition',
      title: `Global Community Goal (${monthKey})`,
      hindiTitle: `वैश्विक कम्युनिटी लक्ष्य (${monthKey})`,
      description: 'Every player’s verified clears & boss kills add to the global community pool. Contribute 3 clears to qualify.',
      hindiDescription: 'हर खिलाड़ी की जीत कम्युनिटी पूल में जुड़ती है। इनाम के लिए 3 योगदान दें।',
      target: 3,
      unitLabel: 'Contributions',
      rewardCoins: 350,
      rewardGems: 10,
      worldId: 'underground',
      startsAt: monthStart.toISOString(),
      endsAt: monthEnd.toISOString(),
      communityGoal: 500,
    },
  ];

  return defs.map((d) => ({
    ...d,
    remainingSec: Math.max(0, Math.floor((Date.parse(d.endsAt) - nowMs) / 1000)),
    communityTotal: communityTotals[d.id] ?? 0,
    myProgress: userProgress[d.id] ?? 0,
    claimed: Boolean(userClaimed[d.id]),
  }));
}

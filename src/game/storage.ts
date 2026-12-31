import {
  ABILITIES,
  ACHIEVEMENTS,
  SKINS,
  SURVIVAL_MILESTONES,
  TOTAL_LEVELS,
  UPGRADE_BY_KEY,
  UPGRADES,
  WORLDS,
} from './constants';
import { isConsecutiveDateKey } from './daily';
import { createDefaultLoginStreakState, sanitizeLoginStreakState } from './loginStreak';
import { submitLocalLeaderboardEntry } from './leaderboard';
import { sanitizeCustomTouchLayout } from '../services/touchLayout';
import { createDefaultRealtySave, sanitizeRealtySave } from './realty/progression';
import { createDefaultShadowRunnerSave, sanitizeShadowRunnerSave } from './runner/progression';
import { createDefaultTrollSave, sanitizeTrollSave } from './troll/progression';
import {
  SECRET_BOSS_LEVEL,
  SECRET_MISSIONS,
  SKILL_BY_ID,
  SKILL_NODES,
  STORY_MEMORIES,
  WEAPON_BY_ID,
  WEAPONS,
} from './v3data';
import type {
  AbilityId,
  GhostReplayData,
  GhostSample,
  GraphicsQuality,
  Language,
  LevelProgress,
  LocalLeaderboardEntry,
  ParticleDensity,
  PlayerStats,
  RunStatsDelta,
  SaveData,
  SkillNodeId,
  SkillTreeLevels,
  SkinDef,
  SkinId,
  SpecialAbilityId,
  TouchControlMargin,
  TouchControlsMode,
  TouchControlStyle,
  UpgradeKey,
  UpgradeLevels,
  WeaponId,
  WorldId,
  WorldTheme,
} from './types';

import {
  createDefaultOpenWorldSave,
  sanitizeOpenWorldSave,
} from './openWorldSystems';

export const STORAGE_KEY = 'shadow_trap_save_v5';
const LEGACY_KEYS = ['shadow_trap_save_v4', 'shadow_trap_save_v3', 'shadow_trap_save_v2', 'shadow_trap_save_v1'];
const CURRENT_SAVE_VERSION = 5;

export function createDefaultUpgrades(): UpgradeLevels {
  return {
    dash_mastery: 0,
    shield_fortitude: 0,
    phantom_veil: 0,
    chrono_warp: 0,
    vitality_core: 0,
    treasure_magnet: 0,
  };
}

export function createDefaultSkillTree(): SkillTreeLevels {
  return {
    combo_fury: 0,
    heavy_breaker: 0,
    charged_surge: 0,
    phantom_step: 0,
    energy_conduit: 0,
    transform_mastery: 0,
    iron_will: 0,
    relic_hunter: 0,
    second_wind: 0,
  };
}

export function createDefaultStats(): PlayerStats {
  return {
    enemiesDefeated: 0,
    totalDamageDealt: 0,
    combosLanded: 0,
    maxCombo: 0,
    transformationsUsed: 0,
    breakablesSmashed: 0,
    switchesActivated: 0,
    survivalWavesCleared: 0,
    timeAttackClears: 0,
  };
}

export function createDefaultSave(): SaveData {
  return {
    saveVersion: CURRENT_SAVE_VERSION,
    unlockedLevel: 1,
    totalCoins: 0,
    totalGems: 0,
    totalEmbers: 0,
    xp: 0,
    playerLevel: 1,
    ownedSkins: ['lantern_wanderer'],
    selectedSkin: 'lantern_wanderer',
    unlockedAbilities: ['double_jump', 'shadow_dash'],
    equippedSpecial: 'shadow_shield',
    upgrades: createDefaultUpgrades(),
    ownedWeapons: ['shadow_sword'],
    equippedWeapon: 'shadow_sword',
    weaponLevels: { shadow_sword: 1 },
    skillTree: createDefaultSkillTree(),
    storyChaptersSeen: [],
    discoveredMemories: [],
    discoveredTreasureRooms: [],
    completedSecretMissions: [],
    claimedSecretMissions: [],
    completedShadowChallenges: [],
    survivalBestWave: 0,
    survivalBestKills: 0,
    timeAttackBests: {},
    ghostReplays: {},
    ghostReplayEnabled: true,
    secretBossDefeated: false,
    alternateEndingUnlocked: false,
    rareRelics: [],
    stats: createDefaultStats(),
    completedLevels: {},
    bossesDefeated: [],
    completedDailyDates: [],
    dailyStreak: 0,
    loginStreak: createDefaultLoginStreakState(),
    shadowRunner: createDefaultShadowRunnerSave(),
    unlockedAchievements: [],
    claimedAchievements: [],
    totalAbilitiesUsed: 0,
    totalSecretsFound: 0,
    lastSavedAt: new Date().toISOString(),
    soundEnabled: true,
    musicEnabled: true,
    sfxVolume: 0.85,
    musicVolume: 0.65,
    touchControlsMode: 'auto',
    touchSensitivity: 1.0,
    touchControlStyle: 'buttons',
    touchControlOpacity: 0.9,
    touchControlMargin: 'normal',
    touchJoystickSensitivity: 1.0,
    hapticsEnabled: true,
    graphicsQuality: 'high',
    particleDensity: 'high',
    reducedShake: false,
    reducedEffects: false,
    weatherAudioEnabled: true,
    language: 'en',
    openWorld: createDefaultOpenWorldSave(),
    trollMode: createDefaultTrollSave(),
    realtyRush: createDefaultRealtySave(),
    lastSelectedHomeGame: 'runner',
    ngPlusUnlocked: false,
    ngPlusActive: false,
    ngPlusCycle: 0,
    ngPlusRelics: [],
    puzzlesSolved: [],
    stealthTakedowns: 0,
    miniBossesDefeated: [],
    claimedWorldRewards: [],
    lastDailyDateKey: null,
    dailyBestTimes: {},
    endlessBestScore: 0,
    endlessBestDistance: 0,
    endlessBestTime: 0,
    endlessTotalRuns: 0,
    claimedSurvivalMilestones: [],
    localLeaderboard: [],
    submittedRecordIds: [],
  };
}

export function getXpForNextLevel(playerLevel: number): number {
  return 100 + (playerLevel - 1) * 55;
}

export function computeLevelStars(
  coinsCollected: number,
  totalCoins: number,
  damageTaken: number,
  secretFound: boolean,
  clearTime: number,
  bossDefeated: boolean,
): 1 | 2 | 3 {
  let score = 1;
  const coinRatio = totalCoins > 0 ? coinsCollected / totalCoins : 1;
  if (coinRatio >= 0.65 || secretFound || bossDefeated) score += 1;
  if (damageTaken === 0 || (coinRatio >= 0.8 && clearTime <= 65) || (bossDefeated && damageTaken <= 1)) {
    score += 1;
  }
  return Math.max(1, Math.min(3, score)) as 1 | 2 | 3;
}

export function getTotalStars(save: SaveData): number {
  let total = 0;
  for (const progress of Object.values(save.completedLevels)) {
    total += progress.stars ?? 1;
  }
  return total;
}

export function countWorldCompletedLevels(save: SaveData, levelStart: number, levelEnd: number): number {
  let count = 0;
  for (let n = levelStart; n <= levelEnd; n++) {
    if (save.completedLevels[n]) count += 1;
  }
  return count;
}

export interface WorldProgressSummary {
  world: WorldTheme;
  unlocked: boolean;
  completed: boolean;
  rewardClaimed: boolean;
  completedCount: number;
  totalCount: number;
  stars: number;
  maxStars: number;
  isCurrent: boolean;
}

export interface CampaignProgressSummary {
  completedLevelsCount: number;
  totalLevels: number;
  percentComplete: number;
  totalStars: number;
  maxStars: number;
  nextLevel: number;
  currentWorld: WorldTheme;
  worldsCompletedCount: number;
  worlds: WorldProgressSummary[];
}

export function getCampaignProgressSummary(
  save: SaveData,
  currentLevel?: number,
): CampaignProgressSummary {
  const nextLevel = Math.max(1, Math.min(TOTAL_LEVELS, save.unlockedLevel));
  const activeLvl = Math.max(1, Math.min(TOTAL_LEVELS, currentLevel ?? nextLevel));
  const claimedSet = new Set<WorldId>(save.claimedWorldRewards ?? []);
  let completedLevelsCount = 0;
  let totalStars = 0;
  let worldsCompletedCount = 0;
  let currentWorld = WORLDS[0];

  const worlds: WorldProgressSummary[] = WORLDS.map((world) => {
    const totalCount = world.levelEnd - world.levelStart + 1;
    let completedCount = 0;
    let stars = 0;
    for (let n = world.levelStart; n <= world.levelEnd; n++) {
      const prog = save.completedLevels[n];
      if (prog) {
        completedCount += 1;
        stars += prog.stars ?? 1;
      }
    }
    completedLevelsCount += completedCount;
    totalStars += stars;
    const completed = completedCount >= totalCount;
    if (completed) worldsCompletedCount += 1;
    const isCurrent = nextLevel >= world.levelStart && nextLevel <= world.levelEnd;
    if (activeLvl >= world.levelStart && activeLvl <= world.levelEnd) {
      currentWorld = world;
    }
    return {
      world,
      unlocked: save.unlockedLevel >= world.levelStart,
      completed,
      rewardClaimed: claimedSet.has(world.id) || (completed && Boolean(world.worldRelic && save.rareRelics.includes(world.worldRelic))),
      completedCount,
      totalCount,
      stars,
      maxStars: totalCount * 3,
      isCurrent,
    };
  });

  return {
    completedLevelsCount,
    totalLevels: TOTAL_LEVELS,
    percentComplete: Math.round((completedLevelsCount / TOTAL_LEVELS) * 100),
    totalStars,
    maxStars: TOTAL_LEVELS * 3,
    nextLevel,
    currentWorld,
    worldsCompletedCount,
    worlds,
  };
}

export function getTotalUpgradeTiers(save: SaveData): number {
  return (
    save.upgrades.dash_mastery +
    save.upgrades.shield_fortitude +
    save.upgrades.phantom_veil +
    save.upgrades.chrono_warp +
    save.upgrades.vitality_core +
    save.upgrades.treasure_magnet
  );
}

export function getTotalSkillPoints(save: SaveData): number {
  return Object.values(save.skillTree).reduce((sum, v) => sum + v, 0);
}

export function isSecretBossUnlocked(save: SaveData): boolean {
  return (
    save.bossesDefeated.length >= 5 ||
    save.discoveredMemories.length >= 5 ||
    save.discoveredTreasureRooms.length >= 3 ||
    save.secretBossDefeated
  );
}

export function isNewGamePlusUnlocked(save: SaveData): boolean {
  return Boolean(
    save.ngPlusUnlocked ||
      save.completedLevels[TOTAL_LEVELS] ||
      save.bossesDefeated.includes(TOTAL_LEVELS) ||
      save.bossesDefeated.length >= 5,
  );
}

export function toggleNewGamePlusMode(
  save: SaveData,
  active: boolean,
): { nextSave: SaveData; success: boolean; reason?: string } {
  if (!isNewGamePlusUnlocked(save)) {
    return { nextSave: save, success: false, reason: 'Complete the main campaign (Level 50) first' };
  }
  const cycle = Math.max(1, save.ngPlusCycle ?? 1);
  return {
    nextSave: {
      ...save,
      ngPlusUnlocked: true,
      ngPlusActive: active,
      ngPlusCycle: cycle,
      lastSavedAt: new Date().toISOString(),
    },
    success: true,
  };
}

export function advanceNewGamePlusCycle(save: SaveData): SaveData {
  const nextCycle = Math.max(1, (save.ngPlusCycle ?? 1) + 1);
  return {
    ...save,
    ngPlusUnlocked: true,
    ngPlusActive: true,
    ngPlusCycle: nextCycle,
    lastSavedAt: new Date().toISOString(),
  };
}

export function getEffectiveWeaponDamage(weaponId: WeaponId, upgradeLevel = 1): number {
  const def = WEAPON_BY_ID[weaponId] ?? WEAPONS[0];
  const lvl = Math.max(1, Math.min(def.maxUpgradeLevel, upgradeLevel));
  return Math.round(def.baseDamage * (1 + (lvl - 1) * 0.18));
}

export function getWeaponUpgradeCost(weaponId: WeaponId, currentLevel: number): { coins: number; gems: number } {
  const def = WEAPON_BY_ID[weaponId] ?? WEAPONS[0];
  const base = Math.max(30, Math.round(def.baseDamage * 1.4));
  return {
    coins: base + (currentLevel - 1) * 35,
    gems: currentLevel >= 2 ? currentLevel - 1 : 0,
  };
}

export function getSecretMissionProgress(save: SaveData, missionId: string): number {
  const m = SECRET_MISSIONS.find((x) => x.id === missionId);
  if (!m) return 0;
  switch (m.metric) {
    case 'enemies_defeated':
      return save.stats.enemiesDefeated;
    case 'combos_landed':
      return save.stats.combosLanded;
    case 'breakables_smashed':
      return save.stats.breakablesSmashed;
    case 'switches_activated':
      return save.stats.switchesActivated;
    case 'transformations_used':
      return save.stats.transformationsUsed;
    case 'treasure_rooms':
      return save.discoveredTreasureRooms.length;
    case 'no_hit_clear':
      return Object.values(save.completedLevels).filter((p) => p.stars >= 3).length;
    case 'survival_wave':
      return save.survivalBestWave;
    case 'time_attack_clears':
      return save.stats.timeAttackClears;
    case 'secret_boss':
      return save.secretBossDefeated ? 1 : 0;
    default:
      return 0;
  }
}

export function getAchievementProgress(save: SaveData, achievementId: string): number {
  switch (achievementId) {
    case 'first_escape':
      return Object.keys(save.completedLevels).length;
    case 'secret_seeker':
      return save.totalSecretsFound;
    case 'gem_hunter': {
      const levelGems = Object.values(save.completedLevels).reduce(
        (acc, p) => acc + (p.gemsCollected ?? 0),
        0,
      );
      return Math.max(save.totalGems, levelGems);
    }
    case 'boss_slayer_1':
      return save.bossesDefeated.length;
    case 'forest_master':
      return countWorldCompletedLevels(save, 1, 10);
    case 'world_deception_master':
      return countWorldCompletedLevels(save, 11, 20);
    case 'world_hunt_master':
      return countWorldCompletedLevels(save, 21, 30);
    case 'world_nightmare_master':
      return countWorldCompletedLevels(save, 31, 40);
    case 'world_shadow_master':
      return countWorldCompletedLevels(save, 41, 50);
    case 'star_collector':
      return getTotalStars(save);
    case 'ability_adept':
      return save.totalAbilitiesUsed;
    case 'daily_challenger':
      return save.completedDailyDates.length;
    case 'hero_collector':
      return save.ownedSkins.length;
    case 'upgrade_smith':
      return getTotalUpgradeTiers(save) + getTotalSkillPoints(save);
    case 'boss_slayer_all':
      return save.bossesDefeated.length;
    case 'grand_escape': {
      let campaignCleared = 0;
      for (let n = 1; n <= TOTAL_LEVELS; n++) {
        if (save.completedLevels[n]) campaignCleared += 1;
      }
      return campaignCleared;
    }
    // v3.0 achievements
    case 'blade_initiate':
      return save.stats.enemiesDefeated;
    case 'weapon_collector':
      return save.ownedWeapons.length;
    case 'shadow_transformed':
      return save.stats.transformationsUsed;
    case 'survival_champion':
      return save.survivalBestWave;
    case 'time_master':
      return save.stats.timeAttackClears;
    case 'challenge_victor':
      return save.completedShadowChallenges.length;
    case 'memory_keeper':
      return save.discoveredMemories.length;
    case 'true_ending':
      return save.alternateEndingUnlocked ? 1 : 0;
    case 'daily_devotee':
      return save.completedDailyDates.length;
    case 'daily_streak_master':
      return save.dailyStreak;
    case 'endless_voyager':
      return save.endlessBestDistance ?? 0;
    case 'endless_legend':
      return save.endlessBestScore ?? 0;
    default:
      return 0;
  }
}

export function evaluateSecretMissions(save: SaveData): SaveData {
  const completed = new Set(save.completedSecretMissions);
  let changed = false;
  for (const m of SECRET_MISSIONS) {
    if (!completed.has(m.id) && getSecretMissionProgress(save, m.id) >= m.target) {
      completed.add(m.id);
      changed = true;
    }
  }
  if (!changed) return save;
  return { ...save, completedSecretMissions: Array.from(completed) };
}

export function evaluateAchievements(save: SaveData): SaveData {
  const unlocked = new Set(save.unlockedAchievements);
  let changed = false;
  for (const ach of ACHIEVEMENTS) {
    if (!unlocked.has(ach.id) && getAchievementProgress(save, ach.id) >= ach.target) {
      unlocked.add(ach.id);
      changed = true;
    }
  }
  if (!changed) return save;
  return { ...save, unlockedAchievements: Array.from(unlocked) };
}

export function claimAchievementReward(
  save: SaveData,
  achievementId: string,
): { nextSave: SaveData; claimed: boolean } {
  const ach = ACHIEVEMENTS.find((a) => a.id === achievementId);
  if (!ach) return { nextSave: save, claimed: false };
  if (!save.unlockedAchievements.includes(achievementId)) return { nextSave: save, claimed: false };
  if (save.claimedAchievements.includes(achievementId)) return { nextSave: save, claimed: false };

  const nextSave: SaveData = {
    ...save,
    totalCoins: save.totalCoins + ach.rewardCoins,
    totalGems: save.totalGems + ach.rewardGems,
    claimedAchievements: [...save.claimedAchievements, achievementId],
    lastSavedAt: new Date().toISOString(),
  };
  return { nextSave, claimed: true };
}

export function claimSecretMissionReward(
  save: SaveData,
  missionId: string,
): { nextSave: SaveData; claimed: boolean } {
  const m = SECRET_MISSIONS.find((x) => x.id === missionId);
  if (!m) return { nextSave: save, claimed: false };
  if (!save.completedSecretMissions.includes(missionId)) return { nextSave: save, claimed: false };
  if (save.claimedSecretMissions.includes(missionId)) return { nextSave: save, claimed: false };

  const nextSave: SaveData = evaluateAchievements({
    ...save,
    totalCoins: save.totalCoins + m.rewardCoins,
    totalGems: save.totalGems + m.rewardGems,
    claimedSecretMissions: [...save.claimedSecretMissions, missionId],
    lastSavedAt: new Date().toISOString(),
  });
  return { nextSave, claimed: true };
}

function sanitizeGhostSamples(raw: unknown): GhostSample[] {
  if (!Array.isArray(raw)) return [];
  const out: GhostSample[] = [];
  for (const item of raw) {
    if (item && typeof item === 'object') {
      const s = item as Partial<GhostSample>;
      if (Number.isFinite(s.t) && Number.isFinite(s.x) && Number.isFinite(s.y)) {
        out.push({
          t: Math.max(0, Math.round(Number(s.t) * 10) / 10),
          x: Math.round(Number(s.x)),
          y: Math.round(Number(s.y)),
          f: s.f === -1 ? -1 : 1,
        });
      }
    }
    if (out.length >= 600) break;
  }
  return out;
}

export function sanitizeSaveData(parsed: Partial<SaveData>): SaveData {
  const fallback = createDefaultSave();
  const validSkinIds = new Set<SkinId>(SKINS.map((s) => s.id));
  const validAbilityIds = new Set<AbilityId>(ABILITIES.map((a) => a.id));
  const validWeaponIds = new Set<WeaponId>(WEAPONS.map((w) => w.id));

  const ownedSkins: SkinId[] = Array.isArray(parsed.ownedSkins)
    ? Array.from(new Set(parsed.ownedSkins.filter((id): id is SkinId => validSkinIds.has(id as SkinId))))
    : ['lantern_wanderer'];
  if (!ownedSkins.includes('lantern_wanderer')) ownedSkins.unshift('lantern_wanderer');

  const selectedSkin: SkinId =
    parsed.selectedSkin && ownedSkins.includes(parsed.selectedSkin)
      ? parsed.selectedSkin
      : 'lantern_wanderer';

  const unlockedAbilities: AbilityId[] = Array.isArray(parsed.unlockedAbilities)
    ? Array.from(
        new Set(parsed.unlockedAbilities.filter((id): id is AbilityId => validAbilityIds.has(id as AbilityId))),
      )
    : ['double_jump', 'shadow_dash'];
  if (!unlockedAbilities.includes('double_jump')) unlockedAbilities.unshift('double_jump');
  if (!unlockedAbilities.includes('shadow_dash')) unlockedAbilities.push('shadow_dash');

  const validSpecials: SpecialAbilityId[] = ['shadow_shield', 'invisibility', 'time_slow'];
  const equippedSpecial: SpecialAbilityId =
    parsed.equippedSpecial && validSpecials.includes(parsed.equippedSpecial)
      ? parsed.equippedSpecial
      : 'shadow_shield';

  const ownedWeapons: WeaponId[] = Array.isArray(parsed.ownedWeapons)
    ? Array.from(new Set(parsed.ownedWeapons.filter((id): id is WeaponId => validWeaponIds.has(id as WeaponId))))
    : ['shadow_sword'];
  if (!ownedWeapons.includes('shadow_sword')) ownedWeapons.unshift('shadow_sword');

  const equippedWeapon: WeaponId =
    parsed.equippedWeapon && ownedWeapons.includes(parsed.equippedWeapon)
      ? parsed.equippedWeapon
      : 'shadow_sword';

  const weaponLevels: Partial<Record<WeaponId, number>> = { shadow_sword: 1 };
  if (parsed.weaponLevels && typeof parsed.weaponLevels === 'object') {
    for (const [wk, wv] of Object.entries(parsed.weaponLevels)) {
      if (validWeaponIds.has(wk as WeaponId)) {
        weaponLevels[wk as WeaponId] = Math.max(1, Math.min(5, Math.floor(Number(wv) || 1)));
      }
    }
  }
  for (const w of ownedWeapons) {
    if (!weaponLevels[w]) weaponLevels[w] = 1;
  }

  const rawUpgrades = parsed.upgrades ?? ({} as Partial<UpgradeLevels>);
  const upgrades: UpgradeLevels = {
    dash_mastery: Math.max(0, Math.min(3, Math.floor(Number(rawUpgrades.dash_mastery) || 0))),
    shield_fortitude: Math.max(0, Math.min(3, Math.floor(Number(rawUpgrades.shield_fortitude) || 0))),
    phantom_veil: Math.max(0, Math.min(3, Math.floor(Number(rawUpgrades.phantom_veil) || 0))),
    chrono_warp: Math.max(0, Math.min(3, Math.floor(Number(rawUpgrades.chrono_warp) || 0))),
    vitality_core: Math.max(0, Math.min(2, Math.floor(Number(rawUpgrades.vitality_core) || 0))),
    treasure_magnet: Math.max(0, Math.min(3, Math.floor(Number(rawUpgrades.treasure_magnet) || 0))),
  };

  const rawSkills = parsed.skillTree ?? ({} as Partial<SkillTreeLevels>);
  const skillTree: SkillTreeLevels = createDefaultSkillTree();
  for (const node of SKILL_NODES) {
    skillTree[node.id] = Math.max(
      0,
      Math.min(node.maxLevel, Math.floor(Number(rawSkills[node.id]) || 0)),
    );
  }

  const rawStats = parsed.stats ?? ({} as Partial<PlayerStats>);
  const stats: PlayerStats = {
    enemiesDefeated: Math.max(0, Math.floor(Number(rawStats.enemiesDefeated) || 0)),
    totalDamageDealt: Math.max(0, Math.floor(Number(rawStats.totalDamageDealt) || 0)),
    combosLanded: Math.max(0, Math.floor(Number(rawStats.combosLanded) || 0)),
    maxCombo: Math.max(0, Math.floor(Number(rawStats.maxCombo) || 0)),
    transformationsUsed: Math.max(0, Math.floor(Number(rawStats.transformationsUsed) || 0)),
    breakablesSmashed: Math.max(0, Math.floor(Number(rawStats.breakablesSmashed) || 0)),
    switchesActivated: Math.max(0, Math.floor(Number(rawStats.switchesActivated) || 0)),
    survivalWavesCleared: Math.max(0, Math.floor(Number(rawStats.survivalWavesCleared) || 0)),
    timeAttackClears: Math.max(0, Math.floor(Number(rawStats.timeAttackClears) || 0)),
  };

  const completedLevels: Record<number, LevelProgress> = {};
  if (parsed.completedLevels && typeof parsed.completedLevels === 'object') {
    for (const [k, v] of Object.entries(parsed.completedLevels)) {
      const num = Number(k);
      if (num >= 1 && num <= SECRET_BOSS_LEVEL && v && typeof v === 'object') {
        const raw = v as Partial<LevelProgress>;
        completedLevels[num] = {
          bestTime: Math.max(0.1, Number(raw.bestTime) || 30),
          coinsCollected: Math.max(0, Math.floor(Number(raw.coinsCollected) || 0)),
          totalCoins: Math.max(0, Math.floor(Number(raw.totalCoins) || 0)),
          gemsCollected: Math.max(0, Math.floor(Number(raw.gemsCollected) || 0)),
          stars: Math.max(1, Math.min(3, Math.floor(Number(raw.stars) || 1))) as 1 | 2 | 3,
          secretFound: Boolean(raw.secretFound),
        };
      }
    }
  }

  const timeAttackBests: Record<number, number> = {};
  if (parsed.timeAttackBests && typeof parsed.timeAttackBests === 'object') {
    for (const [k, v] of Object.entries(parsed.timeAttackBests)) {
      const num = Number(k);
      if (num >= 1 && num <= SECRET_BOSS_LEVEL && Number.isFinite(Number(v)) && Number(v) > 0) {
        timeAttackBests[num] = Number(v);
      }
    }
  }

  const ghostReplays: Record<number, GhostReplayData> = {};
  if (parsed.ghostReplays && typeof parsed.ghostReplays === 'object') {
    for (const [k, v] of Object.entries(parsed.ghostReplays)) {
      const num = Number(k);
      if (num >= 1 && num <= SECRET_BOSS_LEVEL && v && typeof v === 'object') {
        const raw = v as Partial<GhostReplayData>;
        const samples = sanitizeGhostSamples(raw.samples);
        if (samples.length >= 2) {
          ghostReplays[num] = {
            levelNumber: num,
            bestTime: Math.max(0.5, Number(raw.bestTime) || 30),
            samples,
          };
        }
      }
    }
  }

  const bossesDefeated = Array.isArray(parsed.bossesDefeated)
    ? Array.from(
        new Set(
          parsed.bossesDefeated
            .map((n) => Math.floor(Number(n)))
            .filter((n) => n >= 1 && n <= TOTAL_LEVELS),
        ),
      )
    : [];

  const strArray = (val: unknown): string[] =>
    Array.isArray(val) ? Array.from(new Set(val.filter((s): s is string => typeof s === 'string'))) : [];

  const numArray = (val: unknown): number[] =>
    Array.isArray(val)
      ? Array.from(new Set(val.map((n) => Math.floor(Number(n))).filter((n) => Number.isFinite(n))))
      : [];

  const touchMode: TouchControlsMode =
    parsed.touchControlsMode === 'on' || parsed.touchControlsMode === 'off'
      ? parsed.touchControlsMode
      : 'auto';

  const graphicsQuality: GraphicsQuality =
    parsed.graphicsQuality === 'low' || parsed.graphicsQuality === 'medium'
      ? parsed.graphicsQuality
      : 'high';

  const particleDensity: ParticleDensity =
    parsed.particleDensity === 'low' || parsed.particleDensity === 'medium'
      ? parsed.particleDensity
      : 'high';

  const validWorldIds = new Set<WorldId>(WORLDS.map((w) => w.id));
  const claimedWorldRewards: WorldId[] = Array.isArray(parsed.claimedWorldRewards)
    ? Array.from(
        new Set(parsed.claimedWorldRewards.filter((id): id is WorldId => validWorldIds.has(id as WorldId))),
      )
    : [];

  const dailyBestTimes: Record<string, number> = {};
  if (parsed.dailyBestTimes && typeof parsed.dailyBestTimes === 'object') {
    for (const [k, v] of Object.entries(parsed.dailyBestTimes)) {
      const n = Number(v);
      if (typeof k === 'string' && k.length > 0 && Number.isFinite(n) && n > 0) {
        dailyBestTimes[k] = Number(n.toFixed(2));
      }
    }
  }

  const localLeaderboard: LocalLeaderboardEntry[] = [];
  if (Array.isArray(parsed.localLeaderboard)) {
    for (const item of parsed.localLeaderboard) {
      if (!item || typeof item !== 'object') continue;
      const e = item as Partial<LocalLeaderboardEntry>;
      if (
        (e.mode === 'endless_survival' || e.mode === 'daily_challenge') &&
        typeof e.submissionKey === 'string' &&
        e.submissionKey.length > 0 &&
        Number.isFinite(Number(e.score))
      ) {
        localLeaderboard.push({
          id: typeof e.id === 'string' && e.id ? e.id : e.submissionKey,
          submissionKey: e.submissionKey,
          mode: e.mode,
          score: Math.max(0, Math.round(Number(e.score))),
          distanceM:
            e.distanceM !== undefined && Number.isFinite(Number(e.distanceM))
              ? Math.max(0, Math.round(Number(e.distanceM)))
              : undefined,
          survivalTimeSec:
            e.survivalTimeSec !== undefined && Number.isFinite(Number(e.survivalTimeSec))
              ? Number(Math.max(0, Number(e.survivalTimeSec)).toFixed(2))
              : undefined,
          clearTimeSec:
            e.clearTimeSec !== undefined && Number.isFinite(Number(e.clearTimeSec))
              ? Number(Math.max(0, Number(e.clearTimeSec)).toFixed(2))
              : undefined,
          dateKey: typeof e.dateKey === 'string' ? e.dateKey : undefined,
          challengeTitle: typeof e.challengeTitle === 'string' ? e.challengeTitle : undefined,
          recordedAt: typeof e.recordedAt === 'string' ? e.recordedAt : fallback.lastSavedAt,
          source: 'local',
        });
      }
      if (localLeaderboard.length >= 60) break;
    }
  }

  const base: SaveData = {
    saveVersion: CURRENT_SAVE_VERSION,
    unlockedLevel: Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(Number(parsed.unlockedLevel) || 1))),
    totalCoins: Math.max(0, Math.floor(Number(parsed.totalCoins) || 0)),
    totalGems: Math.max(0, Math.floor(Number(parsed.totalGems) || 0)),
    totalEmbers: Math.max(0, Math.floor(Number(parsed.totalEmbers) || 0)),
    xp: Math.max(0, Math.floor(Number(parsed.xp) || 0)),
    playerLevel: Math.max(1, Math.floor(Number(parsed.playerLevel) || 1)),
    ownedSkins,
    selectedSkin,
    unlockedAbilities,
    equippedSpecial,
    upgrades,
    ownedWeapons,
    equippedWeapon,
    weaponLevels,
    skillTree,
    storyChaptersSeen: numArray(parsed.storyChaptersSeen),
    discoveredMemories: strArray(parsed.discoveredMemories),
    discoveredTreasureRooms: strArray(parsed.discoveredTreasureRooms),
    completedSecretMissions: strArray(parsed.completedSecretMissions),
    claimedSecretMissions: strArray(parsed.claimedSecretMissions),
    completedShadowChallenges: strArray(parsed.completedShadowChallenges),
    survivalBestWave: Math.max(0, Math.floor(Number(parsed.survivalBestWave) || 0)),
    survivalBestKills: Math.max(0, Math.floor(Number(parsed.survivalBestKills) || 0)),
    timeAttackBests,
    ghostReplays,
    ghostReplayEnabled: parsed.ghostReplayEnabled !== false,
    secretBossDefeated: Boolean(parsed.secretBossDefeated),
    alternateEndingUnlocked: Boolean(parsed.alternateEndingUnlocked),
    rareRelics: strArray(parsed.rareRelics),
    stats,
    completedLevels,
    bossesDefeated,
    completedDailyDates: strArray(parsed.completedDailyDates),
    dailyStreak: Math.max(0, Math.floor(Number(parsed.dailyStreak) || 0)),
    loginStreak: sanitizeLoginStreakState(parsed.loginStreak),
    unlockedAchievements: strArray(parsed.unlockedAchievements),
    claimedAchievements: strArray(parsed.claimedAchievements),
    totalAbilitiesUsed: Math.max(0, Math.floor(Number(parsed.totalAbilitiesUsed) || 0)),
    totalSecretsFound: Math.max(0, Math.floor(Number(parsed.totalSecretsFound) || 0)),
    lastSavedAt: typeof parsed.lastSavedAt === 'string' ? parsed.lastSavedAt : fallback.lastSavedAt,
    soundEnabled: parsed.soundEnabled !== false,
    musicEnabled: parsed.musicEnabled !== false,
    sfxVolume: Math.max(0, Math.min(1, parsed.sfxVolume === undefined ? 0.85 : Number(parsed.sfxVolume))),
    musicVolume: Math.max(
      0,
      Math.min(1, parsed.musicVolume === undefined ? 0.65 : Number(parsed.musicVolume)),
    ),
    touchControlsMode: touchMode,
    touchSensitivity: Math.max(
      0.7,
      Math.min(1.5, parsed.touchSensitivity === undefined ? 1.0 : Number(parsed.touchSensitivity)),
    ),
    touchControlStyle:
      parsed.touchControlStyle === 'joystick' ? ('joystick' as TouchControlStyle) : ('buttons' as TouchControlStyle),
    touchControlOpacity: Math.max(
      0.45,
      Math.min(1, parsed.touchControlOpacity === undefined ? 0.9 : Number(parsed.touchControlOpacity)),
    ),
    touchControlMargin:
      parsed.touchControlMargin === 'compact' || parsed.touchControlMargin === 'wide'
        ? (parsed.touchControlMargin as TouchControlMargin)
        : ('normal' as TouchControlMargin),
    customTouchLayout: sanitizeCustomTouchLayout(parsed.customTouchLayout),
    touchJoystickSensitivity: Math.max(
      0.5,
      Math.min(
        1.5,
        Number.isFinite(Number(parsed.touchJoystickSensitivity))
          ? Number(parsed.touchJoystickSensitivity)
          : 1.0,
      ),
    ),
    hapticsEnabled: parsed.hapticsEnabled !== false,
    graphicsQuality,
    particleDensity,
    reducedShake: Boolean(parsed.reducedShake),
    reducedEffects: Boolean(parsed.reducedEffects),
    weatherAudioEnabled: parsed.weatherAudioEnabled !== false,
    language: parsed.language === 'hi' ? 'hi' : 'en',
    openWorld: sanitizeOpenWorldSave(parsed.openWorld),
    trollMode: sanitizeTrollSave(parsed.trollMode),
    realtyRush: sanitizeRealtySave(parsed.realtyRush),
    shadowRunner: sanitizeShadowRunnerSave(parsed.shadowRunner),
    lastSelectedHomeGame:
      parsed.lastSelectedHomeGame === 'troll'
        ? 'troll'
        : parsed.lastSelectedHomeGame === 'shadow'
          ? 'shadow'
          : 'runner',
    ngPlusUnlocked: Boolean(
      parsed.ngPlusUnlocked ||
        completedLevels[TOTAL_LEVELS] ||
        bossesDefeated.includes(TOTAL_LEVELS) ||
        bossesDefeated.length >= 5,
    ),
    ngPlusActive: Boolean(parsed.ngPlusActive),
    ngPlusCycle: Math.max(0, Math.floor(Number(parsed.ngPlusCycle) || 0)),
    ngPlusRelics: strArray(parsed.ngPlusRelics),
    puzzlesSolved: strArray(parsed.puzzlesSolved),
    stealthTakedowns: Math.max(0, Math.floor(Number(parsed.stealthTakedowns) || 0)),
    miniBossesDefeated: strArray(parsed.miniBossesDefeated),
    claimedWorldRewards,
    lastDailyDateKey: typeof parsed.lastDailyDateKey === 'string' ? parsed.lastDailyDateKey : null,
    dailyBestTimes,
    endlessBestScore: Math.max(0, Math.floor(Number(parsed.endlessBestScore) || 0)),
    endlessBestDistance: Math.max(0, Math.floor(Number(parsed.endlessBestDistance) || 0)),
    endlessBestTime: Math.max(0, Number(parsed.endlessBestTime) || 0),
    endlessTotalRuns: Math.max(0, Math.floor(Number(parsed.endlessTotalRuns) || 0)),
    claimedSurvivalMilestones: strArray(parsed.claimedSurvivalMilestones),
    localLeaderboard,
    submittedRecordIds: strArray(parsed.submittedRecordIds).slice(-120),
  };

  return evaluateAchievements(evaluateSecretMissions(applyAutoMilestoneUnlocks(base)));
}

export function migrateLegacySave(rawJson: string): SaveData {
  try {
    const parsed = JSON.parse(rawJson) as Partial<SaveData>;
    if (!parsed || typeof parsed !== 'object') return createDefaultSave();
    return sanitizeSaveData(parsed);
  } catch {
    return createDefaultSave();
  }
}

export function loadSaveData(): SaveData {
  const fallback = createDefaultSave();
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    let raw = window.localStorage.getItem(STORAGE_KEY);
    let migratedFromLegacy = false;
    if (!raw) {
      for (const legacy of LEGACY_KEYS) {
        raw = window.localStorage.getItem(legacy);
        if (raw) {
          migratedFromLegacy = true;
          break;
        }
      }
    }
    if (!raw) return fallback;
    const migrated = migrateLegacySave(raw);
    if (migratedFromLegacy) {
      // Safely persist migrated v3.0 save without deleting legacy keys
      persistSaveData(migrated);
    }
    return migrated;
  } catch {
    return fallback;
  }
}

export function persistSaveData(data: SaveData): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const payload: SaveData = {
        ...data,
        saveVersion: CURRENT_SAVE_VERSION,
        lastSavedAt: new Date().toISOString(),
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    }
  } catch {
    // Quota fallback: strip largest ghost replays and retry once so core progress NEVER fails to save
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const trimmed: SaveData = {
          ...data,
          ghostReplays: {},
          saveVersion: CURRENT_SAVE_VERSION,
          lastSavedAt: new Date().toISOString(),
        };
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
      }
    } catch {
      // Restricted sandbox storage disabled
    }
  }
}

export function exportSaveCode(save: SaveData): string {
  // Omit bulky ghost sample arrays from copyable share code to keep code short & reliable
  const compact = { ...save, ghostReplays: {} };
  const json = JSON.stringify(compact);
  if (typeof btoa === 'function') {
    return btoa(unescape(encodeURIComponent(json)));
  }
  return Buffer.from(json, 'utf8').toString('base64');
}

export function importSaveCode(
  code: string,
): { ok: true; save: SaveData } | { ok: false; error: string } {
  const trimmed = code.trim();
  if (!trimmed) return { ok: false, error: 'Save code is empty' };
  try {
    const json =
      typeof atob === 'function'
        ? decodeURIComponent(escape(atob(trimmed)))
        : Buffer.from(trimmed, 'base64').toString('utf8');
    const parsed = JSON.parse(json) as Partial<SaveData>;
    if (!parsed || typeof parsed !== 'object' || typeof parsed.unlockedLevel !== 'number') {
      return { ok: false, error: 'Invalid SHADOW TRAP save format' };
    }
    return { ok: true, save: sanitizeSaveData(parsed) };
  } catch {
    return { ok: false, error: 'Corrupted or invalid save code' };
  }
}

export function isMilestoneMetForSkin(save: SaveData, skin: SkinDef): boolean {
  if (!skin.milestoneType || !skin.milestoneTarget) return false;
  if (skin.milestoneType === 'levels_count') {
    return Object.keys(save.completedLevels).length >= skin.milestoneTarget;
  }
  if (skin.milestoneType === 'boss_count') {
    return save.bossesDefeated.length >= skin.milestoneTarget;
  }
  if (skin.milestoneType === 'daily_count') {
    return save.completedDailyDates.length >= skin.milestoneTarget;
  }
  if (skin.milestoneType === 'daily_streak') {
    return save.dailyStreak >= skin.milestoneTarget;
  }
  if (skin.milestoneType === 'endless_distance') {
    return (save.endlessBestDistance ?? 0) >= skin.milestoneTarget;
  }
  if (skin.milestoneType === 'endless_score') {
    return (save.endlessBestScore ?? 0) >= skin.milestoneTarget;
  }
  if (skin.milestoneType === 'secret_boss') {
    return save.secretBossDefeated || save.discoveredMemories.length >= 5;
  }
  if (skin.milestoneType === 'memories_count') {
    return save.discoveredMemories.length >= skin.milestoneTarget;
  }
  return false;
}

export function applyAutoMilestoneUnlocks(save: SaveData): SaveData {
  const owned = new Set<SkinId>(save.ownedSkins);
  const abilities = new Set<AbilityId>(save.unlockedAbilities);
  const weapons = new Set<WeaponId>(save.ownedWeapons);
  const weaponLevels = { ...save.weaponLevels };
  let changed = false;

  for (const skin of SKINS) {
    if (!owned.has(skin.id) && isMilestoneMetForSkin(save, skin)) {
      owned.add(skin.id);
      changed = true;
    }
  }

  for (const ab of ABILITIES) {
    if (!abilities.has(ab.id) && save.unlockedLevel >= ab.unlockLevel) {
      abilities.add(ab.id);
      changed = true;
    }
  }

  // Automatic secret weapon discoveries & milestone weapon unlocks
  if (!weapons.has('eclipse_katana') && save.discoveredTreasureRooms.length >= 2) {
    weapons.add('eclipse_katana');
    weaponLevels.eclipse_katana = 1;
    changed = true;
  }
  if (
    !weapons.has('void_reaper') &&
    (save.survivalBestWave >= 5 || save.completedSecretMissions.length >= 4)
  ) {
    weapons.add('void_reaper');
    weaponLevels.void_reaper = 1;
    changed = true;
  }
  if (
    !weapons.has('dawnbreaker') &&
    (save.secretBossDefeated || save.discoveredMemories.length >= 5)
  ) {
    weapons.add('dawnbreaker');
    weaponLevels.dawnbreaker = 1;
    changed = true;
  }
  if (!weapons.has('legendary_shadow_blade') && save.bossesDefeated.length >= 5) {
    weapons.add('legendary_shadow_blade');
    weaponLevels.legendary_shadow_blade = 1;
    changed = true;
  }

  if (!changed) return save;
  return {
    ...save,
    ownedSkins: Array.from(owned),
    unlockedAbilities: Array.from(abilities),
    ownedWeapons: Array.from(weapons),
    weaponLevels,
  };
}

function addPlayerXp(save: SaveData, amount: number): { nextSave: SaveData; leveledUpTo: number | null } {
  let xp = save.xp + amount;
  let lvl = save.playerLevel;
  let bonusCoins = 0;
  let bonusGems = 0;
  let leveledUpTo: number | null = null;

  while (xp >= getXpForNextLevel(lvl)) {
    xp -= getXpForNextLevel(lvl);
    lvl += 1;
    bonusCoins += 20;
    bonusGems += 1;
    leveledUpTo = lvl;
  }

  return {
    nextSave: {
      ...save,
      xp,
      playerLevel: lvl,
      totalCoins: save.totalCoins + bonusCoins,
      totalGems: save.totalGems + bonusGems,
    },
    leveledUpTo,
  };
}

function mergeStats(prev: PlayerStats, delta?: Partial<RunStatsDelta>): PlayerStats {
  if (!delta) return prev;
  return {
    enemiesDefeated: prev.enemiesDefeated + Math.max(0, delta.enemiesDefeated ?? 0),
    totalDamageDealt: prev.totalDamageDealt + Math.max(0, Math.round(delta.totalDamageDealt ?? 0)),
    combosLanded: prev.combosLanded + Math.max(0, delta.combosLanded ?? 0),
    maxCombo: Math.max(prev.maxCombo, delta.maxCombo ?? 0),
    transformationsUsed: prev.transformationsUsed + Math.max(0, delta.transformationsUsed ?? 0),
    breakablesSmashed: prev.breakablesSmashed + Math.max(0, delta.breakablesSmashed ?? 0),
    switchesActivated: prev.switchesActivated + Math.max(0, delta.switchesActivated ?? 0),
    survivalWavesCleared: prev.survivalWavesCleared + Math.max(0, delta.survivalWaveReached ?? 0),
    timeAttackClears: prev.timeAttackClears,
  };
}

export function recordLevelVictory(
  save: SaveData,
  levelNumber: number,
  clearTime: number,
  coinsCollected: number,
  totalCoins: number,
  secretFound: boolean,
  bossDefeated = false,
  extras?: {
    gemsCollected?: number;
    damageTaken?: number;
    abilitiesUsed?: number;
    secretsFoundCount?: number;
    statsDelta?: Partial<RunStatsDelta>;
    isSecretBoss?: boolean;
  },
): {
  nextSave: SaveData;
  newlyUnlockedLevel: number | null;
  stars: 1 | 2 | 3;
  xpEarned: number;
  leveledUpTo: number | null;
  newlyUnlockedAbilities: AbilityId[];
  newlyUnlockedWeapons: WeaponId[];
  newBestTime: boolean;
  worldRewardEarned: {
    worldId: WorldId;
    worldName: string;
    coins: number;
    gems: number;
    relic: string;
  } | null;
} {
  const gemsCollected = extras?.gemsCollected ?? 0;
  const damageTaken = extras?.damageTaken ?? 0;
  const abilitiesUsed = extras?.abilitiesUsed ?? 0;
  const secretsFoundCount = extras?.secretsFoundCount ?? (secretFound ? 1 : 0);
  const delta = extras?.statsDelta;
  const isSecretBoss = Boolean(extras?.isSecretBoss || levelNumber === SECRET_BOSS_LEVEL);

  const stars = computeLevelStars(
    coinsCollected,
    totalCoins,
    damageTaken,
    secretFound,
    clearTime,
    bossDefeated,
  );

  const prev = save.completedLevels[levelNumber];
  const newBestTime = !prev || clearTime < prev.bestTime;
  const merged: LevelProgress = {
    bestTime: prev ? Math.min(prev.bestTime, clearTime) : clearTime,
    coinsCollected: prev ? Math.max(prev.coinsCollected, coinsCollected) : coinsCollected,
    totalCoins,
    gemsCollected: prev ? Math.max(prev.gemsCollected, gemsCollected) : gemsCollected,
    stars: prev ? (Math.max(prev.stars, stars) as 1 | 2 | 3) : stars,
    secretFound: Boolean(prev?.secretFound || secretFound),
  };

  const nextUnlocked =
    levelNumber <= TOTAL_LEVELS
      ? Math.min(TOTAL_LEVELS, Math.max(save.unlockedLevel, levelNumber + 1))
      : save.unlockedLevel;
  const newlyUnlockedLevel = nextUnlocked > save.unlockedLevel ? nextUnlocked : null;

  const isFirstBossKill =
    bossDefeated && !isSecretBoss && levelNumber <= TOTAL_LEVELS && !save.bossesDefeated.includes(levelNumber);
  const bossesDefeated = isFirstBossKill ? [...save.bossesDefeated, levelNumber] : save.bossesDefeated;

  const ngLevel = Math.max(0, delta?.ngPlusLevel ?? (save.ngPlusActive ? Math.max(1, save.ngPlusCycle ?? 1) : 0));
  const ngRewardMult = ngLevel > 0 ? 1 + ngLevel * 0.45 : 1;
  const relicBonusMult = (1 + save.skillTree.relic_hunter * 0.25) * ngRewardMult;
  const bossBonusCoins = isSecretBoss ? 120 : bossDefeated ? 30 : 0;
  const bossBonusGems = (isSecretBoss ? 8 : bossDefeated ? 3 : 0) + (ngLevel > 0 && bossDefeated ? ngLevel : 0);
  const miniBossCount = delta?.miniBossesDefeatedIds?.length ?? 0;
  const combatCoins = Math.round(((delta?.enemiesDefeated ?? 0) * 2 + miniBossCount * 15) * relicBonusMult);
  const earnedCoins = Math.round(coinsCollected * relicBonusMult) + bossBonusCoins + combatCoins;
  const xpEarned = Math.round(
    (45 +
      stars * 20 +
      (isSecretBoss ? 260 : bossDefeated ? 120 : 0) +
      coinsCollected * 2 +
      gemsCollected * 15 +
      (delta?.enemiesDefeated ?? 0) * 6 +
      miniBossCount * 40 +
      (delta?.puzzlesSolvedIds?.length ?? 0) * 25 +
      (delta?.stealthTakedowns ?? 0) * 12) *
      ngRewardMult,
  );

  const prevAbilities = new Set(save.unlockedAbilities);
  const prevWeapons = new Set(save.ownedWeapons);

  const discoveredMemories = new Set(save.discoveredMemories);
  const rareRelics = new Set(save.rareRelics);
  if (delta?.memoryFoundId) {
    discoveredMemories.add(delta.memoryFoundId);
    const mem = STORY_MEMORIES.find((m) => m.id === delta.memoryFoundId);
    if (mem) rareRelics.add(mem.relicName);
  }
  if (delta?.bossRelicEarned) {
    rareRelics.add(delta.bossRelicEarned);
  }
  if (isSecretBoss) {
    rareRelics.add('Architect Core');
  }

  const discoveredTreasureRooms = new Set(save.discoveredTreasureRooms);
  for (const tid of delta?.treasureRoomIds ?? []) {
    discoveredTreasureRooms.add(tid);
  }

  const puzzlesSolved = new Set(save.puzzlesSolved ?? []);
  for (const pid of delta?.puzzlesSolvedIds ?? []) {
    puzzlesSolved.add(pid);
  }

  const miniBossesDefeated = new Set(save.miniBossesDefeated ?? []);
  for (const mbid of delta?.miniBossesDefeatedIds ?? []) {
    miniBossesDefeated.add(mbid);
  }

  const ngPlusRelics = new Set(save.ngPlusRelics ?? []);
  if (ngLevel > 0 && (bossDefeated || levelNumber % 10 === 0)) {
    ngPlusRelics.add(`ng${ngLevel}_seal_lv${levelNumber}`);
    rareRelics.add(`NG+${ngLevel} Eclipse Crest (Lv.${levelNumber})`);
  }

  const unlockedNgPlus =
    Boolean(save.ngPlusUnlocked) ||
    levelNumber === TOTAL_LEVELS ||
    bossesDefeated.includes(TOTAL_LEVELS) ||
    bossesDefeated.length >= 5;
  const nextNgCycle =
    ngLevel > 0 && levelNumber === TOTAL_LEVELS
      ? Math.max(save.ngPlusCycle ?? 1, ngLevel + 1)
      : unlockedNgPlus
        ? Math.max(1, save.ngPlusCycle ?? 0)
        : save.ngPlusCycle ?? 0;

  // Save Ghost Replay if this run beat the previous best time
  const ghostReplays = { ...save.ghostReplays };
  if (delta?.ghostSamples && delta.ghostSamples.length >= 2 && newBestTime) {
    ghostReplays[levelNumber] = {
      levelNumber,
      bestTime: clearTime,
      samples: sanitizeGhostSamples(delta.ghostSamples),
    };
  }

  const nextCompletedLevels: Record<number, LevelProgress> = {
    ...save.completedLevels,
    [levelNumber]: merged,
  };

  // World Completion Mastery Reward: awarded once when all 10 levels of a world are completed
  const claimedWorldRewards = new Set<WorldId>(save.claimedWorldRewards ?? []);
  let worldRewardEarned: {
    worldId: WorldId;
    worldName: string;
    coins: number;
    gems: number;
    relic: string;
  } | null = null;
  if (levelNumber >= 1 && levelNumber <= TOTAL_LEVELS) {
    const worldDef = WORLDS.find((w) => levelNumber >= w.levelStart && levelNumber <= w.levelEnd);
    if (worldDef && !claimedWorldRewards.has(worldDef.id)) {
      let allTenCleared = true;
      for (let n = worldDef.levelStart; n <= worldDef.levelEnd; n++) {
        if (!nextCompletedLevels[n]) {
          allTenCleared = false;
          break;
        }
      }
      if (allTenCleared) {
        claimedWorldRewards.add(worldDef.id);
        const wCoins = worldDef.worldRewardCoins ?? 100;
        const wGems = worldDef.worldRewardGems ?? 5;
        const wRelic = worldDef.worldRelic ?? `${worldDef.name} Crest`;
        rareRelics.add(wRelic);
        worldRewardEarned = {
          worldId: worldDef.id,
          worldName: worldDef.name,
          coins: wCoins,
          gems: wGems,
          relic: wRelic,
        };
      }
    }
  }

  let updated: SaveData = {
    ...save,
    unlockedLevel: nextUnlocked,
    totalCoins: save.totalCoins + earnedCoins + (worldRewardEarned?.coins ?? 0),
    totalGems: save.totalGems + gemsCollected + bossBonusGems + (worldRewardEarned?.gems ?? 0),
    bossesDefeated,
    secretBossDefeated: save.secretBossDefeated || isSecretBoss,
    alternateEndingUnlocked: save.alternateEndingUnlocked || isSecretBoss,
    discoveredMemories: Array.from(discoveredMemories),
    discoveredTreasureRooms: Array.from(discoveredTreasureRooms),
    rareRelics: Array.from(rareRelics),
    ghostReplays,
    stats: mergeStats(save.stats, delta),
    totalAbilitiesUsed: save.totalAbilitiesUsed + abilitiesUsed,
    totalSecretsFound: save.totalSecretsFound + secretsFoundCount,
    ngPlusUnlocked: unlockedNgPlus,
    ngPlusCycle: nextNgCycle,
    ngPlusRelics: Array.from(ngPlusRelics),
    puzzlesSolved: Array.from(puzzlesSolved),
    stealthTakedowns: (save.stealthTakedowns ?? 0) + Math.max(0, delta?.stealthTakedowns ?? 0),
    miniBossesDefeated: Array.from(miniBossesDefeated),
    claimedWorldRewards: Array.from(claimedWorldRewards),
    lastSavedAt: new Date().toISOString(),
    completedLevels: nextCompletedLevels,
  };

  const xpRes = addPlayerXp(updated, xpEarned);
  updated = applyAutoMilestoneUnlocks(xpRes.nextSave);
  updated = evaluateSecretMissions(updated);
  updated = applyAutoMilestoneUnlocks(updated);
  updated = evaluateAchievements(updated);

  const newlyUnlockedAbilities = updated.unlockedAbilities.filter((a) => !prevAbilities.has(a));
  const newlyUnlockedWeapons = updated.ownedWeapons.filter((w) => !prevWeapons.has(w));

  return {
    nextSave: updated,
    newlyUnlockedLevel,
    stars,
    xpEarned,
    leveledUpTo: xpRes.leveledUpTo,
    newlyUnlockedAbilities,
    newlyUnlockedWeapons,
    newBestTime,
    worldRewardEarned,
  };
}

export function recordSurvivalRun(
  save: SaveData,
  waveReached: number,
  enemiesDefeated: number,
  coinsCollected: number,
  gemsCollected: number,
  statsDelta?: Partial<RunStatsDelta>,
): { nextSave: SaveData; xpEarned: number; leveledUpTo: number | null; newlyUnlockedWeapons: WeaponId[] } {
  const prevWeapons = new Set(save.ownedWeapons);
  const waveCoins = waveReached * 18 + coinsCollected;
  const waveGems = Math.floor(waveReached / 2) + gemsCollected;
  const xpEarned = waveReached * 40 + enemiesDefeated * 8;

  let updated: SaveData = {
    ...save,
    totalCoins: save.totalCoins + waveCoins,
    totalGems: save.totalGems + waveGems,
    survivalBestWave: Math.max(save.survivalBestWave, waveReached),
    survivalBestKills: Math.max(save.survivalBestKills, enemiesDefeated),
    stats: mergeStats(save.stats, { ...statsDelta, survivalWaveReached: waveReached }),
    lastSavedAt: new Date().toISOString(),
  };

  const xpRes = addPlayerXp(updated, xpEarned);
  updated = evaluateSecretMissions(applyAutoMilestoneUnlocks(xpRes.nextSave));
  updated = evaluateAchievements(applyAutoMilestoneUnlocks(updated));
  const newlyUnlockedWeapons = updated.ownedWeapons.filter((w) => !prevWeapons.has(w));

  return { nextSave: updated, xpEarned, leveledUpTo: xpRes.leveledUpTo, newlyUnlockedWeapons };
}

export function recordTimeAttackClear(
  save: SaveData,
  levelNumber: number,
  clearTime: number,
  medal: 'gold' | 'silver' | 'bronze' | null,
  ghostSamples?: GhostSample[],
): { nextSave: SaveData; newBestTime: boolean; bonusCoins: number; bonusGems: number } {
  const prevBest = save.timeAttackBests[levelNumber];
  const newBestTime = prevBest === undefined || clearTime < prevBest;
  const bonusCoins = medal === 'gold' ? 50 : medal === 'silver' ? 30 : 15;
  const bonusGems = medal === 'gold' ? 2 : medal === 'silver' ? 1 : 0;

  const ghostReplays = { ...save.ghostReplays };
  if (ghostSamples && ghostSamples.length >= 2 && newBestTime) {
    ghostReplays[levelNumber] = {
      levelNumber,
      bestTime: clearTime,
      samples: sanitizeGhostSamples(ghostSamples),
    };
  }

  let updated: SaveData = {
    ...save,
    totalCoins: save.totalCoins + bonusCoins,
    totalGems: save.totalGems + bonusGems,
    timeAttackBests: {
      ...save.timeAttackBests,
      [levelNumber]: prevBest ? Math.min(prevBest, clearTime) : clearTime,
    },
    ghostReplays,
    stats: {
      ...save.stats,
      timeAttackClears: save.stats.timeAttackClears + 1,
    },
    lastSavedAt: new Date().toISOString(),
  };
  updated = evaluateAchievements(evaluateSecretMissions(applyAutoMilestoneUnlocks(updated)));
  return { nextSave: updated, newBestTime, bonusCoins, bonusGems };
}

export function recordShadowChallengeCompletion(
  save: SaveData,
  challengeId: string,
  rewardCoins: number,
  rewardGems: number,
): { nextSave: SaveData; alreadyCompleted: boolean } {
  if (save.completedShadowChallenges.includes(challengeId)) {
    return { nextSave: save, alreadyCompleted: true };
  }
  let updated: SaveData = {
    ...save,
    totalCoins: save.totalCoins + rewardCoins,
    totalGems: save.totalGems + rewardGems,
    completedShadowChallenges: [...save.completedShadowChallenges, challengeId],
    lastSavedAt: new Date().toISOString(),
  };
  updated = evaluateAchievements(evaluateSecretMissions(applyAutoMilestoneUnlocks(updated)));
  return { nextSave: updated, alreadyCompleted: false };
}

export function recordDailyChallengeCompletion(
  save: SaveData,
  challengeId: string,
  rewardCoins: number,
  options?: {
    clearTimeSec?: number;
    dateKey?: string;
    rewardGems?: number;
    challengeTitle?: string;
    runNonce?: string | number;
  },
): {
  nextSave: SaveData;
  alreadyCompleted: boolean;
  newBestTime: boolean;
  bestTimeSec: number | null;
  newlyUnlockedSkins: SkinId[];
} {
  const prevSkins = new Set(save.ownedSkins);
  const alreadyCompleted = save.completedDailyDates.includes(challengeId);
  const clearTime =
    options?.clearTimeSec !== undefined && Number.isFinite(options.clearTimeSec) && options.clearTimeSec > 0
      ? Number(options.clearTimeSec.toFixed(2))
      : null;

  const prevBest = save.dailyBestTimes?.[challengeId] ?? null;
  const newBestTime = clearTime !== null && (prevBest === null || clearTime < prevBest);
  const bestTimeSec =
    clearTime !== null ? (prevBest !== null ? Math.min(prevBest, clearTime) : clearTime) : prevBest;

  const nextBestTimes = { ...(save.dailyBestTimes ?? {}) };
  if (bestTimeSec !== null) {
    nextBestTimes[challengeId] = bestTimeSec;
    if (options?.dateKey) {
      const prevDateBest = nextBestTimes[options.dateKey];
      nextBestTimes[options.dateKey] =
        prevDateBest !== undefined ? Math.min(prevDateBest, bestTimeSec) : bestTimeSec;
    }
  }

  let updated: SaveData = save;
  if (!alreadyCompleted) {
    const rewardGems = options?.rewardGems ?? 2;
    let nextStreak = save.dailyStreak + 1;
    if (options?.dateKey) {
      if (save.lastDailyDateKey === options.dateKey) {
        nextStreak = Math.max(1, save.dailyStreak);
      } else if (save.lastDailyDateKey) {
        nextStreak = isConsecutiveDateKey(save.lastDailyDateKey, options.dateKey)
          ? save.dailyStreak + 1
          : 1;
      } else {
        nextStreak = save.dailyStreak + 1;
      }
    }
    const streakBonusCoins = nextStreak >= 3 ? Math.min(50, nextStreak * 10) : 0;
    updated = {
      ...save,
      totalCoins: save.totalCoins + rewardCoins + streakBonusCoins,
      totalGems: save.totalGems + rewardGems,
      completedDailyDates: [...save.completedDailyDates, challengeId],
      dailyStreak: nextStreak,
      lastDailyDateKey: options?.dateKey ?? save.lastDailyDateKey ?? null,
      dailyBestTimes: nextBestTimes,
      lastSavedAt: new Date().toISOString(),
    };
  } else if (newBestTime) {
    updated = {
      ...save,
      dailyBestTimes: nextBestTimes,
      lastSavedAt: new Date().toISOString(),
    };
  }

  if (clearTime !== null) {
    const score = Math.max(100, Math.round(10000 / Math.max(1, clearTime)));
    const lbRes = submitLocalLeaderboardEntry(updated, {
      mode: 'daily_challenge',
      score,
      clearTimeSec: clearTime,
      dateKey: options?.dateKey ?? challengeId.slice(0, 10),
      challengeTitle: options?.challengeTitle ?? 'Daily Challenge',
      runNonce: options?.runNonce ?? `${challengeId}:${clearTime}`,
    });
    updated = lbRes.nextSave;
  }

  if (!alreadyCompleted) {
    updated = applyAutoMilestoneUnlocks(updated);
    updated = evaluateAchievements(updated);
  }
  const newlyUnlockedSkins = updated.ownedSkins.filter((s) => !prevSkins.has(s));

  return {
    nextSave: updated,
    alreadyCompleted,
    newBestTime,
    bestTimeSec,
    newlyUnlockedSkins,
  };
}

export function recordEndlessSurvivalRun(
  save: SaveData,
  payload: {
    score: number;
    distanceM: number;
    survivalTimeSec: number;
    coinsCollected: number;
    gemsCollected: number;
    runNonce?: string | number;
  },
): {
  nextSave: SaveData;
  xpEarned: number;
  leveledUpTo: number | null;
  isNewBestScore: boolean;
  isNewBestDistance: boolean;
  previousBestScore: number;
  previousBestDistance: number;
  milestonesEarned: Array<{ id: string; title: string; coins: number; gems: number }>;
  newlyUnlockedSkins: SkinId[];
  duplicateRecord: boolean;
} {
  const prevSkins = new Set(save.ownedSkins);
  const previousBestScore = save.endlessBestScore ?? 0;
  const previousBestDistance = save.endlessBestDistance ?? 0;
  const previousBestTime = save.endlessBestTime ?? 0;

  const cleanScore = Math.max(0, Math.round(payload.score));
  const cleanDistance = Math.max(0, Math.round(payload.distanceM));
  const cleanTime = Number(Math.max(0, payload.survivalTimeSec).toFixed(2));

  const isNewBestScore = cleanScore > previousBestScore;
  const isNewBestDistance = cleanDistance > previousBestDistance;

  const nextBestScore = Math.max(previousBestScore, cleanScore);
  const nextBestDistance = Math.max(previousBestDistance, cleanDistance);
  const nextBestTime = Math.max(previousBestTime, cleanTime);

  const claimedSet = new Set(save.claimedSurvivalMilestones ?? []);
  const ownedSkinsSet = new Set<SkinId>(save.ownedSkins);
  const milestonesEarned: Array<{ id: string; title: string; coins: number; gems: number }> = [];
  let milestoneCoins = 0;
  let milestoneGems = 0;

  for (const m of SURVIVAL_MILESTONES) {
    if (claimedSet.has(m.id)) continue;
    const met =
      m.metric === 'distance' ? nextBestDistance >= m.target : nextBestScore >= m.target;
    if (met) {
      claimedSet.add(m.id);
      milestoneCoins += m.rewardCoins;
      milestoneGems += m.rewardGems;
      if (m.unlocksSkinId) {
        ownedSkinsSet.add(m.unlocksSkinId);
      }
      milestonesEarned.push({
        id: m.id,
        title: m.title,
        coins: m.rewardCoins,
        gems: m.rewardGems,
      });
    }
  }

  const runCoins = Math.floor(cleanDistance / 12) + Math.max(0, payload.coinsCollected) + milestoneCoins;
  const runGems = Math.max(0, payload.gemsCollected) + milestoneGems;
  const xpEarned = Math.max(10, Math.floor(cleanScore / 45) + milestonesEarned.length * 40);

  let updated: SaveData = {
    ...save,
    totalCoins: save.totalCoins + runCoins,
    totalGems: save.totalGems + runGems,
    ownedSkins: Array.from(ownedSkinsSet),
    endlessBestScore: nextBestScore,
    endlessBestDistance: nextBestDistance,
    endlessBestTime: nextBestTime,
    endlessTotalRuns: (save.endlessTotalRuns ?? 0) + 1,
    claimedSurvivalMilestones: Array.from(claimedSet),
    lastSavedAt: new Date().toISOString(),
  };

  const lbRes = submitLocalLeaderboardEntry(updated, {
    mode: 'endless_survival',
    score: cleanScore,
    distanceM: cleanDistance,
    survivalTimeSec: cleanTime,
    runNonce: payload.runNonce,
  });
  updated = lbRes.nextSave;

  const xpRes = addPlayerXp(updated, xpEarned);
  updated = applyAutoMilestoneUnlocks(xpRes.nextSave);
  updated = evaluateSecretMissions(updated);
  updated = evaluateAchievements(updated);

  const newlyUnlockedSkins = updated.ownedSkins.filter((s) => !prevSkins.has(s));

  return {
    nextSave: updated,
    xpEarned,
    leveledUpTo: xpRes.leveledUpTo,
    isNewBestScore,
    isNewBestDistance,
    previousBestScore,
    previousBestDistance,
    milestonesEarned,
    newlyUnlockedSkins,
    duplicateRecord: lbRes.duplicate,
  };
}

export function awardRunResources(
  save: SaveData,
  coinsCollected: number,
  gemsCollected = 0,
  abilitiesUsed = 0,
  statsDelta?: Partial<RunStatsDelta>,
): SaveData {
  const discoveredMemories = new Set(save.discoveredMemories);
  const rareRelics = new Set(save.rareRelics);
  if (statsDelta?.memoryFoundId) {
    discoveredMemories.add(statsDelta.memoryFoundId);
    const mem = STORY_MEMORIES.find((m) => m.id === statsDelta.memoryFoundId);
    if (mem) rareRelics.add(mem.relicName);
  }
  const discoveredTreasureRooms = new Set(save.discoveredTreasureRooms);
  for (const tid of statsDelta?.treasureRoomIds ?? []) {
    discoveredTreasureRooms.add(tid);
  }

  let updated: SaveData = {
    ...save,
    totalCoins: save.totalCoins + Math.max(0, coinsCollected),
    totalGems: save.totalGems + Math.max(0, gemsCollected),
    totalAbilitiesUsed: save.totalAbilitiesUsed + Math.max(0, abilitiesUsed),
    discoveredMemories: Array.from(discoveredMemories),
    discoveredTreasureRooms: Array.from(discoveredTreasureRooms),
    rareRelics: Array.from(rareRelics),
    stats: mergeStats(save.stats, statsDelta),
    lastSavedAt: new Date().toISOString(),
  };
  updated = evaluateSecretMissions(applyAutoMilestoneUnlocks(updated));
  return evaluateAchievements(applyAutoMilestoneUnlocks(updated));
}

export function awardRunCoins(save: SaveData, coinsCollected: number): SaveData {
  return awardRunResources(save, coinsCollected, 0, 0);
}

export function purchaseOrEquipWeapon(
  save: SaveData,
  weaponId: WeaponId,
): { nextSave: SaveData; success: boolean; reason?: string } {
  const def = WEAPON_BY_ID[weaponId];
  if (!def) return { nextSave: save, success: false, reason: 'Unknown weapon' };

  if (save.ownedWeapons.includes(weaponId)) {
    return {
      nextSave: { ...save, equippedWeapon: weaponId, lastSavedAt: new Date().toISOString() },
      success: true,
    };
  }

  if (def.isSecret) {
    return { nextSave: save, success: false, reason: def.secretHint ?? 'Discover through gameplay' };
  }

  if (save.totalCoins < def.costCoins || save.totalGems < def.costGems) {
    return { nextSave: save, success: false, reason: 'Not enough Coins or Gems' };
  }

  const nextSave = evaluateAchievements({
    ...save,
    totalCoins: save.totalCoins - def.costCoins,
    totalGems: save.totalGems - def.costGems,
    ownedWeapons: [...save.ownedWeapons, weaponId],
    equippedWeapon: weaponId,
    weaponLevels: { ...save.weaponLevels, [weaponId]: 1 },
    lastSavedAt: new Date().toISOString(),
  });
  return { nextSave, success: true };
}

export function upgradeWeapon(
  save: SaveData,
  weaponId: WeaponId,
): { nextSave: SaveData; success: boolean; reason?: string } {
  const def = WEAPON_BY_ID[weaponId];
  if (!def || !save.ownedWeapons.includes(weaponId)) {
    return { nextSave: save, success: false, reason: 'Weapon not owned' };
  }
  const current = save.weaponLevels[weaponId] ?? 1;
  if (current >= def.maxUpgradeLevel) {
    return { nextSave: save, success: false, reason: 'Weapon already maxed' };
  }
  const cost = getWeaponUpgradeCost(weaponId, current);
  if (save.totalCoins < cost.coins || save.totalGems < cost.gems) {
    return { nextSave: save, success: false, reason: 'Not enough Coins or Gems' };
  }
  const nextSave = evaluateAchievements({
    ...save,
    totalCoins: save.totalCoins - cost.coins,
    totalGems: save.totalGems - cost.gems,
    weaponLevels: { ...save.weaponLevels, [weaponId]: current + 1 },
    lastSavedAt: new Date().toISOString(),
  });
  return { nextSave, success: true };
}

export function isSkillNodeUnlocked(save: SaveData, nodeId: SkillNodeId): boolean {
  const node = SKILL_BY_ID[nodeId];
  if (!node) return false;
  if (!node.requires) return true;
  return (save.skillTree[node.requires] ?? 0) >= 1;
}

export function purchaseSkillNode(
  save: SaveData,
  nodeId: SkillNodeId,
): { nextSave: SaveData; success: boolean; reason?: string } {
  const node = SKILL_BY_ID[nodeId];
  if (!node) return { nextSave: save, success: false, reason: 'Unknown skill' };
  if (!isSkillNodeUnlocked(save, nodeId)) {
    return { nextSave: save, success: false, reason: 'Unlock prerequisite node first' };
  }
  const current = save.skillTree[nodeId] ?? 0;
  if (current >= node.maxLevel) {
    return { nextSave: save, success: false, reason: 'Skill maxed' };
  }
  const coinCost = node.costCoins + current * 30;
  const gemCost = node.costGems + current;
  if (save.totalCoins < coinCost || save.totalGems < gemCost) {
    return { nextSave: save, success: false, reason: 'Not enough Coins or Gems' };
  }
  const nextSave = evaluateAchievements({
    ...save,
    totalCoins: save.totalCoins - coinCost,
    totalGems: save.totalGems - gemCost,
    skillTree: { ...save.skillTree, [nodeId]: current + 1 },
    lastSavedAt: new Date().toISOString(),
  });
  return { nextSave, success: true };
}

export function markStoryChapterSeen(save: SaveData, chapterNumber: number): SaveData {
  if (save.storyChaptersSeen.includes(chapterNumber)) return save;
  return {
    ...save,
    storyChaptersSeen: [...save.storyChaptersSeen, chapterNumber],
    lastSavedAt: new Date().toISOString(),
  };
}

export function unlockOrEquipAbility(
  save: SaveData,
  abilityId: AbilityId,
): { nextSave: SaveData; success: boolean; reason?: string } {
  const def = ABILITIES.find((a) => a.id === abilityId);
  if (!def) return { nextSave: save, success: false, reason: 'Unknown ability' };

  const alreadyUnlocked = save.unlockedAbilities.includes(abilityId);
  if (alreadyUnlocked) {
    if (def.isSpecial) {
      return {
        nextSave: {
          ...save,
          equippedSpecial: abilityId as SpecialAbilityId,
          lastSavedAt: new Date().toISOString(),
        },
        success: true,
      };
    }
    return { nextSave: save, success: true };
  }

  if (save.totalCoins < def.unlockCostCoins || save.totalGems < def.unlockCostGems) {
    return { nextSave: save, success: false, reason: 'Not enough Coins or Gems' };
  }

  const nextSave: SaveData = evaluateAchievements({
    ...save,
    totalCoins: save.totalCoins - def.unlockCostCoins,
    totalGems: save.totalGems - def.unlockCostGems,
    unlockedAbilities: [...save.unlockedAbilities, abilityId],
    equippedSpecial: def.isSpecial ? (abilityId as SpecialAbilityId) : save.equippedSpecial,
    lastSavedAt: new Date().toISOString(),
  });
  return { nextSave, success: true };
}

export function getUpgradeCost(key: UpgradeKey, currentLevel: number): { coins: number; gems: number } {
  const def = UPGRADE_BY_KEY[key];
  const nextLevel = currentLevel + 1;
  return {
    coins: def.baseCostCoins + currentLevel * def.costStepCoins,
    gems: nextLevel >= def.gemCostFromLevel ? nextLevel - def.gemCostFromLevel + 1 : 0,
  };
}

export function purchaseUpgrade(
  save: SaveData,
  key: UpgradeKey,
): { nextSave: SaveData; success: boolean; reason?: string } {
  const def = UPGRADE_BY_KEY[key];
  if (!def) return { nextSave: save, success: false, reason: 'Unknown upgrade' };

  const current = save.upgrades[key];
  if (current >= def.maxLevel) {
    return { nextSave: save, success: false, reason: 'Max level reached' };
  }

  const cost = getUpgradeCost(key, current);
  if (save.totalCoins < cost.coins || save.totalGems < cost.gems) {
    return { nextSave: save, success: false, reason: 'Not enough Coins or Gems' };
  }

  const nextSave = evaluateAchievements({
    ...save,
    totalCoins: save.totalCoins - cost.coins,
    totalGems: save.totalGems - cost.gems,
    upgrades: {
      ...save.upgrades,
      [key]: current + 1,
    },
    lastSavedAt: new Date().toISOString(),
  });

  return { nextSave, success: true };
}

export function purchaseOrEquipSkin(
  save: SaveData,
  skinId: SkinId,
): { nextSave: SaveData; success: boolean; reason?: string } {
  const skin = SKINS.find((s) => s.id === skinId);
  if (!skin) return { nextSave: save, success: false, reason: 'Unknown character' };

  if (save.ownedSkins.includes(skinId)) {
    return {
      nextSave: { ...save, selectedSkin: skinId, lastSavedAt: new Date().toISOString() },
      success: true,
    };
  }

  if (isMilestoneMetForSkin(save, skin)) {
    return {
      nextSave: evaluateAchievements({
        ...save,
        ownedSkins: [...save.ownedSkins, skinId],
        selectedSkin: skinId,
        lastSavedAt: new Date().toISOString(),
      }),
      success: true,
    };
  }

  if (skin.isSecret) {
    return { nextSave: save, success: false, reason: skin.unlockHint };
  }

  if (save.totalCoins < skin.cost) {
    return { nextSave: save, success: false, reason: 'Not enough coins' };
  }

  return {
    nextSave: evaluateAchievements({
      ...save,
      totalCoins: save.totalCoins - skin.cost,
      ownedSkins: [...save.ownedSkins, skinId],
      selectedSkin: skinId,
      lastSavedAt: new Date().toISOString(),
    }),
    success: true,
  };
}

export function toggleLanguage(save: SaveData, lang: Language): SaveData {
  return { ...save, language: lang };
}

export { UPGRADES };

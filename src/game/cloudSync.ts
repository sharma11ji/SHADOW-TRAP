import { mergeLoginStreakState } from './loginStreak';
import { createDefaultOpenWorldSave, mergeOpenWorldSave } from './openWorldSystems';
import { mergeRealtySave } from './realty/progression';
import { mergeShadowRunnerSave } from './runner/progression';
import { sanitizeSaveData } from './storage';
import { getClearedTrollCount, getTotalTrollStars, mergeTrollSave } from './troll/progression';
import type { LevelProgress, SaveData, SkillTreeLevels, UpgradeLevels, WeaponId } from './types';

export type CloudSyncDecision = 'in_sync' | 'push_local' | 'pull_cloud' | 'conflict';

export interface SaveProgressFingerprint {
  updatedMs: number;
  completedCount: number;
  unlockedLevel: number;
  playerLevel: number;
  xp: number;
  totalCoins: number;
  totalGems: number;
  totalEmbers: number;
  bossesDefeated: number;
  ownedWeapons: number;
  openWorldScore: number;
  trollClearedCount: number;
  trollStars: number;
  realtyMilestones: number;
  realtyBestCr: number;
}

export function fingerprintSave(save: SaveData): SaveProgressFingerprint {
  const parsedMs = Date.parse(save.lastSavedAt || '');
  const ow = save.openWorld;
  const openWorldScore = ow
    ? ow.discoveredZones.length * 40 +
      ow.clearedDungeons.length * 160 +
      ow.defeatedRegionBosses.length * 220 +
      ow.unlockedMounts.length * 120 +
      Object.values(ow.quests).filter((q) => q.status === 'completed').length * 90 +
      ow.explorationXp
    : 0;
  return {
    updatedMs: Number.isFinite(parsedMs) ? parsedMs : 0,
    completedCount: Object.keys(save.completedLevels).length,
    unlockedLevel: save.unlockedLevel,
    playerLevel: save.playerLevel,
    xp: save.xp,
    totalCoins: save.totalCoins,
    totalGems: save.totalGems,
    totalEmbers: Math.max(0, Math.floor(Number(save.totalEmbers) || 0)),
    bossesDefeated: save.bossesDefeated.length,
    ownedWeapons: save.ownedWeapons.length,
    openWorldScore,
    trollClearedCount: save.trollMode ? getClearedTrollCount(save.trollMode) : 0,
    trollStars: save.trollMode ? getTotalTrollStars(save.trollMode) : 0,
    realtyMilestones: save.realtyRush?.unlockedMilestones.length ?? 0,
    realtyBestCr: Math.floor((save.realtyRush?.bestNetWorth ?? 0) / 1000000),
  };
}

function progressScore(fp: SaveProgressFingerprint): number {
  return (
    fp.completedCount * 200 +
    fp.unlockedLevel * 50 +
    fp.bossesDefeated * 300 +
    fp.playerLevel * 120 +
    fp.ownedWeapons * 90 +
    fp.totalGems * 15 +
    Math.min(fp.totalEmbers, 5000) * 2 +
    Math.min(fp.totalCoins, 10000) +
    fp.openWorldScore +
    fp.trollClearedCount * 80 +
    fp.trollStars * 30 +
    fp.realtyMilestones * 60 +
    Math.min(fp.realtyBestCr, 200)
  );
}

/**
 * Guarantees a newer local save is NEVER silently overwritten by older cloud data.
 */
export function evaluateCloudConflict(
  localSave: SaveData,
  cloudSave: SaveData | null,
): CloudSyncDecision {
  if (!cloudSave) return 'push_local';
  const localFp = fingerprintSave(localSave);
  const cloudFp = fingerprintSave(cloudSave);

  const localScore = progressScore(localFp);
  const cloudScore = progressScore(cloudFp);

  // Nearly identical timestamps and identical progress
  if (
    Math.abs(localFp.updatedMs - cloudFp.updatedMs) <= 2000 &&
    localScore === cloudScore &&
    localFp.completedCount === cloudFp.completedCount
  ) {
    return 'in_sync';
  }

  // Fresh local device (no progress) pulling real cloud progress
  if (localScore <= 200 && cloudScore > localScore) {
    return 'pull_cloud';
  }

  // Strictly newer local save with equal-or-greater progress AND no cloud-only milestone advantage -> push local safely
  const cloudHasHigherMilestone =
    cloudFp.unlockedLevel > localFp.unlockedLevel ||
    cloudFp.completedCount > localFp.completedCount ||
    cloudFp.bossesDefeated > localFp.bossesDefeated ||
    cloudFp.ownedWeapons > localFp.ownedWeapons;

  if (localFp.updatedMs > cloudFp.updatedMs + 1500 && localScore >= cloudScore && !cloudHasHigherMilestone) {
    return 'push_local';
  }

  // Strictly newer cloud save with strictly greater progress AND local is older
  const localHasHigherMilestone =
    localFp.unlockedLevel > cloudFp.unlockedLevel ||
    localFp.completedCount > cloudFp.completedCount ||
    localFp.bossesDefeated > cloudFp.bossesDefeated ||
    localFp.ownedWeapons > cloudFp.ownedWeapons ||
    localFp.totalCoins > cloudFp.totalCoins ||
    localFp.totalEmbers > cloudFp.totalEmbers;

  if (cloudFp.updatedMs > localFp.updatedMs + 1500 && cloudScore > localScore && !localHasHigherMilestone) {
    return 'pull_cloud';
  }

  // Divergent timestamps vs progress -> explicit user conflict resolution!
  return 'conflict';
}

/**
 * Non-destructive smart merge that preserves every unlocked level, best time, skin,
 * weapon, skill node, memory, achievement, and max resource balance across both devices.
 */
export function mergeSaveData(localSave: SaveData, cloudSave: SaveData): SaveData {
  const completedLevels: Record<number, LevelProgress> = { ...cloudSave.completedLevels };
  for (const [k, lv] of Object.entries(localSave.completedLevels)) {
    const num = Number(k);
    const cv = completedLevels[num];
    if (!cv) {
      completedLevels[num] = lv;
    } else {
      completedLevels[num] = {
        bestTime: Math.min(lv.bestTime, cv.bestTime),
        coinsCollected: Math.max(lv.coinsCollected, cv.coinsCollected),
        totalCoins: Math.max(lv.totalCoins, cv.totalCoins),
        gemsCollected: Math.max(lv.gemsCollected, cv.gemsCollected),
        stars: Math.max(lv.stars, cv.stars) as 1 | 2 | 3,
        secretFound: lv.secretFound || cv.secretFound,
      };
    }
  }

  const timeAttackBests: Record<number, number> = { ...cloudSave.timeAttackBests };
  for (const [k, t] of Object.entries(localSave.timeAttackBests)) {
    const num = Number(k);
    timeAttackBests[num] = timeAttackBests[num] !== undefined ? Math.min(timeAttackBests[num], t) : t;
  }

  const upgrades: UpgradeLevels = {
    dash_mastery: Math.max(localSave.upgrades.dash_mastery, cloudSave.upgrades.dash_mastery),
    shield_fortitude: Math.max(localSave.upgrades.shield_fortitude, cloudSave.upgrades.shield_fortitude),
    phantom_veil: Math.max(localSave.upgrades.phantom_veil, cloudSave.upgrades.phantom_veil),
    chrono_warp: Math.max(localSave.upgrades.chrono_warp, cloudSave.upgrades.chrono_warp),
    vitality_core: Math.max(localSave.upgrades.vitality_core, cloudSave.upgrades.vitality_core),
    treasure_magnet: Math.max(localSave.upgrades.treasure_magnet, cloudSave.upgrades.treasure_magnet),
  };

  const skillTree: SkillTreeLevels = {
    combo_fury: Math.max(localSave.skillTree.combo_fury, cloudSave.skillTree.combo_fury),
    heavy_breaker: Math.max(localSave.skillTree.heavy_breaker, cloudSave.skillTree.heavy_breaker),
    charged_surge: Math.max(localSave.skillTree.charged_surge, cloudSave.skillTree.charged_surge),
    phantom_step: Math.max(localSave.skillTree.phantom_step, cloudSave.skillTree.phantom_step),
    energy_conduit: Math.max(localSave.skillTree.energy_conduit, cloudSave.skillTree.energy_conduit),
    transform_mastery: Math.max(localSave.skillTree.transform_mastery, cloudSave.skillTree.transform_mastery),
    iron_will: Math.max(localSave.skillTree.iron_will, cloudSave.skillTree.iron_will),
    relic_hunter: Math.max(localSave.skillTree.relic_hunter, cloudSave.skillTree.relic_hunter),
    second_wind: Math.max(localSave.skillTree.second_wind, cloudSave.skillTree.second_wind),
  };

  const weaponLevels: Partial<Record<WeaponId, number>> = { ...cloudSave.weaponLevels };
  for (const [k, lvl] of Object.entries(localSave.weaponLevels)) {
    const wid = k as WeaponId;
    weaponLevels[wid] = Math.max(weaponLevels[wid] ?? 1, lvl ?? 1);
  }

  const union = <T,>(a: T[], b: T[]): T[] => Array.from(new Set([...a, ...b]));

  return sanitizeSaveData({
    ...localSave,
    unlockedLevel: Math.max(localSave.unlockedLevel, cloudSave.unlockedLevel),
    totalCoins: Math.max(localSave.totalCoins, cloudSave.totalCoins),
    totalGems: Math.max(localSave.totalGems, cloudSave.totalGems),
    totalEmbers: Math.max(localSave.totalEmbers ?? 0, cloudSave.totalEmbers ?? 0),
    playerLevel: Math.max(localSave.playerLevel, cloudSave.playerLevel),
    xp:
      localSave.playerLevel > cloudSave.playerLevel
        ? localSave.xp
        : cloudSave.playerLevel > localSave.playerLevel
          ? cloudSave.xp
          : Math.max(localSave.xp, cloudSave.xp),
    ownedSkins: union(localSave.ownedSkins, cloudSave.ownedSkins),
    unlockedAbilities: union(localSave.unlockedAbilities, cloudSave.unlockedAbilities),
    ownedWeapons: union(localSave.ownedWeapons, cloudSave.ownedWeapons),
    weaponLevels,
    upgrades,
    skillTree,
    storyChaptersSeen: union(localSave.storyChaptersSeen, cloudSave.storyChaptersSeen),
    discoveredMemories: union(localSave.discoveredMemories, cloudSave.discoveredMemories),
    discoveredTreasureRooms: union(localSave.discoveredTreasureRooms, cloudSave.discoveredTreasureRooms),
    completedSecretMissions: union(localSave.completedSecretMissions, cloudSave.completedSecretMissions),
    claimedSecretMissions: union(localSave.claimedSecretMissions, cloudSave.claimedSecretMissions),
    completedShadowChallenges: union(localSave.completedShadowChallenges, cloudSave.completedShadowChallenges),
    survivalBestWave: Math.max(localSave.survivalBestWave, cloudSave.survivalBestWave),
    survivalBestKills: Math.max(localSave.survivalBestKills, cloudSave.survivalBestKills),
    timeAttackBests,
    secretBossDefeated: localSave.secretBossDefeated || cloudSave.secretBossDefeated,
    alternateEndingUnlocked: localSave.alternateEndingUnlocked || cloudSave.alternateEndingUnlocked,
    rareRelics: union(localSave.rareRelics, cloudSave.rareRelics),
    completedLevels,
    bossesDefeated: union(localSave.bossesDefeated, cloudSave.bossesDefeated),
    completedDailyDates: union(localSave.completedDailyDates, cloudSave.completedDailyDates),
    dailyStreak: Math.max(localSave.dailyStreak, cloudSave.dailyStreak),
    loginStreak: mergeLoginStreakState(localSave.loginStreak, cloudSave.loginStreak),
    unlockedAchievements: union(localSave.unlockedAchievements, cloudSave.unlockedAchievements),
    claimedAchievements: union(localSave.claimedAchievements, cloudSave.claimedAchievements),
    totalAbilitiesUsed: Math.max(localSave.totalAbilitiesUsed, cloudSave.totalAbilitiesUsed),
    totalSecretsFound: Math.max(localSave.totalSecretsFound, cloudSave.totalSecretsFound),
    stats: {
      enemiesDefeated: Math.max(localSave.stats.enemiesDefeated, cloudSave.stats.enemiesDefeated),
      totalDamageDealt: Math.max(localSave.stats.totalDamageDealt, cloudSave.stats.totalDamageDealt),
      combosLanded: Math.max(localSave.stats.combosLanded, cloudSave.stats.combosLanded),
      maxCombo: Math.max(localSave.stats.maxCombo, cloudSave.stats.maxCombo),
      transformationsUsed: Math.max(localSave.stats.transformationsUsed, cloudSave.stats.transformationsUsed),
      breakablesSmashed: Math.max(localSave.stats.breakablesSmashed, cloudSave.stats.breakablesSmashed),
      switchesActivated: Math.max(localSave.stats.switchesActivated, cloudSave.stats.switchesActivated),
      survivalWavesCleared: Math.max(localSave.stats.survivalWavesCleared, cloudSave.stats.survivalWavesCleared),
      timeAttackClears: Math.max(localSave.stats.timeAttackClears, cloudSave.stats.timeAttackClears),
    },
    openWorld: mergeOpenWorldSave(
      localSave.openWorld ?? createDefaultOpenWorldSave(),
      cloudSave.openWorld ?? createDefaultOpenWorldSave(),
    ),
    trollMode: mergeTrollSave(localSave.trollMode, cloudSave.trollMode),
    realtyRush: mergeRealtySave(localSave.realtyRush, cloudSave.realtyRush),
    shadowRunner: mergeShadowRunnerSave(localSave.shadowRunner, cloudSave.shadowRunner),
    ngPlusUnlocked: Boolean(localSave.ngPlusUnlocked || cloudSave.ngPlusUnlocked),
    ngPlusActive: Boolean(localSave.ngPlusActive),
    ngPlusCycle: Math.max(localSave.ngPlusCycle ?? 0, cloudSave.ngPlusCycle ?? 0),
    ngPlusRelics: union(localSave.ngPlusRelics ?? [], cloudSave.ngPlusRelics ?? []),
    puzzlesSolved: union(localSave.puzzlesSolved ?? [], cloudSave.puzzlesSolved ?? []),
    stealthTakedowns: Math.max(localSave.stealthTakedowns ?? 0, cloudSave.stealthTakedowns ?? 0),
    miniBossesDefeated: union(localSave.miniBossesDefeated ?? [], cloudSave.miniBossesDefeated ?? []),
    lastSavedAt: new Date().toISOString(),
  });
}

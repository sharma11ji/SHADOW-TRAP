import type {
  BossKind,
  EnemyKind,
  WeaponId,
  WeatherKind,
  WorldId,
} from './types';

export type OpenWorldEnemyKind =
  | EnemyKind
  | 'flier'
  | 'armored'
  | 'elite'
  | 'patrol'
  | 'jumper';

export type OpenWorldBossKind =
  | BossKind
  | 'iron_phantom'
  | 'crimson_vampire'
  | 'shadow_monarch';

export type OpenWorldWeatherKind =
  | WeatherKind
  | 'storm'
  | 'embers'
  | 'snow';

export type RegionId =
  | 'dark_forest'
  | 'abandoned_kingdom'
  | 'underground_empire'
  | 'haunted_mountains'
  | 'shadow_realm';

export type DayPhase = 'sunrise' | 'day' | 'sunset' | 'night';

export type NpcRole =
  | 'merchant'
  | 'warrior'
  | 'villager'
  | 'quest_giver'
  | 'blacksmith'
  | 'hidden';

export type QuestCategory =
  | 'main_story'
  | 'side'
  | 'exploration'
  | 'treasure_hunt'
  | 'boss_mission'
  | 'daily_challenge';

export type QuestObjectiveKind =
  | 'talk_npc'
  | 'kill_enemy'
  | 'kill_night_enemy'
  | 'collect_item'
  | 'open_chest'
  | 'visit_zone'
  | 'discover_secret'
  | 'solve_puzzle'
  | 'clear_dungeon'
  | 'defeat_boss'
  | 'craft_item'
  | 'complete_event';

export type InventoryCategory =
  | 'weapons'
  | 'armor'
  | 'potions'
  | 'materials'
  | 'rare_gems'
  | 'keys'
  | 'collectibles';

export type ArmorId =
  | 'wanderer_cloak'
  | 'forest_warden_mail'
  | 'kingdom_vanguard_plate'
  | 'abyssal_crystal_aegis'
  | 'shadow_sovereign_shroud';

export type MountId = 'shadow_wolf' | 'dark_horse' | 'phantom_beast';

export type MagicSpellId = 'shadow_bolt' | 'frost_nova' | 'soul_drain';

export type DamageElement = 'shadow' | 'fire' | 'crystal' | 'armor_break' | 'frost';

export type WorldEventKind =
  | 'shadow_invasion'
  | 'traveling_merchant'
  | 'treasure_discovery'
  | 'monster_ambush'
  | 'ancient_guardian'
  | 'rescue_mission';

export type StoryDecisionId =
  | 'forest_spirit_pact'
  | 'kingdom_crown_fate'
  | 'shadow_throne_choice';

export type EndingId =
  | 'dawn_restorer'
  | 'shadow_monarch'
  | 'balance_keeper'
  | 'secret_true_kingdom';

export interface DayNightState {
  worldTimeSec: number; // 0..240 cycling (4 min full day)
  normalized: number; // 0..1
  hour: number; // 0..23
  minute: number; // 0..59
  phase: DayPhase;
  isNight: boolean;
  skyTint: string;
  ambientDarkness: number; // 0 (bright day) .. 0.62 (deep night)
  sunMoonAngle: number; // 0..PI across sky arc
  label: string;
  hindiLabel: string;
}

export interface InventoryItemDef {
  id: string;
  name: string;
  hindiName: string;
  category: InventoryCategory;
  description: string;
  hindiDescription: string;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
  sellCoins: number;
  buyCoins?: number;
  color: string;
  healHp?: number;
  restoreMana?: number;
  buffKind?: 'attack_boost' | 'defense_boost' | 'night_sight';
  buffDurationSec?: number;
}

export interface ArmorDef {
  id: ArmorId;
  name: string;
  hindiName: string;
  description: string;
  defense: number; // % damage reduction base (e.g. 12 => 12%)
  bonusHp: number;
  bonusMana: number;
  bonusSpeedPct: number;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
  accentColor: string;
  maxUpgradeLevel: number;
  perkLabel: string;
}

export interface CraftingRecipeDef {
  id: string;
  name: string;
  hindiName: string;
  outputCategory: 'weapon' | 'armor' | 'potion' | 'special';
  outputId: string; // item id, armor id, or weapon id
  outputQty: number;
  description: string;
  requiredMaterials: Record<string, number>;
  requiredCoins: number;
  requiredGems: number;
  requiresBlacksmith?: boolean;
}

export interface MountDef {
  id: MountId;
  name: string;
  hindiName: string;
  description: string;
  unlockQuestId: string;
  unlockHint: string;
  speedBonusPct: number; // base bonus at lvl 1
  jumpBonusPct: number;
  dashCooldownMult: number;
  primaryColor: string;
  accentColor: string;
  maxLevel: number;
}

export interface MagicSpellDef {
  id: MagicSpellId;
  name: string;
  hindiName: string;
  description: string;
  element: DamageElement;
  manaCost: number;
  cooldownSec: number;
  baseDamage: number;
  color: string;
  keyHint: string;
}

export interface DialogueChoiceDef {
  id: string;
  text: string;
  hindiText: string;
  response: string;
  hindiResponse: string;
  reputationDelta?: number;
  acceptQuestId?: string;
  completeQuestId?: string;
  openShop?: boolean;
  openForge?: boolean;
  storyDecision?: { decisionId: StoryDecisionId; choiceValue: string };
  grantItemId?: string;
  grantItemQty?: number;
  requireNight?: boolean;
  requireQuestCompleted?: string;
  requireQuestActive?: string;
}

export interface NpcDef {
  id: string;
  name: string;
  hindiName: string;
  title: string;
  role: NpcRole;
  regionId: RegionId;
  zoneId: string;
  x: number;
  y: number;
  cloakColor: string;
  accentColor: string;
  activeAtNight: boolean; // if false, rests at night unless interacted; if true & nightOnly, appears only at night
  nightOnly?: boolean;
  greetingDay: string;
  greetingNight: string;
  hindiGreeting: string;
  shopItemIds?: string[];
  choices: DialogueChoiceDef[];
}

export interface QuestObjectiveDef {
  id: string;
  kind: QuestObjectiveKind;
  label: string;
  hindiLabel: string;
  targetId: string; // enemy kind, zoneId, itemId, dungeonId, bossId, npcId, or 'any'
  requiredCount: number;
}

export interface QuestRewardDef {
  xp: number;
  coins: number;
  gems: number;
  reputationNpcId?: string;
  reputationDelta?: number;
  items?: Record<string, number>;
  unlockMountId?: MountId;
  unlockRegionId?: RegionId;
  unlockArmorId?: ArmorId;
  unlockWeaponId?: WeaponId;
}

export interface QuestDef {
  id: string;
  title: string;
  hindiTitle: string;
  description: string;
  hindiDescription: string;
  category: QuestCategory;
  regionId: RegionId;
  giverNpcId: string;
  nightOnly?: boolean;
  chapterNumber?: number;
  prerequisiteQuestId?: string;
  objectives: QuestObjectiveDef[];
  rewards: QuestRewardDef;
}

export interface QuestRuntimeProgress {
  questId: string;
  status: 'active' | 'ready_to_turn_in' | 'completed';
  objectiveCounts: Record<string, number>;
  acceptedAt: string;
  completedAt?: string;
}

export interface ZonePlatformDef {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'solid' | 'oneway' | 'moving' | 'crumble' | 'secret_wall';
  moveDx?: number;
  moveDy?: number;
  moveSpeed?: number;
  secretId?: string;
}

export interface ZoneHazardDef {
  id: string;
  kind: 'spikes' | 'water' | 'thorns' | 'sawblade';
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ZoneEnemySpawnDef {
  id: string;
  kind: OpenWorldEnemyKind;
  name?: string;
  x: number;
  y: number;
  patrolRange: number;
  hp: number;
  damage: number;
  weakness: DamageElement;
  nightOnly?: boolean;
  isBoss?: boolean;
  isMiniBoss?: boolean;
  bossKind?: OpenWorldBossKind;
  bossTitle?: string;
  dropMaterialId: string;
  xpReward: number;
  coinReward: number;
}

export interface ZoneChestDef {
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
}

export interface ZonePuzzleSwitchDef {
  id: string;
  puzzleGroupId: string;
  x: number;
  y: number;
  label: string;
  color: string;
  unlocksSecretId?: string;
  unlocksChestId?: string;
}

export interface ZonePortalDef {
  id: string;
  kind: 'zone_left' | 'zone_right' | 'dungeon_entrance' | 'shrine';
  x: number;
  y: number;
  label: string;
  hindiLabel: string;
  targetRegionId?: RegionId;
  targetZoneId?: string;
  targetSpawnSide?: 'left' | 'right' | 'shrine';
  dungeonId?: string;
  shrineId?: string;
}

export interface ZoneHiddenLocationDef {
  id: string;
  name: string;
  hindiName: string;
  x: number;
  y: number;
  radius: number;
  xpReward: number;
  collectibleId?: string;
}

export interface ZonePropDef {
  kind: 'lantern' | 'campfire' | 'banner' | 'ruin_pillar' | 'crystal' | 'tree_arch' | 'signpost';
  x: number;
  y: number;
  color?: string;
}

export interface OpenWorldZoneDef {
  id: string;
  regionId: RegionId;
  orderInRegion: number; // 0, 1, 2
  name: string;
  hindiName: string;
  subtitle: string;
  width: number;
  height: number;
  weather: OpenWorldWeatherKind;
  spawnLeft: { x: number; y: number };
  spawnRight: { x: number; y: number };
  shrineSpawn?: { x: number; y: number };
  platforms: ZonePlatformDef[];
  hazards: ZoneHazardDef[];
  enemies: ZoneEnemySpawnDef[];
  chests: ZoneChestDef[];
  puzzleSwitches: ZonePuzzleSwitchDef[];
  portals: ZonePortalDef[];
  hiddenLocations: ZoneHiddenLocationDef[];
  props: ZonePropDef[];
  mapPos: { x: number; y: number }; // 0..100 normalized for World Map SVG
}

export interface RegionDef {
  id: RegionId;
  order: number;
  worldThemeId: WorldId;
  name: string;
  hindiName: string;
  subtitle: string;
  description: string;
  recommendedLevel: number;
  unlockRequirementLabel: string;
  accentColor: string;
  mapCenter: { x: number; y: number };
  zoneIds: string[];
  dungeonIds: string[];
  bossId: string;
  bossName: string;
  relicId: string;
  relicName: string;
}

export interface DungeonDef {
  id: string;
  regionId: RegionId;
  entranceZoneId: string;
  name: string;
  hindiName: string;
  subtitle: string;
  recommendedLevel: number;
  worldThemeId: WorldId;
  weather: OpenWorldWeatherKind;
  width: number;
  height: number;
  spawn: { x: number; y: number };
  platforms: ZonePlatformDef[];
  hazards: ZoneHazardDef[];
  enemies: ZoneEnemySpawnDef[]; // includes regular wave, 1 mini-boss, 1 final boss
  chests: ZoneChestDef[];
  puzzleSwitches: ZonePuzzleSwitchDef[];
  props: ZonePropDef[];
  miniBossName: string;
  finalBossName: string;
  rewardCoins: number;
  rewardGems: number;
  rewardXp: number;
  rewardItems: Record<string, number>;
  mapPos: { x: number; y: number };
}

export interface ActiveWorldEvent {
  id: string;
  kind: WorldEventKind;
  title: string;
  hindiTitle: string;
  description: string;
  zoneId: string;
  regionId: RegionId;
  remainingSec: number;
  durationSec: number;
  progress: number;
  target: number;
  completed: boolean;
  rewardCoins: number;
  rewardXp: number;
  rewardItemId: string;
}

export interface StoryEndingDef {
  id: EndingId;
  title: string;
  hindiTitle: string;
  subtitle: string;
  epilogue: string;
  hindiEpilogue: string;
  accentColor: string;
  isSecret?: boolean;
  rewardTitle: string;
}

export interface OpenWorldSaveState {
  currentRegionId: RegionId;
  currentZoneId: string;
  lastShrineId: string;
  worldTimeSec: number; // persists Day/Night cycle seamlessly
  explorationXp: number;
  unlockedRegions: RegionId[];
  discoveredZones: string[];
  discoveredShrines: string[];
  discoveredHiddenLocations: string[];
  openedChests: string[];
  solvedPuzzles: string[];
  clearedDungeons: string[];
  defeatedRegionBosses: string[];
  shadowKingDefeated: boolean;
  inventory: Record<string, number>; // itemId -> qty
  ownedArmors: ArmorId[];
  equippedArmor: ArmorId;
  armorLevels: Partial<Record<ArmorId, number>>;
  unlockedMounts: MountId[];
  activeMount: MountId | null;
  mountLevels: Partial<Record<MountId, number>>;
  unlockedSpells: MagicSpellId[];
  equippedSpell: MagicSpellId;
  quests: Record<string, QuestRuntimeProgress>;
  trackedQuestId: string | null;
  npcReputation: Record<string, number>; // npcId -> -50..100
  storyDecisions: Partial<Record<StoryDecisionId, string>>;
  unlockedEndings: EndingId[];
  collectiblesFound: string[];
  worldEventsCompleted: number;
  openWorldAchievements: string[];
}

export interface OpenWorldHudSnapshot {
  regionId: RegionId;
  regionName: string;
  zoneId: string;
  zoneName: string;
  inDungeonId: string | null;
  inDungeonName: string | null;
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  defensePct: number;
  dayNight: DayNightState;
  equippedWeapon: WeaponId;
  dashCooldown: number;
  equippedSpell: MagicSpellId;
  spellCooldown: number;
  spellMaxCooldown: number;
  mountedId: MountId | null;
  canMount: boolean;
  mountAvailableId: MountId | null;
  comboCount: number;
  activeBuffLabel: string | null;
  healthPotions: number;
  energyPotions: number;
  promptLabel: string | null;
  promptKind: 'npc' | 'chest' | 'shrine' | 'dungeon' | 'puzzle' | 'finisher' | 'rescue' | null;
  canFinisher: boolean;
  bossBar: {
    name: string;
    title: string;
    hp: number;
    maxHp: number;
    phase: number;
    isMiniBoss: boolean;
    accentColor: string;
  } | null;
  activeEvent: ActiveWorldEvent | null;
  toastText: string | null;
  zoneBanner: { title: string; subtitle: string; alpha: number } | null;
  dungeonProgress: { miniBossDone: boolean; finalBossDone: boolean; chestsOpened: number; totalChests: number } | null;
  coopPlayersCount: number;
}
